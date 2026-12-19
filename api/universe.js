// Serverless: جهان اسکرینر — جفت‌های اسپات USDT بایننس رتبه‌بندی‌شده با حجم ۲۴ ساعته
// فقط جفت‌های TRADING با معاملهٔ اسپات مجاز؛ استیبل‌کوین‌ها، سهام توکنی (bStocks)
// و توکن‌های اهرمی حذف می‌شوند تا «۲۰۰ ارز برتر» یعنی ۲۰۰ ارز واقعی.
// میزبان‌ها مثل بقیهٔ api: اول data-api.binance.vision (بدون محدودیت منطقه‌ای 451).
const HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com'];
const ALLOWED_LIMITS = [50, 100, 200, 300];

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

// ساخت رتبه‌بندی از خروجی خام exchangeInfo و ticker/24hr (تابع خالص، برای تست)
function buildUniverse(exchangeSymbols, tickers, limit) {
  const tickerBySymbol = new Map();
  (tickers || []).forEach(t => { if (t && t.symbol) tickerBySymbol.set(t.symbol, t); });
  const excluded = { stable: 0, stock: 0, leveraged: 0, no_ticker: 0 };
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
    rows.push({
      symbol: s.symbol,
      base: s.baseAsset,
      price,
      change24h: parseFloat(t.priceChangePercent),
      volume,
    });
  });
  rows.sort((a, b) => (b.volume - a.volume) || String(a.symbol).localeCompare(String(b.symbol)));
  const ranked = rows.map((r, i) => ({ rank: i + 1, ...r }));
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

  try {
    const [exchangeInfo, tickers] = await Promise.all([
      fetchBinance('/api/v3/exchangeInfo'),
      fetchBinance('/api/v3/ticker/24hr'),
    ]);
    if (!exchangeInfo || !Array.isArray(exchangeInfo.symbols) || !Array.isArray(tickers)) {
      throw new Error('Binance API error: پاسخ نامعتبر');
    }
    const universe = buildUniverse(exchangeInfo.symbols, tickers, limit);
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
    res.status(200).json({
      success: true,
      data: { limit, total: universe.total, excluded: universe.excluded, asof: Math.floor(Date.now() / 1000), rows: universe.rows },
    });
  } catch (err) {
    res.status(502).json({ success: false, error: String(err && err.message ? err.message : err) });
  }
}

module.exports = handler;
module.exports.buildUniverse = buildUniverse;
module.exports.exclusionReason = exclusionReason;
module.exports.ALLOWED_LIMITS = ALLOWED_LIMITS;
