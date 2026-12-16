import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal, MapPin, Route, X, Check } from 'lucide-react';
import { mapHref, directionsHref, clock, parseTime } from './lib.js';

export function Field({ label, children, help }) {
  return <label className="field"><span>{label}</span>{children}{help && <small className="muted">{help}</small>}</label>;
}

export function Btn({ children, kind = 'outline', className = '', ...rest }) {
  return <button type="button" className={`btn ${kind} ${className}`} {...rest}>{children}</button>;
}

// Page heading: the title and its action share a line; `sub` reports status underneath.
export function SectionTitle({ title, sub, action }) {
  return (
    <header className="page-head">
      <div className="page-head-row"><h2>{title}</h2>{action}</div>
      {sub && <p className="page-sub">{sub}</p>}
    </header>
  );
}

export function Select({ value, onChange, options, ...rest }) {
  return <select value={value ?? ''} onChange={e => onChange(e.target.value)} {...rest}>{options.map((o, i) => <option value={o.value} key={i}>{o.label}</option>)}</select>;
}

export function Choice({ value, onChange, list, placeholder = 'Select...' }) {
  return <Select value={value || ''} onChange={onChange} options={[{ value: '', label: placeholder }, ...list.map(x => ({ value: x.id, label: x.name }))]} />;
}

export function TimeEntry({ value, onChange }) {
  const [raw, setRaw] = useState(value && value !== false ? clock(value) : '');
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setRaw(value && value !== false ? clock(value) : '');
  }, [value]);

  const fmt = parseTime(raw);

  return (
    <div>
      <input
        inputMode="numeric"
        placeholder="930 for 09:30, blank if not set"
        value={raw}
        onFocus={() => { focused.current = true; }}
        onChange={e => { setRaw(e.target.value); onChange(parseTime(e.target.value)); }}
        onBlur={() => { focused.current = false; if (fmt !== false) setRaw(fmt || ''); }}
      />
      {fmt === false && <small className="danger">That is not a valid time</small>}
      {fmt !== false && raw.trim() !== '' && raw !== fmt && <small className="muted">Saved as {fmt}</small>}
    </div>
  );
}

export function Status({ activity }) {
  return (
    <span className="status-line">
      {activity.reservation_status === 'reserved' && <span className="flag good">Reserved</span>}
      {activity.reservation_status === 'to_reserve' && <span className="flag warning">To reserve</span>}
      {activity.action_needed && <span className="flag discuss">To discuss</span>}
    </span>
  );
}

// Route to a normal activity from the stop before. Sits beside MapButton, so a card can show both.
export function DirectionsButton({ activity }) {
  const href = directionsHref(activity);
  if (!href) return null;
  const label = `Directions to ${activity.title} from ${activity.origin}`;
  return <a className="icon-button" href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}><Route size={19} /></a>;
}

export function MapButton({ activity }) {
  const href = mapHref(activity);
  if (!href) return null;
  return <a className="icon-button" href={href} target="_blank" rel="noopener noreferrer" aria-label="Open in Google Maps" title="Open in Google Maps">{activity.kind === 'transport' ? <Route size={19} /> : <MapPin size={19} />}</a>;
}

// Sideways swipes on a phone. `onSwipe` gets 1 for a swipe left (forwards) and -1 for a swipe right (back).
// Ignored: mostly vertical moves, slow drags, swipes from the screen edge (the phone's own back gesture),
// rows that scroll sideways themselves, text fields, and any time an edit form is open.
export function useSwipe(onSwipe) {
  const start = useRef(null);
  return {
    onTouchStart: e => {
      const t = e.touches[0];
      const blocked = e.touches.length > 1 || t.clientX < 24 || t.clientX > window.innerWidth - 24
        || e.target.closest?.('.day-strip,input,textarea,select,.modal-backdrop') || document.querySelector('.inline-editor,.modal-backdrop');
      start.current = blocked ? null : { x: t.clientX, y: t.clientY, at: Date.now() };
    },
    onTouchMove: e => { if (e.touches.length > 1) start.current = null; },
    onTouchCancel: () => { start.current = null; },
    onTouchEnd: e => {
      const s = start.current, t = e.changedTouches[0];
      start.current = null;
      if (!s || !t) return;
      const dx = t.clientX - s.x, dy = t.clientY - s.y;
      if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 2 && Date.now() - s.at < 700) onSwipe(dx < 0 ? 1 : -1);
    }
  };
}

// Round tick for "mark this done" rows.
export function Tick({ on, label, ...rest }) {
  // "pop" plays only when the tick turns on while you watch, not for ticks already on at page load.
  const was = useRef(!!on);
  const [pop, setPop] = useState(false);
  useEffect(() => {
    if (on && !was.current) setPop(true);
    if (!on) setPop(false);
    was.current = !!on;
  }, [on]);
  return <button type="button" className={`tick ${on ? 'on' : ''} ${pop ? 'pop' : ''}`} role="checkbox" aria-checked={!!on} aria-label={label} title={label} {...rest}><Check size={15} strokeWidth={3.2} /></button>;
}

// For rows that leave the list once ticked. The row first shows its new state, then slides away,
// and only then is the change saved. Tapping again during that moment cancels it.
// Returns [phases, run]: phases[id] is 'held' or 'leaving'; run(id, commit) starts or cancels.
export function useLinger(hold = 950, leave = 280) {
  const [phases, setPhases] = useState({});
  const live = useRef({});     // id -> timer
  const waiting = useRef({});  // id -> commit function not yet run
  useEffect(() => () => {
    // Leaving the page early: save whatever was still waiting.
    Object.values(live.current).forEach(window.clearTimeout);
    Object.values(waiting.current).forEach(fn => { try { fn(); } catch {} });
  }, []);
  const drop = id => setPhases(p => { const n = { ...p }; delete n[id]; return n; });
  function run(id, commit) {
    if (id in waiting.current) {
      window.clearTimeout(live.current[id]);
      delete live.current[id]; delete waiting.current[id];
      drop(id);
      return;
    }
    waiting.current[id] = commit;
    setPhases(p => ({ ...p, [id]: 'held' }));
    live.current[id] = window.setTimeout(() => {
      setPhases(p => ({ ...p, [id]: 'leaving' }));
      live.current[id] = window.setTimeout(async () => {
        const fn = waiting.current[id];
        delete live.current[id]; delete waiting.current[id];
        try { await fn?.(); } finally { drop(id); }
      }, leave);
    }, hold);
  }
  return [phases, run];
}

// The "more" button. On phones the choices slide up as a sheet, like every other pop-up;
// on wider screens they open as a small menu that flips upward when there is no room below.
export function ActionMenu({ items, label = 'More actions', title }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('menu');
  const [up, setUp] = useState(false);
  const ref = useRef(null);
  const shown = items.filter(Boolean);

  function toggle() {
    if (open) { setOpen(false); return; }
    const phone = window.matchMedia('(max-width: 780px)').matches;
    setMode(phone ? 'sheet' : 'menu');
    if (!phone && ref.current) {
      const box = ref.current.getBoundingClientRect();
      setUp(window.innerHeight - box.bottom < shown.length * 44 + 24 && box.top > window.innerHeight - box.bottom);
    }
    setOpen(true);
  }

  useEffect(() => {
    if (!open || mode !== 'menu') return;
    const close = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open, mode]);

  const choose = i => { setOpen(false); i.onClick(); };

  return (
    <div className="menu-anchor" ref={ref}>
      <button type="button" className="icon-button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={toggle}><MoreHorizontal size={21} /></button>
      {open && mode === 'menu' && (
        <div className={`floating-menu ${up ? 'up' : ''}`} role="menu">
          {shown.map((i, k) => <button type="button" role="menuitem" className={i.danger ? 'danger' : ''} key={k} onClick={() => choose(i)}>{i.icon}{i.label}</button>)}
        </div>
      )}
      {open && mode === 'sheet' && createPortal(
        <Modal title={title || label} onClose={() => setOpen(false)}>
          <div className="stack compact more-list menu-sheet" role="menu">
            {shown.map((i, k) => <button type="button" role="menuitem" className={i.danger ? 'danger' : ''} key={k} onClick={() => choose(i)}>{i.icon}<span>{i.label}</span></button>)}
          </div>
        </Modal>,
        document.body
      )}
    </div>
  );
}

export function DayPicker({ trip, selected, onChange, dayTitle }) {
  const { dayCount, shortDate, offsetDate } = dayTitle;
  return <Select value={String(selected)} onChange={v => onChange(Number(v))} options={Array.from({ length: dayCount(trip) }, (_, i) => ({ value: String(i + 1), label: `Day ${i + 1} · ${shortDate(offsetDate(trip.start_date, i))}${dayTitle.title ? ` · ${dayTitle.title(i + 1)}` : ''}` }))} />;
}

// Open pop-ups, oldest first. Only the top one answers Escape; the page behind stays still while any is open.
const openModals = [];
export function Modal({ title, children, onClose, wide = false }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const token = {};
    openModals.push(token);
    document.body.style.overflow = 'hidden';
    const esc = e => { if (e.key === 'Escape' && openModals[openModals.length - 1] === token) closeRef.current(); };
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('keydown', esc);
      openModals.splice(openModals.indexOf(token), 1);
      if (!openModals.length) document.body.style.overflow = '';
    };
  }, []);
  return (
    <div className="modal-backdrop" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header><h3>{title}</h3><Btn kind="ghost" aria-label="Close" onClick={onClose}><X size={20} /></Btn></header>
        {children}
      </div>
    </div>
  );
}

export function Empty({ text, action }) {
  return <div className="empty"><p>{text}</p>{action}</div>;
}

export function ConfirmDelete({ name, onConfirm, onCancel }) {
  return <div className="confirm"><strong>Delete {name}?</strong><div className="row end"><Btn onClick={onCancel}>Cancel</Btn><Btn kind="danger-button" onClick={onConfirm}>Delete</Btn></div></div>;
}

export function Progress({ done, total }) {
  return <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total || 0} aria-valuenow={done || 0}><div style={{ width: `${total ? Math.min(100, done / total * 100) : 0}%` }} /></div>;
}

export function ToolbarCount({ done, total }) {
  return <span className="muted tiny">{done} / {total}</span>;
}

// In-app replacement for the browser's confirm box. `await confirmAsk('Delete X?')` resolves true or false.
let askHandler = null;
export function confirmAsk(message, { detail = '', confirmLabel = 'Delete', danger = true } = {}) {
  if (!askHandler) return Promise.resolve(window.confirm(message));
  return new Promise(resolve => askHandler({ message, detail, confirmLabel, danger, resolve }));
}
export function ConfirmHost() {
  const [ask, setAsk] = useState(null);
  useEffect(() => { askHandler = setAsk; return () => { askHandler = null; }; }, []);
  if (!ask) return null;
  const answer = ok => { ask.resolve(ok); setAsk(null); };
  return (
    <Modal title={ask.message} onClose={() => answer(false)}>
      <div className="stack">
        {ask.detail && <p className="muted">{ask.detail}</p>}
        <div className="row end">
          <Btn onClick={() => answer(false)}>Cancel</Btn>
          <Btn kind={ask.danger ? 'danger-button' : 'primary'} onClick={() => answer(true)}>{ask.confirmLabel}</Btn>
        </div>
      </div>
    </Modal>
  );
}

export function Icons() { return null; }
