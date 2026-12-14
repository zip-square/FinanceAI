import { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  X,
  Sparkles,
  Square,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import AIFaceAvatar from './AIFaceAvatar';
import { garmentConnectService } from '../../services/garmentConnectService';
import { useAuth } from '../../context/AuthContext';

const STARTER_PROMPTS = [
  'Analyze my invested stocks and tell me key risks.',
  'Give me a complete summary of our financial and operational health.',
  'Why might supplier payments or 24-hour turnaround get delayed?',
];

export default function VoiceAgentModal({ open, onClose }) {
  const { user } = useAuth();

  const [phase, setPhase] = useState('idle'); // idle | listening | thinking | speaking
  const [emotion, setEmotion] = useState('informative');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [geminiHealth, setGeminiHealth] = useState(null);
  const [inputText, setInputText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [latestDetail, setLatestDetail] = useState(null);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: `Hello ${user?.name || 'there'}! I am ARIA, your Gemini-powered interactive voice assistant. Speak with your mic or type a question about your invested stocks, finances, or factory operations.`,
    },
  ]);

  const recognitionRef = useRef(null);
  const speechSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  useEffect(() => {
    if (!open) return;
    garmentConnectService
      .getHealth()
      .then((h) => setGeminiHealth(h?.ai || null))
      .catch(() => setGeminiHealth(null));
  }, [open]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setPhase((p) => (p === 'speaking' ? 'idle' : p));
  };

  const speakText = (text) => {
    if (!voiceEnabled || typeof window === 'undefined' || !window.speechSynthesis || !text) {
      setPhase('idle');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    utterance.pitch = 1.03;
    utterance.onstart = () => setPhase('speaking');
    utterance.onend = () => setPhase('idle');
    utterance.onerror = () => setPhase('idle');
    setPhase('speaking');
    window.speechSynthesis.speak(utterance);
  };

  const readSavedHoldings = () => {
    try {
      const raw = localStorage.getItem('garment_connect_stock_holdings');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  };

  const sendMessage = async (textOverride) => {
    const query = (textOverride ?? inputText).trim();
    if (!query || phase === 'thinking') return;

    stopSpeaking();
    setErrorMsg('');
    if (!textOverride) setInputText('');

    const nextHistory = [...messages, { role: 'user', text: query }];
    setMessages(nextHistory);
    setPhase('thinking');

    try {
      const holdings = readSavedHoldings();
      const res = await garmentConnectService.voiceAgentChat({
        message: query,
        conversation_history: nextHistory.slice(-10),
        holdings,
        include_company_context: true,
      });

      setEmotion(res.emotion_state || 'informative');
      setLatestDetail(res);
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: res.detailed_response || res.spoken_summary },
      ]);
      speakText(res.spoken_summary);
    } catch (err) {
      setPhase('idle');
      setEmotion('cautious');
      setErrorMsg(
        err.message ||
          'Gemini request failed. Check that GEMINI_API_KEY is configured in backend/.env.'
      );
    }
  };

  const toggleListening = () => {
    if (!speechSupported) {
      setErrorMsg('Browser speech recognition is not supported here. Use text input below.');
      return;
    }
    if (phase === 'listening') {
      recognitionRef.current?.stop();
      setPhase('idle');
      return;
    }

    stopSpeaking();
    setErrorMsg('');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => setPhase('listening');
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript.trim()) {
        sendMessage(transcript.trim());
      } else {
        setPhase('idle');
      }
    };
    rec.onerror = (event) => {
      setPhase('idle');
      if (event.error !== 'aborted') {
        setErrorMsg(`Microphone error (${event.error}). Check mic permission or type below.`);
      }
    };
    rec.onend = () => {
      setPhase((curr) => (curr === 'listening' ? 'idle' : curr));
    };

    recognitionRef.current = rec;
    rec.start();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-700/80 bg-white dark:bg-[#0F172A] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111D32]">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-[#2563EB]" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                ARIA — Interactive Gemini Voice AI Assistant
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {geminiHealth
                  ? geminiHealth.configured
                    ? `Gemini API Active • ${geminiHealth.detail}`
                    : 'Gemini API Key Missing in backend/.env'
                  : 'Connected to Backend Gemini Service'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {geminiHealth && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  geminiHealth.configured
                    ? 'bg-[#16A34A]/15 text-[#16A34A]'
                    : 'bg-amber-500/15 text-amber-500'
                }`}
              >
                <CheckCircle2 className="h-3 w-3" />
                {geminiHealth.configured ? 'Gemini Key Active' : 'No Gemini Key'}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                if (voiceEnabled) stopSpeaking();
                setVoiceEnabled((v) => !v);
              }}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
              title={voiceEnabled ? 'Mute voice output' : 'Unmute voice output'}
            >
              {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                onClose();
              }}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
              aria-label="Close voice assistant"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-hidden">
          {/* Left: Animated AI Face + Voice Controls */}
          <div className="md:col-span-4 p-5 bg-slate-900 text-white flex flex-col items-center justify-between border-b md:border-b-0 md:border-r border-slate-800">
            <div className="text-center">
              <p className="text-xs uppercase tracking-widest text-cyan-400 font-semibold">
                Live AI Avatar
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Interactive Phase: <span className="text-white font-semibold capitalize">{phase}</span>
              </p>
            </div>

            <div className="my-4">
              <AIFaceAvatar phase={phase} emotion={emotion} size={148} />
            </div>

            <div className="w-full space-y-2.5">
              <button
                type="button"
                onClick={toggleListening}
                disabled={phase === 'thinking'}
                className={`w-full flex items-center justify-center gap-2 rounded-xl py-2.5 px-4 text-sm font-semibold transition-all ${
                  phase === 'listening'
                    ? 'bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-600/30'
                    : 'bg-[#2563EB] hover:bg-blue-700 text-white shadow-lg shadow-blue-600/25'
                } disabled:opacity-50`}
              >
                {phase === 'listening' ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {phase === 'listening' ? 'Stop Listening' : 'Tap & Speak'}
              </button>

              {phase === 'speaking' && (
                <button
                  type="button"
                  onClick={stopSpeaking}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-700 py-2 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop Speaking
                </button>
              )}
            </div>
          </div>

          {/* Right: Detailed Output + Conversation */}
          <div className="md:col-span-8 flex flex-col overflow-hidden">
            {errorMsg && (
              <div className="m-4 mb-0 flex items-center gap-2 rounded-lg border border-[#DC4545]/40 bg-[#DC4545]/10 px-3.5 py-2.5 text-xs text-[#DC4545]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Quick Prompts */}
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5 bg-slate-50/70 dark:bg-[#111D32]/60">
              {(latestDetail?.suggested_follow_ups?.length
                ? latestDetail.suggested_follow_ups
                : STARTER_PROMPTS
              ).map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={phase === 'thinking'}
                  onClick={() => sendMessage(prompt)}
                  className="rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16243A] px-2.5 py-1 text-[11px] text-slate-700 dark:text-slate-200 hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Transcript & Detailed Structured Output */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-xl px-4 py-2.5 text-sm whitespace-pre-line leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-slate-100 dark:bg-[#16243A] text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700/60'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}

              {latestDetail && (
                <div className="rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/5 dark:bg-[#2563EB]/10 p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-[#2563EB]">
                      Detailed Gemini Breakdown ({latestDetail.model_used})
                    </span>
                    <span>
                      Confidence: {latestDetail.confidence} • Tokens:{' '}
                      {latestDetail.token_usage?.total_tokens ?? 0}
                    </span>
                  </div>
                  {latestDetail.key_points?.length > 0 && (
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                        Key Points:
                      </p>
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                        {latestDetail.key_points.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {latestDetail.recommended_actions?.length > 0 && (
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                        Recommended Actions:
                      </p>
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                        {latestDetail.recommended_actions.map((act, i) => (
                          <li key={i}>{act}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Text Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="p-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2.5"
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Ask ARIA via voice or type your question..."
                className="enterprise-input flex-1 text-sm"
              />
              <button
                type="submit"
                disabled={phase === 'thinking' || !inputText.trim()}
                className="btn-primary py-2 px-4"
              >
                <Send className="h-4 w-4" />
                {phase === 'thinking' ? 'Thinking...' : 'Send'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
