// captions.js: HTML caption, title and HUD-counter overlays driven by time t.
// words.json format: [{ "w": "Hello", "s": 0.12, "e": 0.40 }, ...] (from transcribe_words.py --script)
//
// Presets (font families are loaded by the episode template):
//   story  (default) Luckiest Guy 88 px, 1-3 words, yellow active word        Roblox-style stories
//   bold   Montserrat 900 80 px, 2-3 words, yellow active word                 general narration
//   bounce Bangers 96 px, 1-2 words, colour per chunk, big elastic pop          high-energy memes
//   clean  Inter 700 60 px, 3-5 words, soft fade                               calm or explainer
//   pixel  Pixelify Sans 700 84 px, hard drop shadow, stepped motion            Minecraft-style
// Chunking never crosses punctuation or a pause > 0.35 s, never ends on a glue word ("the", "to", "of"...),
// and keeps capitalized name pairs together. Pop is 0.85 -> 1.06 -> 1.0 over 5 frames.
// In render mode, captions that leave the universal safe zone (top 210, bottom 450, left 60, right 150 px at
// 1080x1920) log a [caption] warning that render.mjs prints. Preset values and safe-zone numbers are adapted
// from MIT-licensed community skills (AgriciDaniel/claude-shorts, fahniazz/claude-shorts-skills).

export const SAFE_ZONE = {
  universal: { top: 210, bottom: 450, left: 60, right: 150 },
  shorts: { top: 150, bottom: 350, left: 60, right: 150 },
  tiktok: { top: 150, bottom: 320, left: 60, right: 120 },
  reels: { top: 210, bottom: 340, left: 40, right: 100 },
};

export const PRESETS = {
  story: { font: "'Luckiest Guy', 'Arial Black', sans-serif", size: 88, maxWords: 3, maxChars: 16, stroke: 14, hl: '#FFE600', upper: true },
  bold: { font: "'Montserrat', 'Arial Black', sans-serif", weight: 900, size: 80, maxWords: 3, maxChars: 18, stroke: 12, hl: '#FFE600', upper: true },
  bounce: { font: "'Bangers', 'Impact', sans-serif", size: 96, maxWords: 2, maxChars: 12, stroke: 12, cycle: ['#00E5FF', '#FF3DF2', '#B6FF3B', '#FFE600', '#FF9100', '#FF5C8A'], pop: 'elastic', upper: true },
  clean: { font: "'Inter', Arial, sans-serif", weight: 700, size: 60, maxWords: 5, maxChars: 28, stroke: 0, shadow: '0 4px 14px rgba(0,0,0,.65)', hl: '#FFFFFF', fade: true },
  pixel: { font: "'Pixelify Sans', monospace", weight: 700, size: 84, maxWords: 3, maxChars: 16, stroke: 0, shadow: '8px 8px 0 #000', hl: '#FFE04A', upper: true, stepped: true },
};

const GLUE = new Set(['a', 'an', 'the', 'to', 'of', 'and', 'or', 'but', 'in', 'on', 'at', 'for', 'with', 'my', 'your', 'his', 'her', 'their', 'our', 'is', 'was', 'be', 'so', 'if', 'that', 'this', 'he', 'she', 'it', 'they', 'we', 'i', "i'm", 'from', 'into', 'by', 'as']);
const bare = (w) => w.toLowerCase().replace(/[^a-z']/g, '');
const isName = (w) => /^[A-Z][a-z]/.test(w);

let styleInjected = false;
function injectStyle() {
  if (styleInjected) return;
  styleInjected = true;
  const el = document.createElement('style');
  el.textContent = `
  .sc-layer{position:absolute;inset:0;pointer-events:none;}
  .sc-cap{position:absolute;left:60px;right:150px;text-align:center;line-height:1.04;color:#fff;transform-origin:50% 50%;paint-order:stroke fill;}
  .sc-title{position:absolute;left:80px;right:160px;text-align:center;line-height:1.0;color:#fff;transform-origin:50% 50%;
    font-family:'Luckiest Guy','Arial Black',sans-serif;font-size:110px;-webkit-text-stroke:16px #000;paint-order:stroke fill;}
  .sc-title.hook{background:#fff;color:#000;-webkit-text-stroke:0;border-radius:24px;padding:18px 28px;font-size:84px;left:120px;right:200px;box-shadow:0 10px 0 rgba(0,0,0,.35);}
  .sc-title.number{color:#3CFF5A;font-size:160px;}
  .sc-title.danger{color:#FF3B3B;}
  .sc-title.day{background:#FFE600;color:#111;-webkit-text-stroke:0;border:8px solid #111;border-radius:18px;padding:10px 26px;font-size:96px;left:260px;right:300px;}
  .sc-title.pixel{font-family:'Pixelify Sans',monospace;font-weight:700;-webkit-text-stroke:0;text-shadow:9px 9px 0 #000;font-size:130px;}
  .sc-title.pixel .ch{display:inline-block;}
  .sc-hud{position:absolute;left:70px;padding:14px 26px;border-radius:20px;background:rgba(10,10,20,.78);color:#fff;
    font-family:'Luckiest Guy','Arial Black',sans-serif;font-size:58px;border:5px solid #fff;transform-origin:0 50%;}
  .sc-hud b{color:#3CFF5A;font-weight:400;margin-left:14px;}
  `;
  document.head.appendChild(el);
}

export function chunkWords(words, { maxWords = 3, maxChars = 16, gap = 0.35 } = {}) {
  const chunks = [];
  let cur = [];
  const flush = () => { if (cur.length) chunks.push(cur); cur = []; };
  words.forEach((w, i) => {
    const prev = words[i - 1];
    const chars = cur.reduce((n, x) => n + x.w.length + 1, 0) + w.w.length;
    const keepName = prev && isName(prev.w) && isName(w.w) && cur.length;
    if (cur.length && !keepName && (cur.length >= maxWords || chars > maxChars || (prev && w.s - prev.e > gap))) {
      // Never end a chunk on a glue word: move it to the next chunk.
      const last = cur[cur.length - 1];
      if (cur.length > 1 && GLUE.has(bare(last.w)) && !/[.!?,;:]$/.test(last.w)) { cur.pop(); flush(); cur.push(last); }
      else flush();
    }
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

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FRAME = 1 / 30;
function popScale(dt, kind) {
  if (dt < 0) return 0;
  if (kind === 'elastic') {
    if (dt < 3 * FRAME) return 0.7 + (dt / (3 * FRAME)) * 0.5;
    if (dt < 7 * FRAME) return 1.2 - ((dt - 3 * FRAME) / (4 * FRAME)) * 0.2;
    return 1;
  }
  if (dt < 2.5 * FRAME) return 0.85 + (dt / (2.5 * FRAME)) * 0.21;
  if (dt < 5 * FRAME) return 1.06 - ((dt - 2.5 * FRAME) / (2.5 * FRAME)) * 0.06;
  return 1;
}
const isRender = () => new URLSearchParams(location.search).has('render');

function checkSafe(el, container, zone, label, t) {
  if (!isRender()) return;
  const c = container.getBoundingClientRect(), r = el.getBoundingClientRect();
  const top = r.top - c.top, bottom = c.bottom - r.bottom, left = r.left - c.left, right = c.right - r.right;
  if (top < zone.top || bottom < zone.bottom || left < zone.left || right < zone.right) {
    console.warn(`[caption] "${label}" at t=${t.toFixed(2)}s leaves the safe zone (top ${top | 0}, bottom ${bottom | 0}, left ${left | 0}, right ${right | 0} px)`);
  }
}

// Word-by-word captions. Returns update(t).
export function mountCaptions(words, { container = document.body, preset = 'story', y = 0.68, safe = 'universal', ...over } = {}) {
  injectStyle();
  const P = { ...PRESETS[preset] || PRESETS.story, ...over };
  const layer = document.createElement('div');
  layer.className = 'sc-layer';
  const cap = document.createElement('div');
  cap.className = 'sc-cap';
  Object.assign(cap.style, {
    top: `${y * 100}%`, fontFamily: P.font, fontWeight: P.weight || 400, fontSize: `${P.size}px`,
    textTransform: P.upper ? 'uppercase' : 'none', webkitTextStroke: P.stroke ? `${P.stroke}px #000` : '0', textShadow: P.shadow || 'none',
  });
  layer.appendChild(cap);
  container.appendChild(layer);
  const chunks = chunkWords(words, { maxWords: P.maxWords, maxChars: P.maxChars });
  const zone = SAFE_ZONE[safe] || SAFE_ZONE.universal;
  let lastKey = '';
  return function update(t) {
    const ci = chunks.findIndex((ch) => t >= ch.s && t < ch.e);
    if (ci < 0) { cap.style.visibility = 'hidden'; lastKey = ''; return; }
    const c = chunks[ci];
    const key = `${c.s}:${c.words.map((w) => (t >= w.s && t < w.e + 0.05 ? 1 : 0)).join('')}`;
    const base = P.cycle ? P.cycle[ci % P.cycle.length] : '#fff';
    if (key !== lastKey) {
      cap.innerHTML = c.words.map((w) => {
        const on = t >= w.s && t < w.e + 0.05;
        return `<span style="color:${on && !P.cycle ? P.hl : base}">${escapeHtml(w.w)}</span>`;
      }).join(' ');
      if (!lastKey.startsWith(`${c.s}:`)) checkSafe(cap, container, zone, c.words.map((w) => w.w).join(' '), t);
      lastKey = key;
    }
    cap.style.visibility = 'visible';
    const dt = t - c.s;
    let s = popScale(dt, P.pop);
    if (P.stepped) s = Math.round(s / 0.02) * 0.02;
    cap.style.opacity = P.fade ? String(Math.min(1, dt / 0.2)) : '1';
    cap.style.transform = `translateY(-50%) scale(${P.fade ? 1 : s})`;
  };
}

// Timed titles: [{ t: 0, dur: 2.5, text: 'ONLY 1 COIN LEFT', style: 'hook', y: 0.2 }]
// styles: 'hook' (white box), 'pop' (default), 'number' (green, large), 'danger' (red),
//         'day' (yellow card tilted -6 deg, enters in 0.22 s), 'pixel' (letters drop 30 ms apart, payoff slam)
export function mountTitles(items, { container = document.body } = {}) {
  injectStyle();
  const layer = document.createElement('div');
  layer.className = 'sc-layer';
  container.appendChild(layer);
  const els = items.map((it) => {
    const el = document.createElement('div');
    el.className = `sc-title ${it.style || 'pop'}`;
    if (it.style === 'pixel') el.innerHTML = [...it.text].map((ch) => `<span class="ch">${ch === ' ' ? '&nbsp;' : escapeHtml(ch)}</span>`).join('');
    else el.textContent = it.text;
    el.style.top = `${(it.y ?? 0.2) * 100}%`;
    el.style.visibility = 'hidden';
    layer.appendChild(el);
    return el;
  });
  return function update(t) {
    items.forEach((it, i) => {
      const dt = t - it.t, el = els[i];
      const on = dt >= 0 && dt < (it.dur ?? 2);
      el.style.visibility = on ? 'visible' : 'hidden';
      if (!on) return;
      if (it.style === 'day') {
        const k = Math.min(1, dt / 0.22), s = k < 1 ? 0.3 + 0.85 * k : 1.15 - Math.min(1, (dt - 0.22) / 0.1) * 0.15;
        el.style.transform = `translateY(-50%) rotate(-6deg) scale(${s})`;
      } else if (it.style === 'pixel') {
        [...el.children].forEach((ch, j) => {
          const d = dt - j * 0.03;
          const k = Math.max(0, Math.min(1, d / 0.12));
          ch.style.opacity = d < 0 ? '0' : '1';
          ch.style.transform = `translateY(${Math.round(((1 - k) * -60) / 6) * 6}px)`;
        });
        el.style.transform = 'translateY(-50%)';
      } else {
        const s = dt < 0.18 ? 0.4 + (dt / 0.18) * 0.75 : dt < 0.28 ? 1.15 - ((dt - 0.18) / 0.1) * 0.15 : 1;
        el.style.transform = `translateY(-50%) scale(${s}) rotate(${it.style === 'hook' ? -2 : 0}deg)`;
      }
    });
  };
}

// HUD counter that keeps the premise visible in every frame: { label: 'COINS', keys: [[0, 1], [14.2, 1000000]],
// y: 0.13, roll: 0.6 } -> the value counts up over `roll` seconds and pops on each change. Add a "ding" SFX cue
// at every key time.
export function mountCounter({ label, keys, y = 0.13, roll = 0.6, format = (v) => Math.round(v).toLocaleString('en-US'), container = document.body }) {
  injectStyle();
  const el = document.createElement('div');
  el.className = 'sc-hud';
  el.style.top = `${y * 100}%`;
  container.appendChild(el);
  const ks = [...keys].sort((a, b) => a[0] - b[0]);
  return function update(t) {
    let i = 0;
    while (i + 1 < ks.length && t >= ks[i + 1][0]) i++;
    const [t0, v1] = ks[i];
    const v0 = i > 0 ? ks[i - 1][1] : v1;
    const k = i > 0 ? Math.min(1, (t - t0) / roll) : 1;
    const v = v0 + (v1 - v0) * (1 - Math.pow(1 - k, 3));
    el.innerHTML = `${escapeHtml(label)}<b>${escapeHtml(format(v))}</b>`;
    el.style.transform = `scale(${i > 0 ? popScale(t - t0, 'elastic') || 1 : 1})`;
  };
}

// Game-style chat toasts ("[SYSTEM] Noob_01 found a golden door!"): [{ t, dur: 2.5, text, color: '#FFD54A' }]
// Stacked top-left under the HUD counter; newest at the bottom. Keeps the game present in every scene.
export function mountToasts(items, { container = document.body, y = 0.2, max = 4 } = {}) {
  injectStyle();
  const layer = document.createElement('div');
  Object.assign(layer.style, { position: 'absolute', left: '70px', top: `${y * 100}%`, width: '640px', pointerEvents: 'none' });
  container.appendChild(layer);
  const els = items.map((it) => {
    const el = document.createElement('div');
    Object.assign(el.style, {
      font: "44px 'Luckiest Guy','Arial Black',sans-serif", color: it.color || '#FFD54A', background: 'rgba(0,0,0,.55)',
      padding: '8px 16px', borderRadius: '12px', marginBottom: '10px', display: 'none', transformOrigin: '0 50%',
    });
    el.textContent = it.text;
    layer.appendChild(el);
    return el;
  });
  return function update(t) {
    const live = items.map((it, i) => [it, i]).filter(([it]) => t >= it.t && t < it.t + (it.dur ?? 2.5)).slice(-max);
    els.forEach((el) => { el.style.display = 'none'; });
    for (const [it, i] of live) {
      const dt = t - it.t;
      els[i].style.display = 'block';
      els[i].style.transform = `translateX(${dt < 0.15 ? (1 - dt / 0.15) * -40 : 0}px)`;
      els[i].style.opacity = String(Math.min(1, dt / 0.1, ((it.dur ?? 2.5) - dt) / 0.25));
    }
  };
}
