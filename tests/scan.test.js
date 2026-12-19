const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const load = require('./helpers');

const ctx = load('indicators.js', 'conditions.js', 'scan.js', 'profiles.js', 'report.js');
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'parity.json'), 'utf8'));
const candles = fx.candles;

test('normalizeSymbol maps to Binance pairs', () => {
  const normalizeSymbol = ctx.$('normalizeSymbol');
  assert.equal(normalizeSymbol('btc'), 'BTCUSDT');
  assert.equal(normalizeSymbol('ETHUSDT'), 'ETHUSDT');
  assert.equal(normalizeSymbol('1M_PEPE'), 'PEPEUSDT');
  assert.equal(normalizeSymbol(''), '');
});

test('symbolsForScope: scanner/manual/custom/all', () => {
  const symbolsForScope = ctx.$('symbolsForScope');
  assert.deepEqual([...symbolsForScope('scanner')], [...ctx.$('SCANNER_SYMBOLS')]);
  assert.deepEqual([...symbolsForScope('custom', 'BTC, eth CRV')], ['BTCUSDT', 'ETHUSDT', 'CRVUSDT']);
  const all = symbolsForScope('all');
  assert.ok(all.includes('CRVUSDT') && all.includes('BTCUSDT'));
  assert.throws(() => symbolsForScope('custom', '  '));
  assert.throws(() => symbolsForScope('manual', '', []));
});

test('applyCandleMode drops the in-progress candle in closed mode', () => {
  const applyCandleMode = ctx.$('applyCandleMode');
  const last = candles[candles.length - 1];
  const nowMidCandle = last.t + 100; // inside the last daily candle
  const closed = applyCandleMode(candles, '1D', 'closed', nowMidCandle);
  assert.equal(closed.length, candles.length - 1);
  assert.equal(closed[closed.length - 1].t, candles[candles.length - 2].t);
  const live = applyCandleMode(candles, '1D', 'live', nowMidCandle);
  assert.equal(live.length, candles.length);
});

test('scanSymbol: matched rows, explanations, indicator values', () => {
  const scanSymbol = ctx.$('scanSymbol');
  const rs = fx.rulesets.rsi_cross_50_and_close_gt_ema20;
  const last = candles[candles.length - 1];
  const row = scanSymbol('BTCUSDT', candles, rs, '1D', 'live', 123.4, last.t + 90000);
  assert.equal(row.matched, true);
  assert.equal(row.passed, 2);
  assert.equal(row.total, 2);
  assert.equal(row.price, last.c);
  assert.equal(row.live_price, 123.4);
  assert.equal(row.explanations.length, 2);
  assert.ok(row.explanations[0].includes('کراس'));
  assert.ok('RSI(14)' in row.values);
  assert.ok('EMA(20)' in row.values);
  assert.ok('ATR٪(14)' in row.values);
  assert.ok(row.summary_fa.startsWith('✓'));
});

test('scanSymbol: too few candles is an error row, not a crash', () => {
  const scanSymbol = ctx.$('scanSymbol');
  const row = scanSymbol('X', [candles[0]], ctx.$('defaultRuleset')(), '1D', 'live', null, 0);
  assert.ok(row.error);
  assert.equal(row.matched, false);
});

test('scanSymbols sorts matched first and survives one bad symbol', async () => {
  const scanSymbols = ctx.$('scanSymbols');
  const rs = fx.rulesets.rsi_cross_50_and_close_gt_ema20;
  const fetchCandles = async sym => {
    if (sym === 'BADUSDT') throw new Error('Binance API error: 400');
    return candles;
  };
  const result = await scanSymbols(rs, ['BADUSDT', 'BTCUSDT'], '1D', 'live', fetchCandles, async () => 999);
  assert.equal(result.rows[0].symbol, 'BTCUSDT');
  assert.equal(result.rows[0].matched, true);
  assert.equal(result.rows[1].symbol, 'BADUSDT');
  assert.ok(result.rows[1].error.includes('400'));
  assert.deepEqual([...result.matched], ['BTCUSDT']);
  assert.ok(result.sentence.startsWith('ورود وقتی:'));
});

test('BB and Donchian columns are always present (v1.4.0)', () => {
  const scanSymbol = ctx.$('scanSymbol');
  const indicatorColumns = ctx.$('indicatorColumns');
  const rs = {
    mode: 'combined', logic: 'AND', timeframe: '1D', candle_mode: 'live',
    conditions: [
      { left: { kind: 'indicator', name: 'RSI', params: { period: 14 } }, op: 'gt', right: { kind: 'number', value: 50 } },
    ],
  };
  const last = candles[candles.length - 1];
  const row = scanSymbol('BTCUSDT', candles, rs, '1D', 'live', 123.4, last.t + 90000);
  const cols = indicatorColumns([row]);
  const ALWAYS = ['BB_UPPER(20,2)', 'BB_MID(20)', 'BB_LOWER(20,2)', 'BB_WIDTH٪(20,2)',
    'DONCHIAN_UPPER(20)', 'DONCHIAN_BASIS(20)', 'DONCHIAN_LOWER(20)', 'DONCHIAN_WIDTH٪(20)'];
  ALWAYS.forEach(label => assert.ok(cols.includes(label), label + ' missing in ' + cols.join(',')));
  assert.equal(cols[cols.length - 1], 'ATR٪(14)');
  // Values match the indicator library's last-bar values.
  const closes = candles.map(c => c.c);
  const [, bbUp] = ctx.$('bollinger')(closes, 20, 2.0);
  const [dcUp] = ctx.$('donchian')(candles, 20);
  assert.ok(Math.abs(row.values['BB_UPPER(20,2)'] - bbUp[bbUp.length - 1]) < 1e-9);
  assert.ok(Math.abs(row.values['DONCHIAN_UPPER(20)'] - dcUp[dcUp.length - 1]) < 1e-9);
});

test('same-period BB/Donchian condition does not duplicate its column', () => {
  const scanSymbol = ctx.$('scanSymbol');
  const indicatorColumns = ctx.$('indicatorColumns');
  const rs = {
    mode: 'combined', logic: 'AND', timeframe: '1D', candle_mode: 'live',
    conditions: [
      { left: { kind: 'price', field: 'close' }, op: 'crosses_above', right: { kind: 'indicator', name: 'DONCHIAN_UPPER', params: { period: 20 } } },
      { left: { kind: 'indicator', name: 'BB_UPPER', params: { period: 30, k: 2.0 } }, op: 'gt', right: { kind: 'price', field: 'close' }, join: 'AND' },
    ],
  };
  const last = candles[candles.length - 1];
  const row = scanSymbol('BTCUSDT', candles, rs, '1D', 'live', null, last.t + 90000);
  const cols = indicatorColumns([row]);
  assert.equal(cols.filter(c => c === 'DONCHIAN_UPPER(20)').length, 1);
  assert.ok(cols.includes('BB_UPPER(30,2)')); // the profile's own period
  assert.ok(cols.includes('BB_UPPER(20,2)')); // the always-on default
  assert.ok(!cols.some(c => c.includes('دونچین')), 'no Persian Donchian header: ' + cols.join(','));
});

test('indicator marks: passed conditions mark their columns (v1.4.2)', () => {
  const scanSymbol = ctx.$('scanSymbol');
  const passedIndicatorLabels = ctx.$('passedIndicatorLabels');
  const rs = fx.rulesets.rsi_cross_50_and_close_gt_ema20;
  const last = candles[candles.length - 1];
  const row = scanSymbol('BTCUSDT', candles, rs, '1D', 'live', 123.4, last.t + 90000);
  // Condition 1: RSI crosses above 50; the number side has no column.
  assert.deepEqual([...row.marks['RSI(14)'].ok], [1]);
  assert.deepEqual([...row.marks['RSI(14)'].fail], []);
  // Condition 2 is two-sided (close > EMA(20)): both columns are marked.
  assert.deepEqual([...row.marks['قیمت بسته‌شدن'].ok], [2]);
  assert.deepEqual([...row.marks['EMA(20)'].ok], [2]);
  const passed = passedIndicatorLabels(row.marks);
  assert.ok(passed.includes('RSI(14)') && passed.includes('EMA(20)'));
  // Always-on columns without a condition are never marked.
  assert.ok(!('ATR٪(14)' in row.marks));
  assert.ok(!('BB_UPPER(20,2)' in row.marks));
  assert.equal(ctx.$('markTitleFa')(row.marks['RSI(14)']), 'شرط 1 ✓');
});

test('indicator marks: one failed condition keeps the cell unmarked (v1.4.2)', () => {
  const scanSymbol = ctx.$('scanSymbol');
  const passedIndicatorLabels = ctx.$('passedIndicatorLabels');
  const rs = {
    mode: 'combined', logic: 'AND', timeframe: '1D', candle_mode: 'live',
    conditions: [
      { left: { kind: 'indicator', name: 'RSI', params: { period: 14 } }, op: 'gt', right: { kind: 'number', value: 50 } },
      { left: { kind: 'indicator', name: 'RSI', params: { period: 14 } }, op: 'lt', right: { kind: 'number', value: 40 }, join: 'AND' },
    ],
  };
  const last = candles[candles.length - 1];
  const row = scanSymbol('BTCUSDT', candles, rs, '1D', 'live', null, last.t + 90000);
  // The fixture's last bar crossed RSI above 50: gt 50 passes, lt 40 fails.
  assert.equal(row.passed, 1);
  assert.deepEqual([...row.marks['RSI(14)'].ok], [1]);
  assert.deepEqual([...row.marks['RSI(14)'].fail], [2]);
  assert.ok(!passedIndicatorLabels(row.marks).includes('RSI(14)'));
  assert.equal(ctx.$('markTitleFa')(row.marks['RSI(14)']), 'شرط 1 ✓، شرط 2 ✗');
});

test('indicator marks: Donchian condition marks the always-on column label (v1.4.2)', () => {
  const scanSymbol = ctx.$('scanSymbol');
  const rs = fx.rulesets.close_cross_donchian_upper;
  const last = candles[candles.length - 1];
  const row = scanSymbol('BTCUSDT', candles, rs, '1D', 'live', null, last.t + 90000);
  assert.ok('DONCHIAN_UPPER(20)' in row.marks);
  assert.ok(!Object.keys(row.marks).some(k => k.includes('دونچین')));
});

test('CSV and HTML exports carry per-indicator columns', async () => {
  const scanSymbols = ctx.$('scanSymbols');
  const result = await scanSymbols(fx.rulesets.roc_above_own_ma, ['BTCUSDT'], '1D', 'live', async () => candles, async () => 1);
  result.profile_name = 'پروفایل اصلی';
  const csv = ctx.$('scanCsv')(result);
  assert.ok(csv.startsWith('﻿symbol,rank,matched,price'));
  assert.ok(csv.includes('volume24h_usdt'));
  assert.ok(csv.includes('ROC(30)'));
  assert.ok(csv.includes('BB_UPPER(20,2)'));
  assert.ok(csv.includes('DONCHIAN_WIDTH٪(20)'));
  assert.ok(csv.includes('BTCUSDT,,yes'));
  // v1.4.2: CSV names the passed indicators; the HTML table colours their cells.
  assert.ok(csv.includes('passed_indicators'));
  assert.ok(csv.includes('ROC(30);'));
  const html = ctx.$('scanHtmlReport')(result);
  assert.ok(html.includes('dir="rtl"'));
  assert.ok(html.includes('ROC(30)'));
  assert.ok(html.includes('<th>BB_UPPER(20,2)</th>'));
  assert.ok(html.includes('<th>DONCHIAN_BASIS(20)</th>'));
  assert.ok(html.includes('پروفایل اصلی'));
  assert.ok(html.includes('✓ مطابق'));
  assert.ok(html.includes('class="cond-ok"'));
  assert.ok(html.includes('title="شرط 1 ✓"'));
  assert.ok(html.includes('td.cond-ok{'));
});
