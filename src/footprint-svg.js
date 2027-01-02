const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const rect = (x, y, w, h, fill = 'currentColor', radius = 0.1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}"/>`;

export function footprint(size) {
  return renderers[size.kind](size);
}

function unknown({ length: w, width: h }) {
  // Six dash-dot repeats around the rounded marker, with a dash at each corner.
  return `<rect class="placeholder" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx=".16"
      fill="currentColor" fill-opacity=".09" stroke="currentColor" stroke-width=".13"
      stroke-dasharray=".414 .262 .016 .262" stroke-dashoffset=".333" stroke-linecap="round"/>
      <circle r=".15" fill="currentColor"/>`;
}

function body(w, h) {
  const edge = Math.min(0.16, w / 12, h / 12);
  return rect(-w / 2, -h / 2, w, h, 'currentColor', edge) +
    rect(-w / 2 + edge, -h / 2 + edge, w - 2 * edge, h - 2 * edge, 'var(--body-fill)', edge);
}

function diode({ length: w, width: h, span, terminal, leadless, pitch, depth }) {
  if (leadless) {
    const gap = Math.min(pitch, w * 0.8);
    const dx = Math.min(depth, w - gap, gap * 0.8);
    const dy = Math.min(terminal, h);
    return body(w, h) + repeat(2, i =>
      rect((i - 0.5) * gap - dx / 2, -dy / 2, dx, dy, 'currentColor', 0.03));
  }
  const full = Math.max(w, span);
  const lead = Math.min(terminal ?? h / 2, h);
  return rect(-full / 2, -lead / 2, full, lead) + body(w, h);
}

function chip({ length: w, width: h }) {
  return rect(-w / 2, -h / 2, w, h) +
    rect(-w * 0.26, -h / 2, w * 0.52, h, 'var(--bg)') +
    rect(-w * 0.18, -h * 0.4, w * 0.36, h * 0.8, 'var(--body-fill)');
}

function ic({ length: w, width: h, span, pitch, pins, quad, leadless, tab }) {
  const sides = quad ? 4 : 2;
  const leads = repeat(sides, (k) => {
    const along = quad && k % 2 ? h : w;
    const across = quad && k % 2 ? w : h;
    const n = tab && pins === 4 ? (k ? 1 : 3) :
      Math.floor(pins / sides) + Number(k < pins % sides);
    if (!n || (!leadless && span <= across)) return '';
    // QFN/DFN terminations sit inside the package outline.
    const depth = leadless ? Math.min(0.35, across * 0.2) : (span - across) / 2 + 0.04;
    const outer = leadless ? across : span;
    // The two terminals opposite a row of three occupy the outer positions.
    const slots = pins === 5 ? 3 : n;
    const step = Math.min(pitch || along / slots, along / Math.max(1, slots - 0.45));
    const spacing = slots > n ? 2 * step : step;
    const thickness = tab && n === 1 ? Math.min(along * 0.36, 1.3) :
      Math.min(step * 0.52, along - step * (slots - 1));
    return `<g transform="rotate(${k * 360 / sides})">${repeat(n, (i) =>
      rect((i - (n - 1) / 2) * spacing - thickness / 2, -outer / 2,
        thickness, depth, 'currentColor', 0.03)
    )}</g>`;
  });
  return leadless ? body(w, h) + leads : leads + body(w, h);
}

function header({ length, width, rows, columns, pitch, socket }) {
  const side = pitch * (socket ? 0.46 : 0.26);
  const pin = socket
    ? rect(-side / 2, -side / 2, side, side, 'currentColor', 0) +
      rect(-side * 0.34, -side * 0.34, side * 0.68, side * 0.68, 'var(--bg)', 0)
    : rect(-side / 2, -side / 2, side, side, 'currentColor', 0);
  return body(length, width) + repeat(rows, row => repeat(columns, column => {
    const x = (column - (columns - 1) / 2) * pitch;
    const y = (row - (rows - 1) / 2) * pitch;
    return `<g transform="translate(${x} ${y})">${pin}</g>`;
  }));
}

function inductor({ length: w, width: h }) {
  const end = Math.min(w * 0.2, h * 0.3);
  const radius = Math.min(w, h) * 0.06;
  return body(w, h) +
    rect(-w / 2, -h * 0.34, end, h * 0.68, 'currentColor', radius) +
    rect(w / 2 - end, -h * 0.34, end, h * 0.68, 'currentColor', radius);
}

function testPoint({ length, width, round }) {
  return round ? `<circle r="${length / 2}" fill="currentColor"/>`
    : rect(-length / 2, -width / 2, length, width, 'currentColor', 0);
}

function crystal({ length: w, width: h, pins }) {
  const d = Math.min(w, h);
  const padW = w * 0.13, padH = h * (pins === 4 ? 0.23 : 0.5);
  const pads = repeat(pins, i => {
    const x = i % 2 ? w / 2 - padW : -w / 2;
    const y = pins === 4 ? (i < 2 ? -0.43 : 0.2) * h : -padH / 2;
    return rect(x, y, padW, padH, 'currentColor', d * 0.025);
  });
  // Schematic symbol, not a polarity mark or manufacturer inscription.
  const symbol = `<path transform="scale(${d})" d="M-.28 0H-.14M-.14 -.13V.13M-.065 -.16H.065V.16H-.065Z M.14 -.13V.13M.14 0H.28"
    fill="none" stroke="currentColor" stroke-width=".045" stroke-linejoin="round"/>`;
  return body(w, h) + pads + symbol;
}

function mountingHole({ length, drill }) {
  const rim = Math.min(0.12, (length - drill) / 4);
  return `<circle r="${length / 2}" fill="currentColor"/>
    <circle r="${length / 2 - rim}" fill="var(--body-fill)"/>
    <circle r="${drill / 2 + rim}" fill="currentColor"/>
    <circle r="${drill / 2}" fill="var(--bg)"/>`;
}

// Top views in a 100 × 100 local box. The double line is the mating edge.
const shells = {
  A: 'M-49 49V-43H-37V-49H37V-43H49V49Z',
  C: 'M-49 42V-29H-43V-42Q-43 -49 -36 -49H36Q43 -49 43 -42V-29H49V42Q49 49 42 49H-42Q-49 49 -49 42Z',
  Micro: 'M-49 49V18L-42 8V-40H-29V-49H29V-40H42V8L49 18V49Z',
  Mini: 'M-49 49V10H-42V-36L-30 -49H30L42 -36V10H49V49Z',
  HDMI: 'M-49 49V-22L-38 -34V-49H38V-34L49 -22V49Z',
  RJ45: 'M-49 49V-49H49V49Z',
};

// The local mating edge is +Y. Point the trident toward it.
const usbMark = `<g transform="rotate(180)"><path d="M0 17V-15M0 10L-10 0V-6M0 4L10 -6V-11"
  fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
  <circle cy="16" r="4"/><circle cx="-10" cy="-7" r="3.2"/>
  <path d="M0 -21L-4.5 -13H4.5Z M6.8 -14H13.2V-7.6H6.8Z"/></g>`;
const portMarks = {
  HDMI: `<path d="M-22 -10H22V2L14 10H-14L-22 2Z" fill="none" stroke="currentColor" stroke-width="2.8"/>
    <path d="M-15 -3H15V1H-15Z"/>`,
  RJ45: `<path d="M-17 -13H17V7H8V13H-8V7H-17Z" fill="none" stroke="currentColor" stroke-width="2.6"/>
    ${repeat(8, i => rect(-13.4 + i * 3.5, -12, 2.3, 8))}`,
};

function port({ length, width, port: type }) {
  const d = Math.min(length, width);
  const lip = type === 'C' ? 'M-42 41H42' : 'M-49 41H49';
  const side = type === 'Micro' || type === 'Mini' ? 42 : 49;
  const tabs = repeat(2, i => rect(i ? side - 5 : -side, -19, 5, 26, 'currentColor', 0.6));
  return `<g transform="scale(${length / 100} ${width / 100})">
    <path d="${shells[type]}" fill="var(--body-fill)" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
    <path d="${lip}" stroke="currentColor" stroke-width="2.5"/>${tabs}
  </g>
  <g class="port-symbol" transform="scale(${d / 100})" fill="currentColor">
    ${portMarks[type] ?? usbMark}
  </g>`;
}

function flex(size) {
  const { length, width, pins, pitch, staggered, flipY, centerY, bodyY,
    padY, padW, padH, tabX, tabY, tabW, tabH } = size;
  const tabs = repeat(2, i => rect((i ? tabX : -tabX) - tabW / 2, tabY - tabH / 2, tabW, tabH));
  const slotY = bodyY + (staggered ? 0 : width * 0.23);
  const slotW = (pins - 1) * pitch + Math.min(1.7, length - (pins - 1) * pitch);
  const slotH = staggered ? 1.3 : 0.95;
  const contacts = repeat(pins, i => {
    const x = (i - (pins - 1) / 2) * pitch;
    const y = staggered && i % 2 ? -padY : padY;
    return rect(x - padW / 2, y - padH / 2, padW, padH, 'currentColor', 0.04);
  });
  const fingers = repeat(pins, i => {
    const x = (i - (pins - 1) / 2) * pitch;
    const y = staggered ? (i % 2 ? -0.6 : 0.22) : -0.19;
    return rect(x - pitch * 0.24, slotY + y, pitch * 0.48, 0.38, 'currentColor', 0.03);
  });
  return `<g transform="scale(1 ${flipY ? -1 : 1}) translate(0 ${-centerY})">
    <g transform="translate(0 ${bodyY})">${body(length, width)}</g>
    ${tabs}${contacts}
    ${rect(-slotW / 2, slotY - slotH / 2, slotW, slotH, 'var(--bg)')}${fingers}
  </g>`;
}

function wire({ length, width, pins, pitch }) {
  // The housing center is 0.30 mm below the overall pad envelope center.
  const leads = repeat(pins, i => rect((i - 0.5) * pitch - 0.4, -2.41, 0.8, 1.62));
  const tabs = repeat(2, i => rect((i ? 2.9 : -2.9) - 1.175, -0.09, 2.35, 2.5));
  const shell = `<g transform="translate(0 0.3)">${body(length, width)}</g>` +
    `<path d="M-1.75 -.89H1.75V1.4H.78V1.75H-.78V1.4H-1.75Z" fill="var(--bg)"/>`;
  return leads + tabs + shell + repeat(pins, i =>
    rect((i - 0.5) * pitch - 0.2, -0.53, 0.4, 1.58, 'currentColor', 0.04));
}

const renderers = { unknown, flex, wire, port, chip, diode, ic, header, inductor, testPoint, crystal, mountingHole };
