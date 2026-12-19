// js/report.js — خروجی CSV و گزارش HTML اسکن

function _csvCell(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function scanCsv(result) {
  const indCols = indicatorColumns(result.rows);
  const lines = [];
  lines.push(['symbol', 'rank', 'matched', 'price', 'live_price', 'change_pct',
    'change24h_pct', 'volume24h_usdt', 'ranking', 'volume_rank', 'mcap_rank', 'market_cap_usd',
    'candle_time_tehran', 'passed', 'total', 'passed_indicators'].concat(indCols)
    .concat(['explanation', 'error', 'profile_name']).map(_csvCell).join(','));
  result.rows.forEach(r => {
    const values = r.values || {};
    const row = [
      r.symbol, r.rank === null || r.rank === undefined ? '' : r.rank,
      r.matched ? 'yes' : 'no', r.price, r.live_price,
      r.change_pct !== null && r.change_pct !== undefined ? Number(r.change_pct).toFixed(4) : '',
      r.change24h !== null && r.change24h !== undefined ? Number(r.change24h).toFixed(4) : '',
      r.volume24h === null || r.volume24h === undefined ? '' : Math.round(Number(r.volume24h)),
      (result.universe && result.universe.ranking) || '',
      r.volumeRank === null || r.volumeRank === undefined ? '' : r.volumeRank,
      r.mcapRank === null || r.mcapRank === undefined ? '' : r.mcapRank,
      r.marketCap === null || r.marketCap === undefined ? '' : Math.round(Number(r.marketCap)),
      r.candle_time ? tehranStr(r.candle_time) : '',
      r.passed, r.total, passedIndicatorLabels(r.marks).join(';'),
    ].concat(indCols.map(c => (values[c] === null || values[c] === undefined ? '' : values[c])))
      .concat([(r.explanations || []).join(' '), r.error || '', result.profile_name || '']);
    lines.push(row.map(_csvCell).join(','));
  });
  return '﻿' + lines.join('\r\n') + '\r\n';
}

function universeFa(result) {
  const u = result && result.universe;
  if (!u) return '';
  const isMcap = u.ranking === 'mcap';
  let s = 'اسکرینر: ' + u.limit + ' جفت USDT برتر '
    + (isMcap ? 'ارزش بازار (رتبهٔ هر ردیف رتبهٔ جهانی ارزش بازار است)' : 'حجمی ۲۴ ساعتهٔ بایننس')
    + (u.total ? ' (از ' + u.total + ' جفت واجد شرایط؛ استیبل‌کوین، سهام توکنی و توکن اهرمی حذف شده‌اند)' : '')
    + (isMcap && u.source ? ' — منبع ارزش بازار: ' + (u.source === 'coingecko' ? 'CoinGecko' : 'CoinPaprika') : '');
  if (result.stopped) s += ' — اسکن با دکمهٔ توقف متوقف شد و نتیجه فقط ارزهای بررسی‌شده تا آن لحظه است';
  return s;
}

function _esc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function scanHtmlReport(result) {
  const tfFa = (TIMEFRAMES[result.timeframe] || {}).labelFa || result.timeframe;
  const modeFa = result.candle_mode === 'live' ? 'لحظه‌ای (کندل جاری)' : 'کندل بسته';
  const rows = result.rows.slice().sort((a, b) => (a.matched === b.matched
    ? String(a.symbol).localeCompare(String(b.symbol)) : a.matched ? -1 : 1));
  const matched = result.matched || [];
  const indCols = indicatorColumns(rows);
  const isScreener = rows.some(r => r.rank !== null && r.rank !== undefined);
  const isMcap = !!(result.universe && result.universe.ranking === 'mcap');
  const rankHead = isMcap ? 'رتبهٔ ارزش بازار' : 'رتبهٔ حجمی';
  const head = (isScreener
    ? (isMcap
      ? [rankHead, 'ارز', 'وضعیت', 'قیمت', 'تغییر ۲۴ساعته', 'ارزش بازار', 'حجم ۲۴ساعته (USDT)', 'شرط برقرار']
      : [rankHead, 'ارز', 'وضعیت', 'قیمت', 'تغییر ۲۴ساعته', 'حجم ۲۴ساعته (USDT)', 'شرط برقرار'])
    : ['ارز', 'وضعیت', 'قیمت', 'قیمت زنده', 'تغییر٪', 'شرط برقرار']).concat(indCols)
    .map(h => '<th>' + _esc(h) + '</th>').join('');
  const body = rows.map(r => {
    const values = r.values || {};
    const cells = isScreener ? [
      '<td dir="ltr">' + _esc(r.rank === null || r.rank === undefined ? '—' : r.rank) + '</td>',
      '<td dir="ltr">' + _esc(r.symbol) + '</td>',
      '<td><span class="badge ' + (r.matched ? 'ok' : 'no') + '">' + (r.matched ? '✓ مطابق' : '✗ نیست') + '</td>',
      '<td dir="ltr">' + _esc(fmtPrice(r.live_price !== null && r.live_price !== undefined ? r.live_price : r.price)) + '</td>',
      '<td dir="ltr">' + _esc(fmtValue(r.change24h, 2)) + '</td>',
      ...(isMcap ? ['<td dir="ltr">' + _esc(fmtMarketCap(r.marketCap)) + '</td>'] : []),
      '<td dir="ltr">' + _esc(fmtVolume(r.volume24h)) + '</td>',
      '<td>' + r.passed + '/' + r.total + '</td>',
    ] : [
      '<td dir="ltr">' + _esc(r.symbol) + '</td>',
      '<td><span class="badge ' + (r.matched ? 'ok' : 'no') + '">' + (r.matched ? '✓ مطابق' : '✗ نیست') + '</td>',
      '<td dir="ltr">' + _esc(fmtPrice(r.price)) + '</td>',
      '<td dir="ltr">' + _esc(fmtPrice(r.live_price)) + '</td>',
      '<td dir="ltr">' + _esc(fmtValue(r.change_pct, 2)) + '</td>',
      '<td>' + r.passed + '/' + r.total + '</td>',
    ];
    cells.push(...indCols.map(c => {
      const mark = (r.marks || {})[c];
      const passed = !!(mark && mark.ok.length && !mark.fail.length);
      return '<td dir="ltr"' + (passed ? ' class="cond-ok"' : '')
        + (mark ? ' title="' + _esc(markTitleFa(mark)) + '"' : '')
        + '>' + _esc(fmtIndicatorValue(c, values[c])) + '</td>';
    }));
    return '<tr class="' + (r.matched ? 'matched' : '') + '">' + cells.join('') + '</tr>';
  }).join('\n');
  const details = rows.map(r => {
    const items = [];
    if (r.rank !== null && r.rank !== undefined) {
      items.push('<li>' + _esc(rankHead) + ': <span dir="ltr">' + _esc(r.rank) + '</span>'
        + (isMcap ? ' — ارزش بازار: <span dir="ltr">' + _esc(fmtMarketCap(r.marketCap)) + '</span>' : '')
        + ' — حجم ۲۴ساعته: <span dir="ltr">' + _esc(fmtVolume(r.volume24h)) + ' USDT</span></li>');
    }
    if (r.candle_time) {
      items.push('<li>مبنای محاسبه: کندل ' + _esc(tehranStr(r.candle_time)) + ' (' + r.n_candles + ' کندل ' + _esc(tfFa) + '، ' + modeFa + ') — قیمت <span dir="ltr">' + _esc(fmtPrice(r.price)) + '</span></li>');
    }
    (r.details || []).forEach((det, i) => {
      items.push('<li>' + (det.ok ? '✓' : '✗') + ' شرط ' + (i + 1) + ' (' + _esc(det.text || '') + '): ' + _esc((r.explanations || [])[i] || '') + '</li>');
    });
    if (r.error) items.push('<li>خطا: ' + _esc(r.error) + '</li>');
    return '<section class="card"><h3 dir="ltr">' + _esc(r.symbol) + '</h3><p>' + _esc(r.summary_fa) + '</p><ul>' + items.join('') + '</ul></section>';
  }).join('\n');
  return '<!DOCTYPE html>\n<html lang="fa" dir="rtl"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<title>اسکن دستی — نتیجهٔ شرط‌ها</title><style>'
    + 'body{font-family:Tahoma,Arial,sans-serif;background:#f4f6fb;color:#17233b;margin:0;padding:16px;line-height:1.9}'
    + '.hero{background:linear-gradient(135deg,#14532d,#166534);color:#fff;border-radius:14px;padding:18px 20px}'
    + '.cards{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0}'
    + '.kpi{background:#fff;border:1px solid #dbe3f0;border-radius:12px;padding:10px 16px;min-width:140px}'
    + '.kpi b{display:block;font-size:22px}.kpi span{color:#5b6b85;font-size:13px}'
    + '.card{background:#fff;border:1px solid #dbe3f0;border-radius:12px;padding:14px 18px;margin:12px 0}'
    + '.tablewrap{overflow:auto;max-height:62vh;background:#fff;border:1px solid #dbe3f0;border-radius:12px;scrollbar-gutter:stable}'
    + 'table{border-collapse:collapse;min-width:720px;width:100%}th,td{border-bottom:1px solid #e6ecf5;padding:8px 10px;text-align:center;white-space:nowrap}'
    + 'th{background:#eef3fb}thead th{position:sticky;top:0;z-index:2;box-shadow:0 1px 0 #dbe3f0}tr.matched{background:#e9f9ee}'
    + 'td.cond-ok{background:#bbf7d0;color:#14532d;font-weight:bold;box-shadow:inset 0 0 0 1px #4ade80}'
    + '.badge{border-radius:999px;padding:2px 10px;font-size:13px}.badge.ok{background:#d9f5e3;color:#14532d}.badge.no{background:#f1f5f9;color:#64748b}'
    + '@media print{body{background:#fff}.card{break-inside:avoid}.tablewrap{max-height:none;overflow:visible}}'
    + '</style></head><body>'
    + '<div class="hero"><h1>اسکن دستی — نتیجهٔ شرط‌ها روی لیست ارزها</h1>'
    + '<p>این گزارش می‌گوید کدام ارزها همین حالا همهٔ شرط‌های انتخابی تو را دارند. اول خلاصه، بعد جدول همهٔ ارزها (مطابق‌ها اول و سبز)، و در پایان دلیل هر ارز شرط‌به‌شرط.</p></div>'
    + '<div class="cards">'
    + '<div class="kpi"><span>ارزهای بررسی‌شده</span><b>' + rows.length + '</b></div>'
    + '<div class="kpi"><span>ارزهای مطابق</span><b>' + matched.length + '</b></div>'
    + '<div class="kpi"><span>زمان اسکن</span><b style="font-size:16px">' + _esc(tehranStr(result.scanned_at)) + '</b></div>'
    + '<div class="kpi"><span>تایم‌فریم / کندل</span><b style="font-size:16px">' + _esc(tfFa) + ' — ' + modeFa + '</b></div>'
    + '</div>'
    + '<section class="card"><h2>خلاصه نتیجه</h2><ul>'
    + (universeFa(result) ? '<li>' + _esc(universeFa(result)) + '</li>' : '')
    + '<li>فهرست مطابق‌ها: ' + _esc(matched.length ? matched.join('، ') : 'هیچ ارزی مطابق نیست') + '</li>'
    + (result.profile_name ? '<li>پروفایل شرط: «' + _esc(result.profile_name) + '»</li>' : '')
    + '<li>شرط‌ها: ' + _esc(result.sentence) + '</li>'
    + '<li>منبع داده: Binance (از پروکسی سایت)</li></ul></section>'
    + '<section class="card"><h2>جدول نتیجهٔ اسکن</h2>'
    + '<p>ستون «وضعیت» نتیجهٔ نهایی است: «✓ مطابق» یعنی همهٔ شرط‌ها برقرارند. ستون «شرط برقرار» نشان می‌دهد از چند شرط، چندتایش برقرار است. بعد از آن هر اندیکاتور ستون خودش را دارد: اسم اندیکاتور بالای ستون است و مقدارش برای هر ارز زیر همان ستون نوشته می‌شود. سلول سبز پررنگ یعنی همهٔ شرط‌های همان اندیکاتور برای آن ارز برقرار است؛ نشانگر را روی سلول نگه دار تا شمارهٔ شرط‌هایش را با ✓/✗ ببینی. ستون‌های BB (باندهای بولینگر) و DONCHIAN (کانال دونچین) همیشه در جدول هستند، حتی اگر پروفایل شرطی روی آن‌ها نداشته باشد؛ بدون شرط رنگ نمی‌گیرند.</p>'
    + '<div class="tablewrap"><table><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div></section>'
    + '<h2>توضیح هر ارز</h2>' + details
    + '<section class="card"><h2>راهنمای خواندن این گزارش</h2><ul>'
    + '<li>«قیمت» بسته‌شدن کندل مبنای محاسبه است و «قیمت زنده» قیمت لحظه‌ای بازار؛ در حالت «لحظه‌ای» مقدارها تا بسته‌شدن کندل می‌توانند عوض شوند.</li>'
    + '<li>«تغییر٪» تغییر قیمت نسبت به کندل قبلی همان تایم‌فریم است.</li>'
    + (isScreener ? (isMcap
      ? '<li>«رتبهٔ ارزش بازار» رتبهٔ جهانی ارز بر اساس ارزش بازار است (۱ یعنی بزرگ‌ترین، بیت‌کوین)؛ انتخاب اسکرینر ارزهای برترِ جفت‌های USDT بایننس بر اساس همین ارزش بازار است. «ارزش بازار» به دلار و «حجم ۲۴ساعته» حجم بایننس به USDT است.</li>'
      : '<li>«رتبهٔ حجمی» رتبهٔ ارز در جفت‌های USDT بایننس بر اساس حجم ۲۴ ساعته است (۱ یعنی پرحجم‌ترین)؛ «حجم ۲۴ساعته» همان حجم به USDT است و «تغییر ۲۴ساعته» تغییر قیمت در ۲۴ ساعت گذشته.</li>') : '')
    + '<li>ستون‌های بعد از «شرط برقرار» مقدار اندیکاتورهاست: اسم اندیکاتور بالای ستون و مقدار هر ارز زیر آن. سلول سبز پررنگ یعنی همهٔ شرط‌های همان اندیکاتور برای آن ارز برقرار است؛ اگر اندیکاتوری در چند شرط باشد و یکی برقرار نباشد، سلولش سبز نمی‌شود و شمارهٔ شرط‌ها روی خود سلول (با نگه‌داشتن نشانگر) دیده می‌شود. علاوه بر اندیکاتورهای شرط‌ها، ستون‌های BB_UPPER/BB_MID/BB_LOWER/BB_WIDTH٪ و DONCHIAN_UPPER/DONCHIAN_BASIS/DONCHIAN_LOWER/DONCHIAN_WIDTH٪ همیشه هستند (دورهٔ ۲۰ و ضریب ۲) و ATR٪(14) آخرین ستون است؛ اگر پروفایل خودش BB یا دونچین با دورهٔ دیگری داشته باشد، آن دوره ستون جدا می‌گیرد و ستون تکراری ساخته نمی‌شود. «—» یعنی برای آن ارز دادهٔ کافی برای آن اندیکاتور نبوده است. جدول داخل قاب خودش اسکرول می‌شود: با نوار عمودی در لیست بالا و پایین برو و با نوار افقی پایینِ قاب ستون‌ها را چپ و راست کن؛ سرستون‌ها بالای قاب ثابت می‌مانند.</li>'
    + '<li>در بخش «توضیح هر ارز»، هر شرط یک ردیف دارد: ✓ یعنی برقرار است و ✗ یعنی برقرار نیست؛ عددهای هر ردیف دلیلش را نشان می‌دهند.</li>'
    + '<li>اسکن فقط مشاهده است: هیچ موقعیتی باز نمی‌کند؛ فعال‌سازی همین شرط‌ها در پیپر همچنان بک‌تست می‌خواهد.</li>'
    + '</ul></section>'
    + '</body></html>';
}
