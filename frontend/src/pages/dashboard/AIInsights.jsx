import { useState } from 'react';
import { Sparkles, Send, RefreshCw, Bot, User, Cpu } from 'lucide-react';
import {
  COMPANIES,
  AI_INSIGHTS_MOCK,
  AI_SUGGESTED_QUESTIONS,
} from '../../data/sampleData';

export default function AIInsights() {
  const [selectedId, setSelectedId] = useState('nvda');
  const [generating, setGenerating] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState('Static Demo Snapshot');
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'msg-1',
      sender: 'assistant',
      text: 'Welcome to FinTechPulse AI Insights. Select a company or ask a question below. (Note: Responses are static frontend demonstrations; Google Gemini API will be connected by the backend team.)',
    },
  ]);

  const company = COMPANIES.find((c) => c.id === selectedId) || COMPANIES[0];
  const insight = AI_INSIGHTS_MOCK[selectedId] || AI_INSIGHTS_MOCK.nvda;

  const handleGenerate = () => {
    setGenerating(true);
    setTimeout(() => {
      setGenerating(false);
      setLastRefreshed(`Refreshed ${new Date().toLocaleTimeString()} (Demo)`);
    }, 450);
  };

  const buildDemoReply = (promptText) => {
    const q = promptText.toLowerCase();
    if (q.includes('nvidia') && q.includes('microsoft')) {
      return 'Demo Analysis: NVIDIA leads hardware compute margin expansion (+94.2% YoY), while Microsoft captures recurring enterprise software monetization via Azure AI and M365 Copilot (+16.4% YoY).';
    }
    if (q.includes('capex') || q.includes('risk')) {
      return 'Demo Analysis: Key 2026 hyperscaler capex risks include power grid constraints, custom silicon competition (TPUs/Trainium), and enterprise AI ROI payback timelines.';
    }
    if (q.includes('robotics')) {
      return 'Demo Analysis: Tesla (Optimus & FSD) and NVIDIA (Isaac / Omniverse simulation) hold the strongest physical AI & robotics catalysts, aligned with the 22% YoY robotics sector growth.';
    }
    return `Demo Analysis for ${company.name} (${company.ticker}): ${insight.businessSummary} ${insight.recommendation}`;
  };

  const handleAsk = (textToSend) => {
    const trimmed = (textToSend ?? question).trim();
    if (!trimmed) return;

    const userMsg = { id: `u-${Date.now()}`, sender: 'user', text: trimmed };
    const aiMsg = {
      id: `a-${Date.now() + 1}`,
      sender: 'assistant',
      text: buildDemoReply(trimmed),
    };

    setMessages((prev) => [...prev, userMsg, aiMsg]);
    if (!textToSend) setQuestion('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              AI Insights Workspace
            </h1>
            <span className="rounded-full bg-[#2563EB]/15 text-[#2563EB] px-2.5 py-0.5 text-xs font-semibold">
              Gemini UI Placeholder
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Frontend interface prepared for future Google Gemini backend integration.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="enterprise-input w-auto py-2 text-sm font-medium"
          >
            {COMPANIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.ticker})
              </option>
            ))}
          </select>

          <button onClick={handleGenerate} disabled={generating} className="btn-primary">
            <RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
            {generating ? 'Generating...' : 'Generate Insights'}
          </button>
        </div>
      </div>

      {/* Insight Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="enterprise-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] mb-2">
            Business Performance Summary
          </p>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {insight.businessSummary}
          </p>
        </div>

        <div className="enterprise-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#16A34A] mb-2">
            Stock Trend Summary
          </p>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {insight.stockTrend}
          </p>
        </div>

        <div className="enterprise-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-purple-500 mb-2">
            Technology Growth Insights
          </p>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {insight.techGrowth}
          </p>
        </div>

        <div className="enterprise-card p-5 border-[#2563EB]/40 bg-[#2563EB]/5 dark:bg-[#2563EB]/10">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5" /> AI Recommendation Placeholder
            </p>
            <span className="text-[11px] text-slate-400">{lastRefreshed}</span>
          </div>
          <p className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
            {insight.recommendation}
          </p>
        </div>
      </div>

      {/* Chat Q&A Interface */}
      <div className="enterprise-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Ask Intelligence Assistant (Static Demo)
            </h2>
          </div>
          <span className="text-xs text-slate-400">Context: {company.fullName}</span>
        </div>

        {/* Suggested Questions */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-[#111D32] border-b border-slate-200 dark:border-slate-700/60 flex flex-wrap gap-2">
          {AI_SUGGESTED_QUESTIONS.map((sq) => (
            <button
              key={sq}
              type="button"
              onClick={() => handleAsk(sq)}
              className="rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16243A] px-3 py-1 text-xs text-slate-700 dark:text-slate-200 hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
            >
              {sq}
            </button>
          ))}
        </div>

        {/* Messages */}
        <div className="p-5 space-y-4 max-h-80 overflow-y-auto">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex items-start gap-3 ${
                m.sender === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {m.sender === 'assistant' && (
                <div className="h-8 w-8 rounded-full bg-[#2563EB]/15 text-[#2563EB] flex items-center justify-center shrink-0">
                  <Bot className="h-4 w-4" />
                </div>
              )}
              <div
                className={`max-w-xl rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                  m.sender === 'user'
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-slate-100 dark:bg-[#111D32] text-slate-800 dark:text-slate-200'
                }`}
              >
                {m.text}
              </div>
              {m.sender === 'user' && (
                <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="p-4 border-t border-slate-200 dark:border-slate-700/60 flex items-center gap-3"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={`Ask about ${company.name} financials, stock trends, or tech growth...`}
            className="enterprise-input flex-1"
          />
          <button type="submit" className="btn-primary">
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
