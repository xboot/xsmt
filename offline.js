// Inline the local Vite bundle so the tool can open directly from a USB drive.
import { readFileSync, writeFileSync } from 'node:fs';
const read = (path) => readFileSync('dist' + path, 'utf8');
const html = read('/index.html')
  .replace(
    /<script type="module" crossorigin src="([^"]+)"><\/script>/,
    (_, path) =>
      '<script type="module">' +
      read(path).replace(/<\/script/gi, '<\\/script') +
      '</script>',
  )
  .replace(
    /<link rel="stylesheet" crossorigin href="([^"]+)">/,
    (_, path) => '<style>' + read(path) + '</style>',
  );
if (
  html.includes('/assets/') ||
  !html.includes('<style>') ||
  !html.includes('<script type="module">')
)
  throw Error('Unexpected Vite output');
writeFileSync('dist/xsmt.html', html);
