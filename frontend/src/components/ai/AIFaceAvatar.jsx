import { useEffect, useState } from 'react';

const PHASE_STYLES = {
  idle: {
    accent: '#38BDF8',
    antenna: '#60A5FA',
    glow: 'rgba(56, 189, 248, 0.35)',
    label: '3D Companion Ready',
    dot: 'bg-sky-400',
  },
  listening: {
    accent: '#22D3EE',
    antenna: '#06B6D4',
    glow: 'rgba(34, 211, 238, 0.55)',
    label: 'Listening to Voice...',
    dot: 'bg-cyan-400 animate-ping',
  },
  thinking: {
    accent: '#FBBF24',
    antenna: '#F59E0B',
    glow: 'rgba(251, 191, 36, 0.5)',
    label: 'Gemini Thinking...',
    dot: 'bg-amber-400 animate-pulse',
  },
  speaking: {
    accent: '#34D399',
    antenna: '#10B981',
    glow: 'rgba(52, 211, 153, 0.5)',
    label: 'Speaking Answer...',
    dot: 'bg-emerald-400 animate-pulse',
  },
};

export default function AIFaceAvatar({
  phase = 'idle',
  emotion = 'informative',
  size = 152,
}) {
  const [blink, setBlink] = useState(false);
  const [mouthStep, setMouthStep] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const interval = setInterval(() => {
      setBlink(true);
      const t = setTimeout(() => setBlink(false), 150);
      return () => clearTimeout(t);
    }, 3400);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (phase !== 'speaking') {
      setMouthStep(0);
      return undefined;
    }
    const interval = setInterval(() => {
      setMouthStep((prev) => (prev + 1) % 4);
    }, 120);
    return () => clearInterval(interval);
  }, [phase]);

  const style = PHASE_STYLES[phase] || PHASE_STYLES.idle;
  const eyeColor =
    emotion === 'cautious'
      ? '#FBBF24'
      : emotion === 'encouraging'
      ? '#34D399'
      : style.accent;

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -ny * 18, y: nx * 20 });
  };

  const mouthHeights = [4, 14, 8, 12];
  const mouthH = phase === 'speaking' ? mouthHeights[mouthStep] : phase === 'listening' ? 7 : 5;

  return (
    <div
      className="flex flex-col items-center select-none"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
    >
      {/* 3D Perspective Stage */}
      <div
        className="relative flex flex-col items-center justify-center transition-transform duration-200 ease-out"
        style={{
          width: size,
          height: size + 16,
          perspective: '700px',
        }}
      >
        {/* 3D Toy Head Container */}
        <div
          className="relative flex flex-col items-center transition-transform duration-200 ease-out"
          style={{
            transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) translateY(${
              phase === 'speaking' ? (mouthStep % 2 === 0 ? -2 : 1) : 0
            }px)`,
            transformStyle: 'preserve-3d',
          }}
        >
          {/* Glowing 3D Antenna */}
          <div className="flex flex-col items-center -mb-1.5 z-20">
            <div
              className={`h-4 w-4 rounded-full border border-white/50 shadow-lg transition-all ${
                phase === 'thinking' ? 'animate-bounce' : ''
              }`}
              style={{
                background: `radial-gradient(circle at 32% 30%, #FFFFFF 0%, ${style.antenna} 55%, #0F172A 100%)`,
                boxShadow: `0 0 14px ${style.glow}`,
              }}
            />
            <div className="h-3 w-1.5 rounded-full bg-gradient-to-r from-slate-300 via-slate-100 to-slate-500 shadow" />
          </div>

          {/* 3D Toy Head + Ear Pods */}
          <div className="relative flex items-center justify-center">
            {/* Left 3D Ear Pod */}
            <div
              className="absolute -left-3.5 h-11 w-4 rounded-l-full border border-white/25 shadow-md"
              style={{
                background: 'linear-gradient(145deg, #E2E8F0 0%, #94A3B8 55%, #475569 100%)',
              }}
            >
              <div
                className="mx-auto mt-3.5 h-4 w-1.5 rounded-full"
                style={{ backgroundColor: eyeColor, boxShadow: `0 0 8px ${style.glow}` }}
              />
            </div>

            {/* Right 3D Ear Pod */}
            <div
              className="absolute -right-3.5 h-11 w-4 rounded-r-full border border-white/25 shadow-md"
              style={{
                background: 'linear-gradient(145deg, #E2E8F0 0%, #94A3B8 55%, #475569 100%)',
              }}
            >
              <div
                className="mx-auto mt-3.5 h-4 w-1.5 rounded-full"
                style={{ backgroundColor: eyeColor, boxShadow: `0 0 8px ${style.glow}` }}
              />
            </div>

            {/* Main 3D Glossy Vinyl Shell */}
            <div
              className="relative flex items-center justify-center rounded-[2.4rem] border border-white/40"
              style={{
                width: size * 0.84,
                height: size * 0.72,
                background:
                  'radial-gradient(circle at 28% 22%, #FFFFFF 0%, #E2E8F0 38%, #94A3B8 82%, #475569 100%)',
                boxShadow: `0 16px 32px rgba(2, 6, 23, 0.55), inset 0 -8px 16px rgba(15, 23, 42, 0.35), 0 0 26px ${style.glow}`,
              }}
            >
              {/* Glossy Top Specular Shine */}
              <div className="pointer-events-none absolute top-2 left-5 right-5 h-5 rounded-full bg-white/65 blur-[2px]" />

              {/* Curved Dark OLED Face Visor */}
              <div
                className="relative flex flex-col items-center justify-center rounded-[1.8rem] border border-slate-700/80 overflow-hidden"
                style={{
                  width: '82%',
                  height: '76%',
                  background:
                    'radial-gradient(circle at 50% 25%, #1E293B 0%, #0B1220 70%, #020617 100%)',
                  boxShadow: 'inset 0 4px 12px rgba(0, 0, 0, 0.85), 0 2px 6px rgba(255,255,255,0.2)',
                }}
              >
                {/* Visor Glass Reflection */}
                <div className="pointer-events-none absolute -top-4 -left-4 w-24 h-12 rotate-[-18deg] bg-gradient-to-b from-white/20 to-transparent rounded-full" />

                {/* 3D Glowing Eyes */}
                <div className="flex items-center justify-center gap-6 z-10 mt-1">
                  {[0, 1].map((eyeIdx) => (
                    <div
                      key={eyeIdx}
                      className="relative flex items-center justify-center transition-all duration-100"
                      style={{
                        width: 20,
                        height: blink ? 3 : 22,
                        borderRadius: '9999px',
                        backgroundColor: eyeColor,
                        boxShadow: `0 0 14px ${eyeColor}, inset 0 -3px 5px rgba(0,0,0,0.25)`,
                        transform:
                          phase === 'thinking'
                            ? 'translateX(3px) translateY(-2px)'
                            : `translate(${tilt.y * 0.15}px, ${-tilt.x * 0.15}px)`,
                      }}
                    >
                      {!blink && (
                        <div className="absolute top-1 left-1.5 h-2 w-2 rounded-full bg-white/90" />
                      )}
                    </div>
                  ))}
                </div>

                {/* Cheek Blush + Interactive Mouth */}
                <div className="mt-3 flex items-center justify-center gap-3.5 z-10">
                  <span className="h-2 w-3 rounded-full bg-pink-400/55 blur-[1px]" />

                  {/* Animated Toy Mouth */}
                  {phase === 'speaking' ? (
                    <div
                      className="rounded-full transition-all duration-100"
                      style={{
                        width: 24,
                        height: mouthH,
                        backgroundColor: eyeColor,
                        boxShadow: `0 0 10px ${eyeColor}`,
                      }}
                    />
                  ) : phase === 'thinking' ? (
                    <div className="flex gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-bounce" />
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-bounce"
                        style={{ animationDelay: '120ms' }}
                      />
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-bounce"
                        style={{ animationDelay: '240ms' }}
                      />
                    </div>
                  ) : (
                    <div
                      className="border-b-[3px] rounded-b-full transition-all"
                      style={{
                        width: 24,
                        height: 10,
                        borderColor: eyeColor,
                        filter: `drop-shadow(0 0 6px ${eyeColor})`,
                      }}
                    />
                  )}

                  <span className="h-2 w-3 rounded-full bg-pink-400/55 blur-[1px]" />
                </div>
              </div>
            </div>
          </div>

          {/* Cute 3D Toy Collar / Neck Base */}
          <div
            className="-mt-1.5 h-4 w-14 rounded-b-2xl border border-white/25 shadow-md"
            style={{
              background: 'linear-gradient(180deg, #64748B 0%, #334155 100%)',
            }}
          />
        </div>

        {/* Floating 3D Floor Shadow */}
        <div
          className="mt-2 h-2.5 w-20 rounded-full bg-slate-950/60 blur-sm transition-all"
          style={{
            transform: phase === 'speaking' ? 'scale(0.95)' : 'scale(1)',
          }}
        />
      </div>

      {/* Phase Status Pill */}
      <div className="mt-1 inline-flex items-center gap-2 rounded-full bg-slate-900/95 px-3 py-1 text-[11px] font-medium text-slate-200 border border-slate-700 shadow">
        <span className={`h-2 w-2 rounded-full ${style.dot}`} />
        <span>{style.label}</span>
      </div>
    </div>
  );
}
