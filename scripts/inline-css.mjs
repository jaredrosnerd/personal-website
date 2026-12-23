// Copies assets/site.css into every page, so a first visit doesn't have to wait for a separate
// stylesheet download before showing anything (it saves one round trip to the server).
//
// assets/site.css stays the one file to edit. After changing it, run (no install needed):
//   node scripts/inline-css.mjs           updates the copy inside every page
//   node scripts/inline-css.mjs --check   only reports pages whose copy is out of date
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const css = fs.readFileSync(path.join(root, 'assets/site.css'), 'utf8');

// Compact copy, one rule per line: drops comments and the spaces around { } ; only, which
// never changes what the CSS means (quoted text like content: "•" is left untouched).
const parts = css.replace(/\/\*[\s\S]*?\*\//g, '').split(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/);
const compact = parts.map((part, i) => i % 2 ? part : part
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};])\s*/g, '$1')
    .replace(/;}/g, '}')
    .replace(/}/g, '}\n')).join('').trim();
const indented = compact.split('\n').map(line => '        ' + line.trim()).join('\n');
const block = `<style id="site-css">\n${indented}\n    </style>`;

const comment = '<!-- Shared styles: a copy of assets/site.css made by scripts/inline-css.mjs. Edit that file, not this. -->';
const linkTag = /<link rel="stylesheet" href="\/assets\/site\.css">/;
const styleBlock = /<style id="site-css">[\s\S]*?<\/style>/;

const check = process.argv.includes('--check');
const outdated = [];
for (const name of fs.readdirSync(root).filter(f => f.endsWith('.html')).sort()) {
    const file = path.join(root, name);
    const html = fs.readFileSync(file, 'utf8');
    let updated = html;
    if (styleBlock.test(html)) updated = html.replace(styleBlock, () => block);
    else if (linkTag.test(html)) updated = html.replace(linkTag, () => `${comment}\n    ${block}`);
    else continue;
    if (updated === html) continue;
    outdated.push(name);
    if (!check) fs.writeFileSync(file, updated);
}

if (check && outdated.length) {
    console.error(`Out of date with assets/site.css: ${outdated.join(', ')}. Run: node scripts/inline-css.mjs`);
    process.exit(1);
}
console.log(outdated.length ? `${check ? 'Out of date' : 'Updated'}: ${outdated.join(', ')}` : 'All pages are up to date.');
