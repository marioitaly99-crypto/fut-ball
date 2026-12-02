/*!
 * FUT-BALL · I18n.js
 * Soporte multi-idioma (ES / EN / PT) independiente, sin dependencias.
 * Uso: <script src="I18n.js"></script> (al final del <body> o con defer).
 *
 * - Autodetección: localStorage 'futball_lang' -> navigator.language -> 'es'
 * - Selector "🌐 ES | EN | PT" visible solo en el menú principal
 * - Traducción en vivo con MutationObserver (texto, placeholder, title)
 * - El texto en español es la clave base; se puede alternar sin recargar
 * - Nunca traduce nombres de clubes/ligas/usuarios ni mensajes del chat
 *
 * API pública: window.FutballI18n { getLang, setLang, t, addSkipSelector,
 *   addMenuSelector, addEntries, refresh } + evento 'futball:langchange'
 */
(function () {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.FutballI18n) return; // evita doble carga

  var STORAGE_KEY = 'futball_lang';
  var LANGS = ['es', 'en', 'pt'];
  var PILL_ID = 'futball-i18n-pill';

  /* ------------------------------------------------------------------ *
   *  DICCIONARIO  [ES, EN, PT]
   * ------------------------------------------------------------------ */
  var ENTRIES = [
    // ── Portada y modos ──
    ['Jugar', 'Play', 'Jogar'],
    ['Modo Carrera', 'Career Mode', 'Modo Carreira'],
    ['Jugar Online', 'Play Online', 'Jogar Online'],
    ['Clásico', 'Classic', 'Clássico'],
    ['Realista', 'Realistic', 'Realista'],
    ['Superpoderes', 'Superpowers', 'Superpoderes'],
    ['Cómo jugar', 'How to Play', 'Como jogar'],
    ['Crear Acceso Directo', 'Create Shortcut', 'Criar Atalho'],
    ['Salir', 'Exit', 'Sair'],
    ['Volver', 'Back', 'Voltar'],
    ['Cerrar', 'Close', 'Fechar'],
    ['Aceptar', 'Accept', 'Aceitar'],
    ['Cancelar', 'Cancel', 'Cancelar'],
    ['Guardar', 'Save', 'Salvar'],
    ['Configuración', 'Settings', 'Configurações'],
    ['Sonido', 'Sound', 'Som'],
    ['Música', 'Music', 'Música'],
    ['Idioma', 'Language', 'Idioma'],
    ['Modo de juego', 'Game Mode', 'Modo de jogo'],
    ['Menú', 'Menu', 'Menu'],
    ['Menú Principal', 'Main Menu', 'Menu Principal'],
    ['Pausa', 'Pause', 'Pausa'],
    ['Reanudar', 'Resume', 'Retomar'],
    ['Reiniciar', 'Restart', 'Reiniciar'],
    ['Siguiente', 'Next', 'Próximo'],
    ['Jugar de nuevo', 'Play Again', 'Jogar novamente'],
    ['Instalar', 'Install', 'Instalar'],
    ['Dificultad', 'Difficulty', 'Dificuldade'],
    ['Fácil', 'Easy', 'Fácil'],
    ['Normal', 'Normal', 'Normal'],
    ['Difícil', 'Hard', 'Difícil'],

    // ── Modo Carrera y Mercado ──
    ['Nueva Carrera', 'New Career', 'Nova Carreira'],
    ['Continuar', 'Continue', 'Continuar'],
    ['Vitrina de Trofeos', 'Trophy Cabinet', 'Vitrine de Troféus'],
    ['Mercado de Pases', 'Transfer Market', 'Mercado de Transferências'],
    ['Tabla de Posiciones', 'League Table', 'Tabela de Classificação'],
    ['Ascenso', 'Promotion', 'Acesso'],
    ['Descenso', 'Relegation', 'Rebaixamento'],
    ['Copa Argentina', 'Copa Argentina', 'Copa Argentina'], // nombre propio: no se traduce
    ['Jugar Fecha', 'Play Matchday', 'Jogar Rodada'],
    ['Simular', 'Simulate', 'Simular'],
    ['Rendimiento', 'Performance', 'Desempenho'],
    ['Disciplina', 'Discipline', 'Disciplina'],
    ['Aceptar Oferta', 'Accept Offer', 'Aceitar Oferta'],
    ['Quedarse en el club', 'Stay at the club', 'Ficar no clube'],
    ['Temporada', 'Season', 'Temporada'],
    ['Fecha', 'Matchday', 'Rodada'],
    ['Goles', 'Goals', 'Gols'],
    ['Asistencias', 'Assists', 'Assistências'],
    ['Tarjetas Amarillas', 'Yellow Cards', 'Cartões Amarelos'],
    ['Tarjetas Rojas', 'Red Cards', 'Cartões Vermelhos'],
    ['Puntos', 'Points', 'Pontos'],
    ['Oferta', 'Offer', 'Oferta'],
    ['Fichar', 'Sign', 'Contratar'],
    ['Vender', 'Sell', 'Vender'],
    ['Trofeos', 'Trophies', 'Troféus'],
    ['Posición', 'Position', 'Posição'],
    ['Equipo', 'Team', 'Time'],

    // ── Online, Torneos y Chat ──
    ['Salas Activas', 'Active Rooms', 'Salas Ativas'],
    ['Crear Nueva Sala', 'Create New Room', 'Criar Nova Sala'],
    ['Unirse a una Sala Online', 'Join an Online Room', 'Entrar em uma Sala Online'],
    ['Juego Rápido', 'Quick Play', 'Jogo Rápido'],
    ['Todos', 'All', 'Todos'],
    ['PC', 'PC', 'PC'],
    ['Celular', 'Mobile', 'Celular'],
    ['Torneos', 'Tournaments', 'Torneios'],
    ['Torneos Activos', 'Active Tournaments', 'Torneios Ativos'],
    ['Crear Torneo', 'Create Tournament', 'Criar Torneio'],
    ['Chat Global', 'Global Chat', 'Chat Global'],
    ['Unirse', 'Join', 'Entrar'],
    ['Unite!', 'Join!', 'Entre!'],
    ['¡Unite!', 'Join!', 'Entre!'],
    ['Público', 'Public', 'Público'],
    ['Privado', 'Private', 'Privado'],
    ['Administrador', 'Administrator', 'Administrador'],
    ['Sala', 'Room', 'Sala'],
    ['Jugadores', 'Players', 'Jogadores'],
    ['Contraseña', 'Password', 'Senha'],
    ['Enviar', 'Send', 'Enviar'],
    ['Escribí un mensaje...', 'Type a message...', 'Escreva uma mensagem...'],
    ['Escribí un mensaje…', 'Type a message…', 'Escreva uma mensagem…'],
    ['Tu nombre', 'Your name', 'Seu nome'],
    ['Nombre de la sala', 'Room name', 'Nome da sala'],
    ['Buscar', 'Search', 'Buscar'],
    ['Esperando jugadores...', 'Waiting for players...', 'Aguardando jogadores...'],
    ['Listo', 'Ready', 'Pronto'],
    ['Empezar', 'Start', 'Começar'],
    ['Conectando...', 'Connecting...', 'Conectando...'],
    ['Sin salas activas', 'No active rooms', 'Nenhuma sala ativa'],
    ['Expulsar', 'Kick', 'Expulsar'],

    // ── Editor y Partido ──
    ['Camiseta', 'Jersey', 'Camisa'],
    ['Cancha', 'Pitch', 'Campo'],
    ['Estadio', 'Stadium', 'Estádio'],
    ['Local', 'Home', 'Mandante'],
    ['Visitante', 'Away', 'Visitante'],
    ['Tiempo Extra', 'Extra Time', 'Prorrogação'],
    ['Penales', 'Penalties', 'Pênaltis'],
    ['Gol de Oro', 'Golden Goal', 'Gol de Ouro'],
    ['Campeón', 'Champion', 'Campeão'],
    ['Gol', 'Goal', 'Gol'],
    ['¡GOL!', 'GOAL!', 'GOL!'],
    ['Fin del partido', 'Full Time', 'Fim de jogo'],
    ['Entretiempo', 'Half Time', 'Intervalo'],
    ['Primer Tiempo', 'First Half', 'Primeiro Tempo'],
    ['Segundo Tiempo', 'Second Half', 'Segundo Tempo'],
    ['Empate', 'Draw', 'Empate'],
    ['Victoria', 'Victory', 'Vitória'],
    ['Derrota', 'Defeat', 'Derrota'],
    ['Color', 'Color', 'Cor'],
    ['Colores', 'Colors', 'Cores'],
    ['Escudo', 'Crest', 'Escudo'],
    ['Editar', 'Edit', 'Editar'],
    ['Personalizar', 'Customize', 'Personalizar'],
    ['Pelota', 'Ball', 'Bola']
  ];

  // Reglas con números/variables (ES -> EN / PT)
  var PATTERNS = [
    [/^Fecha (\d+)$/i, 'Matchday $1', 'Rodada $1'],
    [/^Temporada (\d+)$/i, 'Season $1', 'Temporada $1'],
    [/^Jugar Fecha (\d+)$/i, 'Play Matchday $1', 'Jogar Rodada $1'],
    [/^Jugadores: ?(\d+)$/i, 'Players: $1', 'Jogadores: $1'],
    [/^(\d+) jugadores$/i, '$1 players', '$1 jogadores']
  ];

  /* ------------------------------------------------------------------ *
   *  ÍNDICE DE BÚSQUEDA
   * ------------------------------------------------------------------ */
  var INDEX = Object.create(null); // clave normalizada (cualquier idioma) -> entrada

  function norm(s) {
    return String(s).replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function indexEntries(list) {
    var i, j, e, k;
    // Primero el español (prioridad), luego EN y PT sin pisar
    for (j = 0; j < 3; j++) {
      for (i = 0; i < list.length; i++) {
        e = list[i];
        k = norm(e[j]);
        if (!INDEX[k]) INDEX[k] = e;
      }
    }
  }
  indexEntries(ENTRIES);

  /* ------------------------------------------------------------------ *
   *  IDIOMA
   * ------------------------------------------------------------------ */
  function detectLang() {
    var saved = null;
    try { saved = window.localStorage.getItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    if (saved && LANGS.indexOf(saved) !== -1) return saved;
    var nav = '';
    try { nav = String(navigator.language || (navigator.languages && navigator.languages[0]) || '').toLowerCase(); } catch (e) { /* ignore */ }
    if (nav.indexOf('en') === 0) return 'en';
    if (nav.indexOf('pt') === 0) return 'pt';
    return 'es';
  }

  var currentLang = detectLang();

  /* ------------------------------------------------------------------ *
   *  EXCLUSIONES (nombres propios, chat de usuarios, etc.)
   * ------------------------------------------------------------------ */
  var skipSelectors = [
    'script', 'style', 'noscript', 'textarea', 'input', 'code', 'pre', 'svg text',
    '[contenteditable="true"]', '[data-no-i18n]', '.no-i18n', '#' + PILL_ID,
    // mensajes y autores del chat (contenido escrito por usuarios)
    '.chat-message', '.chat-msg', '.chat-text', '.chat-user', '.chat-name',
    '.msg-text', '.msg-user', '.message-text', '.message-user',
    '#chat-messages > *', '#chatMessages > *', '#global-chat-messages > *',
    '[data-user-content]',
    // nombres propios: clubes, ligas, jugadores, salas, torneos
    '.username', '.user-name', '.nickname', '.player-name', '.team-name',
    '.club-name', '.league-name', '.room-name', '.tournament-name'
  ];
  var skipSelectorString = skipSelectors.join(',');

  function shouldSkip(node) {
    var el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return true;
    try {
      return !!el.closest(skipSelectorString);
    } catch (e) {
      return false;
    }
  }

  /* ------------------------------------------------------------------ *
   *  TRADUCCIÓN DE CADENAS
   * ------------------------------------------------------------------ */
  var RE_WS = /^(\s*)([\s\S]*?)(\s*)$/;
  var RE_CORE = /^([^\p{L}\p{N}]*)([\s\S]*?)([^\p{L}\p{N}]*)$/u;

  function isUpper(s) {
    return s.length > 1 && s === s.toUpperCase() && s !== s.toLowerCase();
  }

  function pick(entry, lang) {
    return entry[LANGS.indexOf(lang)];
  }

  function matchPattern(text, lang) {
    if (lang === 'es') return null;
    var idx = lang === 'en' ? 1 : 2;
    for (var i = 0; i < PATTERNS.length; i++) {
      if (PATTERNS[i][0].test(text)) return text.replace(PATTERNS[i][0], PATTERNS[i][idx]);
    }
    return null;
  }

  // Devuelve { out, key } o null si no hay coincidencia.
  // key = clave canónica en español (texto base).
  function translateString(raw, lang) {
    var ws = RE_WS.exec(raw);
    if (!ws || !ws[2]) return null;
    var lead = ws[1], body = ws[2], trail = ws[3];
    var entry, out, m, rest, core;

    // 1) texto completo
    entry = INDEX[norm(body)];
    if (entry) {
      out = pick(entry, lang);
      if (isUpper(body)) out = out.toUpperCase();
      return { out: lead + out + trail, key: entry[0] };
    }

    // 2) sin decoración inicial (emojis, símbolos), conservando puntuación final
    m = RE_CORE.exec(body);
    if (m) {
      rest = m[2] + m[3];
      entry = INDEX[norm(rest)];
      if (entry && m[1]) {
        out = pick(entry, lang);
        if (isUpper(m[2])) out = out.toUpperCase();
        return { out: lead + m[1] + out + trail, key: entry[0] };
      }
      // 3) núcleo puro (sin decoración inicial ni final)
      core = m[2];
      entry = core ? INDEX[norm(core)] : null;
      if (entry) {
        out = pick(entry, lang);
        if (isUpper(core)) out = out.toUpperCase();
        return { out: lead + m[1] + out + m[3] + trail, key: entry[0] };
      }
    }

    // 4) patrones con números
    var pat = matchPattern(body, lang);
    if (pat) return { out: lead + pat + trail, key: body };
    if (lang === 'es') {
      // Revertir patrones EN/PT a ES
      var mm;
      if ((mm = /^Matchday (\d+)$/i.exec(body)) || (mm = /^Rodada (\d+)$/i.exec(body))) return { out: lead + 'Fecha ' + mm[1] + trail, key: body };
      if ((mm = /^Season (\d+)$/i.exec(body))) return { out: lead + 'Temporada ' + mm[1] + trail, key: body };
    }
    return null;
  }

  /* ------------------------------------------------------------------ *
   *  APLICACIÓN SOBRE EL DOM
   * ------------------------------------------------------------------ */
  var textRecords = new WeakMap(); // Text -> { key, applied, lang }
  var attrRecords = new WeakMap(); // Element -> { attr: { key, applied, lang } }
  var menuProbe = [];              // elementos cuyo texto delata el menú principal
  var MENU_KEYS = { 'modo carrera': 1, 'jugar online': 1, 'crear acceso directo': 1, 'cómo jugar': 1 };
  var applying = false;

  function trackProbe(el, key) {
    if (!el || !MENU_KEYS[norm(key)]) return;
    if (menuProbe.indexOf(el) === -1) menuProbe.push(el);
  }

  function applyText(node) {
    if (!node || node.nodeType !== 3) return;
    var cur = node.nodeValue;
    if (!cur || !/\S/.test(cur)) return;
    var rec = textRecords.get(node);

    // Guarda anti-bucle: si el valor es el que escribimos nosotros y el idioma no cambió, no hacemos nada
    if (rec && rec.applied === cur && rec.lang === currentLang) return;

    if (shouldSkip(node)) { if (rec) textRecords.delete(node); return; }

    var res = translateString(cur, currentLang);
    if (!res) { if (rec) textRecords.delete(node); return; }

    trackProbe(node.parentElement, res.key);
    if (res.out !== cur) node.nodeValue = res.out;
    textRecords.set(node, { key: res.key, applied: res.out, lang: currentLang });
  }

  var ATTRS = ['placeholder', 'title'];

  function applyAttr(el, attr) {
    if (!el || el.nodeType !== 1) return;
    var cur = el.getAttribute(attr);
    if (!cur) return;
    var recs = attrRecords.get(el);
    var rec = recs && recs[attr];
    if (rec && rec.applied === cur && rec.lang === currentLang) return;

    if (shouldSkip(el)) { if (rec) delete recs[attr]; return; }

    var res = translateString(cur, currentLang);
    if (!res) { if (rec) delete recs[attr]; return; }

    if (res.out !== cur) el.setAttribute(attr, res.out);
    if (!recs) { recs = {}; attrRecords.set(el, recs); }
    recs[attr] = { key: res.key, applied: res.out, lang: currentLang };
  }

  function applyElementAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      if (el.hasAttribute && el.hasAttribute(ATTRS[i])) applyAttr(el, ATTRS[i]);
    }
    // inputs de tipo button/submit: traducir value es opcional; no se toca para no afectar datos
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { applyText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) {
      var tag = root.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return;
      applyElementAttrs(root);
    }
    var scope = root.nodeType === 9 ? root.documentElement : root;
    if (!scope) return;
    var tw = document.createTreeWalker(scope, 1 | 4, {
      acceptNode: function (n) {
        if (n.nodeType === 1) {
          var t = n.tagName;
          if (t === 'SCRIPT' || t === 'STYLE' || t === 'NOSCRIPT') return 2; // FILTER_REJECT
          return 1; // FILTER_ACCEPT (para revisar atributos)
        }
        return 1;
      }
    });
    var n;
    while ((n = tw.nextNode())) {
      if (n.nodeType === 3) applyText(n);
      else applyElementAttrs(n);
    }
  }

  /* ------------------------------------------------------------------ *
   *  MUTATION OBSERVER
   * ------------------------------------------------------------------ */
  var observer = null;
  var pending = [];
  var scheduled = false;

  function flush() {
    scheduled = false;
    if (!pending.length) return;
    var batch = pending;
    pending = [];
    applying = true;
    try {
      for (var i = 0; i < batch.length; i++) {
        var item = batch[i];
        if (item.attr) applyAttr(item.node, item.attr);
        else walk(item.node);
      }
    } catch (e) { /* nunca romper el juego */ }
    // Descarta las mutaciones generadas por nosotros mismos (anti-bucle)
    if (observer) observer.takeRecords();
    applying = false;
    updatePillVisibility();
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(flush);
    else setTimeout(flush, 16);
  }

  function onMutations(records) {
    if (applying) return;
    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      if (r.type === 'characterData') {
        pending.push({ node: r.target });
      } else if (r.type === 'attributes') {
        pending.push({ node: r.target, attr: r.attributeName });
      } else if (r.type === 'childList') {
        for (var j = 0; j < r.addedNodes.length; j++) pending.push({ node: r.addedNodes[j] });
      }
    }
    if (pending.length) schedule();
  }

  function startObserver() {
    if (observer || typeof MutationObserver === 'undefined') return;
    observer = new MutationObserver(onMutations);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS
    });
  }

  /* ------------------------------------------------------------------ *
   *  SELECTOR DE IDIOMA (píldora cartoon)
   * ------------------------------------------------------------------ */
  var menuSelectors = [
    '#menu', '#main-menu', '#mainMenu', '#menu-principal', '#portada', '#home',
    '#start-screen', '#startScreen', '#menuScreen', '#menu-screen',
    '.main-menu', '.menu-screen', '.home-screen'
  ];
  var pill = null;

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    if (!(el.offsetWidth || el.offsetHeight || el.getClientRects().length)) return false;
    var cs;
    try { cs = window.getComputedStyle(el); } catch (e) { return true; }
    return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity || '1') > 0.05;
  }

  function inMainMenu() {
    var i, el;
    var bodyClass = (document.body && document.body.className) || '';
    if (/\b(playing|in-?game|ingame|match-?active)\b/i.test(String(bodyClass))) return false;

    for (i = 0; i < menuSelectors.length; i++) {
      try { el = document.querySelector(menuSelectors[i]); } catch (e) { el = null; }
      if (el && isVisible(el)) return true;
    }
    // Heurística: algún botón característico de la portada está visible
    var alive = [];
    var found = false;
    for (i = 0; i < menuProbe.length; i++) {
      el = menuProbe[i];
      if (!el.isConnected) continue;
      alive.push(el);
      if (!found && isVisible(el)) found = true;
    }
    menuProbe = alive;
    return found;
  }

  function updatePillVisibility() {
    if (!pill) return;
    var show = inMainMenu();
    var want = show ? 'flex' : 'none';
    if (pill.style.display !== want) pill.style.display = want;
  }

  function refreshPillState() {
    if (!pill) return;
    var btns = pill.querySelectorAll('button[data-lang]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-lang') === currentLang;
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      btns[i].style.background = on ? 'linear-gradient(#7CFC5A,#28b814)' : 'transparent';
      btns[i].style.color = on ? '#10240a' : '#fff';
      btns[i].style.textShadow = on ? 'none' : '0 1px 0 rgba(0,0,0,.6)';
      btns[i].style.transform = on ? 'translateY(-1px)' : 'none';
    }
  }

  function injectPill() {
    if (pill || !document.body) return;
    var existing = document.getElementById(PILL_ID);
    if (existing) { pill = existing; return; }

    pill = document.createElement('div');
    pill.id = PILL_ID;
    pill.setAttribute('data-no-i18n', '');
    pill.setAttribute('role', 'group');
    pill.setAttribute('aria-label', 'Language');
    pill.style.cssText = [
      'position:fixed',
      'top:calc(10px + env(safe-area-inset-top, 0px))',
      'left:calc(10px + env(safe-area-inset-left, 0px))',
      'z-index:99999',
      'display:none',
      'align-items:center',
      'gap:2px',
      'padding:4px 8px 4px 8px',
      'border:3px solid #111',
      'border-radius:999px',
      'background:linear-gradient(#3b82f6,#1d4ed8)',
      'box-shadow:0 3px 0 #0a1a4a, inset 0 2px 0 rgba(255,255,255,.35)',
      'font-family:"Fredoka One","Baloo 2","Comic Sans MS","Trebuchet MS",system-ui,sans-serif',
      'font-weight:800',
      'font-size:13px',
      'line-height:1',
      'user-select:none',
      '-webkit-user-select:none',
      '-webkit-tap-highlight-color:transparent'
    ].join(';');

    var globe = document.createElement('span');
    globe.textContent = '🌐';
    globe.style.cssText = 'font-size:15px;margin-right:4px;filter:drop-shadow(0 1px 0 rgba(0,0,0,.5))';
    pill.appendChild(globe);

    var labels = { es: 'ES', en: 'EN', pt: 'PT' };
    var titles = { es: 'Español', en: 'English', pt: 'Português' };
    for (var i = 0; i < LANGS.length; i++) {
      (function (code) {
        if (code !== LANGS[0]) {
          var sep = document.createElement('span');
          sep.textContent = '|';
          sep.style.cssText = 'color:rgba(255,255,255,.55);font-weight:700;margin:0 1px';
          pill.appendChild(sep);
        }
        var b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('data-lang', code);
        b.setAttribute('aria-label', titles[code]);
        b.textContent = labels[code];
        b.style.cssText = [
          'cursor:pointer',
          'border:2px solid transparent',
          'border-radius:999px',
          'padding:4px 8px',
          'margin:0',
          'font:inherit',
          'letter-spacing:.5px',
          'outline:none',
          'transition:transform .1s ease'
        ].join(';');
        b.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          setLang(code);
        });
        b.addEventListener('touchstart', function (ev) { ev.stopPropagation(); }, { passive: true });
        pill.appendChild(b);
      })(LANGS[i]);
    }

    document.body.appendChild(pill);
    refreshPillState();
    updatePillVisibility();
  }

  /* ------------------------------------------------------------------ *
   *  API
   * ------------------------------------------------------------------ */
  function refresh() {
    applying = true;
    try { walk(document); } catch (e) { /* ignore */ }
    if (observer) observer.takeRecords();
    applying = false;
    updatePillVisibility();
  }

  function setLang(lang) {
    lang = String(lang || '').toLowerCase();
    if (LANGS.indexOf(lang) === -1) return currentLang;
    var changed = lang !== currentLang;
    currentLang = lang;
    try { window.localStorage.setItem(STORAGE_KEY, lang); } catch (e) { /* ignore */ }
    try { document.documentElement.setAttribute('lang', lang); } catch (e) { /* ignore */ }
    refreshPillState();
    refresh();
    if (changed) {
      try {
        window.dispatchEvent(new CustomEvent('futball:langchange', { detail: { lang: lang } }));
      } catch (e) { /* ignore */ }
    }
    return currentLang;
  }

  // t('Jugar') -> traducción al idioma actual (útil para código del juego)
  function t(esText, lang) {
    var res = translateString(String(esText), lang || currentLang);
    return res ? res.out : esText;
  }

  function addEntries(list) {
    if (!Array.isArray(list)) return;
    var valid = [];
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (Array.isArray(e) && e.length >= 3) valid.push([String(e[0]), String(e[1]), String(e[2])]);
    }
    indexEntries(valid);
    refresh();
  }

  function addSkipSelector(sel) {
    if (!sel || skipSelectors.indexOf(sel) !== -1) return;
    skipSelectors.push(sel);
    skipSelectorString = skipSelectors.join(',');
  }

  function addMenuSelector(sel) {
    if (sel && menuSelectors.indexOf(sel) === -1) menuSelectors.push(sel);
    updatePillVisibility();
  }

  window.FutballI18n = {
    getLang: function () { return currentLang; },
    setLang: setLang,
    t: t,
    addEntries: addEntries,
    addSkipSelector: addSkipSelector,
    addMenuSelector: addMenuSelector,
    refresh: refresh
  };

  /* ------------------------------------------------------------------ *
   *  ARRANQUE
   * ------------------------------------------------------------------ */
  function init() {
    try { document.documentElement.setAttribute('lang', currentLang); } catch (e) { /* ignore */ }
    injectPill();
    refresh();
    startObserver();
    // Respaldo liviano: detecta cambios de pantalla hechos por clases/estilos
    setInterval(updatePillVisibility, 500);
    window.addEventListener('resize', updatePillVisibility);
    window.addEventListener('storage', function (ev) {
      if (ev.key === STORAGE_KEY && ev.newValue && LANGS.indexOf(ev.newValue) !== -1 && ev.newValue !== currentLang) {
        setLang(ev.newValue);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
