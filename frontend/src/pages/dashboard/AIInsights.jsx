import { useState } from 'react';
import { Sparkles, Send, RefreshCw, Bot, User, Cpu, AlertCircle } from 'lucide-react';
import {
  COMPANIES,
  AI_INSIGHTS_MOCK,
  AI_SUGGESTED_QUESTIONS,
} from '../../data/sampleData';
import { USE_MOCK_API } from '../../services/apiClient';
import { garmentConnectService } from '../../services/garmentConnectService';

const GARMENT_SUGGESTED_QUESTIONS = [
  'Why are our supplier payments getting delayed, and what actions should management take?',
  'Which destination countries received the most cross-border funds?',
  'Where are our 24-hour production turnaround bottlenecks?',
  'What financial risks and missing information exist in our current records?',
];

export default function AIInsights() {
  const [selectedId, setSelectedId] = useState('nvda');
  const [generating, setGenerating] = useState(false);
  const [asking, setAsking] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastRefreshed, setLastRefreshed] = useState(
    USE_MOCK_API ? 'Static Demo Snapshot' : 'Live Gemini + DSS Ready'
  );
  const [liveInsight, setLiveInsight] = useState(null);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'msg-1',
      sender: 'assistant',
      text: USE_MOCK_API
        ? 'Welcome to FinTechPulse AI Insights (Demo Mode). Select a company or ask a question below.'
        : 'Connected to Garment Connect Decision Support & Google Gemini Backend. Ask a management, financial, or operations question grounded in your verified organisation data.',
    },
  ]);

  const company = COMPANIES.find((c) => c.id === selectedId) || COMPANIES[0];
  const mockInsight = AI_INSIGHTS_MOCK[selectedId] || AI_INSIGHTS_MOCK.nvda;

  const activeCards = liveInsight
    ? {
        businessSummary: liveInsight.executive_summary || liveInsight.summary,
        stockTrend: (liveInsight.supporting_metrics || liveInsight.evidence || []).join(' • ') || 'No supporting metrics returned.',
        techGrowth: (liveInsight.identified_patterns || liveInsight.findings || []).join(' • ') || 'No patterns flagged.',
        recommendation:
          (liveInsight.recommended_actions || []).join(' • ') ||
          (liveInsight.recommendations || []).map((r) => `${r.problem}: ${r.suggested_action}`).join(' • ') ||
          'Review missing information before acting.',
      }
    : mockInsight;

  const handleGenerate = async () => {
    setErrorMsg('');
    setGenerating(true);
    try {
      if (USE_MOCK_API) {
        await new Promise((r) => setTimeout(r, 350));
        setLastRefreshed(`Refreshed ${new Date().toLocaleTimeString()} (Demo)`);
        return;
      }
      const res = await garmentConnectService.analyzeFinancials({
        question: 'Provide a weekly executive financial and cross-border intelligence summary.',
        include_cross_border: true,
        save_report: false,
      });
      setLiveInsight(res.ai_interpretation);
      setLastRefreshed(`Gemini Live (${new Date().toLocaleTimeString()})`);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to generate Gemini insights.');
    } finally {
      setGenerating(false);
    }
  };

  const buildDemoReply = (promptText) => {
    const q = promptText.toLowerCase();
    if (q.includes('nvidia') && q.includes('microsoft')) {
      return 'Demo Analysis: NVIDIA leads hardware compute margin expansion (+94.2% YoY), while Microsoft captures recurring enterprise software monetization via Azure AI and M365 Copilot (+16.4% YoY).';
    }
    if (q.includes('capex') || q.includes('risk')) {
      return 'Demo Analysis: Key 2026 hyperscaler capex risks include power grid constraints, custom silicon competition (TPUs/Trainium), and enterprise AI ROI payback timelines.';
    }
    return `Demo Analysis for ${company.name} (${company.ticker}): ${mockInsight.businessSummary} ${mockInsight.recommendation}`;
  };

  const handleAsk = async (textToSend) => {
    const trimmed = (textToSend ?? question).trim();
    if (!trimmed || asking) return;

    setErrorMsg('');
    const userMsg = { id: `u-${Date.now()}`, sender: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setQuestion('');

    if (USE_MOCK_API) {
      const aiMsg = {
        id: `a-${Date.now() + 1}`,
        sender: 'assistant',
        text: buildDemoReply(trimmed),
      };
      setMessages((prev) => [...prev, aiMsg]);
      return;
    }

    setAsking(true);
    try {
      const dss = await garmentConnectService.runDecisionSupport({
        query: trimmed,
        domain_hint: 'auto',
        save_report: true,
      });
      setLiveInsight(dss);
      const recsText = (dss.recommendations || [])
        .map((r) => `[${String(r.priority || 'medium').toUpperCase()}] ${r.problem} -> ${r.suggested_action}`)
        .join('\n');
      const missingText = (dss.missing_information || []).length
        ? `\nMissing data: ${dss.missing_information.join('; ')}`
        : '';
      const replyText = `${dss.summary}\n${recsText}${missingText}\n(Confidence: ${dss.confidence})`;
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now() + 1}`, sender: 'assistant', text: replyText.trim() },
      ]);
    } catch (err) {
      setErrorMsg(err.message || 'Decision support request failed.');
    } finally {
      setAsking(false);
    }
  };

  const suggested = USE_MOCK_API ? AI_SUGGESTED_QUESTIONS : GARMENT_SUGGESTED_QUESTIONS;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              AI Insights Workspace
            </h1>
            <span className="rounded-full bg-[#2563EB]/15 text-[#2563EB] px-2.5 py-0.5 text-xs font-semibold">
              {USE_MOCK_API ? 'Demo Mode' : 'Live Gemini DSS'}
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {USE_MOCK_API
              ? 'Frontend demonstration mode. Set VITE_USE_MOCK_API=false to query the live Gemini backend.'
              : 'Connected to /api/v1/financial/analyze and /api/v1/decision-support.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {USE_MOCK_API && (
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
          )}

          <button onClick={handleGenerate} disabled={generating} className="btn-primary">
            <RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
            {generating ? 'Generating...' : 'Generate Insights'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-[#DC4545]/40 bg-[#DC4545]/10 px-4 py-3 text-sm text-[#DC4545]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Insight Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="enterprise-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] mb-2">
            {USE_MOCK_API ? 'Business Performance Summary' : 'Executive Summary'}
          </p>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {activeCards.businessSummary}
          </p>
        </div>

        <div className="enterprise-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#16A34A] mb-2">
            {USE_MOCK_API ? 'Stock Trend Summary' : 'Verified Evidence & Metrics'}
          </p>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {activeCards.stockTrend}
          </p>
        </div>

        <div className="enterprise-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-purple-500 mb-2">
            {USE_MOCK_API ? 'Technology Growth Insights' : 'Identified Patterns & Findings'}
          </p>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {activeCards.techGrowth}
          </p>
        </div>

        <div className="enterprise-card p-5 border-[#2563EB]/40 bg-[#2563EB]/5 dark:bg-[#2563EB]/10">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5" /> Management Recommendations
            </p>
            <span className="text-[11px] text-slate-400">{lastRefreshed}</span>
          </div>
          <p className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
            {activeCards.recommendation}
          </p>
        </div>
      </div>

      {/* Chat Q&A Interface */}
      <div className="enterprise-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {USE_MOCK_API
                ? 'Ask Intelligence Assistant (Demo)'
                : 'Management Decision Support Assistant (Live Backend)'}
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            {USE_MOCK_API ? `Context: ${company.fullName}` : 'Org-isolated Context'}
          </span>
        </div>

        {/* Suggested Questions */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-[#111D32] border-b border-slate-200 dark:border-slate-700/60 flex flex-wrap gap-2">
          {suggested.map((sq) => (
            <button
              key={sq}
              type="button"
              disabled={asking}
              onClick={() => handleAsk(sq)}
              className="rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16243A] px-3 py-1 text-xs text-slate-700 dark:text-slate-200 hover:border-[#2563EB] hover:text-[#2563EB] transition-colors disabled:opacity-50"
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
                className={`max-w-xl whitespace-pre-line rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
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
            placeholder="Ask about supplier delays, cross-border movements, turnaround bottlenecks, or grants..."
            className="enterprise-input flex-1"
          />
          <button type="submit" disabled={asking} className="btn-primary">
            <Send className="h-4 w-4" />
            {asking ? 'Analyzing...' : 'Ask'}
          </button>
        </form>
      </div>
    </div>
  );
}
