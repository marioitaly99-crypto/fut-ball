/**
 * BotAIController.js — IA de bots para "Fut-ball ⚽" (2D estilo Haxball)
 * ---------------------------------------------------------------------------
 * Uso (navegador):
 *   const ai = new window.BotAIController({ difficulty: 'normal' });
 *   const inputs = ai.update(gameState);           // { [botId]: { ix, iy, kick, slide } }
 *   // o bien, bot por bot:
 *   const input = ai.decide(botPlayer, gameState); // { ix, iy, kick, slide, charge }
 *
 * Forma esperada de `gameState` (todos los campos opcionales tienen fallback):
 *   stadium : { width, height, left=0, top=0, goalTop?, goalBottom? }  // cancha = [left, left+width] x [top, top+height]
 *   goalTop / goalBottom : (dinámicos, p.ej. por 'big_goals'). También acepta gameState.goals = { left:{top,bottom}, right:{top,bottom} }
 *   ball    : { x, y, vx, vy, r }
 *   players : [{ id, team, x, y, vx, vy, r, isBot, frozen, slideCooldown, ... }]
 *   isRealistic : boolean (o mode === 'realistic')
 *   setPiece    : { type: 'throw_in'|'corner'|'free_kick'|'goal_kick', team, executorId? }  (balón parado en ball.x/ball.y)
 *   activePowerEvent : 'ice' | 'giant_ball' | 'big_goals' | 'fire_ball' | 'magnet' | 'tag' | { type, magnetId }
 *   teamDirs? : { [team]: +1 | -1 }  (+1 = ataca hacia +x). Por defecto: team 1 / 'red' / 'left' ataca hacia +x.
 *
 * Movimiento: (ix, iy) se recalcula en CADA frame; los ticks de reacción solo refrescan decisiones tácticas.
 *
 * Todas las distancias están expresadas como fracción de stadium.width / stadium.height.
 * Sin dependencias externas.
 */
(function (global) {
  'use strict';

  const DEG = Math.PI / 180;

  // ---------------------------------------------------------------------------
  // Niveles de dificultad
  // ---------------------------------------------------------------------------
  const DIFFICULTY = {
    easy:   { react: [14, 18], aim: 20, predict: 4,  through: false, wallBounce: false, smartPass: false, passChance: 0.5, shootMul: 0.7,
              kickTol: 0.55, alignTol: 1.0, precise: false,
              slide: true, slideChance: 0.06, slideFront: -0.4, slideBallFirst: false, slideStrict: false, slideReach: 1.15, slideErr: 1.6 },
    normal: { react: [7, 9],   aim: 8,  predict: 12, through: false, wallBounce: false, smartPass: false, passChance: 0.9, shootMul: 1,
              kickTol: 0.32, alignTol: 0.85, precise: false,
              slide: true, slideChance: 0.6,  slideFront: -0.15, slideBallFirst: true, slideStrict: false, slideReach: 1.2,  slideErr: 0.5 },
    hard:   { react: [2, 3],   aim: 1.5, predict: 24, through: true,  wallBounce: true,  smartPass: true,  passChance: 1,   shootMul: 1.2,
              kickTol: 0.16, alignTol: 0.6, precise: true,
              slide: true, slideChance: 1,    slideFront: 0.0,  slideBallFirst: true,  slideStrict: true,  slideReach: 1.0,  slideErr: 0.15 }
  };

  // ---------------------------------------------------------------------------
  // Utilidades matemáticas
  // ---------------------------------------------------------------------------
  const hyp = Math.hypot;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function norm(x, y) { const d = Math.hypot(x, y) || 1e-9; return { x: x / d, y: y / d, d }; }
  function rot(v, a) { const c = Math.cos(a), s = Math.sin(a); return { x: v.x * c - v.y * s, y: v.x * s + v.y * c }; }
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
    return { d: hyp(px - (ax + dx * t), py - (ay + dy * t)), t };
  }
  function reflect(v, lo, hi) {
    const span = hi - lo;
    if (span <= 0) return lo;
    let t = (v - lo) % (2 * span);
    if (t < 0) t += 2 * span;
    return lo + (t <= span ? t : 2 * span - t);
  }
  function mk(ix, iy, kick, slide, meta, charge) {
    const m = hyp(ix, iy);
    if (m > 1) { ix /= m; iy /= m; }
    return { ix: ix || 0, iy: iy || 0, kick: !!kick, slide: !!slide, charge: charge || 0, meta: meta || {} };
  }
  const isPlaying = (t) => t != null && t !== -1 && t !== 'spectator' && t !== 'spectators' && t !== 'spec';

  // ===========================================================================
  class BotAIController {
    constructor(options) {
      options = options || {};
      this.difficulty = DIFFICULTY[options.difficulty] ? options.difficulty : 'normal';
      this.rng = typeof options.rng === 'function' ? options.rng : Math.random;
      this._mem = new Map();
      this._tick = 0;
      this._chase = new Map();   // equipo → id del que presiona
      this._flight = new Map();  // equipo → { id, x, y, until }: receptor del último pase
    }

    setDifficulty(level) {
      if (DIFFICULTY[level]) { this.difficulty = level; this._mem.clear(); }
    }
    reset() { this._mem.clear(); this._chase.clear(); this._flight.clear(); }

    /** Devuelve { [id]: {ix,iy,kick,slide} } para todos los jugadores con isBot. */
    update(gameState) {
      this._tick++;
      const out = {};
      for (const p of gameState.players || []) if (p.isBot) out[p.id] = this.decide(p, gameState);
      return out;
    }

    // -------------------------------------------------------------------------
    // Punto de entrada por bot (con tiempo de reacción según dificultad)
    // -------------------------------------------------------------------------
    decide(bot, gs) {
      if (bot.frozen) return { ix: 0, iy: 0, kick: false, slide: false, charge: 0 };
      const cfg = DIFFICULTY[bot.difficulty] || DIFFICULTY[this.difficulty];
      const key = bot.id != null ? bot.id : 'bot';
      let mem = this._mem.get(key);
      if (!mem) {
        mem = { age: 0, nextAge: 0, sig: '', aimErr: 0, aimErrCur: 0, slideRoll: false, passRoll: true, spSig: '', spStart: 0,
                gkHold: -1, gkAdv: null, vmax: 0, act: null, actUntil: 0, reactTicks: 6, passMate: null, shotSide: 0,
                spReady: null, spWait: 55, spAim: 0, spMate: null, spSpot: null, spSpotUntil: 0 };
        this._mem.set(key, mem);
      }
      mem.age++;
      const sp = this._normSP(gs.setPiece, gs);
      const sig = sp ? sp.type + sp.team : '';
      if (mem.sig !== sig) { mem.sig = sig; mem.act = null; mem.nextAge = 0; }

      // Solo las decisiones tácticas / el error de puntería se refrescan con el tiempo de reacción.
      if (mem.age >= mem.nextAge) {
        mem.reactTicks = cfg.react[0] + Math.floor(this.rng() * (cfg.react[1] - cfg.react[0] + 1));
        mem.nextAge = mem.age + mem.reactTicks;
        mem.aimErr = (this.rng() * 2 - 1) * cfg.aim * DEG;
        mem.slideRoll = this.rng() < cfg.slideChance;
        mem.passRoll = this.rng() < cfg.passChance;
      }
      mem.aimErrCur += (mem.aimErr - mem.aimErrCur) * 0.2;       // el error cambia suave, sin saltos

      // Velocidad máxima observada (para la amortiguación de llegada)
      const W = gs.stadium.width, spd = Math.hypot(bot.vx || 0, bot.vy || 0);
      mem.vmax = Math.max(W * 0.004, mem.vmax * 0.998, Math.min(spd, Math.max(mem.vmax * 1.04, W * 0.004)));

      // Movimiento (ix, iy) recalculado en cada frame hacia el objetivo actual
      const ctx = this._buildCtx(bot, gs, mem);
      let dec = this._think(ctx.me, gs, ctx, cfg, mem, sp);
      const info = dec.meta.info;
      dec = this.handleSuperpowers(bot, gs, dec);
      if (info.isGK && !sp) this._keepInArea(ctx, dec);
      else if (!sp) this._holdLine(ctx, dec);
      const charge = this._kickCharge(ctx, cfg, dec, sp);
      if (dec.kick && dec.mateId != null && dec.to)
        this._flight.set(ctx.me.team, { id: dec.mateId, x: dec.to.x, y: dec.to.y, until: this._tick + (dec.loft ? 55 : 35) });
      return { ix: dec.ix, iy: dec.iy, kick: dec.kick, slide: dec.slide, charge, loft: dec.kick ? dec.loft || 0 : 0 };
    }

    /**
     * Fuerza de carga (0..1) para el Disparo/Pase Cargado del Modo Realista (0 = patada normal).
     *  - Special Shot activo (ctx.specialHolderId === me.id) con arco a tiro / ángulo → 0.7 de inmediato.
     *  - Remates ('shot' / 'long-shot') con dGoal > W*0.13 → 0.68 (easy 0.85).
     *  - Centros, despejes y pases largos (> W*0.24) → 0.55.
     */
    _kickCharge(ctx, cfg, dec, sp) {
      if (!ctx.isRealistic || !dec || dec.kick !== true || sp) return 0;   // sin carga en jugadas a balón parado (el juego las ejecuta con tryKick)
      const me = ctx.me, ball = ctx.ball, W = ctx.W;
      if (dec.loft && dec.to) return this._loftCharge(hyp(dec.to.x - ball.x, dec.to.y - ball.y), dec.loft);
      const dGoal = hyp(ball.x - ctx.oppX, ball.y - ctx.oppGoal.cy);
      if (ctx.specialHolderId != null && ctx.specialHolderId === me.id &&
          (dGoal < ctx.shootRange * 1.4 || this._shotTarget(ball.x, ball.y, ctx))) return 0.7;
      const tag = dec.tag;
      if (tag === 'shot' || tag === 'long-shot') return dGoal > W * 0.13 ? (cfg === DIFFICULTY.easy ? 0.85 : 0.68) : 0;
      if (tag === 'cross' || tag === 'clear') return 0.55;
      if ((tag === 'pass' || tag === 'gk-long' || tag === 'gk-short') && dec.to &&
          hyp(dec.to.x - ball.x, dec.to.y - ball.y) > W * 0.24) return 0.45;   // < 0.50: el juego no lo desvía al arco
      return 0;
    }

    // -------------------------------------------------------------------------
    // Contexto (todo proporcional al tamaño del estadio)
    // -------------------------------------------------------------------------
    _buildCtx(bot, gs, mem) {
      const st = gs.stadium, W = st.width, H = st.height;
      const L = st.left != null ? st.left : 0, T = st.top != null ? st.top : 0;
      const R = L + W, B = T + H, cx = L + W / 2, cy = T + H / 2;
      const dir = this._attackDir(bot, gs);
      const ownX = dir > 0 ? L : R, oppX = dir > 0 ? R : L;
      const gb = gs.ball;
      const ball = { x: gb.x, y: gb.y, vx: gb.vx || 0, vy: gb.vy || 0, r: gb.r || W * 0.012 };
      const nz = (p) => ({ raw: p, id: p.id, team: p.team, x: p.x, y: p.y, vx: p.vx || 0, vy: p.vy || 0,
        r: p.r || W * 0.018, isBot: !!p.isBot, frozen: !!p.frozen,
        isGK: !!p.isGK, role: p.role || '', num: Number(p.num != null ? p.num : p.number) || 0, side: p.side || 0 });

      const me = nz(bot);
      me.isBot = true;
      me.slideCd = bot.slideCooldown || bot.slideCd || 0;
      me.canSlide = bot.canSlide !== false && !(me.slideCd > 0) && !bot.sliding;

      const mates = [], rivals = [], teamBots = [];
      let found = false;
      for (const p of gs.players || []) {
        if (p === bot || (p.id != null && p.id === bot.id)) { teamBots.push(me); found = true; continue; }
        const q = nz(p);
        if (q.team === bot.team) { mates.push(q); if (q.isBot) teamBots.push(q); }
        else if (isPlaying(q.team)) rivals.push(q);
      }
      if (!found) teamBots.unshift(me);

      const own = this._goalSpan(gs, st, dir > 0 ? 'left' : 'right', cy, H);
      const opp = this._goalSpan(gs, st, dir > 0 ? 'right' : 'left', cy, H);
      own.x = ownX; opp.x = oppX;

      const vmax = (mem && mem.vmax) || W * 0.005;
      let pt = gs.activePowerEvent;
      if (pt && typeof pt === 'object') pt = pt.type || pt.name;

      return {
        W, H, L, T, R, B, cx, cy, dir, ownX, oppX, ball, me, mates, rivals, teamBots,
        ownGoal: own, oppGoal: opp, power: pt || null,
        powerHolderId: gs.powerHolderId != null && gs.powerHolderId !== '' ? gs.powerHolderId : null,   // atacante que domina/carga Power Shot
        tacticBias: clamp((gs.tactics && gs.tactics[bot.team]) || 0, -0.22, 0.25),
        isRealistic: !!(gs.isRealistic || gs.mode === 'realistic'),
        specialHolderId: gs.specialHolderId != null ? gs.specialHolderId : null,   // dueño del Special Shot activo (Realista)
        depth: (x) => (x - ownX) * dir,          // distancia a la línea de fondo propia (+ hacia el rival)
        unDepth: (d) => ownX + d * dir,
        vmax, slowR: clamp(vmax * 12, W * 0.015, W * 0.15), deadzone: W * 0.006, gap: W * 0.012, kickReach: W * 0.010, brakeTicks: 5,
        cutDist: W * 0.055, pressR: W * 0.09, laneR: Math.max(H * 0.03, ball.r * 1.6),
        shootRange: W * 0.30,
        box: { depth: W * 0.16, halfH: H * 0.22, smallDepth: W * 0.07 }
      };
    }

    _attackDir(bot, gs) {
      if (gs.teamDirs && gs.teamDirs[bot.team] != null) return gs.teamDirs[bot.team] >= 0 ? 1 : -1;
      const t = bot.team;
      return (t === 1 || t === 0 || t === 'red' || t === 'left' || t === 'home' || t === 'A' || t === 'a') ? 1 : -1;
    }

    _goalSpan(gs, st, side, cy, H) {
      let top, bottom;
      const g = gs.goals && gs.goals[side];
      if (g && g.top != null) { top = g.top; bottom = g.bottom; }
      else if (gs.goalTop != null && gs.goalBottom != null) { top = gs.goalTop; bottom = gs.goalBottom; }
      else if (st.goalTop != null && st.goalBottom != null) { top = st.goalTop; bottom = st.goalBottom; }
      else { const half = (st.goalHeight != null ? st.goalHeight : H * 0.2) / 2; top = cy - half; bottom = cy + half; }
      return { top, bottom, cy: (top + bottom) / 2, h: bottom - top };
    }

    /**
     * Normaliza gameState.setPiece. Ignora mayúsculas, guiones y espacios.
     *  throw_in : throw_in, throwin, throw, lateral, out
     *  corner   : corner, corner_kick, cornerkick
     *  free_kick: free_kick, freekick, foul
     *  goal_kick: goal_kick, goalkick
     *  kickoff  : kickoff, kick_off
     *  generic  : setPiece con team válido pero type desconocido → saque genérico
     */
    _normSP(sp, gs) {
      if (!sp) return null;
      const obj = typeof sp === 'object';
      const t = String((obj ? (sp.type || sp.kind || sp.name) : sp) || '').toLowerCase().replace(/[^a-z]/g, '');
      let type = null;
      if (/kickoff|saqueinicial|saquedecentro/.test(t)) type = 'kickoff';
      else if (/corner|esquina/.test(t)) type = 'corner';
      else if (/^arco$|goalkick|saquedearco|saquearco|saquedemeta/.test(t)) type = 'goal_kick';
      else if (/^out$|throw|lateral|^side/.test(t)) type = 'throw_in';
      else if (/free|libre|foul|falta/.test(t)) type = 'free_kick';
      else if (obj && sp.team != null && isPlaying(sp.team)) type = 'generic';
      if (!type) return null;
      const b = gs.ball;
      if (hyp(b.vx || 0, b.vy || 0) > gs.stadium.width * 0.004) return null; // ya se ejecutó
      return { type, team: obj ? sp.team : undefined, executorId: obj ? sp.executorId : undefined, botTake: obj ? !!sp.botTake : false };
    }

    /** Arquero del equipo: isGK > rol 'arquero' > primer bot. Con un solo jugador no hay arquero fijo. */
    _gkId(ctx) {
      const team = [ctx.me].concat(ctx.mates);
      if (team.length < 2) return null;
      const k = team.find((p) => p.isGK) || team.find((p) => p.role === 'arquero');
      if (k) return k.id;
      return ctx.teamBots.length > 1 ? ctx.teamBots[0].id : null;
    }

    /** Reparte línea (DEF/MID/FWD) y carril a todos los de campo, según rol o dorsal. Igual para todos los bots. */
    _plan(ctx) {
      if (ctx.plan) return ctx.plan;
      const gk = this._gkId(ctx);
      const field = [ctx.me].concat(ctx.mates).filter((p) => p.id !== gk).sort((a, b) => String(a.id).localeCompare(String(b.id)));
      const byRole = { defensor_central: 'DEF', lateral: 'DEF', mediocampista: 'MID', extremo: 'FWD', delantero: 'FWD' };
      const byNum = { 2: 'DEF', 3: 'DEF', 4: 'DEF', 5: 'DEF', 6: 'MID', 8: 'MID', 10: 'MID', 7: 'FWD', 9: 'FWD', 11: 'FWD' };
      const slots = new Map(), central = { DEF: [], MID: [], FWD: [] };
      let wide = 0;
      field.forEach((p, i) => {
        const line = byRole[p.role] || byNum[p.num] || ['DEF', 'FWD', 'MID', 'DEF', 'MID'][i % 5];
        const sl = { line, lane: 0 };
        if (p.role === 'lateral' || p.role === 'extremo') sl.lane = (p.side || (wide++ % 2 ? 1 : -1)) * 0.32;
        else central[line].push(sl);
        slots.set(p.id, sl);
      });
      for (const list of Object.values(central)) list.forEach((sl, k) => { sl.lane = (k - (list.length - 1) / 2) * 0.28; });
      return (ctx.plan = { gk, field, slots });
    }

    _roleInfo(me, ctx) {
      const plan = this._plan(ctx);
      const isGK = plan.gk === me.id;
      const fieldBots = ctx.teamBots.filter((b) => b.id !== plan.gk);
      const fieldIdx = Math.max(0, fieldBots.indexOf(me));
      const slot = plan.slots.get(me.id);
      return { isGK, solo: ctx.teamBots.length === 1, role: slot ? slot.line : 'DEF', fieldBots, fieldIdx };
    }

    // -------------------------------------------------------------------------
    // Cerebro principal
    // -------------------------------------------------------------------------
    _think(me, gs, ctx, cfg, mem, sp) {
      const info = this._roleInfo(me, ctx);
      let dec;
      if (sp) dec = this._setPieceLogic(me, ctx, cfg, mem, info, sp);
      else if (info.isGK) dec = this._goalkeeper(me, ctx, cfg, mem, info);
      else dec = this._fieldPlayer(me, ctx, cfg, mem, info);
      dec.meta = Object.assign(dec.meta || {}, { ctx, cfg, mem, info });
      return dec;
    }

    // -------------------------------------------------------------------------
    // Primitivas: predicción, steering, perfilado y golpeo
    // -------------------------------------------------------------------------
    _predBall(ctx, ticks) {
      const b = ctx.ball;
      return {
        x: clamp(b.x + b.vx * ticks, ctx.L, ctx.R),
        y: reflect(b.y + b.vy * ticks, ctx.T + b.r, ctx.B - b.r)
      };
    }

    _clampField(ctx, x, y) {
      const m = ctx.H * 0.02;
      return { x: clamp(x, ctx.L + m, ctx.R - m), y: clamp(y, ctx.T + m, ctx.B - m) };
    }

    /**
     * Movimiento hacia un punto. Se recalcula en cada frame.
     *  - arrive:false → carga directa a máxima velocidad (solo se frena dentro de la deadzone).
     *  - arrive:true  → amortiguación suave (arrival): el input se mezcla con (vel. deseada - bot.vx/vy),
     *                   que además cancela la deriva lateral → sin pasarse de largo ni zigzaguear.
     */
    _steer(me, tx, ty, ctx, o) {
      o = o || {};
      const dx = tx - me.x, dy = ty - me.y, d = hyp(dx, dy);
      const dead = o.dead != null ? o.dead : ctx.deadzone;
      const vmax = ctx.vmax, sp = hyp(me.vx, me.vy);
      if (d < dead) {                                           // deadzone: freno proporcional a la velocidad
        if (sp < vmax * 0.05) return { ix: 0, iy: 0, d };
        const k = Math.min(1, 1.2 * sp / vmax) / sp;
        return { ix: -me.vx * k, iy: -me.vy * k, d };
      }
      const ux = dx / d, uy = dy / d;
      if (o.arrive === false) return { ix: ux, iy: uy, d };
      const slowR = o.slowR || ctx.slowR;
      const k = clamp((d - dead) / Math.max(slowR - dead, 1e-6), 0, 1);   // 1 = lejos, 0 = llegando
      const kk = Math.max(k, 0.12);
      const ex = (ux * vmax * kk - me.vx) / vmax, ey = (uy * vmax * kk - me.vy) / vmax;
      let ix = ux * k + ex * (1 - k) * 1.5, iy = uy * k + ey * (1 - k) * 1.5;
      const m = hyp(ix, iy);
      if (m > 1) { ix /= m; iy /= m; }
      return { ix, iy, d };
    }

    _goTo(me, tx, ty, ctx, extraMeta) {
      const p = this._clampField(ctx, tx, ty);
      const s = this._steer(me, p.x, p.y, ctx, { arrive: true });
      return mk(s.ix, s.iy, false, false, Object.assign({ target: p, positional: true }, extraMeta));
    }

    /**
     * Va a disputar/controlar la pelota y la golpea hacia `target`.
     *  - Alineado (detrás de la pelota respecto de la línea de empuje) → carga recta y la conduce en contacto.
     *  - Poco desalineado → va recto al punto de empuje, sin rodeos.
     *  - Del lado equivocado → gira alrededor del radio de contacto (bot.r + ball.r) hasta quedar detrás.
     * opts: { kick:false } conducir sin patear, { soft:true } toque suave, { direct:true } embestir la pelota
     *       (barrida/marca), { kickOk:(dirBot→pelota)=>bool } filtro de seguridad para patear.
     */
    _strike(me, target, ctx, cfg, mem, opts, tag) {
      opts = opts || {};
      const ball = ctx.ball, contact = me.r + ball.r;
      const dBall = hyp(me.x - ball.x, me.y - ball.y);
      const vEff = Math.max(hyp(me.vx, me.vy), ctx.vmax * 0.85);
      const pb = this._predBall(ctx, clamp(dBall / vEff, 0, cfg.predict));   // punto de intercepción

      const ae = opts.aimErr != null ? opts.aimErr : (mem.aimErrCur || 0);
      let dv;
      if (opts.direct) dv = norm(pb.x - me.x, pb.y - me.y);
      else dv = rot(norm(target.x - pb.x, target.y - pb.y), ae);

      const rx = me.x - pb.x, ry = me.y - pb.y, rd = hyp(rx, ry) || 1e-9;
      const along = rx * dv.x + ry * dv.y;
      const perp = -rx * dv.y + ry * dv.x;
      const aligned = !!opts.direct || (along < 0 && Math.abs(perp) < contact * cfg.alignTol);

      let tx, ty, mode;
      if (aligned && opts.hold) {                               // se planta pegado a la pelota, sin tocarla
        const gs = contact + Math.min(ctx.W * 0.002, 3);
        const p = this._clampField(ctx, pb.x - dv.x * gs, pb.y - dv.y * gs);
        tx = p.x; ty = p.y; mode = 'hold';
      } else if (aligned) {
        tx = pb.x + dv.x * contact * 0.5; ty = pb.y + dv.y * contact * 0.5; mode = 'drive';
      } else {
        const gap = contact + ctx.gap * 0.5;
        const behind = this._clampField(ctx, pb.x - dv.x * gap, pb.y - dv.y * gap);
        const ang = Math.acos(clamp(-along / rd, -1, 1));
        const cuts = segDist(pb.x, pb.y, me.x, me.y, behind.x, behind.y).d < contact * 1.05;
        if (ang < 1.75 && !cuts) { tx = behind.x; ty = behind.y; mode = 'behind'; }
        else {                                                  // girar alrededor de la pelota
          const a = Math.atan2(ry, rx), goal = Math.atan2(-dv.y, -dv.x);
          let da = goal - a;
          while (da > Math.PI) da -= 2 * Math.PI;
          while (da < -Math.PI) da += 2 * Math.PI;
          const step = (da >= 0 ? 1 : -1) * Math.min(Math.abs(da), 0.9);
          const R0 = contact + ctx.W * 0.003;
          const R = Math.max(R0, Math.min(rd * 0.85, R0 * 2.2));   // espiral hacia el radio de contacto
          const p = this._clampField(ctx, pb.x + Math.cos(a + step) * R, pb.y + Math.sin(a + step) * R);
          tx = p.x; ty = p.y; mode = 'orbit';
        }
      }

      const s = this._steer(me, tx, ty, ctx, { arrive: mode === 'hold', dead: mode === 'hold' ? 1.5 : ctx.deadzone * 0.5 });
      let ix = s.ix, iy = s.iy;
      if (opts.soft && mode === 'drive' && dBall < contact * 2) { ix *= 0.85; iy *= 0.85; }

      let kick = false;
      if (opts.kick !== false && dBall <= contact + ctx.kickReach) {
        const bd = norm(ball.x - me.x, ball.y - me.y);
        kick = (opts.direct || opts.forceKick) ? true : bd.x * dv.x + bd.y * dv.y >= Math.cos(cfg.kickTol);
        if (kick && opts.kickOk && !opts.kickOk(bd)) kick = false;
      }
      return mk(ix, iy, kick, false, {
        target: { x: tx, y: ty }, driving: mode === 'drive', aligned, mode, tag,
        dv, dBall, contact, along, perp,
        strike: { target, opts }, hasBall: dBall <= contact + ctx.kickReach * 2.5
      });
    }

    _laneClear(ax, ay, bx, by, ctx, rad, skip) {
      const len = hyp(bx - ax, by - ay);
      for (const r of ctx.rivals) {
        const sd = segDist(r.x, r.y, ax, ay, bx, by);
        if (sd.t * len < (skip || 0)) continue;
        if (sd.d < rad + r.r) return false;
      }
      return true;
    }

    _nearestDist(list, pt) {
      let m = 1e9;
      for (const p of list) { const d = hyp(p.x - pt.x, p.y - pt.y); if (d < m) m = d; }
      return m;
    }

    _possessor(ctx) {
      const ball = ctx.ball, extra = ctx.W * 0.025;
      let best = null, bd = 1e9;
      for (const p of [ctx.me].concat(ctx.mates, ctx.rivals)) {
        const d = hyp(p.x - ball.x, p.y - ball.y);
        if (d <= p.r + ball.r + extra && d < bd) { bd = d; best = p; }
      }
      return best;
    }

    _slideAllowed(me, cfg, ctx) {
      return ctx.isRealistic && cfg.slide && me.canSlide;   // me.canSlide = slideCooldown nativo del juego (sin cooldown propio)
    }

    /**
     * Barrida táctica: solo en la propia mitad, contra un rival con pelota que avanza hacia nuestro arco.
     *  easy:   rara vez (tirada baja) y con margen de error en la dirección.
     *  normal: moderada; solo cortes frontales/laterales con la pelota más cerca que el rival.
     *  hard:   quirúrgica anti-faltas: ataca por delante/costado, pelota más cerca que el cuerpo, sin pasar por el rival.
     */
    _slideCheck(me, ctx, cfg, mem, carrier) {
      if (!carrier || carrier.team === me.team || !this._slideAllowed(me, cfg, ctx)) return null;
      const ball = ctx.ball, W = ctx.W, dir = ctx.dir;
      if (ctx.depth(ball.x) > W * 0.58 || ctx.depth(me.x) > W * 0.58) return null;  // solo su mitad (y un poco más allá)
      if (carrier.vx * dir > -W * 0.0008) return null;                            // no avanza hacia nuestro arco
      if (!cfg.slideStrict && !mem.slideRoll) return null;
      const contact = me.r + ball.r;
      const dBall = hyp(me.x - ball.x, me.y - ball.y);
      // Power Shot en carga en nuestra mitad: rango de decisión algo mayor (normal/hard) para cortar antes del remate
      const pwCharge = cfg !== DIFFICULTY.easy && ctx.powerHolderId != null && ctx.powerHolderId === carrier.id;
      if (dBall > ctx.cutDist * cfg.slideReach * (pwCharge ? 1.15 : 1) || dBall < contact * 1.05) return null;

      const cs = hyp(carrier.vx, carrier.vy) || 1e-9;
      const f = { x: carrier.vx / cs, y: carrier.vy / cs };                        // hacia dónde mira/avanza el rival
      const rel = norm(me.x - carrier.x, me.y - carrier.y);
      if (rel.x * f.x + rel.y * f.y < cfg.slideFront) return null;                 // nunca desde atrás

      if (cfg.slideBallFirst) {                                                    // llega a la pelota antes que al cuerpo
        const dBody = hyp(me.x - carrier.x, me.y - carrier.y);
        const margin = cfg.slideStrict ? me.r * 0.1 : 0;
        if (!(dBall - ball.r < dBody - carrier.r - margin)) return null;
      }
      const tb = this._predBall(ctx, cfg.slideStrict ? 2 : 0);
      let dv = norm(tb.x - me.x, tb.y - me.y);
      if (cfg.slideErr) dv = rot(dv, (mem.aimErrCur || 0) * cfg.slideErr);
      const og = norm(ctx.ownX - ball.x, ctx.ownGoal.cy - ball.y);
      if (dv.x * og.x + dv.y * og.y >= 0.35) return null;                          // no mandar la pelota a nuestro arco
      if (cfg.slideStrict) {
        if (me.vx * dv.x + me.vy * dv.y < 0) return null;                          // viene cerrando
        if (segDist(carrier.x, carrier.y, me.x, me.y, tb.x, tb.y).d < carrier.r * 0.8) return null;
      }
      return mk(dv.x, dv.y, false, true, { target: tb, tag: 'slide' });
    }

    /** Tiro al arco rival: apunta al palo más alejado del arquero rival si el ángulo está libre. */
    _shotTarget(fx, fy, ctx, mem) {
      const g = ctx.oppGoal;
      let gk = null, bd = 1e9;
      for (const r of ctx.rivals) {
        const d = hyp(r.x - g.x, r.y - g.cy);
        if (d < bd && d < ctx.box.depth * 1.6) { bd = d; gk = r; }
      }
      const inset = Math.max(ctx.ball.r * 1.3, g.h * 0.14);
      const top = g.top + inset, bot = g.bottom - inset;
      const c = [];
      if (gk) {
        const dt = Math.abs(gk.y - top), db = Math.abs(gk.y - bot);
        let pickTop = dt >= db;
        if (mem && mem.shotSide && Math.abs(dt - db) < g.h * 0.2) pickTop = mem.shotSide > 0;   // evita cambiar de palo
        if (mem) mem.shotSide = pickTop ? 1 : -1;
        if (pickTop) c.push(top, bot); else c.push(bot, top);
      }
      else { if (fy > g.cy) c.push(top, bot); else c.push(bot, top); }
      c.push(g.cy);
      const skip = ctx.me.r + ctx.ball.r;
      for (const y of c) if (this._laneClear(fx, fy, g.x, y, ctx, ctx.laneR * 0.75, skip)) return { x: g.x, y };
      return null;
    }

    /** Mejor compañero para pase: línea limpia (distancia punto-segmento), libre de marca y con progreso. */
    _bestPass(me, ctx, cfg, fx, fy, o) {
      o = o || {};
      let best = null, bs = -1e9;
      const fd = ctx.depth(fx);
      const skip = me.r + ctx.ball.r;
      for (const m of ctx.mates) {
        if (m.frozen) continue;
        const free = this._nearestDist(ctx.rivals, m);
        const dist = hyp(m.x - fx, m.y - fy);
        // Humano de SU equipo (Carrera: el usuario · Online: los humanos del mismo equipo): apto si no tiene rival pegado y a distancia jugable
        const hOk = !m.isBot && free >= ctx.W * 0.045 && dist >= ctx.W * 0.06 && dist <= ctx.W * 0.45;
        if (o.onlyHumans && !hOk) continue;
        if (free < ctx.W * 0.07 && !hOk) continue;
        if (o.minFree != null && free < o.minFree) continue;
        let tx = m.x, ty = m.y;
        if (hOk && ctx.depth(m.x) > ctx.W * 0.62) {              // humano cerca del área rival: pase a su carrera
          tx = m.x + m.vx * 8 + ctx.dir * ctx.W * 0.04;
          ty = m.y + m.vy * 8;
        } else if (cfg.through && !o.noThrough) {                      // pase al hueco, adelantado
          tx = m.x + m.vx * 10 + ctx.dir * ctx.W * 0.07;
          ty = m.y + m.vy * 10;
        } else if (cfg.precise || cfg.predict > 6) { tx = m.x + m.vx * 5; ty = m.y + m.vy * 5; }
        const p = this._clampField(ctx, tx, ty);
        if (!this._laneClear(fx, fy, p.x, p.y, ctx, ctx.laneR, skip)) {
          if (p.x === m.x && p.y === m.y) continue;
          if (!this._laneClear(fx, fy, m.x, m.y, ctx, ctx.laneR, skip)) continue;
          p.x = m.x; p.y = m.y;
        }
        const prog = ctx.depth(m.x) - fd;
        let minP = o.minProgress;
        if (hOk && free >= ctx.W * 0.11 && minP != null) minP = Math.min(minP, -ctx.W * 0.18);   // con espacio: se lo busca aunque esté algo más atrás
        if (minP != null && prog < minP) continue;
        let score = prog + Math.min(free, ctx.W * 0.2) * 0.8 - dist * 0.2 + (o.prefer != null && m.id === o.prefer ? ctx.W * 0.15 : 0);
        if (hOk && (free >= ctx.W * 0.11 || ctx.depth(m.x) > ctx.W * 0.62)) score += free >= ctx.W * 0.14 ? ctx.W * 0.45 : ctx.W * 0.35;   // prioridad fuerte al humano libre / bien ubicado
        if (score > bs) { bs = score; best = { mate: m, target: p, score, free, prog, human: hOk }; }
      }
      return best;
    }

    /** Humano de su equipo entrando al área rival con espacio (para dirigir centros / córners a su desmarque). */
    _humanRunner(ctx) {
      const W = ctx.W, H = ctx.H;
      let best = null, bf = -1;
      for (const m of ctx.mates) {
        if (m.isBot || m.frozen) continue;
        if (!(ctx.depth(m.x) > W * 0.66 && Math.abs(m.y - ctx.cy) < H * 0.36)) continue;
        const free = this._nearestDist(ctx.rivals, m);
        if (free >= W * 0.045 && free > bf) { bf = free; best = m; }
      }
      return best;
    }

    /** Busca un hueco libre cerca de (bx,by), separado de rivales y compañeros. */
    _openSpot(ctx, me, bx, by, spreadY) {
      let best = { x: bx, y: by }, bs = -1e9;
      for (const oy of [-1, -0.5, 0, 0.5, 1]) {
        for (const ox of [-0.06, 0, 0.06]) {
          const p = this._clampField(ctx, bx + ox * ctx.W, by + oy * spreadY);
          let s = Math.min(this._nearestDist(ctx.rivals, p), ctx.W * 0.2);
          const mm = this._nearestDist(ctx.mates, p);
          if (mm < ctx.W * 0.06) s -= (ctx.W * 0.06 - mm) * 2;
          s -= hyp(p.x - bx, p.y - by) * 0.2;
          if (s > bs) { bs = s; best = p; }
        }
      }
      return best;
    }

    // -------------------------------------------------------------------------
    // Jugadores de campo: bloque por zonas + un solo hombre a la pelota + relevos
    // -------------------------------------------------------------------------
    _fieldPlayer(me, ctx, cfg, mem, info) {
      const ball = ctx.ball;
      const poss = this._possessor(ctx);
      const rivalHas = poss && poss.team !== me.team;
      const ourHas = poss && poss.team === me.team;
      if (poss === me) return this._withBall(me, ctx, cfg, mem, info);

      let fl = this._flight.get(me.team);
      if (fl && (rivalHas || this._tick > fl.until)) { this._flight.delete(me.team); fl = null; }
      if (fl && fl.id === me.id) {                       // soy el receptor: ataco la caída / el pase
        if (hyp(me.x - ball.x, me.y - ball.y) < (me.r + ball.r) * 3) return this._withBall(me, ctx, cfg, mem, info);
        const s = this._steer(me, fl.x, fl.y, ctx, { arrive: true, slowR: ctx.W * 0.04 });
        return mk(s.ix, s.iy, false, false, { target: { x: fl.x, y: fl.y }, positional: true, tag: 'receive' });
      }

      const chaser = this._chaser(ctx, rivalHas ? poss : this._predBall(ctx, 8), me.team);
      if (chaser === me.id) {
        if (rivalHas) return this._press(me, ctx, cfg, mem, poss);
        const d = hyp(me.x - ball.x, me.y - ball.y);
        const humanNear = ctx.mates.some((m) => !m.isBot && hyp(m.x - ball.x, m.y - ball.y) < d * 0.7);
        if (!ourHas && !fl && !humanNear) return this._withBall(me, ctx, cfg, mem, info);
      }

      const attacking = ourHas || !!fl || (!poss && ctx.depth(ball.x) > ctx.W * 0.5);
      let spot = this._relief(ctx, attacking, chaser).get(me.id) ||
        (attacking ? this._supportSpot(me, ctx, info) : this._defendSpot(me, ctx, info));
      for (const m of ctx.mates) {                       // no amontonarse
        const d = hyp(spot.x - m.x, spot.y - m.y), min = ctx.W * 0.07;
        if (d < min) { const v = norm(spot.x - m.x, spot.y - m.y); spot = { x: spot.x + v.x * (min - d), y: spot.y + v.y * (min - d) }; }
      }
      if (!attacking) spot = this._defensiveLimit(ctx, me, spot, info);
      return this._goTo(me, spot.x, spot.y, ctx, { role: info.role });
    }

    /**
     * Repliegue sin pelota: nunca más atrás del borde del área grande. Con el rival en ataque,
     * los defensores además se meten en la recta pelota → arco para tapar el tiro.
     */
    _defensiveLimit(ctx, me, spot, info) {
      const x = ctx.unDepth(Math.max(ctx.depth(spot.x), ctx.box.depth + me.r));
      let y = spot.y;
      const bd = ctx.depth(ctx.ball.x), sd = ctx.depth(x);
      if (info.role === 'DEF' && bd > sd && bd < ctx.W * 0.5) {
        const cy = ctx.ownGoal.cy;
        const yShot = cy + (ctx.ball.y - cy) * (sd / bd);
        const lane = this._plan(ctx).slots.get(me.id).lane;
        y = yShot + lane * ctx.H * 0.35;
      }
      return { x, y };
    }

    /** ¿El rival tiene la pelota o está más cerca de ella que nosotros? */
    _rivalAttacking(ctx) {
      // En un forcejeo (rival pegado a la pelota) también cuenta como ataque rival
      const range = ctx.ball.r + ctx.W * 0.025;
      if (ctx.rivals.some((r) => hyp(r.x - ctx.ball.x, r.y - ctx.ball.y) <= r.r + range)) return true;
      if (this._possessor(ctx)) return false;
      return this._nearestDist(ctx.rivals, ctx.ball) < this._nearestDist([ctx.me].concat(ctx.mates), ctx.ball);
    }

    /**
     * Red de seguridad para jugadores de campo: con el rival atacando no entran al área chica
     * ni caminan junto a la línea de fondo (cubre presión, inercia y superpoderes).
     */
    _holdLine(ctx, dec) {
      const me = ctx.me;
      if (Math.abs(me.y - ctx.ownGoal.cy) > ctx.box.halfH) return;
      const floor = ctx.box.smallDepth + me.r * 1.5;
      const next = ctx.depth(me.x + me.vx * 8);                 // anticipa la inercia
      if (Math.min(next, ctx.depth(me.x)) >= floor) return;
      if (!this._rivalAttacking(ctx)) return;
      if (ctx.depth(me.x) < floor) dec.ix = ctx.dir * 0.8;      // sale hacia adelante
      else if (dec.ix * ctx.dir < 0) dec.ix = 0;                // se planta
      dec.slide = false;
      const m = hyp(dec.ix, dec.iy);
      if (m > 1) { dec.ix /= m; dec.iy /= m; }
    }

    /** El bot de campo más cercano; solo cambia si otro está claramente mejor (evita titubeos). */
    _chaser(ctx, pt, team) {
      let best = null, bd = 1e9;
      const prev = this._chase.get(team);
      for (const p of this._plan(ctx).field) {
        if (!p.isBot || p.frozen) continue;
        const d = hyp(p.x - pt.x, p.y - pt.y) * (p.id === prev ? 0.82 : 1);
        if (d < bd) { bd = d; best = p.id; }
      }
      this._chase.set(team, best);
      return best;
    }

    /** Si un DEF/MID salió a presionar o subió, el compañero más próximo ocupa su hueco. */
    _relief(ctx, attacking, chaser) {
      const plan = this._plan(ctx), W = ctx.W;
      const zone = (p) => this._zoneSpot(ctx, plan.slots.get(p.id), attacking);
      const out = (p) => p.id === chaser || ctx.depth(p.x) > ctx.depth(zone(p).x) + W * 0.2;
      const covers = new Map();
      for (const line of ['DEF', 'MID']) {
        for (const h of plan.field) {
          if (plan.slots.get(h.id).line !== line || !out(h)) continue;
          const hole = zone(h);
          let best = null, bd = 1e9;
          for (const p of plan.field) {
            const l = plan.slots.get(p.id).line;
            if (p === h || !p.isBot || p.frozen || covers.has(p.id) || out(p) || (line === 'MID' && l === 'DEF')) continue;
            const d = hyp(p.x - hole.x, p.y - hole.y) + (l === line ? W * 0.08 : 0);
            if (d < bd) { bd = d; best = p; }
          }
          if (best) covers.set(best.id, hole);
        }
      }
      return covers;
    }

    /** Zona de cada puesto: el bloque sube, baja y bascula con la pelota. */
    _zoneSpot(ctx, slot, attacking) {
      const W = ctx.W, H = ctx.H, b = this._predBall(ctx, 8);
      const f = clamp(ctx.depth(b.x) / W, 0, 1);
      const L = { DEF: [0.11, 0.46, 0.08, 0.60], MID: [0.24, 0.52, 0.18, 0.76], FWD: [0.46, 0.44, 0.42, 0.88] }[slot.line];
      const d = clamp(L[0] + L[1] * f + (attacking ? 0.05 : -0.04) + ctx.tacticBias * 0.6, L[2], L[3]);
      const y = ctx.cy + slot.lane * H * (attacking ? 1.15 : 0.75) + (b.y - ctx.cy) * (attacking ? 0.22 : 0.4);
      return this._clampField(ctx, ctx.unDepth(d * W), y);
    }

    _defendSpot(me, ctx) { return this._zoneSpot(ctx, this._plan(ctx).slots.get(me.id), false); }

    _supportSpot(me, ctx) {
      const slot = this._plan(ctx).slots.get(me.id), ball = ctx.ball, W = ctx.W, H = ctx.H;
      const wideBall = Math.abs(ball.y - ctx.cy) > H * 0.24 && ctx.depth(ball.x) > W * 0.62;
      const side = ball.y >= ctx.cy ? 1 : -1;
      if (wideBall && slot.line === 'FWD' && slot.lane * side <= 0.05)   // pelota en banda: atacar el área para el centro
        return this._clampField(ctx, ctx.unDepth(W * 0.87), ctx.cy + (slot.lane ? -side : side * 0.3) * H * 0.11);
      const z = this._zoneSpot(ctx, slot, true);
      return slot.line === 'DEF' ? z : this._openSpot(ctx, me, z.x, z.y, H * 0.08);
    }

    /** Presión: el más cercano al poseedor rival embiste la pelota (sin rodeos); barrida en Realista. */
    _press(me, ctx, cfg, mem, carrier) {
      const ball = ctx.ball;
      const sl = this._slideCheck(me, ctx, cfg, mem, carrier);
      if (sl) return sl;
      const og = norm(ctx.ownX - ball.x, ctx.ownGoal.cy - ball.y);
      const strike = () => this._strike(me, { x: ctx.oppX, y: ctx.oppGoal.cy }, ctx, cfg, mem,
        { direct: true, kick: true, kickOk: (b) => b.x * og.x + b.y * og.y < 0.35 }, 'tackle');

      // Anticipación: punto de intercepción adelantado hacia donde avanza el portador, corrido hacia nuestro arco (tapa su línea de avance/remate)
      const lead = cfg.precise ? 7 : 4;
      const toGoal = norm(ctx.ownX - (carrier.x + carrier.vx * lead), ctx.ownGoal.cy - (carrier.y + carrier.vy * lead));
      const shift = ctx.W * 0.018;
      const ip = this._clampField(ctx, carrier.x + carrier.vx * lead + toGoal.x * shift, carrier.y + carrier.vy * lead + toGoal.y * shift);
      // Límite de retroceso (línea de penal): espera de frente, sobre la recta atacante → arco
      const stopD = ctx.W * 0.11, cd = ctx.depth(carrier.x);
      if (ctx.depth(ip.x) < stopD && cd > stopD) {
        const t = (cd - stopD) / cd;
        ip.x = ctx.unDepth(stopD);
        ip.y = carrier.y + (ctx.ownGoal.cy - carrier.y) * t;
      }

      // normal/hard: portador en nuestra mitad o cargando Power Shot → cierre directo y a máxima velocidad
      const aggr = cfg !== DIFFICULTY.easy &&
        (ctx.depth(ball.x) < ctx.W * 0.52 || (ctx.powerHolderId != null && ctx.powerHolderId === carrier.id));
      const dBall = hyp(me.x - ball.x, me.y - ball.y);
      if (dBall <= ctx.cutDist * 1.4) return strike();                  // ya está encima: embiste la pelota
      const s = this._steer(me, ip.x, ip.y, ctx, { arrive: !aggr });
      return mk(s.ix, s.iy, false, false, { target: ip, tag: 'tackle', direct: aggr });
    }

    /** Con la pelota: remate, centro, pase/pared, despeje o conducción (decisión con histéresis por dificultad). */
    _withBall(me, ctx, cfg, mem, info) {
      const ball = ctx.ball, W = ctx.W, H = ctx.H, cy = ctx.cy;
      const dGoal = hyp(ball.x - ctx.oppX, ball.y - ctx.oppGoal.cy);
      const bd = ctx.depth(ball.x);
      const rivalD = this._nearestDist(ctx.rivals, ball);
      const pressured = rivalD < ctx.pressR;
      const side = ball.y >= cy ? 1 : -1;
      const spHold = ctx.specialHolderId != null && ctx.specialHolderId === me.id;   // Special Shot activo: remata de inmediato

      const inOwnArea = bd < ctx.box.depth * 1.15 && Math.abs(ball.y - ctx.ownGoal.cy) < ctx.box.halfH * 1.15;
      let loft = 0, mateId = null;   // altura y receptor de la acción evaluada

      const A = {
        shot: () => (dGoal < Math.max(ctx.shootRange * (1 + ctx.tacticBias * 0.9) * cfg.shootMul, spHold ? ctx.shootRange * 1.4 : 0) ? this._shotTarget(ball.x, ball.y, ctx, mem) : null),
        cross: () => {
          if (!(Math.abs(ball.y - cy) > H * 0.24 && bd > W * 0.70)) return null;
          let best = null, bs = -1e9;
          for (const m of ctx.mates) {
            const entering = ctx.depth(m.x) > W * 0.76 || (ctx.depth(m.x) > W * 0.66 && m.vx * ctx.dir > 0);
            if (m.frozen || !entering || Math.abs(m.y - cy) > H * 0.30) continue;
            const s = Math.min(this._nearestDist(ctx.rivals, m), W * 0.15) + (m.isBot ? 0 : W * 0.05);
            if (s > bs) { bs = s; best = m; }
          }
          if (!best) return null;
          loft = 6; mateId = best.id;
          return this._clampField(ctx, best.x + best.vx * 18, best.y + best.vy * 18);
        },
        clear: () => {
          if (!(inOwnArea && rivalD < ctx.pressR * 1.4)) return null;
          loft = 5.5;
          return { x: ctx.unDepth(W * 0.55), y: cy + side * H * 0.48 };
        },
        pass: () => {
          if (!mem.passRoll && !pressured) return null;               // en fácil no siempre lo ve
          // Primero hacia adelante; con presión también vale un apoyo lateral o atrás
          const p = this._bestPass(me, ctx, cfg, ball.x, ball.y, { minProgress: W * 0.06, minFree: W * 0.09, prefer: mem.passMate }) ||
            (pressured ? this._bestPass(me, ctx, cfg, ball.x, ball.y, { minProgress: -W * 0.22, prefer: mem.passMate }) : null);
          if (!p) return null;
          mem.passMate = mateId = p.mate.id;
          return p.target;
        },
        wall: () => {
          if (!cfg.wallBounce || !pressured) return null;
          if (Math.min(ball.y - ctx.T, ctx.B - ball.y) >= H * 0.09) return null;
          const wallY = ball.y - ctx.T < ctx.B - ball.y ? ctx.T : ctx.B;
          const py = ball.y + (cy - ball.y) * 0.4;
          return { x: ball.x + ctx.dir * W * 0.30, y: 2 * wallY - py };
        },
        forward: () => (pressured && rivalD < (me.r + ball.r) * 2.2 ? { x: ctx.oppX, y: ctx.oppGoal.cy } : null),
        dribble: () => this._dribbleTarget(ctx)
      };
      const order = ['clear', 'shot', 'cross', 'pass', 'wall', 'forward', 'dribble'];

      let pick = null;
      for (const t of order) { const tg = A[t](); if (tg) { pick = { tag: t, target: tg }; break; } }
      // Compromiso: mantiene la acción elegida durante el tiempo de reacción (salvo que aparezca un remate)
      if (mem.act && mem.act !== 'dribble' && mem.age < mem.actUntil && pick.tag !== 'shot' && pick.tag !== 'clear' && mem.act !== pick.tag) {
        const tg = A[mem.act]();
        if (tg) pick = { tag: mem.act, target: tg };
      }
      if (mem.act !== pick.tag) { mem.act = pick.tag; mem.actUntil = mem.age + mem.reactTicks; }

      loft = 0; mateId = null;
      A[pick.tag]();   // deja loft / mateId correspondientes a la acción elegida
      const o = pick.tag === 'dribble' ? { kick: false, soft: true } : { kick: true };
      const r = this._strike(me, pick.target, ctx, cfg, mem, o, pick.tag);
      if (pick.tag === 'cross' || pick.tag === 'clear') r.meta.loft = loft;
      if (pick.tag === 'cross' || pick.tag === 'pass') r.meta.mateId = mateId;
      return r;
    }

    _dribbleTarget(ctx) {
      const ball = ctx.ball;
      const base = Math.atan2(ctx.oppGoal.cy - ball.y, ctx.oppX - ball.x);
      let best = null, bs = -1e9;
      for (const da of [-0.45, 0, 0.45]) {
        const a = base + da;
        const p = this._clampField(ctx, ball.x + Math.cos(a) * ctx.W * 0.14, ball.y + Math.sin(a) * ctx.W * 0.14);
        const s = Math.min(this._nearestDist(ctx.rivals, p), ctx.W * 0.2) - Math.abs(da) * ctx.W * 0.03;
        if (s > bs) { bs = s; best = { x: ball.x + Math.cos(a) * ctx.W * 0.4, y: ball.y + Math.sin(a) * ctx.W * 0.4 }; }
      }
      return best;
    }

    // -------------------------------------------------------------------------
    // Arquero
    // -------------------------------------------------------------------------
    _gkStance(me, ctx) {
      const g = ctx.ownGoal, ball = ctx.ball;
      const lineD = me.r * 1.2 + ctx.W * 0.008;
      // Sobre la línea; con la pelota cerca se adelanta, sin pasar del área chica
      const near = clamp((ctx.W * 0.45 - ctx.depth(ball.x)) / (ctx.W * 0.25), 0, 1);
      let d = lineD + Math.max(0, ctx.box.smallDepth * 0.85 - lineD) * near;
      d = Math.max(lineD, Math.min(d, ctx.depth(ball.x) - (me.r + ball.r) * 2));
      const bd = Math.max(ctx.depth(ball.x), d + 1);
      const k = clamp((d / bd) * 2.2, 0, 1);
      const pad = Math.min(me.r * 0.6, g.h * 0.4);
      const y = clamp(g.cy + (ball.y - g.cy) * k, g.top + pad, g.bottom - pad);
      const s = this._steer(me, ctx.unDepth(d), y, ctx, { arrive: true, dead: ctx.deadzone * 0.7 });
      return mk(s.ix, s.iy, false, false, { target: { x: ctx.unDepth(d), y }, positional: true, tag: 'gk-hold' });
    }

    /**
     * Atacante en mano a mano (última opción): rival con la pelota dominada, dentro del área grande
     * y sin ningún compañero entre él y los dos palos. Si no se cumple todo, devuelve null.
     */
    _gkThreat(me, ctx, rushing) {
      const ball = ctx.ball, W = ctx.W, g = ctx.ownGoal, box = ctx.box;
      const c = this._possessor(ctx);
      if (!c || c.team === me.team) return null;
      if (!(ctx.depth(c.x) < box.depth && Math.abs(c.y - g.cy) < box.halfH)) return null;
      // Dominada: la pelota acompaña al atacante (si sale despedida es un tiro, no un mano a mano)
      if (hyp(ball.vx - c.vx, ball.vy - c.vy) > W * (rushing ? 0.008 : 0.005)) return null;
      const cd = Math.max(ctx.depth(c.x), 1);
      const covered = ctx.mates.some((m) => {
        if (m.frozen) return false;
        const md = ctx.depth(m.x);
        if (md >= cd || md < 0) return false;
        const t = (cd - md) / cd;                        // cono atacante → palos
        const margin = m.r + ctx.ball.r + ctx.H * 0.015;
        return m.y >= c.y + (g.top - c.y) * t - margin && m.y <= c.y + (g.bottom - c.y) * t + margin;
      });
      return covered ? null : c;
    }

    _goalkeeper(me, ctx, cfg, mem, info) {
      const ball = ctx.ball, W = ctx.W, H = ctx.H, dir = ctx.dir;
      const g = ctx.ownGoal, box = ctx.box;
      const contact = me.r + ball.r;
      const reach = contact + ctx.kickReach;
      const dBall = hyp(me.x - ball.x, me.y - ball.y);
      const bs = hyp(ball.vx, ball.vy);
      const bd = ctx.depth(ball.x);
      const toward = -ball.vx * dir;                              // velocidad hacia nuestro arco
      const inArea = (p) => ctx.depth(p.x) < box.depth && Math.abs(p.y - g.cy) < box.halfH;

      // 1) Mano a mano (solo como último recurso). Se evalúa antes que el atajo porque
      //    un atacante que conduce hacia el arco no es un tiro.
      const carrier = this._gkThreat(me, ctx, mem.gkAdv != null);
      if (carrier) return this._gkOneOnOne(me, ctx, cfg, mem, carrier);
      mem.gkAdv = null;

      // 2) Atajar: en CADA frame, mientras la pelota avance hacia el arco, proyecta la intersección con la línea de gol
      if (toward > W * 0.0008 && bd > 0) {
        const t = bd / toward;
        const yLine = reflect(ball.y + ball.vy * t, ctx.T + ball.r, ctx.B - ball.r);
        if (yLine > g.top - ball.r * 2 && yLine < g.bottom + ball.r * 2) {
          const targetY = clamp(yLine, g.top, g.bottom);
          const goalX = ctx.unDepth(me.r * 0.6);                 // sobre la línea de gol (cuerpo apenas adentro)
          const s = this._steer(me, goalX, targetY, ctx, { arrive: false, dead: 1.5 });   // directo, a máxima velocidad
          const kick = dBall <= me.r + ball.r + 12;              // radio de alcance del atajo
          return mk(s.ix, s.iy, kick, false, { target: { x: goalX, y: targetY }, tag: 'save', hasBall: kick });
        }
      }

      // 3) Pelota suelta en el área o en nuestro poder → distribuir
      const nearestRival = this._nearestDist(ctx.rivals, ball);
      const loose = bs < W * 0.004 || dBall <= reach * 1.5;
      if (inArea(ball) && loose && dBall < nearestRival) return this._gkDistribute(me, ctx, cfg, mem);
      mem.gkHold = -1;

      // 4) Anticipar centros: pelota en banda cerca de nuestro fondo
      if ((Math.abs(ball.y - ctx.cy) > H * 0.30) && bd < W * 0.30) {
        const y = clamp(g.cy + (ball.y - g.cy) * 0.3, g.top - g.h * 0.2, g.bottom + g.h * 0.2);
        return this._goTo(me, ctx.unDepth(box.smallDepth + me.r), y, ctx, { tag: 'gk-cross' });
      }
      // 5) Línea de arco
      return this._gkStance(me, ctx);
    }

    /**
     * Mano a mano: el arquero SIEMPRE se mantiene sobre la recta pelota → centro del arco.
     *  - Nunca se perfila detrás de la pelota ni rodea al atacante.
     *  - Avanza de a pasos (mem.gkAdv = distancia al centro del arco sobre la recta) para achicar el ángulo, sin pasarse de largo.
     *  - kick: true apenas la pelota entra en su radio de alcance (bot.r + ball.r + 12).
     *  - slide: solo de frente y a quemarropa (dist <= bot.r + ball.r + 18), apuntando al centro de la pelota.
     */
    _gkOneOnOne(me, ctx, cfg, mem, carrier) {
      const ball = ctx.ball, W = ctx.W, g = ctx.ownGoal, box = ctx.box;
      const contact = me.r + ball.r;
      const gx = ctx.ownX, gy = g.cy;
      const dBall = hyp(me.x - ball.x, me.y - ball.y);

      // Recta pelota → centro del arco (con una mínima anticipación de la pelota)
      const pb = this._predBall(ctx, 2);
      const v = norm(gx - pb.x, gy - pb.y);                       // de la pelota hacia el arco
      const D = v.d;                                               // distancia pelota ↔ centro del arco
      const lineD = me.r * 1.2 + W * 0.008;
      const maxKd = Math.max(lineD, D - (contact + ctx.gap));      // nunca más allá de la pelota (sin pasarse de largo)

      // Distancia deseada del arquero al centro del arco: achica el ángulo; a quemarropa se pega a la pelota
      const close = dBall < W * 0.09 || D < box.depth;
      let want = close ? maxKd : Math.min(D * 0.5, maxKd);
      want = clamp(want, lineD, maxKd);

      // Avance paso a paso (retroceder es inmediato)
      const myKd = clamp(hyp(me.x - gx, me.y - gy), lineD, box.depth * 2);
      if (mem.gkAdv == null) mem.gkAdv = myKd;
      const step = Math.max(ctx.vmax * 1.4, W * 0.0052);
      mem.gkAdv += clamp(want - mem.gkAdv, -step * 4, step);
      mem.gkAdv = Math.min(mem.gkAdv, maxKd);

      // Punto estrictamente sobre la bisectriz: arco ← keeper ← pelota
      const tp = this._clampField(ctx, gx - v.x * mem.gkAdv, gy - v.y * mem.gkAdv);
      const s = this._steer(me, tp.x, tp.y, ctx, { arrive: true, dead: ctx.deadzone * 0.5 });

      // Patada de atajo apenas la pelota entra en el radio de alcance
      const kick = dBall <= me.r + ball.r + 12;

      // Barrida: solo de frente y a quemarropa, interpuesto en la recta pelota→arco
      let slide = false, ix = s.ix, iy = s.iy;
      if (this._slideAllowed(me, cfg, ctx) && dBall <= contact + 18 && dBall > 1e-6) {
        const bv = norm(gx - ball.x, gy - ball.y);                 // pelota → arco
        const wx = me.x - ball.x, wy = me.y - ball.y;
        const along = wx * bv.x + wy * bv.y;                       // >0: el arquero está entre la pelota y el arco
        const perp = Math.abs(wx * bv.y - wy * bv.x);              // desvío respecto de la recta
        if (along > 0 && perp <= contact * 0.6 && ctx.depth(ball.x) >= ctx.depth(me.x)) {
          const dv = norm(ball.x - me.x, ball.y - me.y);           // directo al centro de la pelota (hacia afuera del arco)
          ix = dv.x; iy = dv.y; slide = true;
        }
      }
      return mk(ix, iy, kick, slide, { target: tp, positional: !kick && !slide, tag: slide ? 'gk-slide' : 'gk-rush', hasBall: kick });
    }

    _gkClearTarget(me, ctx) {
      const ball = ctx.ball, W = ctx.W, H = ctx.H, g = ctx.ownGoal;
      let side = ball.y - g.cy;
      if (Math.abs(side) < 1) side = me.y - g.cy || 1;
      side = side >= 0 ? 1 : -1;                                  // mismo lado: nunca cruza por el centro del área
      return { x: ctx.unDepth(W * 0.38), y: ctx.cy + side * (H * 0.5 - H * 0.03) };
    }

    /** Salida del arquero: corto a un defensor libre; si están marcados, pelotazo alto a mitad de cancha. */
    _gkPick(me, ctx, cfg) {
      const ball = ctx.ball, W = ctx.W, all = ctx.mates;
      ctx.mates = all.filter((m) => ctx.depth(m.x) < W * 0.40);
      const short = this._bestPass(me, ctx, cfg, ball.x, ball.y, { noThrough: true, minFree: W * 0.11 });
      ctx.mates = all;
      if (short) return { target: short.target, id: short.mate.id, loft: 0 };
      let best = null, bs = -1e9;
      for (const m of all) {
        const d = ctx.depth(m.x), free = this._nearestDist(ctx.rivals, m);
        if (m.frozen || d < W * 0.34 || d > W * 0.82 || free < W * 0.06) continue;
        const s = Math.min(free, W * 0.2) - Math.abs(d - W * 0.55) * 0.3;
        if (s > bs) { bs = s; best = m; }
      }
      return best ? { target: this._clampField(ctx, best.x + best.vx * 20, best.y + best.vy * 20), id: best.id, loft: 7.2 } : null;
    }

    _gkDistribute(me, ctx, cfg, mem) {
      const ball = ctx.ball;
      const pressure = Math.min(this._nearestDist(ctx.rivals, me), this._nearestDist(ctx.rivals, ball)) < ctx.W * 0.10;
      const pick = this._gkPick(me, ctx, cfg);
      if (mem.gkHold < 0) mem.gkHold = mem.age;
      const clear = !pick && (pressure || mem.age - mem.gkHold > 100);
      const target = pick ? pick.target : this._gkClearTarget(me, ctx);
      if (pick || clear) {
        const r = this._strike(me, target, ctx, cfg, mem, { kick: true }, clear ? 'clear' : pick.loft ? 'gk-long' : 'gk-short');
        r.meta.loft = clear ? 6.5 : pick.loft;
        if (pick) r.meta.mateId = pick.id;
        return r;
      }
      const dv = norm(target.x - ball.x, target.y - ball.y), k = me.r + ball.r + ctx.gap * 2;
      return this._goTo(me, ball.x - dv.x * k, ball.y - dv.y * k, ctx, { tag: 'gk-wait' });
    }

    /** El arquero nunca sale de su área. */
    _keepInArea(ctx, dec) {
      const me = ctx.me, box = ctx.box, off = me.y - ctx.ownGoal.cy;
      if (ctx.depth(me.x) > box.depth * 0.92 && dec.ix * ctx.dir > -0.5) { dec.ix = -ctx.dir; dec.slide = false; }
      if (Math.abs(off) > box.halfH && dec.iy * Math.sign(off) > -0.5) { dec.iy = -Math.sign(off); dec.slide = false; }
    }

    /** Carga (0..1) para que un balón alto caiga a `dist` (inversa de la fuerza de chargedShot en index.html). */
    _loftCharge(dist, vz) {
      const frames = 2 * vz / 0.32;                                     // tiempo en el aire con GRAV = 0.32
      const m = dist / (((1 - Math.pow(0.99, frames)) / 0.01) * 1.1) / 9; // KS = 9
      const c = m < 0.95 ? (m - 0.75) / 0.65 : 0.3 + 0.7 * Math.pow((m - 0.95) / 1.6, 1 / 1.35);
      return clamp(c, 0.15, 0.76);                                       // sin entrar en la zona de desvío
    }

    // -------------------------------------------------------------------------
    // Balón parado: lateral, córner, tiro libre, saque de arco
    // -------------------------------------------------------------------------
    _setPieceLogic(me, ctx, cfg, mem, info, sp) {
      const ball = ctx.ball;
      const sig = sp.type + '|' + sp.team + '|' + Math.round(ball.x) + '|' + Math.round(ball.y) + '|' + (sp.botTake ? 1 : 0);
      if (mem.spSig !== sig) {
        mem.spSig = sig; mem.spStart = mem.age;
        mem.spReady = null; mem.spMate = null; mem.spSpot = null;
        mem.spWait = 50 + Math.floor(this.rng() * 16);                       // ~50-65 ticks (≈1 s) de espera
        mem.spAim = (this.rng() * 2 - 1) * cfg.aim * DEG * 0.5;              // error de puntería fijo durante el saque
      }
      const weTake = sp.team === me.team;
      // botTake solo rige en tiro libre / córner (alternancia del Modo Carrera). El lateral lo saca SIEMPRE el más cercano (humano o bot).
      const bt = (sp.type === 'free_kick' || sp.type === 'corner') ? !!sp.botTake : false;

      if (weTake) {
        const team = [me].concat(ctx.mates);
        const nearest = (list) => {
          let best = null, nd = 1e9;
          for (const q of list) { if (q.frozen) continue; const d = hyp(q.x - ball.x, q.y - ball.y); if (d < nd) { nd = d; best = q; } }
          return best;
        };
        let exec = null;
        if (sp.executorId != null) {                                        // ejecutante designado por el juego (humano o bot)
          const c = team.find((p) => p.id === sp.executorId) || null;
          if (c && !(bt && !c.isBot)) exec = c;                             // botTake=true: solo vale si es un bot
        }
        if (!exec && sp.type === 'goal_kick') exec = ctx.teamBots.find((b) => b.id === this._plan(ctx).gk) || ctx.teamBots[0];
        if (!exec && sp.type === 'throw_in') exec = nearest(team);          // lateral: el más cercano; si es humano, los bots NO sacan
        if (!exec) {                                                        // el bot más cercano a la pelota
          let bd = 1e9;
          for (const b of (info.fieldBots.length ? info.fieldBots : ctx.teamBots)) { const d = hyp(b.x - ball.x, b.y - ball.y); if (d < bd) { bd = d; exec = b; } }
          if (!sp.botTake) {                                                // "Que lo ejecute otro pateador" (Carrera): sin override humano
            for (const m of ctx.mates) {                                    // un humano claramente encima de la pelota la saca él
              if (m.isBot || m.frozen) continue;
              const d = hyp(m.x - ball.x, m.y - ball.y);
              if (d < bd * 0.6 && d < ctx.W * 0.08) exec = m;
            }
          }
        }
        if (exec === me) return this._spExecute(me, ctx, cfg, mem, sp);
        if (info.isGK) return this._gkStance(me, ctx);
        const supporters = info.fieldBots.filter((b) => b !== exec);
        return this._throwClear(ctx, sp, this._spSupport(me, ctx, info, sp, supporters, mem));
      }
      if (info.isGK) return this._gkStance(me, ctx);
      return this._throwClear(ctx, sp, this._spDefend(me, ctx, info, sp));
    }

    /** Margen mínimo hacia adentro de la banda para todos los que no sacan. */
    _throwMargin(ctx) { return Math.max(ctx.H * 0.07, (ctx.me.r + ctx.ball.r) * 2.5); }

    /** Lateral: lleva un punto hacia adentro de la cancha y lejos del sacador. */
    _throwSpot(ctx, p) {
      const ball = ctx.ball, ln = this._spLineN(ctx, ball, 'throw_in');
      const lineY = ln.ny > 0 ? ctx.T : ctx.B, margin = this._throwMargin(ctx);
      const min = ctx.W * 0.11;
      const q = { x: p.x, y: p.y };
      if ((q.y - lineY) * ln.ny < margin) q.y = lineY + ln.ny * margin;
      if (hyp(q.x - ball.x, q.y - ball.y) < min) {             // se aleja en x o hacia adentro, nunca hacia la banda
        const dx = clamp(q.x - ball.x, -min, min);
        q.y = ball.y + ln.ny * Math.max((q.y - ball.y) * ln.ny, Math.sqrt(min * min - dx * dx));
      }
      return this._clampField(ctx, q.x, q.y);
    }

    /** Lateral: si un no ejecutante está sobre la banda o encima del saque, primero sale de ahí. */
    _throwClear(ctx, sp, dec) {
      if (sp.type !== 'throw_in') return dec;
      const me = ctx.me, ball = ctx.ball, ln = this._spLineN(ctx, ball, 'throw_in');
      const lineY = ln.ny > 0 ? ctx.T : ctx.B;
      const onLine = (me.y - lineY) * ln.ny < this._throwMargin(ctx) * 0.8;
      const tooClose = hyp(me.x - ball.x, me.y - ball.y) < ctx.W * 0.10;
      if (!onLine && !tooClose) return dec;
      const side = me.x >= ball.x ? 1 : -1;
      const v = norm(tooClose ? side * 0.7 : dec.ix * 0.5, ln.ny);
      dec.ix = v.x; dec.iy = v.y; dec.kick = false; dec.slide = false;
      return dec;
    }

    _leadPoint(m, ctx, cfg) {
      const lead = cfg.precise ? 8 : (cfg.predict > 6 ? 5 : 0);
      return this._clampField(ctx, m.x + m.vx * lead, m.y + m.vy * lead);
    }

    /** Compañero más libre/desmarcado (línea de pase limpia, progreso y distancia razonable). Siempre devuelve alguno si existe. */
    _spMateTarget(me, ctx, cfg, mem, sp, pool) {
      const ball = ctx.ball, W = ctx.W;
      const progW = sp.type === 'kickoff' ? 0.05 : 0.25;
      let best = null, bs = -1e9;
      for (const m of (pool || ctx.mates)) {
        if (m.frozen) continue;
        const free = Math.min(this._nearestDist(ctx.rivals, m), W * 0.22);
        const lane = this._laneClear(ball.x, ball.y, m.x, m.y, ctx, ctx.laneR, me.r + ball.r) ? W * 0.10 : 0;
        const prog = clamp(ctx.depth(m.x) - ctx.depth(ball.x), -W * 0.3, W * 0.3) * progW;
        const d = hyp(m.x - ball.x, m.y - ball.y);
        const sc = free + lane + prog - Math.abs(d - W * 0.2) * 0.3 + (mem.spMate === m.id ? W * 0.1 : 0);
        if (sc > bs) { bs = sc; best = m; }
      }
      if (!best) return null;
      mem.spMate = best.id;
      return this._leadPoint(best, ctx, cfg);
    }

    /** Córner: mejor compañero dentro/borde del área rival; si todos están marcados, centro del área rival. */
    _spCornerTarget(me, ctx, cfg, mem, sp) {
      const ball = ctx.ball, W = ctx.W, H = ctx.H;
      const center = { x: ctx.unDepth(W * 0.90), y: ctx.cy };
      const hr = this._humanRunner(ctx);                                    // humano de su equipo entrando al área: centro a su desmarque
      if (hr) { mem.spMate = hr.id; return this._leadPoint(hr, ctx, cfg); }
      const inBox = ctx.mates.filter((m) => !m.frozen && ctx.depth(m.x) > W * 0.78 && Math.abs(m.y - ctx.cy) < H * 0.32);
      if (inBox.length) {
        let best = null, bs = -1e9, bf = 0;
        for (const m of inBox) {
          const free = Math.min(this._nearestDist(ctx.rivals, m), W * 0.22);
          const lane = this._laneClear(ball.x, ball.y, m.x, m.y, ctx, ctx.laneR, me.r + ball.r) ? W * 0.06 : 0;
          const sc = free + lane - hyp(m.x - center.x, m.y - center.y) * 0.1 + (mem.spMate === m.id ? W * 0.1 : 0);
          if (sc > bs) { bs = sc; best = m; bf = free; }
        }
        if (best && bf >= W * 0.04) { mem.spMate = best.id; return this._leadPoint(best, ctx, cfg); }
        return center;                                                      // todos marcados
      }
      return this._spMateTarget(me, ctx, cfg, mem, sp) || center;
    }

    _spTarget(me, ctx, cfg, mem, sp) {
      const ball = ctx.ball, W = ctx.W;
      const dGoal = hyp(ball.x - ctx.oppX, ball.y - ctx.oppGoal.cy);
      let t = null;
      if (sp.type === 'corner') t = this._spCornerTarget(me, ctx, cfg, mem, sp);
      else {
        if (sp.type === 'free_kick' && dGoal < ctx.shootRange * 0.9) t = this._shotTarget(ball.x, ball.y, ctx, mem);
        if (!t && sp.type === 'goal_kick') { const p = this._gkPick(me, ctx, cfg); if (p) t = p.target; }
        if (!t) {
          const ln = this._spLineN(ctx, ball, sp.type);
          let pool;
          if (ln) pool = ctx.mates.filter((m) => this._spInOk(norm(m.x - ball.x, m.y - ball.y), ln, 0.3));   // solo hacia adentro de la cancha
          t = this._spMateTarget(me, ctx, cfg, mem, sp, pool && pool.length ? pool : undefined);
        }
      }
      if (!t) {                                                             // sin compañeros: avanza hacia el medio
        const d = clamp(ctx.depth(ball.x) + W * 0.3, W * 0.3, W * 0.9);
        t = { x: ctx.unDepth(d), y: ctx.cy + (ball.y - ctx.cy) * 0.4 };
      }
      return t;
    }

    /** Pelota pegada a una línea: no se puede golpear "desde atrás" → apunta al rebote en la pared (decisión fija, sin parpadeo). */
    _spMirror(tg, ctx, ball) {
      const t = { x: tg.x, y: tg.y }, m = ctx.H * 0.02 + 8;
      if (ball.x - ctx.L < m) t.x = 2 * ctx.L - t.x; else if (ctx.R - ball.x < m) t.x = 2 * ctx.R - t.x;
      if (ball.y - ctx.T < m) t.y = 2 * ctx.T - t.y; else if (ctx.B - ball.y < m) t.y = 2 * ctx.B - t.y;
      return t;
    }

    /** Si la pelota está pegada a una banda/línea de fondo (lateral, córner), devuelve la normal hacia el interior de la cancha. */
    _spLineN(ctx, ball, type) {
      if (type === 'throw_in') return { nx: 0, ny: ball.y < ctx.cy ? 1 : -1 };   // lateral: siempre la banda más cercana
      const m = ctx.H * 0.02 + 8;
      const nx = ball.x - ctx.L < m ? 1 : ctx.R - ball.x < m ? -1 : 0;
      const ny = ball.y - ctx.T < m ? 1 : ctx.B - ball.y < m ? -1 : 0;
      return nx || ny ? { nx, ny } : null;
    }

    /** ¿La dirección v apunta hacia el interior de la cancha (todas las componentes de la normal con al menos `min`)? */
    _spInOk(v, ln, min) {
      if (!ln) return true;
      min = min != null ? min : 0.2;
      return (!ln.nx || v.x * ln.nx >= min) && (!ln.ny || v.y * ln.ny >= min);
    }

    /** Fuerza que la dirección de saque tenga componente hacia adentro (nunca hacia el borde exterior ni rebotando en la pared). */
    _spInDir(v, ln, min) {
      if (!ln) return v;
      const mn = min != null ? min : (ln.nx && ln.ny ? 0.4 : 0.5);
      let x = v.x, y = v.y;
      if (ln.nx && x * ln.nx < mn) x = ln.nx * mn;
      if (ln.ny && y * ln.ny < mn) y = ln.ny * mn;
      const n = norm(x, y);
      return { x: n.x, y: n.y };
    }

    /**
     * Saque sobre la línea (lateral / córner): el ejecutante se coloca POR FUERA de la banda o la esquina, detrás de la pelota
     * y mirando hacia el interior (sin _clampField), espera ~1 s y patea hacia un compañero desmarcado o el centro del área rival.
     * El juego le permite pisar esa zona exterior al equipo que saca (spFree).
     */
    _spExecuteOnLine(me, ctx, cfg, mem, sp, ln) {
      const ball = ctx.ball, W = ctx.W;
      const contact = me.r + ball.r;
      const dBall = hyp(me.x - ball.x, me.y - ball.y);
      const elapsed = mem.age - mem.spStart;
      const force = elapsed > 180;                                          // anti-atasco: sin espera ni error de puntería

      let tg;
      if (force) {
        let near = null, nd = 1e9;
        for (const m of ctx.mates) {
          if (m.frozen) continue;
          const d = hyp(m.x - ball.x, m.y - ball.y);
          if (d < nd && this._spInOk(norm(m.x - ball.x, m.y - ball.y), ln, 0.3)) { nd = d; near = m; }
        }
        tg = near ? { x: near.x, y: near.y } : { x: ctx.unDepth(W * 0.9), y: ctx.cy };
      } else tg = this._spTarget(me, ctx, cfg, mem, sp);

      let dv = norm(tg.x - ball.x, tg.y - ball.y);
      if (!force) dv = rot(dv, mem.spAim);                                   // error fijo durante todo el saque
      // En el lateral la componente hacia adentro es mayor: así el cuerpo del sacador queda entero fuera de la banda
      dv = this._spInDir(dv, ln, sp.type === 'throw_in' ? 0.75 : undefined);   // siempre hacia adentro

      // Punto de saque: detrás de la pelota respecto de la dirección de pase (queda fuera de la línea), sin clamp a la cancha
      const gs = contact + Math.min(W * 0.002, 3);
      const spot = { x: ball.x - dv.x * gs, y: ball.y - dv.y * gs };
      let tx = spot.x, ty = spot.y;
      const rx = me.x - ball.x, ry = me.y - ball.y;
      const along = rx * dv.x + ry * dv.y;
      const perp = -rx * dv.y + ry * dv.x;
      if (along > -contact * 0.5) {
        // del lado de la cancha: rodea la pelota con holgura, sin pasarle por encima
        const px = -dv.y, py = dv.x, sg = perp >= 0 ? 1 : -1;
        tx = ball.x + px * sg * contact * 2.2 - dv.x * contact * 0.9;
        ty = ball.y + py * sg * contact * 2.2 - dv.y * contact * 0.9;
      } else if (Math.abs(perp) > contact * 0.45) {
        // ya está atrás pero desalineado: se acomoda antes de acercarse
        tx = ball.x - dv.x * contact * 1.7;
        ty = ball.y - dv.y * contact * 1.7;
      }
      const s = this._steer(me, tx, ty, ctx, { arrive: true, dead: 1.5 });

      const bd = norm(ball.x - me.x, ball.y - me.y);
      const inRange = dBall <= contact + 5;
      const aimed = bd.x * dv.x + bd.y * dv.y >= Math.cos(Math.max(cfg.kickTol, 0.2)) && this._spInOk(bd, ln, 0.2);
      const still = hyp(me.vx, me.vy) < ctx.vmax * 0.3;
      if (inRange && aimed && still) { if (mem.spReady == null) mem.spReady = mem.age; }
      else if (dBall > contact + 12) mem.spReady = null;
      let kick = false;
      if (inRange && aimed && mem.spReady != null && (force || mem.age - mem.spReady >= mem.spWait)) kick = true;
      return mk(s.ix, s.iy, kick, false, {
        target: { x: tx, y: ty }, tag: force ? 'sp-force' : 'sp-approach', dv, dBall, contact,
        hasBall: dBall <= contact + ctx.kickReach * 2.5
      });
    }

    /**
     * Ejecutante: va directo a la pelota hasta quedar en contacto (dist <= r + ball.r + 5), se frena, espera ~50-65 ticks,
     * apunta al compañero más libre y patea. Fail-safe: a los 180 ticks fuerza kick:true hacia el compañero más cercano.
     */
    _spExecute(me, ctx, cfg, mem, sp) {
      const ball = ctx.ball, W = ctx.W;
      const contact = me.r + ball.r;
      const dBall = hyp(me.x - ball.x, me.y - ball.y);
      const elapsed = mem.age - mem.spStart;

      const ln = this._spLineN(ctx, ball, sp.type);                         // lateral / córner: sacar desde fuera de la línea, hacia adentro
      if (ln) return this._spExecuteOnLine(me, ctx, cfg, mem, sp, ln);

      if (elapsed > 180) {                                                  // anti-atasco
        let near = null, nd = 1e9;
        for (const m of ctx.mates) { if (m.frozen) continue; const d = hyp(m.x - ball.x, m.y - ball.y); if (d < nd) { nd = d; near = m; } }
        const tg = near ? { x: near.x, y: near.y } : { x: ctx.unDepth(W * 0.5), y: ctx.cy };
        const r = this._strike(me, this._spMirror(tg, ctx, ball), ctx, cfg, mem, { kick: true, forceKick: true, aimErr: 0 }, 'sp-force');
        r.kick = true;
        return r;
      }

      const target = this._spMirror(this._spTarget(me, ctx, cfg, mem, sp), ctx, ball);
      const r = this._strike(me, target, ctx, cfg, mem, { hold: true, kick: false, aimErr: mem.spAim }, 'sp-approach');
      const dv = r.meta.dv, bd = norm(ball.x - me.x, ball.y - me.y);
      const inRange = dBall <= contact + 5;
      const aimed = bd.x * dv.x + bd.y * dv.y >= Math.cos(Math.max(cfg.kickTol, 0.2));
      const still = hyp(me.vx, me.vy) < ctx.vmax * 0.3;
      if (inRange && aimed && still) { if (mem.spReady == null) mem.spReady = mem.age; }
      else if (dBall > contact + 12) mem.spReady = null;
      if (inRange && aimed && mem.spReady != null && mem.age - mem.spReady >= mem.spWait) r.kick = true;
      return r;
    }

    /** Laterales (y saque genérico): punto a 0.12–0.28·W de la pelota, separado de marcadores, con línea de pase limpia. */
    _spRingSpot(me, ctx, mem, k) {
      if (mem.spSpot && mem.age < mem.spSpotUntil) return mem.spSpot;
      const W = ctx.W, ball = ctx.ball;
      const inward = Math.atan2(ctx.cy - ball.y, (ctx.cx - ball.x) * 0.6 + ctx.dir * W * 0.1);
      const bias = [-0.6, 0.6, 0][k % 3];
      let best = null, bs = -1e9;
      for (const r of [0.12, 0.16, 0.20, 0.24, 0.28]) {
        for (const da of [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2]) {
          const a = inward + da;
          const p = this._clampField(ctx, ball.x + Math.cos(a) * r * W, ball.y + Math.sin(a) * r * W);
          const d = hyp(p.x - ball.x, p.y - ball.y);
          if (d < W * 0.12 || d > W * 0.28) continue;
          const free = Math.min(this._nearestDist(ctx.rivals, p), W * 0.2);
          const lane = this._laneClear(ball.x, ball.y, p.x, p.y, ctx, ctx.laneR, 0) ? W * 0.10 : -W * 0.10;
          const mm = this._nearestDist(ctx.mates, p);
          const pen = mm < W * 0.08 ? (W * 0.08 - mm) * 2 : 0;
          const prog = (ctx.depth(p.x) - ctx.depth(ball.x)) * 0.15;
          const sc = free + lane + prog - pen - Math.abs(da - bias) * W * 0.03;
          if (sc > bs) { bs = sc; best = p; }
        }
      }
      if (!best) best = this._clampField(ctx, ball.x + Math.cos(inward) * W * 0.2, ball.y + Math.sin(inward) * W * 0.2);
      mem.spSpot = best; mem.spSpotUntil = mem.age + mem.reactTicks * 3;
      return best;
    }

    /** Córner: 2–3 compañeros entran escalonados (punto penal, segundo palo, primer palo). */
    _spCornerSlot(me, ctx, k) {
      const W = ctx.W, ball = ctx.ball, g = ctx.oppGoal;
      const nearTop = Math.abs(ball.y - g.top) <= Math.abs(ball.y - g.bottom);
      const nearY = nearTop ? g.top : g.bottom, farY = nearTop ? g.bottom : g.top;
      const inset = me.r * 0.8, sgn = nearTop ? 1 : -1;
      const slots = [
        { x: ctx.unDepth(W * 0.86), y: ctx.cy },                 // punto penal
        { x: ctx.unDepth(W * 0.90), y: farY - sgn * inset },     // segundo palo
        { x: ctx.unDepth(W * 0.90), y: nearY + sgn * inset }     // primer palo
      ];
      return slots[k];
    }

    _spSupport(me, ctx, info, sp, supporters, mem) {
      const W = ctx.W, H = ctx.H, ball = ctx.ball;
      const k = Math.max(0, supporters.indexOf(me));
      if (sp.type === 'corner') {
        if (k < 3) { const s = this._spCornerSlot(me, ctx, k); return this._goTo(me, s.x, s.y, ctx, { tag: 'sp-box' }); }
        return this._goTo(me, ctx.unDepth(W * 0.70), ctx.cy + (ball.y > ctx.cy ? -1 : 1) * H * 0.12, ctx, { tag: 'sp-edge' });
      }
      if (sp.type === 'throw_in' || sp.type === 'generic') {
        let p = this._spRingSpot(me, ctx, mem, k);
        if (sp.type === 'throw_in') p = this._throwSpot(ctx, p);
        return this._goTo(me, p.x, p.y, ctx, { tag: 'sp-open' });
      }
      if (sp.type === 'kickoff') {                               // se mantienen en su mitad
        const side = k % 2 ? 1 : -1;
        const p = this._openSpot(ctx, me, ctx.unDepth(W * (0.30 + 0.06 * k)), ctx.cy + side * H * 0.16, H * 0.06);
        return this._goTo(me, p.x, p.y, ctx, { tag: 'sp-kickoff' });
      }
      const nearRivalGoal = hyp(ball.x - ctx.oppX, ball.y - ctx.oppGoal.cy) < W * 0.35;
      const ys = [-0.10, 0.10, 0, -0.2, 0.2];
      if (sp.type === 'free_kick' && nearRivalGoal) {
        if (info.role === 'MID' || info.solo) return this._goTo(me, ctx.unDepth(W * 0.70), ctx.cy + (ball.y > ctx.cy ? -1 : 1) * H * 0.12, ctx, { tag: 'sp-edge' });
        if (info.role === 'DEF') return this._goTo(me, ctx.unDepth(W * 0.55), ctx.cy, ctx, { tag: 'sp-back' });
        const p = this._openSpot(ctx, me, ctx.unDepth(W * 0.88), ctx.cy + ys[info.fieldIdx % ys.length] * H, H * 0.04);
        return this._goTo(me, p.x, p.y, ctx, { tag: 'sp-box' });
      }
      if (sp.type === 'goal_kick') {
        const side = info.fieldIdx % 2 ? 1 : -1;
        const p = this._openSpot(ctx, me, ctx.unDepth(W * (0.28 + 0.12 * info.fieldIdx)), ctx.cy + side * H * 0.30, H * 0.1);
        return this._goTo(me, p.x, p.y, ctx, { tag: 'sp-wide' });
      }
      const side = info.fieldIdx % 2 ? 1 : -1;
      const base = { x: ball.x + ctx.dir * W * (0.14 + 0.06 * info.fieldIdx), y: ball.y + (ctx.cy - ball.y) * 0.5 + side * H * 0.12 };
      const p = this._openSpot(ctx, me, base.x, base.y, H * 0.12);
      return this._goTo(me, p.x, p.y, ctx, { tag: 'sp-open' });
    }

    _spDefend(me, ctx, info, sp) {
      const W = ctx.W, H = ctx.H, ball = ctx.ball, g = ctx.ownGoal;
      const dBallGoal = hyp(ball.x - ctx.ownX, ball.y - g.cy);
      const keepAway = (x, y) => {                                // respeta distancia mínima a la pelota
        const d = hyp(x - ball.x, y - ball.y), min = W * 0.10;
        if (d >= min) return { x, y };
        const v = norm(x - ball.x, y - ball.y);
        return { x: ball.x + v.x * min, y: ball.y + v.y * min };
      };

      if (sp.type === 'free_kick' && dBallGoal < W * 0.35) {      // barrera de 1 o 2
        const n = dBallGoal < W * 0.25 ? 2 : 1;
        const sorted = info.fieldBots.slice().sort((a, b) => hyp(a.x - ball.x, a.y - ball.y) - hyp(b.x - ball.x, b.y - ball.y));
        const k = sorted.slice(0, n).indexOf(me);
        if (k >= 0) {
          const dv = norm(ctx.ownX - ball.x, g.cy - ball.y);
          const nx = -dv.y, ny = dv.x, off = n === 2 ? (k === 0 ? -1 : 1) * H * 0.03 : 0;
          const d = W * 0.105;
          return this._goTo(me, ball.x + dv.x * d + nx * off, ball.y + dv.y * d + ny * off, ctx, { tag: 'barrier' });
        }
      }
      // Marca: se ubica del lado del arco respecto al rival libre más cercano
      let tgt = null, bd = 1e9;
      for (const r of ctx.rivals) {
        if (hyp(r.x - ball.x, r.y - ball.y) < W * 0.04) continue; // el ejecutante
        const d = hyp(r.x - me.x, r.y - me.y);
        if (d < bd) { bd = d; tgt = r; }
      }
      if (tgt) {
        const v = norm(ctx.ownX - tgt.x, g.cy - tgt.y);
        let p = keepAway(tgt.x + v.x * W * 0.03, tgt.y + v.y * W * 0.03);
        if (sp.type === 'throw_in') p = this._throwSpot(ctx, p);
        return this._goTo(me, p.x, p.y, ctx, { tag: 'mark' });
      }
      let p = keepAway(ctx.unDepth(W * 0.2), ctx.cy);
      if (sp.type === 'throw_in') p = this._throwSpot(ctx, p);
      return this._goTo(me, p.x, p.y, ctx, { tag: 'sp-def' });
    }

    // =========================================================================
    // Modo Superpoderes
    // =========================================================================
    /**
     * Adapta la decisión al evento global activo (gameState.activePowerEvent).
     * Devuelve siempre { ix, iy, kick, slide } (sin metadatos).
     */
    handleSuperpowers(bot, gameState, decision) {
      const ZERO = { ix: 0, iy: 0, kick: false, slide: false };
      if (bot && bot.frozen) return ZERO;
      const meta = decision.meta || {};
      const out = { ix: decision.ix || 0, iy: decision.iy || 0, kick: !!decision.kick, slide: !!decision.slide,
        tag: meta.tag, to: meta.strike && meta.strike.target,
        loft: meta.loft || 0, mateId: meta.mateId };           // tag / destino: los usa _kickCharge
      const ctx = meta.ctx;
      let ev = gameState && gameState.activePowerEvent;
      const evObj = ev && typeof ev === 'object' ? ev : null;
      if (evObj) ev = evObj.type || evObj.name;
      if (!ev || !ctx) return out;

      const me = ctx.me, ball = ctx.ball, W = ctx.W;
      const cfg = meta.cfg, mem = meta.mem;
      const sp = hyp(me.vx, me.vy);
      const finish = (o) => { const m = hyp(o.ix, o.iy); if (m > 1) { o.ix /= m; o.iy /= m; } if (o.tag === undefined) { o.tag = out.tag; o.to = out.to; } return o; };

      switch (ev) {
        case 'ice': {                                             // frena con mucha anticipación e impulsos suaves
          if (meta.target && !meta.driving) {
            const d = hyp(meta.target.x - me.x, meta.target.y - me.y);
            const dv = norm(meta.target.x - me.x, meta.target.y - me.y);
            const along = me.vx * dv.x + me.vy * dv.y;
            const stop = Math.max(along, 0) * 22;                 // ctx.brakeTicks base = 5
            if (sp > 0.02 && along > 0 && stop > d) { out.ix = (-me.vx / sp) * 0.9; out.iy = (-me.vy / sp) * 0.9; }
            else { const k = clamp(d / (W * 0.12), 0.3, 1); out.ix *= k; out.iy *= k; }
          } else if (meta.driving) { out.ix *= 0.75; out.iy *= 0.75; }
          out.slide = false;                                      // deslizarse sobre hielo es impredecible
          return finish(out);
        }
        case 'giant_ball': {                                      // contacto según ball.r real
          if (meta.strike && !decision.kick && hyp(me.x - ball.x, me.y - ball.y) < (me.r + ball.r) * 1.7) {
            const ctx2 = Object.assign({}, ctx, { gap: ctx.gap + ball.r * 0.7 });
            const r = this._strike(me, meta.strike.target, ctx2, cfg, mem, meta.strike.opts, 'giant');
            return finish({ ix: r.ix, iy: r.iy, kick: r.kick, slide: out.slide });
          }
          return finish(out);
        }
        case 'big_goals':
        case 'fire_ball': {                                       // tiros desde mitad de cancha
          const far = ctx.shootRange * 1.7;
          const dGoal = hyp(ball.x - ctx.oppX, ball.y - ctx.oppGoal.cy);
          if (!meta.info.isGK && meta.hasBall && !decision.kick && !(meta.tag && String(meta.tag).indexOf('sp-') === 0) && dGoal < far && dGoal >= ctx.shootRange * 0.9 && this._bearsToward(ctx)) {
            const shot = this._shotTarget(ball.x, ball.y, ctx);
            if (shot) {
              const r = this._strike(me, shot, ctx, cfg, mem, { kick: true }, 'long-shot');
              return finish({ ix: r.ix, iy: r.iy, kick: r.kick, slide: false, tag: 'long-shot', to: shot });
            }
          }
          return finish(out);
        }
        case 'magnet': {
          const mid = (evObj && (evObj.magnetId != null ? evObj.magnetId : evObj.playerId)) != null
            ? (evObj.magnetId != null ? evObj.magnetId : evObj.playerId)
            : (gameState.magnetId != null ? gameState.magnetId : gameState.magnetPlayerId);
          if (mid == null) return finish(out);
          if (mid === me.id && !meta.info.isGK) {                                    // soy el imán: directo al área rival
            const s = this._steer(me, ctx.oppX - ctx.dir * W * 0.06, ctx.oppGoal.cy, ctx, { arrive: false, dead: 1 });
            const shotOk = meta.tag === 'shot';
            return finish({ ix: s.ix, iy: s.iy, kick: shotOk ? out.kick : false, slide: false });
          }
          const mg = ctx.rivals.find((r) => r.id === mid);
          if (mg) {                                               // un rival es el imán: distancia o despeje rápido
            const dm = hyp(me.x - mg.x, me.y - mg.y);
            if (meta.hasBall && dm < W * 0.20) {
              const away = norm(ball.x - mg.x, ball.y - mg.y);
              const t = this._clampField(ctx, ball.x + away.x * W * 0.4 + ctx.dir * W * 0.2, ball.y + away.y * W * 0.4);
              const r = this._strike(me, t, ctx, cfg, mem, { kick: true }, 'magnet-clear');
              return finish({ ix: r.ix, iy: r.iy, kick: r.kick, slide: false, tag: 'clear', to: t });
            }
            if (dm < W * 0.14) {
              const away = norm(me.x - mg.x, me.y - mg.y);
              out.ix = away.x * 0.8 + out.ix * 0.4; out.iy = away.y * 0.8 + out.iy * 0.4;
            }
          }
          return finish(out);
        }
        case 'tag': {                                             // evita tocar pelota veloz sin ventaja clara
          const bs = hyp(ball.vx, ball.vy);
          if (bs > W * 0.008) {
            const dBall = hyp(me.x - ball.x, me.y - ball.y);
            const shotClear = hyp(ball.x - ctx.oppX, ball.y - ctx.oppGoal.cy) < ctx.shootRange && !!this._shotTarget(ball.x, ball.y, ctx);
            const free = this._nearestDist(ctx.rivals, me) > ctx.pressR * 1.5;
            const advantage = shotClear || (free && ctx.depth(ball.x) > W * 0.5);
            const approaching = ((me.x - ball.x) * ball.vx + (me.y - ball.y) * ball.vy) > 0;
            if (!advantage && approaching) {
              if (dBall <= me.r + ball.r + ctx.kickReach * 2) {   // despeje a un toque
                const side = ball.y >= ctx.cy ? 1 : -1;
                const r = this._strike(me, { x: ctx.unDepth(W * 0.6), y: ctx.cy + side * ctx.H * 0.48 }, ctx, cfg, mem, { kick: true }, 'tag-clear');
                return finish({ ix: r.ix, iy: r.iy, kick: true, slide: false, tag: 'clear' });
              }
              const vv = norm(ball.vx, ball.vy);                  // si no, se hace a un lado de la trayectoria
              const side = (me.x - ball.x) * -vv.y + (me.y - ball.y) * vv.x >= 0 ? 1 : -1;
              out.ix = -vv.y * side; out.iy = vv.x * side; out.kick = false; out.slide = false;
            }
          }
          return finish(out);
        }
        default:
          return finish(out);
      }
    }

    /** ¿El bot está del lado correcto de la pelota para rematar hacia el arco rival? */
    _bearsToward(ctx) {
      const me = ctx.me, ball = ctx.ball;
      return ctx.depth(me.x) <= ctx.depth(ball.x) + ctx.ball.r;
    }
  }

  global.BotAIController = BotAIController;
  if (typeof module !== 'undefined' && module.exports) module.exports = BotAIController;
})(typeof window !== 'undefined' ? window : globalThis);
