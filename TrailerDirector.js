/* =========================================================================
   TrailerDirector.js  -  Modo Tráiler Automático para FUT-BALL (36 s)
   Atajo: F8  |  API: window.startFutBallTrailer()
   Controla el juego con los IDs y funciones reales de index.html:
   show, enter, toggleMenu, uniUI, stadUI, powerStart, keys, G, me ...
   ========================================================================= */
(function () {
  'use strict';
  if (window.__futBallTrailerLoaded) return;
  window.__futBallTrailerLoaded = true;

  const CONFIG = {
    fileName: 'futball-trailer',
    buttonText: '🔴 Grabar Tráiler MP4',
    hotkey: 'F8',
    videoBitsPerSecond: 8000000,
    startDelayMs: 800,
    tailMs: 300,
    nick: 'FUT-BALL'
  };

  const ABORT = { aborted: true };
  const state = { running: false, abort: false, recorder: null, stream: null, t0: 0 };
  const ui = { root: null, btn: null, plaque: null, cursor: null, toast: null };

  const byId = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
  const rand = (a, b) => a + Math.random() * (b - a);
  const shuffle = (arr) => arr.slice().sort(() => Math.random() - 0.5);

  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    const x = (v) => Math.round(255 * v).toString(16).padStart(2, '0');
    return '#' + x(f(0)) + x(f(8)) + x(f(4));
  }
  const randHex = () => hslToHex(Math.floor(rand(0, 360)), Math.floor(rand(65, 95)), Math.floor(rand(35, 55)));

  async function waitUntil(ts) {
    for (;;) {
      if (state.abort) throw ABORT;
      const d = ts - performance.now();
      if (d <= 0) return;
      await sleep(Math.min(d, 100));
    }
  }

  function fire(elm, type) {
    elm.dispatchEvent(new Event(type, { bubbles: true }));
  }

  /* ------------------------------------------------------------------ */
  /*  Acceso a las variables/funciones globales reales del juego         */
  /* ------------------------------------------------------------------ */
  const gGame = () => { try { return G; } catch (e) { return null; } };
  const gMe = () => { try { return me; } catch (e) { return null; } };
  const gKeys = () => { try { return keys; } catch (e) { return null; } };

  function releaseKeys() {
    const k = gKeys();
    if (k) { k.up = 0; k.down = 0; k.left = 0; k.right = 0; k.kick = 0; }
  }

  /* Vuelve a la portada (#screen-home) cerrando menú y partida si hay */
  function toHome() {
    releaseKeys();
    try { if (menuOpen) toggleMenu(false); } catch (e) { /* noop */ }
    try { if (inGame) byId('mLeave').click(); } catch (e) { /* noop */ }
    try { show('screen-home'); } catch (e) {
      const b = byId('backLobby') || byId('backCareer');
      if (b) b.click();
    }
  }

  /* Partida real en la sala de prueba (con bots) usando enter() del juego */
  function startMatch(mode) {
    try { if (menuOpen) toggleMenu(false); } catch (e) { /* noop */ }
    const nick = byId('nick');
    if (nick && !nick.value.trim()) nick.value = CONFIG.nick;
    try {
      user.nick = user.nick || CONFIG.nick;
      user.num = user.num || '10';
    } catch (e) { /* noop */ }
    let base = null;
    try { base = rooms.find((x) => x.test); } catch (e) { /* noop */ }
    base = base || { id: 1, name: 'SALA DE PRUEBA', max: 12, priv: false, pass: '', n: 0, owner: 'Sistema', test: true };
    const r = Object.assign({}, base, {
      name: 'TRÁILER',
      mode: mode,
      size: mode === 'realista' ? 'realista' : 'mediana',
      test: true,
      mine: true
    });
    enter(r, true);
  }

  /* ------------------------------------------------------------------ */
  /*  UI: estilos, placa cartoon arriba, cursor, botón y aviso           */
  /* ------------------------------------------------------------------ */
  function injectStyles() {
    if (document.getElementById('ftd-style')) return;
    const st = document.createElement('style');
    st.id = 'ftd-style';
    st.textContent = [
      '#ftd-root{position:fixed;inset:0;z-index:2147483647;pointer-events:none;font-family:"Impact","Arial Black","Segoe UI",sans-serif}',
      '#ftd-root *{box-sizing:border-box}',
      '.ftd-btn{position:absolute;right:14px;bottom:14px;pointer-events:auto;cursor:pointer;display:none;',
      'font:700 13px/1 "Segoe UI",Arial,sans-serif;color:#fff;background:rgba(20,24,30,.78);',
      'border:2px solid #111;border-radius:999px;padding:9px 14px;box-shadow:0 3px 0 #000;opacity:.85;transition:opacity .2s,transform .2s}',
      '.ftd-btn:hover{opacity:1;transform:translateY(-1px)}',
      '.ftd-toast{position:absolute;left:50%;bottom:64px;transform:translateX(-50%);display:none;max-width:86vw;',
      'font:700 13px/1.3 "Segoe UI",Arial,sans-serif;color:#fff;background:rgba(20,24,30,.9);border:2px solid #111;border-radius:12px;padding:8px 14px;text-align:center}',
      '.ftd-plaque{position:absolute;left:50%;top:11%;transform:translate(-50%,-50%) scale(0);opacity:0;max-width:92vw;',
      'text-align:center;padding:12px 30px 10px;border:6px solid #111;border-radius:20px;',
      'background:linear-gradient(180deg,var(--ftd-c1,#ffd84a) 0%,var(--ftd-c1,#ffd84a) 55%,var(--ftd-c2,#ff9f1a) 100%);',
      'box-shadow:0 7px 0 #111,0 0 0 4px #fff,0 16px 28px rgba(0,0,0,.45)}',
      '.ftd-plaque .ftd-txt{display:block;font-size:clamp(18px,3.6vw,42px);line-height:1.1;letter-spacing:1px;color:#fff;',
      '-webkit-text-stroke:3px #111;paint-order:stroke fill;text-shadow:0 4px 0 #111;white-space:nowrap}',
      '.ftd-plaque.ftd-show{animation:ftdPop .5s cubic-bezier(.2,1.6,.4,1) forwards}',
      '.ftd-plaque.ftd-hide{animation:ftdOut .3s ease-in forwards}',
      '@keyframes ftdPop{0%{transform:translate(-50%,-50%) scale(0) rotate(-10deg);opacity:0}',
      '60%{transform:translate(-50%,-50%) scale(1.1) rotate(2deg);opacity:1}',
      '100%{transform:translate(-50%,-50%) scale(1) rotate(-1deg);opacity:1}}',
      '@keyframes ftdOut{0%{transform:translate(-50%,-50%) scale(1) rotate(-1deg);opacity:1}',
      '100%{transform:translate(-50%,-85%) scale(.75) rotate(5deg);opacity:0}}',
      '.ftd-cursor{position:absolute;left:0;top:0;width:34px;height:34px;opacity:0;',
      'transition:transform .35s cubic-bezier(.3,.8,.3,1),opacity .2s;filter:drop-shadow(0 3px 0 rgba(0,0,0,.5))}',
      '.ftd-ripple{position:absolute;width:20px;height:20px;margin:-10px 0 0 -10px;border:4px solid #fff;border-radius:50%;',
      'box-shadow:0 0 0 2px #111;animation:ftdRip .5s ease-out forwards}',
      '@keyframes ftdRip{0%{transform:scale(.4);opacity:1}100%{transform:scale(3.2);opacity:0}}'
    ].join('');
    document.head.appendChild(st);
  }

  function buildUI() {
    if (ui.root) return;
    injectStyles();
    const root = document.createElement('div');
    root.id = 'ftd-root';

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
    ui.plaque.className = 'ftd-plaque';
    ui.plaque.style.setProperty('--ftd-c1', (scene.colors && scene.colors[0]) || '#ffd84a');
    ui.plaque.style.setProperty('--ftd-c2', (scene.colors && scene.colors[1]) || '#ff9f1a');
    ui.plaque.innerHTML = '<span class="ftd-txt"></span>';
    ui.plaque.querySelector('.ftd-txt').textContent = scene.title;
    void ui.plaque.offsetWidth;
    ui.plaque.classList.add('ftd-show');
  }

  function hidePlaque() {
    if (!ui.plaque) return;
    ui.plaque.classList.remove('ftd-show');
    ui.plaque.classList.add('ftd-hide');
  }

  /* ------------------------------------------------------------------ */
  /*  Cursor visual (solo decorativo: las acciones son llamadas reales)  */
  /* ------------------------------------------------------------------ */
  async function moveCursor(x, y, ms) {
    ui.cursor.style.opacity = '1';
    ui.cursor.style.transform = 'translate(' + Math.round(x - 6) + 'px,' + Math.round(y - 3) + 'px)';
    await sleep(ms || 350);
  }

  function ripple(x, y) {
    const r = document.createElement('div');
    r.className = 'ftd-ripple';
    r.style.left = x + 'px';
    r.style.top = y + 'px';
    ui.root.appendChild(r);
    setTimeout(() => { if (r.parentNode) r.parentNode.removeChild(r); }, 600);
  }

  /* ------------------------------------------------------------------ */
  /*  Contexto de cada escena                                            */
  /* ------------------------------------------------------------------ */
  function makeCtx(scene) {
    const deadline = state.t0 + scene.end * 1000;
    const ctx = {
      scene: scene,
      left: () => deadline - performance.now(),
      alive: () => !state.abort && deadline - performance.now() > 0,
      async sleep(ms) {
        if (!ctx.alive()) throw ABORT;
        await sleep(Math.min(ms, ctx.left()));
        if (!ctx.alive()) throw ABORT;
      },
      async point(elm, ms) {
        if (!elm || !ctx.alive()) return false;
        const r = elm.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return false;
        await moveCursor(r.left + r.width / 2, r.top + Math.min(r.height / 2, 90), ms);
        return true;
      },
      async tap(elm, ms) {
        if (!elm) return false;
        if (await ctx.point(elm, ms)) {
          const r = elm.getBoundingClientRect();
          ripple(r.left + r.width / 2, r.top + r.height / 2);
        }
        elm.click();
        return true;
      }
    };
    return ctx;
  }

  /* ------------------------------------------------------------------ */
  /*  Bloques reutilizables por las escenas                              */
  /* ------------------------------------------------------------------ */

  /* Selector de país/liga del Modo Carrera (#cPais / #cLiga) + escudos (#cTeams .tm) */
  async function browseLeague(c, selectId, value, sliceMs) {
    const end = performance.now() + sliceMs;
    const sel = byId(selectId);
    if (sel) {
      await c.point(sel, 300);
      sel.value = value;
      fire(sel, 'input');
      fire(sel, 'change');
    }
    await c.sleep(250);
    const crests = shuffle(Array.prototype.slice.call(document.querySelectorAll('#cTeams .tm'))).slice(0, 3);
    for (let i = 0; i < crests.length; i++) {
      const rest = end - performance.now();
      if (rest < 300) break;
      crests[i].scrollIntoView({ block: 'nearest' });
      await c.tap(crests[i], Math.min(260, rest / 2));
      await c.sleep(Math.max(80, (end - performance.now()) / (crests.length - i + 0.5)));
    }
    const left = end - performance.now();
    if (left > 0) await c.sleep(left);
  }

  /* Edita un control del editor de uniformes (#uni, data-k) del equipo 0=Local, 1=Visitante */
  async function uniOp(c, team, key, val) {
    const box = byId('uni') && byId('uni').children[team];
    const inp = box && box.querySelector('[data-k="' + key + '"]');
    if (!inp) return;
    inp.scrollIntoView({ block: 'center' });
    await c.point(inp, 180);
    if (key === 'n') inp.value = String(val);
    else if (key === 'st') inp.selectedIndex = (inp.selectedIndex + 1) % Math.max(1, inp.options.length);
    else inp.value = randHex();
    fire(inp, 'input');
  }

  /* Edita un control del editor de estadio (#stOn, #stSn, #stSc1..3, #stFn, #stFc1..3) */
  async function stadOp(c, id, val) {
    const inp = byId(id);
    if (!inp) return;
    inp.scrollIntoView({ block: 'center' });
    await c.point(inp, 180);
    if (id === 'stOn') {
      inp.checked = true;
      fire(inp, 'change');
      try { stadUI(); } catch (e) { /* noop */ }
      return;
    }
    if (val !== undefined) inp.value = String(val);
    else inp.value = randHex();
    fire(inp, 'input');
    fire(inp, 'change');
  }

  /* Movimiento + patada automática del jugador (me) sobre la pelota real (G.ball) */
  async function autoPlay(c, opt) {
    opt = opt || {};
    const k = gKeys();
    if (!k) return;
    const t0 = performance.now();
    let chargeAt = 0;
    let chargedDone = !opt.charge;
    let slideDone = !opt.slide;
    let slideUntil = 0;
    let powered = !opt.power;
    let lastTap = 0;
    const steer = (dx, dy) => {
      k.left = dx < -18 ? 1 : 0;
      k.right = dx > 18 ? 1 : 0;
      k.up = dy < -18 ? 1 : 0;
      k.down = dy > 18 ? 1 : 0;
    };
    try {
      while (c.alive()) {
        const g = gGame();
        const m = gMe();
        if (!g || !m || !g.ball) { await c.sleep(60); continue; }
        const b = g.ball;
        const now = performance.now();
        const goalX = m.team === 'blue' ? 0 : g.w;
        const goalY = g.h / 2;
        const near = Math.hypot(b.x - m.x, b.y - m.y) <= m.r + b.r + 26;
        let tx;
        let ty;
        if (near) {
          tx = goalX; ty = goalY;
        } else {
          const a = Math.atan2(goalY - b.y, goalX - b.x);
          tx = b.x - Math.cos(a) * (m.r + b.r + 4);
          ty = b.y - Math.sin(a) * (m.r + b.r + 4);
        }
        steer(tx - m.x, ty - m.y);

        if (slideUntil && now >= slideUntil) { k.kick = 0; slideUntil = 0; }
        if (!slideDone && !near && now - t0 > 300) { /* barrida: mantener patear sin la pelota */
          slideDone = true;
          k.kick = 1;
          slideUntil = now + 430;
        } else if (near && !slideUntil) {
          if (!chargedDone) { /* disparo cargado (Modo Realista): mantener y soltar */
            if (!chargeAt) { chargeAt = now; k.kick = 1; }
            else if (now - chargeAt >= 650) { k.kick = 0; chargedDone = true; }
          } else if (now - lastTap > 420) {
            lastTap = now;
            k.kick = 1;
            setTimeout(() => { k.kick = 0; }, 110);
          }
        } else if (chargeAt && !chargedDone && !near) { /* perdió la pelota: soltar */
          k.kick = 0;
          chargedDone = true;
        }

        if (!powered && now - t0 > 900 && g.super) { /* evento de poder real del Modo Superpoderes */
          powered = true;
          try { powerStart(); } catch (e) { /* noop */ }
        }
        await c.sleep(55);
      }
    } finally {
      releaseKeys();
    }
  }

  /* ------------------------------------------------------------------ */
  /*  SCENES: array modular (36 s)                                       */
  /*  { id, start(s), end(s), title, colors:[c1,c2], run(ctx) }          */
  /* ------------------------------------------------------------------ */
  const SCENES = [
    {
      id: 'portada',
      start: 0,
      end: 4,
      title: '🔥 NUEVA ACTUALIZACIÓN DE FUT-BALL 🔥',
      colors: ['#ffd84a', '#ff7a1a'],
      async run(c) {
        toHome();
        await c.sleep(400);
        const hover = async (id) => {
          const b = byId(id);
          if (!b) return;
          await c.point(b, 450);
          b.dispatchEvent(new Event('pointerenter')); /* muestra el texto de #homeInfo */
          await c.sleep(900);
          b.dispatchEvent(new Event('pointerleave'));
        };
        await hover('homeOnline');
        await hover('homeCareer');
        await c.sleep(c.left());
      }
    },
    {
      id: 'ligas',
      start: 4,
      end: 11,
      title: '🇦🇷🇺🇾 3 LIGAS COMPLETAS Y +80 CLUBES',
      colors: ['#7fd6ff', '#2f7bff'],
      async run(c) {
        await c.tap(byId('homeCareer'), 450); /* abre #career-screen */
        await c.sleep(400);
        const pais = byId('cPais');
        const arId = pais && pais.options.length ? pais.options[0].value : 'AR';
        const slice = (c.left() - 150) / 3;
        await browseLeague(c, 'cPais', arId, slice); /* Liga Profesional Argentina */
        await browseLeague(c, 'cLiga', 'bnacional', slice); /* Primera Nacional */
        await browseLeague(c, 'cPais', 'UY', slice); /* Liga AUF Uruguaya */
      }
    },
    {
      id: 'editor',
      start: 11,
      end: 17,
      title: '🎨 EDITOR DE CAMISETAS Y ESTADIOS',
      colors: ['#ff8fd0', '#b04dff'],
      async run(c) {
        const cs = byId('career-screen');
        if (cs && cs.classList.contains('active')) byId('backCareer').click();
        startMatch('clasico'); /* el editor vive en el menú de sala (admin) */
        await c.sleep(300);
        try { toggleMenu(true); } catch (e) { /* noop */ }
        await c.sleep(250);
        const ops = [
          () => uniOp(c, 0, 'n', 2), () => uniOp(c, 0, 'c1'), () => uniOp(c, 0, 'c2'), () => uniOp(c, 0, 'st'),
          () => uniOp(c, 1, 'n', 3), () => uniOp(c, 1, 'c1'), () => uniOp(c, 1, 'c2'), () => uniOp(c, 1, 'c3'),
          () => stadOp(c, 'stOn'), () => stadOp(c, 'stSn', 3), () => stadOp(c, 'stSc1'), () => stadOp(c, 'stSc2'),
          () => stadOp(c, 'stFn', 2), () => stadOp(c, 'stFc1')
        ];
        const slice = Math.max(250, (c.left() - 150) / ops.length);
        for (let i = 0; i < ops.length; i++) {
          const t = performance.now();
          await ops[i]();
          const rest = slice - (performance.now() - t);
          if (rest > 0) await c.sleep(rest);
        }
      }
    },
    {
      id: 'modo-clasico',
      start: 17,
      end: 21,
      title: '⚽ MODO CLÁSICO · SIN LÍMITES',
      colors: ['#8dff9d', '#18b24b'],
      async run(c) {
        startMatch('clasico');
        await autoPlay(c, {});
      }
    },
    {
      id: 'modo-realista',
      start: 21,
      end: 25,
      title: '🏟️ MODO REALISTA · FALTAS Y TIRO CARGADO',
      colors: ['#ffe27a', '#ff8a1f'],
      async run(c) {
        startMatch('realista');
        await autoPlay(c, { slide: true, charge: true });
      }
    },
    {
      id: 'modo-superpoderes',
      start: 25,
      end: 29,
      title: '⚡ MODO SUPERPODERES',
      colors: ['#c9a2ff', '#6a2cff'],
      async run(c) {
        startMatch('super');
        await autoPlay(c, { power: true });
      }
    },
    {
      id: 'lobby-online',
      start: 29,
      end: 34,
      title: '🌐 ONLINE CROSSPLAY, TORNEOS Y CHAT',
      colors: ['#8be9ff', '#2f7bff'],
      async run(c) {
        const nick = byId('nick');
        if (nick && !nick.value.trim()) nick.value = CONFIG.nick;
        try { if (inGame) byId('mLeave').click(); } catch (e) { /* noop */ }
        byId('enter').click(); /* login → #screen-lobby */
        await c.sleep(350);
        await c.tap(byId('tabSalas'), 250);
        await c.point(document.querySelector('#lobbySalas > .panel'), 400); /* SALAS */
        await c.sleep(900);
        await c.tap(byId('tabTorneos'), 350); /* TORNEOS */
        await c.point(byId('online-tournaments-root'), 350);
        await c.sleep(1000);
        await c.tap(byId('tabSalas'), 350);
        await c.point(byId('lobby-chat-slot'), 400); /* CHAT GLOBAL */
        await c.sleep(c.left());
      }
    },
    {
      id: 'cierre',
      start: 34,
      end: 36,
      title: '🏆 JUGÁ GRATIS · fut-ball.pages.dev',
      colors: ['#ffe45c', '#ff9b1a'],
      async run(c) {
        toHome();
        await c.sleep(c.left());
      }
    }
  ];

  /* ------------------------------------------------------------------ */
  /*  Director: línea de tiempo                                          */
  /* ------------------------------------------------------------------ */
  function totalSeconds() {
    return SCENES.reduce((m, s) => Math.max(m, s.end), 0);
  }

  async function runTimeline() {
    buildUI();
    const scenes = SCENES.slice().sort((a, b) => a.start - b.start);
    state.t0 = performance.now();
    try {
      for (let i = 0; i < scenes.length; i++) {
        const sc = scenes[i];
        await waitUntil(state.t0 + sc.start * 1000);
        showPlaque(sc);
        const ctx = makeCtx(sc);
        const job = Promise.resolve()
          .then(() => sc.run(ctx))
          .catch((e) => { if (e !== ABORT) console.warn('[TrailerDirector] Error en escena', sc.id, e); });
        const endTs = state.t0 + sc.end * 1000;
        await Promise.race([job, waitUntil(endTs)]);
        await waitUntil(endTs);
        hidePlaque();
      }
      await sleep(CONFIG.tailMs);
    } catch (e) {
      if (e !== ABORT) throw e;
    } finally {
      ui.cursor.style.opacity = '0';
      hidePlaque();
      releaseKeys();
      toHome();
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
    ui.btn.style.display = 'none'; /* no debe salir en el video */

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
    await sleep(CONFIG.startDelayMs); /* deja desaparecer el selector del navegador */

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
  /*  API pública + atajo F8 (F8 durante la grabación la aborta)         */
  /* ------------------------------------------------------------------ */
  function startFutBallTrailer() {
    buildUI();
    if (state.running) return;
    ui.btn.style.display = 'block';
  }

  function abortTrailer() {
    state.abort = true;
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== CONFIG.hotkey) return;
    e.preventDefault();
    buildUI();
    if (state.running) { abortTrailer(); return; }
    ui.btn.style.display = ui.btn.style.display === 'block' ? 'none' : 'block';
  });

  window.startFutBallTrailer = startFutBallTrailer;
  window.FutBallTrailer = {
    SCENES: SCENES,
    CONFIG: CONFIG,
    totalSeconds: totalSeconds,
    start: startFutBallTrailer,
    record: startRecordingFlow,
    preview: async function () {
      if (state.running) return;
      state.running = true;
      state.abort = false;
      try { await runTimeline(); } finally { state.running = false; }
    },
    abort: abortTrailer
  };
})();
