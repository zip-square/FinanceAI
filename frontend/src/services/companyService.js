import apiClient, { USE_MOCK_API, mockDelay } from './apiClient';
import {
  COMPANIES,
  AGGREGATE_REVENUE_TIMELINE,
  RECENT_COMPANY_UPDATES,
} from '../data/sampleData';

export const companyService = {
  async getAllCompanies() {
    if (!USE_MOCK_API) {
      return apiClient.get('/companies');
    }
    return mockDelay(COMPANIES);
  },

  async getCompanyById(id) {
    if (!USE_MOCK_API) {
      return apiClient.get(`/companies/${id}`);
    }
    const found = COMPANIES.find((c) => c.id === id || c.ticker === id);
    if (!found) throw new Error('Company not found.');
    return mockDelay(found);
  },

  async getOverviewSummary() {
    if (!USE_MOCK_API) {
      return apiClient.get('/companies/overview');
    }
    return mockDelay({
      companies: COMPANIES,
      revenueTimeline: AGGREGATE_REVENUE_TIMELINE,
      recentUpdates: RECENT_COMPANY_UPDATES,
    });
  },
};
