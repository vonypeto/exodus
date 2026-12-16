/**
 * Runtime config from `/config.json`: written by nginx from env vars in containers
 * (`FEATURE_FLAGS=a,b`), from `public/config.json` in dev. One image works in every environment.
 */
export type RuntimeConfig = { featureFlags: ReadonlySet<string> };

export function parseFeatureFlags(raw: string | undefined): ReadonlySet<string> {
  return new Set((raw ?? '').split(',').map((flag) => flag.trim()).filter(Boolean));
}

export async function loadConfig(): Promise<RuntimeConfig> {
  const response = await fetch('/config.json').catch(() => null);
  const body = response?.ok ? await response.json() : {};
  return { featureFlags: parseFeatureFlags(body.featureFlags) };
}
