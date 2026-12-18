import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, Check, MousePointer2, PenLine } from 'lucide-react';
import { getUnifiedObjectById } from '../objectLibrary';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { furnishFromPhotos, unfurnish } from './furnishRoom';
import { toast } from 'sonner';
import { placeByRelation, spotsByRelation } from './placeByRelation';
import { RowGroup } from '../details/panelParts';
import { fixturesToDraw, objectsInRoom, photoReminders, setPhotoReminders, strikePhotoFixture, strikePhotoThing, thingsToSetOut } from './applyPhotoProposal';

const RoomPhotosFlow = lazy(() => import('./RoomPhotosFlow').then((m) => ({ default: m.RoomPhotosFlow })));

/**
 * The room panel's line for Foton fyller rummet on the desktop: fill this room from photos, and find the
 * furniture the photos put in the middle of it, waiting to be moved into place.
 */
export function RoomPhotosSection({ room }: { room: FloorMapShape }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // Re-read on every shape change: an object moved out of the room stops counting.
  useFloorMapStore((s) => s.shapes);
  const fromPhotos = objectsInRoom(room).filter((s) => (s.metadata as { source?: string } | undefined)?.source === 'room-photos');
  const name = room.name?.trim();
  const reminders = photoReminders(room);
  const toSetOut = thingsToSetOut(room);
  const fixtures = fixturesToDraw(room);
  // The ones the drawing itself has a place for (fläkt över hällen, ugn under, överskåp över raden): one press.
  const spots = fixtures.length ? spotsByRelation(room) : [];
  const thingName = (id: string) => {
    const def = getUnifiedObjectById(id);
    return def ? t(def.nameKey, def.name) : id;
  };
  const what = (k: string) => (k === 'glass_partition' ? t('photos.glass', 'glasparti') : t('photos.balconyDoor', 'balkongdörr'));
  // What waits on you here: each thing to set out, to draw in, or to tick off once drawn (Carl 17 dec: a count on
  // the closed group, like a notification). The furniture already set out as a suggestion is there, it does not wait.
  const waiting = toSetOut.length + fixtures.length + reminders.length;
  const fill = name && (
    <button
      type="button"
      className="flex items-center gap-2 text-left text-primary hover:underline"
      title={t('photos.fillThisRoom', 'Fyll rummet med foton: golv, väggar, tak och möbler')}
      onClick={() => setOpen(true)}
      data-testid="room-photos-desktop-open"
    >
      <Camera className="h-3.5 w-3.5 shrink-0" />
      {t('photos.fillThisRoomShort', 'Fyll rummet med foton')}
    </button>
  );
  const flow = open && name && (
    <Suspense fallback={null}>
      <RoomPhotosFlow onClose={() => setOpen(false)} presetRoom={name} />
    </Suspense>
  );
  // The flow is a portal; it stays first so it keeps its state when finishing it fills the room and the section below
  // turns into the folded group (code review 18 dec: the done screen closed as it opened).
  return (
    <>
      {flow}
      {sectionBody()}
    </>
  );

  function sectionBody() {
  // Nothing from the photos yet: only the way to fill the room from them.
  if (!waiting && !fromPhotos.length)
    return (
      <div className="flex flex-col gap-1 border-b px-4 py-2.5 text-xs" data-testid="room-photos-section">
        {fill}
      </div>
    );
  const summary = [
    toSetOut.length ? t('photos.toSetOutCount', '{{count}} att ställa ut', { count: toSetOut.length }) : null,
    fixtures.length + reminders.length ? t('photos.toDrawCount', '{{count}} att rita in', { count: fixtures.length + reminders.length }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <RowGroup title={t('photos.groupTitle', 'Från fotona')} testId="room-photos-group" fold={{ key: 'photos', count: waiting, summary }}>
    <div className="flex flex-col gap-1 px-4 py-2.5 text-xs" data-testid="room-photos-section">
      {fromPhotos.length > 0 && (
        <div className="flex items-center gap-2 text-gray-700" data-testid="room-photos-furnishing">
          <MousePointer2 className="h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">{t('photos.furnishedShort', { count: fromPhotos.length, defaultValue_one: '1 möbel från fotona, utställd som förslag', defaultValue_other: '{{count}} möbler från fotona, utställda som förslag' })}</span>
          <button type="button" className="shrink-0 text-primary hover:underline" onClick={() => useFloorMapStore.getState().setSelectedShapeIds(fromPhotos.map((s) => s.id))} data-testid="room-photos-select">
            {t('photos.selectThem', 'Markera')}
          </button>
          <button type="button" className="shrink-0 text-gray-500 hover:text-gray-900" onClick={() => unfurnish(room)} title={t('photos.unfurnishHint', 'Tar bort möblerna fotona ställde ut. De finns kvar i listan att ställa ut själv. Går att ångra.')} data-testid="room-photos-unfurnish">
            {t('photos.unfurnish', 'Ta bort')}
          </button>
        </div>
      )}
      {toSetOut.length > 0 && (
        <div className="flex flex-col gap-1" data-testid="room-photos-things">
          <div className="flex items-center gap-2">
            <span className="flex-1 text-gray-500">{t('photos.toSetOutTitle', 'Att ställa ut där de står')}</span>
            <button
              type="button"
              className="shrink-0 text-primary hover:underline"
              onClick={() => {
                if (furnishFromPhotos(room) === 0) toast(t('photos.furnishNone', 'Inget fick plats utan att stå i vägen. Ställ ut dem en och en.'));
              }}
              data-testid="room-photos-furnish"
            >
              {t('photos.furnishAll', 'Ställ ut alla')}
            </button>
          </div>
          {toSetOut.map((thing) => (
            <div key={thing.libraryId} className="flex items-center gap-2 text-gray-700" data-testid="room-photos-thing">
              <span className="flex-1 truncate">{thing.count > 1 ? `${thingName(thing.libraryId)} × ${thing.count}` : thingName(thing.libraryId)}</span>
              <button
                type="button"
                className="shrink-0 text-primary hover:underline"
                title={t('photos.setOut', 'Ställ ut (klicka i planen där den står)')}
                onClick={() => useFloorMapStore.getState().setPendingObjectId(thing.libraryId)}
                data-testid="room-photos-set-out"
              >
                {t('photos.setOutShort', 'Ställ ut')}
              </button>
              <button type="button" className="shrink-0 text-gray-500 hover:text-gray-900" onClick={() => strikePhotoThing(room, thing.libraryId)} data-testid="room-photos-strike">
                {t('photos.strike', 'Stryk')}
              </button>
            </div>
          ))}
        </div>
      )}
      {(reminders.length > 0 || fixtures.length > 0) && (
        // One heading, then one line per thing to draw, with a tick to clear it (Carl 30 nov: the sentence
        // beside a narrow "Ritat" column read badly).
        <div className="flex flex-col gap-1" data-testid="room-photos-reminders">
          <span className="text-gray-500">{t('photos.toDrawTitle', 'Att rita in')}</span>
          {spots.length > 0 && (
            <button
              type="button"
              className="self-start text-primary hover:underline"
              title={t('photos.placeByRelationHint', 'Fläkten över hällen, ugnen under den, överskåpen över raden av underskåp. Går att ångra.')}
              onClick={() => {
                const n = placeByRelation(room);
                if (n) toast.success(t('photos.placeByRelationDone', '{{count}} saker inlagda där de hör hemma', { count: n }));
              }}
              data-testid="room-photos-place-by-relation"
            >
              {t('photos.placeByRelation', 'Lägg in {{count}} där de hör hemma', { count: spots.length })}
            </button>
          )}
          {/* What the phone said is drawn on the desktop: offered here until the room has it (kort photos-fixtures-to-desktop). */}
          {fixtures.map((thing) => (
            <div key={thing.libraryId} className="flex items-center gap-2 text-gray-700" data-testid="room-photos-fixture">
              <PenLine className="h-3.5 w-3.5 shrink-0 text-gray-400" />
              <span className="flex-1 truncate">{thing.count > 1 ? `${thingName(thing.libraryId)} × ${thing.count}` : thingName(thing.libraryId)}</span>
              <button
                type="button"
                className="shrink-0 text-primary hover:underline"
                title={t('photos.drawFixture', 'Lägg in (klicka i planen där den sitter)')}
                onClick={() => useFloorMapStore.getState().setPendingObjectId(thing.libraryId)}
                data-testid="room-photos-fixture-add"
              >
                {t('photos.drawFixtureShort', 'Lägg in')}
              </button>
              <button type="button" className="shrink-0 text-gray-500 hover:text-gray-900" onClick={() => strikePhotoFixture(room, thing.libraryId)} data-testid="room-photos-fixture-strike">
                {t('photos.strike', 'Stryk')}
              </button>
            </div>
          ))}
          {reminders.map((r, i) => {
            const line = [what(r.kind), r.toRoom ? t('photos.towards', 'Mot {{room}}', { room: r.toRoom }).toLowerCase() : null, r.where].filter(Boolean).join(', ');
            return (
              <div key={`${r.kind}:${r.toRoom}`} className="flex items-start gap-2 text-gray-700" data-testid="room-photos-reminder">
                <PenLine className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
                <span className="flex-1">{line.charAt(0).toUpperCase() + line.slice(1)}</span>
                <button
                  type="button"
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-900"
                  title={t('photos.reminderDone', 'Ritat (klicka = ta bort påminnelsen)')}
                  aria-label={t('photos.reminderDone', 'Ritat (klicka = ta bort påminnelsen)')}
                  onClick={() => setPhotoReminders(room, reminders.filter((_, j) => j !== i))}
                  data-testid="room-photos-reminder-done"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {fill}
    </div>
    </RowGroup>
  );
}
}
