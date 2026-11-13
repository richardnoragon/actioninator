import { act, fireEvent, render, screen } from '@testing-library/react';
import { Search } from './Search';
import { searchService, SearchResult } from '../../services/searchService';

jest.mock('../../services/searchService');
const searchAll = searchService.searchAll as jest.MockedFunction<typeof searchService.searchAll>;
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
async function query(value: string) {
  fireEvent.change(screen.getByPlaceholderText(/Search events/), { target: { value } });
  await act(async () => { jest.advanceTimersByTime(300); });
}
beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); });
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

it('keeps the newest results when an earlier request finishes later', async () => {
  const old = deferred<SearchResult[]>();
  searchAll.mockReturnValueOnce(old.promise).mockResolvedValueOnce([{ id: 2, title: 'Newest result', itemType: 'TASK' }]);
  render(<Search />);
  await query('old');
  await query('new');
  expect(screen.getByText('Newest result')).toBeInTheDocument();
  await act(async () => old.resolve([{ id: 1, title: 'Old result', itemType: 'TASK' }]));
  expect(screen.queryByText('Old result')).not.toBeInTheDocument();
  expect(screen.getByText('Newest result')).toBeInTheDocument();
});

it('clears results immediately and ignores in-flight replies when the query is cleared', async () => {
  const pending = deferred<SearchResult[]>();
  searchAll.mockReturnValue(pending.promise);
  render(<Search />);
  await query('test');
  await query('');
  await act(async () => pending.resolve([{ id: 1, title: 'Stale', itemType: 'NOTE' }]));
  expect(screen.getByText('Enter a search term to begin')).toBeInTheDocument();
  expect(screen.queryByText('Stale')).not.toBeInTheDocument();
});

it('shows failures and supports retry without changing the query', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  searchAll.mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce([{ id: 3, title: 'Recovered', itemType: 'EVENT' }]);
  render(<Search />);
  await query('meeting');
  expect(screen.getByRole('alert')).toHaveTextContent('Could not search');
  expect(screen.queryByText('No results found')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry search' }));
  await act(async () => { jest.advanceTimersByTime(300); });
  expect(screen.getByText('Recovered')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('ignores an obsolete failure while a new request is loading', async () => {
  const old = deferred<SearchResult[]>();
  const newest = deferred<SearchResult[]>();
  searchAll.mockReturnValueOnce(old.promise).mockReturnValueOnce(newest.promise);
  render(<Search />);
  await query('old');
  await query('new');
  await act(async () => old.reject(new Error('obsolete error')));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByText('Searching...')).toBeInTheDocument();
  await act(async () => newest.resolve([]));
});

it('explains the result limit for broad searches', async () => {
  searchAll.mockResolvedValue(Array.from({ length: 200 }, (_, id) => ({ id, title: `Match ${id}`, itemType: 'TASK' })));
  render(<Search />);
  await query('match');
  expect(screen.getByRole('status')).toHaveTextContent('first 200 matches');
  await query('');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

it('opens the selected result with the keyboard', async () => {
  const result: SearchResult = { id: 7, title: 'Open me', itemType: 'NOTE' };
  searchAll.mockResolvedValue([result]); const onSelect = jest.fn();
  render(<Search onSelect={onSelect} />); await query('Open');
  fireEvent.keyDown(screen.getByRole('button', { name: /Open me/ }), { key: 'Enter' });
  expect(onSelect).toHaveBeenCalledWith(result);
});
