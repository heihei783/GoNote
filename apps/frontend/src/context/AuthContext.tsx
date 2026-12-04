import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from '../types';
import { authService } from '../services/authService';
import { DEMO_EMAIL, DEMO_PASSWORD } from '../data/config';

interface AuthContextType {
    user: User | null;
    token: string | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    login: (email: string, password: string) => Promise<void>;
    register: (email: string, password: string) => Promise<void>;
    logout: () => void;
    updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function readStoredAuth(): { token: string | null; user: User | null } {
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    if (!storedToken || !storedUser) {
        return { token: null, user: null };
    }
    try {
        return { token: storedToken, user: JSON.parse(storedUser) as User };
    } catch {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        return { token: null, user: null };
    }
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const [initialAuth] = useState(readStoredAuth);
    const [user, setUser] = useState<User | null>(initialAuth.user);
    const [token, setToken] = useState<string | null>(initialAuth.token);
    const [isLoading, setIsLoading] = useState(!initialAuth.token || !initialAuth.user);

    useEffect(() => {
        if (token && user) return;

        let cancelled = false;
        const initLocalWorkspace = async () => {
            try {
                let response;
                try {
                    response = await authService.login({ email: DEMO_EMAIL, password: DEMO_PASSWORD });
                } catch {
                    response = await authService.register({ email: DEMO_EMAIL, password: DEMO_PASSWORD });
                }
                if (cancelled) return;
                localStorage.setItem('token', response.token);
                localStorage.setItem('user', JSON.stringify(response.user));
                setToken(response.token);
                setUser(response.user);
            } catch (err) {
                console.error('Failed to initialize local workspace:', err);
            } finally {
                if (!cancelled) {
                    setIsLoading(false);
                }
            }
        };

        void initLocalWorkspace();
        return () => {
            cancelled = true;
        };
    }, [token, user]);

    const login = async (email: string, password: string) => {
        const response = await authService.login({ email, password });
        localStorage.setItem('token', response.token);
        localStorage.setItem('user', JSON.stringify(response.user));
        setToken(response.token);
        setUser(response.user);
    };

    const register = async (email: string, password: string) => {
        const response = await authService.register({ email, password });
        localStorage.setItem('token', response.token);
        localStorage.setItem('user', JSON.stringify(response.user));
        setToken(response.token);
        setUser(response.user);
    };

    const logout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setToken(null);
        setUser(null);
    };

    const updateUser = (updatedUser: User) => {
        localStorage.setItem('user', JSON.stringify(updatedUser));
        setUser(updatedUser);
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                token,
                isAuthenticated: !!token && !!user,
                isLoading,
                login,
                register,
                logout,
                updateUser,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
