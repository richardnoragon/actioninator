import React, { useState, useEffect, useRef } from 'react';
import { TimeEntry, timeTrackingService } from '../../services/timeTrackingService';
import './TimeTracking.css';

interface TimerManagerProps {
  itemType?: 'EVENT' | 'TASK' | 'CATEGORY' | 'MANUAL';
  itemId?: number;
  onTimerUpdate?: () => void;
}

export const TimerManager: React.FC<TimerManagerProps> = ({
  itemType = 'MANUAL',
  itemId,
  onTimerUpdate
}) => {
  const [activeTimer, setActiveTimer] = useState<TimeEntry | null>(null);
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  const [timerType, setTimerType] = useState<'MANUAL' | 'POMODORO' | 'COUNTDOWN'>('MANUAL');
  const [pomodoroState, setPomodoroState] = useState<'WORK' | 'BREAK' | 'LONG_BREAK'>('WORK');
  const [pomodoroCount, setPomodoroCount] = useState(0);

  const transitioning = useRef(false);
  const operationPending = useRef(false);
  const mounted = useRef(true);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Load pomodoro settings
  const pomodoroSettings = {
    workMinutes: 25,
    breakMinutes: 5,
    longBreakMinutes: 15,
    longBreakInterval: 4
  };

  useEffect(() => {
    let current = true;
    mounted.current = true;
    void timeTrackingService.getActiveTimer().then(timer => {
      if (!current) return;
      setReady(true);
      setActiveTimer(timer);
      if (timer) setTimerType(timer.timer_type);
    }).catch(error => {
      if (current) {
        console.error('Failed to load active timer:', error);
        setError('Could not load the active timer. Reopen this view to retry.');
      }
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!activeTimer) return;
    const started = new Date(activeTimer.start_time).getTime();
    const updateElapsed = () => {
      const elapsed = Math.floor((Date.now() - started) / 1000);
      setElapsedTime(Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0);
    };
    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);
    return () => clearInterval(interval);
  }, [activeTimer]);

  useEffect(() => {
    const duration = (pomodoroState === 'WORK' ? pomodoroSettings.workMinutes
      : pomodoroState === 'BREAK' ? pomodoroSettings.breakMinutes : pomodoroSettings.longBreakMinutes) * 60;
    if (activeTimer && timerType === 'POMODORO' && elapsedTime >= duration && !transitioning.current) {
      void handlePomodoroStateChange();
    }
  }, [activeTimer, elapsedTime, timerType, pomodoroState]);

  const handlePomodoroStateChange = async () => {
    transitioning.current = true;
    try {
      if (activeTimer && !await stopTimer()) return;
      if (!mounted.current) return;

      if (pomodoroState === 'WORK') {
        const newCount = pomodoroCount + 1;
        setPomodoroCount(newCount);
        setPomodoroState(newCount % pomodoroSettings.longBreakInterval === 0 ? 'LONG_BREAK' : 'BREAK');
      } else {
        setPomodoroState('WORK');
      }

      await startTimer();
    } finally {
      transitioning.current = false;
    }
  };

  const formatTime = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const startTimer = async () => {
    if (!ready || loading || operationPending.current) return;
    operationPending.current = true;
    setSaving(true);
    setError('');
    try {
      const entry: TimeEntry = {
        item_type: activeTimer?.item_type ?? itemType,
        item_id: activeTimer?.item_id ?? itemId,
        start_time: new Date().toISOString(),
        timer_type: timerType
      };
      const timerId = await timeTrackingService.startTimer(entry);
      if (!mounted.current) return;
      setActiveTimer({ ...entry, id: timerId });
      setElapsedTime(0);
      if (onTimerUpdate) onTimerUpdate();
    } catch (error) {
      if (mounted.current) {
        console.error('Failed to start timer:', error);
        setError('Could not start the timer. Please try again.');
      }
    } finally {
      operationPending.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const stopTimer = async () => {
    if (!activeTimer?.id || operationPending.current) return false;
    operationPending.current = true;
    setSaving(true);
    setError('');

    try {
      await timeTrackingService.stopTimer(activeTimer.id, new Date().toISOString());
      if (!mounted.current) return true;
      setActiveTimer(null);
      setElapsedTime(0);
      if (onTimerUpdate) onTimerUpdate();
      return true;
    } catch (error) {
      if (mounted.current) {
        console.error('Failed to stop timer:', error);
        setError('Could not stop the timer. Please try again.');
      }
      return false;
    } finally {
      operationPending.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  return (
    <div className="timer-manager">
      {error && <p role="alert">{error}</p>}
      <div className="timer-controls">
        <select 
          value={timerType}
          onChange={(e) => setTimerType(e.target.value as TimeEntry['timer_type'])}
          disabled={!!activeTimer || loading || saving}
        >
          <option value="MANUAL">Manual Timer</option>
          <option value="POMODORO">Pomodoro Timer</option>
          <option value="COUNTDOWN">Countdown Timer</option>
        </select>

        {timerType === 'POMODORO' && (
          <div className="pomodoro-info">
            <span>{pomodoroState === 'WORK' ? 'Work Time' : pomodoroState === 'BREAK' ? 'Break Time' : 'Long Break'}</span>
            <span>Pomodoro #{Math.floor(pomodoroCount / pomodoroSettings.longBreakInterval) + 1}</span>
          </div>
        )}

        <div className="timer-display">
          {formatTime(elapsedTime)}
        </div>

        <div className="timer-buttons">
          {!activeTimer ? (
            <button disabled={!ready || loading || saving} onClick={startTimer}>Start</button>
          ) : (
            <button disabled={saving} onClick={stopTimer}>Stop</button>
          )}
        </div>
      </div>
    </div>
  );
};
