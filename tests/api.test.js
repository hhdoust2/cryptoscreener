const test = require('node:test');
const assert = require('node:assert/strict');

function mockRes() {
  return {
    statusCode: null, body: null, headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(obj) { this.body = obj; return this; },
  };
}

test('klines handler rejects bad symbol/interval without network', async () => {
  const handler = require('../api/klines.js');
  let res = mockRes();
  await handler({ method: 'GET', query: { symbol: 'BTC USDT!', interval: '1d' } }, res);
  assert.equal(res.statusCode, 400);
  res = mockRes();
  await handler({ method: 'GET', query: { symbol: 'BTCUSDT', interval: '3d' } }, res);
  assert.equal(res.statusCode, 400);
  res = mockRes();
  await handler({ method: 'POST', query: {} }, res);
  assert.equal(res.statusCode, 405);
});

test('tickers handler rejects bad symbol lists without network', async () => {
  const handler = require('../api/tickers.js');
  let res = mockRes();
  await handler({ method: 'GET', query: { symbols: '' } }, res);
  assert.equal(res.statusCode, 400);
  res = mockRes();
  await handler({ method: 'GET', query: { symbols: 'BTCUSDT,BAD SYMBOL' } }, res);
  assert.equal(res.statusCode, 400);
});

test('klines handler returns candles from Binance (live)', async () => {
  const handler = require('../api/klines.js');
  const res = mockRes();
  await handler({ method: 'GET', query: { symbol: 'BTCUSDT', interval: '1d', limit: '5' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.length, 5);
  const c = res.body.data[0];
  assert.ok(c.time > 0 && c.close > 0 && c.high >= c.low);
});

test('tickers handler returns live prices (live)', async () => {
  const handler = require('../api/tickers.js');
  const res = mockRes();
  await handler({ method: 'GET', query: { symbols: 'BTCUSDT,PEPEUSDT' } }, res);
  assert.equal(res.statusCode, 200);
  assert.ok(res.body.data.BTCUSDT.price > 0);
  assert.ok(res.body.data.PEPEUSDT.price > 0);
});
