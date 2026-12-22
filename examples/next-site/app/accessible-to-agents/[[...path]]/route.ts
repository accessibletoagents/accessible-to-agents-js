import { agentsRoute } from '@accessibletoagents/next';
import agentsConfig from '../../../agents.config';

export const { GET, POST, HEAD } = agentsRoute(agentsConfig);
