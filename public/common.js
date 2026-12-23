const TEXT = {"en": {"room": "Room {0}", "scan": "Scan to join, or open {0}", "players": "{0} of 8 players: {1}", "start": "Start {0}", "startGame": "Start game", "need2": "This game needs 2 players.", "wins": "{0} wins!", "nopoints": "No points this time", "again": "Play again", "next": "Next", "reconnecting": "(reconnecting)", "turnOf": "{0} · turn {1} of {2}", "question": "Question {0} of {1}", "choosingWord": "{0} is choosing a word", "picking": "{0} is picking what to draw", "tries": "Tries left: {0} · Used: {1}", "yourTurn": "{0}, your turn", "answered": "{0} of {1} answered", "join": "Join the game", "code": "Room code", "name": "Your name", "joinBtn": "Join game", "send": "Send", "points": "{0}: {1} points", "in": "You're in", "startWhen": "Start when everyone has joined.", "waiting": "Waiting for the game to start.", "game": "Game: {0}", "finished": "You finished number {0}", "locked": "Answer locked in. Watch the TV.", "correct": "Correct! +{0}", "noRound": "No points this round", "secret": "Secret word", "letter": "A letter, or the whole word", "what": "What is it?", "guessing": "{0} is guessing", "got": "You got it!", "watch": "Watch the TV.", "thisTurn": "+{0} this turn", "black": "Black", "red": "Red", "blue": "Blue", "green": "Green", "eraser": "Eraser", "clear": "Clear all", "cannot": "Cannot connect ({0}). Trying again…", "pick": "Choose a trivia", "random": "Random", "trivia": "Trivia", "hangman": "Hangman", "draw": "Draw & Guess", "noRoom": "No game has that code. Check the TV and try again.", "needName": "Type your name to join.", "full": "This room is full.", "letters": "Use 2 to 20 letters.", "notIt": "Not it. Try again.", "timeUp": "Time is up.", "noWord": "No word was set.", "noGuessers": "No one left to guess.", "completed": "{0} completed the word!", "solved": "{0} solved it!", "tried": "{0} tried {1}", "guessed": "{0} guessed {1}", "outOfTries": "Out of tries. The word setter scores.", "everyone": "Everyone got it!"}, "pt": {"room": "Sala {0}", "scan": "Lê o código para entrar, ou abre {0}", "players": "{0} de 8 jogadores: {1}", "start": "Começar {0}", "startGame": "Começar jogo", "need2": "Este jogo precisa de 2 jogadores.", "wins": "{0} ganhou!", "nopoints": "Desta vez não houve pontos", "again": "Jogar outra vez", "next": "Seguinte", "reconnecting": "(a ligar de novo)", "turnOf": "{0} · vez {1} de {2}", "question": "Pergunta {0} de {1}", "choosingWord": "{0} está a escolher uma palavra", "picking": "{0} está a escolher o que desenhar", "tries": "Tentativas: {0} · Letras usadas: {1}", "yourTurn": "{0}, é a tua vez", "answered": "{0} de {1} responderam", "join": "Entrar no jogo", "code": "Código da sala", "name": "O teu nome", "joinBtn": "Entrar", "send": "Enviar", "points": "{0}: {1} pontos", "in": "Já entraste", "startWhen": "Começa quando todos tiverem entrado.", "waiting": "À espera que o jogo comece.", "game": "Jogo: {0}", "finished": "Ficaste em {0}.º lugar", "locked": "Resposta registada. Olha para a TV.", "correct": "Certo! +{0}", "noRound": "Sem pontos nesta ronda", "secret": "Palavra secreta", "letter": "Uma letra ou a palavra toda", "what": "O que é?", "guessing": "{0} está a adivinhar", "got": "Acertaste!", "watch": "Olha para a TV.", "thisTurn": "+{0} nesta vez", "black": "Preto", "red": "Vermelho", "blue": "Azul", "green": "Verde", "eraser": "Borracha", "clear": "Apagar tudo", "cannot": "Sem ligação ({0}). A tentar de novo…", "pick": "Escolhe um tema", "random": "Aleatório", "trivia": "Perguntas", "hangman": "Forca", "draw": "Desenha e Adivinha", "noRoom": "Não há nenhum jogo com esse código. Confirma na TV.", "needName": "Escreve o teu nome para entrar.", "full": "A sala está cheia.", "letters": "Usa entre 2 e 20 letras.", "notIt": "Não é. Tenta outra vez.", "timeUp": "Acabou o tempo.", "noWord": "Não foi escolhida nenhuma palavra.", "noGuessers": "Já não há ninguém para adivinhar.", "completed": "{0} completou a palavra!", "solved": "{0} acertou!", "tried": "{0} tentou {1}", "guessed": "{0} respondeu {1}", "outOfTries": "Sem tentativas. Ganha pontos quem escolheu a palavra.", "everyone": "Todos acertaram!"}};
let lang = navigator.language.startsWith('pt') ? 'pt' : 'en';
const tr = (k, ...v) => TEXT[lang][k].replace(/\{(\d)\}/g, (_, i) => v[i]);
const $ = id => document.getElementById(id);
function el(tag, text, cls) { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
function connect() {
  const socket = location.hostname.endsWith('.vercel.app') ? io({ path: '/api/socket-io/socket.io', transports: ['websocket', 'polling'], tryAllTransports: true }) : io();
  socket.on('connect_error', e => { $('m').textContent = tr('cannot', e.message); });
  return socket;
}
let ticker;
function countdown(node, ms) {
  clearInterval(ticker); const end = Date.now() + ms;
  const draw = () => node.textContent = Math.ceil(Math.max(0, end - Date.now()) / 1000) + ' s';
  draw(); ticker = setInterval(draw, 250);
}
function answers(q, mine, onPick) {
  const g = el('div', null, 'grid');
  q.a.forEach((text, i) => {
    const b = el('button', 'ABCD'[i] + '. ' + text, 'ans');
    if (q.c !== null && q.c !== i) b.classList.add('dim');
    if (mine === i) b.classList.add('picked');
    if (onPick) b.onclick = () => onPick(i); else b.tabIndex = -1;
    g.append(b);
  });
  return g;
}
const MODES = ['trivia', 'hangman', 'draw'];
const COLORS = ['#111111', '#e63946', '#1d6fd1', '#2a9d4b', '#ffffff', '#ffd60a', '#ff8c1a', '#8e44ad', '#ff6fb5', '#8b5a2b', '#8d99ae'];
function paint([x0, y0, x1, y1, c]) {
  const g = $('pad').getContext('2d');
  g.strokeStyle = COLORS[c] || COLORS[0]; g.lineWidth = c === 4 ? 40 : 7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0 * 800, y0 * 600); g.lineTo(x1 * 800, y1 * 600); g.stroke();
}
function wire(socket) {
  socket.on('stroke', paint);
  socket.on('canvas', all => { $('pad').getContext('2d').clearRect(0, 0, 800, 600); all.forEach(paint); });
}
function modePicker(socket, mode, lane, lanes) {
  const d = el('div');
  for (const k of MODES) { const b = el('button', tr(k), k === mode ? 'go picked' : 'go dim'); b.onclick = () => socket.emit('mode', k); d.append(b, ' '); }
  if (mode === 'trivia') {
    const p = el('p', tr('pick'), 'lanes');
    const row = el('div');
    for (const t of [{ id: 'random', title: tr('random') }, ...lanes]) { const b = el('button', t.title, t.id === lane ? 'go picked' : 'go dim'); b.onclick = () => socket.emit('lane', t.id); row.append(b); }
    p.append(row); d.append(p);
  }
  const langs = el('p');
  for (const [k, name] of [['en', 'English'], ['pt', 'Português']]) { const b = el('button', name, k === lang ? 'go picked' : 'go dim'); b.onclick = () => socket.emit('lang', k); langs.append(b, ' '); }
  d.append(langs);
  return d;
}
const spaced = w => [...w].map(c => c === ' ' ? '\u2003' : c).join(' ');
