import React, { useState } from 'react';
import { Plus, Pencil, Trash2, EyeOff, Eye, ExternalLink, CheckCircle2, Circle, CalendarDays } from 'lucide-react';
import { shortDate, dayTitle, tripDays } from './lib.js';
import { Btn, Field, SectionTitle, Select, Empty, Progress } from './ui.jsx';

const blank = { title: '', notes: '', due_date: '', assignee_id: '', linked_day: '', linked_activity_id: '', completed: false };

export function Todos(ctx) {
  const { data, trip, save, remove, goDay, setPage, refresh, toast } = ctx;
  const [filter, setFilter] = useState('open');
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

  async function changeAuto(t, checked) {
    const col = t.source === 'activity' ? 'activities' : 'stays';
    const ok = await save(col, { reservation_status: checked ? 'reserved' : 'to_reserve' }, t.id);
    if (ok) toast(checked ? 'Marked Reserved in source record.' : 'Reservation reopened in source record.');
  }

  async function savePref(t, patch) {
    const table = t.source === 'activity' ? 'reservation_task_prefs' : 'stay_reservation_task_prefs';
    const key = t.source === 'activity' ? 'activity_id' : 'stay_id';
    const { supabase } = await import('./lib.js');
    const row = { trip_id: trip.id, [key]: t.id, assignee_id: t.pref?.assignee_id || null, due_date: t.pref?.due_date || null, notes: t.pref?.notes || '', hidden: !!t.pref?.hidden, ...patch };
    const { error } = await supabase.from(table).upsert(row, { onConflict: key });
    if (error) toast(error.message); else await refresh();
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

  const filters = [{ id: 'open', label: 'Open' }, { id: 'all', label: 'All' }, { id: 'done', label: 'Completed' }, { id: 'hidden', label: 'Hidden' }];

  return (
    <div className="stack spacious">
      <SectionTitle title="Trip To-dos" sub="Manual tasks + automatically linked reservation reminders" action={<Btn kind="primary" onClick={() => beginTask(null)}><Plus size={16} /> Add task</Btn>} />

      <div className="card" style={{ padding: '12px 16px' }}>
        <div className="row between">
          <strong>{completed} of {total} completed</strong>
          <span className="muted tiny">Hidden reservation tasks excluded</span>
        </div>
        <Progress done={completed} total={total} />
      </div>

      <div className="tab-row">
        {filters.map(f => (
          <button key={f.id} className={filter === f.id ? 'active' : ''} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>

      {/* Manual Task Creator / Editor Modal Card */}
      {editing && (
        <div className="card stack">
          <h3>{editing === 'new' ? 'Add task' : 'Edit task'}</h3>
          <Field label="Task"><input autoFocus={editing === 'new'} value={draft.title} onChange={e => setDraft(p => ({ ...p, title: e.target.value }))} /></Field>
          <Field label="Notes"><textarea rows="3" value={draft.notes} onChange={e => setDraft(p => ({ ...p, notes: e.target.value }))} /></Field>
          <div className="form-grid">
            <Field label="Due date"><input type="date" value={draft.due_date} onChange={e => setDraft(p => ({ ...p, due_date: e.target.value }))} /></Field>
            <Field label="Assignee (optional)"><Select value={draft.assignee_id} onChange={x => setDraft(p => ({ ...p, assignee_id: x }))} options={assigneeOptions} /></Field>
          </div>
          <Field label="Linked activity (navigation only)" help="Completing a manual task never changes an activity's reservation or Action needed flag.">
            <Select value={draft.linked_activity_id} onChange={v => setDraft(p => ({ ...p, linked_activity_id: v, linked_day: '' }))} options={[{ value: '', label: 'None' }, ...data.activities.filter(a => a.day_number !== null).map(a => ({ value: a.id, label: `Day ${a.day_number} · ${a.title}` }))]} />
          </Field>
          {!draft.linked_activity_id && (
            <Field label="Or link to day">
              <Select value={String(draft.linked_day || '')} onChange={v => setDraft(p => ({ ...p, linked_day: v }))} options={[{ value: '', label: 'No day' }, ...tripDays(trip).map(d => ({ value: String(d.n), label: `Day ${d.n} · ${dayTitle(data, d.n)}` }))]} />
            </Field>
          )}
          <div className="row end">
            <Btn onClick={() => setEditing(null)}>Cancel</Btn>
            <Btn kind="primary" disabled={!draft.title.trim()} onClick={commitTask}>Save task</Btn>
          </div>
        </div>
      )}

      {/* Reservation Reminders Section */}
      {visibleAuto.length > 0 && (
        <div className="stack compact">
          <h3>From reservations</h3>
          {visibleAuto.map(t => (
            <article key={t.key} className="card stack compact" style={{ padding: '12px 14px' }}>
              <div className="row between align-start" style={{ gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: 1 }}>
                  <button
                    type="button"
                    disabled={filter === 'hidden'}
                    onClick={() => changeAuto(t, !t.done)}
                    style={{ background: 'none', border: 'none', padding: 0, cursor: filter === 'hidden' ? 'default' : 'pointer', display: 'flex', alignItems: 'center', marginTop: '2px' }}
                    title={t.done ? "Mark incomplete" : "Mark reserved"}
                  >
                    {t.done ? (
                      <CheckCircle2 size={20} style={{ color: '#16a34a', flexShrink: 0 }} />
                    ) : (
                      <Circle size={20} style={{ color: '#cbd5e1', flexShrink: 0 }} />
                    )}
                  </button>

                  <div style={{ flex: 1 }}>
                    <button
                      type="button"
                      onClick={() => editAuto === t.key ? setEditAuto(null) : beginAuto(t)}
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', display: 'block', width: '100%' }}
                      title="Tap title to edit details"
                    >
                      <strong className={t.done ? 'strike' : ''} style={{ fontSize: '0.95rem', color: '#1e293b' }}>
                        {t.title}
                      </strong>
                    </button>

                    <p className="muted tiny" style={{ marginTop: '2px' }}>
                      {t.source === 'activity' ? `Day ${t.day_number} · ${t.row.title}` : `Accommodation · ${t.row.base_city}`}
                    </p>
                    {t.pref?.due_date && <p className="muted tiny">Due: {shortDate(t.pref.due_date)}</p>}
                    {t.pref?.assignee_id && <p className="muted tiny">Assigned: {nameOf(t.pref.assignee_id)}</p>}
                    {t.pref?.notes && <p className="muted small clamp">{t.pref.notes}</p>}
                  </div>
                </div>

                <div className="row compact align-center">
                  {filter === 'hidden' ? (
                    <Btn kind="ghost" onClick={() => savePref(t, { hidden: false })} title="Restore task">
                      <Eye size={16} />
                    </Btn>
                  ) : (
                    <>
                      <Btn
                        kind="ghost"
                        title={t.source === 'activity' ? `Open Day ${t.day_number}` : 'Open Accommodation info'}
                        onClick={() => { if (t.source === 'activity') goDay(t.day_number); else setPage('info'); }}
                      >
                        <ExternalLink size={16} />
                      </Btn>
                      <Btn
                        kind="ghost"
                        title="Hide task"
                        onClick={() => savePref(t, { hidden: true })}
                      >
                        <EyeOff size={16} />
                      </Btn>
                    </>
                  )}
                </div>
              </div>

              {/* Inline Editor for Reservation Details */}
              {editAuto === t.key && (
                <div className="inline-editor stack" style={{ background: '#f8fafc', padding: '12px', borderRadius: '8px', marginTop: '8px', border: '1px solid #e2e8f0' }}>
                  <h4 style={{ margin: 0, fontSize: '0.9rem' }}>Reservation reminder details</h4>
                  <div className="form-grid">
                    <Field label="Due date"><input type="date" value={autoDraft.due_date} onChange={e => setAutoDraft(p => ({ ...p, due_date: e.target.value }))} /></Field>
                    <Field label="Assignee"><Select value={autoDraft.assignee_id} onChange={x => setAutoDraft(p => ({ ...p, assignee_id: x }))} options={assigneeOptions} /></Field>
                  </div>
                  <Field label="Task notes"><textarea rows="2" value={autoDraft.notes} onChange={e => setAutoDraft(p => ({ ...p, notes: e.target.value }))} /></Field>
                  <div className="row end">
                    <Btn onClick={() => setEditAuto(null)}>Cancel</Btn>
                    <Btn kind="primary" onClick={() => commitAuto(t)}>Save</Btn>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Manual Tasks Section */}
      {visibleManual.length > 0 && (
        <div className="stack compact">
          <h3>Manual tasks</h3>
          {visibleManual.map(t => (
            <article className="card stack compact" key={t.id} style={{ padding: '12px 14px' }}>
              <div className="row between align-start" style={{ gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: 1 }}>
                  <button
                    type="button"
                    onClick={() => save('tasks', { completed: !t.completed }, t.id)}
                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', marginTop: '2px' }}
                    title={t.completed ? "Mark incomplete" : "Mark completed"}
                  >
                    {t.completed ? (
                      <CheckCircle2 size={20} style={{ color: '#16a34a', flexShrink: 0 }} />
                    ) : (
                      <Circle size={20} style={{ color: '#cbd5e1', flexShrink: 0 }} />
                    )}
                  </button>

                  <div style={{ flex: 1 }}>
                    <button
                      type="button"
                      onClick={() => beginTask(t)}
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', display: 'block', width: '100%' }}
                      title="Tap title to edit task"
                    >
                      <strong className={t.completed ? 'strike' : ''} style={{ fontSize: '0.95rem', color: '#1e293b' }}>
                        {t.title}
                      </strong>
                    </button>

                    {t.notes && <p className="muted small clamp" style={{ marginTop: '2px' }}>{t.notes}</p>}
                    {t.due_date && <p className="muted tiny">Due {shortDate(t.due_date)}</p>}
                    {t.assignee_id && <p className="muted tiny">Assigned: {nameOf(t.assignee_id)}</p>}
                  </div>
                </div>

                <div className="row compact align-center">
                  {(t.linked_activity_id || t.linked_day) && (
                    <Btn
                      kind="ghost"
                      title="Open linked itinerary day"
                      onClick={() => {
                        const source = data.activities.find(a => a.id === t.linked_activity_id);
                        goDay(source?.day_number || t.linked_day);
                      }}
                    >
                      <ExternalLink size={16} />
                    </Btn>
                  )}
                  <Btn
                    kind="ghost"
                    title="Edit task"
                    onClick={() => beginTask(t)}
                  >
                    <Pencil size={16} />
                  </Btn>
                  <Btn
                    kind="ghost"
                    title="Delete task"
                    onClick={() => {
                      if (window.confirm(`Delete "${t.title}"?`)) remove('tasks', t);
                    }}
                  >
                    <Trash2 size={16} style={{ color: '#ef4444' }} />
                  </Btn>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {!visibleAuto.length && !visibleManual.length && <Empty text={filter === 'open' ? 'Nothing left to do here.' : 'No tasks in this filter.'} />}
      <p className="muted tiny">Reservation to-dos synchronise both ways. “Action needed” stays a visual itinerary flag; manual To-dos are independent even if linked to a day.</p>
    </div>
  );
}
