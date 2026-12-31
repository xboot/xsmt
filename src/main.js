import {
  createIcons,
  CircleHelp,
  Sun,
  Upload,
  Download,
  FileSpreadsheet,
  Cpu,
  Layers2,
  CircleSlash,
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
import { zipSync, strToU8 } from 'fflate';
import { parse, placements, materials, split, csv, cplCsv } from './data.js';
import { nextSort, sortedGroups } from './sort.js';
import { demo } from './demo.js';
import { boardView } from './board.js';
createIcons({
  icons: {
    CircleHelp,
    Sun,
    Upload,
    Download,
    FileSpreadsheet,
    Cpu,
    Layers2,
    CircleSlash,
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
  matched,
  visible,
  name,
  side = '',
  bom = false,
  selected = [],
  isDemo;
const sorts = { points: null, bom: null };
const pointColumns = [
  ['nc', 'NC'], ['ref', '位号'], ['value', '参数'], ['pkg', '封装'], ['x', 'X (mm)'],
  ['y', 'Y (mm)'], ['angle', '角度'], ['layer', '层'],
];
const bomColumns = [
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
  const entry = rowByPart.get(part);
  if (!entry) return;
  choose(entry);
  entry.tr.scrollIntoView({ block: 'nearest' });
});
function choose({ group, tr }) {
  $('tbody tr.picked')?.classList.remove('picked');
  tr.classList.add('picked');
  selected = group;
  view.draw(visible, selected);
}
function render() {
  const q = $('#query').value.trim().toLowerCase();
  matched = rows.filter(
    (r) =>
      (!side || side === r.layer) &&
      [r.ref, r.value, r.pkg, r.part].some((s) => s.toLowerCase().includes(q)),
  );
  visible = bom ? placements(matched) : matched;
  const sort = sorts[bom ? 'bom' : 'points'];
  const groups = sortedGroups(bom ? materials(visible) : visible.map((r) => [r]), sort);
  view.draw(visible, selected);
  renderHeader(sort);
  const fragment = document.createDocumentFragment();
  rowByPart.clear();
  for (const g of groups) {
    const r = g[0],
      top = g.filter((x) => x.layer === 'Top').length;
    const tr = document.createElement('tr');
    if (selected.includes(r)) tr.className = 'picked';
    if (!bom) {
      tr.classList.toggle('is-nc', r.nc);
      const cell = tr.insertCell();
      cell.className = 'nc-cell';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = r.nc;
      box.title = '勾选后不参与贴片、物料统计和导出';
      box.setAttribute('aria-label', r.ref + ' 不贴片');
      cell.onclick = (event) => event.stopPropagation();
      box.onchange = () => {
        r.nc = box.checked;
        updateTotals();
        if (sort?.key === 'nc') {
          render();
          rowByPart.get(r).tr.querySelector('input').focus({ preventScroll: true });
        } else {
          tr.classList.toggle('is-nc', r.nc);
          view.draw(visible, selected);
          updateSelectionTotals();
        }
      };
      cell.append(box);
    }
    const values = bom
      ? [
          r.value,
          r.pkg,
          g.length,
          top + ' / ' + (g.length - top),
          g.map((x) => x.ref).join(', '),
          r.part,
        ]
      : [
          r.ref,
          r.value,
          r.pkg,
          r.x.toFixed(3),
          r.y.toFixed(3),
          r.angle + '°',
          (r.layer === 'Top' ? '顶层' : '底层') + (r.smd === false ? ' · 非贴片' : ''),
        ];
    values.forEach((v, i) => {
      const cell = tr.insertCell();
      cell.textContent = v === '' ? '—' : v;
      cell.title = cell.textContent;
      if (!bom && i === 6) cell.className = r.layer.toLowerCase();
    });
    const entry = { group: g, tr };
    for (const part of g) rowByPart.set(part, entry);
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
  if (!groups.length) {
    const message = bom ? '当前筛选下没有待贴物料' : '没有匹配的器件';
    $('tbody').innerHTML = `<tr><td colspan="${bom ? 6 : 8}">${message}</td></tr>`;
  }
  updateSelectionTotals();
}
function updateSelectionTotals() {
  const active = placements(matched);
  const kinds = materials(active).length;
  const skipped = matched.length - active.length;
  set('count', bom ? `共 ${kinds} 种物料` : `共 ${visible.length} 个器件 · NC ${skipped} 个`);
  set('state', `当前 ${active.length} 个贴片点 · ${kinds} 种物料`);
  $('#save').disabled = $('#export').disabled = !active.length;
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
function load(data, file, sample = false) {
  rows = data;
  sorts.points = sorts.bom = null;
  name = file;
  isDemo = sample;
  set('filename', file);
  $('#filename').title = file;
  set(
    'meta',
    (sample ? '示例文件' : rows[0].cpl ? '嘉立创 CPL' : '本地文件') +
      '  ·  mm  ·  ' +
      (sample ? '80 × 58 mm' : rows[0].cpl ? '非贴片 ' + rows.filter(r => !r.smd).length : '坐标预览'),
  );
  updateTotals();
  side = '';
  bom = false;
  $('#query').value = '';
  view.load(rows, sample);
  reset();
}
function updateTotals() {
  set('total', rows.length);
  const top = rows.filter((r) => r.layer === 'Top').length;
  set('tops', top);
  set('bottoms', rows.length - top);
  set('ncs', rows.filter((r) => r.nc).length);
  set('mats', materials(placements(rows)).length);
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
$('#grid').onclick = (e) =>
  e.currentTarget.classList.toggle(
    'active',
    $('#stage').classList.toggle('grid'),
  );
$('#labels').onclick = (e) =>
  e.currentTarget.classList.toggle(
    'active',
    !$('#board').classList.toggle('hide'),
  );
$('#expand').onclick = () => $('#preview').classList.toggle('full');
document.onkeydown = (e) => {
  if (e.key === 'Escape') $('#preview').classList.remove('full');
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
$('#help').onclick = () => {
  modal(
    '使用帮助',
    `<p>导入或拖入 CSV、TXT、POS、TSV 坐标文件。支持逗号、制表符、分号和空白分隔。可下载示例查看列格式。</p>
<p>顶部顶层和底层均含 NC，物料种类排除 NC。按料号、参数和封装组合统计。导入时自动勾选非贴片和标记为不贴装的器件。坐标列表左侧勾选 NC 后整行变灰，不参与贴片、物料统计或导出。取消勾选即可恢复。修改只在本次会话生效。</p>
<p>点击坐标行或物料行时，若所选器件都在预览范围内，只高亮显示；若有器件超出边界，则居中显示选区，保留当前缩放比例。点击图中器件定位表格行。滚轮缩放，拖动平移，点击「适应窗口」返回全板。优先按封装标注和常用规格估算外形，尺寸未知时显示圆点。悬停查看尺寸。引脚和板框仅为示意，底层与顶层共用坐标系。</p>
<p>点击表头可依次切换升序、降序和原顺序。排序仅用于查看，不影响下载或分批顺序。</p>
<p>表格下载和分割导出均使用符合筛选条件且未勾选 NC 的记录，包含搜索条件。上机前请核对设备列格式、原点、方向、角度和底层镜像约定。</p><button class="outline" id="sample">下载示例 CSV</button>`,
  );
  $('#sample').onclick = () => download('XSMT-demo.csv', csv(demo()));
};
function openFile(file) {
  modal(
    '导入坐标',
    `<label class="drop"><input id="file" type="file" accept=".csv,.tsv,.pos,.txt,.mnt,.mnb"><strong id="chosen">点击选择或拖入坐标文件</strong>CSV / TSV / POS / TXT</label>
  <label>无单位时使用<select id="unit"><option>mm</option><option>mil</option></select></label>
  <label>缺少板面列时<select id="side"><option value="">提示错误</option><option value="Top">顶层</option><option value="Bottom">底层</option></select></label>
  <p>必填列为位号、X、Y 和角度。自动识别 UTF-8 或 GB18030。导入成功后替换当前数据。</p><button class="primary" id="read">确认导入</button>`,
  );
  if (file) set('chosen', file.name);
  $('#file').onchange = (e) => {
    file = e.target.files[0];
    set('chosen', file?.name || '请选择文件');
  };
  $('#read').onclick = async () => {
    const button = $('#read');
    try {
      if (!file) throw Error('请先选择坐标文件');
      button.disabled = true;
      const bytes = await file.arrayBuffer();
      if (!dialog.open || !button.isConnected) return;
      let text;
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        text = new TextDecoder('gb18030').decode(bytes);
      }
      const data = parse(text, $('#unit').value, $('#side').value);
      load(data, file.name);
      dialog.close();
    } catch (e) {
      set('error', e.message);
    } finally {
      button.disabled = false;
    }
  };
}
$('#import').onclick = () => openFile();
document.ondragover = (e) => e.preventDefault();
document.ondrop = (e) => {
  e.preventDefault();
  if (e.dataTransfer.files.length) openFile(e.dataTransfer.files[0]);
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
  download(stem() + (bom ? '_BOM' : '_filtered') + '.csv', csv(placements(matched), bom));
$('#export').onclick = () => {
  const active = placements(matched);
  const nonSmd = active.filter(r => r.smd === false).length;
  modal(
    '分割导出',
    `<p>${isDemo ? '示例文件 · ' : ''}将导出 ${active.length} 个贴片点，已排除 ${matched.length - active.length} 个 NC 器件。</p>
  ${rows[0].cpl ? `<label>坐标格式<select id="format"><option value="cpl">嘉立创 CPL 原始 15 列</option><option value="csv">通用 CSV（毫米）</option></select></label>
  ${nonSmd ? `<p>包含 ${nonSmd} 个手动取消 NC 的非贴片器件，原始 CPL 保留 SMD=No 标记。</p>` : ''}` : ''}
  <label>分割方式<select id="mode"><option value="layer">按顶层 / 底层</option><option value="material">按物料种数（料站）</option><option value="count">按贴片点数</option><option value="all">合并为单个文件</option></select></label>
  <label id="batch">每份上限<input type="number" id="limit" min="1" value="30"></label>
  <p id="result"></p><p>保留原角度及坐标方向。底层未镜像，上机前请核对机型格式和原点。</p>
  <button id="write" class="primary">导出</button>`,
  );
  function preview() {
    const mode = $('#mode').value;
    $('#batch').hidden = ['layer', 'all'].includes(mode);
    try {
      const parts = split(active, mode, Number($('#limit').value));
      set(
        'result',
        '将生成 ' +
          parts.length +
          ' 个 CSV 文件' +
          (parts.length > 1 ? '，打包为 ZIP' : ''),
      );
      $('#write').disabled = false;
      $('#write').onclick = () => {
        const files = parts.map((g, i) => [
          stem() + '_' + (mode === 'layer' ? g[0].layer : i + 1) + '.csv',
          $('#format')?.value === 'cpl' ? cplCsv(g) : csv(g),
        ]);
        if (files.length === 1) download(...files[0]);
        else
          download(
            stem() + '.zip',
            zipSync(Object.fromEntries(files.map(([k, v]) => [k, strToU8(v)]))),
          );
        dialog.close();
      };
    } catch (e) {
      set('result', e.message);
      $('#write').disabled = true;
    }
  }
  $('#mode').onchange = $('#limit').oninput = preview;
  preview();
};
load(demo(), 'STM32_Core_V1.0.csv', true);
