'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Shield, Share2, Lock } from 'lucide-react';
import { appLanguages, usePatientLanguage, t } from '@/lib/patientI18n';

const tabs = [
  { href: '/dashboard', label: 'Home', Icon: Home },
  { href: '/vault', label: 'Vault', Icon: Shield },
  { href: '/share', label: 'Share', Icon: Share2 },
  { href: '/privacy', label: 'Privacy', Icon: Lock },
];

export default function MobileFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { language, regional, setLanguage } = usePatientLanguage();
  const regionalLanguage = appLanguages.find(item => item.code === regional) || appLanguages[2];
  const quickLanguages = [appLanguages[0], appLanguages[1], regionalLanguage];
  const showBottomNav = !['/login', '/register', '/onboarding'].includes(pathname);
  const showLanguagePicker = pathname === '/login';

  function LanguageBar() {
    return <div className="sticky top-0 z-30 flex min-h-12 items-center gap-1 border-b border-[#e6eeeb] bg-white/95 px-3 py-1.5 backdrop-blur">
      <span className="mr-1 shrink-0 text-[9px] font-bold uppercase tracking-wide text-gray-400">Language</span>
      {quickLanguages.map(item => <button key={item.code} type="button" onClick={() => setLanguage(item.code)} aria-pressed={language === item.code} className={`min-h-8 rounded-lg px-2 text-[11px] font-semibold ${language === item.code ? 'bg-[#e5f4f1] text-[#087e78]' : 'text-gray-600 hover:bg-gray-50'}`}>{item.native}</button>)}
      <select aria-label="More languages" value={quickLanguages.some(item => item.code === language) ? '' : language} onChange={event => { if (event.target.value) setLanguage(event.target.value as typeof language); }} className="ml-auto min-w-0 max-w-[104px] rounded-lg border border-gray-200 bg-white px-1.5 py-1.5 text-[10px] text-gray-600">
        <option value="">More…</option>
        {appLanguages.filter(item => !quickLanguages.some(quick => quick.code === item.code)).map(item => <option key={item.code} value={item.code}>{item.native}</option>)}
      </select>
    </div>;
  }

  return (
    <>
      {/* Desktop: show inside phone frame */}
      <div className="hidden md:flex items-center justify-center min-h-screen bg-[#eaf1ee] py-5">
        <div className="relative w-[390px] h-[844px] bg-white rounded-[38px] shadow-[0_22px_70px_rgba(24,51,56,.18)] border-[6px] border-[#c9d9d4] overflow-hidden flex flex-col">
          {/* Notch */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[108px] h-[25px] bg-[#183338] rounded-b-2xl z-20"/>
          {/* Status bar */}
          <div className="h-[27px] bg-white flex-shrink-0"/>
          {/* Content */}
          <div className="flex-1 overflow-y-auto bg-white relative">
            {showLanguagePicker && <LanguageBar />}
            {children}
          </div>
          {/* Bottom Nav */}
          {showBottomNav && <div className="h-16 bg-white border-t border-gray-100 flex items-center justify-around px-4 flex-shrink-0 z-10">
            {tabs.map(({ href, label, Icon }) => {
              const active = pathname === href || pathname.startsWith(href + '/');
              return <Link key={href} href={href} className={`flex flex-col items-center gap-0.5 ${active ? 'text-teal-600' : 'text-gray-400'}`}><Icon size={20}/><span className="text-[10px] font-medium">{t(language, label)}</span></Link>;
            })}
          </div>}
        </div>
      </div>

      {/* Mobile: full width */}
      <div className="md:hidden min-h-screen flex flex-col">
        <div className="flex-1 overflow-y-auto">
          {showLanguagePicker && <LanguageBar />}
          {children}
        </div>
        {showBottomNav && <nav className="h-16 bg-white border-t border-gray-100 flex items-center justify-around px-4">
          {tabs.map(({ href, label, Icon }) => {
            const active = pathname === href;
            return (
              <Link key={href} href={href} className={`flex flex-col items-center gap-0.5 ${active ? 'text-teal-600' : 'text-gray-400'}`}>
                <Icon size={20}/>
                <span className="text-[10px] font-medium">{t(language, label)}</span>
              </Link>
            );
          })}
        </nav>}
      </div>
    </>
  );
}
