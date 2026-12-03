'use strict';

const posInt = (v, d) => {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : d;
};

module.exports = {
  port: posInt(process.env.PORT, 3000),
  isProd: process.env.NODE_ENV === 'production',

  // ---- Ligação ao jogo: tudo o que depende da estrutura real do BLOXFIRE fica aqui ----
  game: {
    playersCollection: process.env.GAME_PLAYERS_COLLECTION || 'players',
    idMode: process.env.GAME_PLAYER_ID_MODE === 'field' ? 'field' : 'docId',
    idField: process.env.GAME_PLAYER_ID_FIELD || 'playerId',
    idType: process.env.GAME_PLAYER_ID_TYPE === 'number' ? 'number' : 'string',
    fields: {
      name: process.env.GAME_FIELD_NAME || 'name',
      diamonds: process.env.GAME_FIELD_DIAMONDS || 'diamonds',
      skins: process.env.GAME_FIELD_SKINS || 'skins'
    }
  },

  // ---- Coleções próprias do painel (prefixo para não colidir com as do jogo) ----
  collections: {
    admins: 'adminUsers',
    transactions: 'adminTransactions',
    audit: 'adminAuditLogs',
    stats: 'adminStats',
    skins: process.env.SKIN_CATALOG_COLLECTION || 'skinCatalog'
  },

  limits: {
    maxDiamondsPerOperation: posInt(process.env.MAX_DIAMONDS_PER_OPERATION, 100000),
    maxBalance: posInt(process.env.MAX_DIAMONDS_BALANCE, 100000000),
    defaultDailyLimit: posInt(process.env.DEFAULT_DAILY_DIAMOND_LIMIT, 1000000),
    maxSkinsPerPlayer: 5000
  }
};
