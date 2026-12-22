/** Shared by the proxy (index.ts) and the route handler (route.ts). */

/** Where the proxy sends agents' requests: the folder of the route handler. */
export const ROUTE_PATH = '/accessible-to-agents';

/** Carries the route (as JSON) from the proxy to the route handler. */
export const ROUTE_HEADER = 'x-accessible-to-agents-route';
