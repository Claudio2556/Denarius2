import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { casasData } from '../game/data';
import { processarMovimento, processarAcao, addLog, avancarTurno } from '../game/gameEngine';
import { listenToRoomState, updateGameState, leaveRoom } from '../services/firebaseService';
import toast from 'react-hot-toast';
import AuctionModal from '../components/AuctionModal';
import TradeModal from '../components/TradeModal';
import DebtModal from '../components/DebtModal';
import {
    playDiceRoll, playStep, playBuyProperty, playPassGo,
    playPayRent, playGoToJail, playMiracleCard, playChallengeCard,
    playAuctionStart, playBid, playTradePropose, playTradeAccept,
    playTradeDecline, playBankrupt, playVictory, playTribute,
    playMortgage, playBuildHouse, setSoundEnabled, isSoundEnabled
} from '../services/soundEngine';

export default function Game() {
    const { id: roomId } = useParams();
    const { user } = useAuth();
    const navigate = useNavigate();
    const boardRef = useRef(null);

    const [gameState, setGameState] = useState(null);
    const [roomInfo, setRoomInfo] = useState(null);
    const [error, setError] = useState(null);
    const [soundOn, setSoundOn] = useState(true);
    const prevWaitingAction = useRef(null);
    const prevStatus = useRef(null);

    // Estado para animação casa-por-casa
    const [visualPositions, setVisualPositions] = useState({});
    const [isMoving, setIsMoving] = useState(false);
    const [showActionModal, setShowActionModal] = useState(false);
    const [showTradeModal, setShowTradeModal] = useState(false);
    const [showDebtModal, setShowDebtModal] = useState(false);

    // Alterna mute
    const toggleSound = () => {
        const next = !soundOn;
        setSoundOn(next);
        setSoundEnabled(next);
    };

    useEffect(() => {
        const unsubscribe = listenToRoomState(roomId, (roomData) => {
            if (!roomData) {
                setError("Sala não existe ou foi fechada.");
            } else {
                setRoomInfo(roomData);
                setGameState(roomData.gameState);
                
                // Tratar leilão encerrado imediatamente ao carregar a sala
                if (roomData.gameState?.waitingAction === 'auction' && roomData.gameState.auctionData) {
                    if (Date.now() > roomData.gameState.auctionData.endsAt) {
                        // Se sou o host, resolvo o leilão
                        if (roomData.host === user?.username) {
                            finalizarLeilao(roomData.gameState);
                        }
                    }
                }
            }
        });

        return () => unsubscribe();
    }, [roomId, user?.username]);

    // Cronômetro ativo para o Host finalizar o leilão quando o tempo expirar
    useEffect(() => {
        if (gameState?.waitingAction === 'auction' && gameState?.auctionData) {
            const endsAt = gameState.auctionData.endsAt;
            const now = Date.now();
            const delay = endsAt - now;

            if (delay > 0) {
                const timeoutId = setTimeout(() => {
                    // Quando o tempo acabar, se ainda for leilão e eu for o host, finaliza!
                    if (roomInfo?.host === user?.username) {
                        finalizarLeilao(gameState);
                    }
                }, delay);
                return () => clearTimeout(timeoutId);
            }
        }
    }, [gameState?.waitingAction, gameState?.auctionData?.endsAt, roomInfo?.host, user?.username, gameState]);

    const finalizarLeilao = async (currentState) => {
        const newState = JSON.parse(JSON.stringify(currentState));
        const { casaIndex, nome, highestBidder, currentBid } = newState.auctionData;

        if (highestBidder && currentBid > 0) {
            if (!newState.properties) newState.properties = {};
            newState.properties[casaIndex] = { owner: highestBidder, level: 0 };
            addLog(newState, `🏆 ${highestBidder} venceu o leilão de ${nome} por D$ ${currentBid}!`);
        } else {
            addLog(newState, `❌ Nenhum lance para ${nome}. A propriedade continua livre.`);
        }

        newState.waitingAction = null;
        newState.auctionData = null;
        avancarTurno(newState);
        await updateGameState(roomId, newState);
    };

    // Inicializa posições visuais a primeira vez que o jogador aparece no state
    useEffect(() => {
        if (!gameState) return;
        setVisualPositions(prev => {
            const next = { ...prev };
            let changed = false;
            gameState.players.forEach(p => {
                if (next[p.username] === undefined) {
                    next[p.username] = p.position;
                    changed = true;
                }
            });
            return changed ? next : prev;
        });
    }, [gameState]);

    // Lógica de Animação Passo-a-Passo
    useEffect(() => {
        if (!gameState) return;

        let anyoneMoving = false;
        let movingPlayerUsername = null;
        const nextPositions = { ...visualPositions };

        gameState.players.forEach(p => {
            const current = visualPositions[p.username];
            const target = p.position;

            // Se a posição visual atual for diferente do alvo no gameState, planeja o próximo passo
            if (current !== undefined && current !== target) {
                const distance = (target - current + 40) % 40;
                
                // Heurística Mágica: Se a distância for maior que 12 (o máximo dos dados),
                // significa que foi um teleporte (ex: foi pra Prisão da casa 30 pra 10 = distância 20)
                // ou o jogador acabou de reconectar. Nesse caso, teletransporta instantaneamente!
                if (distance > 12) {
                    nextPositions[p.username] = target;
                    // Força a atualização imediata dessa posição sem setar anyoneMoving
                    setVisualPositions(prev => ({ ...prev, [p.username]: target }));
                } else {
                    nextPositions[p.username] = (current + 1) % 40; // 40 casas no tabuleiro
                    anyoneMoving = true;
                    movingPlayerUsername = p.username;
                }
            }
        });

        if (anyoneMoving) {
            setIsMoving(true);
            setShowActionModal(false); // Garante que o modal esteja fechado enquanto anda
            playStep(); // Som de passo
            
            // Centraliza a câmera na casa para onde o peão acabou de chegar visualmente
            centralizarCameraNaCasa(visualPositions[movingPlayerUsername]);

            // Aguarda 600ms e dá o próximo passo
            const timeoutId = setTimeout(() => {
                setVisualPositions(nextPositions);
            }, 600);
            
            return () => clearTimeout(timeoutId);
        } else {
            setIsMoving(false);
            
            // Se parou de andar e tem uma ação pendente, espera 0.8s para mostrar o modal
            if (gameState.waitingAction) {
                const timeoutId = setTimeout(() => setShowActionModal(true), 800);
                return () => clearTimeout(timeoutId);
            }

            // Centraliza no jogador da vez
            const activePlayer = gameState.players[gameState.currentTurnIndex];
            if (activePlayer && visualPositions[activePlayer.username] !== undefined) {
                centralizarCameraNaCasa(visualPositions[activePlayer.username]);
            }
        }
    }, [visualPositions, gameState]);

    // ─── Efeito de Som por Mudança de Ação ──────────────────────────────────────
    useEffect(() => {
        if (!gameState) return;
        const action = gameState.waitingAction;
        const status = gameState.status;

        // Som de vitória
        if (status === 'finished' && prevStatus.current !== 'finished') {
            playVictory();
        }
        prevStatus.current = status;

        // Sons disparados ao aparecer uma nova waitingAction
        if (action && action !== prevWaitingAction.current) {
            if (action === 'buy_property')       { /* Som disparado ao aceitar/recusar */ }
            if (action === 'pay_rent')           playPayRent();
            if (action === 'pay_tribute')        playTribute();
            if (action === 'go_to_jail')         playGoToJail();
            if (action === 'pass_go' || action === 'pass_go_exact' || action === 'pass_go_stop') playPassGo();
            if (action === 'show_card') {
                if (gameState.actionData?.tipo === 'milagre') playMiracleCard();
                else playChallengeCard();
            }
            if (action === 'auction')            playAuctionStart();
            if (action === 'review_trade')       playTradePropose();
        }
        prevWaitingAction.current = action;
    }, [gameState?.waitingAction, gameState?.status]);

    const centralizarCameraNaCasa = (positionIndex) => {
        if (positionIndex === undefined || !boardRef.current) return;
        const casa = casasData[positionIndex];
        if (!casa) return;

        const tx = (window.innerWidth / 2) - casa.x;
        const ty = (window.innerHeight / 2) - casa.y;
        
        boardRef.current.style.transform = `translate(${tx}px, ${ty}px) scale(1.0)`;
    };

    const handleRollDice = async () => {
        if (gameState.waitingAction || isMoving) return;
        playDiceRoll(); // Som de dados
        setIsMoving(true); // Bloqueia o botão instantaneamente (evita "spam click" que soma vários dados)
        const newState = JSON.parse(JSON.stringify(gameState));
        
        const d1 = Math.floor(Math.random() * 6) + 1;
        const d2 = Math.floor(Math.random() * 6) + 1;
        newState.lastDice = [d1, d2];
        const player = newState.players[newState.currentTurnIndex];

        // Lógica de Prisão (se já estiver preso)
        if (player.inJail) {
            player.jailTurns = (player.jailTurns || 0) + 1;
            if (d1 === d2) {
                player.inJail = false;
                player.jailTurns = 0;
                addLog(newState, `🔓 ${user.username} tirou dupla (${d1}) e saiu da prisão!`);
                newState.playAgain = false; // Saiu, mas não joga de novo extra
            } else if (player.jailTurns >= 3) {
                player.inJail = false;
                player.jailTurns = 0;
                player.money -= 50; // fiança
                addLog(newState, `🔓 ${user.username} pagou fiança de D$ 50 após 3 rodadas e foi solto.`);
            } else {
                addLog(newState, `🔒 ${user.username} não tirou dupla. Turnos na prisão: ${player.jailTurns}/3.`);
                newState.playAgain = false;
                avancarTurno(newState);
                await updateGameState(roomId, newState);
                return;
            }
        } else {
            // Lógica de Dado Duplo (se NÃO estava preso)
            if (d1 === d2) {
                player.consecutivos = (player.consecutivos || 0) + 1;
            } else {
                player.consecutivos = 0;
                newState.playAgain = false;
            }

            if (player.consecutivos === 3) {
                addLog(newState, `🚨 ${user.username} tirou dupla 3 vezes seguidas e foi PRESO!`);
                player.position = 10; // Índice da casa "Visitante na Prisão"
                player.inJail = true;
                player.consecutivos = 0;
                newState.playAgain = false;
                avancarTurno(newState);
                await updateGameState(roomId, newState);
                return;
            }

            if (d1 === d2) {
                newState.playAgain = true;
                addLog(newState, `🎲 ${user.username} rolou dados iguais (${d1}) e vai jogar novamente!`);
            } else {
                newState.playAgain = false;
                addLog(newState, `🎲 ${user.username} rolou ${d1} e ${d2}.`);
            }
        }

        processarMovimento(newState, d1 + d2, newState.currentTurnIndex);
        
        try {
            await updateGameState(roomId, newState);
        } catch (e) {
            console.error("Erro ao sincronizar jogada:", e);
            setIsMoving(false); // Destrava o botão em caso de falha de rede
            toast.error("Erro de conexão. Tente rolar novamente.");
        }
    };

    const handleAction = async (accept) => {
        const newState = JSON.parse(JSON.stringify(gameState));
        const oldPreco = newState.actionData?.preco;
        const oldNome = newState.actionData?.nome;
        const oldCasa = newState.actionData?.casaIndex;

        if (accept) playBuyProperty(); // Som de compra

        const result = processarAcao(newState, user.username, { type: 'buy_property', accept });
        
        // Se o jogador recusou OU não tinha fundos suficientes → inicia leilão
        if (result.action === 'buy_property_resolved' && !accept) {
            addLog(newState, `⏩ ${user.username} não comprou ${oldNome}. Leilão aberto!`);
            newState.waitingAction = 'auction';
            newState.auctionData = {
                casaIndex: oldCasa,
                nome: oldNome,
                img: casasData[oldCasa].img,
                currentBid: 0,
                highestBidder: null,
                endsAt: Date.now() + 15000,
            };
        }
        await updateGameState(roomId, newState);
    };

    const wrapAction = async (actionType, extraData = {}) => {
        try {
            const newState = JSON.parse(JSON.stringify(gameState));
            const result = processarAcao(newState, user.username, { type: actionType, ...extraData });
            if (result.error) {
                toast.error(result.error);
                return;
            }
            await updateGameState(roomId, newState);
        } catch (e) {
            console.error("Erro na ação:", e);
            toast.error("Erro interno: " + e.message);
        }
    };

    const handleConfirmCard = () => wrapAction('confirm_card');
    const handleAcceptJail = () => wrapAction('accept_jail');
    const handleAcceptPassGo = () => wrapAction('accept_pass_go');
    const handleAcceptRent = () => wrapAction('accept_rent');
    const handleAcceptTribute = () => wrapAction('accept_tribute');
    const handleMortgage = () => { playMortgage(); wrapAction('mortgage'); };
    const handleUnmortgage = () => wrapAction('unmortgage');
    const handleBuildHouse = () => { playBuildHouse(); wrapAction('build_house'); };
    const handleSellHouse = () => wrapAction('sell_house');
    const handlePassManage = () => wrapAction('pass');
    
    const handleProposeTrade = (tradeData) => {
        wrapAction('propose_trade', tradeData);
        setShowTradeModal(false);
    };
    const handleAcceptTrade = () => { playTradeAccept(); wrapAction('accept_trade'); };
    const handleDeclineTrade = () => { playTradeDecline(); wrapAction('decline_trade'); };

    const handleDeclareBankruptcy = () => {
        if (window.confirm("ATENÇÃO: Você perderá todos os seus bens e será eliminado do jogo. Deseja declarar falência?")) {
            playBankrupt();
            wrapAction('declare_bankruptcy');
        }
    };

    const handleLeaveGame = async () => {
        await leaveRoom(roomId, user.username);
        navigate('/lobby');
    };

    const handleBid = async () => {
        const newState = JSON.parse(JSON.stringify(gameState));
        const bidder = newState.players.find(p => p.username === user.username);
        if (!bidder || newState.waitingAction !== 'auction') return;

        const novoLance = (newState.auctionData.currentBid || 0) + 10;
        if (bidder.money < novoLance) {
            toast.error('Saldo insuficiente');
            return;
        }
        playBid(); // Som de lance

        // Devolve pro anterior
        if (newState.auctionData.highestBidder) {
            const anterior = newState.players.find(p => p.username === newState.auctionData.highestBidder);
            if (anterior) anterior.money += newState.auctionData.currentBid;
        }

        bidder.money -= novoLance;
        newState.auctionData.currentBid = novoLance;
        newState.auctionData.highestBidder = user.username;
        newState.auctionData.endsAt = Date.now() + 15000;

        addLog(newState, `🔨 ${user.username} deu lance de D$ ${novoLance}!`);
        await updateGameState(roomId, newState);
    };

    if (error) {
        return <div className="min-h-screen bg-denarius-dark text-white flex items-center justify-center p-8 text-center flex-col">
            <h1 className="text-3xl text-red-500 mb-4">Erro na Partida</h1>
            <p>{error}</p>
            <button onClick={() => navigate('/lobby')} className="mt-8 px-6 py-2 bg-denarius-gold text-denarius-dark rounded font-bold">Voltar ao Lobby</button>
        </div>;
    }

    if (!gameState) {
        return <div className="min-h-screen bg-denarius-dark text-white flex items-center justify-center">Carregando tabuleiro...</div>;
    }

    // Calcula se o jogador possui o monopólio da cor para exibir os botões de construção
    let hasMonopolyUI = false;
    if (gameState.waitingAction === 'manage_property' && gameState.actionData?.casaIndex !== undefined) {
        const casa = casasData[gameState.actionData.casaIndex];
        if (casa) {
            const propertiesOfColor = casasData.reduce((acc, c, idx) => {
                if (c.cor === casa.cor && c.tipo === 'cidade') acc.push(idx);
                return acc;
            }, []);
            hasMonopolyUI = propertiesOfColor.length > 0 && propertiesOfColor.every(idx => {
                const p = gameState.properties?.[idx];
                return p && p.owner === user.username;
            });
        }
    }

    const myPlayer = gameState.players.find(p => p.username === user.username);
    const isMyTurn = gameState.players[gameState.currentTurnIndex]?.username === user.username;

    if (gameState.status === 'finished') {
        const winner = gameState.players.find(p => p.isActive) || gameState.players[0];
        return (
            <div className="min-h-screen bg-denarius-dark flex flex-col items-center justify-center p-8 text-center" style={{backgroundImage: 'radial-gradient(circle, #2a2a2a 0%, #0a0a0a 100%)'}}>
                <span className="text-9xl mb-8 animate-bounce">🏆</span>
                <h1 className="text-5xl font-black text-denarius-gold mb-4 drop-shadow-[0_0_15px_rgba(218,165,32,0.8)]">O JOGO ACABOU!</h1>
                <p className="text-3xl text-white mb-12">
                    <strong style={{color: winner.color}}>{winner.username}</strong> monopolizou as missões e venceu!
                </p>
                <button 
                    onClick={handleLeaveGame} 
                    className="px-8 py-4 bg-denarius-wood text-white rounded-xl font-bold text-xl hover:bg-denarius-gold hover:text-denarius-dark transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)]"
                >
                    Voltar ao Lobby
                </button>
            </div>
        );
    }

    return (
        <div className="relative w-screen h-screen overflow-hidden bg-black font-sans">
            
            {/* Viewport e Tabuleiro */}
            <div id="viewport" className={`w-full h-full relative overflow-hidden transition-all duration-700 ${gameState.status === 'waiting' ? 'blur-sm' : ''}`}>
                <div 
                    ref={boardRef}
                    className="absolute top-0 left-0"
                    style={{ 
                        width: '2500px', 
                        height: '2500px', 
                        backgroundImage: 'url(/tabuleiro.jpg)', 
                        backgroundSize: '2500px 2500px',
                        transition: 'transform 1.5s cubic-bezier(0.4, 0, 0.2, 1)', // Transição muito mais suave e cinemática
                        transformOrigin: '0 0'
                    }}
                >
                    {/* Renderização das Propriedades (Bordas) */}
                    {casasData.map((casa, idx) => {
                        const prop = gameState.properties?.[idx];
                        if (!prop) return null;
                        
                        const ownerPlayer = gameState.players.find(p => p.username === prop.owner);
                        if (!ownerPlayer) return null;

                        return (
                            <div key={`prop-${idx}`} className="absolute pointer-events-none" style={{ left: `${casa.x}px`, top: `${casa.y}px`, transform: 'translate(-50%, -50%)', zIndex: 10 }}>
                                <div 
                                    className="w-20 h-20 border-[5px] rounded-2xl shadow-lg transition-all duration-500"
                                    style={{ 
                                        borderColor: ownerPlayer.color, 
                                        boxShadow: `0 0 25px ${ownerPlayer.color}88, inset 0 0 15px ${ownerPlayer.color}44`,
                                        backgroundColor: prop.mortgaged ? '#000000aa' : `${ownerPlayer.color}22`
                                    }} 
                                />
                                {prop.mortgaged && (
                                    <div className="absolute inset-0 flex items-center justify-center text-4xl shadow-xl drop-shadow-[0_0_10px_rgba(0,0,0,1)]">
                                        🔒
                                    </div>
                                )}
                                {!prop.mortgaged && prop.level > 0 && (
                                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 flex gap-1 bg-white/80 px-2 py-1 rounded-full shadow-lg border border-black/20">
                                        {prop.level === 5 ? (
                                            <span className="text-xl leading-none">🏰</span>
                                        ) : (
                                            Array.from({ length: prop.level }).map((_, i) => (
                                                <span key={i} className="text-sm leading-none text-green-600 drop-shadow-md">⛪</span>
                                            ))
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {/* Renderização dos Peões com Visual Positions */}
                    {gameState.players.map((p, idx) => {
                        const visualPos = visualPositions[p.username] !== undefined ? visualPositions[p.username] : p.position;
                        const casa = casasData[visualPos];
                        const offset = idx * 10; // Evita sobreposição
                        
                        if (!casa) return null; // Prevenção de erro de índice

                        return (
                            <div 
                                key={p.username}
                                className={`absolute w-11 h-11 border-[3px] border-white rounded-full shadow-[0_0_15px_rgba(255,255,255,0.5)] transition-all duration-500 ease-in-out ${!p.isActive ? 'opacity-0' : 'opacity-100'}`}
                                style={{
                                    backgroundColor: p.color || '#e74c3c',
                                    left: `${casa.x + offset}px`,
                                    top: `${casa.y + offset}px`,
                                    transform: 'translate(-50%, -50%)',
                                    zIndex: 100
                                }}
                            ></div>
                        );
                    })}
                </div>
            </div>

            {/* Interface Glassmorphism Overlay */}
            <div className="absolute inset-0 pointer-events-none z-[1000] p-2 sm:p-6 flex flex-col justify-between">
                
                {/* Status Superior Esquerdo */}
                <div className="pointer-events-auto bg-white/90 backdrop-blur-md p-3 sm:p-5 rounded-2xl border-4 border-denarius-wood shadow-2xl w-[55vw] min-w-[180px] max-w-[256px]">
                    <div className="flex justify-between items-center mb-2 sm:mb-4">
                        <h2 className="text-lg sm:text-xl font-bold text-denarius-wood">Status</h2>
                        <div className="flex gap-1">
                            <button
                                onClick={toggleSound}
                                title={soundOn ? 'Silenciar sons' : 'Ativar sons'}
                                className="text-xs bg-gray-200 hover:bg-gray-300 text-gray-700 px-2 py-1 rounded transition-all"
                            >
                                {soundOn ? '🔊' : '🔇'}
                            </button>
                            <button onClick={handleLeaveGame} className="text-xs bg-red-500 text-white px-2 py-1 rounded hover:bg-red-600">Sair</button>
                        </div>
                    </div>
                    {gameState.players.map((p, idx) => (
                        <div key={p.username} className={`p-2 sm:p-3 rounded-xl mb-1 sm:mb-2 transition-all ${idx === gameState.currentTurnIndex && gameState.status === 'playing' ? 'bg-denarius-gold/20 border-2 border-denarius-gold' : 'border border-transparent'} ${!p.isActive ? 'opacity-50 grayscale' : ''}`}>
                            <p className="font-bold text-xs sm:text-sm truncate" style={{color: p.color}}>
                                {p.username} {!p.isActive && <span className="text-red-500 text-[10px] sm:text-xs ml-1">(Faliu/Desconectado)</span>}
                            </p>
                            <p className="text-base sm:text-xl text-gray-800">Saldo: <strong>D {p.money}</strong></p>
                            {p.debt > 0 && <p className="text-xs sm:text-sm font-bold text-red-600 animate-pulse">Dívida: D {p.debt}</p>}
                        </div>
                    ))}
                    {gameState.status === 'playing' && (
                        <div className="mt-2 sm:mt-4 pt-2 sm:pt-3 border-t border-gray-300">
                            <p className="text-xs sm:text-sm font-bold text-denarius-wood truncate">
                                Local Atual: {casasData[visualPositions[myPlayer?.username]]?.nome || casasData[myPlayer?.position || 0]?.nome}
                            </p>
                        </div>
                    )}
                </div>

                {/* Controles Base ou Espera */}
                {gameState.status === 'waiting' ? (
                    <div className="pointer-events-auto mx-auto bg-denarius-dark/95 backdrop-blur-md p-8 rounded-2xl border-4 border-denarius-gold shadow-[0_0_50px_rgba(218,165,32,0.3)] text-center w-11/12 max-w-md mt-auto">
                        <span className="text-6xl mb-4 block animate-bounce">⏳</span>
                        <h2 className="text-2xl font-black text-white mb-2">Aguardando Missões</h2>
                        <p className="text-gray-400 mb-6">Aguardando mais missionários entrarem na sala para iniciar.</p>
                        
                        <div className="bg-denarius-card p-4 rounded-xl border border-white/10">
                            <p className="text-3xl font-black text-denarius-gold">{gameState.players.length} / {gameState.maxPlayers}</p>
                            <p className="text-xs text-gray-400 uppercase tracking-widest mt-1">Jogadores</p>
                        </div>
                    </div>
                ) : (
                    <div className="pointer-events-auto mx-auto bg-white/95 backdrop-blur-md p-4 sm:p-6 rounded-2xl border-4 border-denarius-wood shadow-2xl text-center w-11/12 max-w-sm mt-auto">
                        <div className="text-4xl sm:text-5xl mb-2 sm:mb-4 font-black text-gray-800">
                            {gameState.lastDice ? `🎲 ${gameState.lastDice[0]} + ${gameState.lastDice[1]}` : '🎲 ?'}
                        </div>
                        {myPlayer?.debt > 0 && isMyTurn ? (
                            <>
                                <button 
                                    onClick={() => setShowDebtModal(true)}
                                    className="bg-blue-600 text-white border-none py-2 sm:py-3 px-4 sm:px-8 rounded-xl font-bold text-lg sm:text-xl cursor-pointer w-full transition-all hover:bg-blue-500 shadow-lg transform hover:-translate-y-1 mb-2 sm:mb-4"
                                >
                                    🤝 NEGOCIAR
                                </button>
                                <button 
                                    onClick={handleDeclareBankruptcy}
                                    className="bg-red-600 text-white py-2 px-6 rounded-xl font-bold w-full shadow-lg border border-red-800 hover:bg-red-700 transition-all text-sm sm:text-base"
                                >
                                    💀 DECLARAR FALÊNCIA
                                </button>
                            </>
                        ) : (
                            <>
                                <button 
                                    onClick={handleRollDice}
                                    disabled={!isMyTurn || gameState.waitingAction || !myPlayer?.isActive || isMoving}
                                    className="bg-denarius-wood disabled:bg-gray-400 text-white border-none py-2 sm:py-3 px-4 sm:px-8 rounded-xl font-bold text-lg sm:text-xl cursor-pointer w-full transition-all hover:bg-denarius-gold hover:text-denarius-dark shadow-lg transform hover:-translate-y-1"
                                >
                                    {isMyTurn ? (isMoving ? 'Andando...' : (gameState.waitingAction ? 'Ação Pendente...' : 'ROLAR DADOS')) : 'Aguarde...'}
                                </button>

                                {isMyTurn && !gameState.waitingAction && !isMoving && (
                                    <button 
                                        onClick={() => setShowTradeModal(true)}
                                        className="mt-2 sm:mt-3 bg-blue-600 text-white border-none py-2 sm:py-3 px-4 sm:px-8 rounded-xl font-bold text-lg sm:text-xl cursor-pointer w-full transition-all hover:bg-blue-500 shadow-lg transform hover:-translate-y-1"
                                    >
                                        🤝 NEGOCIAR TROCA
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                )}
            </div>

            {/* Modal de Dívida */}
            {showDebtModal && (
                <DebtModal 
                    myPlayer={myPlayer}
                    gameState={gameState}
                    onAction={(type, data) => wrapAction(type, data)}
                    onClose={() => setShowDebtModal(false)}
                    onOpenTrade={() => {
                        setShowDebtModal(false);
                        setShowTradeModal(true);
                    }}
                />
            )}

            {/* Modal de Ação (Compra de Propriedade) */}
            {gameState.waitingAction === 'buy_property' && isMyTurn && !isMoving && showActionModal && (
                <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-[2000] pointer-events-auto backdrop-blur-sm">
                    <div className="bg-denarius-dark p-8 rounded-3xl border-4 border-denarius-gold w-11/12 max-w-sm text-center transform shadow-[0_0_50px_rgba(218,165,32,0.5)]">
                        <h2 className="text-2xl font-black text-white mb-2">Expandir Missão!</h2>
                        <p className="text-gray-300 mb-6">Deseja investir em {gameState.actionData.nome}?</p>
                        {gameState.actionData.img && <img src={gameState.actionData.img} alt={gameState.actionData.nome} className="w-48 mx-auto mb-6 rounded-xl shadow-lg border border-white/20 bg-white p-1" />}
                        
                        <p className="text-3xl text-denarius-gold font-bold mb-6">D$ {gameState.actionData.preco}</p>
                        
                        <div className="flex gap-4">
                            <button onClick={() => handleAction(false)} className="flex-1 py-3 bg-red-500/20 text-red-400 rounded-xl font-bold hover:bg-red-500/40 border border-red-500/30">
                                Leilão
                            </button>
                            <button 
                                onClick={() => handleAction(true)} 
                                disabled={myPlayer?.money < gameState.actionData.preco}
                                className="flex-1 py-3 bg-green-500 text-white rounded-xl font-bold hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_15px_rgba(34,197,94,0.4)]"
                            >
                                Investir
                            </button>
                        </div>
                        {myPlayer?.money < gameState.actionData.preco && <p className="text-red-400 text-xs mt-4">Fundos Insuficientes</p>}
                    </div>
                </div>
            )}

            {/* Modal de Gerenciamento de Propriedade (Ao cair na própria casa) */}
            {gameState.waitingAction === 'manage_property' && isMyTurn && !isMoving && showActionModal && (
                <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-[2000] pointer-events-auto backdrop-blur-sm">
                    <div className="bg-denarius-dark p-8 rounded-3xl border-4 border-denarius-gold w-11/12 max-w-sm text-center transform shadow-[0_0_50px_rgba(218,165,32,0.5)]">
                        <h2 className="text-2xl font-black text-white mb-2">Gerenciar Missão</h2>
                        <p className="text-gray-300 mb-6">{gameState.actionData.nome}</p>
                        {gameState.actionData.img && <img src={gameState.actionData.img} alt={gameState.actionData.nome} className="w-48 mx-auto mb-6 rounded-xl shadow-lg border border-white/20 bg-white p-1" />}
                        
                        <div className="space-y-4">
                            {!gameState.actionData.mortgaged ? (
                                <>
                                    <button 
                                        onClick={handleMortgage}
                                        disabled={gameState.actionData.currentLevel > 0}
                                        className="w-full py-3 bg-red-500/20 text-red-400 rounded-xl font-bold hover:bg-red-500 hover:text-white border border-red-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                        title={gameState.actionData.currentLevel > 0 ? "Venda as construções antes de hipotecar." : ""}
                                    >
                                        HIPOTECAR (Ganhar D$ {gameState.actionData.valorHipoteca})
                                    </button>
                                    
                                    {gameState.actionData.custoConstrucao > 0 && hasMonopolyUI && (
                                        <div className="space-y-3">
                                            {/* Barra de nível */}
                                            <div className="bg-black/30 rounded-xl p-3 border border-white/10">
                                                <div className="flex justify-between items-center mb-2">
                                                    <span className="text-xs text-gray-400 uppercase tracking-wider font-semibold">Nível da Missão</span>
                                                    <span className="text-xs font-black text-denarius-gold">
                                                        {gameState.actionData.currentLevel === 5 ? '🏰 Base Missionária' : `${gameState.actionData.currentLevel} / 4 ⛪`}
                                                    </span>
                                                </div>
                                                <div className="flex gap-1">
                                                    {[1,2,3,4,5].map(lvl => (
                                                        <div key={lvl} className={`flex-1 h-2 rounded-full transition-all duration-500 ${
                                                            lvl <= gameState.actionData.currentLevel
                                                                ? lvl === 5 ? 'bg-purple-400 shadow-[0_0_6px_rgba(192,132,252,0.8)]'
                                                                           : 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.6)]'
                                                                : 'bg-white/15'
                                                        }`} />
                                                    ))}
                                                </div>
                                            </div>

                                            {/* Botões Construir e Vender */}
                                            <div className="grid grid-cols-2 gap-3">
                                                {/* CONSTRUIR */}
                                                <button
                                                    onClick={handleBuildHouse}
                                                    disabled={myPlayer?.money < gameState.actionData.custoConstrucao || gameState.actionData.currentLevel >= 5}
                                                    className="group relative overflow-hidden rounded-2xl border border-emerald-400/40 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200 hover:scale-[1.03] hover:shadow-[0_0_20px_rgba(52,211,153,0.5)] disabled:hover:scale-100 disabled:hover:shadow-none"
                                                    style={{background: 'linear-gradient(135deg, #065f46 0%, #047857 50%, #059669 100%)'}}
                                                >
                                                    <div className="absolute inset-0 bg-white/0 group-hover:bg-white/10 transition-all duration-200" />
                                                    <div className="relative px-3 py-3 text-center">
                                                        <div className="text-2xl mb-1">🏗️</div>
                                                        <div className="text-white font-black text-sm leading-tight">CONSTRUIR</div>
                                                        <div className="mt-1 bg-black/30 rounded-lg px-2 py-1">
                                                            <span className="text-emerald-300 font-bold text-sm">D$ {gameState.actionData.custoConstrucao}</span>
                                                        </div>
                                                    </div>
                                                </button>

                                                {/* VENDER */}
                                                <button
                                                    onClick={handleSellHouse}
                                                    disabled={gameState.actionData.currentLevel === 0}
                                                    className="group relative overflow-hidden rounded-2xl border border-orange-400/40 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200 hover:scale-[1.03] hover:shadow-[0_0_20px_rgba(251,146,60,0.5)] disabled:hover:scale-100 disabled:hover:shadow-none"
                                                    style={{background: 'linear-gradient(135deg, #7c2d12 0%, #9a3412 50%, #c2410c 100%)'}}
                                                >
                                                    <div className="absolute inset-0 bg-white/0 group-hover:bg-white/10 transition-all duration-200" />
                                                    <div className="relative px-3 py-3 text-center">
                                                        <div className="text-2xl mb-1">💰</div>
                                                        <div className="text-white font-black text-sm leading-tight">VENDER</div>
                                                        <div className="mt-1 bg-black/30 rounded-lg px-2 py-1">
                                                            <span className="text-orange-300 font-bold text-sm">+D$ {Math.floor(gameState.actionData.custoConstrucao / 2)}</span>
                                                        </div>
                                                    </div>
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </>
                            ) : (
                                <button 
                                    onClick={handleUnmortgage}
                                    disabled={myPlayer?.money < gameState.actionData.precoResgate}
                                    className="w-full py-3 bg-green-500 text-white rounded-xl font-bold hover:bg-green-600 disabled:opacity-50 transition-all"
                                >
                                    RESGATAR (Pagar D$ {gameState.actionData.precoResgate})
                                </button>
                            )}
                            
                            <button 
                                onClick={handlePassManage}
                                className="w-full py-3 bg-white/10 text-white rounded-xl font-bold hover:bg-white/20 transition-all"
                            >
                                Passar Vez
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de Carta (Milagre / Desafio) */}
            {gameState.waitingAction === 'show_card' && isMyTurn && !isMoving && showActionModal && (
                <div className="absolute inset-0 bg-black/90 flex items-center justify-center z-[3000] pointer-events-auto backdrop-blur-md">
                    <div className="perspective-1000">
                        <div className={`relative w-80 h-[450px] transition-transform duration-1000 preserve-3d cursor-pointer ${gameState.actionData ? 'rotate-y-180' : ''}`}
                             style={{ transformStyle: 'preserve-3d' }}>
                            
                            {/* Verso da Carta */}
                            <div className="absolute inset-0 backface-hidden flex flex-center rounded-3xl border-8 border-white/20 shadow-2xl"
                                 style={{ 
                                     background: gameState.actionData.tipo === 'milagre' ? 'linear-gradient(135deg, #f1c40f, #d4af37)' : 'linear-gradient(135deg, #e74c3c, #c0392b)',
                                     backfaceVisibility: 'hidden'
                                 }}>
                                <div className="text-white text-6xl font-black opacity-30 select-none">?</div>
                            </div>

                            {/* Frente da Carta */}
                            <div className="absolute inset-0 backface-hidden flex flex-col items-center justify-between p-8 rounded-3xl border-8 border-white bg-white shadow-2xl rotate-y-180"
                                 style={{ 
                                     backfaceVisibility: 'hidden',
                                     transform: 'rotateY(180deg)'
                                 }}>
                                <div className={`text-2xl font-black uppercase tracking-widest ${gameState.actionData.tipo === 'milagre' ? 'text-yellow-600' : 'text-red-600'}`}>
                                    {gameState.actionData.tipo}
                                </div>
                                
                                <div className="flex-1 flex items-center justify-center text-center">
                                    <p className="text-gray-800 text-xl font-medium leading-relaxed italic">
                                        "{gameState.actionData.texto}"
                                    </p>
                                </div>

                                <div className="w-full">
                                    <div className={`text-3xl font-black mb-6 text-center ${gameState.actionData.mod > 0 ? 'text-green-600' : 'text-red-600'}`}>
                                        {gameState.actionData.mod > 0 ? '+' : ''} D$ {Math.abs(gameState.actionData.mod)}
                                    </div>
                                    <button 
                                        onClick={handleConfirmCard}
                                        className={`w-full py-4 rounded-xl font-black text-white text-lg shadow-lg transition-transform hover:scale-105 ${gameState.actionData.tipo === 'milagre' ? 'bg-yellow-500 shadow-yellow-500/50' : 'bg-red-500 shadow-red-500/50'}`}>
                                        {gameState.actionData.tipo === 'milagre' ? 'RECEBER BÊNÇÃO' : 'ACEITAR DESAFIO'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de Prisão (Vá para a Prisão) */}
            {gameState.waitingAction === 'go_to_jail' && isMyTurn && !isMoving && showActionModal && (
                <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-[2000] pointer-events-auto backdrop-blur-sm">
                    <div className="bg-denarius-dark p-8 rounded-3xl border-4 border-red-500 w-11/12 max-w-sm text-center transform shadow-[0_0_50px_rgba(239,68,68,0.5)]">
                        <span className="text-6xl mb-4 block animate-bounce">🚨</span>
                        <h2 className="text-2xl font-black text-white mb-2">Capturado!</h2>
                        <p className="text-gray-300 mb-6">{gameState.actionData.message}</p>
                        
                        <button 
                            onClick={handleAcceptJail}
                            className="w-full py-4 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 shadow-[0_0_15px_rgba(239,68,68,0.4)] transition-all transform hover:scale-105"
                        >
                            Ir para o Xadrez
                        </button>
                    </div>
                </div>
            )}

            {/* Modal de Partida (Pass_go) */}
            {['pass_go', 'pass_go_exact', 'pass_go_stop'].includes(gameState.waitingAction) && isMyTurn && !isMoving && showActionModal && (
                <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-[2000] pointer-events-auto backdrop-blur-sm">
                    <div className="bg-denarius-dark p-8 rounded-3xl border-4 border-green-500 w-11/12 max-w-sm text-center transform shadow-[0_0_50px_rgba(34,197,94,0.5)]">
                        <span className="text-6xl mb-4 block animate-bounce">🏛️</span>
                        <h2 className="text-2xl font-black text-white mb-2">Viagem Completa!</h2>
                        <p className="text-gray-300 mb-6">Você passou pela Partida e ganhou sua recompensa.</p>
                        
                        <p className="text-3xl text-green-500 font-bold mb-6">+ D$ {gameState.actionData.amount}</p>
                        
                        <button 
                            onClick={handleAcceptPassGo}
                            className="w-full py-4 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 shadow-[0_0_15px_rgba(34,197,94,0.4)] transition-all transform hover:scale-105"
                        >
                            Receber Pagamento
                        </button>
                    </div>
                </div>
            )}

            {/* Modal de Dar Oferta */}
            {gameState.waitingAction === 'pay_rent' && isMyTurn && !isMoving && showActionModal && (
                <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-[2000] pointer-events-auto backdrop-blur-sm">
                    <div className="bg-denarius-dark p-8 rounded-3xl border-4 border-red-500 w-11/12 max-w-sm text-center transform shadow-[0_0_50px_rgba(239,68,68,0.5)]">
                        <span className="text-6xl mb-4 block animate-bounce">📜</span>
                        <h2 className="text-2xl font-black text-white mb-2">Área Privada!</h2>
                        <p className="text-gray-300 mb-6">Você está na missão de {gameState.actionData.to} em {gameState.actionData.nome}.</p>
                        
                        <p className="text-3xl text-red-500 font-bold mb-6">- D$ {gameState.actionData.rent}</p>
                        
                        <button 
                            onClick={handleAcceptRent}
                            className="w-full py-4 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 shadow-[0_0_15px_rgba(239,68,68,0.4)] transition-all transform hover:scale-105"
                        >
                            Dar Oferta
                        </button>
                    </div>
                </div>
            )}

            {/* Modal de Tributo Imperial */}
            {gameState.waitingAction === 'pay_tribute' && isMyTurn && !isMoving && showActionModal && (
                <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-[2000] pointer-events-auto backdrop-blur-sm">
                    <div className="bg-denarius-dark p-8 rounded-3xl border-4 border-red-500 w-11/12 max-w-sm text-center transform shadow-[0_0_50px_rgba(239,68,68,0.5)]">
                        <span className="text-6xl mb-4 block animate-bounce">💰</span>
                        <h2 className="text-2xl font-black text-white mb-2">Imposto Imperial</h2>
                        <p className="text-gray-300 mb-6">Você caiu na área de Tributo Imperial. Os cobradores de César chegaram.</p>
                        
                        <p className="text-3xl text-red-500 font-bold mb-6">- D$ {gameState.actionData.amount}</p>
                        
                        <button 
                            onClick={handleAcceptTribute}
                            className="w-full py-4 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 shadow-[0_0_15px_rgba(239,68,68,0.4)] transition-all transform hover:scale-105"
                        >
                            Pagar Tributo
                        </button>
                    </div>
                </div>
            )}

            {/* Modal de Leilão (visível para todos) */}
            {gameState.waitingAction === 'auction' && gameState.auctionData && !isMoving && (
                <AuctionModal 
                    auctionData={gameState.auctionData}
                    players={gameState.players}
                    myMoney={myPlayer?.money || 0}
                    onBid={handleBid}
                />
            )}

            {/* Modal de Elaboração de Troca (Aberto pelo proposer) */}
            {showTradeModal && isMyTurn && !gameState.waitingAction && (
                <TradeModal 
                    myPlayer={myPlayer}
                    allPlayers={gameState.players}
                    gameState={gameState}
                    onProposeTrade={handleProposeTrade}
                    onClose={() => setShowTradeModal(false)}
                />
            )}

            {/* Modal de Aceitação de Troca (Visível para o Target) */}
            {gameState.waitingAction === 'review_trade' && !isMoving && (
                <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-[2500] pointer-events-auto backdrop-blur-sm">
                    {gameState.actionData.target === myPlayer.username ? (
                        <div className="bg-denarius-dark p-8 rounded-3xl border-4 border-blue-500 w-11/12 max-w-lg text-center transform shadow-[0_0_50px_rgba(59,130,246,0.5)] text-white">
                            <span className="text-6xl mb-4 block animate-pulse">🤝</span>
                            <h2 className="text-3xl font-black mb-2 text-blue-400">Proposta de Negócio!</h2>
                            <p className="text-gray-300 mb-6"><strong>{gameState.actionData.proposer}</strong> quer fazer uma troca com você.</p>
                            
                            <div className="grid grid-cols-2 gap-4 text-left bg-black/30 p-4 rounded-xl mb-6">
                                <div>
                                    <h4 className="text-green-400 font-bold mb-2">Você Recebe:</h4>
                                    <p className="text-sm">Dinheiro: D$ {gameState.actionData.offerMoney}</p>
                                    <ul className="text-sm list-disc pl-4 text-gray-300">
                                        {(gameState.actionData.offerProperties || []).map(idx => (
                                            <li key={idx}>{casasData[idx].nome}</li>
                                        ))}
                                    </ul>
                                </div>
                                <div>
                                    <h4 className="text-red-400 font-bold mb-2">Você Entrega:</h4>
                                    <p className="text-sm">Dinheiro: D$ {gameState.actionData.wantMoney}</p>
                                    <ul className="text-sm list-disc pl-4 text-gray-300">
                                        {(gameState.actionData.wantProperties || []).map(idx => (
                                            <li key={idx}>{casasData[idx].nome}</li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                            
                            <div className="flex gap-4">
                                <button 
                                    onClick={handleDeclineTrade}
                                    className="flex-1 py-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 shadow-[0_0_15px_rgba(239,68,68,0.4)] transition-all"
                                >
                                    Recusar
                                </button>
                                <button 
                                    onClick={handleAcceptTrade}
                                    className="flex-1 py-3 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 shadow-[0_0_15px_rgba(34,197,94,0.4)] transition-all"
                                >
                                    Aceitar Negócio
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="bg-black/80 px-6 py-3 rounded-full text-white font-bold border border-white/20">
                            ⏳ Aguardando {gameState.actionData.target} revisar a proposta de {gameState.actionData.proposer}...
                        </div>
                    )}
                </div>
            )}

            {/* Loading para os outros jogadores durante ação normal */}
            {['buy_property', 'show_card', 'manage_property', 'go_to_jail', 'pass_go', 'pass_go_stop', 'pass_go_exact', 'pay_rent', 'pay_tribute'].includes(gameState.waitingAction) && !isMyTurn && !isMoving && showActionModal && (
                <div className="absolute bottom-32 left-1/2 -translate-x-1/2 bg-black/80 px-6 py-3 rounded-full text-white font-bold border border-white/20 z-[1500]">
                    ⏳ Aguardando decisão de {gameState.players[gameState.currentTurnIndex]?.username}...
                </div>
            )}

            {/* Painel de Logs */}
            {gameState.status === 'playing' && (
                <div className="absolute top-6 right-6 pointer-events-auto bg-black/80 backdrop-blur-md p-4 rounded-2xl border border-white/10 w-80 max-h-64 overflow-y-auto hidden md:block z-[1000]">
                    <h3 className="text-white font-bold mb-3 flex items-center gap-2">📜 Diário Missionário</h3>
                    <div className="flex flex-col gap-2">
                        {gameState.logs?.map((log, idx) => (
                            <p key={idx} className="text-xs text-gray-300 border-b border-white/5 pb-2 last:border-0">{log}</p>
                        ))}
                    </div>
                </div>
            )}

        </div>
    );
}
