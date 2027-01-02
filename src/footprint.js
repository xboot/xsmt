import { lookupCrystal, lookupHeader, lookupInductor, lookupLayout, lookupMountingHole, lookupPackage, lookupPort, lookupTestPoint } from './packages.js';

// A known family can still be drawn from explicit dimensions without a preset.
function classify(family) {
  const preset = lookupPackage(family);
  if (preset) return preset;
  if (/^SOD/.test(family)) return { kind: 'diode' };
  // BGA/CSP contacts are underneath. A ball count alone gives no grid layout.
  if (/^[A-Z]*(?:BGA|CSP)(?:\d+L?)?$/.test(family)) return { kind: 'ic', leadless: true };
  const match = family.match(/^[A-Z]*?(QFP|QFN|DFN|SOP|SOIC|SOT)(\d*)$/);
  if (!match) return { kind: 'chip' };
  const [, type, count] = match;
  return {
    kind: 'ic',
    quad: type === 'QFP' || type === 'QFN',
    leadless: type === 'QFN' || type === 'DFN',
    pins: type === 'SOT' ? 0 : Number(count),
  };
}

function dimensions(name) {
  const values = {};
  for (const token of name.split(/[-_]/)) {
    const match = token.match(/^(LS|L|W|P)(\d+(?:\.\d+)?)(?:MM)?$/);
    if (!match) continue;
    const n = Number(match[2]);
    if (n > 0 && n <= 200) values[match[1]] = n;
  }
  return values;
}

export function footprintSize(pkg, angle = 0) {
  const raw = pkg.trim().toUpperCase().replace(/^[A-Z0-9_.+-]+:/, '')
    .replace(/^(?:D|TVS|ESD)[_-](?=DFN|SOD|DO-?214|SM[ABC](?:_|$))/, '')
    .replace(/^(SOD-?\d+)_(HE|EP|FL|F)(?=_|$)/, '$1$2');
  const name = raw.replace(/^(?:FUSE|F)[-_ ]*(?=\d)/, 'F')
    .replace(/^(?:ESD|TVS|LED|FB|[RCLD])[-_ ]*(?=\d)/, '');
  const family = name.split(/_|-(?=(?:LS|L|W|P)\d)/)[0]
    .replace(/(FN-?\d+)-1?EP$/, '$1').replace(/[- ]/g, '');
  const spec = lookupLayout(raw) || lookupPort(name) || lookupMountingHole(name) || lookupCrystal(name) || lookupTestPoint(name) || lookupHeader(name) ||
    lookupInductor(name) || classify(family);
  const kind = /^L[-_ ]*\d/.test(raw) && spec.kind === 'chip' ? 'inductor' : spec.kind;
  const dim = dimensions(name);
  const metric = name.match(/(?:^|_)(\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)MM(?:_|$)/);
  // KiCad SO packages specify width × length, with rows along local Y.
  const vertical = metric && /_P[\d.]+MM(?:_|$)/.test(name) && /^(?:[A-Z]*SOP|SOIC)\d+$/.test(family);
  const length = dim.L || Number(metric?.[vertical ? 2 : 1]) || spec.length;
  const width = dim.W || Number(metric?.[vertical ? 1 : 2]) || spec.width;
  // For these three-lead JLC layouts the two-pin edge faces right (BR) or down (BL).
  const edge = /^SOT-(?:23|323|523)-3_/.test(name) && name.match(/-B([RL])(?:_\d+)?$/);
  const offset = edge ? (edge[1] === 'R' ? -90 : 180) : spec.offset || 0;
  const rotation = angle + (vertical ? 90 : offset);
  if (!(length > 0 && width > 0 && length <= 200 && width <= 200)) {
    // Marker bounds are for preview and label placement only.
    return bounds({ kind: 'unknown', unknown: true, length: 2, width: 1, rotation, span: 0, pins: 0 });
  }
  return bounds({
    ...spec, kind, length, width, rotation, unknown: false,
    span: dim.LS || spec.span || 0, pitch: dim.P || spec.pitch,
    pins: spec.pins <= 256 ? spec.pins : 0,
  });
}

function bounds(size) {
  const { kind, length, width, span, rotation, quad, leadless } = size;
  const ic = kind === 'ic', diode = kind === 'diode';
  const x = Math.max(length, size.extentX || 0, (diode || quad) && !leadless ? span : 0);
  const y = Math.max(width, size.extentY || 0, ic && !leadless ? span : 0);
  const a = size.round ? 0 : rotation * Math.PI / 180;
  const cos = Math.abs(Math.cos(a)), sin = Math.abs(Math.sin(a));
  return { ...size, ic, diode, boxWidth: x * cos + y * sin, boxHeight: x * sin + y * cos };
}
