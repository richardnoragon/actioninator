import React, { useState } from 'react';
import type { Event } from '../../types/Event';

import { RecurringRule } from '../../services/recurringService';
import { RecurringForm } from './RecurringForm';

interface EventFormProps {
  busy?: boolean;
  event?: Event & { recurring_rule?: RecurringRule };
  onSubmit: (event: Event, recurringRule?: RecurringRule) => Promise<void>;
  onCancel: () => void;
}

export const EventForm = ({
  event,
  busy = false,
  onSubmit,
  onCancel,
}: EventFormProps): JSX.Element => {
  const [formData, setFormData] = useState<Event>({
    title: '',
    description: '',
    start_time: new Date().toISOString(),
    end_time: new Date().toISOString(),
    is_all_day: false,
    location: '',
    priority: 3,
    ...event,
  });
  
  const [recurringRule, setRecurringRule] = useState<RecurringRule | undefined>(
    event?.recurring_rule
  );
  const localValue = (value: string) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}T${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
  };
  const [localStart, setLocalStart] = useState(() => localValue(formData.start_time));
  const [localEnd, setLocalEnd] = useState(() => localValue(formData.end_time));
  const [submitError, setSubmitError] = useState('');
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError('');
    try {
      await onSubmit(recurringRule ? { ...formData, local_start_time: localStart, local_end_time: localEnd } : formData, recurringRule);
    } catch {
      setSubmitError('Could not save the event. Your draft is retained; please retry.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="event-form">
      {submitError && <p role="alert">{submitError}</p>}
      <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
      <div className="form-group">
        <label htmlFor="title">Title *</label>
        <input
          type="text"
          id="title"
          value={formData.title}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, title: e.target.value })}
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="description">Description</label>
        <textarea
          id="description"
          value={formData.description || ''}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setFormData({ ...formData, description: e.target.value })}
        />
      </div>

      <div className="form-group">
        <label>
          <input
            type="checkbox"
            checked={formData.is_all_day}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, is_all_day: e.target.checked })}
          />
          All Day Event
        </label>
      </div>

      <div className="form-group">
        <label htmlFor="start_time">Start Time *</label>
        <input
          type="datetime-local"
          id="start_time"
          value={localStart}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setLocalStart(e.target.value); if(e.target.value) setFormData({ ...formData, start_time: new Date(e.target.value).toISOString() }); }}
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="end_time">End Time *</label>
        <input
          type="datetime-local"
          id="end_time"
          value={localEnd}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setLocalEnd(e.target.value); if(e.target.value) setFormData({ ...formData, end_time: new Date(e.target.value).toISOString() }); }}
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="location">Location</label>
        <input
          type="text"
          id="location"
          value={formData.location || ''}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, location: e.target.value })}
        />
      </div>      <div className="form-group">
        <label htmlFor="priority">Priority</label>
        <select
          id="priority"
          value={formData.priority}
          onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setFormData({ ...formData, priority: parseInt(e.target.value) })}
        >
          <option value={1}>Highest</option>
          <option value={2}>High</option>
          <option value={3}>Medium</option>
          <option value={4}>Low</option>
          <option value={5}>Lowest</option>
        </select>
      </div>

      <div className="form-group">
        <RecurringForm
          initialRule={event?.recurring_rule}
          onChange={setRecurringRule}
        />
      </div>

      <div className="form-actions">
        <button type="submit">{event ? 'Update' : 'Create'}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
      </fieldset>
    </form>
  );
};
