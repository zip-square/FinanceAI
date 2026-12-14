import { useEffect, useState } from 'react';

const PHASE_STYLES = {
  idle: {
    ring: 'stroke-blue-500/50',
    glow: 'from-blue-500/20 via-indigo-500/10 to-transparent',
    label: 'Ready',
    dot: 'bg-blue-500',
  },
  listening: {
    ring: 'stroke-cyan-400',
    glow: 'from-cyan-500/35 via-blue-500/20 to-transparent',
    label: 'Listening...',
    dot: 'bg-cyan-400 animate-ping',
  },
  thinking: {
    ring: 'stroke-amber-400',
    glow: 'from-amber-500/30 via-purple-500/20 to-transparent',
    label: 'Analyzing with Gemini...',
    dot: 'bg-amber-400 animate-pulse',
  },
  speaking: {
    ring: 'stroke-emerald-400',
    glow: 'from-emerald-500/30 via-blue-500/20 to-transparent',
    label: 'Speaking...',
    dot: 'bg-emerald-400 animate-pulse',
  },
};

export default function AIFaceAvatar({
  phase = 'idle',
  emotion = 'informative',
  size = 128,
}) {
  const [blink, setBlink] = useState(false);
  const [mouthStep, setMouthStep] = useState(0);

  // Natural eye blinking
  useEffect(() => {
    const interval = setInterval(() => {
      setBlink(true);
      const t = setTimeout(() => setBlink(false), 140);
      return () => clearTimeout(t);
    }, 3600);
    return () => clearInterval(interval);
  }, []);

  // Lip-sync mouth animation during speaking
  useEffect(() => {
    if (phase !== 'speaking') {
      setMouthStep(0);
      return undefined;
    }
    const interval = setInterval(() => {
      setMouthStep((prev) => (prev + 1) % 4);
    }, 130);
    return () => clearInterval(interval);
  }, [phase]);

  const style = PHASE_STYLES[phase] || PHASE_STYLES.idle;

  const eyeColor =
    emotion === 'cautious'
      ? '#F59E0B'
      : emotion === 'encouraging'
      ? '#10B981'
      : '#38BDF8';

  const mouthPaths = [
    'M 46 78 Q 60 84 74 78', // gentle smile
    'M 46 77 Q 60 90 74 77', // open wide
    'M 48 78 Q 60 86 72 78', // mid open
    'M 45 77 Q 60 88 75 77', // wide open 2
  ];

  const activeMouth =
    phase === 'speaking'
      ? mouthPaths[mouthStep]
      : phase === 'thinking'
      ? 'M 49 79 L 71 78'
      : phase === 'listening'
      ? 'M 48 78 Q 60 83 72 78'
      : 'M 46 77 Q 60 85 74 77';

  return (
    <div className="flex flex-col items-center select-none">
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        {/* Ambient radial glow */}
        <div
          className={`absolute inset-0 rounded-full bg-gradient-radial ${style.glow} blur-md transition-all duration-300 ${
            phase === 'listening' || phase === 'speaking' ? 'scale-110 opacity-100' : 'scale-95 opacity-80'
          }`}
        />

        <svg
          viewBox="0 0 120 120"
          className="relative z-10 w-full h-full drop-shadow-lg"
          aria-label={`ARIA AI face (${phase})`}
        >
          {/* Outer orbital ring */}
          <circle
            cx="60"
            cy="60"
            r="54"
            fill="none"
            strokeWidth="2.5"
            strokeDasharray={phase === 'thinking' ? '14 8' : 'none'}
            className={`${style.ring} transition-all duration-300 ${
              phase === 'thinking' ? 'origin-center animate-spin' : ''
            }`}
          />

          {/* Head / Visor Shell */}
          <defs>
            <linearGradient id="ariaShell" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <circle
            cx="60"
            cy="60"
            r="46"
            fill="url(#ariaShell)"
            stroke="#334155"
            strokeWidth="2"
          />

          {/* Forehead Gemini Spark */}
          <polygon
            points="60,22 62.5,28.5 69,31 62.5,33.5 60,40 57.5,33.5 51,31 57.5,28.5"
            fill={eyeColor}
            opacity={phase === 'thinking' ? '1' : '0.85'}
          />

          {/* Eyebrows */}
          <path
            d={phase === 'thinking' ? 'M 33 45 Q 42 42 49 46' : 'M 33 46 Q 42 42 50 45'}
            fill="none"
            stroke="#94A3B8"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d={phase === 'thinking' ? 'M 71 46 Q 78 42 87 45' : 'M 70 45 Q 78 42 87 46'}
            fill="none"
            stroke="#94A3B8"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Eyes */}
          {blink ? (
            <>
              <line x1="35" y1="56" x2="49" y2="56" stroke={eyeColor} strokeWidth="3" strokeLinecap="round" />
              <line x1="71" y1="56" x2="85" y2="56" stroke={eyeColor} strokeWidth="3" strokeLinecap="round" />
            </>
          ) : (
            <>
              <ellipse cx="42" cy="56" rx="6.5" ry="7.5" fill="#0B1220" stroke={eyeColor} strokeWidth="2" />
              <circle cx={phase === 'thinking' ? '44' : '42'} cy="55" r="2.6" fill={eyeColor} />
              <circle cx="40.5" cy="53.5" r="1" fill="#FFFFFF" />

              <ellipse cx="78" cy="56" rx="6.5" ry="7.5" fill="#0B1220" stroke={eyeColor} strokeWidth="2" />
              <circle cx={phase === 'thinking' ? '80' : '78'} cy="55" r="2.6" fill={eyeColor} />
              <circle cx="76.5" cy="53.5" r="1" fill="#FFFFFF" />
            </>
          )}

          {/* Cheek accent nodes */}
          <circle cx="30" cy="67" r="2" fill={eyeColor} opacity="0.45" />
          <circle cx="90" cy="67" r="2" fill={eyeColor} opacity="0.45" />

          {/* Animated Mouth */}
          <path
            d={activeMouth}
            fill={phase === 'speaking' && mouthStep > 0 ? '#0B1220' : 'none'}
            stroke={eyeColor}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Phase Status Pill */}
      <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-slate-900/90 dark:bg-slate-800 px-3 py-1 text-[11px] font-medium text-slate-200 border border-slate-700">
        <span className={`h-2 w-2 rounded-full ${style.dot}`} />
        <span>{style.label}</span>
      </div>

      {/* Equalizer bars when speaking/listening */}
      {(phase === 'speaking' || phase === 'listening') && (
        <div className="mt-1.5 flex items-end gap-1 h-4">
          {[0, 1, 2, 3, 4].map((bar) => (
            <span
              key={bar}
              className="w-1 rounded-full bg-cyan-400 animate-pulse"
              style={{
                height: `${6 + ((bar * 5 + mouthStep * 4) % 12)}px`,
                animationDelay: `${bar * 90}ms`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
