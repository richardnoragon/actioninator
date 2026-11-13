import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NotesList } from './NotesList';
import { noteService } from '../../services/noteService';

jest.mock('../../services/noteService');
jest.mock('react-markdown', () => ({ __esModule: true, default: ({ children }: any) => <div>{children}</div> }));
const service = jest.mocked(noteService);
const note = { id: 7, title: 'Saved note', content: 'Draft content' };
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
beforeEach(() => {
  jest.resetAllMocks();
  service.getNotes.mockResolvedValue([]);
  service.getNotesForEntity.mockResolvedValue([]);
  service.createNote.mockResolvedValue(7);
  service.updateNote.mockResolvedValue(undefined);
  service.linkNoteToEntity.mockResolvedValue(undefined);
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());
async function createDraft() {
  fireEvent.click(screen.getByRole('button', { name: 'Create Note' }));
  fireEvent.change(screen.getByPlaceholderText('Note title'), { target: { value: note.title } });
  fireEvent.change(screen.getByPlaceholderText('Write your note in Markdown...'), { target: { value: note.content } });
  fireEvent.click(screen.getByRole('button', { name: 'Create' }));
}
it('retains failed drafts and reuses a created ID when linking is retried', async () => {
  service.linkNoteToEntity.mockRejectedValueOnce(new Error('link failed'));
  render(<NotesList entityType="task" entityId={1} />);
  await createDraft();
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not save');
  expect(screen.getByPlaceholderText('Note title')).toHaveValue(note.title);
  fireEvent.change(screen.getByPlaceholderText('Note title'), { target: { value: 'Revised' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create' }));
  await waitFor(() => expect(screen.queryByPlaceholderText('Note title')).not.toBeInTheDocument());
  expect(service.createNote).toHaveBeenCalledTimes(1);
  expect(service.updateNote).toHaveBeenCalledWith({ ...note, title: 'Revised' });
  expect(service.linkNoteToEntity).toHaveBeenCalledTimes(2);
});
it('keeps a successful creation visible when the refresh fails', async () => {
  service.getNotes.mockResolvedValueOnce([]).mockRejectedValue(new Error('read failed'));
  render(<NotesList />);
  await act(async () => {});
  await createDraft();
  expect(await screen.findByText(note.title)).toBeInTheDocument();
  expect(screen.queryByPlaceholderText('Note title')).not.toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('Saved changes are retained');
  service.getNotes.mockResolvedValue([note]);
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  expect(service.createNote).toHaveBeenCalledTimes(1);
});
it('ignores an old entity response and closes its draft when the entity changes', async () => {
  const old = deferred<typeof note[]>();
  service.getNotesForEntity.mockReturnValueOnce(old.promise).mockResolvedValue([{ ...note, title: 'Current' }]);
  const view = render(<NotesList entityType="task" entityId={1} />);
  fireEvent.click(screen.getByRole('button', { name: 'Create Note' }));
  view.rerender(<NotesList entityType="task" entityId={2} />);
  expect(await screen.findByText('Current')).toBeInTheDocument();
  await act(async () => old.resolve([note]));
  expect(screen.queryByText(note.title)).not.toBeInTheDocument();
  expect(screen.queryByPlaceholderText('Note title')).not.toBeInTheDocument();
});

it('prevents duplicate deletes and retains the removal when refresh fails', async () => {
  const deletion = deferred<void>();
  service.getNotes.mockResolvedValueOnce([note]).mockRejectedValue(new Error('read failed'));
  service.deleteNote.mockReturnValue(deletion.promise);
  jest.spyOn(window, 'confirm').mockReturnValue(true);
  render(<NotesList />);
  const button = await screen.findByRole('button', { name: 'Delete' });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(service.deleteNote).toHaveBeenCalledTimes(1);
  await act(async () => deletion.resolve());
  expect(screen.queryByText(note.title)).not.toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('Saved changes are retained');
});
