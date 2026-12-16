import type { TokenPair } from '../../src/features/auth/auth.types';
import type { Fixture } from '../app/fixture';
import { RegisterInput, generateRegisterInput } from './generate-register-input';

/** Registers a fresh user through the real HTTP API and returns its tokens. */
export async function registerUser(
  request: Fixture['request'],
  overrides: Partial<RegisterInput> = {}
): Promise<{ input: RegisterInput; tokens: TokenPair }> {
  const input = generateRegisterInput(overrides);
  const response = await request.post('/auth/register').send(input).expect(201);
  return { input, tokens: response.body as TokenPair };
}
