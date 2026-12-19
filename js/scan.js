// js/scan.js — اسکن دستی روی دیتای بایننس (معادل core/scan.py و بخش تایم‌فریم core/market.py از v5.8)
// اسکن فقط مشاهده است: هیچ موقعیتی باز نمی‌کند و بک‌تست نمی‌خواهد.

const TIMEFRAMES = {
  '15m': { interval: '15m', seconds: 900, labelFa: '۱۵ دقیقه' },
  '30m': { interval: '30m', seconds: 1800, labelFa: '۳۰ دقیقه' },
  '1h': { interval: '1h', seconds: 3600, labelFa: '۱ ساعت' },
  '4h': { interval: '4h', seconds: 14400, labelFa: '۴ ساعت' },
  '1D': { interval: '1d', seconds: 86400, labelFa: 'روزانه' },
};

const SCANNER_SYMBOLS = ['BTCUSDT', 'ADAUSDT', 'NEARUSDT', 'ETHUSDT', 'TRXUSDT', 'BNBUSDT', 'PEPEUSDT', 'DOGEUSDT'];
const MANUAL_SYMBOLS = ['BTC', 'ADA', 'CRV', 'NEAR', 'DOGE', 'PEPE', 'SUI', 'XRP', 'XLM'];

const SCOPE_LABELS_FA = {
  all: 'همهٔ لیست برنامه (اسکنر + دستی)',
  scanner: 'فقط اسکنر (۸ ارز)',
  manual: 'فقط لیست دستی من',
  custom: 'ارزهای فیلد زیر (با کاما)',
  screener: 'اسکرینر جفت‌های USDT بایننس (برتر حجمی یا ارزش بازار)',
};

// دو رتبه‌بندی اسکرینر (کلید انتخاب در تب اسکن)
const SCREENER_RANKINGS = ['volume', 'mcap'];
const RANK_LABELS_FA = {
  volume: 'حجم ۲۴ ساعتهٔ بایننس',
  mcap: 'ارزش بازار',
};
const RANK_SHORT_FA = {
  volume: 'رتبهٔ حجمی',
  mcap: 'رتبهٔ ارزش بازار',
};

// تعدادهای مجاز اسکرینر (مثل تریدینگ‌ویو: ۵۰/۱۰۰/۲۰۰/۳۰۰ ارز برتر)
const SCREENER_COUNTS = [50, 100, 200, 300];

// نمایش فشردهٔ حجم ۲۴ ساعته (USDT): 1.28B / 676.2M / 93.4M / 850K
function fmtVolume(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  const n = Number(v);
  const trim = (x, dec) => {
    let s = x.toFixed(dec);
    if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  };
  if (n >= 1e12) return trim(n / 1e12, 2) + 'T';
  if (n >= 1e9) return trim(n / 1e9, 2) + 'B';
  if (n >= 1e6) return trim(n / 1e6, 1) + 'M';
  if (n >= 1e3) return trim(n / 1e3, 1) + 'K';
  return trim(n, 0);
}

// نمایش ارزش بازار با دلار: $947.68B / $1.92T
function fmtMarketCap(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  return '$' + fmtVolume(v);
}

// نرمال‌سازی نماد برای بایننس: BTC -> BTCUSDT، 1M_PEPE -> PEPEUSDT (بایننس جفت 1M_PEPE ندارد)
function normalizeSymbol(raw) {
  let s = String(raw || '').trim().toUpperCase().replace(/[\s/_-]/g, '');
  if (!s) return '';
  if (s === '1MPEPE') return 'PEPEUSDT';
  if (!s.endsWith('USDT')) s += 'USDT';
  return /^[A-Z0-9]{2,20}$/.test(s) ? s : '';
}

function displaySymbol(symbol) {
  return String(symbol || '').replace(/USDT$/, '');
}

function symbolsForScope(scope, customText, manualList) {
  const manualRaw = (manualList === undefined || manualList === null) ? MANUAL_SYMBOLS : manualList;
  const manual = [];
  manualRaw.forEach(raw => {
    const sym = normalizeSymbol(raw);
    if (sym && !manual.includes(sym)) manual.push(sym);
  });
  scope = String(scope || 'all').toLowerCase();
  if (scope === 'scanner') return SCANNER_SYMBOLS.slice();
  if (scope === 'manual') {
    if (!manual.length) throw new Error('لیست دستی خالی است؛ در تب تنظیمات حداقل یک ارز دستی وارد کن.');
    return manual;
  }
  if (scope === 'custom') {
    const out = [];
    String(customText || '').replace(/;/g, ',').replace(/ /g, ',').split(',').forEach(raw => {
      const sym = normalizeSymbol(raw);
      if (sym && !out.includes(sym)) out.push(sym);
    });
    if (!out.length) throw new Error('برای دامنهٔ «ارزهای فیلد زیر» حداقل یک ارز وارد کن (مثلاً BTC, ETH, CRV).');
    return out;
  }
  const out = SCANNER_SYMBOLS.slice();
  manual.forEach(sym => { if (!out.includes(sym)) out.push(sym); });
  return out;
}

// حالت کندل: closed = فقط کندل‌های بسته‌شده؛ live = کندل جاری هم هست
function applyCandleMode(candles, timeframe, candleMode, nowSec) {
  const list = (candles || []).slice();
  if (String(candleMode || 'closed').toLowerCase() !== 'closed') return list;
  const sec = (TIMEFRAMES[timeframe] || TIMEFRAMES['1D']).seconds;
  const now = nowSec === undefined ? Math.floor(Date.now() / 1000) : nowSec;
  return list.filter(c => c.t + sec <= now);
}

function tehranStr(ts) {
  const d = new Date((Number(ts) + 12600) * 1000);
  const pad = n => String(n).padStart(2, '0');
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate())
    + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ' تهران';
}

// سرستون جدول اسکن برای یک عملوند: BB و دونچین سرستون لاتین می‌گیرند
// (BB_UPPER(20,2)، DONCHIAN_BASIS(20)، BB_WIDTH٪(20,2)...) تا جدول مثل
// تریدینگ‌ویو خوانا باشد و با ستون‌های همیشگی پایین تکراری نشود؛
// بقیهٔ عملوندها همان برچسب describeOperand را نگه می‌دارند.
function tableLabel(spec) {
  if (spec && spec.kind === 'indicator') {
    const name = String(spec.name || '').toUpperCase();
    if (name.startsWith('BB_') || name.startsWith('DONCHIAN_')) {
      const txt = _paramText(name, normalizeParams(name, spec));
      const head = name + (name.endsWith('_WIDTH') ? '٪' : '');
      return txt ? head + '(' + txt + ')' : head;
    }
  }
  return describeOperand(spec);
}

// ستون‌های همیشگی جدول اسکن (v1.4.0): باندهای بولینگر + کانال دونچین
// با دوره‌های پیش‌فرض (BB=20، K=2، دونچین=20) روی کندل‌های همین اسکن —
// همان سری‌هایی که موتور شرط حساب می‌کند (دونچین با پنجرهٔ دورهٔ قبل).
function alwaysBbDonchianValues(candles) {
  const closes = candles.map(c => c.c);
  const [bbMid, bbUp, bbLo, _bbPb, bbBw] = bollinger(closes, 20, 2.0);
  const [dcUp, dcLo, dcBasis, dcWidth] = donchian(candles, 20);
  const last = s => (s.length ? s[s.length - 1] : null);
  return {
    'BB_UPPER(20,2)': last(bbUp),
    'BB_MID(20)': last(bbMid),
    'BB_LOWER(20,2)': last(bbLo),
    'BB_WIDTH٪(20,2)': last(bbBw),
    'DONCHIAN_UPPER(20)': last(dcUp),
    'DONCHIAN_BASIS(20)': last(dcBasis),
    'DONCHIAN_LOWER(20)': last(dcLo),
    'DONCHIAN_WIDTH٪(20)': last(dcWidth),
  };
}

function indicatorValues(ruleset, details, candles) {
  const values = {};
  const conds = effectiveConditions(ruleset);
  conds.forEach((cond, i) => {
    const det = details[i] || {};
    [['left', 'left_now'], ['right', 'right_now']].forEach(([side, key]) => {
      const spec = cond[side] || {};
      if (spec.kind === 'number') return;
      const label = tableLabel(spec);
      if (!(label in values)) values[label] = det[key] === undefined ? null : det[key];
    });
  });
  try {
    const always = alwaysBbDonchianValues(candles);
    Object.keys(always).forEach(label => {
      if (!(label in values)) values[label] = always[label];
    });
  } catch (e) { /* ستون‌های همیشگی مشاهده‌ای‌اند؛ اسکن را نمی‌کشند */ }
  try {
    const ap = atrPct(candles, 14);
    values['ATR٪(14)'] = ap.length ? ap[ap.length - 1] : null;
  } catch (e) { /* مقدار ATR٪ اختیاری است */ }
  return values;
}

// نشانهٔ هر ستون جدول برای یک ارز: کدام شرط‌های مؤثر از آن ستون استفاده
// کرده‌اند و کدام برقرارند (v1.4.2). کلیدها همان برچسب‌های tableLabel
// هستند تا دقیقاً روی ستون‌های values بنشینند؛ سمت عددی شرط ستون ندارد.
// سلول وقتی سبز می‌شود که دست‌کم یک شرط از آن ستون استفاده کرده باشد و
// همهٔ شرط‌هایش برقرار باشند؛ ستون‌های همیشگی بدون شرط نشانه نمی‌گیرند.
function indicatorConditionMarks(ruleset, details) {
  const marks = {};
  const conds = effectiveConditions(ruleset);
  conds.forEach((cond, i) => {
    const ok = !!(details[i] && details[i].ok);
    ['left', 'right'].forEach(side => {
      const spec = cond[side] || {};
      if (spec.kind === 'number') return;
      const label = tableLabel(spec);
      if (!marks[label]) marks[label] = { ok: [], fail: [] };
      const bucket = ok ? marks[label].ok : marks[label].fail;
      if (!bucket.includes(i + 1)) bucket.push(i + 1);
    });
  });
  return marks;
}

function passedIndicatorLabels(marks) {
  return Object.keys(marks || {}).filter(label => marks[label].ok.length && !marks[label].fail.length);
}

// متن راهنمای روی سلول: «شرط 1 ✓، شرط 2 ✗» (شماره‌ها مثل فهرست جزئیات ارز)
function markTitleFa(mark) {
  if (!mark) return '';
  return mark.ok.map(n => 'شرط ' + n + ' ✓')
    .concat(mark.fail.map(n => 'شرط ' + n + ' ✗')).join('، ');
}

function scanSymbol(symbol, rawCandles, ruleset, timeframe, candleMode, livePrice, nowSec) {
  const scanRuleset = JSON.parse(JSON.stringify(ruleset || {}));
  scanRuleset.timeframe = timeframe;
  scanRuleset.candle_mode = candleMode;
  const candles = applyCandleMode(rawCandles || [], timeframe, candleMode, nowSec);
  const row = {
    symbol, matched: false, error: null,
    price: null, live_price: livePrice === undefined ? null : livePrice,
    change_pct: null, candle_time: null, n_candles: candles.length,
    passed: 0, total: effectiveConditions(scanRuleset).length,
    details: [], values: {}, marks: {}, explanations: [], summary_fa: '',
  };
  if (candles.length < 2) {
    row.error = 'کندل کافی برای این ارز/تایم‌فریم نیست.';
    row.summary_fa = '✗ دادهٔ کافی نیست: کندل کافی برای این ارز/تایم‌فریم نیست.';
    return row;
  }
  const { fired, details } = evaluateRuleset(scanRuleset, candles);
  const conds = effectiveConditions(scanRuleset);
  const explanations = conds.map((c, i) => explainDetail(c, details[i]));
  const passed = details.filter(d => d.ok).length;
  const last = candles[candles.length - 1], prev = candles[candles.length - 2];
  row.matched = !!fired;
  row.price = last.c;
  row.change_pct = prev.c ? (last.c / prev.c - 1.0) * 100.0 : null;
  row.candle_time = last.t;
  row.passed = passed;
  row.details = details;
  row.values = indicatorValues(scanRuleset, details, candles);
  row.marks = indicatorConditionMarks(scanRuleset, details);
  row.explanations = explanations;
  if (fired) {
    row.summary_fa = '✓ مطابق است — ' + passed + ' از ' + row.total + ' شرط برقرار است.';
  } else {
    const failed = details.map((d, i) => (d.ok ? null : 'شرط ' + (i + 1))).filter(Boolean);
    row.summary_fa = '✗ مطابق نیست — ' + passed + ' از ' + row.total + ' شرط برقرار است'
      + (failed.length ? '؛ برقرار نیست: ' + failed.join('، ') + '.' : '.');
  }
  return row;
}

// اسکن هم‌زمان روی فهرستی از ورودی‌ها: entries = [{symbol, rank?, volume?, change24h?}]
// onProgress(done, total, symbol) بعد از تمام‌شدن هر ارز صدا زده می‌شود.
// shouldStop() اگر true برگرداند، ارز تازه‌ای شروع نمی‌شود (نتیجه با stopped=true برمی‌گردد).
async function scanEntries(ruleset, entries, timeframe, candleMode, fetchCandles, fetchLivePrice, options) {
  const opts = options || {};
  const concurrency = Math.max(1, Math.min(16, opts.concurrency || 8));
  const onProgress = opts.onProgress || null;
  const shouldStop = opts.shouldStop || null;
  const scanRuleset = JSON.parse(JSON.stringify(ruleset || {}));
  scanRuleset.timeframe = timeframe;
  scanRuleset.candle_mode = candleMode;
  const errs = validateRuleset(scanRuleset);
  if (errs.length) throw new Error('شرط‌ها معتبر نیستند:\n' + errs.join('\n'));

  const list = (entries || []).map((e, i) => (typeof e === 'string' ? { symbol: e, order: i } : { ...e, order: i }));
  const rows = new Array(list.length).fill(null);
  let next = 0;
  let done = 0;
  let stopped = false;

  async function worker() {
    while (true) {
      if (shouldStop && shouldStop()) { stopped = true; return; }
      const idx = next;
      next += 1;
      if (idx >= list.length) return;
      const entry = list[idx];
      const sym = entry.symbol;
      let row;
      try {
        const raw = await fetchCandles(sym);
        let live = entry.price !== undefined && entry.price !== null ? entry.price : null;
        if (fetchLivePrice) {
          try {
            const fetched = await fetchLivePrice(sym);
            if (fetched !== null && fetched !== undefined) live = fetched;
          } catch (e) { /* قیمت ورودی می‌ماند */ }
        }
        row = scanSymbol(sym, raw, scanRuleset, timeframe, candleMode, live);
      } catch (exc) {
        row = {
          symbol: sym, matched: false, error: String(exc && exc.message ? exc.message : exc),
          price: null, live_price: entry.price !== undefined ? entry.price : null,
          change_pct: null, candle_time: null,
          n_candles: 0, passed: 0, total: effectiveConditions(scanRuleset).length,
          details: [], values: {}, marks: {}, explanations: [],
          summary_fa: '✗ داده گرفته نشد: ' + String(exc && exc.message ? exc.message : exc),
        };
      }
      row.order = entry.order;
      row.rank = entry.rank !== undefined ? entry.rank : null;
      row.volumeRank = entry.volumeRank !== undefined ? entry.volumeRank : null;
      row.mcapRank = entry.mcapRank !== undefined ? entry.mcapRank : null;
      row.marketCap = entry.marketCap !== undefined ? entry.marketCap : null;
      row.volume24h = entry.volume !== undefined ? entry.volume : null;
      row.change24h = entry.change24h !== undefined ? entry.change24h : null;
      rows[idx] = row;
      done += 1;
      if (onProgress) onProgress(done, list.length, sym);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, list.length || 1) }, worker));
  const finalRows = rows.filter(Boolean);
  finalRows.sort((a, b) => (a.matched === b.matched
    ? (b.passed - a.passed || ((a.rank || a.order) - (b.rank || b.order)) || a.order - b.order)
    : a.matched ? -1 : 1));
  return {
    rows: finalRows,
    matched: finalRows.filter(r => r.matched).map(r => r.symbol),
    timeframe, candle_mode: candleMode,
    sentence: describeRulesetSentence(scanRuleset),
    profile_name: scanRuleset.profile_name || null,
    scanned_at: Math.floor(Date.now() / 1000),
    symbols: list.map(e => e.symbol),
    requested: list.length,
    stopped,
    universe: opts.universe || null,
  };
}

async function scanSymbols(ruleset, symbols, timeframe, candleMode, fetchCandles, fetchLivePrice, onProgress) {
  return scanEntries(ruleset, symbols, timeframe, candleMode, fetchCandles, fetchLivePrice, {
    concurrency: 8,
    onProgress: onProgress ? (done, total, sym) => onProgress(sym, done - 1, total) : null,
  });
}

function indicatorColumns(rows) {
  const cols = [];
  (rows || []).forEach(r => {
    Object.keys(r.values || {}).forEach(label => { if (!cols.includes(label)) cols.push(label); });
  });
  return cols;
}

const _PRICE_LABEL_PREFIXES = ['قیمت', 'سقف', 'کف', 'خط وسط دونچین', 'EMA(', 'SMA(',
  'BB_UPPER(', 'BB_MID(', 'BB_LOWER(',
  'DONCHIAN_UPPER(', 'DONCHIAN_BASIS(', 'DONCHIAN_LOWER('];

function fmtIndicatorValue(label, v) {
  if (v === null || v === undefined) return '—';
  if (_PRICE_LABEL_PREFIXES.some(p => String(label).startsWith(p))) return fmtPrice(v);
  return fmtValue(v);
}
