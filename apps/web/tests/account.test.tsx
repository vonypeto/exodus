import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test } from 'vitest';
import { account, callsTo, json, mockApi, renderApp, signInAs } from './helpers/render-app';

beforeEach(() => signInAs(['MEMBER']));

describe('/account', () => {
  test('shows the page and an announced loading message while the account loads', async () => {
    let release!: () => void;
    const loaded = new Promise<void>((resolve) => (release = resolve));
    mockApi({ 'GET /api/account/accounts/me': async () => (await loaded, json(200, account())) });

    renderApp('/account');

    expect(await screen.findByRole('heading', { level: 1, name: 'Your account' })).toBeInTheDocument();
    expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
    release();
    expect(await screen.findByLabelText('First name')).toBeInTheDocument();
  });

  test('a failed load shows the error in plain words and can be retried', async () => {
    let fail = true;
    mockApi({ 'GET /api/account/accounts/me': () => (fail ? json(503, {}) : json(200, account())) });

    renderApp('/account');

    expect(await screen.findByRole('alert')).toHaveTextContent('The server had a problem. Try again in a moment.');
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('First name')).toBeInTheDocument();
  });

  test('a failed background refresh keeps the form and unsaved edits, with a notice', async () => {
    let fail = false;
    mockApi({ 'GET /api/account/accounts/me': () => (fail ? json(503, {}) : json(200, account())) });
    const router = renderApp('/account');
    await userEvent.type(await screen.findByLabelText('First name'), 'Ada');

    fail = true;
    await router.options.context.queryClient.refetchQueries({ queryKey: ['account', 'me'] });

    expect(await screen.findByText(/Showing the last loaded details/)).toBeInTheDocument();
    expect(screen.getByLabelText('First name')).toHaveValue('Ada');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  test('clearing a saved phone number removes it (sends null)', async () => {
    const fetchMock = mockApi({
      'GET /api/account/accounts/me': () => json(200, account({ phoneNumber: '+442079460958' })),
      'PATCH /api/account/accounts/me': (body) => json(200, account(body)),
    });

    renderApp('/account');

    await userEvent.clear(await screen.findByLabelText('Phone number'));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'PATCH /api/account/accounts/me')[0]?.body).toEqual({ firstName: '', lastName: '', phoneNumber: null });
  });

  test('status label, phone number with its format shown up front, and an announced "Saved"', async () => {
    const fetchMock = mockApi({
      'GET /api/account/accounts/me': () => json(200, account({ firstName: 'Ada' })),
      'PATCH /api/account/accounts/me': (body) => json(200, account(body)),
    });

    renderApp('/account');

    expect(await screen.findByText('Active')).toBeInTheDocument();
    const phone = screen.getByLabelText('Phone number');
    expect(phone).toHaveAccessibleDescription('International format, for example +44 20 7946 0958.');
    await userEvent.type(phone, ' +44 20 7946 0958 ');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Saved')).toHaveAttribute('role', 'status');
    expect(callsTo(fetchMock, 'PATCH /api/account/accounts/me')[0]?.body).toEqual({
      firstName: 'Ada',
      lastName: '',
      phoneNumber: '+44 20 7946 0958',
    });
  });
});
