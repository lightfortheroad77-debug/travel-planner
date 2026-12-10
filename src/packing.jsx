import React, { useState } from 'react';
import { Plus, Trash2, Users, FolderPlus, Luggage, ChevronDown, ChevronUp, User, Check } from 'lucide-react';
import { Btn, Field, SectionTitle, Modal, Progress, Empty, Tick, ActionMenu, confirmAsk } from './ui.jsx';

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
        toast('Choose at least one person.', 'error');
        return;
      }
      const payload = selectedTravelerIds.map(tId => ({
        ...baseData,
        owner_id: tId,
        responsible_id: null
      }));
      const ok = await saveMany('packing_items', payload);
      if (ok) { setAddModalOpen(false); toast(payload.length === 1 ? 'Item added.' : `Added for ${payload.length} people.`); }
    }
  }

  async function handleAddCategory() {
    if (!newCatName.trim()) return;
    const ok = await save('packing_categories', { name: newCatName.trim(), position: cats.length });
    if (ok) { setNewCatModalOpen(false); setNewCatName(''); toast('Category created.'); }
  }

  async function handleDeleteCategory(cat) {
    const catItems = data.packing_items.filter(i => i.category_id === cat.id);
    if (await confirmAsk(`Delete the category "${cat.name}"?`, { detail: catItems.length ? `Its ${catItems.length} ${catItems.length === 1 ? 'item' : 'items'} will be deleted too.` : '' })) {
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
    if (await confirmAsk(`Delete the bag "${bag.name}"?`, { detail: 'Items in it stay on the list without a bag.' })) {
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

  // One row: tick, name, where it is packed, delete.
  const itemRow = (item, { showOwner = false, showBringer = false, hideBag = false } = {}) => {
    const bag = bagNameOf(item.bag_id);
    return (
      <div className="pack-row" key={item.id}>
        <Tick on={item.packed} label={item.packed ? `Mark ${item.name} as not packed` : `Mark ${item.name} as packed`} onClick={() => save('packing_items', { packed: !item.packed }, item.id)} />
        <button type="button" className="pack-row-main" onClick={() => save('packing_items', { packed: !item.packed }, item.id)} tabIndex={-1} aria-hidden="true">
          <span className="pack-row-text">
            <span className={item.packed ? 'strike' : ''}>{item.name}</span>
            {!hideBag && bag !== 'Unassigned' && <span className="tag"><Luggage size={12} /> {bag}</span>}
            {showOwner && <span className="tag">{item.owner_id ? <User size={12} /> : <Users size={12} />} {whom(item.owner_id)}</span>}
            {showBringer && item.responsible_id && <span className="tag"><User size={12} /> {whom(item.responsible_id)}</span>}
            {item.notes && <small className="muted">{item.notes}</small>}
          </span>
        </button>
        <button type="button" className="icon-button" onClick={() => remove('packing_items', item)} aria-label={`Delete ${item.name}`} title="Delete"><Trash2 size={17} /></button>
      </div>
    );
  };

  // One collapsible card: a person, the shared list, or a bag.
  const packCard = ({ id, avatar, title, packed, total, onAdd, children }) => {
    const isCollapsed = !!collapsedCards[id];
    return (
      <article key={id} className="card pack-card">
        <div className="pack-head">
          <button type="button" className="pack-head-main" onClick={() => toggleCard(id)} aria-expanded={!isCollapsed}>
            {avatar}
            <span><strong>{title}</strong><span className="muted tiny">{total ? `${packed} of ${total} packed` : 'Nothing yet'}</span></span>
          </button>
          {onAdd && <button type="button" className="icon-button" onClick={onAdd} aria-label={`Add an item to ${title}`} title="Add item"><Plus size={20} /></button>}
          <button type="button" className="icon-button" onClick={() => toggleCard(id)} aria-label={isCollapsed ? `Expand ${title}` : `Collapse ${title}`}>{isCollapsed ? <ChevronDown size={19} /> : <ChevronUp size={19} />}</button>
        </div>
        {!isCollapsed && <div className="pack-body">{children}</div>}
      </article>
    );
  };

  const byCategory = (items, opts) => cats.map(cat => {
    const cItems = items.filter(i => i.category_id === cat.id);
    if (cItems.length === 0) return null;
    return (
      <div key={cat.id}>
        <div className="pack-cat"><span>{cat.name}</span><span className="num">{cItems.filter(i => i.packed).length}/{cItems.length}</span></div>
        {cItems.map(item => itemRow(item, opts))}
      </div>
    );
  });

  const tabs = [{ id: 'all', label: 'Everyone' }, ...travelers.map(t => ({ id: t.id, label: t.name })), { id: 'shared', label: 'Shared' }, { id: 'by_bag', label: 'By bag' }];

  return (
    <div className="stack spacious page-narrow">
      <div className="summary-line">
        <SectionTitle
          title="Packing"
          sub={totalItems ? `${totalPacked} of ${totalItems} packed` : 'Nothing on the list yet'}
          action={
            <div className="row">
              <ActionMenu label="Bags and categories" title="Organise packing" items={[
                { label: 'Bags', icon: <Luggage size={16} />, onClick: () => setNewBagModalOpen(true) },
                { label: 'Categories', icon: <FolderPlus size={16} />, onClick: () => setNewCatModalOpen(true) }
              ]} />
              <Btn kind="primary" onClick={() => openAddModal()}><Plus size={17} /> Add item</Btn>
            </div>
          }
        />
        <Progress done={totalPacked} total={totalItems} />
      </div>

      <div className="chips" role="tablist" aria-label="Show packing list for">
        {tabs.map(t => (
          <button key={t.id} type="button" role="tab" aria-selected={activeTab === t.id} className={`chip ${activeTab === t.id ? 'active' : ''}`} onClick={() => setActiveTab(t.id)}>
            {t.id === 'by_bag' && <Luggage size={15} />}{t.label}
          </button>
        ))}
      </div>

      {showBagCards && (
        <div className="stack">
          {[...bags, { id: null, name: 'Not in a bag' }].map(b => {
            const bagItems = data.packing_items.filter(i => (b.id ? i.bag_id === b.id : !i.bag_id));
            if (bagItems.length === 0 && !b.id) return null;
            return packCard({
              id: `bag-${b.id}`,
              avatar: <span className="avatar"><Luggage size={17} /></span>,
              title: b.name,
              packed: bagItems.filter(i => i.packed).length,
              total: bagItems.length,
              onAdd: b.id ? () => openAddModal(null, b.id) : null,
              children: bagItems.length ? bagItems.map(item => itemRow(item, { showOwner: true, hideBag: true })) : <div className="muted small">Nothing in this bag yet.</div>
            });
          })}
          {!bags.length && <Empty text="Add a bag to see what goes where." action={<Btn onClick={() => setNewBagModalOpen(true)}><Luggage size={16} /> Add a bag</Btn>} />}
        </div>
      )}

      {!showBagCards && (
        <div className="stack">
          {displayPeople.map(person => {
            const personItems = data.packing_items.filter(i => i.owner_id === person.id);
            const personShared = data.packing_items.filter(i => !i.owner_id && i.responsible_id === person.id);
            const all = [...personItems, ...personShared];
            return packCard({
              id: `person-${person.id}`,
              avatar: <span className="avatar">{person.name.charAt(0).toUpperCase()}</span>,
              title: person.name,
              packed: all.filter(i => i.packed).length,
              total: all.length,
              onAdd: () => openAddModal(person.id),
              children: all.length ? (
                <>
                  {personShared.length > 0 && (
                    <div>
                      <div className="pack-cat"><span>Bringing for everyone</span><span className="num">{personShared.filter(i => i.packed).length}/{personShared.length}</span></div>
                      {personShared.map(item => itemRow(item))}
                    </div>
                  )}
                  {byCategory(personItems)}
                </>
              ) : <div className="muted small">Nothing on {person.name}'s list yet.</div>
            });
          })}

          {showSharedCard && (() => {
            const sharedItems = data.packing_items.filter(i => !i.owner_id);
            return packCard({
              id: 'shared-card',
              avatar: <span className="avatar shared"><Users size={17} /></span>,
              title: 'Shared',
              packed: sharedItems.filter(i => i.packed).length,
              total: sharedItems.length,
              onAdd: () => openAddModal('shared'),
              children: sharedItems.length ? byCategory(sharedItems, { showBringer: true }) : <div className="muted small">Things everyone uses, like chargers and documents, go here.</div>
            });
          })()}

          {!travelers.length && <div className="notice">Add travellers in Trip info to give each person their own list.</div>}
        </div>
      )}

      <button type="button" className="fab show-mobile" onClick={() => openAddModal()} aria-label="Add a packing item" title="Add item"><Plus size={26} /></button>

      {addModalOpen && (
        <Modal title="Add item" onClose={() => setAddModalOpen(false)}>
          <form className="stack" onSubmit={handleAddItem}>
            <Field label="What to pack">
              <input autoFocus placeholder="e.g. Passports, toothbrush" value={name} onChange={e => setName(e.target.value)} required />
            </Field>

            <div className="form-grid">
              <Field label="Category">
                <select value={catId} onChange={e => setCatId(e.target.value)} required>
                  {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Whose is it">
                <select value={isShared ? 'shared' : 'personal'} onChange={e => setIsShared(e.target.value === 'shared')}>
                  <option value="personal">One per person</option>
                  <option value="shared">Shared by everyone</option>
                </select>
              </Field>
            </div>

            {!isShared ? (
              <div className="field">
                <span>For whom</span>
                <div className="chips" style={{ flexWrap: 'wrap' }}>
                  {travelers.map(t => {
                    const isSel = selectedTravelerIds.includes(t.id);
                    return (
                      <button key={t.id} type="button" role="checkbox" aria-checked={isSel} className={`chip ${isSel ? 'active' : ''}`} onClick={() => setSelectedTravelerIds(isSel ? selectedTravelerIds.filter(id => id !== t.id) : [...selectedTravelerIds, t.id])}>
                        {isSel && <Check size={15} strokeWidth={3} />}{t.name}
                      </button>
                    );
                  })}
                </div>
                <div className="row">
                  <button type="button" className="text-button" onClick={() => setSelectedTravelerIds(travelers.map(t => t.id))}>Everyone</button>
                  <button type="button" className="text-button" onClick={() => setSelectedTravelerIds([])}>Clear</button>
                </div>
              </div>
            ) : (
              <Field label="Who is bringing it (optional)">
                <select value={responsibleId} onChange={e => setResponsibleId(e.target.value)}>
                  <option value="">Not decided</option>
                  {travelers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </Field>
            )}

            <Field label="Bag (optional)">
              <select value={bagId} onChange={e => setBagId(e.target.value)}>
                <option value="">No bag yet</option>
                {bags.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>

            <Field label="Note (optional)">
              <input placeholder="e.g. 2 sets" value={notes} onChange={e => setNotes(e.target.value)} />
            </Field>

            <div className="row end">
              <Btn onClick={() => setAddModalOpen(false)}>Cancel</Btn>
              <Btn kind="primary" type="submit" disabled={!name.trim() || !catId || (!isShared && selectedTravelerIds.length === 0)}>Add item</Btn>
            </div>
          </form>
        </Modal>
      )}

      {newBagModalOpen && (
        <Modal title="Bags" onClose={() => setNewBagModalOpen(false)}>
          <div className="stack">
            <div>
              {bags.map(b => (
                <div className="manage-row" key={b.id}>
                  <span className="row"><Luggage size={17} className="muted" /> {b.name}</span>
                  <button type="button" className="icon-button" onClick={() => handleDeleteBag(b)} aria-label={`Delete ${b.name}`} title="Delete"><Trash2 size={17} /></button>
                </div>
              ))}
              {!bags.length && <p className="muted small">No bags yet.</p>}
            </div>
            <Field label="New bag">
              <div className="row">
                <input placeholder="e.g. Carry-on, big suitcase" value={newBagName} onChange={e => setNewBagName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddBag(); } }} />
                <Btn kind="primary" disabled={!newBagName.trim()} onClick={handleAddBag}><Plus size={17} /> Add</Btn>
              </div>
            </Field>
            <div className="row end"><Btn onClick={() => setNewBagModalOpen(false)}>Done</Btn></div>
          </div>
        </Modal>
      )}

      {newCatModalOpen && (
        <Modal title="Categories" onClose={() => setNewCatModalOpen(false)}>
          <div className="stack">
            <div>
              {cats.map(c => (
                <div className="manage-row" key={c.id}>
                  <span>{c.name}</span>
                  <button type="button" className="icon-button" onClick={() => handleDeleteCategory(c)} aria-label={`Delete ${c.name}`} title="Delete"><Trash2 size={17} /></button>
                </div>
              ))}
            </div>
            <Field label="New category">
              <div className="row">
                <input placeholder="e.g. Swimwear, baby gear" value={newCatName} onChange={e => setNewCatName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddCategory(); } }} />
                <Btn kind="primary" disabled={!newCatName.trim()} onClick={handleAddCategory}><Plus size={17} /> Add</Btn>
              </div>
            </Field>
            <div className="row end"><Btn onClick={() => setNewCatModalOpen(false)}>Done</Btn></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
