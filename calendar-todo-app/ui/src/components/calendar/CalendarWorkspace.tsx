import { useEffect } from 'react';
import Calendar from './Calendar';
import CalendarControls from './CalendarControls';
import { useCalendar } from './CalendarContext';

export default function CalendarWorkspace({ focusDate }: {focusDate?:string}) {
  const { currentDate, currentView, setDate } = useCalendar();
  useEffect(() => {if(focusDate) setDate(new Date(focusDate));},[focusDate,setDate]);
  return <><CalendarControls /><Calendar currentDate={currentDate} currentView={currentView} /></>;
}
