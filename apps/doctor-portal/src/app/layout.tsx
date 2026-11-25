import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Zymore Doctor Portal',
  description: 'Doctor consultation workspace — patient queue, consented speech transcription, and clinical record submission.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
