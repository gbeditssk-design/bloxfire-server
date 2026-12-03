# BLOXFIRE ADMIN

Painel externo de administração do BLOXFIRE. Site independente (HTML/CSS/JS) + backend Node.js (Express) + Firebase (Authentication e Firestore).

```
(raiz do repositório)
├── package.json   render.yaml   .env.example   .gitignore
├── server/
│   ├── index.js            Servidor Express (segurança, rotas, ficheiros estáticos)
│   ├── config.js           Limites e nomes de coleções/campos (tudo configurável por env)
│   ├── gameAdapter.js      ÚNICO ficheiro que conhece a estrutura dos jogadores do jogo
│   ├── firebase.js         Firebase Admin SDK (credenciais só aqui, via variáveis de ambiente)
│   ├── utils.js            Validação, erros, auditoria
│   ├── middleware/auth.js  Verifica token + administrador ativo + permissões, no servidor
│   └── routes/             stats, players, rewards, catalog, history, admins
├── public/                 Frontend (index.html, css, js) - sem nenhum segredo
├── scripts/
│   ├── create-owner.js     Cria o primeiro administrador (proprietário)
│   └── seed-demo.js        Skins de exemplo e jogador de teste
└── firestore.rules.example
```

## 1. Importante: ligação ao jogo real

Eu **não vi** o código do servidor nem a base de dados reais do BLOXFIRE. Por isso o painel assume esta estrutura (os nomes mudam por variáveis de ambiente, sem tocar no código):

```
players/{playerId}  ->  { name: string, diamonds: number, skins: string[] }
```

Antes de usar em produção, confirma no teu Firestore e ajusta se for diferente:

| Se no teu jogo... | Muda |
|---|---|
| a coleção não se chama `players` | `GAME_PLAYERS_COLLECTION` |
| o ID único é um campo e não o ID do documento | `GAME_PLAYER_ID_MODE=field`, `GAME_PLAYER_ID_FIELD=...` (e `GAME_PLAYER_ID_TYPE=number` se for numérico) |
| os campos têm outros nomes | `GAME_FIELD_NAME`, `GAME_FIELD_DIAMONDS`, `GAME_FIELD_SKINS` |
| as skins são um mapa/subcoleção em vez de lista | edita `readSkins`, `hasSkin` e `skinUpdate` em `server/gameAdapter.js` |
| usas Realtime Database em vez de Firestore | reescreve `gameAdapter.js` (as rotas não mudam) |

Os IDs das skins do catálogo (`skinCatalog`) têm de ser **exatamente** os IDs que o jogo usa. O painel só grava o ID no inventário do jogador; o jogo é que o lê.

O painel cria coleções próprias com prefixo, para não colidir com as do jogo: `adminUsers`, `adminTransactions`, `adminAuditLogs`, `adminStats`, `skinCatalog`. Não apaga nem altera nada do jogo, a não ser os campos de diamantes e skins do jogador quando envias uma recompensa.

## 2. Configurar o Firebase

1. **Authentication** > Sign-in method > ativa **Google** (obrigatório para o botão "Continuar com Google") e, se quiseres, **Email/palavra-passe**.
   Em **Authentication > Settings > Domínios autorizados** junta o domínio do Render (e `localhost` para testes). Sem isto o popup dá `auth/unauthorized-domain`.
2. Se o jogo e o painel partilham o mesmo projeto Firebase, as contas dos jogadores também existem em Authentication. Não faz mal: **ter conta Firebase não dá acesso**. Só entra quem estiver em `adminUsers` (ativo) com email verificado.
3. A configuração web do projeto `bloxfiree-a35aa` já vem preenchida em `.env.example` e `render.yaml` (`WEB_FIREBASE_*`). Estes valores são públicos, não são segredos. O Analytics **não** é usado: o painel só precisa de `firebase-app` e `firebase-auth`, carregados dos servidores do Google (sem bundler). Opcional mas recomendado: na Google Cloud Console > Credenciais, restringe a API key aos teus domínios.
4. **Definições do projeto > Contas de serviço > Gerar nova chave privada**: descarrega o JSON. É um **segredo**: nunca o ponhas no GitHub nem no frontend.
5. Converte o JSON para base64 e guarda em `FIREBASE_SERVICE_ACCOUNT_BASE64`:
   - Mac/Linux: `base64 -w0 serviceAccount.json`
   - Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("serviceAccount.json"))`
6. Regras do Firestore: vê `firestore.rules.example`. **Não** o publiques às cegas num projeto onde o jogo acede ao Firestore pelo cliente. O essencial é que os jogadores não consigam escrever em `adminUsers`, `adminTransactions`, `adminAuditLogs`, `adminStats`, `skinCatalog` e que não possam alterar o próprio saldo/skins.

## 3. Correr localmente

```bash
npm install
cp .env.example .env        # preenche as variáveis
npm run seed-demo -- --with-player   # opcional: skins de exemplo + jogador TEST0001
npm run create-owner -- o.teu@gmail.com "O Teu Nome" --google   # autoriza o teu email Google
npm run dev                 # http://localhost:3000
```

Com `--google`, o email fica autorizado como proprietário e entras com **Continuar com Google** usando essa conta. Sem `--google`, cria uma conta email/palavra-passe e imprime um link do Firebase para definires a palavra-passe (nunca passa pela linha de comandos).
Mais administradores: no painel > Administradores, escolhe "Conta Google" e indica o email dele. Não é preciso criar nada no Firebase.

## 4. GitHub

```bash
git init
git add .
git commit -m "BLOXFIRE ADMIN"
git branch -M main
git remote add origin https://github.com/O_TEU_USER/bloxfire-admin.git
git push -u origin main
```

Usa um repositório **privado**. O `.gitignore` já exclui `.env` e ficheiros de chave. Antes do push confirma com `git status` que nenhum JSON de service account aparece.

## 5. Render

1. Render > **New > Web Service** > liga o repositório (ou **Blueprint** para usar o `render.yaml`).
2. Build: `npm install` | Start: `node server/index.js` | Health check: `/healthz`.
3. Em **Environment** define: `FIREBASE_SERVICE_ACCOUNT_BASE64`, `WEB_FIREBASE_API_KEY`, `WEB_FIREBASE_AUTH_DOMAIN`, `WEB_FIREBASE_PROJECT_ID`, `WEB_FIREBASE_APP_ID`, `NODE_ENV=production` e as variáveis `GAME_*` conforme a secção 1.
4. Firebase > Authentication > Settings > **Domínios autorizados**: adiciona o domínio do Render (ex.: `bloxfire-admin.onrender.com`).
5. Cria o proprietário (uma vez) a partir do teu computador, com o `.env` local apontando ao mesmo projeto: `npm run create-owner -- o.teu@gmail.com "Nome" --google`.
6. Abre o URL do Render e entra.

Nota: no plano gratuito do Render o serviço adormece ao fim de 15 minutos sem tráfego; o primeiro pedido demora cerca de 30 s.

## 6. Como a segurança funciona

- **Login**: Firebase Authentication com Google (popup) ou email/palavra-passe. O frontend só guarda o token da sessão (apenas durante a sessão do separador) e termina por inatividade aos 20 min.
- **Autorização por email**: um login Google válido **não** chega. O servidor exige email verificado e que esse email exista em `adminUsers` com `active: true`. Qualquer outro email recebe 403 e a sessão é fechada.
- **Cada pedido** passa por `server/middleware/auth.js`: verifica o token (incluindo revogação), exige email verificado e método de login Google ou palavra-passe, e confirma em `adminUsers` que o email existe e está ativo. As permissões vêm sempre do Firestore, nunca do frontend.
- **Permissões**: `viewPlayers`, `sendDiamonds`, `sendSkins`, `manageCatalog`, `viewHistory`. Só o proprietário (`manageAdmins`) cria administradores e altera permissões. O proprietário não pode ser alterado pelo painel e ninguém edita a própria conta.
- **Sem duplicações**: cada envio leva um `requestId` (UUID). O servidor guarda a transação com um ID derivado de `admin + requestId`, dentro de uma transação Firestore. Repetir o mesmo pedido devolve o registo original sem creditar de novo. Uma skin já possuída é recusada.
- **Sem manipulação de saldo**: o cliente nunca envia o saldo final, só a quantidade. O servidor lê o saldo, valida (inteiro, máximo por operação, saldo máximo, limite diário por administrador) e grava.
- **Auditoria**: cada envio fica em `adminTransactions` (administrador, IP, jogador, saldo antes/depois, motivo, data) e cada ação administrativa (criar/alterar admins, catálogo) em `adminAuditLogs`. O painel não tem funções para editar ou apagar registos.
- **Outros**: Helmet com CSP restritiva, limite de pedidos (extra para escritas), corpo JSON limitado a 10 KB, CORS fechado por omissão, nenhum `innerHTML` com dados (anti-XSS), mensagem de login genérica.

## 7. Limitações a conhecer

- O painel grava no Firestore. Se o servidor do jogo mantiver o saldo em memória/cache e só o escrever de volta periodicamente, pode sobrescrever o envio. Confirma que o jogo lê o saldo do Firestore ao entrar/atualizar.
- Dois envios de diamantes **intencionais e iguais** são aceites (têm `requestId` diferentes). A proteção é contra repetição do mesmo pedido (duplo clique, falha de rede, reenvio), não contra dois cliques deliberados em momentos diferentes. Para isso há o diálogo de confirmação e o limite diário.
- Estatísticas: o gráfico dos 7 dias lê até 5000 operações; os totais vêm de um contador transacional.
- Não testei contra o teu Firebase: o código foi verificado por sintaxe, mas deves testar primeiro com `TEST0001` (`seed-demo --with-player`).

## 8. Problemas no Render

**"Cannot find module .../server/index.js"** significa quase sempre que a estrutura no GitHub não é a esperada. O `package.json` tem de estar na raiz do repositório, ao lado da pasta `server/`. Confirma no GitHub:

```
package.json
render.yaml
server/index.js
public/index.html
```

- Se vires uma pasta extra (ex.: `bloxfire-admin/package.json`), ou define **Root Directory** = `bloxfire-admin` nas definições do serviço no Render, ou move os ficheiros para a raiz.
- Ao carregar ficheiros pelo site do GitHub, arrasta as **pastas** inteiras (`server`, `public`, `scripts`), não só os ficheiros soltos, senão a estrutura perde-se.
- No Render, usa **Build Command** `npm install` e **Start Command** `npm start`. O `npm start` corre primeiro uma verificação (`prestart`) que diz exatamente que ficheiros faltam.
- Se o arranque falhar com "Credenciais do Firebase em falta", falta a variável `FIREBASE_SERVICE_ACCOUNT_BASE64` em Environment.
