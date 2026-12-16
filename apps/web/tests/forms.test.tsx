import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { registerAndSignIn } from '@/features/auth/auth-api';
import { LoginForm } from '@/features/auth/login-form';
import { RegisterForm } from '@/features/auth/register-form';
import { AccountForm } from '@/features/backoffice/account-form';
import { ApiError, errorMessage } from '@/lib/api';
import { account, callsTo, json, mockApi } from './helpers/render-app';

async function fill(fields: Record<string, string>) {
  for (const [label, value] of Object.entries(fields)) await userEvent.type(screen.getByLabelText(label), value);
}

describe('sign in', () => {
  test('shows field errors and does not submit when empty', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<LoginForm onSubmit={onSubmit} />);

    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter your email or username')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('submits the values and shows the server error in plain words', async () => {
    const onSubmit = vi.fn(async () => {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'invalid credentials');
    });
    render(<LoginForm onSubmit={onSubmit} />);

    await fill({ 'Email or username': 'ada', Password: 'wrong-password' });
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(onSubmit).toHaveBeenCalledWith({ identifier: 'ada', password: 'wrong-password' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email, username or password.');
  });
});

describe('register', () => {
  test('shows the password rule up front and a taken email or username in plain words', async () => {
    const onSubmit = vi.fn(async () => {
      throw new ApiError(409, 'IDENTITY_TAKEN', 'email or username already registered');
    });
    render(<RegisterForm onSubmit={onSubmit} />);

    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('At least 12 characters.');
    await fill({ Email: 'ada@example.com', Username: 'ada', Password: 'correct horse battery' });
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('That email or username is already registered.');
  });

  const newMember = { email: 'ada@example.com', username: 'ada', password: 'correct horse battery' };

  test('sign-in keeps failing: stays under auth lock-out (5 failures) and says the account was created', async () => {
    const fetchMock = mockApi({
      'POST /api/account/accounts/register': () => json(201, account()),
      'POST /api/auth/auth/login': () => json(401, { error: { code: 'INVALID_CREDENTIALS', message: 'invalid credentials' } }),
    });

    const error = await registerAndSignIn(newMember, undefined, 0).catch((cause: unknown) => cause);

    expect(callsTo(fetchMock, 'POST /api/auth/auth/login').length).toBeLessThan(5);
    expect(errorMessage(error)).toBe('Your account was created, but you cannot sign in just yet. Sign in again in a minute.');
  });

  test('a lock-out (429) during the sign-in retries says so and stops', async () => {
    const fetchMock = mockApi({
      'POST /api/account/accounts/register': () => json(201, account()),
      'POST /api/auth/auth/login': () => json(429, { error: { code: 'TOO_MANY_ATTEMPTS', message: 'too many attempts, try again later' } }),
    });

    const error = await registerAndSignIn(newMember, undefined, 0).catch((cause: unknown) => cause);

    expect(callsTo(fetchMock, 'POST /api/auth/auth/login')).toHaveLength(1);
    expect(errorMessage(error)).toBe('Too many attempts. Wait a few minutes and try again.');
  });
});

describe('backoffice create form', () => {
  test('validates in the app with the /register wording, and shows the password rule up front', async () => {
    const onSubmit = vi.fn(async () => account());
    const { container } = render(<AccountForm onSubmit={onSubmit} />);

    expect(container.querySelector('form')).toHaveAttribute('novalidate');
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('At least 12 characters.');
    await fill({ Email: 'not-an-email', Username: 'a', Password: 'short' });
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Enter a valid email')).toBeInTheDocument();
    expect(screen.getByText('3–32 characters: letters, digits, _ . -')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('sends the chosen role, announces the new account and clears the form', async () => {
    const onSubmit = vi.fn(async () => account({ username: 'grace' }));
    render(<AccountForm onSubmit={onSubmit} />);

    await fill({ Email: 'grace@example.com', Username: 'grace', Password: 'correct horse battery' });
    await userEvent.selectOptions(screen.getByLabelText('Role'), 'Admin');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(onSubmit).toHaveBeenCalledWith({ email: 'grace@example.com', username: 'grace', password: 'correct horse battery', roles: ['ADMIN'] });
    expect(await screen.findByText('Created grace. They can sign in in a moment.')).toHaveAttribute('role', 'status');
    expect(screen.getByLabelText('Email')).toHaveValue('');
  });
});
