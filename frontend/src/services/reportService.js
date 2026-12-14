import apiClient, { USE_MOCK_API, mockDelay } from './apiClient';
import {
  COMPANIES,
  TECH_GROWTH_TIMELINE,
  TECH_INDUSTRY_METRICS,
  TECH_ADOPTION_TRENDS,
  REPORT_TEMPLATES,
} from '../data/sampleData';

const GARMENT_REPORT_TEMPLATES = [
  {
    id: 'gc-weekly-fin',
    title: 'Weekly Financial & Cash Flow Summary',
    description: 'Weekly incoming funds, outgoing payments, net cash flow, and delayed settlements.',
    category: 'Financial',
    frequency: 'Weekly',
    rowCount: 'Live',
  },
  {
    id: 'gc-cross-border',
    title: 'Cross-Border Fund Movements Report',
    description: 'International fund flows by destination country, volume share, and week-over-week shifts.',
    category: 'Cross-Border',
    frequency: 'Weekly',
    rowCount: 'Live',
  },
  {
    id: 'gc-turnaround',
    title: '24-Hour Turnaround & SLA Report',
    description: 'Order turnaround durations, SLA compliance status, and department bottlenecks.',
    category: 'Operations',
    frequency: 'Daily',
    rowCount: 'Live',
  },
  ...REPORT_TEMPLATES,
];

export const reportService = {
  async getTechnologyGrowthData() {
    if (!USE_MOCK_API) {
      await apiClient.get('/research/updates').catch(() => null);
      return {
        timeline: TECH_GROWTH_TIMELINE,
        metrics: TECH_INDUSTRY_METRICS,
        adoptionTrends: TECH_ADOPTION_TRENDS,
      };
    }
    return mockDelay({
      timeline: TECH_GROWTH_TIMELINE,
      metrics: TECH_INDUSTRY_METRICS,
      adoptionTrends: TECH_ADOPTION_TRENDS,
    });
  },

  async getReportTemplates() {
    if (!USE_MOCK_API) {
      return GARMENT_REPORT_TEMPLATES;
    }
    return mockDelay(REPORT_TEMPLATES);
  },

  async getReportRows(reportId) {
    if (!USE_MOCK_API) {
      if (reportId === 'gc-weekly-fin') {
        const res = await apiClient.get('/financial/weekly');
        const weeks = res?.data?.weeks || [];
        if (weeks.length > 0) return weeks;
        return [{ Notice: 'No weekly financial transactions uploaded yet.' }];
      }
      if (reportId === 'gc-cross-border') {
        const res = await apiClient.get('/financial/cross-border');
        const countries = res?.data?.top_destination_countries || [];
        if (countries.length > 0) return countries;
        return [{ Notice: 'No cross-border movements uploaded yet.' }];
      }
      if (reportId === 'gc-turnaround') {
        const res = await apiClient.get('/operations/turnaround');
        const records = res?.data?.records || [];
        if (records.length > 0) return records;
        return [{ Notice: 'No turnaround records uploaded yet.' }];
      }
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
