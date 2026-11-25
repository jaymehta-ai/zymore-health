import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Zymore Hospital EMR',
  description: 'Hospital Electronic Medical Records system — patient check-in, doctor provisioning, and ABDM integration.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
