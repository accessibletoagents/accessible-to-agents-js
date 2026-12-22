import { error } from '@sveltejs/kit';
import bakery from '../../../../shared/bakery.json';

/** The page from bakery.json at this address, or a 404. */
export function load({ params }) {
  const page = bakery.pages.find((candidate) => candidate.path === '/' + params.slug);
  if (!page) {
    error(404, 'Not found');
  }
  return { page, bakery: { name: bakery.name, nav: bakery.nav } };
}
