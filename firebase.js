'use strict';

const admin = require('firebase-admin');

function parseServiceAccount(text, varName) {
  try {
    return admin.credential.cert(JSON.parse(text));
  } catch (e) {
    throw new Error(`${varName} inválida: não é um JSON de service account válido (${e.message}).`);
  }
}

function loadCredential() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64) {
    const text = Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64, 'base64').toString('utf8');
    return parseServiceAccount(text, 'FIREBASE_SERVICE_ACCOUNT_BASE64');
  }
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT_JSON, 'FIREBASE_SERVICE_ACCOUNT_JSON');
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return admin.credential.applicationDefault();
  }
  throw new Error('Credenciais do Firebase em falta. Define FIREBASE_SERVICE_ACCOUNT_BASE64 nas variáveis de ambiente (Render > Environment).');
}

if (!admin.apps.length) {
  admin.initializeApp({ credential: loadCredential() });
}

const db = admin.firestore();
db.settings({ ignoreUndefinedProperties: true });

module.exports = {
  admin,
  db,
  auth: admin.auth(),
  FieldValue: admin.firestore.FieldValue,
  Timestamp: admin.firestore.Timestamp
};
