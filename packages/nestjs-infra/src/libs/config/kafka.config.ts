import { ConfigService } from '@exodus/config';

const DEFAULT_BROKERS = 'localhost:9192';

/** Parses `KAFKA_BROKERS` ("host:port,host:port") into a de-duplicated list. */
export function kafkaBrokers(config: ConfigService): string[] {
  const raw =
    config.getString('KAFKA_BROKERS', { optional: true }) ?? DEFAULT_BROKERS;
  return [
    ...new Set(
      raw
        .split(',')
        .map((broker) => broker.trim())
        .filter(Boolean)
    ),
  ];
}
