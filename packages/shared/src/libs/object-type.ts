/**
 * The first byte of every ObjectId: what kind of record the id points to, so code
 * holding only an id (a DataLoader, a log line) can tell. Values are persisted
 * inside ids: never renumber or reuse one, only append.
 */
export enum ObjectType {
  Unknown = 0,
  Account = 1,
  Session = 2,
  Reservation = 3,
  Event = 4,
}
