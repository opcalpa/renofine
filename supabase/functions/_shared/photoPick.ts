/**
 * Which of a home's photos are worth reading (BACKLOG folder-picks-the-best-photos-2026-12-16): many small
 * pictures in one call, and for each only what a small picture can answer: which room on the plan, and how much
 * of it shows. Choosing is not the model's job: src/components/floormap/photos/pick/choosePhotos.ts does that from these
 * answers. The edge function `pick-room-photos` and `evals/run-photo-pick.mjs` both read this file.
 *
 * Plain TypeScript without Deno imports: Node strips the types when the eval imports it.
 */
import type { PlanRoomForPhotos } from './roomPhotos.ts';

/** How much of a room the photo shows. "none": not a room in the home at all. */
export const PHOTO_SHOWS = ['room', 'part', 'detail', 'none'] as const;
export type PhotoShows = (typeof PHOTO_SHOWS)[number];

export interface PhotoPick {
  n: number;
  room: string;
  shows: PhotoShows;
}

/** Long side of a small picture: the room and its furniture tell, and thirty cost what two whole photos do. */
export const PICK_SIDE = 512;
export const PICK_BATCH = 30;
export const PHOTO_PICK_MODEL = 'claude-sonnet-5-5';

export interface PickPhoto {
  /** A JPEG at PICK_SIDE, base64. */
  image: string;
  /** The folder it lay in ("Kök"), when the owner has sorted them. */
  folder?: string;
}

const SCHEMA = {
  type: 'object',
  properties: {
    photos: {
      type: 'array',
      description: 'One answer per photo, in order.',
      items: {
        type: 'object',
        properties: {
          n: { type: 'integer', description: 'The number of the photo' },
          room: { type: 'string', description: 'The plan room the photo is taken IN (exact name from the list), or "okänt"' },
          shows: {
            enum: PHOTO_SHOWS,
            description:
              'room = an overview, at least two walls or most of the floor; part = one wall, a corner or a group of furniture; detail = a close-up of one thing; none = not a room in this home (the facade, the stairwell, the yard, the street, a person, a document)',
          },
        },
        required: ['n', 'room', 'shows'],
        additionalProperties: false,
      },
    },
  },
  required: ['photos'],
  additionalProperties: false,
};

export function buildPhotoPickSystem(rooms: PlanRoomForPhotos[]): string {
  const plan = rooms.map((r) => `- ${r.name}: ${r.areaM2} m²${r.drawn.length ? `, ritat: ${r.drawn.join(', ')}` : ''}`).join('\n');
  return `You sort small photos of one home by the room they were taken in. The home's plan holds these rooms:
${plan || '- (no rooms drawn yet)'}

For every photo, say which plan room the camera stands in and how much of that room shows.
- The photos are of the same home: the same sofa, window or wallpaper in two photos means the same room. Look at all of them before you answer.
- Match a room by what it holds and its size, not only by its name.
- A room only seen through a door is not the room the photo is taken in.
- A folder name given by the owner that fits a plan room outweighs what you think you see.
- When no plan room fits, or two fit equally, answer "okänt".
Answer once for every photo.`;
}

export function photoPickRequest(model: string, rooms: PlanRoomForPhotos[], photos: PickPhoto[]) {
  return {
    model,
    max_tokens: 8000,
    system: buildPhotoPickSystem(rooms),
    output_config: { format: { type: 'json_schema', schema: SCHEMA } },
    messages: [
      {
        role: 'user',
        content: [
          ...photos.flatMap((p, i) => [
            { type: 'text', text: `Photo ${i + 1}${p.folder ? ` (in the folder "${p.folder}")` : ''}:` },
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: p.image } },
          ]),
          { type: 'text', text: `Sort all ${photos.length} photos.` },
        ],
      },
    ],
  };
}

/** The answer by photo, whatever order it came in; a photo without an answer is unknown, never dropped. */
export function picksInOrder(raw: unknown, count: number, roomNames: string[]): PhotoPick[] {
  const list = Array.isArray((raw as { photos?: unknown })?.photos) ? (raw as { photos: PhotoPick[] }).photos : [];
  const byN = new Map(list.map((p) => [p?.n, p]));
  return Array.from({ length: count }, (_, i) => {
    const p = byN.get(i + 1);
    const shows = p && PHOTO_SHOWS.includes(p.shows) ? p.shows : 'part';
    return { n: i + 1, room: p && roomNames.includes(p.room) && shows !== 'none' ? p.room : 'okänt', shows };
  });
}
