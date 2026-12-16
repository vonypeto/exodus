import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { LoginForm } from './login-form';

describe('LoginForm', () => {
  test('shows field errors and does not submit when empty', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<LoginForm onSubmit={onSubmit} />);

    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter your email or username')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('submits the values and shows a server error', async () => {
    const onSubmit = vi.fn(async () => {
      throw new Error('invalid credentials');
    });
    render(<LoginForm onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText('Email or username'), 'ada');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong-password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(onSubmit).toHaveBeenCalledWith({ identifier: 'ada', password: 'wrong-password' });
    expect(await screen.findByRole('alert')).toHaveTextContent('invalid credentials');
  });
});
