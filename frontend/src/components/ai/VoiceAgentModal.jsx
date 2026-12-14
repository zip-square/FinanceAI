import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Volume2,
  VolumeX,
  Mic,
  MicOff,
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
    'JARVIS online. Connecting to live market & intelligence feeds...'
  );
  const [latestDetail, setLatestDetail] = useState(null);
  const [inputText, setInputText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const autoLoadedRef = useRef(false);
  const recognitionRef = useRef(null);
  const startingRecRef = useRef(false);
  const micDeniedRef = useRef(false);
  const openRef = useRef(open);
  const phaseRef = useRef(phase);
  const activeModeRef = useRef(activeMode);
  const languageRef = useRef(language);
  const speechLocaleRef = useRef(speechLocale);
  const voiceEnabledRef = useRef(voiceEnabled);
  const pendingSpeechRef = useRef(null);
  const restartTimerRef = useRef(null);
  const speakDelayTimerRef = useRef(null);
  const speakWatchdogRef = useRef(null);
  const speakKeepAliveRef = useRef(null);
  const historyRef = useRef([]);

  const setPhaseSync = useCallback((next) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    activeModeRef.current = activeMode;
  }, [activeMode]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    speechLocaleRef.current = speechLocale;
  }, [speechLocale]);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
  }, [voiceEnabled]);

  const speechSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  const clearVoiceTimers = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (speakDelayTimerRef.current) {
      clearTimeout(speakDelayTimerRef.current);
      speakDelayTimerRef.current = null;
    }
    if (speakWatchdogRef.current) {
      clearTimeout(speakWatchdogRef.current);
      speakWatchdogRef.current = null;
    }
    if (speakKeepAliveRef.current) {
      clearInterval(speakKeepAliveRef.current);
      speakKeepAliveRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    startingRecRef.current = false;
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.abort();
      } catch {
        // ignore
      }
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    pendingSpeechRef.current = null;
    if (speakDelayTimerRef.current) {
      clearTimeout(speakDelayTimerRef.current);
      speakDelayTimerRef.current = null;
    }
    if (speakWatchdogRef.current) {
      clearTimeout(speakWatchdogRef.current);
      speakWatchdogRef.current = null;
    }
    if (speakKeepAliveRef.current) {
      clearInterval(speakKeepAliveRef.current);
      speakKeepAliveRef.current = null;
    }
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

  const scheduleListeningRestart = useCallback((delayMs = 250) => {
    if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    restartTimerRef.current = setTimeout(() => {
      restartTimerRef.current = null;
      if (
        openRef.current &&
        !micDeniedRef.current &&
        phaseRef.current !== 'thinking' &&
        phaseRef.current !== 'speaking'
      ) {
        startAutoListeningRef.current();
      }
    }, delayMs);
  }, []);

  const speakText = useCallback(
    (text) => {
      if (
        !voiceEnabledRef.current ||
        typeof window === 'undefined' ||
        !window.speechSynthesis ||
        !text
      ) {
        setPhaseSync('idle');
        if (openRef.current && !micDeniedRef.current) scheduleListeningRestart(150);
        return;
      }

      stopListening();
      stopSpeaking();
      setPhaseSync('speaking');

      const locale = speechLocaleRef.current;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = locale;
      const chosenVoice = selectBestVoice(locale);
      if (chosenVoice) utterance.voice = chosenVoice;
      utterance.rate = 1.03;
      utterance.pitch = 0.96;

      let started = false;
      let completed = false;

      const finishSpeech = (queueForGesture = false) => {
        if (completed) return;
        completed = true;
        if (speakWatchdogRef.current) {
          clearTimeout(speakWatchdogRef.current);
          speakWatchdogRef.current = null;
        }
        if (speakKeepAliveRef.current) {
          clearInterval(speakKeepAliveRef.current);
          speakKeepAliveRef.current = null;
        }
        pendingSpeechRef.current = queueForGesture ? text : null;
        if (phaseRef.current === 'speaking') {
          setPhaseSync('idle');
        }
        if (openRef.current && !micDeniedRef.current && phaseRef.current !== 'thinking') {
          scheduleListeningRestart(220);
        }
      };

      utterance.onstart = () => {
        started = true;
        pendingSpeechRef.current = null;
        setPhaseSync('speaking');
        // Chromium pauses utterances >15s unless resume() is nudged periodically
        speakKeepAliveRef.current = setInterval(() => {
          try {
            if (window.speechSynthesis?.speaking) {
              window.speechSynthesis.resume();
            }
          } catch {
            // ignore
          }
        }, 9000);
      };
      utterance.onend = () => finishSpeech(false);
      utterance.onerror = (ev) => {
        const shouldQueue = !started && ev?.error !== 'canceled' && ev?.error !== 'interrupted';
        finishSpeech(shouldQueue);
      };

      // Small delay after cancel() prevents Chrome from dropping the new utterance
      speakDelayTimerRef.current = setTimeout(() => {
        speakDelayTimerRef.current = null;
        if (!openRef.current || !voiceEnabledRef.current || phaseRef.current !== 'speaking') {
          finishSpeech(false);
          return;
        }
        window.speechSynthesis.speak(utterance);

        // Unlock if browser silently blocked autoplay speech before user interaction
        setTimeout(() => {
          if (!started && !completed && openRef.current && phaseRef.current === 'speaking') {
            window.speechSynthesis.cancel();
            finishSpeech(true);
          }
        }, 1200);

        // Failsafe watchdog so speech phase never hangs forever in Chrome
        const maxDurationMs = Math.max(9000, Math.min(28000, text.length * 105));
        speakWatchdogRef.current = setTimeout(() => {
          if (!completed && openRef.current && phaseRef.current === 'speaking') {
            window.speechSynthesis.cancel();
            finishSpeech(false);
          }
        }, maxDurationMs);
      }, 65);
    },
    [scheduleListeningRestart, setPhaseSync, stopListening, stopSpeaking]
  );

  // Unlock queued JARVIS speech or speech engine on first pointer/key gesture
  useEffect(() => {
    const unlock = () => {
      if (pendingSpeechRef.current && openRef.current && voiceEnabledRef.current) {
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
  }, [speakText]);

  const askGemini = useCallback(
    async (queryText, modeOverride, langOverride) => {
      const trimmed = (queryText || '').trim();
      if (!trimmed) return;
      const targetMode = modeOverride || activeModeRef.current;
      const targetLang = langOverride || languageRef.current;

      // Immediate voice interrupt command
      if (/^(stop|silence|quiet|mute)$/i.test(trimmed)) {
        stopSpeaking();
        setPhaseSync('idle');
        setSpokenCaption('Standing by. Ask anytime.');
        if (openRef.current && !micDeniedRef.current) scheduleListeningRestart(250);
        return;
      }

      stopListening();
      stopSpeaking();
      setErrorMsg('');
      setLiveTranscript('');
      setLastHeard(trimmed);
      setPhaseSync('thinking');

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
        setPhaseSync('idle');
        setEmotion('cautious');
        setErrorMsg(
          err.message ||
            'Voice intelligence request failed. Please try again shortly.'
        );
        if (openRef.current && !micDeniedRef.current) scheduleListeningRestart(400);
      }
    },
    [navigate, scheduleListeningRestart, setPhaseSync, speakText, stopListening, stopSpeaking]
  );

  const startAutoListening = useCallback(() => {
    if (!openRef.current || !speechSupported || micDeniedRef.current) return;
    if (phaseRef.current === 'thinking' || phaseRef.current === 'speaking') return;
    if (recognitionRef.current || startingRecRef.current) return;

    startingRecRef.current = true;
    try {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      const rec = new SpeechRec();
      rec.lang = speechLocaleRef.current;
      rec.interimResults = true;
      rec.continuous = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        startingRecRef.current = false;
        if (openRef.current && phaseRef.current !== 'thinking' && phaseRef.current !== 'speaking') {
          setPhaseSync('listening');
        }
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
          askGemini(finalText.trim(), activeModeRef.current, languageRef.current);
        }
      };

      rec.onerror = (event) => {
        startingRecRef.current = false;
        recognitionRef.current = null;
        const errCode = event?.error || '';
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          micDeniedRef.current = true;
          setErrorMsg(
            'Microphone access blocked. Allow mic permission in browser site settings, or type your query below.'
          );
          setPhaseSync('idle');
          return;
        }
        if (errCode === 'audio-capture') {
          setErrorMsg('No active microphone detected. Check audio device or type below.');
          setPhaseSync('idle');
          return;
        }
        // Recover seamlessly from Chrome transient no-speech / network / aborted events
        if (phaseRef.current === 'listening') {
          setPhaseSync('idle');
        }
        if (openRef.current && phaseRef.current !== 'thinking' && phaseRef.current !== 'speaking') {
          scheduleListeningRestart(errCode === 'network' ? 900 : 250);
        }
      };

      rec.onend = () => {
        startingRecRef.current = false;
        recognitionRef.current = null;
        if (phaseRef.current === 'listening') {
          setPhaseSync('idle');
        }
        if (
          openRef.current &&
          !micDeniedRef.current &&
          phaseRef.current !== 'thinking' &&
          phaseRef.current !== 'speaking'
        ) {
          scheduleListeningRestart(220);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      startingRecRef.current = false;
      recognitionRef.current = null;
    }
  }, [askGemini, scheduleListeningRestart, setPhaseSync, speechSupported, stopListening]);

  useEffect(() => {
    startAutoListeningRef.current = startAutoListening;
  }, [startAutoListening]);

  useEffect(() => {
    if (!open) {
      stopListening();
      stopSpeaking();
      setPhaseSync('idle');
      return;
    }

    micDeniedRef.current = false;
    if (!autoLoadedRef.current) {
      autoLoadedRef.current = true;
      askGemini(
        `Greetings JARVIS. I am ${user?.name || 'Admin'}. Deliver an instant Market Intelligence status briefing on my invested stocks and today's top technology stock news in ${languageRef.current}.`,
        'market_intelligence',
        languageRef.current
      );
    } else {
      scheduleListeningRestart(150);
    }
  }, [open, askGemini, scheduleListeningRestart, setPhaseSync, stopListening, stopSpeaking, user?.name]);

  useEffect(() => {
    return () => {
      clearVoiceTimers();
      stopListening();
      stopSpeaking();
    };
  }, [clearVoiceTimers, stopListening, stopSpeaking]);

  const handleModeClick = (modeObj) => {
    setActiveMode(modeObj.id);
    askGemini(modeObj.autoPrompt, modeObj.id, language);
  };

  const handleLanguageChange = (newLang) => {
    const langMeta = languages.find((l) => l.code === newLang);
    languageRef.current = newLang;
    if (langMeta?.speechLocale) {
      speechLocaleRef.current = langMeta.speechLocale;
    }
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-2.5 sm:p-4">
      <div className="relative w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-2xl sm:rounded-3xl border border-cyan-500/35 bg-gradient-to-b from-[#0F172A] via-[#0B1220] to-[#060B16] text-white shadow-2xl shadow-cyan-500/20">
        {/* Top Controls */}
        <div className="flex flex-wrap items-center justify-between px-3.5 sm:px-5 pt-3.5 sm:pt-4 gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/10 border border-cyan-400/25 px-2.5 sm:px-3 py-1 text-[11px] font-semibold text-cyan-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            {t('jarvisTitle')}
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            {speechSupported && (
              <button
                type="button"
                onClick={() => {
                  micDeniedRef.current = false;
                  setErrorMsg('');
                  stopSpeaking();
                  setPhaseSync('idle');
                  startAutoListening();
                }}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  phase === 'listening'
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                    : errorMsg
                    ? 'border-red-400/40 bg-red-500/10 text-red-300'
                    : 'border-slate-700 bg-slate-900/90 text-slate-300 hover:border-cyan-400/50'
                }`}
                title="Interrupt speech or re-sync live hands-free microphone"
              >
                {errorMsg ? (
                  <MicOff className="h-3.5 w-3.5" />
                ) : (
                  <Mic className={`h-3.5 w-3.5 ${phase === 'listening' ? 'animate-pulse text-emerald-400' : 'text-cyan-400'}`} />
                )}
                <span>{phase === 'listening' ? 'Live Mic' : phase === 'speaking' ? 'Interrupt' : 'Mic'}</span>
              </button>
            )}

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
                const nextVoice = !voiceEnabled;
                voiceEnabledRef.current = nextVoice;
                if (!nextVoice) {
                  stopSpeaking();
                  setPhaseSync('idle');
                  scheduleListeningRestart(150);
                }
                setVoiceEnabled(nextVoice);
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
        <div className="px-4 sm:px-6 pt-2 sm:pt-3 pb-4 flex flex-col items-center text-center">
          <AIFaceAvatar phase={phase} emotion={emotion} size={160} />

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
                  Detailed AI Analysis ({latestDetail.suggested_follow_ups?.length ? 'Grounded' : 'Live'})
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
