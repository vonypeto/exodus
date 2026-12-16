import path from 'path';
import { fileURLToPath } from 'url';
import { createServiceConfig } from '../../tools/rollup/service.config.mjs';

export default createServiceConfig({
  name: 'account',
  appDir: path.dirname(fileURLToPath(import.meta.url)),
});
