import React, { useState } from 'react';
import { Plus, Pencil, Trash2, EyeOff, Eye, CalendarDays } from 'lucide-react';
import { shortDate, dayTitle, tripDays, offsetDate, toDiscuss, firstLine } from './lib.js';
import { Btn, Field, SectionTitle, Select, Empty, Progress, Modal, Tick, ActionMenu, confirmAsk, useLinger } from './ui.jsx';

const blank = { title: '', notes: '', due_date: '', assignee_id: '', linked_day: '', linked_activity_id: '', completed: false };

export function Todos(ctx) {
  const { data, trip, save, remove, goDay, setPage, refresh, toast } = ctx;
  const [filter, setFilter] = useState('open');
  // In the Open and Done filters a ticked row leaves the list, so it lingers first.
  const [leaving, linger] = useLinger();
  const toggle = (key, commit) => filter === 'all' ? commit() : linger(key, commit);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(blank);
  const [editAuto, setEditAuto] = useState(null);
  const [autoDraft, setAutoDraft] = useState(null);

  const assigneeOptions = [{ value: '', label: 'Unassigned' }, ...data.travelers.map(p => ({ value: p.id, label: p.name }))];
  const nameOf = id => data.travelers.find(p => p.id === id)?.name || '';

  const auto = [
    ...data.activities.filter(a => a.day_number !== null && a.reservation_status !== 'none').map(a => ({
      key: `a-${a.id}`,
      row: a,
      source: 'activity',
      id: a.id,
      title: `Reserve ${a.title}`,
      done: a.reservation_status === 'reserved',
      day_number: a.day_number,
      pref: data.reservation_task_prefs.find(p => p.activity_id === a.id),
      status: a.reservation_status
    })),
    ...data.stays.filter(s => s.reservation_status !== 'none').map(s => ({
      key: `s-${s.id}`,
      row: s,
      source: 'stay',
      id: s.id,
      title: `Reserve ${s.name}`,
      done: s.reservation_status === 'reserved',
      pref: data.stay_reservation_task_prefs.find(p => p.stay_id === s.id),
      status: s.reservation_status
    }))
  ];

  const visibleAuto = auto.filter(t => filter === 'hidden' ? t.pref?.hidden : !t.pref?.hidden && (filter === 'all' || (filter === 'open' && !t.done) || (filter === 'done' && t.done)));
  const visibleManual = data.tasks.filter(t => filter !== 'hidden' && (filter === 'all' || (filter === 'open' && !t.completed) || (filter === 'done' && t.completed)));
  const normalAuto = auto.filter(t => !t.pref?.hidden);
  const total = normalAuto.length + data.tasks.length;
  const completed = normalAuto.filter(x => x.done).length + data.tasks.filter(x => x.completed).length;

  const discuss = filter === 'open' || filter === 'all' ? toDiscuss(data) : [];
  async function decided(a) {
    if (await save('activities', { action_needed: false }, a.id)) toast(`Decided: ${a.title}`, 'info', { label: 'Undo', run: () => save('activities', { action_needed: true }, a.id) });
  }

  async function changeAuto(t, checked) {
    const col = t.source === 'activity' ? 'activities' : 'stays';
    const ok = await save(col, { reservation_status: checked ? 'reserved' : 'to_reserve' }, t.id);
    if (ok) toast(checked ? 'Marked as reserved.' : 'Marked as still to reserve.');
  }

  async function savePref(t, patch) {
    const table = t.source === 'activity' ? 'reservation_task_prefs' : 'stay_reservation_task_prefs';
    const key = t.source === 'activity' ? 'activity_id' : 'stay_id';
    const { supabase } = await import('./lib.js');
    const row = { trip_id: trip.id, [key]: t.id, assignee_id: t.pref?.assignee_id || null, due_date: t.pref?.due_date || null, notes: t.pref?.notes || '', hidden: !!t.pref?.hidden, ...patch };
    const { error } = await supabase.from(table).upsert(row, { onConflict: key });
    if (error) toast(error.message,'error'); else await refresh();
  }

  function beginTask(t) {
    setEditing(t?.id || 'new');
    setDraft(t ? { ...t, due_date: t.due_date || '', assignee_id: t.assignee_id || '', linked_activity_id: t.linked_activity_id || '', linked_day: t.linked_day || '' } : { ...blank });
    setEditAuto(null);
  }

  async function commitTask() {
    if (!draft.title.trim()) return;
    const payload = { title: draft.title.trim(), notes: draft.notes || '', due_date: draft.due_date || null, assignee_id: draft.assignee_id || null, linked_day: draft.linked_day ? Number(draft.linked_day) : null, linked_activity_id: draft.linked_activity_id || null, completed: !!draft.completed };
    if (await save('tasks', payload, editing === 'new' ? null : editing)) setEditing(null);
  }

  function beginAuto(t) {
    setEditAuto(t.key);
    setAutoDraft({ due_date: t.pref?.due_date || '', assignee_id: t.pref?.assignee_id || '', notes: t.pref?.notes || '' });
    setEditing(null);
  }

  async function commitAuto(t) {
    await savePref(t, { due_date: autoDraft.due_date || null, assignee_id: autoDraft.assignee_id || null, notes: autoDraft.notes || '' });
    setEditAuto(null);
  }

  const filters = [{ id: 'open', label: 'Open' }, { id: 'all', label: 'All' }, { id: 'done', label: 'Done' }, { id: 'hidden', label: 'Hidden' }];
  const today = new Date().toISOString().slice(0, 10);
  const due = d => d < today ? <span className="danger">Overdue since {shortDate(d)}</span> : <span>Due {shortDate(d)}</span>;

  return (
    <div className="stack spacious page-narrow">
      <div className="summary-line">
        <SectionTitle title="To-dos" sub={`${completed} of ${total} done`} action={<Btn kind="primary" onClick={() => beginTask(null)}><Plus size={17} /> Add to-do</Btn>} />
        <Progress done={completed} total={total} />
      </div>

      <div className="tab-row" role="tablist" aria-label="Filter to-dos">
        {filters.map(f => (
          <button key={f.id} role="tab" aria-selected={filter === f.id} className={filter === f.id ? 'active' : ''} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>

      {discuss.length > 0 && (
        <section className="stack compact">
          <h3 className="group-label">To discuss</h3>
          <div className="group todo-group">
            {discuss.map(a => {
              const key = `d-${a.id}`;
              return (
                <div className={`group-row top ${leaving[key] ? `row-${leaving[key]}` : ''}`} key={key}>
                  <Tick on={!!leaving[key]} label={leaving[key] ? `Keep "${a.title}" to discuss` : `Mark "${a.title}" as decided`} onClick={() => linger(key, () => decided(a))} />
                  <button type="button" className="row-main" onClick={() => a.day_number ? goDay(a.day_number) : setPage('ideas')} title={a.day_number ? `Open Day ${a.day_number}` : 'Open Ideas'}>
                    <strong className={leaving[key] ? 'strike' : ''}>{a.title}</strong>
                    {firstLine(a.notes) && <span className="muted small clamp">{firstLine(a.notes)}</span>}
                    <span className="todo-meta"><span>{a.day_number ? `Day ${a.day_number}, ${shortDate(offsetDate(trip.start_date, a.day_number - 1))}` : 'Idea, no day yet'}</span></span>
                  </button>
                </div>
              );
            })}
          </div>
          <p className="muted tiny">Tick one once you have decided. The activity stays in the itinerary.</p>
        </section>
      )}

      {visibleManual.length > 0 && (
        <section className="stack compact">
          <h3 className="group-label">Your to-dos</h3>
          <div className="group todo-group">
            {visibleManual.map(t => {
              const linkedDay = data.activities.find(a => a.id === t.linked_activity_id)?.day_number || t.linked_day;
              return (
                <div className={`group-row top ${leaving[t.id] ? `row-${leaving[t.id]} ${t.completed ? 'undo' : ''}` : ''}`} key={t.id}>
                  <Tick on={leaving[t.id] ? !t.completed : t.completed} label={t.completed ? `Mark "${t.title}" as not done` : `Mark "${t.title}" as done`} onClick={() => toggle(t.id, () => save('tasks', { completed: !t.completed }, t.id))} />
                  <button type="button" className="row-main" onClick={() => beginTask(t)} title="Edit to-do">
                    <strong className={(leaving[t.id] ? !t.completed : t.completed) ? 'strike' : ''}>{t.title}</strong>
                    {t.notes && <span className="muted small clamp">{t.notes}</span>}
                    {(t.due_date || t.assignee_id) && (
                      <span className="todo-meta">
                        {t.due_date && (t.completed ? <span>Due {shortDate(t.due_date)}</span> : due(t.due_date))}
                        {t.assignee_id && <span>{nameOf(t.assignee_id)}</span>}
                      </span>
                    )}
                  </button>
                  <div className="row-actions">
                    <ActionMenu label={`Options for "${t.title}"`} title={t.title} items={[
                      { label: 'Edit', icon: <Pencil size={16} />, onClick: () => beginTask(t) },
                      linkedDay ? { label: `Open Day ${linkedDay}`, icon: <CalendarDays size={16} />, onClick: () => goDay(linkedDay) } : null,
                      { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onClick: async () => { if (await confirmAsk(`Delete "${t.title}"?`)) remove('tasks', t); } }
                    ]} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {visibleAuto.length > 0 && (
        <section className="stack compact">
          <h3 className="group-label">{filter === 'hidden' ? 'Hidden reservations' : 'Reservations to make'}</h3>
          <div className="group todo-group">
            {visibleAuto.map(t => (
              <React.Fragment key={t.key}>
                <div className={`group-row top ${leaving[t.key] ? `row-${leaving[t.key]} ${t.done ? 'undo' : ''}` : ''}`}>
                  <Tick on={leaving[t.key] ? !t.done : t.done} disabled={filter === 'hidden'} label={t.done ? `Mark "${t.row.title || t.row.name}" as not reserved` : `Mark "${t.row.title || t.row.name}" as reserved`} onClick={() => toggle(t.key, () => changeAuto(t, !t.done))} />
                  <button type="button" className="row-main" onClick={() => editAuto === t.key ? setEditAuto(null) : beginAuto(t)} title="Add a due date, person or note">
                    <strong className={(leaving[t.key] ? !t.done : t.done) ? 'strike' : ''}>{t.title}</strong>
                    <span className="todo-meta">
                      <span>{t.source === 'activity' ? `Day ${t.day_number}` : `Stay in ${t.row.base_city}`}</span>
                      {t.pref?.due_date && (t.done ? <span>Due {shortDate(t.pref.due_date)}</span> : due(t.pref.due_date))}
                      {t.pref?.assignee_id && <span>{nameOf(t.pref.assignee_id)}</span>}
                    </span>
                    {t.pref?.notes && <span className="muted small clamp">{t.pref.notes}</span>}
                  </button>
                  <div className="row-actions">
                    {filter === 'hidden' ? (
                      <Btn kind="ghost" onClick={() => savePref(t, { hidden: false })}><Eye size={17} /> Show</Btn>
                    ) : (
                      <ActionMenu label={`Options for "${t.title}"`} title={t.title} items={[
                        { label: t.source === 'activity' ? `Open Day ${t.day_number}` : 'Open accommodation', icon: <CalendarDays size={16} />, onClick: () => { if (t.source === 'activity') goDay(t.day_number); else setPage('info'); } },
                        { label: 'Due date, person, note', icon: <Pencil size={16} />, onClick: () => beginAuto(t) },
                        { label: 'Hide from this list', icon: <EyeOff size={16} />, onClick: () => savePref(t, { hidden: true }) }
                      ]} />
                    )}
                  </div>
                </div>
                {editAuto === t.key && (
                  <div className="inline-editor stack">
                    <div className="form-grid">
                      <Field label="Due date"><input type="date" value={autoDraft.due_date} onChange={e => setAutoDraft(p => ({ ...p, due_date: e.target.value }))} /></Field>
                      <Field label="Who is booking it"><Select value={autoDraft.assignee_id} onChange={x => setAutoDraft(p => ({ ...p, assignee_id: x }))} options={assigneeOptions} /></Field>
                    </div>
                    <Field label="Note"><textarea rows="2" value={autoDraft.notes} onChange={e => setAutoDraft(p => ({ ...p, notes: e.target.value }))} /></Field>
                    <div className="row end">
                      <Btn onClick={() => setEditAuto(null)}>Cancel</Btn>
                      <Btn kind="primary" onClick={() => commitAuto(t)}>Save</Btn>
                    </div>
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
          <p className="muted tiny">Ticking one marks the activity or stay as reserved in the itinerary.</p>
        </section>
      )}

      {!visibleAuto.length && !visibleManual.length && !discuss.length && (
        <Empty
          text={filter === 'open' ? 'Nothing left to do.' : filter === 'hidden' ? 'No hidden reservations.' : 'Nothing here yet.'}
          action={filter !== 'hidden' ? <Btn onClick={() => beginTask(null)}><Plus size={16} /> Add to-do</Btn> : null}
        />
      )}

      {editing && (
        <Modal title={editing === 'new' ? 'Add to-do' : 'Edit to-do'} onClose={() => setEditing(null)}>
          <div className="stack">
            <Field label="What needs doing?"><input autoFocus={editing === 'new'} value={draft.title} onChange={e => setDraft(p => ({ ...p, title: e.target.value }))} /></Field>
            <Field label="Notes"><textarea rows="3" value={draft.notes} onChange={e => setDraft(p => ({ ...p, notes: e.target.value }))} /></Field>
            <div className="form-grid">
              <Field label="Due date"><input type="date" value={draft.due_date} onChange={e => setDraft(p => ({ ...p, due_date: e.target.value }))} /></Field>
              <Field label="Who is doing it"><Select value={draft.assignee_id} onChange={x => setDraft(p => ({ ...p, assignee_id: x }))} options={assigneeOptions} /></Field>
            </div>
            <Field label="Linked activity" help="Only a shortcut to that day. Ticking the to-do does not change the activity.">
              <Select value={draft.linked_activity_id} onChange={v => setDraft(p => ({ ...p, linked_activity_id: v, linked_day: '' }))} options={[{ value: '', label: 'None' }, ...data.activities.filter(a => a.day_number !== null).map(a => ({ value: a.id, label: `Day ${a.day_number}: ${a.title}` }))]} />
            </Field>
            {!draft.linked_activity_id && (
              <Field label="Or link to a day">
                <Select value={String(draft.linked_day || '')} onChange={v => setDraft(p => ({ ...p, linked_day: v }))} options={[{ value: '', label: 'No day' }, ...tripDays(trip).map(d => ({ value: String(d.n), label: dayTitle(data, d.n) === `Day ${d.n}` ? `Day ${d.n}` : `Day ${d.n}: ${dayTitle(data, d.n)}` }))]} />
              </Field>
            )}
            <div className="row end">
              <Btn onClick={() => setEditing(null)}>Cancel</Btn>
              <Btn kind="primary" disabled={!draft.title.trim()} onClick={commitTask}>Save to-do</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
