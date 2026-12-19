// اجرای محلی برای تست: فایل‌های استاتیک + همان هندلرهای api/ (مثل ورسل)
// استفاده: node tools/dev-server.js  سپس http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const klines = require('../api/klines.js');
const tickers = require('../api/tickers.js');
const universe = require('../api/universe.js');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};

function adaptRes(res) {
  return {
    setHeader: (k, v) => res.setHeader(k, v),
    status(code) { res.statusCode = code; return this; },
    json(obj) { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(obj)); return this; },
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const query = Object.fromEntries(url.searchParams.entries());
  if (url.pathname === '/api/klines') return klines({ method: req.method, query }, adaptRes(res));
  if (url.pathname === '/api/tickers') return tickers({ method: req.method, query }, adaptRes(res));
  if (url.pathname === '/api/universe') return universe({ method: req.method, query }, adaptRes(res));
  const rel = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\//, '');
  const file = path.join(root, rel);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.statusCode = 404; return res.end('not found');
  }
  res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

const port = process.env.PORT || 3000;
server.listen(port, () => console.log('dev server: http://localhost:' + port));
