import { agentsProxy } from '@accessibletoagents/next';
import agentsConfig from './agents.config';

export const proxy = agentsProxy(agentsConfig);

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
