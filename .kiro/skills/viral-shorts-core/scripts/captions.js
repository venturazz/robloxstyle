// captions.js: HTML caption and title overlays driven by time t.
// words.json format: [{ "w": "Hello", "s": 0.12, "e": 0.40 }, ...] (from transcribe_words.py)

const STYLE_ID = 'shorts-caption-style';
function injectStyle(font) {
  if (document.getElementById(STYLE_ID)) return;
  const css = `
  .sc-layer{position:absolute;inset:0;pointer-events:none;font-family:${font};}
  .sc-cap{position:absolute;left:160px;right:160px;text-align:center;font-size:96px;line-height:1.05;
    color:#fff;text-transform:uppercase;letter-spacing:1px;
    -webkit-text-stroke:14px #000;paint-order:stroke fill;transform-origin:50% 50%;}
  .sc-cap .on{color:var(--hl,#FFE600);}
  .sc-title{position:absolute;left:80px;right:160px;text-align:center;font-size:110px;line-height:1.0;color:#fff;
    -webkit-text-stroke:16px #000;paint-order:stroke fill;transform-origin:50% 50%;}
  .sc-title.hook{background:#fff;color:#000;-webkit-text-stroke:0;border-radius:24px;padding:18px 28px;font-size:84px;
    left:120px;right:200px;box-shadow:0 10px 0 rgba(0,0,0,.35);}
  .sc-title.number{color:#3CFF5A;font-size:150px;}
  .sc-title.danger{color:#FF3B3B;}
  `;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = css;
  document.head.appendChild(el);
}

function chunkWords(words, { maxWords = 3, maxChars = 16, gap = 0.35 } = {}) {
  const chunks = [];
  let cur = [];
  const flush = () => { if (cur.length) chunks.push(cur); cur = []; };
  words.forEach((w, i) => {
    const prev = words[i - 1];
    const chars = cur.reduce((n, x) => n + x.w.length + 1, 0) + w.w.length;
    if (cur.length && (cur.length >= maxWords || chars > maxChars || (prev && w.s - prev.e > gap))) flush();
    cur.push(w);
    if (/[.!?,;:]$/.test(w.w)) flush();
  });
  flush();
  return chunks.map((ws, i, all) => {
    const next = all[i + 1];
    const end = next && next[0].s - ws[ws.length - 1].e < 0.3 ? next[0].s : ws[ws.length - 1].e + 0.15;
    return { words: ws, s: ws[0].s, e: end };
  });
}

const popScale = (dt) => (dt < 0 ? 0 : dt < 0.06 ? 1 + (dt / 0.06) * 0.15 : dt < 0.12 ? 1.15 - ((dt - 0.06) / 0.06) * 0.15 : 1);
const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Word-by-word captions. Returns update(t).
export function mountCaptions(words, {
  container = document.body, y = 0.6, highlight = '#FFE600', font = "'Luckiest Guy', 'Arial Black', sans-serif", ...chunkOpts
} = {}) {
  injectStyle(font);
  const layer = document.createElement('div');
  layer.className = 'sc-layer';
  const cap = document.createElement('div');
  cap.className = 'sc-cap';
  cap.style.top = `${y * 100}%`;
  cap.style.setProperty('--hl', highlight);
  layer.appendChild(cap);
  container.appendChild(layer);
  const chunks = chunkWords(words, chunkOpts);
  let lastKey = '';
  return function update(t) {
    const c = chunks.find((ch) => t >= ch.s && t < ch.e);
    if (!c) { cap.style.visibility = 'hidden'; lastKey = ''; return; }
    const key = c.words.map((w) => (t >= w.s ? 1 : 0)).join('') + c.s;
    if (key !== lastKey) {
      cap.innerHTML = c.words
        .map((w) => `<span class="${t >= w.s && t < (w.e + 0.05) ? 'on' : ''}">${escapeHtml(w.w)}</span>`)
        .join(' ');
      lastKey = key;
    }
    cap.style.visibility = 'visible';
    cap.style.transform = `translateY(-50%) scale(${popScale(t - c.s)})`;
  };
}

// Timed titles: [{ t: 0, dur: 2.5, text: 'HE HAD 1 ROBUX', style: 'hook', y: 0.18 }]
// styles: 'hook' (white box), 'pop' (default), 'number' (green, large), 'danger' (red)
export function mountTitles(items, { container = document.body, font = "'Luckiest Guy', 'Arial Black', sans-serif" } = {}) {
  injectStyle(font);
  const layer = document.createElement('div');
  layer.className = 'sc-layer';
  container.appendChild(layer);
  const els = items.map((it) => {
    const el = document.createElement('div');
    el.className = `sc-title ${it.style || 'pop'}`;
    el.textContent = it.text;
    el.style.top = `${(it.y ?? 0.2) * 100}%`;
    el.style.visibility = 'hidden';
    layer.appendChild(el);
    return el;
  });
  return function update(t) {
    items.forEach((it, i) => {
      const dt = t - it.t;
      const on = dt >= 0 && dt < (it.dur ?? 2);
      els[i].style.visibility = on ? 'visible' : 'hidden';
      if (on) {
        const s = dt < 0.18 ? 0.4 + (dt / 0.18) * 0.75 : dt < 0.28 ? 1.15 - ((dt - 0.18) / 0.1) * 0.15 : 1;
        const rot = it.style === 'hook' ? -2 : 0;
        els[i].style.transform = `translateY(-50%) scale(${s}) rotate(${rot}deg)`;
      }
    });
  };
}
