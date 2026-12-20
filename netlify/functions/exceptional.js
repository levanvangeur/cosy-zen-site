// Paiement exceptionnel : montant libre saisi par le voyageur (plafonné), débit immédiat par carte.
//  POST { name, email, amount(cents), motif }  → { url }  (Checkout Stripe en mode « payment »)
// Variable d'environnement requise : STRIPE_SECRET_KEY. Plafond réglable dans content.json → exceptional.maxAmount (en €).

const json = (status, body) => ({ statusCode: status, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Méthode non autorisée.' });
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return json(503, { error: 'Paiement momentanément indisponible. Contactez-nous directement.' });

  let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Requête invalide.' }); }
  const name = String(b.name || '').trim().slice(0, 100);
  const email = String(b.email || '').trim().slice(0, 150);
  const motif = String(b.motif || '').trim().slice(0, 200);
  const amount = Number(b.amount);
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return json(400, { error: 'Merci de renseigner votre nom et un email valide.' });

  const headers = event.headers || {};
  const origin = process.env.URL || (headers.host ? 'https://' + headers.host : '');
  let content = {};
  try { content = await (await fetch(origin + '/content.json')).json(); } catch { return json(500, { error: 'Configuration introuvable.' }); }
  const cfg = content.exceptional || {};
  if (cfg.enabled === false) return json(403, { error: 'Service non proposé pour ce logement.' });
  const maxCents = Math.round(Number(cfg.maxAmount || 2000) * 100);
  if (!Number.isInteger(amount) || amount < 100) return json(400, { error: 'Le montant doit être d\'au moins 1 €.' });
  if (amount > maxCents) return json(400, { error: `Le montant dépasse le plafond autorisé (${(maxCents / 100).toLocaleString('fr-FR')} €). Contactez-nous pour un montant supérieur.` });
  const apt = (content.meta || {}).apartmentName || 'Logement';

  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set('locale', 'fr');
  form.set('customer_email', email);
  form.set('success_url', `${origin}/paiement.html?paid=1`);
  form.set('cancel_url', `${origin}/paiement.html`);
  form.set('line_items[0][quantity]', '1');
  form.set('line_items[0][price_data][currency]', 'eur');
  form.set('line_items[0][price_data][unit_amount]', String(amount));
  form.set('line_items[0][price_data][product_data][name]', `Paiement exceptionnel — ${apt}`);
  if (motif) form.set('line_items[0][price_data][product_data][description]', motif.slice(0, 180));
  form.set('payment_intent_data[receipt_email]', email);
  form.set('payment_intent_data[description]', `Paiement exceptionnel — ${apt} — ${name}${motif ? ' — ' + motif : ''}`.slice(0, 300));
  const meta = { kind: 'exceptional', guest: name, apartment: apt, motif };
  Object.entries(meta).forEach(([k, v]) => { form.set(`metadata[${k}]`, v); form.set(`payment_intent_data[metadata][${k}]`, v); });

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/x-www-form-urlencoded' }, body: form,
  });
  const data = await res.json();
  if (!res.ok || !data.url) { console.error('Stripe :', data && data.error && data.error.message); return json(502, { error: 'Impossible de lancer le paiement. Réessayez ou contactez-nous.' }); }
  return json(200, { url: data.url });
};
