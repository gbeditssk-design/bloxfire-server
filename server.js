/* BLOXFIRE SERVER — jogo (public/) + salas multiplayer + contas. Node >= 18, SEM dependências (WebSocket próprio).
   Uso: node server.js   (porta = process.env.PORT || 8080)                                      */
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 8080;
const MAX_ROOM = 24, MAX_MSG = 600 * 1024;
const MAPS = [{ id: 'bermuda', name: 'Bermuda · Neo Paradise' }];
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'contas.json');

/* ---------- contas (acct_save / acct_load) ---------- */
let accts = {};
try { accts = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch (e) {}
let dirty = false;
setInterval(() => { if (!dirty) return; dirty = false; try { fs.writeFileSync(DATA_FILE, JSON.stringify(accts)); } catch (e) {} }, 15000);

/* ---------- HTTP: jogo (pasta public/) + saúde ---------- */
const zlib = require('zlib'), https = require('https');
const PUB = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.map': 'application/json', '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.webmanifest': 'application/manifest+json'
};
const GZ = /^\.(html|htm|js|mjs|css|json|svg|txt|map|wasm|webmanifest)$/;
const gz = new Map();                                   // ficheiro -> {m, buf} (comprime uma vez)
function gzipped(file, st) {
  let c = gz.get(file);
  if (!c || c.m !== st.mtimeMs) { c = { m: st.mtimeMs, buf: zlib.gzipSync(fs.readFileSync(file), { level: 6 }) }; gz.set(file, c); }
  return c.buf;
}
/* Linux distingue maiúsculas/minúsculas (Index.html ≠ index.html): se o caminho exato não existir, procura sem diferenciar. */
function resolveCI(rel) {
  let cur = PUB;
  for (const seg of rel.split('/').filter(Boolean)) {
    let next = path.join(cur, seg);
    if (!fs.existsSync(next)) {
      let hit; try { hit = fs.readdirSync(cur).find(n => n.toLowerCase() === seg.toLowerCase()); } catch (e) {}
      if (!hit) return null; next = path.join(cur, hit);
    }
    cur = next;
  }
  return cur;
}
function serveStatic(req, res, urlPath) {
  let rel; try { rel = decodeURIComponent(urlPath); } catch (e) { return false; }
  if (rel.includes('\0') || rel.includes('\\') || /(^|\/)\.\.?(\/|$)/.test(rel) || /\/\.[^/]/.test(rel)) return false;   // sem '..', '\' nem ficheiros ocultos
  let file = resolveCI(rel);
  if (!file) return false;
  let st; try { st = fs.statSync(file); } catch (e) { return false; }
  if (st.isDirectory()) { file = resolveCI(rel.replace(/\/?$/, '/') + 'index.html'); if (!file) return false; try { st = fs.statSync(file); } catch (e) { return false; } }
  if (!st.isFile() || (file !== PUB && !file.startsWith(PUB + path.sep))) return false;
  const ext = path.extname(file).toLowerCase();
  const h = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff',
              'Cache-Control': /^\.(html|htm|js|mjs|css|json)$/.test(ext) ? 'no-cache' : 'public, max-age=86400' };
  if (GZ.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    const b = gzipped(file, st); h['Content-Encoding'] = 'gzip'; h['Vary'] = 'Accept-Encoding'; h['Content-Length'] = b.length;
    res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : b); return true;
  }
  h['Content-Length'] = st.size; res.writeHead(200, h);
  if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  return true;
}
const jsonRes = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
const statusText = res => { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' }); res.end('BLOXFIRE server online · salas: ' + rooms.size + ' · jogadores: ' + players.size); };

/* Login Google no próprio domínio (Android): reencaminha /__/auth/* para o Firebase. Só módulos nativos. */
const FB_HOST = 'bloxfiree-a35aa.firebaseapp.com';
function proxyAuth(req, res) {
  const p = https.request({ hostname: FB_HOST, path: req.url, method: req.method, headers: Object.assign({}, req.headers, { host: FB_HOST }) },
    r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  p.on('error', () => { try { jsonRes(res, 502, { ok: false }); } catch (e) {} });
  req.pipe(p);
}
/* Firebase Admin (/api/sync) é OPCIONAL: só liga se existir FIREBASE_SERVICE_ACCOUNT e os módulos estiverem instalados. */
let bf = null;
try {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const admin = require('firebase-admin');
    admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
    bf = require('./bloxfire-firebase')({ admin });
  }
} catch (e) { console.warn('Firebase Admin desativado:', e.message); }

const server = http.createServer(async (req, res) => {
  try {
    const u = (req.url || '/').split('?')[0];
    if (u.startsWith('/__/auth/') || u === '/__/firebase/init.json') return proxyAuth(req, res);
    if (u.startsWith('/api/')) {
      if (bf && await bf(req, res)) return;
      return jsonRes(res, bf ? 404 : 503, { ok: false, error: bf ? 'not-found' : 'firebase-not-configured' });
    }
    /* estado em texto: /health, /status e o "acordar" que o jogo faz com fetch a / (não navegação) */
    if (u === '/health' || u === '/status' || ((u === '/' || u === '/index.html') && req.headers['sec-fetch-dest'] === 'empty')) return statusText(res);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
    if (serveStatic(req, res, u)) return;
    const msg = (u === '/' && !resolveCI('/index.html')) ? 'public/index.html não encontrado no servidor (verifique a pasta public/ no repositório).' : 'Não encontrado';
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(msg);
  } catch (e) { console.error('[http]', e); try { res.writeHead(500); res.end('erro'); } catch (_) {} }
});

/* ---------- WebSocket mínimo (RFC 6455) ---------- */
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') return socket.destroy();
  const acc = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acc + '\r\n\r\n');
  socket.setNoDelay(true);
  const c = { socket, buf: Buffer.alloc(0), alive: true, p: null, frag: null };
  socket.on('data', d => {
    c.buf = Buffer.concat([c.buf, d]);
    if (c.buf.length > MAX_MSG * 2) return socket.destroy();
    let f; while ((f = parseFrame(c))) handleFrame(c, f);
  });
  socket.on('close', () => onClose(c));
  socket.on('error', () => socket.destroy());
});
function parseFrame(c) {
  const b = c.buf; if (b.length < 2) return null;
  const fin = !!(b[0] & 0x80), op = b[0] & 0x0f, masked = !!(b[1] & 0x80); let len = b[1] & 0x7f, off = 2;
  if (len === 126) { if (b.length < 4) return null; len = b.readUInt16BE(2); off = 4; }
  else if (len === 127) { if (b.length < 10) return null; len = Number(b.readBigUInt64BE(2)); off = 10; }
  if (len > MAX_MSG) { c.socket.destroy(); return null; }
  const mlen = masked ? 4 : 0; if (b.length < off + mlen + len) return null;
  let payload = b.slice(off + mlen, off + mlen + len);
  if (masked) { const m = b.slice(off, off + 4); payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3]; }
  c.buf = b.slice(off + mlen + len);
  return { fin, op, payload };
}
function handleFrame(c, f) {
  if (f.op === 0x8) { try { c.socket.end(frame(0x8, Buffer.alloc(0))); } catch (e) {} return; }
  if (f.op === 0x9) return send0(c, frame(0xA, f.payload));
  if (f.op === 0xA) { c.alive = true; return; }
  if (f.op === 0x1 || f.op === 0x0) {
    if (f.op === 0x1) c.frag = [];
    if (!c.frag) return;
    c.frag.push(f.payload);
    if (f.fin) { const t = Buffer.concat(c.frag).toString('utf8'); c.frag = null; let m; try { m = JSON.parse(t); } catch (e) { return; } if (m && typeof m === 'object') onMsg(c, m); }
  }
}
function frame(op, payload) {
  const len = payload.length; let h;
  if (len < 126) h = Buffer.from([0x80 | op, len]);
  else if (len < 65536) { h = Buffer.alloc(4); h[0] = 0x80 | op; h[1] = 126; h.writeUInt16BE(len, 2); }
  else { h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([h, payload]);
}
function send0(c, buf) { try { if (!c.socket.destroyed) c.socket.write(buf); } catch (e) {} }
const tx = (c, o) => send0(c, frame(0x1, Buffer.from(JSON.stringify(o))));
setInterval(() => { players.forEach(p => { if (p.c) { if (!p.c.alive) return p.c.socket.destroy(); p.c.alive = false; send0(p.c, frame(0x9, Buffer.alloc(0))); } }); }, 30000);

/* ---------- jogadores e salas ---------- */
const players = new Map();   // pid -> {pid, token, name, lvl, c, room, last}
const rooms = new Map();     // id -> room
const rid = n => crypto.randomBytes(n).toString('hex');
const cleanName = s => String(s || 'Jogador').replace(/[<>]/g, '').trim().slice(0, 16) || 'Jogador';
const num = (v, d = 0) => (typeof v === 'number' && isFinite(v)) ? v : d;
function roomId() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; for (;;) { let s = ''; for (let i = 0; i < 6; i++) s += A[crypto.randomInt(A.length)]; if (!rooms.has(s)) return s; } }
function pubRoom(r) {
  return {
    id: r.id, max: r.max, leader: r.leader, hasPassword: !!r.password, mapName: r.mapName, modeName: 'BATTLE ROYALE', status: r.status,
    members: r.members.map(pid => { const p = players.get(pid); return { pid, name: p ? p.name : '?', lvl: p ? p.lvl : 1, leader: pid === r.leader, online: !!(p && p.c) }; })
  };
}
const sendP = (pid, o) => { const p = players.get(pid); if (p && p.c) tx(p.c, o); };
const bcast = (r, o, except) => r.members.forEach(pid => { if (pid !== except) sendP(pid, o); });
const pushRoom = r => bcast(r, { t: 'room', room: pubRoom(r) });

function leaveRoom(p, kicked) {
  const r = p.room && rooms.get(p.room); p.room = null; if (!r) return;
  r.members = r.members.filter(x => x !== p.pid); r.alive && r.alive.delete(p.pid);
  if (r.status === 'playing' && !p.goneSent) bcast(r, { t: 'gone', pid: p.pid });
  p.goneSent = false;
  if (!r.members.length) { rooms.delete(r.id); return; }
  if (r.leader === p.pid) r.leader = r.members.find(x => { const q = players.get(x); return q && q.c; }) || r.members[0];
  pushRoom(r);
}
function onClose(c) {
  const p = c.p; if (!p || p.c !== c) return; p.c = null; p.last = Date.now();
  const r = p.room && rooms.get(p.room);
  if (r && r.status === 'playing') { p.goneSent = true; bcast(r, { t: 'gone', pid: p.pid }); } else if (r) pushRoom(r);
  /* mantém a vaga 60 s para reconectar na sala de espera; em partida sai já */
  setTimeout(() => { if (!p.c && players.get(p.pid) === p) { leaveRoom(p); players.delete(p.pid); } }, r && r.status === 'playing' ? 1000 : 60000);
}

/* ---------- mensagens ---------- */
function onMsg(c, m) {
  if (m.t === 'hello') {
    let p = m.pid && players.get(m.pid), resumed = false;
    if (p && p.token === m.token) { resumed = true; if (p.c && p.c !== c) try { p.c.socket.destroy(); } catch (e) {} }
    else { p = { pid: rid(6), token: rid(12), room: null }; players.set(p.pid, p); }
    p.c = c; c.p = p; p.goneSent = false; p.name = cleanName(m.name); p.lvl = Math.max(1, Math.min(999, num(m.lvl, 1) | 0));
    tx(c, { t: 'welcome', pid: p.pid, token: p.token, maxRoom: MAX_ROOM, maps: MAPS });
    const r = p.room && rooms.get(p.room);
    if (r) pushRoom(r);
    else if (m.pid && !resumed) tx(c, { t: 'left' });   /* sessão antiga expirou: o cliente limpa a sala local */
    return;
  }
  const p = c.p; if (!p) return;
  const r = p.room && rooms.get(p.room);
  switch (m.t) {
    case 'ping': return tx(c, { t: 'pong' });
    case 'name': p.name = cleanName(m.name); p.lvl = Math.max(1, Math.min(999, num(m.lvl, 1) | 0)); if (r) pushRoom(r); return;
    case 'list': return tx(c, { t: 'rooms', rooms: [...rooms.values()].filter(x => !x.password && x.status === 'waiting' && x.members.length < x.max).slice(0, 50).map(x => ({ id: x.id, mapName: x.mapName, leader: (players.get(x.leader) || {}).name || '?', count: x.members.length, max: x.max })) });
    case 'create': {
      if (r) return tx(c, { t: 'error', msg: 'Você já está em uma sala.' });
      const map = MAPS.find(x => x.id === m.map) || MAPS[0];
      const pw = m.password ? String(m.password).slice(0, 16) : null;
      if (pw && pw.length < 4) return tx(c, { t: 'error', msg: 'A senha deve ter de 4 a 16 caracteres.' });
      const room = { id: roomId(), max: Math.max(2, Math.min(MAX_ROOM, num(m.max, 12) | 0)), password: pw, map: map.id, mapName: map.name, leader: p.pid, members: [p.pid], status: 'waiting', alive: null, seed: 0 };
      rooms.set(room.id, room); p.room = room.id; return pushRoom(room);
    }
    case 'join': {
      if (r) return tx(c, { t: 'error', msg: 'Você já está em uma sala.' });
      const room = rooms.get(String(m.id || '').toUpperCase());
      if (!room) return tx(c, { t: 'error', msg: 'Sala não encontrada.' });
      if (room.password && room.password !== String(m.password || '')) return tx(c, { t: 'error', msg: 'Senha incorreta.' });
      if (room.status !== 'waiting') return tx(c, { t: 'error', msg: 'A partida já começou.' });
      if (room.members.length >= room.max) return tx(c, { t: 'error', msg: 'Sala cheia.' });
      room.members.push(p.pid); p.room = room.id; return pushRoom(room);
    }
    case 'leave': leaveRoom(p); return tx(c, { t: 'left' });
    case 'kick': {
      if (!r || r.leader !== p.pid || m.pid === p.pid || !r.members.includes(m.pid)) return;
      const q = players.get(m.pid); if (q) { sendP(m.pid, { t: 'kicked' }); leaveRoom(q); } return;
    }
    case 'start': {
      if (!r || r.leader !== p.pid) return tx(c, { t: 'error', msg: 'Só o líder pode começar.' });
      if (r.status !== 'waiting') return;
      r.status = 'playing'; r.seed = crypto.randomInt(1, 2147483647); r.alive = new Set(r.members); r.finished = new Set();
      const roster = r.members.map(pid => ({ pid, name: (players.get(pid) || {}).name || '?' }));
      bcast(r, { t: 'started', id: r.id, roster, max: r.max, seed: r.seed }); pushRoom(r); return;
    }
    case 'pos':
      if (r && r.status === 'playing') bcast(r, { t: 'pos', pid: p.pid, x: num(m.x), z: num(m.z), ry: num(m.ry), hp: Math.max(0, Math.min(100, num(m.hp, 100))) }, p.pid);
      return;
    case 'hit': {
      if (!r || r.status !== 'playing' || !r.members.includes(m.to) || m.to === p.pid) return;
      const d = Math.max(0, Math.min(150, num(m.d))); if (d > 0) sendP(m.to, { t: 'hit', from: p.pid, d }); return;
    }
    case 'dead':
      if (r && r.status === 'playing') bcast(r, { t: 'dead', pid: p.pid, by: (typeof m.by === 'string' && r.members.includes(m.by)) ? m.by : null }, p.pid);
      return;
    case 'finish': {
      if (!r || r.status !== 'playing') return;
      r.finished.add(p.pid);
      const online = r.members.filter(x => (players.get(x) || {}).c);
      if (online.every(x => r.finished.has(x))) { r.status = 'waiting'; r.alive = null; r.finished = null; pushRoom(r); }
      return;
    }
    case 'acct_save': {
      const code = String(m.code || '').toUpperCase();
      if (!/^[A-Z0-9]{12}$/.test(code) || !m.data || typeof m.data !== 'object') return;
      const old = accts[code];
      if (old && num(old._t) > num(m.data._t)) return tx(c, { t: 'acct_saved', stale: true });
      accts[code] = m.data; dirty = true; return tx(c, { t: 'acct_saved' });
    }
    case 'acct_load': {
      const code = String(m.code || '').toUpperCase();
      return tx(c, { t: 'acct_data', data: /^[A-Z0-9]{12}$/.test(code) ? (accts[code] || null) : null });
    }
  }
}
server.listen(PORT, () => {
  console.log('BLOXFIRE server na porta ' + PORT);
  const idx = resolveCI('/index.html');
  if (!idx) console.warn('AVISO: ' + path.join(PUB, 'index.html') + ' não existe — / vai dar 404.');
  else { console.log('Jogo em ' + idx); fs.stat(idx, (e, st) => { if (!e) zlib.gzip(fs.readFileSync(idx), { level: 6 }, (er, b) => { if (!er) gz.set(idx, { m: st.mtimeMs, buf: b }); }); }); }   // pré-comprime sem bloquear
});
