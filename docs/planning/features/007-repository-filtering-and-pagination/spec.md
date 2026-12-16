# 007 — Repository filtering and pagination: spec

- **Status:** in progress
- **Owner:** platform · **Updated:** 2026-12-16
- **Plan:** [plan.md](plan.md)

## Problem

Service developers query stored data through one data-access API, but it only understood equality and a
few list matches, paged by skipping rows and counted every match on each request. Skipped pages get slower
the deeper you go and shift when rows are added, and full counts scan everything. At millions of rows lists
become slow and wrong, and the same query could mean different things on each supported database.

## Users and stories

- **As a** service developer **I want** one filter vocabulary that means the same on every storage backend
  **so that** switching databases never changes which rows a query returns.
- **As a** service developer **I want** cursor pages and capped counts **so that** a list costs the same on
  page 1 and page 1 000.
- **As an** operator **I want** list queries to be index-backed and time-limited **so that** one bad query
  cannot slow down or hang a database.

## Acceptance criteria

### AC1 — The same filter returns the same rows on every backend

- **Given** the same rows stored in the in-memory store and in each supported database
- **When** a developer filters with equality, inequality, list, range, prefix, substring and nested
  all-of / any-of conditions
- **Then** every backend returns the same rows in the same order

### AC2 — Filters whose meaning would differ between databases are rejected

- **Given** a filter that puts "no value" inside a list match or a range, or a single value where a list is
  expected
- **When** the query runs
- **Then** it fails with an error that names the problem
- **And** no backend returns rows for it

### AC3 — User text in prefix and substring filters matches literally

- **Given** a stored value that contains pattern characters (such as `.`, `*`, `%`, `_`)
- **When** user input with those characters is used as a prefix or substring filter
- **Then** only values containing that exact text are returned

### AC4 — Following cursors visits every row once, newest first

- **Given** more matching rows than fit on one page
- **When** a client follows the next-page cursor until there is no next page
- **Then** every row appears exactly once, newest first
- **And** the last page says there is no next page

### AC5 — A cursor the client was not given is refused

- **Given** a paged list
- **When** a client sends a cursor it was not given
- **Then** the request is refused and the client is told the cursor is not valid

### AC6 — Counts stop at a cap

- **Given** more matching rows than a given cap
- **When** a developer counts with that cap
- **Then** the result equals the cap

### AC7 — Oversized or unknown filters are refused before reaching the database

- **Given** a filter with more than 1 000 values in one list, nesting deeper than 8 levels, or an unknown
  operator
- **When** the query runs
- **Then** it fails with an error and the database is not queried

### AC8 — The account list stays fast at millions of rows

- **Given** millions of accounts stored in either supported database
- **When** an admin lists accounts by status, page after page
- **Then** every page comes back about as fast as the first

## Requirements

- **FR-1** Every backend must implement the same data-access API and pass the same shared behaviour suite.
- **FR-2** Text must compare and sort byte-wise (uppercase before lowercase) on every backend.
- **FR-3** "Not equal" and "not in" must also match rows where the field is missing.
- **FR-4** An empty any-of or list match must match nothing; an empty all-of must match everything.
- **FR-5** Missing values must sort first ascending and last descending.
- **FR-6** A limit of 0 or below must return nothing.
- **FR-7** A page must hold at most 100 rows; cursors must be opaque to clients.
- **FR-8** Paging must not depend on a total count.
- **FR-9** Every database query must be stopped after 10 seconds by default.
- **FR-10** Field names `and` and `or` are reserved.

## Success criteria

- Page N of a list costs the same as page 1 at millions of rows.
- The shared behaviour suite passes unchanged on the in-memory store and both databases.
- No list query in the services reads every stored row to answer one page.

## Out of scope

- Full-text search and fast substring search on large sets.
- Filters on array fields (element matching differs between databases).
- Read replicas for the relational database (added when a service needs them).

## Open questions

None.
