import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import LanguageSwitch from './LanguageSwitch';

const Register = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { register, isAuthenticated } = useAuth();
    const { t, errorText } = useI18n();
    const navigate = useNavigate();

    // Redirect if already authenticated
    useEffect(() => {
        if (isAuthenticated) {
            navigate('/dashboard', { replace: true });
        }
    }, [isAuthenticated, navigate]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (password !== confirmPassword) {
            setError(t('auth.passwordMismatch'));
            return;
        }

        if (password.length < 8) {
            setError(t('auth.passwordTooShort'));
            return;
        }

        setIsLoading(true);

        try {
            await register(email, password);
            navigate('/dashboard');
        } catch (err: unknown) {
            const axiosError = err as { response?: { data?: { error?: string } } };
            setError(axiosError.response?.data?.error || errorText(err) || t('auth.registerFailed'));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="bg-background-light dark:bg-background-dark min-h-screen flex flex-col items-center justify-center font-display transition-colors duration-200 relative overflow-hidden">
            <div className="w-full max-w-md px-4 py-8 relative z-10">
                <div className="bg-white dark:bg-card-dark rounded-xl shadow-2xl overflow-hidden border border-gray-200 dark:border-[#2a2a3c] transition-all">
                    <div className="flex justify-end px-4 pt-4">
                        <LanguageSwitch compact />
                    </div>
                    <div className="px-8 pb-6 pt-2 text-center">
                        <div className="flex justify-center items-center gap-2 mb-6">
                            <div className="w-10 h-10 bg-primary/20 rounded-lg flex items-center justify-center text-primary">
                                <span className="material-symbols-outlined text-2xl">edit_note</span>
                            </div>
                            <span className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">GoNote</span>
                        </div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">{t('auth.createAccount')}</h1>
                        <p className="text-gray-500 dark:text-gray-400 text-sm">{t('auth.registerSubtitle')}</p>
                    </div>
                    <div className="px-8 pb-8">
                        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
                            {error && (
                                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400 px-4 py-3 rounded-lg text-sm">
                                    {error}
                                </div>
                            )}
                            <div className="flex flex-col gap-2">
                                <label className="text-sm font-medium text-gray-700 dark:text-gray-300" htmlFor="email">{t('auth.email')}</label>
                                <div className="relative">
                                    <input
                                        className="w-full h-12 px-4 pl-11 rounded-lg border border-gray-300 dark:border-input-border bg-gray-50 dark:bg-[#151520] text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                                        id="email"
                                        placeholder="name@example.com"
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required
                                    />
                                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 text-[20px]">mail</span>
                                </div>
                            </div>
                            <div className="flex flex-col gap-2">
                                <label className="text-sm font-medium text-gray-700 dark:text-gray-300" htmlFor="password">{t('auth.password')}</label>
                                <div className="relative group">
                                    <input
                                        className="w-full h-12 px-4 pl-11 pr-11 rounded-lg border border-gray-300 dark:border-input-border bg-gray-50 dark:bg-[#151520] text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                                        id="password"
                                        placeholder="••••••••"
                                        type={showPassword ? "text" : "password"}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        required
                                    />
                                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 text-[20px]">lock</span>
                                    <button
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-white transition-colors cursor-pointer"
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                    >
                                        <span className="material-symbols-outlined text-[20px]">{showPassword ? 'visibility_off' : 'visibility'}</span>
                                    </button>
                                </div>
                            </div>
                            <div className="flex flex-col gap-2">
                                <label className="text-sm font-medium text-gray-700 dark:text-gray-300" htmlFor="confirm_password">{t('auth.confirmPassword')}</label>
                                <div className="relative group">
                                    <input
                                        className="w-full h-12 px-4 pl-11 pr-11 rounded-lg border border-gray-300 dark:border-input-border bg-gray-50 dark:bg-[#151520] text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                                        id="confirm_password"
                                        placeholder="••••••••"
                                        type={showConfirmPassword ? "text" : "password"}
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        required
                                    />
                                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 text-[20px]">lock_reset</span>
                                    <button
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-white transition-colors cursor-pointer"
                                        type="button"
                                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                    >
                                        <span className="material-symbols-outlined text-[20px]">{showConfirmPassword ? 'visibility_off' : 'visibility'}</span>
                                    </button>
                                </div>
                            </div>
                            <button
                                className="w-full h-12 bg-primary hover:bg-primary/90 text-white font-medium rounded-lg shadow-lg shadow-primary/25 transition-all transform active:scale-[0.98] mt-2 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                type="submit"
                                disabled={isLoading}
                            >
                                {isLoading ? (
                                    <span className="animate-spin rounded-full h-5 w-5 border-t-2 border-b-2 border-white"></span>
                                ) : (
                                    <>
                                        <span>{t('auth.createAccountButton')}</span>
                                        <span className="material-symbols-outlined text-[18px]">person_add</span>
                                    </>
                                )}
                            </button>
                        </form>
                    </div>
                    <div className="px-8 py-4 bg-gray-50 dark:bg-[#151520] border-t border-gray-200 dark:border-[#2a2a3c] text-center">
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                            {t('auth.haveAccount')}
                            <Link className="font-semibold text-primary hover:text-primary/90 transition-colors ml-1" to="/login">{t('auth.signInLink')}</Link>
                        </p>
                    </div>
                </div>
            </div>
            <div className="fixed top-0 left-0 w-full h-full overflow-hidden -z-10 pointer-events-none">
                <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/10 rounded-full blur-[120px]"></div>
                <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-500/10 rounded-full blur-[120px]"></div>
            </div>
        </div>
    );
};

export default Register;
