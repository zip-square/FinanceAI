import apiClient, {
  COMPANY_STORAGE_KEY,
  USE_MOCK_API,
  mockDelay,
} from './apiClient';
import {
  COMPANIES,
  AGGREGATE_REVENUE_TIMELINE,
  RECENT_COMPANY_UPDATES,
} from '../data/sampleData';

async function withAutoOrgBootstrap(requestFn) {
  try {
    return await requestFn();
  } catch (err) {
    const msg = String(err?.message || '').toLowerCase();
    if (
      msg.includes('no active organisation membership') ||
      msg.includes('active membership access')
    ) {
      localStorage.removeItem(COMPANY_STORAGE_KEY);
      sessionStorage.removeItem(COMPANY_STORAGE_KEY);
      const boot = await apiClient.post('/auth/bootstrap-org', {
        company_name: 'Garment Connect Organisation',
        country: 'India',
        base_currency: 'USD',
      });
      const companyId = boot?.data?.company_id;
      if (companyId) {
        localStorage.setItem(COMPANY_STORAGE_KEY, companyId);
      }
      return await requestFn();
    }
    throw err;
  }
}

export const companyService = {
  async getAllCompanies() {
    if (!USE_MOCK_API) {
      const dashResp = await withAutoOrgBootstrap(() => apiClient.get('/dashboard'));
      const weeklyResp = await apiClient
        .get('/financial/weekly')
        .catch(() => ({ data: { weeks: [] } }));
      const dash = dashResp?.data;
      const weeks = weeklyResp?.data?.weeks || [];
      if (!dash) return COMPANIES;
      const orgProfile = {
        id: dash.company_id,
        name: dash.company_name,
        fullName: dash.company_name,
        ticker: 'GC-ORG',
        logoBg: '#2563EB',
        industry: 'Garment & Textile Manufacturing',
        ceo: 'Organisation Owner',
        headquarters: 'Garment Connect Workspace',
        founded: 2026,
        employees: 250,
        description:
          'Active Garment Connect organisation tracking cash flow, cross-border movements, 24-hour turnaround SLA, factory hygiene, and worker satisfaction.',
        annualRevenue: dash.financial_overview?.total_incoming || 0,
        marketCap: dash.financial_overview?.net_cash_flow || 0,
        rdSpendBillions: 0,
        peRatio: 0,
        stockPrice: dash.operations_overview?.sla_compliance_rate_pct || 0,
        dailyChangePercent: 0,
        revenueGrowthYoY: 0,
        aiReadinessScore: dash.operations_overview?.hygiene_compliance_rate_pct || 0,
        quarterlyFinancials: weeks.map((w) => ({
          quarter: w.week_label,
          revenue: Number((w.total_incoming / 1000).toFixed(2)),
          netIncome: Number((w.net_cash_flow / 1000).toFixed(2)),
        })),
        stockHistory: {
          '1Y': weeks.map((w) => ({ label: w.week_label, price: w.net_cash_flow })),
        },
      };
      return [orgProfile, ...COMPANIES];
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
      const dashResp = await withAutoOrgBootstrap(() => apiClient.get('/dashboard'));
      const weeklyResp = await apiClient
        .get('/financial/weekly')
        .catch(() => ({ data: { weeks: [] } }));
      const dash = dashResp?.data || {};
      const weeks = weeklyResp?.data?.weeks || [];
      const stockPoints = weeks.map((w) => ({
        label: w.week_label,
        price: w.net_cash_flow,
      }));
      const alerts = dash.recent_alerts || [];
      const updates =
        alerts.length > 0
          ? alerts.map((alert, idx) => ({
              id: `alert-${idx}`,
              ticker: 'GC',
              title: alert,
              detail: dash.company_name || 'Garment Connect Organisation',
              timestamp: new Date().toISOString().slice(0, 10),
              impact: alert.startsWith('[HIGH]') ? 'Negative' : 'Neutral',
            }))
          : [
              {
                id: 'gc-ready',
                ticker: 'GC',
                title: 'Workspace Ready — Upload Financial or Operations Dataset',
                detail:
                  'Open Garment Connect in the sidebar to upload CSV/XLSX transactions, cross-border movements, or turnaround records.',
                timestamp: new Date().toISOString().slice(0, 10),
                impact: 'Positive',
              },
            ];

      return {
        liveDashboard: dash,
        companies: [
          {
            id: dash.company_id || 'org',
            name: dash.company_name || 'Garment Connect Organisation',
            ticker: 'GC-ORG',
            logoBg: '#2563EB',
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
        recentUpdates: updates,
      };
    }
    return mockDelay({
      companies: COMPANIES,
      revenueTimeline: AGGREGATE_REVENUE_TIMELINE,
      recentUpdates: RECENT_COMPANY_UPDATES,
    });
  },
};
