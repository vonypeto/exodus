import { ObjectId } from '@exodus/object-id';

export type AsyncEvent<
  TType extends string = string,
  TPayload extends Record<string, unknown> = Record<string, unknown>
> = {
  id: ObjectId;
  type: TType;
  payload: TPayload;
  opts?: { delay?: number; category?: 'LOW' | 'HIGH' };
  timestamp: Date;
};

export type AsyncEventOptions = {
  heartbeat: () => Promise<void>;
  timestamp: Date;
};

// Domain-specific async events live with their owning domain
// (`@exodus/common/types/async-event`), never in this generic transport package.
