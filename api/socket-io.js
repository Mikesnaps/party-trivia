const express = require('express'), http = require('http'), os = require('os');
const { Server } = require('socket.io'), QR = require('qrcode'), { randomUUID } = require('crypto');
const trivias = require('../trivias.json'), words = require('../words.json');
const app = express(), server = http.createServer(app), io = new Server(server, { maxHttpBufferSize: 2000 });
// Accept the Socket.IO path with or without the /api/socket-io prefix.
for (const event of ['request', 'upgrade']) server.prependListener(event, req => { req.url = req.url.replace(/^\/api\/socket-io(?=\/socket\.io)/, ''); });
const PORT = process.env.PORT || 3000, TIME = 20000, rooms = new Map();
app.use(express.static(require('path').join(__dirname, '..', 'public')));

const lan = Object.values(os.networkInterfaces()).flat().find(i => i && i.family === 'IPv4' && !i.internal);
const BASE = process.env.PUBLIC_URL || `http://${lan ? lan.address : 'localhost'}:${PORT}`;
const newCode = () => { let c; do c = Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ'[Math.random() * 23 | 0]).join(''); while (rooms.has(c)); return c; };

const list = r => [...r.players.values()];
const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[-\s]+/g, ' ').trim();
const actor = r => list(r)[r.i];               // sets the hangman word, or draws
const guessers = r => list(r).filter(p => p !== actor(r));
const hidden = r => [...r.word].map(c => c === ' ' || r.letters.includes(c) ? c : '_').join('');

// Answers and secret words leave the server only for the person who needs them, or at the reveal.
function view(r, p) {
  const show = r.phase === 'reveal', a = r.mode !== 'trivia' && actor(r), q = r.quiz && r.quiz.questions[r.lang][r.i];
  return {
    lang: r.lang,
    code: r.code, mode: r.mode, phase: r.phase, round: r.i + 1, lane: r.lane, title: r.quiz && r.quiz.title[r.lang], lanes: trivias.map(t => ({ id: t.id, title: t.title[r.lang] })), total: r.mode === 'trivia' ? (r.quiz ? r.quiz.questions[r.lang].length : 0) : r.players.size,
    left: Math.max(0, r.deadline - Date.now()),
    question: r.mode === 'trivia' && q && ['question', 'reveal'].includes(r.phase) ? { q: q.q, a: q.a, c: show ? q.c : null } : null,
    actor: a ? a.name : null,
    mask: r.word && r.mode === 'hangman' ? hidden(r) : r.word ? r.word.replace(/[^ ]/g, '_') : null,
    word: show || (p && p === a) ? r.word : null,
    letters: r.letters, wrong: r.wrong, turn: r.turn ? r.turn.name : null, note: r.note,
    players: list(r).map(x => ({ name: x.name, score: x.score, done: x.answer !== null || x.solved, online: !!x.socket })).sort((x, y) => y.score - x.score),
    me: p && { name: p.name, score: p.score, answer: p.answer, gained: p.gained, solved: p.solved, vip: p === list(r)[0], actor: p === a, myTurn: p === r.turn, options: p === a && r.phase === 'choose' ? r.options : null }
  };
}
function send(r) {
  r.touched = Date.now();
  if (r.tv) io.to(r.tv).emit('state', view(r));
  for (const p of r.players.values()) if (p.socket) io.to(p.socket).emit('state', view(r, p));
}
const everyone = r => [r.tv, ...list(r).map(p => p.socket)].filter(Boolean);
function phase(r, name, ms, onTimeout) {
  clearTimeout(r.timer); r.phase = name; r.deadline = Date.now() + ms;
  if (onTimeout) r.timer = setTimeout(onTimeout, ms);
  send(r);
}
function reveal(r, note) {
  if (['reveal', 'end', 'lobby'].includes(r.phase)) return;
  if (r.mode === 'trivia') for (const p of r.players.values()) if (p.answer === r.quiz.questions[r.lang][r.i].c) add(p, 500 + Math.round(500 * (r.deadline - p.at) / TIME));
  clearTimeout(r.timer); r.phase = 'reveal'; r.turn = null; r.note = note || ''; send(r);
}
const add = (p, n) => { p.score += n; p.gained += n; };
function nextRound(r) {
  r.i++; clearTimeout(r.timer);
  if (r.i === 0) r.quiz = trivias.find(t => t.id === r.lane) || trivias[Math.random() * trivias.length | 0];
  Object.assign(r, { word: '', letters: [], wrong: 0, turn: null, note: '', strokes: [] });
  for (const p of r.players.values()) Object.assign(p, { answer: null, gained: 0, solved: false });
  if (everyone(r).length) io.to(everyone(r)).emit('canvas', []);
  if (r.i >= (r.mode === 'trivia' ? (r.quiz ? r.quiz.questions[r.lang].length : 0) : r.players.size)) { r.phase = 'end'; return send(r); }
  if (r.mode === 'trivia') return phase(r, 'question', TIME, () => reveal(r));
  if (r.mode === 'hangman') return phase(r, 'setword', 60000, () => reveal(r, ['noWord']));
  r.options = [...words[r.lang]].sort(() => Math.random() - 0.5).slice(0, 3);
  phase(r, 'choose', 20000, () => startDrawing(r, 0));
}
function startDrawing(r, n) { r.word = r.options[n]; phase(r, 'drawing', 75000, () => reveal(r, ['timeUp'])); }
function passTurn(r) {
  const g = guessers(r).filter(p => p.socket), all = list(r);
  if (!g.length) return reveal(r, ['noGuessers']);
  const from = r.turn ? all.indexOf(r.turn) : r.i;
  r.turn = all.map((_, k) => all[(from + 1 + k) % all.length]).find(p => g.includes(p));
  phase(r, 'guessing', 30000, () => passTurn(r));
}
function hang(r, p, text) {
  const t = norm(text);
  if (!/^[A-Z ]+$/.test(t)) return;
  if (t.length === 1) {
    if (t === ' ' || r.letters.includes(t)) return;
    r.letters.push(t);
    const hits = [...r.word].filter(c => c === t).length;
    if (hits) add(p, 100 * hits); else r.wrong++;
    r.note = ['tried', p.name, t];
    if (!hidden(r).includes('_')) return reveal(r, ['completed', p.name]);
  } else if (t === r.word) { add(p, 500); return reveal(r, ['solved', p.name]); }
  else { r.wrong++; r.note = ['guessed', p.name, t]; }
  if (r.wrong >= 6) { add(actor(r), 500); return reveal(r, ['outOfTries']); }
  passTurn(r);
}
function advance(r) {
  if (r.phase === 'lobby' && r.players.size >= (r.mode === 'trivia' ? 1 : 2)) nextRound(r);
  else if (r.phase === 'reveal') nextRound(r);
  else if (r.phase === 'end') { r.phase = 'lobby'; r.i = -1; r.quiz = null; r.word = ''; for (const p of r.players.values()) Object.assign(p, { score: 0, answer: null, solved: false }); send(r); }
}

io.on('connection', s => {
  console.log('connected', s.conn.transport.name);
  let room, player;
  s.on('host', async (saved, cb) => {
    if (typeof cb !== 'function') return;
    let r = saved && rooms.get(saved.code);
    if (!r || r.key !== saved.key) { r = { code: newCode(), key: randomUUID(), players: new Map(), mode: 'trivia', lane: 'random', lang: 'en', phase: 'lobby', i: -1, deadline: 0, word: '', letters: [], wrong: 0, strokes: [], touched: Date.now() }; rooms.set(r.code, r); }
    room = r; r.tv = s.id;
    const url = `${process.env.VERCEL ? 'https://' + s.handshake.headers.host : BASE}/play.html?room=${r.code}`;
    cb({ code: r.code, key: r.key, url, qr: await QR.toDataURL(url, { width: 400, margin: 1 }) }); send(r); s.emit('canvas', r.strokes);
  });
  s.on('join', (d, cb) => {
    if (typeof cb !== 'function') return;
    const r = rooms.get(String(d?.code || '').toUpperCase());
    if (!r) return cb({ error: 'noRoom' });
    let p = r.players.get(d.token);
    if (!p) {
      const name = String(d.name || '').trim().slice(0, 14);
      if (!name) return cb({ error: 'needName' });
      if (r.players.size >= 8) return cb({ error: 'full' });
      p = { token: randomUUID(), name, score: 0, answer: null, gained: 0, solved: false }; r.players.set(p.token, p);
    }
    room = r; player = p; p.socket = s.id; cb({ token: p.token, code: r.code }); send(r); s.emit('canvas', r.strokes);
  });
  const host = () => room && (room.tv === s.id || (player && player === list(room)[0]));
  const acting = name => player && room.phase === name && player === actor(room);
  s.on('mode', m => { if (host() && room.phase === 'lobby' && ['trivia', 'hangman', 'draw'].includes(m)) { room.mode = m; send(room); } });
  s.on('lang', l => { if (host() && room.phase === 'lobby' && ['en', 'pt'].includes(l)) { room.lang = l; send(room); } });
  s.on('lane', id => { if (host() && room.phase === 'lobby' && (id === 'random' || trivias.some(t => t.id === id))) { room.lane = id; send(room); } });
  s.on('next', () => { if (host()) advance(room); });
  s.on('answer', n => {
    if (!player || room.phase !== 'question' || player.answer !== null || ![0, 1, 2, 3].includes(n) || Date.now() > room.deadline) return;
    player.answer = n; player.at = Date.now();
    if (list(room).every(p => p.answer !== null || !p.socket)) reveal(room); else send(room);
  });
  s.on('choose', n => { if (acting('choose') && [0, 1, 2].includes(n)) startDrawing(room, n); });
  s.on('stroke', k => {
    if (!acting('drawing') || room.strokes.length > 6000 || !Array.isArray(k) || k.length !== 5 || !k.every(Number.isFinite)) return;
    room.strokes.push(k); s.to(everyone(room)).emit('stroke', k);
  });
  s.on('clear', () => { if (acting('drawing')) { room.strokes = []; io.to(everyone(room)).emit('canvas', []); } });
  s.on('text', text => {
    if (!player || typeof text !== 'string') return;
    const r = room, t = norm(text.slice(0, 30));
    if (acting('setword')) {
      if (!/^[A-Z ]{2,20}$/.test(t)) return s.emit('oops', 'letters');
      r.word = t; passTurn(r);
    } else if (r.phase === 'guessing' && player === r.turn) hang(r, player, t);
    else if (r.phase === 'drawing' && player !== actor(r) && !player.solved) {
      if (t !== norm(r.word)) return s.emit('oops', 'notIt');
      const place = guessers(r).filter(p => p.solved).length;
      player.solved = true; add(player, [1000, 750, 500][place] || 300); add(actor(r), 200);
      if (guessers(r).every(p => p.solved || !p.socket)) reveal(r, ['everyone']); else send(r);
    }
  });
  s.on('disconnect', () => { if (player && player.socket === s.id) { player.socket = null; if (room.turn === player && room.phase === 'guessing') passTurn(room); else send(room); } });
});
setInterval(() => { for (const [c, r] of rooms) if (Date.now() - r.touched > 36e5) { clearTimeout(r.timer); rooms.delete(c); } }, 60000);
if (require.main === module) server.listen(PORT, () => console.log(`Open ${BASE}/tv.html on the TV computer`));
module.exports = server;
