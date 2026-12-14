import { createContext, useContext, useState } from 'react';

export const SUPPORTED_LANGUAGES = [
  { code: 'English', label: 'English', native: 'English', speechLocale: 'en-US' },
  { code: 'Tamil', label: 'Tamil', native: 'தமிழ்', speechLocale: 'ta-IN' },
  { code: 'Hindi', label: 'Hindi', native: 'हिन्दी', speechLocale: 'hi-IN' },
  { code: 'Spanish', label: 'Spanish', native: 'Español', speechLocale: 'es-ES' },
  { code: 'French', label: 'French', native: 'Français', speechLocale: 'fr-FR' },
  { code: 'German', label: 'German', native: 'Deutsch', speechLocale: 'de-DE' },
  { code: 'Chinese', label: 'Chinese', native: '中文', speechLocale: 'zh-CN' },
];

const TRANSLATIONS = {
  English: {
    majorIntelligence: 'Major Intelligence',
    platformWorkspace: 'Platform Workspace',
    stockAnalysis: 'Stock Analysis',
    technicalNews: 'Technical News',
    technologyGrowth: 'Technology Growth',
    overviewDashboard: 'Overview Dashboard',
    garmentConnect: 'Garment Connect',
    companyIntelligence: 'Company Intelligence',
    aiInsights: 'AI Insights',
    chartsReports: 'Charts & Reports',
    userManagement: 'Admin User Dashboard',
    settings: 'Settings',
    marketIntelligence: 'Market Intelligence',
    newsIntelligence: 'News Intelligence',
    jarvisTitle: 'JARVIS • Hands-Free 3D AI',
  },
  Tamil: {
    majorIntelligence: 'முக்கிய நுண்ணறிவு',
    platformWorkspace: 'தள பணியிடம்',
    stockAnalysis: 'பங்கு பகுப்பாய்வு',
    technicalNews: 'தொழில்நுட்ப செய்திகள்',
    technologyGrowth: 'தொழில்நுட்ப வளர்ச்சி',
    overviewDashboard: 'மேலோட்டப் பலகை',
    garmentConnect: 'கார்மெண்ட் கனெக்ட்',
    companyIntelligence: 'நிறுவன நுண்ணறிவு',
    aiInsights: 'AI நுண்ணறிவு',
    chartsReports: 'விளக்கப்படங்கள் & அறிக்கைகள்',
    userManagement: 'நிர்வாகி பயனர் மேலாண்மை',
    settings: 'அமைப்புகள்',
    marketIntelligence: 'சந்தை நுண்ணறிவு',
    newsIntelligence: 'செய்தி நுண்ணறிவு',
    jarvisTitle: 'ஜார்விஸ் • 3D குரல் AI',
  },
  Hindi: {
    majorIntelligence: 'प्रमुख इंटेलिजेंस',
    platformWorkspace: 'प्लेटफ़ॉर्म कार्यक्षेत्र',
    stockAnalysis: 'स्टॉक विश्लेषण',
    technicalNews: 'तकनीकी समाचार',
    technologyGrowth: 'प्रौद्योगिकी विकास',
    overviewDashboard: 'ओवरव्यू डैशबोर्ड',
    garmentConnect: 'गार्मेंट कनेक्ट',
    companyIntelligence: 'कंपनी इंटेलिजेंस',
    aiInsights: 'AI अंतर्दृष्टि',
    chartsReports: 'चार्ट और रिपोर्ट',
    userManagement: 'एडमिन उपयोगकर्ता प्रबंधन',
    settings: 'सेटिंग्स',
    marketIntelligence: 'बाज़ार इंटेलिजेंस',
    newsIntelligence: 'समाचार इंटेलिजेंस',
    jarvisTitle: 'जार्विस • 3D वॉयस AI',
  },
  Spanish: {
    majorIntelligence: 'Inteligencia Principal',
    platformWorkspace: 'Espacio de Trabajo',
    stockAnalysis: 'Análisis Bursátil',
    technicalNews: 'Noticias Técnicas',
    technologyGrowth: 'Crecimiento Tecnológico',
    overviewDashboard: 'Panel General',
    garmentConnect: 'Garment Connect',
    companyIntelligence: 'Inteligencia Empresarial',
    aiInsights: 'Perspectivas AI',
    chartsReports: 'Gráficos e Informes',
    userManagement: 'Panel Admin Usuarios',
    settings: 'Configuración',
    marketIntelligence: 'Inteligencia de Mercado',
    newsIntelligence: 'Inteligencia de Noticias',
    jarvisTitle: 'JARVIS • IA de Voz 3D',
  },
  French: {
    majorIntelligence: 'Intelligence Principale',
    platformWorkspace: 'Espace Plateforme',
    stockAnalysis: 'Analyse Boursière',
    technicalNews: 'Actualités Tech',
    technologyGrowth: 'Croissance Tech',
    overviewDashboard: 'Tableau de Bord',
    garmentConnect: 'Garment Connect',
    companyIntelligence: 'Intelligence Entreprise',
    aiInsights: 'Analyses IA',
    chartsReports: 'Graphiques et Rapports',
    userManagement: 'Gestion Admin Utilisateurs',
    settings: 'Paramètres',
    marketIntelligence: 'Intelligence Marché',
    newsIntelligence: 'Intelligence Actualités',
    jarvisTitle: 'JARVIS • IA Vocale 3D',
  },
  German: {
    majorIntelligence: 'Hauptintelligenz',
    platformWorkspace: 'Arbeitsbereich',
    stockAnalysis: 'Aktienanalyse',
    technicalNews: 'Tech-Nachrichten',
    technologyGrowth: 'Technologiewachstum',
    overviewDashboard: 'Übersicht',
    garmentConnect: 'Garment Connect',
    companyIntelligence: 'Unternehmensdaten',
    aiInsights: 'KI-Einblicke',
    chartsReports: 'Diagramme & Berichte',
    userManagement: 'Admin-Benutzerverwaltung',
    settings: 'Einstellungen',
    marketIntelligence: 'Marktintelligenz',
    newsIntelligence: 'Nachrichtenintelligenz',
    jarvisTitle: 'JARVIS • 3D-Sprach-KI',
  },
  Chinese: {
    majorIntelligence: '核心智能',
    platformWorkspace: '平台工作区',
    stockAnalysis: '股票分析',
    technicalNews: '科技新闻',
    technologyGrowth: '技术增长',
    overviewDashboard: '总览仪表盘',
    garmentConnect: 'Garment Connect',
    companyIntelligence: '企业情报',
    aiInsights: 'AI 洞察',
    chartsReports: '图表与报告',
    userManagement: '管理员用户管理',
    settings: '设置',
    marketIntelligence: '市场情报',
    newsIntelligence: '新闻情报',
    jarvisTitle: 'JARVIS • 3D 语音 AI',
  },
};

const LANG_STORAGE_KEY = 'garment_connect_language';
const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    try {
      return localStorage.getItem(LANG_STORAGE_KEY) || 'English';
    } catch {
      return 'English';
    }
  });

  const setLanguage = (langCode) => {
    setLanguageState(langCode);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, langCode);
    } catch {
      // ignore
    }
  };

  const activeLangObj =
    SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];

  const t = (key) =>
    TRANSLATIONS[activeLangObj.code]?.[key] || TRANSLATIONS.English[key] || key;

  return (
    <LanguageContext.Provider
      value={{
        language: activeLangObj.code,
        speechLocale: activeLangObj.speechLocale,
        languages: SUPPORTED_LANGUAGES,
        setLanguage,
        t,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
