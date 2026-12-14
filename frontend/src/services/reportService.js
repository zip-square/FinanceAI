import apiClient, { USE_MOCK_API, mockDelay } from './apiClient';
import {
  COMPANIES,
  TECH_GROWTH_TIMELINE,
  TECH_INDUSTRY_METRICS,
  TECH_ADOPTION_TRENDS,
  REPORT_TEMPLATES,
} from '../data/sampleData';

export const reportService = {
  async getTechnologyGrowthData() {
    if (!USE_MOCK_API) {
      return apiClient.get('/reports/technology-growth');
    }
    return mockDelay({
      timeline: TECH_GROWTH_TIMELINE,
      metrics: TECH_INDUSTRY_METRICS,
      adoptionTrends: TECH_ADOPTION_TRENDS,
    });
  },

  async getReportTemplates() {
    if (!USE_MOCK_API) {
      return apiClient.get('/reports/templates');
    }
    return mockDelay(REPORT_TEMPLATES);
  },

  async getReportRows(reportId) {
    if (!USE_MOCK_API) {
      return apiClient.get(`/reports/${reportId}/export`);
    }
    if (reportId === 'rep-fin') {
      return mockDelay(
        COMPANIES.map((c) => ({
          Ticker: c.ticker,
          Company: c.fullName,
          Industry: c.industry,
          Annual_Revenue_USD: c.annualRevenue,
          YoY_Growth_Pct: c.revenueGrowthYoY,
          Market_Cap_USD: c.marketCap,
          PE_Ratio: c.peRatio,
          RD_Spend_Billions: c.rdSpendBillions,
        }))
      );
    }
    if (reportId === 'rep-comp') {
      return mockDelay(
        COMPANIES.map((c) => ({
          Ticker: c.ticker,
          Company: c.name,
          CEO: c.ceo,
          Headquarters: c.headquarters,
          Employees: c.employees,
          AI_Readiness_Score: c.aiReadinessScore,
          Annual_Revenue_USD: c.annualRevenue,
        }))
      );
    }
    if (reportId === 'rep-stock') {
      return mockDelay(
        COMPANIES.map((c) => ({
          Ticker: c.ticker,
          Company: c.name,
          Price_USD: c.stockPrice,
          Daily_Change_USD: c.dailyChange,
          Daily_Change_Pct: c.dailyChangePercent,
          Day_High: c.dayHigh,
          Day_Low: c.dayLow,
          Week52_High: c.week52High,
          Week52_Low: c.week52Low,
        }))
      );
    }
    return mockDelay(
      TECH_INDUSTRY_METRICS.map((m) => ({
        Sector: m.sector,
        Market_Size_2026: m.marketSize2026,
        YoY_Growth_Pct: m.yoyGrowth,
        CAGR_5Yr: m.cagr5Yr,
        Enterprise_Adoption_Pct: m.enterpriseAdoption,
        Top_Leader: m.topLeader,
        Outlook: m.outlook,
      }))
    );
  },
};
