import { useState, useEffect } from 'react';

/**
 * Modal de Leilão — exibido para TODOS os jogadores simultaneamente.
 * Mostra a propriedade em disputa, o lance atual, quem está vencendo
 * e um cronômetro regressivo em tempo real.
 */
export default function AuctionModal({ auctionData, players, myMoney, onBid }) {
    const [timeLeft, setTimeLeft] = useState(0);

    useEffect(() => {
        const calcTime = () => {
            const remaining = Math.max(0, Math.ceil((auctionData.endsAt - Date.now()) / 1000));
            setTimeLeft(remaining);
        };

        calcTime();
        const interval = setInterval(calcTime, 500);
        return () => clearInterval(interval);
    }, [auctionData.endsAt]);

    const nextBid = (auctionData.currentBid || 0) + 10;
    const canBid = myMoney >= nextBid;
    const isWinning = auctionData.highestBidder === players.find(p => myMoney === p.money)?.username;

    const timerColor = timeLeft <= 5 ? 'text-red-400' : timeLeft <= 10 ? 'text-yellow-400' : 'text-green-400';

    return (
        <div className="absolute inset-0 bg-black/90 flex items-center justify-center z-[2500] pointer-events-auto backdrop-blur-md">
            <div className="bg-denarius-dark border-4 border-denarius-gold rounded-3xl p-8 max-w-md w-full mx-4 shadow-[0_0_60px_rgba(218,165,32,0.4)] text-center">

                {/* Header */}
                <div className="flex items-center justify-center gap-3 mb-6">
                    <span className="text-3xl">🔨</span>
                    <h2 className="text-2xl font-black text-white">Leilão Aberto!</h2>
                </div>

                {/* Propriedade */}
                <p className="text-gray-300 mb-4 text-lg">{auctionData.nome}</p>
                {auctionData.img && (
                    <img
                        src={auctionData.img}
                        alt={auctionData.nome}
                        className="w-40 mx-auto mb-6 rounded-xl shadow-lg border border-white/20 bg-white p-1"
                    />
                )}

                {/* Lance Atual */}
                <div className="bg-white/5 rounded-2xl p-4 mb-6 border border-white/10">
                    <p className="text-gray-400 text-sm mb-1">Lance Atual</p>
                    <p className="text-4xl font-black text-denarius-gold">
                        D$ {auctionData.currentBid || 0}
                    </p>
                    {auctionData.highestBidder ? (
                        <p className="text-green-400 text-sm mt-2 font-bold">
                            🏆 Vencendo: {auctionData.highestBidder}
                        </p>
                    ) : (
                        <p className="text-gray-400 text-sm mt-2">Nenhum lance ainda</p>
                    )}
                </div>

                {/* Cronômetro */}
                <div className={`text-5xl font-black mb-6 tabular-nums transition-colors ${timerColor}`}>
                    {String(timeLeft).padStart(2, '0')}s
                    <p className="text-sm font-normal text-gray-400 mt-1">Tempo restante</p>
                </div>

                {/* Botão de Lance */}
                <button
                    onClick={onBid}
                    disabled={!canBid}
                    className="w-full py-4 bg-denarius-gold text-denarius-dark font-black text-xl rounded-2xl hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition-all transform hover:scale-105 shadow-[0_0_20px_rgba(218,165,32,0.5)] disabled:shadow-none"
                >
                    {canBid ? `DAR LANCE — D$ ${nextBid}` : `SALDO INSUFICIENTE`}
                </button>

                {/* Participantes */}
                <div className="mt-4 flex justify-center gap-3">
                    {players.map(p => (
                        <div key={p.username} className={`flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border ${auctionData.highestBidder === p.username ? 'border-green-400 text-green-400 bg-green-400/10' : 'border-white/10 text-gray-400'}`}>
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                            {p.username}
                        </div>
                    ))}
                </div>

            </div>
        </div>
    );
}
