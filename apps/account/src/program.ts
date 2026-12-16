import { parseServiceOptions } from '@exodus/nestjs-infra';

/**
 * Command-line options.
 *
 * node main.js --mode app                          HTTP API
 * node main.js --mode asyncevent                   async-event consumers
 * node main.js --mode projection --projections account
 */
export const options = parseServiceOptions();
