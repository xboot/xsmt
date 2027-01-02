// Nominal body sizes in mm. Explicit dimensions in the footprint take priority.
const chips = {
  '01005': [0.4, 0.2], '0201': [0.6, 0.3], '0402': [1, 0.5],
  '0603': [1.6, 0.8], '0805': [2, 1.25], '1206': [3.2, 1.6],
  '1210': [3.2, 2.5], '2010': [5, 2.5], '2512': [6.3, 3.2],
  '3225': [3.2, 2.5],
};
// Metric codes can overlap inch codes (0402, 0603). Require a Metric suffix.
const metricChips = {
  '0402': '01005', '0603': '0201', '1005': '0402', '1608': '0603',
  '2012': '0805', '3216': '1206', '3225': '1210', '5025': '2010', '6332': '2512',
};

// Nominal top views, in mm. Terminal width is transverse to the lead span.
const diode = (length, width, span, terminal) => ({ kind: 'diode', length, width, span, terminal });
const ic = (length, width, span, pitch, pins, options) =>
  ({ kind: 'ic', length, width, span, pitch, pins, ...options });

export const packages = {
  CD54: { kind: 'inductor', length: 5, width: 5 },
  // ESD5451N Rev 1.7, p. 5. Two underside contacts along the long axis.
  DFN10062L: {
    kind: 'diode', leadless: true, length: 1, width: 0.6,
    pins: 2, pitch: 0.65, terminal: 0.5, depth: 0.25,
  },
  SOD123: diode(2.7, 1.6, 3.7, 0.6),
  SOD123F: diode(2.6, 1.6, 3.5, 0.9),
  SOD128: diode(3.8, 2.6, 4.7, 1.75),
  SOD323: diode(1.7, 1.25, 2.5, 0.325),
  SOD323F: diode(1.7, 1.25, 2.5, 0.325),
  SOD323FL: diode(1.7, 1.25, 2.5, 0.3),
  // Galaxy SOD-323HE and onsemi case 477AD. Underside pads are not visible.
  SOD323HE: diode(2, 1.3, 2.6, 0.8),
  SOD323EP: diode(2, 1.3, 2.5, 0.8),
  SOD523: diode(1.2, 0.8, 1.6, 0.3),
  SMA: diode(4.3, 2.6, 5.2, 1.5),
  SMB: diode(4.6, 3.6, 5.4, 2.1),
  SMC: diode(7.1, 6.2, 8.1, 3.05),

  LQFP48: ic(7, 7, 9, 0.5, 48, { quad: true }),
  LQFP100: ic(14, 14, 16, 0.5, 100, { quad: true }),
  LQFP64: ic(10, 10, 12, 0.5, 64, { quad: true }),
  LQFP44: ic(10, 10, 12, 0.8, 44, { quad: true }),
  SOIC8: ic(4.9, 3.9, 6, 1.27, 8),
  SOIC14: ic(8.65, 3.9, 6, 1.27, 14),
  TSSOP14: ic(5, 4.4, 6.4, 0.65, 14),
  TSSOP16: ic(5, 4.4, 6.4, 0.65, 16),
  MSOP8: ic(3, 3, 4.9, 0.65, 8),
  MSOP10: ic(3, 3, 4.9, 0.5, 10),
  SOIC16: ic(9.9, 3.9, 6, 1.27, 16),
  SOT223: ic(6.5, 3.5, 7, 2.3, 4, { tab: true }),
  SOT23: ic(2.9, 1.6, 2.8, 0.95, 3, { offset: 90 }),
  SOT323: ic(2, 1.25, 2.1, 0.65, 3),
  SOT353: ic(2, 1.25, 2.1, 0.65, 5),
  SOT363: ic(2, 1.25, 2.1, 0.65, 6),
};

const aliases = {
  DFN10062: 'DFN10062L', DFN10062BI: 'DFN10062L', DFN10062LBI: 'DFN10062L',
  DFN10062LBI1: 'DFN10062L', // EasyEDA DFN1006-2L-BI-1, e.g. TPESD8L3.3CT5G
  DFN10062LRD: 'DFN10062L', // ESD5341N-ES, body and inset contacts only
  DO214AC: 'SMA', DO214AA: 'SMB', DO214AB: 'SMC',
  SC76: 'SOD323', SC90: 'SOD323F', SC79: 'SOD523',
  SC703: 'SOT323', SC705: 'SOT353', SC706: 'SOT363',
};

export function lookupPackage(family) {
  const key = aliases[family] || family.replace(/^SOP(?=\d)/, 'SOIC');
  if (packages[key]) return packages[key];
  const sot = key.match(/^SOT23([356])$/);
  if (sot) return { ...packages.SOT23, pins: Number(sot[1]) };
  const metric = key.match(/^(\d+)METRIC$/);
  const chip = chips[metric ? metricChips[metric[1]] : key];
  if (chip) return { kind: 'chip', length: chip[0], width: chip[1] };
}

// Straight through-hole headers. Approximate the housing as one pitch per pin.
function header(rows, columns, pitch, offset = 0, socket = false) {
  const pins = rows * columns;
  if (!pins || pins > 256 || pitch < 0.5 || pitch > 5.08) return;
  return {
    kind: 'header', rows, columns, pitch, pins, offset, socket,
    length: columns * pitch, width: rows * pitch,
  };
}

export function lookupHeader(name) {
  const lail = name.match(/^(?:CONN-TH_)?LAIL-PZ(\d+(?:\.\d+)?)-(\d+)P(?:X([12]))?-L$/);
  if (lail) return header(Number(lail[3] || 1), Number(lail[2]), Number(lail[1]));

  const hdr = name.match(/^HDR-TH_(\d+)P-P(\d+(?:\.\d+)?)-V(?:-([MF]))?$/);
  if (hdr) return header(1, Number(hdr[1]), Number(hdr[2]), 0, hdr[3] === 'F');

  // KiCad numbers the pins along local Y.
  const ki = name.match(/^PIN(HEADER|SOCKET)_0?([12])X(\d+)_P(\d+(?:\.\d+)?)MM_VERTICAL$/);
  if (ki) return header(Number(ki[2]), Number(ki[3]), Number(ki[4]), 90, ki[1] === 'SOCKET');
}

// Only verified series codes describe a body. The suffix encodes electrical
// options and the last two digits do not consistently represent height.
const inductorSizes = {
  PSTMAA160808: [1.6, 0.8], PSTMAA160865: [1.6, 0.8],
  FTC160808: [1.6, 0.8], FTC160865: [1.6, 0.8], FTC303020: [3, 3],
};

export function lookupInductor(name) {
  const model = name.replace(/^IND-SMD_/, '');
  const code = model.match(/^(PSTMAA\d{6}(?=-|_|$)|FTC\d{6}(?=[SD]|_|$))/)?.[1];
  const size = inductorSizes[code];
  if (size) return { kind: 'inductor', length: size[0], width: size[1] };
  if (/^IND-SMD(?:_|$)/.test(name)) return { kind: 'inductor' };
}

// A single size denotes pad diameter. Keep drilled and multi-pad names separate.
export function lookupTestPoint(name) {
  const match = name.match(/^TEST[-_ ]?POINT[-_ ](?:PAD[-_ ])?D?(\d+(?:\.\d+)?)(?:X(\d+(?:\.\d+)?))?MM$/);
  if (!match) return;
  const length = Number(match[1]);
  return { kind: 'testPoint', round: !match[2], length, width: Number(match[2] ?? match[1]) };
}

// Only interpret metric codes in crystal names or explicit SMDxxxx-nP names.
// A bare 3225 can also describe a passive and does not specify a pin count.
const crystalSizes = {
  1612: [1.6, 1.2], 2016: [2, 1.6], 2520: [2.5, 2],
  3225: [3.2, 2.5], 5032: [5, 3.2], 7050: [7, 5],
};

export function lookupCrystal(name) {
  const named = /^(?:CRYSTAL|XTAL)(?=[_-]|\d)/.test(name);
  if (!named && !/^SMD\d{4}[-_][24]P$/.test(name)) return;
  const pins = name.match(/(?:^|[-_])([24])P(?:IN)?(?=[_-]|$)/)?.[1];
  const code = name.match(/(?:^|[-_]|SMD|CRYSTAL|XTAL)(\d{4})(?=[_-]|$)/)?.[1];
  const [length, width] = crystalSizes[code] ?? [];
  return { kind: 'crystal', length, width, pins: Number(pins || 0) };
}

// Taishan Pi RK3576 footprint: 125.9842 mil drill, 120 mil mask radius.
// The unqualified library name does not encode the actual outer diameter.
export function lookupMountingHole(pkg) {
  const name = pkg.trim().toUpperCase().replace(/^[A-Z0-9_.+-]+:/, '');
  if (!/^M3[ _-]+125 *[X×] *300(?: *MIL)?$/.test(name)) return;
  const [drill, diameter] = name.endsWith('MIL') ? [3.175, 7.62] : [3.2, 6.096];
  return { kind: 'mountingHole', round: true, drill, length: diameter, width: diameter };
}

// Top-view housing width, depth and distance from placement origin towards
// the opening (mm), measured from the RK3576 PCB component outlines.
const ports = {
  'USB-C-SMD_TYPE-C-6PIN-2MD-073': ['C', 8.9, 7.35, 1.326],
  'USB-C-SMD_TYPE-C-24P-QT': ['C', 8.9, 7.9, 1.359],
  'USB-A-TH_AF-SS-JB17.6': ['A', 14.7, 17.6, 4.05],
  'USB-A-TH_UEA1112C-UHS6-4F': ['A', 13.9, 17.5, 3.73],
  'HDMI-SMD_HDMI-19PIN-043': ['HDMI', 14.8, 11.8, 1.98],
  'RJ45-TH_HR911130A': ['RJ45', 16.04, 21.3, 2.245, 180],
};

// Generic side-entry shells are illustrative. Do not infer a contact layout
// or placement offset from a pin count or a controller's part number.
const portFamilies = [
  [/^(?:USB[-_ ]?(?:TYPE[-_ ]?)?C|TYPE[-_ ]?C)(?=[-_ ]|$)/, 'C', 8.9, 7.35],
  [/^USB[-_ ]?(?:TYPE[-_ ]?)?A(?=[-_ ]|$)/, 'A', 14, 14],
  [/^(?:MICRO[-_ ]?USB|USB[-_ ]?MICRO)(?:[-_ ]?B)?(?=[-_ ]|$)/, 'Micro', 7.5, 5.9],
  [/^(?:MINI[-_ ]?USB|USB[-_ ]?MINI)(?:[-_ ]?B)?(?=[-_ ]|$)/, 'Mini', 7.7, 9.2],
];

export function lookupPort(name) {
  const preset = ports[name];
  if (preset) {
    const [port, length, width, front, offset = 0] = preset;
    return { kind: 'port', port, length, width, front, offset };
  }
  const model = name.replace(/^USB-(?:SMD|TH)_(?=TYPE[-_ ]?[AC]|MICRO[-_ ]?USB|MINI[-_ ]?USB)/, '');
  const family = portFamilies.find(([pattern]) => pattern.test(model));
  if (!family || /(?:^|[-_ ])(?:VERTICAL|UPRIGHT|PLUG|CABLE)(?:[-_ ]|$)/.test(name)) return;
  const [, port, length, width] = family;
  return { kind: 'port', port, length, width, estimated: true };
}

// RK3576 Taishan Pi 3M. Local offsets use SVG axes (+X right, +Y down).
// Keep these layouts specific to the source footprints, not reference names.
// Coordinates below are local, in mm, measured from the CPL origin.
// Include both solder tabs and contacts in the selectable envelope.
function flex(length, width, pins, pitch, { bodyY, padY, padW, padH, tabX, tabY, tabW, tabH, staggered = false }) {
  const otherY = staggered ? -padY : padY;
  const top = Math.min(bodyY - width / 2, Math.min(padY, otherY) - padH / 2, tabY - tabH / 2);
  const bottom = Math.max(bodyY + width / 2, Math.max(padY, otherY) + padH / 2, tabY + tabH / 2);
  return {
    kind: 'flex', length, width, pins, pitch, bodyY, padY, padW, padH, tabX, tabY, tabW, tabH, staggered,
    extentX: Math.max(length, 2 * tabX + tabW), extentY: bottom - top, centerY: (top + bottom) / 2,
  };
}

const layouts = {
  // The CPL Mid point is already the center of the LPDDR5 body.
  'LPDDR5-315BALL': { kind: 'ic', leadless: true, length: 12.4, width: 15 },
  'FPC-SMD_P0.30-31P_FGS-XJ-H1.0': flex(10.9, 3.2, 31, 0.3, {
    bodyY: 0.151, padY: 1.453, padW: 0.3, padH: 0.65, staggered: true,
    tabX: 5.15, tabY: 1.103, tabW: 0.4, tabH: 0.95,
  }),
  'FPC-SMD_AFC01-S06FCC-00': flex(7.4, 5.4, 6, 0.5, {
    bodyY: 1.71, padY: -1.34, padW: 0.3, padH: 1.5,
    tabX: 2.95, tabY: 1.34, tabW: 2, tabH: 1.6,
  }),
  'FPC-SMD_30P-P0.50_XUNPU_FPC-05F-30PH20': flex(19.4, 5.12, 30, 0.5, {
    bodyY: 1.553, padY: -1.288, padW: 0.3, padH: 1.25,
    tabX: 8.94, tabY: 1.288, tabW: 2, tabH: 2.5,
  }),
  'AFC11-S30ICA-00': flex(20.6, 2, 30, 0.5, {
    bodyY: 0, padY: 1.2, padW: 0.4, padH: 1.4, staggered: true,
    tabX: 9, tabY: 0, tabW: 2, tabH: 2.4,
  }),
  'HC-1.25-2PLT': {
    kind: 'wire', length: 7.3, width: 3.42, extentX: 8.15, extentY: 4.82,
    centerY: 0.22, pins: 2, pitch: 1.25,
  },
};

export function lookupLayout(name) {
  if (name === 'CONN-SMD-30P_AFC11-S30ICA-00') return layouts['AFC11-S30ICA-00'];
  if (name === 'CONN-SMD_HC-1.25-2PLT') return layouts['HC-1.25-2PLT'];
  return layouts[name];
}
