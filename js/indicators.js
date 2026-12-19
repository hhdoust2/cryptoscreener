// js/indicators.js — کتابخانهٔ اندیکاتورها، پورت دقیق core/indicators.py از NobitexTrader v5.8
// هر تابع لیست کندل ({t,o,h,l,c,v}) یا لیست قیمت می‌گیرد و سری هم‌تراز برمی‌گرداند (null = هنوز ساخته نشده).
// ریاضیات EMA/RSI/ATR دقیقاً مثل مرجع پایتون است؛ برابری با تست‌های tests/parity.test.js چک می‌شود.

function _clean(values) {
  return values.map(v => (v === null || v === undefined ? null : Number(v)));
}

function sma(values, period) {
  values = _clean(values);
  const out = new Array(values.length).fill(null);
  if (period <= 0) return out;
  let run = 0, count = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null) { run = 0; count = 0; continue; }
    run += v; count += 1;
    if (count > period) run -= values[i - period];
    if (count >= period) out[i] = run / period;
  }
  return out;
}

function ema(values, period) {
  // EMA مرجع فاز یک: بذر SMA در اندیس period-1، بعد k=2/(n+1)
  values = _clean(values);
  const out = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  const defined = [];
  values.forEach((v, i) => { if (v !== null) defined.push([i, v]); });
  if (defined.length < period) return out;
  const k = 2.0 / (period + 1);
  let seed = 0;
  for (let j = 0; j < period; j++) seed += defined[j][1];
  seed /= period;
  const idx = defined[period - 1][0];
  out[idx] = seed;
  let prev = seed;
  for (let i = idx + 1; i < values.length; i++) {
    if (values[i] === null) { out[i] = prev; continue; }
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function seriesEma(values, period) {
  const out = new Array(values.length).fill(null);
  if (period <= 0) return out;
  const k = 2.0 / (period + 1);
  let cur = null, count = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null || v === undefined) continue;
    count += 1;
    cur = cur === null ? v : (v - cur) * k + cur;
    if (count >= period) out[i] = cur;
  }
  return out;
}

function rsi(closes, period = 14) {
  closes = _clean(closes);
  const out = new Array(closes.length).fill(null);
  if (period <= 0 || closes.length <= period) return out;
  let ag = 0, al = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    ag += Math.max(d, 0.0); al += Math.max(-d, 0.0);
  }
  ag /= period; al /= period;
  out[period] = al === 0 ? 100.0 : 100 - 100 / (1 + ag / al);
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    ag = (ag * (period - 1) + Math.max(d, 0.0)) / period;
    al = (al * (period - 1) + Math.max(-d, 0.0)) / period;
    out[i] = al === 0 ? 100.0 : 100 - 100 / (1 + ag / al);
  }
  return out;
}

function rsiMa(closes, period = 14, maPeriod = 14, maType = 'sma') {
  const base = rsi(closes, period);
  return maType === 'sma' ? sma(base, maPeriod) : seriesEma(base, maPeriod);
}

function roc(closes, period = 14) {
  closes = _clean(closes);
  const out = new Array(closes.length).fill(null);
  if (period <= 0) return out;
  for (let i = period; i < closes.length; i++) {
    if (closes[i - period]) out[i] = (closes[i] / closes[i - period] - 1) * 100;
  }
  return out;
}

function rocMa(closes, period = 14, maPeriod = 9, maType = 'ema') {
  const base = roc(closes, period);
  return maType === 'ema' ? seriesEma(base, maPeriod) : sma(base, maPeriod);
}

function mom(closes, period = 10) {
  closes = _clean(closes);
  const out = new Array(closes.length).fill(null);
  if (period <= 0) return out;
  for (let i = period; i < closes.length; i++) {
    if (closes[i] !== null && closes[i - period] !== null) out[i] = closes[i] - closes[i - period];
  }
  return out;
}

function obv(candles) {
  const out = new Array(candles.length).fill(null);
  let total = 0.0;
  candles.forEach((c, i) => {
    if (i === 0) { out[i] = 0.0; return; }
    if (c.c > candles[i - 1].c) total += c.v;
    else if (c.c < candles[i - 1].c) total -= c.v;
    out[i] = total;
  });
  return out;
}

function obvMa(candles, maPeriod = 20, maType = 'sma') {
  const base = obv(candles);
  return maType === 'sma' ? sma(base, maPeriod) : seriesEma(base, maPeriod);
}

function macd(closes, fast = 12, slow = 26, signal = 9) {
  const ef = ema(closes, fast), es = ema(closes, slow);
  const line = new Array(closes.length).fill(null);
  for (let i = 0; i < closes.length; i++) {
    if (ef[i] !== null && es[i] !== null) line[i] = ef[i] - es[i];
  }
  const sig = seriesEma(line, signal);
  const hist = new Array(closes.length).fill(null);
  for (let i = 0; i < closes.length; i++) {
    if (line[i] !== null && sig[i] !== null) hist[i] = line[i] - sig[i];
  }
  return [line, sig, hist];
}

function stochastic(candles, kPeriod = 14, dPeriod = 3) {
  const kOut = new Array(candles.length).fill(null);
  if (kPeriod <= 0 || dPeriod <= 0) return [kOut, new Array(candles.length).fill(null)];
  for (let i = kPeriod - 1; i < candles.length; i++) {
    let hh = -Infinity, ll = Infinity;
    for (let j = i - kPeriod + 1; j <= i; j++) {
      if (candles[j].h > hh) hh = candles[j].h;
      if (candles[j].l < ll) ll = candles[j].l;
    }
    kOut[i] = hh === ll ? 50.0 : (candles[i].c - ll) / (hh - ll) * 100;
  }
  return [kOut, sma(kOut, dPeriod)];
}

function williamsR(candles, period = 14) {
  const out = new Array(candles.length).fill(null);
  if (period <= 0) return out;
  for (let i = period - 1; i < candles.length; i++) {
    let hh = -Infinity, ll = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      if (candles[j].h > hh) hh = candles[j].h;
      if (candles[j].l < ll) ll = candles[j].l;
    }
    out[i] = hh === ll ? -50.0 : (hh - candles[i].c) / (hh - ll) * -100;
  }
  return out;
}

function mfi(candles, period = 14) {
  const out = new Array(candles.length).fill(null);
  if (period <= 0) return out;
  const tp = candles.map(c => (c.h + c.l + c.c) / 3);
  for (let i = period; i < candles.length; i++) {
    let pos = 0.0, neg = 0.0;
    for (let j = i - period + 1; j <= i; j++) {
      const mf = tp[j] * candles[j].v;
      if (tp[j] > tp[j - 1]) pos += mf;
      else if (tp[j] < tp[j - 1]) neg += mf;
    }
    out[i] = neg === 0 ? 100.0 : 100 - 100 / (1 + pos / neg);
  }
  return out;
}

function trueRanges(candles) {
  const out = new Array(candles.length).fill(null);
  for (let i = 1; i < candles.length; i++) {
    const h = candles[i].h, l = candles[i].l, pc = candles[i - 1].c;
    out[i] = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
  }
  return out;
}

function atr(candles, period = 14) {
  const out = new Array(candles.length).fill(null);
  if (period <= 0 || candles.length <= period) return out;
  const trs = trueRanges(candles).slice(1);
  let val = 0;
  for (let j = 0; j < period; j++) val += trs[j];
  val /= period;
  out[period] = val;
  for (let i = period + 1; i < candles.length; i++) {
    val = (val * (period - 1) + trs[i - 1]) / period;
    out[i] = val;
  }
  return out;
}

function atrPct(candles, period = 14) {
  const a = atr(candles, period);
  return a.map((v, i) => (v === null || !candles[i].c ? null : v / candles[i].c * 100));
}

function cci(candles, period = 20) {
  const out = new Array(candles.length).fill(null);
  if (period <= 0) return out;
  const tp = candles.map(c => (c.h + c.l + c.c) / 3);
  for (let i = period - 1; i < candles.length; i++) {
    let m = 0;
    for (let j = i - period + 1; j <= i; j++) m += tp[j];
    m /= period;
    let md = 0;
    for (let j = i - period + 1; j <= i; j++) md += Math.abs(tp[j] - m);
    md /= period;
    out[i] = md === 0 ? 0.0 : (tp[i] - m) / (0.015 * md);
  }
  return out;
}

function cciMa(candles, period = 20, maPeriod = 14, maType = 'sma') {
  const base = cci(candles, period);
  return maType === 'sma' ? sma(base, maPeriod) : seriesEma(base, maPeriod);
}

function adxDi(candles, period = 14) {
  const n = candles.length;
  const adxOut = new Array(n).fill(null), pdiOut = new Array(n).fill(null), mdiOut = new Array(n).fill(null);
  if (period <= 0 || n < 2 * period + 1) return [adxOut, pdiOut, mdiOut];
  const trs = [], pdm = [], mdm = [];
  for (let i = 1; i < n; i++) {
    const h = candles[i].h, l = candles[i].l, pc = candles[i - 1].c;
    trs.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
    const up = candles[i].h - candles[i - 1].h;
    const dn = candles[i - 1].l - candles[i].l;
    pdm.push(up > dn && up > 0 ? up : 0.0);
    mdm.push(dn > up && dn > 0 ? dn : 0.0);
  }
  function wilder(vals) {
    let s = 0;
    for (let j = 0; j < period; j++) s += vals[j];
    const res = new Array(vals.length).fill(null);
    res[period - 1] = s;
    for (let i = period; i < vals.length; i++) {
      s = s - s / period + vals[i];
      res[i] = s;
    }
    return res;
  }
  const str = wilder(trs), sp = wilder(pdm), sm = wilder(mdm);
  const dx = new Array(trs.length).fill(null);
  for (let i = 0; i < trs.length; i++) {
    if (str[i]) {
      const pdi = 100 * sp[i] / str[i];
      const mdi = 100 * sm[i] / str[i];
      pdiOut[i + 1] = pdi; mdiOut[i + 1] = mdi;
      dx[i] = (pdi + mdi) ? 100 * Math.abs(pdi - mdi) / (pdi + mdi) : 0.0;
    }
  }
  let cur = null, count = 0;
  dx.forEach((v, i) => {
    if (v === null) return;
    count += 1;
    cur = cur === null ? v : (cur * (period - 1) + v) / period;
    if (count >= period) adxOut[i + 1] = cur;
  });
  return [adxOut, pdiOut, mdiOut];
}

function bollinger(closes, period = 20, k = 2.0) {
  closes = _clean(closes);
  const mid = new Array(closes.length).fill(null), up = new Array(closes.length).fill(null),
    lo = new Array(closes.length).fill(null), pb = new Array(closes.length).fill(null),
    bw = new Array(closes.length).fill(null);
  if (period <= 0) return [mid, up, lo, pb, bw];
  for (let i = period - 1; i < closes.length; i++) {
    let bad = false, m = 0;
    for (let j = i - period + 1; j <= i; j++) {
      if (closes[j] === null) { bad = true; break; }
      m += closes[j];
    }
    if (bad) continue;
    m /= period;
    let sd = 0;
    for (let j = i - period + 1; j <= i; j++) sd += (closes[j] - m) ** 2;
    sd = Math.sqrt(sd / period);
    mid[i] = m; up[i] = m + k * sd; lo[i] = m - k * sd;
    pb[i] = up[i] === lo[i] ? 0.5 : (closes[i] - lo[i]) / (up[i] - lo[i]);
    bw[i] = m === 0 ? 0.0 : (up[i] - lo[i]) / m * 100;
  }
  return [mid, up, lo, pb, bw];
}

function donchian(candles, period = 20, priorOnly = true) {
  // پنجرهٔ priorOnly = دورهٔ قبل از کندل جاری (مثل HH/LL) تا «کراس قیمت از سقف دونچین» بریک‌اوت واقعی باشد
  const n = candles.length;
  const upper = new Array(n).fill(null), lower = new Array(n).fill(null),
    basis = new Array(n).fill(null), width = new Array(n).fill(null);
  if (period <= 0) return [upper, lower, basis, width];
  for (let i = 0; i < n; i++) {
    const end = priorOnly ? i : i + 1;
    const start = end - period;
    if (start < 0 || end <= start) continue;
    let u = -Infinity, lo = Infinity;
    for (let j = start; j < end; j++) {
      if (candles[j].h > u) u = candles[j].h;
      if (candles[j].l < lo) lo = candles[j].l;
    }
    const b = (u + lo) / 2;
    upper[i] = u; lower[i] = lo; basis[i] = b;
    width[i] = b === 0 ? 0.0 : (u - lo) / b * 100;
  }
  return [upper, lower, basis, width];
}

function highestHigh(candles, period = 20, priorOnly = true) {
  const out = new Array(candles.length).fill(null);
  for (let i = 0; i < candles.length; i++) {
    const end = priorOnly ? i : i + 1;
    const start = end - period;
    if (start >= 0 && end > start) {
      let m = -Infinity;
      for (let j = start; j < end; j++) if (candles[j].h > m) m = candles[j].h;
      out[i] = m;
    }
  }
  return out;
}

function lowestLow(candles, period = 20, priorOnly = true) {
  const out = new Array(candles.length).fill(null);
  for (let i = 0; i < candles.length; i++) {
    const end = priorOnly ? i : i + 1;
    const start = end - period;
    if (start >= 0 && end > start) {
      let m = Infinity;
      for (let j = start; j < end; j++) if (candles[j].l < m) m = candles[j].l;
      out[i] = m;
    }
  }
  return out;
}

function medianPrice(candles) { return candles.map(c => (c.h + c.l) / 2); }
function typicalPrice(candles) { return candles.map(c => (c.h + c.l + c.c) / 3); }

const DEFAULT_PERIODS = {
  RSI: 14, RSI_MA: 14, ROC: 14, ROC_MA: 9, OBV_MA: 20,
  MACD_FAST: 12, MACD_SLOW: 26, MACD_SIGNAL: 9,
  STOCH_K: 14, STOCH_D: 3, MFI: 14, ATR: 14,
  CCI: 20, CCI_MA: 14, ADX: 14, MOM: 10, WPR: 14,
  BB: 20, BB_K: 2.0, EMA: 20, DONCHIAN: 20,
};

function computeAll(candles, periods) {
  const p = Object.assign({}, DEFAULT_PERIODS);
  if (periods) {
    Object.keys(periods).forEach(k => { if (periods[k] !== null && periods[k] !== undefined) p[k] = periods[k]; });
  }
  const closes = candles.map(c => c.c);
  const [macdLine, macdSig, macdHist] = macd(closes, Math.trunc(p.MACD_FAST), Math.trunc(p.MACD_SLOW), Math.trunc(p.MACD_SIGNAL));
  const [stochK, stochD] = stochastic(candles, Math.trunc(p.STOCH_K), Math.trunc(p.STOCH_D));
  const [adxV, pdi, mdi] = adxDi(candles, Math.trunc(p.ADX));
  const [bbMid, bbUp, bbLo, bbPb, bbBw] = bollinger(closes, Math.trunc(p.BB), Number(p.BB_K));
  const [dcUp, dcLo, dcBasis, dcWidth] = donchian(candles, Math.trunc(p.DONCHIAN));
  return {
    EMA: ema(closes, Math.trunc(p.EMA)),
    EMA20: ema(closes, 20), EMA50: ema(closes, 50), EMA200: ema(closes, 200),
    SMA20: sma(closes, 20),
    RSI: rsi(closes, Math.trunc(p.RSI)),
    RSI2: rsi(closes, 2),
    RSI_MA: rsiMa(closes, Math.trunc(p.RSI), Math.trunc(p.RSI_MA)),
    ROC: roc(closes, Math.trunc(p.ROC)),
    ROC_MA: rocMa(closes, Math.trunc(p.ROC), Math.trunc(p.ROC_MA)),
    OBV: obv(candles),
    OBV_MA: obvMa(candles, Math.trunc(p.OBV_MA)),
    MACD: macdLine, MACD_SIGNAL: macdSig, MACD_HIST: macdHist,
    STOCH_K: stochK, STOCH_D: stochD,
    MFI: mfi(candles, Math.trunc(p.MFI)),
    ATR: atr(candles, Math.trunc(p.ATR)),
    ATR_PCT: atrPct(candles, Math.trunc(p.ATR)),
    CCI: cci(candles, Math.trunc(p.CCI)),
    CCI_MA: cciMa(candles, Math.trunc(p.CCI), Math.trunc(p.CCI_MA)),
    ADX: adxV, DI_PLUS: pdi, DI_MINUS: mdi,
    MOM: mom(closes, Math.trunc(p.MOM)),
    WPR: williamsR(candles, Math.trunc(p.WPR)),
    BB_MID: bbMid, BB_UPPER: bbUp, BB_LOWER: bbLo,
    BB_PCTB: bbPb, BB_WIDTH: bbBw,
    DONCHIAN_UPPER: dcUp, DONCHIAN_LOWER: dcLo,
    DONCHIAN_BASIS: dcBasis, DONCHIAN_WIDTH: dcWidth,
    HH20: highestHigh(candles, 20),
    LL20: lowestLow(candles, 20),
    MEDIAN: medianPrice(candles),
    TYPICAL: typicalPrice(candles),
    CLOSE: closes,
  };
}

// برچسب نمایشی: کلید -> [برچسب فارسی، تعداد اعشار]
const INDICATOR_LABELS = {
  EMA: ['EMA', 4], EMA20: ['EMA20', 4], EMA50: ['EMA50', 4], EMA200: ['EMA200', 4],
  SMA20: ['SMA20', 4], RSI: ['RSI', 1], RSI2: ['RSI2', 1], RSI_MA: ['RSI MA', 1],
  ROC: ['ROC٪', 2], ROC_MA: ['ROC MA٪', 2], OBV: ['OBV', 0], OBV_MA: ['OBV MA', 0],
  MACD: ['MACD', 4], MACD_SIGNAL: ['MACD Signal', 4], MACD_HIST: ['MACD Hist', 4],
  STOCH_K: ['Stochastic %K', 1], STOCH_D: ['Stochastic %D', 1],
  MFI: ['MFI', 1], ATR: ['ATR', 4], ATR_PCT: ['ATR٪', 2],
  CCI: ['CCI', 1], CCI_MA: ['CCI MA', 1], ADX: ['ADX', 1],
  DI_PLUS: ['DI+', 1], DI_MINUS: ['DI-', 1], MOM: ['MOM', 4],
  WPR: ['Williams %R', 1], BB_MID: ['BB Mid', 4], BB_UPPER: ['BB Upper', 4],
  BB_LOWER: ['BB Lower', 4], BB_PCTB: ['BB %B', 2], BB_WIDTH: ['BB Width٪', 2],
  DONCHIAN_UPPER: ['Donchian Upper', 4], DONCHIAN_LOWER: ['Donchian Lower', 4],
  DONCHIAN_BASIS: ['Donchian Basis', 4], DONCHIAN_WIDTH: ['Donchian Width٪', 2],
  HH20: ['HH20', 4], LL20: ['LL20', 4], MEDIAN: ['قیمت میانه', 4], TYPICAL: ['قیمت تیپیکال', 4],
};
