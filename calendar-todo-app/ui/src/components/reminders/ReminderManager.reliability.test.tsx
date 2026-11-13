import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ReminderManager } from './ReminderManager';
import { Reminder, reminderService } from '../../services/reminderService';

jest.mock('../../services/reminderService');
const service = reminderService as jest.Mocked<typeof reminderService>;
const reminder: Reminder = { id: 1, item_type: 'TASK', item_id: 10, trigger_time: '2024-01-01T12:00:00Z', offset_description: '15 minutes before', is_dismissed: false };
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(yes => { resolve = yes; });
  return { promise, resolve };
}
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  service.getReminder.mockResolvedValue(reminder);
  service.getPendingReminders.mockResolvedValue([]);
  service.createReminder.mockResolvedValue(5);
  service.updateReminder.mockResolvedValue();
  service.dismissReminder.mockResolvedValue();
});
afterEach(() => { cleanup(); jest.useRealTimers(); });

it('does not apply a reminder loaded for a previously selected task', async () => {
  const first = deferred<Reminder | null>();
  service.getReminder.mockReturnValueOnce(first.promise).mockResolvedValueOnce({ ...reminder, id: 2, item_id: 20, offset_description: '30 minutes before' });
  const { rerender } = render(<ReminderManager itemType="TASK" itemId={10} />);
  await act(async () => { rerender(<ReminderManager itemType="TASK" itemId={20} />); });
  await act(async () => first.resolve(reminder));
  expect(screen.getByLabelText('Remind me:')).toHaveValue('30');
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save' })); });
  expect(service.updateReminder).toHaveBeenCalledWith(expect.objectContaining({ id: 2, item_id: 20 }));
});

it('prevents duplicate writes and does not close a new item after an older save finishes', async () => {
  const saving = deferred<void>();
  service.updateReminder.mockReturnValueOnce(saving.promise).mockResolvedValue();
  const onClose = jest.fn();
  let view!: ReturnType<typeof render>;
  await act(async () => { view = render(<ReminderManager itemType="TASK" itemId={10} scheduledTime="2026-01-01T12:00:00Z" onClose={onClose} />); });
  const form = screen.getByRole('button', { name: 'Save' }).closest('form')!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(service.updateReminder).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await act(async () => { view.rerender(<ReminderManager itemType="TASK" itemId={10} scheduledTime="2026-01-02T12:00:00Z" onClose={onClose} />); });
  fireEvent.submit(form);
  expect(service.updateReminder).toHaveBeenCalledTimes(1);
  await act(async () => saving.resolve());
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  await act(async () => { fireEvent.submit(form); });
  expect(service.updateReminder).toHaveBeenCalledTimes(2);
});

it('keeps delete locked across editor changes and unlocks after a stale delete finishes', async () => {
  const deleting = deferred<void>();
  service.deleteReminder.mockReturnValueOnce(deleting.promise).mockResolvedValue();
  let view!: ReturnType<typeof render>;
  await act(async () => { view = render(<ReminderManager itemType="TASK" itemId={10} scheduledTime="2026-01-01T12:00:00Z" />); });
  const removeButton = screen.getByRole('button', { name: 'Delete Reminder' });
  fireEvent.click(removeButton);
  expect(service.deleteReminder).toHaveBeenCalledTimes(1);
  await act(async () => { view.rerender(<ReminderManager itemType="TASK" itemId={10} scheduledTime="2026-01-02T12:00:00Z" />); });
  fireEvent.click(screen.getByRole('button', { name: 'Delete Reminder' }));
  expect(service.deleteReminder).toHaveBeenCalledTimes(1);
  await act(async () => deleting.resolve());
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Delete Reminder' })); });
  expect(service.deleteReminder).toHaveBeenCalledTimes(2);
});

it('does not resurrect concurrently dismissed reminders from an older poll', async () => {
  const reminders = [reminder, { ...reminder, id: 2 }];
  const poll = deferred<Reminder[]>();
  service.getPendingReminders.mockResolvedValueOnce(reminders).mockReturnValue(poll.promise);
  const first = deferred<void>();
  const second = deferred<void>();
  service.dismissReminder.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  await act(async () => { render(<ReminderManager />); });
  await act(async () => { jest.advanceTimersByTime(60000); });
  const buttons = screen.getAllByRole('button', { name: 'Dismiss' });
  fireEvent.click(buttons[0]);
  fireEvent.click(buttons[1]);
  await act(async () => second.resolve());
  await act(async () => first.resolve());
  expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument();
  await act(async () => poll.resolve(reminders));
  expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument();
});

it('does not overlap slow polls', async () => {
  const pending = deferred<Reminder[]>();
  service.getPendingReminders.mockReturnValue(pending.promise);
  render(<ReminderManager />);
  await act(async () => { jest.advanceTimersByTime(180000); });
  expect(service.getPendingReminders).toHaveBeenCalledTimes(1);
  await act(async () => pending.resolve([]));
  await act(async () => { jest.advanceTimersByTime(60000); });
  expect(service.getPendingReminders).toHaveBeenCalledTimes(2);
});

it('creates only one default reminder under StrictMode', async () => {
  service.getReminder.mockResolvedValue(null);
  await act(async () => { render(<StrictMode><ReminderManager itemType="TASK" itemId={10} defaultReminder /></StrictMode>); });
  expect(service.createReminder).toHaveBeenCalledTimes(1);
});

it('does not create a default reminder when loading finishes after unmount', async () => {
  const pending = deferred<Reminder | null>();
  service.getReminder.mockReturnValue(pending.promise);
  const { unmount } = render(<ReminderManager itemType="TASK" itemId={10} defaultReminder />);
  unmount();
  await act(async () => pending.resolve(null));
  expect(service.createReminder).not.toHaveBeenCalled();
});

it('shows a rescheduled reminder with the same ID after dismissal', async () => {
  service.getPendingReminders.mockResolvedValue([reminder]);
  await act(async () => { render(<ReminderManager />); });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Dismiss' })); });
  expect(service.dismissReminder).toHaveBeenCalledWith(1, reminder.trigger_time);
  service.getPendingReminders.mockResolvedValue([{ ...reminder, trigger_time: '2024-01-02T12:00:00Z' }]);
  await act(async () => { jest.advanceTimersByTime(60000); });
  expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
});

it('schedules before the item time and supports explicit dates without a second poller', async () => {
  service.getReminder.mockResolvedValue(null);
  await act(async () => { render(<ReminderManager itemType="TASK" itemId={10} scheduledTime="2026-01-01T12:00:00Z" showNotifications={false} />); });
  fireEvent.change(screen.getByLabelText('Remind me:'), { target: { value: '30' } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save' })); });
  expect(service.createReminder).toHaveBeenCalledWith(expect.objectContaining({ trigger_time: '2026-01-01T11:30:00.000Z', is_dismissed: false }));
  expect(service.getPendingReminders).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Reminder time'), { target: { value: '2026-01-02T14:00' } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save' })); });
  expect(service.updateReminder).toHaveBeenCalledWith(expect.objectContaining({ trigger_time: new Date('2026-01-02T14:00').toISOString() }));
});
