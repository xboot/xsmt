export function demo() {
  const rows = [],
    counts = {};
  function add(type, value, pkg, x, y, angle = 0, layer = 'Top', nc = false) {
    counts[type] = (counts[type] || 0) + 1;
    rows.push({
      ref: type + counts[type],
      value,
      pkg,
      x: +x.toFixed(3),
      y: +y.toFixed(3),
      angle,
      layer,
      nc,
      part: '',
    });
  }
  add('U', 'STM32F405', 'LQFP64', 40, 29);
  add('U', 'AMS1117', 'SOT-223', 15, 43, 90);
  add('U', 'W25Q64', 'SOIC-8', 62, 38, 90);
  add('U', 'CH340C', 'SOIC-16', 17, 24);
  add('U', 'MP1584', 'SOIC-8', 61, 16);
  add('Y', '8MHz', '3225', 29, 35, 90);
  add('Y', '32.768k', '3225', 51, 20);
  add('L', '4.7uH', 'CD54', 70, 16);
  for (let i = 0; i < 8; i++) {
    for (const [x, y, a] of [
      [27 + i * 3.7, 44, 90],
      [27 + i * 3.7, 14, 90],
      [8, 13 + i * 3.2, 0],
      [73, 24 + i * 3, 0],
    ]) {
      add(
        'C',
        i % 3 ? '100nF' : '10uF',
        i % 3 ? '0603' : '0805',
        x,
        y,
        a,
        'Top',
        i === 7 && x === 73,
      );
    }
  }
  for (let i = 0; i < 5; i++) {
    add('C', '1uF', '0603', 13 + i * 3.1, 35, 90);
    add('R', '10k', '0603', 27, 20 + i * 2.7, 0);
    add('R', '4.7k', '0603', 53, 24 + i * 3, 0);
    add('R', '1k', '0603', 63, 24 + i * 2.35, 0, 'Top', i === 2);
    add('R', '22R', '0603', 12 + i * 3.2, 14, 90);
    add('D', i % 2 ? 'GREEN' : 'RED', 'LED0805', 57 + i * 3.3, 46, 90);
  }
  for (let i = 0; i < 9; i++) {
    add('R', '100R', '0402', 27 + i * 3.15, 48, 90, 'Bottom', i === 0);
    add('C', '100nF', '0402', 27 + i * 3.15, 9.8, 90, 'Bottom');
    add('R', '0R', '0402', 68, 24 + i * 2.25, 0, 'Bottom', i === 8);
  }
  for (let i = 0; i < 4; i++)
    add('C', '22pF', '0402', 56 + i * 4, 10, 90, 'Bottom');
  return rows;
}

export function demoOrigin(rows) {
  return {
    header: ['Designator', 'Value', 'Footprint', 'Mid X(mm)', 'Mid Y(mm)', 'Rotation', 'Layer', 'DNP'],
    records: rows.map(r => ({
      ref: r.ref,
      fields: [r.ref, r.value, r.pkg, r.x, r.y, r.angle, r.layer, Number(r.nc)],
    })),
  };
}
