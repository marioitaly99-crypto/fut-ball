/* FUT-BALL · OnlineTournaments.js
   - SALAS: no se inyecta nada (el ⚡ JUEGO RÁPIDO vive en index.html y el 💬 Chat Global solo en #lobby-chat-slot, sin barra inferior)
   - 🏆 TORNEOS (#online-tournaments-root): mismo layout de 3 columnas que 🏟️ SALAS
       Col. 1 (42%) 🏆 TORNEOS ACTIVOS (🤖 TORNEO FUT BALL automáticos + torneos creados por usuarios, lista compacta con scroll)
       Col. 2 (28%) 👑 CREAR TORNEO PERSONALIZADO + 🔑 UNIRSE A UN TORNEO PRIVADO
       Col. 3 (30%) 💬 Chat Global (#lobby-chat-slot, el mismo en SALAS y TORNEOS, con invitaciones a los torneos activos)
   - Sala de espera: a los 15 s sin completar el cupo se abre la votación (🤖 Añadir bots y empezar / ⏳ Esperar más jugadores),
     seguida de las votaciones de regla y desempate
   - Pestañas SALAS / TORNEOS: solo la activa en verde, la inactiva en gris oscuro
   - Evento 'tournament-match-start': detail { matchId, knockout, a, b, duration, goalLimit, rule, teamSize, gameMode, tiebreak }
     (rule: 'goals3' → duration 0 + goalLimit 3 · 'min5' / 'realista' → duration 5, sin límite de goles)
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
const WAIT_MS = 15000; /* espera en la sala antes de abrir la votación de bots */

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
#online-tournaments-root .ot-ch{font-weight:900;font-style:italic;font-size:1.15rem;text-transform:uppercase;letter-spacing:.03em;color:#ffe27a;padding-bottom:6px;border-bottom:2.5px solid #ffb020}
#online-tournaments-root .ot-cols{align-items:start}
#online-tournaments-root .ot-room{background:#161a1f;border:2.5px solid #0a1f3d;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px}
#online-tournaments-root .ot-div{text-align:center;color:#7c8794;font-size:.8rem;font-weight:800}
#ot-chat{display:none;flex-direction:column;color:#fff;box-sizing:border-box}
#ot-chat.show{display:flex}
#ot-chat *{box-sizing:border-box}
#ot-chat .oc-panel{display:none;flex-direction:column;gap:6px;height:min(50vh,340px);padding:8px;background:#262c34;border:2.5px solid #0a1f3d;border-top:0}
#ot-chat.open .oc-panel{display:flex}
#ot-chat .oc-msgs{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:3px;padding:6px;border-radius:10px;background:#161a1f;font-size:.85rem;word-break:break-word}
#ot-chat .oc-m{padding:2px 4px;border-radius:8px}
#ot-chat .oc-m.me b{color:#38bdf8}
#ot-chat .oc-m.inv{background:rgba(255,176,32,.14);border:1px solid #ffb020;padding:5px 7px}
#ot-chat .oc-t{color:#7c8794;font-size:.7rem;margin-right:5px}
#ot-chat .oc-empty{color:#7c8794;text-align:center;padding:10px;font-weight:700}
#ot-chat .oc-quick{display:flex;gap:6px;flex-wrap:wrap}
#ot-chat .oc-q.inv{color:#3a2300;background:linear-gradient(180deg,#ffe27a 0%,#ffb020 100%)}
#ot-chat .oc-m.bot b{color:#ffe27a}
#ot-chat .oc-q{cursor:pointer;padding:4px 10px;font-size:.75rem;font-weight:800;color:#cfe8ff;background:#1e2329;border:2px solid #0a1f3d;border-radius:999px}
#ot-chat .oc-row{display:flex;gap:6px}
#ot-chat #oc-in{flex:1;min-width:0;padding:8px 10px;font-size:16px;border-radius:10px;background:#161a1f;color:#fff;border:2px solid #0a1f3d}
#ot-chat .oc-btn{cursor:pointer;padding:6px 12px;font-size:.8rem;font-weight:900;color:#052e16;background:linear-gradient(180deg,#5fd35a 0%,#38a83a 100%);border:2px solid #0a1f3d;border-radius:10px;box-shadow:0 2px 0 #0a1f3d;white-space:nowrap}
#ot-chat .oc-btn.gold{color:#3a2300;background:linear-gradient(180deg,#ffe27a 0%,#ffb020 100%)}
#ot-chat .oc-hint{min-height:14px;font-size:.72rem;font-weight:700;color:#ffe27a}
#ot-chat.cool .oc-btn[data-oc="send"],#ot-chat.cool .oc-q{opacity:.5}
/* ===== 🏆 TORNEOS · 3 columnas (igual que SALAS) ===== */
#screen-lobby #lobbyTournaments:not(.hidden){display:flex;flex-direction:column;box-sizing:border-box;padding:48px 4px 6px;overflow-y:auto}
#screen-lobby #online-tournaments-root{flex:1 1 0;min-height:0;display:flex;flex-direction:column}
#online-tournaments-root .ot-wrap{flex:1 1 0;min-height:0;gap:0}
#online-tournaments-root .ot-3col{flex:1 1 0;min-height:0;display:grid;grid-template-columns:minmax(0,1fr);gap:46px 16px;align-content:start}
#online-tournaments-root .ot-3col>*{min-width:0}
#online-tournaments-root .ot-col2{display:flex;flex-direction:column;gap:46px}
#online-tournaments-root .ot-col2>.panel{flex:none;padding:16px 14px 12px;gap:6px}
#online-tournaments-root .ot-c1{min-height:0}
#online-tournaments-root .ot-c3{display:flex;flex-direction:column;min-height:280px}
#online-tournaments-root .ot-c3>#lobby-chat-slot{flex:1 1 0;min-height:0}
#screen-lobby #online-tournaments-root .ot-filters{display:flex;gap:6px;flex:none}
#screen-lobby #online-tournaments-root .ot-fil{flex:1 1 0;min-width:0;padding:5px 6px;font-size:.78rem;font-weight:900;white-space:nowrap;cursor:pointer;color:#cfe8ff;background:#1e2329;border:2.5px solid #0a1f3d;border-radius:12px;box-shadow:0 3px 0 rgba(0,0,0,.4)}
#screen-lobby #online-tournaments-root .ot-fil.on{background:linear-gradient(180deg,#38bdf8 0%,#1f8be3 100%);color:#04122f}
#screen-lobby #online-tournaments-root .ot-fil:active{transform:translateY(2px);box-shadow:0 1px 0 rgba(0,0,0,.4)}
#screen-lobby #online-tournaments-root #otList,#screen-lobby #online-tournaments-root .ot-scroll{display:flex;flex-direction:column;overflow-y:scroll;padding-right:8px;scrollbar-width:auto;scrollbar-color:#38bdf8 #161a1f}
#screen-lobby #online-tournaments-root #otList{flex:1 1 0;min-height:0;gap:5px}
#screen-lobby #online-tournaments-root .ot-scroll{flex:1 1 0;min-height:0;gap:12px}
#online-tournaments-root #otList::-webkit-scrollbar,#online-tournaments-root .ot-scroll::-webkit-scrollbar{width:12px}
#online-tournaments-root #otList::-webkit-scrollbar-track,#online-tournaments-root .ot-scroll::-webkit-scrollbar-track{background:#161a1f;border:2px solid #0a1f3d;border-radius:999px}
#online-tournaments-root #otList::-webkit-scrollbar-thumb,#online-tournaments-root .ot-scroll::-webkit-scrollbar-thumb{background:#38bdf8;border:2px solid #0a1f3d;border-radius:999px;min-height:36px}
#screen-lobby #online-tournaments-root #otList .room{flex:none;padding:6px 10px;border-radius:12px;gap:8px}
#screen-lobby #online-tournaments-root #otList .room b{font-size:.92rem}
#screen-lobby #online-tournaments-root #otList .room .label{font-size:.78rem}
#screen-lobby #online-tournaments-root #otList .room .count{font-size:1.05rem}
#screen-lobby #online-tournaments-root #otList .room button{padding:3px 12px;font-size:.82rem;border-radius:10px;box-shadow:0 2px 0 #052e16;white-space:nowrap}
#screen-lobby #online-tournaments-root .ot-col2 input:not([type=radio]):not([type=checkbox]),#screen-lobby #online-tournaments-root .ot-col2 select{height:32px;box-sizing:border-box;padding:0 10px;font-size:.88rem;border-radius:10px;width:100%;min-width:0;flex:none}
#screen-lobby #online-tournaments-root .ot-col2 select{padding-right:34px}
#online-tournaments-root .ot-crow{display:grid;grid-template-columns:1fr 84px;gap:8px;align-items:center}
#screen-lobby #online-tournaments-root .ot-col2 .radios{gap:12px;flex-wrap:nowrap}
#screen-lobby #online-tournaments-root .ot-col2 .radios label{font-size:.88rem;gap:6px;white-space:nowrap}
#screen-lobby #online-tournaments-root .ot-col2 .radios input[type=radio]{width:18px;height:18px;padding:0}
#online-tournaments-root .ot-jrow{display:flex;gap:8px;align-items:center}
#screen-lobby #online-tournaments-root .ot-col2 .ot-jrow input:not([type=radio]):not([type=checkbox]){flex:1 1 0;width:auto}
#screen-lobby #online-tournaments-root .ot-col2 .panel>h2{font-size:.9rem;padding:0 14px;max-width:calc(100% - 16px);overflow:hidden;white-space:nowrap}
#screen-lobby #online-tournaments-root .ot-jrow button{height:32px;padding:0 16px;font-size:.9rem;flex:none}
#screen-lobby #online-tournaments-root .ot-col2 .ot-btn.gold{height:36px;padding:5px 14px;font-size:1rem}
#online-tournaments-root .ot-col2 .ot-sw{font-size:.8rem;gap:8px}
@media(min-width:901px){
 #online-tournaments-root .ot-3col{grid-template-columns:42fr 28fr 30fr;grid-template-rows:minmax(0,1fr);gap:0 16px;align-content:stretch;min-height:540px}
 #online-tournaments-root .ot-3col>.ot-c1{grid-column:1;grid-row:1}
 #online-tournaments-root .ot-3col>.ot-c2{grid-column:2;grid-row:1;align-self:start}
 #online-tournaments-root .ot-3col>.ot-c3{grid-column:3;grid-row:1;min-height:0}
 #online-tournaments-root .ot-3col.in-t>.ot-c1{grid-column:1/3}
}
@media(min-width:901px) and (max-height:520px){#online-tournaments-root .ot-3col{min-height:0}#screen-lobby #online-tournaments-root #otList{min-height:180px}}
@media(max-width:900px){
 #screen-lobby #online-tournaments-root #otList{flex:0 0 auto;min-height:120px;max-height:min(34dvh,240px)}
 #screen-lobby #online-tournaments-root .ot-scroll{flex:0 0 auto;overflow:visible;padding-right:0}
}
/* 💬 Chat Global embebido en #lobby-chat-slot (SALAS y TORNEOS) */
#ot-chat.embed{position:static;display:flex;flex-direction:column;flex:1 1 0;min-height:0;width:auto;max-width:none;margin:0;padding:0;z-index:auto}
#ot-chat.embed .oc-panel{display:flex;flex:1 1 0;min-height:0;height:auto;padding:0;gap:8px;background:transparent;border:0}
#ot-chat.embed .oc-msgs{border:2px solid #0a1f3d;border-radius:14px;background:rgba(4,18,48,.55);padding:8px;gap:5px;font-size:.9rem}
#ot-chat.embed .oc-m{padding:5px 9px;border-radius:12px;background:rgba(255,255,255,.06)}
#ot-chat.embed .oc-m.me{background:rgba(56,189,248,.18);align-self:flex-end;max-width:92%}
#ot-chat.embed .oc-m.inv{background:rgba(255,176,32,.14)}
#ot-chat.embed .oc-quick{flex:none}
#ot-chat.embed .oc-row{flex:none}
#ot-chat.embed #oc-in{padding:9px 12px;border-radius:12px}
#screen-lobby #ot-chat.embed .oc-btn{padding:4px 12px;font-size:.8rem;border-radius:10px;box-shadow:0 2px 0 #052e16}
#screen-lobby #ot-chat.embed .oc-btn.gold{background:linear-gradient(180deg,#ffe27a 0%,#ffb020 100%);color:#3a2300;box-shadow:0 2px 0 #7a4a00}
#screen-lobby #ot-chat.embed .oc-q{padding:4px 10px;font-size:.75rem;font-weight:800;color:#cfe8ff;background:#1e2329;border:2px solid #0a1f3d;border-radius:999px;box-shadow:none}
#screen-lobby #ot-chat.embed .oc-q.inv{color:#3a2300;background:linear-gradient(180deg,#ffe27a 0%,#ffb020 100%)}
#screen-lobby #ot-chat.embed .oc-row{align-items:center}
#screen-lobby #ot-chat.embed #oc-in{height:34px;box-sizing:border-box}
/* 📱 Celulares: el lobby online pasa a 1 columna apilada (SALAS, CREAR SALA, UNIRSE y CHAT GLOBAL), cómoda y táctil */
@media(max-width:900px){
 #screen-lobby .grid{overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-y:contain;scroll-behavior:smooth}
 #screen-lobby #lobbySalas{grid-template-columns:minmax(0,1fr)!important;grid-template-rows:none!important;column-gap:0!important;row-gap:46px!important;width:96vw;max-width:100%;min-height:0!important;flex:none;padding-bottom:16px!important}
 #screen-lobby #lobbySalas>.panel,#screen-lobby #lobbySalas>#lobbyCol2,#screen-lobby #lobby-chat-slot{grid-column:1!important;grid-row:auto!important;min-width:0;align-self:stretch}
 #screen-lobby #lobbySalas>#lobbyCol2{display:flex;flex-direction:column;gap:46px}
 #screen-lobby #lobbySalas #roomList{height:auto;min-height:160px;max-height:min(46dvh,360px);-webkit-overflow-scrolling:touch}
 #screen-lobby #lobbySalas .lfilters{flex-wrap:wrap}
 #screen-lobby #lobbySalas .lfil,#screen-lobby #lobbySalas .lquick{min-height:44px;font-size:.85rem;padding:8px 12px}
 #screen-lobby #lobbySalas .room{padding:10px 12px}
 #screen-lobby #lobbySalas .room button{min-height:40px;padding:6px 18px;font-size:.95rem}
 #screen-lobby #lobbySalas input:not([type=radio]):not([type=checkbox]),#screen-lobby #lobbySalas select,#screen-lobby #lobbySalas #create,#screen-lobby #lobbySalas #codeGo{min-height:44px;font-size:16px}
 #screen-lobby #lobby-chat-slot{min-height:min(62dvh,460px)}
 #screen-lobby #ot-chat.embed .oc-q{min-height:36px;padding:6px 12px;font-size:.82rem}
 #screen-lobby #ot-chat.embed .oc-btn{min-height:38px;padding:6px 16px;font-size:.9rem}
 #screen-lobby #ot-chat.embed #oc-in{height:44px;font-size:16px}
 #screen-lobby #ot-chat.embed .oc-msgs{font-size:1rem;-webkit-overflow-scrolling:touch}
 #screen-lobby #online-tournaments-root #otList{min-height:160px;max-height:min(46dvh,360px)}
 #screen-lobby #online-tournaments-root .ot-fil{min-height:44px;font-size:.85rem}
 #screen-lobby #online-tournaments-root #otList .room{padding:10px 12px}
 #screen-lobby #online-tournaments-root #otList .room button{min-height:40px;padding:6px 18px;font-size:.95rem}
 #screen-lobby #online-tournaments-root .ot-col2 input:not([type=radio]):not([type=checkbox]),#screen-lobby #online-tournaments-root .ot-col2 select,#screen-lobby #online-tournaments-root .ot-jrow button{height:44px;font-size:16px}
 #screen-lobby #online-tournaments-root .ot-col2 .ot-btn.gold{height:48px}
 #online-tournaments-root .ot-c3{min-height:min(62dvh,460px)}
}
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

/* ====================== 🏆 TORNEOS ====================== */
const BOTS = ['Rayo', 'Tano', 'Pelusa', 'Fideo', 'Toro', 'Cacho', 'Chiqui', 'Maxi', 'Lolo', 'Nico', 'Bocha', 'Dibu', 'Kun', 'Pipa', 'Gringo', 'Colo', 'Mono', 'Turco'];
const OPT = {
  format: { t: '🏆 Formato de Competición', o: [['direct', '⚔️ Eliminación Directa', 'Partido único · cruces directos'], ['groups', '📊 Grupos + Eliminatorias', 'Fase de grupos y luego llaves']] },
  tiebreak: { t: '⚖️ Resolución de Empates', o: [['extra_penalties', '⏱️ Tiempo Extra + Penales', 'Si empatan: alargue y luego penales'], ['penalties_only', '🎯 Penales Directo (sin tiempo extra)', 'Si empatan: penales de inmediato']] },
  rule: { t: '⚽ Regla del Modo Clásico', o: [['goals3', '🥅 3 goles', 'Gana el primero en llegar a 3 goles'], ['min5', '⏲️ 5 minutos', '5 minutos sin límite de goles']] },
  fill: { t: '🤖 ¿Cómo seguimos?', o: [['bots', '🤖 Añadir bots y empezar', 'Se completan los puestos libres con bots'], ['wait', '⏳ Esperar más jugadores', 'Se espera 15 s más a que se sumen']] },
  duration: { t: '⏲️ Duración del Partido', o: [['3', '3 min', ''], ['5', '5 min', ''], ['7', '7 min', '']] }
};
const optLbl = (k, v) => { const o = OPT[k].o.find(x => x[0] === String(v)); return o ? o[1] : String(v); };

let root = null, T = null, V = 'hub', timer = null, closing = false, stageSet = new Set();
const net = { role: null, peer: null, conn: null, conns: [], myId: null, offline: false };
const meId = () => net.role === 'client' ? net.myId : 'host';
const isAdmin = () => net.role !== 'client';

function newT(mode, kind, o) {
  o = o || {};
  return {
    mode, kind: kind || null, teamSize: 1, teams: null, phase: 'lobby', size: mode === 'auto' ? 12 : (o.size || 8), adminId: 'host', code: null, fillBots: true,
    name: mode === 'auto' ? '' : String(o.name || ''), priv: mode === 'custom' && !!o.priv, waitEnds: Date.now() + WAIT_MS,
    settings: { format: 'direct', tiebreak: o.tiebreak === 'penalties_only' ? 'penalties_only' : 'extra_penalties', duration: '5', classicRule: 'goals3', gameMode: kind === 'realistic' ? 'realista' : (o.gameMode === 'realista' ? 'realista' : 'clasico'), crossplay: o.crossplay !== false, votes: o.votes !== false },
    players: [{ id: 'host', name: nick(), plat: plat(), bot: false }],
    vote: null, decided: [], groups: null, rounds: null, champion: null, seq: 0
  };
}
const humans = () => T.players.filter(p => !p.bot);
const pl = id => T.players.find(p => p.id === id);
const ent = id => (T.teams && T.teams.find(t => t.id === id)) || pl(id);
function ruleOf(s) {
  if (s.gameMode === 'realista') return { rule: 'realista', duration: 5, goalLimit: 0 };
  return s.classicRule === 'goals3' ? { rule: 'goals3', duration: 0, goalLimit: 3 } : { rule: 'min5', duration: 5, goalLimit: 0 };
}
const autoTeamSize = () => Math.max(1, Math.min(3, Math.ceil(humans().length / 4)));
function fillBots() {
  let target = T.size;
  if (T.mode === 'auto') { T.teamSize = autoTeamSize(); target = 4 * T.teamSize; T.size = target; }
  const used = new Set(T.players.map(p => p.name)), pool = shuffle(BOTS).filter(n => !used.has(n));
  while (T.players.length < target) {
    const name = pool.length ? pool.pop() : 'Bot' + (T.seq + 1);
    T.players.push({ id: 'b' + (++T.seq), name, plat: 'pc', bot: true, str: +(0.8 + Math.random() * 0.5).toFixed(2) });
  }
}
function syncGlobals() { if (T && T.settings) T.settings.duration = String(ruleOf(T.settings).duration); if (T && T.settings) window._tournamentTiebreaker = T.settings.tiebreak === 'penalties_only' ? 'penalties_only' : 'extra_penalties'; }

/* ---------- red (PeerJS) para torneos personalizados ---------- */
function snapshot() {
  const s = JSON.parse(JSON.stringify(T));
  if (s.vote) s.vote.left = Math.max(0, T.vote.ends - Date.now());
  s.waitLeft = T.waitEnds ? Math.max(0, T.waitEnds - Date.now()) : 0;
  return s;
}
function bcast(m) { net.conns.forEach(c => { try { if (c.open) c.send(m); } catch (e) {} }); }
function broadcast() { if (net.role === 'host' && net.conns.length) bcast({ t: 'ts', s: snapshot() }); }
function commit() {
  if (T && T.mode === 'auto' && T.phase === 'lobby' && isAdmin() && humans().length >= T.size) { startLobby(); return; }
  broadcast(); render();
}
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
  const fail = m => { if (net.peer !== pr) return; leave(true); V = 'hub'; render(); toast(m); };
  const tm = setTimeout(() => { if (!ok) fail('⚠️ No se encontró el torneo (revisá el código).'); }, 9000);
  pr.on('error', e => { clearTimeout(tm); fail(e && e.type === 'peer-unavailable' ? '⚠️ No se encontró el torneo (revisá el código).' : '⚠️ No se pudo conectar al servidor online.'); });
  pr.on('open', id => {
    net.myId = id;
    const c = pr.connect(code, { reliable: true, serialization: 'json' }); net.conn = c;
    c.on('open', () => { try { c.send({ t: 'tj', nick: nick(), plat: plat() }); } catch (e) {} });
    c.on('data', m => {
      if (net.conn !== c || !m || typeof m !== 'object') return;
      if (m.t === 'ts' && m.s) {
        ok = true; clearTimeout(tm); T = m.s; if (T.vote) T.vote.ends = Date.now() + (T.vote.left || 0); T.waitEnds = Date.now() + (T.waitLeft || 0);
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
  try { regSync(); } catch (e) {}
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
const stepsFor = () => T.mode === 'auto' ? (T.kind === 'classic' ? ['rule', 'tiebreak'] : ['tiebreak']) : (T.settings.gameMode === 'clasico' ? ['rule', 'tiebreak'] : ['tiebreak']);
const waitVoteOn = () => !!T && (T.mode === 'auto' || !!(T.settings && T.settings.votes));
/* Pasados 15 s sin completar el cupo: votación entre los presentes (bots / esperar) + votaciones de regla y desempate */
function startFillVote() {
  if (!T || !isAdmin() || T.phase !== 'lobby') return;
  startVote(['fill'].concat(stepsFor())); commit();
}
function closeStep() {
  if (closing || !T || T.phase !== 'vote' || !T.vote) return;
  closing = true;
  const k = T.vote.steps[T.vote.step], b = T.vote.ballots[k] || {}, counts = {};
  Object.values(b).forEach(x => { counts[x] = (counts[x] || 0) + 1; });
  let best = 0; Object.values(counts).forEach(n => { if (n > best) best = n; });
  let win;
  const sk = k === 'rule' ? 'classicRule' : k;
  if (!best) win = (k !== 'fill' && OPT[k].o.some(o => o[0] === String(T.settings[sk]))) ? String(T.settings[sk]) : OPT[k].o[0][0];
  else { const tops = Object.keys(counts).filter(x => counts[x] === best); win = tops[rnd(tops.length)]; }
  const note = OPT[k].t + ': ' + optLbl(k, win) + (best ? ' (' + best + ' voto' + (best > 1 ? 's' : '') + ')' : ' (sin votos · por defecto)');
  if (k === 'fill') {
    if (win === 'wait') { T.phase = 'lobby'; T.vote = null; T.decided = []; T.waitEnds = Date.now() + WAIT_MS; closing = false; commit(); return; }
    T.fillBots = true;
  } else T.settings[sk] = win;
  T.decided.push(note);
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
  const s = T.settings; s.format = 'direct';
  fillBots();
  T.teams = null; let ids;
  if (T.mode === 'auto' && (T.teamSize || 1) > 1) {
    const ts = T.teamSize, ps = shuffle(T.players.map(p => p.id)); T.teams = [];
    for (let i = 0; i < 4; i++) {
      const mem = ps.slice(i * ts, i * ts + ts), ms = mem.map(x => pl(x));
      T.teams.push({ id: 't' + i, team: true, members: mem, name: ms.map(x => x.name).join(' + '), bot: ms.every(x => x.bot), plat: (ms.find(x => !x.bot) || ms[0]).plat, str: +(ms.reduce((a, x) => a + (x.bot ? (x.str || 1) : 1.05), 0) / ms.length).toFixed(2) });
    }
    ids = shuffle(T.teams.map(t => t.id));
  } else ids = shuffle(T.players.map(p => p.id));
  T.groups = null; T.rounds = null;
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
const strength = id => { const p = ent(id); return p ? (p.team ? p.str : (p.bot ? (p.str || 1) : 1.05)) : 1; };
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
function simMatch(m) {
  const gl = ruleOf(T.settings).goalLimit;
  if (gl) { const a = strength(m.a), b = strength(m.b); let sa = 0, sb = 0; while (sa < gl && sb < gl) { if (Math.random() < a / (a + b)) sa++; else sb++; } finish(m, sa, sb); }
  else { const s = simScore(m); finish(m, s[0], s[1]); }
}
const pinfo = id => {
  const p = ent(id) || {};
  return { id, name: p.name, bot: !!p.bot, plat: p.plat, team: !!p.team, members: p.team ? p.members.map(x => { const q = pl(x) || {}; return { id: x, name: q.name, bot: !!q.bot, plat: q.plat }; }) : undefined };
};
const resTxt = m => (ent(m.a) ? ent(m.a).name : '?') + ' ' + m.sa + '-' + m.sb + ' ' + (ent(m.b) ? ent(m.b).name : '?') + (m.pa != null ? ' (pen ' + m.pa + '-' + m.pb + ')' : '') + (m.et ? ' · TE' : '');
function playMatch(id) {
  const m = findMatch(id); if (!m || m.done || !m.a || !m.b || !isAdmin()) return;
  const ru = ruleOf(T.settings);
  const ev = new CustomEvent('tournament-match-start', { cancelable: true, detail: { matchId: m.id, knockout: m.ko, a: pinfo(m.a), b: pinfo(m.b), duration: ru.duration, goalLimit: ru.goalLimit, rule: ru.rule, teamSize: T.teamSize || 1, gameMode: T.settings.gameMode, tiebreak: T.settings.tiebreak } });
  if (D.dispatchEvent(ev)) { simMatch(m); toast('🎮 ' + resTxt(m)); commit(); }
  else toast('🎮 Partido enviado a la cancha…');
}

/* ---------- vistas ---------- */
const pHuman = id => { const p = ent(id); return !!p && !p.bot; };
const isMine = id => { const p = ent(id); return !!id && (id === meId() || (!!p && !!p.team && p.members.indexOf(meId()) >= 0)); };
const tTitle = () => T.mode === 'auto' ? '🤖 TORNEO FUT BALL · ' + (T.kind === 'realistic' ? 'Realista' : 'Clásico') : '🏆 ' + esc(T.name || 'Torneo Personalizado');
function pname(id) {
  const p = ent(id); if (!p) return 'Por definir';
  return (p.team ? '👥 ' : p.bot ? '🤖 ' : '') + (T.mode === 'custom' && id === T.adminId ? '👑 ' : '') + esc(p.name);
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
  return '<div class="ot-team' + (m.w && m.w === id ? ' win' : '') + (id && isMine(id) ? ' me' : '') + '"><span>' + pname(id) + '</span><b>' + scoreCell(m, id) + '</b></div>';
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
  const s = T.settings, r = ruleOf(s), auto = T.mode === 'auto', pend = auto && T.phase === 'lobby', ts = T.teamSize || 1;
  const sizeB = auto ? '👥 ' + (pend ? 'Equipos adaptativos' : ts + 'v' + ts + ' · 4 equipos') : '👥 ' + T.size + ' jugadores';
  const ruleB = pend && T.kind === 'classic' ? '🗳️ 3 goles o 5 min (se vota)' : r.rule === 'goals3' ? '🥅 3 goles' : r.rule === 'min5' ? '⏲️ 5 min · sin límite de goles' : '⏲️ 5 min';
  const tbB = pend ? '🗳️ Desempate (se vota)' : '⚖️ ' + (s.tiebreak === 'penalties_only' ? 'Penales directo' : 'Tiempo extra + penales');
  return '<div class="ot-chips"><span class="ot-badge">' + sizeB + '</span><span class="ot-badge">' + ruleB + '</span><span class="ot-badge">' + (s.gameMode === 'realista' ? '🟥 Realista' : '⚽ Clásico') + '</span><span class="ot-badge">' + tbB + '</span><span class="ot-badge">⚔️ Eliminación directa · partido único</span>' + (T.mode === 'custom' ? '<span class="ot-badge">🌐 Crossplay ' + (s.crossplay ? 'ACTIVADO' : 'DESACTIVADO') + '</span>' : '') + '</div>';
}
function head(title) {
  return '<div class="ot-row"><button class="ot-btn dark" data-act="leave">← Volver</button><div class="ot-h">' + title + '</div>' +
    (T && T.mode === 'custom' && isAdmin() ? '<span class="ot-badge admin">👑 ADMINISTRADOR</span>' : '') + '</div>';
}
/* ---------- 🏆 TORNEOS ACTIVOS (columna izquierda) ---------- */
let LF = 'all', lastList = '';
function rowAuto(k) {
  const cl = k === 'classic', inRoom = !!T && T.mode === 'auto' && T.phase === 'lobby' && T.kind === k, n = inRoom ? humans().length : 0;
  return '<div class="room"><div class="i"><b>🤖 TORNEO FUT BALL · ' + (cl ? 'Clásico' : 'Realista') + '</b><span class="label"><span class="pbadge cross">🌐 Público</span> ' + (cl ? '3 goles o 5 min' : '5 min') + ' · Eliminación Directa</span></div>' +
    '<div class="count' + (n >= 12 ? ' full' : '') + '">' + n + '/12</div><button type="button" data-act="join-auto" data-k="' + k + '">' + (inRoom ? '✅ Dentro' : 'Unirse') + '</button></div>';
}
function rowUser(e) {
  const mine = !!T && T.code === e.code, full = e.n >= e.max;
  return '<div class="room"><div class="i"><b>' + esc(e.name) + '</b><span class="label"><span class="pbadge mobile">👑 Por ' + esc(e.owner) + '</span> <span class="pbadge' + (e.priv ? '' : ' cross') + '">' + (e.priv ? '🔒 Privado' : '🌐 Público') + '</span> ' + (e.mode === 'realista' ? 'Realista' : 'Clásico') + ' · Eliminación Directa</span></div>' +
    '<div class="count' + (full ? ' full' : '') + '">' + e.n + '/' + e.max + '</div><button type="button" data-act="join-reg" data-c="' + esc(e.code) + '">' + (mine ? '✅ Dentro' : 'Unirse') + '</button></div>';
}
function listHtml() {
  const us = reg.items();
  let h = '';
  if (LF !== 'user') h += rowAuto('classic') + rowAuto('realistic');
  if (LF !== 'auto') h += us.map(rowUser).join('');
  if (LF === 'user' && !us.length) h = '<div class="label" style="text-align:center;padding:14px">Todavía no hay torneos de usuarios. ¡Creá el tuyo! 👑</div>';
  return h;
}
function listRefresh() {
  const el = $('otList'); if (!el) return;
  const h = listHtml(); if (h === lastList) return;
  lastList = h; const st = el.scrollTop; el.innerHTML = h; el.scrollTop = st;
}
function colList() {
  lastList = listHtml();
  const chip = (f, t) => '<button type="button" class="ot-fil' + (LF === f ? ' on' : '') + '" data-act="lf" data-f="' + f + '">' + t + '</button>';
  return '<section class="panel ot-c1"><h2><span>🏆 Torneos activos</span></h2><div class="ot-filters">' + chip('all', '🌐 TODOS') + chip('auto', '🤖 FUT BALL') + chip('user', '👑 USUARIOS') + '</div>' +
    '<div id="otList">' + lastList + '</div></section>';
}
function colCreate() {
  return '<section class="panel" id="otCreate"><h2>👑 Crear torneo personalizado</h2>' +
    '<input id="ot-cname" class="ot-in" maxlength="24" placeholder="Nombre del torneo" autocomplete="off">' +
    '<div class="ot-crow"><div class="radios"><label><input type="radio" name="otvis" value="pub" checked> 🌐 Público</label><label><input type="radio" name="otvis" value="priv"> 🔒 Privado</label></div>' +
    '<select id="ot-csize" class="ot-in" title="Cupo"><option value="4">4</option><option value="8" selected>8</option><option value="16">16</option></select></div>' +
    '<select id="ot-cmode" class="ot-in" title="Modo"><option value="clasico">⚽ Modo Clásico (3 goles o 5 min)</option><option value="realista">🟥 Modo Realista (5 min)</option></select>' +
    '<select id="ot-ctie" class="ot-in" title="Desempate"><option value="extra_penalties">⚖️ Desempate: Tiempo extra + Penales</option><option value="penalties_only">⚖️ Desempate: Penales directo</option></select>' +
    '<select id="ot-ccross" class="ot-in" title="Crossplay"><option value="on">🌐 Crossplay: ACTIVADO</option><option value="off">🌐 Crossplay: DESACTIVADO</option></select>' +
    '<label class="ot-sw"><input type="checkbox" id="ot-cvotes" checked><span>🗳️ Habilitar votaciones <span class="ot-badge admin">👑 ADMINISTRADOR</span></span></label>' +
    '<button type="button" class="ot-btn gold" data-act="create-custom">👑 CREAR TORNEO</button></section>';
}
function colJoin() {
  return '<section class="panel" id="otJoin"><h2>🔑 Unirse a un torneo privado</h2>' +
    '<div class="ot-jrow"><input id="ot-code" class="ot-in" maxlength="20" placeholder="Código (futtorneo-1234)" autocomplete="off"><button type="button" class="ot-btn blue" data-act="join-custom">Unirse</button></div></section>';
}
function viewHub() {
  return '<div class="ot-3col">' + colList() + '<div class="ot-col2 ot-c2">' + colCreate() + colJoin() + '</div><div class="ot-c3" data-ot-chat></div></div>';
}
function viewLobby() {
  const auto = T.mode === 'auto', adm = isAdmin(), me = meId();
  let h = head('🚪 Sala de espera');
  if (!auto) {
    h += '<div class="ot-card"><div class="ot-sub">Código para compartir</div><div class="ot-row"><span class="ot-code">' + (T.code ? esc(T.code) : (net.offline ? 'Solo local (sin conexión)' : 'Generando código…')) + '</span>' +
      (T.code ? '<button class="ot-btn blue" data-act="copy-code">📋 Copiar</button>' : '') + '</div></div>';
  } else {
    const ts = autoTeamSize();
    h += '<div class="ot-card"><div class="ot-sub">Equipos adaptativos</div><div class="ot-chips"><span class="ot-badge auto">👥 ' + ts + 'v' + ts + ' · 4 equipos</span></div><p class="ot-p">🔎 Esperando jugadores… (' + T.players.length + '/' + T.size + '). Con los inscriptos actuales se arman equipos de ' + ts + ' (' + ts + 'v' + ts + '). El torneo arranca solo al completarse el cupo; pasados 15 s sin completarse se abre la votación entre los presentes (bots / esperar). También podés iniciar ya y los puestos libres se completan con bots 🤖.</p></div>' +
      '<div class="ot-card"><div class="ot-h">📜 Reglas</div>' + rulesChips() + '<p class="ot-p">🗳️ Antes de empezar se vota: ' + (T.kind === 'classic' ? 'regla (3 goles o 5 min) y ' : '') + 'desempate (Tiempo extra + Penales o Penales directo).</p></div>';
  }
  if (waitVoteOn() && T.players.length < T.size) h += '<div class="ot-card"><div class="ot-h">⏳ Esperando jugadores… <span class="ot-timer" data-ot-wait>' + Math.ceil(Math.max(0, (T.waitEnds || 0) - Date.now()) / 1000) + 's</span></div><div class="ot-bar"><i data-ot-waitbar></i></div><p class="ot-p">Si no se completa el cupo (' + T.players.length + '/' + T.size + '), se abre la votación entre los presentes: 🤖 Añadir bots y empezar o ⏳ Esperar más jugadores.</p></div>';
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
      selHtml('gameMode', '🎮 Modo', [['clasico', '⚽ Clásico'], ['realista', '🟥 Realista (5 min)']], s.gameMode) +
      (s.gameMode === 'clasico' ? selHtml('classicRule', '⚽ Regla del Clásico', [['goals3', '🥅 3 goles'], ['min5', '⏲️ 5 min · sin límite de goles']], s.classicRule) : '') +
      selHtml('tiebreak', '⚖️ Desempate', [['extra_penalties', '⏱️ Tiempo extra + Penales'], ['penalties_only', '🎯 Penales directo']], s.tiebreak) +
      '</div><label class="ot-sw"><input type="checkbox" data-set="votes"' + (s.votes ? ' checked' : '') + '><span>🗳️ Permitir votaciones de participantes (desempate y regla del Clásico) antes de empezar</span></label>' +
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
  let h = head(T.phase === 'done' ? '🏁 Torneo finalizado' : '⚔️ Eliminación directa') + '<div class="ot-card">' + rulesChips() + '</div>';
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
function layout() {
  if (!T) return viewHub();
  const inner = T.phase === 'lobby' ? viewLobby() : (T.phase === 'vote' && T.vote) ? viewVote() : viewRun();
  return '<div class="ot-3col in-t"><section class="panel ot-c1"><h2>' + tTitle() + '</h2><div class="ot-scroll">' + inner + '</div></section><div class="ot-c3" data-ot-chat></div></div>';
}
function stashChat() {
  const sl = $('lobby-chat-slot');
  if (sl && root && root.contains(sl)) { const g = $('lobbySalas'); if (g) g.appendChild(sl); }
}
/* El mismo #lobby-chat-slot se muestra en SALAS (3ª columna del grid) y en TORNEOS (3ª columna de este layout) */
function placeChat() {
  const sl = $('lobby-chat-slot'); if (!sl) return;
  const tor = !!root && root.isConnected && root.offsetParent !== null;
  if (tor) { const ph = root.querySelector('[data-ot-chat]'); if (ph && sl.parentNode !== ph) { ph.appendChild(sl); chatRender(); } }
  else { const g = $('lobbySalas'); if (g && sl.parentNode !== g) { g.appendChild(sl); chatRender(); } }
}
function render() {
  if (!root) return;
  syncGlobals();
  stashChat();
  root.innerHTML = '<div class="ot-wrap">' + layout() + '</div>';
  placeChat();
  tick(true);
  try { regSync(); } catch (e) {}
  if (chat.el && chat.open) chatInv();
}
function tick(noClose) {
  if (!T || !root) return;
  if (T.phase === 'lobby') {
    const lw = T.waitEnds ? Math.max(0, T.waitEnds - Date.now()) : 0;
    const w = root.querySelector('[data-ot-wait]'), wb = root.querySelector('[data-ot-waitbar]');
    if (w) w.textContent = Math.ceil(lw / 1000) + 's';
    if (wb) wb.style.width = (lw / WAIT_MS * 100) + '%';
    if (!noClose && lw <= 0 && isAdmin() && waitVoteOn() && T.players.length < T.size) startFillVote();
    return;
  }
  if (T.phase !== 'vote' || !T.vote) return;
  const left = Math.max(0, T.vote.ends - Date.now());
  const tm = root.querySelector('[data-ot-timer]'), bar = root.querySelector('[data-ot-bar]');
  if (tm) tm.textContent = Math.ceil(left / 1000) + 's';
  if (bar) bar.style.width = (left / VOTE_MS * 100) + '%';
  if (!noClose && left <= 0 && isAdmin()) closeStep();
}
function ensureTick() { if (!timer) timer = setInterval(() => tick(false), 250); }

/* ---------- eventos de UI ---------- */
function startLobby() {
  if (!T || !isAdmin() || T.phase !== 'lobby') return;
  if (T.mode === 'custom' && !T.fillBots && T.players.length < T.size) return toast('⚠️ Faltan jugadores: esperá que se unan o activá "Completar con bots".');
  if (T.mode === 'auto' || T.fillBots) fillBots(); else T.size = T.players.length;
  if (T.mode === 'auto') startVote(T.kind === 'classic' ? ['rule', 'tiebreak'] : ['tiebreak']);
  else if (T.settings.votes) startVote(T.settings.gameMode === 'clasico' ? ['rule', 'tiebreak'] : ['tiebreak']);
  else startTournament();
  commit();
}
function onClick(e) {
  const el = e.target && e.target.closest ? e.target.closest('[data-act]') : null; if (!el) return;
  const a = el.dataset.act;
  if (a === 'join-auto') joinAuto(el.dataset.k);
  else if (a === 'join-reg') joinReg(el.dataset.c);
  else if (a === 'lf') { LF = el.dataset.f === 'auto' || el.dataset.f === 'user' ? el.dataset.f : 'all'; root.querySelectorAll('.ot-fil').forEach(x => x.classList.toggle('on', x.dataset.f === LF)); listRefresh(); }
  else if (a === 'leave') leave();
  else if (a === 'create-custom') {
    const g = id => { const x = $(id); return x ? String(x.value) : ''; }, vis = root.querySelector('input[name="otvis"]:checked'), vt = $('ot-cvotes');
    const o = { name: g('ot-cname').replace(/[<>\u0000-\u001f]/g, ' ').trim().slice(0, 24) || ('Torneo de ' + nick()), priv: !!vis && vis.value === 'priv', size: [4, 8, 16].indexOf(+g('ot-csize')) >= 0 ? +g('ot-csize') : 8,
      gameMode: g('ot-cmode') === 'realista' ? 'realista' : 'clasico', tiebreak: g('ot-ctie') === 'penalties_only' ? 'penalties_only' : 'extra_penalties', crossplay: g('ot-ccross') !== 'off', votes: !vt || !!vt.checked };
    leave(true); T = newT('custom', null, o); net.role = 'host'; V = 'tour'; ensureTick(); netHostOpen(); render();
  }
  else if (a === 'join-custom') { const i = $('ot-code'); netJoin(i ? i.value : ''); }
  else if (a === 'copy-code') {
    const c = T && T.code; if (!c) return;
    const ok = () => toast('📋 Código copiado: ' + c);
    try { navigator.clipboard.writeText(c).then(ok, () => toast('Código: ' + c)); } catch (er) { toast('Código: ' + c); }
  }
    else if (a === 'start') startLobby();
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

/* ---------- unirse a un Torneo Automático (hub y chat) ---------- */
function joinAuto(kind) {
  kind = kind === 'realistic' ? 'realistic' : 'classic';
  if (T && !(T.mode === 'auto' && T.phase === 'lobby')) { toast('⚠️ Ya estás en un torneo: salí de él para unirte a otro.'); return false; }
  if (T && T.kind === kind) { V = 'tour'; render(); return true; }
  leave(true); T = newT('auto', kind); net.role = 'host'; V = 'tour'; ensureTick(); render();
  return true;
}
function goTorneos() {
  const b = Array.from(D.querySelectorAll('button')).find(x => tabKind(x) === 'torneos');
  tabHint = 'torneos';
  if (b) { try { b.click(); } catch (e) {} }
  setTimeout(() => { const r = $('online-tournaments-root'); if (r) mount(r); applyTabs('torneos'); setTimeout(() => applyTabs(), 120); }, 100);
}

/* ====================== 💬 CHAT GLOBAL DEL LOBBY ====================== */
const CHAT_MAX = 30, CHAT_LEN = 100, CHAT_CD = 2000, CHAT_KEY = 'fut_lobby_chat', CHAT_CH = 'fut-lobby-chat';
const QUICK = ['⚽ ¡Armamos sala!', '🏆 ¡Entren al Torneo!', '🎮 1v1 ahora', '👋 Buenas'];
const LEET = { '@': 'a', '4': 'a', '3': 'e', '1': 'i', '!': 'i', '|': 'i', '0': 'o', '$': 's', '5': 's', 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ñ': 'n' };
const BAD_RE = /\b(?:hijo\s*de\s*put[ao]|hdp|hdmp|put[ao]s?|mierdas?|forr[oa]s?|pij[ao]s?|verga|pendej[oa]s?|idiota|estupid[oa]s?|mogolic[oa]s?|nazi|fuck\w*|shit\w*|bitch\w*|cunt|nigg\w*|fagg?ot|retard\w*)\b/g;
const BOT_EVERY = 45000; /* cada cuánto 🤖 FUT-BALL vuelve a anunciar los torneos con cupo */
const chat = { msgs: [], seen: new Set(), open: false, unread: 0, last: 0, lastTxt: '', el: null, bc: null, fb: null, fbTry: 0, t0: Date.now(), invSig: '', botT: 0, ht: null, uid: 'u' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36) };
const chatQ = sel => chat.el ? chat.el.querySelector(sel) : null;
const chatMine = m => m.id.indexOf(chat.uid) === 0;
function chatClean(t) {
  t = String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT_LEN);
  const n = t.toLowerCase().replace(/[@4310!|$5áéíóúñ]/g, c => LEET[c]);
  if (n.length !== t.length) return t;
  let out = t, m; const hits = []; BAD_RE.lastIndex = 0;
  while ((m = BAD_RE.exec(n))) { hits.push([m.index, m[0].length]); if (!m[0].length) BAD_RE.lastIndex++; }
  hits.forEach(h => { out = out.slice(0, h[0]) + '*'.repeat(h[1]) + out.slice(h[0] + h[1]); });
  return out;
}
function chatSan(m) {
  if (!m || typeof m !== 'object') return null;
  const txt = chatClean(m.txt), id = String(m.id || '').replace(/[^\w-]/g, '').slice(0, 48);
  if (!txt || !id) return null;
  return { id, nick: chatClean(m.nick || 'Jugador').slice(0, 16) || 'Jugador', plat: m.plat === 'mobile' ? 'mobile' : 'pc', ts: +m.ts > 0 ? +m.ts : Date.now(), txt, inv: (m.inv === 'classic' || m.inv === 'realistic' || (m.inv === 'custom' && /^futtorneo-\d{4}$/.test(String(m.code || '')))) ? m.inv : null, n: Math.max(0, Math.min(16, (+m.n) | 0)), mx: [4, 8, 12, 16].indexOf(+m.mx) >= 0 ? +m.mx : 12, code: /^futtorneo-\d{4}$/.test(String(m.code || '')) ? String(m.code) : '', tn: chatClean(m.tn || '').slice(0, 24) };
}
function chatMsgHtml(m) {
  const tm = new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), who = (PLAT_ICON[m.plat] || '') + ' ' + esc(m.nick);
  if (m.inv === 'custom') return '<div class="oc-m inv"><span class="oc-t">' + tm + '</span>📢 <b>' + who + '</b> invita al <b>👑 ' + esc(m.tn || 'Torneo') + '</b> (' + m.n + '/' + m.mx + ') <button type="button" class="oc-btn" data-oc="joinreg" data-c="' + esc(m.code) + '">Unirse</button></div>';
  if (m.inv) return '<div class="oc-m inv bot"><span class="oc-t">' + tm + '</span><b>🤖 FUT-BALL:</b> <i>TORNEO FUT-BALL · ' + (m.inv === 'classic' ? 'Clásico' : 'Realista') + ' (' + m.n + '/12 jugadores)</i> <button type="button" class="oc-btn" data-oc="join" data-k="' + m.inv + '">UNITE!</button></div>';
  return '<div class="oc-m' + (chatMine(m) ? ' me' : '') + '"><span class="oc-t">' + tm + '</span><b>' + who + ':</b> ' + esc(m.txt) + '</div>';
}
function chatRender() {
  if (!chat.el) return;
  const box = chatQ('.oc-msgs');
  if (box) { const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 60, st = box.scrollTop; box.innerHTML = chat.msgs.length ? chat.msgs.map(chatMsgHtml).join('') : '<div class="oc-empty">Todavía no hay mensajes. ¡Escribí el primero! 👋</div>'; box.scrollTop = stick ? box.scrollHeight : st; }
}
/* 🤖 FUT-BALL anuncia en el historial (mensajes locales del sistema) los Torneos Automáticos con cupo: al abrir el chat y cada BOT_EVERY ms */
function chatInv() {
  if (!chat.el || Date.now() - chat.botT < BOT_EVERY) return;
  chat.botT = Date.now();
  const now = Date.now();
  ['classic', 'realistic'].forEach((k, i) => {
    const n = !!T && T.mode === 'auto' && T.phase === 'lobby' && T.kind === k ? humans().length : 0;
    if (n >= 12) return;
    chat.msgs = chat.msgs.filter(x => !(x.bot && x.inv === k));
    const m = { id: 'bot-' + k + '-' + now.toString(36), nick: 'FUT-BALL', plat: 'pc', ts: now + i, txt: '📢 torneo', inv: k, n, mx: 12, code: '', tn: '', bot: true };
    chat.seen.add(m.id); chat.msgs.push(m);
  });
  chat.msgs.sort((x, y) => x.ts - y.ts);
  if (chat.msgs.length > CHAT_MAX) chat.msgs = chat.msgs.slice(-CHAT_MAX);
  chatRender();
}
function chatHint(t) {
  const h = chatQ('.oc-hint'); if (!h) return;
  h.textContent = t; clearTimeout(chat.ht); chat.ht = setTimeout(() => { h.textContent = ''; }, 2500);
}
function chatSave() { try { localStorage.setItem(CHAT_KEY, JSON.stringify(chat.msgs.filter(x => !x.bot))); } catch (e) {} }
function chatAdd(m) {
  if (!m || chat.seen.has(m.id)) return false;
  chat.seen.add(m.id); chat.msgs.push(m); chat.msgs.sort((a, b) => a.ts - b.ts);
  if (chat.msgs.length > CHAT_MAX) chat.msgs = chat.msgs.slice(-CHAT_MAX);
  if (!chat.open && !chatMine(m) && m.ts >= chat.t0 - 1000) chat.unread++;
  chatSave(); chatRender(); return true;
}
function chatFb() {
  if (chat.fb) return;
  try {
    if (!window.firebase || typeof window.firebase.database !== 'function') return;
    const ref = window.firebase.database().ref('lobbyChat');
    ref.limitToLast(CHAT_MAX).on('child_added', snap => { try { chatAdd(chatSan(snap.val())); } catch (e) {} });
    chat.fb = ref;
  } catch (e) { chat.fb = null; }
}
function chatPublish(m) {
  try { if (chat.bc) chat.bc.postMessage(m); } catch (e) {}
  try { if (chat.fb) Promise.resolve(chat.fb.push(m)).catch(() => {}); } catch (e) {}
}
function chatSend(txt, inv, extra) {
  const now = Date.now(), left = CHAT_CD - (now - chat.last);
  if (left > 0) { chatHint('⏳ Esperá ' + Math.ceil(left / 1000) + 's antes de enviar otro mensaje.'); return false; }
  txt = inv ? '📢 invitación' : chatClean(txt);
  if (!txt) return false;
  if (!inv && txt === chat.lastTxt && now - chat.last < 10000) { chatHint('🚫 Mensaje repetido.'); return false; }
  const m = { id: chat.uid + '-' + now.toString(36) + rnd(10000), nick: nick(), plat: plat(), ts: now, txt, inv: inv || null, n: inv ? Math.max(1, T ? humans().length : 1) : 0 };
  if (extra && typeof extra === 'object') Object.keys(extra).forEach(k => { m[k] = extra[k]; });
  chat.last = now; chat.lastTxt = txt;
  if (chat.el) { chat.el.classList.add('cool'); setTimeout(() => { if (chat.el) chat.el.classList.remove('cool'); }, CHAT_CD); }
  chatAdd(m); chatPublish(m); return true;
}
function chatSendInput() {
  const i = chatQ('#oc-in'); if (!i) return;
  if (chatSend(i.value)) i.value = '';
}
function chatSetOpen() { /* el chat está siempre abierto dentro de #lobby-chat-slot (sin barra colapsable) */
  chat.open = true;
  if (chat.el) chat.el.classList.add('open');
  if (chat.open) { chat.unread = 0; chat.botT = 0; chatInv(); }
  chatRender();
}
function chatInvite() {
  if (CHAT_CD - (Date.now() - chat.last) > 0) return chatHint('⏳ Esperá un momento antes de invitar de nuevo.');
  if (T && T.mode === 'custom' && net.role === 'host' && T.phase === 'lobby') {
    if (T.priv) return chatHint('🔒 Los torneos privados se comparten por código.');
    if (!T.code) return chatHint('⏳ Generando el código del torneo…');
    chatSend('', 'custom', { code: T.code, tn: T.name || ('Torneo de ' + nick()), mx: T.size, n: T.players.length }); return;
  }
  const inAuto = !!T && T.mode === 'auto' && T.phase === 'lobby', k = inAuto ? T.kind : 'classic';
  if (!inAuto && !joinAuto(k)) return;
  chatSend('', k, { n: Math.max(1, T ? humans().length : 1) }); goTorneos();
}
function chatClick(e) {
  const el = e.target && e.target.closest ? e.target.closest('[data-oc]') : null; if (!el) return;
  const a = el.dataset.oc;
  if (a === 'send') chatSendInput();
  else if (a === 'quick') chatSend(QUICK[+el.dataset.i] || '');
  else if (a === 'join') { if (joinAuto(el.dataset.k)) { goTorneos(); chatSetOpen(false); } }
  else if (a === 'joinreg') { joinReg(el.dataset.c); goTorneos(); }
  else if (a === 'invite') chatInvite();
}
function chatBuild() {
  if (chat.el || !D.body) return;
  const slot = $('lobby-chat-slot'); if (!slot) return;
  const d = D.createElement('div'); d.id = 'ot-chat'; d.className = 'embed open show';
  d.innerHTML =
    '<div class="oc-panel"><div class="oc-msgs"></div><div class="oc-quick">' +
    QUICK.map((q, i) => '<button type="button" class="oc-q" data-oc="quick" data-i="' + i + '">' + esc(q) + '</button>').join('') +
    '<button type="button" class="oc-q inv" data-oc="invite">📢 Invitar al torneo</button></div><div class="oc-row"><input id="oc-in" maxlength="' + CHAT_LEN + '" placeholder="Escribí un mensaje…" autocomplete="off"><button type="button" class="oc-btn" data-oc="send">Enviar</button></div><div class="oc-hint"></div></div>';
  d.addEventListener('click', chatClick);
  d.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'oc-in') { e.preventDefault(); chatSendInput(); } });
  slot.appendChild(d); chat.open = true;
  chat.el = d;
}
function chatTick() {
  if (!chat.el) return;
  chat.el.classList.add('show'); placeChat();
  if (!chat.fb && chat.fbTry < 8) { chat.fbTry++; chatFb(); }
  if (chat.open) chatInv();
}
function chatInit(n) {
  chatBuild();
  if (!chat.el) { if ((n || 0) < 60) setTimeout(() => chatInit((n || 0) + 1), 250); return; } /* espera a #lobby-chat-slot; nunca crea una barra inferior */
  try { const arr = JSON.parse(localStorage.getItem(CHAT_KEY) || '[]'); if (Array.isArray(arr)) arr.forEach(x => { const m = chatSan(x); if (m) chatAdd(m); }); } catch (e) {}
  try { if (typeof BroadcastChannel !== 'undefined') { chat.bc = new BroadcastChannel(CHAT_CH); chat.bc.onmessage = ev => chatAdd(chatSan(ev.data)); } } catch (e) { chat.bc = null; }
  window.addEventListener('storage', ev => {
    if (ev.key !== CHAT_KEY || !ev.newValue) return;
    try { const arr = JSON.parse(ev.newValue); if (Array.isArray(arr)) arr.forEach(x => chatAdd(chatSan(x))); } catch (e) {}
  });
  chatFb(); chatRender(); chatInv(); chatTick(); setInterval(chatTick, 1000);
}

/* ====================== 📋 REGISTRO DE TORNEOS PERSONALIZADOS ====================== */
/* Los torneos creados por usuarios se anuncian por BroadcastChannel (misma máquina) y por Firebase Realtime Database ('torneos') si está disponible. */
const REG_TTL = 25000, REG_BEAT = 8000, REG_CH = 'fut-torneos-reg';
const hashCode = s => { let h = 5381; String(s).split('').forEach(c => { h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; }); return h.toString(36); };
const normCode = raw => { let c = String(raw || '').trim().toLowerCase(); if (/^\d{4}$/.test(c)) c = 'futtorneo-' + c; return c; };
const reg = {
  map: new Map(), bc: null, fb: null, fbTry: 0, mine: null, sig: '', last: 0,
  items() { const now = Date.now(), out = []; this.map.forEach((e, c) => { if (now - e.ts > REG_TTL) this.map.delete(c); else out.push(e); }); return out.sort((a, b) => b.ts - a.ts); }
};
function regSan(e) {
  if (!e || typeof e !== 'object') return null;
  const code = normCode(e.code); if (!/^futtorneo-\d{4}$/.test(code)) return null;
  const max = [4, 8, 16].indexOf(+e.max) >= 0 ? +e.max : 8, cl = x => String(x == null ? '' : x).replace(/[<>\u0000-\u001f]/g, ' ').trim();
  return { code, name: cl(e.name).slice(0, 24) || 'Torneo', owner: cl(e.owner).slice(0, 16) || 'Jugador', priv: !!e.priv, ch: cl(e.ch).slice(0, 12), n: Math.max(0, Math.min(max, (+e.n) | 0)), max, mode: e.mode === 'realista' ? 'realista' : 'clasico', rts: +e.ts || 0, ts: Date.now() };
}
function regEntry() {
  if (!T || T.mode !== 'custom' || net.role !== 'host' || T.phase !== 'lobby' || !T.code || net.offline) return null;
  return { code: T.code, name: String(T.name || ('Torneo de ' + nick())).slice(0, 24), owner: nick(), priv: !!T.priv, ch: hashCode(T.code), n: T.players.length, max: T.size, mode: T.settings.gameMode, ts: Date.now() };
}
function regWithdraw(code) {
  reg.map.delete(code);
  try { if (reg.bc) reg.bc.postMessage({ t: 'bye', code }); } catch (e) {}
  try { if (reg.fb) reg.fb.child(code).remove(); } catch (e) {}
}
function regSync(force) {
  const e = regEntry();
  if (!e) { if (reg.mine) { const c = reg.mine; reg.mine = null; reg.sig = ''; regWithdraw(c); listRefresh(); } return; }
  const sig = [e.code, e.n, e.max, e.name, e.priv, e.mode].join('|');
  if (!force && reg.mine === e.code && reg.sig === sig && Date.now() - reg.last < REG_BEAT) return;
  reg.mine = e.code; reg.sig = sig; reg.last = Date.now();
  const own = regSan(e); if (own) reg.map.set(own.code, own);
  try { if (reg.bc) reg.bc.postMessage({ t: 'ann', e }); } catch (er) {}
  try { if (reg.fb) { const r = reg.fb.child(e.code); r.set(e); r.onDisconnect().remove(); } } catch (er) {}
  listRefresh();
}
function regFb() {
  if (reg.fb) return;
  try {
    if (!window.firebase || typeof window.firebase.database !== 'function') return;
    const ref = window.firebase.database().ref('torneos');
    ref.on('value', snap => {
      const v = (snap && snap.val()) || {}, seen = {};
      Object.keys(v).forEach(k => {
        const e = regSan(v[k]); if (!e) return; seen[e.code] = 1; if (e.code === reg.mine) return;
        const p = reg.map.get(e.code); e.fb = true; e.ts = p && p.rts === e.rts ? p.ts : Date.now(); reg.map.set(e.code, e);
      });
      reg.map.forEach((e, c) => { if (c !== reg.mine && e.fb && !seen[c]) reg.map.delete(c); });
      listRefresh(); if (chat.el && chat.open) chatInv();
    });
    reg.fb = ref;
  } catch (e) { reg.fb = null; }
}
function regTick() {
  if (!reg.fb && reg.fbTry < 8) { reg.fbTry++; regFb(); }
  regSync(false); listRefresh(); if (chat.el && chat.open) chatInv();
}
function regInit() {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      reg.bc = new BroadcastChannel(REG_CH);
      reg.bc.onmessage = ev => {
        const m = ev && ev.data; if (!m || typeof m !== 'object') return;
        if (m.t === 'ann') { const e = regSan(m.e); if (e && e.code !== reg.mine) reg.map.set(e.code, e); }
        else if (m.t === 'bye') { const c = normCode(m.code); if (c !== reg.mine) reg.map.delete(c); }
        else if (m.t === 'req') regSync(true);
        listRefresh();
      };
      reg.bc.postMessage({ t: 'req' });
    }
  } catch (e) { reg.bc = null; }
  regFb(); setInterval(regTick, 2000);
}
/* Unirse a un torneo listado (los privados piden el código / clave) */
function joinReg(code) {
  const e = reg.map.get(normCode(code));
  if (!e) return toast('⚠️ Ese torneo ya no está disponible.');
  if (T) return toast(T.code === e.code ? '✅ Ya estás en ese torneo.' : '⚠️ Ya estás en un torneo: salí de él para unirte a otro.');
  if (e.n >= e.max) return toast('🚫 El torneo está lleno.');
  if (e.priv) {
    let c = ''; try { c = window.prompt('🔒 Torneo privado de ' + e.owner + ': ingresá el código / clave') || ''; } catch (er) {}
    c = normCode(c); if (!c) return;
    if (hashCode(c) !== e.ch) return toast('🚫 Código incorrecto.');
    return netJoin(c);
  }
  netJoin(e.code);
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
  /* Para sumar un jugador humano a la sala automática en espera (arranca solo al completar el cupo) */
  addAutoPlayer(p) {
    if (!T || T.mode !== 'auto' || T.phase !== 'lobby' || T.players.length >= T.size || !p) return false;
    T.players.push({ id: String(p.id || 'u' + (++T.seq)), name: String(p.name || 'Jugador').slice(0, 16), plat: p.plat === 'mobile' ? 'mobile' : 'pc', bot: false });
    commit(); return true;
  },
  open: () => mount($('online-tournaments-root')),
  chat: { send: txt => chatSend(txt), open: () => chatSetOpen(true), close: () => chatSetOpen(false), messages: () => chat.msgs.slice() }
};

/* ---------- arranque ---------- */
/* ---------- pestañas SALAS / TORNEOS: activa en verde, inactiva en gris ---------- */
let tabHint = null;
function tabKind(b) {
  if (!b || (root && root.contains(b))) return null;
  const t = (b.textContent || '').replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '').toUpperCase();
  return t === 'SALAS' ? 'salas' : t === 'TORNEOS' ? 'torneos' : null;
}
function activeTab() {
  const r = $('online-tournaments-root');
  if (r && r.isConnected) return (r.offsetParent !== null || r.getClientRects().length) ? 'torneos' : 'salas';
  return tabHint || 'salas';
}
function applyTabs(which) {
  which = which || activeTab();
  D.querySelectorAll('button').forEach(b => {
    const k = tabKind(b); if (!k) return;
    const on = k === which, st = b.style;
    st.setProperty('background', on ? 'linear-gradient(180deg,#5fd35a 0%,#38a83a 100%)' : '#334155', 'important');
    st.setProperty('color', on ? '#052e16' : '#cbd5e1', 'important');
    st.setProperty('filter', 'none', 'important');
    st.setProperty('box-shadow', on ? '0 3px 0 #0a1f3d' : '0 2px 0 rgba(0,0,0,.35)', 'important');
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}
function initTabs() {
  D.addEventListener('click', e => {
    const b = e.target && e.target.closest ? e.target.closest('button') : null, k = tabKind(b); if (!k) return;
    tabHint = k; applyTabs(k); setTimeout(() => applyTabs(), 80); setTimeout(() => applyTabs(), 350);
  }, true);
  setInterval(() => applyTabs(), 600);
  applyTabs();
}
/* ---------- 📲 Crear Acceso Directo: del lobby Online a la portada, a la izquierda de "Cómo jugar" ---------- */
function movePwaBtn() {
  const btn = $('pwaLobby'), help = $('homeHelp'); if (!btn || !help || !help.parentNode) return false;
  if (!$('ot-pwa-style')) {
    const st = D.createElement('style'); st.id = 'ot-pwa-style';
    st.textContent = '#screen-home #homeTopRight{position:absolute;z-index:3;top:calc(env(safe-area-inset-top,0px) + 14px);right:calc(env(safe-area-inset-right,0px) + 16px);display:flex;align-items:center;gap:10px}\n' +
      '#screen-home #homeTopRight #homeHelp{position:static;top:auto;right:auto}\n' +
      '#screen-home #homeTopRight #pwaLobby{position:static;top:auto;right:auto;align-items:center;gap:8px;padding:7px 18px;font-size:clamp(.78rem,2.4vh,1rem);font-weight:800;border-radius:999px;background:rgba(18,48,40,.88);color:#fff;border:none;box-shadow:0 3px 8px rgba(0,0,0,.3);white-space:nowrap}\n' +
      '#screen-home #homeTopRight #pwaLobby:hover,#screen-home #homeTopRight #pwaLobby:focus-visible{filter:brightness(1.2);outline:none}';
    D.head.appendChild(st);
  }
  let box = $('homeTopRight');
  if (!box) { box = D.createElement('div'); box.id = 'homeTopRight'; help.parentNode.insertBefore(box, help); box.appendChild(help); }
  if (btn.parentNode !== box || btn.nextSibling !== help) box.insertBefore(btn, help); /* el nodo se mueve: conserva su evento de clic */
  return true;
}
function init() {
  injectCss(); initTabs(); chatInit(); regInit();
  if (!movePwaBtn()) { let n = 0; const iv = setInterval(() => { if (movePwaBtn() || ++n > 20) clearInterval(iv); }, 500); }
  D.addEventListener('online-lobby-tab', e => {
    const d = (e && e.detail) || {};
    tabHint = d.tab === 'torneos' ? 'torneos' : 'salas';
    if (d.tab === 'torneos') mount(d.root || $('online-tournaments-root'));
    placeChat();
    applyTabs(); setTimeout(() => applyTabs(), 80);
  });
  const r = $('online-tournaments-root'); if (r) mount(r);
}
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', init); else init();
})();
