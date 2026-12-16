export enum AggregateType {
  Account = 1,
}

/**
 * Event type ids are persisted in the event store: never renumber or reuse one.
 * Retired ids stay listed (and unused) so nobody reassigns them.
 */
export enum EventType {
  MemberAccountCreated = (AggregateType.Account << 8) | 1,
  /** @deprecated v0 payload contained a password; superseded by MemberAccountProfileUpdated. */
  MemberAccountUpdated = (AggregateType.Account << 8) | 2,
  /** @deprecated superseded by MemberAccountStatusChanged (status DELETED). */
  MemberAccountDeleted = (AggregateType.Account << 8) | 3,
  MemberAccountProfileUpdated = (AggregateType.Account << 8) | 4,
  MemberAccountStatusChanged = (AggregateType.Account << 8) | 5,
}
