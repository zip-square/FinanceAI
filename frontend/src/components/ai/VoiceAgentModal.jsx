import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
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
  Languages,
} from 'lucide-react';
import AIFaceAvatar from './AIFaceAvatar';
import { garmentConnectService } from '../../services/garmentConnectService';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

const INTELLIGENCE_MODES = [
  {
    id: 'market_intelligence',
    labelKey: 'marketIntelligence',
    icon: Globe2,
    autoPrompt:
      'Give me a concise live Market Intelligence briefing combining current tech stock market news and my invested stocks.',
  },
  {
    id: 'stock_analysis',
    labelKey: 'stockAnalysis',
    icon: TrendingUp,
    autoPrompt:
      'Analyze my invested stocks with live market quotes, P&L performance, and risks.',
  },
  {
    id: 'news_intelligence',
    labelKey: 'newsIntelligence',
    icon: Newspaper,
    autoPrompt:
      'Summarize today’s top real-time technology and stock market news headlines and tickers to watch.',
  },
];

function selectBestVoice(speechLocale) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (voices.length === 0) return null;
  const langPrefix = speechLocale.split('-')[0].toLowerCase();
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const preferred =
    matching.find((v) => /natural|google|daniel|ryan|aria|guy|neural/i.test(v.name)) ||
    matching[0];
  return preferred || voices[0];
}

export default function VoiceAgentModal({ open, onClose }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { language, speechLocale, languages, setLanguage, t } = useLanguage();

  const [activeMode, setActiveMode] = useState('market_intelligence');
  const [phase, setPhase] = useState('idle'); // idle | listening | thinking | speaking
  const [emotion, setEmotion] = useState('informative');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [showDetails, setShowDetails] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [lastHeard, setLastHeard] = useState('');
  const [spokenCaption, setSpokenCaption] = useState(
    'JARVIS online. Connecting to Gemini & live market feeds...'
  );
  const [latestDetail, setLatestDetail] = useState(null);
  const [inputText, setInputText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const autoLoadedRef = useRef(false);
  const recognitionRef = useRef(null);
  const openRef = useRef(open);
  const phaseRef = useRef(phase);
  const pendingSpeechRef = useRef(null);
  const historyRef = useRef([]);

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
    pendingSpeechRef.current = null;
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
      utterance.lang = speechLocale;
      const chosenVoice = selectBestVoice(speechLocale);
      if (chosenVoice) utterance.voice = chosenVoice;
      utterance.rate = 1.02;
      utterance.pitch = 0.96;

      let started = false;
      utterance.onstart = () => {
        started = true;
        pendingSpeechRef.current = null;
        setPhase('speaking');
      };
      utterance.onend = () => {
        pendingSpeechRef.current = null;
        setPhase('idle');
        if (openRef.current) startAutoListeningRef.current();
      };
      utterance.onerror = () => {
        // Queue for first user gesture if browser blocked autoplay before interaction
        if (!started) {
          pendingSpeechRef.current = text;
        }
        setPhase('idle');
        if (openRef.current) startAutoListeningRef.current();
      };

      setPhase('speaking');
      window.speechSynthesis.speak(utterance);

      // Fallback unlock check if browser silently paused autoplay speech
      setTimeout(() => {
        if (!started && openRef.current && phaseRef.current === 'speaking') {
          pendingSpeechRef.current = text;
          setPhase('idle');
          startAutoListeningRef.current();
        }
      }, 900);
    },
    [speechLocale, stopListening, voiceEnabled]
  );

  // Unlock queued JARVIS speech on first pointer/key gesture if browser blocked autoplay
  useEffect(() => {
    const unlock = () => {
      if (pendingSpeechRef.current && openRef.current && voiceEnabled) {
        const queued = pendingSpeechRef.current;
        pendingSpeechRef.current = null;
        speakText(queued);
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [speakText, voiceEnabled]);

  const askGemini = useCallback(
    async (queryText, modeOverride, langOverride) => {
      const trimmed = (queryText || '').trim();
      if (!trimmed) return;
      const targetMode = modeOverride || activeMode;
      const targetLang = langOverride || language;

      // Immediate voice interrupt command
      if (/^(stop|silence|quiet|mute)$/i.test(trimmed)) {
        stopSpeaking();
        setPhase('idle');
        setSpokenCaption('Standing by, sir. Ask anytime.');
        return;
      }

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
          language: targetLang,
          conversation_history: historyRef.current.slice(-6),
          holdings: readSavedHoldings(),
          include_company_context: true,
        });

        historyRef.current = [
          ...historyRef.current.slice(-6),
          { role: 'user', text: trimmed },
          { role: 'assistant', text: res.spoken_summary || res.detailed_response },
        ];

        setEmotion(res.emotion_state || 'informative');
        setLatestDetail(res);
        setSpokenCaption(res.spoken_summary || res.detailed_response);

        if (res.navigation_target && res.navigation_target !== 'none') {
          navigate(res.navigation_target);
        }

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
    [activeMode, language, navigate, speakText, stopListening, stopSpeaking]
  );

  const startAutoListening = useCallback(() => {
    if (!openRef.current || !speechSupported) return;
    if (phaseRef.current === 'thinking' || phaseRef.current === 'speaking') return;
    if (recognitionRef.current) return;

    try {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      const rec = new SpeechRec();
      rec.lang = speechLocale;
      rec.interimResults = true;
      rec.continuous = true;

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
          stopListening();
          askGemini(finalText.trim(), activeMode);
        }
      };

      rec.onerror = (event) => {
        recognitionRef.current = null;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setErrorMsg(
            'Microphone permission blocked by browser. Allow mic access in address bar or type below.'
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
          }, 250);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      recognitionRef.current = null;
    }
  }, [activeMode, askGemini, speechLocale, speechSupported, stopListening]);

  useEffect(() => {
    startAutoListeningRef.current = startAutoListening;
  }, [startAutoListening]);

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
        `Greetings JARVIS. I am ${user?.name || 'Admin'}. Deliver an instant Market Intelligence status briefing on my invested stocks and today's top technology stock news in ${language}.`,
        'market_intelligence',
        language
      );
    } else {
      startAutoListening();
    }
  }, [open, askGemini, language, startAutoListening, stopListening, stopSpeaking, user?.name]);

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  const handleModeClick = (modeObj) => {
    setActiveMode(modeObj.id);
    askGemini(modeObj.autoPrompt, modeObj.id, language);
  };

  const handleLanguageChange = (newLang) => {
    setLanguage(newLang);
    stopListening();
    askGemini(
      `Switch to ${newLang} and give me a quick ${activeMode.replace('_', ' ')} update.`,
      activeMode,
      newLang
    );
  };

  const handleTextSubmit = (e) => {
    e.preventDefault();
    if (!inputText.trim() || phase === 'thinking') return;
    const text = inputText.trim();
    setInputText('');
    askGemini(text, activeMode, language);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4">
      <div className="relative w-full max-w-xl rounded-3xl border border-cyan-500/35 bg-gradient-to-b from-[#0F172A] via-[#0B1220] to-[#060B16] text-white shadow-2xl shadow-cyan-500/20 overflow-hidden">
        {/* Top Controls */}
        <div className="flex items-center justify-between px-5 pt-4 gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/10 border border-cyan-400/25 px-3 py-1 text-[11px] font-semibold text-cyan-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            {t('jarvisTitle')}
          </span>

          <div className="flex items-center gap-1.5">
            <div className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900/90 px-2.5 py-1">
              <Languages className="h-3.5 w-3.5 text-cyan-400" />
              <select
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value)}
                aria-label="JARVIS Language"
                className="bg-transparent text-[11px] font-semibold text-slate-200 focus:outline-none cursor-pointer"
              >
                {languages.map((l) => (
                  <option key={l.code} value={l.code} className="bg-[#0F172A]">
                    {l.native}
                  </option>
                ))}
              </select>
            </div>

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
              aria-label="Close JARVIS"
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
          <div className="mt-3 w-full rounded-2xl bg-slate-900/85 border border-slate-800 px-4 py-3 text-sm text-slate-100 leading-relaxed">
            {spokenCaption}
          </div>

          {errorMsg && (
            <div className="mt-2.5 w-full flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300 text-left">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 3 Major Intelligence Modes */}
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
                  {t(m.labelKey)}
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
              placeholder={`Speak anytime in ${language} — or type here...`}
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
