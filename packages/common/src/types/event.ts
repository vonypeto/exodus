export enum AggregateType {
  Account = 1,
}

/**
 * Event type ids are persisted in the event store. Once an id has been
 * deployed, never renumber or reuse it: add a new event type instead, and
 * keep handling the old one until every stored event of that type is gone.
 */
export enum EventType {
  MemberAccountCreated = (AggregateType.Account << 8) | 1,
  MemberAccountProfileUpdated = (AggregateType.Account << 8) | 2,
  MemberAccountStatusChanged = (AggregateType.Account << 8) | 3,
}
