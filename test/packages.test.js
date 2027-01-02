import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packages } from '../src/packages.js';
import { footprintSize } from '../src/footprint.js';
import { footprint } from '../src/footprint-svg.js';

test('every preset resolves to finite geometry and a drawable top view', () => {
  for (const [name, spec] of Object.entries(packages)) {
    const size = footprintSize(name, 35);
    assert.equal(size.kind, spec.kind, name);
    assert.ok(size.boxWidth > 0 && size.boxHeight > 0, name);
    const svg = footprint(size);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity|placeholder/, name);
    if (spec.pins) assert.equal(svg.match(/rx="0.03"/g)?.length, spec.pins, name);
  }
});

test('SOD suffixes select exact outlines, including wider HE terminals', () => {
  for (const [suffix, length, width, span, terminal] of [
    ['', 1.7, 1.25, 2.5, 0.325], ['F', 1.7, 1.25, 2.5, 0.325],
    ['FL', 1.7, 1.25, 2.5, 0.3], ['HE', 2, 1.3, 2.6, 0.8], ['EP', 2, 1.3, 2.5, 0.8],
  ]) {
    const s = footprintSize('SOD-323' + suffix, 90);
    assert.deepEqual([s.length, s.width, s.span, s.terminal], [length, width, span, terminal]);
    assert.ok(Math.abs(s.boxWidth - width) < 1e-8 && Math.abs(s.boxHeight - span) < 1e-8);
    assert.ok(footprint(s).includes(`width="${span}" height="${terminal}"`));
  }
  assert.equal(footprintSize('SOD-323XYZ').unknown, true);
  const custom = footprintSize('SOD-323HE-L1.9-W1.2-LS2.4');
  assert.deepEqual([custom.length, custom.width, custom.boxWidth], [1.9, 1.2, 2.4]);
});

test('package aliases preserve geometry and pin counts', () => {
  for (const [alias, name] of [
    ['Diode_SMD:D_SOD-323_HE', 'SOD323HE'], ['sod-323-ep', 'SOD323EP'],
    ['DO-214AC', 'SMA'], ['DO-214AA', 'SMB'], ['DO-214AB', 'SMC'],
    ['SC-70-3', 'SOT323'], ['SC-70-5', 'SOT353'], ['SC-70-6', 'SOT363'],
  ]) assert.deepEqual(footprintSize(alias), footprintSize(name), alias);
});

test('SC-70 uses equal lead widths and aligns the outer pins of both rows', () => {
  for (const name of ['SOT323', 'SOT353']) {
    const svg = footprint(footprintSize(name));
    const leads = [...svg.matchAll(/<rect x="([^"]+)" y="[^"]+" width="([^"]+)"[^>]+rx="0.03"/g)];
    assert.equal(new Set(leads.map(m => m[2])).size, 1);
    if (name === 'SOT353') assert.deepEqual(leads.map(m => m[1]).slice(3), [leads[0][1], leads[2][1]]);
  }
});

test('straight headers use a centered grid with one pin per position', () => {
  const single = footprintSize('LAIL-PZ2.54-5P-L');
  assert.deepEqual([single.kind, single.pins, single.length, single.width], ['header', 5, 12.7, 2.54]);
  assert.deepEqual(footprintSize('HDR-TH_5P-P2.54-V'), single);
  assert.deepEqual(footprintSize('HDR-TH_5P-P2.54-V-M'), single);
  const dual = footprintSize('lail-pz2.54-5px2-l', 90);
  assert.deepEqual([dual.rows, dual.columns, dual.pins], [2, 5, 10]);
  assert.ok(Math.abs(dual.boxWidth - 5.08) < 1e-8);
  assert.ok(Math.abs(dual.boxHeight - 12.7) < 1e-8);
  const svg = footprint(dual);
  assert.equal(svg.match(/translate\(/g).length, 10);
  assert.ok(svg.includes('translate(-5.08 -1.27)') && svg.includes('translate(5.08 1.27)'));
});

test('KiCad headers and sockets run along local Y and respect placement rotation', () => {
  const ki = footprintSize('Connector_PinHeader_2.54mm:PinHeader_1x05_P2.54mm_Vertical');
  assert.equal(ki.rotation, 90);
  assert.ok(Math.abs(ki.boxHeight - 12.7) < 1e-8);
  const dual = footprintSize('PinHeader_2x10_P1.27mm_Vertical', -90);
  assert.deepEqual([dual.pins, dual.boxWidth, dual.boxHeight], [20, 12.7, 2.54]);
  const socket = footprintSize('PinSocket_1x05_P2.54mm_Vertical');
  assert.equal(socket.socket, true);
  assert.equal(footprintSize('HDR-TH_5P-P2.54-V-F').socket, true);
  assert.notEqual(footprint(socket), footprint(ki));
});

test('JLC CONN-TH prefix preserves LAIL header geometry only for recognized models', () => {
  for (const model of ['LAIL-PZ2.54-5P-L', 'LAIL-PZ2.54-5PX2-L']) {
    assert.deepEqual(footprintSize('CONN-TH_' + model, 90), footprintSize(model, 90));
  }
  assert.equal(footprintSize('CONN-TH_OTHER-PZ2.54-5P-L').unknown, true);
  assert.equal(footprintSize('CONN-SMD_LAIL-PZ2.54-5P-L').unknown, true);
});

test('ambiguous connectors and invalid grids stay unknown', () => {
  for (const name of ['5P', 'OTHER-PZ2.54-5P-L', 'LAIL-PZ2.54-5P-R', 'HDR-TH_5P-P2.54-H',
    'PinHeader_1x05_P2.54mm_Horizontal', 'LAIL-PZ2.54-0P-L', 'HDR-TH_3P-P0-V',
    'PinHeader_2x999999_P1.27mm_Vertical', 'LAIL-PZ2.54-5PX3-L']) {
    assert.equal(footprintSize(name).unknown, true, name);
  }
});

test('molded inductors use the series outline regardless of inductance', () => {
  const ref = footprintSize('IND-SMD_PSTMAA160808-4R7MB');
  assert.deepEqual([ref.kind, ref.length, ref.width], ['inductor', 1.6, 0.8]);
  for (const name of ['PSTMAA160808-R68MB', 'IND-SMD_PSTMAA160808-100MB',
    'IND-SMD_FTC160808S100MBCA', 'ftc160865s1r0mgcd', 'L0603', 'Inductor_SMD:L_0603_1608Metric']) {
    assert.deepEqual(footprintSize(name), ref, name);
  }
  assert.notEqual(footprint(ref), footprint(footprintSize('R0603')));
  const square = footprintSize('IND-SMD_FTC303020D100MBCA');
  assert.deepEqual([square.kind, square.length, square.width], ['inductor', 3, 3]);
});

test('inductors respect explicit sizes and do not decode arbitrary model digits', () => {
  const custom = footprintSize('IND-SMD_PSTMAA160808-4R7MB_L1.8-W0.9', 90);
  assert.equal(custom.kind, 'inductor');
  assert.ok(Math.abs(custom.boxWidth - 0.9) < 1e-8);
  assert.equal(custom.boxHeight, 1.8);
  for (const name of ['IND-SMD_L4.0-W4.0', 'IND-SMD_CUSTOM_4x4mm'])
    assert.deepEqual(footprintSize(name), footprintSize('IND-SMD_4x4mm'));
  for (const name of ['IND-SMD_OTHER160808-4R7MB', 'IND-SMD_FTC999999S100MBCA',
    'PSTMAA1608080-4R7MB', 'IND-SMD_PSTMAA1608080-4R7MB', '160808'])
    assert.equal(footprintSize(name).unknown, true, name);
});

test('ESD5451N DFN1006 has two inset contacts, not a 1006-pin IC', () => {
  const s = footprintSize('DFN1006-2L-BI');
  assert.deepEqual([s.kind, s.pins, s.boxWidth, s.boxHeight, s.pitch], ['diode', 2, 1, 0.6, 0.65]);
  const svg = footprint(s);
  assert.doesNotMatch(svg, /placeholder/);
  assert.equal(svg.match(/width="0.25" height="0.5"/g).length, 2);
  for (const name of ['dfn1006-2l', 'DFN1006-2', 'ESD_DFN1006-2L-BI', 'DFN1006-2L-BI-1', 'TVS_DFN1006-2L-BI-1'])
    assert.deepEqual(footprintSize(name), s);
  const rotated = footprintSize('DFN1006-2L-BI_L1.05-W0.65', 90);
  assert.ok(Math.abs(rotated.boxWidth - 0.65) < 1e-8);
  assert.equal(rotated.boxHeight, 1.05);
  for (const name of ['DFN1006-6L', 'DFN1006-2L-OTHER', 'DFN1006-2L-BI-2', 'ESD5451N'])
    assert.equal(footprintSize(name).unknown, true);
});

test('round test points retain diameter under rotation, rectangular pads rotate', () => {
  const round = footprintSize('Test-Point-0.5mm', 45);
  assert.deepEqual([round.boxWidth, round.boxHeight], [0.5, 0.5]);
  assert.deepEqual(footprintSize('TestPoint:TestPoint_Pad_D0.5mm', 45), round);
  const pad = footprintSize('TestPoint_Pad_1.0x0.5mm', 90);
  assert.equal(pad.kind, 'testPoint');
  assert.ok(Math.abs(pad.boxWidth - 0.5) < 1e-8);
  assert.equal(pad.boxHeight, 1);
  assert.match(footprint(pad), /^<rect/);
  for (const name of ['TP3', 'Test-Point', 'Test-Point-0mm', 'TestPoint_THTPad_D1.0mm_Drill0.5mm'])
    assert.equal(footprintSize(name).unknown, true);
  assert.equal(footprintSize('SOT-23-3_L2.9-W1.3').kind, 'ic');
});

test('crystals use explicit pin counts and dimensions without assuming bare size codes', () => {
  for (const [code, length, width] of [[1612, 1.6, 1.2], [2016, 2, 1.6], [2520, 2.5, 2],
    [3225, 3.2, 2.5], [5032, 5, 3.2], [7050, 7, 5]]) {
    const s = footprintSize(`SMD${code}-4P`);
    assert.deepEqual([s.kind, s.length, s.width, s.pins], ['crystal', length, width, 4]);
  }
  const two = footprintSize('XTAL-3225-2P');
  assert.equal(two.pins, 2);
  assert.equal(footprint(two).match(/<rect /g).length, 4);
  assert.match(footprint(two), /<path [^>]*stroke="currentColor"/);
  assert.equal(footprintSize('Crystal:Crystal_SMD_3225-4Pin_3.2x2.5mm').pins, 4);
  assert.equal(footprintSize('CRYSTAL-SMD_3225').pins, 0);
  assert.equal(footprintSize('CRYSTAL-SMD_4P').unknown, true);
  assert.equal(footprintSize('CRYSTAL-SMD_4P-2016-L2.1-W1.7').length, 2.1);
  assert.equal(footprintSize('3225').kind, 'chip');
  assert.equal(footprintSize('R2010').kind, 'chip');
});

test('USB shell families honor explicit dimensions and exclude unrelated devices', () => {
  for (const [name, type] of [
    ['USB-A-TH', 'A'], ['USB_Type-C', 'C'], ['TypeC-16P', 'C'],
    ['USB-SMD_TYPE-C-16PIN', 'C'], ['Micro-USB-B', 'Micro'], ['USB-MINI-B', 'Mini'],
  ]) {
    const s = footprintSize(name + '_L9.2-W6.4');
    assert.deepEqual([s.kind, s.port, s.length, s.width, s.estimated], ['port', type, 9.2, 6.4, true]);
    assert.match(footprint(s), /<path [^>]*stroke="currentColor"/);
  }
  for (const name of ['USB', 'FUSB302BMPX', 'USB-CONTROLLER', 'USB-A-PLUG', 'USB-C-Vertical', 'USB-CABLE'])
    assert.equal(footprintSize(name).unknown, true, name);
});

test('USB shells share a trident while HDMI and Ethernet use distinct symbols', () => {
  const symbol = name => footprint(footprintSize(name)).split('class="port-symbol"')[1].split('fill="currentColor">')[1];
  const usb = symbol('USB-C');
  assert.match(usb, /<circle/);
  for (const name of ['USB-A', 'Micro-USB', 'Mini-USB']) assert.equal(symbol(name), usb);
  const hdmi = symbol('HDMI-SMD_HDMI-19PIN-043');
  const ethernet = symbol('RJ45-TH_HR911130A');
  assert.notEqual(hdmi, usb);
  assert.notEqual(ethernet, hdmi);
  assert.equal(ethernet.match(/<rect /g).length, 8);
});

test('port symbols stay fixed to the shell at every placement angle', () => {
  for (const pkg of ['USB-C', 'USB-A', 'HDMI-SMD_HDMI-19PIN-043', 'RJ45-TH_HR911130A']) {
    const local = footprint(footprintSize(pkg));
    for (const angle of [90, 180, 270, -90])
      assert.equal(footprint(footprintSize(pkg, angle)), local);
  }
});

test('U11 F1812 uses the fuse outline without changing generic 1812 chips', () => {
  const s = footprintSize('F1812');
  assert.deepEqual([s.kind, s.length, s.width, s.pitch], ['fuse', 4.55, 3.24, 3.707]);
  assert.match(footprint(s), /<path /);
  assert.doesNotMatch(footprint(s), /placeholder|NaN/);
  for (const name of ['F-1812', 'FUSE1812', 'Fuse:F_1812_4532Metric'])
    assert.deepEqual(footprintSize(name), s);
  const rotated = footprintSize('F1812_L4.7-W3.4', 90);
  assert.ok(Math.abs(rotated.boxWidth - 3.4) < 1e-8);
  assert.equal(rotated.boxHeight, 4.7);
  for (const name of ['1812', 'C1812', 'R_4532Metric']) {
    const chip = footprintSize(name);
    assert.deepEqual([chip.kind, chip.length, chip.width], ['chip', 4.5, 3.2]);
  }
  assert.equal(footprintSize('1812L400/16GR').unknown, true);
});
