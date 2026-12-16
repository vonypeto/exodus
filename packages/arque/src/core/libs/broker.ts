import { ConfigAdapter, StreamAdapter, Subscriber } from './adapters';
import debug from 'debug';

export class Broker {
  private readonly logger = {
    info: debug('arque:info:Broker'),
    error: debug('arque:error:Broker'),
    warn: debug('arque:warn:Broker'),
    verbose: debug('arque:verbose:Broker'),
    debug: debug('arque:debug:Broker'),
  };

  private subscriber: Subscriber | null = null;

  constructor(
    private readonly config: ConfigAdapter,
    private readonly stream: StreamAdapter,
  ) {}

  async start(): Promise<void> {
    this.logger.info('subscribing to stream: stream=main');
    this.subscriber = await this.stream.subscribe('main', async event => {
      const streams = await this.config.findStreams(event.type);

      if (streams.length === 0) {
        this.logger.warn(`no streams found for event type: ${event.type}`);

        return;
      }

      await this.stream.sendEvents(streams.map(stream => ({
        stream,
        events: [event],
      })), { raw: true });
      this.logger.verbose(`event routed: type=${event.type} streams=${streams.join(',')}`);
    }, { raw: true });
  }

  async stop(): Promise<void> {
    if (this.subscriber) {
      await this.subscriber.stop();
    }
  }
}