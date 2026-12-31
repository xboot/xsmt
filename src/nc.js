export function ncSummary(group) {
  let count = 0, top = 0;
  for (const row of group) {
    if (row.nc) continue;
    count++;
    if (row.layer === 'Top') top++;
  }
  return { count, top, all: count === 0, mixed: count > 0 && count < group.length };
}

export function ncHistory() {
  const changes = [];
  return {
    toggle(group) {
      const nc = !ncSummary(group).all;
      const changed = group.filter(row => row.nc !== nc);
      changes.push({ changed, nc });
      for (const row of changed) row.nc = nc;
    },
    undo() {
      const last = changes.pop();
      if (!last) return;
      for (const row of last.changed) row.nc = !last.nc;
      return last.changed;
    },
  };
}
