import type { ChangeEvent } from 'react';
import { useEffect, useState } from 'react';
import { Category, categoryService } from '../../services/categoryService';
import { SearchResult, searchService } from '../../services/searchService';
import './Search.css';

interface SearchFilters {
  type?: 'EVENT' | 'TASK' | 'NOTE';
  categoryId?: number;
  startDate?: string;
  endDate?: string;
  status?: string;
  priority?: number;
}

export function Search({ onSelect }: { onSelect?: (result: SearchResult) => void } = {}): JSX.Element {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<SearchFilters>({});
  const [results, setResults] = useState<SearchResult[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let current = true;
    void categoryService.getCategories().then(loaded => {
      if (current) setCategories(loaded);
    }).catch(error => console.error('Failed to load categories:', error));
    return () => { current = false; };
  }, []);

  useEffect(() => {
    let current = true;
    setResults([]);
    setSearchError('');
    setIsSearching(false);
    if (!query.trim()) return;

    const timeoutId = setTimeout(async () => {
      setIsSearching(true);
      try {
        let searchResults: SearchResult[];
        switch (filters.type) {
          case 'EVENT':
            searchResults = await searchService.searchEvents({ query, startDate: filters.startDate,
              endDate: filters.endDate, categoryId: filters.categoryId });
            break;
          case 'TASK':
            searchResults = await searchService.searchTasks({ query, dueDateStart: filters.startDate,
              dueDateEnd: filters.endDate, categoryId: filters.categoryId,
              status: filters.status, priority: filters.priority });
            break;
          case 'NOTE':
            searchResults = await searchService.searchNotes(query);
            break;
          default:
            searchResults = await searchService.searchAll(query);
        }
        if (current) setResults(searchResults);
      } catch (error) {
        if (current) {
          console.error('Search failed:', error);
          setSearchError('Could not search. Please try again.');
        }
      } finally {
        if (current) setIsSearching(false);
      }
    }, 300);
    return () => { current = false; clearTimeout(timeoutId); };
  }, [query, filters, retry]);

  const handleResultClick = (result: SearchResult) => {
    onSelect?.(result);
  };

  const handleFilterChange = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) => {
    setFilters((prev: SearchFilters) => ({
      ...prev,
      [key]: value
    }));
  };

  return (
    <div className="search-container">
      <div className="search-header">
        <input
          type="text"
          className="search-input"
          placeholder="Search events, tasks, and notes..."
          value={query}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)}
        />
      </div>

      <div className="search-filters">
        <div className="filter-group">
          <label htmlFor="search-type-select">
            Search type:
            <select
              id="search-type-select"
              value={filters.type || ''}            
              onChange={(e: ChangeEvent<HTMLSelectElement>) => 
                handleFilterChange('type', e.target.value as SearchFilters['type'] || undefined)}
            >
              <option value="">All Types</option>
              <option value="EVENT">Events</option>
              <option value="TASK">Tasks</option>
              <option value="NOTE">Notes</option>
            </select>
          </label>
        </div>

        {(filters.type === 'EVENT' || filters.type === 'TASK') && (
          <>
            <div className="filter-group">
              <label htmlFor="search-category-select">
                Category:
                <select
                  id="search-category-select"
                  value={filters.categoryId?.toString() || ''}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => 
                    handleFilterChange('categoryId', Number(e.target.value) || undefined)}
                >
                  <option value="">All Categories</option>
                  {categories.map((category: Category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>

              <label htmlFor="search-start-date">
                Start Date:
                <input
                  id="search-start-date"
                  type="date"
                  value={filters.startDate || ''}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => 
                    handleFilterChange('startDate', e.target.value)}
                  placeholder="Start Date"
                />
              </label>

              <label htmlFor="search-end-date">
                End Date:
                <input
                  id="search-end-date"
                  type="date"
                  value={filters.endDate || ''}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => 
                    handleFilterChange('endDate', e.target.value)}
                  placeholder="End Date"
                />
              </label>
            </div>
          </>
        )}

        {filters.type === 'TASK' && (
          <>
            <div className="filter-group">
              <label htmlFor="search-status-select">
                Status:
                <select
                  id="search-status-select"
                  value={filters.status || ''}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => 
                    handleFilterChange('status', e.target.value)}
                >
                  <option value="">All Statuses</option>
                  <option value="PENDING">Pending</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="COMPLETED">Completed</option>
                </select>
              </label>

              <label htmlFor="search-priority-select">
                Priority:
                <select
                  id="search-priority-select"
                  value={filters.priority?.toString() || ''}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => 
                    handleFilterChange('priority', Number(e.target.value) || undefined)}
                >
                  <option value="">All Priorities</option>
                  <option value="1">Highest</option>
                  <option value="2">High</option>
                  <option value="3">Medium</option>
                  <option value="4">Low</option>
                  <option value="5">Lowest</option>
                </select>
              </label>
            </div>
          </>
        )}
      </div>

      {searchError && <div role="alert">{searchError} <button onClick={() => setRetry(value => value + 1)}>Retry search</button></div>}
      {results.length >= 200 && <p role="status">Showing the first 200 matches. Refine your search or filters to find more specific results.</p>}
      <div className="search-results">
        {searchError ? null : isSearching ? (
          <div className="no-results">Searching...</div>
        ) : results.length === 0 ? (
          <div className="no-results">
            {query.trim() ? 'No results found' : 'Enter a search term to begin'}
          </div>
        ) : (
          results.map((result: SearchResult) => (
            <div
              key={`${result.itemType}-${result.id}`}
              className="search-result-item"
              role="button" tabIndex={0}
              onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); handleResultClick(result); } }}
              onClick={() => handleResultClick(result)}
            >
              <div className="result-header">
                <div className="result-title">{result.title}</div>
                <div className={`result-type-badge type-${result.itemType.toLowerCase()}`}>
                  {result.itemType}
                </div>
              </div>
              {result.description && (
                <div className="result-description">{result.description}</div>
              )}
              <div className="result-meta">
                {result.date && (
                  <div>
                    {result.itemType === 'EVENT' ? 'Start: ' : 
                     result.itemType === 'TASK' ? 'Due: ' : 'Created: '}
                    {new Date(result.date).toLocaleString()}
                  </div>
                )}
                {result.status && <div> • Status: {result.status}</div>}
                {result.priority && <div> • Priority: {result.priority}</div>}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
