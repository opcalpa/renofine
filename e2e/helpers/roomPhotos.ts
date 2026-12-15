/**
 * The photos Foton fyller rummet keeps on a throwaway project's rooms (photos-kept-as-before-2026-12-15): the rows
 * point at rooms without a foreign key and the files live in storage, so neither goes with the project. The upload
 * runs after the save at Klart, so it may land after the test's last step: wait until no new one has come for a
 * moment, then remove every kept photo under the project's folder.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

const kept = async (sb: SupabaseClient, projectId: string) =>
  (await sb.from('photos').select('id, url').like('url', `projects/${projectId}/attachments/room/%`)).data ?? [];

export async function removeKeptRoomPhotos(sb: SupabaseClient, projectId: string): Promise<void> {
  let photos = await kept(sb, projectId);
  for (let quiet = 0; quiet < 3; ) {
    await new Promise((r) => setTimeout(r, 1000));
    const now = await kept(sb, projectId);
    quiet = now.length === photos.length ? quiet + 1 : 0;
    photos = now;
  }
  if (!photos.length) return;
  await sb.storage.from('project-files').remove(photos.map((p: { url: string }) => p.url));
  await sb.from('photos').delete().in('id', photos.map((p: { id: string }) => p.id));
}
