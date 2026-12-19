// Serverless: جهان اسکرینر — جفت‌های اسپات USDT بایننس با دو رتبه‌بندی قابل انتخاب:
//   rank=volume : حجم ۲۴ ساعتهٔ بایننس (پیش‌فرض، رفتار v1.1.0)
//   rank=mcap   : ارزش بازار (مثل تریدینگ‌ویو) — منبع CoinPaprika و در خطا CoinGecko
// فقط جفت‌های TRADING با معاملهٔ اسپات مجاز؛ استیبل‌کوین‌ها، سهام توکنی (bStocks)
// و توکن‌های اهرمی حذف می‌شوند تا «۲۰۰ ارز برتر» یعنی ۲۰۰ ارز واقعی.
// در حالت ارزش بازار، رتبهٔ هر ردیف رتبهٔ جهانی ارزش بازار است (۱ = بیت‌کوین)
// و انتخاب، ۵۰/۱۰۰/۲۰۰/۳۰۰ ارز برترِ همین جفت‌های بایننس بر اساس ارزش بازار است؛
// ارز بایننسی که در منبع ارزش بازار پیدا نشود از این رتبه‌بندی کنار می‌رود (no_mcap).
// میزبان‌ها مثل بقیهٔ api: اول data-api.binance.vision (بدون محدودیت منطقه‌ای 451).
const HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com'];
const ALLOWED_LIMITS = [50, 100, 200, 300];
const ALLOWED_RANKINGS = ['volume', 'mcap'];

// نماد بایننس با نماد منبع ارزش بازار فرق دارد (همان ارز، نام دیگر)
const MCAP_ALIASES = { BTTC: 'BTT', BEAMX: 'BEAM', RONIN: 'RON' };

// استیبل‌کوین‌ها و ارزهای فیات توکنی (بر پایهٔ baseAsset)
const STABLE_BASES = new Set([
  'U', 'USDC', 'FDUSD', 'TUSD', 'DAI', 'USDP', 'USD1', 'EUR', 'EURI', 'AEUR',
  'BUSD', 'USDS', 'RLUSD', 'XUSD', 'BFUSD', 'USDE', 'RWUSD', 'PYUSD', 'USDD',
  'GUSD', 'USTC', 'USDX', 'FRAX', 'LUSD', 'SUSD', 'USDJ', 'USDK', 'HUSD',
]);

// سهام و ETFهای توکنی بایننس (bStocks): تیکر بورس + B (مثل NVDAB = انویدیا).
// فهرست از exchangeInfo زندهٔ ۱۹ دسامبر ۲۰۲۶ گرفته شده؛ سهام توکنی تازه‌ای که
// بایننس بعداً اضافه کند تا به‌روزرسانی این فهرست ممکن است در اسکرینر بیاید.
const BSTOCK_BASES = new Set([
  'CRCLB', 'NVDAB', 'SNDKB', 'TSLAB', 'SPCXB', 'AMDB', 'EWYB', 'INTCB', 'MSTRB',
  'LITEB', 'METAB', 'MSFTB', 'PLTRB', 'QQQB', 'CBRSB', 'COINB', 'DRAMB', 'GLWB',
  'GOOGLB', 'NBISB', 'QCOMB', 'SOXLB', 'SPYB', 'WDCB', 'SKHYB', 'AAOIB', 'ARMB',
  'AVGOB', 'BABAB', 'HOODB', 'IBMB', 'MRVLB', 'NOKB', 'TSMB', 'RKLBB', 'AXTIB',
  'CRWVB', 'INTWB', 'KORUB', 'MUUB', 'MVLLB', 'ORCLB', 'QNTB', 'SNXXB', 'TQQQB',
  'AAPLB', 'AMATB', 'AMZNB', 'BEB', 'DELLB', 'FLNCB', 'GSB', 'PYPLB', 'SMHB',
  'SOXSB', 'ASMLB', 'ASTSB', 'BMNRB', 'COHRB', 'CRDOB', 'IRENB', 'NFLXB', 'SMCIB',
  'USARB', 'ALABB', 'GMEB', 'DJTB', 'CRWDB', 'MRNAB', 'SQQQB', 'STXB', 'CRMB',
  'HIMSB', 'BNCB', 'GPROB', 'RDDTB', 'AGPUB', 'AMCB', 'CYPHB', 'ADBEB', 'FWDIB',
  'HPEB', 'PDDB', 'SHAZB', 'WENB', 'ZMB', 'USDEB', 'SECZB', 'LLYB', 'JPMB', 'BBB',
  'MDBB', 'PENGB', 'UVXYB', 'BOTB', 'KSTRB', 'TMFB', 'VSTB', 'BRKBB', 'APPB',
  'BSPB', 'GEVB', 'SKDDB', 'SKUUB', 'EWJB', 'EWTB', 'EWZB', 'EWZSB', 'IWMB',
  'MELIB', 'NUB', 'ANTB', 'ARTYB', 'FRHCB', 'IBITB', 'IGVB', 'SOXXB', 'TTWOB',
  'TENCENTB', 'MINIMAXB', 'ZHIPUB', 'XIAOMIB', 'ZHONGJIB', 'COSTB', 'BYDB',
  'GIGADEVB', 'POPMARTB',
]);

// توکن اهرمی: دارایی اصلی + UP/DOWN/BULL/BEAR (مثل BTCUP). JUP و SYRUP ارز واقعی‌اند و نمی‌خورند.
const LEVERAGED_RE = /^(BTC|ETH|BNB|XRP|ADA|DOT|LINK|TRX|LTC|ATOM|XLM|EOS|XTZ|BCH|SOL|DOGE|MATIC|AVAX|NEAR|FIL|UNI|AAVE|SUSHI|YFI|1INCH|DASH|ZEC|ETC|NEO|QTUM|ONT|VET|ALGO|FTM|RUNE|KSM|CELO|CHZ|ENJ|MANA|SAND|AXS|GALA|APE|GMT|OP|ARB|INJ|SUI|APT|SEI|TIA|PEPE|WIF|BONK|FLOKI)(UP|DOWN|BULL|BEAR)$/;

function exclusionReason(base) {
  if (STABLE_BASES.has(base)) return 'stable';
  if (BSTOCK_BASES.has(base)) return 'stock';
  if (LEVERAGED_RE.test(base)) return 'leveraged';
  return null;
}

// نگاشت نماد → {marketCap, mcapRank} از خروجی خام منبع ارزش بازار (تابع خالص، برای تست)
// ورودی‌ها به ترتیب رتبهٔ جهانی‌اند؛ برای نماد تکراری، اولین (بزرگ‌ترین) نگه داشته می‌شود.
function marketCapMapFromList(list) {
  const map = new Map();
  (list || []).forEach(item => {
    if (!item || !item.symbol) return;
    const symbol = String(item.symbol).toUpperCase();
    const marketCap = Number(item.marketCap);
    if (!Number.isFinite(marketCap) || marketCap <= 0) return;
    if (!map.has(symbol)) {
      map.set(symbol, {
        marketCap,
        mcapRank: Number.isFinite(Number(item.mcapRank)) ? Number(item.mcapRank) : null,
      });
    }
  });
  return map;
}

function paprikaList(raw) {
  return (raw || []).map(c => ({
    symbol: c && c.symbol,
    marketCap: c && c.quotes && c.quotes.USD ? c.quotes.USD.market_cap : null,
    mcapRank: c && c.rank,
  }));
}

function coingeckoList(raw) {
  return (raw || []).map(c => ({
    symbol: c && c.symbol,
    marketCap: c && c.market_cap,
    mcapRank: c && c.market_cap_rank,
  }));
}

// پیدا کردن ارزش بازار یک base بایننس: اول خودش، بعد نام دیگرش، بعد بدون پیشوند 1000/1M
function lookupMarketCap(base, map) {
  if (!map) return null;
  const b = String(base || '').toUpperCase();
  if (map.has(b)) return map.get(b);
  if (MCAP_ALIASES[b] && map.has(MCAP_ALIASES[b])) return map.get(MCAP_ALIASES[b]);
  const stripped = b.replace(/^(1000|1000000|1M)/, '');
  if (stripped !== b && map.has(stripped)) return map.get(stripped);
  return null;
}

// ساخت رتبه‌بندی از خروجی خام exchangeInfo و ticker/24hr (تابع خالص، برای تست)
// ranking='volume' (پیش‌فرض) یا 'mcap'؛ برای mcap نگاشت marketCapMap لازم است.
function buildUniverse(exchangeSymbols, tickers, limit, ranking, marketCapMap) {
  const mode = ranking === 'mcap' ? 'mcap' : 'volume';
  const tickerBySymbol = new Map();
  (tickers || []).forEach(t => { if (t && t.symbol) tickerBySymbol.set(t.symbol, t); });
  const excluded = { stable: 0, stock: 0, leveraged: 0, no_ticker: 0, no_mcap: 0 };
  const rows = [];
  (exchangeSymbols || []).forEach(s => {
    if (!s || s.quoteAsset !== 'USDT' || s.status !== 'TRADING') return;
    if (s.isSpotTradingAllowed === false) return;
    const reason = exclusionReason(s.baseAsset);
    if (reason) { excluded[reason] += 1; return; }
    const t = tickerBySymbol.get(s.symbol);
    if (!t) { excluded.no_ticker += 1; return; }
    const volume = parseFloat(t.quoteVolume);
    const price = parseFloat(t.lastPrice);
    if (!Number.isFinite(volume) || !Number.isFinite(price)) { excluded.no_ticker += 1; return; }
    const mc = lookupMarketCap(s.baseAsset, marketCapMap);
    if (mode === 'mcap' && !mc) { excluded.no_mcap += 1; return; }
    rows.push({
      symbol: s.symbol,
      base: s.baseAsset,
      price,
      change24h: parseFloat(t.priceChangePercent),
      volume,
      marketCap: mc ? mc.marketCap : null,
      mcapRank: mc ? mc.mcapRank : null,
    });
  });
  // رتبهٔ حجمی همیشه حساب می‌شود تا در هر دو حالت در خروجی باشد
  const byVolume = rows.slice().sort((a, b) => (b.volume - a.volume) || String(a.symbol).localeCompare(String(b.symbol)));
  byVolume.forEach((r, i) => { r.volumeRank = i + 1; });
  let ranked;
  if (mode === 'mcap') {
    ranked = rows.slice().sort((a, b) => (b.marketCap - a.marketCap) || String(a.symbol).localeCompare(String(b.symbol)));
    ranked.forEach((r, i) => { r.rank = r.mcapRank !== null && r.mcapRank !== undefined ? r.mcapRank : i + 1; });
  } else {
    ranked = byVolume;
    ranked.forEach(r => { r.rank = r.volumeRank; });
  }
  return { total: ranked.length, excluded, rows: ranked.slice(0, limit) };
}

async function fetchBinance(pathWithQuery) {
  let lastErr = null;
  for (const host of HOSTS) {
    try {
      const response = await fetch(`${host}${pathWithQuery}`, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error(`Binance API error: ${response.status}`);
      return await response.json();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Binance API error: پاسخ نامعتبر');
}

async function fetchJsonUrl(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Market cap API error: ${response.status}`);
  return response.json();
}

// ارزش بازار: اول CoinPaprika (بدون کلید) و در خطا CoinGecko (دو صفحهٔ ۲۵۰تایی).
// خروجی: {map, source} — اگر هر دو منبع خطا بدهند، خطا پرتاب می‌شود (بدون جایگزینی ساکت با حجم).
async function fetchMarketCaps() {
  try {
    const raw = await fetchJsonUrl('https://api.coinpaprika.com/v1/tickers?quotes=USD');
    const map = marketCapMapFromList(paprikaList(raw));
    if (!map.size) throw new Error('Market cap API error: پاسخ نامعتبر');
    return { map, source: 'coinpaprika' };
  } catch (paprikaErr) {
    const pages = await Promise.all([1, 2].map(page => fetchJsonUrl(
      `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=${page}&sparkline=false`,
    )));
    const map = marketCapMapFromList(pages.flatMap(coingeckoList));
    if (!map.size) throw paprikaErr;
    return { map, source: 'coingecko' };
  }
}

async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET');
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'فقط GET مجاز است' });
  }

  const rawLimit = (req.query || {}).limit;
  const limit = rawLimit === undefined || rawLimit === null || rawLimit === '' ? 200 : Number(rawLimit);
  if (!ALLOWED_LIMITS.includes(limit)) {
    return res.status(400).json({ success: false, error: 'تعداد اسکرینر باید یکی از 50، 100، 200 یا 300 باشد' });
  }
  const rawRank = (req.query || {}).rank;
  const ranking = rawRank === undefined || rawRank === null || rawRank === '' ? 'volume' : String(rawRank).toLowerCase();
  if (!ALLOWED_RANKINGS.includes(ranking)) {
    return res.status(400).json({ success: false, error: 'رتبه‌بندی اسکرینر باید volume (حجم) یا mcap (ارزش بازار) باشد' });
  }

  try {
    const [exchangeInfo, tickers, mcaps] = await Promise.all([
      fetchBinance('/api/v3/exchangeInfo'),
      fetchBinance('/api/v3/ticker/24hr'),
      ranking === 'mcap' ? fetchMarketCaps() : Promise.resolve(null),
    ]);
    if (!exchangeInfo || !Array.isArray(exchangeInfo.symbols) || !Array.isArray(tickers)) {
      throw new Error('Binance API error: پاسخ نامعتبر');
    }
    const universe = buildUniverse(exchangeInfo.symbols, tickers, limit, ranking, mcaps ? mcaps.map : null);
    if (ranking === 'mcap' && !universe.rows.length) {
      throw new Error('Market cap API error: برای جفت‌های بایننس ارزش بازاری پیدا نشد');
    }
    res.setHeader('Cache-Control', ranking === 'mcap'
      ? 'public, s-maxage=300, stale-while-revalidate=600'
      : 'public, s-maxage=60, stale-while-revalidate=120');
    res.status(200).json({
      success: true,
      data: {
        limit, total: universe.total, excluded: universe.excluded,
        ranking, source: mcaps ? mcaps.source : 'binance',
        asof: Math.floor(Date.now() / 1000), rows: universe.rows,
      },
    });
  } catch (err) {
    res.status(502).json({ success: false, error: String(err && err.message ? err.message : err) });
  }
}

module.exports = handler;
module.exports.buildUniverse = buildUniverse;
module.exports.exclusionReason = exclusionReason;
module.exports.marketCapMapFromList = marketCapMapFromList;
module.exports.paprikaList = paprikaList;
module.exports.coingeckoList = coingeckoList;
module.exports.lookupMarketCap = lookupMarketCap;
module.exports.ALLOWED_LIMITS = ALLOWED_LIMITS;
module.exports.ALLOWED_RANKINGS = ALLOWED_RANKINGS;
