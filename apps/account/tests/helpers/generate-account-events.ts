import { faker } from '@faker-js/faker';
import { AccountRole, AccountStatus, EventType } from '@exodus/common';
import { ObjectId } from '@exodus/object-id';
import { ObjectType } from '@exodus/shared';

/** Minimal Arque event envelope as the projection receives it. */
type ProjectionEvent<TType extends EventType, TBody> = {
  type: TType;
  aggregate: { id: Buffer; version: number };
  body: TBody;
  timestamp: Date;
};

export function generateMemberAccountCreatedEvent(id = ObjectId.generate(ObjectType.Account), timestamp = new Date()) {
  const suffix = faker.string.alphanumeric(8).toLowerCase();
  return {
    type: EventType.MemberAccountCreated,
    aggregate: { id: id.buffer, version: 1 },
    body: {
      email: `user.${suffix}@example.com`,
      username: `user_${suffix}`,
      roles: [AccountRole.Member],
      passwordHash: 'scrypt$1024$8$1$c2FsdA==$aGFzaA==',
    },
    timestamp,
  } satisfies ProjectionEvent<EventType.MemberAccountCreated, unknown>;
}

export function generateMemberAccountProfileUpdatedEvent(id: ObjectId, version = 2, timestamp = new Date()) {
  return {
    type: EventType.MemberAccountProfileUpdated,
    aggregate: { id: id.buffer, version },
    body: { firstName: faker.person.firstName(), lastName: faker.person.lastName() },
    timestamp,
  } satisfies ProjectionEvent<EventType.MemberAccountProfileUpdated, unknown>;
}

export function generateMemberAccountStatusChangedEvent(
  id: ObjectId,
  status: AccountStatus,
  version = 2,
  timestamp = new Date()
) {
  return {
    type: EventType.MemberAccountStatusChanged,
    aggregate: { id: id.buffer, version },
    body: { status },
    timestamp,
  } satisfies ProjectionEvent<EventType.MemberAccountStatusChanged, unknown>;
}
