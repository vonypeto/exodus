import { ConfigService } from '@exodus/config';

const DEFAULT_BROKERS = 'localhost:9192';
const SASL_MECHANISMS = ['plain', 'scram-sha-256', 'scram-sha-512'] as const;

export const KafkaConfigKeys = {
  Brokers: 'KAFKA_BROKERS',
  Ssl: 'KAFKA_SSL',
  SaslMechanism: 'KAFKA_SASL_MECHANISM',
  SaslUsername: 'KAFKA_SASL_USERNAME',
  SaslPassword: 'KAFKA_SASL_PASSWORD',
} as const;

export type KafkaSaslMechanism = (typeof SASL_MECHANISMS)[number];

/** Unset = plaintext without authentication (local Redpanda). */
export type KafkaSecurityOptions = {
  ssl?: boolean;
  sasl?: { mechanism: KafkaSaslMechanism; username: string; password: string };
};

/** Parses `KAFKA_BROKERS` ("host:port,host:port") into a de-duplicated list. */
export function kafkaBrokers(config: ConfigService): string[] {
  const raw =
    config.getString(KafkaConfigKeys.Brokers, { optional: true }) ?? DEFAULT_BROKERS;
  return [
    ...new Set(
      raw
        .split(',')
        .map((broker) => broker.trim())
        .filter(Boolean)
    ),
  ];
}

/** `KAFKA_SSL=true` and/or `KAFKA_SASL_*` (e.g. Amazon MSK with SASL/SCRAM on port 9096). */
export function kafkaSecurity(config: ConfigService): KafkaSecurityOptions {
  const ssl = config.getString(KafkaConfigKeys.Ssl, { optional: true })?.toLowerCase() === 'true';
  const mechanism = config.getString(KafkaConfigKeys.SaslMechanism, { optional: true })?.toLowerCase();
  if (!mechanism) return ssl ? { ssl } : {};

  if (!(SASL_MECHANISMS as readonly string[]).includes(mechanism)) {
    throw new Error(`${KafkaConfigKeys.SaslMechanism} must be one of ${SASL_MECHANISMS.join(', ')}`);
  }
  return {
    ...(ssl ? { ssl } : {}),
    sasl: {
      mechanism: mechanism as KafkaSaslMechanism,
      username: config.getString(KafkaConfigKeys.SaslUsername) as string,
      password: config.getString(KafkaConfigKeys.SaslPassword) as string,
    },
  };
}
