import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dnpHistory, dnpSummary } from '../src/dnp.js';
import { nextSort, sortedGroups } from '../src/sort.js';

test('filtered group toggles and single edits undo in reverse order', () => {
  const rows = [false, true, false].map((dnp, i) => ({ dnp, layer: i < 2 ? 'Top' : 'Bottom' }));
  const top = rows.filter(row => row.layer === 'Top');
  const history = dnpHistory();
  const flags = () => rows.map(row => row.dnp);
  assert.deepEqual(dnpSummary(rows), { count: 2, top: 1, all: false, mixed: true });
  history.toggle(top);
  assert.deepEqual(flags(), [true, true, false]);
  history.toggle(top);
  assert.deepEqual(flags(), [false, false, false]);
  history.toggle([rows[2]]);
  assert.deepEqual(flags(), [false, false, true]);
  history.undo();
  assert.deepEqual(flags(), [false, false, false]);
  history.undo();
  assert.deepEqual(flags(), [true, true, false]);
  history.undo();
  assert.deepEqual(flags(), [false, true, false]);
  assert.equal(history.undo(), undefined);
});

test('DNP, quantity and side sorting use the displayed group state', () => {
  const skip = { dnp: true, layer: 'Top' };
  const top = { dnp: false, layer: 'Top' };
  const bottom = { dnp: false, layer: 'Bottom' };
  const mixed = [skip, skip, bottom], all = [skip], none = [top, top];
  const sort = key => sortedGroups([mixed, all, none], nextSort(null, key));
  assert.deepEqual(sort('dnp'), [none, mixed, all]);
  assert.deepEqual(sort('count'), [all, mixed, none]);
  assert.deepEqual(sort('sides'), [all, mixed, none]);
});
