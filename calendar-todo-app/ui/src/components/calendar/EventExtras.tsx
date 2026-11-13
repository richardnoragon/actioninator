import { lazy, Suspense, useEffect, useState } from 'react';
import { Participant, participantService } from '../../services/participantService';
const Notes = lazy(() => import('../notes/NotesList').then(m => ({default:m.NotesList})));
const Reminder = lazy(() => import('../reminders/ReminderManager').then(m => ({default:m.ReminderManager})));
const Timer = lazy(() => import('../timetracking/TimerManager').then(m => ({default:m.TimerManager})));
export function EventParticipants({eventId}:{eventId:number}) {
  const [all,setAll] = useState<Participant[]>([]);
  const [linked,setLinked] = useState<Participant[]>([]);
  const [selected,setSelected] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [retry,setRetry] = useState(0);
  useEffect(() => {
    let current=true;
    setError('');
    Promise.all([participantService.getParticipants(),participantService.getEventParticipants(eventId)])
      .then(([all,linked]) => {if(current){setAll(all);setLinked(linked);}})
      .catch(() => {if(current)setError('Could not load participants. Retry loading.');});
    return () => {current=false;};
  },[eventId,retry]);
  const change = async (id:number,remove:boolean) => {
    if(busy)return;
    setBusy(true);setError('');
    try {
      if(remove){await participantService.removeParticipantFromEvent(eventId,id);setLinked(current => current.filter(p => p.id!==id));}
      else {await participantService.addParticipantToEvent(eventId,id);setLinked(current => [...current,all.find(p => p.id===id)!]);setSelected('');}
    } catch {setError('Could not update participants. Please retry.');}
    finally {setBusy(false);}
  };
  return <section><h3>Event participants</h3>
    {error && <p role="alert">{error} <button type="button" onClick={() => setRetry(v => v+1)}>Retry participants</button></p>}
    <ul>{linked.map(p => <li key={p.id}>{p.name} <button type="button" disabled={busy} onClick={() => void change(p.id!,true)}>Unlink {p.name}</button></li>)}</ul>
    <label>Add participant<select disabled={busy} value={selected} onChange={e => setSelected(e.target.value)}><option value="">Choose a participant</option>
      {all.filter(p => !linked.some(v => v.id===p.id)).map(p => <option value={p.id} key={p.id}>{p.name}</option>)}
    </select></label>
    <button type="button" disabled={busy || !selected} onClick={() => void change(Number(selected),false)}>Link participant</button>
    <p>Create and edit people in Library → Participants.</p>
  </section>;
}
export default function EventExtras({eventId,start}:{eventId:number;start?:string}) {
  return <Suspense fallback={<p>Loading event details...</p>}>
    <Notes entityType="event" entityId={eventId} />
    <p>Reminder settings schedule one reminder for this event; they do not automatically repeat with the series.</p>
    <Reminder itemType="EVENT" itemId={eventId} scheduledTime={start} showNotifications={false} />
    <Timer itemType="EVENT" itemId={eventId} />
    <EventParticipants eventId={eventId} />
  </Suspense>;
}
