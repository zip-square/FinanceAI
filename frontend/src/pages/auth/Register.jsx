import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, UserPlus, AlertCircle, CheckCircle2 } from 'lucide-react';
import AuthLayout from '../../components/layout/AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { USE_MOCK_API } from '../../services/apiClient';

export default function Register() {
  const navigate = useNavigate();
  const { register, loading } = useAuth();

  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const validate = () => {
    const next = {};
    if (!fullName.trim() || fullName.trim().length < 2) {
      next.fullName = 'Full name must be at least 2 characters.';
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      next.email = 'Please enter a valid work email address.';
    }
    if (!password || password.length < 8) {
      next.password = 'Password must be at least 8 characters.';
    }
    if (confirmPassword !== password) {
      next.confirmPassword = 'Passwords do not match.';
    }
    if (!acceptTerms) {
      next.acceptTerms = 'You must accept the terms and conditions.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    setSuccessMsg('');
    if (!validate()) return;

    try {
      const result = await register({ fullName, email, password, companyName });
      if (result?.requiresEmailConfirmation) {
        setSuccessMsg(
          'Account created! Check your email inbox to confirm your address (or confirm the user in Supabase Auth), then sign in.'
        );
        return;
      }
      setSuccessMsg(
        USE_MOCK_API
          ? 'Demonstration account created! Redirecting to dashboard...'
          : 'Account created! Redirecting to dashboard...'
      );
      setTimeout(() => navigate('/dashboard', { replace: true }), 500);
    } catch (err) {
      setServerError(err.message || 'Registration failed.');
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle={
        USE_MOCK_API
          ? 'Register for frontend demonstration access to FinTechPulse.'
          : 'Create a Garment Connect account backed by Supabase Auth.'
      }
    >
      {serverError && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#DC4545]/40 bg-[#DC4545]/10 px-3.5 py-2.5 text-sm text-[#DC4545]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{serverError}</span>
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
          <label htmlFor="fullName" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
            Full Name
          </label>
          <input
            id="fullName"
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Alex Morgan"
            className="enterprise-input"
          />
          {errors.fullName && <p className="mt-1 text-xs text-[#DC4545]">{errors.fullName}</p>}
        </div>

        {!USE_MOCK_API && (
          <div>
            <label htmlFor="companyName" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Factory / Organisation Name
            </label>
            <input
              id="companyName"
              type="text"
              autoComplete="organization"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="LoomCraft Textiles Pvt Ltd"
              className="enterprise-input"
            />
          </div>
        )}

        <div>
          <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
            Email Address
          </label>
          <input
            id="reg-email"
            type="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="alex.morgan@company.com"
            className="enterprise-input"
          />
          {errors.email && <p className="mt-1 text-xs text-[#DC4545]">{errors.email}</p>}
        </div>

        <div>
          <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
            Password
          </label>
          <div className="relative">
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="enterprise-input pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Toggle password visibility"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className="mt-1 text-xs text-[#DC4545]">{errors.password}</p>}
        </div>

        <div>
          <label htmlFor="confirmPassword" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
            Confirm Password
          </label>
          <input
            id="confirmPassword"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter password"
            className="enterprise-input"
          />
          {errors.confirmPassword && (
            <p className="mt-1 text-xs text-[#DC4545]">{errors.confirmPassword}</p>
          )}
        </div>

        <div>
          <label className="inline-flex items-start gap-2.5 text-sm text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
            />
            <span>
              I agree to the <span className="text-[#2563EB] font-medium">Enterprise Terms of Service</span> and acknowledge this is a frontend demo.
            </span>
          </label>
          {errors.acceptTerms && <p className="mt-1 text-xs text-[#DC4545]">{errors.acceptTerms}</p>}
        </div>

        <button type="submit" disabled={loading} className="btn-primary w-full">
          <UserPlus className="h-4 w-4" />
          {loading ? 'Creating Account...' : 'Create Account'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
