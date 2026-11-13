import React, { useEffect, useRef, useState } from 'react';
import { Reminder, reminderService } from '../../services/reminderService';
import './Reminders.css';

interface ReminderManagerProps {
  itemType?: 'EVENT' | 'TASK';
  itemId?: number;
  defaultReminder?: boolean;
  scheduledTime?: string;
  showNotifications?: boolean;
  onClose?: () => void;
}

export const ReminderManager: React.FC<ReminderManagerProps> = ({
  itemType,
  itemId,
  defaultReminder = false,
  onClose,
  scheduledTime,
  showNotifications = true,
}) => {
  const [reminder, setReminder] = useState<Reminder | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notificationError, setNotificationError] = useState('');
  const [dismissing, setDismissing] = useState<number[]>([]);
  const editorVersion = useRef(0);
  const actionPending = useRef(false);
  const dismissedIds = useRef(new Set<string>());
  const dismissingIds = useRef(new Set<number>());
  const [pendingReminders, setPendingReminders] = useState<Reminder[]>([]);

  useEffect(() => {
    let current = true;
    editorVersion.current += 1;
    setSaving(false);
    setError('');
    setReminder(null);
    setLoading(Boolean(itemType && itemId));
    if (itemType && itemId) {
      void (async () => {
        try {
          const existing = await reminderService.getReminder(itemType, itemId);
          if (!current) return;
          const draft: Reminder = existing ?? {
            item_type: itemType, item_id: itemId,
            trigger_time: new Date(scheduledTime ? new Date(scheduledTime).getTime() - 15 * 60000 : Date.now() + 15 * 60000).toISOString(),
            offset_description: '15 minutes before', is_dismissed: false,
          };
          if (!existing && defaultReminder) draft.id = await reminderService.createReminder(draft);
          if (current) setReminder(draft);
        } catch (error) {
          if (current) {
            console.error('Failed to load reminder:', error);
            setError('Could not load reminder settings. Reopen this item to retry.');
          }
        } finally {
          if (current) setLoading(false);
        }
      })();
    }
    return () => { current = false; editorVersion.current += 1; };
  }, [itemType, itemId, defaultReminder, scheduledTime]);

  useEffect(() => {
    let current = true;
    if (!showNotifications) return;
    let inFlight = false;
    const poll = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const reminders = await reminderService.getPendingReminders();
        if (current) {
          setPendingReminders(reminders.filter(reminder => !reminder.is_dismissed && !dismissedIds.current.has(`${reminder.id}:${reminder.trigger_time}`)));
          setNotificationError('');
        }
      } catch (error) {
        if (current) {
          console.error('Failed to check reminders:', error);
          setNotificationError('Could not refresh reminders. The next check will retry.');
        }
      } finally { inFlight = false; }
    };
    void poll();
    const interval = setInterval(() => void poll(), 60000);
    return () => { current = false; clearInterval(interval); };
  }, [showNotifications]);

  const handleSaveReminder = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reminder || !itemType || !itemId || loading || actionPending.current) return;
    const version = editorVersion.current;
    actionPending.current = true;
    setSaving(true);
    setError('');
    try {
      if (reminder.id) await reminderService.updateReminder(reminder);
      else {
        const id = await reminderService.createReminder(reminder);
        if (version === editorVersion.current) setReminder({ ...reminder, id });
      }
      if (version === editorVersion.current) onClose?.();
    } catch (error) {
      if (version === editorVersion.current) {
        console.error('Failed to save reminder:', error);
        setError('Could not save the reminder. Please try again.');
      }
    } finally {
      actionPending.current = false;
      if (version === editorVersion.current) setSaving(false);
    }
  };

  const handleDeleteReminder = async () => {
    if (!itemType || !itemId || actionPending.current) return;
    const version = editorVersion.current;
    actionPending.current = true;
    setSaving(true);
    setError('');
    try {
      await reminderService.deleteReminder(itemType, itemId);
      if (version === editorVersion.current) { setReminder(null); onClose?.(); }
    } catch (error) {
      if (version === editorVersion.current) {
        console.error('Failed to delete reminder:', error);
        setError('Could not delete the reminder. Please try again.');
      }
    } finally {
      actionPending.current = false;
      if (version === editorVersion.current) setSaving(false);
    }
  };

  const handleDismissReminder = async (reminderId: number) => {
    const reminder = pendingReminders.find(item => item.id === reminderId);
    if (!reminder || dismissingIds.current.has(reminderId)) return;
    dismissingIds.current.add(reminderId);
    setDismissing([...dismissingIds.current]);
    try {
      await reminderService.dismissReminder(reminderId, reminder.trigger_time);
      dismissedIds.current.add(`${reminderId}:${reminder.trigger_time}`);
      setPendingReminders(previous => previous.filter(item => item.id !== reminderId || item.trigger_time !== reminder.trigger_time));
      setNotificationError('');
    } catch (error) {
      console.error('Failed to dismiss reminder:', error);
      setNotificationError('Could not dismiss the reminder. Please try again.');
    } finally {
      dismissingIds.current.delete(reminderId);
      setDismissing([...dismissingIds.current]);
    }
  };

  const handleOffsetChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    if (!reminder) return;
    const minutes = parseInt(e.target.value);
    const now = new Date(scheduledTime ?? Date.now());
    now.setMinutes(now.getMinutes() + (scheduledTime ? -minutes : minutes));
    setReminder({
      ...reminder,
      trigger_time: now.toISOString(),
      is_dismissed: false,
      offset_description: `${minutes} minutes before`
    });
  };

  return (
    <div className="reminder-manager">
      {error && <p role="alert">{error}</p>}
      {notificationError && <p role="alert">{notificationError}</p>}
      {itemType && itemId ? (
        <form onSubmit={handleSaveReminder} className="reminder-form" aria-busy={loading || saving}>
          <h3>Reminder Settings</h3>
          <p>{scheduledTime ? `Offsets are relative to ${new Date(scheduledTime).toLocaleString()}.` : "No scheduled date. Offsets count forward from now, or choose an explicit reminder time below."}</p>
          <div className="form-group">
            <label htmlFor="offset-select">
              Remind me:
              <select
                id="offset-select"
                disabled={loading || saving || !reminder}
                value={reminder?.offset_description === '1 hour before' ? '60'
                  : reminder?.offset_description === '1 day before' ? '1440'
                  : reminder?.offset_description.split(' ')[0] || '15'}
                onChange={handleOffsetChange}
              >
                <option value="5">5 minutes before</option>
                <option value="15">15 minutes before</option>
                <option value="30">30 minutes before</option>
                <option value="60">1 hour before</option>
                <option value="1440">1 day before</option>
              </select>
            </label>
          </div>
          <label>Reminder time<input type="datetime-local" required disabled={loading || saving || !reminder}
            value={reminder ? new Date(new Date(reminder.trigger_time).getTime() - new Date(reminder.trigger_time).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ""}
            onChange={event => { if (reminder && event.target.value) setReminder({ ...reminder, trigger_time: new Date(event.target.value).toISOString(), is_dismissed: false }); }} /></label>
          <div className="form-actions">
            <button type="submit" disabled={loading || saving || !reminder}>Save</button>
            {reminder?.id && (
              <button type="button" disabled={saving} onClick={handleDeleteReminder}>
                Delete Reminder
              </button>
            )}
          </div>
        </form>
      ) : null}

      {pendingReminders.length > 0 && (
        <div className="reminder-notifications">
          <h3>Reminders</h3>
          <div className="reminder-list">
            {pendingReminders.map((r) => (
              <div key={r.id} className="reminder-item">
                <div className="reminder-content">
                  <span>{r.item_type === 'EVENT' ? 'Event' : 'Task'}</span><span>{r.item_title || `#${r.item_id}`}</span>
                  <time>{new Date(r.trigger_time).toLocaleString()}</time>
                  <span>{r.offset_description}</span>
                </div>
                <button disabled={!r.id || dismissing.includes(r.id)} onClick={() => r.id && handleDismissReminder(r.id)}>
                  Dismiss
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
