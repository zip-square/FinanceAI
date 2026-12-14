import apiClient, { fetchBackendHealth } from './apiClient';

export const garmentConnectService = {
  async getHealth() {
    return fetchBackendHealth();
  },

  async getMe() {
    const res = await apiClient.get('/auth/me');
    return res.data;
  },

  async getDashboard() {
    const res = await apiClient.get('/dashboard');
    return res.data;
  },

  async uploadDataset({ file, datasetType = 'financial_transactions', isSampleData = false }) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('dataset_type', datasetType);
    formData.append('is_sample_data', String(isSampleData));

    const res = await apiClient.post('/financial/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  async getWeeklyFinancials(params = {}) {
    const res = await apiClient.get('/financial/weekly', { params });
    return res.data;
  },

  async analyzeFinancials(payload) {
    const res = await apiClient.post('/financial/analyze', payload);
    return res.data;
  },

  async getCrossBorderMovements(params = {}) {
    const res = await apiClient.get('/financial/cross-border', { params });
    return res.data;
  },

  async getOperations(params = {}) {
    const res = await apiClient.get('/operations', { params });
    return res.data;
  },

  async getTurnaround(params = {}) {
    const res = await apiClient.get('/operations/turnaround', { params });
    return res.data;
  },

  async submitWorkerFeedback(payload) {
    const res = await apiClient.post('/operations/worker-feedback', payload);
    return res.data;
  },

  async runDecisionSupport(payload) {
    // POST /api/v1/decision-support returns the DecisionSupportResponse directly
    return apiClient.post('/decision-support', payload);
  },

  async runAIAnalysis(payload) {
    const res = await apiClient.post('/ai/analyze', payload);
    return res.data;
  },

  async getResearchUpdates(params = {}) {
    const res = await apiClient.get('/research/updates', { params });
    return res.data;
  },

  async getGrants(params = {}) {
    const res = await apiClient.get('/grants', { params });
    return res.data;
  },

  async getEconomicIndicators(params = {}) {
    const res = await apiClient.get('/economic-indicators', { params });
    return res.data;
  },

  async getStockPortfolio() {
    const res = await apiClient.get('/stocks/portfolio');
    return res.data;
  },

  async saveStockPortfolio(holdings) {
    const res = await apiClient.put('/stocks/portfolio', holdings);
    return res.data;
  },

  async analyzeInvestedStocks(payload) {
    const res = await apiClient.post('/stocks/analyze', payload);
    return res.data;
  },

  async voiceAgentChat(payload) {
    const res = await apiClient.post('/voice-agent/chat', payload);
    return res.data;
  },
};
