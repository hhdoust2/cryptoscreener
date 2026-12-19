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

test('CSV and HTML exports carry per-indicator columns', async () => {
  const scanSymbols = ctx.$('scanSymbols');
  const result = await scanSymbols(fx.rulesets.roc_above_own_ma, ['BTCUSDT'], '1D', 'live', async () => candles, async () => 1);
  result.profile_name = 'پروفایل اصلی';
  const csv = ctx.$('scanCsv')(result);
  assert.ok(csv.startsWith('﻿symbol,rank,matched,price'));
  assert.ok(csv.includes('volume24h_usdt'));
  assert.ok(csv.includes('ROC(30)'));
  assert.ok(csv.includes('BTCUSDT,,yes'));
  const html = ctx.$('scanHtmlReport')(result);
  assert.ok(html.includes('dir="rtl"'));
  assert.ok(html.includes('ROC(30)'));
  assert.ok(html.includes('پروفایل اصلی'));
  assert.ok(html.includes('✓ مطابق'));
});
