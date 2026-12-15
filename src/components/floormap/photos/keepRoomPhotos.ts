/**
 * The photos a room was filled from are kept on that room as its Före (BACKLOG photos-kept-as-before-2026-12-15).
 * Carl 15 dec: a listing's photos lived only while the card was open, and a photo that is of no room (the facade,
 * the park) is not the home's. The room is the filter: only photos gone through for a room are kept, on that room,
 * so the plan and Översikt find them by the room. A photo from a listing link carries the listing's address.
 */
import { supabase } from '@/integrations/supabase/client';
import { compressImage } from '@/lib/compressImage';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { writesToProject } from '../editor/sync/projectWrites';
import { isGuestPlanner } from '../editor/proposals/guestProposal';
import { polygonAreaM2 } from '../utils/floorZones';

const signature = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;

/** The listing page a photo was fetched from, by the photo (set by readListingLink). */
const fromListing = new Map<string, string>();

export function markFromListing(file: File, pageUrl: string): void {
  fromListing.set(signature(file), pageUrl);
}

export function listingOf(file: File): string | null {
  return fromListing.get(signature(file)) ?? null;
}

/** Kept once per room while the page is open: going through a room again does not save its photos twice. */
const kept = new Set<string>();

/** The room's row in the database: the shape's link, or the project's room by that name. */
async function roomRowId(room: FloorMapShape, projectId: string): Promise<string | null> {
  const fresh = useFloorMapStore.getState().shapes.find((s) => s.id === room.id) ?? room;
  if (fresh.roomId) return fresh.roomId;
  const name = fresh.name?.trim();
  if (!name) return null;
  const { data, error } = await supabase.from('rooms').select('id').eq('project_id', projectId).eq('name', name).limit(1);
  if (error) {
    console.error('keepRoomPhotos: room lookup failed', error);
    return null;
  }
  return data?.[0]?.id ?? null;
}

/** Whether photos gone through are kept here: a real project, not the demo, the scene or a link visitor. */
export const keepsPhotos = (): boolean => !!useFloorMapStore.getState().currentProjectId && writesToProject() && !isGuestPlanner();

/**
 * The project's cover, from the largest room's photo (Carl 15 dec: "tilldela en automatiskt Cover bild"). Only while
 * the project has none, or while the cover is one this page set from a smaller room: a cover the owner chose is kept.
 */
const coverSet = new Map<string, { path: string; area: number }>();

async function coverFrom(projectId: string, room: FloorMapShape, path: string): Promise<void> {
  const area = polygonAreaM2((room.coordinates as { points?: { x: number; y: number }[] }).points ?? []);
  const ours = coverSet.get(projectId);
  if (ours && ours.area >= area) return;
  const update = supabase.from('projects').update({ cover_image_url: path, cover_image_position: 50, cover_image_zoom: 100 }).eq('id', projectId);
  const { data, error } = await (ours ? update.eq('cover_image_url', ours.path) : update.is('cover_image_url', null)).select('id');
  if (error) {
    console.error('keepRoomPhotos: cover not set', error);
    return;
  }
  if (data?.length) coverSet.set(projectId, { path, area });
}

/** Saves the photos on the room as Före. Answers how many could not be saved; nothing is written outside a real project. */
export async function keepRoomPhotos(room: FloorMapShape, files: File[]): Promise<number> {
  const projectId = useFloorMapStore.getState().currentProjectId;
  if (!projectId || !files.length || !keepsPhotos()) return 0;
  const roomId = await roomRowId(room, projectId);
  if (!roomId) return files.length;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return files.length;
  const { data: profile } = await supabase.from('profiles').select('id').eq('user_id', user.id).maybeSingle();
  if (!profile) return files.length;

  let failed = 0;
  let firstKept: string | null = null;
  for (const file of files) {
    const key = `${roomId}|${signature(file)}`;
    if (kept.has(key)) continue;
    kept.add(key);
    const body = await compressImage(file);
    const type = body.type || file.type || 'image/jpeg';
    const ext = type === 'image/jpeg' ? 'jpg' : type.split('/')[1] ?? 'jpg';
    const path = `projects/${projectId}/attachments/room/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: uploadError } = await supabase.storage.from('project-files').upload(path, body, { contentType: type });
    if (uploadError) {
      console.error('keepRoomPhotos: upload failed', uploadError);
      kept.delete(key);
      failed++;
      continue;
    }
    const listing = listingOf(file);
    const { error } = await supabase.from('photos').insert({
      linked_to_type: 'room',
      linked_to_id: roomId,
      url: path,
      caption: file.name,
      kind: 'before',
      source: listing ? 'listing' : 'upload',
      source_url: listing,
      mime_type: type,
      uploaded_by_user_id: profile.id,
    });
    if (error) {
      console.error('keepRoomPhotos: insert failed', error);
      kept.delete(key);
      await supabase.storage.from('project-files').remove([path]);
      failed++;
      continue;
    }
    if (!firstKept) firstKept = path;
  }
  if (firstKept) await coverFrom(projectId, room, firstKept);
  return failed;
}
