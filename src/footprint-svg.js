const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const rect = (x, y, w, h, fill = 'currentColor', radius = 0.1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}"/>`;

export function footprint(size) {
  const drawing = renderers[size.kind](size);
  return size.flipY ? `<g transform="scale(1 -1)">${drawing}</g>` : drawing;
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

function diode({ length: w, width: h, span, terminal, leadless, pitch, depth, padW }) {
  if (leadless) {
    const gap = Math.min(pitch, w * 0.8);
    const dx = Math.min(depth, w - gap, gap * 0.8);
    const dy = Math.min(terminal, h);
    return body(w, h) + repeat(2, i =>
      rect((i - 0.5) * gap - dx / 2, -dy / 2, dx, dy, 'currentColor', 0.03));
  }
  const full = Math.max(w, span);
  if (padW) return repeat(2, i => rect(i ? full / 2 - padW : -full / 2,
    -terminal / 2, padW, terminal, 'currentColor', 0.03)) + body(w, h);
  const lead = Math.min(terminal ?? h / 2, h);
  return rect(-full / 2, -lead / 2, full, lead) + body(w, h);
}

function fuse({ length, width, pitch }) {
  const end = Math.min(length * 0.25, Math.max(length * 0.1, length - pitch));
  const contacts = repeat(2, i => rect(i ? length / 2 - end : -length / 2, -width / 2, end, width));
  return body(length, width) + contacts +
    `<path transform="scale(${length} ${width})" d="M-.26 0H.26M-.14 -.09H.14V.09H-.14Z"
      fill="none" stroke="currentColor" stroke-width=".03"/>`;
}

function chip({ length: w, width: h }) {
  return rect(-w / 2, -h / 2, w, h) +
    rect(-w * 0.26, -h / 2, w * 0.52, h, 'var(--bg)') +
    rect(-w * 0.18, -h * 0.4, w * 0.36, h * 0.8, 'var(--body-fill)');
}

function ic({ length: w, width: h, span, pitch, pins, quad, leadless, tab, sidePins }) {
  const sides = quad ? 4 : 2;
  const leads = repeat(sides, (k) => {
    const along = quad && k % 2 ? h : w;
    const across = quad && k % 2 ? w : h;
    const n = sidePins ? sidePins[k] : tab && pins === 4 ? (k ? 1 : 3) :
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

function header({ length, width, rows, columns, pitch, socket, padW, padH, extentY }) {
  const side = pitch * (socket ? 0.46 : 0.26);
  const pin = socket
    ? rect(-side / 2, -side / 2, side, side, 'currentColor', 0) +
      rect(-side * 0.34, -side * 0.34, side * 0.68, side * 0.68, 'var(--bg)', 0)
    : rect(-side / 2, -side / 2, side, side, 'currentColor', 0);
  const grid = draw => repeat(rows, row => repeat(columns, column => {
    const x = (column - (columns - 1) / 2) * pitch;
    const y = (row - (rows - 1) / 2) * pitch;
    return draw(x, y);
  }));
  const pads = padW ? grid((x, y) => rect(x - padW / 2, y < 0 ? -extentY / 2 : extentY / 2 - padH, padW, padH)) : '';
  return pads + body(length, width) + grid((x, y) => `<g transform="translate(${x} ${y})">${pin}</g>`);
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
  const { length, width, pins, pitch, staggered, centerY, bodyY,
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
  return `<g transform="translate(0 ${-centerY})">
    <g transform="translate(0 ${bodyY})">${body(length, width)}</g>
    ${tabs}${contacts}
    ${rect(-slotW / 2, slotY - slotH / 2, slotW, slotH, 'var(--bg)')}${fingers}
  </g>`;
}

function miniPci({ pins, pitch }) {
  // Staggered rows with a four-pitch key gap after the first eight pairs.
  const contacts = repeat(pins, i => {
    const x = 11.8 - i * pitch / 2 - (i >= 16 ? 4 * pitch : 0);
    return rect(x - 0.3, i % 2 ? 3.1 : -5.1, 0.6, 2, 'currentColor', 0.04);
  });
  const tabs = repeat(2, i => rect(i ? 13.5 : -15.8, -5.1, 2.3, 3.2));
  return `${contacts}${tabs}
    <path d="M-14.85 -3.37H14.85V4.63H13.1V3.83H-13.1V4.63H-14.85Z"
      fill="var(--body-fill)" stroke="currentColor" stroke-width=".2"/>
    ${rect(-12.9, 0, 16.1, 2.1, 'var(--bg)')}${rect(4.8, 0, 8.1, 2.1, 'var(--bg)')}
    ${repeat(pins / 2, i => rect(11.4 - (i + (i >= 8 ? 4 : 0)) * pitch, 0, 0.4, 0.75))}
  `;
}

function cardSlot({ length, width, centerY }) {
  const sides = repeat(2, i => {
    const x = i ? 5.975 : -7.575;
    const pad = (y, h) => rect(x, y - h / 2, 1.6, h, 'currentColor', 0.05);
    return pad(-7.85, 1.6) + (i ? '' : pad(-5.97, 0.7)) + pad(-4.55, 0.5) +
      pad(-3.04, 1.6) + pad(-1.2, 1) + repeat(7, j => pad(j * 0.88 - 0.19, 0.5));
  });
  const slots = repeat(2, i => {
    const x = i ? 6.45 : -6.45;
    return rect(x - 0.6, 6.85, 1.2, 2, 'currentColor', 0.6) +
      rect(x - 0.3, 7.15, 0.6, 1.4, 'var(--bg)', 0.3);
  });
  return `<g transform="translate(0 ${-centerY})">${sides}</g>${body(length, width)}
    <g transform="translate(0 ${-centerY})">${slots}</g>
    <path d="M-5.5 8.35H5.5M-3 4V-2L-1 -4H3V4Z" fill="none" stroke="currentColor" stroke-width=".32"/>
    ${repeat(5, i => rect(-0.85 + i * 0.7, -3.35, 0.4, 1.65, 'currentColor', 0.04))}`;
}

function shSocket({ length, width, pitch, centerY }) {
  const pads = repeat(2, i => rect((i - 0.5) * pitch - 0.25, 0.525, 0.5, 1.4) +
    rect(i ? 1 : -2.2, -2.225, 1.2, 2));
  return `<g transform="translate(0 ${-centerY})">${pads}
    <g transform="translate(0 -0.65)">${body(length, width)}</g>
    ${rect(-1.65, -1.85, 3.3, 1.85, 'var(--bg)')}
    ${repeat(2, i => rect((i - 0.5) * pitch - 0.16, -1.42, 0.32, 1.2))}
  </g>`;
}

function nut() {
  return `<circle r="2.1" fill="var(--body-fill)" stroke="currentColor" stroke-width=".16"/>
    <circle r="1.92" fill="none" stroke="currentColor" stroke-width=".75"
      stroke-dasharray="2.796 .22" stroke-dashoffset="-.11"/>
    <circle r="1.4" fill="var(--bg)" stroke="currentColor" stroke-width=".1"/>`;
}

function led({ length, width, pitch, extentX, extentY }) {
  const pad = extentX - pitch;
  return repeat(2, i => rect((i - 0.5) * pitch - pad / 2, -extentY / 2, pad, extentY, 'currentColor', 0.03)) +
    body(length, width) + rect(-0.38, -0.18, 0.07, 0.36, 'currentColor', 0.01) +
    `<circle r=".14" fill="currentColor"/>`;
}

function microphone({ length, pitch, drill, centerY }) {
  const holes = repeat(2, i => `<circle cx="${(i - 0.5) * pitch}" r="${drill / 2}" fill="var(--bg)"/>`);
  return `<circle r="${length / 2 - 0.08}" fill="var(--body-fill)" stroke="currentColor" stroke-width=".16"/>
    <g transform="translate(0 ${-centerY})">
      ${rect(-pitch / 2 - 0.55, -0.55, 1.1, 1.1)}
      <circle cx="${pitch / 2}" r=".55" fill="currentColor"/>${holes}
    </g>
    <path d="M-1.08 -.74H-.32M-.7 -1.12V-.36M.32 -.74H1.08" stroke="currentColor" stroke-width=".14"/>`;
}

function audioJack({ length, width, centerY, rotation }) {
  // Pad centers are relative to the CPL origin. The 1.2 mm lip faces local +Y.
  const pads = (x, ys) => ys.map(y => rect(x - 1.25, y - 0.7, 2.5, 1.4)).join('');
  return `<g transform="translate(0 ${-centerY})">
    ${pads(-3.45, [-2.1, 0.1, 3])}${pads(3.45, [-4, -1.8, 1.1, 4])}
  </g>
  <g transform="translate(0 -0.6)">${body(length, width - 1.2)}</g>
  <g transform="translate(0 6.65)">${body(5.5, 1.2)}</g>
  <g transform="rotate(${rotation})">
    <path d="M-1.6 .75V-.35a1.6 1.6 0 0 1 3.2 0V.75" fill="none" stroke="currentColor" stroke-width=".3"/>
    ${rect(-1.75, 0, 0.88, 1.55, 'currentColor', 0.26)}${rect(0.87, 0, 0.88, 1.55, 'currentColor', 0.26)}
  </g>`;
}

function sideSwitch({ length, width, centerY }) {
  const rear = rect(-0.4, -1.9, 0.8, 1.5) +
    repeat(2, i => rect((i ? 1.175 : -1.175) - 0.5, -1.9, 1, 1.5));
  const tabs = repeat(2, i => rect(i ? 1.25 : -2.45, 0.8, 1.2, 0.7));
  const slots = repeat(2, i => `<g transform="translate(${i ? 2.15 : -2.15} 0.15)">
    ${rect(-0.4, -0.45, 0.8, 0.9, 'currentColor', 0.4)}
    ${rect(-0.25, -0.4, 0.5, 0.8, 'var(--bg)', 0.25)}
  </g>`);
  return `<g transform="translate(0 ${-centerY})">
    ${rear}${tabs}${body(length, width)}${slots}
    ${rect(-0.87, width / 2, 1.74, 0.9, 'currentColor', 0.16)}
    <g fill="none" stroke="currentColor" stroke-width=".14" stroke-linecap="round">
      <path d="M-1.45 .25H-.94M.94 .25H1.45M-.64 .17L.65 -.55"/>
      <circle cx="-.78" cy=".25" r=".16"/><circle cx=".78" cy=".25" r=".16"/>
    </g>
  </g>`;
}

function coax({ length, width, extentX, extentY }) {
  const signal = rect(-extentX / 2, -0.5, 1.05, 1, 'currentColor', 0.04);
  const grounds = repeat(2, i => rect(-1.1, i ? extentY / 2 - 1.05 : -extentY / 2,
    2.2, 1.05, 'currentColor', 0.04));
  // The housing is flush with the edge opposite the signal pad.
  return `${signal}<g transform="translate(${(extentX - length) / 2} 0)">
    ${grounds}${body(length, width)}
    <circle r="0.94" fill="var(--bg)" stroke="currentColor" stroke-width="0.16"/>
    <circle r="0.22" fill="currentColor"/>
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

const renderers = { unknown, miniPci, cardSlot, shSocket, nut, led, microphone, audioJack, sideSwitch, flex, coax, wire, port, fuse, chip, diode, ic, header, inductor, testPoint, crystal, mountingHole };
