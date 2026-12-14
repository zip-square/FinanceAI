import apiClient, { USE_MOCK_API, mockDelay } from './apiClient';
import { TECHNOLOGY_NEWS, NEWS_CATEGORIES } from '../data/sampleData';

const CATEGORY_COLORS = {
  'AI & Semiconductors': '#2563EB',
  'Cloud & Enterprise': '#0EA5E9',
  'Market Movers': '#16A34A',
  'EV & Robotics': '#A855F7',
  'Garment & Supply Tech': '#F59E0B',
};

export const newsService = {
  async getNews({ category = 'All', query = '' } = {}) {
    if (!USE_MOCK_API) {
      const resp = await apiClient.get('/news/live', {
        params: { category, q: query, limit: 18 },
      });
      const payload = resp?.data || {};
      const items = (payload.items || []).map((item, idx) => ({
        ...item,
        featured: idx < 2,
        readTime: 'Live Market RSS',
        accentColor: CATEGORY_COLORS[item.category] || '#2563EB',
        content: `${item.summary} (Source: ${item.source} • Related: ${item.relatedCompany})`,
      }));
      return {
        items,
        categories: payload.categories || NEWS_CATEGORIES,
        sourceStatus: payload.source_status,
      };
    }

    const filtered = TECHNOLOGY_NEWS.filter((item) => {
      const matchCat = category === 'All' || item.category === category;
      const q = query.trim().toLowerCase();
      const matchQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.relatedCompany.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
    return mockDelay({ items: filtered, categories: NEWS_CATEGORIES });
  },

  async analyzeNewsWithGemini({ category = 'All', query = '', language = 'English' } = {}) {
    const resp = await apiClient.post('/news/analyze', {
      category,
      language,
      query:
        query?.trim() ||
        'Summarize the biggest live technology stock market catalysts, tickers to watch, and risks today.',
    });
    return resp?.data;
  },
};
