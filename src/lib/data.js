// Toutes les pages lisent ce fichier. Les données viennent d'un Google Sheet (lu à chaque construction du site).
// Variables : SHEET_ID (identifiant du classeur) · SHEET_DIR (dossier de CSV, pour tester en local).
import fs from 'node:fs';
import { loadFoot24 } from './foot24.js';
const env = (k) => (import.meta.env && import.meta.env[k]) || (typeof process !== 'undefined' && process.env && process.env[k]) || '';
const SHEET_ID = env('SHEET_ID'), SHEET_DIR = env('SHEET_DIR');
const TZ = 'Europe/Brussels';

// ---------- Lecture du classeur ----------
const parseCsv = (txt) => {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
};
// Renvoie les lignes d'un onglet sous forme d'objets {titre de colonne: valeur}. Lignes vides ignorées.
const tab = async (name) => {
  let txt = '';
  if (SHEET_DIR) { const p = `${SHEET_DIR}/${name}.csv`; txt = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : ''; }
  else if (SHEET_ID) {
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(name)}`;
    const r = await fetch(url);
    // On préfère faire échouer la construction (l'ancien site reste en ligne) plutôt que publier un site vide.
    if (!r.ok) throw new Error(`Google Sheet : onglet « ${name} » illisible (HTTP ${r.status}). Le classeur est-il partagé en lecture « avec le lien » ?`);
    txt = await r.text();
    if (txt.trimStart().startsWith('<')) throw new Error(`Google Sheet : onglet « ${name} » introuvable ou classeur non partagé.`);
  } else return [];
  const [head, ...rest] = parseCsv(txt.replace(/^\uFEFF/, ''));
  if (!head) return [];
  return rest.filter((r) => r.some((v) => v.trim() !== '')).map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
};
// Récupère une colonne par début de titre (tolère « Heure (ex. …) », « Photo (lien…) », etc.)
const col = (o, start) => { const k = Object.keys(o).find((h) => h.toLowerCase().startsWith(start.toLowerCase())); return k ? o[k] : ''; };
const num = (v) => { const n = parseInt(String(v).replace(/\s/g, ''), 10); return Number.isFinite(n) ? n : null; };
const norm = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const slugify = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Dates : jj/mm/aaaa ou aaaa-mm-jj  →  'aaaa-mm-jj'
const ymd = (v) => { v = String(v).trim(); let m;
  if ((m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return ''; };
// Heures : 15:00, 15h00, 15:00:00  →  '15:00'
const hm = (v) => { const m = String(v).trim().match(/^(\d{1,2})\s*[:hH]\s*(\d{2})/); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''; };
// Heure de Bruxelles → date ISO avec le bon décalage (été/hiver)
const brx = (d, t) => {
  const [y, mo, da] = d.split('-').map(Number); const [h, mi] = (t || '00:00').split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, da, h, mi);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess));
  const g = (k) => Number(parts.find((p) => p.type === k).value);
  const asBrx = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'));
  const off = Math.round((asBrx - guess) / 6e4);
  const a = Math.abs(off);
  return `${d}T${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}:00${off < 0 ? '-' : '+'}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
};
// Images : liens Google Drive → lien direct affichable ; autres liens et chemins du site inchangés
const img = (v) => { v = String(v || '').trim(); if (!v) return '';
  const m = v.match(/drive\.google\.com\/file\/d\/([\w-]+)/) || v.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([\w-]+)/) || v.match(/drive\.google\.com\/thumbnail\?(?:[^#]*&)?id=([\w-]+)/);
  return m ? `https://lh3.googleusercontent.com/d/${m[1]}=w1600` : v; };
const yes = (v) => !/^(non|no|false|0)$/i.test(String(v).trim());

export const fmt = (d) => new Date(d).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: TZ });
export const day = (d) => new Date(d + 'T12:00:00').getDate();
export const month = (d) => new Date(d + 'T12:00:00').toLocaleDateString('fr-BE', { month: 'long' });

const [rCfg, rTeams, rTrain, rPlayers, rMatches, rEvents, rPeople, rPhotos, rSponsors, rSlides, rFaq, rClubs, rDivers] = await Promise.all(
  ['Config', 'Équipes', 'Entraînements', 'Joueurs', 'Matchs', 'Événements', 'Personnes du club', 'Photos du club', 'Sponsors', 'Diaporama', 'FAQ', 'Clubs', 'Divers'].map(tab));

// ---------- Club ----------
const cfg = Object.fromEntries(rCfg.map((r) => [col(r, 'Clé'), col(r, 'Valeur')]));
const c = (k, d = '') => cfg[k] || d;
export const club = {
  name: c('nom', 'FC Vacresse'), full: c('nom_complet', 'Royal Football Club Vacresse'), season: c('saison', '2026-2027'),
  address: c('adresse', 'Rue Valère Letot 16 A, 7050 Herchies'), email: c('contact_direction', 'direction@vacresse.com'),
  ffa: c('ffa', c('rbfa', 'https://www.rbfa.be/fr/club/2396/equipes')), roi: c('roi'), shop: c('boutique'), foot24Auto: yes(c('foot24_auto', 'OUI')), foot24: c('foot24', 'https://www.foot24.be/fr/iframe/rfc-vacresse?per_page=999')
};
export const contacts = [
  { title: 'Direction', email: c('contact_direction', 'direction@vacresse.com'), text: 'Direction du club, Secrétariat, partenariats, sponsoring, ...' },
  { title: 'Coordination sportive', email: c('contact_coordination', 'coordination@vacresse.com'), text: 'École des jeunes, Section séniors, Question pratique sur les équipes, les entraînements, ...' }
];
export const divers = rDivers.map((d, i) => ({ title: col(d, 'Titre'), text: col(d, 'Texte'), link: col(d, 'Lien'), cta: col(d, 'Texte du bouton') || 'Consulter', o: num(col(d, 'Ordre')) ?? 5000 + i })).filter((d) => d.title).sort((a, b) => a.o - b.o);
export const nav = [['/', 'Accueil'], ['/club', 'Le club'], ['/matchs', 'Matchs'], ['/equipes', 'Équipes'], ['/evenements', 'Événements'], ['/contact', 'Contact'], ...(divers.length ? [['/divers', 'Divers']] : [])];

// ---------- Équipes ----------
const fallbackTeams = [['Équipe première A', 'premiere-a'], ['Équipe première B', 'premiere-b'], ['Réserve', 'reserve'], ['U17 A', 'u17-a'], ['U17 B', 'u17-b'], ['U15', 'u15'], ['U14', 'u14'], ['U12', 'u12'], ['U11', 'u11'], ['U10', 'u10'], ['U9', 'u9'], ['U8 A', 'u8-a'], ['U8 B', 'u8-b'], ['U7', 'u7'], ['U6', 'u6']].map(([n, s]) => ({ Équipe: n, Identifiant: s }));
const dayOrder = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const STAFF = ['Entraîneur', 'Adjoint', 'Délégué', 'Staff'];
const teamRows = (rTeams.length ? rTeams : fallbackTeams).filter((t) => col(t, 'Équipe'));
const slugOf = Object.fromEntries(teamRows.map((t) => [col(t, 'Équipe'), col(t, 'Identifiant') || slugify(col(t, 'Équipe'))]));
// « U17 A », « u17a », « U17  A » ou l'identifiant « u17-a » désignent la même équipe
const slugByNorm = Object.fromEntries(teamRows.flatMap((t) => { const sl = slugOf[col(t, 'Équipe')]; return [[norm(col(t, 'Équipe')), sl], [norm(sl), sl]]; }));
const teamSlug = (v) => slugByNorm[norm(v)];
export const teams = teamRows.map((t) => {
  const name = col(t, 'Équipe'), slug = slugOf[name];
  return {
    name, slug, staff: col(t, 'Staff'), ffa: col(t, 'Lien FFA') || col(t, 'Lien RBFA'),
    trainings: rTrain.filter((x) => teamSlug(col(x, 'Équipe')) === slug).map((x) => ({ day: col(x, 'Jour'), time: col(x, 'Heure'), place: col(x, 'Lieu') })).sort((a, b) => dayOrder.indexOf(a.day) - dayOrder.indexOf(b.day)),
    players: rPlayers.filter((p) => teamSlug(col(p, 'Équipe')) === slug).map((p) => ({ first: col(p, 'Prénom'), last: col(p, 'Nom'), number: num(col(p, 'Numéro')), position: col(p, 'Poste'), photo: img(col(p, 'Photo')), matches: num(col(p, 'Matchs')), goals: num(col(p, 'Buts')) }))
      .sort((a, b) => (STAFF.includes(a.position) ? 1 : 0) - (STAFF.includes(b.position) ? 1 : 0) || (a.number ?? 999) - (b.number ?? 999))
  };
});
export const teamName = (slug) => teams.find((t) => t.slug === slug)?.name ?? slug;

// ---------- Matchs ----------
const sheetEvents = rMatches.map((m) => {
  const d = ymd(col(m, 'Date')), t = hm(col(m, 'Heure')), team = teamSlug(col(m, 'Équipe')), opp = col(m, 'Adversaire');
  if (!d || !team || !opp) { console.warn(`[Matchs] ligne ignorée (équipe « ${col(m, 'Équipe')} », date « ${col(m, 'Date')} », adversaire « ${opp} ») : équipe inconnue, date illisible ou adversaire vide.`); return null; }
  const home = !/^ext/i.test(col(m, 'Domicile'));
  const status = col(m, 'Statut') || 'À venir';
  const us = num(col(m, 'Score FC')), them = num(col(m, 'Score adv'));
  const done = status === 'Terminé' && us != null && them != null;
  return { type: 'match', team, day: d, date: brx(d, t || '00:00'), opp, home, status, place: col(m, 'Lieu (auto)') || (home ? club.address : ''), oppLogo: img(col(m, 'Logo adv')),
    title: home ? `${club.name} — ${opp}` : `${opp} — ${club.name}`, score: done ? (home ? `${us} – ${them}` : `${them} – ${us}`) : null };
}).filter(Boolean);

// Prochains matchs lus sur Foot24 : complètent le Google Sheet (le Sheet a toujours priorité pour une même équipe et un même jour)
const logoByClub = Object.fromEntries(rClubs.map((r) => [norm(col(r, 'Club')), img(col(r, 'Logo'))]).filter(([k, v]) => k && v));
const f24alias = { '1a': 'premierea', '1b': 'premiereb', reserven: 'reserve', reserves: 'reserve' };
const todayBrx = new Date().toLocaleDateString('sv-SE', { timeZone: TZ });
const f24 = club.foot24Auto && club.foot24 ? await loadFoot24(club.foot24, todayBrx) : [];
const f24Events = f24.map((m) => {
  const team = teamSlug(f24alias[norm(m.team)] || m.team);
  if (!team) { console.warn(`[Foot24] équipe « ${m.team} » inconnue : match ignoré.`); return null; }
  if (sheetEvents.some((e) => e.team === team && e.day === m.date)) return null;
  return { type: 'match', team, day: m.date, date: brx(m.date, m.time), opp: m.opp, home: m.home, status: 'À venir', place: m.home ? club.address : m.address, oppLogo: logoByClub[norm(m.opp)] || '',
    title: m.home ? `${club.name} — ${m.opp}` : `${m.opp} — ${club.name}`, score: null, source: 'foot24' };
}).filter(Boolean);
export const events = [...sheetEvents, ...f24Events].sort((a, b) => a.date.localeCompare(b.date));

// ---------- Événements du club ----------
export const clubEvents = rEvents.filter((e) => yes(col(e, 'Publié') || 'OUI')).map((e) => ({ title: col(e, 'Titre'), date: ymd(col(e, 'Date')), time: hm(col(e, 'Heure')), place: col(e, 'Lieu'), description: col(e, 'Description'), image: img(col(e, 'Image')), link: col(e, 'Lien') }))
  .filter((e) => e.title && e.date).sort((a, b) => a.date.localeCompare(b.date));

// ---------- Personnes ----------
const grp = { président: 'president', president: 'president', coordinateur: 'coordinateur', comité: 'comite', comite: 'comite', coach: 'coach', formateur: 'coach', formateurs: 'coach' };
const byOrder = (a, b) => (a.o ?? 9999) - (b.o ?? 9999);
export const people = rPeople.map((p, i) => ({ grp: grp[col(p, 'Groupe').toLowerCase()] || 'comite', name: col(p, 'Nom'), role: col(p, 'Rôle'), phone: col(p, 'Téléphone'), photo: img(col(p, 'Photo')), o: num(col(p, 'Ordre')) ?? 5000 + i })).filter((p) => p.name).sort(byOrder);
export const clubPhotos = rPhotos.map((p, i) => ({ img: img(col(p, 'Image')), title: col(p, 'Titre'), category: col(p, 'Catégorie'), o: num(col(p, 'Ordre')) ?? 5000 + i })).filter((p) => p.img).sort(byOrder);
export const sponsors = rSponsors.map((s, i) => ({ name: col(s, 'Nom'), img: img(col(s, 'Logo')), url: col(s, 'Site'), o: num(col(s, 'Ordre')) ?? 5000 + i })).filter((s) => s.name).sort(byOrder);

// ---------- Diaporama (photos du club par défaut si l'onglet est vide) ----------
const defaultSlides = [
  { img: '/equipe.jpg', title: club.full, text: 'Un club familial et local.', link: '/equipes', cta: 'Nos équipes' },
  { img: '/herbe.jpg', title: 'Prochains matchs', text: 'Toutes les équipes, tous les week-ends.', link: '/matchs', cta: 'Voir les matchs' },
  { img: '/enfant.jpg', title: 'École des jeunes', text: 'Viens jouer avec nous.', link: '/contact', cta: 'Nous contacter' }
];
const sl = rSlides.map((s, i) => ({ img: img(col(s, 'Image')), title: col(s, 'Titre'), text: col(s, 'Texte'), link: col(s, 'Lien') || '/', cta: col(s, 'Texte du bouton') || 'Découvrir', o: num(col(s, 'Ordre')) ?? 5000 + i })).filter((s) => s.img && s.title).sort(byOrder);
export const slides = sl.length ? sl : defaultSlides;

export const faq = rFaq.map((f) => ({ q: col(f, 'Question'), a: col(f, 'Réponse') })).filter((f) => f.q && f.a);
