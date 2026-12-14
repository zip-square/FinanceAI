import axios from 'axios';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1'
).replace(/\/+$/, '');

export const API_ROOT_URL = API_BASE_URL.replace(/\/api\/v1$/, '');

export const USE_MOCK_API =
  import.meta.env.VITE_USE_MOCK_API === 'true';

export const TOKEN_STORAGE_KEY = 'fintechpulse_token';
export const COMPANY_STORAGE_KEY = 'garment_connect_company_id';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: attaches Supabase JWT access token and active X-Company-ID
apiClient.interceptors.request.use(
  (config) => {
    const token =
      localStorage.getItem(TOKEN_STORAGE_KEY) ||
      sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    const companyId =
      localStorage.getItem(COMPANY_STORAGE_KEY) ||
      sessionStorage.getItem(COMPANY_STORAGE_KEY);
    if (companyId) {
      config.headers['X-Company-ID'] = companyId;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: normalizes API errors for UI consumption
apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message =
      error?.response?.data?.detail ||
      error?.response?.data?.message ||
      error?.message ||
      'An unexpected network error occurred.';
    return Promise.reject(new Error(message));
  }
);

export async function fetchBackendHealth() {
  const res = await axios.get(`${API_ROOT_URL}/health`, { timeout: 10000 });
  return res.data;
}

/**
 * Helper for frontend-only demonstration mode.
 */
export async function mockDelay(data, delayMs = 220) {
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  return data;
}

export default apiClient;
