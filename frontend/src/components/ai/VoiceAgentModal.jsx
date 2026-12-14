import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Volume2,
  VolumeX,
  X,
  TrendingUp,
  Newspaper,
  Globe2,
  ChevronDown,
  ChevronUp,
  Send,
  AlertCircle,
} from 'lucide-react';
import AIFaceAvatar from './AIFaceAvatar';
import { garmentConnectService } from '../../services/garmentConnectService';
import { useAuth } from '../../context/AuthContext';

const INTELLIGENCE_MODES = [
  {
    id: 'market_intelligence',
    label: 'Market Intelligence',
    icon: Globe2,
    autoPrompt:
      'Give me a concise live Market Intelligence briefing combining current tech stock market news and my invested stocks.',
  },
  {
    id: 'stock_analysis',
    label: 'Stock Analysis',
    icon: TrendingUp,
    autoPrompt:
      'Analyze my invested stocks with live market quotes, P&L performance, and risks.',
  },
  {
    id: 'news_intelligence',
    label: 'News Intelligence',
    icon: Newspaper,
    autoPrompt:
      'Summarize today’s top real-time technology and stock market news headlines and tickers to watch.',
  },
];

export default function VoiceAgentModal({ open, onClose }) {
  const { user } = useAuth();

  const [activeMode, setActiveMode] = useState('market_intelligence');
  const [phase, setPhase] = useState('idle'); // idle | listening | thinking | speaking
  const [emotion, setEmotion] = useState('informative');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [showDetails, setShowDetails] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [lastHeard, setLastHeard] = useState('');
  const [spokenCaption, setSpokenCaption] = useState(
    'Connecting to Gemini & fetching live market intelligence...'
  );
  const [latestDetail, setLatestDetail] = useState(null);
  const [inputText, setInputText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const autoLoadedRef = useRef(false);
  const recognitionRef = useRef(null);
  const openRef = useRef(open);
  const phaseRef = useRef(phase);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const speechSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const readSavedHoldings = () => {
    try {
      const raw = localStorage.getItem('garment_connect_stock_holdings');
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      // ignore
    }
    return [
      { ticker: 'NVDA', company_name: 'NVIDIA Corp', shares: 10, buy_price: 115.0, currency: 'USD' },
      { ticker: 'MSFT', company_name: 'Microsoft Corp', shares: 5, buy_price: 410.0, currency: 'USD' },
    ];
  };

  const startAutoListeningRef = useRef(() => {});

  const speakText = useCallback(
    (text) => {
      if (!voiceEnabled || typeof window === 'undefined' || !window.speechSynthesis || !text) {
        setPhase('idle');
        if (openRef.current) startAutoListeningRef.current();
        return;
      }
      stopListening();
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.03;
      utterance.pitch = 1.05;
      utterance.onstart = () => setPhase('speaking');
      utterance.onend = () => {
        setPhase('idle');
        if (openRef.current) startAutoListeningRef.current();
      };
      utterance.onerror = () => {
        setPhase('idle');
        if (openRef.current) startAutoListeningRef.current();
      };
      setPhase('speaking');
      window.speechSynthesis.speak(utterance);
    },
    [stopListening, voiceEnabled]
  );

  const askGemini = useCallback(
    async (queryText, modeOverride) => {
      const trimmed = (queryText || '').trim();
      if (!trimmed) return;
      const targetMode = modeOverride || activeMode;

      stopListening();
      stopSpeaking();
      setErrorMsg('');
      setLiveTranscript('');
      setLastHeard(trimmed);
      setPhase('thinking');

      try {
        const res = await garmentConnectService.voiceAgentChat({
          message: trimmed,
          mode: targetMode,
          conversation_history: [],
          holdings: readSavedHoldings(),
          include_company_context: true,
        });

        setEmotion(res.emotion_state || 'informative');
        setLatestDetail(res);
        setSpokenCaption(res.spoken_summary || res.detailed_response);
        speakText(res.spoken_summary || res.detailed_response);
      } catch (err) {
        setPhase('idle');
        setEmotion('cautious');
        setErrorMsg(
          err.message ||
            'Gemini request failed. Verify GEMINI_API_KEY in backend/.env.'
        );
        if (openRef.current) startAutoListeningRef.current();
      }
    },
    [activeMode, speakText, stopListening, stopSpeaking]
  );

  const startAutoListening = useCallback(() => {
    if (!openRef.current || !speechSupported) return;
    if (phaseRef.current === 'thinking' || phaseRef.current === 'speaking') return;
    if (recognitionRef.current) return;

    try {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      const rec = new SpeechRec();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.continuous = false;

      rec.onstart = () => {
        if (openRef.current) setPhase('listening');
      };

      rec.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalText += t;
          } else {
            interim += t;
          }
        }
        if (interim) setLiveTranscript(interim);
        if (finalText.trim()) {
          recognitionRef.current = null;
          askGemini(finalText.trim(), activeMode);
        }
      };

      rec.onerror = (event) => {
        recognitionRef.current = null;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setErrorMsg(
            'Microphone access is blocked by browser permissions. Allow mic in browser settings or type below.'
          );
          setPhase('idle');
          return;
        }
        setPhase('idle');
      };

      rec.onend = () => {
        recognitionRef.current = null;
        if (openRef.current && phaseRef.current === 'listening') {
          setPhase('idle');
          setTimeout(() => {
            if (openRef.current && phaseRef.current === 'idle') {
              startAutoListeningRef.current();
            }
          }, 300);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      recognitionRef.current = null;
    }
  }, [activeMode, askGemini, speechSupported]);

  useEffect(() => {
    startAutoListeningRef.current = startAutoListening;
  }, [startAutoListening]);

  // Automatically answer immediately when the 3D AI pop-up opens
  useEffect(() => {
    if (!open) {
      stopListening();
      stopSpeaking();
      setPhase('idle');
      return;
    }

    if (!autoLoadedRef.current) {
      autoLoadedRef.current = true;
      askGemini(
        `Hello ARIA, I am ${user?.name || 'logged in'}. Give me an instant live Market Intelligence summary of my invested stocks and today's top technology stock news.`,
        'market_intelligence'
      );
    } else {
      startAutoListening();
    }
  }, [open, askGemini, startAutoListening, stopListening, stopSpeaking, user?.name]);

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  const handleModeClick = (modeObj) => {
    setActiveMode(modeObj.id);
    askGemini(modeObj.autoPrompt, modeObj.id);
  };

  const handleTextSubmit = (e) => {
    e.preventDefault();
    if (!inputText.trim() || phase === 'thinking') return;
    const text = inputText.trim();
    setInputText('');
    askGemini(text, activeMode);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4">
      <div className="relative w-full max-w-xl rounded-3xl border border-cyan-500/30 bg-gradient-to-b from-[#0F172A] via-[#0B1220] to-[#060B16] text-white shadow-2xl shadow-cyan-500/15 overflow-hidden">
        {/* Top Minimal Controls */}
        <div className="flex items-center justify-between px-5 pt-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/10 border border-cyan-400/25 px-3 py-1 text-[11px] font-semibold text-cyan-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            ARIA Hands-Free Voice AI
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (voiceEnabled) {
                  stopSpeaking();
                  setPhase('idle');
                }
                setVoiceEnabled((v) => !v);
              }}
              className="rounded-full p-2 text-slate-300 hover:bg-slate-800/80 transition-colors"
              title={voiceEnabled ? 'Mute voice' : 'Enable voice'}
            >
              {voiceEnabled ? <Volume2 className="h-4 w-4 text-cyan-400" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                stopListening();
                stopSpeaking();
                onClose();
              }}
              className="rounded-full p-2 text-slate-300 hover:bg-slate-800/80 transition-colors"
              aria-label="Close ARIA"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Center: 3D Interactive Toy Face Only */}
        <div className="px-6 pt-3 pb-4 flex flex-col items-center text-center">
          <AIFaceAvatar phase={phase} emotion={emotion} size={184} />

          {/* Live Heard Transcript / Caption */}
          {(liveTranscript || lastHeard) && (
            <p className="mt-3 text-xs text-cyan-300/90 italic max-w-md truncate">
              {liveTranscript ? `Hearing: "${liveTranscript}"` : `You: "${lastHeard}"`}
            </p>
          )}

          {/* Spoken Response Caption */}
          <div className="mt-3 w-full rounded-2xl bg-slate-900/80 border border-slate-800 px-4 py-3 text-sm text-slate-100 leading-relaxed">
            {spokenCaption}
          </div>

          {errorMsg && (
            <div className="mt-2.5 w-full flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300 text-left">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 3 Major Modes */}
          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
            {INTELLIGENCE_MODES.map((m) => {
              const Icon = m.icon;
              const active = activeMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={phase === 'thinking'}
                  onClick={() => handleModeClick(m)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? 'bg-[#2563EB] text-white shadow-md shadow-blue-600/30'
                      : 'bg-slate-800/90 text-slate-300 border border-slate-700 hover:border-cyan-400/60'
                  } disabled:opacity-50`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Expandable Detailed Gemini Output */}
          {latestDetail && (
            <div className="mt-3 w-full text-left">
              <button
                type="button"
                onClick={() => setShowDetails((s) => !s)}
                className="w-full flex items-center justify-between text-xs font-semibold text-cyan-400 hover:text-cyan-300 py-1"
              >
                <span>
                  Detailed Gemini Analysis ({latestDetail.model_used} •{' '}
                  {latestDetail.token_usage?.total_tokens ?? 0} tokens)
                </span>
                {showDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {showDetails && (
                <div className="mt-1.5 max-h-48 overflow-y-auto rounded-xl bg-slate-900/90 border border-slate-800 p-3 text-xs text-slate-200 space-y-2">
                  <p className="whitespace-pre-line leading-relaxed">
                    {latestDetail.detailed_response}
                  </p>
                  {latestDetail.key_points?.length > 0 && (
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-300">
                      {latestDetail.key_points.map((pt, i) => (
                        <li key={i}>{pt}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Optional quiet text query fallback */}
          <form onSubmit={handleTextSubmit} className="mt-3 w-full flex items-center gap-2">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Speak anytime — or type a question here..."
              className="flex-1 rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-xs text-white placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={phase === 'thinking' || !inputText.trim()}
              className="rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-50 p-2 text-white"
              aria-label="Send query"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
