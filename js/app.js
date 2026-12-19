// js/app.js — اتصال رابط کاربری به موتور اسکن/شرط/اندیکاتور
// داده از /api/klines و /api/tickers همین سایت می‌آید (پروکسی بایننس روی ورسل).

const $ = id => document.getElementById(id);
const candleCache = new Map(); // "SYM|tf" -> {at, candles}
let lastScanResult = null;
let editingProfileId = null;
let editingRuleset = null;
let editingDirty = false;
let indState = null; // {symbol, timeframe, candleMode, candles, all, ticker}

// ─── دریافت داده ────────────────────────────────────────────────────────────
async function fetchJson(url) {
  const res = await fetch(url);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.success !== true) {
    throw new Error((data && data.error) || ('خطای دریافت داده (' + res.status + ')'));
  }
  return data.data;
}

async function fetchCandles(symbol, timeframe) {
  const key = symbol + '|' + timeframe;
  const hit = candleCache.get(key);
  if (hit && Date.now() - hit.at < 60000) return hit.candles;
  const interval = (TIMEFRAMES[timeframe] || TIMEFRAMES['1D']).interval;
  const raw = await fetchJson('/api/klines?symbol=' + encodeURIComponent(symbol)
    + '&interval=' + interval + '&limit=1000');
  const candles = raw.map(k => ({ t: k.time, o: k.open, h: k.high, l: k.low, c: k.close, v: k.volume }));
  candleCache.set(key, { at: Date.now(), candles });
  return candles;
}

async function fetchTickers(symbols) {
  if (!symbols.length) return {};
  return fetchJson('/api/tickers?symbols=' + encodeURIComponent(symbols.join(',')));
}

// جهان اسکرینر: جفت‌های USDT بایننس با رتبه‌بندی انتخابی (حجم یا ارزش بازار، از /api/universe)
async function fetchUniverse(limit, ranking) {
  return fetchJson('/api/universe?limit=' + encodeURIComponent(limit)
    + '&rank=' + encodeURIComponent(ranking || 'volume'));
}

// کلید انتخاب رتبه‌بندی اسکرینر (حجم ۲۴ ساعته / ارزش بازار) — انتخاب در مرورگر ذخیره می‌شود
const RANK_STORAGE_KEY = 'nobitexScanScreenerRank';
let screenerRanking = 'volume';
try {
  const savedRank = localStorage.getItem(RANK_STORAGE_KEY);
  if (SCREENER_RANKINGS.includes(savedRank)) screenerRanking = savedRank;
} catch (e) { /* localStorage در دسترس نیست */ }

function setScreenerRanking(ranking) {
  screenerRanking = SCREENER_RANKINGS.includes(ranking) ? ranking : 'volume';
  document.querySelectorAll('.segbtn[data-rank]').forEach(btn => {
    const active = btn.dataset.rank === screenerRanking;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  $('screenerRankHint').textContent = screenerRanking === 'mcap'
    ? 'برترها با ارزش بازار انتخاب می‌شوند (رتبهٔ جهانی، مثل تریدینگ‌ویو).'
    : 'برترها با حجم ۲۴ ساعتهٔ بایننس انتخاب می‌شوند.';
  try { localStorage.setItem(RANK_STORAGE_KEY, screenerRanking); } catch (e) { /* بدون ذخیره ادامه می‌دهیم */ }
}
document.querySelectorAll('.segbtn[data-rank]').forEach(btn => {
  btn.addEventListener('click', () => setScreenerRanking(btn.dataset.rank));
});

let scanStopRequested = false;
let scanRunning = false;

function download(filename, content, type) {
  const blob = new Blob([content], { type: type || 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

function esc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function pctHtml(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  const n = Number(v);
  return '<span dir="ltr" class="' + (n >= 0 ? 'up' : 'down') + '">' + (n >= 0 ? '+' : '') + fmtValue(n, 2) + '٪</span>';
}

// ─── تب‌ها و ساعت ───────────────────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.tabpage').forEach(p => p.classList.toggle('active', p.id === 'tab-' + btn.dataset.tab));
    if (btn.dataset.tab === 'indicators' && indState) drawIndChart();
  });
});

function tickClock() {
  $('clock').textContent = tehranStr(Math.floor(Date.now() / 1000));
}
tickClock();
setInterval(tickClock, 30000);

// ─── اسکن ───────────────────────────────────────────────────────────────────
function refreshProfileSelects() {
  const profiles = listProfiles();
  const scanId = scanProfile().id;
  [$('scanProfile'), $('profileSelect')].forEach(sel => {
    sel.innerHTML = profiles.map(p => '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>').join('');
  });
  $('scanProfile').value = scanId;
  if (editingProfileId && profiles.some(p => p.id === editingProfileId)) {
    $('profileSelect').value = editingProfileId;
  } else {
    $('profileSelect').value = scanId;
  }
}

// تایم‌فریم و حالت کندل تنظیم اسکن‌اند، نه پروفایل (v1.3.0): انتخاب
// پروفایل آن‌ها را عوض نمی‌کند؛ آخرین انتخاب اسکن از ذخیره برمی‌گردد.
function initScanSettings() {
  const s = getScanSettings();
  $('scanTf').value = s.timeframe;
  $('scanCandleMode').value = s.candle_mode;
}

function syncScanFromProfile() {
  const profile = getProfile(null, $('scanProfile').value) || scanProfile();
  const rs = profile.ruleset || {};
  $('scanSentence').textContent = 'پروفایل «' + profile.name + '» — ' + describeRulesetSentence(rs);
}

$('scanTf').addEventListener('change', () => setScanSettings(null, $('scanTf').value, null));
$('scanCandleMode').addEventListener('change', () => setScanSettings(null, null, $('scanCandleMode').value));

$('scanProfile').addEventListener('change', () => {
  setScanProfile(null, $('scanProfile').value);
  syncScanFromProfile();
});
$('scanScope').addEventListener('change', () => {
  $('customSymbolsWrap').classList.toggle('hidden', $('scanScope').value !== 'custom');
  $('screenerCountWrap').classList.toggle('hidden', $('scanScope').value !== 'screener');
  $('screenerRankWrap').classList.toggle('hidden', $('scanScope').value !== 'screener');
});
$('stopScan').addEventListener('click', () => {
  scanStopRequested = true;
  $('scanProgress').textContent = 'در حال توقف… ارزهای در حال دریافت تمام می‌شوند';
});

function setScanProgress(done, total, sym) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  $('scanProgressBar').style.width = pct + '%';
  $('scanProgress').textContent = 'بررسی ' + done + ' از ' + total + ' ارز (' + pct + '٪)'
    + (sym ? ' — آخرین: ' + displaySymbol(sym) : '');
}

async function runScan() {
  const btn = $('runScan');
  btn.disabled = true;
  scanRunning = true;
  scanStopRequested = false;
  $('stopScan').classList.remove('hidden');
  $('scanProgressWrap').classList.remove('hidden');
  $('scanProgressBar').style.width = '0%';
  $('scanProgress').textContent = 'در حال آماده‌سازی…';
  try {
    const profile = getProfile(null, $('scanProfile').value) || scanProfile();
    const ruleset = JSON.parse(JSON.stringify(profile.ruleset || {}));
    ruleset.profile_name = profile.name;
    const timeframe = $('scanTf').value;
    const candleMode = $('scanCandleMode').value;
    setScanSettings(null, timeframe, candleMode);
    const errs = validateRuleset(ruleset);
    if (errs.length) throw new Error('شرط‌های پروفایل «' + profile.name + '» معتبر نیستند:\n' + errs.join('\n'));

    const scope = $('scanScope').value;
    let entries;
    let universe = null;
    let tickers = {};
    if (scope === 'screener') {
      const limit = Number($('screenerCount').value) || 200;
      $('scanProgress').textContent = 'دریافت رتبه‌بندی جفت‌های USDT بایننس بر اساس ' + RANK_LABELS_FA[screenerRanking] + '…';
      const data = await fetchUniverse(limit, screenerRanking);
      universe = {
        limit: data.limit, total: data.total, excluded: data.excluded, asof: data.asof,
        ranking: data.ranking || screenerRanking, source: data.source || null,
      };
      entries = data.rows.map(r => ({
        symbol: r.symbol, rank: r.rank, price: r.price, change24h: r.change24h, volume: r.volume,
        volumeRank: r.volumeRank, mcapRank: r.mcapRank, marketCap: r.marketCap,
      }));
      if (!entries.length) throw new Error('رتبه‌بندی اسکرینر خالی برگشت؛ دوباره تلاش کن.');
    } else {
      const symbols = symbolsForScope(scope, $('customSymbols').value, getManualSymbols());
      entries = symbols.map(s => ({ symbol: s }));
      // قیمت زندهٔ دسته‌ای؛ سقف api/tickers پنجاه نماد است، پس تکه‌تکه می‌گیریم
      for (let i = 0; i < symbols.length; i += 50) {
        try { Object.assign(tickers, await fetchTickers(symbols.slice(i, i + 50))); } catch (e) { /* بدون قیمت زنده ادامه می‌دهیم */ }
      }
    }

    const result = await scanEntries(
      ruleset, entries, timeframe, candleMode,
      sym => fetchCandles(sym, timeframe),
      async sym => (tickers[sym] ? tickers[sym].price : null),
      {
        concurrency: 8,
        universe,
        shouldStop: () => scanStopRequested,
        onProgress: (done, total, sym) => setScanProgress(done, total, sym),
      },
    );
    result.rows.forEach(r => {
      if ((r.change24h === null || r.change24h === undefined) && tickers[r.symbol]) {
        r.change24h = tickers[r.symbol].change24h;
      }
      if ((r.volume24h === null || r.volume24h === undefined) && tickers[r.symbol]) {
        r.volume24h = tickers[r.symbol].volume;
      }
    });
    lastScanResult = result;
    renderScanResult(result);
    $('scanProgressBar').style.width = '100%';
    $('scanProgress').textContent = (result.stopped
      ? 'اسکن متوقف شد — نتیجهٔ ' + result.rows.length + ' ارز بررسی‌شده از ' + result.requested + ' ارز — '
      : 'اسکن تمام شد — ') + tehranStr(result.scanned_at);
  } catch (err) {
    $('scanProgress').textContent = '';
    $('scanProgressWrap').classList.add('hidden');
    alert(String(err && err.message ? err.message : err));
  } finally {
    btn.disabled = false;
    scanRunning = false;
    $('stopScan').classList.add('hidden');
  }
}
$('runScan').addEventListener('click', runScan);

function filteredScanRows(result) {
  let rows = result.rows.slice();
  if ($('filterMatched').checked) rows = rows.filter(r => r.matched);
  const q = $('filterSearch').value.trim().toUpperCase();
  if (q) rows = rows.filter(r => r.symbol.includes(q) || displaySymbol(r.symbol).includes(q));
  const sort = $('filterSort').value;
  const num = v => (v === null || v === undefined || !Number.isFinite(Number(v)) ? -Infinity : Number(v));
  if (sort === 'rank') rows.sort((a, b) => num(a.rank) === -Infinity && num(b.rank) === -Infinity ? a.order - b.order : (num(a.rank) === -Infinity ? 1 : num(b.rank) === -Infinity ? -1 : a.rank - b.rank));
  else if (sort === 'mcap') rows.sort((a, b) => num(b.marketCap) - num(a.marketCap));
  else if (sort === 'volume') rows.sort((a, b) => num(b.volume24h) - num(a.volume24h));
  else if (sort === 'change24h') rows.sort((a, b) => num(b.change24h) - num(a.change24h));
  else if (sort === 'passed') rows.sort((a, b) => (b.passed - a.passed) || ((a.rank || a.order) - (b.rank || b.order)));
  return rows;
}

function renderScanTable(result) {
  const rows = filteredScanRows(result);
  const isScreener = result.rows.some(r => r.rank !== null && r.rank !== undefined);
  const isMcap = !!(result.universe && result.universe.ranking === 'mcap');
  $('filterCount').textContent = 'نمایش ' + rows.length + ' از ' + result.rows.length + ' ردیف';
  const indCols = indicatorColumns(result.rows);
  const headCols = (isScreener
    ? (isMcap
      ? ['رتبهٔ ارزش بازار', 'ارز', 'وضعیت', 'قیمت', 'تغییر ۲۴ساعته', 'ارزش بازار', 'حجم ۲۴ساعته (USDT)', 'شرط برقرار']
      : ['رتبهٔ حجمی', 'ارز', 'وضعیت', 'قیمت', 'تغییر ۲۴ساعته', 'حجم ۲۴ساعته (USDT)', 'شرط برقرار'])
    : ['ارز', 'وضعیت', 'قیمت', 'قیمت زنده', 'تغییر٪ کندل', 'تغییر ۲۴ساعته', 'شرط برقرار']).concat(indCols);
  const head = headCols.map(h => '<th>' + esc(h) + '</th>').join('');
  const symbolCell = r => '<td dir="ltr"><b>' + esc(displaySymbol(r.symbol)) + '</b>'
    + '<br><button class="chartbtn" data-chart="' + esc(r.symbol) + '">نمودار</button></td>';
  const body = rows.map(r => {
    const values = r.values || {};
    const cells = isScreener ? [
      '<td dir="ltr">' + esc(r.rank === null || r.rank === undefined ? '—' : r.rank) + '</td>',
      symbolCell(r),
      '<td><span class="badge ' + (r.matched ? 'ok' : 'no') + '">' + (r.matched ? '✓ مطابق' : '✗ نیست') + '</td>',
      '<td dir="ltr">' + esc(fmtPrice(r.live_price !== null && r.live_price !== undefined ? r.live_price : r.price)) + '</td>',
      '<td>' + pctHtml(r.change24h) + '</td>',
      ...(isMcap ? ['<td dir="ltr">' + esc(fmtMarketCap(r.marketCap)) + '</td>'] : []),
      '<td dir="ltr">' + esc(fmtVolume(r.volume24h)) + '</td>',
      '<td>' + r.passed + '/' + r.total + '</td>',
    ] : [
      symbolCell(r),
      '<td><span class="badge ' + (r.matched ? 'ok' : 'no') + '">' + (r.matched ? '✓ مطابق' : '✗ نیست') + '</span></td>',
      '<td dir="ltr">' + esc(fmtPrice(r.price)) + '</td>',
      '<td dir="ltr">' + esc(fmtPrice(r.live_price)) + '</td>',
      '<td>' + pctHtml(r.change_pct) + '</td>',
      '<td>' + pctHtml(r.change24h) + '</td>',
      '<td>' + r.passed + '/' + r.total + '</td>',
    ];
    cells.push(...indCols.map(c => {
      const mark = (r.marks || {})[c];
      const passed = !!(mark && mark.ok.length && !mark.fail.length);
      return '<td dir="ltr"' + (passed ? ' class="cond-ok"' : '')
        + (mark ? ' title="' + esc(markTitleFa(mark)) + '"' : '')
        + '>' + esc(fmtIndicatorValue(c, values[c])) + '</td>';
    }));
    return '<tr data-symbol="' + esc(r.symbol) + '" class="' + (r.matched ? 'matched' : '') + '">' + cells.join('') + '</tr>';
  }).join('');
  $('scanTable').innerHTML = '<thead><tr>' + head + '</tr></thead><tbody>'
    + (body || '<tr><td colspan="' + headCols.length + '">ردیفی با این فیلتر نیست.</td></tr>') + '</tbody>';

  $('scanTable').querySelectorAll('tbody tr[data-symbol]').forEach(tr => {
    tr.addEventListener('click', e => {
      if (e.target.closest('[data-chart]')) return;
      $('scanTable').querySelectorAll('tbody tr').forEach(x => x.classList.remove('selected'));
      tr.classList.add('selected');
      const row = result.rows.find(r => r.symbol === tr.dataset.symbol);
      if (row) renderScanDetail(row, result);
    });
  });
  $('scanTable').querySelectorAll('[data-chart]').forEach(btn => {
    btn.addEventListener('click', () => openInIndicators(btn.dataset.chart, result.timeframe, result.candle_mode));
  });
}

function openInIndicators(symbol, timeframe, candleMode) {
  $('indSymbolCustom').value = displaySymbol(symbol);
  if (timeframe) $('indTf').value = timeframe;
  if (candleMode) $('indCandleMode').value = candleMode;
  document.querySelector('.tab[data-tab="indicators"]').click();
  loadIndicators();
}

['filterMatched', 'filterSearch', 'filterSort'].forEach(id => {
  $(id).addEventListener('input', () => { if (lastScanResult) renderScanTable(lastScanResult); });
  $(id).addEventListener('change', () => { if (lastScanResult) renderScanTable(lastScanResult); });
});

function renderScanResult(result) {
  $('scanResultCard').classList.remove('hidden');
  const matchedNames = result.matched.map(displaySymbol);
  $('scanChips').innerHTML =
    '<span class="chip">ارزهای بررسی‌شده: <b>' + result.rows.length + (result.stopped ? ' از ' + result.requested : '') + '</b></span>'
    + '<span class="chip">مطابق: <b>' + result.matched.length + '</b></span>'
    + '<span class="chip">مطابق‌ها: <b dir="ltr">' + esc(matchedNames.length ? matchedNames.join(', ') : '—') + '</b></span>'
    + (result.universe ? '<span class="chip">اسکرینر: <b>' + result.universe.limit + ' جفت USDT برتر ' + (result.universe.ranking === 'mcap' ? 'ارزش بازار' : 'حجمی') + ' از ' + result.universe.total + '</b></span>' : '')
    + (result.stopped ? '<span class="chip">اسکن متوقف شد</span>' : '')
    + '<span class="chip">زمان اسکن: <b>' + esc(tehranStr(result.scanned_at)) + '</b></span>'
    + '<span class="chip">تایم‌فریم: <b>' + esc((TIMEFRAMES[result.timeframe] || {}).labelFa || result.timeframe) + '</b> — ' + (result.candle_mode === 'live' ? 'لحظه‌ای' : 'کندل بسته') + '</span>';
  renderScanTable(result);
  $('scanDetail').classList.add('hidden');
}

function renderScanDetail(r, result) {
  const tfFa = (TIMEFRAMES[result.timeframe] || {}).labelFa || result.timeframe;
  const modeFa = result.candle_mode === 'live' ? 'لحظه‌ای (کندل جاری)' : 'کندل بسته';
  let html = '<h3><span dir="ltr">' + esc(r.symbol) + '</span> — ' + esc(r.summary_fa) + '</h3>';
  if (r.rank !== null && r.rank !== undefined) {
    const isMcap = !!(result.universe && result.universe.ranking === 'mcap');
    html += '<p>' + (isMcap ? 'رتبهٔ جهانی ارزش بازار' : 'رتبهٔ حجمی در جفت‌های USDT') + ': <b dir="ltr">' + esc(r.rank) + '</b>'
      + (isMcap ? ' — ارزش بازار: <b dir="ltr">' + esc(fmtMarketCap(r.marketCap)) + '</b>' : '')
      + ' — حجم ۲۴ساعته: <b dir="ltr">' + esc(fmtVolume(r.volume24h)) + ' USDT</b>'
      + ' — تغییر ۲۴ساعته: ' + pctHtml(r.change24h) + '</p>';
  }
  if (r.candle_time) {
    html += '<p>مبنای محاسبه: کندل ' + esc(tehranStr(r.candle_time)) + ' (' + r.n_candles + ' کندل ' + esc(tfFa) + '، ' + modeFa + ') — قیمت <span dir="ltr">' + esc(fmtPrice(r.price)) + '</span></p>';
  }
  html += '<ul>' + (r.details || []).map((det, i) =>
    '<li>' + (det.ok ? '✓' : '✗') + ' شرط ' + (i + 1) + ' (' + esc(det.text || '') + '): ' + esc((r.explanations || [])[i] || '') + '</li>'
  ).join('') + '</ul>';
  if (r.error) html += '<p>خطا: ' + esc(r.error) + '</p>';
  html += '<div class="actions"><button class="chartbtn" data-detail-chart="' + esc(r.symbol) + '">مشاهده در تب اندیکاتورها (نمودار)</button></div>';
  const box = $('scanDetail');
  box.innerHTML = html;
  box.classList.remove('hidden');
  const chartBtn = box.querySelector('[data-detail-chart]');
  if (chartBtn) chartBtn.addEventListener('click', () => openInIndicators(r.symbol, result.timeframe, result.candle_mode));
}

$('dlCsv').addEventListener('click', () => {
  if (lastScanResult) download('manual_scan_fa.csv', scanCsv(lastScanResult), 'text/csv;charset=utf-8');
});
$('dlHtml').addEventListener('click', () => {
  if (lastScanResult) download('manual_scan_fa.html', scanHtmlReport(lastScanResult), 'text/html;charset=utf-8');
});

// ─── شرط سفارشی و پروفایل‌ها ────────────────────────────────────────────────
const LEFT_TYPES = [
  ['indicator', 'اندیکاتور'], ['price', 'قیمت'], ['ema', 'EMA'], ['sma', 'SMA'],
  ['hh', 'سقف دورهٔ قبل'], ['ll', 'کف دورهٔ قبل'],
];
const RIGHT_TYPES = LEFT_TYPES.concat([['number', 'عدد ثابت'], ['own_ma', 'میانگین خودش']]);
const PRICE_FIELDS = [
  ['close', 'قیمت بسته‌شدن'], ['open', 'قیمت بازشدن'], ['high', 'سقف'], ['low', 'کف'],
  ['median', 'قیمت میانه'], ['typical', 'قیمت تیپیکال'], ['volume', 'حجم'],
];

function loadEditing(profileId) {
  const profile = getProfile(null, profileId) || scanProfile();
  editingProfileId = profile.id;
  editingRuleset = JSON.parse(JSON.stringify(profile.ruleset || defaultRuleset()));
  editingRuleset.conditions = (editingRuleset.conditions || []).map(c => unifyConditionSharedParams(c));
  editingDirty = false;
  $('profileSelect').value = profile.id;
  $('condMode').value = editingRuleset.mode || 'combined';
  renderCondList();
  updateCondPreview();
}

function markDirty() {
  editingDirty = true;
  $('condDirty').textContent = 'تغییر ذخیره‌نشده دارد';
  updateCondPreview();
}

function updateCondPreview() {
  if (!editingRuleset) return;
  syncRulesetMeta();
  $('condSentence').textContent = describeRulesetSentence(editingRuleset);
  const errs = validateRuleset(editingRuleset);
  $('condErrors').innerHTML = errs.map(e => '<li>' + esc(e) + '</li>').join('');
}

function syncRulesetMeta() {
  editingRuleset.mode = $('condMode').value;
  // پروفایل فقط شرط‌هاست؛ تایم‌فریم و حالت کندل در تب اسکن انتخاب می‌شوند.
  delete editingRuleset.timeframe;
  delete editingRuleset.candle_mode;
  if (!editingRuleset.logic) editingRuleset.logic = 'AND';
}

function operandFieldsHtml(side, spec, sharedSeen) {
  const kind = spec.kind || 'indicator';
  let html = '';
  if (kind === 'indicator') {
    const name = String(spec.name || 'RSI').toUpperCase();
    const params = normalizeParams(name, spec);
    (INDICATOR_PARAMS[name] || []).forEach(([key, fa, pkind]) => {
      const sid = sharedParamId(name, key);
      if (sharedSeen.has(sid)) {
        html += '<div class="shared-note">«' + esc(fa) + '» با سمت چپ مشترک است: <span dir="ltr">' + esc(String(params[key])) + '</span></div>';
        return;
      }
      sharedSeen.add(sid);
      if (pkind === 'ma_type') {
        html += '<label>' + esc(fa) + '<select data-side="' + side + '" data-param="' + key + '">'
          + '<option value="sma"' + (params[key] === 'sma' ? ' selected' : '') + '>SMA</option>'
          + '<option value="ema"' + (params[key] === 'ema' ? ' selected' : '') + '>EMA</option></select></label>';
      } else {
        html += '<label>' + esc(fa) + '<input type="number" dir="ltr" data-side="' + side + '" data-param="' + key + '"'
          + ' value="' + esc(String(params[key])) + '" min="' + (pkind === 'float' ? '0.1' : '1') + '" step="' + (pkind === 'float' ? '0.1' : '1') + '"></label>';
      }
    });
  } else if (kind === 'price') {
    html += '<label>فیلد قیمت<select data-side="' + side + '" data-param="field">'
      + PRICE_FIELDS.map(([v, fa]) => '<option value="' + v + '"' + (String(spec.field || 'close') === v ? ' selected' : '') + '>' + fa + '</option>').join('')
      + '</select></label>';
  } else if (kind === 'number') {
    html += '<label>مقدار<input type="number" dir="ltr" step="any" data-side="' + side + '" data-param="value" value="' + esc(String(spec.value === undefined ? 50 : spec.value)) + '"></label>';
  } else if (['ema', 'sma', 'hh', 'll'].includes(kind)) {
    html += '<label>دوره<input type="number" dir="ltr" min="1" step="1" data-side="' + side + '" data-param="period" value="' + esc(String(spec.period === undefined ? 20 : spec.period)) + '"></label>';
  } else if (kind === 'own_ma') {
    html += '<label>دورهٔ میانگین<input type="number" dir="ltr" min="1" step="1" data-side="' + side + '" data-param="ma_period" value="' + esc(String(spec.ma_period === undefined ? 14 : spec.ma_period)) + '"></label>'
      + '<label>نوع میانگین<select data-side="' + side + '" data-param="ma_type">'
      + '<option value="ema"' + (String(spec.ma_type || 'ema') === 'ema' ? ' selected' : '') + '>EMA</option>'
      + '<option value="sma"' + (String(spec.ma_type || 'ema') === 'sma' ? ' selected' : '') + '>SMA</option></select></label>';
  }
  return html;
}

function operandHtml(side, spec, sharedSeen) {
  const kind = spec.kind || 'indicator';
  const types = side === 'left' ? LEFT_TYPES : RIGHT_TYPES;
  let html = '<label>نوع عملوند<select data-side="' + side + '" data-role="kind">'
    + types.map(([v, fa]) => '<option value="' + v + '"' + (kind === v ? ' selected' : '') + '>' + fa + '</option>').join('')
    + '</select></label>';
  if (kind === 'indicator') {
    const name = String(spec.name || 'RSI').toUpperCase();
    html += '<label style="margin-top:8px">اندیکاتور<select data-side="' + side + '" data-role="name">'
      + INDICATOR_NAMES.map(n => '<option value="' + n + '"' + (name === n ? ' selected' : '') + '>' + n + '</option>').join('')
      + '</select></label>';
  }
  html += '<div class="fields">' + operandFieldsHtml(side, spec, sharedSeen) + '</div>';
  return html;
}

function renderCondList() {
  const list = $('condList');
  const conds = editingRuleset.conditions || [];
  list.innerHTML = conds.map((cond, idx) => {
    const sharedSeen = new Set();
    const leftHtml = operandHtml('left', cond.left || {}, sharedSeen);
    const rightHtml = operandHtml('right', cond.right || {}, sharedSeen);
    const joinHtml = idx === 0 ? '' :
      '<div class="joinbox"><h4>اتصال به شرط قبلی</h4><select data-role="join">'
      + '<option value="AND"' + (String(cond.join || 'AND').toUpperCase() === 'AND' ? ' selected' : '') + '>و (AND)</option>'
      + '<option value="OR"' + (String(cond.join || 'AND').toUpperCase() === 'OR' ? ' selected' : '') + '>یا (OR)</option>'
      + '</select></div>';
    return '<div class="condrow" data-idx="' + idx + '">'
      + joinHtml
      + '<div class="operand"><h4>شرط ' + (idx + 1) + ' — سمت چپ</h4>' + leftHtml + '</div>'
      + '<div class="opbox"><h4>عملگر</h4><select data-role="op">'
      + OPS.map(op => '<option value="' + op + '"' + (cond.op === op ? ' selected' : '') + '>' + OP_LABELS_FA[op] + '</option>').join('')
      + '</select></div>'
      + '<div class="operand"><h4>سمت راست</h4>' + rightHtml + '</div>'
      + '<div class="actions"><button data-role="del" class="danger">حذف شرط</button></div>'
      + '</div>';
  }).join('');

  list.querySelectorAll('.condrow').forEach(row => {
    const idx = Number(row.dataset.idx);
    row.querySelector('[data-role="del"]').addEventListener('click', () => {
      editingRuleset.conditions.splice(idx, 1);
      renderCondList();
      markDirty();
    });
    const joinSel = row.querySelector('[data-role="join"]');
    if (joinSel) joinSel.addEventListener('change', () => {
      editingRuleset.conditions[idx].join = joinSel.value;
      markDirty();
    });
    row.querySelector('[data-role="op"]').addEventListener('change', e => {
      editingRuleset.conditions[idx].op = e.target.value;
      markDirty();
    });
    row.querySelectorAll('[data-role="kind"]').forEach(sel => {
      sel.addEventListener('change', () => {
        const side = sel.dataset.side;
        editingRuleset.conditions[idx][side] = defaultOperand(sel.value);
        editingRuleset.conditions[idx] = unifyConditionSharedParams(editingRuleset.conditions[idx]);
        renderCondList();
        markDirty();
      });
    });
    row.querySelectorAll('[data-role="name"]').forEach(sel => {
      sel.addEventListener('change', () => {
        const side = sel.dataset.side;
        editingRuleset.conditions[idx][side] = { kind: 'indicator', name: sel.value, params: defaultParams(sel.value) };
        editingRuleset.conditions[idx] = unifyConditionSharedParams(editingRuleset.conditions[idx]);
        renderCondList();
        markDirty();
      });
    });
    row.querySelectorAll('[data-param]').forEach(input => {
      input.addEventListener('change', () => {
        const side = input.dataset.side;
        const key = input.dataset.param;
        const spec = editingRuleset.conditions[idx][side];
        const raw = input.value;
        if (spec.kind === 'indicator') {
          const pkind = ((INDICATOR_PARAMS[spec.name] || []).find(p => p[0] === key) || [])[2];
          spec.params = normalizeParams(spec.name, spec);
          spec.params[key] = pkind === 'ma_type' ? raw : pkind === 'float' ? Number(raw) : Math.trunc(Number(raw));
          editingRuleset.conditions[idx] = unifyConditionSharedParams(editingRuleset.conditions[idx]);
          renderCondList();
        } else if (spec.kind === 'price') {
          spec.field = raw;
        } else if (spec.kind === 'number') {
          spec.value = Number(raw);
        } else if (spec.kind === 'own_ma') {
          spec[key] = key === 'ma_type' ? raw : Math.trunc(Number(raw));
        } else {
          spec.period = Math.trunc(Number(raw));
        }
        markDirty();
      });
    });
  });
}

function defaultOperand(kind) {
  switch (kind) {
    case 'indicator': return { kind: 'indicator', name: 'RSI', params: defaultParams('RSI') };
    case 'price': return { kind: 'price', field: 'close' };
    case 'number': return { kind: 'number', value: 50 };
    case 'ema': return { kind: 'ema', period: 20 };
    case 'sma': return { kind: 'sma', period: 20 };
    case 'hh': return { kind: 'hh', period: 20 };
    case 'll': return { kind: 'll', period: 20 };
    case 'own_ma': return { kind: 'own_ma', ma_period: 14, ma_type: 'ema' };
    default: return { kind: 'indicator', name: 'RSI', params: defaultParams('RSI') };
  }
}

$('condAdd').addEventListener('click', () => {
  editingRuleset.conditions.push({
    left: defaultOperand('indicator'), op: 'gt', right: defaultOperand('number'), join: 'AND',
  });
  renderCondList();
  markDirty();
  $('condList').scrollTop = $('condList').scrollHeight;
});
['condMode'].forEach(id => $(id).addEventListener('change', markDirty));

function saveEditing() {
  syncRulesetMeta();
  const errs = validateRuleset(editingRuleset);
  if (errs.length) {
    updateCondPreview();
    throw new Error('شرط‌ها معتبر نیستند:\n' + errs.join('\n'));
  }
  saveProfileRuleset(null, editingProfileId, editingRuleset);
  editingDirty = false;
  $('condDirty').textContent = 'ذخیره شد ✓';
  refreshProfileSelects();
  syncScanFromProfile();
}

$('condSave').addEventListener('click', () => {
  try { saveEditing(); } catch (err) { alert(String(err.message || err)); }
});
$('condScanNow').addEventListener('click', () => {
  try {
    saveEditing();
    setScanProfile(null, editingProfileId);
    refreshProfileSelects();
    syncScanFromProfile();
    document.querySelector('.tab[data-tab="scan"]').click();
    runScan();
  } catch (err) { alert(String(err.message || err)); }
});

$('profileSelect').addEventListener('change', () => {
  if (editingDirty && !confirm('تغییرهای ذخیره‌نشدهٔ پروفایل فعلی از بین می‌رود. ادامه می‌دهی؟')) {
    $('profileSelect').value = editingProfileId;
    return;
  }
  loadEditing($('profileSelect').value);
});
$('profileNew').addEventListener('click', () => {
  const name = prompt('اسم پروفایل جدید:');
  if (!name) return;
  try {
    const p = addProfile(null, name, editingDirty ? editingRuleset : null);
    refreshProfileSelects();
    loadEditing(p.id);
  } catch (err) { alert(String(err.message || err)); }
});
$('profileCopy').addEventListener('click', () => {
  try {
    const p = copyProfile(null, editingProfileId);
    refreshProfileSelects();
    loadEditing(p.id);
  } catch (err) { alert(String(err.message || err)); }
});
$('profileRename').addEventListener('click', () => {
  const current = getProfile(null, editingProfileId);
  const name = prompt('اسم تازهٔ پروفایل:', current ? current.name : '');
  if (!name) return;
  try {
    renameProfile(null, editingProfileId, name);
    refreshProfileSelects();
    syncScanFromProfile();
  } catch (err) { alert(String(err.message || err)); }
});
$('profileDelete').addEventListener('click', () => {
  const current = getProfile(null, editingProfileId);
  if (!confirm('پروفایل «' + (current ? current.name : '') + '» حذف شود؟')) return;
  try {
    deleteProfile(null, editingProfileId);
    refreshProfileSelects();
    loadEditing(scanProfile().id);
    syncScanFromProfile();
  } catch (err) { alert(String(err.message || err)); }
});

// ─── اندیکاتورها ────────────────────────────────────────────────────────────
function refreshIndSymbols() {
  const symbols = symbolsForScope('all', '', getManualSymbols());
  $('indSymbol').innerHTML = symbols.map(s => '<option value="' + esc(s) + '">' + esc(displaySymbol(s)) + '</option>').join('');
}

async function loadIndicators() {
  const btn = $('indLoad');
  btn.disabled = true;
  $('indProgress').textContent = 'در حال دریافت داده…';
  try {
    const custom = normalizeSymbol($('indSymbolCustom').value);
    const symbol = custom || $('indSymbol').value;
    if (!symbol) throw new Error('ارز معتبر نیست.');
    const timeframe = $('indTf').value;
    const candleMode = $('indCandleMode').value;
    const raw = await fetchCandles(symbol, timeframe);
    const candles = applyCandleMode(raw, timeframe, candleMode);
    if (candles.length < 2) throw new Error('کندل کافی برای این ارز/تایم‌فریم نیست.');
    let ticker = null;
    try { ticker = (await fetchTickers([symbol]))[symbol] || null; } catch (e) { ticker = null; }
    const all = computeAll(candles);
    indState = { symbol, timeframe, candleMode, candles, all, ticker };
    renderIndicators();
    $('indProgress').textContent = 'بارگذاری شد — ' + tehranStr(candles[candles.length - 1].t);
  } catch (err) {
    $('indProgress').textContent = '';
    alert(String(err && err.message ? err.message : err));
  } finally {
    btn.disabled = false;
  }
}
$('indLoad').addEventListener('click', loadIndicators);
['ovEma20', 'ovEma50', 'ovBb', 'ovDc'].forEach(id => $(id).addEventListener('change', drawIndChart));

function drawIndChart() {
  if (!indState) return;
  const overlays = [];
  if ($('ovEma20').checked) overlays.push({ series: indState.all.EMA20, color: '#38bdf8', width: 1.4 });
  if ($('ovEma50').checked) overlays.push({ series: indState.all.EMA50, color: '#f59e0b', width: 1.4 });
  if ($('ovBb').checked) {
    overlays.push({ series: indState.all.BB_UPPER, color: '#a78bfa', width: 1.1 });
    overlays.push({ series: indState.all.BB_MID, color: '#a78bfa', width: 1.1, dash: [5, 4] });
    overlays.push({ series: indState.all.BB_LOWER, color: '#a78bfa', width: 1.1 });
  }
  if ($('ovDc').checked) {
    overlays.push({ series: indState.all.DONCHIAN_UPPER, color: '#34d399', width: 1.1 });
    overlays.push({ series: indState.all.DONCHIAN_BASIS, color: '#34d399', width: 1.1, dash: [5, 4] });
    overlays.push({ series: indState.all.DONCHIAN_LOWER, color: '#34d399', width: 1.1 });
  }
  drawCandleChart($('indChart'), indState.candles, overlays);
}

function renderIndicators() {
  const { symbol, timeframe, candleMode, candles, all, ticker } = indState;
  const last = candles[candles.length - 1];
  $('indChips').innerHTML =
    '<span class="chip">ارز: <b dir="ltr">' + esc(symbol) + '</b></span>'
    + '<span class="chip">قیمت: <b dir="ltr">' + esc(fmtPrice(last.c)) + '</b></span>'
    + '<span class="chip">قیمت زنده: <b dir="ltr">' + esc(fmtPrice(ticker ? ticker.price : null)) + '</b></span>'
    + '<span class="chip">تغییر ۲۴ساعته: ' + pctHtml(ticker ? ticker.change24h : null) + '</span>'
    + '<span class="chip">کندل مبنا: <b>' + esc(tehranStr(last.t)) + '</b> (' + candles.length + ' کندل، ' + (candleMode === 'live' ? 'لحظه‌ای' : 'بسته') + ')</span>';

  const keys = Object.keys(INDICATOR_LABELS);
  const rows = keys.map(key => {
    const series = all[key];
    if (!series) return '';
    const now = series[series.length - 1];
    const prev = series[series.length - 2];
    const dec = INDICATOR_LABELS[key][1];
    const label = INDICATOR_NAMES.includes(key)
      ? describeOperand({ kind: 'indicator', name: key, params: defaultParams(key) })
      : INDICATOR_LABELS[key][0];
    const diff = (now !== null && now !== undefined && prev !== null && prev !== undefined) ? now - prev : null;
    return '<tr><td dir="ltr">' + esc(label) + '</td>'
      + '<td dir="ltr">' + esc(fmtValue(now, dec)) + '</td>'
      + '<td dir="ltr">' + esc(fmtValue(prev, dec)) + '</td>'
      + '<td>' + (diff === null ? '—' : '<span dir="ltr" class="' + (diff >= 0 ? 'up' : 'down') + '">' + (diff >= 0 ? '+' : '') + esc(fmtValue(diff, dec)) + '</span>') + '</td></tr>';
  }).join('');
  $('indTable').innerHTML = '<thead><tr><th>اندیکاتور</th><th>مقدار</th><th>مقدار قبلی</th><th>تغییر</th></tr></thead><tbody>' + rows + '</tbody>';
  drawIndChart();
}

// ─── تنظیمات ────────────────────────────────────────────────────────────────
function refreshManualBox() {
  $('manualSymbols').value = getManualSymbols().join(', ');
}
$('manualSave').addEventListener('click', () => {
  const list = $('manualSymbols').value.split(/[,\n;]+/).map(s => s.trim()).filter(Boolean);
  setManualSymbols(null, list);
  refreshManualBox();
  refreshIndSymbols();
  $('manualMsg').textContent = 'ذخیره شد ✓ (' + getManualSymbols().length + ' ارز)';
});
$('backupDl').addEventListener('click', () => {
  download('scan-profiles-backup.json', exportProfilesJson(), 'application/json;charset=utf-8');
  $('backupMsg').textContent = 'پشتیبان دانلود شد ✓';
});
$('backupFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    importProfilesJson(null, text);
    refreshProfileSelects();
    initScanSettings();
    loadEditing(scanProfile().id);
    syncScanFromProfile();
    refreshManualBox();
    refreshIndSymbols();
    $('backupMsg').textContent = 'پشتیبان وارد شد ✓';
  } catch (err) {
    $('backupMsg').textContent = '';
    alert(String(err && err.message ? err.message : err));
  } finally {
    e.target.value = '';
  }
});

// ─── شروع ───────────────────────────────────────────────────────────────────
setScreenerRanking(screenerRanking);
refreshProfileSelects();
initScanSettings();
syncScanFromProfile();
loadEditing(scanProfile().id);
refreshManualBox();
refreshIndSymbols();
