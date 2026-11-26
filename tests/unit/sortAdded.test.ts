/**
 * Lägg in: what was added, sorted without a model. Only a camera photo is asked about.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jpegHasCameraMake, kindOf, onlyDrawings } from '../../src/components/floormap/import/sortAdded';

/** A minimal JPEG: SOI, an APP1 Exif segment whose IFD0 holds the given tags, then SOS. */
function jpeg(tags: number[], little = true): Uint8Array {
  const n = tags.length;
  const tiff = new Uint8Array(8 + 2 + n * 12 + 4);
  const v = new DataView(tiff.buffer);
  tiff.set(little ? [0x49, 0x49] : [0x4d, 0x4d], 0);
  v.setUint16(2, 42, little);
  v.setUint32(4, 8, little);
  v.setUint16(8, n, little);
  tags.forEach((tag, k) => v.setUint16(10 + k * 12, tag, little));
  const app1 = new Uint8Array([0xff, 0xe1, 0, 0, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]);
  const len = app1.length - 2;
  app1[2] = len >> 8;
  app1[3] = len & 0xff;
  return new Uint8Array([0xff, 0xd8, ...app1, 0xff, 0xda, 0, 2]);
}

test('a JPEG whose EXIF names a camera is a camera photo, in either byte order', () => {
  assert.equal(jpegHasCameraMake(jpeg([0x0100, 0x010f])), true);
  assert.equal(jpegHasCameraMake(jpeg([0x010f], false)), true);
  assert.equal(jpegHasCameraMake(jpeg([0x0100, 0x0112])), false);
  assert.equal(jpegHasCameraMake(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), false);
});

test('the sure needs no question; only a camera photo is unsure', () => {
  assert.equal(kindOf({ name: 'Layout rev A.pdf', type: 'application/pdf' }, false), 'drawing');
  assert.equal(kindOf({ name: 'Skärmavbild 2026-11-26.png', type: 'image/png' }, false), 'drawing');
  assert.equal(kindOf({ name: 'Kvitto Bauhaus.pdf', type: 'application/pdf' }, false), 'receipt');
  assert.equal(kindOf({ name: 'IMG_0258.HEIC', type: '' }, true), 'unsure');
  assert.equal(kindOf({ name: 'anteckningar.docx', type: 'application/msword' }, false), null);
});

test('nothing but drawings keeps the road as before', () => {
  const f = {} as File;
  assert.equal(onlyDrawings([{ file: f, kind: 'drawing' }, { file: f, kind: 'drawing' }]), true);
  assert.equal(onlyDrawings([{ file: f, kind: 'drawing' }, { file: f, kind: 'unsure' }]), false);
  assert.equal(onlyDrawings([]), false);
});
