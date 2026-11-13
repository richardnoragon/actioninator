import { eventExceptionService } from '@/services/eventExceptionService';
import { RecurringRule, recurringService } from '@/services/recurringService';
import { DateSelectArg, DatesSetArg, EventClickArg } from '@fullcalendar/core';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import listPlugin from '@fullcalendar/list';
import FullCalendar from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/timegrid';
import * as React from 'react';
import './Calendar.css';
import { eventService } from '../../services/eventService';
import type { Event } from '../../types/Event';
import { EventForm } from './EventForm';
import { ExceptionForm } from './ExceptionForm';
const { useState, useEffect } = React;
const EventExtras = React.lazy(() => import('./EventExtras'));

// Extended type for events with recurring properties
interface ExtendedEvent extends Event {
  recurring_rule_id?: number;
  recurring_rule?: RecurringRule;
}

interface CalendarProps {
  currentDate?: Date;
  currentView?: 'timeGridDay' | 'timeGridWeek' | 'dayGridMonth' | 'listWeek';
  events?: Array<{
    id: string;
    title: string;
    start: string;
    end: string;
    allDay?: boolean;
    color?: string;
    location?: string;
  }>;
  onEventClick?: (event: EventClickArg) => void;
  onDateSelect?: (start: Date, end: Date, allDay: boolean) => void;
}

const mapCustomEvents = (customEvents: CalendarProps['events']): ExtendedEvent[] => {
  if (!customEvents) {
    return [];
  }

  return customEvents.map((event) => ({
    id: Number.parseInt(event.id, 10),
    title: event.title,
    start_time: event.start,
    end_time: event.end,
    is_all_day: event.allDay ?? false,
    priority: 3,
    location: event.location,
  }));
};

// Using simple function declaration with proper return type
export const Calendar = (props: CalendarProps): JSX.Element => {
  const [events, setEvents] = useState<ExtendedEvent[]>(() => mapCustomEvents(props.events));
  const [selectedEvent, setSelectedEvent] = useState<ExtendedEvent | null>(null);
  const [showExtras,setShowExtras] = useState(false);
  const [showEventForm, setShowEventForm] = useState(false);
  const [isNewEvent, setIsNewEvent] = useState(false);
  const [selectedDates, setSelectedDates] = useState<{ start: Date, end: Date, allDay: boolean } | null>(null);

  const calendarRef = React.useRef<FullCalendar>(null);
  const visibleRange = React.useRef<{ start: string; end: string }>();
  const requestVersion = React.useRef(0);
  const mounted = React.useRef(true);
  const saving = React.useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (props.currentDate) calendarRef.current?.getApi().gotoDate(props.currentDate);
  }, [props.currentDate]);
  useEffect(() => {
    if (props.currentView) calendarRef.current?.getApi().changeView(props.currentView);
  }, [props.currentView]);

  const loadEvents = async () => {
    const version = ++requestVersion.current;
    setLoadError('');
    try {
      // datesSet supplies the actual visible range. The fallback covers the initial
      // month while the calendar mounts (including its adjacent grid dates).
      const date = props.currentDate ?? new Date();
      const start = visibleRange.current?.start ?? new Date(date.getFullYear(), date.getMonth(), -6).toISOString();
      const end = visibleRange.current?.end ?? new Date(date.getFullYear(), date.getMonth() + 1, 8).toISOString();
        // First, load regular events
      const loadedEvents = await eventService.getEventsInRange(start, end) as ExtendedEvent[];
      
      // The backend expands each series and applies exceptions in one read snapshot.
      const allEvents = loadedEvents;
      if (mounted.current && version === requestVersion.current) setEvents(allEvents);
    } catch (error) {
      if (mounted.current && version === requestVersion.current) {
        console.error('Failed to load events:', error);
        setLoadError('Could not refresh events. Saved changes are retained.');
      }
    }
  };

  useEffect(() => {
    mounted.current = true;
    requestVersion.current += 1;
    if (props.events) {
      setEvents(mapCustomEvents(props.events));
    } else {
      void loadEvents();
    }
    return () => { mounted.current = false; requestVersion.current += 1; };
  }, [props.events]);

  const handleDatesSet = (range: DatesSetArg) => {
    const next = { start: range.start.toISOString(), end: range.end.toISOString() };
    if (visibleRange.current?.start === next.start && visibleRange.current?.end === next.end) return;
    visibleRange.current = next;
    if (!props.events) void loadEvents();
  };

  const [showExceptionForm, setShowExceptionForm] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const handleEventClick = (clickInfo: EventClickArg) => {
    if (props.onEventClick) {
      props.onEventClick(clickInfo);
    }

    if (saving.current) return;
    setSaveError('');
    setShowExtras(false);
    const event = events.find(e => e.id === Number.parseInt(clickInfo.event.id, 10) && (!(e.original_local_date ?? e.original_start_time) || `${e.id}:${e.original_local_date ?? e.original_start_time}` === clickInfo.event.id));
    if (event) {
      if (event.recurring_rule_id) {
        // For recurring events, show the exception form
        setSelectedEvent(event);
        setSelectedDate(event.original_local_date ?? event.original_start_time ?? clickInfo.event.startStr);
        setShowExceptionForm(true);
      } else {
        // For regular events, show the normal edit form
        setSelectedEvent(event);
        setIsNewEvent(false);
        setShowEventForm(true);
      }
    }
  };

  const handleDateSelect = (selectInfo: DateSelectArg) => {
    if (props.onDateSelect) {
      props.onDateSelect(selectInfo.start, selectInfo.end, selectInfo.allDay);
    }

    if (saving.current) return;
    setSaveError('');
    setSelectedEvent(null);
    setSelectedDates({
      start: selectInfo.start,
      end: selectInfo.end,
      allDay: selectInfo.allDay
    });
    setIsNewEvent(true);
    setShowEventForm(true);
  };

  const handleEventSubmit = async (eventData: Event, rule?: RecurringRule) => {
    if (saving.current) return;
    saving.current = true;
    setIsSaving(true);
    setSaveError('');
    try {
      let id = eventData.id;
      if (rule) {
        id = await eventService.saveEvent(isNewEvent ? { ...eventData, id: undefined } : eventData, rule);
      } else if (isNewEvent) {
        id = await eventService.createEvent(eventData);
      } else {
        await eventService.updateEvent(eventData);
      }
      if (!mounted.current) return;
      // Keep the acknowledged save visible even if the following read fails.
      if (!rule) setEvents(current => [...current.filter(event => event.id !== id), { ...eventData, id }]);
      setShowEventForm(false);
      setSelectedEvent(null);
      setSelectedDates(null);
      await loadEvents();
    } catch (error) {
      if (mounted.current) {
        console.error('Failed to save event:', error);
        setSaveError('Could not save the event. Your draft is retained; please retry.');
      }
    } finally {
      saving.current = false;
      if (mounted.current) setIsSaving(false);
    }
  };

  return (
    <div className="calendar-container">
      {saveError && <p role="alert">{saveError}</p>}
      {loadError && <div role="alert">{loadError} <button type="button" onClick={() => void loadEvents()}>Retry loading events</button></div>}
      <FullCalendar
        ref={calendarRef}
        datesSet={handleDatesSet}
        plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
        initialView={props.currentView ?? 'timeGridWeek'}
        initialDate={props.currentDate}
        headerToolbar={props.currentView ? false : {
          left: 'prev,next today',
          center: 'title',
          right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek'
        }}
        selectable={true}
        selectMirror={true}
        dayMaxEvents={true}
        weekends={true}
        events={events.map(event => ({
          id: (event.original_local_date ?? event.original_start_time) ? `${event.id}:${event.original_local_date ?? event.original_start_time}` : event.id?.toString(),
          title: event.title,
          start: event.start_time,
          end: event.end_time,
          allDay: event.is_all_day,
          extendedProps: {
            description: event.description,
            location: event.location,
            priority: event.priority
          }
        }))}
        eventClick={handleEventClick}
        select={handleDateSelect}
        height="auto"
      />      {showEventForm && (
        <div className="event-form-modal">
          <EventForm
            busy={isSaving}
            event={isNewEvent ? {
              title: '',
              start_time: selectedDates?.start.toISOString() || new Date().toISOString(),
              end_time: selectedDates?.end.toISOString() || new Date().toISOString(),
              is_all_day: selectedDates?.allDay || false,
              priority: 3
            } : selectedEvent || undefined}
            onSubmit={handleEventSubmit}
            onCancel={() => {
              if (saving.current) return;
              setSaveError('');
              setShowEventForm(false);
              setSelectedEvent(null);
              setSelectedDates(null);
            }}
          />
          {selectedEvent?.id && <>
            <button type="button" onClick={() => setShowExtras(v => !v)} aria-expanded={showExtras}>Notes, reminder, timer and participants</button>
            {showExtras && <React.Suspense fallback={<p>Loading event details...</p>}><EventExtras eventId={selectedEvent.id} start={selectedEvent.start_time} /></React.Suspense>}
          </>}
        </div>
      )}

      {showExceptionForm && selectedEvent && selectedDate && (
        <div className="event-form-modal">
          <ExceptionForm
            busy={isSaving}
            event={selectedEvent}
            date={selectedDate}
            onSubmit={async (exception) => {
              if (saving.current) return;
              saving.current = true; setIsSaving(true); setSaveError('');
              try {
                await eventExceptionService.createException(exception);
                setShowExceptionForm(false);
                setSelectedEvent(null);
                setSelectedDate(null);
                await loadEvents();
              } catch (error) {
                console.error('Failed to create event exception:', error);
                if (mounted.current) setSaveError('Could not save the occurrence. Your draft is retained; please retry.');
              } finally {
                saving.current = false;
                if (mounted.current) setIsSaving(false);
              }
            }}
            onCancel={() => {
              if (saving.current) return;
              setSaveError('');
              setShowExceptionForm(false);
              setSelectedEvent(null);
              setSelectedDate(null);
            }}
          />
          <button type="button" onClick={() => setShowExtras(v => !v)} aria-expanded={showExtras}>Notes, reminder, timer and participants</button>
          {showExtras && <React.Suspense fallback={<p>Loading event details...</p>}><EventExtras eventId={selectedEvent.id!} start={selectedEvent.start_time} /></React.Suspense>}
        </div>
      )}
    </div>
  );
};

export default Calendar;
