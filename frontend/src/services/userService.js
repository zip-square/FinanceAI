import apiClient, { USE_MOCK_API, mockDelay } from './apiClient';
import { INITIAL_MOCK_USERS } from '../data/mockUsers';

const STORAGE_KEY = 'fintechpulse_mock_users';

function readLocalUsers() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_MOCK_USERS));
  return INITIAL_MOCK_USERS;
}

function writeLocalUsers(users) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(users));
}

export const userService = {
  async getUsers() {
    if (!USE_MOCK_API) {
      const res = await apiClient.get('/users');
      return res?.data || [];
    }
    return mockDelay(readLocalUsers(), 150);
  },

  async getUserById(id) {
    if (!USE_MOCK_API) {
      const users = await this.getUsers();
      const found = users.find((u) => u.id === id || u.user_id === id);
      if (!found) throw new Error('User not found.');
      return found;
    }
    const users = readLocalUsers();
    const user = users.find((u) => u.id === id);
    if (!user) throw new Error('User not found.');
    return mockDelay(user, 120);
  },

  async createUser(payload) {
    if (!USE_MOCK_API) {
      const res = await apiClient.post('/users', {
        name: payload.name,
        email: payload.email,
        role: payload.role || 'Analyst',
        status: payload.status || 'Active',
      });
      return res?.data;
    }
    const users = readLocalUsers();
    const created = {
      ...payload,
      id: `usr-${Date.now()}`,
      joinedDate: new Date().toISOString().slice(0, 10),
      lastActive: 'Just created',
    };
    writeLocalUsers([created, ...users]);
    return mockDelay(created, 150);
  },

  async updateUser(id, payload) {
    if (!USE_MOCK_API) {
      const res = await apiClient.put(`/users/${id}`, {
        role: payload.role,
        status: payload.status,
        email: payload.email,
      });
      return res?.data;
    }
    const users = readLocalUsers();
    const updated = users.map((u) => (u.id === id ? { ...u, ...payload } : u));
    writeLocalUsers(updated);
    return mockDelay(updated.find((u) => u.id === id) || { id, ...payload }, 150);
  },

  async deleteUser(id) {
    if (!USE_MOCK_API) {
      const res = await apiClient.delete(`/users/${id}`);
      return res?.data;
    }
    const users = readLocalUsers();
    const updated = users.filter((u) => u.id !== id);
    writeLocalUsers(updated);
    return mockDelay({ deletedId: id }, 150);
  },
};
