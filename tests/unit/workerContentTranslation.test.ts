/** The worker's free text: every instruction goes to translation once, and comes back beside its original. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyWorkerRuntimeTranslations, NT_PREFIX, PN_PREFIX, WSM_PREFIX } from '@/lib/workerContentTranslation';

test('translations land beside the originals: object notes, the room’s notes, the wall’s material', () => {
  const data = {
    tasks: [{ messages: [], roomId: 'r', room: { planNotes: [{ text: 'Skydda parketten' }] } }],
    floorPlanObjects: [{ id: 'o', notes: 'Förbered el', finish: null }],
    wallSurfaces: [{ wallId: 'w', material: 'kakel', treatment: null }],
  };
  const tr = new Map([[NT_PREFIX + 'o', 'Przygotuj prąd'], [`${PN_PREFIX}r:0`, 'Chroń parkiet'], [WSM_PREFIX + 'w', 'płytki']]);
  const out = applyWorkerRuntimeTranslations(data, tr);
  assert.equal(out.floorPlanObjects[0].translatedNotes, 'Przygotuj prąd');
  assert.equal(out.floorPlanObjects[0].notes, 'Förbered el');
  assert.equal(out.tasks[0].room?.planNotes?.[0].translatedText, 'Chroń parkiet');
  assert.equal(out.wallSurfaces[0].translatedMaterial, 'płytki');
  assert.equal(out.wallSurfaces[0].translatedTreatment, null);
});
