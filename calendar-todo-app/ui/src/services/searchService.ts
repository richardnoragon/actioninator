import { invoke } from '@tauri-apps/api/tauri';

export interface SearchResult {
  id: number;
  title: string;
  description?: string;
  itemType: 'EVENT' | 'TASK' | 'NOTE';
  date?: string;
  categoryId?: number;
  priority?: number;
  status?: string;
}


function optionalString(value: unknown): string | undefined {
  if (value == null) return undefined;
  if (typeof value !== 'string') throw new Error('Invalid search response');
  return value;
}

function optionalNumber(value: unknown): number | undefined {
  if (value == null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Invalid search response');
  return value;
}

function normalizeResults(results: unknown): SearchResult[] {
  if (!Array.isArray(results)) throw new Error('Invalid search response');
  return results.map((value: unknown): SearchResult => {
    if (!value || typeof value !== 'object') throw new Error('Invalid search response');
    const { item_type, category_id, ...result } = value as Record<string, unknown>;
    const itemType = item_type ?? result.itemType;
    if (typeof result.id !== 'number' || !Number.isInteger(result.id) || typeof result.title !== 'string' ||
        (itemType !== 'EVENT' && itemType !== 'TASK' && itemType !== 'NOTE')) {
      throw new Error('Invalid search response');
    }
    return {
      ...result, id: result.id, title: result.title, itemType,
      categoryId: optionalNumber(category_id ?? result.categoryId),
      description: optionalString(result.description), date: optionalString(result.date),
      priority: optionalNumber(result.priority), status: optionalString(result.status),
    };
  });
}

export const searchService = {
  async searchAll(query: string): Promise<SearchResult[]> {
    const results = await invoke<unknown>('search_all', { query });
    return normalizeResults(results);
  },

  async searchEvents(params: {
    query: string;
    startDate?: string;
    endDate?: string;
    categoryId?: number;
  }): Promise<SearchResult[]> {
    const results = await invoke<unknown>('search_events', {
      query: params.query,
      startDate: params.startDate,
      endDate: params.endDate,
      categoryId: params.categoryId,
    });
    return normalizeResults(results);
  },

  async searchTasks(params: {
    query: string;
    dueDateStart?: string;
    dueDateEnd?: string;
    categoryId?: number;
    status?: string;
    priority?: number;
  }): Promise<SearchResult[]> {
    const results = await invoke<unknown>('search_tasks', {
      query: params.query,
      dueDateStart: params.dueDateStart,
      dueDateEnd: params.dueDateEnd,
      categoryId: params.categoryId,
      status: params.status,
      priority: params.priority,
    });
    return normalizeResults(results);
  },

  async searchNotes(query: string): Promise<SearchResult[]> {
    const results = await invoke<unknown>('search_notes', { query });
    return normalizeResults(results);
  },
};
