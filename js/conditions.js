// js/conditions.js — موتور شرط سفارشی، پورت core/conditions.py + توضیح‌های core/scan.py از NobitexTrader v5.8
// هر شرط: سمت چپ + عملگر + سمت راست. هر اندیکاتور پارامترهای صریح خودش را دارد؛
// پارامتر مشترک خانواده‌ها (مثل دورهٔ RSI در RSI_MA) یک مقدار دارد و دو طرف همگام می‌شوند.

const OPS = ['crosses_above', 'crosses_below', 'gt', 'lt', 'gte', 'lte'];
const OP_LABELS_FA = {
  crosses_above: 'کراس به بالا از',
  crosses_below: 'کراس به پایین از',
  gt: 'بزرگ‌تر از',
  lt: 'کوچک‌تر از',
  gte: 'بزرگ‌تر یا مساوی',
  lte: 'کوچک‌تر یا مساوی',
};

const INDICATOR_NAMES = [
  'RSI', 'RSI2', 'RSI_MA', 'ROC', 'ROC_MA', 'OBV', 'OBV_MA',
  'MACD', 'MACD_SIGNAL', 'MACD_HIST', 'STOCH_K', 'STOCH_D', 'MFI',
  'ATR', 'ATR_PCT', 'CCI', 'CCI_MA', 'ADX', 'DI_PLUS', 'DI_MINUS',
  'MOM', 'WPR', 'BB_MID', 'BB_UPPER', 'BB_LOWER', 'BB_PCTB', 'BB_WIDTH',
  'DONCHIAN_UPPER', 'DONCHIAN_LOWER', 'DONCHIAN_BASIS', 'DONCHIAN_WIDTH',
  'EMA20', 'EMA50', 'EMA200', 'SMA20', 'HH20', 'LL20', 'MEDIAN', 'TYPICAL',
];

// [key, برچسب فارسی, kind(int|float|ma_type), پیش‌فرض]
const _P = (key, fa, def, kind = 'int') => [key, fa, kind, def];
const INDICATOR_PARAMS = {
  RSI: [_P('period', 'دورهٔ RSI', 14)],
  RSI2: [],
  RSI_MA: [_P('period', 'دورهٔ RSI', 14), _P('ma_period', 'دورهٔ میانگین', 14), _P('ma_type', 'نوع میانگین', 'sma', 'ma_type')],
  ROC: [_P('period', 'دورهٔ ROC', 14)],
  ROC_MA: [_P('period', 'دورهٔ ROC', 14), _P('ma_period', 'دورهٔ میانگین', 9), _P('ma_type', 'نوع میانگین', 'ema', 'ma_type')],
  OBV: [],
  OBV_MA: [_P('ma_period', 'دورهٔ میانگین', 20), _P('ma_type', 'نوع میانگین', 'sma', 'ma_type')],
  MACD: [_P('fast', 'EMA سریع', 12), _P('slow', 'EMA کند', 26)],
  MACD_SIGNAL: [_P('fast', 'EMA سریع', 12), _P('slow', 'EMA کند', 26), _P('signal', 'دورهٔ سیگنال', 9)],
  MACD_HIST: [_P('fast', 'EMA سریع', 12), _P('slow', 'EMA کند', 26), _P('signal', 'دورهٔ سیگنال', 9)],
  STOCH_K: [_P('k', 'دورهٔ %K', 14)],
  STOCH_D: [_P('k', 'دورهٔ %K', 14), _P('d', 'دورهٔ %D', 3)],
  MFI: [_P('period', 'دورهٔ MFI', 14)],
  ATR: [_P('period', 'دورهٔ ATR', 14)],
  ATR_PCT: [_P('period', 'دورهٔ ATR', 14)],
  CCI: [_P('period', 'دورهٔ CCI', 20)],
  CCI_MA: [_P('period', 'دورهٔ CCI', 20), _P('ma_period', 'دورهٔ میانگین', 14), _P('ma_type', 'نوع میانگین', 'sma', 'ma_type')],
  ADX: [_P('period', 'دورهٔ ADX', 14)],
  DI_PLUS: [_P('period', 'دورهٔ DI', 14)],
  DI_MINUS: [_P('period', 'دورهٔ DI', 14)],
  MOM: [_P('period', 'دورهٔ MOM', 10)],
  WPR: [_P('period', 'دورهٔ %R', 14)],
  BB_MID: [_P('period', 'دورهٔ BB', 20)],
  BB_UPPER: [_P('period', 'دورهٔ BB', 20), _P('k', 'ضریب K', 2.0, 'float')],
  BB_LOWER: [_P('period', 'دورهٔ BB', 20), _P('k', 'ضریب K', 2.0, 'float')],
  BB_PCTB: [_P('period', 'دورهٔ BB', 20), _P('k', 'ضریب K', 2.0, 'float')],
  BB_WIDTH: [_P('period', 'دورهٔ BB', 20), _P('k', 'ضریب K', 2.0, 'float')],
  DONCHIAN_UPPER: [_P('period', 'دورهٔ دونچین', 20)],
  DONCHIAN_LOWER: [_P('period', 'دورهٔ دونچین', 20)],
  DONCHIAN_BASIS: [_P('period', 'دورهٔ دونچین', 20)],
  DONCHIAN_WIDTH: [_P('period', 'دورهٔ دونچین', 20)],
  EMA20: [_P('period', 'دورهٔ EMA', 20)],
  EMA50: [_P('period', 'دورهٔ EMA', 50)],
  EMA200: [_P('period', 'دورهٔ EMA', 200)],
  SMA20: [_P('period', 'دورهٔ SMA', 20)],
  HH20: [_P('period', 'دورهٔ سقف', 20)],
  LL20: [_P('period', 'دورهٔ کف', 20)],
  MEDIAN: [],
  TYPICAL: [],
};

function _coerceParam(v, kind) {
  if (kind === 'ma_type') return String(v).toLowerCase();
  if (kind === 'float') return Number(v);
  return Math.trunc(Number(v));
}

function defaultParams(name) {
  name = String(name).toUpperCase();
  const out = {};
  (INDICATOR_PARAMS[name] || []).forEach(([key, _fa, kind, def]) => { out[key] = _coerceParam(def, kind); });
  return out;
}

function normalizeParams(name, spec) {
  name = String(name).toUpperCase();
  const params = defaultParams(name);
  spec = spec || {};
  const explicit = (spec.params && typeof spec.params === 'object') ? spec.params : null;
  if (explicit) {
    (INDICATOR_PARAMS[name] || []).forEach(([key, _fa, kind]) => {
      if (explicit[key] !== undefined && explicit[key] !== null) params[key] = _coerceParam(explicit[key], kind);
    });
    return params;
  }
  if (spec.period === undefined || spec.period === null) return params;
  const legacy = Math.trunc(Number(spec.period));
  if (['RSI_MA', 'ROC_MA', 'CCI_MA', 'OBV_MA'].includes(name)) params.ma_period = legacy;
  else if (['STOCH_K', 'STOCH_D'].includes(name)) params.k = legacy;
  else if (['MACD', 'MACD_SIGNAL', 'MACD_HIST', 'OBV', 'RSI2', 'MEDIAN', 'TYPICAL'].includes(name)) { /* بی‌اثر */ }
  else if ('period' in params) params.period = legacy;
  return params;
}

function normalizeSpec(spec) {
  if (!spec || typeof spec !== 'object') return spec;
  const out = JSON.parse(JSON.stringify(spec));
  if (out.kind === 'indicator') {
    out.name = String(out.name || 'RSI').toUpperCase();
    out.params = normalizeParams(out.name, out);
    delete out.period;
  }
  return out;
}

function sharedParamId(name, key) {
  name = String(name).toUpperCase();
  if (key === 'period' && ['RSI', 'RSI_MA'].includes(name)) return 'RSI.period';
  if (key === 'period' && ['ROC', 'ROC_MA'].includes(name)) return 'ROC.period';
  if (key === 'period' && ['CCI', 'CCI_MA'].includes(name)) return 'CCI.period';
  if (['MACD', 'MACD_SIGNAL', 'MACD_HIST'].includes(name) && ['fast', 'slow', 'signal'].includes(key)) return 'MACD.' + key;
  if (['STOCH_K', 'STOCH_D'].includes(name) && ['k', 'd'].includes(key)) return 'STOCH.' + key;
  if (['ADX', 'DI_PLUS', 'DI_MINUS'].includes(name) && key === 'period') return 'ADX.period';
  if (['ATR', 'ATR_PCT'].includes(name) && key === 'period') return 'ATR.period';
  if (name.startsWith('BB_') && ['period', 'k'].includes(key)) return 'BB.' + key;
  if (name.startsWith('DONCHIAN_') && key === 'period') return 'DONCHIAN.period';
  return name + '.' + key;
}

function unifyConditionSharedParams(cond) {
  const out = JSON.parse(JSON.stringify(cond || {}));
  const shared = {};
  ['left', 'right'].forEach(side => {
    const spec = normalizeSpec(out[side]);
    if (spec && spec.kind === 'indicator') {
      Object.keys(spec.params || {}).forEach(key => {
        const sid = sharedParamId(spec.name, key);
        if (sid in shared) spec.params[key] = shared[sid];
        else shared[sid] = spec.params[key];
      });
    }
    out[side] = spec;
  });
  return out;
}

function indicatorSeries(name, params, candles, closes) {
  name = String(name).toUpperCase();
  const q = params;
  switch (name) {
    case 'RSI': return rsi(closes, q.period);
    case 'RSI2': return rsi(closes, 2);
    case 'RSI_MA': return rsiMa(closes, q.period, q.ma_period, q.ma_type || 'sma');
    case 'ROC': return roc(closes, q.period);
    case 'ROC_MA': return rocMa(closes, q.period, q.ma_period, q.ma_type || 'ema');
    case 'OBV': return obv(candles);
    case 'OBV_MA': return obvMa(candles, q.ma_period, q.ma_type || 'sma');
    case 'MACD': case 'MACD_SIGNAL': case 'MACD_HIST': {
      const [l, s, h] = macd(closes, q.fast, q.slow, q.signal === undefined ? 9 : q.signal);
      return name === 'MACD' ? l : name === 'MACD_SIGNAL' ? s : h;
    }
    case 'STOCH_K': case 'STOCH_D': {
      const [k, d] = stochastic(candles, q.k, q.d === undefined ? 3 : q.d);
      return name === 'STOCH_K' ? k : d;
    }
    case 'MFI': return mfi(candles, q.period);
    case 'ATR': return atr(candles, q.period);
    case 'ATR_PCT': return atrPct(candles, q.period);
    case 'CCI': return cci(candles, q.period);
    case 'CCI_MA': return cciMa(candles, q.period, q.ma_period, q.ma_type || 'sma');
    case 'ADX': case 'DI_PLUS': case 'DI_MINUS': {
      const [a, pdi, mdi] = adxDi(candles, q.period);
      return name === 'ADX' ? a : name === 'DI_PLUS' ? pdi : mdi;
    }
    case 'MOM': return mom(closes, q.period);
    case 'WPR': return williamsR(candles, q.period);
    case 'BB_MID': case 'BB_UPPER': case 'BB_LOWER': case 'BB_PCTB': case 'BB_WIDTH': {
      const [mid, up, lo, pb, bw] = bollinger(closes, q.period, Number(q.k === undefined ? 2.0 : q.k));
      return { BB_MID: mid, BB_UPPER: up, BB_LOWER: lo, BB_PCTB: pb, BB_WIDTH: bw }[name];
    }
    case 'DONCHIAN_UPPER': case 'DONCHIAN_LOWER': case 'DONCHIAN_BASIS': case 'DONCHIAN_WIDTH': {
      const [up, lo, basis, width] = donchian(candles, q.period);
      return { DONCHIAN_UPPER: up, DONCHIAN_LOWER: lo, DONCHIAN_BASIS: basis, DONCHIAN_WIDTH: width }[name];
    }
    case 'EMA20': case 'EMA50': case 'EMA200': return ema(closes, q.period);
    case 'SMA20': return sma(closes, q.period);
    case 'HH20': return highestHigh(candles, q.period);
    case 'LL20': return lowestLow(candles, q.period);
    case 'MEDIAN': return medianPrice(candles);
    case 'TYPICAL': return typicalPrice(candles);
    case 'CLOSE': return closes.slice();
    default: throw new Error('unknown indicator: ' + name);
  }
}

function resolveSeries(spec, candles, leftSeries) {
  const closes = candles.map(c => c.c);
  const n = candles.length;
  if (!spec || typeof spec !== 'object') throw new Error('operand spec must be a dict');
  const kind = spec.kind;
  if (kind === 'number') return new Array(n).fill(Number(spec.value === undefined ? 0 : spec.value));
  if (kind === 'price') {
    const field = String(spec.field || 'close').toLowerCase();
    if (field === 'median') return medianPrice(candles);
    if (field === 'typical') return typicalPrice(candles);
    const key = { close: 'c', open: 'o', high: 'h', low: 'l', volume: 'v' }[field] || 'c';
    return candles.map(c => c[key]);
  }
  if (kind === 'indicator') {
    const name = String(spec.name || 'RSI').toUpperCase();
    return indicatorSeries(name, normalizeParams(name, spec), candles, closes);
  }
  if (kind === 'ema') return ema(closes, Math.trunc(Number(spec.period === undefined ? 20 : spec.period)));
  if (kind === 'sma') return sma(closes, Math.trunc(Number(spec.period === undefined ? 20 : spec.period)));
  if (kind === 'hh') return highestHigh(candles, Math.trunc(Number(spec.period === undefined ? 20 : spec.period)));
  if (kind === 'll') return lowestLow(candles, Math.trunc(Number(spec.period === undefined ? 20 : spec.period)));
  if (kind === 'own_ma') {
    if (!leftSeries) throw new Error('own_ma needs the left series');
    const maPeriod = Math.trunc(Number(spec.ma_period === undefined ? 14 : spec.ma_period));
    return String(spec.ma_type || 'ema').toLowerCase() === 'sma'
      ? sma(leftSeries, maPeriod) : seriesEma(leftSeries, maPeriod);
  }
  throw new Error('unknown operand kind: ' + kind);
}

function _gFormat(v) {
  // معادل %g پایتون برای نمایش عدد در متن شرط
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  let s = n.toPrecision(6);
  if (s.includes('e') || s.includes('E')) return String(n);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

function _paramText(name, params) {
  const parts = [];
  (INDICATOR_PARAMS[String(name).toUpperCase()] || []).forEach(([key, _fa, kind]) => {
    const v = params[key];
    if (v === undefined || v === null) return;
    parts.push(kind === 'ma_type' ? String(v).toUpperCase() : kind === 'float' ? _gFormat(v) : String(Math.trunc(Number(v))));
  });
  return parts.join(',');
}

function describeOperand(spec) {
  if (!spec || typeof spec !== 'object') return '؟';
  const kind = spec.kind;
  if (kind === 'number') return _gFormat(spec.value === undefined ? 0 : spec.value);
  if (kind === 'price') {
    return {
      close: 'قیمت بسته‌شدن', open: 'قیمت بازشدن', high: 'سقف', low: 'کف',
      median: 'قیمت میانه', typical: 'قیمت تیپیکال', volume: 'حجم',
    }[String(spec.field || 'close').toLowerCase()] || 'قیمت';
  }
  if (kind === 'indicator') {
    const name = String(spec.name || '').toUpperCase();
    const params = normalizeParams(name, spec);
    if (name === 'RSI2') return 'RSI(2)';
    if (name.startsWith('EMA')) return 'EMA(' + params.period + ')';
    if (name === 'SMA20') return 'SMA(' + params.period + ')';
    if (name === 'HH20') return 'سقف ' + params.period + ' دورهٔ قبل';
    if (name === 'LL20') return 'کف ' + params.period + ' دورهٔ قبل';
    if (name === 'DONCHIAN_UPPER') return 'سقف دونچین ' + params.period + ' دورهٔ قبل';
    if (name === 'DONCHIAN_LOWER') return 'کف دونچین ' + params.period + ' دورهٔ قبل';
    if (name === 'DONCHIAN_BASIS') return 'خط وسط دونچین ' + params.period + ' دورهٔ قبل';
    if (name === 'DONCHIAN_WIDTH') return 'پهنای دونچین٪ (' + params.period + ')';
    const txt = _paramText(name, params);
    return txt ? name + '(' + txt + ')' : name;
  }
  if (kind === 'ema') return 'EMA(' + (spec.period === undefined ? 20 : spec.period) + ')';
  if (kind === 'sma') return 'SMA(' + (spec.period === undefined ? 20 : spec.period) + ')';
  if (kind === 'hh') return 'سقف ' + (spec.period === undefined ? 20 : spec.period) + ' دورهٔ قبل';
  if (kind === 'll') return 'کف ' + (spec.period === undefined ? 20 : spec.period) + ' دورهٔ قبل';
  if (kind === 'own_ma') {
    return 'میانگین خودش (' + String(spec.ma_type || 'ema').toUpperCase() + ' ' + (spec.ma_period === undefined ? 14 : spec.ma_period) + ')';
  }
  return '؟';
}

function describeCondition(cond) {
  return describeOperand(cond.left) + ' ' + (OP_LABELS_FA[cond.op] || cond.op) + ' ' + describeOperand(cond.right);
}

function _compare(op, leftNow, leftPrev, rightNow, rightPrev) {
  if (leftNow === null || leftNow === undefined || rightNow === null || rightNow === undefined) return false;
  switch (op) {
    case 'gt': return leftNow > rightNow;
    case 'lt': return leftNow < rightNow;
    case 'gte': return leftNow >= rightNow;
    case 'lte': return leftNow <= rightNow;
    case 'crosses_above':
      return leftPrev !== null && leftPrev !== undefined && rightPrev !== null && rightPrev !== undefined
        && leftPrev <= rightPrev && leftNow > rightNow;
    case 'crosses_below':
      return leftPrev !== null && leftPrev !== undefined && rightPrev !== null && rightPrev !== undefined
        && leftPrev >= rightPrev && leftNow < rightNow;
    default: throw new Error('unknown op: ' + op);
  }
}

function _evalAt(cond, left, right, i, n) {
  const prev = i - 1;
  const at = (arr, j) => (j >= 0 && j < n ? arr[j] : null);
  const result = _compare(cond.op || 'gt', at(left, i), at(left, prev), at(right, i), at(right, prev));
  return {
    ok: !!result,
    text: describeCondition(cond),
    left_now: at(left, i), right_now: at(right, i),
    left_prev: at(left, prev), right_prev: at(right, prev),
  };
}

function evaluateCondition(cond, candles, index) {
  const n = candles.length;
  const i = index === undefined || index === null ? n - 1 : index;
  const left = resolveSeries(cond.left, candles);
  const right = resolveSeries(cond.right, candles, left);
  return _evalAt(cond, left, right, i, n);
}

function effectiveConditions(ruleset) {
  const conds = (ruleset && ruleset.conditions) || [];
  if (String((ruleset && ruleset.mode) || 'combined').toLowerCase() === 'single') return conds.slice(0, 1);
  return conds;
}

function _fold(ruleset, conds, details) {
  if (details.length === 1) return !!details[0].ok;
  const hasJoins = conds.slice(1).some(c => ['AND', 'OR'].includes(String(c.join || '').toUpperCase()));
  if (hasJoins) {
    let fired = !!details[0].ok;
    conds.slice(1).forEach((cond, j) => {
      const join = String(cond.join || 'AND').toUpperCase();
      fired = join === 'OR' ? (fired || details[j + 1].ok) : (fired && details[j + 1].ok);
    });
    return !!fired;
  }
  const logic = String((ruleset && ruleset.logic) || 'AND').toUpperCase();
  return logic === 'OR' ? details.some(d => d.ok) : details.every(d => d.ok);
}

function evaluateRuleset(ruleset, candles, index) {
  const conds = effectiveConditions(ruleset);
  if (!conds.length) return { fired: false, details: [] };
  const details = conds.map(c => evaluateCondition(c, candles, index));
  return { fired: _fold(ruleset, conds, details), details };
}

function describeRulesetSentence(ruleset) {
  const conds = (ruleset && ruleset.conditions) || [];
  if (!conds.length) return 'هنوز شرطی ساخته نشده است.';
  if (String(ruleset.mode || 'combined').toLowerCase() === 'single') {
    return 'ورود وقتی: ' + describeCondition(conds[0]) + '.';
  }
  const parts = [describeCondition(conds[0])];
  conds.slice(1).forEach(cond => {
    const join = String(cond.join || ruleset.logic || 'AND').toUpperCase();
    parts.push((join === 'OR' ? 'یا' : 'و') + ' ' + describeCondition(cond));
  });
  return 'ورود وقتی: ' + parts.join(' ') + '.';
}

function validateRuleset(ruleset) {
  const errors = [];
  const conds = (ruleset && ruleset.conditions) || [];
  if (!conds.length) errors.push('حداقل یک شرط لازم است.');
  conds.forEach((cond, idx) => {
    ['left', 'right'].forEach(side => {
      const spec = cond[side];
      const sideFa = side === 'left' ? 'سمت چپ' : 'سمت راست';
      if (!spec || !spec.kind) { errors.push('شرط ' + (idx + 1) + ' (' + sideFa + '): عملوند انتخاب نشده است.'); return; }
      if (spec.kind === 'indicator') {
        const name = String(spec.name || '').toUpperCase();
        if (!INDICATOR_NAMES.includes(name)) { errors.push('شرط ' + (idx + 1) + ' (' + sideFa + '): اندیکاتور ناشناخته.'); return; }
        const params = normalizeParams(name, spec);
        (INDICATOR_PARAMS[name] || []).forEach(([key, fa, kind]) => {
          const v = params[key];
          if (kind === 'ma_type') {
            if (!['sma', 'ema'].includes(String(v).toLowerCase())) errors.push('شرط ' + (idx + 1) + ' (' + sideFa + '): «' + fa + '» باید SMA یا EMA باشد.');
          } else if (kind === 'float') {
            if (!(Number(v) > 0)) errors.push('شرط ' + (idx + 1) + ' (' + sideFa + '): «' + fa + '» باید عدد مثبت باشد.');
          } else if (!(Math.trunc(Number(v)) >= 1)) {
            errors.push('شرط ' + (idx + 1) + ' (' + sideFa + '): «' + fa + '» باید حداقل ۱ باشد.');
          }
        });
      } else if (spec.kind === 'number') {
        if (!Number.isFinite(Number(spec.value))) errors.push('شرط ' + (idx + 1) + ' (' + sideFa + '): مقدار عددی معتبر نیست.');
      } else if (spec.kind === 'own_ma' && side === 'left') {
        errors.push('شرط ' + (idx + 1) + ': «میانگین خودش» فقط سمت راست می‌تواند باشد.');
      } else if (['ema', 'sma', 'hh', 'll'].includes(spec.kind)) {
        if (!(Math.trunc(Number(spec.period)) >= 1)) errors.push('شرط ' + (idx + 1) + ' (' + sideFa + '): دوره باید حداقل ۱ باشد.');
      }
    });
    if (!OPS.includes(cond.op)) errors.push('شرط ' + (idx + 1) + ': عملگر نامعتبر است.');
  });
  return errors;
}

// ─── قالب‌بندی و توضیح فارسی (از core/scan.py) ─────────────────────────────
function fmtValue(v, dec = 4) {
  if (v === null || v === undefined) return '—';
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  if (Math.abs(n) >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let s = n.toFixed(dec);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s === '' || s === '-0' ? '0' : s;
}

function fmtPrice(v) {
  if (v === null || v === undefined) return '—';
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  const trim = s => (s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s) || '0';
  if (Math.abs(n) >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (Math.abs(n) >= 1) return trim(n.toFixed(4));
  if (Math.abs(n) >= 0.01) return trim(n.toFixed(6));
  return trim(n.toFixed(10));
}

function explainDetail(cond, detail) {
  const leftLabel = describeOperand(cond.left);
  const rightLabel = describeOperand(cond.right);
  const ln = detail.left_now, rn = detail.right_now, lp = detail.left_prev, rp = detail.right_prev;
  const ok = !!detail.ok;
  if (ln === null || ln === undefined || rn === null || rn === undefined) {
    const missing = (ln === null || ln === undefined) ? leftLabel : rightLabel;
    return 'دادهٔ کافی نیست: مقدار «' + missing + '» هنوز ساخته نشده (تعداد کندل برای این دوره کم است).';
  }
  const op = cond.op || 'gt';
  const f = fmtValue;
  if (op === 'crosses_above') {
    if (ok) return leftLabel + ' از ' + rightLabel + ' به بالا کراس کرد (قبلی ' + f(lp) + ' ← حالا ' + f(ln) + '؛ سمت راست ' + f(rp) + ' ← ' + f(rn) + ').';
    if (ln > rn) return leftLabel + ' بالای ' + rightLabel + ' هست (' + f(ln) + ' در برابر ' + f(rn) + ') ولی کراس تازه نیست؛ کندل قبلی هم بالا بود (' + f(lp) + ' در برابر ' + f(rp) + ').';
    return leftLabel + ' هنوز به بالا کراس نکرده: حالا ' + f(ln) + ' در برابر ' + f(rn) + ' (قبلی ' + f(lp) + ' در برابر ' + f(rp) + ').';
  }
  if (op === 'crosses_below') {
    if (ok) return leftLabel + ' از ' + rightLabel + ' به پایین کراس کرد (قبلی ' + f(lp) + ' ← حالا ' + f(ln) + '؛ سمت راست ' + f(rp) + ' ← ' + f(rn) + ').';
    if (ln < rn) return leftLabel + ' زیر ' + rightLabel + ' هست (' + f(ln) + ' در برابر ' + f(rn) + ') ولی کراس تازه نیست؛ کندل قبلی هم زیر بود (' + f(lp) + ' در برابر ' + f(rp) + ').';
    return leftLabel + ' هنوز به پایین کراس نکرده: حالا ' + f(ln) + ' در برابر ' + f(rn) + ' (قبلی ' + f(lp) + ' در برابر ' + f(rp) + ').';
  }
  const diff = ln - rn;
  if (op === 'gt') return ok
    ? leftLabel + ' (' + f(ln) + ') بزرگ‌تر از ' + rightLabel + ' (' + f(rn) + ') است.'
    : leftLabel + ' (' + f(ln) + ') هنوز بزرگ‌تر از ' + rightLabel + ' (' + f(rn) + ') نیست؛ فاصله ' + f(diff) + '.';
  if (op === 'lt') return ok
    ? leftLabel + ' (' + f(ln) + ') کوچک‌تر از ' + rightLabel + ' (' + f(rn) + ') است.'
    : leftLabel + ' (' + f(ln) + ') هنوز کوچک‌تر از ' + rightLabel + ' (' + f(rn) + ') نیست؛ فاصله ' + f(diff) + '.';
  if (op === 'gte') return ok
    ? leftLabel + ' (' + f(ln) + ') بزرگ‌تر یا مساوی ' + rightLabel + ' (' + f(rn) + ') است.'
    : leftLabel + ' (' + f(ln) + ') هنوز به ' + rightLabel + ' (' + f(rn) + ') نرسیده؛ فاصله ' + f(diff) + '.';
  if (op === 'lte') return ok
    ? leftLabel + ' (' + f(ln) + ') کوچک‌تر یا مساوی ' + rightLabel + ' (' + f(rn) + ') است.'
    : leftLabel + ' (' + f(ln) + ') هنوز کوچک‌تر یا مساوی ' + rightLabel + ' (' + f(rn) + ') نیست؛ فاصله ' + f(diff) + '.';
  return detail.text || '';
}
