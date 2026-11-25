import type { Metadata } from 'next';
import './globals.css';
import { PatientLanguageProvider } from '@/lib/patientI18n';

export const metadata: Metadata = {
  title: 'Zymore Health | Your health vault',
  description: 'Secure personal health vault — manage your records, share with doctors, and get AI-powered insights.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><PatientLanguageProvider>{children}</PatientLanguageProvider></body>
    </html>
  );
}
