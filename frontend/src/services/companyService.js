import apiClient, { USE_MOCK_API, mockDelay } from './apiClient';
import {
  COMPANIES,
  AGGREGATE_REVENUE_TIMELINE,
  RECENT_COMPANY_UPDATES,
} from '../data/sampleData';

export const companyService = {
  async getAllCompanies() {
    if (!USE_MOCK_API) {
      const dashResp = await apiClient.get('/dashboard');
      const dash = dashResp?.data;
      if (!dash) return [];
      return [
        {
          id: dash.company_id,
          name: dash.company_name,
          fullName: dash.company_name,
          ticker: 'GC-ORG',
          industry: 'Garment & Textile',
          annualRevenue: dash.financial_overview?.total_incoming || 0,
          marketCap: dash.financial_overview?.net_cash_flow || 0,
          stockPrice: dash.operations_overview?.sla_compliance_rate_pct || 0,
          dailyChangePercent: 0,
          revenueGrowthYoY: 0,
          aiReadinessScore: dash.operations_overview?.hygiene_compliance_rate_pct || 0,
        },
      ];
    }
    return mockDelay(COMPANIES);
  },

  async getCompanyById(id) {
    if (!USE_MOCK_API) {
      const list = await this.getAllCompanies();
      return list.find((c) => c.id === id) || list[0];
    }
    const found = COMPANIES.find((c) => c.id === id || c.ticker === id);
    if (!found) throw new Error('Company not found.');
    return mockDelay(found);
  },

  async getOverviewSummary() {
    if (!USE_MOCK_API) {
      const [dashResp, weeklyResp] = await Promise.all([
        apiClient.get('/dashboard'),
        apiClient.get('/financial/weekly').catch(() => ({ data: { weeks: [] } })),
      ]);
      const dash = dashResp?.data || {};
      const weeks = weeklyResp?.data?.weeks || [];
      const stockPoints = weeks.map((w) => ({
        label: w.week_label,
        price: w.net_cash_flow,
      }));
      return {
        liveDashboard: dash,
        companies: [
          {
            id: dash.company_id || 'org',
            name: dash.company_name || 'Garment Connect Organisation',
            ticker: 'GC-ORG',
            industry: 'Garment & Textile',
            annualRevenue: dash.financial_overview?.total_incoming || 0,
            marketCap: dash.financial_overview?.net_cash_flow || 0,
            stockPrice: dash.operations_overview?.sla_compliance_rate_pct || 0,
            dailyChangePercent: 0,
            revenueGrowthYoY: 0,
            aiReadinessScore: dash.operations_overview?.hygiene_compliance_rate_pct || 0,
            stockHistory: { '1Y': stockPoints },
          },
        ],
        revenueTimeline: weeks.map((w) => ({
          period: w.week_label,
          totalRevenue: w.total_incoming,
          aiSegment: w.total_outgoing,
        })),
        recentUpdates: (dash.recent_alerts || []).map((alert, idx) => ({
          id: `alert-${idx}`,
          company: dash.company_name || 'Garment Connect',
          title: alert,
          date: new Date().toISOString().slice(0, 10),
          impact: alert.startsWith('[HIGH]') ? 'Negative' : 'Neutral',
        })),
      };
    }
    return mockDelay({
      companies: COMPANIES,
      revenueTimeline: AGGREGATE_REVENUE_TIMELINE,
      recentUpdates: RECENT_COMPANY_UPDATES,
    });
  },
};
