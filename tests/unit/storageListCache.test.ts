/** One storage listing per folder, shared (card storage-list-disk-io-2026-11-09). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installStorageListCache, clearStorageListCache } from '@/lib/storageListCache';

const files = [
  { name: 'b.jpg', id: '2', created_at: '2026-11-02' },
  { name: 'a.jpg', id: '1', created_at: '2026-11-03' },
  { name: 'c.pdf', id: '3', created_at: '2026-11-01' },
];

function fakeStorage() {
  const calls: Array<{ path?: string; options?: unknown }> = [];
  const storage = {
    from: (_bucket: string) => ({
      list: async (path?: string, options?: unknown) => {
        calls.push({ path, options });
        return { data: files, error: null };
      },
      upload: async () => ({ data: { path: 'x' }, error: null }),
    }),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  installStorageListCache(storage as any);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { storage: storage as any, calls };
}

test('components asking for the same folder at once share one listing, each with its own sort and limit', async () => {
  clearStorageListCache();
  const { storage, calls } = fakeStorage();
  const [newest, oldest, byName] = await Promise.all([
    storage.from('project-files').list('projects/p', { limit: 2, sortBy: { column: 'created_at', order: 'desc' } }),
    storage.from('project-files').list('projects/p', { limit: 50, sortBy: { column: 'created_at', order: 'asc' } }),
    storage.from('project-files').list('projects/p'),
  ]);
  assert.equal(calls.length, 1);
  assert.deepEqual(newest.data.map((f: { name: string }) => f.name), ['a.jpg', 'b.jpg']);
  assert.deepEqual(oldest.data.map((f: { name: string }) => f.name), ['c.pdf', 'b.jpg', 'a.jpg']);
  assert.deepEqual(byName.data.map((f: { name: string }) => f.name), ['a.jpg', 'b.jpg', 'c.pdf']);
});

test('an upload clears the bucket, so the next listing sees the new file', async () => {
  clearStorageListCache();
  const { storage, calls } = fakeStorage();
  await storage.from('project-files').list('projects/p');
  await storage.from('project-files').list('projects/p');
  assert.equal(calls.length, 1);
  await storage.from('project-files').upload('projects/p/d.jpg', new Uint8Array());
  await storage.from('project-files').list('projects/p');
  assert.equal(calls.length, 2);
});

test('a search goes to the server as asked', async () => {
  clearStorageListCache();
  const { storage, calls } = fakeStorage();
  await storage.from('project-files').list('projects/p', { search: 'a' });
  await storage.from('project-files').list('projects/p', { search: 'a' });
  assert.equal(calls.length, 2);
});
