/* ────────────────────────────────────────────────────────────
   Éditeur du livret — charge content.json, édite, enregistre,
   téléverse des photos et publie (avec aperçu/confirmation).
   ──────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  let content = null;
  const $ = (id) => document.getElementById(id);
  const elh = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const slug = (s) => String(s || 'piece').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'piece';

  // Catégories du corps du livret pouvant être réordonnées (doit correspondre
  // à SECTIONS dans frontend/assets/js/app.js).
  const CATEGORY_LABELS = {
    booking: 'Bouton « Réservez votre prochain séjour »',
    practical: 'Infos pratiques',
    included: 'Tout est inclus',
    fridge: 'Boissons et snacks',
    payments: 'Paiements (caution & exceptionnel)',
    welcome: 'Mot de bienvenue',
    comfort: 'Le logement',
    rules: 'Règles',
    departure: 'Avant le départ',
    discover: 'Découvrir',
    eat: 'Où manger',
    drinks: 'Bars & gourmandises',
    services: 'Services & locations',
    shops: 'Commerces & courses',
    escapes: 'Grandes escapades',
    numbers: 'Numéros utiles',
    reviews: 'Avis des voyageurs',
    goodbye: 'Au revoir',
  };
  const DEFAULT_ORDER = ['booking', 'practical', 'included', 'fridge', 'payments', 'welcome', 'comfort', 'rules', 'departure',
    'discover', 'eat', 'drinks', 'services', 'shops', 'escapes',
    'numbers', 'reviews', 'goodbye'];

  /* ─────────── Enregistrement (auto-save) ─────────── */
  let saveTimer = null;
  function setState(txt, cls) { const s = $('saveState'); s.textContent = txt; s.className = 'save-state ' + (cls || ''); }
  function scheduleSave() {
    setState('Modifications non enregistrées…', 'saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 700);
  }
  async function save() {
    setState('Enregistrement…', 'saving');
    try {
      const r = await fetch('/api/content', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(content) });
      if (!r.ok) throw new Error((await r.json()).error || r.status);
      setState('Enregistré ✓', 'saved');
    } catch (e) { setState('Erreur : ' + e.message, 'error'); }
  }

  function toast(msg, cls) {
    const t = $('toast'); t.textContent = msg; t.className = 'toast show ' + (cls || '');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.className = 'toast', 2600);
  }

  /* ─────────── Widgets ─────────── */
  function fieldText(obj, key, label, opts) {
    opts = opts || {};
    const f = elh('div', 'field');
    if (label) f.appendChild(elh('label', null, label));
    const input = opts.textarea ? elh('textarea') : elh('input');
    if (!opts.textarea) input.type = opts.number ? 'number' : 'text';
    if (opts.number) { input.min = '0'; input.step = '1'; }
    input.value = obj[key] == null ? '' : obj[key];
    if (opts.ph) input.placeholder = opts.ph;
    input.addEventListener('input', () => { obj[key] = opts.number ? (input.value === '' ? '' : Number(input.value)) : input.value; scheduleSave(); });
    f.appendChild(input);
    return f;
  }

  // Liste de chaînes (paragraphes, puces…)
  function stringList(arr, opts) {
    opts = opts || {};
    const box = elh('div');
    function render() {
      box.innerHTML = '';
      arr.forEach((val, i) => {
        const row = elh('div', 'list-row');
        row.appendChild(elh('span', 'handle', '⋮⋮'));
        const ta = elh('textarea'); ta.value = val;
        ta.addEventListener('input', () => { arr[i] = ta.value; scheduleSave(); });
        row.appendChild(ta);
        const up = elh('button', 'btn sm', '↑'); up.onclick = () => { if (i > 0) { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; scheduleSave(); render(); } };
        const dn = elh('button', 'btn sm', '↓'); dn.onclick = () => { if (i < arr.length - 1) { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; scheduleSave(); render(); } };
        const del = elh('button', 'btn sm danger', '✕'); del.onclick = () => { arr.splice(i, 1); scheduleSave(); render(); };
        row.append(up, dn, del);
        box.appendChild(row);
      });
      const add = elh('button', 'addbtn', '+ ' + (opts.addLabel || 'Ajouter une ligne'));
      add.onclick = () => { arr.push(''); scheduleSave(); render(); };
      box.appendChild(add);
    }
    render();
    return box;
  }

  // Liste d'objets (fields = [{key,label,full,textarea,ph}])
  function objectList(arr, fields, opts) {
    opts = opts || {};
    const box = elh('div');
    function render() {
      box.innerHTML = '';
      arr.forEach((item, i) => {
        const wrap = elh('div', 'obj-item');
        const head = elh('div', 'obj-head');
        head.appendChild(elh('span', 'obj-title', (opts.titleKey ? (item[opts.titleKey] || '') : '') || ('#' + (i + 1))));
        const tools = elh('div');
        const up = elh('button', 'btn sm', '↑'); up.onclick = () => { if (i > 0) { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; scheduleSave(); render(); } };
        const dn = elh('button', 'btn sm', '↓'); dn.onclick = () => { if (i < arr.length - 1) { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; scheduleSave(); render(); } };
        const del = elh('button', 'btn sm danger', '✕'); del.onclick = () => { arr.splice(i, 1); scheduleSave(); render(); };
        tools.append(up, dn, del); head.appendChild(tools);
        wrap.appendChild(head);
        const grid = elh('div', 'obj-grid');
        fields.forEach((fl) => {
          const f = fieldText(item, fl.key, fl.label, { textarea: fl.textarea, ph: fl.ph });
          if (fl.full || fl.textarea) f.classList.add('full');
          // maj du titre en direct
          if (opts.titleKey === fl.key) f.querySelector('input,textarea').addEventListener('input', (e) => { head.querySelector('.obj-title').textContent = e.target.value || ('#' + (i + 1)); });
          grid.appendChild(f);
        });
        wrap.appendChild(grid);
        box.appendChild(wrap);
      });
      const add = elh('button', 'addbtn', '+ ' + (opts.addLabel || 'Ajouter'));
      add.onclick = () => { const o = {}; fields.forEach((f) => o[f.key] = ''); arr.push(o); scheduleSave(); render(); };
      box.appendChild(add);
    }
    render();
    return box;
  }

  // Champ « étiquettes » (équipements)
  function tagInput(arr) {
    const wrap = elh('div', 'tag-input');
    function render() {
      wrap.innerHTML = '';
      arr.forEach((t, i) => {
        const tag = elh('span', 'tag'); tag.appendChild(elh('span', null, t));
        const x = elh('button', null, '✕'); x.onclick = () => { arr.splice(i, 1); scheduleSave(); render(); };
        tag.appendChild(x); wrap.appendChild(tag);
      });
      const inp = elh('input'); inp.placeholder = 'Ajouter un équipement + Entrée';
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && inp.value.trim()) { e.preventDefault(); arr.push(inp.value.trim()); scheduleSave(); render(); wrap.querySelector('input').focus(); }
      });
      wrap.appendChild(inp);
    }
    render();
    return wrap;
  }

  // Éditeur galerie (pièces + photos)
  function roomsEditor(rooms) {
    const box = elh('div');
    function render() {
      box.innerHTML = '';
      rooms.forEach((room, ri) => {
        const rb = elh('div', 'room-block');
        const head = elh('div', 'obj-head');
        head.appendChild(elh('span', 'obj-title', room.name || 'Pièce'));
        const tools = elh('div');
        const up = elh('button', 'btn sm', '↑'); up.onclick = () => { if (ri > 0) { [rooms[ri - 1], rooms[ri]] = [rooms[ri], rooms[ri - 1]]; scheduleSave(); render(); } };
        const dn = elh('button', 'btn sm', '↓'); dn.onclick = () => { if (ri < rooms.length - 1) { [rooms[ri + 1], rooms[ri]] = [rooms[ri], rooms[ri + 1]]; scheduleSave(); render(); } };
        const del = elh('button', 'btn sm danger', '✕'); del.onclick = () => { if (confirm('Supprimer cette pièce ?')) { rooms.splice(ri, 1); scheduleSave(); render(); } };
        tools.append(up, dn, del); head.appendChild(tools); rb.appendChild(head);

        const nameF = fieldText(room, 'name', 'Nom de la pièce');
        nameF.querySelector('input').addEventListener('input', (e) => head.querySelector('.obj-title').textContent = e.target.value || 'Pièce');
        rb.appendChild(nameF);

        rb.appendChild(elh('label', null, 'Équipements'));
        if (!Array.isArray(room.equipment)) room.equipment = [];
        rb.appendChild(tagInput(room.equipment));

        rb.appendChild(elh('label', null, 'Photos'));
        if (!Array.isArray(room.images)) room.images = [];
        const thumbs = elh('div', 'thumbs');
        room.images.forEach((src, ii) => {
          const th = elh('div', 'thumb');
          const img = elh('img'); img.src = '/preview/' + src; th.appendChild(img);
          const rm = elh('button', 'rm', '✕'); rm.onclick = () => { room.images.splice(ii, 1); scheduleSave(); render(); };
          const l = elh('button', 'mv l', '‹'); l.onclick = () => { if (ii > 0) { [room.images[ii - 1], room.images[ii]] = [room.images[ii], room.images[ii - 1]]; scheduleSave(); render(); } };
          const r = elh('button', 'mv r', '›'); r.onclick = () => { if (ii < room.images.length - 1) { [room.images[ii + 1], room.images[ii]] = [room.images[ii], room.images[ii + 1]]; scheduleSave(); render(); } };
          th.append(rm, l, r); thumbs.appendChild(th);
        });
        rb.appendChild(thumbs);

        const up2 = elh('div', 'uploader');
        const file = elh('input'); file.type = 'file'; file.accept = 'image/*'; file.multiple = true;
        file.addEventListener('change', async () => {
          if (!file.files.length) return;
          const fd = new FormData(); Array.from(file.files).forEach((f) => fd.append('photos', f));
          toast('Téléversement…');
          try {
            const r = await fetch('/api/upload?folder=rooms/' + slug(room.name), { method: 'POST', body: fd });
            const j = await r.json();
            if (!j.ok) throw new Error(j.error || 'échec');
            room.images.push(...j.paths); scheduleSave(); render(); toast('Photos ajoutées ✓', 'ok');
          } catch (e) { toast('Erreur upload : ' + e.message, 'err'); }
        });
        up2.appendChild(file); rb.appendChild(up2);
        box.appendChild(rb);
      });
      const add = elh('button', 'addbtn', '+ Ajouter une pièce');
      add.onclick = () => { rooms.push({ name: 'Nouvelle pièce', equipment: [], images: [] }); scheduleSave(); render(); };
      box.appendChild(add);
    }
    render();
    return box;
  }

  /* ─────────── Panneaux ─────────── */
  function card(title, node) { const c = elh('div', 'card'); if (title) c.appendChild(elh('h3', null, title)); if (node) c.appendChild(node); return c; }
  function head(title, desc) { const h = elh('div', 'panel-head'); h.appendChild(elh('h2', null, title)); if (desc) h.appendChild(elh('p', null, desc)); return h; }

  const DIR_FIELDS = [
    { key: 'name', label: 'Nom', full: true },
    { key: 'type', label: 'Type / catégorie' },
    { key: 'phone', label: 'Téléphone' },
    { key: 'address', label: 'Adresse', full: true },
  ];
  const PLACE_FIELDS = [
    { key: 'name', label: 'Nom', full: true },
    { key: 'desc', label: 'Description', textarea: true },
    { key: 'meta', label: 'Infos (horaires, distance…)', full: true },
    { key: 'city', label: 'Ville pour la carte (si différente, ex. Digoin)', full: true },
  ];

  function directoryPanel(block) {
    const frag = elh('div');
    frag.appendChild(card('Introduction', fieldText(block, 'intro', 'Texte d\'introduction', { textarea: true })));
    if (!Array.isArray(block.groups)) block.groups = [];
    const groupsBox = elh('div');
    function renderGroups() {
      groupsBox.innerHTML = '';
      block.groups.forEach((grp, gi) => {
        const c = elh('div', 'card');
        const h = elh('div', 'obj-head');
        h.appendChild(elh('h3', null, grp.title || 'Catégorie'));
        const tools = elh('div');
        const up = elh('button', 'btn sm', '↑'); up.onclick = () => { if (gi > 0) { [block.groups[gi - 1], block.groups[gi]] = [block.groups[gi], block.groups[gi - 1]]; scheduleSave(); renderGroups(); } };
        const dn = elh('button', 'btn sm', '↓'); dn.onclick = () => { if (gi < block.groups.length - 1) { [block.groups[gi + 1], block.groups[gi]] = [block.groups[gi], block.groups[gi + 1]]; scheduleSave(); renderGroups(); } };
        const del = elh('button', 'btn sm danger', '✕'); del.onclick = () => { if (confirm('Supprimer cette catégorie ?')) { block.groups.splice(gi, 1); scheduleSave(); renderGroups(); } };
        tools.append(up, dn, del); h.appendChild(tools); c.appendChild(h);
        const tf = fieldText(grp, 'title', 'Titre de la catégorie');
        tf.querySelector('input').addEventListener('input', (e) => h.querySelector('h3').textContent = e.target.value || 'Catégorie');
        c.appendChild(tf);
        if (!Array.isArray(grp.items)) grp.items = [];
        c.appendChild(objectList(grp.items, DIR_FIELDS, { titleKey: 'name', addLabel: 'Ajouter une adresse' }));
        groupsBox.appendChild(c);
      });
      const add = elh('button', 'addbtn', '+ Ajouter une catégorie');
      add.onclick = () => { block.groups.push({ title: 'Nouvelle catégorie', items: [] }); scheduleSave(); renderGroups(); };
      groupsBox.appendChild(add);
    }
    renderGroups();
    frag.appendChild(groupsBox);
    return frag;
  }

  function placesPanel(block) {
    const frag = elh('div');
    frag.appendChild(card('Introduction', fieldText(block, 'intro', 'Texte d\'introduction', { textarea: true })));
    if (!Array.isArray(block.places)) block.places = [];
    frag.appendChild(card('Lieux', objectList(block.places, PLACE_FIELDS, { titleKey: 'name', addLabel: 'Ajouter un lieu' })));
    return frag;
  }

  // Panneau de réordonnancement des catégories du livret public
  function orderPanel() {
    const d = content;
    if (!Array.isArray(d.sectionOrder) || !d.sectionOrder.length) {
      d.sectionOrder = DEFAULT_ORDER.slice();
    } else {
      d.sectionOrder = d.sectionOrder.filter((id) => CATEGORY_LABELS[id]);
      DEFAULT_ORDER.forEach((id) => { if (d.sectionOrder.indexOf(id) === -1) d.sectionOrder.push(id); });
    }
    const frag = elh('div');
    frag.appendChild(elh('p', 'subtle', 'Utilisez les flèches pour changer l\'ordre d\'apparition des catégories dans le livret en ligne. Les modifications sont enregistrées automatiquement.'));
    const box = elh('div');
    function render() {
      box.innerHTML = '';
      d.sectionOrder.forEach((id, i) => {
        const row = elh('div', 'order-row');
        row.appendChild(elh('span', 'handle', '⋮⋮'));
        row.appendChild(elh('span', 'order-pos', String(i + 1)));
        row.appendChild(elh('span', 'order-lbl', CATEGORY_LABELS[id] || id));
        const up = elh('button', 'btn sm', '↑');
        up.disabled = i === 0;
        up.onclick = () => { if (i > 0) { [d.sectionOrder[i - 1], d.sectionOrder[i]] = [d.sectionOrder[i], d.sectionOrder[i - 1]]; scheduleSave(); render(); } };
        const dn = elh('button', 'btn sm', '↓');
        dn.disabled = i === d.sectionOrder.length - 1;
        dn.onclick = () => { if (i < d.sectionOrder.length - 1) { [d.sectionOrder[i + 1], d.sectionOrder[i]] = [d.sectionOrder[i], d.sectionOrder[i + 1]]; scheduleSave(); render(); } };
        row.append(up, dn);
        box.appendChild(row);
      });
    }
    render();
    frag.appendChild(card('Ordre des catégories', box));
    return frag;
  }

  // Définition des panneaux (ordre du menu)
  function panels() {
    const d = content;
    return [
      ['meta', 'Présentation', () => {
        const f = elh('div');
        f.appendChild(card('Identité', (() => { const g = elh('div');
          g.appendChild(fieldText(d.meta, 'apartmentName', 'Nom de l\'appartement'));
          g.appendChild(fieldText(d.meta, 'tagline', 'Accroche'));
          g.appendChild(fieldText(d.meta, 'city', 'Ville'));
          g.appendChild(fieldText(d.meta, 'region', 'Région'));
          g.appendChild(fieldText(d.meta, 'motto', 'Devise (entre guillemets)'));
          g.appendChild(fieldText(d.meta, 'bookingUrl', 'Lien du bouton « Réservez votre prochain séjour »'));
          g.appendChild(fieldText(d.meta, 'reviewUrlBooking', 'Lien « Avis Booking.com » — affiché en bas du livret si renseigné', { ph: 'https://www.booking.com/hotel/…' }));
          g.appendChild(fieldText(d.meta, 'reviewUrlAirbnb', 'Lien « Avis Airbnb » — affiché en bas du livret si renseigné', { ph: 'https://www.airbnb.fr/rooms/…' }));
          return g; })()));
        return f;
      }],
      ['order', 'Ordre des catégories', () => orderPanel()],
      ['welcome', 'Mot de bienvenue', () => {
        const f = elh('div');
        f.appendChild(card('Titre', fieldText(d.welcome, 'title', 'Titre')));
        d.welcome.paragraphs = d.welcome.paragraphs || [];
        f.appendChild(card('Paragraphes', stringList(d.welcome.paragraphs, { addLabel: 'Ajouter un paragraphe' })));
        f.appendChild(card('Signature', fieldText(d.welcome, 'signature', 'Signature')));
        if (!Array.isArray(d.welcome.included)) d.welcome.included = [];
        f.appendChild(card('Bloc « Tout est inclus » (3 cartes recommandées)', objectList(d.welcome.included, [{ key: 'title', label: 'Titre', full: true }, { key: 'detail', label: 'Détail', textarea: true }], { titleKey: 'title', addLabel: 'Ajouter un élément' })));
        return f;
      }],
      ['fridge', 'Boissons et snacks', () => {
        const fr = d.fridge || (d.fridge = { enabled: true, title: 'Boissons et snacks', intro: '', products: [] });
        if (!Array.isArray(fr.products)) fr.products = [];
        const f = elh('div');
        f.appendChild(elh('p', 'subtle', 'Section « Boissons et snacks » : le voyageur laisse une empreinte de carte, reçoit le code du cadenas du frigo, puis vous le débitez à la fin de son séjour depuis Stripe selon ce que vous avez relevé. Le code du cadenas n’est pas ici (il reste caché) : il se règle avec la variable FRIDGE_CODE du site Netlify.'));
        const on = elh('div', 'field');
        const lab = elh('label', null, 'Afficher la section');
        const cb = elh('input'); cb.type = 'checkbox'; cb.checked = fr.enabled !== false;
        cb.addEventListener('change', () => { fr.enabled = cb.checked; scheduleSave(); });
        lab.prepend(cb); on.appendChild(lab);
        f.appendChild(card('Service', on));
        const soon = elh('div', 'field');
        const lab2 = elh('label', null, 'Frigo pas encore installé : afficher seulement « Coming soon »');
        const cb2 = elh('input'); cb2.type = 'checkbox'; cb2.checked = !!fr.comingSoon;
        cb2.addEventListener('change', () => { fr.comingSoon = cb2.checked; scheduleSave(); });
        lab2.prepend(cb2); soon.appendChild(lab2);
        f.appendChild(card('Bientôt disponible', soon));
        f.appendChild(card('Textes', (() => { const g = elh('div');
          g.appendChild(fieldText(fr, 'title', 'Titre', { ph: 'Boissons et snacks' }));
          g.appendChild(fieldText(fr, 'intro', 'Texte d’introduction', { textarea: true }));
          return g; })()));
        f.appendChild(card('Produits du frigo (prix en €, ex. 1,75)', objectList(fr.products, [{ key: 'name', label: 'Produit', full: true }, { key: 'price', label: 'Prix en € (ex. 2,50)' }], { titleKey: 'name', addLabel: 'Ajouter un produit' })));
        return f;
      }],
      ['earlyLate', 'Arrivée anticipée / départ tardif', () => {
        const e = d.earlyLate || (d.earlyLate = { enabled: true, standardCheckIn: 16, standardCheckOut: 11, earliestArrival: 12, latestDeparture: 15, pricePerHour: 5 });
        const f = elh('div');
        f.appendChild(elh('p', 'subtle', 'Les deux boutons apparaissent dans « Informations pratiques », sous l\'heure d\'arrivée et sous l\'heure de départ. Le client choisit son heure sur une horloge et paie par carte (Stripe). Chaque heure d\'écart avec l\'horaire habituel est facturée au tarif ci-dessous.'));
        const on = elh('div', 'field');
        const lab = elh('label', null, 'Activer le service');
        const cb = elh('input'); cb.type = 'checkbox'; cb.checked = e.enabled !== false;
        cb.addEventListener('change', () => { e.enabled = cb.checked; scheduleSave(); });
        lab.prepend(cb); on.appendChild(lab);
        f.appendChild(card('Service', on));
        f.appendChild(card('Horaires & tarif', (() => { const g = elh('div');
          g.appendChild(fieldText(e, 'standardCheckIn', 'Heure d\'arrivée habituelle (ex. 16)', { number: true }));
          g.appendChild(fieldText(e, 'earliestArrival', 'Arrivée la plus tôt possible (ex. 12)', { number: true }));
          g.appendChild(fieldText(e, 'standardCheckOut', 'Heure de départ habituelle (ex. 11)', { number: true }));
          g.appendChild(fieldText(e, 'latestDeparture', 'Départ le plus tard possible (ex. 15)', { number: true }));
          g.appendChild(fieldText(e, 'pricePerHour', 'Prix par heure supplémentaire, en € (ex. 5)', { number: true }));
          g.appendChild(fieldText(e, 'notifyEmail', 'Email qui reçoit chaque demande payée', { ph: 'bpf.immo71@gmail.com' }));
          return g; })()));
        f.appendChild(card('Textes (optionnel)', (() => { const g = elh('div');
          g.appendChild(fieldText(e, 'title', 'Titre', { ph: 'Besoin de plus de temps ?' }));
          g.appendChild(fieldText(e, 'intro', 'Texte d\'introduction (laisser vide = texte automatique)', { textarea: true }));
          return g; })()));
        return f;
      }],
      ['payments', 'Paiements (caution & exceptionnel)', () => {
        const dep = d.deposit || (d.deposit = { enabled: true, amounts: [300, 600, 1200, 2400], intro: '', cardText: '' });
        const exc = d.exceptional || (d.exceptional = { enabled: true, maxAmount: 2000, intro: '', cardText: '' });
        if (!Array.isArray(dep.amounts)) dep.amounts = [300, 600, 1200, 2400];
        const f = elh('div');
        f.appendChild(elh('p', 'subtle', 'Deux boutons dans la section « Paiements ». Dépôt de garantie : le voyageur laisse une empreinte de carte (aucun débit) et reçoit un contrat par email ; vous débitez en cas de dégât depuis l\'administration. Paiement exceptionnel : le voyageur règle un montant convenu avec vous (plafonné). Les emails et le contrat partent dès que RESEND_API_KEY (ou le SMTP) est configuré.'));

        const mkToggle = (obj, label) => { const w = elh('div', 'field'); const l = elh('label', null, label); const cb = elh('input'); cb.type = 'checkbox'; cb.checked = obj.enabled !== false; cb.addEventListener('change', () => { obj.enabled = cb.checked; scheduleSave(); }); l.prepend(cb); w.appendChild(l); return w; };

        // Dépôt de garantie
        f.appendChild(card('Dépôt de garantie', (() => {
          const g = elh('div');
          g.appendChild(mkToggle(dep, 'Proposer le dépôt de garantie'));
          const amt = elh('div', 'field');
          amt.appendChild(elh('label', null, 'Montants proposés, en € (séparés par des virgules)'));
          const inp = elh('input'); inp.type = 'text'; inp.value = dep.amounts.join(', ');
          inp.addEventListener('input', () => { dep.amounts = inp.value.split(',').map((s) => parseInt(String(s).replace(/[^0-9]/g, ''), 10)).filter((n) => n > 0); scheduleSave(); });
          amt.appendChild(inp); g.appendChild(amt);
          g.appendChild(fieldText(dep, 'intro', 'Texte d\'introduction (page caution)', { textarea: true }));
          g.appendChild(fieldText(dep, 'cardText', 'Texte sous le bouton (livret)', { textarea: true }));
          return g;
        })()));

        // Paiement exceptionnel
        f.appendChild(card('Paiement exceptionnel', (() => {
          const g = elh('div');
          g.appendChild(mkToggle(exc, 'Proposer le paiement exceptionnel'));
          g.appendChild(fieldText(exc, 'maxAmount', 'Plafond du montant, en € (ex. 2000)', { number: true }));
          g.appendChild(fieldText(exc, 'intro', 'Texte d\'introduction (page paiement)', { textarea: true }));
          g.appendChild(fieldText(exc, 'cardText', 'Texte sous le bouton (livret)', { textarea: true }));
          return g;
        })()));
        return f;
      }],
      ['stayServices', 'Services du séjour (ménage, draps)', () => {
        const ss = d.stayServices || (d.stayServices = { enabled: true, cleaning: { enabled: true, price: 40, slots: ['Matin (9h – 12h)', 'Après-midi (13h – 17h)'] }, linen: { enabled: true, price: 10, maxQty: 6, contents: '2 oreillers, housse de couette, drap housse et 2 serviettes' } });
        const cl = ss.cleaning || (ss.cleaning = { enabled: true, price: 40, slots: [] });
        const li = ss.linen || (ss.linen = { enabled: true, price: 10, maxQty: 6 });
        if (!Array.isArray(cl.slots)) cl.slots = [];
        const f = elh('div');
        f.appendChild(elh('p', 'subtle', 'Carte « Services du séjour » dans « Informations pratiques » : un bouton « Demander un ménage » (le client choisit le jour et un créneau) et un bouton « Draps supplémentaires » (nombre de jeux). Paiement par carte via Stripe ; vous recevez un email à l\'adresse indiquée dans « Arrivée anticipée / départ tardif ».'));
        const check = (obj, label) => { const w = elh('div', 'field'); const lb = elh('label', null, label); const cb = elh('input'); cb.type = 'checkbox'; cb.checked = obj.enabled !== false; cb.addEventListener('change', () => { obj.enabled = cb.checked; scheduleSave(); }); lb.prepend(cb); w.appendChild(lb); return w; };
        f.appendChild(card('Carte', (() => { const g = elh('div'); g.appendChild(check(ss, 'Afficher la carte')); g.appendChild(fieldText(ss, 'title', 'Titre', { ph: 'Services du séjour' })); g.appendChild(fieldText(ss, 'intro', 'Texte d\'introduction (optionnel)', { textarea: true })); return g; })()));
        f.appendChild(card('Ménage en cours de séjour', (() => { const g = elh('div'); g.appendChild(check(cl, 'Proposer ce service')); g.appendChild(fieldText(cl, 'price', 'Prix du ménage, en € (ex. 40)', { number: true }));
          g.appendChild(elh('p', 'subtle', 'Créneaux proposés au client (un par ligne) :'));
          const ta = elh('textarea'); ta.rows = 3; ta.value = cl.slots.join('\n'); ta.addEventListener('input', () => { cl.slots = ta.value.split('\n').map((x) => x.trim()).filter(Boolean); scheduleSave(); }); g.appendChild(ta);
          return g; })()));
        f.appendChild(card('Draps supplémentaires', (() => { const g = elh('div'); g.appendChild(check(li, 'Proposer ce service')); g.appendChild(fieldText(li, 'price', 'Prix d\'un jeu, en € (ex. 10)', { number: true })); g.appendChild(fieldText(li, 'maxQty', 'Nombre maximum de jeux par commande (ex. 6)', { number: true })); g.appendChild(fieldText(li, 'contents', 'Contenu d\'un jeu', { ph: '2 oreillers, housse de couette, drap housse et 2 serviettes' })); return g; })()));
        return f;
      }],
      ['practical', 'Infos pratiques', () => {
        const f = elh('div');
        const w = d.practical.wifi || (d.practical.wifi = {});
        f.appendChild(card('Wi-Fi', (() => { const g = elh('div'); g.appendChild(fieldText(w, 'network', 'Réseau (SSID)')); g.appendChild(fieldText(w, 'password', 'Mot de passe')); return g; })()));
        const ar = d.practical.arrival || (d.practical.arrival = {});
        f.appendChild(card('Arrivée & départ', (() => { const g = elh('div');
          g.appendChild(fieldText(ar, 'checkIn', 'Heure d\'arrivée'));
          g.appendChild(fieldText(ar, 'checkOut', 'Heure de départ'));
          g.appendChild(fieldText(ar, 'keys', 'Remise des clés (texte)', { textarea: true }));
          g.appendChild(fieldText(ar, 'keyboxCode', 'Code de la boîte à clés (affiché au clic sur le bouton)'));
          g.appendChild(fieldText(ar, 'instructions', 'Instructions détaillées (optionnel)', { textarea: true }));
          return g; })()));
        const ad = d.practical.address || (d.practical.address = {});
        f.appendChild(card('Adresse & accès', (() => { const g = elh('div');
          g.appendChild(fieldText(ad, 'full', 'Adresse complète'));
          g.appendChild(fieldText(ad, 'floor', 'Étage / porte'));
          g.appendChild(fieldText(ad, 'buildingCode', 'Code immeuble'));
          g.appendChild(fieldText(ad, 'parking', 'Stationnement', { textarea: true }));
          return g; })()));
        const as = d.practical.assistance || (d.practical.assistance = {});
        as.phones = as.phones || [];
        const cc = elh('div');
        cc.appendChild(elh('label', null, 'Téléphones d\'assistance'));
        cc.appendChild(stringList(as.phones, { addLabel: 'Ajouter un numéro' }));
        cc.appendChild(fieldText(as, 'availability', 'Disponibilité'));
        f.appendChild(card('Assistance', cc));
        return f;
      }],
      ['comfort', 'Le logement', () => {
        const f = elh('div');
        f.appendChild(card('Introduction', fieldText(d.comfort, 'intro', 'Introduction', { textarea: true })));
        d.comfort.sections = d.comfort.sections || [];
        const box = elh('div');
        function r() {
          box.innerHTML = '';
          d.comfort.sections.forEach((s, si) => {
            const c = elh('div', 'card');
            const h = elh('div', 'obj-head'); h.appendChild(elh('h3', null, s.title || 'Rubrique'));
            const del = elh('button', 'btn sm danger', '✕'); del.onclick = () => { d.comfort.sections.splice(si, 1); scheduleSave(); r(); };
            h.appendChild(del); c.appendChild(h);
            const tf = fieldText(s, 'title', 'Titre'); tf.querySelector('input').addEventListener('input', (e) => h.querySelector('h3').textContent = e.target.value);
            c.appendChild(tf);
            s.items = s.items || [];
            c.appendChild(stringList(s.items, { addLabel: 'Ajouter une consigne' }));
            box.appendChild(c);
          });
          const add = elh('button', 'addbtn', '+ Ajouter une rubrique'); add.onclick = () => { d.comfort.sections.push({ title: 'Nouvelle rubrique', items: [] }); scheduleSave(); r(); };
          box.appendChild(add);
        }
        r(); f.appendChild(box);
        return f;
      }],
      ['banner', 'Photos du bandeau (haut de page)', () => {
        const b = d.banner || (d.banner = { caption: 'Visite du logement', images: [] });
        if (!Array.isArray(b.images)) b.images = [];
        const f = elh('div');
        f.appendChild(elh('p', 'subtle', 'Bandeau photo sous le nom du logement : les photos défilent en fondu lent, le voyageur peut aussi toucher les points ou balayer. Les photos sont réduites automatiquement avant l\'envoi. Format paysage recommandé (16/9). La catégorie « Le logement en images » n\'existe plus.'));
        f.appendChild(card('Légende', fieldText(b, 'caption', 'Légende affichée sur la photo', { ph: 'Visite du logement' })));
        const box = elh('div');
        const render = () => {
          box.innerHTML = '';
          const thumbs = elh('div', 'thumbs');
          b.images.forEach((src, ii) => {
            const th = elh('div', 'thumb');
            const img = elh('img'); img.src = '/preview/' + src; th.appendChild(img);
            const rm = elh('button', 'rm', '✕'); rm.onclick = () => { b.images.splice(ii, 1); scheduleSave(); render(); };
            const l = elh('button', 'mv l', '‹'); l.onclick = () => { if (ii > 0) { [b.images[ii - 1], b.images[ii]] = [b.images[ii], b.images[ii - 1]]; scheduleSave(); render(); } };
            const r = elh('button', 'mv r', '›'); r.onclick = () => { if (ii < b.images.length - 1) { [b.images[ii + 1], b.images[ii]] = [b.images[ii], b.images[ii + 1]]; scheduleSave(); render(); } };
            th.append(rm, l, r); thumbs.appendChild(th);
          });
          box.appendChild(thumbs);
          const up = elh('div', 'uploader');
          const file = elh('input'); file.type = 'file'; file.accept = 'image/*'; file.multiple = true;
          // Réduction côté navigateur (1500 px, JPEG) pour un bandeau rapide à charger
          const shrink = (f) => new Promise((resolve) => {
            const url = URL.createObjectURL(f); const im = new Image();
            im.onload = () => {
              const k = Math.min(1, 1500 / im.width); const c = document.createElement('canvas');
              c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
              c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
              c.toBlob((bl) => resolve(new File([bl], f.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.82);
            };
            im.onerror = () => resolve(f); im.src = url;
          });
          file.addEventListener('change', async () => {
            if (!file.files.length) return;
            toast('Préparation des photos…');
            const fd = new FormData();
            for (const f2 of Array.from(file.files)) fd.append('photos', await shrink(f2));
            try {
              const r = await fetch('/api/upload?folder=banner', { method: 'POST', body: fd });
              const j = await r.json();
              if (!j.ok) throw new Error(j.error || 'échec');
              b.images.push(...j.paths); scheduleSave(); render(); toast('Photos ajoutées ✓', 'ok');
            } catch (err) { toast('Échec : ' + err.message, 'err'); }
          });
          up.append(elh('span', null, 'Ajouter des photos : '), file);
          box.appendChild(up);
        };
        render();
        f.appendChild(card('Photos (dans l\'ordre d\'affichage)', box));
        return f;
      }],
      ['rules', 'Règles', () => {
        const f = elh('div');
        d.rules.respect = d.rules.respect || [];
        f.appendChild(card('Le respect des lieux', stringList(d.rules.respect, { addLabel: 'Ajouter une règle' })));
        return f;
      }],
      ['departure', 'Avant le départ', () => {
        const f = elh('div');
        if (!d.departure) d.departure = { intro: '', items: [], thanks: '' };
        d.departure.items = d.departure.items || [];
        f.appendChild(card('Introduction (optionnel)', fieldText(d.departure, 'intro', 'Texte d\'introduction', { textarea: true })));
        f.appendChild(card('Consignes avant de partir', stringList(d.departure.items, { addLabel: 'Ajouter une consigne' })));
        f.appendChild(card('Remerciement', fieldText(d.departure, 'thanks', 'Message de remerciement', { textarea: true })));
        return f;
      }],
      ['discover', 'Découvrir', () => placesPanel(d.discover)],
      ['eat', 'Où manger', () => directoryPanel(d.eat)],
      ['drinks', 'Bars & gourmandises', () => directoryPanel(d.drinks)],
      ['services', 'Services & locations', () => directoryPanel(d.services)],
      ['shops', 'Commerces & courses', () => directoryPanel(d.shops)],
      ['escapes', 'Grandes escapades', () => placesPanel(d.escapes)],
      ['numbers', 'Numéros utiles', () => {
        const f = elh('div');
        const NF = [{ key: 'label', label: 'Libellé' }, { key: 'number', label: 'Numéro' }];
        d.numbers.emergency = d.numbers.emergency || []; d.numbers.daily = d.numbers.daily || [];
        f.appendChild(card('Urgences', objectList(d.numbers.emergency, NF, { titleKey: 'label', addLabel: 'Ajouter un numéro' })));
        f.appendChild(card('Au quotidien', objectList(d.numbers.daily, NF, { titleKey: 'label', addLabel: 'Ajouter un numéro' })));
        return f;
      }],
      ['reviews', 'Avis des voyageurs', () => {
        const f = elh('div');
        if (!d.reviews) d.reviews = { intro: '', source: 'Booking.com', items: [] };
        d.reviews.items = d.reviews.items || [];
        f.appendChild(card('Introduction (optionnel)', fieldText(d.reviews, 'intro', 'Texte d\'introduction', { textarea: true })));
        f.appendChild(card('Source', fieldText(d.reviews, 'source', 'Plateforme d\'origine des avis (ex. Booking.com)')));
        const REVIEW_FIELDS = [
          { key: 'author', label: 'Prénom' },
          { key: 'country', label: 'Pays' },
          { key: 'score', label: 'Note (ex. 9,5)' },
          { key: 'text', label: 'Avis', full: true, textarea: true },
        ];
        f.appendChild(card('Avis', objectList(d.reviews.items, REVIEW_FIELDS, { titleKey: 'author', addLabel: 'Ajouter un avis' })));
        return f;
      }],
      ['goodbye', 'Au revoir', () => {
        const f = elh('div');
        f.appendChild(card('Titre', fieldText(d.goodbye, 'title', 'Titre')));
        f.appendChild(card('Message', fieldText(d.goodbye, 'text', 'Message d\'au revoir', { textarea: true })));
        return f;
      }],
    ];
  }

  /* ─────────── Publication ─────────── */
  function openPublish() {
    const modal = $('publishModal'), body = $('publishBody');
    modal.classList.add('open');
    body.innerHTML = '<p><span class="spin"></span> Analyse des changements…</p>';
    fetch('/api/status').then((r) => r.json()).then((j) => {
      if (j.error) { body.innerHTML = '<p style="color:var(--danger)">Erreur : ' + j.error + '</p>'; return; }
      if (j.clean) { body.innerHTML = '<p>Aucun changement à publier — le site en ligne est déjà à jour.</p>'; $('publishConfirm').style.display = 'none'; return; }
      $('publishConfirm').style.display = '';
      const kindCls = (k) => k === 'Ajouté' ? 'add' : (k === 'Supprimé' ? 'del' : 'mod');
      let h = '<p style="margin-bottom:14px">Ces changements seront publiés en ligne :</p>';
      h += j.files.map((f) => `<div class="chg"><span class="k ${kindCls(f.kind)}">${f.kind}</span><span class="f">${f.file}</span></div>`).join('');
      h += '<div class="field" style="margin-top:18px"><label>Description de la mise à jour (optionnel)</label><input type="text" id="commitMsg" placeholder="ex. Mise à jour des restaurants"></div>';
      body.innerHTML = h;
    }).catch((e) => body.innerHTML = '<p style="color:var(--danger)">Erreur : ' + e.message + '</p>');
  }
  function closePublish() { $('publishModal').classList.remove('open'); $('publishConfirm').style.display = ''; }
  async function doPublish() {
    const btn = $('publishConfirm'); const msg = (document.getElementById('commitMsg') || {}).value || '';
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Publication…';
    try {
      await save(); // garantir l'enregistrement
      const r = await fetch('/api/publish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: msg }) });
      const j = await r.json();
      if (!j.ok) throw new Error((j.step ? '[' + j.step + '] ' : '') + (j.error || 'échec'));
      closePublish(); toast('Publié ✓ — Netlify déploie la mise à jour.', 'ok');
    } catch (e) { toast('Publication : ' + e.message, 'err'); }
    finally { btn.disabled = false; btn.textContent = 'Publier maintenant'; }
  }

  /* ─────────── Init ─────────── */
  function buildNav(list) {
    const nav = $('sidenav'); nav.innerHTML = '';
    list.forEach(([id, label], i) => {
      const a = elh('a', i === 0 ? 'active' : '', label); a.href = '#' + id; a.dataset.id = id;
      a.onclick = (e) => { e.preventDefault(); show(id); };
      nav.appendChild(a);
    });
  }
  const cachePanels = {};
  let PANELS = [];
  function show(id) {
    const main = $('main'); main.innerHTML = '';
    document.querySelectorAll('.sidenav a').forEach((a) => a.classList.toggle('active', a.dataset.id === id));
    const def = PANELS.find((p) => p[0] === id); if (!def) return;
    main.appendChild(head(def[1]));
    const panel = elh('div', 'panel active');
    panel.appendChild(def[2]());
    main.appendChild(panel);
    window.scrollTo(0, 0);
  }

  async function init() {
    try {
      const cfg = await (await fetch('/api/config')).json();
      $('appName').textContent = cfg.appName || 'Livret';
      document.title = 'Éditeur — ' + (cfg.appName || 'Livret');
      content = await (await fetch('/api/content')).json();
    } catch (e) { document.getElementById('main').innerHTML = '<p style="padding:40px;color:var(--danger)">Impossible de charger le contenu : ' + e.message + '</p>'; return; }
    PANELS = panels();
    buildNav(PANELS.map((p) => [p[0], p[1]]));
    show(PANELS[0][0]);
    setState('Prêt', 'saved');

    $('publishBtn').onclick = openPublish;
    $('publishCancel').onclick = closePublish;
    $('publishModal').addEventListener('click', (e) => { if (e.target === $('publishModal')) closePublish(); });
    $('publishConfirm').onclick = doPublish;
  }
  init();
})();
