# BLOXFIRE
Estrutura: `public/index.html` (jogo) · `src/firebase-client.js` (login, vira `public/firebase-client.js` no build) · `server.js` (salas + estáticos + /api) · `bloxfire-firebase.js` · `firestore.rules`

## Render
Build: `npm install && npm run build` · Start: `npm start` · Env: `FIREBASE_SERVICE_ACCOUNT` (JSON inteiro da conta de serviço).

## Firebase / Google (uma vez)
1. Authentication → Sign-in method → Google: ativar.
2. Authentication → Settings → Authorized domains: `bloxfire-server.onrender.com`.
3. Firestore Database: criar; colar `firestore.rules` em Rules e Publicar.
4. Google Cloud Console → APIs e serviços → Credenciais → "Web client (auto created by Google Service)":
   - Origens JavaScript autorizadas: `https://bloxfire-server.onrender.com`
   - URIs de redirecionamento autorizados: `https://bloxfire-server.onrender.com/__/auth/handler`
