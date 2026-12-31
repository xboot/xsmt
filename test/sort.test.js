import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextSort, sortedGroups } from '../src/sort.js';
import { demo } from '../src/demo.js';
import { csv, materials, placements, split } from '../src/data.js';

test('natural reference order, descending and restore across pages', () => {
  const groups = Array.from({ length: 22 }, (_, i) => [{ ref: 'R' + (22 - i) }]);
  const up = nextSort(null, 'ref');
  const down = nextSort(up, 'ref');
  const ordered = sortedGroups(groups, up);
  assert.equal(ordered[1][0].ref, 'R2');
  assert.equal(ordered[15][0].ref, 'R16');
  assert.equal(sortedGroups(groups, down)[0][0].ref, 'R22');
  assert.equal(sortedGroups(groups, nextSort(down, 'ref')), groups);
  assert.deepEqual(nextSort(down, 'x'), { key: 'x', direction: 1 });
});

test('numeric sort uses raw coordinates, preserves ties and export order', () => {
  const rows = demo().slice(0, 5);
  rows.forEach((r, i) => { r.x = [10, -2, -12, 2, -2][i]; });
  const original = csv(rows);
  const batches = split(rows, 'material', 2).map(g => csv(g));
  const sorted = sortedGroups(rows.map(r => [r]), nextSort(null, 'x'));
  assert.deepEqual(sorted.map(([r]) => r.ref), ['U3', 'U2', 'U5', 'U4', 'U1']);
  assert.equal(csv(rows), original);
  assert.deepEqual(split(rows, 'material', 2).map(g => csv(g)), batches);
});

test('BOM quantities and side pairs use numeric ordering', () => {
  const rows = demo();
  const groups = materials(rows);
  const counts = sortedGroups(groups, nextSort(null, 'count')).map(g => placements(g).length);
  assert.deepEqual(counts, groups.map(g => placements(g).length).sort((a, b) => a - b));
  const top = { layer: 'Top' }, bottom = { layer: 'Bottom' };
  const pairs = [[top, top], [top, bottom, bottom], [top, bottom]];
  assert.deepEqual(sortedGroups(pairs, nextSort(null, 'sides')), [pairs[2], pairs[1], pairs[0]]);
});
