import { test } from 'node:test';
import assert from 'node:assert/strict';
import { footprintSize } from '../src/footprint.js';
import { boardView } from '../src/board.js';
import { demo } from '../src/demo.js';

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
    view.load([row]);
    view.draw([row], []);
    assert.match(svg.innerHTML, /translate\(5 3\)/);
    assert.equal(svg.innerHTML.match(/rx="0.03"/g).length, pins);
  }
});

test('focus leaves visible parts in place and centers clipped selections without zooming', (t) => {
  const controls = {};
  globalThis.document = {
    querySelector: key => (controls[key] ??= {}),
  };
  t.after(() => { delete globalThis.document; });
  const svg = {
    clientWidth: 600, clientHeight: 450,
    querySelector() { return null; },
    setAttribute(key, value) { this[key] = value; },
  };
  const view = boardView(svg, () => {});
  const a = { x: -43, y: -11, angle: 90, pkg: 'R0603' };
  const b = { x: 35, y: 7, angle: 0, pkg: 'LQFP-44' };
  const frame = () => svg.viewBox.split(' ').map(Number);
  const c = { x: 20, y: 14, angle: 0, pkg: 'R0603' };
  view.load([a, b, c]);
  const original = svg.viewBox;
  for (const group of [[a], [b], [a, c]]) {
    view.focus(group);
    assert.equal(svg.viewBox, original);
  }

  controls['#plus'].onclick();
  controls['#plus'].onclick();
  // SVG has extra vertical space beyond its numeric viewBox on this wide board.
  assert.ok(-c.y < frame()[1]);
  const tallerViewport = svg.viewBox;
  view.focus([c]);
  assert.equal(svg.viewBox, tallerViewport);
  controls['#minus'].onclick();
  const zoomed = svg.viewBox;
  const size = frame().slice(2);
  view.focus([c]);
  assert.equal(svg.viewBox, zoomed);

  // The center is visible, but the right edge of the package is clipped.
  const [left, , width] = frame();
  assert.ok(b.x < left + width && b.x + 6 > left + width);
  view.focus([b]);
  const centered = svg.viewBox;
  assert.ok(Math.abs(frame()[0] + size[0] / 2 - b.x) < 1e-8);
  assert.ok(Math.abs(frame()[1] + size[1] / 2 + b.y) < 1e-8);
  view.focus([b, c]);
  assert.equal(svg.viewBox, centered);

  view.focus([a]);
  assert.ok(Math.abs(frame()[0] + size[0] / 2 - a.x) < 1e-8);
  view.focus([b, c]);
  const [x, y, w, h] = frame();
  assert.ok(Math.abs(x + w / 2 - (19.2 + 41) / 2) < 1e-8);
  assert.ok(Math.abs(y + h / 2 - (-14.4 - 1) / 2) < 1e-8);
  assert.deepEqual([w, h], size);
  assert.equal(controls['#scale'].textContent, '125%');
  controls['#fit'].onclick();
  assert.equal(svg.viewBox, original);
  assert.equal(controls['#scale'].textContent, '100%');
});

test('estimated board stays fixed across filters and keeps DNP and selection distinct', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  const rows = demo();
  view.load(rows);
  view.draw(rows, [rows.find(r => r.dnp)]);
  assert.equal(svg.innerHTML.match(/data-index=/g).length, rows.length);
  assert.equal(svg.innerHTML.match(/fill="url\(#dnp-hatch\)"/g).length, rows.filter(r => r.dnp).length);
  for (const id of ['dnp-hatch', 'dnp-hover', 'dnp-selected'])
    assert.ok(svg.innerHTML.includes(`<pattern id="${id}" patternUnits="userSpaceOnUse"`));
  assert.match(svg.innerHTML, /class="top dnp highlight"/);
  assert.match(svg.innerHTML, /class="bottom dnp "/);
  assert.doesNotMatch(svg.innerHTML, /<path|<circle/);
  const board = svg.innerHTML.match(/<rect class="pcb"[^>]*>/)[0];
  for (const filtered of [rows.slice(0, 1), []]) {
    view.draw(filtered, []);
    assert.ok(svg.innerHTML.startsWith(board));
    assert.equal((svg.innerHTML.match(/data-index=/g) || []).length, filtered.length);
  }
});

test('unknown footprints use a centered marker and persistent legend', (t) => {
  const legend = { hidden: false, icon: {} };
  globalThis.document = {
    querySelector: key => key === '#unknown-legend svg' ? legend.icon : key === '#unknown-legend' ? legend : {},
  };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  const part = { ref: 'U7', pkg: 'Custom', x: 3, y: -4, angle: 90, layer: 'Top' };
  const known = { ...part, ref: 'R8', pkg: 'R0603', x: 10 };
  view.load([part, known]);
  view.draw([part], []);
  assert.equal(legend.hidden, false);
  assert.match(svg.innerHTML, /class="top .*translate\(3 4\)/);
  assert.match(svg.innerHTML, /rotate\(-90\).*<rect class="placeholder"/);
  assert.match(svg.innerHTML, /class="placeholder".*width="2" height="1"/);
  const pattern = svg.innerHTML.match(/stroke-dasharray="([^"]+)"/)[1];
  assert.equal(pattern.split(' ').length, 4);
  assert.ok(legend.icon.innerHTML.includes(pattern));
  assert.match(svg.innerHTML, /<circle r=/);
  assert.doesNotMatch(svg.innerHTML, /本体约/);
  part.dnp = true;
  view.draw([part], [part]);
  assert.match(svg.innerHTML, /class="top dnp highlight"/);
  assert.match(svg.innerHTML, /fill="url\(#dnp-hatch\)"/);
  view.draw([known], []);
  assert.equal(legend.hidden, false);
  assert.doesNotMatch(svg.innerHTML, /placeholder/);
});

test('pinch follows the midpoint and resumes dragging without accidental taps', (t) => {
  const controls = {};
  globalThis.document = { querySelector: key => (controls[key] ??= {}) };
  globalThis.DOMPoint = class {
    constructor(x, y) { this.x = x; this.y = y; }
    matrixTransform(transform) { return transform(this); }
  };
  t.after(() => { delete globalThis.document; delete globalThis.DOMPoint; });
  const svg = {
    setAttribute(key, value) { this[key] = value; },
    setPointerCapture() {},
    getScreenCTM() {
      const [left, top, width] = this.viewBox.split(' ').map(Number);
      const a = 300 / width;
      return { a, inverse: () => p => ({ x: left + p.x / a, y: top + p.y / a }) };
    },
  };
  const selected = [];
  const view = boardView(svg, part => selected.push(part));
  view.load(demo());
  const at = x => svg.getScreenCTM().inverse()({ x, y: 100 }).x;
  const touch = (pointerId, clientX) => ({
    pointerId, clientX, clientY: 100, pointerType: 'touch', target: { closest: () => null },
  });
  const anchor = at(100);
  svg.onpointerdown(touch(1, 60));
  svg.onpointerdown(touch(2, 140));
  svg.onpointermove(touch(2, 220));
  assert.equal(controls['#scale'].textContent, '200%');
  assert.ok(Math.abs(at(140) - anchor) < 1e-8);
  svg.onpointerup(touch(1, 60));
  svg.onpointermove(touch(2, 240));
  assert.ok(Math.abs(at(160) - anchor) < 1e-8);
  svg.onpointerup(touch(2, 240));
  svg.onpointerdown(touch(3, 70));
  svg.onpointercancel(touch(3, 70));
  assert.deepEqual(selected, []);
  svg.onpointerdown(touch(4, 70));
  svg.onpointerup(touch(4, 74));
  assert.deepEqual(selected, [null]);
});
