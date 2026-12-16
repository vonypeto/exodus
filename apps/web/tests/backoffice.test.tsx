import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Account, AccountSummary, AuditEntry } from '@/lib/types';
import { account, callsTo, json, mockApi, page, renderApp, signInAs } from './helpers/render-app';

const ada = account();
const pat = account({ id: 'p1', username: 'pat', email: 'pat@example.com', status: 'PENDING' });

/**
 * The accounts API over a fixed list (a lagging projection: creates never show up in it).
 * `holdPatches` delays profile updates until `release`.
 */
function accountsApi(rows: Account[] = [ada, pat]) {
  let release: (() => void) | undefined;
  let hold = false;
  const fetchMock = mockApi({
    'GET /api/account/accounts': (_, url) => json(200, page(rows.filter((row) => row.email.includes(url.searchParams.get('email') ?? '')))),
    'PATCH /api/account/accounts/a1': async (body) => {
      if (hold) await new Promise<void>((resolve) => (release = resolve));
      return json(200, { ...ada, ...body });
    },
    'PATCH /api/account/accounts/a1/status': (body) => json(200, { ...ada, status: body.status }),
    'DELETE /api/account/accounts/a1': () => json(200, { ...ada, status: 'DELETED' }),
    'POST /api/account/accounts': (body) => json(201, account({ id: 'n1', email: body.email, username: body.username, roles: body.roles })),
  });
  return { fetchMock, holdPatches: () => (hold = true), release: () => release?.() };
}

const openAccounts = async () => {
  renderApp('/backoffice/accounts', ['admin-accounts']);
  await screen.findByText('ada@example.com');
};

beforeEach(() => signInAs(['ADMIN']));

describe('/backoffice/accounts', () => {
  test('PENDING in the filter and rows, readable status labels, row controls named after the account', async () => {
    const { fetchMock } = accountsApi();
    await openAccounts();

    const filter = screen.getByLabelText('Filter by status');
    expect(within(filter).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'All statuses',
      'Active',
      'Pending',
      'Suspended',
      'Inactive',
      'Deleted',
    ]);
    expect(screen.getByRole('combobox', { name: 'Status for pat' })).toHaveDisplayValue('Pending');
    expect(screen.getByRole('combobox', { name: 'Status for ada' })).toHaveDisplayValue('Active');
    expect(screen.getByRole('button', { name: 'Edit ada' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete pat' })).toBeInTheDocument();

    await userEvent.selectOptions(filter, 'Pending');
    await waitFor(() => expect(callsTo(fetchMock, 'GET /api/account/accounts').at(-1)?.url.searchParams.get('status')).toBe('PENDING'));
  });

  test('searches by email from 3 characters; fewer shows a hint and sends no search', async () => {
    const { fetchMock } = accountsApi();
    await openAccounts();
    const search = screen.getByRole('searchbox', { name: 'Search by email' });
    const emails = () => callsTo(fetchMock, 'GET /api/account/accounts').map((call) => call.url.searchParams.get('email'));

    await userEvent.type(search, 'ad');
    expect(search).toHaveAccessibleDescription('Type at least 3 characters');
    await new Promise((resolve) => setTimeout(resolve, 400)); // past the 300 ms debounce
    expect(emails().every((email) => email === null)).toBe(true);

    await userEvent.type(search, 'a@');
    await waitFor(() => expect(emails().at(-1)).toBe('ada@'));
  });

  test('searching while a row is in edit closes the edit: focus never jumps out of the search box', async () => {
    accountsApi();
    await openAccounts();

    await userEvent.click(screen.getByRole('button', { name: 'Edit ada' }));
    const search = screen.getByRole('searchbox', { name: 'Search by email' });
    await userEvent.type(search, 'pat@');
    await waitFor(() => expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument());
    await userEvent.clear(search);

    expect(await screen.findByText('ada@example.com')).toBeInTheDocument();
    expect(screen.queryByLabelText('First name')).not.toBeInTheDocument();
    expect(search).toHaveFocus();
  });

  test('a new account shows in the list at once, although the list lags behind', async () => {
    accountsApi();
    await openAccounts();

    await userEvent.type(screen.getByLabelText('Email'), 'grace@example.com');
    await userEvent.type(screen.getByLabelText('Username'), 'grace');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse battery');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('grace@example.com')).toBeInTheDocument();
  });

  test('delete: announced, and focus moves to the list heading', async () => {
    accountsApi();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await openAccounts();

    await userEvent.click(screen.getByRole('button', { name: 'Delete ada' }));

    expect(await screen.findByText('Deleted ada.')).toHaveAttribute('role', 'status');
    expect(screen.getByRole('heading', { name: 'All accounts' })).toHaveFocus();
    expect(screen.getByRole('combobox', { name: 'Status for ada' })).toHaveDisplayValue('Deleted');
  });

  test('a save that finishes after another row was opened leaves that row open; Cancel waits for the save', async () => {
    const { holdPatches, release } = accountsApi();
    await openAccounts();

    await userEvent.click(screen.getByRole('button', { name: 'Edit ada' }));
    holdPatches();
    await userEvent.type(screen.getByLabelText('First name'), 'Ada{Enter}');
    expect(await screen.findByRole('button', { name: 'Cancel' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Edit pat' }));
    const patFirstName = screen.getByLabelText('First name');
    release();

    await waitFor(() => expect(screen.getByText('Ada')).toBeInTheDocument());
    expect(screen.getByLabelText('First name')).toBe(patFirstName);
    expect(patFirstName).toHaveFocus();
  });

  test('a status change asks first and sends the reason only when given', async () => {
    const { fetchMock } = accountsApi();
    await openAccounts();
    const status = () => screen.getByRole('combobox', { name: 'Status for ada' });

    await userEvent.selectOptions(status(), 'Suspended');
    expect(callsTo(fetchMock, 'PATCH /api/account/accounts/a1/status')).toHaveLength(0);
    expect(screen.getByText('Change ada from Active to Suspended? They can no longer sign in.')).toBeInTheDocument();
    expect(screen.getByLabelText('Reason (optional)')).toHaveFocus();
    await userEvent.type(screen.getByLabelText('Reason (optional)'), 'spam{Enter}');

    await waitFor(() => expect(status()).toHaveDisplayValue('Suspended'));
    expect(status()).toHaveFocus();

    await userEvent.selectOptions(status(), 'Inactive');
    await userEvent.click(screen.getByRole('button', { name: 'Change status' }));
    await waitFor(() => expect(status()).toHaveDisplayValue('Inactive'));
    expect(callsTo(fetchMock, 'PATCH /api/account/accounts/a1/status').map((call) => call.body)).toEqual([
      { status: 'SUSPENDED', reason: 'spam' },
      { status: 'INACTIVE' },
    ]);
  });

  test('cancelling a status change (button or Escape) leaves the status unchanged', async () => {
    const { fetchMock } = accountsApi();
    await openAccounts();
    const status = () => screen.getByRole('combobox', { name: 'Status for ada' });

    await userEvent.selectOptions(status(), 'Inactive');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(status()).toHaveDisplayValue('Active');
    expect(status()).toHaveFocus();

    await userEvent.selectOptions(status(), 'Suspended');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByLabelText('Reason (optional)')).not.toBeInTheDocument();
    expect(status()).toHaveDisplayValue('Active');
    expect(callsTo(fetchMock, 'PATCH /api/account/accounts/a1/status')).toHaveLength(0);
  });

  test('edit row: Escape cancels, Enter saves with a pending label; focus is kept and limits apply', async () => {
    const { fetchMock, holdPatches, release } = accountsApi();
    await openAccounts();

    await userEvent.click(screen.getByRole('button', { name: 'Edit ada' }));
    await userEvent.type(screen.getByLabelText('First name'), 'Zed{Escape}');
    expect(screen.queryByLabelText('First name')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit ada' })).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Edit ada' }));
    const firstName = screen.getByLabelText('First name');
    expect(firstName).toHaveFocus();
    expect(firstName).toHaveAttribute('maxLength', '100');
    expect(screen.getByLabelText('Last name')).toHaveAttribute('maxLength', '100');
    expect(screen.getByLabelText('Phone number')).toHaveValue('');
    holdPatches();
    await userEvent.type(firstName, 'Ada');
    // Enter that confirms an IME composition does not save.
    fireEvent.keyDown(firstName, { key: 'Enter', isComposing: true });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(callsTo(fetchMock, 'PATCH /api/account/accounts/a1')).toHaveLength(0);
    await userEvent.type(firstName, '{Enter}');

    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
    release();
    await waitFor(() => expect(screen.queryByLabelText('First name')).not.toBeInTheDocument());
    // An empty phone number is left out: the API rejects an empty one.
    expect(callsTo(fetchMock, 'PATCH /api/account/accounts/a1').map((call) => call.body)).toEqual([{ firstName: 'Ada', lastName: '' }]);
    expect(screen.getByRole('button', { name: 'Edit ada' })).toHaveFocus();
  });

  test('a failed first load shows the error (no empty message) and can be retried', async () => {
    let fail = true;
    mockApi({ 'GET /api/account/accounts': () => (fail ? json(503, {}) : json(200, page([ada]))) });
    renderApp('/backoffice/accounts', ['admin-accounts']);

    expect(await screen.findByRole('alert')).toHaveTextContent('The server had a problem. Try again in a moment.');
    expect(screen.queryByText('No accounts.')).not.toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('ada@example.com')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('a stale row error clears when a new action starts; an account deleted elsewhere (410) refetches the list', async () => {
    let deletedElsewhere = false;
    mockApi({
      'GET /api/account/accounts': () => json(200, page([deletedElsewhere ? { ...ada, status: 'DELETED' } : ada, pat])),
      'PATCH /api/account/accounts/a1/status': () => json(503, {}),
      'PATCH /api/account/accounts/a1': () => {
        deletedElsewhere = true;
        return json(410, { error: { code: 'ACCOUNT_DELETED', message: 'account is deleted' } });
      },
    });
    await openAccounts();

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status for ada' }), 'Suspended');
    await userEvent.click(screen.getByRole('button', { name: 'Change status' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The server had a problem.');

    await userEvent.click(screen.getByRole('button', { name: 'Edit ada' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('First name'), 'Ada{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('This account has been deleted.');
    // The row closes and the refetched list shows the account as deleted.
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Status for ada' })).toHaveDisplayValue('Deleted'));
    expect(screen.queryByLabelText('First name')).not.toBeInTheDocument();
  });

  test('a create error shows by the form, not in the accounts table', async () => {
    mockApi({
      'GET /api/account/accounts': () => json(200, page([ada])),
      'POST /api/account/accounts': () => json(409, { error: { code: 'IDENTITY_TAKEN', message: 'email or username already registered' } }),
    });
    await openAccounts();

    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Username'), 'ada');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse battery');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('That email or username is already registered.');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(alert.closest('form')).not.toBeNull();
  });
});

const summary: AccountSummary = { total: 4, byStatus: { ACTIVE: 2, PENDING: 1, DELETED: 1 }, registrationsByDay: [] };
const audit: AuditEntry[] = [
  // As the real API returns it (MongoDB drops the empty object): a deletion has no `changes`.
  { id: 'e1', actor: 'admin-1', action: 'account.deleted', target: 'a1', at: '2026-12-16T02:40:00.000Z' },
  {
    id: 'e2',
    actor: 'admin-1',
    action: 'account.status-changed',
    target: 'a2',
    changes: { status: 'SUSPENDED', reason: 'spam' },
    at: '2026-12-16T02:41:00.000Z',
  },
  { id: 'e3', actor: null, action: 'account.updated', target: 'a3', changes: { firstName: 'Ada', phoneNumber: '+442079460958' }, at: '2026-12-16T02:42:00.000Z' },
];

describe('/backoffice/reports', () => {
  test('announced loading, then empty messages for registrations and the audit log', async () => {
    let release!: () => void;
    const loaded = new Promise<void>((resolve) => (release = resolve));
    mockApi({
      'GET /api/report/reports/accounts/summary': async () => (await loaded, json(200, summary)),
      'GET /api/report/reports/audit': async () => (await loaded, json(200, page([]))),
    });

    renderApp('/backoffice/reports', ['admin-reports']);

    expect(await screen.findByRole('heading', { level: 1, name: 'Reports' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole('status').filter((status) => status.textContent === 'Loading…')).toHaveLength(2));
    release();
    expect(await screen.findByText('No registrations in this period.')).toBeInTheDocument();
    expect(await screen.findByText('No changes yet.')).toBeInTheDocument();
  });

  test('a Pending card, audit actions and changes in words that wrap, no internal terms', async () => {
    mockApi({
      'GET /api/report/reports/accounts/summary': () => json(200, summary),
      'GET /api/report/reports/audit': () => json(200, page(audit)),
    });

    renderApp('/backoffice/reports', ['admin-reports']);

    const pending = await screen.findByText('Pending');
    expect(await within(pending.parentElement!).findByText('1')).toBeInTheDocument();
    const deletedRow = (await screen.findByText('Deleted', { selector: 'td span' })).closest('tr')!;
    expect(within(deletedRow).getByText('—')).toBeInTheDocument();
    const statusChange = screen.getByText('Status: Suspended · Reason: spam');
    expect(statusChange).toHaveClass('wrap-anywhere');
    expect(screen.getByText('First name: Ada · Phone number: +442079460958')).toBeInTheDocument();
    expect(screen.queryByText(/account\.deleted|\{"/)).not.toBeInTheDocument();
    expect(screen.queryByText(/MongoDB|PostgreSQL|AuditLogged/)).not.toBeInTheDocument();
  });
});
