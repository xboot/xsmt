const collator = new Intl.Collator('zh-CN', {
  numeric: true,
  sensitivity: 'base',
});

export function nextSort(current, key) {
  if (current?.key !== key) return { key, direction: 1 };
  return current.direction === 1 ? { key, direction: -1 } : null;
}

function sortValue(group, key) {
  if (key === 'count') return group.length;
  if (key === 'sides') {
    const top = group.filter(r => r.layer === 'Top').length;
    return [top, group.length - top];
  }
  if (key === 'refs') return group.map(r => r.ref).join(', ');
  if (key === 'layer') return group[0].layer === 'Top' ? 0 : 1;
  return group[0][key];
}

function compare(a, b) {
  if (Array.isArray(a)) return a[0] - b[0] || a[1] - b[1];
  return typeof a === 'number' ? a - b : collator.compare(a, b);
}

// Sort a separate view so export order and page-independent batches stay intact.
export function sortedGroups(groups, sort) {
  if (!sort) return groups;
  return groups
    .map(group => ({ group, value: sortValue(group, sort.key) }))
    .sort((a, b) => sort.direction * compare(a.value, b.value))
    .map(item => item.group);
}
