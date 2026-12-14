import apiClient, { USE_MOCK_API, mockDelay } from './apiClient';
import { INITIAL_MOCK_USERS } from '../data/mockUsers';

const DEMO_PASSWORDS = {
  'admin@fintechpulse.io': 'Admin@123',
  'manager@fintechpulse.io': 'Manager@123',
  'analyst@fintechpulse.io': 'Analyst@123',
  'viewer@fintechpulse.io': 'Viewer@123',
};

export const authService = {
  async login({ email, password }) {
    if (!USE_MOCK_API) {
      return apiClient.post('/auth/login', { email, password });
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
      user: matchedUser,
    });
  },

  async register({ fullName, email, password, role = 'Analyst' }) {
    if (!USE_MOCK_API) {
      return apiClient.post('/auth/register', { fullName, email, password });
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
      user: newUser,
    });
  },

  async requestPasswordReset(email) {
    if (!USE_MOCK_API) {
      return apiClient.post('/auth/forgot-password', { email });
    }
    return mockDelay({
      message: `Password reset instructions simulated for ${email}.`,
    });
  },

  async resetPassword({ token, newPassword }) {
    if (!USE_MOCK_API) {
      return apiClient.post('/auth/reset-password', { token, newPassword });
    }
    return mockDelay({
      message: 'Password updated in demonstration mode.',
    });
  },
};
