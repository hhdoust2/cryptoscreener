// js/chart.js — نمودار کندلی سبک روی canvas (بدون کتابخانهٔ خارجی) + لایه‌های EMA/بولینگر/دونچین

function drawCandleChart(canvas, candles, overlays) {
  // overlays: [{series, color, width, dash}] سری هم‌تراز با کندل‌ها
  if (!canvas || !candles || !candles.length) return;
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  const cssW = canvas.clientWidth || 720;
  const cssH = canvas.clientHeight || 320;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const view = candles.slice(-160);
  const offset = candles.length - view.length;
  const padR = 64, padL = 8, padT = 10, padB = 22;
  const plotW = cssW - padR - padL;
  const plotH = cssH - padT - padB;

  let min = Infinity, max = -Infinity;
  view.forEach(c => { if (c.l < min) min = c.l; if (c.h > max) max = c.h; });
  (overlays || []).forEach(o => {
    for (let i = offset; i < candles.length; i++) {
      const v = o.series[i];
      if (v !== null && v !== undefined && Number.isFinite(v)) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
  });
  if (!(max > min)) { max = min + 1; }
  const spanPad = (max - min) * 0.06;
  min -= spanPad; max += spanPad;

  const x = i => padL + (i + 0.5) * (plotW / view.length);
  const y = v => padT + (max - v) / (max - min) * plotH;
  const bw = Math.max(1, (plotW / view.length) * 0.62);

  // شبکه + برچسب محور قیمت
  ctx.strokeStyle = 'rgba(120,140,170,0.18)';
  ctx.fillStyle = '#7c8aa5';
  ctx.font = '11px Tahoma, Arial, sans-serif';
  ctx.textAlign = 'left';
  for (let g = 0; g <= 4; g++) {
    const v = min + (max - min) * g / 4;
    const yy = y(v);
    ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + plotW, yy); ctx.stroke();
    ctx.fillText(fmtPrice(v), padL + plotW + 6, yy + 4);
  }

  // کندل‌ها
  view.forEach((c, i) => {
    const up = c.c >= c.o;
    ctx.strokeStyle = up ? '#16a34a' : '#dc2626';
    ctx.fillStyle = up ? '#16a34a' : '#dc2626';
    ctx.beginPath(); ctx.moveTo(x(i), y(c.h)); ctx.lineTo(x(i), y(c.l)); ctx.stroke();
    const y1 = y(Math.max(c.o, c.c)), y2 = y(Math.min(c.o, c.c));
    ctx.fillRect(x(i) - bw / 2, y1, bw, Math.max(1, y2 - y1));
  });

  // لایه‌های اندیکاتور
  (overlays || []).forEach(o => {
    ctx.strokeStyle = o.color;
    ctx.lineWidth = o.width || 1.4;
    ctx.setLineDash(o.dash || []);
    ctx.beginPath();
    let started = false;
    for (let i = offset; i < candles.length; i++) {
      const v = o.series[i];
      if (v === null || v === undefined || !Number.isFinite(v)) { started = false; continue; }
      const xx = x(i - offset), yy = y(v);
      if (!started) { ctx.moveTo(xx, yy); started = true; } else ctx.lineTo(xx, yy);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
  });

  // برچسب قیمت آخر
  const last = view[view.length - 1];
  if (last) {
    const yy = y(last.c);
    ctx.fillStyle = last.c >= last.o ? '#16a34a' : '#dc2626';
    ctx.fillRect(padL + plotW + 2, yy - 9, padR - 4, 18);
    ctx.fillStyle = '#fff';
    ctx.fillText(fmtPrice(last.c), padL + plotW + 6, yy + 4);
  }
  return { min, max, shown: view.length };
}
