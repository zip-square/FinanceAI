import { useState, useEffect, useCallback } from 'react';
import { Search, Clock, Newspaper, X, ArrowRight } from 'lucide-react';
import { newsService } from '../../services/newsService';
import { NEWS_CATEGORIES } from '../../data/sampleData';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';

function NewsVisualBanner({ category, accentColor, compact = false }) {
  return (
    <div
      className={`relative overflow-hidden flex items-end p-4 ${
        compact ? 'h-36' : 'h-48 sm:h-56'
      }`}
      style={{
        background: `linear-gradient(135deg, #111D32 0%, ${accentColor}33 100%)`,
      }}
    >
      <svg
        className="absolute right-3 top-3 h-24 w-24 opacity-20 text-white"
        viewBox="0 0 100 100"
        fill="none"
      >
        <circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="2" />
        <path d="M20 60 L40 42 L58 55 L82 28" stroke="currentColor" strokeWidth="3" />
      </svg>
      <span
        className="relative z-10 inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold text-white"
        style={{ backgroundColor: accentColor }}
      >
        {category}
      </span>
    </div>
  );
}

export default function TechnologyNews() {
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeArticle, setActiveArticle] = useState(null);

  const loadNews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await newsService.getNews({ category, query });
      setArticles(res.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [category, query]);

  useEffect(() => {
    loadNews();
  }, [loadNews]);

  const featured = articles.filter((a) => a.featured);
  const standard = articles.filter((a) => !a.featured);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Technology News
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Curated enterprise briefings across AI, cloud, semiconductors, robotics, and security.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search news or company..."
            className="enterprise-input pl-9"
          />
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {NEWS_CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors ${
              category === cat
                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                : 'bg-white dark:bg-[#16243A] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#1E314E]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingState message="Loading technology news..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadNews} />
      ) : articles.length === 0 ? (
        <EmptyState
          title="No news articles found"
          description="Try clearing your search filter or selecting another category."
        />
      ) : (
        <div className="space-y-6">
          {/* Featured Stories */}
          {featured.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {featured.map((item) => (
                <article
                  key={item.id}
                  className="enterprise-card overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <NewsVisualBanner category={item.category} accentColor={item.accentColor} />
                    <div className="p-5">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                        <span className="font-semibold text-[#2563EB]">
                          Featured • {item.source}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" /> {item.readTime}
                        </span>
                      </div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                        {item.title}
                      </h2>
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                        {item.summary}
                      </p>
                    </div>
                  </div>
                  <div className="px-5 pb-5 flex items-center justify-between">
                    <span className="text-xs text-slate-400">
                      Related: <strong className="text-slate-600 dark:text-slate-200">{item.relatedCompany}</strong>
                    </span>
                    <button
                      onClick={() => setActiveArticle(item)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      Read More <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Standard News Cards */}
          {standard.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {standard.map((item) => (
                <article
                  key={item.id}
                  className="enterprise-card overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <NewsVisualBanner
                      category={item.category}
                      accentColor={item.accentColor}
                      compact
                    />
                    <div className="p-5">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                        <span>{item.source}</span>
                        <span>{item.publishedAt}</span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.summary}
                      </p>
                    </div>
                  </div>
                  <div className="px-5 pb-4 pt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-700/50">
                    <span className="text-[11px] text-slate-400">{item.readTime}</span>
                    <button
                      onClick={() => setActiveArticle(item)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      Read More <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Read More Modal */}
      {activeArticle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="enterprise-card max-w-2xl w-full overflow-hidden shadow-2xl">
            <NewsVisualBanner
              category={activeArticle.category}
              accentColor={activeArticle.accentColor}
              compact
            />
            <div className="p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[#2563EB]">
                    {activeArticle.source} • {activeArticle.publishedAt} • {activeArticle.readTime}
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {activeArticle.title}
                  </h2>
                </div>
                <button
                  onClick={() => setActiveArticle(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#111D32]"
                  aria-label="Close article"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <p className="mt-4 text-sm font-medium text-slate-700 dark:text-slate-200">
                {activeArticle.summary}
              </p>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeArticle.content}
              </p>

              <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Newspaper className="h-4 w-4" /> Related Company: {activeArticle.relatedCompany}
                </span>
                <button onClick={() => setActiveArticle(null)} className="btn-primary py-2">
                  Close Briefing
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
