/**
 * Every page of the demo bakery, from examples/shared/bakery.json. A real
 * site would have a file per page; the demos share their content so each
 * framework's demo shows the same site.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import bakery from '../../../shared/bakery.json';

/** One piece of a page, as written in bakery.json. */
type Block =
  | { type: 'h1' | 'h2' | 'p' | 'decoration'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'faq'; items: { q: string; a: string }[] }
  | { type: 'links'; items: { text: string; path: string }[] }
  | { type: 'form' };
type Params = Promise<{ slug?: string[] }>;

const base = process.env.BASE_PATH ?? '';

function findPage(slug: string[] = []) {
  const path = '/' + slug.join('/');
  return bakery.pages.find((page) => page.path === path);
}

export function generateStaticParams() {
  return bakery.pages.map((page) => ({ slug: page.path === '/' ? [] : page.path.slice(1).split('/') }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const page = findPage((await params).slug);
  return page ? { title: page.path === '/' ? { absolute: page.title } : page.title, description: page.description } : {};
}

export default async function Page({ params }: { params: Params }) {
  const page = findPage((await params).slug);
  if (!page) {
    notFound();
  }
  const markdown = base + (page.path === '/' ? '/index.md' : page.path + '.md');

  return (
    <>
      <aside className="demo-bar">
        <p><strong>Demo:</strong> a Next.js site using <code>@accessibletoagents/next</code>. The bakery isn’t real. <a href="https://accessibletoagents.com/demo">All demos</a></p>
        <p>
          See it as an agent: <a href={markdown}>This page as Markdown</a>
          <a href={`${base}/llms.txt`}>llms.txt</a>
          <a href={`${base}/.well-known/search?q=gluten+free`}>Search “gluten free”</a>
          <a href={`${base}/sitemap.md`}>sitemap.md</a>
          <a href={`${base}/robots.txt`}>robots.txt</a>
          <a href={`${base}/.well-known/agent-card.json`}>Agent card</a>
        </p>
      </aside>
      <header className="site">
        <Link href="/" className="logo">{bakery.name}</Link>
        <nav>{bakery.nav.map((item) => <Link key={item.path} href={item.path}>{item.label}</Link>)}</nav>
      </header>
      <main>{(page.blocks as Block[]).map((block, i) => <BlockView key={i} block={block} />)}</main>
      <footer className="site">
        <p>© Harbour Bakery, a made-up bakery for this demo · Sign up to our newsletter for weekly specials.</p>
      </footer>
    </>
  );
}

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case 'h1': return <h1>{block.text}</h1>;
    case 'h2': return <h2>{block.text}</h2>;
    case 'p': return <p>{block.text}</p>;
    case 'ul': return <ul>{block.items.map((item) => <li key={item}>{item}</li>)}</ul>;
    case 'table':
      return (
        <table>
          <thead><tr>{block.head.map((cell) => <th key={cell}>{cell}</th>)}</tr></thead>
          <tbody>{block.rows.map((row) => <tr key={row[0]}>{row.map((cell) => <td key={cell}>{cell}</td>)}</tr>)}</tbody>
        </table>
      );
    case 'faq':
      return <>{block.items.map((item) => <details key={item.q}><summary>{item.q}</summary><p>{item.a}</p></details>)}</>;
    case 'decoration': return <div className="decoration" aria-hidden="true">{block.text}</div>;
    case 'links':
      return <p>{block.items.map((item, i) => <span key={item.path}>{i > 0 && ' · '}<Link href={item.path}>{item.text}</Link></span>)}</p>;
    case 'form':
      return <form className="order"><label>Order ahead <input name="order" /></label><button type="button">Send</button></form>;
  }
}
