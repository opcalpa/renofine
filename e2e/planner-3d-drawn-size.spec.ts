/**
 * What 3D draws after a change is what it draws from scratch (Carl 16 dec: a round table made square in 3D filled the
 * whole view, the circle's scale stayed on the box). Every sort in the library stands in one scene and is changed in
 * place, one choice after another; then the scene is opened anew and each thing must fill the same space.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });

type Size = { x: number; y: number; z: number };
type Scene = { counts: () => { objects: number }; drawnOf: (id: string) => Size | null };

const view = async (page: Page, to: 'view-3d' | 'view-plan') => {
  await page.getByTestId('view-switch').click();
  await page.getByTestId(to).click();
};

/** One choice at a time, as the rows in Detaljer write them; what a sort has no use for changes nothing. */
const CHANGES: Record<string, Record<string, unknown>> = {
  rund: { form: 'round' },
  kantig: { form: 'square' },
  halvrund: { form: 'half' },
  kvartsrund: { form: 'quarter' },
  ror: { form: 'tube' },
  vinkel: { form: 'angle' },
  'ingen form': { form: undefined },
  storre: { customWidthMM: 1500, customDepthMM: 700 },
  mindre: { customWidthMM: 500, customDepthMM: 400 },
  'egen storlek borta': { customWidthMM: undefined, customDepthMM: undefined },
  ben: { legsMM: 150 },
  sockel: { legsMM: undefined, plinthMM: 100 },
  'utan sockel': { plinthMM: 0 },
  'sockel borta': { plinthMM: undefined },
  lador: { front: 'drawers' },
  luckor: { front: 'doors', hinge: 'left' },
  kupa: { lampShade: 'cone' },
  plafond: { lampShade: 'plafond' },
  'lampa borta': { lampShade: undefined, front: undefined, hinge: undefined },
  trappa: { stairTurn: 'left' },
  'trappa borta': { stairTurn: undefined },
};

test('varje sak i biblioteket ritas lika stor i 3D efter en ändring som när vyn öppnas på nytt', async ({ page }) => {
  test.setTimeout(400000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page, { blank: true });
  const placed = await page.evaluate(async () => {
    const path = '/src/components/floormap/objectLibrary/catalog.ts';
    const { ALL_OBJECTS } = (await import(/* @vite-ignore */ path)) as { ALL_OBJECTS: { id: string }[] };
    return ALL_OBJECTS.map((d, i) => {
      const s = window.__rfEditorDebug!.execute('object.place', { definitionId: d.id, center: { x: 400 + (i % 14) * 400, y: 400 + Math.floor(i / 14) * 400 } }) as { id: string } | null;
      return { def: d.id, id: s?.id ?? '' };
    }).filter((p) => p.id);
  });
  expect(placed.length).toBeGreaterThan(80);

  const change = (patch: Record<string, unknown>, keys: string[]) =>
    page.evaluate(
      async ({ ids, patch, keys }) => {
        const path = '/src/components/floormap/editor/core/commands.ts', storePath = '/src/components/floormap/store.ts';
        const { execute } = await import(/* @vite-ignore */ path);
        const { useFloorMapStore } = await import(/* @vite-ignore */ storePath);
        const shapes = useFloorMapStore.getState().shapes as { id: string; metadata?: object }[];
        // `undefined` does not cross into the page: every key is named, the missing ones are cleared.
        const full = Object.fromEntries(keys.map((k) => [k, patch[k]]));
        execute('shapes.update', { label: 'e2e', changes: ids.map((id) => ({ id, updates: { metadata: { ...shapes.find((s) => s.id === id)?.metadata, ...full } } })) });
      },
      { ids: placed.map((p) => p.id), patch, keys },
    );
  const drawn = () =>
    page.evaluate((ids) => {
      const s = (window as unknown as { __rf3dScene: Scene }).__rf3dScene;
      return ids.map((id) => s.drawnOf(id));
    }, placed.map((p) => p.id));
  const ready = async () => {
    await expect.poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: Scene }).__rf3dScene?.counts().objects ?? 0), { timeout: 30000 }).toBeGreaterThan(80);
    await page.waitForTimeout(800);
  };

  const wrong: string[] = [];
  await view(page, 'view-3d');
  await ready();
  for (const [name, patch] of Object.entries(CHANGES)) {
    await change(patch, Object.keys(patch));
    await page.waitForTimeout(400);
    const after = await drawn();
    await view(page, 'view-plan');
    await view(page, 'view-3d');
    await ready();
    const anew = await drawn();
    placed.forEach((p, i) => {
      const a = after[i], b = anew[i];
      const same = !a || !b ? a === b : Math.abs(a.x - b.x) <= 2 && Math.abs(a.y - b.y) <= 2 && Math.abs(a.z - b.z) <= 2;
      if (!same) wrong.push(`${name}: ${p.def} ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
      if (b && Math.max(b.x, b.y, b.z) > 8000) wrong.push(`${name}: ${p.def} är ${JSON.stringify(b)} mm`);
    });
  }
  expect(wrong).toEqual([]);
  expect(errors).toEqual([]);
});
