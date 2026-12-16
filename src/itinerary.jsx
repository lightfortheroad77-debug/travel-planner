import React, { useEffect, useRef, useState } from 'react';
import { 
  Plus, Palette, Pencil, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, 
  ArrowLeft, MoreHorizontal, MapPin, Route, CalendarPlus, Copy, Trash2, 
  Lightbulb, MessageCircle, CircleCheck, Clock3, LocateFixed, GripVertical, ArrowLeftRight,
  Utensils, TrainFront, Plane, Car, Bus, Footprints, BedDouble, ShoppingBag, Sparkles, House
} from 'lucide-react';
import { 
  supabase, blankActivity, clock, dayBase, dayCount, dayTitle, eventSort, 
  directionsHref, offsetDate, parseTime, routeEnd, shortDate, stopName, todayIndex, tripDays 
} from './lib.js';
import { ActionMenu, Btn, DirectionsButton, Field, MapButton, Modal, Select, Status, TimeEntry, SectionTitle, Empty, confirmAsk, useSwipe } from './ui.jsx';

const toneColors = { none: '', blue: 'tone-blue', green: 'tone-green', pink: 'tone-pink', amber: 'tone-amber', purple: 'tone-purple' };
const reservationOptions = [{ value: 'none', label: 'Not needed' }, { value: 'to_reserve', label: 'To reserve' }, { value: 'reserved', label: 'Reserved' }];
const typeOptions = [{ value: 'activity', label: 'Activity' }, { value: 'food', label: 'Food' }, { value: 'transport', label: 'Transport' }, { value: 'other', label: 'Other' }];

const cityNames = rows => Array.from(new Set([...rows.activities.map(a => a.city_area), ...rows.stays.map(s => s.base_city)].filter(Boolean))).sort();
const activityList = (rows, n) => rows.activities.filter(a => a.day_number === n).sort(eventSort);

// Subtle helper to detect transport items
function isTransportEvent(e) {
  if (e.kind === 'transport') return true;
  const title = (e.title || '').trim().toLowerCase();
  return /^(head|transfer|drive|flight|train|bus|ferry|walk|ride|shinkansen|express)\b/i.test(title);
}

function TitleTimeEditor({ n, ctx, onClose }) {
  const { data, trip, refresh, toast } = ctx;
  const list = activityList(data, n);
  const [title, setTitle] = useState(dayTitle(data, n));
  const [time, setTime] = useState(Object.fromEntries(list.map(a => [a.id, clock(a.start_time) === 'TBD' ? '' : clock(a.start_time)])));
  const [saving, setSaving] = useState(false);

  async function commit() {
    const changes = list.map(a => ({ id: a.id, time: parseTime(time[a.id] || '') }));
    if (changes.some(c => c.time === false)) {
      toast('Correct the invalid time before saving.');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.rpc('save_day_quick_edit', {
        p_trip_id: trip.id,
        p_day_number: n,
        p_title: title.trim(),
        p_changes: changes.map(c => ({ id: c.id, time: c.time || '' }))
      });
      if (error) throw error;
      await refresh();
      onClose();
      toast('Day title and times saved together.');
    } catch (e) {
      toast(e.message,'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="inline-editor stack">
      <h4>Title and times for Day {n}</h4>
      <Field label="Day title">
        <input value={title} onChange={e => setTitle(e.target.value)} />
      </Field>
      {list.length > 0 && (
        <div className="stack compact">
          <span className="small-heading">Start times</span>
          {list.map(e => (
            <div className="time-edit-row" key={e.id}>
              <input aria-label={`Time for ${e.title}`} inputMode="numeric" placeholder="Not set" value={time[e.id] ?? ''} onChange={x => setTime(p => ({ ...p, [e.id]: x.target.value }))} />
              <span>{e.title}</span>
              {parseTime(time[e.id] || '') === false && <small className="danger">Not a time</small>}
            </div>
          ))}
        </div>
      )}
      <small className="muted">Type 930 for 09:30. Leave a time blank if it is not set yet.</small>
      <div className="row end">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="primary" disabled={saving || !title.trim() || list.some(e => parseTime(time[e.id] || '') === false)} onClick={commit}>
          {saving ? 'Saving...' : 'Save changes'}
        </Btn>
      </div>
    </div>
  );
}

function QuickAdd({ n, ctx, onClose, isIdea = false }) {
  const { save, toast } = ctx;
  const [title, setTitle] = useState('');
  const [time, setTime] = useState(null);
  const [notes, setNotes] = useState('');
  const [city, setCity] = useState('');
  const [place, setPlace] = useState('');
  const [saving, setSaving] = useState(false);

  async function commit() {
    if (!title.trim() || time === false) return;
    setSaving(true);
    const isTrans = isTransportEvent({ title });
    
    const ok = await save('activities', {
      ...blankActivity,
      title: title.trim(),
      kind: isTrans ? 'transport' : 'activity',
      day_number: isIdea ? null : n,
      start_time: time,
      notes,
      city_area: city,
      place
    });
    setSaving(false);
    if (ok) {
      toast(isIdea ? 'Idea saved.' : `Activity added to Day ${n}.`);
      onClose();
    }
  }

  return (
    <div className="inline-editor stack">
      <h4>{isIdea ? 'Add an idea' : `Add to Day ${n}`}</h4>

      <Field label={isIdea ? 'Place or activity' : 'Activity'}>
        <input autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Head to Enoshima" />
      </Field>

      <Field label="Start time (optional)">
        <TimeEntry value={time} onChange={setTime} />
      </Field>

      {isIdea && (
        <>
          <Field label="City or area (optional)">
            <input list="known-cities" value={city} onChange={e => setCity(e.target.value)} placeholder="e.g. Kyoto" />
          </Field>
          <Field label="Place or address (optional)">
            <input value={place} onChange={e => setPlace(e.target.value)} />
          </Field>
        </>
      )}

      <Field label="Notes (optional)">
        <textarea rows="2" value={notes} onChange={e => setNotes(e.target.value)} />
      </Field>

      <div className="row end">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="primary" disabled={saving || !title.trim() || time === false} onClick={commit}>
          Add {isIdea ? 'idea' : 'activity'}
        </Btn>
      </div>
    </div>
  );
}

function ActivityEditor({ ctx, activity, onClose }) {
  const { save, remove, toast, trip } = ctx;
  const [v, setV] = useState({ 
    ...blankActivity, 
    ...activity, 
    day_number: (activity.day_number === null || activity.day_number === undefined) ? 'ideas' : String(activity.day_number),
    start_time: activity.start_time ? clock(activity.start_time) : null 
  });
  const [saving, setSaving] = useState(false);
  const update = (k, value) => setV(p => ({ ...p, [k]: value }));

  async function commit() {
    if (!v.title.trim() || v.start_time === false) return;
    setSaving(true);
    const targetDay = (v.day_number === 'ideas' || !v.day_number) ? null : Number(v.day_number);

    const ok = await save('activities', {
      title: v.title.trim(),
      day_number: targetDay,
      start_time: v.start_time,
      city_area: v.city_area || '',
      kind: v.kind,
      place: v.place || '',
      origin: v.origin || '',
      destination: v.destination || '',
      maps_url: v.maps_url || '',
      reservation_status: v.reservation_status,
      action_needed: v.action_needed,
      notes: v.notes || ''
    }, activity.id);

    setSaving(false);
    if (ok) {
      onClose();
      toast('Activity updated.');
    }
  }

  async function del() {
    if (await confirmAsk(`Delete "${v.title}"?`)) {
      const ok = await remove('activities', activity);
      if (ok) onClose();
    }
  }

  // The stop just before this one, offered as a one-tap start for directions.
  // Nothing is offered after a transport card, which already covers the trip here.
  const sameDay = ctx.data.activities.filter(a => a.id !== activity.id && a.day_number !== null && String(a.day_number) === String(v.day_number));
  const before = [...sameDay, { ...activity, start_time: v.start_time || null }]
    .map(a => ({ ...a, start_time: a.start_time ? clock(a.start_time) : null })).sort(eventSort);
  const prev = before[before.findIndex(a => a.id === activity.id) - 1];
  const prevStop = prev && !isTransportEvent(prev) ? stopName(prev) : '';

  const dayOptions = [
    { value: 'ideas', label: 'No day yet (Ideas)' },
    ...tripDays(trip).map(d => ({ value: String(d.n), label: `Day ${d.n} · ${dayTitle(ctx.data, d.n)}` }))
  ];

  return (
    <div className="inline-editor stack">
      <h4>Edit activity</h4>
      <Field label="Name"><input value={v.title} onChange={e => update('title', e.target.value)} /></Field>
      
      <div className="form-grid">
        <Field label="Day">
          <Select value={v.day_number === null || v.day_number === 'ideas' ? 'ideas' : String(v.day_number)} onChange={x => update('day_number', x)} options={dayOptions} />
        </Field>
        <Field label="Start time (optional)">
          <TimeEntry value={v.start_time} onChange={x => update('start_time', x)} />
        </Field>
      </div>

      <div className="form-grid">
        <Field label="Type"><Select value={v.kind} onChange={x => update('kind', x)} options={typeOptions} /></Field>
        <Field label="City or area"><input list="known-cities" value={v.city_area} onChange={e => update('city_area', e.target.value)} /></Field>
      </div>

      {v.kind === 'transport' ? (
        <div className="form-grid">
          <Field label="From"><input value={v.origin} onChange={e => update('origin', e.target.value)} placeholder="e.g. Tokyo Station" /></Field>
          <Field label="To"><input value={v.destination} onChange={e => update('destination', e.target.value)} placeholder="e.g. Kyoto Station" /></Field>
        </div>
      ) : (
        <>
          <Field label="Place or address"><input value={v.place} onChange={e => update('place', e.target.value)} placeholder="e.g. Itoya Ginza" /></Field>
          <div className="directions-field">
            <div className="form-grid">
              <Field label="From"><input value={v.origin} onChange={e => update('origin', e.target.value)} placeholder="e.g. Tokyo Station" /></Field>
              <Field label="To"><input value={v.destination} onChange={e => update('destination', e.target.value)} placeholder={stopName(v) || 'This activity'} /></Field>
            </div>
            {prevStop && v.origin.trim() !== prevStop && (
              <button type="button" className="text-button" onClick={() => update('origin', prevStop)}><Route size={16} /> Use previous stop: {prevStop}</button>
            )}
            <small className="muted">For directions, fill in From. Leave To blank to go to {stopName(v) || 'this activity'}.</small>
          </div>
        </>
      )}

      <Field label="Google Maps link (optional)">
        <input type="url" value={v.maps_url} onChange={e => update('maps_url', e.target.value)} placeholder="https://maps.app.goo.gl/..." />
      </Field>

      <Field label="Reservation">
        <Select value={v.reservation_status} onChange={x => update('reservation_status', x)} options={reservationOptions} />
      </Field>

      <label className="check-row">
        <input type="checkbox" checked={v.action_needed} onChange={e => update('action_needed', e.target.checked)} /> To discuss (not decided yet)
      </label>

      <Field label="Notes">
        <textarea rows="3" value={v.notes} onChange={e => update('notes', e.target.value)} />
      </Field>

      <div className="row between align-center editor-actions">
        <Btn kind="danger-button" onClick={del} type="button" aria-label="Delete activity" title="Delete">
          <Trash2 size={17} />
        </Btn>
        <div className="row">
          <Btn onClick={onClose} type="button">Cancel</Btn>
          <Btn kind="primary" onClick={commit} disabled={saving || !v.title.trim() || v.start_time === false}>
            {saving ? 'Saving...' : 'Save changes'}
          </Btn>
        </div>
      </div>
    </div>
  );
}

// Pick a small icon for each activity so food, transport, stays and shopping are easy to tell apart.
// The Type field wins; otherwise the title gives a hint.
const has = (re, t) => re.test(t);
export function eventIcon(e) {
  const t = (e.title || '').toLowerCase();
  const transportIcon = () => {
    if (has(/\b(flight|plane|fly|airport|haneda|narita|kansai)\b/, t)) return Plane;
    if (has(/\b(taxi|car|drive|transfer|uber|go app)\b/, t)) return Car;
    if (has(/\bbus\b/, t)) return Bus;
    if (has(/\bwalk/, t)) return Footprints;
    return TrainFront;
  };
  if (e.kind === 'food') return Utensils;
  if (isTransportEvent(e)) return transportIcon();
  if (has(/\b(hotel|check[- ]?in|check[- ]?out|airbnb|ryokan|stay)\b/, t)) return BedDouble;
  if (has(/\b(leave house|home sweet home)\b/, t)) return House;
  if (has(/\b(shop|shopping|mall|uniqlo|muji|itoya|market|supermarket|souvenir|daimaru|don quijote|loft)/, t)) return ShoppingBag;
  if (has(/\b(breakfast|brunch|lunch|dinner|supper|snacks?|cafe|café|coffee|bakery|ramen|sushi|soba|udon|restaurant|food|eat|dessert|sweets|gyukatsu|omurice|tsujihan)/, t)) return Utensils;
  return Sparkles;
}

function EventMark({ event }) {
  const Icon = eventIcon(event);
  return <span className="event-mark" aria-hidden="true"><Icon size={13} strokeWidth={2.4} /></span>;
}

// Day tiles sit in a plain grid, in day order left to right. When there is more than one
// column, long days show their first few activities with a "Show more" button so a row of
// tiles stays roughly the same height.
const CLAMP = 7;
function useColumnCount(ref, minWidth = 290, gap = 12) {
  const [cols, setCols] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      setCols(Math.max(1, Math.floor((entry.contentRect.width + gap) / (minWidth + gap))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [minWidth, gap]);
  return cols;
}

function DayGrid({ children }) {
  const ref = useRef(null);
  const cols = useColumnCount(ref);
  return <div className="overview-grid" ref={ref}>{children(cols)}</div>;
}

export function Overview(ctx) {
  const { trip, data, focused, setFocused, goDay, refresh, toast } = ctx;
  const [expanded, setExpanded] = useState({});
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(null);
  const [palette, setPalette] = useState(null);
  const [showAll, setShowAll] = useState({});

  // Swap two days: drag a tile's day badge onto another tile, or choose "Swap with another day" in its menu.
  const [drag, setDrag] = useState(null);
  const [picker, setPicker] = useState(null);
  const [pickTarget, setPickTarget] = useState('');
  const [swapping, setSwapping] = useState(false);
  const dragRef = useRef(null);
  const ghostRef = useRef(null);

  useEffect(() => () => { if (dragRef.current) cancelAnimationFrame(dragRef.current.raf); }, []);

  async function swapDays(a, b) {
    if (!a || !b || a === b || swapping) return;
    setSwapping(true);
    try {
      const { error } = await supabase.rpc('swap_trip_days', { p_trip_id: trip.id, p_day_a: a, p_day_b: b });
      if (error) {
        const missing = error.code === 'PGRST202' || /swap_trip_days/.test(error.message || '');
        toast(missing ? 'Swapping days needs a one-time database update in Supabase before it can work.' : error.message);
        return;
      }
      await refresh();
      toast(`Swapped Day ${a} and Day ${b}.`);
    } catch (e) {
      toast(e.message,'error');
    } finally {
      setSwapping(false);
    }
  }

  function dayAt(x, y) {
    const card = document.elementFromPoint(x, y)?.closest?.('[data-day]');
    return card ? Number(card.dataset.day) : null;
  }

  function updateDrag() {
    const d = dragRef.current;
    if (!d || !d.moved) return;
    if (ghostRef.current) ghostRef.current.style.transform = `translate(${d.x + 14}px, ${d.y + 14}px)`;
    const over = dayAt(d.x, d.y);
    const target = over && over !== d.from ? over : null;
    if (target !== d.over) { d.over = target; setDrag({ from: d.from, over: target }); }
  }

  function autoScroll() {
    const d = dragRef.current;
    if (!d) return;
    const edge = 110, h = window.innerHeight;
    let dy = 0;
    if (d.y < edge) dy = -Math.ceil((edge - d.y) / 7);
    else if (d.y > h - edge) dy = Math.ceil((d.y - (h - edge)) / 7);
    if (dy) { window.scrollBy(0, dy); updateDrag(); }
    d.raf = requestAnimationFrame(autoScroll);
  }

  function startDrag(e, n) {
    if (swapping || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    dragRef.current = { from: n, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, moved: false, over: null, raf: 0 };
  }

  function moveDrag(e) {
    const d = dragRef.current;
    if (!d) return;
    d.x = e.clientX; d.y = e.clientY;
    if (!d.moved) {
      if (Math.hypot(d.x - d.startX, d.y - d.startY) < 8) return;
      d.moved = true;
      setPalette(null); setEditing(null); setAdding(null);
      setDrag({ from: d.from, over: null });
      d.raf = requestAnimationFrame(autoScroll);
    }
    updateDrag();
  }

  function endDrag(cancelled) {
    const d = dragRef.current;
    if (!d) return;
    cancelAnimationFrame(d.raf);
    dragRef.current = null;
    setDrag(null);
    if (cancelled) return;
    if (!d.moved) { goDay(d.from); return; }
    if (d.over) swapDays(d.from, d.over);
  }

  const today = todayIndex(trip);
  const days = tripDays(trip);

  const groups = [];
  for (const d of days) {
    const base = dayBase(trip, data, d.n);
    const last = groups[groups.length - 1];
    if (last && last.name === base) last.days.push(d);
    else groups.push({ key: `${base}-${d.n}`, name: base, days: [d] });
  }

  async function setColor(n, color) {
    const old = data.trip_days.find(d => d.day_number === n);
    const { error } = await supabase.from('trip_days').upsert({
      trip_id: trip.id,
      day_number: n,
      title: old?.title || '',
      notes: old?.notes || '',
      base_city_override: old?.base_city_override || '',
      color
    }, { onConflict: 'trip_id,day_number' });

    if (error) toast(error.message,'error');
    else await refresh();
    setPalette(null);
  }

  return (
    <div className="stack spacious">
      <SectionTitle title="Itinerary" sub={`${days.length} ${days.length === 1 ? 'day' : 'days'}, ${shortDate(trip.start_date)} to ${shortDate(trip.end_date)}`} />

      {/* Horizontal Card Day Jumper Bar */}
      <div className="day-jumper-bar" role="navigation" aria-label="Day quick jump">
        {days.map(d => {
          const isToday = today === d.n;
          const isFocused = focused === d.n;
          return (
            <button
              key={d.n}
              className={`${isFocused ? 'active' : ''} ${isToday ? 'is-today' : ''}`}
              onClick={() => goDay(d.n)}
            >
              <strong>Day {d.n}</strong>
              <span>{shortDate(d.date)}</span>
            </button>
          );
        })}
      </div>

      {groups.map(group => (
        <section className="city-section" key={group.key}>
          <div className="group-heading">
            <h3>{group.name}</h3>
            <span className="muted tiny">{group.days.length} {group.days.length === 1 ? 'day' : 'days'}</span>
          </div>

          <DayGrid>{cols => group.days.map(d => {
              const n = d.n;
              const meta = data.trip_days.find(x => x.day_number === n);
              const list = activityList(data, n);

              const isPast = today ? n < today : false;
              const isCardExpanded = expanded[n] ?? !isPast;

              const areas = [...new Set(list.map(a => a.city_area).filter(c => c && c.toLowerCase() !== group.name.toLowerCase()))];
              const clamped = cols > 1 && !showAll[n] && list.length > CLAMP + 1;
              const shown = clamped ? list.slice(0, CLAMP) : list;

              return (
                <article
                  id={`overview-day-${n}`}
                  key={n}
                  data-day={n}
                  className={`day-card ${toneColors[meta?.color || 'none']} ${focused === n ? 'focused' : ''} ${!isCardExpanded ? 'collapsed' : ''} ${drag?.from === n ? 'drag-source' : ''} ${drag?.over === n ? 'drop-target' : ''}`}
                >
                  {drag?.over === n && <div className="swap-hint">Swap with Day {drag.from}</div>}
                  <div className="day-top">
                    <button
                      type="button"
                      className="day-badge drag-handle"
                      title="Tap to open the day. Drag onto another day to swap them."
                      aria-label={`Open Day ${n}. Drag onto another day to swap them.`}
                      onPointerDown={e => startDrag(e, n)}
                      onPointerMove={moveDrag}
                      onPointerUp={() => endDrag(false)}
                      onPointerCancel={() => endDrag(true)}
                      onContextMenu={e => e.preventDefault()}
                      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goDay(n); } }}
                    >
                      <GripVertical size={14} aria-hidden="true" />{n}
                    </button>
                    <button className="day-title-button" onClick={() => goDay(n)}>
                      <span className="muted tiny">
                        {shortDate(d.date)}
                        {today === n && <span className="today-label">Today</span>}
                        {isPast && <span className="past-label">Past</span>}
                      </span>
                      <strong>{dayTitle(data, n)}</strong>
                    </button>

                    <div className="day-icons">
                      <ActionMenu label={`Options for Day ${n}`} title={dayTitle(data, n) === `Day ${n}` ? `Day ${n}` : `Day ${n}: ${dayTitle(data, n)}`} items={[
                        { label: 'Add activity', icon: <Plus size={17} />, onClick: () => { setExpanded(p => ({ ...p, [n]: true })); setAdding(n); setEditing(null); setPalette(null); } },
                        { label: 'Edit title and times', icon: <Pencil size={16} />, onClick: () => { setExpanded(p => ({ ...p, [n]: true })); setEditing(n); setAdding(null); setPalette(null); } },
                        { label: 'Change colour', icon: <Palette size={16} />, onClick: () => { setExpanded(p => ({ ...p, [n]: true })); setPalette(n); setEditing(null); setAdding(null); } },
                        { label: 'Swap with another day', icon: <ArrowLeftRight size={16} />, onClick: () => { setPickTarget(''); setPicker(n); } }
                      ]} />
                      <button className="icon-button collapse-toggle" title={isCardExpanded ? 'Collapse day' : 'Expand day'} aria-label={isCardExpanded ? `Collapse Day ${n}` : `Expand Day ${n}`} aria-expanded={isCardExpanded} onClick={() => setExpanded(p => ({ ...p, [n]: !isCardExpanded }))}>
                        {isCardExpanded ? <ChevronUp size={19} /> : <ChevronDown size={19} />}
                      </button>
                    </div>
                  </div>

                  {isCardExpanded && (
                    <>
                      {areas.length > 0 && (
                        <div className="tags">
                          {areas.map(a => <span key={a} className="tag">{a}</span>)}
                        </div>
                      )}

                      {palette === n && (
                        <div className="palette-row">
                          {Object.keys(toneColors).map(color => (
                            <button className={`palette ${toneColors[color]}`} title={color === 'none' ? 'No colour' : color} aria-label={color === 'none' ? 'No colour' : `Set ${color} colour`} key={color} onClick={() => setColor(n, color)}>
                              {color === 'none' ? '×' : ''}
                            </button>
                          ))}
                        </div>
                      )}

                      {editing === n && <TitleTimeEditor n={n} ctx={ctx} onClose={() => setEditing(null)} />}

                      <div className="overview-events">
                        {shown.map(e => {
                          const isTrans = isTransportEvent(e);

                          return (
                            <div className={`overview-event ${isTrans ? 'transport' : ''}`} key={e.id}>
                              <EventMark event={e} />
                              <span className="event-time">
                                {clock(e.start_time) === 'TBD' ? '' : clock(e.start_time)}
                              </span>
                              <div className="event-text">
                                <span>
                                  {e.title}
                                </span>
                                <Status activity={e} />
                              </div>
                              <div className="event-links">
                                <DirectionsButton activity={e} />
                                <MapButton activity={e} />
                              </div>
                            </div>
                          );
                        })}
                        {list.length === 0 && <span className="muted tiny">Nothing planned yet</span>}
                      </div>
                      {clamped && (
                        <button type="button" className="text-button day-more" onClick={() => setShowAll(p => ({ ...p, [n]: true }))}>
                          <ChevronDown size={16} /> Show {list.length - CLAMP} more
                        </button>
                      )}
                      {cols > 1 && showAll[n] && list.length > CLAMP + 1 && (
                        <button type="button" className="text-button day-more" onClick={() => setShowAll(p => ({ ...p, [n]: false }))}>
                          <ChevronUp size={16} /> Show less
                        </button>
                      )}

                      {adding === n
                        ? <QuickAdd n={n} ctx={ctx} onClose={() => setAdding(null)} />
                        : <button type="button" className="text-button day-add" onClick={() => { setAdding(n); setEditing(null); setPalette(null); }}><Plus size={16} /> Add activity</button>}
                    </>
                  )}

                  {!isCardExpanded && (
                    <div className="day-collapsed-summary" onClick={() => setExpanded(p => ({ ...p, [n]: true }))}>
                      <span className="muted tiny">{list.length} {list.length === 1 ? 'activity' : 'activities'}</span>
                    </div>
                  )}
                </article>
              );
            })}</DayGrid>
        </section>
      ))}

      {drag && (
        <div className="drag-ghost" ref={ghostRef} style={{ transform: `translate(${(dragRef.current?.x ?? 0) + 14}px, ${(dragRef.current?.y ?? 0) + 14}px)` }}>
          <GripVertical size={15} /> Day {drag.from}{dayTitle(data, drag.from) !== `Day ${drag.from}` ? `: ${dayTitle(data, drag.from)}` : ''}
        </div>
      )}

      {picker && (
        <Modal title={`Swap Day ${picker} with another day`} onClose={() => setPicker(null)}>
          <div className="stack">
            <p className="muted small">The two days trade titles, notes, colours and activities. Dates and accommodation stay where they are.</p>
            <Field label="Swap with">
              <Select
                value={pickTarget}
                onChange={setPickTarget}
                options={[{ value: '', label: 'Choose a day' }, ...days.filter(d => d.n !== picker).map(d => {
                  const title = data.trip_days.find(x => x.day_number === d.n)?.title;
                  return { value: String(d.n), label: `Day ${d.n} · ${shortDate(d.date)}${title ? ` · ${title}` : ''}` };
                })]}
              />
            </Field>
            <div className="row end">
              <Btn onClick={() => setPicker(null)}>Cancel</Btn>
              <Btn kind="primary" disabled={!pickTarget || swapping} onClick={() => { const a = picker, b = Number(pickTarget); setPicker(null); swapDays(a, b); }}>Swap days</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// Menu choice that flags an activity as undecided, or clears the flag.
const discussItem = ({ save }, a) => a.action_needed
  ? { label: 'Decided', icon: <CircleCheck size={15} />, onClick: () => save('activities', { action_needed: false }, a.id) }
  : { label: 'Mark to discuss', icon: <MessageCircle size={15} />, onClick: () => save('activities', { action_needed: true }, a.id) };

export function EventCard({ ctx, event }) {
  const { trip, save, remove, toast } = ctx;
  const [editor, setEditor] = useState(false);
  const isTrans = isTransportEvent(event);
  const directions = directionsHref(event);

  async function sendIdea() {
    await save('activities', { day_number: null }, event.id);
  }

  async function duplicate() {
    const { id, created_at, trip_id, ...copy } = event;
    const ok = await ctx.saveMany('activities', [{ ...copy, reservation_status: event.reservation_status === 'reserved' ? 'none' : event.reservation_status }]);
    if (ok) toast(`Duplicated "${event.title}".`);
  }

  async function del() {
    if (await confirmAsk(`Delete "${event.title}"?`)) await remove('activities', event);
  }

  return (
    <article className={`event-card ${isTrans ? 'transport' : ''}`}>
      <EventMark event={event} />
      <div className="event-main">
        <div className="event-time">
          {clock(event.start_time) === 'TBD' ? '' : clock(event.start_time)}
        </div>
        
        {/* Tapping Title Opens Edit Mode Directly */}
        <button className="event-name-area" onClick={() => setEditor(v => !v)} title="Tap to edit activity">
          <strong>{event.title}</strong>
          {event.city_area && <span className="muted tiny">{event.city_area}</span>}
          <Status activity={event} />
          {event.notes && <span className="event-notes">{event.notes}</span>}
        </button>

        <div className="event-actions">
          <DirectionsButton activity={event} />
          <MapButton activity={event} />
          <ActionMenu label={`Options for ${event.title}`} title={event.title} items={[
            discussItem(ctx, event),
            { label: 'Duplicate', icon: <Copy size={15} />, onClick: duplicate },
            { label: 'Send to Ideas', icon: <Lightbulb size={15} />, onClick: sendIdea },
            { label: 'Delete', icon: <Trash2 size={15} />, danger: true, onClick: del }
          ]} />
        </div>
      </div>

      {directions && !editor && (
        <div className="event-route muted tiny">
          {event.origin} to {routeEnd(event)}
        </div>
      )}

      {isTrans && !directions && !editor && (event.origin || event.destination) && (
        <div className="event-route muted tiny">
          {event.origin || 'Start not set'} to {event.destination || 'destination not set'}
        </div>
      )}

      {editor && <ActivityEditor key={event.id} ctx={ctx} activity={event} onClose={() => setEditor(false)} />}
    </article>
  );
}

export function DayView(ctx) {
  const { trip, data, day, setDay, save, refresh, toast, setPage } = ctx;
  const [adding, setAdding] = useState(false);
  const [editingNote, setEditingNote] = useState(false);
  const [note, setNote] = useState('');

  const days = tripDays(trip);
  const n = Math.min(Math.max(1, day), dayCount(trip));
  const current = data.trip_days.find(d => d.day_number === n);
  const list = activityList(data, n);

  useEffect(() => { setAdding(false); setEditingNote(false); }, [n]);

  // Swipe between days. The new day slides in from the side you are heading towards.
  const [slide, setSlide] = useState('');
  const pageRef = useRef(null);
  useSwipe(pageRef, step => {
    setSlide(step > 0 ? 'slide-next' : 'slide-prev');
    setDay(n + step);
    window.scrollTo({ top: 0 });
  }, step => !editingNote && n + step >= 1 && n + step <= dayCount(trip));
  const pick = to => { setSlide(''); setDay(to); };

  // Keep the chosen day in view in the strip.
  const stripRef = useRef(null);
  useEffect(() => {
    const strip = stripRef.current, on = strip?.querySelector('.active');
    if (on) strip.scrollTo({ left: on.offsetLeft - strip.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
  }, [n]);

  async function saveNote() {
    const { error } = await supabase.from('trip_days').upsert({
      trip_id: trip.id,
      day_number: n,
      title: current?.title || '',
      notes: note,
      base_city_override: current?.base_city_override || '',
      color: current?.color || 'none'
    }, { onConflict: 'trip_id,day_number' });

    if (error) toast(error.message,'error');
    else { await refresh(); setEditingNote(false); }
  }

  return (
    <div className="stack spacious page-narrow day-view">
      <div className="day-nav">
        <button type="button" className="text-button" onClick={() => setPage('overview')}>
          <ChevronLeft size={18} /> Itinerary
        </button>
        <div className="row compact">
          <button type="button" className="icon-button" disabled={n === 1} onClick={() => pick(n - 1)} aria-label="Previous day" title="Previous day">
            <ChevronLeft size={21} />
          </button>
          <button type="button" className="icon-button" disabled={n === dayCount(trip)} onClick={() => pick(n + 1)} aria-label="Next day" title="Next day">
            <ChevronRight size={21} />
          </button>
        </div>
      </div>

      <div className="day-strip" ref={stripRef}>
        {days.map(d => (
          <button key={d.n} className={`${n === d.n ? 'active' : ''} ${todayIndex(trip) === d.n ? 'is-today' : ''}`} onClick={() => pick(d.n)} aria-current={n === d.n ? 'true' : undefined}>
            <strong>Day {d.n}</strong>
            <span>{shortDate(d.date)}</span>
          </button>
        ))}
      </div>

      <div key={n} ref={pageRef} className={`stack spacious ${slide}`}>
      <div className={`day-hero ${toneColors[current?.color || 'none']}`}>
        <span className="day-badge static" aria-hidden="true">{n}</span>
        <div>
          <span className="eyebrow">{shortDate(offsetDate(trip.start_date, n - 1))}, {dayBase(trip, data, n)}</span>
          <h1>{dayTitle(data, n)}</h1>
        </div>
      </div>

      {(current?.notes || editingNote) && (
        <div className="note-box">
          <div className="row between">
            <strong>Notes for the day</strong>
            {!editingNote && <Btn kind="ghost" onClick={() => { setEditingNote(true); setNote(current?.notes || ''); }}><Pencil size={15} /> Edit</Btn>}
          </div>
          {editingNote ? (
            <div className="stack">
              <textarea value={note} onChange={e => setNote(e.target.value)} rows="4" />
              <div className="row end">
                <Btn onClick={() => setEditingNote(false)}>Cancel</Btn>
                <Btn kind="primary" onClick={saveNote}>Save notes</Btn>
              </div>
            </div>
          ) : <p>{current?.notes}</p>}
        </div>
      )}

      <div className="section-title">
        <h2>Plan</h2>
        <Btn kind="primary" onClick={() => setAdding(v => !v)}><Plus size={17} /> Add activity</Btn>
      </div>

      {adding && <QuickAdd n={n} ctx={ctx} onClose={() => setAdding(false)} />}

      {list.length > 0
        ? <div className={`card timeline ${toneColors[current?.color || 'none']}`}>{list.map(e => <EventCard key={e.id} ctx={ctx} event={e} />)}</div>
        : <Empty text="Nothing planned for this day yet." action={<Btn onClick={() => setPage('ideas')}><Lightbulb size={16} /> Pick from Ideas</Btn>} />}

      {!current?.notes && !editingNote && (
        <Btn className="subtle-action" onClick={() => { setEditingNote(true); setNote(''); }}><Plus size={16} /> Add notes for the day</Btn>
      )}
      </div>
    </div>
  );
}

export function Ideas(ctx) {
  const { data, trip, save, remove, toast, goDay } = ctx;
  const [city, setCity] = useState('all');
  const [search, setSearch] = useState('');
  const [quick, setQuick] = useState(false);
  const [editor, setEditor] = useState(null);
  const [planning, setPlanning] = useState(null);
  const [dest, setDest] = useState(1);
  const [time, setTime] = useState(null);

  const ideas = data.activities.filter(a => a.day_number === null);
  const cities = cityNames(data);
  const filtered = ideas.filter(a => (city === 'all' || (city === 'unsorted' && !a.city_area) || a.city_area === city) && [a.title, a.city_area, a.notes, a.place].join(' ').toLowerCase().includes(search.toLowerCase()));

  async function plan(a) {
    if (time === false) return;
    const ok = await save('activities', { day_number: dest, start_time: time }, a.id);
    if (ok) { setPlanning(null); toast(`${a.title} scheduled for Day ${dest}.`); }
  }

  return (
    <div className="stack spacious">
      <SectionTitle title="Ideas" sub={`${ideas.length} ${ideas.length === 1 ? 'idea' : 'ideas'} not yet on a day`} action={<Btn kind="primary" onClick={() => setQuick(v => !v)}><Plus size={17} /> Add idea</Btn>} />
      {quick && <QuickAdd isIdea ctx={ctx} onClose={() => setQuick(false)} />}
      <div className="idea-tools">
        <input className="search-field" type="search" aria-label="Search ideas" placeholder="Search ideas" value={search} onChange={e => setSearch(e.target.value)} />
        <Select value={city} onChange={setCity} options={[{ value: 'all', label: 'All cities' }, ...cities.map(c => ({ value: c, label: c })), { value: 'unsorted', label: 'Unsorted' }]} />
      </div>
      <div className="ideas-grid">
        {filtered.map(a => {
          const isTrans = isTransportEvent(a);
          return (
            <article key={a.id} className="card stack compact">
              <div className="row between align-start">
                <button className="event-name-area" onClick={() => setEditor(p => p === a.id ? null : a.id)} title="Tap to edit idea">
                  <div className="row compact align-center">
                    {clock(a.start_time) !== 'TBD' && <span className="muted tiny strong">{clock(a.start_time)} ·</span>}
                    <strong className={isTrans ? 'transport-title' : ''}>{a.title}</strong>
                  </div>
                  {a.city_area && <div><span className="tag">{a.city_area}</span></div>}
                </button>
                <div className="row">
                  <MapButton activity={a} />
                  <ActionMenu label={`Options for ${a.title}`} title={a.title} items={[
                    discussItem(ctx, a),
                    { label: 'Delete', icon: <Trash2 size={15} />, danger: true, onClick: async () => { if (await confirmAsk(`Delete "${a.title}"?`)) remove('activities', a); } }
                  ]} />
                </div>
              </div>
              <Status activity={a} />
              {a.notes && <p className="muted small">{a.notes}</p>}
              {editor === a.id && <ActivityEditor key={a.id} ctx={ctx} activity={a} onClose={() => setEditor(null)} />}
              {planning === a.id ? (
                <div className="inline-editor stack">
                  <strong>Add to a day</strong>
                  <Field label="Day">
                    <Select value={String(dest)} onChange={v => setDest(Number(v))} options={tripDays(trip).map(d => ({ value: String(d.n), label: dayTitle(data, d.n) === `Day ${d.n}` ? `Day ${d.n}, ${shortDate(d.date)}` : `Day ${d.n}: ${dayTitle(data, d.n)}` }))} />
                  </Field>
                  <Field label="Start time (optional)"><TimeEntry value={time} onChange={setTime} /></Field>
                  <div className="row end">
                    <Btn onClick={() => setPlanning(null)}>Cancel</Btn>
                    <Btn kind="primary" onClick={() => plan(a)}>Add to Day {dest}</Btn>
                  </div>
                </div>
              ) : (
                <div className="row end">
                  <Btn onClick={() => {
                    setPlanning(a.id);
                    setDest(Math.min(dayCount(trip), a.city_area?.toLowerCase().includes('kyoto') ? 8 : a.city_area?.toLowerCase().includes('osaka') ? 12 : 1));
                    setTime(clock(a.start_time) === 'TBD' ? null : clock(a.start_time));
                  }}>
                    <CalendarPlus size={16} /> Add to a day
                  </Btn>
                </div>
              )}
            </article>
          );
        })}
        {filtered.length === 0 && <Empty text={ideas.length ? 'No ideas match this search.' : 'Park places here until you know which day they fit.'} />}
      </div>
      <datalist id="known-cities">{cities.map(c => <option key={c} value={c}/>)}</datalist>
    </div>
  );
}
