import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

export const USE_MOCK_API =
  import.meta.env.VITE_USE_MOCK_API !== 'false';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: attaches future JWT token from localStorage
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('fintechpulse_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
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

/**
 * Helper for frontend-only demonstration mode.
 * Backend team can flip VITE_USE_MOCK_API=false once endpoints are live.
 */
export async function mockDelay(data, delayMs = 220) {
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  return data;
}

export default apiClient;
