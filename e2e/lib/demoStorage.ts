/**
 * The demo project holds no files since 18 Oct, so a test that needs a picture
 * or a PDF in the project's storage answers for storage itself: the listing
 * names the files, a signature points back at the same route, and fetching the
 * signed URL returns the fixture's bytes.
 */
import fs from 'node:fs';
import type { Page } from '@playwright/test';

export interface StoredFile {
  /** The object's name as an upload stores it (time stamp in front). */
  name: string;
  /** Fixture on disk, relative to the project root. */
  fixture: string;
  mimetype: string;
}

export async function serveProjectFiles(page: Page, files: StoredFile[]): Promise<void> {
  const byName = new Map(files.map((f) => [f.name, { ...f, body: fs.readFileSync(f.fixture) }]));

  await page.route('**/storage/v1/object/list/project-files', async (route) => {
    const { prefix } = route.request().postDataJSON() as { prefix: string };
    const top = prefix.split('/').filter(Boolean).length === 2;
    await route.fulfill({
      json: top ? files.map((f, i) => ({ name: f.name, id: `f${i}`, metadata: { mimetype: f.mimetype } })) : [],
    });
  });

  await page.route('**/storage/v1/object/sign/project-files/**', async (route) => {
    const path = new URL(route.request().url()).pathname.split('/object/sign/')[1];
    if (route.request().method() === 'POST') {
      await route.fulfill({ json: { signedURL: `/object/sign/${path}?token=e2e` } });
      return;
    }
    const file = byName.get(decodeURIComponent(path.split('/').pop() ?? ''));
    if (!file) {
      await route.fulfill({ status: 404, json: { error: 'not found' } });
      return;
    }
    await route.fulfill({ body: file.body, contentType: file.mimetype });
  });
}
