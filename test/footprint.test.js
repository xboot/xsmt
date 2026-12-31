import { test } from 'node:test';
import assert from 'node:assert/strict';
import { footprintSize } from '../src/footprint.js';
import { boardView } from '../src/board.js';

test('explicit body and lead dimensions override family defaults', () => {
  const q = footprintSize('LQFP-64_L14-W14-P0.8-LS16');
  assert.deepEqual([q.length, q.width, q.boxWidth, q.pins], [14, 14, 16, 64]);
  const s = footprintSize('SOIC-8_L5-W4-P1.27-LS6', 90);
  assert.ok(Math.abs(s.boxWidth - 6) < 1e-8);
  assert.ok(Math.abs(s.boxHeight - 5) < 1e-8);
  assert.equal(s.pitch, 1.27);
});

test('size lookup is independent of reference, handles unknown and rotated chips', () => {
  const r = footprintSize('R0603', -90);
  assert.ok(Math.abs(r.boxWidth - 0.8) < 1e-8);
  assert.equal(r.boxHeight, 1.6);
  assert.equal(footprintSize('C0805').length, 2);
  assert.equal(footprintSize('IND-SMD_L2.5-W2.0').width, 2);
  assert.equal(footprintSize('CUSTOM-16').unknown, true);
});

test('preview draws both pin rows and preserves placement data', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  for (const [pkg, pins] of [['SOT-23-5_L3-W1.6-P0.95-LS2.8', 5], ['SOIC-8', 8], ['LQFP-44', 44]]) {
    const row = Object.freeze({ pkg, ref: 'U9', x: 5, y: -3, layer: 'Bottom', angle: 90 });
    view.load([row], false);
    view.draw([row], []);
    assert.match(svg.innerHTML, /translate\(5 3\)/);
    assert.equal(svg.innerHTML.match(/rx="0.03"/g).length, pins);
  }
});

test('focus centers and enlarges each row, fits groups and resets to the board', (t) => {
  const controls = {};
  globalThis.document = {
    querySelector: key => (controls[key] ??= {}),
  };
  t.after(() => { delete globalThis.document; });
  const svg = {
    clientWidth: 600, clientHeight: 450,
    setAttribute(key, value) { this[key] = value; },
  };
  const view = boardView(svg, () => {});
  const a = { x: -43, y: -11, angle: 90, pkg: 'R0603' };
  const b = { x: 35, y: 7, angle: 0, pkg: 'LQFP-44' };
  view.load([a, b], false);
  const original = svg.viewBox;
  const frame = () => svg.viewBox.split(' ').map(Number);
  const fullWidth = frame()[2];
  controls['#plus'].onclick();
  for (const row of [a, b, a]) {
    view.focus([row]);
    const [x, y, w, h] = frame();
    assert.ok(Math.abs(x + w / 2 - row.x) < 1e-8);
    assert.ok(Math.abs(y + h / 2 + row.y) < 1e-8);
    assert.ok(w < fullWidth);
  }
  view.focus([b, a]);
  const [x, y, w, h] = frame();
  assert.ok(x < a.x - 0.4 && x + w > b.x + 6);
  assert.ok(y < -b.y - 6 && y + h > -a.y + 0.8);
  controls['#fit'].onclick();
  assert.equal(svg.viewBox, original);
  assert.equal(controls['#scale'].textContent, '100%');
});
