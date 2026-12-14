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
    throw new Error(
      'Supabase Auth is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in frontend/.env, or set VITE_USE_MOCK_API=true for demo mode.'
    );
  }
}

async function resolveBackendProfile(accessToken, supaUser) {
  try {
    const resp = await apiClient.get('/auth/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const profile = resp?.data || {};
    return {
      companyId: profile.active_company_id || null,
      memberships: profile.memberships || [],
      role: toDisplayRole(profile.active_role),
      backendRole: profile.active_role || 'viewer',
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
      const supaUser = data.user || {};
      const profile = await resolveBackendProfile(accessToken, supaUser);

      return {
        accessToken,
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

  async register({ fullName, email, password, role = 'Analyst' }) {
    if (!USE_MOCK_API) {
      requireSupabaseConfig();
      const { data } = await axios.post(
        `${SUPABASE_URL}/auth/v1/signup`,
        {
          email: email.trim(),
          password,
          data: { full_name: fullName.trim() },
        },
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            'Content-Type': 'application/json',
          },
        }
      );
      const accessToken = data.access_token || data.session?.access_token || '';
      const supaUser = data.user || {};
      if (!accessToken) {
        throw new Error(
          'Registration succeeded. Please verify your email address via Supabase before signing in.'
        );
      }
      const profile = await resolveBackendProfile(accessToken, supaUser);
      return {
        accessToken,
        companyId: profile.companyId,
        user: {
          id: supaUser.id,
          name: fullName.trim(),
          email: supaUser.email || email,
          role: profile.role,
          status: 'Active',
        },
      };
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

  async requestPasswordReset(email) {
    if (!USE_MOCK_API) {
      requireSupabaseConfig();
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
    }
    return mockDelay({
      message: `Password reset instructions simulated for ${email}.`,
    });
  },

  async resetPassword({ token, newPassword }) {
    if (!USE_MOCK_API) {
      requireSupabaseConfig();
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
    }
    return mockDelay({
      message: 'Password updated in demonstration mode.',
    });
  },
};
