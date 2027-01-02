import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, cplCsv } from '../src/data.js';
import { footprint } from '../src/footprint-svg.js';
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

test('chip aliases respect code boundaries, metric units and explicit dimensions', () => {
  for (const pkg of ['ESD0402', ' esd-0402 ', 'ESD_0402', 'TVS0402', 'FB0402', 'D0402',
    'F0402', 'Resistor_SMD:R_0402_1005Metric', 'D_1005Metric']) {
    assert.deepEqual(footprintSize(pkg), footprintSize('0402'), pkg);
  }
  assert.deepEqual(footprintSize('ESD0402Metric'), footprintSize('01005'));
  assert.equal(footprintSize('ESD0402_L1-W0.6').width, 0.6);
  assert.equal(footprintSize('ESD0402_1x0.55mm').width, 0.55);
  for (const pkg of ['ESD', 'ESD0402-01FR', 'ESD0402M', 'CUSTOM0402', 'ESD9999'])
    assert.equal(footprintSize(pkg).unknown, true, pkg);
});

test('diode span and KiCad SO dimensions follow the local lead axis', () => {
  const d = footprintSize('Diode_SMD:D_SOD-123', 90);
  assert.equal(d.diode, true);
  assert.deepEqual([d.length, d.width, d.span], [2.7, 1.6, 3.7]);
  assert.ok(Math.abs(d.boxHeight - 3.7) < 1e-8);
  const so = footprintSize('Package_SO:SOIC-8_3.9x4.9mm_P1.27mm');
  assert.deepEqual([so.length, so.width, so.rotation, so.boxWidth], [4.9, 3.9, 90, 6]);
  assert.equal(footprintSize('QFN-32').unknown, true);
});

test('preview draws both pin rows and preserves placement data', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  for (const [pkg, pins] of [['SOT-23-5_L3-W1.6-P0.95-LS2.8', 5], ['SOIC-8', 8], ['LQFP-44', 44],
    ['SOP-8', 8], ['TSSOP-16', 16], ['MSOP-10', 10], ['LQFP-100', 100],
    ['QFN-32-1EP_5x5mm_P0.5mm', 32], ['DFN-4_L2-W2-P0.65', 4]]) {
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

test('FCCSP and BGA show an IC body with centered reference and no end electrodes', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  for (const family of ['FCCSP-698', 'FCCSP698L', 'WLCSP-16', 'BGA-698', 'FCBGA-698']) {
    const pkg = family + '_L17.2-W16.1-P0.6';
    const size = footprintSize(pkg, 90);
    assert.equal(size.ic, true, pkg);
    assert.ok(Math.abs(size.boxWidth - 16.1) < 1e-8);
    assert.equal(size.boxHeight, 17.2);
    const row = { ref: 'U1', value: 'RK3576', pkg, x: 42.642, y: 36.579, angle: 0, layer: 'Top' };
    view.load([row]);
    view.draw([row], [row]);
    assert.match(svg.innerHTML, /<text class="silk" text-anchor="middle" x="0" y="0\.51".*>U1<\/text>/);
    assert.match(svg.innerHTML, /width="17.2" height="16.1"/);
    assert.doesNotMatch(svg.innerHTML, /var\(--bg\)|placeholder|rx="0.03"/);
  }
  assert.equal(footprintSize('FCCSP-698').unknown, true);
});

test('adjacent 0.5 mm test points use circular pads centered at placement coordinates', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  const rows = [48.362, 49.210].map((x, i) => ({
    ref: 'TP' + (3 + i), x, y: 24.765, angle: 0, layer: 'Top', pkg: 'Test-Point-0.5mm',
  }));
  view.load(rows);
  view.draw(rows, [rows[0]]);
  assert.doesNotMatch(svg.innerHTML, /placeholder/);
  assert.equal(svg.innerHTML.match(/<circle r="0.25" fill="currentColor"/g).length, 2);
  assert.match(svg.innerHTML, /测试点直径 0.5 mm/);
  for (const row of rows) {
    assert.ok(svg.innerHTML.includes(`translate(${row.x} -24.765)`));
    assert.ok(svg.innerHTML.includes(`>${row.ref}</text>`));
  }
});

test('X1 CPL record draws a rotated four-terminal crystal without changing placement', () => {
  const csv = '"Designator","Device","Footprint","Mid X","Mid Y","Ref X","Ref Y","Pad X","Pad Y","Pins","Layer","Rotation","SMD","Comment","Name"\r\n' +
    '"X1","XL7EL89CKI-111YLC-24M","CRYSTAL-SMD_4P-L2.0-W1.6-BL-A","2163mil","1400.8mil","2163mil","1400.8mil","2182.2mil","1375.6mil","4","T","90","Yes","24MHz","24MHz"\r\n';
  const [row] = parse(csv);
  const s = footprintSize(row.pkg, row.angle);
  assert.deepEqual([s.kind, s.length, s.width, s.pins, s.rotation], ['crystal', 2, 1.6, 4, 90]);
  assert.ok(Math.abs(s.boxWidth - 1.6) < 1e-8);
  assert.equal(s.boxHeight, 2);
  const pads = [...footprint(s).matchAll(/<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"[^>]+fill="currentColor"/g)];
  const centers = pads.slice(1).map(([, x, y, w, h]) => [Math.sign(+x + w / 2), Math.sign(+y + h / 2)]);
  assert.deepEqual(centers, [[-1, -1], [1, -1], [-1, 1], [1, 1]]);
  assert.equal(cplCsv([row]), '\uFEFF' + csv);
});

test('M3 125x300 previews four skipped holes and preserves the source SMD flags', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  const csv = ['Designator,Device,Footprint,Mid X,Mid Y,Ref X,Ref Y,Pad X,Pad Y,Pins,Layer,Rotation,SMD,Comment,Name'];
  for (const x of ['137.8mil', '2421.3mil']) {
    for (const y of ['137.8mil', '2066.9mil']) {
      csv.push(`M${csv.length},m3_梅花螺丝孔,m3 125x300,${x},${y},${x},${y},${x},${y},0,T,0,Yes,M3,M3`);
    }
  }
  const rows = parse(csv.join('\r\n'));
  assert.equal(rows.length, 4);
  const original = cplCsv(rows);
  view.load(rows);
  view.draw(rows, []);
  assert.equal(svg.innerHTML.match(/孔径约 3\.2 mm · 外径约 6\.096 mm/g).length, 4);
  assert.equal(svg.innerHTML.match(/<circle r="1\.6"/g).length, 4);
  assert.equal(svg.innerHTML.match(/<circle r="3\.048"/g).length, 4);
  assert.doesNotMatch(svg.innerHTML, /placeholder|测试点直径/);
  assert.ok(rows.every(r => r.smd && r.dnp));
  assert.equal(cplCsv(rows), original);
  const hole = footprintSize('M3 125X300', 45);
  assert.deepEqual([hole.boxWidth, hole.boxHeight], [6.096, 6.096]);
  assert.equal(footprintSize('M3 125x300mil').boxWidth, 7.62);
  for (const name of ['M3', 'M3 125x500', '125x300', 'M3 125x300mm'])
    assert.equal(footprintSize(name).unknown, true);
});

test('DFN1006-2L-RD renders both sides of the RK3576 ESD group', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  const rows = [39.240, 38.141, 37.041, 40.160, 41.341].map((x, i) => ({
    ref: 'U' + (15 + i), pkg: 'DFN1006-2L-RD', value: 'ESD5341N-ES',
    x, y: i < 3 ? 8.778 : 13.078, angle: i < 3 ? 270 : 90, layer: i < 3 ? 'Bottom' : 'Top',
  }));
  view.load(rows);
  view.draw(rows, []);
  assert.doesNotMatch(svg.innerHTML, /placeholder/);
  assert.equal(svg.innerHTML.match(/本体约 1 × 0.6 mm/g).length, 5);
  assert.equal(svg.innerHTML.match(/width="0.25" height="0.5"/g).length, 10);
  assert.equal(svg.innerHTML.match(/rotate\(-270\)/g).length, 3);
  assert.equal(svg.innerHTML.match(/rotate\(-90\)/g).length, 2);
});

test('Taishan ports face the board edges and rotate the housing offset without changing CPL positions', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  for (const [ref, pkg, angle, w, h, front] of [
    ['USB1', 'USB-C-SMD_TYPE-C-6PIN-2MD-073', 0, 8.9, 7.35, 1.326],
    ['USB2', 'USB-C-SMD_TYPE-C-24P-QT', 0, 8.9, 7.9, 1.359],
    ['HDMI1', 'HDMI-SMD_HDMI-19PIN-043', 0, 14.8, 11.8, 1.98],
    ['USB3', 'USB-A-TH_AF-SS-JB17.6', 90, 17.6, 14.7, 4.05],
    ['U65', 'USB-A-TH_UEA1112C-UHS6-4F', 90, 17.5, 13.9, 3.73],
    ['RJ2', 'RJ45-TH_HR911130A', -90, 21.3, 16.04, 2.245],
  ]) {
    const row = Object.freeze({ ref, pkg, x: 75, y: 10, angle, layer: 'Top' });
    const s = footprintSize(pkg, angle);
    assert.ok(Math.abs(s.boxWidth - w) < 1e-8 && Math.abs(s.boxHeight - h) < 1e-8, pkg);
    view.load([row]);
    view.draw([row], [row]);
    const center = svg.innerHTML.match(/translate\(([^ ]+) ([^)]+)\)/);
    assert.ok(Math.abs(+center[1] - (angle ? 75 + front : 75)) < 1e-8);
    assert.ok(Math.abs(+center[2] - (angle ? -10 : -10 + front)) < 1e-8);
    assert.ok(svg.innerHTML.includes(`rotate(${angle ? -90 : 0})`));
    assert.ok(svg.innerHTML.includes(`>${ref}</text>`));
    assert.ok(svg.innerHTML.includes(`rotate(${angle ? -90 : 0})">${footprint(s)}</g>`));
    assert.match(svg.innerHTML, /class="port-symbol" transform="scale\(/);
    assert.doesNotMatch(svg.innerHTML, /port-name|linearGradient/);
    assert.ok(svg.innerHTML.includes(`X 75 mm · Y 10 mm · ${angle}°`));
    assert.doesNotMatch(svg.innerHTML, /placeholder|NaN|undefined/);
  }
});

test('Taishan FPC and wire socket use footprint-specific origins and pad extents', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  for (const [ref, pkg, x, y, angle, cx, cy, w, h, pins] of [
    ['FPC6', 'CONN-SMD-30P_AFC11-S30ICA-00', 54.64, 10.879, 90, 54.64, 10.879, 3.8, 20.6, 30],
    ['CN2', 'CONN-SMD_HC-1.25-2PLT', 61.501, 9.18, 0, 61.501, 8.96, 8.15, 4.82, 2],
  ]) {
    const row = Object.freeze({ ref, pkg, x, y, angle, layer: 'Top' });
    const s = footprintSize(pkg, angle);
    assert.equal(s.pins, pins);
    assert.ok(Math.abs(s.boxWidth - w) < 1e-8 && Math.abs(s.boxHeight - h) < 1e-8);
    view.load([row]);
    view.draw([row], [row]);
    const center = svg.innerHTML.match(/translate\(([^ ]+) ([^)]+)\)/);
    assert.ok(Math.abs(+center[1] - cx) < 1e-8 && Math.abs(+center[2] + cy) < 1e-8);
    assert.ok(svg.innerHTML.includes(`X ${x} mm · Y ${y} mm · ${angle}°`));
    assert.doesNotMatch(svg.innerHTML, /placeholder|NaN|undefined/);
    const contacts = s.kind === 'flex' ? /width="0.24" height="0.38"/g : /width="0.4" height="1.58"/g;
    assert.equal(footprint(s).match(contacts).length, pins);
  }
  assert.equal(footprintSize('LPDDR5-200ball').unknown, true);
  assert.equal(footprintSize('CONN-SMD-30P_OTHER').unknown, true);
});

test('LPDDR5 uses the ordinary BGA body centered on the imported Mid point', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  const [row] = parse([
    'Designator,Device,Footprint,Mid X,Mid Y,Ref X,Ref Y,Pad X,Pad Y,Pins,Layer,Rotation,SMD,Comment,Name',
    'U10,LPDDR5,LPDDR5-315ball,1084.3mil,1436.2mil,1084.3mil,1436.2mil,1304.7mil,1160.6mil,315,T,180,Yes,LPDDR5,LPDDR5',
  ].join('\n'));
  const body = footprint(footprintSize('BGA-315_L12.4-W15'));
  for (const angle of [180, 90, 0, 270]) {
    const part = Object.freeze({ ...row, angle });
    view.load([part]);
    view.draw([part], [part]);
    assert.ok(svg.innerHTML.includes(`translate(${row.x} ${-row.y})`));
    assert.ok(svg.innerHTML.includes(`rotate(${-angle})">${body}</g>`));
    assert.match(svg.innerHTML, /text-anchor="middle" x="0"[^>]*>U10<\/text>/);
    assert.doesNotMatch(svg.innerHTML, /<circle|placeholder/);
  }
});

test('bottom FPCs align pad 1 with the CPL after local reflection and rotation', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  const thirty = 'FPC-SMD_30P-P0.50_XUNPU_FPC-05F-30PH20';
  for (const [ref, pkg, x, y, angle, pins, padX, padY] of [
    ['FPC2', 'FPC-SMD_P0.30-31P_FGS-XJ-H1.0', 486.4, 2100.2, 0, 31, 309.2, 2157.4],
    ['FPC3', 'FPC-SMD_AFC01-S06FCC-00', 178.8, 1117.3, 90, 6, 231.5, 1068.1],
    ['FPC4', thirty, 1907.1, 2070, 0, 30, 1621.7, 2019.4],
    ['FPC5', thirty, 1111.4, 2071.7, 0, 30, 825.9, 2021],
  ]) {
    const row = Object.freeze({ ref, pkg, x: x * 0.0254, y: y * 0.0254, angle, layer: 'Bottom' });
    const s = footprintSize(pkg, angle);
    assert.equal(s.pins, pins);
    view.load([row]);
    view.draw([row], []);
    const svgText = svg.innerHTML;
    assert.doesNotMatch(svgText, /placeholder|undefined|NaN/);
    assert.match(svgText, /scale\(1 -1\)/);
    const [, cx, cy] = svgText.match(/translate\(([^ ]+) ([^)]+)\)/);
    const pads = [...svgText.matchAll(/<rect x="([^"]+)" y="([^"]+)" width="[^"]+" height="[^"]+" rx="0.04"/g)];
    assert.equal(pads.length, pins);
    const dx = Number(pads[0][1]) + s.padW / 2;
    const dy = s.centerY - Number(pads[0][2]) - s.padH / 2;
    // Input coordinates are rounded to 0.1 mil.
    assert.ok(Math.abs(+cx + (angle ? dy : dx) - padX * 0.0254) < 0.003, ref);
    assert.ok(Math.abs(-cy + (angle ? dx : -dy) - padY * 0.0254) < 0.003, ref);
  }
});

test('RF1 coax socket rotates the off-center housing and aligns its signal pad with CPL pad 1', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  const pkg = 'IPEX-SMD_BWIPX-1-001E';
  const s = footprintSize(pkg);
  assert.deepEqual(s, footprintSize('BWIPX-1-001E'));
  assert.deepEqual([s.kind, s.length, s.width, s.pins], ['coax', 2.6, 2.6, 3]);
  assert.equal(footprintSize('IPEX-SMD_OTHER').unknown, true);
  for (const angle of [0, 90, 180, 270]) {
    const row = Object.freeze({ ref: 'RF1', pkg, x: 84.3 * 0.0254, y: 1676.3 * 0.0254, angle, layer: 'Top' });
    view.load([row]);
    view.draw([row], []);
    const [, x, y] = svg.innerHTML.match(/translate\(([^ ]+) ([^)]+)\)/);
    const a = angle * Math.PI / 180;
    assert.ok(Math.abs(+x - row.x - 0.3875 * Math.cos(a)) < 1e-8);
    assert.ok(Math.abs(+y + row.y + 0.3875 * Math.sin(a)) < 1e-8);
    if (angle === 180) assert.ok(Math.abs(+x + 1.675 - 0.525 - 114.3 * 0.0254) < 0.001);
    assert.equal(svg.innerHTML.match(/width="2.2" height="1.05"/g).length, 2);
    assert.doesNotMatch(svg.innerHTML, /placeholder|NaN/);
  }
});

test('SW6 side switch faces left at 270 degrees and keeps the CPL pad 1 position', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  const pkg = 'SW-SMD_TS-1084-AR03526';
  const s = footprintSize(pkg, 270);
  assert.deepEqual(s, footprintSize('TS-1084-AR03526', 270));
  assert.equal(footprintSize('SW-SMD_TS-1084-OTHER').unknown, true);
  assert.equal(s.kind, 'sideSwitch');
  assert.ok(Math.abs(s.boxWidth - 4.1) < 1e-8 && Math.abs(s.boxHeight - 5.1) < 1e-8);
  const row = { ref: 'SW6', pkg, x: 73 * 0.0254, y: 1255 * 0.0254, angle: 270, layer: 'Top', dnp: true };
  view.load([row]);
  view.draw([row], []);
  const [, x] = svg.innerHTML.match(/translate\(([^ ]+) /);
  assert.ok(Math.abs(+x + 0.15 + 1.15 - 118.3 * 0.0254) < 0.001);
  assert.match(svg.innerHTML, /rotate\(-270\).*translate\(0 -0.15\)/);
  assert.match(svg.innerHTML, /x="-0.87" y="1.3" width="1.74" height="0.9"/);
  assert.equal(svg.innerHTML.match(/r="\.16"/g).length, 2);
  assert.equal(svg.innerHTML.match(/width="0.5" height="0.8"/g).length, 2);
  assert.match(svg.innerHTML, /url\(#dnp-hatch\)/);
  assert.doesNotMatch(svg.innerHTML, /placeholder|NaN/);
});

test('Taishan microphone, audio jack and LEDs use the CPL origin and local pad geometry', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  for (const [ref, pkg, angle, x, y, kind, dx, dy] of [
    ['MIC1', 'MIC-TH_BD4.0-P1.40-D0.4-L-FD', 270, 435.6, 1160.6, 'microphone', 0.55, 0],
    ['AUDIO1', 'AUDIO-SMD_PJ-393', 270, 266.4, 695.2, 'audioJack', -0.75, 0],
    ['U9', 'LED0402-RD', 0, 98.7, 343, 'led', 0, 0],
    ['LED9', 'LED0402-RD', 0, 98.7, 290, 'led', 0, 0],
  ]) {
    const row = Object.freeze({ ref, pkg, angle, x: x * 0.0254, y: y * 0.0254, layer: 'Top', dnp: ref === 'MIC1' });
    assert.equal(footprintSize(pkg, angle).kind, kind);
    view.load([row]);
    view.draw([row], []);
    const [, cx, cy] = svg.innerHTML.match(/translate\(([^ ]+) ([^)]+)\)/);
    assert.ok(Math.abs(+cx - row.x - dx) < 1e-8 && Math.abs(+cy + row.y - dy) < 1e-8);
    assert.doesNotMatch(svg.innerHTML, /placeholder|NaN|测试点/);
    if (kind === 'microphone') {
      assert.equal(svg.innerHTML.match(/r="0.35"/g).length, 2);
      assert.match(svg.innerHTML, /麦克风直径 4 mm/);
      assert.ok(Math.abs(-cy + 0.7 - 1188.2 * 0.0254) < 0.002);
    } else if (kind === 'audioJack') {
      assert.equal(svg.innerHTML.match(/width="2.5" height="1.4"/g).length, 7);
      assert.match(svg.innerHTML, /rotate\(270\)/);
      assert.ok(Math.abs(+cx - 3.25 - 108.9 * 0.0254) < 0.002);
      assert.ok(Math.abs(-cy - 3.45 - 559.4 * 0.0254) < 0.002);
    } else {
      assert.ok(Math.abs(+cx - 0.538 - 77.5 * 0.0254) < 0.001);
    }
  }
  assert.equal(footprintSize('R0402-RD').unknown, true);
  assert.equal(footprintSize('0402').kind, 'chip');
});

test('U13 SMD header draws two rows of 20 pins and 40 outward lands', () => {
  const pkg = 'HDR-SMD_40P-P2.54-V-M-R2-C20-S7.4';
  const s = footprintSize(pkg);
  assert.deepEqual([s.kind, s.rows, s.columns, s.pins, s.width], ['header', 2, 20, 40, 5]);
  assert.ok(Math.abs(s.boxWidth - 50.8) < 1e-8);
  assert.equal(s.boxHeight, 8.4);
  const svg = footprint(s);
  assert.equal(svg.match(/width="1.27" height="2.8"/g).length, 40);
  assert.equal(svg.match(/translate\(/g).length, 40);
  assert.equal(footprintSize(pkg.replace('40P', '38P')).unknown, true);
  assert.equal(footprintSize(pkg.replace('40P', '20P').replace('C20', 'C10')).pins, 20);
});

test('Taishan card and wire sockets keep their measured pad layouts and layer orientation', (t) => {
  globalThis.document = { querySelector: () => ({}) };
  t.after(() => { delete globalThis.document; });
  const svg = { setAttribute() {} };
  const view = boardView(svg, () => {});
  for (const [ref, pkg, layer, angle, dx, w, h, pads, count] of [
    ['CN1', 'PCI-SMD_52P-P0.80_1759547-1', 'Bottom', 90, 0, 10.2, 31.6, /width="0.6" height="2"/g, 52],
    ['CARD3', 'TF-SMD_MCS-204', 'Bottom', 90, 0.1, 18.3, 15.15, /width="1.6" height=/g, 23],
    ['U100', 'CONN-SMD_2P-P1.00_MEGASTAR_ZX-SH1.0-2PLT', 'Top', 270, 0.15, 4.15, 4.4, /width="0.5" height="1.4"/g, 2],
  ]) {
    const row = Object.freeze({ ref, pkg, layer, angle, x: 10, y: 20 });
    const s = footprintSize(pkg, angle);
    assert.ok(Math.abs(s.boxWidth - w) < 1e-8 && Math.abs(s.boxHeight - h) < 1e-8);
    view.load([row]);
    view.draw([row], []);
    const [, x] = svg.innerHTML.match(/translate\(([^ ]+) /);
    assert.ok(Math.abs(+x - row.x - dx) < 1e-8);
    assert.equal(svg.innerHTML.includes('scale(1 -1)'), layer === 'Bottom');
    assert.equal(svg.innerHTML.match(pads).length, count);
    assert.doesNotMatch(svg.innerHTML, /placeholder|NaN|undefined/);
  }
  assert.equal(footprintSize('TF-SMD_OTHER').unknown, true);
  assert.equal(footprintSize('PCI-SMD_52P-P0.80_OTHER').unknown, true);
});

test('Taishan discrete parts and round nut match only their footprint families', () => {
  assert.deepEqual(footprintSize('LED0402-RD_1'), footprintSize('LED0402-RD'));
  assert.equal(footprintSize('LED0402-RD_OTHER').unknown, true);
  const nut = footprintSize('SMD_BD4.4-L4.4-D2.8', 45);
  assert.deepEqual([nut.kind, nut.round, nut.boxWidth], ['nut', true, 4.6]);
  const l = footprintSize('L1008');
  assert.deepEqual([l.kind, l.length, l.width], ['inductor', 2.5, 2]);
  const d = footprintSize('D0402-BI');
  assert.deepEqual([d.kind, d.boxWidth, d.boxHeight], ['diode', 1.6, 0.6]);
  assert.equal(footprint(d).match(/width="0.6" height="0.6"/g).length, 2);
});

test('Taishan pin counts exclude metric body codes and hidden exposed pads', () => {
  for (const [pkg, pins, rotation] of [
    ['SOT-323-3_L2.1-W1.3-P1.30-LS2.3-BL', 3, 180],
    ['SOT-323-3_L2.0-W1.3-P1.30-LS2.1-BR_3', 3, -90],
    ['SOT-523-3_L1.6-W0.8-P1.00-LS1.6-BR', 3, -90],
    ['DFN2510-10_L2.5-W1.0-P0.50-BL', 10, 0],
    ['DFN1610-2L_L1.6-W1.0-P1.10-RD', 2, 0],
    ['MLP-14_L2.5-W2.5-P0.50-BL-EP', 14, 0],
  ]) {
    const s = footprintSize(pkg);
    assert.equal(s.pins, pins);
    assert.equal(s.rotation, rotation);
    assert.equal(footprint(s).match(/<rect /g).length, pins + 2);
  }
});
