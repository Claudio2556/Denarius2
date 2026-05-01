import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Login from './pages/Login';
import Account from './pages/Account';
import Lobby from './pages/Lobby';
import Game from './pages/Game';
import { Toaster } from 'react-hot-toast';

// Componente para proteger rotas que exigem login
function PrivateRoute({ children }) {
  const { signed, loading } = useAuth();
  
  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-denarius-dark text-denarius-gold">Carregando...</div>;
  }
  
  return signed ? children : <Navigate to="/" />;
}

// Componente para não deixar usuário logado acessar a tela de Login
function PublicRoute({ children }) {
  const { signed, loading } = useAuth();
  
  if (loading) return null;
  
  return !signed ? children : <Navigate to="/account" />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<PublicRoute><Login /></PublicRoute>} />
      <Route path="/account" element={<PrivateRoute><Account /></PrivateRoute>} />
      <Route path="/lobby" element={<PrivateRoute><Lobby /></PrivateRoute>} />
      <Route path="/game/:id" element={<PrivateRoute><Game /></PrivateRoute>} />
    </Routes>
  );
}

export default function App() {
  return (
    <Router>
      <AuthProvider>
        <Toaster position="top-center" toastOptions={{
            style: { background: '#2b1d12', color: '#fff', border: '1px solid #8c501c' }
        }}/>
        <AppRoutes />
      </AuthProvider>
    </Router>
  );
}
