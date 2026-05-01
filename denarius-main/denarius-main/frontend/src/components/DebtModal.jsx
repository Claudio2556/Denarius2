import React from 'react';
import { casasData, tabelaAluguel } from '../game/data';

export default function DebtModal({ myPlayer, gameState, onAction, onClose, onOpenTrade }) {
    const getPropertiesForPlayer = (username) => {
        const props = [];
        for (let idx in gameState.properties) {
            const p = gameState.properties[idx];
            if (p.owner === username) {
                props.push({ idx: parseInt(idx), ...p, nome: casasData[idx].nome, casa: casasData[idx] });
            }
        }
        return props;
    };

    const myProps = getPropertiesForPlayer(myPlayer.username);
    const totalConstructions = myProps.reduce((sum, prop) => sum + (prop.level || 0), 0);

    const handleSellHouse = (idx) => {
        onAction('sell_house_free', { casaIndex: idx });
    };

    const handleMortgage = (idx) => {
        onAction('mortgage_free', { casaIndex: idx });
    };

    return (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-[2500] p-4 backdrop-blur-sm">
            <div className="bg-denarius-dark p-6 rounded-3xl border-4 border-red-500 w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-[0_0_50px_rgba(239,68,68,0.3)]">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-3xl font-black text-white">⚖️ Acerto de Contas</h2>
                    {myPlayer.debt <= 0 && (
                        <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl font-bold">&times;</button>
                    )}
                </div>

                <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 mb-6 text-center">
                    <h3 className="text-red-400 font-bold mb-1">Dívida Pendente</h3>
                    <p className="text-4xl font-black text-red-500">D$ {myPlayer.debt}</p>
                    <p className="text-gray-400 mt-2 text-sm">Credor: {myPlayer.creditor === 'bank' ? 'Banco' : myPlayer.creditor}</p>
                    <p className="text-gray-400 text-sm">Seu saldo atual: D$ {myPlayer.money}</p>
                </div>

                {totalConstructions > 0 && (
                    <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4 mb-6">
                        <p className="text-yellow-400 text-sm font-bold text-center">
                            ⚠️ Você deve vender suas construções antes de poder hipotecar ou negociar propriedades!
                        </p>
                    </div>
                )}

                <div className="space-y-4 mb-6">
                    <h3 className="text-xl font-bold text-white">Suas Propriedades</h3>
                    {myProps.length === 0 && <p className="text-gray-500 text-center">Você não possui propriedades para levantar fundos.</p>}
                    
                    {myProps.map(prop => {
                        const tAluguel = tabelaAluguel[prop.casa.idTabela];
                        const canSellHouse = prop.level > 0;
                        // Pode hipotecar se não houver construções NA PROPRIEDADE e se não houver NENHUMA CONSTRUÇÃO no jogador inteiro (regra mais estrita do Monopoly, ou pelo menos nesta propriedade). 
                        // A regra do Monopoly diz que construções do GRUPO DE COR devem ser vendidas. Aqui exigiremos que as construções da PRÓPRIA propriedade sejam 0 para hipotecar. Mas o prompt diz "vender obrigatoriamente suas construções... seguindo ordem". 
                        // Vamos habilitar hipoteca apenas se totalConstructions === 0
                        const canMortgage = prop.level === 0 && !prop.mortgaged && totalConstructions === 0;

                        return (
                            <div key={prop.idx} className="flex flex-col sm:flex-row justify-between items-center p-3 rounded-xl bg-black/50 border border-white/5 gap-2">
                                <div className="flex-1">
                                    <span className="text-white font-bold block">{prop.nome}</span>
                                    {prop.mortgaged && <span className="text-red-500 text-xs">Hipotecada</span>}
                                    {!prop.mortgaged && prop.level > 0 && <span className="text-green-400 text-xs">{prop.level === 5 ? 'Base Missionária' : `${prop.level} Igreja(s)`}</span>}
                                </div>
                                <div className="flex gap-2">
                                    {canSellHouse && (
                                        <button 
                                            onClick={() => handleSellHouse(prop.idx)}
                                            className="px-3 py-1 bg-orange-600 hover:bg-orange-500 text-white rounded text-sm font-bold"
                                        >
                                            Vender Construção (+D$ {Math.floor(tAluguel?.custoConstrucao / 2)})
                                        </button>
                                    )}
                                    {canMortgage && (
                                        <button 
                                            onClick={() => handleMortgage(prop.idx)}
                                            className="px-3 py-1 bg-red-600 hover:bg-red-500 text-white rounded text-sm font-bold"
                                        >
                                            Hipotecar (+D$ {tAluguel?.hipoteca})
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="flex flex-col gap-3">
                    <button 
                        onClick={onOpenTrade}
                        disabled={totalConstructions > 0}
                        className="w-full py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-500 disabled:opacity-50 transition-all"
                    >
                        🤝 Vender Propriedades para Jogadores
                    </button>
                    {totalConstructions > 0 && (
                        <p className="text-xs text-center text-gray-500">Venda suas construções primeiro.</p>
                    )}
                </div>
            </div>
        </div>
    );
}
