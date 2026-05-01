import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';

export default function Account() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    const handleLogout = () => {
        logout();
        navigate('/');
    };

    return (
        <div className="min-h-screen bg-denarius-dark p-8 relative overflow-hidden">
            {/* Decorações de fundo */}
            <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-denarius-gold/10 rounded-full blur-[100px]"></div>
            <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-denarius-wood/20 rounded-full blur-[120px]"></div>

            <div className="max-w-4xl mx-auto relative z-10">
                {/* Header Navbar */}
                <nav className="flex justify-between items-center mb-12 bg-denarius-card/50 backdrop-blur-md p-4 rounded-2xl border border-white/5">
                    <h1 className="text-2xl font-black text-denarius-gold tracking-widest">DENARIUS</h1>
                    <div className="flex gap-4">
                        <button 
                            onClick={() => navigate('/lobby')}
                            className="px-6 py-2 bg-denarius-dark border border-denarius-gold/30 text-denarius-gold rounded-lg font-bold hover:bg-denarius-gold hover:text-denarius-dark transition-all"
                        >
                            Ir para o Lobby
                        </button>
                        <button 
                            onClick={handleLogout}
                            className="px-6 py-2 bg-red-500/10 border border-red-500/30 text-red-400 rounded-lg font-bold hover:bg-red-500 hover:text-white transition-all"
                        >
                            Sair da Conta
                        </button>
                    </div>
                </nav>

                {/* Account Card */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                    {/* Perfil */}
                    <div className="md:col-span-1 bg-gradient-to-b from-denarius-card to-denarius-dark p-8 rounded-3xl border border-white/10 text-center shadow-xl">
                        <div className="w-32 h-32 mx-auto bg-gradient-to-tr from-denarius-wood to-denarius-gold rounded-full p-1 mb-6 shadow-[0_0_30px_rgba(218,165,32,0.3)]">
                            <div className="w-full h-full bg-denarius-dark rounded-full flex items-center justify-center text-5xl">
                                🧑‍💼
                            </div>
                        </div>
                        <h2 className="text-3xl font-black text-white mb-1">{user?.username}</h2>
                        <p className="text-denarius-gold/70 font-semibold tracking-wider text-sm uppercase">Missionário Nível 1</p>
                    </div>

                    {/* Estatísticas */}
                    <div className="md:col-span-2 bg-denarius-card/40 backdrop-blur-md p-8 rounded-3xl border border-white/5">
                        <h3 className="text-xl font-bold text-gray-300 mb-6 flex items-center gap-2">
                            <span className="w-8 h-1 bg-denarius-gold rounded-full"></span>
                            Estatísticas da Jornada
                        </h3>
                        
                        <div className="grid grid-cols-2 gap-4">
                            <div className="bg-denarius-dark/50 p-6 rounded-2xl border border-white/5 flex flex-col justify-center">
                                <p className="text-gray-400 text-sm font-semibold uppercase tracking-wider mb-1">Partidas Jogadas</p>
                                <p className="text-4xl font-black text-white">0</p>
                            </div>
                            <div className="bg-denarius-dark/50 p-6 rounded-2xl border border-white/5 flex flex-col justify-center">
                                <p className="text-gray-400 text-sm font-semibold uppercase tracking-wider mb-1">Vitórias</p>
                                <p className="text-4xl font-black text-denarius-success">0</p>
                            </div>
                            <div className="bg-denarius-dark/50 p-6 rounded-2xl border border-white/5 flex flex-col justify-center">
                                <p className="text-gray-400 text-sm font-semibold uppercase tracking-wider mb-1">Dínamo Acumulado</p>
                                <p className="text-4xl font-black text-denarius-gold">D 0</p>
                            </div>
                            <div className="bg-denarius-dark/50 p-6 rounded-2xl border border-white/5 flex flex-col justify-center">
                                <p className="text-gray-400 text-sm font-semibold uppercase tracking-wider mb-1">Igrejas Edificadas</p>
                                <p className="text-4xl font-black text-blue-400">0</p>
                            </div>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
}
