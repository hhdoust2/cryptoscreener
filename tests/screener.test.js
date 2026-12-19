const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const load = require('./helpers');

const ctx = load('indicators.js', 'conditions.js', 'scan.js', 'profiles.js', 'report.js');
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'parity.json'), 'utf8'));
const candles = fx.candles;
const universeApi = require('../api/universe.js');

function mockRes() {
  return {
    statusCode: null, body: null, headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(obj) { this.body = obj; return this; },
  };
}

const EXCHANGE = [
  { symbol: 'BTCUSDT', baseAsset: 'BTC', quoteAsset: 'USDT', status: 'TRADING', isSpotTradingAllowed: true },
  { symbol: 'ETHUSDT', baseAsset: 'ETH', quoteAsset: 'USDT', status: 'TRADING', isSpotTradingAllowed: true },
  { symbol: 'USDCUSDT', baseAsset: 'USDC', quoteAsset: 'USDT', status: 'TRADING', isSpotTradingAllowed: true },
  { symbol: 'UUSDT', baseAsset: 'U', quoteAsset: 'USDT', status: 'TRADING', isSpotTradingAllowed: true },
  { symbol: 'NVDABUSDT', baseAsset: 'NVDAB', quoteAsset: 'USDT', status: 'TRADING', isSpotTradingAllowed: true },
  { symbol: 'TQQQBUSDT', baseAsset: 'TQQQB', quoteAsset: 'USDT', status: 'TRADING', isSpotTradingAllowed: true },
  { symbol: 'BTCUPUSDT', baseAsset: 'BTCUP', quoteAsset: 'USDT', status: 'TRADING', isSpotTradingAllowed: true },
  { symbol: 'JUPUSDT', baseAsset: 'JUP', quoteAsset: 'USDT', status: 'TRADING', isSpotTradingAllowed: true },
  { symbol: 'BNBUSDT', baseAsset: 'BNB', quoteAsset: 'USDT', status: 'TRADING', isSpotTradingAllowed: true },
  { symbol: 'OLDUSDT', baseAsset: 'OLD', quoteAsset: 'USDT', status: 'BREAK', isSpotTradingAllowed: true },
  { symbol: 'ETHBTC', baseAsset: 'ETH', quoteAsset: 'BTC', status: 'TRADING', isSpotTradingAllowed: true },
  { symbol: 'NOTICKERUSDT', baseAsset: 'NOTICKER', quoteAsset: 'USDT', status: 'TRADING', isSpotTradingAllowed: true },
];
const TICKERS = [
  { symbol: 'BTCUSDT', lastPrice: '100', priceChangePercent: '1.5', quoteVolume: '5000' },
  { symbol: 'ETHUSDT', lastPrice: '10', priceChangePercent: '-2', quoteVolume: '9000' },
  { symbol: 'USDCUSDT', lastPrice: '1', priceChangePercent: '0', quoteVolume: '999999' },
  { symbol: 'UUSDT', lastPrice: '1', priceChangePercent: '0', quoteVolume: '888888' },
  { symbol: 'NVDABUSDT', lastPrice: '200', priceChangePercent: '3', quoteVolume: '777777' },
  { symbol: 'TQQQBUSDT', lastPrice: '50', priceChangePercent: '3', quoteVolume: '666666' },
  { symbol: 'BTCUPUSDT', lastPrice: '5', priceChangePercent: '3', quoteVolume: '555555' },
  { symbol: 'JUPUSDT', lastPrice: '0.5', priceChangePercent: '4', quoteVolume: '7000' },
  { symbol: 'BNBUSDT', lastPrice: '600', priceChangePercent: '0.5', quoteVolume: '1000' },
  { symbol: 'OLDUSDT', lastPrice: '1', priceChangePercent: '0', quoteVolume: '444444' },
];

test('buildUniverse ranks USDT pairs by 24h volume and excludes stable/stock/leveraged', () => {
  const u = universeApi.buildUniverse(EXCHANGE, TICKERS, 50);
  assert.deepEqual(u.rows.map(r => r.symbol), ['ETHUSDT', 'JUPUSDT', 'BTCUSDT', 'BNBUSDT']);
  assert.deepEqual(u.rows.map(r => r.rank), [1, 2, 3, 4]);
  assert.equal(u.total, 4);
  assert.equal(u.excluded.stable, 2);
  assert.equal(u.excluded.stock, 2);
  assert.equal(u.excluded.leveraged, 1);
  assert.equal(u.excluded.no_ticker, 1);
  assert.equal(u.rows[0].volume, 9000);
  assert.equal(u.rows[0].change24h, -2);
});

test('buildUniverse respects the limit after ranking', () => {
  const u = universeApi.buildUniverse(EXCHANGE, TICKERS, 2);
  assert.deepEqual(u.rows.map(r => r.symbol), ['ETHUSDT', 'JUPUSDT']);
  assert.equal(u.total, 4);
});

test('universe handler rejects bad limits without network', async () => {
  let res = mockRes();
  await universeApi({ method: 'GET', query: { limit: '123' } }, res);
  assert.equal(res.statusCode, 400);
  res = mockRes();
  await universeApi({ method: 'POST', query: {} }, res);
  assert.equal(res.statusCode, 405);
});

test('buildUniverse ranks by market cap in mcap mode and excludes coins without mcap', () => {
  const map = universeApi.marketCapMapFromList([
    { symbol: 'BTC', marketCap: 947000000000, mcapRank: 1 },
    { symbol: 'ETH', marketCap: 192000000000, mcapRank: 2 },
    { symbol: 'JUP', marketCap: 500000000, mcapRank: 120 },
    { symbol: 'JUP', marketCap: 1, mcapRank: 999 }, // نماد تکراری: اولی می‌ماند
    // BNB عمداً نیست تا no_mcap شود
  ]);
  const u = universeApi.buildUniverse(EXCHANGE, TICKERS, 50, 'mcap', map);
  assert.deepEqual(u.rows.map(r => r.symbol), ['BTCUSDT', 'ETHUSDT', 'JUPUSDT']);
  assert.deepEqual(u.rows.map(r => r.rank), [1, 2, 120]); // رتبهٔ جهانی ارزش بازار
  assert.equal(u.rows[0].marketCap, 947000000000);
  assert.equal(u.rows[2].marketCap, 500000000);
  assert.equal(u.total, 3);
  assert.equal(u.excluded.no_mcap, 1);
  // رتبهٔ حجمی در حالت ارزش بازار هم هست (ETH پرحجم‌ترین است)
  assert.equal(u.rows.find(r => r.symbol === 'ETHUSDT').volumeRank, 1);
  assert.equal(u.rows.find(r => r.symbol === 'BTCUSDT').volumeRank, 3);
  // حد بعد از رتبه‌بندی ارزش بازار اعمال می‌شود
  const u2 = universeApi.buildUniverse(EXCHANGE, TICKERS, 2, 'mcap', map);
  assert.deepEqual(u2.rows.map(r => r.symbol), ['BTCUSDT', 'ETHUSDT']);
});

test('market cap lookup handles aliases and 1000-prefixes', () => {
  const map = universeApi.marketCapMapFromList([
    { symbol: 'BTT', marketCap: 363927927, mcapRank: 120 },
    { symbol: 'CHEEMS', marketCap: 52905564, mcapRank: 293 },
    { symbol: '1000SATS', marketCap: 100, mcapRank: 593 },
    { symbol: 'SATS', marketCap: 200, mcapRank: 591 },
  ]);
  assert.equal(universeApi.lookupMarketCap('BTTC', map).mcapRank, 120);
  assert.equal(universeApi.lookupMarketCap('1000CHEEMS', map).mcapRank, 293);
  assert.equal(universeApi.lookupMarketCap('1000SATS', map).mcapRank, 593); // خودش اول
  assert.equal(universeApi.lookupMarketCap('NOPE', map), null);
});

test('paprika and coingecko payloads parse into the same mcap list', () => {
  const p = universeApi.paprikaList([{ symbol: 'BTC', rank: 1, quotes: { USD: { market_cap: 10 } } }]);
  assert.deepEqual(p, [{ symbol: 'BTC', marketCap: 10, mcapRank: 1 }]);
  const g = universeApi.coingeckoList([{ symbol: 'btc', market_cap: 10, market_cap_rank: 1 }]);
  assert.deepEqual(g, [{ symbol: 'btc', marketCap: 10, mcapRank: 1 }]);
});

test('universe handler rejects a bad ranking without network', async () => {
  const res = mockRes();
  await universeApi({ method: 'GET', query: { limit: '50', rank: 'banana' } }, res);
  assert.equal(res.statusCode, 400);
});

test('fmtVolume compacts USDT volumes', () => {
  const fmtVolume = ctx.$('fmtVolume');
  assert.equal(fmtVolume(1282613405), '1.28B');
  assert.equal(fmtVolume(676172886), '676.2M');
  assert.equal(fmtVolume(93417220), '93.4M');
  assert.equal(fmtVolume(850123), '850.1K');
  assert.equal(fmtVolume(999), '999');
  assert.equal(fmtVolume(null), '—');
});

test('fmtMarketCap shows dollars and trillions', () => {
  const fmtMarketCap = ctx.$('fmtMarketCap');
  assert.equal(fmtMarketCap(947675856609), '$947.68B');
  assert.equal(fmtMarketCap(1920000000000), '$1.92T');
  assert.equal(fmtMarketCap(52905564), '$52.9M');
  assert.equal(fmtMarketCap(null), '—');
});

test('scanEntries carries rank/volume, reports progress, sorts matched first', async () => {
  const scanEntries = ctx.$('scanEntries');
  const rs = fx.rulesets.rsi_cross_50_and_close_gt_ema20;
  const progress = [];
  const entries = [
    { symbol: 'ETHUSDT', rank: 1, price: 10, change24h: -2, volume: 9000 },
    { symbol: 'BTCUSDT', rank: 3, price: 100, change24h: 1.5, volume: 5000 },
  ];
  const result = await scanEntries(rs, entries, '1D', 'live',
    async () => candles, async () => null,
    { concurrency: 2, onProgress: (done, total) => progress.push([done, total]) });
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].matched, true);
  const btc = result.rows.find(r => r.symbol === 'BTCUSDT');
  assert.equal(btc.rank, 3);
  assert.equal(btc.volume24h, 5000);
  assert.equal(btc.change24h, 1.5);
  assert.equal(btc.live_price, 100); // entry price survives a null live-price fetch
  assert.deepEqual(progress[progress.length - 1], [2, 2]);
  assert.equal(result.stopped, false);
  assert.equal(result.requested, 2);
});

test('scanEntries stop prevents new symbols and flags the result', async () => {
  const scanEntries = ctx.$('scanEntries');
  const rs = fx.rulesets.rsi_cross_50_and_close_gt_ema20;
  let stop = false;
  const entries = ['AUSDT', 'BUSDT', 'CUSDT', 'DUSDT', 'EUSDT'].map((s, i) => ({ symbol: s, rank: i + 1 }));
  const result = await scanEntries(rs, entries, '1D', 'live',
    async () => { stop = true; return candles; }, async () => null,
    { concurrency: 1, shouldStop: () => stop });
  assert.equal(result.stopped, true);
  assert.equal(result.rows.length, 1);
  assert.equal(result.requested, 5);
});

test('screener CSV and HTML carry rank and volume', async () => {
  const scanEntries = ctx.$('scanEntries');
  const result = await scanEntries(fx.rulesets.roc_above_own_ma,
    [{ symbol: 'BTCUSDT', rank: 1, price: 100, change24h: 1.5, volume: 1282613405 }],
    '1D', 'live', async () => candles, async () => null,
    { universe: { limit: 200, total: 533 } });
  const csv = ctx.$('scanCsv')(result);
  assert.ok(csv.includes('BTCUSDT,1,yes'));
  assert.ok(csv.includes('1282613405'));
  const html = ctx.$('scanHtmlReport')(result);
  assert.ok(html.includes('رتبهٔ حجمی'));
  assert.ok(html.includes('1.28B'));
  assert.ok(html.includes('۲۰۰ جفت USDT') || html.includes('200 جفت USDT'));
});

test('mcap scan carries market cap into CSV and HTML', async () => {
  const scanEntries = ctx.$('scanEntries');
  const result = await scanEntries(fx.rulesets.roc_above_own_ma,
    [{ symbol: 'BTCUSDT', rank: 1, volumeRank: 1, mcapRank: 1, marketCap: 947675856609, price: 100, change24h: 1.5, volume: 1282613405 }],
    '1D', 'live', async () => candles, async () => null,
    { universe: { limit: 200, total: 390, ranking: 'mcap', source: 'coinpaprika' } });
  const row = result.rows[0];
  assert.equal(row.marketCap, 947675856609);
  assert.equal(row.mcapRank, 1);
  assert.equal(row.volumeRank, 1);
  const csv = ctx.$('scanCsv')(result);
  assert.ok(csv.includes('market_cap_usd'));
  assert.ok(csv.includes('947675856609'));
  assert.ok(csv.includes(',mcap,'));
  const html = ctx.$('scanHtmlReport')(result);
  assert.ok(html.includes('رتبهٔ ارزش بازار'));
  assert.ok(html.includes('$947.68B'));
  assert.ok(html.includes('برتر ارزش بازار'));
  assert.ok(html.includes('CoinPaprika'));
});

test('universe handler returns a live market-cap ranked USDT universe', async () => {
  const res = mockRes();
  await universeApi({ method: 'GET', query: { limit: '50', rank: 'mcap' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.ranking, 'mcap');
  assert.ok(['coinpaprika', 'coingecko'].includes(res.body.data.source));
  assert.equal(res.body.data.rows.length, 50);
  assert.equal(res.body.data.rows[0].symbol, 'BTCUSDT');
  assert.equal(res.body.data.rows[0].rank, 1);
  assert.ok(res.body.data.rows[0].marketCap > res.body.data.rows[1].marketCap);
  assert.ok(res.body.data.rows.every(r => r.marketCap > 0));
  assert.ok(res.body.data.rows.every(r => Number.isFinite(r.volumeRank)));
  const bases = res.body.data.rows.map(r => r.base);
  assert.ok(!bases.includes('USDC') && !bases.includes('NVDAB') && !bases.includes('U'));
});

test('universe handler returns a live ranked USDT universe', async () => {
  const res = mockRes();
  await universeApi({ method: 'GET', query: { limit: '50' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.rows.length, 50);
  assert.ok(res.body.data.total > 300);
  assert.equal(res.body.data.rows[0].rank, 1);
  assert.ok(res.body.data.rows[0].volume >= res.body.data.rows[1].volume);
  const bases = res.body.data.rows.map(r => r.base);
  assert.ok(!bases.includes('USDC') && !bases.includes('NVDAB') && !bases.includes('U'));
});
