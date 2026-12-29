// Lecture de la page Foot24 du club (prochain match de chaque équipe). Ne fait jamais échouer la construction.
import fs from 'node:fs';
const MONTHS = { janvier: 1, février: 2, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, août: 8, aout: 8, septembre: 9, octobre: 10, novembre: 11, décembre: 12, decembre: 12 };
const decode = (s) => String(s).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const pad = (n) => String(n).padStart(2, '0');

// L'année n'est pas affichée par Foot24 : on prend la plus proche à partir d'aujourd'hui (jusqu'à 60 jours dans le passé).
const inferYear = (month, day, today) => {
  const y = Number(today.slice(0, 4));
  const limit = new Date(today + 'T00:00:00Z').getTime() - 60 * 864e5;
  return new Date(Date.UTC(y, month - 1, day)).getTime() < limit ? y + 1 : y;
};

export const parseFoot24 = (html, today) => {
  const out = []; let blocks = 0;
  for (const sec of html.split('<section class="break-inside-avoid-page">').slice(1)) {
    const h = sec.match(/<h2[^>]*>\s*([^<]+?)\s*<\/h2>/); if (!h) continue;
    const dm = decode(h[1]).match(/(\d{1,2})\s+([A-Za-zéèûôîàç]+)/); const mo = dm && MONTHS[dm[2].toLowerCase()];
    if (!mo) continue;
    const date = `${inferYear(mo, +dm[1], today)}-${pad(mo)}-${pad(dm[1])}`;
    for (const li of sec.split('<li ').slice(1)) {
      blocks++;
      const time = (li.match(/leading-5 ">\s*(\d{1,2}:\d{2})\s*</) || [])[1];
      const team = decode((li.match(/bg-pitch-tint[^>]*>([^<]+)</) || [])[1] || '');
      const comp = decode((li.match(/<\/span>\s*<span>([^<]*)<\/span>\s*<\/div>/) || [])[1] || '');
      const t = li.match(/<span class="[^"]*">([^<]+)<\/span>\s*<span class="text-\[13px\] text-muted">[^<]*<\/span>\s*<span class="[^"]*">([^<]+)<\/span>/);
      const addr = decode((li.match(/<div class="text-xs text-muted">([^<]*)<\/div>/) || [])[1] || '');
      if (!time || !team || !t) continue;
      const a = decode(t[1]), b = decode(t[2]); const home = /vacresse/i.test(a);
      out.push({ date, time: time.padStart(5, '0'), team, comp, opp: home ? b : a, home, address: addr });
    }
  }
  return { matches: out, blocks };
};

export const loadFoot24 = async (url, today) => {
  try {
    let html;
    const file = (typeof process !== 'undefined' && process.env.FOOT24_FILE) || '';
    if (file) html = fs.readFileSync(file, 'utf8');
    else { const r = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; FCVacresseSite)' } }); if (!r.ok) throw new Error('HTTP ' + r.status); html = await r.text(); }
    const { matches, blocks } = parseFoot24(html, today);
    if (!matches.length) console.warn(`[Foot24] aucun match lu${blocks ? ' (structure de la page modifiée ?)' : ''} : le site utilise uniquement les matchs du Google Sheet.`);
    else console.log(`[Foot24] ${matches.length} match(s) lu(s).`);
    return matches;
  } catch (e) { console.warn('[Foot24] lecture impossible (' + e.message + ') : le site utilise uniquement les matchs du Google Sheet.'); return []; }
};
