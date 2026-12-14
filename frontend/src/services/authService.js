import axios from 'axios';
import apiClient, { USE_MOCK_API, mockDelay } from './apiClient';
import { INITIAL_MOCK_USERS } from '../data/mockUsers';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

const DEMO_PASSWORDS = {
  'admin@fintechpulse.io': 'Admin@123',
  'manager@fintechpulse.io': 'Manager@123',
  'analyst@fintechpulse.io': 'Analyst@123',
  'viewer@fintechpulse.io': 'Viewer@123',
};

function toDisplayRole(roleName) {
  const normalized = String(roleName || 'viewer').toLowerCase();
  const map = {
    owner: 'Admin',
    admin: 'Admin',
    manager: 'Manager',
    analyst: 'Analyst',
    viewer: 'Viewer',
    worker: 'Viewer',
  };
  return map[normalized] || 'Viewer';
}

function requireSupabaseConfig() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('Authentication service configuration is incomplete. Please contact support.');
  }
}

function extractSupabaseError(err) {
  const data = err?.response?.data;
  const raw =
    data?.detail ||
    data?.error_description ||
    data?.msg ||
    data?.message ||
    data?.error ||
    err?.message ||
    'Authentication request failed.';

  const lower = String(raw).toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Invalid email or password. If you do not have an account yet, click "Create an account" below.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address from the verification email before signing in.';
  }
  if (lower.includes('rate limit')) {
    return 'Email sending limit temporarily reached. Please register directly or wait a few minutes before retrying.';
  }
  return raw;
}

async function resolveBackendProfile(accessToken, supaUser, companyName = null) {
  try {
    const resp = await apiClient.get('/auth/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const profile = resp?.data || {};
    if (profile.active_company_id) {
      return {
        companyId: profile.active_company_id,
        memberships: profile.memberships || [],
        role: toDisplayRole(profile.active_role),
        backendRole: profile.active_role || 'viewer',
      };
    }

    // Bootstrap an initial organisation for a newly registered Supabase user
    const orgName =
      companyName ||
      supaUser?.user_metadata?.company_name ||
      `${supaUser?.user_metadata?.full_name || 'Garment Connect'} Factory`;
    const bootResp = await apiClient.post(
      '/auth/bootstrap-org',
      { company_name: orgName, country: 'India', base_currency: 'USD' },
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const boot = bootResp?.data || {};
    return {
      companyId: boot.company_id || null,
      memberships: boot.company_id
        ? [{ company_id: boot.company_id, company_name: boot.company_name, role: boot.role }]
        : [],
      role: toDisplayRole(boot.role || 'owner'),
      backendRole: boot.role || 'owner',
    };
  } catch {
    return {
      companyId: null,
      memberships: [],
      role: toDisplayRole(supaUser?.user_metadata?.role || 'analyst'),
      backendRole: 'analyst',
    };
  }
}

export const authService = {
  async login({ email, password }) {
    if (!USE_MOCK_API) {
      requireSupabaseConfig();
      try {
        const { data } = await axios.post(
          `${SUPABASE_URL}/auth/v1/token?grant_type=password`,
          { email: email.trim(), password },
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              'Content-Type': 'application/json',
            },
          }
        );
        const accessToken = data.access_token;
        const refreshToken = data.refresh_token || '';
        const supaUser = data.user || {};
        const profile = await resolveBackendProfile(accessToken, supaUser);

        return {
          accessToken,
          refreshToken,
          companyId: profile.companyId,
          memberships: profile.memberships,
          user: {
            id: supaUser.id,
            name:
              supaUser.user_metadata?.full_name ||
              supaUser.email?.split('@')[0] ||
              'Garment Connect User',
            email: supaUser.email || email,
            role: profile.role,
            backendRole: profile.backendRole,
            companyId: profile.companyId,
            status: 'Active',
          },
        };
      } catch (err) {
        throw new Error(extractSupabaseError(err));
      }
    }

    const normalizedEmail = email.trim().toLowerCase();
    const matchedUser = INITIAL_MOCK_USERS.find(
      (u) => u.email.toLowerCase() === normalizedEmail
    );

    if (!matchedUser) {
      throw new Error('No demonstration account found for this email.');
    }
    if (matchedUser.status !== 'Active') {
      throw new Error('This demonstration account is currently inactive.');
    }

    const expectedPassword = DEMO_PASSWORDS[normalizedEmail];
    if (expectedPassword && password !== expectedPassword) {
      throw new Error('Invalid password. Check the demo credentials hint below.');
    }

    return mockDelay({
      accessToken: `mock-jwt-${matchedUser.id}-${Date.now()}`,
      companyId: '11111111-1111-1111-1111-111111111111',
      user: matchedUser,
    });
  },

  async register({ fullName, email, password, companyName = '', role = 'Analyst' }) {
    if (!USE_MOCK_API) {
      // Try server-side confirmed registration first so free-tier email rate limits are never triggered
      try {
        const regRes = await apiClient.post('/auth/register', {
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          company_name: companyName.trim() || undefined,
        });
        const regData = regRes?.data || {};
        if (regData.access_token) {
          const supaUser = regData.user || {};
          const profile = await resolveBackendProfile(
            regData.access_token,
            supaUser,
            companyName.trim()
          );
          return {
            accessToken: regData.access_token,
            refreshToken: regData.refresh_token || '',
            companyId: profile.companyId,
            user: {
              id: supaUser.id,
              name: fullName.trim(),
              email: supaUser.email || email,
              role: profile.role,
              backendRole: profile.backendRole,
              companyId: profile.companyId,
              status: 'Active',
            },
          };
        }
      } catch (serverErr) {
        const msg = String(serverErr?.message || '');
        if (msg.toLowerCase().includes('already exists')) {
          throw serverErr;
        }
        // Only fall back to direct client signup if /auth/register is unavailable (e.g. 404/503)
      }

      requireSupabaseConfig();
      try {
        const { data } = await axios.post(
          `${SUPABASE_URL}/auth/v1/signup`,
          {
            email: email.trim(),
            password,
            data: {
              full_name: fullName.trim(),
              company_name: companyName.trim() || undefined,
            },
          },
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              'Content-Type': 'application/json',
            },
          }
        );
        const accessToken = data.access_token || data.session?.access_token || '';
        const refreshToken = data.refresh_token || data.session?.refresh_token || '';
        const supaUser = data.user || {};
        if (!accessToken) {
          return {
            requiresEmailConfirmation: true,
            accessToken: null,
            refreshToken: null,
            companyId: null,
            user: {
              id: supaUser.id,
              name: fullName.trim(),
              email: supaUser.email || email,
            },
          };
        }
        const profile = await resolveBackendProfile(accessToken, supaUser, companyName.trim());
        return {
          accessToken,
          refreshToken,
          companyId: profile.companyId,
          user: {
            id: supaUser.id,
            name: fullName.trim(),
            email: supaUser.email || email,
            role: profile.role,
            companyId: profile.companyId,
            status: 'Active',
          },
        };
      } catch (err) {
        throw new Error(extractSupabaseError(err));
      }
    }

    const newUser = {
      id: `usr-${Date.now()}`,
      name: fullName.trim(),
      email: email.trim().toLowerCase(),
      role,
      department: 'External Onboarding',
      status: 'Active',
      phone: '—',
      location: 'Remote',
      joinedDate: new Date().toISOString().slice(0, 10),
      lastActive: 'Just now',
      bio: 'Newly registered demonstration user.',
    };

    return mockDelay({
      accessToken: `mock-jwt-${newUser.id}`,
      companyId: '11111111-1111-1111-1111-111111111111',
      user: newUser,
    });
  },

  async resendConfirmation(email) {
    if (USE_MOCK_API) {
      return mockDelay({ message: 'Confirmation simulated in demo mode.' });
    }
    requireSupabaseConfig();
    try {
      await axios.post(
        `${SUPABASE_URL}/auth/v1/resend`,
        { type: 'signup', email: email.trim() },
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            'Content-Type': 'application/json',
          },
        }
      );
      return { message: `Verification email re-sent to ${email.trim()}.` };
    } catch (err) {
      throw new Error(extractSupabaseError(err));
    }
  },

  async requestPasswordReset(email) {
    if (!USE_MOCK_API) {
      requireSupabaseConfig();
      try {
        await axios.post(
          `${SUPABASE_URL}/auth/v1/recover`,
          { email: email.trim() },
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              'Content-Type': 'application/json',
            },
          }
        );
        return {
          message: `Password reset instructions sent to ${email}.`,
        };
      } catch (err) {
        throw new Error(extractSupabaseError(err));
      }
    }
    return mockDelay({
      message: `Password reset instructions simulated for ${email}.`,
    });
  },

  async resetPassword({ token, newPassword }) {
    if (!USE_MOCK_API) {
      requireSupabaseConfig();
      try {
        await axios.put(
          `${SUPABASE_URL}/auth/v1/user`,
          { password: newPassword },
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
          }
        );
        return { message: 'Password updated successfully.' };
      } catch (err) {
        throw new Error(extractSupabaseError(err));
      }
    }
    return mockDelay({
      message: 'Password updated in demonstration mode.',
    });
  },
};
