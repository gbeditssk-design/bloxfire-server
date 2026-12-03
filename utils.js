'use strict';

const { db, Timestamp } = require('./firebase');
const { collections } = require('./config');

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || 'ERROR';
  }
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const PLAYER_ID_RE = /^[A-Za-z0-9_-]{3,40}$/;
const SKIN_ID_RE = /^[A-Za-z0-9_-]{2,40}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const UID_RE = /^[A-Za-z0-9]{6,128}$/;

function parsePlayerId(v) {
  if (typeof v !== 'string' || !PLAYER_ID_RE.test(v.trim())) {
    throw new HttpError(400, 'ID de jogador inválido (3 a 40 letras, números, _ ou -).', 'INVALID_PLAYER_ID');
  }
  return v.trim();
}

function parseSkinId(v) {
  if (typeof v !== 'string' || !SKIN_ID_RE.test(v.trim())) {
    throw new HttpError(400, 'ID de skin inválido.', 'INVALID_SKIN_ID');
  }
  return v.trim();
}

function parseAmount(v, max) {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 1 || v > max) {
    throw new HttpError(400, `Quantidade inválida (inteiro entre 1 e ${max}).`, 'INVALID_AMOUNT');
  }
  return v;
}

function parseRequestId(v) {
  if (typeof v !== 'string' || !UUID_RE.test(v)) {
    throw new HttpError(400, 'Identificador de operação inválido.', 'INVALID_REQUEST_ID');
  }
  return v.toLowerCase();
}

function cleanText(v, max) {
  if (v == null) return '';
  if (typeof v !== 'string') throw new HttpError(400, 'Texto inválido.', 'INVALID_TEXT');
  return v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

const iso = (ts) => (ts && typeof ts.toDate === 'function' ? ts.toDate().toISOString() : null);

function serializeTx(id, d) {
  return {
    id,
    type: d.type,
    status: d.status,
    adminUid: d.adminUid,
    adminEmail: d.adminEmail,
    playerId: d.playerId,
    playerName: d.playerName ?? null,
    amount: d.amount ?? null,
    skinId: d.skinId ?? null,
    skinName: d.skinName ?? null,
    balanceBefore: d.balanceBefore ?? null,
    balanceAfter: d.balanceAfter ?? null,
    reason: d.reason || '',
    createdAt: iso(d.createdAt)
  };
}

async function writeAudit(req, action, details) {
  try {
    await db.collection(collections.audit).add({
      action,
      adminUid: req.admin.uid,
      adminEmail: req.admin.email,
      details: details || {},
      ip: req.ip || null,
      createdAt: Timestamp.now()
    });
  } catch (e) {
    console.error('Falha ao gravar auditoria:', e.message);
  }
}

module.exports = {
  HttpError, asyncHandler, parsePlayerId, parseSkinId, parseAmount, parseRequestId,
  cleanText, iso, serializeTx, writeAudit, EMAIL_RE, UID_RE, SKIN_ID_RE
};
