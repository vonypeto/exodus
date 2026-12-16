import { BadRequestException } from '@nestjs/common';
import { ObjectId } from '@exodus/object-id';
import { ParseObjectIdPipe, corsOptions, isObjectIdString } from './http';

describe('corsOptions', () => {
  test('is off when no origins are configured', () => {
    expect(corsOptions(undefined)).toBeUndefined();
    expect(corsOptions(' , ')).toBeUndefined();
  });

  test('allows only the listed origins, never a wildcard', () => {
    expect(corsOptions('https://a.example.com, https://b.example.com')).toEqual({
      origin: ['https://a.example.com', 'https://b.example.com'],
      credentials: false,
    });
  });
});

describe('isObjectIdString / ParseObjectIdPipe', () => {
  const pipe = new ParseObjectIdPipe();

  test('accepts a generated id', () => {
    const id = ObjectId.generate();
    expect(isObjectIdString(id.toString())).toBe(true);
    expect(pipe.transform(id.toString()).equals(id)).toBe(true);
  });

  test('rejects base58 strings that do not decode to 16 bytes, without echoing input', () => {
    const shortId = ObjectId.from(Buffer.alloc(12, 7)).toString();
    expect(isObjectIdString(shortId)).toBe(false);
    expect(isObjectIdString('not base58 0OIl')).toBe(false);
    expect(isObjectIdString(42)).toBe(false);
    expect(() => pipe.transform('<script>')).toThrow(new BadRequestException('invalid id'));
  });
});
