import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Calendar from './Calendar';
import CalendarWorkspace from './CalendarWorkspace';
import { CalendarProvider } from './CalendarContext';
import { eventService } from '../../services/eventService';
jest.mock('../../services/eventService');
const mockGoto = jest.fn();
const mockView = jest.fn();
jest.mock('@fullcalendar/react', () => {
  const React = require('react');
  return { __esModule: true, default: React.forwardRef((props: any, ref: any) => {
    React.useImperativeHandle(ref, () => ({ getApi: () => ({ gotoDate: mockGoto, changeView: mockView }) }));
    return <div>
      <button onClick={() => props.select({ start: new Date('2026-01-01'), end: new Date('2026-01-02'), allDay: true })}>Select date</button>
      <button onClick={() => props.datesSet({ start: new Date('2025-02-01T00:00:00Z'), end: new Date('2025-03-01T00:00:00Z') })}>Previous range</button>
      <button onClick={() => props.datesSet({ start: new Date('2025-03-01T00:00:00Z'), end: new Date('2025-04-01T00:00:00Z') })}>Following range</button>
      {props.events.map((event: any) => <div key={event.id}>{event.title}</div>)}
    </div>;
  }) };
});
const service = jest.mocked(eventService);
beforeEach(() => {
  jest.resetAllMocks();
  service.getEventsInRange.mockResolvedValue([]);
  service.createEvent.mockResolvedValue(1);
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());
const event = (title: string) => ({ id: 1, title, start_time: '2026-01-01', end_time: '2026-01-02' });
it('connects controls to the calendar API and advances Agenda by a week', async () => {
  render(<CalendarProvider><CalendarWorkspace /></CalendarProvider>);
  await waitFor(() => expect(mockGoto).toHaveBeenCalled());
  const initial = mockGoto.mock.calls.at(-1)![0] as Date;
  fireEvent.click(screen.getByText('Agenda'));
  expect(mockView).toHaveBeenLastCalledWith('listWeek');
  fireEvent.click(screen.getByText('Next'));
  const next = new Date(initial); next.setDate(next.getDate() + 7);
  expect(mockGoto).toHaveBeenLastCalledWith(next);
  fireEvent.click(screen.getByText('Previous'));
  expect(mockGoto).toHaveBeenLastCalledWith(initial);
});
it('loads the displayed range and avoids reloading an unchanged range', async () => {
  render(<Calendar />);
  await act(async () => {});
  fireEvent.click(screen.getByText('Previous range'));
  await waitFor(() => expect(service.getEventsInRange).toHaveBeenLastCalledWith('2025-02-01T00:00:00.000Z', '2025-03-01T00:00:00.000Z'));
  const count = service.getEventsInRange.mock.calls.length;
  fireEvent.click(screen.getByText('Previous range'));
  expect(service.getEventsInRange).toHaveBeenCalledTimes(count);
});
it('keeps a failed draft and retains the acknowledged save when refresh fails', async () => {
  service.createEvent.mockRejectedValueOnce(new Error('write failed'));
  render(<Calendar />);
  fireEvent.click(screen.getByText('Select date'));
  fireEvent.change(screen.getByLabelText('Title *'), { target: { value: 'Draft event' } });
  fireEvent.submit(screen.getByLabelText('Title *').closest('form')!);
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the event');
  expect(screen.getByLabelText('Title *')).toHaveValue('Draft event');
  service.getEventsInRange.mockRejectedValue(new Error('read failed'));
  fireEvent.submit(screen.getByLabelText('Title *').closest('form')!);
  await waitFor(() => expect(screen.queryByLabelText('Title *')).not.toBeInTheDocument());
  expect(screen.getByText('Draft event')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('Saved changes are retained');
  service.getEventsInRange.mockResolvedValue([event('Draft event')]);
  fireEvent.click(screen.getByText('Retry loading events'));
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
});
it('ignores older responses after navigating to another date range', async () => {
  let resolve!: (events: any[]) => void;
  render(<Calendar />);
  await act(async () => {});
  service.getEventsInRange.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  fireEvent.click(screen.getByText('Previous range'));
  service.getEventsInRange.mockResolvedValueOnce([event('Current range')]);
  fireEvent.click(screen.getByText('Following range'));
  expect(await screen.findByText('Current range')).toBeInTheDocument();
  await act(async () => resolve([event('Obsolete range')]));
  expect(screen.getByText('Current range')).toBeInTheDocument();
  expect(screen.queryByText('Obsolete range')).not.toBeInTheDocument();
});
it('ignores a pending response after switching to supplied events', async () => {
  let resolve!: (events: any[]) => void;
  service.getEventsInRange.mockReturnValue(new Promise(done => { resolve = done; }));
  const view = render(<Calendar />);
  view.rerender(<Calendar events={[{ id: '2', title: 'Current', start: '2026-01-01', end: '2026-01-02' }]} />);
  await act(async () => resolve([event('Obsolete')]));
  expect(screen.getByText('Current')).toBeInTheDocument();
  expect(screen.queryByText('Obsolete')).not.toBeInTheDocument();
});
it('prevents duplicate submissions while a write is pending', async () => {
  let resolve!: (id: number) => void;
  service.createEvent.mockReturnValue(new Promise(done => { resolve = done; }));
  render(<Calendar />);
  fireEvent.click(screen.getByText('Select date'));
  fireEvent.change(screen.getByLabelText('Title *'), { target: { value: 'Only once' } });
  const form = screen.getByLabelText('Title *').closest('form')!;
  fireEvent.submit(form); fireEvent.submit(form);
  expect(service.createEvent).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  await act(async () => resolve(1));
});
