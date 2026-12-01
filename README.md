# BLOXFIRE
- `public/index.html` — o jogo (inalterado, só 2 tags novas no fim)
- `public/firebase-client.js` — login Google + Firestore (módulo pronto, SEM build)
- `server.js` — salas multiplayer (WebSocket), contas, ficheiros estáticos e /api
- `bloxfire-firebase.js` — validação segura no servidor (opcional, precisa de FIREBASE_SERVICE_ACCOUNT)
- `firestore.rules` — regras do Firestore

## Render
Build: `npm install` · Start: `npm start` · Env (opcional, para /api/sync): `FIREBASE_SERVICE_ACCOUNT`.

## Firebase / Google (uma vez)
1. Authentication → Sign-in method → Google: ativar.
2. Authentication → Settings → Authorized domains: `bloxfire-server.onrender.com`.
3. Firestore Database: criar; colar `firestore.rules` e publicar.
4. Google Cloud Console → Credenciais → "Web client (auto created by Google Service)":
   - Origens JavaScript autorizadas: `https://bloxfire-server.onrender.com`
   - URIs de redirecionamento: `https://bloxfire-server.onrender.com/__/auth/handler`
   (Se não quiser fazer o passo 4 já, abra o jogo com `/?ad=fb`.)
