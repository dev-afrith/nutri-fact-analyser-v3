import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  Sun,
  UserCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { useTheme } from '../context/ThemeContext';
import { BrandLogo } from '../components/BrandLogo';
import { CinematicBackdrop } from '../components/motion/CinematicBackdrop';
import { ResilientImage } from '../components/ResilientImage';
import { signInWithGooglePopup } from '../services/firebaseSyncService';
import { loginAccount, registerAccount } from '../services/storageService';
import { AppView } from '../types/nutrition';

interface AuthViewsProps {
  mode: 'login' | 'register';
  onNavigate: (view: AppView) => void;
  onAuthSuccess: (needsProfileSetup: boolean) => void;
  onGoogleAuthSuccess: (user: User | null) => Promise<void>;
  onLoadDemo: () => void;
}

export function AuthViews({
  mode,
  onNavigate,
  onAuthSuccess,
  onGoogleAuthSuccess,
  onLoadDemo,
}: AuthViewsProps) {
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [touched, setTouched] = useState<{ email?: boolean; password?: boolean; confirm?: boolean }>({});
  const [error, setError] = useState('');

  const emailInvalid = Boolean(touched.email && (!email.trim() || !email.includes('@')));
  const passwordInvalid = Boolean(touched.password && password.length < 6);
  const confirmInvalid = Boolean(
    mode === 'register' && touched.confirm && confirmPassword !== password
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ email: true, password: true, confirm: true });
    setError('');

    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      const res = registerAccount(email, password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthSuccess(true);
    } else {
      const res = loginAccount(email, password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthSuccess(!res.account.profileCompleted);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#FAFAF9] dark:bg-[#07080D] flex flex-col overflow-hidden">
      <CinematicBackdrop variant="dashboard" />

      <header className="relative z-10 h-16 px-5 sm:px-8 flex items-center justify-between border-b border-[#E4E4E7] dark:border-white/[0.07] bg-white/85 dark:bg-[#0B0D14]/75 backdrop-blur-xl">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="flex items-center gap-2 text-sm font-medium text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center">
            <BrandLogo size="sm" />
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="btn-huly-glass p-2 rounded-xl"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-[#B5E48C]" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12 max-w-6xl w-full mx-auto p-5 sm:p-8 gap-8 items-center">
        {/* Left Editorial Visual Panel (Desktop) */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="hidden lg:flex lg:col-span-6 flex-col justify-between rounded-2xl overflow-hidden border border-[#E4E4E7] dark:border-white/[0.1] bg-[#0B0D16] relative min-h-[560px] shadow-[0_24px_60px_-20px_rgba(181,228,140,0.35)]"
        >
          <ResilientImage
            src="/src/assets/images/nutrition_bowls_feature_1797217755922.jpg"
            alt="Nutrient-dense whole foods spread"
            className="absolute inset-0 w-full h-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#07080D] via-[#0B0E1A]/75 to-[#14200D]/40" />

          <div className="relative z-10 p-8 flex items-center">
            <BrandLogo size="md" inverted />
          </div>

          <div className="relative z-10 p-8 space-y-5">
            <h2 className="font-display font-bold text-2xl text-white leading-snug">
              Precision nutrition tracking built for real home-cooked and packaged meals.
            </h2>
            <ul className="space-y-2.5 text-sm text-zinc-200">
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#B5E48C] shrink-0" />
                <span>Mifflin-St Jeor BMR/TDEE &amp; 8-nutrient RDA tracking</span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#B5E48C] shrink-0" />
                <span>AI Vision meal scanner &amp; allergen derivative detection</span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#B5E48C] shrink-0" />
                <span>USDA FoodData Central lookup with full local persistence</span>
              </li>
            </ul>
          </div>
        </motion.div>

        {/* Right Form Card */}
        <motion.div
          initial={{ opacity: 0, y: 14, filter: 'blur(4px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="lg:col-span-6 w-full max-w-md mx-auto"
        >
          <div className="saas-card saas-card-static rounded-2xl p-7 sm:p-8">
            <h1 className="font-display font-bold text-2xl text-[#18181B] dark:text-white tracking-tight mb-1.5">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h1>
            <p className="text-sm text-[#71717A] dark:text-zinc-400 mb-6">
              {mode === 'login'
                ? 'Sign in with Google or email to access your saved profile, allergies, and daily nutrition logs.'
                : 'Sign up with Google to sync your profile, allergies, and logs across sessions.'}
            </p>

            {/* Primary Google Sign-In */}
            <button
              type="button"
              disabled={googleLoading}
              onClick={async () => {
                setError('');
                setGoogleLoading(true);
                let redirecting = false;
                try {
                  const user = await signInWithGooglePopup();
                  if (!user) {
                    redirecting = true;
                    return;
                  }
                  await onGoogleAuthSuccess(user);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
                } finally {
                  if (!redirecting) {
                    setGoogleLoading(false);
                  }
                }
              }}
              className="w-full mb-3 min-h-[46px] py-2.5 px-4 rounded-xl bg-white hover:bg-zinc-50 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] border border-[#E4E4E7] dark:border-white/[0.12] text-[#18181B] dark:text-white text-sm font-semibold flex items-center justify-center gap-2.5 shadow-sm transition-all active:scale-[0.99] touch-manipulation disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#2E5813] dark:text-[#B5E48C]" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.3 0 6.08-1.09 8.105-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.225 1.18-3.25 0-6.01-2.19-6.995-5.14H1.01v3.14C3.05 21.22 7.21 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.005 14.03a7.17 7.17 0 0 1 0-4.06V6.83H1.01a11.99 11.99 0 0 0 0 10.34l3.995-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.83c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.78 1.01 6.83l3.995 3.14C5.99 7.02 8.75 4.83 12 4.83Z"
                  />
                </svg>
              )}
              <span>{googleLoading ? 'Signing in with Google...' : 'Continue with Google'}</span>
            </button>

            {/* Instant Demo Profile Quick-Fill */}
            <button
              type="button"
              onClick={onLoadDemo}
              className="btn-huly-glass w-full mb-6 py-2.5 px-4 rounded-xl border-[#B5E48C]/30 text-[#2E5813] dark:text-[#B5E48C] text-sm font-semibold flex items-center justify-center gap-2"
            >
              <UserCheck className="w-4 h-4 text-[#3E7419] dark:text-[#B5E48C]" />
              <span>Load Demo Profile (Instant Access)</span>
            </button>

            <div className="relative mb-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#E4E4E7] dark:border-white/[0.08]" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white dark:bg-[#0E0C10] px-3 text-[#71717A] dark:text-zinc-400 rounded-full">
                  or continue with email
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border text-sm text-[#18181B] dark:text-zinc-100 placeholder:text-[#71717A] focus:outline-none focus:ring-2 transition-colors ${
                    emailInvalid
                      ? 'border-red-400 focus:ring-red-500/20 focus:border-red-500'
                      : 'border-[#E4E4E7] dark:border-white/[0.1] focus:ring-[#B5E48C]/20 focus:border-[#B5E48C]'
                  }`}
                />
                {emailInvalid && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    Enter a valid email address.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className={`w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border text-sm text-[#18181B] dark:text-zinc-100 placeholder:text-[#71717A] focus:outline-none focus:ring-2 transition-colors ${
                      passwordInvalid
                        ? 'border-red-400 focus:ring-red-500/20 focus:border-red-500'
                        : 'border-[#E4E4E7] dark:border-white/[0.1] focus:ring-[#B5E48C]/20 focus:border-[#B5E48C]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#71717A] hover:text-[#27272A] dark:hover:text-zinc-200"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {passwordInvalid && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    Password must be at least 6 characters.
                  </p>
                )}
              </div>

              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-confirm"
                    className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="auth-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border text-sm text-[#18181B] dark:text-zinc-100 placeholder:text-[#71717A] focus:outline-none focus:ring-2 transition-colors ${
                      confirmInvalid
                        ? 'border-red-400 focus:ring-red-500/20 focus:border-red-500'
                        : 'border-[#E4E4E7] dark:border-white/[0.1] focus:ring-[#B5E48C]/20 focus:border-[#B5E48C]'
                    }`}
                  />
                  {confirmInvalid && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                      Passwords do not match.
                    </p>
                  )}
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="btn-huly-primary w-full py-2.5 px-4 rounded-xl text-sm font-semibold"
              >
                {mode === 'login' ? 'Sign In' : 'Create Account & Setup Profile'}
              </button>
            </form>

            <div className="mt-6 text-center text-sm text-[#52525B] dark:text-zinc-400">
              {mode === 'login' ? (
                <>
                  New here?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setTouched({});
                      onNavigate('register');
                    }}
                    className="font-semibold text-[#2E5813] dark:text-[#B5E48C] hover:underline"
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setTouched({});
                      onNavigate('login');
                    }}
                    className="font-semibold text-[#2E5813] dark:text-[#B5E48C] hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
