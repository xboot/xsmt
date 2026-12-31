import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, split, materials, csv } from '../src/data.js';
import { demo } from '../src/demo.js';

test('demo roundtrip including bottom, angles and NC', () => {
  assert.deepEqual(parse(csv(demo())), demo());
});
test('KiCad whitespace POS and inches', () => {
  const [r] = parse(
    '### Units = inches, Rot = deg.\n# Ref Val Package PosX PosY Rot Side\nR1 1k 0603 -1 2.1 -90 bottom\n## End',
  );
  assert.deepEqual([r.x, r.y, r.layer, r.angle], [-25.4, 53.34, 'Bottom', -90]);
});
test('Chinese headers, quoted CSV, NC and mixed units', () => {
  const [r] = parse(
    '位号,封装,参数,X坐标,Y坐标,角度,层\nC1,0603,"100nF, NC",100mil,2mm,90°,顶层',
  );
  assert.equal(r.x, 2.54);
  assert.equal(r.nc, true);
  assert.equal(r.layer, 'Top');
});
test('decimal comma, tab, no layer, numeric mount', () => {
  const [r] = parse(
    'Ref\tX\tY\tRot\tPopulate\nA1\t1,5\t0\t0\t0',
    'mm',
    'Bottom',
  );
  assert.equal(r.x, 1.5);
  assert.equal(r.nc, true);
  assert.equal(r.layer, 'Bottom');
});
test('reject unknown layers, bad numbers and duplicate references', () => {
  const h = 'Ref,X,Y,Rotation,Side\n';
  for (const s of [
    'R1,,1,0,T',
    'R1,0,1,0,inner',
    'R1,2,1,0,T\nR1,1,1,0,B',
    'R1,2mmX,1,0,T',
  ])
    assert.throws(() => parse(h + s));
});
test('split without losses or repeated materials', () => {
  const rows = demo().filter((r) => !r.nc);
  for (const mode of ['layer', 'count', 'material']) {
    const batches = split(rows, mode, 4);
    assert.equal(new Set(batches.flat()).size, rows.length);
    assert.equal(batches.flat().length, rows.length);
    if (mode === 'material') {
      assert.equal(
        batches.reduce((s, b) => s + materials(b).length, 0),
        materials(rows).length,
      );
      assert.ok(batches.every((b) => materials(b).length <= 4));
    }
    if (mode === 'layer')
      assert.ok(batches.every((b) => b.every((r) => r.layer === b[0].layer)));
    if (mode === 'count') assert.ok(batches.every((b) => b.length <= 4));
  }
  assert.throws(() => split(rows, 'count', 0));
});
test('NC flag and explicit review survive reimport', () => {
  const rows = parse(
    'Designator,Comment,Mid X(mil),Mid Y(mil),Rotation,Layer\nC1,NC,100,100,90,T\nC2,100nF,25,40,0,B',
  );
  assert.equal(rows[0].nc, true);
  assert.equal(rows[0].x, 2.54);
  rows[0].nc = false;
  rows[1].nc = true;
  assert.deepEqual(parse(csv(rows)), rows);
});
