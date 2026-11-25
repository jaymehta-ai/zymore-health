'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Users, UserCheck, ShieldCheck, FileBarChart2, FileText, LogOut, Activity } from 'lucide-react';
import { getFirebaseAuth } from '@/lib/firebase';
import { signOut } from '@firebase/auth';
import { useRouter } from 'next/navigation';

const nav = [
  { href: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { href: '/patients', label: 'Patients', Icon: Users },
  { href: '/records', label: 'Records', Icon: FileText },
  { href: '/shared-patients', label: 'Shared Records', Icon: FileText },
  { href: '/doctors', label: 'Doctors', Icon: UserCheck },
  { href: '/admin/doctors', label: 'Admin', Icon: ShieldCheck },
  { href: '/admin/audit', label: 'Access Log', Icon: Activity },
  { href: '/admin/reports', label: 'Reports', Icon: FileBarChart2 },
];

export default function SidebarLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    await signOut(getFirebaseAuth());
    router.push('/login');
  }

  return (
    <div className="emr-layout">
      <aside className="emr-sidebar">
        <div className="emr-brand"><span className="emr-brand-mark">✚</span><span>Zymore <small>HOSPITAL EMR</small></span></div>
        <div className="emr-caption">WORKSPACE</div>
        <nav className="emr-nav">
          {nav.map(({ href, label, Icon }) => {
            const active = pathname === href || pathname.startsWith(href + '/');
            return (
              <Link
                key={href}
                href={href}
                className={`emr-nav-link ${active ? 'active' : ''}`}
              >
                <Icon size={18} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="emr-sidebar-footer">
          <button
            onClick={handleSignOut}
            className="emr-signout"
          >
            <LogOut size={16} /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="emr-main">
        {children}
      </main>
    </div>
  );
}
