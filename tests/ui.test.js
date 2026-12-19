const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

test('scan result table scrolls inside its own frame, both directions (v1.4.1)', () => {
  const css = read('style.css');
  const wrap = css.match(/\.tablewrap\s*\{([^}]*)\}/);
  assert.ok(wrap, '.tablewrap rule exists');
  assert.match(wrap[1], /overflow:\s*auto/);
  assert.match(wrap[1], /max-height:/);
  assert.match(css, /\.tablewrap::-webkit-scrollbar\s*\{[^}]*height:/);
  assert.match(css, /thead th\s*\{[^}]*position:\s*sticky[^}]*top:\s*0/);
  const report = read('js/report.js');
  assert.match(report, /\.tablewrap\{overflow:auto;max-height:/);
  assert.match(report, /thead th\{position:sticky;top:0/);
  assert.ok(report.includes('.tablewrap{max-height:none;overflow:visible}'), 'print opens the table frame');
});

test('user-facing explanations carry no old exchange name (v1.4.1)', () => {
  for (const rel of ['index.html', 'README_FA.md', 'js/report.js', 'js/app.js']) {
    const text = read(rel);
    assert.ok(!text.includes('نوبیتکس'), rel + ' must not mention the old exchange in Persian');
    assert.ok(!/nobitex/i.test(text.replace(/nobitex_scan_profiles_v1|nobitexScanScreenerRank/g, '')),
      rel + ' must not mention the old exchange (internal storage keys excluded)');
  }
  const html = read('index.html');
  assert.match(html, /اسکرول جدول/);
  assert.match(html, /PEPEUSDT/);
});

test('version is v1.4.2 in page and package', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.version, '1.4.2');
  assert.match(read('index.html'), /وب v1\.4\.2/);
  assert.match(read('README_FA.md'), /v1\.4\.2/);
});

test('passed indicator cells are highlighted in the scan table (v1.4.2)', () => {
  const css = read('style.css');
  assert.match(css, /td\.cond-ok\s*\{[^}]*background:/);
  assert.match(css, /\.cond-swatch\s*\{/);
  const app = read('js/app.js');
  assert.ok(app.includes('class="cond-ok"'));
  assert.ok(app.includes('markTitleFa'));
  const report = read('js/report.js');
  assert.ok(report.includes('td.cond-ok{'));
  assert.ok(report.includes('passed_indicators'));
  const html = read('index.html');
  assert.match(html, /cond-swatch/);
  assert.match(html, /سلول سبز پررنگ/);
});
