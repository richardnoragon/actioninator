import React, { useState, useEffect } from 'react';
import { HolidayFeed, holidayFeedService } from '../../services/holidayFeedService';
import './Categories.css'; // We'll reuse some of the category styles

interface HolidayFeedFormProps {
  feed?: HolidayFeed;
  onSubmit: (feed: HolidayFeed) => Promise<void>;
  onCancel: () => void;
  busy?: boolean;
}

const HolidayFeedForm: React.FC<HolidayFeedFormProps> = ({ feed, onSubmit, onCancel, busy }) => {
  const [formData, setFormData] = useState<HolidayFeed>({
    name: feed?.name || '',
    url: feed?.url || '',
    is_visible: feed?.is_visible ?? true,
    ...feed
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!busy) await onSubmit(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="category-form">
      <div className="form-group">
        <label htmlFor="name">Feed Name *</label>
        <input
          type="text"
          id="name"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="url">ICS Feed URL *</label>
        <input
          type="url"
          id="url"
          value={formData.url}
          onChange={(e) => setFormData({ ...formData, url: e.target.value })}
          required
          placeholder="https://example.com/holidays.ics"
        />
      </div>

      <div className="form-group">
        <label>
          <input
            type="checkbox"
            checked={formData.is_visible}
            onChange={(e) => setFormData({ ...formData, is_visible: e.target.checked })}
          />
          Show in calendar
        </label>
      </div>

      <div className="form-actions">
        <button type="submit" disabled={busy}>{feed ? 'Update' : 'Add'} Feed</button>
        <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
};

export const HolidayFeedManager: React.FC = () => {
  const pending = React.useRef(false);
  const syncing = React.useRef(new Set<number>());
  const loadVersion = React.useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feeds, setFeeds] = useState<HolidayFeed[]>([]);
  const [selectedFeed, setSelectedFeed] = useState<HolidayFeed | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{ [key: number]: boolean }>({});

  useEffect(() => {
    void loadFeeds();
    return () => { loadVersion.current += 1; };
  }, []);

  const loadFeeds = async () => {
    const version = ++loadVersion.current;
    try {
      const loadedFeeds = await holidayFeedService.getHolidayFeeds();
      if (version === loadVersion.current) setFeeds(loadedFeeds);
    } catch (error) {
      console.error('Failed to load holiday feeds:', error);
      if (version === loadVersion.current) setError('Could not refresh feeds. Saved changes are retained.');
    }
  };

  const handleCreateFeed = async (feed: HolidayFeed) => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try {
      const feedId = await holidayFeedService.createHolidayFeed(feed);
      setFeeds(previous => [...previous, { ...feed, id: feedId }]);
      await handleSyncFeed(feedId);
      await loadFeeds();
      setShowForm(false);
    } catch (error) {
      console.error('Failed to create holiday feed:', error);
      setError('Could not save the feed. Your changes are retained.');
    } finally { pending.current = false; setBusy(false); }
  };

  const handleUpdateFeed = async (feed: HolidayFeed) => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try {
      await holidayFeedService.updateHolidayFeed(feed);
      setFeeds(previous => previous.map(item => item.id === feed.id ? feed : item));
      if (feed.id) {
        await handleSyncFeed(feed.id);
      }
      await loadFeeds();
      setSelectedFeed(null);
      setShowForm(false);
    } catch (error) {
      console.error('Failed to update holiday feed:', error);
      setError('Could not save the feed. Your changes are retained.');
    } finally { pending.current = false; setBusy(false); }
  };

  const handleDeleteFeed = async (id: number) => {
    if (window.confirm('Are you sure you want to delete this holiday feed?')) {
      try {
        await holidayFeedService.deleteHolidayFeed(id);
        await loadFeeds();
      } catch (error) {
        console.error('Failed to delete holiday feed:', error);
      }
    }
  };

  const handleSyncFeed = async (id: number) => {
    if (syncing.current.has(id)) return;
    syncing.current.add(id);
    setError('');
    try {
      setSyncStatus(previous => ({ ...previous, [id]: true }));
      await holidayFeedService.syncHolidayFeed(id);
      await loadFeeds();
    } catch (error) {
      console.error('Failed to sync holiday feed:', error);
      setError(`Could not sync the feed: ${String(error)}`);
      await loadFeeds();
    } finally {
      syncing.current.delete(id);
      setSyncStatus(previous => ({ ...previous, [id]: false }));
    }
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return 'Never';
    return new Date(dateStr).toLocaleString();
  };

  return (
    <div className="category-manager">
      {error && <p role="alert">{error} <button onClick={() => { setError(''); void loadFeeds(); }}>Retry refresh</button></p>}
      <div className="category-header">
        <h2>Holiday Calendars</h2>
        <div className="category-actions">
          <button disabled={busy} onClick={() => { setSelectedFeed(null); setShowForm(true); }}>Add Holiday Calendar</button>
        </div>
      </div>

      {showForm && (
        <div className="modal">
          <HolidayFeedForm
            busy={busy}
            feed={selectedFeed || undefined}
            onSubmit={selectedFeed ? handleUpdateFeed : handleCreateFeed}
            onCancel={() => {
              setShowForm(false);
              setSelectedFeed(null);
            }}
          />
        </div>
      )}

      <div className="categories-list">
        {feeds.map((feed) => (
          <div key={feed.id} className="category-item">
            <div className="feed-info">
              <div className="feed-header">
                <span className="feed-name">{feed.name}</span>
                <span className="feed-visibility">
                  {feed.is_visible ? 'Visible' : 'Hidden'}
                </span>
              </div>
              <div className="feed-url">{feed.url}</div>
              <div className="feed-sync-status">
                Last synced: {formatDate(feed.last_sync_time)}
                {feed.sync_error && (
                  <span className="feed-error">{feed.sync_error}</span>
                )}
              </div>
            </div>
            <div className="category-item-actions">
              <button
                onClick={() => feed.id && handleSyncFeed(feed.id)}
                disabled={syncStatus[feed.id || 0]}
              >
                {syncStatus[feed.id || 0] ? 'Syncing...' : 'Sync Now'}
              </button>
              <button disabled={busy}
                onClick={() => {
                  setSelectedFeed(feed);
                  setShowForm(true);
                }}
              >
                Edit
              </button>
              <button onClick={() => feed.id && handleDeleteFeed(feed.id)}>
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
