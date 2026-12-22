import { agentsMiddleware } from '@accessibletoagents/nuxt';
import agentsConfig from '../../agents.config';

export default agentsMiddleware(agentsConfig);
