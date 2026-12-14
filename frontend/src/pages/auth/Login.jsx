import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn, AlertCircle, CheckCircle2 } from 'lucide-react';
import AuthLayout from '../../components/layout/AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { USE_MOCK_API } from '../../services/apiClient';
import { authService } from '../../services/authService';

const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'admin@fintechpulse.io', pass: 'Admin@123' },
  { role: 'Manager', email: 'manager@fintechpulse.io', pass: 'Manager@123' },
  { role: 'Analyst', email: 'analyst@fintechpulse.io', pass: 'Analyst@123' },
  { role: 'Viewer', email: 'viewer@fintechpulse.io', pass: 'Viewer@123' },
];

export default function Login() {
  const navigate = useNavigate();
  const { login, loading } = useAuth();

  const [email, setEmail] = useState(USE_MOCK_API ? 'admin@fintechpulse.io' : '');
  const [password, setPassword] = useState(USE_MOCK_API ? 'Admin@123' : '');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [formErrors, setFormErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [resending, setResending] = useState(false);

  const handleResendVerification = async () => {
    if (!email.trim()) return;
    setResending(true);
    setServerError('');
    try {
      const res = await authService.resendConfirmation(email);
      setSuccessMsg(res.message);
    } catch (err) {
      setServerError(err.message || 'Could not resend verification email.');
    } finally {
      setResending(false);
    }
  };

  const validate = () => {
    const errors = {};
    if (!email.trim()) {
      errors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Enter a valid email address.';
    }
    if (!password) {
      errors.password = 'Password is required.';
    } else if (password.length < 6) {
      errors.password = 'Password must be at least 6 characters.';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    setSuccessMsg('');
    if (!validate()) return;

    try {
      const loggedUser = await login({ email, password, rememberMe });
      setSuccessMsg(`Signed in as ${loggedUser.name} (${loggedUser.role}). Redirecting...`);
      setTimeout(() => navigate('/dashboard', { replace: true }), 450);
    } catch (err) {
      setServerError(err.message || 'Authentication failed.');
    }
  };

  const fillDemo = (acc) => {
    setEmail(acc.email);
    setPassword(acc.pass);
    setFormErrors({});
    setServerError('');
  };

  return (
    <AuthLayout
      title="Sign in to FinTechPulse"
      subtitle="Access financial analytics, stock intelligence, and technology telemetry."
    >
      {USE_MOCK_API ? (
        <div className="mb-5 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3.5 py-2.5 text-xs text-blue-700 dark:text-blue-300">
          <strong>Mock Auth Notice:</strong> Uses local demonstration credentials. Set{' '}
          <code>VITE_USE_MOCK_API=false</code> for Supabase authentication.
        </div>
      ) : (
        <div className="mb-5 rounded-lg border border-[#16A34A]/30 bg-[#16A34A]/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          <strong>Supabase Auth Connected:</strong> Sign in with your registered Supabase account,
          or click <strong>Create an account</strong> below to register a new user.
        </div>
      )}

      {serverError && (
        <div className="mb-4 rounded-lg border border-[#DC4545]/40 bg-[#DC4545]/10 px-3.5 py-2.5 text-sm text-[#DC4545]">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{serverError}</span>
          </div>
          {!USE_MOCK_API && serverError.toLowerCase().includes('confirm your email') && (
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={resending}
              className="mt-2 text-xs font-semibold text-[#2563EB] hover:underline disabled:opacity-50"
            >
              {resending ? 'Sending verification email...' : 'Resend verification email'}
            </button>
          )}
        </div>
      )}

      {successMsg && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#16A34A]/40 bg-[#16A34A]/10 px-3.5 py-2.5 text-sm text-[#16A34A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
            Work Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
            className="enterprise-input"
          />
          {formErrors.email && (
            <p className="mt-1 text-xs text-[#DC4545]">{formErrors.email}</p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="password" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-[#2563EB] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="enterprise-input pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {formErrors.password && (
            <p className="mt-1 text-xs text-[#DC4545]">{formErrors.password}</p>
          )}
        </div>

        <div className="flex items-center justify-between">
          <label className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
            />
            Remember me
          </label>
        </div>

        <button type="submit" disabled={loading} className="btn-primary w-full">
          <LogIn className="h-4 w-4" />
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
      </form>

      {USE_MOCK_API && (
        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2.5">
            Quick-fill Demonstration Role:
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.role}
                type="button"
                onClick={() => fillDemo(acc)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  email === acc.email
                    ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#111D32]'
                }`}
              >
                {acc.role}
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
        Don&apos;t have an account?{' '}
        <Link to="/register" className="font-semibold text-[#2563EB] hover:underline">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
