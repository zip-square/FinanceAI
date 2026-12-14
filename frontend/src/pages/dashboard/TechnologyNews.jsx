import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Clock,
  Newspaper,
  X,
  ArrowRight,
  Sparkles,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { newsService } from '../../services/newsService';
import { USE_MOCK_API } from '../../services/apiClient';
import { useLanguage } from '../../context/LanguageContext';
import { NEWS_CATEGORIES } from '../../data/sampleData';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';

function NewsVisualBanner({ category, accentColor = '#2563EB', imageUrl = null, title = '', compact = false }) {
  const [imgFailed, setImgFailed] = useState(false);
  const showPhoto = Boolean(imageUrl && !imgFailed);

  return (
    <div
      className={`relative overflow-hidden flex items-end p-4 ${
        compact ? 'h-36' : 'h-48 sm:h-56'
      }`}
      style={{
        background: `linear-gradient(135deg, #0F172A 0%, ${accentColor}44 100%)`,
      }}
    >
      {showPhoto ? (
        <>
          <img
            src={imageUrl}
            alt={title || category}
            onError={() => setImgFailed(true)}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
        </>
      ) : (
        <svg
          className="absolute right-3 top-3 h-24 w-24 opacity-25 text-white"
          viewBox="0 0 100 100"
          fill="none"
        >
          <circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="2" />
          <path d="M20 60 L40 42 L58 55 L82 28" stroke="currentColor" strokeWidth="3" />
          <path d="M20 75 L45 62 L65 70 L85 45" stroke="currentColor" strokeWidth="2" opacity="0.6" />
        </svg>
      )}
      <span
        className="relative z-10 inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold text-white shadow"
        style={{ backgroundColor: accentColor }}
      >
        {category}
      </span>
    </div>
  );
}

const LIVE_NEWS_CATEGORIES = [
  'All',
  'AI & Semiconductors',
  'Cloud & Enterprise',
  'Market Movers',
  'EV & Robotics',
  'Garment & Supply Tech',
];

export default function TechnologyNews() {
  const { language } = useLanguage();
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [categories, setCategories] = useState(
    USE_MOCK_API ? NEWS_CATEGORIES : LIVE_NEWS_CATEGORIES
  );
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeArticle, setActiveArticle] = useState(null);

  const [aiBrief, setAiBrief] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const loadNews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await newsService.getNews({ category, query });
      setArticles(res.items || []);
      if (Array.isArray(res.categories) && res.categories.length > 0) {
        setCategories(res.categories);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [category, query]);

  useEffect(() => {
    loadNews();
  }, [loadNews]);

  const handleAnalyzeNews = async () => {
    if (aiLoading || USE_MOCK_API) return;
    setAiLoading(true);
    setAiError('');
    try {
      const brief = await newsService.analyzeNewsWithGemini({ category, query, language });
      setAiBrief(brief);
    } catch (err) {
      setAiError(err.message || 'Gemini news brief failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const featured = articles.filter((a) => a.featured);
  const standard = articles.filter((a) => !a.featured);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Technical &amp; Stock Market News
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {USE_MOCK_API
              ? 'Curated enterprise briefings across AI, cloud, semiconductors, and robotics.'
              : 'Real-time technology & equity market headlines paired with Gemini News Intelligence.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ticker or tech topic..."
              className="enterprise-input pl-9"
            />
          </div>

          {!USE_MOCK_API && (
            <button
              type="button"
              onClick={handleAnalyzeNews}
              disabled={aiLoading}
              className="btn-primary text-xs py-2.5"
            >
              <Sparkles className={`h-4 w-4 ${aiLoading ? 'animate-spin' : ''}`} />
              {aiLoading ? 'Analyzing News...' : 'Gemini News Brief'}
            </button>
          )}

          <button
            type="button"
            onClick={loadNews}
            disabled={loading}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#16243A]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Gemini Live News Brief */}
      {aiError && (
        <div className="rounded-lg border border-[#DC4545]/40 bg-[#DC4545]/10 px-4 py-3 text-sm text-[#DC4545]">
          {aiError}
        </div>
      )}

      {aiBrief && (
        <div className="enterprise-card p-5 border-[#2563EB]/40 bg-[#2563EB]/5 dark:bg-[#2563EB]/10 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#2563EB] flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              Gemini Market News Intelligence ({aiBrief.articles_analyzed} live headlines analyzed)
            </h2>
            <span className="text-[11px] text-slate-400">
              {aiBrief.model_used} • {aiBrief.token_usage?.total_tokens ?? 0} tokens
            </span>
          </div>
          <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
            {aiBrief.summary}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Market Impact
              </p>
              <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                {(aiBrief.market_impact || []).map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="font-semibold text-[#16A34A] mb-1">Tickers to Watch</p>
              <div className="flex flex-wrap gap-1.5">
                {(aiBrief.tickers_to_watch || []).map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-[#16A34A]/15 text-[#16A34A] px-2.5 py-0.5 font-bold"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <p className="font-semibold text-amber-600 dark:text-amber-400 mb-1">Key Risks</p>
              <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                {(aiBrief.risks || []).map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => (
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
        <LoadingState message="Fetching live technology & stock market news..." />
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
                    <NewsVisualBanner
                      category={item.category}
                      accentColor={item.accentColor}
                      imageUrl={item.imageUrl}
                      title={item.title}
                    />
                    <div className="p-5">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                        <span className="font-semibold text-[#2563EB]">
                          Live • {item.source}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" /> {item.publishedAt}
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
                      imageUrl={item.imageUrl}
                      title={item.title}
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
                    <span className="text-[11px] text-slate-400">{item.relatedCompany}</span>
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
              imageUrl={activeArticle.imageUrl}
              title={activeArticle.title}
              compact
            />
            <div className="p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[#2563EB]">
                    {activeArticle.source} • {activeArticle.publishedAt}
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

              <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Newspaper className="h-4 w-4" /> Related: {activeArticle.relatedCompany}
                </span>
                <div className="flex items-center gap-2">
                  {activeArticle.url && (
                    <a
                      href={activeArticle.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#2563EB]"
                    >
                      Open Source <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <button onClick={() => setActiveArticle(null)} className="btn-primary py-2">
                    Close Briefing
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
