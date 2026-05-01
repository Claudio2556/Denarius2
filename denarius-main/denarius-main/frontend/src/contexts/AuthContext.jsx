import { createContext, useContext, useState, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';

const AuthContext = createContext({});

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const storedUser = localStorage.getItem('@Denarius:user');
        if (storedUser) {
            setUser(JSON.parse(storedUser));
        }
        setLoading(false);
    }, []);

    const login = async (username, password) => {
        // Na nova versão Serverless, não validamos senha, apenas criamos um perfil local
        const userData = { username, id: uuidv4() };
        setUser(userData);
        localStorage.setItem('@Denarius:user', JSON.stringify(userData));
        return { success: true };
    };

    const register = async (username, password) => {
        return login(username, password);
    };

    const logout = () => {
        setUser(null);
        localStorage.removeItem('@Denarius:user');
    };

    return (
        <AuthContext.Provider value={{ signed: !!user, user, token: 'local-token', loading, login, register, logout }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    return useContext(AuthContext);
}
