import React from 'react';
import { Note, noteService } from '../../services/noteService';
import { NoteEditor } from './NoteEditor';
import { NotePreview } from './NotePreview';
import './Notes.css';

interface NotesListProps {
  focusNoteId?: number;
  entityType?: 'event' | 'task';
  entityId?: number;
}

export function NotesList(props: NotesListProps) {
  return <NotesForEntity key={`${props.entityType ?? 'all'}:${props.entityId ?? ''}`} {...props} />;
}

function NotesForEntity({ entityType, entityId, focusNoteId }: NotesListProps) {
  const [notes, setNotes] = React.useState<Note[]>([]);
  const [selectedNote, setSelectedNote] = React.useState<Note | null>(null);
  const [showEditor, setShowEditor] = React.useState(false);
  const [showCreateForm, setShowCreateForm] = React.useState(false);

  const [page, setPage] = React.useState(0);
  const [filter, setFilter] = React.useState('');
  const filtered = React.useMemo(() => notes.filter(note => `${note.title} ${note.content}`.toLocaleLowerCase().includes(filter.toLocaleLowerCase())), [notes, filter]);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / 50) - 1));
  const [error, setError] = React.useState('');
  const request = React.useRef(0);
  const mounted = React.useRef(true);
  const createdId = React.useRef<number | undefined>();
  const pending = React.useRef(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    mounted.current = true;
    void loadNotes();
    return () => { mounted.current = false; request.current += 1; };
  }, [entityType, entityId, focusNoteId]);

  const loadNotes = async () => {
    if (!mounted.current) return;
    const version = ++request.current;
    setError('');
    try {
      let loadedNotes: Note[];
      if (entityType && entityId) {
        loadedNotes = await noteService.getNotesForEntity(entityType, entityId);
      } else {
        loadedNotes = await noteService.getNotes();
      }
      if (mounted.current && version === request.current) { setNotes(loadedNotes); if (focusNoteId) setSelectedNote(loadedNotes.find(note => note.id === focusNoteId) ?? null); }
    } catch (error) {
      if (mounted.current && version === request.current) {
        console.error('Failed to load notes:', error);
        setError('Could not refresh notes. Saved changes are retained.');
      }
    }
  };

  const retainNote = (note: Note) => {
    request.current += 1;
    setNotes(previous => previous.some(item => item.id === note.id)
      ? previous.map(item => item.id === note.id ? note : item) : [...previous, note]);
  };

  const handleCreateNote = async (note: Note) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      // Linking can fail after creation. Reuse that ID on retry instead of creating twice.
      if (createdId.current == null) createdId.current = await noteService.createNote(note);
      else await noteService.updateNote({ ...note, id: createdId.current });
      const id = createdId.current;
      if (entityType && entityId) {
        await noteService.linkNoteToEntity({ note_id: id, entity_type: entityType, entity_id: entityId });
      }
      if (!mounted.current) return;
      retainNote({ ...note, id });
      createdId.current = undefined;
      setShowCreateForm(false);
      await loadNotes();
    } catch (error) {
      console.error('Failed to create note:', error);
      throw error;
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const handleUpdateNote = async (note: Note) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await noteService.updateNote(note);
      if (!mounted.current) return;
      retainNote(note);
      setSelectedNote(null);
      setShowEditor(false);
      await loadNotes();
    } catch (error) {
      console.error('Failed to update note:', error);
      throw error;
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const handleDeleteNote = async (id: number) => {
    if (pending.current) return;
    if (window.confirm('Are you sure you want to delete this note?')) {
      pending.current = true;
      setBusy(true);
      try {
        await noteService.deleteNote(id);
        if (!mounted.current) return;
        request.current += 1;
        setNotes(previous => previous.filter(note => note.id !== id));
        await loadNotes();
      } catch (error) {
        console.error('Failed to delete note:', error);
        if (mounted.current) setError('Could not delete the note. Please try again.');
      } finally {
        pending.current = false;
        if (mounted.current) setBusy(false);
      }
    }
  };

  const handleUnlinkNote = async (noteId: number) => {
    if (pending.current) return;
    if (entityType && entityId && window.confirm('Are you sure you want to unlink this note?')) {
      pending.current = true;
      setBusy(true);
      try {
        await noteService.unlinkNoteFromEntity({
          note_id: noteId,
          entity_type: entityType,
          entity_id: entityId,
        });
        if (!mounted.current) return;
        request.current += 1;
        setNotes(previous => previous.filter(note => note.id !== noteId));
        await loadNotes();
      } catch (error) {
        console.error('Failed to unlink note:', error);
        if (mounted.current) setError('Could not unlink the note. Please try again.');
      } finally {
        pending.current = false;
        if (mounted.current) setBusy(false);
      }
    }
  };

  return (
    <div className="notes-container">
      <div className="notes-header">
        <h3>{entityType ? `Notes for ${entityType}` : 'All Notes'}</h3>
        <button disabled={busy || showCreateForm} onClick={() => { createdId.current = undefined; setShowCreateForm(true); }}>Create Note</button>
      </div>

      {error && <div role="alert">{error} <button onClick={() => void loadNotes()}>Retry</button></div>}
      <label>Filter notes<input value={filter} onChange={event => { setFilter(event.target.value); setPage(0); }} /></label>
      {filtered.length > 50 && <nav aria-label="Note pages"><button disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous notes</button><span>Page {currentPage + 1} of {Math.ceil(filtered.length / 50)}</span><button disabled={(currentPage + 1) * 50 >= filtered.length} onClick={() => setPage(currentPage + 1)}>Next notes</button></nav>}
      <div className="notes-list">
        {filtered.slice(currentPage * 50, (currentPage + 1) * 50).map((note) => (
          <div key={note.id} className="note-item">
            <div className="note-item-content" onClick={() => {
              if (pending.current) return;
              setSelectedNote(note);
              setShowEditor(false);
            }}>
              <h4>{note.title}</h4>
              <small>
                {new Date(note.updated_at || '').toLocaleDateString()}
              </small>
            </div>
            <div className="note-item-actions">
              <button disabled={busy} onClick={() => {
                setSelectedNote(note);
                setShowEditor(true);
              }}>
                Edit
              </button>
              {entityType && entityId ? (
                <button disabled={busy} onClick={() => handleUnlinkNote(note.id!)}>
                  Unlink
                </button>
              ) : (
                <button disabled={busy} onClick={() => handleDeleteNote(note.id!)}>
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {showCreateForm && (
        <div className="modal">
          <NoteEditor
            onSubmit={handleCreateNote}
            onCancel={() => { if (!pending.current) { createdId.current = undefined; setShowCreateForm(false); } }}
          />
        </div>
      )}

      {selectedNote && (
        <div className="modal">
          {showEditor ? (
            <NoteEditor
              note={selectedNote}
              onSubmit={handleUpdateNote}
              onCancel={() => {
                if (pending.current) return;
                setSelectedNote(null);
                setShowEditor(false);
              }}
            />
          ) : (
            <NotePreview
              note={selectedNote}
              onEdit={() => setShowEditor(true)}
              onClose={() => setSelectedNote(null)}
            />
          )}
        </div>
      )}
    </div>
  );
};
