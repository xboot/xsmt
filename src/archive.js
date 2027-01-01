import Papa from 'papaparse';
import { zipSync, strToU8 } from 'fflate';
import { csv } from './data.js';
import { compareRefs } from './sort.js';

function originCsv({ header: source, records, units, dnpIndex = -1 }) {
  const header = [...source];
  const index = dnpIndex < 0 ? header.length : dnpIndex;
  header[index] = 'DNP';
  const fields = [...records].sort(compareRefs).map(({ fields, row }) => {
    const values = [...fields];
    values[index] = row.dnp ? 'Yes' : 'No';
    return values;
  });
  const preamble = units ? 'Units: ' + units + '\r\n' : '';
  return '\uFEFF' + preamble + Papa.unparse([header, ...fields], {
    escapeFormulae: /^[=@\t\r]|^[+-](?!([0-9]+([.,][0-9]*)?|[.,][0-9]+)(e[+-]?\d+)?\s*(mm|mils?|in|inch|°|deg)?\s*$)/i,
  });
}

export function exportZip(stem, parts, mode, origin) {
  const files = {};
  const counts = { Top: 0, Bottom: 0 };
  for (const group of parts) {
    const layer = group[0].layer;
    const suffix = mode === 'material' ? '_' + String(++counts[layer]).padStart(2, '0') : '';
    const base = stem + '_' + (mode === 'all' ? 'All' : layer) + suffix;
    // Material batching groups like parts together. Restore reference order per file.
    const rows = [...group].sort(compareRefs);
    files[base + '.csv'] = strToU8(csv(rows));
  }
  files[stem + '_BOM.csv'] = strToU8(csv(parts.flat().sort(compareRefs), true));
  files[stem + '_Origin.csv'] = strToU8(originCsv(origin));
  return zipSync(files);
}
