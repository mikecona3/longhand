import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.dirname(new URL(import.meta.url).pathname);
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const css = read('src/app.css');
const js = fs.readdirSync(path.join(ROOT, 'src/js')).sort().map(f => read('src/js/' + f)).join('\n');
const tpl = read('src/index.html');
const app = `(() => {\n${js}\n})();`;
if (/<\/script/i.test(app)) throw new Error('app js contains a closing script tag');

// fonts: metric-compatible stand-ins so a document lays out the same where Calibri, Cambria or Garamond are missing
const DOC_FONTS = [['carlito', [400, 700], true], ['caladea', [400, 700], true], ['eb-garamond', [400, 700], true]];
const UI_FONTS = [['schibsted-grotesk', [400, 500, 600, 700], false], ['instrument-serif', [400], true]];
function fontFaces(list, urlFor, copyTo) {
  let out = '';
  for (const [pkg, weights, italics] of list) {
    const dir = path.join(ROOT, 'node_modules/@fontsource', pkg), ver = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'))).version;
    for (const w of weights) for (const it of italics ? ['', '-italic'] : ['']) {
      const f = path.join(dir, `${w}${it}.css`); if (!fs.existsSync(f)) continue;
      for (const m of fs.readFileSync(f, 'utf8').matchAll(/\/\* ([\w-]+) \*\/\s*@font-face \{([^}]*)\}/g)) {
        const sub = m[1].slice(pkg.length + 1).replace(/-\d+-(normal|italic)$/, ''); if (sub !== 'latin' && sub !== 'latin-ext') continue;
        const file = `${m[1]}.woff2`; if (!fs.existsSync(path.join(dir, 'files', file))) continue;
        const fam = /font-family:\s*'([^']+)'/.exec(m[2])[1], ur = /unicode-range:\s*([^;]+);/.exec(m[2]);
        if (copyTo) fs.copyFileSync(path.join(dir, 'files', file), path.join(copyTo, file));
        out += `@font-face{font-family:"${fam}";font-style:${it ? 'italic' : 'normal'};font-weight:${w};font-display:swap;src:url(${urlFor(pkg, ver, file)}) format("woff2")${ur ? ';unicode-range:' + ur[1].replace(/\s+/g, '') : ''}}\n`;
      }
    }
  }
  return out;
}
const cdnFont = (pkg, ver, file) => `https://cdn.jsdelivr.net/npm/@fontsource/${pkg}@${ver}/files/${file}`;
const GOOGLE = /<link rel="preconnect"[^>]*>\n<link rel="preconnect"[^>]*>\n<link href="https:\/\/fonts\.googleapis\.com[^>]*>\n/;
if (!GOOGLE.test(tpl)) throw new Error('font link not found');
const make = (libs, fontCss, keepGoogle) => (keepGoogle ? tpl : tpl.replace(GOOGLE, '')).replace('/*__CSS__*/', () => fontCss + css).replace('<!--__LIBS__-->', () => libs).replace('/*__JS__*/', () => app);

const U = ['https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', 'https://cdn.jsdelivr.net/npm/docx@9.5.1/dist/index.iife.js'];
const LIBS = ['node_modules/jszip/dist/jszip.min.js', 'node_modules/docx/dist/index.iife.js'];
const cdn = `<script>window.LH_LIBS=${JSON.stringify(U)}</script>\n<script async src="${U[0]}"></script>\n<script async src="${U[1]}"></script>`;
const inl = LIBS.map(p => `<script>\n${read(p).replace(/<\/script/gi, '<\\/script')}\n</script>`).join('\n');
const out = p => { const f = path.join(ROOT, p); fs.mkdirSync(path.dirname(f), { recursive: true }); return f; };
const webFonts = fontFaces(DOC_FONTS, cdnFont);
fs.writeFileSync(out('dist/artifact/index.html'), make(cdn, webFonts, true));
fs.writeFileSync(out('dist/standalone/Longhand.html'), make(inl, webFonts, true));

// desktop program: everything local, nothing fetched from the internet
const A = path.join(ROOT, 'dist/app'); fs.rmSync(A, { recursive: true, force: true });
fs.mkdirSync(path.join(A, 'fonts'), { recursive: true }); fs.mkdirSync(path.join(A, 'vendor'), { recursive: true });
const local = (_p, _v, file) => `fonts/${file}`;
const deskFonts = fontFaces(DOC_FONTS, local, path.join(A, 'fonts')) + fontFaces(UI_FONTS, local, path.join(A, 'fonts'));
fs.copyFileSync(path.join(ROOT, LIBS[0]), path.join(A, 'vendor/jszip.min.js')); fs.copyFileSync(path.join(ROOT, LIBS[1]), path.join(A, 'vendor/docx.iife.js'));
const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' blob: data:">\n`;
fs.writeFileSync(path.join(A, 'index.html'), make('<script src="vendor/jszip.min.js"></script>\n<script src="vendor/docx.iife.js"></script>', deskFonts, false).replace('<meta name="viewport"', csp + '<meta name="viewport"'));
for (const f of ['main.js', 'preload.js', 'icon.png']) fs.copyFileSync(path.join(ROOT, 'desktop', f), path.join(A, f));
fs.writeFileSync(path.join(A, 'package.json'), JSON.stringify({ name: 'longhand', productName: 'Longhand', version: process.env.LH_VERSION || '1.0.0', description: 'Longhand word processor', author: 'Michael Conaway', main: 'main.js', license: 'UNLICENSED', private: true }, null, 2));
const size = p => fs.statSync(path.join(ROOT, p)).size;
console.log('built', size('dist/artifact/index.html'), size('dist/standalone/Longhand.html'), 'app files', fs.readdirSync(A).join(','), fs.readdirSync(path.join(A, 'fonts')).length, 'fonts');
