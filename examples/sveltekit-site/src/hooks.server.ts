import { agentsHandle } from '@accessibletoagents/sveltekit';
import agentsConfig from '../agents.config';

export const handle = agentsHandle(agentsConfig);
