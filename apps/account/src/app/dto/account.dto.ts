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
} from 'class-validator';
import { AccountStatus } from '@exodus/common';

const BASE58_ID = /^[1-9A-HJ-NP-Za-km-z]{16,24}$/;
const USERNAME = /^[a-zA-Z0-9_.-]{3,32}$/;
const MAX_PAGE_SIZE = 100;

/** Service-to-service: the auth service creates the account it registered. */
export class CreateInternalAccountDto {
  @Matches(BASE58_ID, { message: 'id must be a base58 ObjectId' })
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

export class ListAccountsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  limit = 20;

  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;
}
