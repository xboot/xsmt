const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const rect = (x, y, w, h, fill = 'currentColor', radius = 0.1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}"/>`;
function footprint(r) {
  const quad = /qfp|qfn|bga/i.test(r.pkg),
    ic = quad || /^(U|IC)/i.test(r.ref);
  if (ic) {
    const n = quad ? 16 : r.pkg.includes('16') ? 8 : 4;
    const w = quad ? 14 : 6,
      h = quad ? 14 : n * 1.05;
    const pins = repeat(
      quad ? 4 : 2,
      (k) =>
        `<g transform="rotate(${k * (quad ? 90 : 180)})">${repeat(n, (i) => rect(-w / 2 - 1.55, ((i + 0.2) * h) / n - h / 2, 1.65, (0.58 * h) / n))}</g>`,
    );
    return (
      pins +
      rect(-w / 2, -h / 2, w, h, '#0a1a1c', 0.45) +
      `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx=".35" fill="none" stroke="currentColor" stroke-width=".22"/><circle cx="${1 - w / 2}" cy="${1 - h / 2}" r=".37" fill="currentColor"/>`
    );
  }
  const w = /^[LY]/.test(r.ref) ? 4 : 2.8,
    h = w === 4 ? 2.8 : 1.34;
  return (
    rect(-w / 2, -h / 2, w, h) +
    rect(-w * 0.23, -h * 0.54, w * 0.46, h * 1.08, '#132d2d') +
    rect(-w * 0.17, -h * 0.41, w * 0.34, h * 0.82, '#34534c')
  );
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
  function load(rows, demo) {
    extent = demo
      ? [0, -58, 80, 0]
      : rows.reduce(
          ([a, b, c, d], r) => [
            Math.min(a, r.x),
            Math.min(b, -r.y),
            Math.max(c, r.x),
            Math.max(d, -r.y),
          ],
          [Infinity, Infinity, -Infinity, -Infinity],
        );
    const [x, y, X, Y] = extent,
      m = demo ? 5 : 12;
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
    const [x, y, X, Y] = extent;
    svg.innerHTML =
      (box.demo
        ? '<g transform="translate(0 -58)">' + artwork() + '</g>'
        : rect(x - 6, y - 6, X - x + 12, Y - y + 12, '#10332e', 1)) +
      rows
        .map((r, i) => {
          const ic = /^(U|IC)/i.test(r.ref);
          const active = selected.includes(r);
          const ref = r.ref.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
          return `<g data-index="${i}" class="${r.nc ? 'nc' : r.layer.toLowerCase()} ${active ? 'highlight' : ''}" transform="translate(${r.x} ${-r.y})"><title>${ref}</title>
        <g transform="rotate(${-r.angle})">${footprint(r)}</g>
        <text class="silk" text-anchor="middle" y="${ic ? 0.45 : r.angle % 180 === 0 ? -1.06 : -1.9}" font-size="${ic ? 1.55 : 1.05}">${ref}</text>
        ${active ? '<circle r="' + (ic ? 6 : 2.35) + '" stroke="#fff" fill="none" stroke-width=".32"/>' : ''}</g>`;
        })
        .join('');
  }
  return { load, draw };
}
