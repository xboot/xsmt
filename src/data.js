import Papa from 'papaparse';
import { lookupMountingHole } from './packages.js';

const cplHeader = [
  'Designator', 'Device', 'Footprint', 'Mid X', 'Mid Y', 'Ref X', 'Ref Y',
  'Pad X', 'Pad Y', 'Pins', 'Layer', 'Rotation', 'SMD', 'Comment', 'Name',
];

export function cplCsv(rows) {
  if (!rows.every(r => r.cpl)) throw Error('缺少原始 CPL 数据');
  return '\uFEFF' + Papa.unparse([cplHeader, ...rows.map(r => r.cpl)], {
    quotes: true, newline: '\r\n',
  }) + '\r\n';
}

const aliases = {
  ref: 'designator|ref|refdes|reference|reference designator|位号|元件位号|器件位号',
  value: 'value',
  valueAlias: 'val|part value|参数|值|元件值|标称值|规格|型号',
  comment: 'comment|注释',
  name: 'name',
  pkg: 'package|pattern|footprint|封装|封装名|元件封装',
  x: 'x|midx|centerx|posx|xpos|midpointx|x坐标|坐标x|中心x|位置x',
  y: 'y|midy|centery|posy|ypos|midpointy|y坐标|坐标y|中心y|位置y',
  layer: 'layer|side|层|板层|层别|面|所在层',
  angle: 'rotation|rot|angle|rotate|角度|旋转|旋转角度',
  dnp: 'dnp',
  omit: 'dni|dnf|不贴|不贴装',
  mount: 'populate|fitted|mounted|mount|贴装|是否贴装|是否贴片|贴片',
  smd: 'smd|是否smd',
  mpn: 'mpn',
  partNumber: 'partnumber',
  part: 'manufacturerpartnumber|料号|物料编码|物料号|lcscpart#',
  device: 'device',
};
const clean = (s) =>
  s
    .toLowerCase()
    .replace(/\b(mm|mil|mils|inches|inch|in|deg)\b/g, '')
    .replace(/[\s()._#°:[\]-]/g, '');
function columns(header) {
  return Object.fromEntries(
    Object.entries(aliases).map(([key, names]) => [
      key,
      header.findIndex((h) =>
        names.split('|').some((n) => clean(n) === clean(h)),
      ),
    ]),
  );
}
function unit(s) {
  return s.match(/\b(mm|mils?|inches|inch|in)\b/i)?.[1].toLowerCase();
}
function number(s, defaultUnit, angle = false) {
  const m = s.match(
    /^([+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?)\s*(mm|mils?|in|inch|°|deg)?$/i,
  );
  if (!m || (m[2] && angle !== /°|deg/i.test(m[2])))
    throw Error('无效' + (angle ? '角度' : '坐标') + '「' + s + '」');
  const u = m[2]?.toLowerCase() || defaultUnit;
  const n =
    Number(m[1].replace(',', '.')) *
    (u?.startsWith('mil') ? 0.0254 : u?.startsWith('in') ? 25.4 : 1);
  if (!Number.isFinite(n) || Math.abs(n) > 1e8) throw Error('数值超出范围');
  return Number(n.toFixed(9));
}
export function parse(text, fallbackUnit = 'mm', fallbackSide = '') {
  const result = inspectCoordinates(text, fallbackUnit, fallbackSide);
  if (result.needsSide) throw Error('缺少板面列，请选择顶层或底层');
  return result.rows;
}

export function inspectCoordinates(text, fallbackUnit = 'mm', fallbackSide = '') {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  const start = lines.findIndex(
    (l) => /(designator|ref|位号)/i.test(l) && /x/i.test(l) && /y/i.test(l),
  );
  if (start < 0) throw Error('找不到表头，请检查位号、X 和 Y 列');
  const raw = lines.slice(start).join('\n');
  const delim = ['\t', ';', ','].find((d) => lines[start].includes(d));
  const parsed = delim
    ? Papa.parse(raw, { delimiter: delim })
    : {
        data: raw
          .split('\n')
          .map((l, i) => (i ? l : l.replace(/^#+/, '')).trim().split(/\s+/)),
        errors: [],
      };
  if (parsed.errors.length) throw Error('引号格式错误，请检查文件');
  const [header, ...records] = parsed.data;
  const c = columns(header);
  const indices = cplHeader.map(key => header.findIndex(h => clean(h) === clean(key)));
  const isCpl = indices.every(i => i >= 0);
  if ([c.ref, c.x, c.y, c.angle].includes(-1))
    throw Error('缺少位号、X、Y 或旋转角度列');
  const units =
    lines
      .slice(0, start)
      .filter((l) => /units?|单位/i.test(l))
      .map(unit)
      .find(Boolean);
  const needsSide = c.layer < 0 && !fallbackSide;
  let needsUnit = false;
  const legacyOrigin = lines.slice(0, start).includes('XSMT Origin: SMD');
  const origin = { header, records: [], units, dnpIndex: c.dnp };
  const rows = [],
    seen = new Set();
  for (const [i, r] of records.entries()) {
    if (!r.join('').trim() || r[0].startsWith('##')) continue;
    try {
      if (r.length !== header.length) throw Error('列数与表头不符');
      const get = (k) => r[c[k]]?.trim() || '';
      const cpl = isCpl ? indices.map(index => r[index]) : null;
      const field = key => cpl?.[cplHeader.indexOf(key)].trim() || '';
      const smd = get('smd');
      if (isCpl && !/^(yes|no)$/i.test(smd))
        throw Error('SMD 应为 Yes 或 No');
      const ref = get('ref'),
        value = get('value') || get('valueAlias') || get('comment') || get('name'),
        pkg = get('pkg'),
        part = get('mpn') || get('partNumber') || get('part') || get('device');
      if (!ref || seen.has(ref.toUpperCase()))
        throw Error('位号为空或重复 ' + ref);
      seen.add(ref.toUpperCase());
      const l = (c.layer < 0 ? fallbackSide : get('layer')).replace(
        /[.\s_-]/g,
        '',
      );
      const layer = /^(top(layer)?|t|front|fcu|顶层?|正面)$/i.test(l)
        ? 'Top'
        : /^(bottom(layer)?|bot|b|back|bcu|底层?|反面)$/i.test(l)
          ? 'Bottom'
          : '';
      if (!layer && !needsSide) throw Error('无法识别板面「' + l + '」');
      const axis = (k) => {
        const value = get(k);
        const declared = unit(header[c[k]]) || units;
        if (!declared && !/[a-z]$/i.test(value)) needsUnit = true;
        return number(value, declared || fallbackUnit);
      };
      const marker = (v) =>
        /(^|[^a-z0-9])(nc|dnp|dni|dnf|nm|no fit|do not populate)(?![a-z0-9])|不贴|不装|未装/i.test(
          v,
        );
      const omitFlag = (v) => {
        if (/^(1|true|yes|y|是)$/i.test(v) || marker(v)) return true;
        if (/^(0|false|no|n|否)$/i.test(v)) return false;
      };
      const dnp = legacyOrigin && /^(yes|no)$/i.test(smd)
        ? /^no$/i.test(smd)
        : omitFlag(get('dnp')) ?? omitFlag(get('omit')) ?? (
          marker(get('mount')) ||
          /^(0|false|no|n|否|not fitted)$/i.test(get('mount')) ||
          /^(0|false|no|n|否|非贴片|不贴片|插件|tht)$/i.test(smd) ||
          [value, field('Name')].some(marker) ||
          Boolean(lookupMountingHole(pkg))
        );
      const row = {
        ref,
        value,
        pkg,
        part,
        layer,
        x: axis('x'),
        y: axis('y'),
        angle: number(get('angle'), '', true),
        dnp,
        ...(isCpl ? { cpl, smd: /^yes$/i.test(smd) } : {}),
      };
      rows.push(row);
      origin.records.push({ ref, fields: r, row });
    } catch (e) {
      throw Error('第 ' + (start + i + 2) + ' 行 · ' + e.message);
    }
  }
  if (!rows.length) throw Error('没有器件记录');
  return { rows, needsSide, needsUnit, origin };
}
// File flags initialize dnp only at import. Manual changes take precedence thereafter.
export function placements(rows) {
  return rows.filter(r => !r.dnp);
}

export function materials(rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = JSON.stringify([
      r.part,
      r.value,
      r.pkg,
      !r.part && !r.value ? r.ref : '',
    ]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  return [...groups.values()];
}
export function split(rows, mode, limit) {
  if (mode === 'all') return rows.length ? [rows] : [];
  const layers = ['Top', 'Bottom']
    .map(layer => rows.filter(r => r.layer === layer))
    .filter(group => group.length);
  if (mode === 'layer') return layers;
  if (mode !== 'material') throw Error('未知导出方式');
  if (!Number.isSafeInteger(limit) || limit < 1) throw Error('每批物料上限须为正整数');
  const batches = [];
  for (const layer of layers) {
    const groups = materials(layer);
    for (let i = 0; i < groups.length; i += limit)
      batches.push(groups.slice(i, i + limit).flat());
  }
  return batches;
}
export function tableCsv(groups, bom) {
  // Filter after sorting so a skipped first reference cannot move a BOM row.
  return csv(placements(groups.flat()), bom);
}
export function csv(rows, bom = false) {
  const includePart = bom && rows.some(r => r.part);
  const header = bom
    ? ['Value', 'Footprint', 'Quantity', 'Top', 'Bottom', 'Designator']
    : [
        'Designator',
        'Value',
        'Footprint',
        'Mid X(mm)',
        'Mid Y(mm)',
        'Rotation',
        'Layer',
      ];
  if (includePart) header.push('Part Number');
  const data = bom
    ? materials(rows).map((g) => {
        const top = g.filter((r) => r.layer === 'Top').length;
        return [
          g[0].value,
          g[0].pkg,
          g.length,
          top,
          g.length - top,
          g.map((r) => r.ref).join(' '),
          ...(includePart ? [g[0].part] : []),
        ];
      })
    : rows.map((r) => [
        r.ref,
        r.value,
        r.pkg,
        r.x,
        r.y,
        r.angle,
        r.layer,
      ]);
  return (
    '\uFEFF' +
    Papa.unparse([header, ...data], { escapeFormulae: /^[=+@\t\r]|^-(?!\d)/ })
  );
}
