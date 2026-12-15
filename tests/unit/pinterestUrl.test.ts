import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePinterestPinUrl } from '@/services/pinterestUrl';

test('a pin address on any Pinterest domain becomes the pin on pinterest.com', () => {
  assert.equal(parsePinterestPinUrl('https://www.pinterest.se/pin/123456789/'), 'https://www.pinterest.com/pin/123456789/');
  assert.equal(parsePinterestPinUrl('pinterest.com/pin/42'), 'https://www.pinterest.com/pin/42/');
});

test('a pin.it short link from the phone is kept for the server to follow', () => {
  assert.equal(parsePinterestPinUrl('https://pin.it/3xYzAbC'), 'https://pin.it/3xYzAbC');
  assert.equal(parsePinterestPinUrl('pin.it/3xYzAbC/'), 'https://pin.it/3xYzAbC');
});

test('what is not a pin is refused', () => {
  assert.equal(parsePinterestPinUrl('https://www.pinterest.com/carl/kok/'), null);
  assert.equal(parsePinterestPinUrl('https://evil.example/?x=pinterest'), null);
  assert.equal(parsePinterestPinUrl('https://pin.it/'), null);
  assert.equal(parsePinterestPinUrl('https://notpin.it/abc'), null);
});
