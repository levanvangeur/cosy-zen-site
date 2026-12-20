// Dépôt de garantie : empreinte de carte bancaire (aucun débit), puis contrat PDF généré et envoyé par email.
//  POST { name, email, checkin, checkout, amount(cents) }  → { url }  (Checkout Stripe en mode « setup »)
//  GET  ?sid=cs_…                                          → { ok, guest, pdfBase64, filename }  (finalisation via l'admin)
//
// Variables d'environnement du site Netlify du livret :
//   STRIPE_SECRET_KEY   clé secrète Stripe du bailleur (obligatoire)
// La génération du contrat + l'envoi des emails + l'enregistrement sont faits par admin.logementsparay.fr
// (fonction deposit-finalize), appelée ici serveur-à-serveur.

const json = (status, body) => ({ statusCode: status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const stripe = (key, path, opts) => fetch('https://api.stripe.com/v1' + path, Object.assign({}, opts, {
  headers: Object.assign({ Authorization: 'Bearer ' + key }, (opts && opts.headers) || {}),
}));
const ADMIN = 'https://admin.logementsparay.fr';

function slugFromOrigin(origin, headers) {
  try { return new URL(origin).hostname.split('.')[0]; }
  catch { return String((headers && headers.host) || '').split('.')[0]; }
}

exports.handler = async (event) => {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return json(503, { error: 'Service momentanément indisponible. Contactez-nous directement.' });
  const headers = event.headers || {};
  const origin = process.env.URL || (headers.host ? 'https://' + headers.host : '');
  const slug = slugFromOrigin(origin, headers);

  // ───── Finalisation après empreinte validée (contrat + emails) ─────
  if (event.httpMethod === 'GET') {
    const sid = String((event.queryStringParameters || {}).sid || '');
    if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(sid)) return json(400, { error: 'Lien invalide.' });
    try {
      const r = await fetch(`${ADMIN}/.netlify/functions/deposit-finalize?apt=${encodeURIComponent(slug)}&sid=${encodeURIComponent(sid)}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return json(r.status, { error: d.error || 'Finalisation impossible.' });
      return json(200, d);
    } catch (e) { return json(502, { error: 'Finalisation indisponible pour le moment.' }); }
  }

  if (event.httpMethod !== 'POST') return json(405, { error: 'Méthode non autorisée.' });
  let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Requête invalide.' }); }
  const name = String(b.name || '').trim().slice(0, 100);
  const email = String(b.email || '').trim().slice(0, 150);
  const checkin = String(b.checkin || '');
  const checkout = String(b.checkout || '');
  const amount = Number(b.amount);
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return json(400, { error: 'Merci de renseigner votre nom et un email valide.' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checkin) || !/^\d{4}-\d{2}-\d{2}$/.test(checkout)) return json(400, { error: 'Merci d\'indiquer les dates de votre séjour.' });

  let content = {};
  try { content = await (await fetch(origin + '/content.json')).json(); } catch { return json(500, { error: 'Configuration introuvable.' }); }
  const cfg = content.deposit || {};
  if (cfg.enabled === false) return json(403, { error: 'Service non proposé pour ce logement.' });
  const allowed = (cfg.amounts && cfg.amounts.length ? cfg.amounts : [300, 600, 1200, 2400]).map((n) => Math.round(Number(n) * 100));
  if (!allowed.includes(amount)) return json(400, { error: 'Montant de caution invalide.' });
  const apt = (content.meta || {}).apartmentName || 'Logement';

  const form = (obj) => { const f = new URLSearchParams(); Object.entries(obj).forEach(([k, v]) => f.set(k, v)); return f; };
  const post = async (path, obj) => {
    const r = await stripe(key, path, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form(obj) });
    return { ok: r.ok, data: await r.json().catch(() => ({})) };
  };

  // 1. Client Stripe (porte la carte, pour un éventuel débit ultérieur en cas de dégradation)
  const cus = await post('/customers', { name, email, description: `Caution — ${apt}`, 'metadata[kind]': 'deposit', 'metadata[apartment]': apt, 'metadata[apartment_slug]': slug });
  if (!cus.ok || !cus.data.id) { console.error('Stripe customer :', cus.data.error && cus.data.error.message); return json(502, { error: 'Impossible de lancer la validation. Réessayez ou contactez-nous.' }); }

  // 2. Session Checkout « setup » = empreinte (aucun prélèvement)
  const meta = { kind: 'deposit', guest: name, email, apartment: apt, apartment_slug: slug, amount: String(amount), checkin, checkout, accepted_at: new Date().toISOString() };
  const sess = { mode: 'setup', currency: 'eur', locale: 'fr', customer: cus.data.id,
    success_url: `${origin}/caution.html?ok=1&sid={CHECKOUT_SESSION_ID}`, cancel_url: `${origin}/caution.html`,
    'custom_text[submit][message]': 'Aucun montant n’est débité : seule une empreinte de votre carte est enregistrée en garantie. Elle ne sera débitée qu’en cas de dégradation constatée.',
    'setup_intent_data[description]': `Caution ${(amount / 100).toLocaleString('fr-FR')} € — ${apt} — ${name}` };
  Object.entries(meta).forEach(([k, v]) => { sess[`metadata[${k}]`] = v; sess[`setup_intent_data[metadata][${k}]`] = v; });
  const cs = await post('/checkout/sessions', sess);
  if (!cs.ok || !cs.data.url) { console.error('Stripe session :', cs.data.error && cs.data.error.message); return json(502, { error: 'Impossible de lancer la validation. Réessayez ou contactez-nous.' }); }
  return json(200, { url: cs.data.url });
};
