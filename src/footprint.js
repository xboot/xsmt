// Nominal body sizes in mm. Explicit dimensions in the footprint take priority.
const chips = {
  '01005': [0.4, 0.2], '0201': [0.6, 0.3], '0402': [1, 0.5],
  '0603': [1.6, 0.8], '0805': [2, 1.25], '1206': [3.2, 1.6],
  '1210': [3.2, 2.5], '2010': [5, 2.5], '2512': [6.3, 3.2],
  '3225': [3.2, 2.5], 'CD54': [5, 5],
};
// Length, width, lead span, pitch and pin count for common short names.
const packages = {
  LQFP64: [10, 10, 12, 0.5, 64],
  LQFP44: [10, 10, 12, 0.8, 44],
  SOIC8: [4.9, 3.9, 6, 1.27, 8],
  SOIC16: [9.9, 3.9, 6, 1.27, 16],
  SOT223: [6.5, 3.5, 7, 2.3, 4],
  SOT23: [2.9, 1.6, 2.8, 0.95, 3],
};

export function footprintSize(pkg, angle = 0) {
  const name = pkg.toUpperCase();
  const family = name.split('_')[0].replace(/[- ]/g, '');
  const sot = /^SOT23(?:[356])?$/.test(family);
  const quad = /QFP|QFN/.test(family);
  const diode = /^SOD/.test(family);
  const ic = quad || /^(?:[A-Z]*SOP|SOIC|SOT|[A-Z]*BGA|DFN)/.test(family);
  const preset = packages[sot ? 'SOT23' : family];
  const chip = chips[family.replace(/^(?:LED|[RCL])(?=\d)/, '')];
  const metric = name.match(/(?:^|_)(\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)MM(?:_|$)/);
  const dimension = (key) => {
    const match = name.match(new RegExp('(?:^|[_-])' + key + '(\\d+(?:\\.\\d+)?)(?=[_-]|$)'));
    const n = Number(match?.[1]);
    return n > 0 && n <= 200 ? n : undefined;
  };
  let length = dimension('L') || Number(metric?.[1]) || preset?.[0] || chip?.[0];
  let width = dimension('W') || Number(metric?.[2]) || preset?.[1] || chip?.[1];
  const unknown = !(length > 0 && width > 0 && length <= 200 && width <= 200);
  // Marker bounds for preview and label layout only, not physical dimensions.
  if (unknown) {
    length = 1.6;
    width = 1.2;
  }
  const pins = Number(family.match(/(?:QFP|QFN|SOP|SOIC|SOT23)(\d+)$/)?.[1]) || preset?.[4] || 0;
  const span = unknown ? 0 : dimension('LS') || preset?.[2] || 0;
  const pitch = dimension('P') || preset?.[3];
  // SOT-23 has its pin rows along local Y in the JLC footprint convention.
  const rotation = angle + (sot ? 90 : 0);
  const x = Math.max(length, diode || quad ? span : 0);
  const y = Math.max(width, ic ? span : 0);
  const a = rotation * Math.PI / 180;
  const cos = Math.abs(Math.cos(a)), sin = Math.abs(Math.sin(a));
  return {
    length, width, rotation, span, pitch, quad, ic, unknown, diode,
    pins: pins <= 256 && !unknown ? pins : 0,
    boxWidth: x * cos + y * sin,
    boxHeight: x * sin + y * cos,
  };
}
