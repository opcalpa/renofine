/** Drawing on a tablet: two fingers move the view, one finger or the pencil draws, and the tool never sees a pinch. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTouchNavigation, SECOND_FINGER_MS } from '@/components/floormap/editor/touchNavigation';

type Ev = { evt: { pointerId: number; pointerType: string; x: number; y: number } };
const ev = (pointerId: number, x: number, y: number, pointerType = 'touch'): Ev => ({ evt: { pointerId, pointerType, x, y } });

function rig() {
  const log: string[] = [];
  let pointedAt: { x: number; y: number } | null = null;
  let view = { zoom: 1, panX: 0, panY: 0 };
  let pending: (() => void) | null = null;
  const nav = createTouchNavigation<Ev>({
    down: (e) => log.push(`down ${e.evt.pointerId} @${pointedAt?.x},${pointedAt?.y}`),
    move: (e) => log.push(`move ${e.evt.pointerId} @${pointedAt?.x},${pointedAt?.y}`),
    up: (e) => log.push(`up ${e.evt.pointerId}`),
    pointAt: (e) => (pointedAt = { x: e.evt.x, y: e.evt.y }),
    local: (e) => ({ x: e.evt.x, y: e.evt.y }),
    immediate: () => false,
    getView: () => view,
    setView: (v) => (view = { ...view, ...v }),
    minZoom: 0.1,
    maxZoom: 8,
    schedule: (fn, ms) => {
      assert.equal(ms, SECOND_FINGER_MS);
      pending = fn;
      return 1;
    },
    unschedule: () => (pending = null),
  });
  // The browser sets the stage's pointer for each event as it arrives.
  const send = (kind: 'onPointerDown' | 'onPointerMove' | 'onPointerUp', e: Ev) => {
    pointedAt = { x: e.evt.x, y: e.evt.y };
    nav[kind](e);
  };
  return { nav, send, log, view: () => view, wait: () => pending?.() };
}

test('a mouse and a pencil reach the tool at once', () => {
  const r = rig();
  r.send('onPointerDown', ev(1, 10, 10, 'mouse'));
  r.send('onPointerDown', ev(2, 20, 20, 'pen'));
  assert.deepEqual(r.log, ['down 1 @10,10', 'down 2 @20,20']);
});

test('a finger that drags draws from where it touched down, not from where it was noticed', () => {
  const r = rig();
  r.send('onPointerDown', ev(1, 100, 100));
  r.send('onPointerMove', ev(1, 103, 100)); // inside the slop: still waiting
  assert.deepEqual(r.log, []);
  r.send('onPointerMove', ev(1, 130, 100));
  r.send('onPointerUp', ev(1, 130, 100));
  assert.deepEqual(r.log, ['down 1 @100,100', 'move 1 @130,100', 'up 1']);
});

test('a tap reaches the tool as a press and a release at the same place', () => {
  const r = rig();
  r.send('onPointerDown', ev(1, 50, 60));
  r.send('onPointerUp', ev(1, 50, 60));
  assert.deepEqual(r.log, ['down 1 @50,60', 'up 1']);
});

test('a finger held still draws once the moment has passed', () => {
  const r = rig();
  r.send('onPointerDown', ev(1, 50, 60));
  r.wait();
  assert.deepEqual(r.log, ['down 1 @50,60']);
});

test('two fingers pinch and pan the view, and the tool never hears of them', () => {
  const r = rig();
  r.send('onPointerDown', ev(1, 100, 100));
  r.send('onPointerDown', ev(2, 200, 100));
  r.wait(); // the timer was cancelled: nothing happens
  r.send('onPointerMove', ev(2, 300, 100)); // spread from 100 to 200: zoom doubles
  assert.equal(r.view().zoom, 2);
  const afterPinch = r.view().panY;
  r.send('onPointerUp', ev(1, 100, 100));
  r.send('onPointerMove', ev(2, 310, 120)); // the finger left pans
  r.send('onPointerUp', ev(2, 310, 120));
  assert.deepEqual(r.log, []);
  assert.equal(r.view().panY - afterPinch, 20);
});

test('a hand resting on the screen while a finger draws is ignored', () => {
  const r = rig();
  r.send('onPointerDown', ev(1, 100, 100));
  r.send('onPointerMove', ev(1, 150, 100));
  r.send('onPointerDown', ev(2, 400, 400));
  r.send('onPointerMove', ev(2, 450, 450));
  r.send('onPointerUp', ev(2, 450, 450));
  r.send('onPointerUp', ev(1, 150, 100));
  assert.deepEqual(r.log, ['down 1 @100,100', 'move 1 @150,100', 'up 1']);
  assert.deepEqual(r.view(), { zoom: 1, panX: 0, panY: 0 });
});

test('after a pinch the next single finger draws again', () => {
  const r = rig();
  r.send('onPointerDown', ev(1, 100, 100));
  r.send('onPointerDown', ev(2, 200, 100));
  r.send('onPointerUp', ev(1, 100, 100));
  r.send('onPointerUp', ev(2, 200, 100));
  r.send('onPointerDown', ev(3, 10, 10));
  r.send('onPointerUp', ev(3, 10, 10));
  assert.deepEqual(r.log, ['down 3 @10,10', 'up 3']);
});
