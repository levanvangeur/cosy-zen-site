/* Page « Paiement exceptionnel » : montant saisi par le voyageur (plafonné), débit immédiat. */
(function () {
  'use strict';
  const root = document.getElementById('pay');
  const params = new URLSearchParams(location.search);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  fetch('content.json', { cache: 'no-store' }).then((r) => r.json()).then(init).catch(() => {
    root.innerHTML = '<p class="hz-lead">Page momentanément indisponible.</p>';
  });

  async function init(data) {
    const cfg = data.exceptional || {};
    const apt = (data.meta || {}).apartmentName || '';
    const maxAmount = Number(cfg.maxAmount || 2000);
    document.title = 'Paiement exceptionnel — ' + apt;
    const head = `<div class="hz-apt">${esc(apt)}</div><h1>Paiement exceptionnel</h1>`;
    if (cfg.enabled === false) { root.innerHTML = head + '<p class="hz-lead">Ce service n\'est pas proposé pour ce logement.</p>'; return; }

    if (params.get('paid') === '1') {
      history.replaceState(null, '', 'paiement.html');
      root.innerHTML = head + `<div class="hz-ok"><div class="hz-star">✦</div>
        <h2 class="fr-h2">Paiement reçu, merci !</h2>
        <p class="hz-lead">Votre paiement a bien été enregistré. Un reçu vous a été envoyé par email par Stripe.</p>
        <a class="hz-pay" style="display:inline-block;text-decoration:none" href="index.html">Retour au livret</a></div>`;
      return;
    }

    root.innerHTML = head + `<p class="hz-lead">${esc(cfg.intro || 'Réglez ici un montant convenu avec nous (prestation supplémentaire, service particulier…). Le montant est celui que nous avons fixé ensemble.')}</p>
      <form class="hz-form" id="payForm" novalidate>
        <label>Nom et prénom<input name="name" autocomplete="name" required></label>
        <label>Email (pour le reçu)<input name="email" type="email" autocomplete="email" required></label>
        <label>Montant à régler (€)
          <div class="pay-amount-wrap"><input name="amount" type="number" inputmode="decimal" min="1" step="0.01" max="${esc(maxAmount)}" placeholder="ex. 45" required></div>
        </label>
        <div class="pay-cap">Montant maximum en ligne : ${esc(maxAmount.toLocaleString('fr-FR'))} €. Au-delà, contactez-nous.</div>
        <label>Motif (facultatif)<input name="motif" type="text" maxlength="160" placeholder="ex. prestation convenue"></label>
        <div class="hz-err" id="payErr" role="alert"></div>
        <button class="hz-pay" id="payGo" type="submit">Payer</button>
      </form>
      <p class="hz-note">Paiement sécurisé par carte via Stripe : nous ne voyons ni ne conservons vos numéros de carte.</p>`;

    document.getElementById('payForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const err = document.getElementById('payErr'), go = document.getElementById('payGo');
      err.textContent = '';
      const f = new FormData(ev.target);
      const name = String(f.get('name') || '').trim();
      const email = String(f.get('email') || '').trim();
      const motif = String(f.get('motif') || '').trim();
      const m = parseFloat(String(f.get('amount') || '').replace(',', '.'));
      const amount = isFinite(m) ? Math.round(m * 100) : 0;
      if (!name || !/^\S+@\S+\.\S+$/.test(email)) { err.textContent = 'Merci de renseigner votre nom et un email valide.'; return; }
      if (!(amount >= 100)) { err.textContent = 'Le montant doit être d\'au moins 1 €.'; return; }
      if (amount > Math.round(maxAmount * 100)) { err.textContent = `Le montant dépasse le plafond (${maxAmount.toLocaleString('fr-FR')} €). Contactez-nous.`; return; }
      go.disabled = true; go.textContent = 'Redirection…';
      try {
        const r = await fetch('/.netlify/functions/exceptional', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, email, amount, motif }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.url) throw new Error(d.error || 'Service indisponible pour le moment.');
        location.href = d.url;
      } catch (e) {
        err.textContent = e.message; go.disabled = false; go.textContent = 'Payer';
      }
    });
  }
})();
