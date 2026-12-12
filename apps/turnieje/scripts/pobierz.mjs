// Pobiera turnieje z kalendarza PZST (nadchodzące + archiwum), skrutinerów z zakładek „Sędziowie”,
// położenie sal (OpenStreetMap), trasy z domu (OSRM) i prognozę pogody (Open-Meteo).
// Wynik: data/turnieje.json. Uruchamiane przez GitHub Actions (Node 20, bez dodatkowych pakietów).
import { readFile, writeFile } from "node:fs/promises";

const FILE = "data/turnieje.json";
const CAL = "https://baza.polskitaniec.org/cal/";
const HOME = { lat: 52.2297, lng: 21.0122 }; // dom (Warszawa) – od niego liczone są trasy
const UA = { "User-Agent": "turnieje-i-skrutinerzy (GitHub Actions)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();
const k4 = (p) => p.lat.toFixed(4) + "," + p.lng.toFixed(4);
const ymd = (d) => d.toISOString().slice(0, 10);
const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });

async function get(url, opt = {}, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url, { ...opt, headers: { ...UA, ...(opt.headers || {}) } }); if (r.ok) return r; }
    catch (e) { }
    await sleep(1500 * (i + 1));
  }
  throw new Error("Nie udało się pobrać: " + url);
}
const decode = (s) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

// --- skrutinerzy z HTML zakładki „Sędziowie”
function judges(html) {
  const i = html.search(/<h4[^>]*>\s*Skrutinerzy\s*<\/h4>/); if (i < 0) return [];
  const part = html.slice(i).split(/<\/main>/)[0];
  return [...part.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => {
    const li = m[1];
    const role = norm(decode((li.match(/<strong>([\s\S]*?)<\/strong>/) || [, ""])[1])).replace(/^\(|\)$/g, "") || "Skrutiner";
    const lic = [...li.matchAll(/<span[^>]*class="badge[^"]*"[^>]*>([\s\S]*?)<\/span>/g)].map((b) => norm(decode(b[1]))).join(", ");
    const rest = norm(decode(li.replace(/<strong>[\s\S]*?<\/strong>/g, "").replace(/<span[\s\S]*?<\/span>/g, "")));
    const mm = rest.match(/^(.*?)\s+-\s+(.*?)\s*(?:\[([^\]]*)\])?$/);
    return { name: mm ? mm[1] : rest, role, city: mm ? mm[2] : "", org: mm && mm[3] ? mm[3] : "", lic };
  }).filter((s) => s.name);
}

const old = JSON.parse(await readFile(FILE, "utf8").catch(() => '{"comps":[]}'));
const oldById = Object.fromEntries(old.comps.map((c) => [String(c.id), c]));
const vKey = (v) => [v.address, v.zip, v.city].join("|");
const known = {}; // położenia sal już ustalone wcześniej
old.comps.forEach((c) => c.venues.forEach((v) => { if (v.lat) known[vKey(v)] = [v.lat, v.lng] }));

// --- lista turniejów: nadchodzące (z HTML) + archiwum (JSON)
const calHtml = await (await get(CAL)).text();
const cur = JSON.parse(calHtml.match(/window\.APP_PROPS\s*=\s*(\{[\s\S]*?\});\s*<\/script>/)[1]).itemOptions.comps;
const arc = (await (await get(CAL + "archive", { headers: { Accept: "application/json" } })).json()).items;
const seen = {};
const list = [...arc, ...cur].filter((c) => { const k = c.source + c.id; if (seen[k]) return false; seen[k] = 1; return true; });
console.log("Turniejów w kalendarzu i archiwum:", list.length);

const comps = list.map((c) => {
  const base = c.source === "ztn" ? "https://baza.taniec-nowoczesny.pl/reg/" : "https://baza.polskitaniec.org/reg/";
  const o = oldById[String(c.id)];
  return {
    id: c.id, source: c.source, name: norm(c.competitionName), dateStart: c.dateStart, dateEnd: c.dateEnd || c.dateStart,
    city: (c.city && c.city.name) || "",
    venues: (c.venues || []).map((v) => ({ name: v.name || "", address: v.address || "", zip: v.zipCode || "", city: v.city || "", lat: v.lat, lng: v.lng })),
    url: (c.urls && (c.urls.registration || c.urls.website)) || "",
    judgesUrl: base + c.id + "/judges",
    scrutineers: o ? o.scrutineers : [], status: o ? o.status : "nie opublikowano",
  };
});

// --- skrutinerzy: nadchodzące zawsze, archiwalne tylko gdy jeszcze ich nie mamy (zmieniają się rzadko)
const need = comps.filter((c) => c.dateEnd >= ymd(new Date(Date.now() - 14 * 864e5)) || !c.scrutineers.length);
let i = 0, fails = 0;
async function worker() {
  while (i < need.length) {
    const c = need[i++];
    try {
      const s = judges(await (await get(c.judgesUrl, {}, 2)).text());
      if (s.length || c.dateEnd >= today) { c.scrutineers = s; c.status = s.length ? "ok" : "nie opublikowano"; }
    } catch (e) { fails++; }
    await sleep(200);
  }
}
await Promise.all([worker(), worker(), worker()]);
console.log("Sprawdzone zakładki „Sędziowie”:", need.length, "· błędy:", fails);

// --- położenie sal (Nominatim: max 1 zapytanie na sekundę)
async function geocode(q) {
  try { const j = await (await get("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=pl&q=" + encodeURIComponent(q), { headers: { "Accept-Language": "pl" } }, 2)).json(); await sleep(1100); return j[0] ? [+(+j[0].lat).toFixed(5), +(+j[0].lon).toFixed(5)] : null; }
  catch (e) { await sleep(1100); return null; }
}
const geo = {};
for (const c of comps) {
  if (!c.venues.length) c.venues = [{ name: "", address: "", zip: "", city: c.city.replace(/\s+k\.\s+.*/, ""), lat: null, lng: null }];
  for (const v of c.venues) {
    if (v.lat) continue;
    const k = vKey(v);
    if (!(k in geo)) {
      if (known[k]) geo[k] = known[k];
      else {
        const city = (v.city || c.city).replace(/\s+k\.\s+.*/, "");
        geo[k] = (v.address && await geocode(v.address.replace(/,?\s*\d{2}-\d{3}.*$/, "") + ", " + city)) || (v.zip && await geocode(v.zip + " " + city)) || await geocode(city);
      }
    }
    if (geo[k]) { v.lat = geo[k][0]; v.lng = geo[k][1]; }
  }
}

// --- turnieje, których nie ma już w kalendarzu ani archiwum, zostają z poprzednich danych
const ids = new Set(comps.map((c) => String(c.id)));
const all = [...old.comps.filter((c) => !ids.has(String(c.id))), ...comps].sort((a, b) => a.dateStart.localeCompare(b.dateStart) || a.city.localeCompare(b.city, "pl"));

// --- trasy z domu (OSRM, tabela odległości)
const routes = old.routes || {};
const R = (routes[k4(HOME)] = routes[k4(HOME)] || {});
const pts = [...new Set(all.flatMap((c) => c.venues.filter((v) => v.lat).map(k4)))].filter((k) => !R[k]);
const sw = (k) => k.split(",").reverse().join(",");
for (let j = 0; j < pts.length; j += 80) {
  const part = pts.slice(j, j + 80);
  try {
    const t = await (await get("https://router.project-osrm.org/table/v1/driving/" + [k4(HOME), ...part].map(sw).join(";") + "?sources=0&annotations=distance,duration")).json();
    part.forEach((k, n) => { const d = t.distances[0][n + 1], s = t.durations[0][n + 1]; if (d != null) R[k] = [Math.round(d / 100) / 10, Math.round(s)]; });
  } catch (e) { console.log("Trasy: błąd", e.message); }
  await sleep(1000);
}

// --- prognoza pogody: dom + miejsca turniejów w najbliższych 16 dniach
const lim = ymd(new Date(Date.parse(today) + 15 * 864e5));
const wk = new Set([HOME.lat.toFixed(2) + "," + HOME.lng.toFixed(2)]);
all.forEach((c) => { if (c.dateEnd >= today && c.dateStart <= lim) { const v = c.venues.find((x) => x.lat); if (v) wk.add(v.lat.toFixed(2) + "," + v.lng.toFixed(2)); } });
const loc = {};
for (const k of wk) {
  const [la, lo] = k.split(",");
  try { const j = await (await get(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&timezone=Europe%2FWarsaw&forecast_days=16`)).json(); if (j.daily) loc[k] = j.daily; }
  catch (e) { }
}
const weather = Object.keys(loc).length ? { fetched: new Date().toISOString(), loc } : old.weather || null;

const out = { updated: new Date().toISOString(), source: CAL, routes, weather, comps: all };
await writeFile(FILE, JSON.stringify(out));
console.log("Zapisano", all.length, "turniejów, z czego", all.filter((c) => c.scrutineers.length).length, "ze skrutinerami.");
