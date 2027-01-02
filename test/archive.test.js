import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { exportZip } from '../src/archive.js';
import { parse, split, inspectCoordinates, placements } from '../src/data.js';

const { rows, origin } = inspectCoordinates([
  'Ref,Value,X,Y,Rot,Side',
  'R10,A,1,2,0,T',
  'R3,B,1,2,0,T',
  'R2,A,1,2,0,T',
  'C1,A,1,2,0,B',
  'U1,D,1,2,0,T',
].join('\n'));

for (const [mode, expected] of Object.entries({
  all: { All: ['C1', 'R2', 'R3', 'R10', 'U1'] },
  layer: { Top: ['R2', 'R3', 'R10', 'U1'], Bottom: ['C1'] },
  material: { Top_01: ['R2', 'R3', 'R10'], Top_02: ['U1'], Bottom_01: ['C1'] },
})) {
  test(`ZIP contains sorted coordinates and one combined BOM for ${mode}`, () => {
    const files = unzipSync(exportZip('board', split(rows, mode, 2), mode, origin));
    assert.equal(Object.keys(files).length, Object.keys(expected).length + 2);
    assert.ok(files['board_Origin.csv']);
    for (const [key, refs] of Object.entries(expected)) {
      const base = 'board_' + key;
      const points = parse(strFromU8(files[base + '.csv']));
      assert.deepEqual(points.map(r => r.ref), refs);
    }
    const bom = strFromU8(files['board_BOM.csv']).trim().split('\r\n').slice(1);
    assert.deepEqual(bom, ['A,,3,2,1,C1 R2 R10', 'B,,1,1,0,R3', 'D,,1,1,0,U1']);
  });
}

test('Origin preserves unfiltered source fields and updates DNP flags in natural order', () => {
  const { rows, origin } = inspectCoordinates([
    'Units: mil',
    'Ref;X;Y;Rot;Side;DNP;Note',
    'R10;100;2;0;B;1;skip',
    'R3;3;2;0;T;0;hidden',
    'R2;4;2;0;T;0;custom, field',
  ].join('\n'));
  rows[1].dnp = true;
  const parts = split(placements(rows.filter(r => r.layer === 'Top')), 'all');
  const files = unzipSync(exportZip('test', parts, 'all', origin));
  const text = strFromU8(files['test_Origin.csv']);
  assert.match(text, /Ref,X,Y,Rot,Side,DNP,Note\r\nR2,4,2,0,T,No,"custom, field"/);
  assert.deepEqual(parse(text).map(r => [r.ref, r.dnp, r.x]), [
    ['R2', false, 0.1016], ['R3', true, 0.0762], ['R10', true, 2.54],
  ]);
});

test('Origin appends DNP without changing SMD and restores manual choices despite other placement flags', () => {
  const { rows, origin } = inspectCoordinates([
    'Ref,X,Y,Rot,Side,SMD',
    'R1,1,2,0,T,No',
    'R2,2,3,0,B,Yes',
  ].join('\n'));
  rows[0].dnp = false;
  rows[1].dnp = true;
  const files = unzipSync(exportZip('test', split(placements(rows), 'layer'), 'layer', origin));
  const text = strFromU8(files['test_Origin.csv']);
  assert.match(text, /Side,SMD,DNP\r\nR1,1,2,0,T,No,No\r\nR2,2,3,0,B,Yes,Yes/);
  assert.deepEqual(parse(text).map(r => r.dnp), [false, true]);
  assert.equal(origin.records[0].fields[5], 'No');
});

test('Origin migrates legacy SMD overrides to DNP without a private header', () => {
  const { rows, origin } = inspectCoordinates(
    'XSMT Origin: SMD\nRef,X,Y,Rot,Side,SMD,DNP\nR1,1,2,0,T,Yes,Yes',
  );
  assert.equal(rows[0].dnp, false);
  const files = unzipSync(exportZip('test', split(rows, 'all'), 'all', origin));
  const text = strFromU8(files['test_Origin.csv']);
  assert.doesNotMatch(text, /XSMT Origin/);
  assert.match(text, /T,Yes,No$/);
  assert.equal(parse(text)[0].dnp, false);
});

test('mounting holes default to DNP while explicit and manual choices survive Origin', () => {
  const { rows, origin } = inspectCoordinates([
    'Ref,Footprint,X(mm),Y(mm),Rot,Side,SMD,DNP',
    'M1,m3 125x300,1,2,0,T,Yes,',
    'M2,M3 125X300,2,2,0,T,Yes,',
    'M3,M3 125X300,3,2,0,T,Yes,No',
    'M4,M3,4,2,0,T,Yes,',
    'TP1,Test-Point-0.5mm,5,2,0,T,Yes,',
  ].join('\n'));
  assert.deepEqual(rows.map(r => r.dnp), [true, true, false, false, false]);
  rows[1].dnp = false;
  const files = unzipSync(exportZip('board', split(placements(rows), 'all'), 'all', origin));
  for (const name of ['board_All.csv', 'board_BOM.csv']) {
    const text = strFromU8(files[name]);
    assert.doesNotMatch(text, /\bM1\b/);
    assert.match(text, /\bM2\b/);
  }
  const source = strFromU8(files['board_Origin.csv']);
  assert.match(source, /M1,m3 125x300,1,2,0,T,Yes,Yes/);
  assert.deepEqual(parse(source).map(r => r.dnp), [true, false, false, false, false]);
});
