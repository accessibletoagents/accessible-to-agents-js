import { agentsMiddleware } from '@accessibletoagents/astro';
import agentsConfig from '../agents.config';

export const onRequest = agentsMiddleware(agentsConfig);
