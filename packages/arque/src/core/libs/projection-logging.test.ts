import { Projection } from './projection';

/** Exposes the logger the projection writes handler failures to. */
class InspectableProjection extends Projection {
  get loggers() {
    return this.logger;
  }
}

describe('Projection logging', () => {
  test('handler failures and retries are logged even when DEBUG does not enable arque', () => {
    const { error, warn } = new InspectableProjection({} as never, {} as never, {} as never, [], 'test', {}).loggers;

    expect(error.enabled).toBe(true);
    expect(warn.enabled).toBe(true);
  });
});
