import { footprintSize } from './footprint.js';

const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const rect = (x, y, w, h, fill = 'currentColor', radius = 0.1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}"/>`;
function footprint(size) {
  const { length: w, width: h, span, pitch, ic, pins, quad, unknown, diode } = size;
  if (unknown) return '<circle r=".5" fill="currentColor"/>';
  if (!ic) {
    const full = diode ? Math.max(w, span) : w;
    return (
      rect(-full / 2, -h / 2, full, h) +
      rect(-w * 0.26, -h / 2, w * 0.52, h, '#132d2d') +
      rect(-w * 0.18, -h * 0.4, w * 0.36, h * 0.8, '#34534c')
    );
  }
  const sides = quad ? 4 : 2;
  const leads = repeat(sides, (k) => {
    const along = quad && k % 2 ? h : w;
    const across = quad && k % 2 ? w : h;
    const n = sides === 2 && pins === 4 ? (k ? 1 : 3) :
      Math.floor(pins / sides) + Number(k < pins % sides);
    if (!n || span <= across) return '';
    const step = Math.min(pitch || along / n, along / Math.max(1, n - 0.45));
    const thickness = n === 1 ? Math.min(along * 0.36, 1.3) :
      Math.min(step * 0.52, along - step * (n - 1));
    return `<g transform="rotate(${k * 360 / sides})">${repeat(n, (i) =>
      rect((i - (n - 1) / 2) * step - thickness / 2, -span / 2,
        thickness, (span - across) / 2 + 0.04, 'currentColor', 0.03)
    )}</g>`;
  });
  const edge = Math.min(0.16, w / 12, h / 12);
  return leads + rect(-w / 2, -h / 2, w, h, 'currentColor', edge) +
    rect(-w / 2 + edge, -h / 2 + edge, w - 2 * edge, h - 2 * edge, '#0a1a1c', edge);
}

// Keep a spatial index of bodies and place external labels in available gaps.
function labelLayout(rows, sizes) {
  const cells = new Map();
  function intersects(x, y, w, h, insert) {
    for (let i = Math.floor((x - w) / 4); i <= (x + w) / 4; i++) {
      for (let j = Math.floor((y - h) / 4); j <= (y + h) / 4; j++) {
        const key = i + ',' + j;
        const nearby = cells.get(key) || [];
        if (insert) {
          nearby.push({ x, y, w, h });
          cells.set(key, nearby);
        } else if (nearby.some(b => Math.abs(x - b.x) < w + b.w && Math.abs(y - b.y) < h + b.h)) return true;
      }
    }
    return false;
  }
  for (const r of rows) {
    const size = sizes.get(r);
    intersects(r.x, -r.y, size.boxWidth / 2, size.boxHeight / 2, true);
  }
  return (r, size) => {
    const w = Math.min(50, r.ref.length) * 0.24 + 0.06;
    const gap = size.boxHeight / 2 + 0.54;
    for (const dy of [-gap, gap]) {
      if (!intersects(r.x, -r.y + dy, w, 0.4, false)) {
        intersects(r.x, -r.y + dy, w, 0.4, true);
        return dy + 0.26;
      }
    }
    return null;
  };
}

function component(r, i, active, size, placeLabel) {
  const { length, width, rotation, boxWidth, boxHeight, unknown, ic } = size;
  const ref = r.ref.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  const dimensions = unknown ? '尺寸未知' : `本体约 ${length} × ${width} mm`;
  const inside = ic && !unknown;
  const font = inside ? Math.min(1.5, boxHeight * 0.53, Math.min(boxWidth, width) / (r.ref.length * 0.75)) : 0.76;
  const labelY = inside ? font * 0.34 : placeLabel(r, size);
  const label = labelY === null && !active ? '' :
    `<text class="silk" text-anchor="middle" y="${labelY ?? -boxHeight / 2 - 0.24}" font-size="${font}">${ref}</text>`;
  const selection = active ?
    `<rect x="${-boxWidth / 2 - 0.24}" y="${-boxHeight / 2 - 0.24}" width="${boxWidth + 0.48}" height="${boxHeight + 0.48}" rx=".2" stroke="#fff" fill="none" stroke-width=".14"/>` : '';
  return `<g data-index="${i}" class="${r.nc ? 'nc' : r.layer.toLowerCase()} ${active ? 'highlight' : ''}" transform="translate(${r.x} ${-r.y})"><title>${ref} · ${dimensions}</title>
    <g transform="rotate(${-rotation})">${footprint(size)}</g>
    ${label}
    ${selection}</g>`;
}
function artwork() {
  const holes = repeat(
    4,
    (i) =>
      `<circle cx="${i % 2 ? 76 : 4}" cy="${i < 2 ? 4 : 54}" r="2" fill="#071815" stroke="#8eaf91" stroke-width=".65"/>`,
  );
  const headers = repeat(2, (j) =>
    repeat(
      24,
      (i) =>
        `<circle cx="${10.1 + i * 2.6}" cy="${j ? 54 : 4}" r=".82" fill="#081c1a" stroke="#c5ae68" stroke-width=".4"/>`,
    ),
  );
  const traces = repeat(
    4,
    (j) =>
      `<g transform="translate(40 29) scale(${j % 2 ? -1 : 1} ${j > 1 ? -1 : 1})">${repeat(12, (i) => `<path d="M ${i * 0.85 - 5} 7 v${2 + i * 0.4} l${i - 5} ${Math.abs(i - 5)} V25 M7 ${i * 0.85 - 5} h${4 + i * 0.34} l${Math.abs(i - 6)} ${i - 6} H32"/>`)}</g>`,
  );
  return (
    rect(0, 0, 80, 58, '#10332e', 2.2) +
    '<rect x=".1" y=".1" width="79.8" height="57.8" rx="2.1" stroke="#498875" stroke-width=".22" fill="none"/><g stroke="#235248" fill="none" stroke-width=".16">' +
    traces +
    '</g>' +
    headers +
    holes
  );
}
export function boardView(svg, select) {
  const sizes = new WeakMap();
  let zoom = 1,
    dx = 0,
    dy = 0,
    drag,
    box,
    extent,
    parts = [];
  const scale = document.querySelector('#scale');
  function fit() {
    zoom = 1;
    dx = dy = 0;
    update();
  }
  function update() {
    if (!box) return;
    svg.setAttribute(
      'viewBox',
      [
        box.cx + dx - box.w / zoom / 2,
        box.cy + dy - box.h / zoom / 2,
        box.w / zoom,
        box.h / zoom,
      ].join(' '),
    );
    scale.textContent = Math.round(zoom * 100) + '%';
  }
  function point(e) {
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.getScreenCTM().inverse(),
    );
  }
  function magnify(f, e) {
    const old = zoom;
    zoom = Math.max(0.3, Math.min(50, zoom * f));
    if (e) {
      const p = point(e);
      dx += (p.x - box.cx - dx) * (1 - old / zoom);
      dy += (p.y - box.cy - dy) * (1 - old / zoom);
    }
    update();
  }
  svg.onwheel = (e) => {
    e.preventDefault();
    magnify(e.deltaY > 0 ? 0.85 : 1 / 0.85, e);
  };
  svg.onpointerdown = (e) => {
    drag = {
      x: e.clientX,
      y: e.clientY,
      dx,
      dy,
      target: e.target.closest('[data-index]'),
    };
    svg.setPointerCapture(e.pointerId);
  };
  svg.onpointermove = (e) => {
    const p = point(e);
    document.querySelector('#coords').textContent =
      'X: ' + p.x.toFixed(2) + '  Y: ' + (-p.y).toFixed(2) + ' mm';
    if (!drag) return;
    const ratio = svg.getScreenCTM().a;
    dx = drag.dx - (e.clientX - drag.x) / ratio;
    dy = drag.dy - (e.clientY - drag.y) / ratio;
    update();
  };
  svg.onpointercancel = () => (drag = null);
  svg.onpointerup = (e) => {
    if (drag?.target && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4)
      select(parts[drag.target.dataset.index]);
    drag = null;
  };
  document.querySelector('#plus').onclick = () => magnify(1.25);
  document.querySelector('#minus').onclick = () => magnify(0.8);
  document.querySelector('#fit').onclick = fit;
  function bounds(rows) {
    return rows.reduce(
      ([a, b, c, d], r) => {
        const { boxWidth, boxHeight } = sizes.get(r);
        return [
          Math.min(a, r.x - boxWidth / 2),
          Math.min(b, -r.y - boxHeight / 2),
          Math.max(c, r.x + boxWidth / 2),
          Math.max(d, -r.y + boxHeight / 2),
        ];
      },
      [Infinity, Infinity, -Infinity, -Infinity],
    );
  }

  function focus(group) {
    if (!group.length || !box) return;
    const [left, top, right, bottom] = bounds(group);
    // SVG preserves aspect ratio, so the viewport can extend beyond the viewBox.
    const aspect = svg.clientWidth / svg.clientHeight || box.w / box.h;
    const halfW = Math.max(box.w, box.h * aspect) / (2 * zoom);
    const halfH = Math.max(box.h, box.w / aspect) / (2 * zoom);
    const cx = box.cx + dx;
    const cy = box.cy + dy;
    if (
      left >= cx - halfW && right <= cx + halfW &&
      top >= cy - halfH && bottom <= cy + halfH
    ) return;

    dx = (left + right) / 2 - box.cx;
    dy = (top + bottom) / 2 - box.cy;
    update();
  }

  function load(rows, demo) {
    for (const r of rows) sizes.set(r, footprintSize(r.pkg, r.angle));
    extent = demo ? [0, -58, 80, 0] : bounds(rows);
    const [x, y, X, Y] = extent,
      m = demo ? 5 : 6;
    box = {
      cx: (x + X) / 2,
      cy: (y + Y) / 2,
      w: X - x + 2 * m,
      h: Y - y + 2 * m,
      demo,
    };
    fit();
  }
  function draw(rows, selected) {
    parts = rows;
    const placeLabel = labelLayout(rows, sizes);
    const [x, y, X, Y] = extent;
    svg.innerHTML =
      (box.demo
        ? '<g transform="translate(0 -58)">' + artwork() + '</g>'
        : rect(x - 3, y - 3, X - x + 6, Y - y + 6, '#10332e', 1)) +
      rows
        .map((r, i) => component(r, i, selected.includes(r), sizes.get(r), placeLabel))
        .join('');
  }
  return { load, draw, focus, fit };
}
