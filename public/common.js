const $ = id => document.getElementById(id);
function el(tag, text, cls) { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
function connect() {
  const socket = location.hostname.endsWith('.vercel.app') ? io({ path: '/api/socket-io/socket.io', transports: ['websocket', 'polling'], tryAllTransports: true }) : io();
  socket.on('connect_error', e => { $('m').textContent = 'Cannot connect (' + e.message + '). Trying again…'; });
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
const MODES = { trivia: 'Trivia', hangman: 'Hangman', draw: 'Draw & Guess' };
const COLORS = ['#111111', '#e63946', '#1d6fd1', '#2a9d4b', '#ffffff'];
function paint([x0, y0, x1, y1, c]) {
  const g = $('pad').getContext('2d');
  g.strokeStyle = COLORS[c] || COLORS[0]; g.lineWidth = c === 4 ? 40 : 7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0 * 800, y0 * 600); g.lineTo(x1 * 800, y1 * 600); g.stroke();
}
function wire(socket) {
  socket.on('stroke', paint);
  socket.on('canvas', all => { $('pad').getContext('2d').clearRect(0, 0, 800, 600); all.forEach(paint); });
}
function modePicker(socket, mode) {
  const d = el('div');
  for (const k in MODES) { const b = el('button', MODES[k], k === mode ? 'go picked' : 'go dim'); b.onclick = () => socket.emit('mode', k); d.append(b, ' '); }
  return d;
}
const spaced = w => [...w].map(c => c === ' ' ? '\u2003' : c).join(' ');
