import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import LanguageSwitch from './LanguageSwitch';

const LandingPage = () => {
    const { isAuthenticated } = useAuth();
    const { t } = useI18n();

    return (
        <div className="bg-background-light dark:bg-background-dark min-h-screen font-display transition-colors duration-200 overflow-x-hidden overflow-y-auto">
            {/* Navigation */}
            <nav className="fixed top-0 left-0 right-0 z-50 bg-background-light/80 dark:bg-background-dark/80 backdrop-blur-lg border-b border-gray-200 dark:border-[#2a2a3c]">
                <div className="max-w-6xl mx-auto px-4 md:px-6 py-4 flex items-center justify-between gap-3">
                    {/* Logo */}
                    <Link to="/" className="flex items-center gap-2">
                        <div className="w-9 h-9 bg-primary rounded-lg flex items-center justify-center text-white">
                            <span className="material-symbols-outlined text-xl">edit_note</span>
                        </div>
                        <span className="text-xl font-bold text-gray-900 dark:text-white tracking-tight">GoNote</span>
                    </Link>

                    <div className="flex items-center gap-2 md:gap-3">
                        <LanguageSwitch compact />
                        {/* Auth Buttons */}
                        {isAuthenticated ? (
                            <Link
                                to="/dashboard"
                                className="px-3 md:px-5 py-2 md:py-2.5 bg-primary hover:bg-primary/90 text-white text-sm font-medium rounded-lg shadow-lg shadow-primary/25 transition-all transform hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap"
                            >
                                {t('landing.goToDashboard')}
                            </Link>
                        ) : (
                            <>
                                <Link
                                    to="/login"
                                    className="px-2 md:px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition-colors whitespace-nowrap"
                                >
                                    {t('auth.signIn')}
                                </Link>
                                <Link
                                    to="/register"
                                    className="px-3 md:px-5 py-2 md:py-2.5 bg-primary hover:bg-primary/90 text-white text-sm font-medium rounded-lg shadow-lg shadow-primary/25 transition-all transform hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap"
                                >
                                    {t('landing.tryFree')}
                                </Link>
                            </>
                        )}
                    </div>
                </div>
            </nav>

            {/* Hero Section */}
            <section className="pt-32 pb-16 md:pb-20 px-6 relative">
                {/* Background Decoration */}
                <div className="absolute top-0 left-0 w-full h-full overflow-hidden -z-10 pointer-events-none">
                    <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-primary/10 rounded-full blur-[150px]"></div>
                    <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-blue-500/10 rounded-full blur-[150px]"></div>
                </div>

                <div className="max-w-4xl mx-auto text-center">
                    {/* Badge */}
                    <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 rounded-full mb-8">
                        <span className="material-symbols-outlined text-primary text-sm">rocket_launch</span>
                        <span className="text-sm font-medium text-primary">{t('landing.badge')}</span>
                    </div>

                    {/* Main Heading */}
                    <h1 className="text-4xl md:text-6xl font-bold text-gray-900 dark:text-white mb-6 leading-tight">
                        {t('landing.heroTitleA')}
                        <br />
                        <span className="bg-gradient-to-r from-primary via-purple-500 to-blue-500 bg-clip-text text-transparent">
                            {t('landing.heroTitleB')}
                        </span>
                    </h1>

                    {/* Subheading */}
                    <p className="text-base md:text-xl text-gray-500 dark:text-gray-400 mb-10 max-w-2xl mx-auto leading-relaxed">
                        {t('landing.heroSubtitle')}
                    </p>

                    {/* CTA Buttons */}
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                        {isAuthenticated ? (
                            <Link
                                to="/dashboard"
                                className="w-full sm:w-auto px-8 py-4 bg-primary hover:bg-primary/90 text-white font-semibold rounded-xl shadow-lg shadow-primary/30 transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2"
                            >
                                <span>{t('landing.goToDashboard')}</span>
                                <span className="material-symbols-outlined text-lg">arrow_forward</span>
                            </Link>
                        ) : (
                            <>
                                <Link
                                    to="/register"
                                    className="w-full sm:w-auto px-8 py-4 bg-primary hover:bg-primary/90 text-white font-semibold rounded-xl shadow-lg shadow-primary/30 transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2"
                                >
                                    <span>{t('landing.getStarted')}</span>
                                    <span className="material-symbols-outlined text-lg">arrow_forward</span>
                                </Link>
                                <Link
                                    to="/login"
                                    className="w-full sm:w-auto px-8 py-4 bg-white dark:bg-card-dark border border-gray-200 dark:border-[#3b3c54] text-gray-700 dark:text-gray-300 font-semibold rounded-xl hover:bg-gray-50 dark:hover:bg-white/5 transition-all flex items-center justify-center gap-2"
                                >
                                    <span className="material-symbols-outlined text-lg">login</span>
                                    <span>{t('auth.signIn')}</span>
                                </Link>
                            </>
                        )}
                    </div>
                </div>
            </section>

            {/* Features Section */}
            <section className="py-16 md:py-20 px-6 bg-gray-50 dark:bg-[#151520]">
                <div className="max-w-6xl mx-auto">
                    <div className="text-center mb-12 md:mb-16">
                        <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white mb-4">
                            {t('landing.featuresTitle')}
                        </h2>
                        <p className="text-gray-500 dark:text-gray-400 max-w-xl mx-auto">
                            {t('landing.featuresSubtitle')}
                        </p>
                    </div>

                    {/* Feature Cards */}
                    <div className="grid md:grid-cols-3 gap-6">
                        {/* Feature 1: Folders */}
                        <div className="bg-white dark:bg-card-dark rounded-2xl p-6 md:p-8 border border-gray-100 dark:border-[#2a2a3c] hover:shadow-xl hover:shadow-primary/5 transition-all group">
                            <div className="w-14 h-14 bg-primary/10 rounded-xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                                <span className="material-symbols-outlined text-primary text-3xl">folder</span>
                            </div>
                            <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">
                                {t('landing.feature1Title')}
                            </h3>
                            <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                                {t('landing.feature1Body')}
                            </p>
                        </div>

                        {/* Feature 2: Tags */}
                        <div className="bg-white dark:bg-card-dark rounded-2xl p-6 md:p-8 border border-gray-100 dark:border-[#2a2a3c] hover:shadow-xl hover:shadow-primary/5 transition-all group">
                            <div className="w-14 h-14 bg-amber-500/10 rounded-xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                                <span className="material-symbols-outlined text-amber-500 text-3xl">label</span>
                            </div>
                            <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">
                                {t('landing.feature2Title')}
                            </h3>
                            <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                                {t('landing.feature2Body')}
                            </p>
                        </div>

                        {/* Feature 3: Pin */}
                        <div className="bg-white dark:bg-card-dark rounded-2xl p-6 md:p-8 border border-gray-100 dark:border-[#2a2a3c] hover:shadow-xl hover:shadow-primary/5 transition-all group">
                            <div className="w-14 h-14 bg-emerald-500/10 rounded-xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                                <span className="material-symbols-outlined text-emerald-500 text-3xl">push_pin</span>
                            </div>
                            <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">
                                {t('landing.feature3Title')}
                            </h3>
                            <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                                {t('landing.feature3Body')}
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* CTA Section */}
            <section className="py-16 md:py-20 px-6">
                <div className="max-w-4xl mx-auto text-center">
                    <div className="bg-gradient-to-br from-primary/20 via-purple-500/10 to-blue-500/20 rounded-3xl p-8 md:p-12 border border-primary/20">
                        <div className="w-16 h-16 bg-primary rounded-2xl flex items-center justify-center mx-auto mb-6">
                            <span className="material-symbols-outlined text-white text-3xl">edit_note</span>
                        </div>
                        <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white mb-4">
                            {t('landing.ctaTitle')}
                        </h2>
                        <p className="text-gray-500 dark:text-gray-400 mb-8 max-w-lg mx-auto">
                            {t('landing.ctaBody')}
                        </p>
                        {isAuthenticated ? (
                            <Link
                                to="/dashboard"
                                className="inline-flex items-center gap-2 px-8 py-4 bg-primary hover:bg-primary/90 text-white font-semibold rounded-xl shadow-lg shadow-primary/30 transition-all transform hover:scale-[1.02] active:scale-[0.98]"
                            >
                                <span>{t('landing.goToDashboard')}</span>
                                <span className="material-symbols-outlined text-lg">arrow_forward</span>
                            </Link>
                        ) : (
                            <Link
                                to="/register"
                                className="inline-flex items-center gap-2 px-8 py-4 bg-primary hover:bg-primary/90 text-white font-semibold rounded-xl shadow-lg shadow-primary/30 transition-all transform hover:scale-[1.02] active:scale-[0.98]"
                            >
                                <span>{t('landing.createFreeAccount')}</span>
                                <span className="material-symbols-outlined text-lg">arrow_forward</span>
                            </Link>
                        )}
                    </div>
                </div>
            </section>

            {/* Footer */}
            <footer className="py-8 px-6 border-t border-gray-200 dark:border-[#2a2a3c]">
                <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 bg-primary rounded-md flex items-center justify-center text-white">
                            <span className="material-symbols-outlined text-base">edit_note</span>
                        </div>
                        <span className="text-sm font-semibold text-gray-900 dark:text-white">GoNote</span>
                    </div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                        {t('landing.footerRights', { year: new Date().getFullYear() })}
                    </p>
                </div>
            </footer>
        </div>
    );
};

export default LandingPage;
