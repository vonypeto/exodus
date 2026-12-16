import bs58 from 'bs58';
import { randomBytes } from 'crypto';

const ID_LENGTH = 16;
const TIME_OFFSET = 1;
const RANDOM_OFFSET = 7;

/**
 * 16-byte id: [type (1)][Unix ms (6)][random (9)]. Ids of one type sort by
 * creation time, which keyset pagination relies on; `type` says what the id is
 * (see `ObjectType` in `@exodus/shared`).
 */
export class ObjectId {
  private _buffer: Buffer;

  constructor(value?: Buffer) {
    this._buffer = value ?? ObjectId.create(0);
  }

  public static generate(type = 0) {
    return new ObjectId(ObjectId.create(type));
  }

  public static from(value: string | Buffer | ObjectId) {
    if (typeof value === 'string') return new ObjectId(Buffer.from(bs58.decode(value)));
    if (value instanceof ObjectId) return new ObjectId(Buffer.from(value.buffer));
    return new ObjectId(value);
  }

  private static create(type: number) {
    const buffer = Buffer.alloc(ID_LENGTH);
    buffer[0] = type & 0xff;
    buffer.writeUIntBE(Date.now(), TIME_OFFSET, 6);
    randomBytes(ID_LENGTH - RANDOM_OFFSET).copy(buffer, RANDOM_OFFSET);
    return buffer;
  }

  public get type() {
    return this._buffer[0];
  }

  public get buffer() {
    return this._buffer;
  }

  public equals(other: ObjectId) {
    return this._buffer.equals(other._buffer);
  }

  public compare(other: ObjectId) {
    return this._buffer.compare(other._buffer);
  }

  public toString(encoding: 'bs58' | 'hex' | 'base64' = 'bs58') {
    if (encoding === 'bs58') return bs58.encode(this._buffer);
    return this._buffer.toString(encoding);
  }
}
