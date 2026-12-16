import { parseServiceOptions } from '@exodus/nestjs-infra';

/**
 * node main.js --mode app                                HTTP API
 * node main.js --mode projection --projections account   credentials from account events
 */
export const options = parseServiceOptions();
