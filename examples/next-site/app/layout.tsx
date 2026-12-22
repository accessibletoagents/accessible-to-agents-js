import type { Metadata } from 'next';
import '../../shared/demo.css';

export const metadata: Metadata = {
  title: { default: 'Harbour Bakery', template: '%s – Harbour Bakery' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  );
}
