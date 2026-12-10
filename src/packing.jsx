import React, { useState } from 'react';
import { Plus, Trash2, Users, FolderPlus, Luggage, CheckCircle2, Circle, ChevronDown, ChevronUp } from 'lucide-react';
import { Btn, Field, SectionTitle, Modal, Progress, Empty } from './ui.jsx';

export function Packing(ctx) {
  const { data, save, saveMany, remove, toast } = ctx;

  const [activeTab, setActiveTab] = useState('all'); // 'all' | traveler.id | 'shared' | 'by_bag'
  const [collapsedCards, setCollapsedCards] = useState({});

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newCatModalOpen, setNewCatModalOpen] = useState(false);
  const [newBagModalOpen, setNewBagModalOpen] = useState(false);

  // Add Item Form State
  const [name, setName] = useState('');
  const [catId, setCatId] = useState('');
  const [bagId, setBagId] = useState('');
  const [isShared, setIsShared] = useState(false);
  const [selectedTravelerIds, setSelectedTravelerIds] = useState([]);
  const [responsibleId, setResponsibleId] = useState('');
  const [notes, setNotes] = useState('');

  // Creation States
  const [newCatName, setNewCatName] = useState('');
  const [newBagName, setNewBagName] = useState('');

  const cats = [...data.packing_categories].sort((a, b) => a.position - b.position);
  const bags = data.packing_bags || [];
  const travelers = data.travelers || [];

  const whom = id => travelers.find(p => p.id === id)?.name || 'Shared';
  const bagNameOf = id => bags.find(b => b.id === id)?.name || 'Unassigned';

  const toggleCard = id => setCollapsedCards(prev => ({ ...prev, [id]: !prev[id] }));

  // Open Add Modal
  function openAddModal(defaultOwnerId = null, defaultBagId = null) {
    setName('');
    setCatId(cats[0]?.id || '');
    setBagId(defaultBagId || '');
    if (defaultOwnerId === 'shared') {
      setIsShared(true);
      setSelectedTravelerIds([]);
      setResponsibleId('');
    } else {
      setIsShared(false);
      setSelectedTravelerIds(defaultOwnerId ? [defaultOwnerId] : travelers.map(t => t.id));
      setResponsibleId('');
    }
    setNotes('');
    setAddModalOpen(true);
  }

  async function handleAddItem(e) {
    if (e) e.preventDefault();
    if (!name.trim() || !catId) return;

    const baseData = {
      name: name.trim(),
      category_id: catId,
      bag_id: bagId || null,
      notes: notes.trim(),
      quantity: 1,
      packed: false
    };

    if (isShared) {
      const ok = await save('packing_items', {
        ...baseData,
        owner_id: null,
        responsible_id: responsibleId || null
      });
      if (ok) { setAddModalOpen(false); toast('Shared item added.'); }
    } else {
      if (selectedTravelerIds.length === 0) {
        toast('Select at least one person.');
        return;
      }
      const payload = selectedTravelerIds.map(tId => ({
        ...baseData,
        owner_id: tId,
        responsible_id: null
      }));
      const ok = await saveMany('packing_items', payload);
      if (ok) { setAddModalOpen(false); toast('Items added to packing list.'); }
    }
  }

  async function handleAddCategory() {
    if (!newCatName.trim()) return;
    const ok = await save('packing_categories', { name: newCatName.trim(), position: cats.length });
    if (ok) { setNewCatModalOpen(false); setNewCatName(''); toast('Category created.'); }
  }

  async function handleDeleteCategory(cat) {
    const catItems = data.packing_items.filter(i => i.category_id === cat.id);
    if (window.confirm(`Delete category "${cat.name}"${catItems.length ? ` and its ${catItems.length} item(s)` : ''}?`)) {
      for (const item of catItems) {
        await remove('packing_items', item, { allowUndo: false });
      }
      await remove('packing_categories', cat);
      toast(`Category "${cat.name}" deleted.`);
    }
  }

  async function handleAddBag() {
    if (!newBagName.trim()) return;
    const ok = await save('packing_bags', { name: newBagName.trim() });
    if (ok) { setNewBagName(''); toast('Bag created.'); }
  }

  async function handleDeleteBag(bag) {
    if (window.confirm(`Delete bag "${bag.name}"? Items assigned to it will become unassigned.`)) {
      const assignedItems = data.packing_items.filter(i => i.bag_id === bag.id);
      for (const item of assignedItems) {
        await save('packing_items', { bag_id: null }, item.id);
      }
      await remove('packing_bags', bag);
      toast(`Bag "${bag.name}" deleted.`);
    }
  }

  const displayPeople = travelers.filter(t => activeTab === 'all' || activeTab === t.id);
  const showSharedCard = activeTab === 'all' || activeTab === 'shared';
  const showBagCards = activeTab === 'by_bag';

  const totalItems = data.packing_items.length;
  const totalPacked = data.packing_items.filter(i => i.packed).length;

  return (
    <div className="stack spacious" style={{ position: 'relative', paddingBottom: '60px' }}>
      <SectionTitle
        title="Packing List"
        sub="Personal cards for each family member with checkboxes, categories and bag tracking"
        action={
          <Btn kind="primary" onClick={() => openAddModal()}>
            <Plus size={16} /> Add Item
          </Btn>
        }
      />

      {/* Filter Pill Row & Quick Action Buttons */}
      <div className="row wrap between align-center" style={{ gap: '8px' }}>
        <div className="filter-pills-bar" style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px', WebkitOverflowScrolling: 'touch', flex: 1 }}>
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            style={{
              padding: '6px 14px',
              borderRadius: '20px',
              fontSize: '0.82rem',
              fontWeight: '600',
              border: activeTab === 'all' ? '1px solid #2e5b97' : '1px solid #dfe5ed',
              background: activeTab === 'all' ? '#eaf2fd' : '#ffffff',
              color: activeTab === 'all' ? '#2e5b97' : '#475569',
              cursor: 'pointer'
            }}
          >
            All Cards
          </button>
          {travelers.map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              style={{
                padding: '6px 14px',
                borderRadius: '20px',
                fontSize: '0.82rem',
                fontWeight: '600',
                border: activeTab === t.id ? '1px solid #2e5b97' : '1px solid #dfe5ed',
                background: activeTab === t.id ? '#eaf2fd' : '#ffffff',
                color: activeTab === t.id ? '#2e5b97' : '#475569',
                cursor: 'pointer'
              }}
            >
              {t.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setActiveTab('shared')}
            style={{
              padding: '6px 14px',
              borderRadius: '20px',
              fontSize: '0.82rem',
              fontWeight: '600',
              border: activeTab === 'shared' ? '1px solid #2e5b97' : '1px solid #dfe5ed',
              background: activeTab === 'shared' ? '#eaf2fd' : '#ffffff',
              color: activeTab === 'shared' ? '#2e5b97' : '#475569',
              cursor: 'pointer'
            }}
          >
            Shared
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('by_bag')}
            style={{
              padding: '6px 14px',
              borderRadius: '20px',
              fontSize: '0.82rem',
              fontWeight: '600',
              border: activeTab === 'by_bag' ? '1px solid #2e5b97' : '1px solid #dfe5ed',
              background: activeTab === 'by_bag' ? '#eaf2fd' : '#ffffff',
              color: activeTab === 'by_bag' ? '#2e5b97' : '#475569',
              cursor: 'pointer'
            }}
          >
            🎒 By Bag
          </button>
        </div>

        <div className="row compact">
          <Btn onClick={() => setNewBagModalOpen(true)} style={{ fontSize: '0.8rem' }}>
            <Luggage size={15} /> Bags
          </Btn>
          <Btn onClick={() => setNewCatModalOpen(true)} style={{ fontSize: '0.8rem' }}>
            <FolderPlus size={15} /> Categories
          </Btn>
        </div>
      </div>

      {/* Overall Progress */}
      <div className="card stack compact" style={{ padding: '12px 16px' }}>
        <div className="row between">
          <strong>Total Packing Progress</strong>
          <span className="muted tiny">{totalPacked} of {totalItems} packed</span>
        </div>
        <Progress done={totalPacked} total={totalItems} />
      </div>

      {/* VIEW BY BAG CARDS */}
      {showBagCards && (
        <div className="stack" style={{ gap: '14px' }}>
          {[...bags, { id: null, name: 'Unassigned Items' }].map(b => {
            const bagItems = data.packing_items.filter(i => (b.id ? i.bag_id === b.id : !i.bag_id));
            if (bagItems.length === 0 && !b.id) return null;

            const bPacked = bagItems.filter(i => i.packed).length;
            const isCollapsed = collapsedCards[`bag-${b.id}`];

            return (
              <article key={b.id || 'unassigned'} className="card stack" style={{ border: '1px solid #cbd5e1', borderRadius: '12px', padding: '14px 16px', gap: '10px' }}>
                <div className="row between align-center" style={{ borderBottom: isCollapsed ? 'none' : '1px solid #f1f5f9', paddingBottom: isCollapsed ? '0' : '8px' }}>
                  <div className="row align-center" style={{ gap: '8px', cursor: 'pointer' }} onClick={() => toggleCard(`bag-${b.id}`)}>
                    <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#eaf2fd', color: '#2e5b97', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>
                      <Luggage size={15} />
                    </div>
                    <div>
                      <strong style={{ fontSize: '0.98rem' }}>{b.name}</strong>
                      <span className="muted tiny" style={{ marginLeft: '8px' }}>{bPacked}/{bagItems.length} packed</span>
                    </div>
                  </div>

                  <div className="row compact">
                    {b.id && (
                      <Btn kind="ghost" style={{ fontSize: '0.78rem', color: '#2e5b97', padding: '2px 8px' }} onClick={() => openAddModal(null, b.id)}>
                        <Plus size={14} /> Add
                      </Btn>
                    )}
                    <Btn kind="ghost" style={{ padding: '2px 6px' }} onClick={() => toggleCard(`bag-${b.id}`)} aria-label="Toggle collapse">
                      {isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                    </Btn>
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="stack compact" style={{ gap: '6px' }}>
                    {bagItems.map(item => (
                      <div key={item.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px dashed #f1f5f9' }}>
                        <button
                          type="button"
                          onClick={() => save('packing_items', { packed: !item.packed }, item.id)}
                          style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', flex: 1 }}
                        >
                          {item.packed ? <CheckCircle2 size={18} style={{ color: '#16a34a', flexShrink: 0 }} /> : <Circle size={18} style={{ color: '#cbd5e1', flexShrink: 0 }} />}
                          <span className={item.packed ? 'strike' : ''} style={{ fontSize: '0.9rem', color: '#1e293b' }}>
                            {item.name}
                            <span style={{ marginLeft: '6px', fontSize: '0.72rem', background: '#eaf2fd', padding: '2px 6px', borderRadius: '10px', color: '#2e5b97', fontWeight: 600 }}>
                              👤 {whom(item.owner_id)}
                            </span>
                          </span>
                        </button>
                        <Btn kind="ghost" onClick={() => remove('packing_items', item)} aria-label="Delete item" style={{ padding: '2px' }}>
                          <Trash2 size={14} style={{ color: '#94a3b8' }} />
                        </Btn>
                      </div>
                    ))}

                    {bagItems.length === 0 && (
                      <div className="muted tiny" style={{ fontStyle: 'italic', padding: '4px 0' }}>
                        No items packed in this bag yet.
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* PERSON-CENTRIC CARDS */}
      {!showBagCards && (
        <div className="stack" style={{ gap: '14px' }}>
          {displayPeople.map(person => {
            const personItems = data.packing_items.filter(i => i.owner_id === person.id);
            const personShared = data.packing_items.filter(i => !i.owner_id && i.responsible_id === person.id);
            const pPacked = personItems.filter(i => i.packed).length + personShared.filter(i => i.packed).length;
            const pTotal = personItems.length + personShared.length;
            const isCollapsed = collapsedCards[`person-${person.id}`];

            return (
              <article key={person.id} className="card stack" style={{ border: '1px solid #cbd5e1', borderRadius: '12px', padding: '14px 16px', gap: '10px' }}>
                {/* Person Card Header */}
                <div className="row between align-center" style={{ borderBottom: isCollapsed ? 'none' : '1px solid #f1f5f9', paddingBottom: isCollapsed ? '0' : '8px' }}>
                  <div className="row align-center" style={{ gap: '8px', cursor: 'pointer' }} onClick={() => toggleCard(`person-${person.id}`)}>
                    <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#eaf2fd', color: '#2e5b97', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '0.85rem' }}>
                      {person.name.charAt(0)}
                    </div>
                    <div>
                      <strong style={{ fontSize: '0.98rem' }}>{person.name}'s List</strong>
                      <span className="muted tiny" style={{ marginLeft: '8px' }}>{pPacked}/{pTotal} packed</span>
                    </div>
                  </div>

                  <div className="row compact">
                    <Btn kind="ghost" style={{ fontSize: '0.78rem', color: '#2e5b97', padding: '2px 8px' }} onClick={() => openAddModal(person.id)}>
                      <Plus size={14} /> Add
                    </Btn>
                    <Btn kind="ghost" style={{ padding: '2px 6px' }} onClick={() => toggleCard(`person-${person.id}`)} aria-label="Toggle collapse">
                      {isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                    </Btn>
                  </div>
                </div>

                {!isCollapsed && (
                  <>
                    {/* Shared Responsibilities assigned to this person */}
                    {personShared.length > 0 && (
                      <div style={{ background: '#f8fafc', padding: '6px 10px', borderRadius: '6px', border: '1px solid #e2e8f0', marginBottom: '4px' }}>
                        <div className="muted tiny strong" style={{ color: '#2e5b97', marginBottom: '4px' }}>⚡ Shared Items Assigned:</div>
                        {personShared.map(item => {
                          const bName = bagNameOf(item.bag_id);
                          return (
                            <div key={item.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 0' }}>
                              <button
                                type="button"
                                onClick={() => save('packing_items', { packed: !item.packed }, item.id)}
                                style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', flex: 1 }}
                              >
                                {item.packed ? <CheckCircle2 size={18} style={{ color: '#16a34a', flexShrink: 0 }} /> : <Circle size={18} style={{ color: '#cbd5e1', flexShrink: 0 }} />}
                                <span className={item.packed ? 'strike' : ''} style={{ fontSize: '0.9rem', color: '#1e293b' }}>
                                  {item.name}
                                  {bName !== 'Unassigned' && <span style={{ marginLeft: '6px', fontSize: '0.72rem', background: '#f1f5f9', padding: '2px 6px', borderRadius: '10px', border: '1px solid #cbd5e1', color: '#475569' }}>🎒 {bName}</span>}
                                </span>
                              </button>
                              <Btn kind="ghost" onClick={() => remove('packing_items', item)} aria-label="Delete item" style={{ padding: '2px' }}>
                                <Trash2 size={14} style={{ color: '#94a3b8' }} />
                              </Btn>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Categories inside Person Card */}
                    {cats.map(cat => {
                      const cItems = personItems.filter(i => i.category_id === cat.id);
                      if (cItems.length === 0) return null;

                      return (
                        <div key={cat.id} style={{ marginBottom: '4px' }}>
                          <div className="row between align-center" style={{ paddingBottom: '3px', borderBottom: '1px dashed #f1f5f9', marginBottom: '4px' }}>
                            <span style={{ fontSize: '0.74rem', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{cat.name}</span>
                            <span className="muted tiny" style={{ fontSize: '0.72rem' }}>{cItems.filter(i => i.packed).length}/{cItems.length}</span>
                          </div>

                          {cItems.map(item => {
                            const bName = bagNameOf(item.bag_id);
                            return (
                              <div key={item.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 0' }}>
                                <button
                                  type="button"
                                  onClick={() => save('packing_items', { packed: !item.packed }, item.id)}
                                  style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', flex: 1 }}
                                >
                                  {item.packed ? <CheckCircle2 size={18} style={{ color: '#16a34a', flexShrink: 0 }} /> : <Circle size={18} style={{ color: '#cbd5e1', flexShrink: 0 }} />}
                                  <span className={item.packed ? 'strike' : ''} style={{ fontSize: '0.9rem', color: '#1e293b' }}>
                                    {item.name}
                                    {bName !== 'Unassigned' && <span style={{ marginLeft: '6px', fontSize: '0.72rem', background: '#f1f5f9', padding: '2px 6px', borderRadius: '10px', border: '1px solid #cbd5e1', color: '#475569' }}>🎒 {bName}</span>}
                                    {item.notes && <small className="muted" style={{ marginLeft: '6px', fontSize: '0.75rem' }}>({item.notes})</small>}
                                  </span>
                                </button>
                                <Btn kind="ghost" onClick={() => remove('packing_items', item)} aria-label="Delete item" style={{ padding: '2px' }}>
                                  <Trash2 size={14} style={{ color: '#94a3b8' }} />
                                </Btn>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}

                    {personItems.length === 0 && personShared.length === 0 && (
                      <div className="muted tiny" style={{ fontStyle: 'italic', padding: '4px 0' }}>
                        No items in {person.name}'s list yet. Tap + Add above.
                      </div>
                    )}
                  </>
                )}
              </article>
            );
          })}

          {/* SHARED ITEMS CARD */}
          {showSharedCard && (() => {
            const sharedItems = data.packing_items.filter(i => !i.owner_id);
            const sPacked = sharedItems.filter(i => i.packed).length;
            const isCollapsed = collapsedCards['shared-card'];

            return (
              <article className="card stack" style={{ border: '1px solid #cbd5e1', borderRadius: '12px', padding: '14px 16px', gap: '10px', background: '#fafafb' }}>
                <div className="row between align-center" style={{ borderBottom: isCollapsed ? 'none' : '1px solid #f1f5f9', paddingBottom: isCollapsed ? '0' : '8px' }}>
                  <div className="row align-center" style={{ gap: '8px', cursor: 'pointer' }} onClick={() => toggleCard('shared-card')}>
                    <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '0.85rem' }}>
                      <Users size={15} />
                    </div>
                    <div>
                      <strong style={{ fontSize: '0.98rem' }}>Shared Trip Essentials</strong>
                      <span className="muted tiny" style={{ marginLeft: '8px' }}>{sPacked}/{sharedItems.length} packed</span>
                    </div>
                  </div>

                  <div className="row compact">
                    <Btn kind="ghost" style={{ fontSize: '0.78rem', color: '#d97706', padding: '2px 8px' }} onClick={() => openAddModal('shared')}>
                      <Plus size={14} /> Add
                    </Btn>
                    <Btn kind="ghost" style={{ padding: '2px 6px' }} onClick={() => toggleCard('shared-card')} aria-label="Toggle collapse">
                      {isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                    </Btn>
                  </div>
                </div>

                {!isCollapsed && (
                  <>
                    {cats.map(cat => {
                      const cItems = sharedItems.filter(i => i.category_id === cat.id);
                      if (cItems.length === 0) return null;

                      return (
                        <div key={cat.id} style={{ marginBottom: '4px' }}>
                          <span style={{ fontSize: '0.74rem', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{cat.name}</span>
                          {cItems.map(item => {
                            const bName = bagNameOf(item.bag_id);
                            return (
                              <div key={item.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 0' }}>
                                <button
                                  type="button"
                                  onClick={() => save('packing_items', { packed: !item.packed }, item.id)}
                                  style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', flex: 1 }}
                                >
                                  {item.packed ? <CheckCircle2 size={18} style={{ color: '#16a34a', flexShrink: 0 }} /> : <Circle size={18} style={{ color: '#cbd5e1', flexShrink: 0 }} />}
                                  <span className={item.packed ? 'strike' : ''} style={{ fontSize: '0.9rem', color: '#1e293b' }}>
                                    {item.name}
                                    {bName !== 'Unassigned' && <span style={{ marginLeft: '6px', fontSize: '0.72rem', background: '#f1f5f9', padding: '2px 6px', borderRadius: '10px', border: '1px solid #cbd5e1', color: '#475569' }}>🎒 {bName}</span>}
                                    {item.responsible_id && (
                                      <small className="muted" style={{ marginLeft: '6px', fontSize: '0.75rem' }}>({whom(item.responsible_id)} bringing)</small>
                                    )}
                                  </span>
                                </button>
                                <Btn kind="ghost" onClick={() => remove('packing_items', item)} aria-label="Delete item" style={{ padding: '2px' }}>
                                  <Trash2 size={14} style={{ color: '#94a3b8' }} />
                                </Btn>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}

                    {sharedItems.length === 0 && (
                      <div className="muted tiny" style={{ fontStyle: 'italic', padding: '4px 0' }}>
                        No shared essentials added yet.
                      </div>
                    )}
                  </>
                )}
              </article>
            );
          })()}
        </div>
      )}

      {/* STICKY FLOATING ACTION BUTTON (FAB) */}
      <button
        type="button"
        onClick={() => openAddModal()}
        style={{
          position: 'fixed',
          bottom: 'calc(24px + var(--bottom-nav-h, 0px))',
          right: '24px',
          width: '52px',
          height: '52px',
          borderRadius: '50%',
          backgroundColor: '#2e5b97',
          color: '#ffffff',
          border: 'none',
          boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
          display: 'flex',
          alignItems: 'center',
          justify: 'center',
          zIndex: 99,
          cursor: 'pointer'
        }}
        aria-label="Quick Add Packing Item"
        title="Add Packing Item"
      >
        <Plus size={24} />
      </button>

      {/* --- ADD ITEM MODAL --- */}
      {addModalOpen && (
        <Modal title="Add Packing Item" onClose={() => setAddModalOpen(false)}>
          <form className="stack" onSubmit={handleAddItem} style={{ gap: '12px' }}>
            <Field label="Item Name">
              <input
                autoFocus
                placeholder="e.g. Winter Clothes, Toothbrush, Passport"
                value={name}
                onChange={e => setName(e.target.value)}
                style={{ fontSize: '15px', fontFamily: 'inherit' }}
                required
              />
            </Field>

            <div className="form-grid">
              <Field label="Category">
                <select value={catId} onChange={e => setCatId(e.target.value)} style={{ fontSize: '15px', fontFamily: 'inherit' }} required>
                  {cats.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </Field>

              <Field label="Item Type">
                <select value={isShared ? 'shared' : 'personal'} onChange={e => setIsShared(e.target.value === 'shared')} style={{ fontSize: '15px', fontFamily: 'inherit' }}>
                  <option value="personal">Personal Item</option>
                  <option value="shared">Shared Item</option>
                </select>
              </Field>
            </div>

            {/* Bag Selector */}
            <Field label="Packed In Bag (Optional)">
              <select value={bagId} onChange={e => setBagId(e.target.value)} style={{ fontSize: '15px', fontFamily: 'inherit' }}>
                <option value="">No bag assigned</option>
                {bags.map(b => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </Field>

            {!isShared ? (
              <Field label="Add to who's card?">
                <div className="stack compact" style={{ paddingTop: '4px', gap: '8px' }}>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => setSelectedTravelerIds(travelers.map(t => t.id))}
                      style={{ padding: '4px 10px', borderRadius: '12px', fontSize: '0.78rem', border: '1px solid #2e5b97', background: '#eaf2fd', color: '#2e5b97', fontWeight: 600, cursor: 'pointer' }}
                    >
                      All Family
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedTravelerIds([])}
                      style={{ padding: '4px 10px', borderRadius: '12px', fontSize: '0.78rem', border: '1px solid #cbd5e1', background: '#fff', color: '#64748b', cursor: 'pointer' }}
                    >
                      Clear
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {travelers.map(t => {
                      const isSel = selectedTravelerIds.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            if (isSel) setSelectedTravelerIds(selectedTravelerIds.filter(id => id !== t.id));
                            else setSelectedTravelerIds([...selectedTravelerIds, t.id]);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '6px 12px',
                            borderRadius: '16px',
                            fontSize: '0.82rem',
                            fontWeight: '600',
                            border: isSel ? '1px solid #16a34a' : '1px solid #cbd5e1',
                            background: isSel ? '#f0fdf4' : '#ffffff',
                            color: isSel ? '#15803d' : '#475569',
                            cursor: 'pointer'
                          }}
                        >
                          <span>{isSel ? '✓' : '○'}</span>
                          <span>{t.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Field>
            ) : (
              <Field label="Who is bringing this? (Optional)">
                <select value={responsibleId} onChange={e => setResponsibleId(e.target.value)} style={{ fontSize: '15px', fontFamily: 'inherit' }}>
                  <option value="">Unassigned</option>
                  {travelers.map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </Field>
            )}

            <Field label="Notes (Optional)">
              <input placeholder="e.g. 2 sets, pack in carry-on" value={notes} onChange={e => setNotes(e.target.value)} style={{ fontSize: '15px', fontFamily: 'inherit' }} />
            </Field>

            <div className="row end" style={{ paddingTop: '8px' }}>
              <Btn onClick={() => setAddModalOpen(false)}>Cancel</Btn>
              <Btn kind="primary" type="submit" disabled={!name.trim() || !catId || (!isShared && selectedTravelerIds.length === 0)}>
                Add Item
              </Btn>
            </div>
          </form>
        </Modal>
      )}

      {/* --- BAGS MODAL --- */}
      {newBagModalOpen && (
        <Modal title="Manage Bags" onClose={() => setNewBagModalOpen(false)}>
          <div className="stack">
            <div className="stack compact">
              {bags.map(b => (
                <div key={b.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                  <span style={{ fontWeight: 600 }}>🎒 {b.name}</span>
                  <Btn kind="ghost" onClick={() => handleDeleteBag(b)}>
                    <Trash2 size={15} style={{ color: '#ef4444' }} />
                  </Btn>
                </div>
              ))}
              {!bags.length && <div className="muted tiny">No custom bags created yet.</div>}
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '12px' }} className="stack compact">
              <strong style={{ fontSize: '0.88rem' }}>Add New Bag</strong>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  placeholder="e.g. Day Bag, Main Suitcase, Carry-On..."
                  value={newBagName}
                  onChange={e => setNewBagName(e.target.value)}
                  style={{ fontSize: '15px', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', flex: 1, fontFamily: 'inherit' }}
                />
                <Btn kind="primary" disabled={!newBagName.trim()} onClick={handleAddBag}>
                  <Plus size={16} /> Add
                </Btn>
              </div>
            </div>

            <div className="row end" style={{ paddingTop: '8px' }}>
              <Btn onClick={() => setNewBagModalOpen(false)}>Done</Btn>
            </div>
          </div>
        </Modal>
      )}

      {/* --- CATEGORY MODAL --- */}
      {newCatModalOpen && (
        <Modal title="Categories" onClose={() => setNewCatModalOpen(false)}>
          <div className="stack">
            <div className="stack compact">
              {cats.map(c => (
                <div key={c.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                  <span style={{ fontWeight: 600 }}>{c.name}</span>
                  <Btn kind="ghost" onClick={() => handleDeleteCategory(c)}>
                    <Trash2 size={15} style={{ color: '#ef4444' }} />
                  </Btn>
                </div>
              ))}
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '12px' }} className="stack compact">
              <strong style={{ fontSize: '0.88rem' }}>Add New Category</strong>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  placeholder="e.g. Swimwear, Baby Gear..."
                  value={newCatName}
                  onChange={e => setNewCatName(e.target.value)}
                  style={{ fontSize: '15px', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', flex: 1, fontFamily: 'inherit' }}
                />
                <Btn kind="primary" disabled={!newCatName.trim()} onClick={handleAddCategory}>
                  <Plus size={16} /> Add
                </Btn>
              </div>
            </div>

            <div className="row end" style={{ paddingTop: '8px' }}>
              <Btn onClick={() => setNewCatModalOpen(false)}>Done</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
