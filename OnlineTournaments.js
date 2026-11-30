/* FUT-BALL · OnlineTournaments.js
   - ⚡ JUEGO RÁPIDO (sección SALAS)
   - 🏆 TORNEOS (#online-tournaments-root): Automáticos + Personalizados (👑 ADMINISTRADOR)
   Archivo independiente: <script src="OnlineTournaments.js"></script> (al final del body). */
(function () {
'use strict';
if (window.OnlineTournaments) return;

const D = document;
const $ = id => D.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
const VOTE_MS = 15000;

function plat() {
  try { if (typeof myPlat === 'function') return myPlat(); } catch (e) {}
  return (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth < 768) ? 'mobile' : 'pc';
}
function nick() {
  try { if (typeof user !== 'undefined' && user && user.nick) return String(user.nick).slice(0, 16); } catch (e) {}
  return 'Jugador';
}
const PLAT_ICON = { pc: '💻', mobile: '📱' };
const PLAT_LBL = { pc: '💻 PC', mobile: '📱 Celular' };

/* ====================== CSS (cartoon vector) ====================== */
const CSS = `
#screen-lobby .lfilters{flex-wrap:wrap}
#screen-lobby .lfilters button.ot-quick{flex:1 1 100%;order:9;padding:10px 14px;font-size:1.1rem;font-weight:900;font-style:italic;letter-spacing:.03em;color:#3a2300;background:linear-gradient(180deg,#ffe27a 0%,#ffb020 100%);border:2.5px solid #0a1f3d;border-radius:14px;box-shadow:0 4px 0 #7a4a00,0 0 14px rgba(255,190,40,.55);cursor:pointer;animation:otPulse 1.8s ease-in-out infinite}
#screen-lobby .lfilters button.ot-quick:hover{filter:brightness(1.08)}
#screen-lobby .lfilters button.ot-quick:active{transform:translateY(3px);box-shadow:0 1px 0 #7a4a00}
#screen-lobby .lfilters button.ot-quick:disabled{opacity:.8;cursor:progress;animation:none}
@keyframes otPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.025)}}
.ot-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:99999;max-width:92vw;padding:12px 18px;background:#1e2329;color:#fff;border:2.5px solid #38bdf8;border-radius:14px;box-shadow:0 4px 0 rgba(0,0,0,.45);font-weight:800;text-align:center}
#online-tournaments-root{color:#fff}
#online-tournaments-root .ot-wrap{display:flex;flex-direction:column;gap:12px}
#online-tournaments-root .ot-card{background:#262c34;border:2.5px solid #0a1f3d;border-radius:16px;box-shadow:0 4px 0 rgba(0,0,0,.4);padding:14px;display:flex;flex-direction:column;gap:10px}
#online-tournaments-root .ot-h{font-weight:900;font-style:italic;font-size:1.15rem;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#online-tournaments-root .ot-sub{color:#38bdf8;font-size:.85rem;font-weight:700}
#online-tournaments-root .ot-p{color:#cfe8ff;font-size:.92rem;margin:0}
#online-tournaments-root .ot-grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
#online-tournaments-root .ot-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#online-tournaments-root button.ot-btn{cursor:pointer;padding:10px 16px;font-size:1rem;font-weight:900;color:#052e16;background:linear-gradient(180deg,#5fd35a 0%,#38a83a 100%);border:2.5px solid #0a1f3d;border-radius:12px;box-shadow:0 3px 0 #0a1f3d}
#online-tournaments-root button.ot-btn.gold{color:#3a2300;background:linear-gradient(180deg,#ffe27a 0%,#ffb020 100%)}
#online-tournaments-root button.ot-btn.blue{color:#04122f;background:linear-gradient(180deg,#38bdf8 0%,#1f8be3 100%)}
#online-tournaments-root button.ot-btn.dark{color:#cfe8ff;background:#1e2329}
#online-tournaments-root button.ot-btn:active{transform:translateY(2px);box-shadow:0 1px 0 #0a1f3d}
#online-tournaments-root button.ot-btn:hover{filter:brightness(1.1)}
#online-tournaments-root button.ot-btn:disabled{opacity:.6;cursor:not-allowed}
#online-tournaments-root button.ot-chip{cursor:pointer;padding:6px 16px;font-weight:900;color:#cfe8ff;background:#1e2329;border:2.5px solid #0a1f3d;border-radius:999px;box-shadow:0 3px 0 rgba(0,0,0,.4)}
#online-tournaments-root button.ot-chip.on{color:#04122f;background:linear-gradient(180deg,#38bdf8 0%,#1f8be3 100%)}
#online-tournaments-root button.ot-mini{cursor:pointer;padding:3px 9px;font-size:.72rem;font-weight:900;color:#052e16;background:linear-gradient(180deg,#5fd35a 0%,#38a83a 100%);border:2px solid #0a1f3d;border-radius:999px;box-shadow:0 2px 0 #0a1f3d}
#online-tournaments-root button.ot-mini.blue{color:#04122f;background:linear-gradient(180deg,#38bdf8 0%,#1f8be3 100%)}
#online-tournaments-root .ot-badge{display:inline-block;padding:2px 10px;border-radius:999px;border:2px solid #0a1f3d;font-size:.75rem;font-weight:900;background:#475569;color:#fff}
#online-tournaments-root .ot-badge.admin{background:linear-gradient(180deg,#ffe27a 0%,#ffb020 100%);color:#3a2300}
#online-tournaments-root .ot-badge.auto{background:#1f8be3}
#online-tournaments-root .ot-badge.ok{background:#62c74f;color:#052e16}
#online-tournaments-root input.ot-in,#online-tournaments-root select.ot-in{padding:9px 12px;font-size:.95rem;border-radius:12px;background:#161a1f;color:#fff;border:2px solid #0a1f3d;min-width:0}
#online-tournaments-root select.ot-in{padding-right:34px}
#online-tournaments-root input.ot-in{flex:1 1 180px}
#online-tournaments-root .ot-f{display:flex;flex-direction:column;gap:4px;font-size:.8rem;font-weight:800;color:#38bdf8}
#online-tournaments-root .ot-fg{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}
#online-tournaments-root .ot-sw{display:flex;align-items:center;gap:10px;font-weight:800;font-size:.9rem;cursor:pointer}
#online-tournaments-root .ot-sw input{-webkit-appearance:none;appearance:none;flex:none;width:48px;height:26px;padding:0;margin:0;border-radius:999px;background:#475569;border:2.5px solid #0a1f3d;position:relative;cursor:pointer}
#online-tournaments-root .ot-sw input::after{content:"";position:absolute;top:1px;left:1px;width:19px;height:19px;border-radius:50%;background:#fff;border:2px solid #0a1f3d;box-sizing:border-box;transition:left .15s}
#online-tournaments-root .ot-sw input:checked{background:#62c74f}
#online-tournaments-root .ot-sw input:checked::after{left:23px}
#online-tournaments-root .ot-slots{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
#online-tournaments-root .ot-slot{padding:8px 10px;border-radius:12px;border:2px solid #0a1f3d;background:#161a1f;font-weight:800;font-size:.88rem;display:flex;align-items:center;gap:6px;min-height:20px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#online-tournaments-root .ot-slot.me{border-color:#38bdf8;box-shadow:0 0 0 2px rgba(56,189,248,.3)}
#online-tournaments-root .ot-slot.empty{color:#7c8794;border-style:dashed;font-weight:700}
#online-tournaments-root .ot-code{font-family:monospace;font-size:1.15rem;font-weight:900;letter-spacing:.06em;padding:6px 12px;border-radius:12px;background:#161a1f;border:2px dashed #38bdf8;color:#ffe27a}
#online-tournaments-root .ot-bar{height:14px;border-radius:999px;background:#161a1f;border:2.5px solid #0a1f3d;overflow:hidden}
#online-tournaments-root .ot-bar i{display:block;height:100%;width:100%;background:linear-gradient(180deg,#ffe27a,#ffb020);transition:width .25s linear}
#online-tournaments-root .ot-timer{font-size:1.5rem;font-weight:900;color:#ffe27a}
#online-tournaments-root .ot-opts{display:grid;grid-template-columns:1fr 1fr;gap:12px}
#online-tournaments-root button.ot-opt{cursor:pointer;text-align:left;padding:14px;color:#fff;background:#1e2329;border:3px solid #0a1f3d;border-radius:16px;box-shadow:0 4px 0 rgba(0,0,0,.45);display:flex;flex-direction:column;gap:4px;font-weight:900;font-size:1.05rem}
#online-tournaments-root button.ot-opt small{font-weight:700;color:#9fb6e0;font-size:.78rem}
#online-tournaments-root button.ot-opt.on{border-color:#62c74f;background:#1d3b2a;box-shadow:0 0 0 2px #62c74f,0 4px 0 rgba(0,0,0,.45)}
#online-tournaments-root button.ot-opt b{color:#ffe27a;font-size:1.3rem}
#online-tournaments-root .ot-chips{display:flex;gap:6px;flex-wrap:wrap}
#online-tournaments-root .ot-bracket{display:flex;gap:16px;overflow-x:auto;padding:6px 2px 10px;align-items:stretch}
#online-tournaments-root .ot-col{display:flex;flex-direction:column;min-width:190px;flex:1 0 190px}
#online-tournaments-root .ot-rt{text-align:center;font-weight:900;font-style:italic;color:#38bdf8;margin-bottom:6px}
#online-tournaments-root .ot-ms{display:flex;flex-direction:column;justify-content:space-around;gap:10px;flex:1}
#online-tournaments-root .ot-match{background:#262c34;border:2.5px solid #0a1f3d;border-radius:12px;box-shadow:0 3px 0 rgba(0,0,0,.4);padding:6px;display:flex;flex-direction:column;gap:4px}
#online-tournaments-root .ot-match.ready{border-color:#ffb020}
#online-tournaments-root .ot-team{display:flex;justify-content:space-between;gap:8px;padding:4px 8px;border-radius:8px;background:#161a1f;font-weight:800;font-size:.85rem}
#online-tournaments-root .ot-team.win{background:#1d3b2a;color:#9df59a}
#online-tournaments-root .ot-team.me span{color:#38bdf8}
#online-tournaments-root .ot-team small{color:#ffe27a}
#online-tournaments-root .ot-act{display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap;min-height:0}
#online-tournaments-root .ot-tag{font-size:.68rem;font-weight:900;color:#ffe27a}
#online-tournaments-root table.ot-tbl{width:100%;border-collapse:collapse;font-size:.85rem;font-weight:700}
#online-tournaments-root .ot-tbl th{color:#38bdf8;text-align:center;padding:3px}
#online-tournaments-root .ot-tbl td{text-align:center;padding:4px;border-top:1px solid #0a1f3d}
#online-tournaments-root .ot-tbl td:nth-child(2){text-align:left}
#online-tournaments-root .ot-tbl tr.q td{background:rgba(98,199,79,.18)}
#online-tournaments-root .ot-gm{display:flex;justify-content:space-between;align-items:center;gap:6px;padding:4px 6px;border-radius:8px;background:#161a1f;font-size:.8rem;font-weight:700;flex-wrap:wrap}
#online-tournaments-root .ot-champ{text-align:center;padding:18px;border-radius:18px;border:3px solid #0a1f3d;background:linear-gradient(180deg,#ffe27a 0%,#ffb020 100%);color:#3a2300;font-weight:900;font-size:1.2rem;box-shadow:0 5px 0 #7a4a00}
#online-tournaments-root .ot-champ b{display:block;font-size:1.8rem;font-style:italic}
@media(max-width:700px){#online-tournaments-root .ot-grid2,#online-tournaments-root .ot-opts{grid-template-columns:1fr}}
`;
function injectCss() {
  if ($('ot-style')) return;
  const st = D.createElement('style'); st.id = 'ot-style'; st.textContent = CSS; D.head.appendChild(st);
}
function toast(msg, ms) {
  const old = $('ot-toast'); if (old) old.remove();
  const t = D.createElement('div'); t.id = 'ot-toast'; t.className = 'ot-toast'; t.textContent = msg;
  D.body.appendChild(t); setTimeout(() => { if (t.parentNode) t.remove(); }, ms || 4200);
}
function lobbyMsg(msg) { const e = $('lobbyErr'); if (e) e.textContent = msg; toast(msg); }

/* ====================== ⚡ JUEGO RÁPIDO ====================== */
let qBusy = false;
async function quickPlay(btn) {
  if (qBusy) return;
  qBusy = true; const old = btn.textContent; btn.disabled = true; btn.textContent = '⚡ Buscando sala…';
  try {
    const rb = $('refreshRooms');
    if (rb && !rb.disabled) rb.click();
    await sleep(350);
    let t = 0; while (rb && rb.disabled && t < 5000) { await sleep(100); t += 100; }
    let list = null;
    try { if (typeof allRooms === 'function') list = allRooms(); } catch (e) {}
    if (!list) {
      try {
        const r = await fetch('/api/salas', { cache: 'no-store' }), d = await r.json();
        const arr = Array.isArray(d) ? d : (d && (d.salas || d.rooms)) || [];
        list = arr.filter(x => x && typeof x.peerId === 'string').map(x => ({ code: x.peerId, name: x.name, priv: !!x.priv, n: +x.n || 0, max: +x.max || 12, hostPlatform: x.hostPlatform === 'mobile' ? 'mobile' : 'pc', crossplay: x.crossplay !== false }));
      } catch (e) { list = []; }
    }
    const me = plat();
    const pub = list.filter(r => r && !r.priv && !r.mine && !r.test && r.code && r.n < r.max);
    const ok = pub.find(r => r.crossplay !== false || (r.hostPlatform === 'mobile' ? 'mobile' : 'pc') === me);
    if (ok) {
      if (typeof joinCode === 'function') { lobbyMsg('⚡ Entrando a "' + String(ok.name || 'Sala') + '"…'); joinCode(ok.code); }
      else lobbyMsg('⚠️ No se pudo conectar automáticamente.');
    } else if (pub.length) lobbyMsg('⚠️ Hay salas públicas, pero tienen el Juego Cruzado desactivado para tu plataforma (' + PLAT_LBL[me] + '). ¡Creá tu propia sala!');
    else lobbyMsg('⚠️ No hay salas públicas libres en este momento. ¡Podés crear una en "Crear nueva sala"!');
  } catch (e) { lobbyMsg('⚠️ No se pudo buscar salas. Probá de nuevo.'); }
  btn.disabled = false; btn.textContent = old; qBusy = false;
}
function injectQuick() {
  if ($('otQuick')) return true;
  const f = D.querySelector('#screen-lobby .lfilters'); if (!f) return false;
  const b = D.createElement('button'); b.type = 'button'; b.id = 'otQuick'; b.className = 'ot-quick';
  b.textContent = '⚡ JUEGO RÁPIDO'; b.title = 'Entrá a la primera sala pública con cupo compatible con tu plataforma';
  b.addEventListener('click', () => quickPlay(b)); f.appendChild(b); return true;
}

/* ====================== 🏆 TORNEOS ====================== */
const BOTS = ['Rayo', 'Tano', 'Pelusa', 'Fideo', 'Toro', 'Cacho', 'Chiqui', 'Maxi', 'Lolo', 'Nico', 'Bocha', 'Dibu', 'Kun', 'Pipa', 'Gringo', 'Colo', 'Mono', 'Turco'];
const OPT = {
  format: { t: '🏆 Formato de Competición', o: [['direct', '⚔️ Eliminación Directa', 'Partido único · cruces directos'], ['groups', '📊 Grupos + Eliminatorias', 'Fase de grupos y luego llaves']] },
  tiebreak: { t: '⚖️ Resolución de Empates', o: [['extra_penalties', '⏱️ Tiempo Extra + Penales', 'Si empatan: alargue y luego penales'], ['penalties_only', '🎯 Penales Directo (sin tiempo extra)', 'Si empatan: penales de inmediato']] },
  duration: { t: '⏲️ Duración del Partido', o: [['3', '3 min', ''], ['5', '5 min', ''], ['7', '7 min', '']] }
};
const optLbl = (k, v) => { const o = OPT[k].o.find(x => x[0] === String(v)); return o ? o[1] : String(v); };

let root = null, T = null, V = 'hub', timer = null, closing = false, stageSet = new Set();
const net = { role: null, peer: null, conn: null, conns: [], myId: null, offline: false };
const meId = () => net.role === 'client' ? net.myId : 'host';
const isAdmin = () => net.role !== 'client';

function newT(mode) {
  return {
    mode, phase: 'lobby', size: 8, adminId: 'host', code: null, fillBots: true,
    settings: { format: 'direct', tiebreak: 'extra_penalties', duration: '5', gameMode: 'clasico', crossplay: true, votes: true },
    players: [{ id: 'host', name: nick(), plat: plat(), bot: false }],
    vote: null, decided: [], groups: null, rounds: null, champion: null, seq: 0
  };
}
const humans = () => T.players.filter(p => !p.bot);
const pl = id => T.players.find(p => p.id === id);
function fillBots() {
  const used = new Set(T.players.map(p => p.name)), pool = shuffle(BOTS).filter(n => !used.has(n));
  while (T.players.length < T.size) {
    const name = pool.length ? pool.pop() : 'Bot' + (T.seq + 1);
    T.players.push({ id: 'b' + (++T.seq), name, plat: 'pc', bot: true, str: +(0.8 + Math.random() * 0.5).toFixed(2) });
  }
}
function syncGlobals() { if (T && T.settings) window._tournamentTiebreaker = T.settings.tiebreak === 'penalties_only' ? 'penalties_only' : 'extra_penalties'; }

/* ---------- red (PeerJS) para torneos personalizados ---------- */
function snapshot() {
  const s = JSON.parse(JSON.stringify(T));
  if (s.vote) s.vote.left = Math.max(0, T.vote.ends - Date.now());
  return s;
}
function bcast(m) { net.conns.forEach(c => { try { if (c.open) c.send(m); } catch (e) {} }); }
function broadcast() { if (net.role === 'host' && net.conns.length) bcast({ t: 'ts', s: snapshot() }); }
function commit() { broadcast(); render(); }
function netHostOpen() {
  if (typeof Peer === 'undefined') { net.offline = true; return; }
  let tries = 0;
  const attempt = () => {
    const id = 'futtorneo-' + (1000 + rnd(9000)); let pr;
    try { pr = new Peer(id); } catch (e) { net.offline = true; return; }
    pr.on('open', () => { if (!T || net.role !== 'host') { try { pr.destroy(); } catch (e) {} return; } net.peer = pr; T.code = id; render(); });
    pr.on('error', e => {
      if (net.peer === pr) return;
      if (e && e.type === 'unavailable-id' && tries++ < 5) attempt();
      else { net.offline = true; render(); toast('⚠️ Sin conexión al servidor online: torneo solo local'); }
    });
    pr.on('connection', c => {
      net.conns.push(c);
      c.on('data', m => onHostData(c, m));
      c.on('close', () => onHostClose(c)); c.on('error', () => {});
    });
  };
  attempt();
}
function sendErr(c, m) { try { c.send({ t: 'terr', m }); } catch (e) {} setTimeout(() => { try { c.close(); } catch (e) {} }, 400); }
function onHostData(c, m) {
  if (!T || !m || typeof m !== 'object') return;
  if (m.t === 'tj') {
    if (T.phase !== 'lobby') return sendErr(c, '🚫 El torneo ya comenzó.');
    if (T.players.length >= T.size) return sendErr(c, '🚫 El torneo está lleno.');
    const jp = m.plat === 'mobile' ? 'mobile' : 'pc', hp = pl('host').plat;
    if (!T.settings.crossplay && jp !== hp) return sendErr(c, '🚫 Juego Cruzado desactivado: este torneo solo admite jugadores de ' + PLAT_LBL[hp] + '.');
    if (!pl(c.peer)) T.players.push({ id: c.peer, name: String(m.nick || 'Jugador').slice(0, 16).trim() || 'Jugador', plat: jp, bot: false });
    try { c.send({ t: 'ts', s: snapshot() }); } catch (e) {}
    commit();
  } else if (m.t === 'tv') {
    if (T.phase !== 'vote' || !T.vote || !pl(c.peer)) return;
    const k = T.vote.steps[T.vote.step]; if (m.k !== k || !OPT[k].o.some(o => o[0] === String(m.v))) return;
    castVote(c.peer, k, String(m.v));
  } else if (m.t === 'tl') onHostClose(c);
}
function onHostClose(c) {
  net.conns = net.conns.filter(x => x !== c);
  if (T && T.phase === 'lobby' && pl(c.peer)) { T.players = T.players.filter(p => p.id !== c.peer); commit(); }
}
function netJoin(raw) {
  let code = String(raw || '').trim().toLowerCase();
  if (/^\d{4}$/.test(code)) code = 'futtorneo-' + code;
  if (!/^futtorneo-\d{4}$/.test(code)) return toast('⚠️ Código de torneo inválido (ej: futtorneo-1234).');
  if (typeof Peer === 'undefined') return toast('⚠️ PeerJS no está disponible (¿sin conexión?).');
  leave(true);
  net.role = 'client'; let ok = false; let pr;
  try { pr = new Peer(); } catch (e) { net.role = null; return toast('⚠️ No se pudo conectar al servidor online.'); }
  net.peer = pr; toast('Conectando al torneo…', 3000);
  const fail = m => { if (net.peer !== pr) return; leave(true); V = 'customHub'; render(); toast(m); };
  const tm = setTimeout(() => { if (!ok) fail('⚠️ No se encontró el torneo (revisá el código).'); }, 9000);
  pr.on('error', e => { clearTimeout(tm); fail(e && e.type === 'peer-unavailable' ? '⚠️ No se encontró el torneo (revisá el código).' : '⚠️ No se pudo conectar al servidor online.'); });
  pr.on('open', id => {
    net.myId = id;
    const c = pr.connect(code, { reliable: true, serialization: 'json' }); net.conn = c;
    c.on('open', () => { try { c.send({ t: 'tj', nick: nick(), plat: plat() }); } catch (e) {} });
    c.on('data', m => {
      if (net.conn !== c || !m || typeof m !== 'object') return;
      if (m.t === 'ts' && m.s) {
        ok = true; clearTimeout(tm); T = m.s; if (T.vote) T.vote.ends = Date.now() + (T.vote.left || 0);
        V = 'tour'; ensureTick(); render();
      } else if (m.t === 'terr') { clearTimeout(tm); fail(String(m.m || 'No se pudo entrar al torneo.')); }
      else if (m.t === 'tbye') { leave(true); toast('👑 El administrador cerró el torneo.'); render(); }
    });
    c.on('close', () => { if (net.conn === c && T) { leave(true); toast('El administrador cerró el torneo.'); render(); } });
    c.on('error', () => {});
  });
}
function leave(silent) {
  if (net.role === 'host') bcast({ t: 'tbye' });
  if (net.role === 'client' && net.conn) { try { net.conn.send({ t: 'tl' }); } catch (e) {} }
  try { if (net.peer) net.peer.destroy(); } catch (e) {}
  net.peer = null; net.conn = null; net.conns = []; net.role = null; net.myId = null; net.offline = false;
  T = null; V = 'hub'; clearInterval(timer); timer = null; closing = false;
  if (!silent) render();
}

/* ---------- votaciones ---------- */
function startVote(steps) {
  T.phase = 'vote'; T.decided = [];
  T.vote = { steps, step: 0, ends: Date.now() + VOTE_MS, ballots: {} };
}
function castVote(pid, k, v) {
  if (!T.vote) return;
  (T.vote.ballots[k] = T.vote.ballots[k] || {})[pid] = v;
  commit();
  const step = T.vote.step, ph = T.phase;
  if (Object.keys(T.vote.ballots[k]).length >= humans().length) setTimeout(() => { if (T && T.phase === ph && T.vote && T.vote.step === step && isAdmin()) closeStep(); }, 900);
}
function closeStep() {
  if (closing || !T || T.phase !== 'vote' || !T.vote) return;
  closing = true;
  const k = T.vote.steps[T.vote.step], b = T.vote.ballots[k] || {}, counts = {};
  Object.values(b).forEach(x => { counts[x] = (counts[x] || 0) + 1; });
  let best = 0; Object.values(counts).forEach(n => { if (n > best) best = n; });
  let win;
  if (!best) win = OPT[k].o.some(o => o[0] === String(T.settings[k])) ? String(T.settings[k]) : OPT[k].o[0][0];
  else { const tops = Object.keys(counts).filter(x => counts[x] === best); win = tops[rnd(tops.length)]; }
  T.settings[k] = win;
  T.decided.push(OPT[k].t + ': ' + optLbl(k, win) + (best ? ' (' + best + ' voto' + (best > 1 ? 's' : '') + ')' : ' (sin votos · por defecto)'));
  T.vote.step++;
  if (T.vote.step < T.vote.steps.length) T.vote.ends = Date.now() + VOTE_MS;
  else startTournament();
  closing = false; commit();
}

/* ---------- llaves ---------- */
const mkM = (id, a, b, ko) => ({ id, a, b, ko, done: false, sa: null, sb: null, pa: null, pb: null, et: false, w: null });
function buildRounds(pairs) {
  const first = pairs.map((p, i) => mkM('r0m' + i, p[0], p[1], true)), rounds = [first];
  let n = first.length, r = 1;
  while (n > 1) { n /= 2; rounds.push(Array.from({ length: n }, (_, i) => mkM('r' + r + 'm' + i, null, null, true))); r++; }
  return rounds;
}
function startTournament() {
  const s = T.settings; if (T.mode === 'custom') s.format = 'direct';
  fillBots();
  const ids = shuffle(T.players.map(p => p.id)); T.groups = null; T.rounds = null;
  if (s.format === 'groups') {
    T.groups = [];
    const pr = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]];
    for (let i = 0; i < T.size / 4; i++) {
      const gp = ids.slice(i * 4, i * 4 + 4);
      T.groups.push({ n: String.fromCharCode(65 + i), ids: gp, matches: pr.map((q, k) => mkM('g' + i + 'm' + k, gp[q[0]], gp[q[1]], false)) });
    }
  } else {
    const pairs = []; for (let i = 0; i < ids.length; i += 2) pairs.push([ids[i], ids[i + 1]]);
    T.rounds = buildRounds(pairs);
  }
  T.phase = 'run'; T.vote = null; syncGlobals();
}
function standings(g) {
  const rows = g.ids.map((id, i) => ({ id, i, pj: 0, pts: 0, gf: 0, gc: 0, gd: 0 }));
  g.matches.forEach(m => {
    if (!m.done) return;
    const a = rows.find(r => r.id === m.a), b = rows.find(r => r.id === m.b);
    a.pj++; b.pj++; a.gf += m.sa; a.gc += m.sb; b.gf += m.sb; b.gc += m.sa;
    if (m.sa > m.sb) a.pts += 3; else if (m.sa < m.sb) b.pts += 3; else { a.pts++; b.pts++; }
  });
  rows.forEach(r => { r.gd = r.gf - r.gc; });
  return rows.sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || x.i - y.i);
}
function knockoutFromGroups() {
  const st = T.groups.map(standings), g = T.groups.length; let L1 = [], L2 = [];
  if (g === 1) L1 = [[st[0][0].id, st[0][1].id]];
  else for (let k = 0; k < g; k += 2) { L1.push([st[k][0].id, st[k + 1][1].id]); L2.push([st[k + 1][0].id, st[k][1].id]); }
  T.rounds = buildRounds(L1.concat(L2));
}
function advance() {
  if (T.groups && !T.rounds) {
    if (T.groups.every(g => g.matches.every(m => m.done))) knockoutFromGroups();
    return;
  }
  if (!T.rounds) return;
  T.rounds.forEach((r, ri) => {
    r.forEach((m, i) => {
      if (m.done && m.w && T.rounds[ri + 1]) T.rounds[ri + 1][i >> 1][i % 2 === 0 ? 'a' : 'b'] = m.w;
    });
  });
  const fin = T.rounds[T.rounds.length - 1][0];
  if (fin.done && fin.w) { T.champion = fin.w; T.phase = 'done'; }
}

/* ---------- simulación / resultados ---------- */
const strength = id => { const p = pl(id); return p ? (p.bot ? (p.str || 1) : 1.05) : 1; };
function pois(l) { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= Math.random(); } while (p > L); return k - 1; }
function simScore(m) { const a = strength(m.a), b = strength(m.b), av = (a + b) / 2; return [Math.min(9, pois(1.5 * a / av)), Math.min(9, pois(1.5 * b / av))]; }
function simPens() {
  let a = 0, b = 0;
  for (let i = 0; i < 5; i++) { if (Math.random() < 0.76) a++; if (Math.random() < 0.76) b++; }
  while (a === b) { if (Math.random() < 0.76) a++; if (Math.random() < 0.76) b++; }
  return [a, b];
}
function finish(m, sa, sb, x) {
  x = x || {}; m.sa = sa; m.sb = sb; m.pa = null; m.pb = null; m.et = false;
  if (m.ko && sa === sb) {
    if (x.pa != null && x.pb != null && x.pa !== x.pb) { m.pa = x.pa; m.pb = x.pb; m.et = !!x.et; }
    else {
      if (T.settings.tiebreak === 'extra_penalties') { m.sa += pois(0.45); m.sb += pois(0.45); m.et = true; }
      if (m.sa === m.sb) { const p = simPens(); m.pa = p[0]; m.pb = p[1]; }
    }
  }
  m.w = m.sa > m.sb ? m.a : m.sa < m.sb ? m.b : (m.ko ? (m.pa > m.pb ? m.a : m.b) : null);
  m.done = true; advance();
}
const allMatches = () => [].concat(T.groups ? T.groups.reduce((a, g) => a.concat(g.matches), []) : [], T.rounds ? T.rounds.reduce((a, r) => a.concat(r), []) : []);
const findMatch = id => allMatches().find(m => m.id === id);
function stageMatches() {
  if (!T || T.phase !== 'run') return [];
  if (T.groups && !T.rounds) return T.groups.reduce((a, g) => a.concat(g.matches), []).filter(m => !m.done);
  if (T.rounds) for (const r of T.rounds) { const p = r.filter(m => !m.done && m.a && m.b); if (p.length) return p; }
  return [];
}
function simMatch(m) { const s = simScore(m); finish(m, s[0], s[1]); }
const pinfo = id => { const p = pl(id) || {}; return { id, name: p.name, bot: !!p.bot, plat: p.plat }; };
const resTxt = m => (pl(m.a) ? pl(m.a).name : '?') + ' ' + m.sa + '-' + m.sb + ' ' + (pl(m.b) ? pl(m.b).name : '?') + (m.pa != null ? ' (pen ' + m.pa + '-' + m.pb + ')' : '') + (m.et ? ' · TE' : '');
function playMatch(id) {
  const m = findMatch(id); if (!m || m.done || !m.a || !m.b || !isAdmin()) return;
  const ev = new CustomEvent('tournament-match-start', { cancelable: true, detail: { matchId: m.id, knockout: m.ko, a: pinfo(m.a), b: pinfo(m.b), duration: +T.settings.duration, gameMode: T.settings.gameMode, tiebreak: T.settings.tiebreak } });
  if (D.dispatchEvent(ev)) { simMatch(m); toast('🎮 ' + resTxt(m)); commit(); }
  else toast('🎮 Partido enviado a la cancha…');
}

/* ---------- vistas ---------- */
const pHuman = id => { const p = pl(id); return !!p && !p.bot; };
function pname(id) {
  const p = pl(id); if (!p) return 'Por definir';
  return (p.bot ? '🤖 ' : '') + (T.mode === 'custom' && id === T.adminId ? '👑 ' : '') + esc(p.name);
}
function scoreCell(m, id) {
  if (!m.done) return '-';
  const own = id === m.a ? m.sa : m.sb, pen = m.pa != null ? (id === m.a ? m.pa : m.pb) : null;
  return own + (pen != null ? ' <small>(' + pen + ')</small>' : '');
}
function acts(m) {
  if (!isAdmin() || m.done || !m.a || !m.b || !stageSet.has(m.id)) return '';
  return (pHuman(m.a) || pHuman(m.b) ? '<button class="ot-mini" data-act="play" data-m="' + m.id + '">▶ JUGAR</button>' : '') + '<button class="ot-mini blue" data-act="sim" data-m="' + m.id + '">🎲 SIMULAR</button>';
}
function teamRow(m, id) {
  return '<div class="ot-team' + (m.w && m.w === id ? ' win' : '') + (id && id === meId() ? ' me' : '') + '"><span>' + pname(id) + '</span><b>' + scoreCell(m, id) + '</b></div>';
}
function matchCard(m) {
  return '<div class="ot-match' + (stageSet.has(m.id) && m.a && m.b && !m.done ? ' ready' : '') + '">' + teamRow(m, m.a) + teamRow(m, m.b) +
    (m.done && (m.et || m.pa != null) ? '<div class="ot-tag">' + (m.et ? '⏱️ Tiempo extra ' : '') + (m.pa != null ? '🎯 Penales' : '') + '</div>' : '') +
    '<div class="ot-act">' + acts(m) + '</div></div>';
}
const roundName = n => ({ 8: 'OCTAVOS', 4: 'CUARTOS', 2: 'SEMIFINALES', 1: 'FINAL' }[n] || 'RONDA');
const selHtml = (key, label, opts, val) => '<label class="ot-f"><span>' + label + '</span><select class="ot-in" data-set="' + key + '">' + opts.map(o => '<option value="' + o[0] + '"' + (String(o[0]) === String(val) ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label>';
const platB = p => '<span title="' + PLAT_LBL[p.plat] + '">' + (PLAT_ICON[p.plat] || '') + '</span>';
function rulesChips() {
  const s = T.settings;
  return '<div class="ot-chips"><span class="ot-badge">👥 ' + T.size + ' jugadores</span><span class="ot-badge">⏲️ ' + s.duration + ' min</span><span class="ot-badge">' + (s.gameMode === 'realista' ? '🟥 Realista' : '⚽ Clásico') + '</span><span class="ot-badge">⚖️ ' + (s.tiebreak === 'penalties_only' ? 'Penales directo' : 'Tiempo extra + penales') + '</span><span class="ot-badge">' + (s.format === 'groups' ? '📊 Grupos + Eliminatorias' : '⚔️ Eliminación directa · partido único') + '</span>' + (T.mode === 'custom' ? '<span class="ot-badge">🌐 Crossplay ' + (s.crossplay ? 'ACTIVADO' : 'DESACTIVADO') + '</span>' : '') + '</div>';
}
function head(title) {
  return '<div class="ot-row"><button class="ot-btn dark" data-act="leave">← Volver</button><div class="ot-h">' + title + '</div>' +
    (T && T.mode === 'custom' && isAdmin() ? '<span class="ot-badge admin">👑 ADMINISTRADOR</span>' : '') + '</div>';
}
function viewHub() {
  return '<div class="ot-grid2"><div class="ot-card"><div class="ot-h">⚡ Torneos Automáticos</div><p class="ot-p">Emparejamiento automático de 4, 8 o 16 jugadores. Si faltan jugadores, completá los cupos con bots inteligentes y empezá al instante.</p><div class="ot-chips"><span class="ot-badge auto">Votación de formato</span><span class="ot-badge auto">Votación de desempate</span></div><button class="ot-btn" data-act="go-auto">⚡ JUGAR TORNEO</button></div>' +
    '<div class="ot-card"><div class="ot-h">👑 Torneos Personalizados</div><p class="ot-p">Creá tu propio torneo con código compartible y sé el ADMINISTRADOR: definí cupo, crossplay, duración, modo, desempate y votaciones.</p><div class="ot-chips"><span class="ot-badge admin">👑 Rol ADMINISTRADOR</span></div><button class="ot-btn gold" data-act="go-custom">👑 CREAR / UNIRME</button></div></div>';
}
function viewCustomHub() {
  return '<div class="ot-row"><button class="ot-btn dark" data-act="back-hub">← Volver</button><div class="ot-h">👑 Torneos Personalizados</div></div>' +
    '<div class="ot-grid2"><div class="ot-card"><div class="ot-h">Crear torneo propio</div><p class="ot-p">Vas a ser el 👑 ADMINISTRADOR y recibirás un código para compartir con tus amigos.</p><button class="ot-btn gold" data-act="create-custom">👑 CREAR TORNEO</button></div>' +
    '<div class="ot-card"><div class="ot-h">Unirme con código</div><div class="ot-row"><input id="ot-code" class="ot-in" maxlength="20" placeholder="Código (futtorneo-1234)" autocomplete="off"><button class="ot-btn blue" data-act="join-custom">UNIRME</button></div></div></div>';
}
function viewLobby() {
  const auto = T.mode === 'auto', adm = isAdmin(), me = meId();
  let h = head(auto ? '⚡ Torneo Automático' : '🏆 Torneo Personalizado');
  if (!auto) {
    h += '<div class="ot-card"><div class="ot-sub">Código para compartir</div><div class="ot-row"><span class="ot-code">' + (T.code ? esc(T.code) : (net.offline ? 'Solo local (sin conexión)' : 'Generando código…')) + '</span>' +
      (T.code ? '<button class="ot-btn blue" data-act="copy-code">📋 Copiar</button>' : '') + '</div></div>';
  } else {
    h += '<div class="ot-card"><div class="ot-sub">Cantidad de jugadores</div><div class="ot-row">' + [4, 8, 16].map(n => '<button class="ot-chip' + (T.size === n ? ' on' : '') + '" data-act="size" data-n="' + n + '">' + n + '</button>').join('') + '</div><p class="ot-p">🔎 Buscando jugadores online… (' + T.players.length + '/' + T.size + '). Podés iniciar ya: los cupos vacíos se completan con bots inteligentes 🤖.</p></div>';
  }
  h += '<div class="ot-card"><div class="ot-h">👥 Jugadores (' + T.players.length + '/' + T.size + ')</div><div class="ot-slots">';
  for (let i = 0; i < T.size; i++) {
    const p = T.players[i];
    h += p ? '<div class="ot-slot' + (p.id === me ? ' me' : '') + '">' + platB(p) + ' ' + (p.id === T.adminId && !auto ? '👑 ' : '') + esc(p.name) + '</div>' : '<div class="ot-slot empty">🔎 Esperando…</div>';
  }
  h += '</div></div>';
  if (!auto && adm) {
    const s = T.settings;
    h += '<div class="ot-card"><div class="ot-h">⚙️ Panel de Administrador <span class="ot-badge admin">👑 ADMINISTRADOR</span></div><div class="ot-fg">' +
      selHtml('size', '👥 Cupo del torneo', [[4, '4 jugadores'], [8, '8 jugadores'], [16, '16 jugadores']], T.size) +
      selHtml('crossplay', '🌐 Crossplay', [['on', '🌐 Crossplay: ACTIVADO'], ['off', '🌐 Crossplay: DESACTIVADO']], s.crossplay ? 'on' : 'off') +
      '<label class="ot-f"><span>🏆 Formato de competición</span><select class="ot-in" disabled><option>⚔️ Eliminación directa (partido único)</option></select></label>' +
      selHtml('duration', '⏲️ Duración', [['3', '3 min'], ['5', '5 min'], ['7', '7 min']], s.duration) +
      selHtml('gameMode', '🎮 Modo', [['clasico', '⚽ Clásico'], ['realista', '🟥 Realista']], s.gameMode) +
      selHtml('tiebreak', '⚖️ Desempate', [['extra_penalties', '⏱️ Tiempo extra + Penales'], ['penalties_only', '🎯 Penales directo']], s.tiebreak) +
      '</div><label class="ot-sw"><input type="checkbox" data-set="votes"' + (s.votes ? ' checked' : '') + '><span>🗳️ Permitir votaciones de participantes (desempate y duración) antes de empezar</span></label>' +
      '<label class="ot-sw"><input type="checkbox" data-set="fillBots"' + (T.fillBots ? ' checked' : '') + '><span>🤖 Completar cupos libres con bots inteligentes</span></label></div>';
  } else if (!auto) {
    h += '<div class="ot-card"><div class="ot-h">📜 Reglas del torneo</div>' + rulesChips() + '<p class="ot-p">' + (T.settings.votes ? '🗳️ Las votaciones están habilitadas: vas a poder votar antes de empezar.' : '🗳️ Votaciones deshabilitadas: rigen las reglas del administrador.') + '</p></div>';
  }
  h += adm ? '<button class="ot-btn gold" data-act="start">' + (auto ? '▶ INICIAR (completar con bots)' : '▶ INICIAR TORNEO') + '</button>' : '<div class="ot-card"><p class="ot-p">⏳ Esperando que el 👑 administrador inicie el torneo…</p></div>';
  return h;
}
function viewVote() {
  const v = T.vote, k = v.steps[v.step], def = OPT[k], b = v.ballots[k] || {}, counts = {}, mine = b[meId()];
  Object.values(b).forEach(x => { counts[x] = (counts[x] || 0) + 1; });
  let h = head('🗳️ Votación obligatoria') + '<div class="ot-card"><div class="ot-row"><div class="ot-h">' + def.t + '</div><span class="ot-badge">Paso ' + (v.step + 1) + '/' + v.steps.length + '</span><span class="ot-badge">' + Object.keys(b).length + '/' + humans().length + ' votaron</span></div>' +
    '<div class="ot-row"><span class="ot-timer" data-ot-timer>' + Math.ceil(Math.max(0, v.ends - Date.now()) / 1000) + 's</span><div class="ot-bar" style="flex:1"><i data-ot-bar></i></div></div>' +
    '<div class="ot-opts">' + def.o.map(o => '<button class="ot-opt' + (mine === o[0] ? ' on' : '') + '" data-act="vote" data-k="' + k + '" data-v="' + o[0] + '">' + o[1] + '<small>' + esc(o[2]) + '</small><b>' + (counts[o[0]] || 0) + ' voto' + ((counts[o[0]] || 0) === 1 ? '' : 's') + '</b></button>').join('') + '</div>' +
    '<p class="ot-p">Los bots no votan. Si nadie vota, rige la opción por defecto.</p></div>';
  if (T.decided.length) h += '<div class="ot-card"><div class="ot-h">✅ Resultados</div>' + T.decided.map(x => '<div class="ot-p">' + esc(x) + '</div>').join('') + '</div>';
  return h;
}
function viewRun() {
  stageSet = new Set(stageMatches().map(m => m.id));
  let h = head(T.mode === 'auto' ? '⚡ Torneo Automático' : '🏆 Torneo Personalizado') + '<div class="ot-card">' + rulesChips() + '</div>';
  if (T.decided && T.decided.length) h += '<div class="ot-card"><div class="ot-h">🗳️ Votaciones</div>' + T.decided.map(x => '<div class="ot-p">' + esc(x) + '</div>').join('') + '</div>';
  if (T.champion) h += '<div class="ot-champ">🏆 CAMPEÓN DEL TORNEO<b>' + pname(T.champion) + '</b></div>';
  if (isAdmin() && T.phase === 'run') h += '<div class="ot-row"><button class="ot-btn blue" data-act="simstage">⏩ SIMULAR ETAPA</button><span class="ot-p">Los partidos con ▶ JUGAR se envían a la cancha; 🎲 SIMULAR resuelve al instante.</span></div>';
  if (T.groups) {
    h += '<div class="ot-grid2">' + T.groups.map(g => {
      const st = standings(g);
      return '<div class="ot-card"><div class="ot-h">GRUPO ' + g.n + '</div><table class="ot-tbl"><tr><th>#</th><th>Jugador</th><th>PJ</th><th>DG</th><th>PTS</th></tr>' +
        st.map((r, i) => '<tr class="' + (i < 2 ? 'q' : '') + '"><td>' + (i + 1) + '</td><td>' + pname(r.id) + '</td><td>' + r.pj + '</td><td>' + r.gd + '</td><td><b>' + r.pts + '</b></td></tr>').join('') + '</table>' +
        g.matches.map(m => '<div class="ot-gm"><span>' + pname(m.a) + ' ' + (m.done ? '<b>' + m.sa + '-' + m.sb + '</b>' : 'vs') + ' ' + pname(m.b) + '</span><span class="ot-act">' + acts(m) + '</span></div>').join('') + '</div>';
    }).join('') + '</div>';
  }
  if (T.rounds) h += '<div class="ot-card"><div class="ot-h">🏆 Llave · partido único</div><div class="ot-bracket">' + T.rounds.map(r => '<div class="ot-col"><div class="ot-rt">' + roundName(r.length) + '</div><div class="ot-ms">' + r.map(matchCard).join('') + '</div></div>').join('') + '</div></div>';
  if (T.phase === 'done') h += '<button class="ot-btn gold" data-act="leave">🏁 Finalizar</button>';
  return h;
}
function render() {
  if (!root) return;
  syncGlobals();
  let h;
  if (!T) h = V === 'customHub' ? viewCustomHub() : viewHub();
  else if (T.phase === 'lobby') h = viewLobby();
  else if (T.phase === 'vote' && T.vote) h = viewVote();
  else h = viewRun();
  root.innerHTML = '<div class="ot-wrap">' + h + '</div>';
  tick(true);
}
function tick(noClose) {
  if (!T || T.phase !== 'vote' || !T.vote || !root) return;
  const left = Math.max(0, T.vote.ends - Date.now());
  const tm = root.querySelector ? root.querySelector('[data-ot-timer]') : null, bar = root.querySelector ? root.querySelector('[data-ot-bar]') : null;
  if (tm) tm.textContent = Math.ceil(left / 1000) + 's';
  if (bar) bar.style.width = (left / VOTE_MS * 100) + '%';
  if (!noClose && left <= 0 && isAdmin()) closeStep();
}
function ensureTick() { if (!timer) timer = setInterval(() => tick(false), 250); }

/* ---------- eventos de UI ---------- */
function onClick(e) {
  const el = e.target && e.target.closest ? e.target.closest('[data-act]') : null; if (!el) return;
  const a = el.dataset.act;
  if (a === 'go-auto') { T = newT('auto'); net.role = 'host'; V = 'tour'; ensureTick(); render(); }
  else if (a === 'go-custom') { V = 'customHub'; render(); }
  else if (a === 'back-hub') { V = 'hub'; render(); }
  else if (a === 'leave') leave();
  else if (a === 'create-custom') { leave(true); T = newT('custom'); net.role = 'host'; V = 'tour'; ensureTick(); netHostOpen(); render(); }
  else if (a === 'join-custom') { const i = $('ot-code'); netJoin(i ? i.value : ''); }
  else if (a === 'copy-code') {
    const c = T && T.code; if (!c) return;
    const ok = () => toast('📋 Código copiado: ' + c);
    try { navigator.clipboard.writeText(c).then(ok, () => toast('Código: ' + c)); } catch (er) { toast('Código: ' + c); }
  }
  else if (a === 'size' && T && T.phase === 'lobby') { T.size = +el.dataset.n; commit(); }
  else if (a === 'start' && T && isAdmin() && T.phase === 'lobby') {
    if (T.mode === 'custom' && !T.fillBots && T.players.length < T.size) return toast('⚠️ Faltan jugadores: esperá que se unan o activá "Completar con bots".');
    if (T.mode === 'auto' || T.fillBots) fillBots();
    else { T.size = T.players.length; }
    if (T.mode === 'auto') startVote(['format', 'tiebreak']);
    else if (T.settings.votes) startVote(['tiebreak', 'duration']);
    else startTournament();
    commit();
  }
  else if (a === 'vote' && T && T.phase === 'vote') {
    if (net.role === 'client') { try { net.conn.send({ t: 'tv', k: el.dataset.k, v: el.dataset.v }); } catch (er) {} if (T.vote.ballots[el.dataset.k]) T.vote.ballots[el.dataset.k][meId()] = el.dataset.v; else T.vote.ballots[el.dataset.k] = { [meId()]: el.dataset.v }; render(); }
    else castVote('host', el.dataset.k, el.dataset.v);
  }
  else if (a === 'play') playMatch(el.dataset.m);
  else if (a === 'sim' && T && isAdmin()) { const m = findMatch(el.dataset.m); if (m && !m.done && m.a && m.b) { simMatch(m); toast('🎲 ' + resTxt(m)); commit(); } }
  else if (a === 'simstage' && T && isAdmin()) { stageMatches().forEach(m => { if (!m.done && m.a && m.b) simMatch(m); }); commit(); }
}
function onChange(e) {
  const el = e.target; if (!el || !el.dataset || !el.dataset.set || !T || !isAdmin() || T.phase !== 'lobby') return;
  const k = el.dataset.set;
  if (k === 'size') { const n = +el.value; if (n < T.players.length) { toast('⚠️ Ya hay ' + T.players.length + ' jugadores: no podés bajar el cupo a ' + n + '.'); render(); return; } T.size = n; }
  else if (k === 'crossplay') T.settings.crossplay = el.value === 'on';
  else if (k === 'votes') T.settings.votes = !!el.checked;
  else if (k === 'fillBots') T.fillBots = !!el.checked;
  else T.settings[k] = el.value;
  commit();
}
function onKey(e) { if (e.key === 'Enter' && e.target && e.target.id === 'ot-code') { const i = $('ot-code'); netJoin(i ? i.value : ''); } }
let bound = null;
function mount(r) {
  if (!r) return;
  root = r;
  if (bound !== r) { r.addEventListener('click', onClick); r.addEventListener('change', onChange); r.addEventListener('keydown', onKey); bound = r; }
  render();
}

/* ---------- API pública ---------- */
window.OnlineTournaments = {
  getState: () => T ? JSON.parse(JSON.stringify(T)) : null,
  /* Para que la cancha informe el resultado de un partido: reportResult('r0m0',{a:2,b:1}) o {a:1,b:1,pa:4,pb:3,et:true} */
  reportResult(matchId, r) {
    if (!T || !isAdmin() || T.phase !== 'run' || !r) return false;
    const m = findMatch(matchId); if (!m || m.done || !m.a || !m.b) return false;
    finish(m, Math.max(0, +r.a | 0), Math.max(0, +r.b | 0), { pa: r.pa == null ? null : +r.pa, pb: r.pb == null ? null : +r.pb, et: !!r.et });
    commit(); return true;
  },
  open: () => mount($('online-tournaments-root'))
};

/* ---------- arranque ---------- */
function init() {
  injectCss();
  if (!injectQuick()) { let n = 0; const iv = setInterval(() => { if (injectQuick() || ++n > 20) clearInterval(iv); }, 500); }
  D.addEventListener('online-lobby-tab', e => {
    const d = (e && e.detail) || {};
    if (d.tab === 'torneos') mount(d.root || $('online-tournaments-root'));
  });
  const r = $('online-tournaments-root'); if (r) mount(r);
}
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', init); else init();
})();
