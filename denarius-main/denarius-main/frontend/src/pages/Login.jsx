import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

export default function Login() {
    const { login, register } = useAuth();
    const navigate = useNavigate();
    
    const [isLogin, setIsLogin] = useState(true);
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        if (isLogin) {
            const res = await login(username, password);
            if (res.success) {
                navigate('/account');
            } else {
                setError(res.error);
            }
        } else {
            const res = await register(username, password);
            if (res.success) {
                setIsLogin(true);
                setUsername('');
                setPassword('');
                toast.success('Conta criada com sucesso! Faça login.');
            } else {
                setError(res.error);
            }
        }
        setLoading(false);
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-[url('https://images.unsplash.com/photo-1544287515-d9124be3bfaf?q=80&w=2000')] bg-cover bg-center relative">
            {/* Overlay */}
            <div className="absolute inset-0 bg-denarius-dark/80 backdrop-blur-sm"></div>

            <div className="relative z-10 w-full max-w-md p-8 bg-denarius-card/40 backdrop-blur-xl border border-denarius-gold/30 rounded-2xl shadow-[0_0_50px_rgba(218,165,32,0.15)] transition-all duration-500">
                
                <div className="text-center mb-8">
                    <h1 className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-denarius-gold to-yellow-200 drop-shadow-lg mb-2 tracking-wider">
                        DENARIUS
                    </h1>
                    <p className="text-denarius-gold/70 text-sm font-semibold tracking-widest uppercase">Expansão do Evangelho</p>
                </div>

                {/* Tabs */}
                <div className="flex mb-8 bg-denarius-dark/50 rounded-lg p-1 border border-white/5">
                    <button 
                        onClick={() => {setIsLogin(true); setError('');}}
                        className={`flex-1 py-2 rounded-md text-sm font-bold transition-all duration-300 ${isLogin ? 'bg-denarius-gold text-denarius-dark shadow-md' : 'text-gray-400 hover:text-white'}`}
                    >
                        ENTRAR
                    </button>
                    <button 
                        onClick={() => {setIsLogin(false); setError('');}}
                        className={`flex-1 py-2 rounded-md text-sm font-bold transition-all duration-300 ${!isLogin ? 'bg-denarius-gold text-denarius-dark shadow-md' : 'text-gray-400 hover:text-white'}`}
                    >
                        CADASTRAR
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                    {error && (
                        <div className="p-3 bg-red-500/20 border border-red-500/50 rounded-lg text-red-200 text-sm text-center animate-pulse">
                            {error}
                        </div>
                    )}
                    
                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-gray-300 uppercase tracking-wider ml-1">Usuário</label>
                        <input 
                            type="text" 
                            required
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            className="w-full bg-denarius-dark/60 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-denarius-gold/50 focus:border-transparent transition-all"
                            placeholder="Seu nome de missionário"
                        />
                    </div>
                    
                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-gray-300 uppercase tracking-wider ml-1">Senha</label>
                        <input 
                            type="password" 
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full bg-denarius-dark/60 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-denarius-gold/50 focus:border-transparent transition-all"
                            placeholder="••••••••"
                        />
                    </div>

                    <button 
                        type="submit" 
                        disabled={loading}
                        className="w-full mt-4 bg-gradient-to-r from-denarius-wood to-denarius-gold hover:from-denarius-gold hover:to-yellow-400 text-white hover:text-denarius-dark font-black text-lg py-4 rounded-xl shadow-[0_10px_20px_rgba(218,165,32,0.2)] hover:shadow-[0_10px_30px_rgba(218,165,32,0.4)] transform hover:-translate-y-1 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {loading ? 'PROCESSANDO...' : (isLogin ? 'ACESSAR JORNADA' : 'INICIAR MISSÃO')}
                    </button>
                </form>
            </div>
        </div>
    );
}
