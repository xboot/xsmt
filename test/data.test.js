import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, inspectCoordinates, split, placements, materials, csv, cplCsv } from '../src/data.js';
import { demo } from '../src/demo.js';

test('mounted coordinates roundtrip including bottom and angles', () => {
  const active = placements(demo());
  assert.deepEqual(parse(csv(active)), active);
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
  assert.equal(r.dnp, true);
  assert.equal(r.layer, 'Top');
});
test('decimal comma, tab, no layer, numeric mount', () => {
  const [r] = parse(
    'Ref\tX\tY\tRot\tPopulate\nA1\t1,5\t0\t0\t0',
    'mm',
    'Bottom',
  );
  assert.equal(r.x, 1.5);
  assert.equal(r.dnp, true);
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
test('split by layer before applying independent material limits', () => {
  const rows = parse([
    'Ref,Value,X,Y,Rot,Side',
    'R1,A,1,2,0,B',
    'R2,A,1,2,0,T',
    'R3,B,1,2,0,T',
    'R4,C,1,2,0,T',
    'R5,A,1,2,0,T',
    'R6,D,1,2,0,B',
  ].join('\n'));
  const refs = (mode, limit) => split(rows, mode, limit).map(g => g.map(r => r.ref));
  assert.deepEqual(refs('all'), [['R1', 'R2', 'R3', 'R4', 'R5', 'R6']]);
  assert.deepEqual(refs('layer'), [['R2', 'R3', 'R4', 'R5'], ['R1', 'R6']]);
  assert.deepEqual(refs('material', 2), [['R2', 'R5', 'R3'], ['R4'], ['R1', 'R6']]);
  assert.deepEqual(split(rows.slice(0, 1), 'material', 30), [[rows[0]]]);
  for (const limit of [0, -1, 1.5, NaN]) assert.throws(() => refs('material', limit), /正整数/);
  assert.throws(() => refs('count', 2), /未知导出方式/);
});
test('export respects manual DNP edits and reimport detects value markers again', () => {
  const rows = parse(
    'Designator,Comment,Mid X(mil),Mid Y(mil),Rotation,Layer\nC1,NC,100,100,90,T\nC2,100nF,25,40,0,B',
  );
  assert.equal(rows[0].dnp, true);
  assert.equal(rows[0].x, 2.54);
  rows[0].dnp = false;
  rows[1].dnp = true;
  const exported = csv(placements(rows));
  assert.equal(exported.trim().split('\r\n')[1], 'C1,NC,,2.54,2.54,90,Top');
  assert.doesNotMatch(exported, /C2/);
  assert.equal(parse(exported)[0].dnp, true);
});

test('ignore custom NC column while honoring DNP and value markers', () => {
  const rows = parse([
    'Ref,Value,X(mm),Y(mm),Rot,Layer,NC,DNP',
    'C1,100nF,1,2,0,Top,1,',
    'C2,NC,1,2,0,Top,0,',
    'C3,10uF,1,2,0,Top,0,Yes',
    'C4,NC,1,2,0,Top,1,No',
  ].join('\n'));
  assert.deepEqual(rows.map(row => row.dnp), [false, true, true, false]);
});

test('NC markers in references, footprints and part numbers do not suppress placement', () => {
  const rows = parse([
    'Ref,Footprint,X,Y,Layer,Rotation,Device,MPN,Value',
    'NC-1,0402,0,0,T,0,,,100nF',
    'C2,0402-DNP,1,2,B,180,,,100nF',
    'C3,0402,1,2,T,90,,ABC-NC,100nF',
    'C4,0402,1,2,B,270,DNI,,100nF',
    'C6720,C0402,120.548mm,30.251mm,T,180,C0402,,DNP',
  ].join('\n'));
  assert.deepEqual(rows.map(row => row.dnp), [false, false, false, false, true]);
});

test('parameters and part numbers use the first nonempty field by priority per row', () => {
  const rows = parse([
    'Ref,X,Y,Rot,Side,Device,Part Number,MPN,Name,Comment,Value',
    'R1,1,2,0,T,D1,P1,M1,N1,C1,V1',
    'R2,1,2,0,T,D2,P2,  ,N2,C2,  ',
    'R3,1,2,0,T,D3,,,N3,,',
    'R4,1,2,0,T,,,,,,',
  ].join('\n'));
  assert.deepEqual(rows.map(r => [r.value, r.part]), [
    ['V1', 'M1'], ['C2', 'P2'], ['N3', 'D3'], ['', ''],
  ]);
});

test('extended CPL uses Value and MPN while preserving original CPL fields', () => {
  const [row] = parse([
    'Designator,Device,Footprint,Mid X,Mid Y,Ref X,Ref Y,Pad X,Pad Y,Pins,Layer,Rotation,SMD,Comment,Name,Value,MPN',
    'R1,DEV,0603,1,2,1,2,1,2,2,T,0,Yes,10k,Resistor,20k,ABC',
  ].join('\n'));
  assert.deepEqual([row.value, row.part], ['20k', 'ABC']);
  const [original] = parse(cplCsv([row]));
  assert.deepEqual([original.value, original.part], ['10k', 'DEV']);
});

test('JLC CPL uses centers, initializes DNP from SMD, keeps device and all columns', () => {
  const header = 'Designator,Device,Footprint,Mid X,Mid Y,Ref X,Ref Y,Pad X,Pad Y,Pins,Layer,Rotation,SMD,Comment,Name';
  const raw = [
    header,
    'R1,TYPE-A,R0603,1mm,-2mm,3mm,4mm,5mm,6mm,2,B,270,Yes,1kΩ,1kΩ',
    'R2,TYPE-B,R0603,2mm,0mm,3mm,4mm,5mm,6mm,2,B,0,Yes,1kΩ,1kΩ',
    'J1,HEADER,TH,3mm,4mm,3mm,4mm,5mm,6mm,2,T,90,No,Header,Header',
    'C1,TYPE-C,C0603,0mm,4mm,3mm,4mm,5mm,6mm,2,T,90,Yes,1uF,NC',
  ].join('\r\n');
  const rows = parse(raw);
  const mounted = placements(rows);
  assert.equal(mounted.length, 2);
  assert.equal(materials(mounted).length, 2);
  assert.equal(rows[2].dnp, true);
  assert.equal(rows[2].smd, false);
  assert.equal(rows[3].dnp, true);
  assert.deepEqual([rows[0].x, rows[0].y, rows[0].angle, rows[0].layer], [1, -2, 270, 'Bottom']);
  assert.deepEqual(parse(cplCsv(mounted)), mounted);
  assert.throws(() => parse(raw.replace('Yes', 'Unknown')), /SMD/);
});

test('manual DNP choices control placement lists, BOM and all split modes', () => {
  const rows = parse([
    'Ref,X,Y,Rot,Side,SMD,是否贴片,Value',
    'R1,1,2,0,T,Yes,是,1k',
    'R2,2,3,0,T,No,是,2k',
    'R3,3,4,0,B,Yes,否,3k',
    'R4,4,5,0,B,Yes,是,4k',
  ].join('\n'));
  assert.deepEqual(rows.map(r => r.dnp), [false, true, true, false]);
  rows[0].dnp = true;
  rows[1].dnp = false;
  const active = placements(rows);
  assert.deepEqual(parse(csv(active)).map(r => r.ref), ['R2', 'R4']);
  assert.equal(materials(active).length, 2);
  assert.doesNotMatch(csv(active, true), /R1|R3/);
  for (const mode of ['layer', 'material', 'all']) {
    assert.deepEqual(split(active, mode, 1).flat(), active);
  }
  rows.forEach(r => { r.dnp = true; });
  assert.deepEqual(placements(rows), []);
});

test('coordinate CSV omits DNP and MPN and BOM starts with Value without an empty column', () => {
  const rows = demo().slice(0, 2);
  assert.equal(csv(rows).trim().split('\r\n')[0],
    'Designator,Value,Footprint,Mid X(mm),Mid Y(mm),Rotation,Layer');
  assert.equal(csv(rows, true).trim(), [
    'Value,Footprint,Quantity,Top,Bottom,Designator',
    'STM32F405,LQFP64,1,1,0,U1',
    'AMS1117,SOT-223,1,1,0,U2',
  ].join('\r\n'));
});

test('imported part numbers distinguish BOM entries without changing coordinate columns', () => {
  const rows = parse([
    'Ref,Value,Footprint,X,Y,Rot,Side,MPN',
    'R2,10k,0603,1,2,0,T,A',
    'R3,10k,0603,3,4,90,B,A',
    'R4,10k,0603,5,6,0,T,B',
  ].join('\n'));
  assert.equal(csv(rows, true).trim(), [
    'Value,Footprint,Quantity,Top,Bottom,Designator,Part Number',
    '10k,0603,2,1,1,R2 R3,A',
    '10k,0603,1,1,0,R4,B',
  ].join('\r\n'));
  assert.equal(csv(rows).trim().split('\r\n')[1], 'R2,10k,0603,1,2,0,Top');
});

test('import asks only about missing units and board side', () => {
  const flags = (text) => {
    const { needsUnit, needsSide } = inspectCoordinates(text);
    return [needsUnit, needsSide];
  };
  assert.deepEqual(flags(csv(demo())), [false, false]);
  assert.deepEqual(flags('Ref,X,Y,Rot,Side\nR1,1mm,2mil,0,T'), [false, false]);
  assert.deepEqual(flags('Units: mm\nRef,X,Y,Rot\nR1,1,2,0'), [false, true]);
  assert.deepEqual(flags('Ref,X,Y,Rot,Side\nR1,1mm,2,0,T'), [true, false]);
  const raw = 'Ref,X,Y,Rot\nR1,100,2mm,90';
  assert.deepEqual(flags(raw), [true, true]);
  assert.throws(() => parse(raw), /板面/);
  const [r] = parse(raw, 'mil', 'Bottom');
  assert.deepEqual([r.x, r.y, r.layer], [2.54, 2, 'Bottom']);
  assert.throws(() => inspectCoordinates('Ref,X,Y,Rot,Side\nR1,1,2,90,inner'), /板面/);
});

test('DNP takes priority over aliases, mount flags and value markers', () => {
  const rows = parse([
    'Ref,X,Y,Rot,Side,DNF,DNP,Fitted,Value',
    'R1,1,2,0,T,Yes,No,No,NC',
    'R2,1,2,0,T,No,Yes,Yes,10k',
    'R3,1,2,0,T,Yes,,Yes,10k',
    'R4,1,2,0,T,,,No,10k',
  ].join('\n'));
  assert.deepEqual(rows.map(r => r.dnp), [false, true, true, true]);
});
