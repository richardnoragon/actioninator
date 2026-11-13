import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ContentTransfer from './ContentTransfer';
beforeEach(() => {
  global.resetMocks();
  URL.createObjectURL = jest.fn(() => 'blob:export'); URL.revokeObjectURL = jest.fn();
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());
it('downloads content once and releases the object URL', async () => {
  let resolve!: (value: string) => void;
  global.mockTauriInvoke.mockImplementationOnce(() => new Promise(yes => { resolve = yes; }));
  render(<ContentTransfer />);
  fireEvent.click(screen.getByText('Export content')); fireEvent.click(screen.getByText('Export content'));
  expect(global.mockTauriInvoke).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Export content')).toBeDisabled();
  await act(async () => resolve('{"version":1}'));
  expect(screen.getByRole('status')).toHaveTextContent('exported');
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:export');
});
it('imports a selected file and displays counts without overwriting existing data', async () => {
  global.setMockResponse('import_content', { notes_added: 2, categories_added: 1 });
  render(<ContentTransfer />);
  const input = screen.getByLabelText('Import content');
  fireEvent.change(input, { target: { files: [] } });
  fireEvent.change(input, { target: { files: [new File(['{"version":1}'], 'content.json')] } });
  expect(await screen.findByRole('status')).toHaveTextContent('Imported 2 notes and 1 categories');
  expect(global.mockTauriInvoke).toHaveBeenCalledWith('import_content', { jsonData: '{"version":1}' });
});
it('rejects oversized files and allows a retry after command failure', async () => {
  render(<ContentTransfer />);
  const file = new File(['x'], 'large.json'); Object.defineProperty(file, 'size', { value: 20_000_001 });
  fireEvent.change(screen.getByLabelText('Import content'), { target: { files: [file] } });
  expect(await screen.findByRole('alert')).toHaveTextContent('20 MB'); expect(global.mockTauriInvoke).not.toHaveBeenCalled();
  global.setMockError('export_content', 'locked'); fireEvent.click(screen.getByText('Export content'));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('locked'));
  global.setMockResponse('export_content', '{}'); fireEvent.click(screen.getByText('Export content'));
  await screen.findByRole('status'); expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
