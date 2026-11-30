'use strict';
/**
 * BLOXFIRE — módulo de servidor para Firebase (Node, firebase-admin).
 *
 * Uso no seu servidor do Render (antes do resto dos seus handlers HTTP):
 *
 *   const admin = require('firebase-admin');
 *   admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
 *   const bf = require('./bloxfire-firebase')({ admin });
 *   http.createServer(async (req, res) => {
 *     if (await bf(req, res)) return;      // tratou /api/* ou /__/auth/*
 *     ...seu código atual...
 *   });
 *
 * Variáveis de ambiente: FIREBASE_SERVICE_ACCOUNT (JSON da conta de serviço — NUNCA no código).
 * Opcionais: MIGRATION_CAP_COINS (100000), MIGRATION_CAP_DIA (2000).
 */
const https = require('https');
const PROJECT_ID = 'bloxfiree-a35aa';
const MAX_BODY = 900 * 1024;

// ---- limites provisórios (até as compras/recompensas passarem a ser validadas uma a uma) ----
const CAP   = { coins: 10000000, dia: 100000 };               // teto absoluto
const BURST = { coins: 50000, dia: 500 };                     // ganho permitido por sincronização
const RATE  = { coins: 2000, dia: 5 };                        // + ganho permitido por minuto decorrido
const MIG   = { coins: +process.env.MIGRATION_CAP_COINS || 100000, dia: +process.env.MIGRATION_CAP_DIA || 2000 };
const MAX_LVL_GAIN = 5;
const KEYS = ['lvl','xp','name','acc','glow','m','cl','model','coat','inv','eq','wp','ry','st','tp','skip','bp','bpWall','tank','pet','modo','cfg','mus','sfx','vol'];
const BAD = new Set(['__proto__', 'constructor', 'prototype']);

const toInt = v => { v = Math.floor(Number(v)); return Number.isFinite(v) && v > 0 ? v : 0; };

function safeClone(v, depth = 0) {
  if (depth > 8) return undefined;
  if (v === null) return null;
  const t = typeof v;
  if (t === 'number') return Number.isFinite(v) ? v : 0;
  if (t === 'boolean') return v;
  if (t === 'string') return v.slice(0, 2000);
  if (Array.isArray(v)) return v.slice(0, 2000).map(x => safeClone(x, depth + 1)).filter(x => x !== undefined);
  if (t === 'object') {
    const o = {}; let n = 0;
    for (const k of Object.keys(v)) {
      if (BAD.has(k) || ++n > 500) continue;
      const c = safeClone(v[k], depth + 1);
      if (c !== undefined) o[k] = c;
    }
    return o;
  }
  return undefined;
}

function sanitizeState(s) {
  const out = {};
  if (!s || typeof s !== 'object') return out;
  for (const k of KEYS) if (s[k] !== undefined) { const c = safeClone(s[k]); if (c !== undefined) out[k] = c; }
  out.coins = toInt(s.coins); out.dia = toInt(s.dia);
  return out;
}

function nextBalance(cur, old, want, lastT, now) {
  old = toInt(old); want = toInt(want);
  if (want <= old) return want;                               // gastar é sempre aceite
  const minutes = Math.min(Math.max(0, (now - (lastT || now)) / 60000), 1440);
  const allowed = Math.floor(BURST[cur] + RATE[cur] * minutes);
  return Math.min(CAP[cur], old + Math.min(want - old, allowed));
}

const arr = v => Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
function mergeState(prev, inc) {
  const out = Object.assign({}, prev, inc);
  // itens nunca se perdem (união)
  const inv = {};
  for (const k of new Set([...Object.keys(prev.inv || {}), ...Object.keys(inc.inv || {})]))
    inv[k] = [...new Set([...arr(prev.inv && prev.inv[k]), ...arr(inc.inv && inc.inv[k])])];
  out.inv = inv;
  out.wp = Object.assign({}, prev.wp, inc.wp);
  out.wp.own = Object.assign({}, prev.wp && prev.wp.own, inc.wp && inc.wp.own);
  out.ry = Object.assign({}, prev.ry, inc.ry);
  if (prev.ry && prev.ry.freeGiven) {                          // giro grátis único
    out.ry.freeGiven = 1;
    out.ry.free = Math.min(toInt(inc.ry && inc.ry.free), toInt(prev.ry.free));
  }
  return out;
}

/** Função pura: decide o novo documento. `existing` é o doc atual (ou null). */
function reconcile(existing, body, ctx) {
  const now = ctx.now, inc = sanitizeState(body && body.state);
  let prev = {};
  if (existing) { try { prev = JSON.parse(existing.stateJson || '{}'); } catch (e) {} }
  const wallet = { t: now };
  let lvl;
  if (!existing) {                                             // 1.ª vez: migra o progresso local (com teto)
    wallet.coins = Math.min(inc.coins, MIG.coins);
    wallet.dia = Math.min(inc.dia, MIG.dia);
    lvl = Math.min(toInt(inc.lvl) || 1, 100);
  } else {
    const w = existing.wallet || {};
    wallet.coins = nextBalance('coins', w.coins, inc.coins, w.t, now);
    wallet.dia = nextBalance('dia', w.dia, inc.dia, w.t, now);
    const old = toInt(existing.lvl) || 1;
    lvl = Math.max(old, Math.min(toInt(inc.lvl) || old, old + MAX_LVL_GAIN));
  }
  const merged = mergeState(prev, inc);
  delete merged.coins; delete merged.dia;
  merged.lvl = lvl;
  const name = String(merged.name || ctx.name || 'JOGADOR').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24) || 'JOGADOR';
  merged.name = name;
  let publicId = existing && existing.publicId;
  if (!publicId) publicId = /^\d{8}$/.test(body && body.publicId || '') ? body.publicId : String(10000000 + Math.floor(Math.random() * 89999999));
  const doc = {
    uid: ctx.uid, publicId, name, photo: ctx.picture || '', lvl, wallet,
    stateJson: JSON.stringify(merged),
    createdAt: existing ? existing.createdAt : now, updatedAt: now,
    rev: (existing ? toInt(existing.rev) : 0) + 1,
    migrated: existing ? !!existing.migrated : true,
  };
  return { doc, created: !existing };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', c => { n += c.length; if (n > MAX_BODY) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };

// Proxy do handler de login do Firebase (opcional: permite authDomain = o seu domínio, melhor no Android).
function proxyAuth(req, res) {
  const host = `${PROJECT_ID}.firebaseapp.com`;
  const p = https.request({ hostname: host, path: req.url, method: req.method, headers: Object.assign({}, req.headers, { host }) },
    r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  p.on('error', () => { try { send(res, 502, { ok: false }); } catch (e) {} });
  req.pipe(p);
}

module.exports = function create({ admin }) {
  const db = admin.firestore(), last = new Map();
  const handler = async function (req, res) {
    const path = (req.url || '').split('?')[0];
    if (path.startsWith('/__/auth/') || path === '/__/firebase/init.json') { proxyAuth(req, res); return true; }
    if (path === '/api/health') { send(res, 200, { ok: true }); return true; }
    if (path !== '/api/sync') return false;
    if (req.method !== 'POST') { send(res, 405, { ok: false }); return true; }
    try {
      const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
      if (!m) return send(res, 401, { ok: false, error: 'no-token' }), true;
      let tok; try { tok = await admin.auth().verifyIdToken(m[1]); } catch (e) { return send(res, 401, { ok: false, error: 'bad-token' }), true; }
      const now = Date.now();
      if (now - (last.get(tok.uid) || 0) < 800) return send(res, 429, { ok: false, error: 'slow-down' }), true;
      last.set(tok.uid, now);
      let body; try { body = JSON.parse(await readBody(req)); } catch (e) { return send(res, e.status || 400, { ok: false, error: 'bad-body' }), true; }
      const ref = db.collection('players').doc(tok.uid);
      const out = await db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        const r = reconcile(snap.exists ? snap.data() : null, body, { uid: tok.uid, now, picture: tok.picture, name: tok.name });
        tx.set(ref, r.doc);
        return r;
      });
      const d = out.doc;
      send(res, 200, { ok: true, created: out.created, publicId: d.publicId, lvl: d.lvl, wallet: { coins: d.wallet.coins, dia: d.wallet.dia }, rev: d.rev });
    } catch (e) { console.error('[bloxfire-firebase]', e); send(res, 500, { ok: false, error: 'server' }); }
    return true;
  };
  handler.reconcile = reconcile;
  return handler;
};
module.exports.reconcile = reconcile;
module.exports.proxyAuth = proxyAuth;
