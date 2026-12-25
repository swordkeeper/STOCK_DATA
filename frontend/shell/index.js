import { readFileSync } from 'node:fs'
import { pages } from '../pages.js'

const base = readFileSync(new URL('./theme.css', import.meta.url), 'utf8')

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderShell({ id, title, content, footer = '', styles = '', script = '' }) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>${base}
${styles}</style>
</head>
<body>
<aside class="rail">
  <div class="brand"><svg viewBox="0 0 32 32" fill="currentColor"><rect x="2" y="14" width="7" height="16" rx="2"/><rect x="12" y="3" width="7" height="27" rx="2"/><rect x="22" y="9" width="7" height="21" rx="2"/></svg>Stock Data</div>
  <nav aria-label="数据集">
    <h2>数据集</h2>
    ${pages.map(page => `<a href="${esc(page.id === id ? '#' + id : page.href)}" ${page.id === id?'aria-current="page"':page.localOnly?'data-local="http://127.0.0.1:8787/'+esc(page.id)+'/output/index.html"':''}>
      <svg viewBox="0 0 24 24"><path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/></svg>${esc(page.title)}</a>`).join('')}
  </nav>
  ${footer}
</aside>
<main class="wrap" id="${esc(id)}">
${content}
</main>
<script>${script}</script>
<script>
if (location.protocol==='file:') {
  for (const link of document.querySelectorAll('nav a[data-local]')) link.href=link.dataset.local
}
</script>
</body>
</html>`
}
