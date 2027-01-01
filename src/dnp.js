export function dnpSummary(group) {
  let count = 0, top = 0;
  for (const row of group) {
    if (row.dnp) continue;
    count++;
    if (row.layer === 'Top') top++;
  }
  return { count, top, all: count === 0, mixed: count > 0 && count < group.length };
}

export function dnpHistory() {
  const changes = [];
  return {
    toggle(group) {
      const dnp = !dnpSummary(group).all;
      const changed = group.filter(row => row.dnp !== dnp);
      changes.push({ changed, dnp });
      for (const row of changed) row.dnp = dnp;
    },
    undo() {
      const last = changes.pop();
      if (!last) return;
      for (const row of last.changed) row.dnp = !last.dnp;
      return last.changed;
    },
  };
}
