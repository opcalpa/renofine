/**
 * A dropped folder is read to its last file, and a zip is a folder.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { readDroppedItems } from '../../src/lib/dropTree';
import { isZip, unzip } from '../../src/lib/unzip';

test('a folder of 250 files is read whole: Chrome hands out a hundred at a time', async () => {
  const files = Array.from({ length: 250 }, (_, i) => ({ isFile: true, isDirectory: false, name: `${i}.jpg`, file: (ok: (f: File) => void) => ok(new File(['x'], `${i}.jpg`)) }));
  const folder = {
    isFile: false, isDirectory: true, name: 'Hemmet',
    createReader: () => {
      let at = 0;
      return { readEntries: (ok: (e: unknown[]) => void) => ok(files.slice(at, (at += 100))) };
    },
  };
  const got = await readDroppedItems({ items: [{ webkitGetAsEntry: () => folder }], files: [] } as unknown as DataTransfer);
  assert.equal(got.length, 250);
  assert.equal(got[249].relativePath, 'Hemmet/249.jpg');
});

interface Entry { name: string; body: string; method?: 0 | 8; says?: number; flags?: number }
function zipOf(entries: Entry[]): File {
  const parts: Uint8Array[] = [];
  const dir: Uint8Array[] = [];
  let at = 0;
  for (const e of entries) {
    const name = new TextEncoder().encode(e.name);
    const raw = new TextEncoder().encode(e.body);
    const data = e.method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(26, name.length, true);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(8, e.flags ?? 0, true);
    central.setUint16(10, e.method ?? 0, true);
    central.setUint32(20, data.length, true);
    central.setUint32(24, e.says ?? raw.length, true);
    central.setUint16(28, name.length, true);
    central.setUint32(42, at, true);
    parts.push(new Uint8Array(local.buffer), name, data);
    dir.push(new Uint8Array(central.buffer), name);
    at += 30 + name.length + data.length;
  }
  const size = dir.reduce((n, d) => n + d.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, at, true);
  return new File([...parts, ...dir, new Uint8Array(end.buffer)] as BlobPart[], 'hemmet.zip');
}

test('a zip opens to its files with their folders, packed or not, without the shadow files of macOS', async () => {
  const { files, failed } = await unzip(zipOf([
    { name: 'Hemmet/', body: '' },
    { name: 'Hemmet/Kök/1.jpg', body: 'köksbild'.repeat(50), method: 8 },
    { name: 'Hemmet/plan.pdf', body: 'plan' },
    { name: '__MACOSX/Hemmet/._plan.pdf', body: 'skugga' },
    { name: 'Hemmet/.DS_Store', body: 'x' },
  ]));
  assert.equal(failed, 0);
  assert.deepEqual(files.map((f) => f.relativePath), ['Hemmet/Kök/1.jpg', 'Hemmet/plan.pdf']);
  assert.deepEqual(files.map((f) => f.file.type), ['image/jpeg', 'application/pdf']);
  assert.equal(await files[0].file.text(), 'köksbild'.repeat(50));
});

test('a locked file, and one larger than it says, are left out and counted; the rest come in', async () => {
  const error = console.error;
  console.error = () => {};
  const { files, failed } = await unzip(zipOf([
    { name: 'låst.jpg', body: 'x', flags: 1 },
    { name: 'bomb.jpg', body: 'a'.repeat(5000), method: 8, says: 10 },
    { name: 'bra.jpg', body: 'bra' },
  ]));
  console.error = error;
  assert.equal(failed, 2);
  assert.deepEqual(files.map((f) => f.file.name), ['bra.jpg']);
  await assert.rejects(unzip(new File(['inte en zip'], 'x.zip')));
  assert.equal(isZip({ name: 'Bilder.ZIP' }), true);
});
