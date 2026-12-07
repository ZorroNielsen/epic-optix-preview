// Epic Optix — scroll choreography, UI bits, and the 3D lens hookup.

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Always start at the top on load/reload (no restored scroll, no jump to a #hash)
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (location.hash) history.replaceState(null, '', location.pathname + location.search);
const toTop = () => window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
toTop();
window.addEventListener('load', toTop);
window.addEventListener('pageshow', (e) => { if (e.persisted) toTop(); });

/* ---------- lens poses ----------
   x, y: position as a fraction of half the viewport (-1..1)
   s: scale, rx/ry: rotation (rad), scan: 0 solid .. 1 point cloud, vis: 0 hidden .. 1 shown */
const POSES = {
  'hero':           { x: 0.06,  y: 0.16,  s: 0.7,     rx: 0.14,  ry: -0.62, scan: 0,    vis: 1 },
  'intro':          { x: 0.48,  y: 0.08,  s: 0.62, rx: 0.06,  ry: -1.42, scan: 0,    vis: 1 },
  'optics-head':    { x: 0.48,  y: 0.42,  s: 0.5,  rx: 0.2,   ry: -0.8,  scan: 0.5 , vis: 1 },
  'spec-fov':       { x: 0,     y: -0.06, s: 0.42, rx: -1.3,  ry: 0,     scan: 0,    vis: 1 },
  'spec-area':      { x: 0,     y: -0.06, s: 0.42, rx: -1.3,  ry: 0,     scan: 0.55, vis: 1 },
  'spec-weight':    { x: 0,     y: -0.06, s: 0.42, rx: -1.15, ry: 0,     scan: 0,    vis: 1 },
  'cap-head':       { x: 0.36,  y: -0.2,  s: 0.6,  rx: 0.1,   ry: -0.9,  scan: 0,    vis: 1 },
  'cap-clarity':    { x: 0,     y: -0.04, s: 0.62, rx: 0.1,   ry: -0.22, scan: 0,    vis: 1 },
  'cap-light':      { x: 0,     y: -0.04, s: 0.62, rx: 0.12,  ry: -0.85, scan: 1,    vis: 1 },
  'cap-durability': { x: 0,     y: -0.04, s: 0.6,  rx: 0.02,  ry: -1.57, scan: 0,    vis: 1 },
  'cap-compat':     { x: 0,     y: -0.04, s: 0.62, rx: 0.16,  ry: -2.6,  scan: 0,    vis: 1 },
  'hidden':         { x: 0,     y: -0.3,  s: 0.6,  rx: 0.1,   ry: -1.2,  scan: 1,    vis: 0 },
  'about':          { x: 0.62,  y: -0.06,  s: 0.6 , rx: 0.12,  ry: -0.75, scan: 0.4,  vis: 1 },
  'outro':          { x: 0,     y: 0.08,  s: 1.05, rx: 0.12,  ry: -0.45, scan: 0,    vis: 1 },
  'foot':           { x: 0,     y: 0.08,  s: 1.05, rx: 0.12,  ry: -0.45, scan: 0,    vis: 1 },
  // sub pages
  'page-optics':    { x: 0.5,   y: 0.12,  s: 0.68, rx: 0.16,  ry: -0.7,  scan: 0.45, vis: 1 },
  'page-eng':       { x: 0.64,  y: -0.28, s: 0.55, rx: 0.12,  ry: -0.75, scan: 0.4,  vis: 1 },
};
const KEYS = Object.keys(POSES.hero);

// Phones get their own, calmer setup: the lens sits inside a panel on the page
// (no fixed layer chasing the scroll), see "phone lens" below.
const narrowQuery = window.matchMedia('(max-width: 900px)');
const PHONE = narrowQuery.matches;
// crossing the breakpoint swaps the whole setup, so start clean
narrowQuery.addEventListener?.('change', () => location.reload());
function poseFor(name) {
  return { ...POSES[name] };
}

/* ---------- small UI ---------- */
const root = document.documentElement;

// Menu
const menuBtn = document.querySelector('.bar__menu');
function setMenu(open) {
  if (!menuBtn) return;
  root.classList.toggle('menu-open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.textContent = open ? 'Close' : 'Menu';
}
menuBtn?.addEventListener('click', () => setMenu(!root.classList.contains('menu-open')));
document.querySelectorAll('.menu a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

// Reveal on scroll — replays every time an element re-enters
const io = new IntersectionObserver((entries) => {
  for (const e of entries) e.target.classList.toggle('in', e.isIntersecting);
}, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });
if (PHONE) document.querySelectorAll('.cap__info > div, .specs__row, .intro__meta, .outro__cta').forEach((el) => el.classList.add('reveal'));
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

// Word-by-word statements (scroll-linked, so they replay naturally)
const statements = [...document.querySelectorAll('[data-words]')].map((el) => {
  const words = [];
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach((t) => {
          if (!t) return;
          if (/^\s+$/.test(t)) { frag.append(t); return; }
          const s = document.createElement('span');
          s.className = 'w';
          s.textContent = t;
          words.push(s);
          frag.append(s);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === 1) walk(child);
    }
  };
  walk(el);
  return { el, words };
});

// Lite YouTube embed
document.querySelectorAll('[data-yt]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.yt;
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
    f.title = btn.getAttribute('aria-label') || 'Video';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    btn.append(f);
    btn.querySelector('.film__play')?.remove();
  }, { once: true });
});

// Contact form (not wired to a backend yet)
const form = document.getElementById('contact-form');
form?.addEventListener('submit', (e) => {
  e.preventDefault();
  const note = document.getElementById('form-note');
  if (!form.checkValidity()) { note.textContent = 'Please add your name and a valid email.'; return; }
  note.textContent = 'Preview only — this form is not connected yet.';
});

/* ---------- scroll → pose anchors ---------- */
let holds = [];       // [{a, b, pose}] scrollY ranges where a pose is held
let stickies = [];    // [{el, top, len, n, items}]

function measure() {
  const vh = window.innerHeight;
  const sy = window.scrollY;
  holds = [];
  stickies = [];
  document.querySelectorAll('[data-pose]').forEach((el) => {
    const r = el.getBoundingClientRect();
    const top = r.top + sy;
    const center = top + r.height / 2 - vh / 2 + Number(el.dataset.poseOffset || 0) * vh;
    const half = Math.min(r.height, vh) * 0.18;
    holds.push({ a: center - half, b: center + half, pose: poseFor(el.dataset.pose) });
  });
  document.querySelectorAll('.sticky').forEach((el) => {
    const r = el.getBoundingClientRect();
    const top = r.top + sy;
    const n = Number(el.dataset.steps);
    const len = (r.height - vh) / n;
    const names = el.dataset.poses.split(',');
    names.forEach((name, i) => {
      const start = top + i * len;
      holds.push({ a: start + len * 0.22, b: start + len * 0.78, pose: poseFor(name) });
    });
    stickies.push({ el, top, len, n, items: el.querySelectorAll('[data-i]') });
  });
  holds.sort((p, q) => p.a - q.a);
}

const smooth = (t) => t * t * (3 - 2 * t);
const target = { ...POSES.hero };

function poseAt(y, list = holds) {
  if (!list.length) return poseFor('hero');
  if (y <= list[0].b) return list[0].pose;
  for (let i = 0; i < list.length - 1; i++) {
    const h = list[i], nx = list[i + 1];
    if (y >= h.a && y <= h.b) return h.pose;
    if (y > h.b && y < nx.a) {
      const t = smooth((y - h.b) / (nx.a - h.b));
      // sideways moves lead, so the lens clears text before it drifts up/down
      const tx = 1 - (1 - t) * (1 - t);
      // it fades out early and fades in late, so it never lingers over text
      const tv = nx.pose.vis < h.pose.vis ? Math.min(1, t * 2.2) : Math.max(0, t * 2.2 - 1.2);
      for (const k of KEYS) {
        const kt = k === 'x' ? tx : k === 'vis' ? tv : t;
        target[k] = h.pose[k] + (nx.pose[k] - h.pose[k]) * kt;
      }
      return target;
    }
  }
  return list[list.length - 1].pose;
}

// Phone lens: no fixed layer chasing the scroll. The one canvas is moved into
// whichever lens panel is most on screen (hero, specs, capabilities, outro,
// optics) and scrolls with the page like an image. Each panel has its own calm
// motion; every time the lens lands in a panel it scans in from the point cloud.
const wave = (t, period, phase = 0) => Math.sin((t + phase) * (Math.PI * 2) / period);
const PHONE_POSES = {
  // front view, slow swing, dissolves into points every ~11 s
  // driven by scroll: as the page moves up the lens turns, tilts and dissolves
  // into the point cloud; scrolling back reassembles it. A slight idle sway.
  hero: (t, y) => {
    const p = Math.min(1, Math.max(0, y / (slot?.offsetHeight || window.innerHeight)));
    return {
      x: 0,
      y: -0.1 + p * 0.12,
      s: 0.95 - p * 0.08,
      rx: 0.16 + p * 0.55 + wave(t, 30) * 0.04,
      ry: -0.6 + p * 2.3 + wave(t, 19.6) * 0.18,
      scan: smooth(Math.min(1, p * 1.35)),
      vis: 1,
    };
  },
  optics: (t, y) => ({ ...PHONE_POSES.hero(t, y), y: 0 + Math.min(1, Math.max(0, y / (slot?.offsetHeight || 1))) * 0.12 }),
  // looking down into the 50° fan, turning on its axis
  // looking down into the 50° fan; driven by scroll like the desktop steps:
  // it turns as the block passes (always solid: half-scanned looked unfinished)
  specs: (t, y) => {
    const el = slot?.closest('.specs');
    const r = el ? el.getBoundingClientRect() : null;
    const p = r ? Math.min(1, Math.max(0, (window.innerHeight - r.top) / (window.innerHeight + r.height))) : 0.5;
    if (el) setActive(el, Math.min(2, Math.floor(Math.max(0, p - 0.2) / 0.6 * 3)));   // 50° → +25% → ~10 g
    return {
      x: 0, y: 0, s: 0.52,
      rx: -1.3 + p * 0.15,
      ry: (p - 0.5) * 1.6,
      scan: 0,
      vis: 1,
    };
  },
};
const REST = { x: 0, y: 0, s: 1, rx: 0.16, ry: -0.6, scan: 0, vis: 1 };

function setActive(el, i) {
  if (el.dataset.active === String(i)) return;
  el.dataset.active = String(i);
  el.querySelectorAll('[data-i]').forEach((it) => it.classList.toggle('is-active', Number(it.dataset.i) === i));
}

if (PHONE) { const sp = document.querySelector('.specs'); if (sp) setActive(sp, 0); }

function updateSticky(y) {
  if (PHONE) return;   // phones: specs are driven from the lens panel, capabilities are a plain list
  for (const s of stickies) {
    const p = (y - s.top) / s.len;
    const i = Math.max(0, Math.min(s.n - 1, Math.floor(p)));
    if (s.el.dataset.active === String(i)) continue;
    s.el.dataset.active = String(i);
    s.items.forEach((it) => it.classList.toggle('is-active', Number(it.dataset.i) === i));
  }
}

function updateWords() {
  const vh = window.innerHeight;
  for (const { el, words } of statements) {
    const r = el.getBoundingClientRect();
    const p = (vh * 0.85 - r.top) / (r.height + vh * 0.35);
    const lit = Math.round(Math.max(0, Math.min(1, p)) * words.length);
    words.forEach((w, i) => w.classList.toggle('on', i < lit));
  }
}

// Hero ghost wordmark parallax
const ghost = document.querySelector('.hero__ghost');
function updateGhost(y) {
  if (ghost && y < window.innerHeight * 1.2) ghost.style.setProperty('--ghost-y', `${y * 0.25}px`);
}

/* ---------- loader ---------- */
const loaderNum = document.getElementById('loader-num');
let loadShown = 0;
let loadTarget = 70;
let loaded = !loaderNum; // pages without a loader are ready at once
if (loaded) root.classList.add('is-loaded');
function finishLoading() {
  loadTarget = 100;
}
(function count() {
  if (!loaderNum) return;
  loadShown += (loadTarget - loadShown) * 0.08 + 0.2;
  if (loadShown >= 99.5 && loadTarget === 100) {
    loaderNum.textContent = '100';
    loaded = true;
    root.classList.add('is-loaded');
    return;
  }
  loaderNum.textContent = String(Math.min(99, Math.floor(loadShown)));
  requestAnimationFrame(count);
})();
setTimeout(finishLoading, 4000); // never block the page

/* ---------- 3D ---------- */
let lens = null;
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
window.addEventListener('pointermove', (e) => {
  mouse.tx = (e.clientX / window.innerWidth - 0.5) * 2;
  mouse.ty = (e.clientY / window.innerHeight - 0.5) * 2;
});

const canvas = document.getElementById('gl');
const hasWebGL = (() => {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
})();

const slots = PHONE ? [...document.querySelectorAll('[data-lens-slot]')] : [];
const slotRatio = new Map();
let slot = null;          // the panel the canvas currently lives in
function pickSlot(now) {
  let best = null, bestR = 0;
  for (const el of slots) {
    const r = slotRatio.get(el) || 0;
    if (r > bestR) { best = el; bestR = r; }
  }
  if (!best || best === slot) return;
  slot = best;
  slot.appendChild(canvas);
  lens?.resize();
}
if (canvas && slots.length) {
  canvas.classList.add('in-slot');
  slots[0].appendChild(canvas);
  slot = slots[0];
  const th = [0, 0.1, 0.25, 0.5, 0.75, 1];
  const sio = new IntersectionObserver((entries) => {
    for (const e of entries) slotRatio.set(e.target, e.isIntersecting ? e.intersectionRatio : 0);
  }, { threshold: th });
  slots.forEach((el) => sio.observe(el));
}
const wantsLens = canvas && (PHONE ? slots.length : document.querySelector('[data-pose]'));
if (!wantsLens) {
  canvas?.remove();
} else if (hasWebGL) {
  import('./lens.js')
    .then(({ createLens }) => {
      lens = createLens(canvas);
      if (document.fonts) document.fonts.ready.then(finishLoading); else finishLoading();
    })
    .catch((err) => {
      console.warn('3D lens unavailable:', err);
      canvas.remove();
      finishLoading();
    });
} else {
  canvas.remove();
  finishLoading();
}

/* ---------- main loop ---------- */
let last = performance.now();
let introStart = 0;
let lensShown = false;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const y = window.scrollY;

  updateSticky(y);
  updateWords();
  updateGhost(y);

  let snap = false;
  if (PHONE && lens) {
    const prev = slot;
    pickSlot(now);
    snap = slot !== prev;
  }
  const onScreen = !PHONE || (slot && (slotRatio.get(slot) || 0) > 0);
  if (lens && onScreen) {
    const t = now / 1000;
    const kind = slot?.dataset.lensSlot;
    const base = PHONE ? (reduced ? REST : (PHONE_POSES[kind] || PHONE_POSES.hero)(t, y)) : poseAt(y);
    const pose = { ...base };

    // intro: assemble from the point cloud once the loader lifts
    if (loaded && !introStart) introStart = now;
    const introT = reduced ? 1 : introStart ? Math.min(1, (now - introStart) / 2400) : 0;
    pose.scan = Math.max(pose.scan, 1 - smooth(introT));

    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;

    // if the lens ever fails, drop it rather than stopping the whole loop
    try {
      lens.render(pose, {
        damp: reduced || !lensShown || snap ? 1 : 1 - Math.exp(-dt * 6), // first frame / new panel: snap into place
        mx: reduced ? 0 : mouse.x,
        my: reduced ? 0 : mouse.y,
        time: now / 1000,
        still: reduced,
      });
      lensShown = true;
    } catch (err) {
      console.warn('3D lens stopped:', err);
      lens = null;
      canvas.remove();
    }
  }
  requestAnimationFrame(frame);
}

measure();
window.addEventListener('resize', () => { measure(); lens?.resize(); });
window.addEventListener('load', measure);
if (document.fonts) document.fonts.ready.then(measure);
requestAnimationFrame(frame);
