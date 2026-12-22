<script lang="ts">
  /**
   * Every page of the demo bakery, from examples/shared/bakery.json. A real
   * site would have a file per page; the demos share their content so each
   * framework's demo shows the same site.
   */
  import { resolve } from '$app/paths';
  import '../../../../shared/demo.css';

  let { data } = $props();
  const base = resolve('/').replace(/\/+$/, '');
  const page = $derived(data.page);
  const blocks = $derived(page.blocks as any[]);
  const markdown = $derived(base + (page.path === '/' ? '/index.md' : `${page.path}.md`));
</script>

<svelte:head>
  <title>{page.path === '/' ? page.title : `${page.title} – ${data.bakery.name}`}</title>
  <meta name="description" content={page.description} />
</svelte:head>

<aside class="demo-bar">
  <p><strong>Demo:</strong> a SvelteKit site using <code>@accessibletoagents/sveltekit</code>. The bakery isn’t real. <a href="https://accessibletoagents.com/demo">All demos</a></p>
  <p>See it as an agent: <a href={markdown}>This page as Markdown</a><a href={`${base}/llms.txt`}>llms.txt</a><a href={`${base}/.well-known/search?q=gluten+free`}>Search “gluten free”</a><a href={`${base}/sitemap.md`}>sitemap.md</a><a href={`${base}/robots.txt`}>robots.txt</a><a href={`${base}/.well-known/agent-card.json`}>Agent card</a></p>
</aside>
<header class="site">
  <a class="logo" href={`${base}/`}>{data.bakery.name}</a>
  <nav>{#each data.bakery.nav as item}<a href={base + item.path}>{item.label}</a>{/each}</nav>
</header>
<main>
  {#each blocks as block}
    {#if block.type === 'h1'}<h1>{block.text}</h1>
    {:else if block.type === 'h2'}<h2>{block.text}</h2>
    {:else if block.type === 'p'}<p>{block.text}</p>
    {:else if block.type === 'ul'}<ul>{#each block.items as item}<li>{item}</li>{/each}</ul>
    {:else if block.type === 'table'}
      <table>
        <thead><tr>{#each block.head as cell}<th>{cell}</th>{/each}</tr></thead>
        <tbody>{#each block.rows as row}<tr>{#each row as cell}<td>{cell}</td>{/each}</tr>{/each}</tbody>
      </table>
    {:else if block.type === 'faq'}{#each block.items as item}<details><summary>{item.q}</summary><p>{item.a}</p></details>{/each}
    {:else if block.type === 'decoration'}<div class="decoration" aria-hidden="true">{block.text}</div>
    {:else if block.type === 'links'}<p>{#each block.items as item, i}{i > 0 ? ' · ' : ''}<a href={base + item.path}>{item.text}</a>{/each}</p>
    {:else if block.type === 'form'}<form class="order"><label>Order ahead <input name="order" /></label><button type="button">Send</button></form>
    {/if}
  {/each}
</main>
<footer class="site"><p>© Harbour Bakery, a made-up bakery for this demo · Sign up to our newsletter for weekly specials.</p></footer>
