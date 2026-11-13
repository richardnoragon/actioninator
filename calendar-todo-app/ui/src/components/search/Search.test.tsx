import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SearchResult, searchService } from '../../services/searchService';
import { Search } from './Search';

jest.mock('../../services/searchService');

describe('Search Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders search input', () => {
    render(<Search />);
    expect(screen.getByPlaceholderText(/search events, tasks, and notes/i)).toBeInTheDocument();
  });

  test('shows loading state while searching', async () => {
    let resolveSearch!: (results: SearchResult[]) => void;
    const mockSearchAll = jest.spyOn(searchService, 'searchAll').mockImplementation(() => new Promise(resolve => { resolveSearch = resolve; }));
    render(<Search />);
    
    const searchInput = screen.getByPlaceholderText(/search events, tasks, and notes/i);
    fireEvent.change(searchInput, { target: { value: 'test' } });
    
    expect(await screen.findByText('Searching...')).toBeInTheDocument();
    await waitFor(() => {
      expect(mockSearchAll).toHaveBeenCalledWith('test');
    });
    await act(async () => resolveSearch([]));
    expect(screen.queryByText('Searching...')).not.toBeInTheDocument();
  });

  test('displays search results', async () => {
    const mockResults: SearchResult[] = [
      { id: 1, title: 'Test Event', itemType: 'EVENT', description: 'Test Description' }
    ];
    jest.spyOn(searchService, 'searchAll').mockResolvedValue(mockResults);
    
    render(<Search />);
    const searchInput = screen.getByPlaceholderText(/search events, tasks, and notes/i);
    fireEvent.change(searchInput, { target: { value: 'test' } });
    
    expect(await screen.findByText('Test Event')).toBeInTheDocument();
    expect(screen.getByText('Test Description')).toBeInTheDocument();
  });
});
