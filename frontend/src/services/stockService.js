import apiClient, { USE_MOCK_API, mockDelay } from './apiClient';
import { COMPANIES } from '../data/sampleData';

export const stockService = {
  async getStockQuotes() {
    if (!USE_MOCK_API) {
      return apiClient.get('/stocks/quotes');
    }
    return mockDelay(COMPANIES);
  },

  async getStockHistory(ticker, range = '1M') {
    if (!USE_MOCK_API) {
      return apiClient.get(`/stocks/${ticker}/history`, { params: { range } });
    }
    const company = COMPANIES.find((c) => c.ticker === ticker || c.id === ticker);
    if (!company) throw new Error('Ticker not found.');
    return mockDelay(company.stockHistory[range] || company.stockHistory['1M']);
  },
};
