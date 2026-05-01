import React, { useState } from 'react';
import { casasData } from '../game/data';

export default function TradeModal({ myPlayer, allPlayers, gameState, onProposeTrade, onClose }) {
    const [targetUsername, setTargetUsername] = useState('');
    const [offerProperties, setOfferProperties] = useState([]);
    const [offerMoney, setOfferMoney] = useState(0);
    const [wantProperties, setWantProperties] = useState([]);
    const [wantMoney, setWantMoney] = useState(0);

    const targetPlayer = allPlayers.find(p => p.username === targetUsername);

    const getPropertiesForPlayer = (username) => {
        const props = [];
        for (let idx in gameState.properties) {
            const p = gameState.properties[idx];
            if (p.owner === username) {
                props.push({ idx: parseInt(idx), ...p, nome: casasData[idx].nome });
            }
        }
        return props;
    };

    const myProps = getPropertiesForPlayer(myPlayer.username);
    const targetProps = targetPlayer ? getPropertiesForPlayer(targetUsername) : [];

    // Filtra propriedades que têm construções (nível > 0) para não deixar selecionar
    const canTrade = (prop) => prop.level === 0;

    const toggleOffer = (idx) => {
        setOfferProperties(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx]);
    };

    const toggleWant = (idx) => {
        setWantProperties(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx]);
    };

    const handleSubmit = () => {
        if (!targetUsername) return;
        onProposeTrade({
            targetUsername,
            offerProperties,
            offerMoney: Number(offerMoney) || 0,
            wantProperties,
            wantMoney: Number(wantMoney) || 0
        });
    };

    return (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-[2500] p-4 backdrop-blur-sm">
            <div className="bg-denarius-dark p-6 rounded-3xl border-4 border-denarius-gold w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-3xl font-black text-white">🤝 Mercado Paralelo</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl font-bold">&times;</button>
                </div>

                <div className="mb-6">
                    <label className="text-denarius-gold font-bold block mb-2">Com quem deseja negociar?</label>
                    <select 
                        className="w-full p-3 rounded-xl bg-black text-white border border-gray-600 focus:border-denarius-gold outline-none"
                        value={targetUsername}
                        onChange={(e) => {
                            setTargetUsername(e.target.value);
                            setWantProperties([]);
                        }}
                    >
                        <option value="">Selecione um jogador...</option>
                        {allPlayers.filter(p => p.isActive && p.username !== myPlayer.username).map(p => (
                            <option key={p.username} value={p.username}>{p.username}</option>
                        ))}
                    </select>
                </div>

                {targetPlayer && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        {/* O que eu dou */}
                        <div className="bg-white/5 p-4 rounded-xl border border-white/10">
                            <h3 className="text-xl font-bold text-red-400 mb-4 text-center">O que eu ofereço</h3>
                            
                            <div className="mb-4">
                                <label className="text-sm text-gray-400 block mb-1">Oferecer Dinheiro (D$)</label>
                                <input 
                                    type="number" 
                                    min="0" 
                                    max={myPlayer.money}
                                    value={offerMoney}
                                    onChange={(e) => setOfferMoney(e.target.value)}
                                    className="w-full p-2 rounded bg-black text-white border border-gray-600"
                                />
                                <span className="text-xs text-gray-500">Saldo atual: D$ {myPlayer.money}</span>
                            </div>

                            <div className="space-y-2 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
                                <label className="text-sm text-gray-400 block mb-1">Oferecer Propriedades</label>
                                {myProps.length === 0 && <p className="text-xs text-gray-500">Nenhuma propriedade.</p>}
                                {myProps.map(prop => {
                                    const disabled = !canTrade(prop);
                                    return (
                                        <div key={prop.idx} className={`flex items-center gap-2 p-2 rounded bg-black/50 border border-white/5 ${disabled ? 'opacity-50' : 'cursor-pointer hover:bg-white/10'}`} onClick={() => !disabled && toggleOffer(prop.idx)}>
                                            <input type="checkbox" checked={offerProperties.includes(prop.idx)} readOnly disabled={disabled} className="cursor-pointer" />
                                            <div className="flex flex-col">
                                                <span className="text-white text-sm font-bold">{prop.nome}</span>
                                                {disabled && <span className="text-red-400 text-xs">Tem construções (venda primeiro)</span>}
                                                {prop.mortgaged && <span className="text-yellow-500 text-xs">Hipotecada</span>}
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>

                        {/* O que eu quero */}
                        <div className="bg-white/5 p-4 rounded-xl border border-white/10">
                            <h3 className="text-xl font-bold text-green-400 mb-4 text-center">O que eu quero de {targetPlayer.username}</h3>
                            
                            <div className="mb-4">
                                <label className="text-sm text-gray-400 block mb-1">Pedir Dinheiro (D$)</label>
                                <input 
                                    type="number" 
                                    min="0" 
                                    max={targetPlayer.money}
                                    value={wantMoney}
                                    onChange={(e) => setWantMoney(e.target.value)}
                                    className="w-full p-2 rounded bg-black text-white border border-gray-600"
                                />
                            </div>

                            <div className="space-y-2 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
                                <label className="text-sm text-gray-400 block mb-1">Pedir Propriedades</label>
                                {targetProps.length === 0 && <p className="text-xs text-gray-500">Nenhuma propriedade.</p>}
                                {targetProps.map(prop => {
                                    const disabled = !canTrade(prop);
                                    return (
                                        <div key={prop.idx} className={`flex items-center gap-2 p-2 rounded bg-black/50 border border-white/5 ${disabled ? 'opacity-50' : 'cursor-pointer hover:bg-white/10'}`} onClick={() => !disabled && toggleWant(prop.idx)}>
                                            <input type="checkbox" checked={wantProperties.includes(prop.idx)} readOnly disabled={disabled} className="cursor-pointer" />
                                            <div className="flex flex-col">
                                                <span className="text-white text-sm font-bold">{prop.nome}</span>
                                                {disabled && <span className="text-red-400 text-xs">Tem construções</span>}
                                                {prop.mortgaged && <span className="text-yellow-500 text-xs">Hipotecada</span>}
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    </div>
                )}

                {targetPlayer && (
                    <button 
                        onClick={handleSubmit}
                        disabled={offerMoney > myPlayer.money || wantMoney > targetPlayer.money}
                        className="mt-6 w-full py-4 bg-denarius-gold text-denarius-dark rounded-xl font-black text-xl hover:bg-yellow-400 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                    >
                        Enviar Proposta
                    </button>
                )}
            </div>
        </div>
    );
}
