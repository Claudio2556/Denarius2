# 🏛️ Denarius — Expansão do Evangelho (Multiplayer)

Plataforma de jogo de tabuleiro online baseada no jogo físico "Expansão do Evangelho". Construída com Node.js + Socket.IO no backend e React + Vite no frontend.

---

## 📋 Pré-requisitos

- [Node.js](https://nodejs.org/) v18+
- [MySQL](https://www.mysql.com/) rodando localmente
- npm

---

## ⚙️ Configuração do Ambiente

### 1. Banco de Dados

Crie o banco e as tabelas executando as migrations:

```sql
CREATE DATABASE denarius;
-- Execute o script em backend/src/db/migrations/
```

### 2. Variáveis de Ambiente

Crie o arquivo `backend/.env` com base no exemplo abaixo:

```env
PORT=3000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=sua_senha
DB_NAME=denarius
JWT_SECRET=sua_chave_secreta
DISCONNECT_TIMEOUT=30
```

---

## 🚀 Como Rodar o Projeto

O projeto possui dois serviços independentes: **backend** e **frontend**. Abra dois terminais.

### Terminal 1 — Backend (API + Servidor de Jogo)

```bash
cd backend
npm install
npm run dev
```

O servidor estará disponível em: `http://localhost:3000`

### Terminal 2 — Frontend (Interface React)

```bash
cd frontend
npm install
npm run dev
```

A aplicação estará disponível em: `http://localhost:5173`

---

## 🧪 Rodando os Testes Automatizados

Os testes cobrem toda a lógica de regras do motor de jogo e podem ser executados sem precisar de um servidor ou banco de dados rodando.

```bash
cd backend
npm test
```

### O que é testado (24 cenários):

| Grupo | Regras Cobertas |
|---|---|
| **Bônus de Largada** | Recebe D$ 200 ao completar a volta; não recebe ao sair da casa 0 |
| **Compra de Propriedade** | Aceitar compra, recusar, saldo insuficiente |
| **Aluguel de Cidade** | Cobrança ao cair em cidade do oponente; imunidade se hipotecada |
| **Navios (Transporte)** | Aluguel progressivo: 1=D$25, 2=D$50, 3=D$100, 4=D$200 |
| **Igrejas Parceiras** | Multiplicador dos dados: 1 Igreja=4x, 2 Igrejas=10x |
| **Hipoteca** | Hipotecar recebe valor correto; resgatar cobra +10% de taxa |
| **Leilão** | Inicia ao recusar compra; lances cobrem o anterior; encerra sem lances |
| **Cartas (Milagre/Desafio)** | Abre modal; modifica saldo corretamente; avança turno ao confirmar |
| **Propriedade Própria** | Abre modal de gerenciamento ao parar; passar vez sem mudanças |
| **Tributo Imperial** | Desconta D$ 100 ao parar na casa |
| **Controle de Turno** | Avança após ação; pula jogadores inativos |

---

## 🗂️ Estrutura do Projeto

```
denarius/
├── backend/
│   ├── src/
│   │   ├── game/
│   │   │   ├── socket.js       # Servidor de WebSocket (engine de partidas)
│   │   │   ├── gameEngine.js   # Lógica pura de jogo (testável)
│   │   │   └── data.js         # Dados do tabuleiro e tabelas de aluguel
│   │   ├── routes/             # Rotas REST (auth, rooms)
│   │   ├── middleware/         # Autenticação JWT
│   │   └── server.js           # Ponto de entrada
│   ├── tests/
│   │   └── gameEngine.test.js  # Suite de testes automatizados (Jest)
│   └── .env
└── frontend/
    ├── src/
    │   ├── pages/
    │   │   ├── Game.jsx         # Tela do jogo (tabuleiro, modais)
    │   │   └── Lobby.jsx        # Lobby de salas
    │   ├── components/
    │   │   └── AuctionModal.jsx # Modal de leilão
    │   └── game/
    │       └── data.js          # Mapa do tabuleiro (frontend)
    └── public/
        ├── tabuleiro.jpg
        └── cartas_propriedades/ # Imagens das cartas
```

---

## 🎮 Regras do Jogo

### Fluxo de Turno

1. Jogador da vez clica **ROLAR DADOS**
2. Peão se move casa a casa (animação suave)
3. Ao parar, o jogo avalia a casa:
   - **Propriedade livre** → Modal de compra ou leilão
   - **Propriedade do oponente** → Aluguel debitado automaticamente
   - **Propriedade própria** → Modal para hipotecar/resgatar ou passar
   - **Milagre/Desafio** → Carta sorteada com efeito imediato
   - **Tributo Imperial** → D$ 100 debitados automaticamente

### Sistema de Leilão

Quando um jogador **recusa** comprar uma propriedade, ela vai automaticamente a leilão:
- Todos os jogadores podem dar lances em incrementos de D$ 10
- O timer é de **15 segundos** e reinicia a cada novo lance
- Ao encerrar, o maior licitante recebe a propriedade pelo valor do lance

### Navios (Transporte)

O aluguel sobe conforme o número de navios possuídos pelo mesmo dono:

| Navios | Aluguel |
|--------|---------|
| 1 | D$ 25 |
| 2 | D$ 50 |
| 3 | D$ 100 |
| 4 | D$ 200 |

### Igrejas Parceiras

O aluguel é baseado no valor dos dados rolados pelo visitante:

| Igrejas | Multiplicador |
|---------|---------------|
| 1 | 4× o valor dos dados |
| 2 | 10× o valor dos dados |

---

## 🔧 Scripts Disponíveis

| Comando | Onde | Descrição |
|---------|------|-----------|
| `npm run dev` | `backend/` | Inicia o servidor com hot-reload |
| `npm run dev` | `frontend/` | Inicia o servidor Vite (React) |
| `npm test` | `backend/` | Executa a suite de testes Jest |
| `npm run build` | `frontend/` | Gera o bundle de produção |
