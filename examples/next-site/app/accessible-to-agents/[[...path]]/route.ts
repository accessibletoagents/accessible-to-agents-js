import { agentsRoute } from '@accessibletoagents/next/route';
import agentsConfig from '../../../agents.config';

export const { GET, POST, HEAD } = agentsRoute(agentsConfig);
