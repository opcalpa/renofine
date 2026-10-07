/**
 * Files tab and import, the pure decisions behind skiva 4–6
 * (docs/filer-granska-byggplan-2026-10.md): what a typed folder name becomes
 * in storage, and that a receipt archived at read time is still found by
 * Genomför after the review moved it.
 */
import { test, expect } from '@playwright/test';
import { cleanFolderName } from '../src/components/project/files/folderName';
import { withMovedPurchasePaths, type ImportSession } from '../src/services/agent/importSession';

test.describe('cleanFolderName', () => {
  test('folds å/ä/ö — storage refuses non-ASCII keys', () => {
    expect(cleanFolderName('Kvittolåda')).toBe('Kvittolada');
    expect(cleanFolderName('Ärende/Öst')).toBe('Arende-Ost');
  });

  test('keeps spaces and brackets, drops leading dots and symbols', () => {
    expect(cleanFolderName('  Bad (2026)  ')).toBe('Bad (2026)');
    expect(cleanFolderName('..dold')).toBe('dold');
    expect(cleanFolderName('€')).toBe('');
  });
});

test.describe('withMovedPurchasePaths', () => {
  const session = {
    proposals: [
      {
        id: 'p1',
        action: {
          type: 'import_purchase',
          storagePath: 'projects/p/Kvitton/1-a.jpg',
          extraPages: [{ attachmentKey: 'k2', fileName: 'b.jpg', storagePath: 'projects/p/Kvitton/2-b.jpg' }],
        },
      },
      { id: 'p2', action: { type: 'create_room', name: 'Kök' } },
    ],
  } as unknown as ImportSession;

  test('a receipt moved in the review is found where it went, pages too', () => {
    const moved = withMovedPurchasePaths(
      session,
      new Map([
        ['projects/p/Kvitton/1-a.jpg', 'projects/p/Arkiv/1-a.jpg'],
        ['projects/p/Kvitton/2-b.jpg', 'projects/p/Arkiv/2-b.jpg'],
      ]),
    );
    const action = moved.proposals[0].action as { storagePath: string; extraPages: { storagePath: string }[] };
    expect(action.storagePath).toBe('projects/p/Arkiv/1-a.jpg');
    expect(action.extraPages[0].storagePath).toBe('projects/p/Arkiv/2-b.jpg');
    expect(moved.proposals[1]).toBe(session.proposals[1]);
  });

  test('no moves leaves the session untouched', () => {
    expect(withMovedPurchasePaths(session, new Map())).toBe(session);
  });
});
