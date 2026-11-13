import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TimerManager } from './TimerManager';
import { TimeEntry, timeTrackingService } from '../../services/timeTrackingService';

jest.mock('../../services/timeTrackingService');
const service = timeTrackingService as jest.Mocked<typeof timeTrackingService>;
const startTime = new Date('2024-01-01T12:00:00Z');
beforeEach(() => {
  jest.useFakeTimers({ now: startTime });
  jest.clearAllMocks();
  service.getActiveTimer.mockResolvedValue(null);
  service.startTimer.mockResolvedValue(10);
});
afterEach(() => { cleanup(); jest.restoreAllMocks(); jest.useRealTimers(); });

it('uses elapsed wall time after a delayed or background timer tick', async () => {
  service.getActiveTimer.mockResolvedValue({ id: 1, item_type: 'MANUAL', timer_type: 'MANUAL', start_time: startTime.toISOString() });
  await act(async () => { render(<TimerManager />); });
  jest.setSystemTime(new Date(startTime.getTime() + 10 * 60 * 1000));
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(screen.getByText('00:10:01')).toBeInTheDocument();
});

it('waits for hydration and suppresses repeated starts while a write is pending', async () => {
  let resolveLoad!: (value: TimeEntry | null) => void;
  service.getActiveTimer.mockReturnValue(new Promise(resolve => { resolveLoad = resolve; }));
  let resolveSave!: (id: number) => void;
  service.startTimer.mockReturnValue(new Promise(resolve => { resolveSave = resolve; }));
  render(<TimerManager />);
  const start = screen.getByRole('button', { name: 'Start' });
  expect(start).toBeDisabled();
  await act(async () => resolveLoad(null));
  fireEvent.click(start);
  fireEvent.click(start);
  expect(service.startTimer).toHaveBeenCalledTimes(1);
  expect(start).toBeDisabled();
  await act(async () => resolveSave(10));
  expect(screen.getByRole('button', { name: 'Stop' })).toBeEnabled();
});

it('does not allow starting a second timer when active timer hydration fails', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  service.getActiveTimer.mockRejectedValue(new Error('unavailable'));
  await act(async () => { render(<TimerManager />); });
  expect(screen.getByRole('alert')).toHaveTextContent('Could not load');
  expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
  expect(service.startTimer).not.toHaveBeenCalled();
});
