import apiClient, { USE_MOCK_API, mockDelay } from './apiClient';
import { TECHNOLOGY_NEWS, NEWS_CATEGORIES } from '../data/sampleData';

export const newsService = {
  async getNews({ category = 'All', query = '' } = {}) {
    if (!USE_MOCK_API) {
      const params = category && category !== 'All' ? { category } : {};
      const resp = await apiClient.get('/research/updates', { params });
      const updates = resp?.data?.updates || [];
      const q = query.trim().toLowerCase();
      const items = updates
        .map((u) => ({
          id: u.id,
          title: u.title,
          summary: u.summary,
          category: u.category || 'Research',
          source: u.source_name || 'Verified Source',
          url: u.source_url,
          publishedAt: u.published_at,
          relatedCompany: u.relevance_to_garments || 'Garment & Textile Sector',
          isSampleData: Boolean(u.is_sample_data),
        }))
        .filter(
          (item) =>
            !q ||
            item.title.toLowerCase().includes(q) ||
            item.summary.toLowerCase().includes(q)
        );
      const cats = ['All', ...new Set(items.map((i) => i.category))];
      return {
        items,
        categories: cats,
        dataNotice: resp?.data?.data_notice,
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
};
