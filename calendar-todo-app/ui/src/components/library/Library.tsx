import { lazy, Suspense, useState } from 'react';
const Notes = lazy(() => import('../notes/NotesList').then(m => ({default:m.NotesList})));
const Categories = lazy(() => import('../categories/CategoryManager').then(m => ({default:m.CategoryManager})));
const Feeds = lazy(() => import('../categories/HolidayFeedManager').then(m => ({default:m.HolidayFeedManager})));
const Participants = lazy(() => import('../participants/ParticipantManager').then(m => ({default:m.ParticipantManager})));
const Timer = lazy(() => import('../timetracking/TimerManager').then(m => ({default:m.TimerManager})));
const Report = lazy(() => import('../timetracking/TimeTrackingReport').then(m => ({default:m.TimeTrackingReport})));
const Transfer = lazy(() => import('./ContentTransfer'));
export default function Library({focusNoteId}: {focusNoteId?:number}) {
  const [tab,setTab] = useState('Notes');
  const [reportVersion,setReportVersion] = useState(0);
  return <section><h1>Library</h1><nav aria-label="Library sections">
    {['Notes','Categories','Participants','Time tracking','Holiday feeds','Content transfer'].map(name => <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}
  </nav><Suspense fallback={<p>Loading library...</p>}>
    {tab === 'Notes' && <Notes focusNoteId={focusNoteId} />}{tab === 'Categories' && <Categories />}{tab === 'Content transfer' && <Transfer />}
    {tab === 'Participants' && <Participants />}
    {tab === 'Holiday feeds' && <><p>Supported feeds contain explicit all-day dates or UTC times. Feeds with recurrence rules or named timezones are rejected; existing events are retained when a sync fails.</p><Feeds /></>}
    {tab === 'Time tracking' && <><Timer onTimerUpdate={() => setReportVersion(v => v+1)} /><Report key={reportVersion} /></>}
  </Suspense></section>;
}
