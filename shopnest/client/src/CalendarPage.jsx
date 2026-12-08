import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarCheck2, CalendarDays, ChevronLeft, ChevronRight, Clock3, Edit3, Plus, Tag, Trash2, X } from 'lucide-react';
import { toast } from 'react-toastify';
import api from './services/api';
import './calendar.css';

const eventCategories = ['Sales & Offers', 'Inventory', 'Product Launch', 'Campaign', 'Orders', 'General'];
const categoryClass = {
  'Sales & Offers': 'sales', Inventory: 'inventory', 'Product Launch': 'launch',
  Campaign: 'campaign', Orders: 'orders', General: 'general'
};
const pad = number => String(number).padStart(2, '0');
const dateKey = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const parseDate = value => {
  const [year, month, day] = String(value).split('-').map(Number);
  return new Date(year, month - 1, day);
};
const formatTime = value => {
  if (!value) return '';
  const [hours, minutes] = value.split(':').map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};
const emptyForm = date => ({ title: '', date, startTime: '09:00', endTime: '10:00', category: 'General', description: '' });

function CalendarEventForm({ initial, onClose, onSave, saving }) {
  const [form, setForm] = useState(() => initial ? { ...initial } : emptyForm(dateKey(new Date())));
  const [error, setError] = useState('');
  const update = (field, value) => setForm(current => ({ ...current, [field]: value }));
  const submit = event => {
    event.preventDefault();
    if (form.endTime <= form.startTime) {
      setError('End time must be later than start time.');
      return;
    }
    setError('');
    onSave(form);
  };
  return <div className="sn-calendar-modal-backdrop" onMouseDown={event => event.target === event.currentTarget && !saving && onClose()}>
    <form className="sn-calendar-modal" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="sn-calendar-form-title">
      <header><div><span className="sn-calendar-modal-icon"><CalendarCheck2 size={19} /></span><div><h2 id="sn-calendar-form-title">{initial?._id ? 'Edit event' : 'Add event'}</h2><p>Schedule an activity for your store.</p></div></div><button type="button" className="sn-calendar-close" aria-label="Close" disabled={saving} onClick={onClose}><X size={18} /></button></header>
      <label className="sn-calendar-form-field sn-calendar-field-wide">Event title<input autoFocus maxLength={120} required value={form.title} placeholder="e.g. Summer sale launch" onChange={event => update('title', event.target.value)} /></label>
      <div className="sn-calendar-form-grid">
        <label className="sn-calendar-form-field">Date<input type="date" required value={form.date} onChange={event => update('date', event.target.value)} /></label>
        <label className="sn-calendar-form-field">Category<select value={form.category} onChange={event => update('category', event.target.value)}>{eventCategories.map(category => <option key={category}>{category}</option>)}</select></label>
        <label className="sn-calendar-form-field">Start time<input type="time" required value={form.startTime} onChange={event => update('startTime', event.target.value)} /></label>
        <label className="sn-calendar-form-field">End time<input type="time" required value={form.endTime} onChange={event => update('endTime', event.target.value)} /></label>
      </div>
      <label className="sn-calendar-form-field sn-calendar-field-wide">Description <small>Optional</small><textarea rows="3" maxLength={2000} value={form.description} placeholder="Add a reminder or helpful details" onChange={event => update('description', event.target.value)} /></label>
      {error && <p className="sn-calendar-form-error" role="alert">{error}</p>}
      <footer><button type="button" className="sn-calendar-secondary-button" disabled={saving} onClick={onClose}>Cancel</button><button type="submit" className="sn-calendar-primary-button" disabled={saving}>{saving ? 'Saving…' : initial?._id ? 'Save changes' : 'Add event'}</button></footer>
    </form>
  </div>;
}

function EventDetails({ event, onClose, onEdit, onDelete }) {
  const categoryTone = categoryClass[event.category] || 'general';
  return <div className="sn-calendar-modal-backdrop" onMouseDown={click => click.target === click.currentTarget && onClose()}>
    <section className="sn-calendar-modal sn-calendar-details-modal" role="dialog" aria-modal="true" aria-labelledby="sn-calendar-event-title">
      <header><div><span className={`sn-calendar-modal-icon tone-${categoryTone}`}><Tag size={18} /></span><div><h2 id="sn-calendar-event-title">{event.title}</h2><p>{event.category}</p></div></div><button type="button" className="sn-calendar-close" aria-label="Close" onClick={onClose}><X size={18} /></button></header>
      <div className="sn-calendar-detail-row"><CalendarDays size={17} /><span>{parseDate(event.date).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span></div>
      <div className="sn-calendar-detail-row"><Clock3 size={17} /><span>{formatTime(event.startTime)} – {formatTime(event.endTime)}</span></div>
      {event.description ? <p className="sn-calendar-detail-description">{event.description}</p> : <p className="sn-calendar-detail-description muted">No description added.</p>}
      <footer><button type="button" className="sn-calendar-delete-button" onClick={() => onDelete(event)}><Trash2 size={15} /> Delete</button><span /><button type="button" className="sn-calendar-secondary-button" onClick={onClose}>Close</button><button type="button" className="sn-calendar-primary-button" onClick={() => onEdit(event)}><Edit3 size={15} /> Edit event</button></footer>
    </section>
  </div>;
}

export default function CalendarPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState('month');
  const [activeDate, setActiveDate] = useState(() => new Date());
  const [selectedCategories, setSelectedCategories] = useState(eventCategories);
  const [formEvent, setFormEvent] = useState(null);
  const [detailsEvent, setDetailsEvent] = useState(null);
  const [saving, setSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const todayKey = dateKey(new Date());

  useEffect(() => {
    let alive = true;
    setLoading(true); setError('');
    api.get('/admin/calendar-events').then(({ data }) => {
      if (alive) setEvents(Array.isArray(data) ? data : []);
    }).catch(requestError => {
      if (alive) setError(requestError.response?.data?.message || 'Could not load calendar events.');
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [refreshKey]);

  const visibleEvents = useMemo(() => events.filter(event => selectedCategories.includes(event.category)).sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)), [events, selectedCategories]);
  const eventDays = useMemo(() => visibleEvents.reduce((result, event) => {
    (result[event.date] ||= []).push(event);
    return result;
  }, {}), [visibleEvents]);

  const heading = view === 'month'
    ? activeDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    : view === 'week'
      ? (() => { const first = new Date(activeDate); first.setDate(first.getDate() - first.getDay()); const last = new Date(first); last.setDate(last.getDate() + 6); return `${first.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${last.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`; })()
      : activeDate.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  const days = useMemo(() => {
    if (view === 'day') return [new Date(activeDate)];
    if (view === 'week') {
      const first = new Date(activeDate);
      first.setDate(first.getDate() - first.getDay());
      return Array.from({ length: 7 }, (_, index) => { const day = new Date(first); day.setDate(day.getDate() + index); return day; });
    }
    const first = new Date(activeDate.getFullYear(), activeDate.getMonth(), 1);
    first.setDate(first.getDate() - first.getDay());
    return Array.from({ length: 42 }, (_, index) => { const day = new Date(first); day.setDate(day.getDate() + index); return day; });
  }, [activeDate, view]);

  const shiftDate = direction => setActiveDate(current => {
    const next = new Date(current);
    if (view === 'month') next.setMonth(next.getMonth() + direction);
    else next.setDate(next.getDate() + (view === 'week' ? 7 : 1) * direction);
    return next;
  });
  const goToday = () => setActiveDate(new Date());
  const toggleCategory = category => setSelectedCategories(current => current.includes(category) ? current.filter(value => value !== category) : [...current, category]);
  const openAdd = date => { setDetailsEvent(null); setFormEvent({ ...emptyForm(date || dateKey(activeDate)), _id: undefined }); };
  const openEdit = event => { setDetailsEvent(null); setFormEvent({ ...event }); };

  const saveEvent = async values => {
    setSaving(true);
    try {
      if (formEvent?._id) await api.put(`/admin/calendar-events/${formEvent._id}`, values);
      else await api.post('/admin/calendar-events', values);
      toast.success(formEvent?._id ? 'Event updated' : 'Event added');
      setFormEvent(null); setRefreshKey(current => current + 1);
      setActiveDate(parseDate(values.date));
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Could not save calendar event.');
    } finally {
      setSaving(false);
    }
  };

  const deleteEvent = async event => {
    if (!window.confirm(`Delete “${event.title}”?`)) return;
    try {
      await api.delete(`/admin/calendar-events/${event._id}`);
      toast.success('Event deleted'); setDetailsEvent(null); setRefreshKey(current => current + 1);
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Could not delete calendar event.');
    }
  };

  const eventChip = event => <button type="button" key={event._id} className={`sn-calendar-event-chip tone-${categoryClass[event.category] || 'general'}`} title={`${event.title} · ${formatTime(event.startTime)}`} onClick={click => { click.stopPropagation(); setDetailsEvent(event); }}><i />{event.title}</button>;
  const upcoming = visibleEvents.filter(event => event.date >= todayKey).slice(0, 4);

  return <section className="sn-calendar-page">
    <div className="sn-calendar-page-heading"><div className="sn-calendar-heading-icon"><CalendarDays size={25} /></div><div><p className="sn-calendar-eyebrow">STORE PLANNING</p><h1>Calendar</h1><p>Manage your store schedule and important activities.</p></div><button type="button" className="sn-calendar-primary-button sn-calendar-add-main" onClick={() => openAdd()}><Plus size={17} /> Add Event</button></div>
    <div className="sn-calendar-layout">
      <section className="sn-calendar-board">
        <div className="sn-calendar-toolbar"><div className="sn-calendar-date-controls"><button type="button" className="sn-calendar-icon-control" aria-label="Previous" onClick={() => shiftDate(-1)}><ChevronLeft size={18} /></button><h2>{heading}</h2><button type="button" className="sn-calendar-icon-control" aria-label="Next" onClick={() => shiftDate(1)}><ChevronRight size={18} /></button><button type="button" className="sn-calendar-today" onClick={goToday}>Today</button></div><div className="sn-calendar-view-switch" role="group" aria-label="Calendar view">{['month', 'week', 'day'].map(option => <button type="button" key={option} className={view === option ? 'active' : ''} onClick={() => setView(option)}>{option[0].toUpperCase() + option.slice(1)}</button>)}</div></div>
        {error && <div className="sn-calendar-error" role="alert">{error}<button type="button" onClick={() => setRefreshKey(current => current + 1)}>Retry</button></div>}
        {loading ? <div className="sn-calendar-loading"><span />Loading calendar…</div> : <div className={`sn-calendar-grid view-${view}`}>
          {view !== 'day' && ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((weekday, index) => <div className={`sn-calendar-weekday${index === 0 || index === 6 ? ' weekend' : ''}`} key={weekday}>{weekday}</div>)}
          {days.map(day => {
            const key = dateKey(day);
            const dayEvents = eventDays[key] || [];
            const outsideMonth = view === 'month' && day.getMonth() !== activeDate.getMonth();
            return <div key={key} className={`sn-calendar-day${outsideMonth ? ' outside-month' : ''}${key === todayKey ? ' is-today' : ''}${key === dateKey(activeDate) ? ' is-selected' : ''}`} onClick={() => view !== 'day' && setActiveDate(day)} onDoubleClick={() => openAdd(key)}>
              {view === 'day' && <div className="sn-calendar-day-heading"><b>{day.toLocaleDateString(undefined, { weekday: 'long' })}</b><span>{day.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}</span></div>}
              {view !== 'day' && <span className="sn-calendar-day-number">{day.getDate()}</span>}
              {view === 'day' && !dayEvents.length && <p className="sn-calendar-day-empty">No events scheduled for this day.</p>}
              <div className="sn-calendar-day-events">{(view === 'month' ? dayEvents.slice(0, 3) : dayEvents).map(eventChip)}{view === 'month' && dayEvents.length > 3 && <small className="sn-calendar-more-events">+{dayEvents.length - 3} more</small>}</div>
              {view !== 'day' && <button type="button" className="sn-calendar-add-day" aria-label={`Add event on ${key}`} onClick={click => { click.stopPropagation(); openAdd(key); }}><Plus size={14} /></button>}
            </div>;
          })}
        </div>}
        {!loading && !error && visibleEvents.length === 0 && <div className="sn-calendar-empty-note"><CalendarCheck2 size={16} />No events yet. Add an event to start planning.</div>}
      </section>
      <aside className="sn-calendar-aside">
        <section className="sn-calendar-side-card"><div className="sn-calendar-side-heading"><div><h2>Upcoming Events</h2><p>Your next scheduled activities</p></div><button type="button" onClick={() => setView('month')}>View calendar <ArrowRight size={14} /></button></div>
          {loading ? <p className="sn-calendar-side-empty">Loading events…</p> : upcoming.length ? <div className="sn-calendar-upcoming-list">{upcoming.map(event => <button type="button" className={`sn-calendar-upcoming tone-${categoryClass[event.category] || 'general'}`} key={event._id} onClick={() => setDetailsEvent(event)}><span className="sn-calendar-upcoming-icon"><Tag size={17} /></span><span className="sn-calendar-upcoming-copy"><b>{event.title}</b><small><CalendarDays size={13} />{parseDate(event.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} · {formatTime(event.startTime)}</small></span></button>)}</div> : <p className="sn-calendar-side-empty">No upcoming events. Add one when you’re ready.</p>}
        </section>
        <section className="sn-calendar-side-card sn-calendar-category-card"><div className="sn-calendar-side-heading"><div><h2>Event Categories</h2><p>Filter your calendar</p></div></div><div className="sn-calendar-category-list">{eventCategories.map(category => <label key={category}><input type="checkbox" checked={selectedCategories.includes(category)} onChange={() => toggleCategory(category)} /><i className={`sn-calendar-category-swatch tone-${categoryClass[category]}`} /><span>{category}</span><b>{events.filter(event => event.category === category).length}</b></label>)}</div></section>
        <button type="button" className="sn-calendar-side-add" onClick={() => openAdd()}><Plus size={16} /> Add a store event</button>
      </aside>
    </div>
    {formEvent && <CalendarEventForm key={formEvent._id || `new-${formEvent.date}`} initial={formEvent} onClose={() => setFormEvent(null)} onSave={saveEvent} saving={saving} />}
    {detailsEvent && <EventDetails event={detailsEvent} onClose={() => setDetailsEvent(null)} onEdit={openEdit} onDelete={deleteEvent} />}
  </section>;
}
