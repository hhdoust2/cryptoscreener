// Serverless: قیمت زنده و تغییر ۲۴ ساعتهٔ چند ارز از Binance (با اعتبارسنجی ورودی)
// میزبان‌ها به ترتیب امتحان می‌شوند: data-api.binance.vision دادهٔ عمومی بازار است و
// محدودیت منطقه‌ای api.binance.com (خطای 451 روی آی‌پی‌های آمریکا/ورسل) را ندارد.
const SYMBOL_RE = /^[A-Z0-9]{2,20}$/;
const MAX_SYMBOLS = 50;
const HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com'];

async function fetchBinance(pathWithQuery) {
  let lastErr = null;
  for (const host of HOSTS) {
    try {
      const response = await fetch(`${host}${pathWithQuery}`, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error(`Binance API error: ${response.status}`);
      return await response.json();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Binance API error: پاسخ نامعتبر');
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET');
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'فقط GET مجاز است' });
  }

  const raw = String((req.query || {}).symbols == null ? '' : req.query.symbols);
  const symbols = [...new Set(raw.split(',').map(s => s.trim().toUpperCase()).filter(Boolean))];
  if (!symbols.length || symbols.length > MAX_SYMBOLS || symbols.some(s => !SYMBOL_RE.test(s))) {
    return res.status(400).json({ success: false, error: 'لیست نمادها نامعتبر' });
  }

  try {
    const qs = new URLSearchParams({ symbols: JSON.stringify(symbols) });
    const rawData = await fetchBinance(`/api/v3/ticker/24hr?${qs.toString()}`);
    if (!Array.isArray(rawData)) {
      throw new Error('Binance API error: پاسخ نامعتبر');
    }

    const bySymbol = {};
    rawData.forEach(t => {
      bySymbol[t.symbol] = {
        symbol: t.symbol,
        price: parseFloat(t.lastPrice),
        change24h: parseFloat(t.priceChangePercent),
        volume: parseFloat(t.quoteVolume),
      };
    });

    res.setHeader('Cache-Control', 'public, s-maxage=10, stale-while-revalidate=20');
    res.status(200).json({ success: true, data: bySymbol });
  } catch (err) {
    res.status(502).json({ success: false, error: String(err && err.message ? err.message : err) });
  }
};
