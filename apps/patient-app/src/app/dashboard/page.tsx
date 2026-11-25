'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getFirebaseAuth } from '@/lib/firebase';
import { onAuthStateChanged } from '@firebase/auth';
import MobileFrame from '@/components/MobileFrame';
import Link from 'next/link';
import { Activity, ArrowUpRight, FileText, HeartPulse, RefreshCw, ChevronRight, ShieldCheck, Share2, UserRound } from 'lucide-react';
import { usePatientLanguage, t } from '@/lib/patientI18n';

interface HealthRec { id: string; title: string; type: string; date: string; privacyTier: string; source: string; summary?: string; hospitalAmendments?: { medications?: { name: string; dosage: string; frequency: string; timing: string; duration: string }[]; amendedAt?: string; reason?: string }[]; }

const tierBadge: Record<string, string> = {
  general: 'bg-green-100 text-green-700',
  private: 'bg-yellow-100 text-yellow-700',
  locked: 'bg-gray-900 text-white',
};

export default function DashboardPage() {
  const router = useRouter();
  const { language } = usePatientLanguage();
  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<HealthRec[]>([]);
  const [profile, setProfile] = useState<Record<string, unknown>>({});
  const [summary, setSummary] = useState('');
  const [summaryStale, setSummaryStale] = useState(false);
  const [summaryPending, setSummaryPending] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [token, setToken] = useState('');
  const summaryPollAttempts = useRef(0);
  const lastFocusRefresh = useRef(0);

  useEffect(() => {
    const unsub = onAuthStateChanged(getFirebaseAuth(), async (u) => {
      if (!u) { router.push('/login'); return; }
      const t = await u.getIdToken();
      setToken(t);
      const res = await fetch('/api/dashboard', { headers: { Authorization: `Bearer ${t}` } });
      if (res.ok) {
        const d = await res.json();
        setRecords(d.records || []);
        setSummary(d.summary || '');
        setSummaryStale(d.summaryStale === true);
        setSummaryPending(d.aiPending === true);
        setProfile(d.profile || {});
      }
      setLoading(false);
    });
    return unsub;
  }, [router, language]);

  useEffect(() => {
    if (!token) return;
    const refreshWhenVisible = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastFocusRefresh.current < 1200) return;
      lastFocusRefresh.current = Date.now();
      const response = await fetch('/api/dashboard', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }).catch(() => null);
      if (!response?.ok) return;
      const body = await response.json();
      setRecords(body.records || []);
      setSummary(body.summary || '');
      setSummaryStale(body.summaryStale === true);
      setSummaryPending(body.aiPending === true);
      setProfile(body.profile || {});
    };
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [token]);

  useEffect(() => {
    if (!token || !summaryPending || summaryPollAttempts.current >= 45) {
      if (!summaryPending && !summaryStale) summaryPollAttempts.current = 0;
      return;
    }
    const timer = window.setTimeout(async () => {
      summaryPollAttempts.current += 1;
      const response = await fetch('/api/dashboard', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }).catch(() => null);
      if (!response?.ok) return;
      const body = await response.json();
      setRecords(body.records || []);
      setSummary(body.summary || '');
      setSummaryStale(body.summaryStale === true);
      setSummaryPending(body.aiPending === true);
      setProfile(body.profile || {});
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [summaryPending, summaryStale, token]);

  async function syncAbdm() {
    setSyncing(true);
    const res = await fetch('/api/patient/abdm-sync', { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) { const d = await res.json(); setRecords(prev => [...prev, ...(d.records || [])].slice(0, 20)); }
    setSyncing(false);
  }

  if (loading) return <MobileFrame><div className="flex h-full items-center justify-center"><div className="animate-spin w-8 h-8 rounded-full border-4 border-teal-500 border-t-transparent"/></div></MobileFrame>;

  return (
    <MobileFrame>
      <div className="px-4 pt-5 pb-8 text-[#183338]">
        <div className="flex items-center justify-between mb-4"><div className="flex items-center gap-2 text-sm font-extrabold"><span className="grid h-8 w-8 place-items-center rounded-[11px] bg-[#087e78] text-white"><Activity size={17}/></span>Zymore</div><div className="flex items-center gap-2"><Link href="/onboarding?edit=1" aria-label="Profile settings" title="Profile settings" className="grid h-8 w-8 place-items-center rounded-full border border-[#e2e9e7] bg-white text-[#087e78]"><UserRound size={16}/></Link><Link href="/privacy" aria-label="Privacy settings" className="grid h-8 w-8 place-items-center rounded-full border border-[#e2e9e7] bg-white text-[#087e78]"><ShieldCheck size={16}/></Link></div></div>
        <div className="mb-4"><div className="text-[9px] font-extrabold uppercase tracking-[.15em] text-[#087e78]">{t(language, 'Your health, organized around you')}</div><h1 className="mb-1 mt-1 text-[23px] font-extrabold tracking-tight">{language === 'en' ? 'Hello, ' : ''}{String(profile.fullName || profile.displayName || 'there')}.</h1><p className="m-0 text-xs text-[#708184]">{t(language, 'Your records and care, in one place.')}</p></div>
        <div className="mb-4 rounded-xl border border-[#dcebe7] bg-white p-3 shadow-sm"><div className="flex items-center justify-between gap-2"><div><div className="text-[9px] font-bold uppercase tracking-wider text-[#708184]">{t(language, 'Health ID status')}</div><div className="mt-1 text-sm font-bold">{profile.abhaStatus === 'simulated_demo' ? t(language, 'Linked · demo') : profile.hasAbha === true || profile.hasAbha === 'yes' ? t(language, 'Reported by you') : t(language, 'Not connected')}</div></div><span className="rounded-full bg-[#e5f4f1] px-2 py-1 text-[9px] font-bold text-[#087e78]">{t(language, 'Private vault')}</span></div><p className="mb-0 mt-2 text-[10px] leading-4 text-[#708184]">{profile.abhaStatus === 'simulated_demo' ? 'This is a simulated ID; no live ABDM connection is active.' : t(language, 'Your profile and records stay in your Zymore account.')}</p></div>
        <div className="mb-4 grid grid-cols-2 gap-2"><Link href="/vault" className="flex items-center justify-between rounded-xl border border-[#e2e9e7] bg-white p-3 text-xs font-bold text-[#183338] shadow-sm"><span className="flex items-center gap-2"><FileText size={15} className="text-[#087e78]"/>{t(language, 'Add a record')}</span><ArrowUpRight size={13}/></Link><Link href="/share" className="flex items-center justify-between rounded-xl border border-[#e2e9e7] bg-white p-3 text-xs font-bold text-[#183338] shadow-sm"><span className="flex items-center gap-2"><Share2 size={15} className="text-[#087e78]"/>{t(language, 'Share access')}</span><ArrowUpRight size={13}/></Link></div>
        {/* Cached AI summary */}
        {summary && (
          <div className="rounded-2xl border border-[#dcebe7] bg-gradient-to-br from-white to-[#edf8f5] p-4 mb-5 shadow-sm">
            <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#087e78]"><HeartPulse size={14}/>{t(language, 'Saved AI summary')}</div>
            <p className="text-sm text-gray-700 leading-relaxed">{summary}</p>
            {summaryStale && <p className="mb-1 text-[10px] text-amber-800">New health information was added; this saved summary is being refreshed.</p>}
            {summaryPending && <p className="mb-1 text-[10px] text-gray-500">A summary refresh is already in progress.</p>}
            <p className="m-0 text-[9px] text-[#708184]">Explanatory only · review the source records with your clinician</p>
          </div>
        )}
        {/* Sync button */}
        <button onClick={syncAbdm} disabled={syncing}
          className="flex items-center gap-2 rounded-lg border border-[#cfe4e1] bg-white px-3 py-2 text-xs text-[#087e78] font-bold mb-5 disabled:opacity-50">
          <RefreshCw size={14} className={syncing ? 'animate-spin' : ''}/>
          {syncing ? t(language, 'Syncing ABDM records…') : t(language, 'Load ABDM Records')}
        </button>
        {/* Records */}
        <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-bold text-[#183338] m-0">{t(language, 'Recent records')}</h2><Link href="/vault" className="text-[10px] font-bold text-[#087e78]">{t(language, 'View all')}</Link></div>
        {records.length === 0 ? (
          <div className="text-center py-10 text-gray-400 text-sm">{t(language, 'No records yet. Upload your first health record in Vault.')}</div>
        ) : (
          <div className="space-y-2">
            {records.slice(0, 10).map(r => (
              <div key={r.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex items-center justify-between">
                <div>
                  <div className="font-medium text-gray-900 text-sm">{r.title}</div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs text-gray-400">{r.type} · {r.date}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${tierBadge[r.privacyTier] || 'bg-gray-100 text-gray-500'}`}>
                      {r.privacyTier === 'locked' ? '🔒 Locked' : r.privacyTier}
                    </span>
                  </div>
                  {r.summary && <p className="mb-0 mt-2 text-xs leading-5 text-gray-600">{r.summary}</p>}
                  {r.hospitalAmendments?.length ? <p className="mb-0 mt-2 rounded-lg bg-amber-50 p-2 text-xs leading-5 text-amber-900"><strong>Hospital prescription amendment:</strong> {r.hospitalAmendments[r.hospitalAmendments.length - 1].medications?.map(m => `${m.name} ${m.dosage}, ${m.frequency}, ${m.timing}, ${m.duration}`).join('; ') || 'Updated plan'}{r.hospitalAmendments[r.hospitalAmendments.length - 1].reason ? ` · ${r.hospitalAmendments[r.hospitalAmendments.length - 1].reason}` : ''}</p> : null}
                </div>
                <ChevronRight size={16} className="text-gray-400"/>
              </div>
            ))}
          </div>
        )}
      </div>
    </MobileFrame>
  );
}
