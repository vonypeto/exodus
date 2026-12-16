import { Type } from 'class-transformer';
import {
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
import { AccountStatus } from '@exodus/common';
import { IsObjectIdString } from '@exodus/nestjs-infra';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@exodus/repository';

const USERNAME = /^[a-zA-Z0-9_.-]{3,32}$/;
/** base64url of a 16-byte id. */
const CURSOR = /^[A-Za-z0-9_-]{22}$/;

/** Service-to-service: the auth service creates the account it registered. */
export class CreateInternalAccountDto {
  /** Exactly 16 bytes, so the account's cursor and `GET /:id` stay valid. */
  @IsObjectIdString()
  id!: string;

  @IsEmail()
  email!: string;

  @Matches(USERNAME, { message: 'username must be 3-32 chars: letters, digits, _ . -' })
  username!: string;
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
