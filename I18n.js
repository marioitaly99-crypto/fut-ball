/*!
 * FUT-BALL · I18n.js  (v2)
 * Soporte multi-idioma (ES / EN / PT) independiente, sin dependencias.
 * Uso: <script src="I18n.js"></script> (al final del <body> o con defer).
 *
 * - Autodetección: localStorage 'futball_lang' -> navigator.language -> 'es'
 * - Selector "🌐 ES | EN | PT" visible solo en el menú principal
 * - Traducción en vivo con MutationObserver (childList + characterData + atributos)
 * - Coincidencia exacta -> patrones dinámicos (números/variables) -> frases parciales
 * - El texto original (español) se conserva por nodo para alternar sin recargar
 * - Traduce <option>, placeholder, title, aria-label, alt, label y botones input
 * - Respaldo universal: cualquier texto que siga en español se traduce con un
 *   traductor automático (cola con fetch + lotes debounced) y se guarda en
 *   localStorage ('futball_i18n_cache_en' / 'futball_i18n_cache_pt'), de modo
 *   que en próximas visitas es instantáneo. Desactivable con
 *   window.FUTBALL_I18N_AUTOTRANSLATE = false (antes de cargar este script).
 *   Solo se envía texto de la interfaz; los nombres de clubes/ligas se enmascaran
 *   y los mensajes de usuarios del chat nunca se procesan.
 * - Nunca traduce nombres de clubes/ligas/usuarios ni mensajes de usuarios del chat
 *   (sí traduce los mensajes del sistema del chat)
 *
 * API: window.FutballI18n { getLang, setLang, t, addEntries, addPhrases,
 *   addSkipSelector, addMenuSelector, refresh } + evento 'futball:langchange'
 */
(function () {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.FutballI18n) return;

  var STORAGE_KEY = 'futball_lang';
  var LANGS = ['es', 'en', 'pt'];
  var PILL_ID = 'futball-i18n-pill';

  /* ================================================================== *
   *  1) DICCIONARIO EXACTO  [ES, EN, PT]  (nodo completo)
   * ================================================================== */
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
    ['Sí', 'Yes', 'Sim'],
    ['No', 'No', 'Não'],
    ['Confirmar', 'Confirm', 'Confirmar'],

    // ── Modo Carrera, Vitrina y Mercado ──
    ['Nueva Carrera', 'New Career', 'Nova Carreira'],
    ['Continuar', 'Continue', 'Continuar'],
    ['Vitrina de Trofeos', 'Trophy Cabinet', 'Vitrine de Troféus'],
    ['Mercado de Pases', 'Transfer Market', 'Mercado de Transferências'],
    ['Tabla de Posiciones', 'League Table', 'Tabela de Classificação'],
    ['Ascenso', 'Promotion', 'Acesso'],
    ['Descenso', 'Relegation', 'Rebaixamento'],
    ['Copa Argentina', 'Copa Argentina', 'Copa Argentina'], // nombre propio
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
    ['Amarillas', 'Yellows', 'Amarelos'],
    ['Rojas', 'Reds', 'Vermelhos'],
    ['Tarjetas Amarillas', 'Yellow Cards', 'Cartões Amarelos'],
    ['Tarjetas Rojas', 'Red Cards', 'Cartões Vermelhos'],
    ['Puntos', 'Points', 'Pontos'],
    ['Oferta', 'Offer', 'Proposta'],
    ['Ofertas', 'Offers', 'Propostas'],
    ['Fichar', 'Sign', 'Contratar'],
    ['Vender', 'Sell', 'Vender'],
    ['Trofeos', 'Trophies', 'Troféus'],
    ['Posición', 'Position', 'Posição'],
    ['Equipo', 'Team', 'Time'],
    ['Arquero', 'Goalkeeper', 'Goleiro'],
    ['Defensor', 'Defender', 'Zagueiro'],
    ['Mediocampista', 'Midfielder', 'Meio-campista'],
    ['Delantero', 'Forward', 'Atacante'],
    ['Arqueros', 'Goalkeepers', 'Goleiros'],
    ['Defensores', 'Defenders', 'Zagueiros'],
    ['Mediocampistas', 'Midfielders', 'Meio-campistas'],
    ['Delanteros', 'Forwards', 'Atacantes'],
    ['Victorias', 'Wins', 'Vitórias'],
    ['Empates', 'Draws', 'Empates'],
    ['Derrotas', 'Losses', 'Derrotas'],
    ['Rechazar Oferta', 'Reject Offer', 'Recusar Proposta'],
    ['Renovar Contrato', 'Renew Contract', 'Renovar Contrato'],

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
    ['Salas', 'Rooms', 'Salas'],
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
    ['Participantes', 'Participants', 'Participantes'],
    ['Inscribirse', 'Register', 'Inscrever-se'],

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

  /* ================================================================== *
   *  2) FRASES PARCIALES  [ES, EN, PT]
   *     Se aplican dentro de textos largos (orden: de larga a corta).
   *     Evitar palabras sueltas que formen parte de nombres de clubes.
   * ================================================================== */
  var PHRASES = [
    // ── Descripciones de modos y reglas ──
    ['Eliminación Directa', 'Single Elimination', 'Mata-mata'],
    ['Todos contra todos', 'Round Robin', 'Todos contra todos'],
    ['Fase de grupos', 'Group Stage', 'Fase de grupos'],
    ['Octavos de final', 'Round of 16', 'Oitavas de final'],
    ['Cuartos de final', 'Quarterfinals', 'Quartas de final'],
    ['Semifinales', 'Semifinals', 'Semifinais'],
    ['Semifinal', 'Semifinal', 'Semifinal'],
    ['Sin límite de tiempo', 'No time limit', 'Sem limite de tempo'],
    ['Sin límites', 'No limits', 'Sem limites'],
    ['Sin límite', 'No limit', 'Sem limite'],
    ['Con faltas y disparo cargado', 'With fouls and charged shot', 'Com faltas e chute carregado'],
    ['Con faltas', 'With fouls', 'Com faltas'],
    ['Sin faltas', 'No fouls', 'Sem faltas'],
    ['Disparo cargado', 'Charged shot', 'Chute carregado'],
    ['Habilidades épicas', 'Epic abilities', 'Habilidades épicas'],
    ['Habilidades especiales', 'Special abilities', 'Habilidades especiais'],
    ['Habilidades', 'Abilities', 'Habilidades'],
    ['Superpoderes', 'Superpowers', 'Superpoderes'],
    ['Fútbol clásico', 'Classic football', 'Futebol clássico'],
    ['Fútbol realista', 'Realistic football', 'Futebol realista'],
    ['Fútbol con superpoderes', 'Football with superpowers', 'Futebol com superpoderes'],
    ['Partido rápido', 'Quick match', 'Jogo rápido'],
    ['Primero a', 'First to', 'Primeiro a'],
    ['Reglas de la sala', 'Room Rules', 'Regras da sala'],
    ['Reglas del torneo', 'Tournament Rules', 'Regras do torneio'],
    ['Reglas', 'Rules', 'Regras'],
    ['Tiempo de partido', 'Match time', 'Tempo de jogo'],
    ['Duración', 'Duration', 'Duração'],
    ['Límite de goles', 'Goal limit', 'Limite de gols'],
    ['Cantidad de jugadores', 'Number of players', 'Número de jogadores'],
    ['Máximo de jugadores', 'Max players', 'Máximo de jogadores'],
    ['Jugadores por equipo', 'Players per team', 'Jogadores por time'],
    ['Jugador contra jugador', 'Player vs player', 'Jogador contra jogador'],
    ['Multijugador', 'Multiplayer', 'Multijogador'],
    ['Un jugador', 'Single player', 'Um jogador'],
    ['Dos jugadores', 'Two players', 'Dois jogadores'],
    ['contra la computadora', 'against the computer', 'contra o computador'],
    ['contra la CPU', 'against the CPU', 'contra a CPU'],
    ['con amigos', 'with friends', 'com amigos'],
    ['amigos', 'friends', 'amigos'],
    ['Jugá contra', 'Play against', 'Jogue contra'],
    ['Jugá', 'Play', 'Jogue'],

    // ── Cómo jugar ──
    ['Cómo se juega', 'How to play', 'Como se joga'],
    ['Controles', 'Controls', 'Controles'],
    ['Objetivo', 'Objective', 'Objetivo'],
    ['Meté más goles que el rival', 'Score more goals than your opponent', 'Faça mais gols que o adversário'],
    ['Metele goles al rival', 'Score goals against your rival', 'Faça gols no adversário'],
    ['Anotá más goles', 'Score more goals', 'Marque mais gols'],
    ['Ganá el partido', 'Win the match', 'Vença a partida'],
    ['Ganá', 'Win', 'Vença'],
    ['Mantené presionado', 'Hold down', 'Mantenha pressionado'],
    ['Soltá para disparar', 'Release to shoot', 'Solte para chutar'],
    ['Soltá', 'Release', 'Solte'],
    ['Barra espaciadora', 'Space bar', 'Barra de espaço'],
    ['Pantalla táctil', 'Touchscreen', 'Tela sensível ao toque'],
    ['Teclado', 'Keyboard', 'Teclado'],
    ['Flechas', 'Arrow keys', 'Setas'],
    ['Botón', 'Button', 'Botão'],
    ['Movimiento', 'Movement', 'Movimento'],
    ['Movete con', 'Move with', 'Mova-se com'],
    ['para moverte', 'to move', 'para se mover'],
    ['para patear', 'to kick', 'para chutar'],
    ['para pasar', 'to pass', 'para passar'],
    ['para disparar', 'to shoot', 'para chutar'],
    ['Disparar', 'Shoot', 'Chutar'],
    ['Disparo', 'Shot', 'Chute'],
    ['Patear', 'Kick', 'Chutar'],
    ['Pasar', 'Pass', 'Passar'],
    ['Pase', 'Pass', 'Passe'],
    ['Usá', 'Use', 'Use'],
    ['Tocá', 'Tap', 'Toque'],
    ['Deslizá', 'Swipe', 'Deslize'],
    ['el arquero', 'the goalkeeper', 'o goleiro'],
    ['la pelota', 'the ball', 'a bola'],
    ['el balón', 'the ball', 'a bola'],
    ['el arco', 'the goal', 'o gol'],
    ['rival', 'opponent', 'adversário'],

    // ── Salas Online y Torneos ──
    ['Salas Activas', 'Active Rooms', 'Salas Ativas'],
    ['Sala pública', 'Public room', 'Sala pública'],
    ['Sala privada', 'Private room', 'Sala privada'],
    ['Código de sala', 'Room code', 'Código da sala'],
    ['Ingresá el código', 'Enter the code', 'Digite o código'],
    ['Ingresá la contraseña', 'Enter the password', 'Digite a senha'],
    ['Contraseña incorrecta', 'Incorrect password', 'Senha incorreta'],
    ['Sala llena', 'Room full', 'Sala cheia'],
    ['Esperando rival', 'Waiting for opponent', 'Aguardando adversário'],
    ['Esperando jugadores', 'Waiting for players', 'Aguardando jogadores'],
    ['Esperando al anfitrión', 'Waiting for the host', 'Aguardando o anfitrião'],
    ['Anfitrión', 'Host', 'Anfitrião'],
    ['Invitado', 'Guest', 'Convidado'],
    ['Espectadores', 'Spectators', 'Espectadores'],
    ['Espectador', 'Spectator', 'Espectador'],
    ['En juego', 'In game', 'Em jogo'],
    ['En partido', 'In match', 'Em partida'],
    ['En espera', 'Waiting', 'Em espera'],
    ['En curso', 'In progress', 'Em andamento'],
    ['Disponible', 'Available', 'Disponível'],
    ['Iniciar partido', 'Start match', 'Iniciar partida'],
    ['Iniciar torneo', 'Start tournament', 'Iniciar torneio'],
    ['Salir de la sala', 'Leave room', 'Sair da sala'],
    ['Unirse a la sala', 'Join room', 'Entrar na sala'],
    ['Unite a la sala', 'Join the room', 'Entre na sala'],
    ['Unite', 'Join', 'Entre'],
    ['¡Se está armando', "It's coming together", 'Está sendo montado'],
    ['Se está armando', "It's coming together", 'Está sendo montado'],
    ['Todos los dispositivos', 'All devices', 'Todos os dispositivos'],
    ['Solo PC', 'PC only', 'Somente PC'],
    ['Solo celular', 'Mobile only', 'Somente celular'],
    ['Dispositivo', 'Device', 'Dispositivo'],
    ['Plataforma', 'Platform', 'Plataforma'],
    ['Torneos Activos', 'Active Tournaments', 'Torneios Ativos'],
    ['Torneos', 'Tournaments', 'Torneios'],
    ['Torneo', 'Tournament', 'Torneio'],
    ['Inscriptos', 'Registered', 'Inscritos'],
    ['Participantes', 'Participants', 'Participantes'],
    ['Premio', 'Prize', 'Prêmio'],
    ['Llave', 'Bracket', 'Chave'],
    ['Próximo partido', 'Next match', 'Próximo jogo'],
    ['Ganador', 'Winner', 'Vencedor'],
    ['Perdedor', 'Loser', 'Perdedor'],
    ['Eliminado', 'Eliminated', 'Eliminado'],
    ['Clasificado', 'Qualified', 'Classificado'],
    ['Pendiente', 'Pending', 'Pendente'],
    ['Finalizado', 'Finished', 'Finalizado'],
    ['Ronda', 'Round', 'Rodada'],
    ['Resultado', 'Result', 'Resultado'],
    ['Invitar amigos', 'Invite friends', 'Convidar amigos'],
    ['Invitar', 'Invite', 'Convidar'],
    ['Compartir', 'Share', 'Compartilhar'],
    ['Copiar enlace', 'Copy link', 'Copiar link'],
    ['Copiado', 'Copied', 'Copiado'],
    ['Copiar', 'Copy', 'Copiar'],

    // ── Chat Global y mensajes del sistema ──
    ['Bienvenido al Chat Global', 'Welcome to the Global Chat', 'Bem-vindo ao Chat Global'],
    ['Bienvenido', 'Welcome', 'Bem-vindo'],
    ['Mensaje del sistema', 'System message', 'Mensagem do sistema'],
    ['Sistema', 'System', 'Sistema'],
    ['Escribí tu mensaje', 'Write your message', 'Escreva sua mensagem'],
    ['No hay mensajes todavía', 'No messages yet', 'Ainda não há mensagens'],
    ['Sé el primero en escribir', 'Be the first to write', 'Seja o primeiro a escrever'],
    ['Esperá unos segundos antes de enviar otro mensaje', 'Wait a few seconds before sending another message', 'Aguarde alguns segundos antes de enviar outra mensagem'],
    ['se unió a la sala', 'joined the room', 'entrou na sala'],
    ['salió de la sala', 'left the room', 'saiu da sala'],
    ['se unió al chat', 'joined the chat', 'entrou no chat'],
    ['se unió al torneo', 'joined the tournament', 'entrou no torneio'],
    ['se desconectó', 'disconnected', 'desconectou'],
    ['se conectó', 'connected', 'conectou'],
    ['creó una sala', 'created a room', 'criou uma sala'],
    ['creó un torneo', 'created a tournament', 'criou um torneio'],
    ['ganó el torneo', 'won the tournament', 'venceu o torneio'],
    ['ganó el partido', 'won the match', 'venceu a partida'],
    ['marcó un gol', 'scored a goal', 'marcou um gol'],
    ['ganó', 'won', 'ganhou'],
    ['perdió', 'lost', 'perdeu'],
    ['Conexión perdida', 'Connection lost', 'Conexão perdida'],
    ['Reconectando', 'Reconnecting', 'Reconectando'],
    ['Desconectado', 'Disconnected', 'Desconectado'],
    ['Conectado', 'Connected', 'Conectado'],
    ['Cargando', 'Loading', 'Carregando'],
    ['Error', 'Error', 'Erro'],

    // ── Modo Carrera, Vitrina y Mercado ──
    ['Tu carrera comienza acá', 'Your career starts here', 'Sua carreira começa aqui'],
    ['Elegí tu club', 'Choose your club', 'Escolha seu clube'],
    ['Elegí tu equipo', 'Choose your team', 'Escolha seu time'],
    ['Elegí tu posición', 'Choose your position', 'Escolha sua posição'],
    ['Creá tu jugador', 'Create your player', 'Crie seu jogador'],
    ['Nombre del jugador', 'Player name', 'Nome do jogador'],
    ['Carrera guardada', 'Career saved', 'Carreira salva'],
    ['Borrar carrera', 'Delete career', 'Apagar carreira'],
    ['Carrera', 'Career', 'Carreira'],
    ['¿Estás seguro?', 'Are you sure?', 'Tem certeza?'],
    ['Partidos jugados', 'Matches played', 'Jogos disputados'],
    ['Diferencia de gol', 'Goal difference', 'Saldo de gols'],
    ['Valor de mercado', 'Market value', 'Valor de mercado'],
    ['Salario', 'Salary', 'Salário'],
    ['Contrato por', 'Contract for', 'Contrato por'],
    ['Contrato', 'Contract', 'Contrato'],
    ['Edad', 'Age', 'Idade'],
    ['Nivel', 'Level', 'Nível'],
    ['Velocidad', 'Speed', 'Velocidade'],
    ['Recibiste una oferta de', 'You received an offer from', 'Você recebeu uma proposta de'],
    ['Recibiste una oferta', 'You received an offer', 'Você recebeu uma proposta'],
    ['Oferta de', 'Offer from', 'Oferta de'],
    ['te ofrece', 'offers you', 'oferece a você'],
    ['Ofertas', 'Offers', 'Propostas'],
    ['Oferta', 'Offer', 'Proposta'],
    ['Aceptar oferta', 'Accept offer', 'Aceitar proposta'],
    ['Rechazar oferta', 'Reject offer', 'Recusar proposta'],
    ['Rechazar', 'Reject', 'Recusar'],
    ['Negociar', 'Negotiate', 'Negociar'],
    ['Quedarse en el club', 'Stay at the club', 'Ficar no clube'],
    ['en el club', 'at the club', 'no clube'],
    ['tu club', 'your club', 'seu clube'],
    ['Quedarse', 'Stay', 'Ficar'],
    ['Renovar contrato', 'Renew contract', 'Renovar contrato'],
    ['Renovar', 'Renew', 'Renovar'],
    ['Retirarse', 'Retire', 'Aposentar-se'],
    ['Fin de temporada', 'End of season', 'Fim de temporada'],
    ['Resumen de temporada', 'Season summary', 'Resumo da temporada'],
    ['Temporada', 'Season', 'Temporada'],
    ['Ascendiste', 'You were promoted', 'Você subiu de divisão'],
    ['Descendiste', 'You were relegated', 'Você foi rebaixado'],
    ['Campeón de', 'Champion of', 'Campeão de'],
    ['Campeón', 'Champion', 'Campeão'],
    ['Subcampeón', 'Runner-up', 'Vice-campeão'],
    ['Máximo goleador', 'Top scorer', 'Artilheiro'],
    ['Goleador', 'Top scorer', 'Artilheiro'],
    ['Mejor jugador', 'Best player', 'Melhor jogador'],
    ['Jugador del partido', 'Man of the match', 'Craque do jogo'],
    ['Próxima fecha', 'Next matchday', 'Próxima rodada'],
    ['Próximo rival', 'Next opponent', 'Próximo adversário'],
    ['Último resultado', 'Last result', 'Último resultado'],
    ['Resultados', 'Results', 'Resultados'],
    ['Calendario', 'Fixture', 'Calendário'],
    ['Posiciones', 'Standings', 'Classificação'],
    ['Plantel', 'Squad', 'Elenco'],
    ['Titular', 'Starter', 'Titular'],
    ['Suplente', 'Substitute', 'Reserva'],
    ['Lesionado', 'Injured', 'Lesionado'],
    ['Suspendido', 'Suspended', 'Suspenso'],
    ['Tarjeta amarilla', 'Yellow card', 'Cartão amarelo'],
    ['Tarjeta roja', 'Red card', 'Cartão vermelho'],
    ['Tarjetas', 'Cards', 'Cartões'],
    ['Faltas', 'Fouls', 'Faltas'],
    ['Falta', 'Foul', 'Falta'],
    ['Conducta', 'Conduct', 'Conduta'],
    ['Amarillas', 'Yellows', 'Amarelos'],
    ['Rojas', 'Reds', 'Vermelhos'],
    ['Asistencias', 'Assists', 'Assistências'],
    ['Goles', 'Goals', 'Gols'],
    ['Arqueros', 'Goalkeepers', 'Goleiros'],
    ['Arquero', 'Goalkeeper', 'Goleiro'],
    ['Defensores', 'Defenders', 'Zagueiros'],
    ['Defensor', 'Defender', 'Zagueiro'],
    ['Mediocampistas', 'Midfielders', 'Meio-campistas'],
    ['Mediocampista', 'Midfielder', 'Meio-campista'],
    ['Delanteros', 'Forwards', 'Atacantes'],
    ['Delantero', 'Forward', 'Atacante'],
    ['Presupuesto', 'Budget', 'Orçamento'],
    ['Monedas', 'Coins', 'Moedas'],
    ['Dinero', 'Money', 'Dinheiro'],
    ['Comprar', 'Buy', 'Comprar'],
    ['Vender', 'Sell', 'Vender'],
    ['Jugadores disponibles', 'Available players', 'Jogadores disponíveis'],
    ['Precio', 'Price', 'Preço'],
    ['Costo', 'Cost', 'Custo'],
    ['Fichajes', 'Signings', 'Contratações'],
    ['Fichaje', 'Signing', 'Contratação'],
    ['Préstamo', 'Loan', 'Empréstimo'],
    ['Logros', 'Achievements', 'Conquistas'],
    ['Todavía no ganaste ningún trofeo', "You haven't won any trophies yet", 'Você ainda não ganhou nenhum troféu'],
    ['Vitrina vacía', 'Empty cabinet', 'Vitrine vazia'],
    ['Vitrina', 'Cabinet', 'Vitrine'],
    ['Trofeos', 'Trophies', 'Troféus'],
    ['Trofeo', 'Trophy', 'Troféu'],
    ['Ganaste', 'You won', 'Você ganhou'],
    ['Perdiste', 'You lost', 'Você perdeu'],
    ['Empataste', 'You drew', 'Você empatou'],
    ['Felicitaciones', 'Congratulations', 'Parabéns'],
    ['Gracias por jugar', 'Thanks for playing', 'Obrigado por jogar'],
    ['Jugar', 'Play', 'Jogar'],
    ['Simular', 'Simulate', 'Simular'],
    ['Confirmar', 'Confirm', 'Confirmar'],

    // ── Editor ──
    ['Editor de camiseta', 'Jersey Editor', 'Editor de camisa'],
    ['Editor de cancha', 'Pitch Editor', 'Editor de campo'],
    ['Colores de la camiseta', 'Jersey colors', 'Cores da camisa'],
    ['Color principal', 'Primary color', 'Cor principal'],
    ['Color secundario', 'Secondary color', 'Cor secundária'],
    ['Color de pantalón', 'Shorts color', 'Cor do calção'],
    ['Pantalón', 'Shorts', 'Calção'],
    ['Medias', 'Socks', 'Meias'],
    ['Camiseta', 'Jersey', 'Camisa'],
    ['Cancha', 'Pitch', 'Campo'],
    ['Estadio', 'Stadium', 'Estádio'],
    ['Diseño', 'Design', 'Design'],
    ['Patrón', 'Pattern', 'Padrão'],
    ['Rayas', 'Stripes', 'Listras'],
    ['Lisa', 'Plain', 'Lisa'],
    ['Césped', 'Grass', 'Gramado'],
    ['Tribunas', 'Stands', 'Arquibancadas'],
    ['Clima', 'Weather', 'Clima'],
    ['Noche', 'Night', 'Noite'],
    ['Lluvia', 'Rain', 'Chuva'],
    ['Nieve', 'Snow', 'Neve'],
    ['Tamaño', 'Size', 'Tamanho'],
    ['Nombre del equipo', 'Team name', 'Nome da equipe'],
    ['Nombre del club', 'Club name', 'Nome do clube'],
    ['Escudo', 'Crest', 'Escudo'],
    ['Vista previa', 'Preview', 'Pré-visualização'],
    ['Restablecer', 'Reset', 'Redefinir'],
    ['Aplicar', 'Apply', 'Aplicar'],
    ['Aleatorio', 'Random', 'Aleatório'],
    ['Guardar cambios', 'Save changes', 'Salvar alterações'],
    ['Cambios guardados', 'Changes saved', 'Alterações salvas'],
    ['Dorsal', 'Shirt number', 'Número da camisa'],
    ['Número', 'Number', 'Número'],

    // ── Partido ──
    ['Gol de oro', 'Golden goal', 'Gol de ouro'],
    ['Tiempo extra', 'Extra time', 'Prorrogação'],
    ['Muerte súbita', 'Sudden death', 'Morte súbita'],
    ['Tanda de penales', 'Penalty shootout', 'Disputa de pênaltis'],
    ['Penales', 'Penalties', 'Pênaltis'],
    ['Penal', 'Penalty', 'Pênalti'],
    ['Saque inicial', 'Kick-off', 'Saída de bola'],
    ['Fuera de juego', 'Offside', 'Impedimento'],
    ['Tiro libre', 'Free kick', 'Tiro livre'],
    ['Córner', 'Corner', 'Escanteio'],
    ['Gol en contra', 'Own goal', 'Gol contra'],
    ['Atajada', 'Save', 'Defesa'],
    ['Posesión', 'Possession', 'Posse de bola'],
    ['Remates al arco', 'Shots on target', 'Chutes ao gol'],
    ['Remates', 'Shots', 'Finalizações'],
    ['Estadísticas', 'Statistics', 'Estatísticas'],
    ['Resumen del partido', 'Match summary', 'Resumo da partida'],
    ['Pedir revancha', 'Request rematch', 'Pedir revanche'],
    ['Revancha', 'Rematch', 'Revanche'],
    ['Volver al menú', 'Back to menu', 'Voltar ao menu'],
    ['Seguir jugando', 'Keep playing', 'Continuar jogando'],
    ['Fin del partido', 'Full time', 'Fim de jogo'],
    ['Entretiempo', 'Half time', 'Intervalo'],
    ['Primer tiempo', 'First half', 'Primeiro tempo'],
    ['Segundo tiempo', 'Second half', 'Segundo tempo'],
    ['Tiempo', 'Time', 'Tempo'],
    ['Partidos', 'Matches', 'Jogos'],
    ['Partido', 'Match', 'Jogo'],
    ['Empate', 'Draw', 'Empate'],
    ['Victoria', 'Victory', 'Vitória'],
    ['Derrota', 'Defeat', 'Derrota'],

    // ── Instalación / acceso directo ──
    ['Agregar a la pantalla de inicio', 'Add to Home Screen', 'Adicionar à tela inicial'],
    ['Instalar la app', 'Install the app', 'Instalar o app'],
    ['Acceso directo', 'Shortcut', 'Atalho']
  ];

  /* ================================================================== *
   *  3) PATRONES DINÁMICOS (números / variables)
   *     [regex global, reemplazo EN, reemplazo PT]  (string o función)
   * ================================================================== */
  function one(n) { return String(n) === '1'; }

  var PATTERNS = [
    // Fecha X de Y / Ronda X de Y / Temporada X
    [/\bFecha (\d+) de (\d+)\b/gi, 'Matchday $1 of $2', 'Rodada $1 de $2'],
    [/\bFecha (\d+)\b/gi, 'Matchday $1', 'Rodada $1'],
    [/\bJornada (\d+)\b/gi, 'Matchday $1', 'Rodada $1'],
    [/\bRonda (\d+) de (\d+)\b/gi, 'Round $1 of $2', 'Rodada $1 de $2'],
    [/\bRonda (\d+)\b/gi, 'Round $1', 'Rodada $1'],
    [/\bTemporada (\d+)\s*\/\s*(\d+)/gi, 'Season $1/$2', 'Temporada $1/$2'],
    [/\bTemporada (\d+)\b/gi, 'Season $1', 'Temporada $1'],

    // X/12 jugadores · Jugadores: X/Y
    [/\b(\d+)\s*\/\s*(\d+)\s+jugadores\b/gi, '$1/$2 players', '$1/$2 jogadores'],
    [/\bJugadores:?\s*(\d+)\s*\/\s*(\d+)/gi, 'Players: $1/$2', 'Jogadores: $1/$2'],

    // 3 goles o 5 min
    [/\b(\d+)\s*gol(?:es)?\s+o\s+(\d+)\s*min(?:utos?)?\b/gi,
      function (m, g, t) { return g + ' ' + (one(g) ? 'goal' : 'goals') + ' or ' + t + ' min'; },
      function (m, g, t) { return g + ' ' + (one(g) ? 'gol' : 'gols') + ' ou ' + t + ' min'; }],

    // Por [Usuario]  (el nombre de usuario se conserva intacto)
    [/^(\s*)Por (?!(?:favor|defecto|equipos?|partidos?|jugador(?:es)?|ronda|tiempo|goles?|puntos?|sala|torneo|ahora|lo|el|la|los|las|un|una)\b)(@?\S{1,32})(\s*)$/i,
      '$1By $2$3', '$1Por $2$3'],
    [/^(\s*)Por:\s*(\S.*)$/i, '$1By: $2', '$1Por: $2'],
    [/(\S\s)por (\d+)/g, '$1for $2', '$1por $2'], // "Oferta de X por 2 temporadas"
    [/\bCread([ao]) por (\S.*)$/i, 'Created by $2',
      function (m, g, u) { return 'Criad' + g + ' por ' + u; }],
    [/\bOrganizad([ao]) por (\S.*)$/i, 'Organized by $2',
      function (m, g, u) { return 'Organizad' + g + ' por ' + u; }]
  ];

  // Cantidades con unidad: "N <unidad>" con singular/plural
  var UNITS = [
    ['jugador(?:es)?', 'player', 'players', 'jogador', 'jogadores'],
    ['partidos?', 'match', 'matches', 'jogo', 'jogos'],
    ['equipos?', 'team', 'teams', 'time', 'times'],
    ['salas?', 'room', 'rooms', 'sala', 'salas'],
    ['torneos?', 'tournament', 'tournaments', 'torneio', 'torneios'],
    ['puntos?', 'point', 'points', 'ponto', 'pontos'],
    ['d[ií]as?', 'day', 'days', 'dia', 'dias'],
    ['horas?', 'hour', 'hours', 'hora', 'horas'],
    ['temporadas?', 'season', 'seasons', 'temporada', 'temporadas'],
    ['trofeos?', 'trophy', 'trophies', 'troféu', 'troféus'],
    ['a[ñn]os?', 'year', 'years', 'ano', 'anos'],
    ['rondas?', 'round', 'rounds', 'rodada', 'rodadas'],
    ['minutos?', 'min', 'min', 'min', 'min'],
    ['seg(?:undos?)?', 'sec', 'sec', 's', 's'],
    ['gol(?:es)?', 'goal', 'goals', 'gol', 'gols'],
    ['asistencias?', 'assist', 'assists', 'assistência', 'assistências'],
    ['tarjetas? amarillas?', 'yellow card', 'yellow cards', 'cartão amarelo', 'cartões amarelos'],
    ['tarjetas? rojas?', 'red card', 'red cards', 'cartão vermelho', 'cartões vermelhos'],
    ['victorias?', 'win', 'wins', 'vitória', 'vitórias'],
    ['derrotas?', 'loss', 'losses', 'derrota', 'derrotas'],
    ['empates?', 'draw', 'draws', 'empate', 'empates'],
    ['ofertas?', 'offer', 'offers', 'proposta', 'propostas']
  ];

  (function buildUnitPatterns() {
    UNITS.forEach(function (u) {
      var re = new RegExp('\\b(\\d+)\\s+' + u[0] + '\\b', 'gi');
      PATTERNS.push([
        re,
        function (m, n) { return n + ' ' + (one(n) ? u[1] : u[2]); },
        function (m, n) { return n + ' ' + (one(n) ? u[3] : u[4]); }
      ]);
    });
  })();

  /* ================================================================== *
   *  ÍNDICES Y UTILIDADES
   * ================================================================== */
  var LETTER_CLASS = 'A-Za-z0-9\\u00C0-\\u024F';
  var RE_HAS_LETTER = /[A-Za-z\u00C0-\u024F]/;
  var RE_WS = /^(\s*)([\s\S]*?)(\s*)$/;
  var RE_CORE = /^([^A-Za-z0-9\u00C0-\u024F]*)([\s\S]*?)([^A-Za-z0-9\u00C0-\u024F]*)$/;

  var INDEX = Object.create(null);     // exacto: texto normalizado (cualquier idioma) -> entrada
  var phraseMap = Object.create(null); // parcial: clave ES normalizada -> entrada
  var phraseRe = null;                 // regex compilada (lazy)
  var cache = { en: Object.create(null), pt: Object.create(null) };
  var cacheSize = 0;
  var extraPhrases = [];

  function norm(s) { return String(s).replace(/\s+/g, ' ').trim().toLowerCase(); }

  function indexEntries(list) {
    var i, j, k;
    for (j = 0; j < 3; j++) {
      for (i = 0; i < list.length; i++) {
        k = norm(list[i][j]);
        if (!INDEX[k]) INDEX[k] = list[i];
      }
    }
  }
  indexEntries(ENTRIES);

  function clearCaches() {
    cache = { en: Object.create(null), pt: Object.create(null) };
    cacheSize = 0;
    phraseRe = null;
  }

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function buildPhrases() {
    var all = PHRASES.concat(extraPhrases), i, e, k;
    // Las entradas exactas de varias palabras también sirven como frases
    for (i = 0; i < ENTRIES.length; i++) {
      if (/\s/.test(ENTRIES[i][0])) all.push(ENTRIES[i]);
    }
    phraseMap = Object.create(null);
    var keys = [];
    for (i = 0; i < all.length; i++) {
      e = all[i];
      k = norm(e[0]);
      if (!phraseMap[k]) { phraseMap[k] = e; keys.push(k); }
    }
    keys.sort(function (a, b) { return b.length - a.length; }); // largas primero
    phraseRe = new RegExp(
      '(^|[^' + LETTER_CLASS + '_])(' + keys.map(escapeRe).join('|') + ')(?![' + LETTER_CLASS + '_])',
      'gi'
    );
  }

  function isUpper(s) { return s.length > 1 && s === s.toUpperCase() && s !== s.toLowerCase(); }
  function isLetter(c) { return !!c && /[A-Za-z\u00C0-\u024F]/.test(c); }

  // Adapta mayúsculas/minúsculas del reemplazo a las del texto original
  function adaptCase(out, hit) {
    if (isUpper(hit)) return out.toUpperCase();
    var h = hit.charAt(0), o = out.charAt(0);
    if (isLetter(h) && isLetter(o)) {
      if (h === h.toUpperCase() && h !== h.toLowerCase()) return o.toUpperCase() + out.slice(1);
      if (h === h.toLowerCase() && !(isLetter(out.charAt(1)) && out.charAt(1) === out.charAt(1).toUpperCase())) {
        return o.toLowerCase() + out.slice(1);
      }
    }
    return out;
  }

  function langIdx(lang) { return LANGS.indexOf(lang); }

  /* ------------------------------------------------------------------ *
   *  Traducción de cadenas
   * ------------------------------------------------------------------ */
  // 1) Coincidencia exacta (con tolerancia a emojis/puntuación en los bordes)
  function translateExact(raw, lang) {
    var ws = RE_WS.exec(raw);
    if (!ws || !ws[2]) return null;
    var lead = ws[1], body = ws[2], trail = ws[3];
    var idx = langIdx(lang), entry, out, m, rest, core;

    entry = INDEX[norm(body)];
    if (entry) {
      out = entry[idx];
      if (isUpper(body)) out = out.toUpperCase();
      return { out: lead + out + trail, key: entry[0] };
    }
    m = RE_CORE.exec(body);
    if (m) {
      rest = m[2] + m[3];
      entry = m[1] ? INDEX[norm(rest)] : null;
      if (entry) {
        out = entry[idx];
        if (isUpper(m[2])) out = out.toUpperCase();
        return { out: lead + m[1] + out + trail, key: entry[0] };
      }
      core = m[2];
      entry = core ? INDEX[norm(core)] : null;
      if (entry) {
        out = entry[idx];
        if (isUpper(core)) out = out.toUpperCase();
        return { out: lead + m[1] + out + m[3] + trail, key: entry[0] };
      }
    }
    return null;
  }

  // 2) Patrones dinámicos
  function applyPatterns(text, lang) {
    var idx = lang === 'en' ? 1 : 2, i, p;
    for (i = 0; i < PATTERNS.length; i++) {
      p = PATTERNS[i];
      text = text.replace(p[0], p[idx]);
    }
    return text;
  }

  // 3) Frases parciales, de larga a corta, en una sola pasada (sin re-escanear la salida)
  function applyPhrases(text, lang) {
    if (!phraseRe) buildPhrases();
    var idx = langIdx(lang);
    return text.replace(phraseRe, function (m, pre, hit) {
      var e = phraseMap[norm(hit)];
      if (!e) return m;
      return pre + adaptCase(e[idx], hit);
    });
  }

  // Traducción completa de un texto en español -> EN/PT
  function translateText(orig, lang) {
    if (lang === 'es') return null;
    var c = cache[lang][orig];
    if (c !== undefined) return c || null;

    var res = translateExact(orig, lang);
    if (!res) {
      var out = applyPhrases(applyPatterns(orig, lang), lang);
      res = out !== orig ? { out: out, key: null } : null;
    }
    if (cacheSize > 4000) { cache = { en: Object.create(null), pt: Object.create(null) }; cacheSize = 0; }
    cache[lang][orig] = res || false;
    cacheSize++;
    return res;
  }

  /* ================================================================== *
   *  IDIOMA
   * ================================================================== */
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

  /* ================================================================== *
   *  EXCLUSIONES
   * ================================================================== */
  // Nombres propios y autores: nunca se traducen (texto ni atributos)
  var hardCommon = [
    '[data-no-i18n]', '.no-i18n', '#' + PILL_ID,
    '.chat-user', '.chat-name', '.msg-user', '.message-user',
    '.username', '.user-name', '.nickname', '.player-name', '.team-name',
    '.club-name', '.league-name', '.room-name', '.tournament-name'
  ];
  // Solo para nodos de texto
  var hardTextOnly = ['script', 'style', 'noscript', 'textarea', 'code', 'pre', '[contenteditable="true"]'];
  // Mensajes escritos por usuarios (se omiten salvo que sean mensajes del sistema)
  var chatUser = [
    '.chat-message', '.chat-msg', '.chat-text', '.msg-text', '.message-text',
    '#chat-messages > *', '#chatMessages > *', '#global-chat-messages > *',
    '[data-user-content]'
  ];
  // Mensajes del sistema dentro del chat: sí se traducen
  var chatSystem = [
    '[data-system]', '[data-type="system"]', '[data-msg-type="system"]', '[data-role="system"]',
    '.system', '.system-msg', '.system-message', '.chat-system', '.msg-system', '.sys-msg',
    '[class*="system"]', '[class*="sistema"]', '[class*="announce"]', '[class*="server-msg"]'
  ];

  var hardAttrStr, hardTextStr, chatUserStr, chatSystemStr;
  function rebuildSelectors() {
    hardAttrStr = hardCommon.join(',');
    hardTextStr = hardCommon.concat(hardTextOnly).join(',');
    chatUserStr = chatUser.join(',');
    chatSystemStr = chatSystem.join(',');
  }
  rebuildSelectors();

  function skipCheck(el, forAttr) {
    if (!el) return true;
    try {
      if (el.closest(forAttr ? hardAttrStr : hardTextStr)) return true;
      var c = el.closest(chatUserStr);
      if (!c) return false;
      var s = el.closest(chatSystemStr);
      return !(s && (s === c || c.contains(s)));
    } catch (e) {
      return false;
    }
  }

  /* ================================================================== *
   *  TRADUCTOR AUTOMÁTICO (respaldo universal) + CACHÉ EN localStorage
   * ================================================================== */
  var MT_ENDPOINT = 'https://translate.googleapis.com/translate_a/single';
  var MT_MAX_CHARS = 900;
  var MT_MAX_ENTRIES = 3000;
  var MT_CACHE_PREFIX = 'futball_i18n_cache_';
  var autoMT = window.FUTBALL_I18N_AUTOTRANSLATE !== false && typeof fetch === 'function';

  // Nombres propios que nunca se traducen (se enmascaran antes de enviar)
  var PROTECTED = [
    'Boca Juniors', 'Boca', 'River Plate', 'River', 'Racing Club', 'Racing', 'Independiente',
    'San Lorenzo', 'Estudiantes de La Plata', 'Estudiantes', 'Gimnasia y Esgrima', 'Gimnasia',
    'Defensa y Justicia', 'Vélez Sarsfield', 'Vélez', 'Velez', 'Lanús', 'Lanus', 'Banfield',
    'Talleres', 'Belgrano', "Newell's Old Boys", 'Newell’s Old Boys', "Newell's", 'Newell’s',
    'Rosario Central', 'Central Córdoba', 'Colón', 'Unión de Santa Fe', 'Unión', 'Huracán',
    'Argentinos Juniors', 'Argentinos', 'Tigre', 'Platense', 'Sarmiento', 'Instituto',
    'Godoy Cruz', 'Barracas Central', 'Riestra', 'Atlético Tucumán', 'Atlético', 'Aldosivi',
    'Quilmes', 'Chacarita', 'Ferro', 'Nueva Chicago', 'Mitre', 'Real Madrid', 'Barcelona',
    'Manchester City', 'Manchester United', 'Liverpool', 'Bayern', 'Juventus', 'Flamengo',
    'Palmeiras', 'Corinthians', 'Liga Profesional', 'Primera División', 'Primera Nacional',
    'Copa Argentina', 'Copa Libertadores', 'Copa Sudamericana', 'Selección Argentina',
    'Champions League', 'Superliga', 'FUT-BALL'
  ];
  var protectedRe = null;

  function getProtectedRe() {
    if (!protectedRe) {
      var keys = PROTECTED.slice().sort(function (a, b) { return b.length - a.length; });
      protectedRe = new RegExp(
        '(^|[^' + LETTER_CLASS + '_])(' + keys.map(escapeRe).join('|') + ')(?![' + LETTER_CLASS + '_])',
        'gi'
      );
    }
    return protectedRe;
  }

  function maskProtected(text) {
    var names = [];
    var out = text.replace(getProtectedRe(), function (m, pre, name) {
      names.push(name);
      return pre + 'XQ' + (names.length - 1) + 'X';
    });
    return { text: out, names: names };
  }

  function unmaskProtected(text, names) {
    var seen = 0;
    var out = text.replace(/X\s*Q\s*(\d+)\s*X/gi, function (m, i) {
      i = parseInt(i, 10);
      if (names[i] === undefined) return m;
      seen++;
      return names[i];
    });
    return seen >= names.length ? out : null; // si faltó algún nombre, se descarta
  }

  // --- Detección heurística de texto todavía en español ---
  function toSet(str) {
    var o = Object.create(null), a = str.split(/\s+/);
    for (var i = 0; i < a.length; i++) if (a[i]) o[a[i]] = 1;
    return o;
  }
  var ES_WORDS = toSet(
    'el la los las del y en un una unos unas con tu tus al lo más sin su sus cómo qué está estás están ' +
    'hay muy también pero donde dónde cuando cuándo tenés podés querés sos vos tiene tienen es ayuda menos ' +
    'nuevo nueva nuevos nuevas anterior opciones opción inicio mensaje mensajes gracias bienvenida usuario ' +
    'jugador jugadores equipo equipos torneo torneos cancha camiseta arquero delantero jugar ganar perder ' +
    'elegir elegí crear creá unirse volver empezar terminar seguir esperando esperá cargando buscando ' +
    'aceptar rechazar rival rivales hasta desde todavía siempre ahora aquí acá allá otro otra otros otras ' +
    'mejor peor primero tercero año años día días'
  );
  var NOT_VOSEO = toSet('já lá até café sofá bebé será pelé olé irá verá fará');
  var RE_ES_SUFFIX = /^[a-záéíóúüñ]{4,}(ción|ciones|sión|siones|miento|mientos|idad|idades)$/;
  var RE_VOSEO = /^[a-záéíóúüñ]{3,}[áéí]$/;
  var spCache = Object.create(null), spCount = 0;

  function looksSpanish(text) {
    var c = spCache[text];
    if (c !== undefined) return c;
    var t = text.replace(getProtectedRe(), '$1 ');
    var res = false;
    if (/[¿¡ñÑ]/.test(t)) {
      res = true;
    } else {
      var words = t.toLowerCase().split(/[^a-záéíóúüñ]+/);
      for (var i = 0; i < words.length && !res; i++) {
        var w = words[i];
        if (!w) continue;
        if (ES_WORDS[w] || RE_ES_SUFFIX.test(w) || (RE_VOSEO.test(w) && !NOT_VOSEO[w])) res = true;
      }
    }
    if (spCount > 4000) { spCache = Object.create(null); spCount = 0; }
    spCache[text] = res;
    spCount++;
    return res;
  }

  // --- Caché persistente ---
  var mtCache = { en: null, pt: null };
  var mtDirty = {};
  var mtSaveTimer = null;

  function mtLoad(lang) {
    if (mtCache[lang]) return mtCache[lang];
    var o = {};
    try {
      var raw = window.localStorage.getItem(MT_CACHE_PREFIX + lang);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') o = parsed;
      }
    } catch (e) { /* ignore */ }
    mtCache[lang] = o;
    return o;
  }

  function mtGet(lang, body) {
    var c = mtLoad(lang);
    return Object.prototype.hasOwnProperty.call(c, body) && typeof c[body] === 'string' ? c[body] : null;
  }

  function mtPersist(lang) {
    var c = mtCache[lang];
    if (!c) return;
    var keys = Object.keys(c), i;
    if (keys.length > MT_MAX_ENTRIES) {
      for (i = 0; i < keys.length - MT_MAX_ENTRIES + 500; i++) delete c[keys[i]];
    }
    try {
      window.localStorage.setItem(MT_CACHE_PREFIX + lang, JSON.stringify(c));
    } catch (e) {
      // cuota llena: descarta la mitad más antigua y reintenta una vez
      keys = Object.keys(c);
      for (i = 0; i < keys.length / 2; i++) delete c[keys[i]];
      try { window.localStorage.setItem(MT_CACHE_PREFIX + lang, JSON.stringify(c)); } catch (e2) { /* ignore */ }
    }
  }

  function mtSaveNow() {
    if (mtSaveTimer) { clearTimeout(mtSaveTimer); mtSaveTimer = null; }
    for (var l in mtDirty) {
      if (mtDirty[l]) { mtDirty[l] = false; mtPersist(l); }
    }
  }

  function mtSet(lang, body, tr) {
    if (body === '__proto__') return;
    mtLoad(lang)[body] = tr;
    mtDirty[lang] = true;
    if (!mtSaveTimer) mtSaveTimer = setTimeout(mtSaveNow, 1500);
  }

  // --- Resolución: diccionario/regex (0 ms) -> caché -> pendiente de red ---
  function resolve(orig, lang) {
    var res = translateText(orig, lang);
    if (res && res.key) return res;                 // coincidencia exacta del diccionario
    if (!autoMT) return res;
    var staticOut = res ? res.out : orig;
    var ws = RE_WS.exec(orig);
    var body = ws ? ws[2] : '';
    if (!body || body.length > MT_MAX_CHARS || !looksSpanish(staticOut)) return res;
    var hit = mtGet(lang, body);
    if (hit) return { out: ws[1] + hit + ws[3], key: null };
    return { out: staticOut, key: null, pendingMT: body };
  }

  // --- Cola de red con lotes suaves (debounced) ---
  var mtQueue = Object.create(null);
  var mtOrder = [];
  var mtInflight = Object.create(null);
  var mtFailed = Object.create(null);
  var mtTimer = null;
  var mtBusy = false;
  var mtFailCount = 0;
  var mtPausedUntil = 0;

  function enqueue(lang, body, target) {
    if (!autoMT) return;
    var key = lang + '\u0001' + body;
    var job = mtInflight[key] || mtQueue[key];
    if (job) { job.targets.push(target); return; }
    if (mtFailed[key]) return;
    mtQueue[key] = { lang: lang, body: body, key: key, targets: [target] };
    mtOrder.push(key);
    scheduleMT(450);
  }

  function scheduleMT(delay) {
    if (mtTimer || mtBusy) return;
    mtTimer = setTimeout(runMT, delay);
  }

  function runMT() {
    mtTimer = null;
    var now = Date.now();
    if (now < mtPausedUntil) { mtTimer = setTimeout(runMT, mtPausedUntil - now + 50); return; }
    var keys = mtOrder.splice(0, 6);
    if (!keys.length) return;
    mtBusy = true;
    var left = keys.length;

    function finished() {
      if (--left > 0) return;
      mtBusy = false;
      if (mtOrder.length) scheduleMT(700);
    }

    keys.forEach(function (key) {
      var job = mtQueue[key];
      delete mtQueue[key];
      if (!job || job.lang !== currentLang) { finished(); return; } // idioma ya cambió: se re-encola luego si hace falta
      mtInflight[key] = job;
      requestTranslation(job).then(function (tr) {
        mtFailCount = 0;
        mtSet(job.lang, job.body, tr);
        applyJob(job, tr);
      }).catch(function (err) {
        mtFailed[key] = true;
        if (!(err && err.soft)) {
          mtFailCount++;
          if (mtFailCount >= 3) { mtFailCount = 0; mtPausedUntil = Date.now() + 5 * 60 * 1000; }
        }
      }).then(function () {
        delete mtInflight[key];
        finished();
      });
    });
  }

  function requestTranslation(job) {
    var m = maskProtected(job.body);
    if (!/[A-Za-z\u00C0-\u024F]{2}/.test(m.text.replace(/XQ\d+X/g, ''))) {
      var e0 = new Error('nothing to translate'); e0.soft = true;
      return Promise.reject(e0);
    }
    var url = MT_ENDPOINT + '?client=gtx&sl=es&tl=' + encodeURIComponent(job.lang) +
      '&dt=t&q=' + encodeURIComponent(m.text);
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
    return fetch(url, { method: 'GET', mode: 'cors', credentials: 'omit', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) {
        if (timer) clearTimeout(timer);
        if (!r.ok) throw new Error('http ' + r.status);
        return r.json();
      })
      .then(function (data) {
        if (!Array.isArray(data) || !Array.isArray(data[0])) throw new Error('format');
        var out = '', i;
        for (i = 0; i < data[0].length; i++) {
          if (data[0][i] && typeof data[0][i][0] === 'string') out += data[0][i][0];
        }
        if (!out.trim()) throw new Error('empty');
        var restored = unmaskProtected(out, m.names);
        if (restored === null) { var e1 = new Error('mask'); e1.soft = true; throw e1; }
        return restored.trim();
      });
  }

  // Aplica la traducción recibida a los nodos/atributos que la esperaban (una sola vez por nodo)
  function applyJob(job, tr) {
    if (job.lang !== currentLang) return;
    applying = true;
    try {
      for (var i = 0; i < job.targets.length; i++) {
        var t = job.targets[i], rec, ws, out;
        if (t.node) {
          rec = textRecords.get(t.node);
          if (!rec || rec.orig !== t.orig || rec.lang !== job.lang) continue;
          if (!t.node.isConnected || t.node.nodeValue !== rec.applied) continue;
          ws = RE_WS.exec(rec.orig);
          out = ws[1] + tr + ws[3];
          t.node.nodeValue = out;
          rec.applied = out;
        } else if (t.el) {
          var recs = attrRecords.get(t.el);
          rec = recs && recs[t.attr];
          if (!rec || rec.orig !== t.orig || rec.lang !== job.lang) continue;
          if (!t.el.isConnected || t.el.getAttribute(t.attr) !== rec.applied) continue;
          ws = RE_WS.exec(rec.orig);
          out = ws[1] + tr + ws[3];
          t.el.setAttribute(t.attr, out);
          rec.applied = out;
        }
      }
    } catch (e) { /* nunca romper el juego */ }
    if (observer) observer.takeRecords();
    applying = false;
  }

  /* ================================================================== *
   *  APLICACIÓN SOBRE EL DOM
   * ================================================================== */
  var textRecords = new WeakMap(); // Text -> { orig, applied, lang, key }
  var attrRecords = new WeakMap(); // Element -> { attr: { orig, applied, lang, key } }
  var menuProbe = [];
  var MENU_KEYS = { 'modo carrera': 1, 'jugar online': 1, 'crear acceso directo': 1, 'cómo jugar': 1 };
  var applying = false;

  function trackProbe(el, key) {
    if (!el || !key || !MENU_KEYS[norm(key)]) return;
    if (menuProbe.indexOf(el) === -1) menuProbe.push(el);
  }

  function applyText(node) {
    if (!node || node.nodeType !== 3) return;
    var cur = node.nodeValue;
    var rec = textRecords.get(node);

    if (!cur || !RE_HAS_LETTER.test(cur)) { if (rec) textRecords.delete(node); return; }

    var own = !!rec && rec.applied === cur;      // el texto actual lo escribimos nosotros
    if (own && rec.lang === currentLang) return; // guarda anti-bucle

    if (skipCheck(node.parentElement, false)) { if (rec) textRecords.delete(node); return; }

    var orig = own ? rec.orig : cur;             // texto base (español) preservado
    var res;
    if (currentLang === 'es') {
      res = own ? { out: orig, key: rec.key } : translateExact(orig, 'es');
    } else {
      res = resolve(orig, currentLang);
    }
    if (!res) { if (rec) textRecords.delete(node); return; }

    trackProbe(node.parentElement, res.key);
    if (res.out !== cur) node.nodeValue = res.out;
    textRecords.set(node, { orig: orig, applied: res.out, lang: currentLang, key: res.key });
    if (res.pendingMT) enqueue(currentLang, res.pendingMT, { node: node, orig: orig });
  }

  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'label', 'value'];

  function attrAllowed(el, attr) {
    var tag = el.tagName;
    if (attr === 'value') {
      if (tag !== 'INPUT') return false;
      var t = String(el.getAttribute('type') || '').toLowerCase();
      return t === 'button' || t === 'submit' || t === 'reset';
    }
    if (attr === 'label') return tag === 'OPTION' || tag === 'OPTGROUP';
    return true;
  }

  function applyAttr(el, attr) {
    if (!el || el.nodeType !== 1 || !attrAllowed(el, attr)) return;
    var cur = el.getAttribute(attr);
    var recs = attrRecords.get(el);
    var rec = recs && recs[attr];

    if (!cur || !RE_HAS_LETTER.test(cur)) { if (rec) delete recs[attr]; return; }

    var own = !!rec && rec.applied === cur;
    if (own && rec.lang === currentLang) return;

    if (skipCheck(el, true)) { if (rec) delete recs[attr]; return; }

    var orig = own ? rec.orig : cur;
    var res;
    if (currentLang === 'es') {
      res = own ? { out: orig, key: rec.key } : translateExact(orig, 'es');
    } else {
      res = resolve(orig, currentLang);
    }
    if (!res) { if (rec) delete recs[attr]; return; }

    if (res.out !== cur) el.setAttribute(attr, res.out);
    if (!recs) { recs = {}; attrRecords.set(el, recs); }
    recs[attr] = { orig: orig, applied: res.out, lang: currentLang, key: res.key };
    if (res.pendingMT) enqueue(currentLang, res.pendingMT, { el: el, attr: attr, orig: orig });
  }

  function applyElementAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      if (el.hasAttribute(ATTRS[i])) applyAttr(el, ATTRS[i]);
    }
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
          if (t === 'SCRIPT' || t === 'STYLE' || t === 'NOSCRIPT') return 2; // REJECT
        }
        return 1; // ACCEPT (incluye <option>, <optgroup>, etc.)
      }
    });
    var n;
    while ((n = tw.nextNode())) {
      if (n.nodeType === 3) applyText(n);
      else applyElementAttrs(n);
    }
  }

  /* ================================================================== *
   *  MUTATION OBSERVER (childList + characterData + atributos)
   * ================================================================== */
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
        var it = batch[i];
        if (!it.node || (it.node.isConnected === false)) continue;
        if (it.attr) applyAttr(it.node, it.attr);
        else walk(it.node);
      }
    } catch (e) { /* nunca romper el juego */ }
    if (observer) observer.takeRecords(); // descarta nuestras propias mutaciones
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

  /* ================================================================== *
   *  SELECTOR DE IDIOMA (píldora cartoon, solo en el menú principal)
   * ================================================================== */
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
    var alive = [], found = false;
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
    var want = inMainMenu() ? 'flex' : 'none';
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
      'padding:4px 8px',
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

  /* ================================================================== *
   *  API
   * ================================================================== */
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
    mtFailed = Object.create(null);
    try { window.localStorage.setItem(STORAGE_KEY, lang); } catch (e) { /* ignore */ }
    try { document.documentElement.setAttribute('lang', lang); } catch (e) { /* ignore */ }
    refreshPillState();
    refresh();
    if (changed) {
      try { window.dispatchEvent(new CustomEvent('futball:langchange', { detail: { lang: lang } })); } catch (e) { /* ignore */ }
    }
    return currentLang;
  }

  // t('Texto en español') -> traducción al idioma actual (útil desde el código del juego)
  function t(esText, lang) {
    lang = lang || currentLang;
    if (lang === 'es') return esText;
    var res = resolve(String(esText), lang);
    return res ? res.out : esText;
  }

  function sanitize(list) {
    var valid = [];
    if (!Array.isArray(list)) return valid;
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (Array.isArray(e) && e.length >= 3) valid.push([String(e[0]), String(e[1]), String(e[2])]);
    }
    return valid;
  }

  function addEntries(list) {
    var v = sanitize(list);
    if (!v.length) return;
    indexEntries(v);
    clearCaches();
    refresh();
  }

  function addPhrases(list) {
    var v = sanitize(list);
    if (!v.length) return;
    extraPhrases = v.concat(extraPhrases); // las del usuario tienen prioridad
    clearCaches();
    refresh();
  }

  function addSkipSelector(sel) {
    if (!sel || hardCommon.indexOf(sel) !== -1) return;
    hardCommon.push(sel);
    rebuildSelectors();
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
    addPhrases: addPhrases,
    addSkipSelector: addSkipSelector,
    addMenuSelector: addMenuSelector,
    refresh: refresh,
    autoTranslate: function (on) {
      autoMT = !!on && typeof fetch === 'function';
      if (autoMT) refresh();
      return autoMT;
    },
    clearAutoCache: function () {
      mtCache = { en: {}, pt: {} };
      mtFailed = Object.create(null);
      try {
        window.localStorage.removeItem(MT_CACHE_PREFIX + 'en');
        window.localStorage.removeItem(MT_CACHE_PREFIX + 'pt');
      } catch (err) { /* ignore */ }
    }
  };

  /* ================================================================== *
   *  ARRANQUE
   * ================================================================== */
  function init() {
    try { document.documentElement.setAttribute('lang', currentLang); } catch (e) { /* ignore */ }
    injectPill();
    refresh();
    startObserver();
    setInterval(updatePillVisibility, 500);
    window.addEventListener('resize', updatePillVisibility);
    window.addEventListener('pagehide', mtSaveNow);
    window.addEventListener('beforeunload', mtSaveNow);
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
