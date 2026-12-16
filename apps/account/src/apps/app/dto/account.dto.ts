import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { AccountRole, AccountStatus } from '@exodus/common';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@exodus/repository';

/** base64url of a 16-byte id. */
const CURSOR = /^[A-Za-z0-9_-]{22}$/;
const USERNAME = /^[a-zA-Z0-9_.-]{3,32}$/;
export const PASSWORD_MIN_LENGTH = 12;
const PASSWORD_MAX_LENGTH = 128;

export class RegisterMemberDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @Matches(USERNAME, { message: 'username must be 3-32 chars: letters, digits, _ . -' })
  username!: string;

  /** Length over complexity (NIST SP 800-63B); max length bounds hashing cost. */
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  password!: string;
}

export class CreateMemberDto extends RegisterMemberDto {
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(AccountRole, { each: true })
  roles?: AccountRole[];
}

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string;

  @IsOptional()
  @IsPhoneNumber()
  phoneNumber?: string;
}

export class ChangeStatusDto {
  @IsEnum(AccountStatus)
  status!: AccountStatus;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason?: string;
}

/** Cursor pagination: pass the previous page's `pageInfo.endCursor` as `after`. */
export class ListAccountsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  first = DEFAULT_PAGE_SIZE;

  @IsOptional()
  @Matches(CURSOR, { message: 'after must be a cursor returned by a previous page' })
  after?: string;

  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;

  /** Case-insensitive email substring (full scan: keep for admin tools). */
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  email?: string;
}
