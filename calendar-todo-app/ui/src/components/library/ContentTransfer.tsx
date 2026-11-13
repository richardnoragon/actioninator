import { useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/tauri';
export default function ContentTransfer() {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const run = async (action: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError(''); setMessage('');
    try { await action(); } catch (error) { setError(`Content transfer failed: ${String(error)}`); }
    finally { pending.current = false; setBusy(false); }
  };
  return <section><h2>Content transfer</h2>
    <p>Export notes and categories as JSON. Import adds new content and skips identical entries. Existing content is retained. Task/event links, tasks, events, reminders, and time entries are not included.</p>
    <button disabled={busy} onClick={() => void run(async () => {
      const data = await invoke<string>('export_content');
      const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      try { const a = document.createElement('a'); a.href = url; a.download = 'actioninator-content.json'; document.body.appendChild(a); a.click(); a.remove(); }
      finally { URL.revokeObjectURL(url); }
      setMessage('Content exported.');
    })}>Export content</button>
    <label>Import content<input type="file" accept=".json,application/json" disabled={busy} onChange={event => {
      const file = event.target.files?.[0]; event.target.value = '';
      if (!file) return;
      void run(async () => {
        if (file.size > 20_000_000) throw new Error('Choose a file smaller than 20 MB.');
        const result = await invoke<{ notes_added: number; categories_added: number }>('import_content', { jsonData: await file.text() });
        setMessage(`Imported ${result.notes_added} notes and ${result.categories_added} categories.`);
      });
    }} /></label>
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
  </section>;
}
