<script setup lang="ts">
/**
 * Every page of the demo bakery, from examples/shared/bakery.json. A real
 * site would have a file per page; the demos share their content so each
 * framework's demo shows the same site.
 */
import bakery from '../../../shared/bakery.json';

const route = useRoute();
const base = useRuntimeConfig().app.baseURL.replace(/\/+$/, '');
const slug = route.params.slug;
const path = '/' + (Array.isArray(slug) ? slug.join('/') : slug ?? '');
const page = bakery.pages.find((candidate) => candidate.path === path);
if (!page) {
  throw createError({ statusCode: 404, statusMessage: 'Not found' });
}
const blocks = page.blocks as any[];
const markdown = base + (page.path === '/' ? '/index.md' : `${page.path}.md`);

useHead({
  title: page.path === '/' ? page.title : `${page.title} – ${bakery.name}`,
  meta: [{ name: 'description', content: page.description }],
});
</script>

<template>
  <aside class="demo-bar">
    <p><strong>Demo:</strong> a Nuxt site using <code>@accessibletoagents/nuxt</code>. The bakery isn’t real. <a href="https://accessibletoagents.com/demo">All demos</a></p>
    <p>See it as an agent: <a :href="markdown">This page as Markdown</a><a :href="`${base}/llms.txt`">llms.txt</a><a :href="`${base}/.well-known/search?q=gluten+free`">Search “gluten free”</a><a :href="`${base}/sitemap.md`">sitemap.md</a><a :href="`${base}/robots.txt`">robots.txt</a><a :href="`${base}/.well-known/agent-card.json`">Agent card</a></p>
  </aside>
  <header class="site">
    <NuxtLink class="logo" to="/">{{ bakery.name }}</NuxtLink>
    <nav><NuxtLink v-for="item in bakery.nav" :key="item.path" :to="item.path">{{ item.label }}</NuxtLink></nav>
  </header>
  <main>
    <template v-for="(block, i) in blocks" :key="i">
      <h1 v-if="block.type === 'h1'">{{ block.text }}</h1>
      <h2 v-else-if="block.type === 'h2'">{{ block.text }}</h2>
      <p v-else-if="block.type === 'p'">{{ block.text }}</p>
      <ul v-else-if="block.type === 'ul'"><li v-for="item in block.items" :key="item">{{ item }}</li></ul>
      <table v-else-if="block.type === 'table'">
        <thead><tr><th v-for="cell in block.head" :key="cell">{{ cell }}</th></tr></thead>
        <tbody><tr v-for="row in block.rows" :key="row[0]"><td v-for="cell in row" :key="cell">{{ cell }}</td></tr></tbody>
      </table>
      <template v-else-if="block.type === 'faq'"><details v-for="item in block.items" :key="item.q"><summary>{{ item.q }}</summary><p>{{ item.a }}</p></details></template>
      <div v-else-if="block.type === 'decoration'" class="decoration" aria-hidden="true">{{ block.text }}</div>
      <p v-else-if="block.type === 'links'"><template v-for="(item, j) in block.items" :key="item.path">{{ j > 0 ? ' · ' : '' }}<NuxtLink :to="item.path">{{ item.text }}</NuxtLink></template></p>
      <form v-else-if="block.type === 'form'" class="order"><label>Order ahead <input name="order"></label><button type="button">Send</button></form>
    </template>
  </main>
  <footer class="site"><p>© Harbour Bakery, a made-up bakery for this demo · Sign up to our newsletter for weekly specials.</p></footer>
</template>
