import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MapPin, Navigation, Route, ChevronRight, Plus } from 'lucide-react';
import { todayIndex, dayCount, dayBase, dayTitle, shortDate, offsetDate, eventSort, clock, mapHref, directionsHref, directionsHereHref, firstLine, toDiscuss, money } from './lib.js';
import { Btn, DirectionsButton, Status, Tick, useLinger } from './ui.jsx';
import { committedOf, paidOf, owedOf } from './expenses.jsx';

// Current date and time in the trip's time zone.
function nowIn(timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: timeZone || 'UTC' }).formatToParts(new Date()).map(p => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
const sum = (list, fn) => list.reduce((s, x) => s + fn(x), 0);

// Web links in a note, shown by site name so long addresses stay readable.
function linkify(text) {
  return text.split(/(https?:\/\/[^\s]+)/g).map((part, i) => {
    if (i % 2 === 0) return part;
    let name = part;
    try { name = new URL(part).hostname.replace(/^www\./, ''); } catch {}
    return <a key={i} href={part} target="_blank" rel="noopener noreferrer">{name}</a>;
  });
}

// Up next shows the first line of the note; "More" appears only when there is more to read.
function NextNote({ text }) {
  const full = (text || '').trim(), line = firstLine(text);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  const ref = useRef(null);
  useLayoutEffect(() => {
    const check = () => { if (ref.current) setCut(ref.current.scrollWidth > ref.current.clientWidth); };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [line, open]);
  if (!full) return null;
  return (
    <div className={`today-next-note ${open ? 'open' : ''}`}>
      {open ? <p>{linkify(full)}</p> : <p className="one-line" ref={ref}>{linkify(line)}</p>}
      {(open || cut || full !== line) && <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? 'Show less' : 'More'}</button>}
    </div>
  );
}

function PlanRow({ label, activity, onOpen }) {
  const href = mapHref(activity);
  return (
    <div className="today-row">
      <button type="button" className="today-row-main" onClick={onOpen}>
        <span className="today-row-time">{label}</span>
        <span className="today-row-text"><strong>{activity.title}</strong><Status activity={activity} />{firstLine(activity.notes) && <small className="today-row-note">{firstLine(activity.notes)}</small>}</span>
      </button>
      <DirectionsButton activity={activity} />
      {href && <a className="icon-button" href={href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${activity.title} in Google Maps`}>{activity.kind === 'transport' ? <Route size={18} /> : <MapPin size={18} />}</a>}
    </div>
  );
}

function Stat({ label, value, sub, tone, onClick }) {
  return (
    <button type="button" className="card today-stat" onClick={onClick}>
      <span className="today-stat-label">{label}</span>
      <strong className={tone || ''}>{value}</strong>
      <span className="muted tiny">{sub}</span>
    </button>
  );
}

export function Today(ctx) {
  const { trip, data, goDay, setPage, setIntent, save, toast } = ctx;
  const [leaving, linger] = useLinger();

  // Re-render each minute so "up next" keeps pace with the clock.
  const [, setTick] = useState(0);
  useEffect(() => { const id = window.setInterval(() => setTick(x => x + 1), 60000); return () => window.clearInterval(id); }, []);

  const { date, time } = nowIn(trip.timezone);
  const n = todayIndex(trip);
  const totalDays = dayCount(trip);
  const toGo = daysBetween(date, trip.start_date);
  const phase = n ? 'during' : toGo > 0 ? 'before' : 'after';
  const base = trip.budget_currency;

  // Money
  const budget = sum(data.expense_categories, c => Number(c.budget_base || 0));
  const committed = sum(data.expenses, committedOf), paid = sum(data.expenses, paidOf), owed = sum(data.expenses, owedOf);
  const owing = data.expenses.filter(e => owedOf(e) > 0);
  const pct = v => `${budget ? Math.min(100, Math.max(0, v / budget * 100)) : 0}%`;

  // To-dos
  const openTasks = data.tasks.filter(t => !t.completed).sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'));
  const overdue = openTasks.filter(t => t.due_date && t.due_date < date).length;

  // Ticking saves the change, then offers Undo in the message bar.
  async function finishTask(t) {
    if (await save('tasks', { completed: true }, t.id)) toast(`Done: ${t.title}`, 'info', { label: 'Undo', run: () => save('tasks', { completed: false }, t.id) });
  }
  async function finishReserve(r) {
    if (await save(r.table, { reservation_status: 'reserved' }, r.id)) toast(`Reserved: ${r.title}`, 'info', { label: 'Undo', run: () => save(r.table, { reservation_status: 'to_reserve' }, r.id) });
  }

  // Open manual to-dos, most pressing first: overdue or due today, then linked to today, then by due date.
  const linkedToday = t => !!n && (t.linked_day === n || data.activities.some(a => a.id === t.linked_activity_id && a.day_number === n));
  const urgency = t => (t.due_date && t.due_date <= date) || linkedToday(t) ? 0 : 1;
  const taskList = [...openTasks].sort((a, b) => urgency(a) - urgency(b));
  const dueLabel = t => !t.due_date ? (linkedToday(t) ? 'For today' : '') : t.due_date < date ? `Overdue since ${shortDate(t.due_date)}` : t.due_date === date ? 'Due today' : `Due ${shortDate(t.due_date)}`;
  const tasksCard = taskList.length > 0 && (
    <section className="card today-list">
      <div className="row between today-list-head"><h3>To-dos</h3><button type="button" className="text-button" onClick={() => setPage('todos')}>All to-dos <ChevronRight size={14} /></button></div>
      {taskList.slice(0, 5).map(t => (
        <div className={`today-row today-task ${leaving[t.id] ? `row-${leaving[t.id]}` : ''}`} key={t.id} onClick={() => linger(t.id, () => finishTask(t))}>
          <Tick on={!!leaving[t.id]} label={leaving[t.id] ? `Keep "${t.title}" open` : `Mark "${t.title}" as done`} onClick={e => { e.stopPropagation(); linger(t.id, () => finishTask(t)); }} />
          <span className="today-row-text"><strong className={leaving[t.id] ? 'strike' : ''}>{t.title}</strong>{dueLabel(t) && <small className={t.due_date && t.due_date < date ? 'danger' : 'muted'}>{dueLabel(t)}</small>}</span>
        </div>
      ))}
      {taskList.length > 5 && <span className="muted tiny today-more">+ {taskList.length - 5} more in To-dos</span>}
    </section>
  );

  // Things still to reserve
  const toReserve = [
    ...data.stays.filter(s => s.reservation_status === 'to_reserve').map(s => ({ key: `s-${s.id}`, label: 'Stay', title: s.name, sortKey: s.check_in, open: () => setPage('info'), table: 'stays', id: s.id })),
    ...data.activities.filter(a => a.reservation_status === 'to_reserve' && a.day_number).map(a => ({ key: `a-${a.id}`, label: `Day ${a.day_number}`, title: a.title, sortKey: offsetDate(trip.start_date, a.day_number - 1), open: () => goDay(a.day_number), table: 'activities', id: a.id }))
  ].sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  // Undecided activities to talk through before the trip
  const discuss = toDiscuss(data);
  async function finishDiscuss(a) {
    if (await save('activities', { action_needed: false }, a.id)) toast(`Decided: ${a.title}`, 'info', { label: 'Undo', run: () => save('activities', { action_needed: true }, a.id) });
  }
  const discussCard = discuss.length > 0 && (
    <section className="card today-list">
      <div className="row between today-list-head"><h3>To discuss</h3><span className="flag discuss">{discuss.length} undecided</span></div>
      {discuss.slice(0, 4).map(a => {
        const key = `d-${a.id}`;
        return (
          <div className={`today-row today-task ${leaving[key] ? `row-${leaving[key]}` : ''}`} key={key}>
            <Tick on={!!leaving[key]} label={leaving[key] ? `Keep "${a.title}" to discuss` : `Mark "${a.title}" as decided`} onClick={() => linger(key, () => finishDiscuss(a))} />
            <button type="button" className="today-row-main" onClick={() => a.day_number ? goDay(a.day_number) : setPage('ideas')}>
              <span className="today-row-time">{a.day_number ? `Day ${a.day_number}` : 'Idea'}</span>
              <span className="today-row-text"><strong className={leaving[key] ? 'strike' : ''}>{a.title}</strong>{leaving[key] ? <small className="muted">Decided</small> : firstLine(a.notes) && <small className="today-row-note">{firstLine(a.notes)}</small>}</span>
            </button>
            <ChevronRight size={16} className="muted" aria-hidden="true" />
          </div>
        );
      })}
      {discuss.length > 4 && <button type="button" className="text-button" onClick={() => setPage('todos')}>See all {discuss.length} in To-dos</button>}
    </section>
  );

  // Packing
  const packed = data.packing_items.filter(i => i.packed).length;

  // Today's plan
  const plan = n ? data.activities.filter(a => a.day_number === n).sort(eventSort) : [];
  const next = plan.find(a => a.start_time && clock(a.start_time) >= time) || null;
  const rest = plan.filter(a => a !== next && (!a.start_time || clock(a.start_time) >= time));
  // What you are probably doing now: whatever started last. After the day's final stop it stays for two hours.
  const minutes = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const started = plan.filter(a => a.start_time && clock(a.start_time) < time);
  const lastStart = started.length ? clock(started[started.length - 1].start_time) : null;
  const now = lastStart && (next || minutes(time) - minutes(lastStart) <= 120) ? started.filter(a => clock(a.start_time) === lastStart) : [];
  const earlier = started.length - now.length;
  const stay = data.stays.find(s => s.check_in <= date && s.check_out > date);
  const hereHref = next ? directionsHereHref(next) : null;
  const pinHref = next && !hereHref ? mapHref(next) : null;
  const plannedHref = next ? directionsHref(next) || (next.kind === 'transport' && next.origin && next.destination ? mapHref(next) : null) : null;

  const reserveCard = toReserve.length > 0 && (
    <section className="card today-list">
      <div className="row between today-list-head"><h3>To reserve</h3><span className="flag warning">{toReserve.length} left</span></div>
      {toReserve.slice(0, 4).map(r => (
        <div className={`today-row today-task ${leaving[r.key] ? `row-${leaving[r.key]}` : ''}`} key={r.key}>
          <Tick on={!!leaving[r.key]} label={leaving[r.key] ? `Keep "${r.title}" as still to reserve` : `Mark "${r.title}" as reserved`} onClick={() => linger(r.key, () => finishReserve(r))} />
          <button type="button" className="today-row-main" onClick={r.open}>
            <span className="today-row-time">{r.label}</span>
            <span className="today-row-text"><strong className={leaving[r.key] ? 'strike' : ''}>{r.title}</strong>{leaving[r.key] && <small className="muted">Reserved</small>}</span>
          </button>
          <ChevronRight size={16} className="muted" aria-hidden="true" />
        </div>
      ))}
      {toReserve.length > 4 && <button type="button" className="text-button" onClick={() => setPage('todos')}>See all {toReserve.length} in To-dos</button>}
    </section>
  );

  const stats = (
    <div className="today-stats">
      <Stat label="Still to pay" value={money(owed, base)} tone={owed > 0 ? 'owed' : ''} sub={owing.length ? `${owing.length} ${owing.length === 1 ? 'balance' : 'balances'} outstanding` : 'Nothing outstanding'} onClick={() => setPage('expenses')} />
      <Stat label="To-dos open" value={openTasks.length} tone={overdue ? 'danger' : ''} sub={overdue ? `${overdue} overdue` : openTasks[0] ? `Next: ${openTasks[0].title}` : 'All done'} onClick={() => setPage('todos')} />
    </div>
  );

  const budgetCard = (
    <button type="button" className="card today-progress" onClick={() => setPage('expenses')}>
      <span className="row between"><strong>Budget</strong><span className="muted tiny">{money(paid, base)} paid of {money(committed, base)}</span></span>
      <span className="progress dual"><span className="committed" style={{ width: pct(committed) }} /><span className="paid" style={{ width: pct(paid) }} /></span>
    </button>
  );

  return (
    <div className="stack today">
      {phase === 'during' && <>
        <div className="today-head">
          <span className="today-kicker">{shortDate(date)}, day {n} of {totalDays}</span>
          <h2>Today in {dayBase(trip, data, n)}</h2>
          {(dayTitle(data, n) !== `Day ${n}` || stay) && <span className="page-sub">{[dayTitle(data, n) !== `Day ${n}` ? dayTitle(data, n) : '', stay ? `Staying at ${stay.name}` : ''].filter(Boolean).join('. ')}</span>}
        </div>

        {now.length > 0 && (
          <section className="card today-list today-now">
            {now.map((a, i) => <PlanRow key={a.id} label={i === 0 ? 'Now' : ''} activity={a} onOpen={() => goDay(n)} />)}
          </section>
        )}

        {next ? (
          <section className="today-next">
            <div className="today-next-time"><span className="today-next-kicker">Up next</span><b>{clock(next.start_time)}</b></div>
            <div className="today-next-body">
              <button type="button" className="today-next-title" onClick={() => goDay(n)}>{next.title}</button>
              {(next.city_area || next.place || (next.kind === 'transport' && next.destination)) && <span className="today-next-sub">{next.city_area || next.place || `To ${next.destination}`}</span>}
              <NextNote key={next.id} text={next.notes} />
              {(hereHref || pinHref || plannedHref) && (
                <div className="today-next-links">
                  {hereHref && <a className="today-next-map" href={hereHref} target="_blank" rel="noopener noreferrer"><Navigation size={16} /> Go from here</a>}
                  {pinHref && <a className="today-next-map" href={pinHref} target="_blank" rel="noopener noreferrer"><MapPin size={16} /> Open in Maps</a>}
                  {plannedHref && <a className="today-next-route" href={plannedHref} target="_blank" rel="noopener noreferrer" aria-label={`Planned route from ${next.origin}`} title={`Planned route from ${next.origin}`}><Route size={19} /></a>}
                </div>
              )}
            </div>
          </section>
        ) : (
          <section className="card stack compact">
            <strong>{plan.length ? 'Nothing else timed today' : 'Nothing planned today'}</strong>
            <span className="muted tiny">{plan.length && !earlier ? 'That is the last timed stop.' : plan.length ? `${earlier} earlier ${earlier === 1 ? 'item' : 'items'} done.` : 'Add activities from the day page.'}</span>
            <div className="row end"><Btn onClick={() => goDay(n)}>Open today <ChevronRight size={15} /></Btn></div>
          </section>
        )}

        {rest.length > 0 && (
          <section className="card today-list">
            <div className="row between today-list-head"><h3>{next ? 'Rest of today' : 'Still open today'}</h3><button type="button" className="text-button" onClick={() => goDay(n)}>Full day <ChevronRight size={14} /></button></div>
            {rest.map(a => <PlanRow key={a.id} label={clock(a.start_time) === 'TBD' ? '' : clock(a.start_time)} activity={a} onOpen={() => goDay(n)} />)}
          </section>
        )}

        {tasksCard}
        {stats}
        {reserveCard}
        <Btn className="today-add" onClick={() => { setIntent('add-expense'); setPage('expenses'); }}><Plus size={16} /> Add expense</Btn>
      </>}

      {phase === 'before' && <>
        <div className="today-head">
          <span className="today-kicker">Departs {shortDate(trip.start_date)}</span>
          <h2>{toGo === 1 ? 'Leaving tomorrow' : `${toGo} days to go`}</h2>
          <span className="page-sub">Here is what still needs doing before you go.</span>
        </div>
        {discussCard}
        {tasksCard}
        {reserveCard}
        {stats}
        <button type="button" className="card today-progress" onClick={() => setPage('packing')}>
          <span className="row between"><strong>Packing</strong><span className="muted tiny">{data.packing_items.length ? `${packed} of ${data.packing_items.length} packed` : 'No items yet'}</span></span>
          <span className="progress"><span style={{ width: `${data.packing_items.length ? packed / data.packing_items.length * 100 : 0}%` }} /></span>
        </button>
        {budgetCard}
        <Btn className="today-add" onClick={() => setPage('overview')}>Open itinerary <ChevronRight size={15} /></Btn>
      </>}

      {phase === 'after' && <>
        <div className="today-head">
          <span className="today-kicker">Ended {shortDate(trip.end_date)}</span>
          <h2>Trip complete</h2>
          <span className="page-sub">A last look at what is still open.</span>
        </div>
        {tasksCard}
        {stats}
        {budgetCard}
        <Btn className="today-add" onClick={() => setPage('overview')}>Open itinerary <ChevronRight size={15} /></Btn>
      </>}
    </div>
  );
}
