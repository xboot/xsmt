import { footprintSize } from './footprint.js';

const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const rect = (x, y, w, h, fill = 'currentColor', radius = 0.1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}"/>`;
function footprint(size) {
  const { length: w, width: h, span, pitch, ic, pins, quad, unknown, diode } = size;
  if (unknown) {
    // Six dash-dot repeats around the rounded marker, with a dash at each corner.
    return `<rect class="placeholder" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx=".16"
      fill="currentColor" fill-opacity=".09" stroke="currentColor" stroke-width=".13"
      stroke-dasharray=".414 .262 .016 .262" stroke-dashoffset=".333" stroke-linecap="round"/>
      <circle r=".15" fill="currentColor"/>`;
  }
  if (!ic) {
    const full = diode ? Math.max(w, span) : w;
    return (
      rect(-full / 2, -h / 2, full, h) +
      rect(-w * 0.26, -h / 2, w * 0.52, h, 'var(--bg)') +
      rect(-w * 0.18, -h * 0.4, w * 0.36, h * 0.8, 'var(--body-fill)')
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
    rect(-w / 2 + edge, -h / 2 + edge, w - 2 * edge, h - 2 * edge, 'var(--body-fill)', edge);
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
    const side = size.boxWidth / 2 + w + 0.18;
    for (const [dx, dy] of [[0, -gap], [0, gap], [side, 0], [-side, 0]]) {
      if (!intersects(r.x + dx, -r.y + dy, w, 0.4, false)) {
        intersects(r.x + dx, -r.y + dy, w, 0.4, true);
        return [dx, dy + 0.26];
      }
    }
    return null;
  };
}

function component(r, i, active, size, placeLabel) {
  const { length, width, rotation, boxWidth, boxHeight, unknown, ic } = size;
  const ref = r.ref.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  const dimensions = unknown ? '封装尺寸未知，点划线框仅标示位置' : `本体约 ${length} × ${width} mm`;
  const inside = ic && !unknown;
  const font = inside ? Math.min(1.5, boxHeight * 0.53, Math.min(boxWidth, width) / (r.ref.length * 0.75)) : 0.76;
  const position = inside ? [0, font * 0.34] : placeLabel(r, size);
  const [labelX, labelY] = position ?? [0, -boxHeight / 2 - 0.24];
  const label = `<text class="silk${position ? '' : ' crowded'}" text-anchor="middle" x="${labelX}" y="${labelY}" font-size="${font}">${ref}</text>`;
  const status = (r.layer === 'Top' ? '顶层' : '底层') + (r.dnp ? ' · 不贴装' : '');
  const details = [r.ref, r.value, r.pkg, status, dimensions].filter(Boolean).join(' · ')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  return `<g data-index="${i}" class="${r.layer.toLowerCase()}${r.dnp ? ' dnp' : ''} ${active ? 'highlight' : ''}" transform="translate(${r.x} ${-r.y})">
    <title>${details}&#10;X ${r.x} mm · Y ${r.y} mm · ${r.angle}°</title>
    <g transform="rotate(${-rotation})">${footprint(size)}</g>
    <rect class="outline" x="${-boxWidth / 2 - 0.26}" y="${-boxHeight / 2 - 0.26}" width="${boxWidth + 0.52}" height="${boxHeight + 0.52}" rx=".2" fill="${r.dnp ? 'url(#dnp-hatch)' : 'none'}" vector-effect="non-scaling-stroke"/>
    ${label}
  </g>`;
}

const hatchIds = ['dnp-hatch', 'dnp-hover', 'dnp-selected'];
const hatch = `<defs>${hatchIds.map(id => `<pattern id="${id}" patternUnits="userSpaceOnUse" width="6.4" height="6.4">
  <rect width="6.4" height="6.4" fill-opacity=".11"/>
  <rect width="1.4" height="6.4" fill-opacity=".84"/>
</pattern>`).join('')}</defs>`;

export function boardView(svg, select) {
  const sizes = new WeakMap();
  const indices = new WeakMap();
  let zoom = 1,
    dx = 0,
    dy = 0,
    tap,
    box,
    substrate,
    parts = [];
  const scale = document.querySelector('#scale');
  document.querySelector('#unknown-legend svg').innerHTML = footprint(footprintSize(''));
  // Keep the hatch legible at any zoom, including fullscreen and window resizes.
  function updateHatch() {
    if (!box || !svg.clientWidth || !svg.clientHeight) return;
    const pixelsPerMm = zoom * Math.min(svg.clientWidth / box.w, svg.clientHeight / box.h);
    const spacing = Math.min(6.4, Math.max(4, pixelsPerMm * 0.25));
    const transform = `rotate(45) scale(${spacing / (6.4 * pixelsPerMm)})`;
    for (const id of hatchIds)
      svg.querySelector('#' + id)?.setAttribute('patternTransform', transform);
  }
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(updateHatch).observe(svg);
  function fit() {
    zoom = 1;
    dx = dy = 0;
    update();
    updateHatch();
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
  function magnify(f, e, to = e) {
    const old = zoom;
    zoom = Math.max(0.3, Math.min(50, zoom * f));
    if (e) {
      const p = point(e);
      dx += (p.x - box.cx - dx) * (1 - old / zoom);
      dy += (p.y - box.cy - dy) * (1 - old / zoom);
      if (to !== e) {
        // Keep the same board point under the moving pinch midpoint.
        const ratio = svg.getScreenCTM().a * zoom / old;
        dx -= (to.clientX - e.clientX) / ratio;
        dy -= (to.clientY - e.clientY) / ratio;
      }
    }
    update();
    updateHatch();
  }
  svg.onwheel = (e) => {
    e.preventDefault();
    magnify(e.deltaY > 0 ? 0.85 : 1 / 0.85, e);
  };
  const pointers = new Map();
  function pinch() {
    const [a, b] = pointers.values();
    return {
      clientX: (a.clientX + b.clientX) / 2,
      clientY: (a.clientY + b.clientY) / 2,
      distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
    };
  }
  function withinTap(e) {
    return tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < tap.threshold;
  }
  svg.onpointerdown = (e) => {
    pointers.set(e.pointerId, e);
    tap = pointers.size === 1 ? {
      x: e.clientX,
      y: e.clientY,
      threshold: e.pointerType === 'touch' ? 8 : 4,
      target: e.target.closest('[data-index]'),
    } : null;
    svg.setPointerCapture(e.pointerId);
  };
  svg.onpointermove = (e) => {
    const previous = pointers.get(e.pointerId);
    if (previous && !withinTap(e)) {
      tap = null;
      const before = pointers.size === 2 ? pinch() : previous;
      pointers.set(e.pointerId, e);
      if (pointers.size > 2) return;
      const after = pointers.size === 2 ? pinch() : e;
      if (pointers.size === 2) magnify(after.distance / before.distance, before, after);
      else {
        const ratio = svg.getScreenCTM().a;
        dx -= (after.clientX - before.clientX) / ratio;
        dy -= (after.clientY - before.clientY) / ratio;
        update();
      }
    }
    const p = point(e);
    document.querySelector('#coords').textContent =
      'X: ' + p.x.toFixed(2) + ' mm  Y: ' + (-p.y).toFixed(2) + ' mm';
  };
  svg.onpointercancel = svg.onlostpointercapture = (e) => {
    if (pointers.delete(e.pointerId)) tap = null;
  };
  svg.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (withinTap(e)) select(tap.target ? parts[tap.target.dataset.index] : null);
    tap = null;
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

  function load(rows) {
    for (const r of rows) sizes.set(r, footprintSize(r.pkg, r.angle));
    const [x, y, X, Y] = bounds(rows);
    // CPL has no board outline. Keep the full-file estimate stable across filters.
    const margin = 3;
    substrate = `<rect class="pcb" x="${x - margin}" y="${y - margin}"
      width="${X - x + 2 * margin}" height="${Y - y + 2 * margin}"
      rx="1.2" vector-effect="non-scaling-stroke"></rect>`;
    box = {
      cx: (x + X) / 2,
      cy: (y + Y) / 2,
      w: X - x + 12,
      h: Y - y + 12,
    };
    fit();
  }
  function mark(group, className, enabled) {
    const nodes = svg.querySelector('.placements').children;
    for (const part of group) {
      const index = indices.get(part);
      if (parts[index] === part)
        nodes[index].classList.toggle(className, enabled);
    }
  }
  function draw(rows, selected) {
    parts = rows;
    rows.forEach((part, i) => indices.set(part, i));
    const placeLabel = labelLayout(rows, sizes);
    const active = new Set(selected);
    const components = rows
      .map((r, i) => component(r, i, active.has(r), sizes.get(r), placeLabel))
      .join('');
    svg.innerHTML = substrate + hatch + '<g class="placements">' + components + '</g>';
    updateHatch();
  }
  function hover(group, enabled) {
    mark(group, 'hovered', enabled);
  }
  function highlight(previous, next) {
    mark(previous, 'highlight', false);
    mark(next, 'highlight', true);
  }
  return { load, draw, focus, fit, hover, highlight };
}
