'use strict';

/**
 * ÚNICO ficheiro que conhece a estrutura dos jogadores do BLOXFIRE.
 * Se o teu jogo guardar diamantes/skins de outra forma (ex.: mapa em vez de lista,
 * subcoleção de inventário), só precisas de alterar as funções deste ficheiro.
 *
 * Estrutura assumida por omissão (configurável por variáveis de ambiente):
 *   players/{playerId} -> { name: string, diamonds: number, skins: string[] }
 */

const { db } = require('./firebase');
const { game: cfg, limits } = require('./config');
const { HttpError } = require('./utils');

const players = () => db.collection(cfg.playersCollection);

// "Transação" falsa para leituras fora de transações.
const direct = { get: (refOrQuery) => refOrQuery.get() };

async function findPlayer(t, id) {
  if (cfg.idMode === 'docId') {
    const ref = players().doc(id);
    const snap = await t.get(ref);
    return snap.exists ? { ref, id, data: snap.data() } : null;
  }
  let value = id;
  if (cfg.idType === 'number') {
    value = Number(id);
    if (!Number.isSafeInteger(value)) return null;
  }
  const qs = await t.get(players().where(cfg.idField, '==', value).limit(2));
  if (qs.empty) return null;
  if (qs.size > 1) {
    throw new HttpError(409, 'Existe mais de um jogador com este ID. Operação bloqueada.', 'DUPLICATE_PLAYER_ID');
  }
  return { ref: qs.docs[0].ref, id, data: qs.docs[0].data() };
}

const findPlayerDirect = (id) => findPlayer(direct, id);

function readDiamonds(data) {
  const v = data[cfg.fields.diamonds];
  if (v === undefined || v === null) return 0;
  if (!Number.isSafeInteger(v) || v < 0) {
    throw new HttpError(422, `O campo "${cfg.fields.diamonds}" deste jogador não é um inteiro válido.`, 'BAD_PLAYER_DATA');
  }
  return v;
}

function readSkins(data) {
  const v = data[cfg.fields.skins];
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) {
    throw new HttpError(422, `O campo "${cfg.fields.skins}" deste jogador não é uma lista.`, 'BAD_PLAYER_DATA');
  }
  return v.filter((s) => typeof s === 'string');
}

const hasSkin = (data, skinId) => readSkins(data).includes(skinId);

const diamondsUpdate = (newBalance) => ({ [cfg.fields.diamonds]: newBalance });

function skinUpdate(data, skinId) {
  const skins = readSkins(data);
  if (skins.length >= limits.maxSkinsPerPlayer) {
    throw new HttpError(422, 'Inventário de skins cheio.', 'INVENTORY_FULL');
  }
  return { [cfg.fields.skins]: [...skins, skinId] };
}

function playerName(data) {
  const n = data[cfg.fields.name];
  return typeof n === 'string' ? n : null;
}

function toPublic(p) {
  let diamonds = null;
  let skins = [];
  try { diamonds = readDiamonds(p.data); } catch (_) { /* mostra null */ }
  try { skins = readSkins(p.data); } catch (_) { /* mostra vazio */ }
  return { id: p.id, name: playerName(p.data), diamonds, skins };
}

module.exports = {
  findPlayer, findPlayerDirect, readDiamonds, readSkins, hasSkin,
  diamondsUpdate, skinUpdate, toPublic, playerName
};
