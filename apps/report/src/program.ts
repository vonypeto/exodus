import { parseServiceOptions } from '@exodus/nestjs-infra';

/**
 * node main.js --mode app                                HTTP API (admin reports)
 * node main.js --mode projection --projections account   report read model from account events
 * node main.js --mode asyncevent                         audit log (AuditLogged)
 */
export const options = parseServiceOptions();
