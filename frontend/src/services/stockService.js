import apiClient, { USE_MOCK_API, mockDelay } from './apiClient';
import { COMPANIES } from '../data/sampleData';

const HOLDINGS_STORAGE_KEY = 'garment_connect_stock_holdings';

export const stockService = {
  async getStockQuotes() {
    if (!USE_MOCK_API) {
      return mockDelay(COMPANIES, 80);
    }
    return mockDelay(COMPANIES);
  },

  async getStockHistory(ticker, range = '1M') {
    const company = COMPANIES.find((c) => c.ticker === ticker || c.id === ticker);
    if (!company) throw new Error('Ticker not found.');
    return mockDelay(company.stockHistory[range] || company.stockHistory['1M']);
  },

  loadLocalHoldings() {
    try {
      const raw = localStorage.getItem(HOLDINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [
      { ticker: 'NVDA', company_name: 'NVIDIA Corp', shares: 10, buy_price: 115.0, currency: 'USD' },
      { ticker: 'MSFT', company_name: 'Microsoft Corp', shares: 5, buy_price: 410.0, currency: 'USD' },
    ];
  },

  saveLocalHoldings(holdings) {
    try {
      localStorage.setItem(HOLDINGS_STORAGE_KEY, JSON.stringify(holdings));
    } catch {
      // ignore
    }
  },

  async getInvestedPortfolio() {
    const local = this.loadLocalHoldings();
    if (USE_MOCK_API) return local;
    try {
      const res = await apiClient.get('/stocks/portfolio');
      const remote = res?.data;
      if (Array.isArray(remote) && remote.length > 0) {
        this.saveLocalHoldings(remote);
        return remote;
      }
      return local;
    } catch {
      return local;
    }
  },

  async getLiveSingleQuote(symbol) {
    if (USE_MOCK_API) return null;
    const res = await apiClient.get('/stocks/quote', {
      params: { symbol: symbol.trim() },
    });
    return res?.data || null;
  },

  async analyzeInvestedStocks({ holdings, question, language = 'English', fetchLiveQuotes = true }) {
    this.saveLocalHoldings(holdings);
    const res = await apiClient.post('/stocks/analyze', {
      holdings,
      question,
      language,
      fetch_live_quotes: fetchLiveQuotes,
    });
    return res.data;
  },
};
