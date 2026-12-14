import apiClient, { USE_MOCK_API, mockDelay } from './apiClient';
import { TECHNOLOGY_NEWS, NEWS_CATEGORIES } from '../data/sampleData';

export const newsService = {
  async getNews({ category = 'All', query = '' } = {}) {
    if (!USE_MOCK_API) {
      return apiClient.get('/news', { params: { category, q: query } });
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
};
