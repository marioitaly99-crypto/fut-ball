/* =========================================================================
   TrailerDirector.js  -  Modo Tráiler Automático para FUT-BALL
   Atajo: F8  |  API: window.startFutBallTrailer()
   - Grabador MP4 (MediaRecorder + getDisplayMedia)
   - Placas cartoon vector sincronizadas + navegación automática del juego
   - Escenas modulares en el array SCENES (exportado en window.FutBallTrailer)
   ========================================================================= */
(function () {
  'use strict';
  if (window.__futBallTrailerLoaded) return;
  window.__futBallTrailerLoaded = true;

  /* ------------------------------------------------------------------ */
  /*  CONFIG (se puede sobrescribir con window.FUTBALL_TRAILER_CONFIG)   */
  /* ------------------------------------------------------------------ */
  const CONFIG = Object.assign({
    fileName: 'futball-trailer',
    buttonText: '🔴 Grabar Tráiler MP4',
    hotkey: 'F8',
    videoBitsPerSecond: 8000000,
    startDelayMs: 800,
    tailMs: 500,
    careerBtn: /modo\s+carrera/i,
    backBtn: /^\s*[←‹«]?\s*(volver|inicio|atr[aá]s|men[uú])/i,
    shirtBtn: /camiseta|uniforme|editor/i,
    stadiumBtn: /cancha|estadio/i,
    careerRoot: '#career-screen, #career-hub-screen, [id*="career" i]',
    blockedClick: /comenzar|iniciar|empezar|jugar|confirmar|continuar|simular|borrar|eliminar|salir|reiniciar/i,
    crestMinPx: 22,
    crestMaxPx: 150,
    leagues: [
      { name: 'Liga Profesional Argentina', match: /liga\s+profesional/i },
      { name: 'Primera Nacional', match: /primera\s+nacional/i },
      { name: 'Liga AUF Uruguaya', match: /liga\s+auf|auf\s+uruguaya|uruguay/i }
    ],
    modes: {
      clasico: /cl[aá]sico/i,
      realista: /realista/i,
      superpoderes: /superpoder/i
    },
    playBtn: /jugar|juego\s+r[aá]pido|amistoso|partido/i,
    startMatchBtn: /jugar|empezar|comenzar|iniciar|start/i,
    exitBtn: /salir|abandonar|men[uú]\s+principal|volver\s+al\s+men[uú]/i,
    confirmBtn: /^\s*(s[ií]|confirmar|aceptar|ok|salir)\s*[!.]?\s*$/i,
    closeBtn: /^\s*[✕✖×]\s*$|^\s*(cerrar|listo|volver)\b/i,
    powerBtn: /poder|habilidad|superpoder/i,
    powerKeys: ['q', 'e', 'r'],
    onlineBtn: /online/i,
    lobbyCols: [/salas/i, /torneos/i, /chat\s+global|chat/i]
  }, window.FUTBALL_TRAILER_CONFIG || {});

  function hooks() { return window.FUTBALL_TRAILER_HOOKS || {}; }

  /* ------------------------------------------------------------------ */
  /*  Utilidades                                                         */
  /* ------------------------------------------------------------------ */
  const ABORT = { aborted: true };
  const state = { running: false, abort: false, recorder: null, stream: null, t0: 0 };
  const ui = { root: null, btn: null, dim: null, plaque: null, cursor: null, barTop: null, barBottom: null, toast: null };

  const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  async function waitUntil(ts) {
    for (;;) {
      if (state.abort) throw ABORT;
      const d = ts - performance.now();
      if (d <= 0) return;
      await sleep(Math.min(d, 100));
    }
  }

  function isVisible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    if (r.bottom < 0 || r.right < 0 || r.top > window.innerHeight || r.left > window.innerWidth) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05;
  }

  function inUI(el) {
    return !!(ui.root && ui.root.contains(el));
  }

  function visibleAll(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel))
      .filter((el) => !inUI(el) && isVisible(el));
  }

  const TEXT_SEL = 'button,a,[role="button"],[onclick],label,li,span,div,h1,h2,h3,p,[class*="btn"],[class*="tab"],[class*="card"]';

  function findByText(re, root) {
    const nodes = (root || document).querySelectorAll(TEXT_SEL);
    let best = null;
    let bestLen = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (inUI(el) || !isVisible(el)) continue;
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!t || t.length > 140) continue;
      re.lastIndex = 0;
      if (!re.test(t)) continue;
      if (t.length < bestLen) { best = el; bestLen = t.length; }
    }
    return best;
  }

  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    const x = (v) => Math.round(255 * v).toString(16).padStart(2, '0');
    return '#' + x(f(0)) + x(f(8)) + x(f(4));
  }

  /* Teclado simulado para el movimiento automático en cancha */
  const KEYMAP = {
    ArrowUp: { code: 'ArrowUp', kc: 38 }, ArrowDown: { code: 'ArrowDown', kc: 40 },
    ArrowLeft: { code: 'ArrowLeft', kc: 37 }, ArrowRight: { code: 'ArrowRight', kc: 39 },
    Escape: { code: 'Escape', kc: 27 }, ' ': { code: 'Space', kc: 32 }, Shift: { code: 'ShiftLeft', kc: 16 }
  };
  const DIRS = [
    ['ArrowRight', 'd'], ['ArrowLeft', 'a'], ['ArrowUp', 'w'], ['ArrowDown', 's'],
    ['ArrowRight', 'd', 'ArrowUp', 'w'], ['ArrowLeft', 'a', 'ArrowDown', 's'],
    ['ArrowRight', 'd', 'ArrowDown', 's'], ['ArrowLeft', 'a', 'ArrowUp', 'w']
  ];

  function keyInfo(k) {
    if (KEYMAP[k]) return KEYMAP[k];
    const u = String(k).toUpperCase();
    return { code: 'Key' + u, kc: u.charCodeAt(0) };
  }

  function gameCanvas() {
    let best = null;
    let area = 0;
    visibleAll('canvas').forEach((c) => {
      const r = c.getBoundingClientRect();
      const a = r.width * r.height;
      if (a > area) { area = a; best = c; }
    });
    return best && area > window.innerWidth * window.innerHeight * 0.4 ? best : null;
  }

  function sendKey(type, k) {
    const info = keyInfo(k);
    const ev = new KeyboardEvent(type, { key: k, code: info.code, bubbles: true, cancelable: true, view: window });
    try {
      Object.defineProperty(ev, 'keyCode', { get: () => info.kc });
      Object.defineProperty(ev, 'which', { get: () => info.kc });
    } catch (e) { /* noop */ }
    (gameCanvas() || document.body).dispatchEvent(ev);
  }

  /* ------------------------------------------------------------------ */
  /*  Estilos + UI (placas cartoon vector, barras, cursor, botón)        */
  /* ------------------------------------------------------------------ */
  function injectStyles() {
    if (document.getElementById('ftd-style')) return;
    const st = document.createElement('style');
    st.id = 'ftd-style';
    st.textContent = [
      '#ftd-root{position:fixed;inset:0;z-index:2147483647;pointer-events:none;font-family:"Impact","Arial Black","Segoe UI",sans-serif}',
      '#ftd-root *{box-sizing:border-box}',
      '.ftd-bar{position:absolute;left:0;right:0;height:0;background:#000;transition:height .5s ease}',
      '.ftd-bar.top{top:0}.ftd-bar.bottom{bottom:0}',
      '#ftd-root.ftd-cine .ftd-bar{height:6vh}',
      '.ftd-btn{position:absolute;right:14px;bottom:14px;pointer-events:auto;cursor:pointer;display:none;',
      'font:700 13px/1 "Segoe UI",Arial,sans-serif;color:#fff;background:rgba(20,24,30,.78);',
      'border:2px solid #111;border-radius:999px;padding:9px 14px;box-shadow:0 3px 0 #000;opacity:.85;transition:opacity .2s,transform .2s}',
      '.ftd-btn:hover{opacity:1;transform:translateY(-1px)}',
      '.ftd-toast{position:absolute;left:50%;bottom:64px;transform:translateX(-50%);display:none;max-width:86vw;',
      'font:700 13px/1.3 "Segoe UI",Arial,sans-serif;color:#fff;background:rgba(20,24,30,.9);border:2px solid #111;border-radius:12px;padding:8px 14px;text-align:center}',
      '.ftd-plaque{position:absolute;left:50%;top:15%;transform:translate(-50%,-50%) scale(0);opacity:0;',
      'max-width:92vw;text-align:center;padding:14px 34px 12px;border:6px solid #111;border-radius:22px;',
      'background:linear-gradient(180deg,var(--ftd-c1,#ffd84a) 0%,var(--ftd-c1,#ffd84a) 55%,var(--ftd-c2,#ff9f1a) 100%);',
      'box-shadow:0 8px 0 #111,0 0 0 4px #fff,0 18px 30px rgba(0,0,0,.45);}',
      '.ftd-plaque .ftd-txt{display:block;font-size:clamp(20px,4.2vw,50px);line-height:1.1;letter-spacing:1px;color:#fff;',
      '-webkit-text-stroke:3px #111;paint-order:stroke fill;text-shadow:0 4px 0 #111}',
      '.ftd-plaque svg{position:absolute;width:38px;height:38px;filter:drop-shadow(0 3px 0 #111)}',
      '.ftd-plaque svg.s1{left:-22px;top:-22px;transform:rotate(-18deg)}',
      '.ftd-plaque svg.s2{right:-20px;bottom:-20px;transform:rotate(16deg);width:32px;height:32px}',
      '.ftd-plaque.ftd-show{animation:ftdPop .55s cubic-bezier(.2,1.6,.4,1) forwards}',
      '.ftd-plaque.ftd-hide{animation:ftdOut .35s ease-in forwards}',
      '@keyframes ftdPop{0%{transform:translate(-50%,-50%) scale(0) rotate(-12deg);opacity:0}',
      '60%{transform:translate(-50%,-50%) scale(1.12) rotate(2deg);opacity:1}',
      '100%{transform:translate(-50%,-50%) scale(1) rotate(-1.5deg);opacity:1}}',
      '@keyframes ftdOut{0%{transform:translate(-50%,-50%) scale(1) rotate(-1.5deg);opacity:1}',
      '100%{transform:translate(-50%,-80%) scale(.7) rotate(6deg);opacity:0}}',
      '.ftd-cursor{position:absolute;left:0;top:0;width:34px;height:34px;opacity:0;transition:transform .38s cubic-bezier(.3,.8,.3,1),opacity .2s;',
      'filter:drop-shadow(0 3px 0 rgba(0,0,0,.5))}',
      '.ftd-ripple{position:absolute;width:20px;height:20px;margin:-10px 0 0 -10px;border:4px solid #fff;border-radius:50%;',
      'box-shadow:0 0 0 2px #111;animation:ftdRip .5s ease-out forwards}',
      '@keyframes ftdRip{0%{transform:scale(.4);opacity:1}100%{transform:scale(3.2);opacity:0}}',
      '.ftd-dim{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,rgba(0,0,0,.45),rgba(0,0,0,.82));opacity:0;transition:opacity .5s}',
      '.ftd-dim.on{opacity:1}',
      '.ftd-plaque.ftd-center{top:50%}',
      '.ftd-plaque.ftd-center .ftd-txt{font-size:clamp(24px,5.2vw,64px)}'
    ].join('');
    document.head.appendChild(st);
  }

  const STAR_SVG = '<svg viewBox="0 0 24 24"><path d="M12 1.5l3.1 6.7 7.2.9-5.3 5 1.4 7.2L12 17.7 5.6 21.3 7 14.1 1.7 9.1l7.2-.9z" ' +
    'fill="#fff" stroke="#111" stroke-width="2" stroke-linejoin="round"/></svg>';

  function buildUI() {
    if (ui.root) return;
    injectStyles();
    const root = document.createElement('div');
    root.id = 'ftd-root';

    ui.barTop = document.createElement('div');
    ui.barTop.className = 'ftd-bar top';
    ui.barBottom = document.createElement('div');
    ui.barBottom.className = 'ftd-bar bottom';

    ui.dim = document.createElement('div');
    ui.dim.className = 'ftd-dim';

    ui.plaque = document.createElement('div');
    ui.plaque.className = 'ftd-plaque';

    ui.cursor = document.createElement('div');
    ui.cursor.className = 'ftd-cursor';
    ui.cursor.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34"><path d="M4 2l15 9-6.5 1.6L16 20l-3 1.4-3.5-7.3L5 18z" ' +
      'fill="#fff" stroke="#111" stroke-width="2" stroke-linejoin="round"/></svg>';

    ui.btn = document.createElement('button');
    ui.btn.type = 'button';
    ui.btn.className = 'ftd-btn';
    ui.btn.textContent = CONFIG.buttonText;
    ui.btn.addEventListener('click', startRecordingFlow);

    ui.toast = document.createElement('div');
    ui.toast.className = 'ftd-toast';

    root.appendChild(ui.barTop);
    root.appendChild(ui.barBottom);
    root.appendChild(ui.dim);
    root.appendChild(ui.plaque);
    root.appendChild(ui.cursor);
    root.appendChild(ui.toast);
    root.appendChild(ui.btn);
    document.body.appendChild(root);
    ui.root = root;
  }

  let toastTimer = 0;
  function toast(msg) {
    buildUI();
    ui.toast.textContent = msg;
    ui.toast.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { ui.toast.style.display = 'none'; }, 4500);
  }

  function showPlaque(scene) {
    ui.plaque.className = 'ftd-plaque' + (scene.position === 'center' ? ' ftd-center' : '');
    ui.dim.classList.toggle('on', !!scene.dim);
    ui.plaque.style.setProperty('--ftd-c1', (scene.colors && scene.colors[0]) || '#ffd84a');
    ui.plaque.style.setProperty('--ftd-c2', (scene.colors && scene.colors[1]) || '#ff9f1a');
    ui.plaque.innerHTML = STAR_SVG.replace('<svg', '<svg class="s1"') + STAR_SVG.replace('<svg', '<svg class="s2"') +
      '<span class="ftd-txt"></span>';
    ui.plaque.querySelector('.ftd-txt').textContent = scene.title;
    void ui.plaque.offsetWidth;
    ui.plaque.classList.add('ftd-show');
  }

  function hidePlaque() {
    if (!ui.plaque) return;
    ui.plaque.classList.remove('ftd-show');
    ui.plaque.classList.add('ftd-hide');
    if (ui.dim) ui.dim.classList.remove('on');
  }

  /* ------------------------------------------------------------------ */
  /*  Cursor falso + clic                                                */
  /* ------------------------------------------------------------------ */
  async function moveCursor(x, y, ms) {
    ui.cursor.style.opacity = '1';
    ui.cursor.style.transform = 'translate(' + Math.round(x - 6) + 'px,' + Math.round(y - 3) + 'px)';
    await sleep(ms || 400);
  }

  function ripple(x, y) {
    const r = document.createElement('div');
    r.className = 'ftd-ripple';
    r.style.left = x + 'px';
    r.style.top = y + 'px';
    ui.root.appendChild(r);
    setTimeout(() => { if (r.parentNode) r.parentNode.removeChild(r); }, 600);
  }

  function fireClick(el, x, y) {
    const opts = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y };
    try { el.dispatchEvent(new PointerEvent('pointerdown', opts)); } catch (e) { /* sin PointerEvent */ }
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    try { el.dispatchEvent(new PointerEvent('pointerup', opts)); } catch (e) { /* sin PointerEvent */ }
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    el.click();
  }

  /* ------------------------------------------------------------------ */
  /*  Contexto que reciben las escenas                                   */
  /* ------------------------------------------------------------------ */
  function makeCtx(scene) {
    const deadline = state.t0 + scene.end * 1000;
    const ctx = {
      scene: scene,
      config: CONFIG,
      left: () => deadline - performance.now(),
      alive: () => !state.abort && deadline - performance.now() > 0,
      async sleep(ms) {
        if (!ctx.alive()) throw ABORT;
        await sleep(Math.min(ms, ctx.left()));
        if (!ctx.alive()) throw ABORT;
      },
      find: findByText,
      visibleAll: visibleAll,
      async click(el, opts) {
        if (!el || !ctx.alive()) return false;
        const target = el.closest ? (el.closest('button,a,[role="button"]') || el) : el;
        let r = target.getBoundingClientRect();
        if (r.top < 0 || r.bottom > window.innerHeight) {
          try { target.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch (e) { /* noop */ }
          r = target.getBoundingClientRect();
        }
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        await moveCursor(x, y, opts && opts.fast ? 220 : 400);
        if (!ctx.alive()) throw ABORT;
        ripple(x, y);
        fireClick(target, x, y);
        return true;
      },
      async clickText(re, opts) {
        const el = findByText(re);
        if (!el) {
          if (!(opts && opts.optional)) console.warn('[TrailerDirector] No se encontró:', String(re));
          return false;
        }
        return ctx.click(el, opts);
      },
      async point(el) {
        if (!el || !ctx.alive()) return false;
        const r = el.getBoundingClientRect();
        await moveCursor(r.left + r.width / 2, r.top + Math.min(r.height / 2, 90), 450);
        return true;
      },
      async goHome() {
        const h = hooks();
        if (typeof h.goHome === 'function') { await h.goHome(ctx); return; }
        const fast = { optional: true, fast: true };
        if (gameCanvas()) {
          sendKey('keydown', 'Escape');
          sendKey('keyup', 'Escape');
          await ctx.sleep(250);
          await ctx.clickText(CONFIG.exitBtn, fast);
          await ctx.sleep(200);
          await ctx.clickText(CONFIG.confirmBtn, fast);
          await ctx.sleep(200);
        }
        for (let i = 0; i < 3; i++) {
          const el = findByText(CONFIG.backBtn) || findByText(CONFIG.closeBtn);
          if (!el) break;
          await ctx.click(el, fast);
          await ctx.sleep(200);
        }
      },
      async startMode(name, re) {
        const h = hooks();
        if (typeof h['start' + name] === 'function') { await h['start' + name](ctx); return; }
        const fast = { optional: true, fast: true };
        await ctx.goHome();
        if (!findByText(re)) {
          await ctx.clickText(CONFIG.playBtn, fast);
          await ctx.sleep(250);
        }
        await ctx.clickText(re, fast);
        await ctx.sleep(150);
        await ctx.clickText(CONFIG.startMatchBtn, fast);
        await ctx.sleep(300);
      },
      async playAuto(ms, o) {
        o = o || {};
        const h = hooks();
        if (typeof h.play === 'function') { await h.play(ctx, o); return; }
        const held = new Set();
        const down = (k) => { if (!held.has(k)) { held.add(k); sendKey('keydown', k); } };
        const up = (k) => { if (held.has(k)) { held.delete(k); sendKey('keyup', k); } };
        const t0 = performance.now();
        const total = Math.max(300, Math.min(ms, ctx.left()));
        let charged = false;
        let powers = 0;
        let lastTap = t0;
        try {
          while (ctx.alive() && performance.now() - t0 < total) {
            const el = performance.now() - t0;
            const dir = pick(DIRS);
            dir.forEach(down);
            if (o.charge && !charged && el > total * 0.35) {
              charged = true;
              down('x');
              await ctx.sleep(950);
              up('x');
            } else {
              await ctx.sleep(rand(280, 520));
              if (performance.now() - lastTap > 700) {
                lastTap = performance.now();
                down('x');
                await ctx.sleep(110);
                up('x');
              }
            }
            if (o.power && powers < 2 && el > total * (powers ? 0.7 : 0.25)) {
              powers++;
              const pb = findByText(CONFIG.powerBtn);
              if (pb && gameCanvas()) { await ctx.click(pb, { fast: true }); }
              CONFIG.powerKeys.forEach(down);
              await ctx.sleep(90);
              CONFIG.powerKeys.forEach(up);
            }
            dir.forEach(up);
          }
        } finally {
          Array.from(held).forEach(up);
        }
      },
      async clickCrests(n) {
        const rootEl = visibleAll(CONFIG.careerRoot)[0] || document;
        const imgs = visibleAll('img,canvas,svg image', rootEl).filter((im) => {
          const r = im.getBoundingClientRect();
          if (r.width < CONFIG.crestMinPx || r.width > CONFIG.crestMaxPx) return false;
          if (r.height < CONFIG.crestMinPx || r.height > CONFIG.crestMaxPx) return false;
          const holder = im.closest('button,a,[role="button"]');
          if (holder && CONFIG.blockedClick.test((holder.textContent || '').replace(/\s+/g, ' '))) return false;
          return true;
        });
        const chosen = [];
        const pool = imgs.slice();
        while (chosen.length < n && pool.length) {
          chosen.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
        }
        for (let i = 0; i < chosen.length; i++) {
          await ctx.click(chosen[i]);
          await ctx.sleep(180);
        }
        return chosen.length;
      }
    };
    return ctx;
  }

  /* ------------------------------------------------------------------ */
  /*  Mutaciones en vivo del Editor de Camisetas / Cancha                */
  /* ------------------------------------------------------------------ */
  const DESIGN_SEL = [
    '[class*="swatch" i]', '[class*="pattern" i]', '[class*="design" i]', '[class*="estilo" i]',
    '[class*="franja" i]', '[class*="kit" i]', '[class*="color" i]', '[data-pattern]', '[data-design]', '[data-style]'
  ].join(',');

  async function mutateEditor(ctx) {
    const colors = visibleAll('input[type="color"]');
    if (colors.length) {
      const inp = pick(colors);
      inp.value = hslToHex(Math.floor(rand(0, 360)), Math.floor(rand(65, 95)), Math.floor(rand(35, 55)));
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const selects = visibleAll('select').filter((s) => s.options && s.options.length > 1);
    if (selects.length) {
      const sel = pick(selects);
      sel.selectedIndex = (sel.selectedIndex + 1) % sel.options.length;
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const designs = visibleAll(DESIGN_SEL).filter((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 220 || r.height > 220) return false;
      const t = (el.textContent || '').replace(/\s+/g, ' ');
      return !CONFIG.blockedClick.test(t);
    });
    if (designs.length) await ctx.click(pick(designs));
  }

  /* ------------------------------------------------------------------ */
  /*  SCENES: array modular (sumar más escenas en el siguiente paso)     */
  /*  { id, start(s), end(s), title, colors:[c1,c2], run(ctx) }          */
  /* ------------------------------------------------------------------ */
  const SCENES = [
    {
      id: 'portada',
      start: 0,
      end: 4,
      title: '🔥 NUEVA ACTUALIZACIÓN DE FUT-BALL 🔥',
      colors: ['#ffd84a', '#ff7a1a'],
      async run(ctx) {
        try { window.scrollTo(0, 0); } catch (e) { /* noop */ }
        await ctx.sleep(ctx.left());
      }
    },
    {
      id: 'ligas',
      start: 4,
      end: 9,
      title: '🇦🇷🇺🇾 3 LIGAS COMPLETAS Y +80 CLUBES',
      colors: ['#7fd6ff', '#2f7bff'],
      async run(ctx) {
        await ctx.clickText(ctx.config.careerBtn, { optional: true });
        await ctx.sleep(450);
        const leagues = ctx.config.leagues;
        for (let i = 0; i < leagues.length; i++) {
          await ctx.clickText(leagues[i].match, { optional: true });
          await ctx.sleep(200);
          await ctx.clickCrests(2);
          await ctx.sleep(150);
        }
        await ctx.sleep(ctx.left());
      }
    },
    {
      id: 'editor',
      start: 9,
      end: 14,
      title: '🎨 EDITOR DE CAMISETAS Y ESTADIOS',
      colors: ['#ff8fd0', '#b04dff'],
      async run(ctx) {
        // Si quedó abierto el Modo Carrera, intentar volver a la portada
        for (let i = 0; i < 2; i++) {
          if (!visibleAll(ctx.config.careerRoot).length) break;
          if (!(await ctx.clickText(ctx.config.backBtn, { optional: true }))) break;
          await ctx.sleep(250);
        }
        await ctx.clickText(ctx.config.shirtBtn, { optional: true });
        await ctx.sleep(350);
        let stadiumOpened = false;
        while (ctx.alive()) {
          if (!stadiumOpened && ctx.left() < 2600) {
            stadiumOpened = true;
            await ctx.clickText(ctx.config.stadiumBtn, { optional: true });
            await ctx.sleep(300);
          }
          await mutateEditor(ctx);
          await ctx.sleep(rand(250, 420));
        }
      }
    },
    /* ---- Escena 4 (14-27 s): los 3 modos de juego en cancha ---- */
    {
      id: 'modo-clasico',
      start: 14,
      end: 18,
      title: '⚽ MODO CLÁSICO · FÚTBOL SIN LÍMITES',
      colors: ['#8dff9d', '#18b24b'],
      async run(ctx) {
        await ctx.startMode('Clasico', ctx.config.modes.clasico);
        await ctx.playAuto(ctx.left(), {});
      }
    },
    {
      id: 'modo-realista',
      start: 18,
      end: 23,
      title: '🏟️ MODO REALISTA · FALTAS Y DISPARO CARGADO',
      colors: ['#ffe27a', '#ff8a1f'],
      async run(ctx) {
        await ctx.startMode('Realista', ctx.config.modes.realista);
        await ctx.playAuto(ctx.left(), { charge: true });
      }
    },
    {
      id: 'modo-superpoderes',
      start: 23,
      end: 27,
      title: '⚡ MODO SUPERPODERES · HABILIDADES ÉPICAS',
      colors: ['#c9a2ff', '#6a2cff'],
      async run(ctx) {
        await ctx.startMode('Superpoderes', ctx.config.modes.superpoderes);
        await ctx.playAuto(ctx.left(), { power: true });
      }
    },
    /* ---- Escena 5 (27-34 s): Lobby Online con 3 columnas ---- */
    {
      id: 'lobby-online',
      start: 27,
      end: 34,
      title: '🌐 ONLINE CROSSPLAY, TORNEOS Y CHAT',
      colors: ['#8be9ff', '#2f7bff'],
      async run(ctx) {
        await ctx.goHome();
        await ctx.clickText(ctx.config.onlineBtn, { optional: true, fast: true });
        await ctx.sleep(700);
        const cols = ctx.config.lobbyCols;
        for (let i = 0; i < cols.length; i++) {
          await ctx.point(findByText(cols[i]));
          await ctx.sleep(700);
        }
        await ctx.sleep(ctx.left());
      }
    },
    /* ---- Escena 6 (34-40 s): cartel final; al terminar se detiene y descarga ---- */
    {
      id: 'cartel-final',
      start: 34,
      end: 40,
      title: '🏆 JUGÁ GRATIS EN PC Y CELULAR · fut-ball.pages.dev',
      colors: ['#ffe45c', '#ff9b1a'],
      position: 'center',
      dim: true,
      keep: true,
      async run(ctx) {
        await ctx.goHome();
        await ctx.sleep(ctx.left());
      }
    }
  ];

  /* ------------------------------------------------------------------ */
  /*  Director: ejecuta la línea de tiempo                               */
  /* ------------------------------------------------------------------ */
  function totalSeconds() {
    return SCENES.reduce((m, s) => Math.max(m, s.end), 0);
  }

  async function runTimeline() {
    buildUI();
    const scenes = SCENES.slice().sort((a, b) => a.start - b.start);
    state.t0 = performance.now();
    ui.root.classList.add('ftd-cine');
    try {
      for (let i = 0; i < scenes.length; i++) {
        const sc = scenes[i];
        await waitUntil(state.t0 + sc.start * 1000);
        showPlaque(sc);
        const ctx = makeCtx(sc);
        const job = Promise.resolve()
          .then(() => (typeof sc.run === 'function' ? sc.run(ctx) : null))
          .catch((e) => { if (e !== ABORT) console.warn('[TrailerDirector] Error en escena', sc.id, e); });
        const endTs = state.t0 + sc.end * 1000;
        await Promise.race([job, waitUntil(endTs)]);
        await waitUntil(endTs);
        if (!sc.keep) hidePlaque();
      }
      await sleep(CONFIG.tailMs);
    } catch (e) {
      if (e !== ABORT) throw e;
    } finally {
      ui.cursor.style.opacity = '0';
      hidePlaque();
      ui.root.classList.remove('ftd-cine');
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Grabador MediaRecorder                                             */
  /* ------------------------------------------------------------------ */
  function pickMime() {
    if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
    const list = [
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    for (let i = 0; i < list.length; i++) {
      if (MediaRecorder.isTypeSupported(list[i])) return list[i];
    }
    return '';
  }

  function downloadBlob(blob, mime) {
    const ext = /mp4/i.test(mime || blob.type || '') ? 'mp4' : 'webm';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = CONFIG.fileName + '.' + ext;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 4000);
    return a.download;
  }

  function stopRecorder() {
    return new Promise((resolve) => {
      const rec = state.recorder;
      if (!rec || rec.state === 'inactive') { resolve(); return; }
      rec.addEventListener('stop', () => resolve(), { once: true });
      try { rec.stop(); } catch (e) { resolve(); }
    });
  }

  function releaseStream() {
    if (state.stream) {
      state.stream.getTracks().forEach((t) => { try { t.stop(); } catch (e) { /* noop */ } });
    }
    state.stream = null;
  }

  async function startRecordingFlow() {
    if (state.running) return;
    buildUI();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      toast('Este navegador no permite capturar la pantalla (getDisplayMedia).');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      toast('Este navegador no soporta MediaRecorder.');
      return;
    }

    let stream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    } catch (err) {
      toast('Captura cancelada o sin permiso. Volvé a intentar con F8.');
      return;
    }

    state.running = true;
    state.abort = false;
    state.stream = stream;
    ui.btn.style.display = 'none'; // no debe salir en el video

    const mime = pickMime();
    const chunks = [];
    let recorder;
    try {
      const opts = { videoBitsPerSecond: CONFIG.videoBitsPerSecond };
      if (mime) opts.mimeType = mime;
      recorder = new MediaRecorder(stream, opts);
    } catch (err) {
      try { recorder = new MediaRecorder(stream); } catch (err2) {
        releaseStream();
        state.running = false;
        toast('No se pudo iniciar el grabador: ' + (err2 && err2.message ? err2.message : err2));
        return;
      }
    }
    state.recorder = recorder;
    recorder.addEventListener('dataavailable', (e) => { if (e.data && e.data.size) chunks.push(e.data); });

    const vt = stream.getVideoTracks()[0];
    if (vt) vt.addEventListener('ended', () => { state.abort = true; });

    recorder.start(250);
    await sleep(CONFIG.startDelayMs); // deja desaparecer el selector del navegador

    try {
      await runTimeline();
    } catch (err) {
      console.error('[TrailerDirector]', err);
    }

    await stopRecorder();
    releaseStream();

    const finalMime = recorder.mimeType || mime || 'video/webm';
    let saved = '';
    if (chunks.length) {
      saved = downloadBlob(new Blob(chunks, { type: finalMime }), finalMime);
    }
    state.recorder = null;
    state.running = false;
    state.abort = false;
    ui.btn.style.display = 'none';
    toast(saved ? '✅ Tráiler descargado: ' + saved : 'No se grabó ningún dato.');
  }

  /* ------------------------------------------------------------------ */
  /*  API pública + atajo de teclado                                     */
  /* ------------------------------------------------------------------ */
  function showRecorderButton() {
    buildUI();
    if (state.running) return;
    ui.btn.style.display = ui.btn.style.display === 'block' ? 'none' : 'block';
  }

  function startFutBallTrailer() {
    buildUI();
    if (state.running) return;
    ui.btn.style.display = 'block';
  }

  function abortTrailer() {
    state.abort = true;
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === CONFIG.hotkey) {
      e.preventDefault();
      showRecorderButton();
    } else if (e.key === 'Escape' && e.isTrusted && state.running) {
      abortTrailer();
    }
  });

  window.startFutBallTrailer = startFutBallTrailer;
  window.FutBallTrailer = {
    SCENES: SCENES,
    CONFIG: CONFIG,
    totalSeconds: totalSeconds,
    start: startFutBallTrailer,
    record: startRecordingFlow,
    preview: async function () { state.running = true; state.abort = false; try { await runTimeline(); } finally { state.running = false; } },
    abort: abortTrailer
  };
})();
