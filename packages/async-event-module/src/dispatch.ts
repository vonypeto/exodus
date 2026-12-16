import { joser } from '@exodus/joser';
import { CompressionTypes, Producer } from 'kafkajs';
import type { AsyncEvent } from './libs/types';
import { Logger } from '@nestjs/common';

export async function dispatch(
  dependencies: {
    producer: Producer;
    logger?: Logger;
  },
  context: string | string[],
  event: AsyncEvent,
  opts?: { category?: string }
) {
  const topics = (Array.isArray(context) ? context : [context]).map(
    (topic) => `async-event-${topic}`
  );
  const message = {
    value: Buffer.from(JSON.stringify(joser.serialize(event)), 'utf8'),
    headers: {
      category: opts?.category ?? undefined,
      id: event.id.buffer,
      type: event.type,
    },
  };

  await dependencies.producer
    .sendBatch({
      compression: CompressionTypes.GZIP,
      topicMessages: topics.map((topic) => ({
        topic,
        messages: [message],
      })),
    })
    .catch((error) => {
      // Log ids only: payloads can contain personal data.
      dependencies.logger?.error('failed to dispatch async event', {
        error,
        id: event.id.toString(),
        type: event.type,
        context,
      });
      // Callers decide: compensate, return 503, or let the consumer retry.
      throw error;
    });
}
