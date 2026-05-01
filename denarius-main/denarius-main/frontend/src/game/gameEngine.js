/**
 * gameEngine.js
 * Funções puras de lógica de jogo, extraídas do socket.js para serem testáveis.
 * Nenhuma dependência de I/O (sem socket, sem pool de banco).
 */

import { casasData, tabelaAluguel, cartasData } from './data.js';

// ─── Estado Inicial ─────────────────────────────────────────────────────────

// Paleta de cores vibrantes para os peões (nunca branco)
const PLAYER_COLORS = [
    '#e74c3c', // vermelho
    '#3498db', // azul
    '#2ecc71', // verde
    '#f39c12', // laranja
    '#9b59b6', // roxo
    '#1abc9c', // teal
];

function createPlayer(username, color = '#e74c3c') {
    return { username, position: 0, money: 1500, color, properties: [], isActive: true };
}

function createGame(maxPlayers = 2) {
    return {
        maxPlayers,
        players: [],
        currentTurnIndex: 0,
        status: 'waiting',
        lastDice: null,
        waitingAction: null,
        actionData: null,
        actionQueue: [], // Adicionado: fila de ações
        properties: {},
        logs: [],
        disconnectTimeouts: {},
    };
}

// ─── Auxiliares ──────────────────────────────────────────────────────────────

function addLog(game, message) {
    if (!game.logs) game.logs = [];
    game.logs.unshift(message);
    if (game.logs.length > 50) game.logs.pop();
}

function processNextAction(game) {
    if (!game.actionQueue) game.actionQueue = [];
    if (game.actionQueue.length === 0) {
        game.waitingAction = null;
        game.actionData = null;
        avancarTurno(game);
        return;
    }
    const next = game.actionQueue.shift();
    game.waitingAction = next.type;
    game.actionData = next.data;
}

function avancarTurno(game) {
    const currentPlayer = game.players[game.currentTurnIndex];
    if (currentPlayer && currentPlayer.debt > 0) {
        game.pendingTurnAdvance = true;
        return; // Não avança o turno se o jogador atual estiver endividado
    }
    game.pendingTurnAdvance = false;

    if (game.playAgain) {
        game.playAgain = false;
        return; // Jogador joga novamente, não avança o índice!
    }

    const ativos = game.players.filter(p => p.isActive);
    if (ativos.length === 1) {
        game.status = 'finished';
        addLog(game, `🏆 O jogo acabou! ${ativos[0].username} faliu todos os oponentes e é o GRANDE VENCEDOR!`);
        return;
    }
    
    if (ativos.length === 0) return;
    do {
        game.currentTurnIndex = (game.currentTurnIndex + 1) % game.players.length;
    } while (!game.players[game.currentTurnIndex].isActive);
}

// ─── Sistema Financeiro ──────────────────────────────────────────────────────

function receiveMoney(player, amount, game) {
    if (player.debt && player.debt > 0) {
        const payment = Math.min(amount, player.debt);
        player.debt -= payment;
        amount -= payment;

        if (player.creditor && player.creditor !== 'bank') {
            const creditor = game.players.find(p => p.username === player.creditor);
            if (creditor) creditor.money += payment;
        }

        if (player.debt === 0) {
            addLog(game, `✅ ${player.username} quitou todas as suas dívidas!`);
            player.creditor = null;
            
            if (game.pendingTurnAdvance && game.players[game.currentTurnIndex].username === player.username) {
                avancarTurno(game);
            }
        } else {
            addLog(game, `💳 ${player.username} abateu D$ ${payment} da dívida. Resta D$ ${player.debt}.`);
        }
    }
    
    player.money += amount;
}

// ─── Cálculo de Aluguel ──────────────────────────────────────────────────────

function calcularAluguel(casaIndex, game) {
    if (!game.properties) game.properties = {};
    const casa = casasData[casaIndex];
    const prop = game.properties[casaIndex];
    if (!prop || prop.mortgaged || !casa) return 0;

    const tAluguel = tabelaAluguel[casa.idTabela];
    if (!tAluguel) return 0;

    // Navios: progressivo por quantidade possuída
    if (casa.tipo === 'navio') {
        const qtd = Object.entries(game.properties).filter(([idx, p]) =>
            p && p.owner === prop.owner && casasData[idx]?.tipo === 'navio'
        ).length;
        return [0, 25, 50, 100, 200][qtd] || 25;
    }

    // Igrejas Parceiras: multiplicador dos dados
    if (casa.tipo === 'servico') {
        const qtd = Object.entries(game.properties).filter(([idx, p]) =>
            p && p.owner === prop.owner && casasData[idx]?.tipo === 'servico'
        ).length;
        const totalDados = (game.lastDice?.[0] || 0) + (game.lastDice?.[1] || 0);
        const mult = qtd >= 2 ? 10 : 4;
        return totalDados * mult;
    }

    // Cidades normais: verificar casas, hotel ou monopólio
    const propertiesOfColor = casasData.reduce((acc, c, idx) => {
        if (c.cor === casa.cor && c.tipo === 'cidade') acc.push(idx);
        return acc;
    }, []);

    const hasMonopoly = propertiesOfColor.every(idx => {
        const p = game.properties[idx];
        return p && p.owner === prop.owner;
    });

    const level = prop.level || 0;
    
    if (level === 5) return tAluguel.hotel;
    if (level > 0 && level <= 4) return tAluguel.casas[level - 1];
    
    return hasMonopoly ? tAluguel.base * 2 : tAluguel.base;
}

// ─── Processamento de Turno (ao rolar os dados) ──────────────────────────────

/**
 * Processa o movimento e aterrissagem do jogador atual.
 * Retorna um objeto descrevendo o que aconteceu.
 */
function processarMovimento(game, steps, playerIndex = null, isContinuing = false) {
    const idx = playerIndex !== null ? playerIndex : game.currentTurnIndex;
    const player = game.players[idx];
    if (!player) return { error: 'Jogador não encontrado' };
    if (!game.actionQueue) game.actionQueue = [];

    const oldPosition = player.position;
    const stepsToZero = 40 - oldPosition;

    // Se o jogador vai cruzar a casa de Partida (sem terminar nela)
    if (!isContinuing && oldPosition > 0 && steps > stepsToZero) {
        player.position = 0; // Peão caminha até a casa 0 e para
        const remainingSteps = steps - stepsToZero;
        
        game.actionQueue.push({ 
            type: 'pass_go_stop', 
            data: { amount: 200, remainingSteps } 
        });
        processNextAction(game);
        return { action: 'stopped_at_go' };
    }

    // Calcula a nova posição real (se não parou na largada)
    player.position = (oldPosition + steps) % 40;

    // Bônus se cair EXATAMENTE na casa de partida
    if (!isContinuing && oldPosition > 0 && steps === stepsToZero) {
        game.actionQueue.push({ type: 'pass_go_exact', data: { amount: 200 } });
    }

    const novaCasaIndex = player.position;
    const casa = casasData[novaCasaIndex];
    
    if (!casa) {
        processNextAction(game);
        return { action: 'processed' };
    }

    // Casa da Prisão (Vá para a Prisão)
    if (casa.tipo === 'prisao' || novaCasaIndex === 30) {
        player.position = novaCasaIndex; // Fica na casa 30 temporariamente
        game.actionQueue.push({ type: 'go_to_jail', data: { message: 'Você caiu na casa da PRISÃO e foi capturado!' } });
        processNextAction(game);
        return { action: 'processed' };
    }

    // Propriedades compráveis
    if (casa.tipo === 'cidade' || casa.tipo === 'navio' || casa.tipo === 'servico') {
        if (!game.properties) game.properties = {};
        const prop = game.properties[novaCasaIndex];

        if (!prop) {
            // Sem dono → Oferta de compra
            const tAluguel = tabelaAluguel[casa.idTabela];
            const preco = tAluguel ? tAluguel.hipoteca * 2 : 0;
            if (preco > 0) {
                game.actionQueue.push({ type: 'buy_property', data: { casaIndex: novaCasaIndex, nome: casa.nome, preco, img: casa.img } });
            }
        } else if (prop.owner !== player.username) {
            // Dono diferente → Cobrar aluguel
            if (prop.mortgaged) {
                addLog(game, `🛡️ ${player.username} não deu oferta: missão hipotecada.`);
            } else {
                const rent = calcularAluguel(novaCasaIndex, game);
                game.actionQueue.push({ type: 'pay_rent', data: { rent, to: prop.owner, nome: casa.nome } });
            }
        } else {
            // Própria propriedade → Gerenciamento
            const tAluguel = tabelaAluguel[casa.idTabela];
            game.actionQueue.push({ 
                type: 'manage_property', 
                data: {
                    casaIndex: novaCasaIndex,
                    nome: casa.nome,
                    img: casa.img,
                    mortgaged: prop.mortgaged,
                    currentLevel: prop.level || 0,
                    custoConstrucao: tAluguel?.custoConstrucao || 0,
                    precoResgate: Math.floor((tAluguel?.hipoteca || 0) * 1.1),
                    valorHipoteca: tAluguel?.hipoteca || 0
                } 
            });
        }
    }

    // Cartas de Milagre / Desafio
    if (casa.tipo === 'milagre' || casa.tipo === 'desafio') {
        const lista = cartasData[casa.tipo];
        const carta = lista[Math.floor(Math.random() * lista.length)];
        // Modificador é aplicado no aceite para exibir o saldo dinâmico
        game.actionQueue.push({ type: 'show_card', data: { tipo: casa.tipo, texto: carta.texto, mod: carta.mod } });
    }

    // Tributo Imperial
    if (casa.tipo === 'tributo') {
        game.actionQueue.push({ type: 'pay_tribute', data: { amount: 100 } });
    }

    // Após enfileirar tudo, aciona a primeira ação
    processNextAction(game);
    return { action: 'processed' };
}

// ─── Ações dos Jogadores ─────────────────────────────────────────────────────

function processarAcao(game, username, action) {
    const player = game.players.find(p => p.username === username);
    if (!player) return { error: 'Jogador não encontrado' };

    // Algumas ações podem ser feitas livremente, outras exigem que o jogo esteja esperando
    const freeActions = ['declare_bankruptcy', 'propose_trade', 'sell_house_free', 'mortgage_free'];
    if (!freeActions.includes(action.type) && !game.waitingAction) {
        return { error: 'Ação inválida no momento.' };
    }

    // Novas Ações de Fila
    if (game.waitingAction === 'pass_go_stop' && action.type === 'accept_pass_go') {
        receiveMoney(player, game.actionData.amount, game);
        addLog(game, `👑 ${username} recebeu D$ ${game.actionData.amount} por dar a volta!`);
        const remainingSteps = game.actionData.remainingSteps;
        
        // O jogador recebeu a recompensa e agora vai andar as casas restantes!
        game.waitingAction = null;
        game.actionData = null;
        processarMovimento(game, remainingSteps, game.currentTurnIndex, true);
        return { action: 'pass_go_resolved_and_continued' };
    }

    if ((game.waitingAction === 'pass_go_exact' || game.waitingAction === 'pass_go') && action.type === 'accept_pass_go') {
        receiveMoney(player, game.actionData.amount, game);
        addLog(game, `👑 ${username} recebeu D$ ${game.actionData.amount} ao parar na Partida.`);
        processNextAction(game);
        return { action: 'pass_go_resolved' };
    }

    if (game.waitingAction === 'pay_rent' && action.type === 'accept_rent') {
        const { rent, to, nome } = game.actionData;
        const ownerPlayer = game.players.find(p => p.username === to);
        
        const paid = Math.min(player.money, rent);
        player.money -= paid;
        if (ownerPlayer) ownerPlayer.money += paid;

        const debt = rent - paid;
        if (debt > 0) {
            player.debt = (player.debt || 0) + debt;
            player.creditor = to;
            addLog(game, `⚠️ ${username} deu D$ ${paid} de oferta, mas ficou devendo D$ ${debt} para ${to}!`);
        } else {
            addLog(game, `💸 ${username} deu D$ ${rent} de oferta por ${nome} para ${to}.`);
        }
        processNextAction(game);
        return { action: 'rent_resolved' };
    }

    if (game.waitingAction === 'pay_tribute' && action.type === 'accept_tribute') {
        const { amount } = game.actionData;
        const paid = Math.min(player.money, amount);
        player.money -= paid;

        const debt = amount - paid;
        if (debt > 0) {
            player.debt = (player.debt || 0) + debt;
            player.creditor = 'bank';
            addLog(game, `⚠️ ${username} pagou D$ ${paid} de imposto, mas ficou devendo D$ ${debt} ao Banco!`);
        } else {
            addLog(game, `💰 ${username} pagou D$ ${amount} de Tributo Imperial.`);
        }
        processNextAction(game);
        return { action: 'tribute_resolved' };
    }

    // Compra de Propriedade
    if (game.waitingAction === 'buy_property' && action.type === 'buy_property') {
        const { casaIndex, preco, nome } = game.actionData;
        if (action.accept && player.money >= preco) {
            player.money -= preco;
            if (!game.properties) game.properties = {};
            game.properties[casaIndex] = { owner: username, level: 0 };
            addLog(game, `🤝 ${username} investiu D$ ${preco} em ${nome}!`);
        } else if (action.accept) {
            addLog(game, `❌ Fundos insuficientes para ${nome}.`);
        } else {
            addLog(game, `⏩ ${username} não investiu em ${nome}.`);
        }
        processNextAction(game);
        return { action: 'buy_property_resolved' };
    }

    // Gerenciamento de Hipoteca
    if (game.waitingAction === 'manage_property' &&
        ['mortgage', 'unmortgage', 'pass'].includes(action.type)) {
        if (!game.properties) game.properties = {};
        const { casaIndex } = game.actionData;
        const prop = game.properties[casaIndex];
        const tAluguel = tabelaAluguel[casasData[casaIndex]?.idTabela];

        if (action.type === 'mortgage' && prop && !prop.mortgaged) {
            const valor = tAluguel?.hipoteca || 0;
            prop.mortgaged = true;
            receiveMoney(player, valor, game);
            addLog(game, `🔒 ${username} hipotecou ${casasData[casaIndex].nome} e recebeu D$ ${valor}.`);
        } else if (action.type === 'unmortgage' && prop && prop.mortgaged) {
            const custo = Math.floor((tAluguel?.hipoteca || 0) * 1.1);
            if (player.money >= custo) {
                player.money -= custo;
                prop.mortgaged = false;
                addLog(game, `🔓 ${username} resgatou ${casasData[casaIndex].nome} por D$ ${custo}.`);
            } else {
                return { error: 'Saldo insuficiente para resgatar.' };
            }
        }
        processNextAction(game);
        return { action: 'manage_property_resolved' };
    }

    // Construção de Casas / Hotéis
    if (game.waitingAction === 'manage_property' && action.type === 'build_house') {
        if (!game.properties) game.properties = {};
        const { casaIndex } = game.actionData;
        const prop = game.properties[casaIndex];
        const casa = casasData[casaIndex];
        const tAluguel = tabelaAluguel[casa?.idTabela];

        if (prop && tAluguel && player.money >= tAluguel.custoConstrucao) {
            // Verificar monopólio
            const propertiesOfColor = casasData.reduce((acc, c, idx) => {
                if (c.cor === casa.cor && c.tipo === 'cidade') acc.push(idx);
                return acc;
            }, []);
            
            const hasMonopoly = propertiesOfColor.every(idx => {
                const p = game.properties[idx];
                return p && p.owner === username;
            });

            if (!hasMonopoly) return { error: 'Você precisa ter todas as missões desta cor para construir!' };

            // Regra da Uniformidade
            const levels = propertiesOfColor.map(idx => game.properties[idx].level || 0);
            const minLevel = Math.min(...levels);
            const maxLevel = Math.max(...levels);
            
            const currentLevel = prop.level || 0;

            if (currentLevel >= 5) return { error: 'Missão já possui o nível máximo (Base Missionária).' };
            if (currentLevel > minLevel) return { error: 'Você precisa construir de forma uniforme. Construa nas outras missões primeiro.' };

            player.money -= tAluguel.custoConstrucao;
            prop.level = currentLevel + 1;
            
            if (prop.level === 5) {
                addLog(game, `🏰 ${username} construiu uma Base Missionária em ${casa.nome}!`);
            } else {
                addLog(game, `⛪ ${username} construiu uma igreja em ${casa.nome} (Nível ${prop.level}).`);
            }
        } else {
            return { error: 'Saldo insuficiente ou ação inválida.' };
        }
        processNextAction(game);
        return { action: 'build_house_resolved' };
    }

    // Venda de Casas
    if (game.waitingAction === 'manage_property' && action.type === 'sell_house') {
        if (!game.properties) game.properties = {};
        const { casaIndex } = game.actionData;
        const prop = game.properties[casaIndex];
        const casa = casasData[casaIndex];
        const tAluguel = tabelaAluguel[casa?.idTabela];

        const currentLevel = prop?.level || 0;
        if (prop && tAluguel && currentLevel > 0) {
            // Regra da Uniformidade na Venda
            const propertiesOfColor = casasData.reduce((acc, c, idx) => {
                if (c.cor === casa.cor && c.tipo === 'cidade') acc.push(idx);
                return acc;
            }, []);
            
            const levels = propertiesOfColor.map(idx => game.properties[idx].level || 0);
            const maxLevel = Math.max(...levels);

            if (currentLevel < maxLevel) return { error: 'Você precisa vender as igrejas de forma uniforme.' };

            const retorno = Math.floor(tAluguel.custoConstrucao / 2);
            prop.level = currentLevel - 1;
            receiveMoney(player, retorno, game);
            
            addLog(game, `📉 ${username} vendeu uma igreja em ${casa.nome} e recuperou D$ ${retorno}.`);
        } else {
            return { error: 'Nenhuma igreja para vender.' };
        }
        processNextAction(game);
        return { action: 'sell_house_resolved' };
    }

    // Venda de Casas Livre
    if (action.type === 'sell_house_free') {
        if (!game.properties) game.properties = {};
        const { casaIndex } = action;
        const prop = game.properties[casaIndex];
        const casa = casasData[casaIndex];
        const tAluguel = tabelaAluguel[casa?.idTabela];

        const currentLevel = prop?.level || 0;
        if (prop && prop.owner === username && tAluguel && currentLevel > 0) {
            // Regra da Uniformidade na Venda
            const propertiesOfColor = casasData.reduce((acc, c, idx) => {
                if (c.cor === casa.cor && c.tipo === 'cidade') acc.push(idx);
                return acc;
            }, []);
            
            const levels = propertiesOfColor.map(idx => game.properties[idx].level || 0);
            const maxLevel = Math.max(...levels);

            if (currentLevel < maxLevel) return { error: 'Você precisa vender as igrejas de forma uniforme.' };

            const retorno = Math.floor(tAluguel.custoConstrucao / 2);
            prop.level = currentLevel - 1;
            receiveMoney(player, retorno, game);
            
            addLog(game, `📉 ${username} vendeu uma igreja em ${casa.nome} e recuperou D$ ${retorno}.`);
        } else {
            return { error: 'Nenhuma igreja para vender.' };
        }
        return { action: 'sell_house_free_resolved' };
    }

    // Hipoteca Livre
    if (action.type === 'mortgage_free') {
        if (!game.properties) game.properties = {};
        const { casaIndex } = action;
        const prop = game.properties[casaIndex];
        const casa = casasData[casaIndex];
        const tAluguel = tabelaAluguel[casa?.idTabela];

        if (prop && prop.owner === username && !prop.mortgaged) {
            if (prop.level > 0) return { error: 'Venda as construções antes de hipotecar.' };
            
            const valor = tAluguel?.hipoteca || 0;
            prop.mortgaged = true;
            receiveMoney(player, valor, game);
            addLog(game, `🔒 ${username} hipotecou ${casa.nome} e recebeu D$ ${valor}.`);
        } else {
            return { error: 'Propriedade inválida para hipoteca.' };
        }
        return { action: 'mortgage_free_resolved' };
    }

    // Confirmação de Carta
    if (game.waitingAction === 'show_card' && action.type === 'confirm_card') {
        if (game.actionData.mod > 0) {
            receiveMoney(player, game.actionData.mod, game);
        } else {
            // Pagamento de dinheiro (prejuízo)
            const debit = Math.abs(game.actionData.mod);
            const paid = Math.min(player.money, debit);
            player.money -= paid;
            const debt = debit - paid;
            if (debt > 0) {
                player.debt = (player.debt || 0) + debt;
                player.creditor = 'bank';
                addLog(game, `⚠️ ${username} pagou D$ ${paid} de taxa, mas ficou devendo D$ ${debt} ao Banco!`);
            }
        }
        processNextAction(game);
        return { action: 'card_confirmed' };
    }

    // Ir para a Prisão
    if (game.waitingAction === 'go_to_jail' && action.type === 'accept_jail') {
        player.position = 10;
        player.inJail = true;
        game.playAgain = false;
        addLog(game, `🚨 ${username} foi trancafiado no Xadrez!`);
        processNextAction(game);
        return { action: 'went_to_jail' };
    }

    // Falência
    if (action.type === 'declare_bankruptcy') {
        player.isActive = false;
        
        // Liquidate assets
        for (let idx in game.properties) {
            const prop = game.properties[idx];
            if (prop && prop.owner === username) {
                // Return houses at half price to creditor
                if (prop.level > 0) {
                    const casa = casasData[idx];
                    const tAluguel = tabelaAluguel[casa.idTabela];
                    const refund = prop.level * Math.floor((tAluguel?.custoConstrucao || 0) / 2);
                    receiveMoney(player, refund, game);
                    prop.level = 0;
                }
                
                // Transfer property to creditor or bank
                if (player.creditor === 'bank' || !player.creditor) {
                    // It should go back to the bank (delete the property record so it can be bought again)
                    delete game.properties[idx];
                } else {
                    prop.owner = player.creditor;
                }
            }
        }
        
        // Transfer remaining money
        if (player.creditor && player.creditor !== 'bank') {
            const creditor = game.players.find(p => p.username === player.creditor);
            if (creditor) creditor.money += player.money;
        }
        player.money = 0;
        player.debt = 0;
        
        addLog(game, `💀 ${username} DECLAROU FALÊNCIA! Todos os seus bens foram liquidados.`);
        
        game.waitingAction = null;
        game.actionData = null;
        avancarTurno(game);
        return { action: 'bankrupt' };
    }

    // Negociações (Trade)
    if (action.type === 'propose_trade') {
        // data: { targetUsername, offerProperties: [idx], offerMoney, wantProperties: [idx], wantMoney }
        const targetPlayer = game.players.find(p => p.username === action.targetUsername);
        if (!targetPlayer || !targetPlayer.isActive) return { error: 'Jogador alvo inválido.' };
        if (player.money < action.offerMoney) return { error: 'Você não tem D$ suficiente.' };
        if (targetPlayer.money < action.wantMoney) return { error: `${targetPlayer.username} não possui D$ ${action.wantMoney}.` };

        // Valida propriedades
        for (let idx of action.offerProperties) {
            if (game.properties[idx]?.owner !== username || game.properties[idx]?.level > 0) {
                return { error: 'Propriedades com construções não podem ser negociadas.' };
            }
        }
        for (let idx of action.wantProperties) {
            if (game.properties[idx]?.owner !== targetPlayer.username || game.properties[idx]?.level > 0) {
                return { error: 'O alvo possui propriedades com construções, impossível negociar.' };
            }
        }

        game.waitingAction = 'review_trade';
        game.actionData = {
            proposer: username,
            target: targetPlayer.username,
            offerProperties: action.offerProperties,
            offerMoney: action.offerMoney,
            wantProperties: action.wantProperties,
            wantMoney: action.wantMoney
        };
        addLog(game, `🤝 ${username} enviou uma proposta comercial para ${targetPlayer.username}.`);
        return { success: true };
    }

    if (game.waitingAction === 'review_trade' && action.type === 'accept_trade') {
        if (game.actionData.target !== username) return { error: 'Não há proposta de troca pendente para você.' };
        
        const propUser = game.actionData.proposer;
        const tgtUser = game.actionData.target;
        const proposerObj = game.players.find(p => p.username === propUser);
        
        // Re-validar saldos
        if (proposerObj.money < game.actionData.offerMoney || player.money < game.actionData.wantMoney) {
            game.waitingAction = null;
            game.actionData = null;
            addLog(game, `❌ A troca entre ${propUser} e ${tgtUser} falhou por falta de fundos.`);
            return { error: 'Fundos insuficientes no momento da transação.' };
        }

        // Transfere Dinheiro usando receiveMoney para processar possíveis dívidas
        if (game.actionData.offerMoney > 0) {
            proposerObj.money -= game.actionData.offerMoney;
            receiveMoney(player, game.actionData.offerMoney, game);
        }
        if (game.actionData.wantMoney > 0) {
            player.money -= game.actionData.wantMoney;
            receiveMoney(proposerObj, game.actionData.wantMoney, game);
        }

        // Transfere Propriedades
        for (let idx of (game.actionData.offerProperties || [])) {
            game.properties[idx].owner = tgtUser;
        }
        for (let idx of (game.actionData.wantProperties || [])) {
            game.properties[idx].owner = propUser;
        }

        addLog(game, `✅ Negócio fechado! ${tgtUser} e ${propUser} realizaram uma troca.`);
        game.waitingAction = null;
        game.actionData = null;
        return { success: true };
    }

    if (game.waitingAction === 'review_trade' && action.type === 'decline_trade') {
        if (game.actionData.target !== username) return { error: 'Nenhuma troca para recusar.' };
        addLog(game, `🚫 ${username} recusou a proposta de ${game.actionData.proposer}.`);
        game.waitingAction = null;
        game.actionData = null;
        return { success: true };
    }

    return { error: 'Ação desconhecida' };
}

export {
    createGame,
    createPlayer,
    addLog,
    avancarTurno,
    calcularAluguel,
    processarMovimento,
    processarAcao,
};
