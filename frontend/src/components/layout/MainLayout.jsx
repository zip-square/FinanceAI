import { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { Mic } from 'lucide-react';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import VoiceAgentModal from '../ai/VoiceAgentModal';

export default function MainLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);

  // Auto-open the 3D AI Pop-up immediately on login or initial session open
  useEffect(() => {
    const loginFlag = sessionStorage.getItem('garment_connect_voice_popup') === '1';
    const shownThisSession = sessionStorage.getItem('garment_connect_voice_opened') === '1';
    if (loginFlag || !shownThisSession) {
      sessionStorage.removeItem('garment_connect_voice_popup');
      sessionStorage.setItem('garment_connect_voice_opened', '1');
      const timer = setTimeout(() => setVoiceOpen(true), 250);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, []);

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B1220] overflow-x-hidden">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <Navbar
          onOpenMobileMenu={() => setMobileOpen(true)}
          onOpenVoiceAgent={() => setVoiceOpen(true)}
        />
        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Floating 3D ARIA Voice Assistant Trigger */}
      <button
        type="button"
        onClick={() => setVoiceOpen(true)}
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex items-center gap-2 rounded-full bg-[#2563EB] hover:bg-blue-700 text-white px-3.5 py-3 sm:px-4 shadow-xl shadow-blue-600/30 transition-transform hover:scale-105"
        title="Open ARIA 3D Voice Assistant"
      >
        <Mic className="h-4 w-4" />
        <span className="text-xs font-semibold hidden sm:inline">ARIA 3D AI</span>
      </button>

      <VoiceAgentModal open={voiceOpen} onClose={() => setVoiceOpen(false)} />
    </div>
  );
}
