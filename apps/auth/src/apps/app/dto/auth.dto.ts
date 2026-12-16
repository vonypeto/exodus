import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

const PASSWORD_MAX_LENGTH = 128;

export class LoginDto {
  /** Email or username. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  identifier!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  password!: string;
}

export class RefreshDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  refreshToken!: string;
}
