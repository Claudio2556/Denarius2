import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';
import { listenToRoomsList, createRoom, joinRoom, deleteRoom, clearOldRooms, clearAllRooms } from '../services/firebaseService';

export default function Lobby() {
    const { token, user } = useAuth();
    const navigate = useNavigate();
    const [rooms, setRooms] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    
    // Modal state: Criar Sala
    const [showModal, setShowModal] = useState(false);
    const [newRoomName, setNewRoomName] = useState('');
    const [maxPlayers, setMaxPlayers] = useState(4);
    const [isPrivate, setIsPrivate] = useState(false);
    const [roomPassword, setRoomPassword] = useState('');

    // Modal state: Entrar em Sala Privada
    const [showPasswordModal, setShowPasswordModal] = useState(false);
    const [targetRoomId, setTargetRoomId] = useState('');
    const [joinPassword, setJoinPassword] = useState('');

    useEffect(() => {
        const unsubscribe = listenToRoomsList((data) => {
            setRooms(data);
            setLoading(false);
        });
        return () => unsubscribe();
    }, []);

    const fetchRooms = () => {
        // Agora atualiza em tempo real automaticamente pelo listener
        toast.success("As salas estão sincronizadas em tempo real!");
    };

    const handleCreateRoom = async (e) => {
        e.preventDefault();
        try {
            const roomId = await createRoom(newRoomName, maxPlayers, user?.username || 'Anônimo', isPrivate, roomPassword);
            setShowModal(false);
            setNewRoomName('');
            setRoomPassword('');
            setMaxPlayers(4);
            setIsPrivate(false);
            toast.success(`Sala criada! Boa sorte.`);
            navigate(`/game/${roomId}`);
        } catch (err) {
            toast.error('Erro ao criar sala: ' + err.message);
        }
    };

    const attemptJoinRoom = async (roomId, isPrivateRoom) => {
        if (isPrivateRoom) {
            setTargetRoomId(roomId);
            setJoinPassword('');
            setShowPasswordModal(true);
        } else {
            executeJoinRoom(roomId, null);
        }
    };

    const executeJoinRoom = async (roomId, password) => {
        try {
            await joinRoom(roomId, user?.username || 'Anônimo', password);
            toast.success('Entrou na sala!');
            navigate(`/game/${roomId}`);
        } catch (err) {
            toast.error(err.message || 'Erro ao entrar na sala');
        }
    };

    const handlePasswordSubmit = (e) => {
        e.preventDefault();
        setShowPasswordModal(false);
        executeJoinRoom(targetRoomId, joinPassword);
    };

    const handleDeleteRoom = async (roomId) => {
        if (!window.confirm('Deseja excluir esta sala?')) return;
        try {
            await deleteRoom(roomId);
            toast.success('Sala excluída!');
        } catch (err) {
            toast.error('Erro ao excluir: ' + err.message);
        }
    };

    const handleClearRooms = async () => {
        if (!window.confirm('Isso vai apagar TODAS as salas do lobby. Confirmar?')) return;
        try {
            await clearAllRooms();
            toast.success('Lobby limpo com sucesso!');
        } catch (err) {
            toast.error('Erro ao limpar: ' + err.message);
        }
    };

    return (
        <div className="min-h-screen bg-denarius-dark p-8 relative overflow-hidden">
            <div className="absolute top-[-10%] right-[-10%] w-96 h-96 bg-denarius-gold/10 rounded-full blur-[100px]"></div>

            <div className="max-w-6xl mx-auto relative z-10">
                <nav className="flex flex-col sm:flex-row justify-between items-center gap-4 sm:gap-0 mb-8 sm:mb-12 bg-denarius-card/50 backdrop-blur-md p-4 rounded-2xl border border-white/5">
                    <div className="text-center sm:text-left">
                        <h1 className="text-2xl font-black text-denarius-gold tracking-widest">LOBBY</h1>
                        <p className="text-gray-400 text-sm">Bem-vindo(a), {user?.username}</p>
                    </div>
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 sm:gap-4 w-full sm:w-auto">
                        <button 
                            onClick={() => navigate('/account')}
                            className="px-2 sm:px-6 py-2 bg-denarius-dark border border-white/10 text-gray-300 rounded-lg hover:text-white transition-all text-sm sm:text-base"
                        >
                            Minha Conta
                        </button>
                        <button 
                            onClick={handleClearRooms}
                            title="Remove salas finalizadas e vazias"
                            className="px-2 sm:px-6 py-2 bg-red-900/40 border border-red-500/40 text-red-300 rounded-lg hover:bg-red-800/50 hover:text-red-200 transition-all flex justify-center items-center gap-1 sm:gap-2 text-sm sm:text-base"
                        >
                            <span>🗑️</span> <span className="hidden sm:inline">Limpar Salas</span><span className="sm:hidden">Limpar</span>
                        </button>
                        <button 
                            onClick={fetchRooms}
                            className="px-2 sm:px-6 py-2 bg-denarius-dark border border-denarius-gold/30 text-denarius-gold rounded-lg hover:bg-denarius-gold/10 transition-all flex justify-center items-center gap-1 sm:gap-2 text-sm sm:text-base"
                        >
                            <span>↻</span> Atualizar
                        </button>
                        <button 
                            onClick={() => setShowModal(true)}
                            className="px-2 sm:px-6 py-2 bg-denarius-gold text-denarius-dark rounded-lg font-bold hover:bg-yellow-400 transition-all shadow-[0_0_15px_rgba(218,165,32,0.3)] text-sm sm:text-base whitespace-nowrap"
                        >
                            + Criar Sala
                        </button>
                    </div>
                </nav>

                <div className="bg-denarius-card/40 backdrop-blur-md p-8 rounded-3xl border border-white/5 min-h-[500px]">
                    <h2 className="text-xl font-bold text-gray-300 mb-6 flex items-center gap-2">
                        <span className="w-8 h-1 bg-denarius-success rounded-full"></span>
                        Salas Disponíveis para Missão
                    </h2>

                    {loading ? (
                        <p className="text-gray-400 text-center py-10">Buscando salas...</p>
                    ) : error ? (
                        <p className="text-red-400 text-center py-10">{error}</p>
                    ) : rooms.length === 0 ? (
                        <div className="text-center py-20">
                            <span className="text-6xl mb-4 block">🗺️</span>
                            <p className="text-gray-400 text-lg">Nenhuma sala ativa no momento.</p>
                            <p className="text-gray-500 text-sm mt-2">Crie a sua própria sala e convide outros missionários!</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {rooms.map(room => (
                                <div key={room.id} className="bg-gradient-to-br from-denarius-dark/80 to-denarius-dark p-6 rounded-2xl border border-white/10 hover:border-denarius-gold/50 transition-all group">
                                    <div className="flex justify-between items-start mb-4">
                                        <h3 className="text-xl font-black text-white group-hover:text-denarius-gold transition-colors">{room.name}</h3>
                                        <div className="flex gap-2">
                                            {room.status === 'playing' && (
                                                <span className="bg-yellow-500/20 text-yellow-300 text-xs px-2 py-1 rounded border border-yellow-500/30 font-bold animate-pulse">Em Andamento 🎲</span>
                                            )}
                                            {room.status === 'finished' && (
                                                <span className="bg-gray-500/20 text-gray-400 text-xs px-2 py-1 rounded border border-gray-500/30">Finalizada ✅</span>
                                            )}
                                            {room.status === 'waiting' && (
                                                <span className="bg-denarius-wood/20 text-denarius-gold text-xs px-2 py-1 rounded border border-denarius-gold/30">
                                                    👥 {room.playersCount}/{room.maxPlayers} Jogadores
                                                </span>
                                            )}
                                            {room.isPrivate ? (
                                                <span className="bg-red-500/20 text-red-300 text-xs px-2 py-1 rounded border border-red-500/30">Privada 🔒</span>
                                            ) : (
                                                <span className="bg-green-500/20 text-green-300 text-xs px-2 py-1 rounded border border-green-500/30">Pública 🌍</span>
                                            )}
                                        </div>
                                    </div>
                                    <p className="text-sm text-gray-400 mb-6">Criador: <span className="text-gray-200">{room.host}</span></p>
                                    
                                    <div className="flex gap-2">
                                        {room.status === 'playing' ? (
                                            <button 
                                                disabled
                                                className="flex-1 py-3 bg-gray-600/50 text-gray-400 rounded-xl font-bold cursor-not-allowed flex items-center justify-center gap-2"
                                            >
                                                Sala em Jogo 🚫
                                            </button>
                                        ) : room.status === 'finished' ? (
                                            <button
                                                disabled
                                                className="flex-1 py-3 bg-gray-700/50 text-gray-500 rounded-xl font-bold cursor-not-allowed"
                                            >
                                                Finalizada
                                            </button>
                                        ) : (
                                            <button 
                                                onClick={() => attemptJoinRoom(room.id, room.isPrivate)}
                                                className="flex-1 py-3 bg-denarius-wood hover:bg-denarius-wood/80 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2"
                                            >
                                                {room.isPrivate ? '🔒 Entrar' : 'Entrar'} <span>➔</span>
                                            </button>
                                        )}
                                        
                                        {room.host === user?.username && (
                                            <button 
                                                onClick={() => handleDeleteRoom(room.id)}
                                                className="px-4 py-3 bg-red-500/20 hover:bg-red-500/40 border border-red-500/50 text-red-300 rounded-xl font-bold transition-all"
                                                title="Excluir Sala"
                                            >
                                                🗑️
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Modal Criar Sala */}
            {showModal && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-denarius-card border border-denarius-gold/30 p-8 rounded-3xl w-full max-w-md shadow-2xl">
                        <h2 className="text-2xl font-black text-white mb-6">Criar Nova Sala</h2>
                        <form onSubmit={handleCreateRoom} className="space-y-4">
                            <div>
                                <label className="text-xs font-semibold text-gray-400 uppercase">Nome da Sala</label>
                                <input 
                                    type="text" 
                                    required
                                    value={newRoomName}
                                    onChange={e => setNewRoomName(e.target.value)}
                                    className="w-full bg-denarius-dark/60 border border-white/10 rounded-xl px-4 py-3 text-white mt-1"
                                    placeholder="Ex: Missão Antioquia"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-gray-400 uppercase">Quantidade de Jogadores</label>
                                <select 
                                    value={maxPlayers}
                                    onChange={e => setMaxPlayers(parseInt(e.target.value))}
                                    className="w-full bg-denarius-dark/60 border border-white/10 rounded-xl px-4 py-3 text-white mt-1 appearance-none focus:ring-2 focus:ring-denarius-gold/50"
                                >
                                    <option value={2}>2 Jogadores</option>
                                    <option value={3}>3 Jogadores</option>
                                    <option value={4}>4 Jogadores</option>
                                </select>
                            </div>
                            <div className="flex items-center gap-2 mt-4 mb-2">
                                <input 
                                    type="checkbox" 
                                    id="isPrivate"
                                    checked={isPrivate}
                                    onChange={e => setIsPrivate(e.target.checked)}
                                    className="w-5 h-5 accent-denarius-gold"
                                />
                                <label htmlFor="isPrivate" className="text-gray-300 font-semibold cursor-pointer">Sala Privada (com senha)</label>
                            </div>
                            
                            {isPrivate && (
                                <div>
                                    <label className="text-xs font-semibold text-gray-400 uppercase">Senha da Sala</label>
                                    <input 
                                        type="password" 
                                        required
                                        value={roomPassword}
                                        onChange={e => setRoomPassword(e.target.value)}
                                        className="w-full bg-denarius-dark/60 border border-red-500/30 rounded-xl px-4 py-3 text-white mt-1"
                                        placeholder="Digite uma senha..."
                                    />
                                </div>
                            )}

                            <div className="flex gap-3 mt-8">
                                <button 
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    className="flex-1 py-3 bg-transparent border border-white/20 text-white rounded-xl font-bold hover:bg-white/5 transition-all"
                                >
                                    Cancelar
                                </button>
                                <button 
                                    type="submit"
                                    className="flex-1 py-3 bg-denarius-gold text-denarius-dark rounded-xl font-bold hover:bg-yellow-400 transition-all"
                                >
                                    Criar e Entrar
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Entrar em Sala Privada */}
            {showPasswordModal && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-denarius-card border border-denarius-gold/30 p-8 rounded-3xl w-full max-w-sm shadow-2xl">
                        <h2 className="text-2xl font-black text-white mb-2">Sala Privada</h2>
                        <p className="text-gray-400 text-sm mb-6">Esta sala requer uma senha para acessar.</p>
                        <form onSubmit={handlePasswordSubmit} className="space-y-4">
                            <div>
                                <input 
                                    type="password" 
                                    required
                                    autoFocus
                                    value={joinPassword}
                                    onChange={e => setJoinPassword(e.target.value)}
                                    className="w-full bg-denarius-dark/60 border border-white/10 rounded-xl px-4 py-3 text-white mt-1"
                                    placeholder="Senha da sala"
                                />
                            </div>
                            <div className="flex gap-3 mt-8">
                                <button 
                                    type="button"
                                    onClick={() => setShowPasswordModal(false)}
                                    className="flex-1 py-3 bg-transparent border border-white/20 text-white rounded-xl font-bold hover:bg-white/5 transition-all"
                                >
                                    Cancelar
                                </button>
                                <button 
                                    type="submit"
                                    className="flex-1 py-3 bg-denarius-gold text-denarius-dark rounded-xl font-bold hover:bg-yellow-400 transition-all"
                                >
                                    Acessar
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
