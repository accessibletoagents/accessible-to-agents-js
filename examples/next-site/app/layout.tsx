import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: { default: 'Harbour Bakery', template: '%s – Harbour Bakery' },
  description: 'Bread, cakes and coffee by the harbour in Fareham.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body>
        <header>
          <strong>Harbour Bakery</strong>
          <nav>
            <Link href="/">Home</Link> · <Link href="/menu">Menu</Link> · <Link href="/opening-times">Opening times</Link> · <Link href="/about">About</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer>
          <p>© 2026 Harbour Bakery · 12 Quay Street, Fareham · 01329 000000</p>
          <p>Sign up to our newsletter for weekly specials.</p>
        </footer>
      </body>
    </html>
  );
}
