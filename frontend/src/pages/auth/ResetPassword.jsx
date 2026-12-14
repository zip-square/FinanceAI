import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, CheckCircle2 } from 'lucide-react';
import AuthLayout from '../../components/layout/AuthLayout';
import { authService } from '../../services/authService';

export default function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const next = {};
    if (!password || password.length < 8) {
      next.password = 'New password must be at least 8 characters.';
    }
    if (confirmPassword !== password) {
      next.confirmPassword = 'Passwords do not match.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      const res = await authService.resetPassword({ token: 'demo-token', newPassword: password });
      setSuccessMsg(`${res.message} Redirecting to login...`);
      setTimeout(() => navigate('/login'), 900);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Choose a strong password for your FinTechPulse account."
    >
      {successMsg && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#16A34A]/40 bg-[#16A34A]/10 px-3.5 py-2.5 text-sm text-[#16A34A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="new-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
            New Password
          </label>
          <div className="relative">
            <input
              id="new-password"
              type={showPassword ? 'text' : 'password'}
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
          <label htmlFor="confirm-new-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
            Confirm New Password
          </label>
          <input
            id="confirm-new-password"
            type={showPassword ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            className="enterprise-input"
          />
          {errors.confirmPassword && (
            <p className="mt-1 text-xs text-[#DC4545]">{errors.confirmPassword}</p>
          )}
        </div>

        <button type="submit" disabled={loading} className="btn-primary w-full">
          <KeyRound className="h-4 w-4" />
          {loading ? 'Updating...' : 'Update Password'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
        Remembered your password?{' '}
        <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">
          Back to Sign In
        </Link>
      </p>
    </AuthLayout>
  );
}
