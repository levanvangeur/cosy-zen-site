/* Page « Dépôt de garantie » : empreinte de carte (aucun débit) puis contrat PDF envoyé par email.
 * Les montants proposés viennent de content.json → deposit.amounts (en €). */
(function () {
  'use strict';
  const root = document.getElementById('cau');
  const params = new URLSearchParams(location.search);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = (n) => Number(n).toLocaleString('fr-FR') + ' €';

  fetch('content.json', { cache: 'no-store' }).then((r) => r.json()).then(init).catch(() => {
    root.innerHTML = '<p class="hz-lead">Page momentanément indisponible.</p>';
  });

  async function init(data) {
    const cfg = data.deposit || {};
    const apt = (data.meta || {}).apartmentName || '';
    const amounts = (cfg.amounts && cfg.amounts.length ? cfg.amounts : [300, 600, 1200, 2400]).map(Number);
    document.title = 'Dépôt de garantie — ' + apt;
    const head = `<div class="hz-apt">${esc(apt)}</div><h1>Dépôt de garantie</h1>`;
    if (cfg.enabled === false) { root.innerHTML = head + '<p class="hz-lead">Ce service n\'est pas proposé pour ce logement.</p>'; return; }

    // Retour de Stripe : empreinte validée → finalisation (contrat + email)
    const sid = params.get('ok') === '1' && params.get('sid') ? params.get('sid') : null;
    if (sid) {
      history.replaceState(null, '', 'caution.html');
      root.innerHTML = head + '<p class="hz-lead">Validation de votre empreinte en cours…</p>';
      try {
        const r = await fetch('/.netlify/functions/deposit?sid=' + encodeURIComponent(sid), { cache: 'no-store' });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.ok) throw new Error(d.error || 'Confirmation impossible.');
        const first = d.guest ? ' ' + esc(String(d.guest).split(' ')[0]) : '';
        const dl = d.pdfBase64
          ? `<a class="hz-pay dep-dl" download="${esc(d.filename || 'contrat-caution.pdf')}" href="data:application/pdf;base64,${d.pdfBase64}">Télécharger mon contrat (PDF)</a>`
          : '';
        root.innerHTML = head + `<div class="hz-ok"><div class="hz-star">✦</div>
          <h2 class="fr-h2">Empreinte validée, merci${first} !</h2>
          <p class="hz-lead">Aucun montant n'a été débité. Votre contrat de dépôt de garantie vous a été envoyé par email${d.emailed === false ? ' (envoi en cours)' : ''}.</p>
          ${dl}</div>`;
      } catch (e) {
        root.innerHTML = head + `<div class="hz-ok"><p class="hz-lead">Nous n'avons pas pu confirmer votre empreinte (${esc(e.message)}). Si votre carte a été validée, contactez-nous.</p>
          <a class="hz-pay" style="display:inline-block;text-decoration:none" href="caution.html">Réessayer</a></div>`;
      }
      return;
    }

    root.innerHTML = head + `<p class="hz-lead">${esc(cfg.intro || 'Pour la durée de votre séjour, une empreinte de carte est enregistrée en garantie. Aucun montant n\'est débité : la carte ne sera prélevée qu\'en cas de dégradation constatée.')}</p>
      <form class="hz-form" id="depForm" novalidate>
        <label>Nom et prénom<input name="name" autocomplete="name" required></label>
        <label>Email (pour le contrat)<input name="email" type="email" autocomplete="email" required></label>
        <div class="hz-two">
          <label>Arrivée<input name="checkin" type="date" required></label>
          <label>Départ<input name="checkout" type="date" required></label>
        </div>
        <label style="margin-bottom:6px">Montant de la garantie</label>
        <div class="dep-amounts" id="depAmounts">
          ${amounts.map((a, i) => `<button type="button" class="dep-amount${i === 0 ? ' on' : ''}" data-amt="${a}">${esc(eur(a))}<small>empreinte</small></button>`).join('')}
        </div>
        <div class="pm-reassure"><span>🔒</span><span><b>Aucun débit.</b> Seule une empreinte est enregistrée. En l'absence de dégradation, rien n'est prélevé et l'empreinte devient caduque à la fin du séjour.</span></div>
        <label class="fr-check"><input type="checkbox" name="ok" required><span>Je reconnais laisser une empreinte de carte en garantie et j'accepte qu'elle soit débitée, à hauteur du préjudice réel, uniquement en cas de dégradation, perte ou manquement constaté.</span></label>
        <div class="hz-err" id="depErr" role="alert"></div>
        <button class="hz-pay" id="depGo" type="submit">Laisser l'empreinte de garantie</button>
      </form>
      <p class="hz-note">Empreinte sécurisée par carte via Stripe : nous ne voyons ni ne conservons vos numéros de carte. Un contrat vous est envoyé par email comme preuve.</p>`;

    let amount = amounts[0] * 100;
    const box = document.getElementById('depAmounts');
    box.addEventListener('click', (e) => {
      const b = e.target.closest('.dep-amount'); if (!b) return;
      box.querySelectorAll('.dep-amount').forEach((x) => x.classList.toggle('on', x === b));
      amount = Math.round(Number(b.dataset.amt) * 100);
    });

    document.getElementById('depForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const err = document.getElementById('depErr'), go = document.getElementById('depGo');
      err.textContent = '';
      const f = new FormData(ev.target);
      const body = {
        name: String(f.get('name') || '').trim(), email: String(f.get('email') || '').trim(),
        checkin: String(f.get('checkin') || ''), checkout: String(f.get('checkout') || ''), amount,
      };
      if (!body.name || !/^\S+@\S+\.\S+$/.test(body.email)) { err.textContent = 'Merci de renseigner votre nom et un email valide.'; return; }
      if (!body.checkin || !body.checkout) { err.textContent = 'Merci d\'indiquer vos dates de séjour.'; return; }
      if (body.checkout < body.checkin) { err.textContent = 'La date de départ doit suivre la date d\'arrivée.'; return; }
      if (!f.get('ok')) { err.textContent = 'Merci de cocher l\'autorisation pour continuer.'; return; }
      go.disabled = true; go.textContent = 'Redirection…';
      try {
        const r = await fetch('/.netlify/functions/deposit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.url) throw new Error(d.error || 'Service indisponible pour le moment.');
        location.href = d.url;
      } catch (e) {
        err.textContent = e.message; go.disabled = false; go.textContent = 'Laisser l\'empreinte de garantie';
      }
    });
  }
})();
