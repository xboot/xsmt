import {
  createIcons,
  Sun,
  Upload,
  Download,
  FileSpreadsheet,
  Cpu,
  Layers2,
  Boxes,
  Scan,
  Tags,
  Grid3x3,
  Maximize,
  Minus,
  Plus,
  ScanLine,
  Table2,
  ChartNoAxesColumn,
  FileDown,
  Search,
  X,
} from 'lucide';
import { exportZip } from './archive.js';
import { inspectCoordinates, placements, materials, split, tableCsv } from './data.js';
import { dnpHistory, dnpSummary } from './dnp.js';
import { nextSort, sortedGroups } from './sort.js';
import { demo, demoOrigin } from './demo.js';
import { boardView } from './board.js';
createIcons({
  icons: {
    Sun,
    Upload,
    Download,
    FileSpreadsheet,
    Cpu,
    Layers2,
    Boxes,
    Scan,
    Tags,
    Grid3x3,
    Maximize,
    Minus,
    Plus,
    ScanLine,
    Table2,
    ChartNoAxesColumn,
    FileDown,
    Search,
    X,
  },
});
const $ = (s) => document.querySelector(s);
const set = (id, v) => ($('#' + id).textContent = v);
const dialog = $('dialog');
let rows,
  originalDNP,
  sourceData,
  matched,
  visibleGroups,
  historyDNP,
  name,
  side = '',
  bom = false,
  selected = [];
const sorts = { points: null, bom: null };
const pointColumns = [
  ['dnp', '不贴装'], ['ref', '位号'], ['value', '参数'], ['pkg', '封装'], ['x', 'X (mm)'],
  ['y', 'Y (mm)'], ['angle', '角度'], ['layer', '层'],
];
const bomColumns = [
  ['dnp', '不贴装'],
  ['value', '参数'], ['pkg', '封装'], ['count', '数量'],
  ['sides', '顶 / 底'], ['refs', '位号'], ['part', '料号'],
];

function renderHeader(sort) {
  const columns = bom ? bomColumns : pointColumns;
  $('thead').innerHTML = '<tr>' + columns.map(([key, title]) => {
    const direction = sort?.key === key ? sort.direction : 0;
    const action = !direction ? '升序' : direction === 1 ? '降序' : '恢复原顺序';
    const state = direction === 1 ? 'ascending' : 'descending';
    return `<th scope="col" ${direction ? 'aria-sort="' + state + '"' : ''}>
      <button type="button" data-sort="${key}" title="${action}">${title}<span aria-hidden="true">${direction === 1 ? '↑' : direction === -1 ? '↓' : '↕'}</span></button>
    </th>`;
  }).join('') + '</tr>';
}

$('thead').onclick = (event) => {
  const button = event.target.closest('[data-sort]');
  if (!button) return;
  const table = bom ? 'bom' : 'points';
  const key = button.dataset.sort;
  sorts[table] = nextSort(sorts[table], key);
  reset();
  $(`[data-sort="${key}"]`).focus({ preventScroll: true });
};

const rowByPart = new Map();
const view = boardView($('#board'), (part) => {
  if (!part) return clearSelection();
  const entry = rowByPart.get(part);
  if (!entry) return;
  choose(entry);
  entry.tr.scrollIntoView({ block: 'nearest' });
});
function clearSelection() {
  if (!selected.length) return;
  view.highlight(selected, []);
  selected = [];
  $('tbody tr.picked')?.classList.remove('picked');
}
function choose({ group, tr }) {
  $('tbody tr.picked')?.classList.remove('picked');
  tr.classList.add('picked');
  view.highlight(selected, group);
  selected = group;
}
function refreshDNP(changed) {
  updateTotals();
  const sort = sorts[bom ? 'bom' : 'points'];
  if (['dnp', 'count', 'sides'].includes(sort?.key)) {
    const focused = document.activeElement;
    const part = focused.closest('tbody tr')?.firstPart;
    const sortKey = focused.dataset.sort;
    render();
    if (part) rowByPart.get(part)?.tr.querySelector('input').focus({ preventScroll: true });
    if (sortKey) $(`[data-sort="${sortKey}"]`).focus({ preventScroll: true });
    return;
  }
  // Undo may span several visible rows after switching tabs or filters.
  const entries = new Set(changed.map(row => rowByPart.get(row)));
  for (const entry of entries) {
    if (entry) updateRowDNP(entry);
  }
  view.draw(matched, selected);
  updateSelectionTotals();
}
function toggleDNP(group) {
  historyDNP.toggle(group);
  refreshDNP(group);
}
function updateRowDNP({ group, tr, quantity, sides, refs }) {
  const { count, top, all, mixed } = dnpSummary(group);
  tr.classList.toggle('is-dnp', all);
  const box = tr.querySelector('input');
  box.checked = all;
  box.indeterminate = mixed;
  if (!bom) return;
  quantity.title = quantity.textContent = count === group.length ? count : `${count}/${group.length}`;
  sides.title = sides.textContent = top + ' / ' + (count - top);
  refs.replaceChildren();
  renderRefs(refs, group);
}
function renderRefs(cell, group) {
  cell.className = 'refs';
  group.forEach((row, i) => {
    if (i) cell.append(', ');
    const ref = document.createElement(row.dnp ? 's' : 'span');
    ref.textContent = row.ref;
    cell.append(ref);
  });
}
function render() {
  const q = $('#query').value.trim().toLowerCase();
  matched = rows.filter(
    (r) =>
      (!side || side === r.layer) &&
      [r.ref, r.value, r.pkg, r.part].some((s) => s.toLowerCase().includes(q)),
  );
  const sort = sorts[bom ? 'bom' : 'points'];
  visibleGroups = sortedGroups(bom ? materials(matched) : matched.map((r) => [r]), sort);
  view.draw(matched, selected);
  renderHeader(sort);
  const fragment = document.createDocumentFragment();
  rowByPart.clear();
  for (const g of visibleGroups) {
    const r = g[0];
    const tr = document.createElement('tr');
    tr.firstPart = r;
    if (selected.includes(r)) tr.className = 'picked';
    const dnpCell = tr.insertCell();
    dnpCell.className = 'dnp-cell';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.title = bom ? `批量切换当前筛选中该物料的 ${g.length} 个器件的「不贴装」标记` : '勾选后不贴装，导出的坐标和 BOM 将排除此器件';
    box.setAttribute('aria-label', (bom ? g.map(x => x.ref).join(', ') : r.ref) + ' 不贴装');
    dnpCell.onclick = (event) => event.stopPropagation();
    box.onchange = () => toggleDNP(g);
    dnpCell.append(box);
    const values = bom
      ? [r.value, r.pkg]
      : [
          r.ref,
          r.value,
          r.pkg,
          r.x.toFixed(3),
          r.y.toFixed(3),
          r.angle + '°',
          r.layer === 'Top' ? '顶层' : '底层',
        ];
    values.forEach((v, i) => {
      const cell = tr.insertCell();
      cell.textContent = v === '' ? '—' : v;
      cell.title = cell.textContent;
      if (!bom && i === 6) cell.className = r.layer.toLowerCase();
    });
    const entry = { group: g, tr };
    if (bom) {
      entry.quantity = tr.insertCell();
      entry.sides = tr.insertCell();
      entry.refs = tr.insertCell();
      const part = tr.insertCell();
      if (r.part) {
        const link = document.createElement('a');
        link.href = 'https://so.szlcsc.com/global.html?k=' + encodeURIComponent(r.part);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = r.part;
        link.title = '立创商城搜索 ' + r.part;
        link.onclick = (event) => event.stopPropagation();
        part.append(link);
      } else {
        part.textContent = '—';
      }
    }
    updateRowDNP(entry);
    for (const part of g) rowByPart.set(part, entry);
    tr.onmouseenter = () => view.hover(g, true);
    tr.onmouseleave = () => view.hover(g, false);
    tr.onclick = () => {
      choose(entry);
      view.focus(g);
      if (window.matchMedia('(max-width: 900px)').matches) {
        $('#preview').scrollIntoView({ block: 'nearest' });
      }
    };
    fragment.append(tr);
  }
  $('tbody').replaceChildren(fragment);
  if (!visibleGroups.length) {
    const message = '没有匹配的器件';
    $('tbody').innerHTML = `<tr><td colspan="${bom ? bomColumns.length : pointColumns.length}">${message}</td></tr>`;
  }
  updateSelectionTotals();
}
function updateSelectionTotals() {
  const active = placements(matched);
  const kinds = materials(active).length;
  const skipped = matched.length - active.length;
  set('count', bom ? `共 ${visibleGroups.length} 种物料 · 待贴 ${kinds} 种` : `共 ${matched.length} 个器件 · 不贴装 ${skipped} 个`);
  set('state', `当前 ${active.length} 个贴片点 · ${kinds} 种物料`);
  $('#save').disabled = !active.length;
}
function reset() {
  selected = [];
  $('.scroll').scrollTop = 0;
  document
    .querySelectorAll('[data-side]')
    .forEach((b) => b.classList.toggle('chosen', b.dataset.side === side));
  $('#bom').classList.toggle('selected', bom);
  $('#points').classList.toggle('selected', !bom);
  render();
}
function load(data, file, origin) {
  const sample = !origin;
  sourceData = origin ?? demoOrigin(data);
  rows = data;
  historyDNP = dnpHistory();
  originalDNP = rows.map(row => row.dnp);
  sorts.points = sorts.bom = null;
  name = file;
  set('filename', file);
  $('#filename').title = file;
  const extension = file.match(/\.(csv|tsv|pos|txt|mnt|mnb)$/i)?.[1].toUpperCase();
  $('#demo-tag').hidden = !sample;
  let format = extension ? '通用 ' + extension : '通用坐标文件';
  if (sample) format = 'CSV';
  else if (rows[0].cpl) format = '嘉立创 CPL';
  set('format-tag', format);
  updateTotals();
  side = '';
  bom = false;
  $('#query').value = '';
  view.load(rows);
  reset();
}
function updateTotals() {
  set('total', rows.length);
  const top = rows.filter((r) => r.layer === 'Top').length;
  set('tops', top);
  set('bottoms', rows.length - top);
  set('dnpCount', rows.filter((r) => r.dnp).length);
  const groups = materials(rows);
  const active = groups.filter(group => group.some(r => !r.dnp)).length;
  $('#export').disabled = active === 0;
  set('mats', `${active}/${groups.length}`);
}
function filterChanged() {
  view.fit();
  reset();
}
$('#query').oninput = filterChanged;
document.querySelectorAll('[data-side]').forEach(
  (b) =>
    (b.onclick = () => {
      side = b.dataset.side;
      filterChanged();
    }),
);
$('#bom').onclick = () => {
  bom = true;
  reset();
};
$('#points').onclick = () => {
  bom = false;
  reset();
};
function togglePreview(button, enabled, label) {
  button.classList.toggle('active', enabled);
  button.setAttribute('aria-pressed', String(enabled));
  button.title = (enabled ? '隐藏' : '显示') + label;
}
$('#grid').onclick = (e) =>
  togglePreview(e.currentTarget, $('#stage').classList.toggle('grid'), '网格');
$('#labels').onclick = (e) =>
  togglePreview(e.currentTarget, !$('#board').classList.toggle('hide'), '位号');
$('#expand').onclick = () => $('#preview').classList.toggle('full');
document.onkeydown = (e) => {
  if (dialog.open || e.isComposing || e.target === $('#query') || e.target.isContentEditable) return;
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    const changed = !e.repeat && historyDNP.undo();
    if (changed) refreshDNP(changed);
    return;
  }
  if (e.key === ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
    if (!selected.length || e.target.closest('a, input, button, select, textarea')) return;
    e.preventDefault();
    if (!e.repeat) toggleDNP(selected);
    return;
  }
  if (e.key !== 'Escape') return;
  if ($('#preview').classList.contains('full')) $('#preview').classList.remove('full');
  else clearSelection();
};
try {
  document.body.classList.toggle('day', localStorage.theme === 'day');
} catch {
  /* Storage may be disabled for local files. */
}
$('#theme').onclick = () => {
  const theme = document.body.classList.toggle('day') ? 'day' : 'dark';
  try {
    localStorage.theme = theme;
  } catch {
    /* Use this theme for the session. */
  }
};
function modal(title, html) {
  set('heading', title);
  set('error', '');
  $('#content').innerHTML = html;
  dialog.showModal();
}
$('#close').onclick = () => dialog.close();
const picker = $('#file');
let importId = 0;

function pickFile() {
  if (dialog.open) dialog.close();
  picker.value = '';
  picker.click();
}

function importError(message) {
  modal('无法导入坐标', '<div class="import-actions"><button class="primary" id="retry">重新选择</button></div>');
  const reason = document.createElement('p');
  reason.textContent = message;
  $('#content').prepend(reason);
  $('#retry').onclick = pickFile;
}

async function openFile(file) {
  const id = ++importId;
  try {
    const bytes = await file.arrayBuffer();
    if (id !== importId) return;
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder('gb18030').decode(bytes);
    }
    const result = inspectCoordinates(text);
    const modified = rows.some((row, i) => row.dnp !== originalDNP[i]);
    if (!result.needsUnit && !result.needsSide && !modified) {
      load(result.rows, file.name, result.origin);
      return;
    }

    modal('导入坐标', `
      <strong id="chosen"></strong>
      ${result.needsUnit ? '<label>坐标单位<select id="unit"><option value="mm">mm</option><option value="mil">mil</option></select></label>' : ''}
      ${result.needsSide ? '<label>贴片板面<select id="side"><option value="">请选择</option><option value="Top">顶层</option><option value="Bottom">底层</option></select></label>' : ''}
      ${modified ? '<p>导入将替换当前数据，手动修改的「不贴装」标记会丢失。</p>' : ''}
      <div class="import-actions"><button id="cancel">取消</button><button class="primary" id="read">确认导入</button></div>`);
    set('chosen', file.name);
    $('#cancel').onclick = () => dialog.close();
    $('#read').onclick = () => {
      try {
        const data = inspectCoordinates(text, $('#unit')?.value, $('#side')?.value);
        if (data.needsSide) throw Error('缺少板面列，请选择顶层或底层');
        load(data.rows, file.name, data.origin);
        dialog.close();
      } catch (e) {
        set('error', e.message);
      }
    };
  } catch (e) {
    if (id === importId) importError(e.message);
  }
}

$('#import').onclick = pickFile;
picker.onchange = () => {
  if (picker.files.length) return openFile(picker.files[0]);
};
document.ondragover = (e) => {
  e.preventDefault();
  if (!dialog.open && e.dataTransfer.types.includes('Files'))
    document.body.classList.add('dragging');
};
document.ondragleave = (e) => {
  if (!e.relatedTarget) document.body.classList.remove('dragging');
};
document.ondrop = (e) => {
  e.preventDefault();
  document.body.classList.remove('dragging');
  const files = e.dataTransfer.files;
  if (dialog.open || !files.length) return;
  if (files.length > 1) {
    importId++;
    return importError('请每次导入一个坐标文件。');
  }
  return openFile(files[0]);
};
function download(filename, data) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([data], {
      type: filename.endsWith('.zip')
        ? 'application/zip'
        : 'text/csv;charset=utf-8',
    }),
  );
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const stem = () =>
  name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}_.-]/gu, '_') || 'xsmt';
$('#save').onclick = () =>
  download(stem() + (bom ? '_BOM' : '_filtered') + '.csv', tableCsv(visibleGroups, bom));
$('#export').onclick = () => {
  const active = placements(rows);
  const nonSmd = active.filter(r => r.smd === false).length;
  modal(
    '分割导出',
    `<p>整板贴片点 ${active.length} 个 · 已排除不贴装器件 ${rows.length - active.length} 个<br>坐标单位 mm · 角度不变 · 底层不镜像</p>
  ${nonSmd ? `<p>含 ${nonSmd} 个手动启用的非贴片器件。</p>` : ''}
  <fieldset id="mode">
    <legend>导出方式</legend>
    <div><label><input type="radio" name="mode" value="all"><span>合并导出<small>顶层、底层合并为一份。</small></span></label></div>
    <div><label><input type="radio" name="mode" value="layer" checked><span>按层导出<small>顶层、底层各一份，跳过空层。</small></span></label></div>
    <div>
      <label><input type="radio" name="mode" value="material"><span>按层分批导出<small>各层独立分批，同层同种物料不拆分。</small></span></label>
      <label id="batch" hidden>每批物料上限<span><input type="number" id="limit" min="1" value="30" required>种</span></label>
    </div>
  </fieldset>
  <p id="result" role="status"></p>
  <div class="export-actions">
    <button id="cancel" class="outline">取消</button>
    <button id="write" class="primary">导出</button>
  </div>`,
  );
  $('#cancel').onclick = () => dialog.close();
  function preview() {
    const mode = $('#mode input:checked').value;
    $('#batch').hidden = mode !== 'material';
    try {
      const parts = split(active, mode, Number($('#limit').value));
      const counts = { Top: 0, Bottom: 0 };
      if (mode !== 'all') {
        for (const [row] of parts) counts[row.layer]++;
      }
      const contents = [
        mode === 'all' && '合并坐标',
        counts.Top && (counts.Top === 1 ? '顶层坐标' : `顶层坐标 × ${counts.Top}`),
        counts.Bottom && (counts.Bottom === 1 ? '底层坐标' : `底层坐标 × ${counts.Bottom}`),
        'BOM',
        'Origin',
      ].filter(Boolean).join('、');
      set('result', `ZIP 内含 ${parts.length + 2} 个 CSV（${contents}）`);
      $('#write').disabled = false;
      $('#write').onclick = () => {
        download(stem() + '.zip', exportZip(stem(), parts, mode, sourceData));
        dialog.close();
      };
    } catch (e) {
      set('result', e.message);
      $('#write').disabled = true;
    }
  }
  $('#mode').oninput = preview;
  preview();
};
load(demo(), 'STM32_Core_V1.0.csv');
