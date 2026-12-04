// Klicktest im Browser (Playwright + Chromium). Die Dienste (Kacheln, BRouter, Photon, Overpass, Open-Meteo) werden
// hier NACHGEBILDET: Antworten im gleichen Format, aber erfunden. Der Test prüft also den Code von Gipfel & Gasse, nicht die Dienste.
// Aufruf: node test/ui.js   (vorher sh build.sh). Bildschirmfotos landen in test/out/.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const RR = require('../src/00-rechnen.js');

const DIST = path.join(__dirname, '..', 'dist', 'Gipfel-und-Gasse.html');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });

// 1×1-PNG, hellgrün, als Kachel
const KACHEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN89+7dfwAJbgPi8QnTiQAAAABJRU5ErkJggg==', 'base64');
const RAD = Math.PI / 180;
function abstand(a, b) {
  const dLat = (b[1] - a[1]) * RAD, dLon = (b[0] - a[0]) * RAD;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(s));
}
const zaehler = { brouter: 0, photon: 0, overpass: 0, wetter: 0, hoehe: 0 };

// BRouter nachbilden: Linie mit leichtem Knick, Höhe als Welle, drei Wegarten
const brouterAdressen = [];   // zuletzt gefragte Adressen (Profil und Werte prüfen)
function brouter(url) {
  zaehler.brouter++;
  brouterAdressen.push(url); if (brouterAdressen.length > 50) brouterAdressen.shift();
  const ll = new URL(url).searchParams.get('lonlats').split('|').map(s => s.split(',').map(Number));
  const [a, b] = ll;
  const n = 40, coords = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, knick = Math.sin(t * Math.PI) * 0.002;
    const lon = a[0] + (b[0] - a[0]) * t + knick, lat = a[1] + (b[1] - a[1]) * t;
    coords.push([+lon.toFixed(6), +lat.toFixed(6), Math.round(620 + 180 * Math.sin(t * Math.PI) + 15 * Math.sin(t * 20))]);
  }
  const tags = ['highway=residential surface=asphalt', 'highway=track tracktype=grade2', 'highway=path surface=ground sac_scale=mountain_hiking'];
  const kopf = ['Longitude', 'Latitude', 'Elevation', 'Distance', 'CostPerKm', 'ElevCost', 'TurnCost', 'NodeCost', 'InitialCost', 'WayTags', 'NodeTags', 'Time', 'Energy'];
  const msgs = [kopf];
  let seg = 0;
  for (let k = 1; k <= 3; k++) {
    const bis = Math.round(n * k / 3);
    let m = 0;
    for (let i = seg + 1; i <= bis; i++) m += abstand(coords[i - 1], coords[i]);
    const c = coords[bis];
    msgs.push([String(Math.round(c[0] * 1e6)), String(Math.round(c[1] * 1e6)), String(c[2]), String(Math.round(m)), '1000', '0', '0', '0', '0', tags[k - 1], '', '0', '0']);
    seg = bis;
  }
  const voicehints = [[10, 2, 0, 300, -90], [27, 6, 0, 200, 30]];   // links abbiegen, leicht rechts
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { creator: 'BRouter-Nachbildung', messages: msgs, voicehints }, geometry: { type: 'LineString', coordinates: coords } }] };
}

function server() {
  return new Promise(res => {
    const s = http.createServer((req, rsp) => {
      rsp.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      rsp.end(fs.readFileSync(DIST));
    }).listen(0, '127.0.0.1', () => res(s));
  });
}

// Höhenkachel (Terrarium-PNG): schiefe Ebene, nach Osten mit 38° ansteigend, für die Hangneigung
function hangKachel(z, y) {
  const zlib = require('zlib');
  const n = Math.pow(2, z), lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / n)));
  const mpp = 40075016.686 * Math.cos(lat) / (256 * n), schritt = mpp * Math.tan(38 * Math.PI / 180);
  const zeilen = Buffer.alloc(256 * (1 + 256 * 3));
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const v = 1000 + i * schritt + 32768, o = j * (1 + 768) + 1 + i * 3;
    zeilen[o] = Math.floor(v / 256); zeilen[o + 1] = Math.floor(v) % 256; zeilen[o + 2] = Math.floor((v % 1) * 256);
  }
  const stueck = (art, daten) => {
    const l = Buffer.alloc(4); l.writeUInt32BE(daten.length);
    const k = Buffer.concat([Buffer.from(art), daten]), c = Buffer.alloc(4); c.writeUInt32BE(zlib.crc32(k) >>> 0);
    return Buffer.concat([l, k, c]);
  };
  const kopf = Buffer.alloc(13); kopf.writeUInt32BE(256, 0); kopf.writeUInt32BE(256, 4); kopf[8] = 8; kopf[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), stueck('IHDR', kopf), stueck('IDAT', zlib.deflateSync(zeilen)), stueck('IEND', Buffer.alloc(0))]);
}

async function dienste(ctx) {
  // Waymarked Trails nicht nachgebildet: antwortet wie überlastet, dann fragt die App Overpass (eigene Prüfung unten)
  await ctx.route(/(hiking|mtb)\.waymarkedtrails\.org\/api/, r => r.fulfill({ status: 503, contentType: 'text/html', body: '<html>busy</html>' }));
  await ctx.route(/tile\.opentopomap\.org|tile\.openstreetmap\.org|tile\.waymarkedtrails\.org/, r => r.fulfill({ status: 200, contentType: 'image/png', body: KACHEL }));
  await ctx.route(/brouter\.de\/brouter/, r => {
    const u = r.request().url();
    const ll = new URL(u).searchParams.get('lonlats');
    if (ll.startsWith('0.0')) return r.fulfill({ status: 400, contentType: 'text/plain', body: 'position not mapped in existing datafile' });
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(brouter(u)) });
  });
  await ctx.route(/photon\.komoot\.io\/reverse/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ features: [{ geometry: { coordinates: [11.3747, 47.7535] }, properties: { name: 'Stadtplatz', city: 'Teststadt' } }] }) }));
  await ctx.route(/photon\.komoot\.io\/api/, r => { zaehler.photon++; r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ features: [
    { geometry: { coordinates: [11.2578, 47.6262] }, properties: { name: 'Testgipfel', osm_key: 'natural', osm_value: 'peak', state: 'Bayern', country: 'Deutschland' } },
    { geometry: { coordinates: [11.3747, 47.7535] }, properties: { name: 'Teststadt', osm_key: 'place', osm_value: 'town', state: 'Bayern', country: 'Deutschland', extent: [11.33, 47.78, 11.42, 47.73] } }
  ] }) }); });
  await ctx.route(/wikipedia\.org\/api\/rest_v1\/page\/summary\//, r => {
    zaehler.wiki = (zaehler.wiki || 0) + 1;
    const titel = decodeURIComponent(r.request().url().split('/summary/')[1]).replace(/_/g, ' ');
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ type: 'standard', title: titel,
      extract: 'Das ' + titel + ' ist ein Ort zum Testen.', thumbnail: { source: 'https://upload.wikimedia.org/test/klein.png' }, content_urls: { mobile: { page: 'https://de.m.wikipedia.org/wiki/' + encodeURIComponent(titel) } } }) });
  });
  await ctx.route(/upload\.wikimedia\.org/, r => r.fulfill({ status: 200, contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }));
  await ctx.route(/wikidata\.org\/w\/api\.php/, r => {
    const id = /ids=(Q\d+)/.exec(r.request().url())[1];
    const sl = { Q2: { dewiki: { title: 'Alte Burg (Teststadt)' } }, Q4: { enwiki: { title: 'Test hut' } } }[id] || {};
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ entities: { [id]: { sitelinks: sl } } }) });
  });
  await ctx.route(/overpass-api\.de/, r => {
    zaehler.overpass++;
    const q = decodeURIComponent((r.request().postData() || '').replace(/^data=/, ''));
    const bb = /\[bbox:(-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\]/.exec(q);
    if (bb) {
      // Stadt: Sehenswürdigkeiten im Ausschnitt, verteilt um die Mitte
      // um den Testgipfel an festen Stellen (sonst hinge die Lage am zuletzt geladenen Ausschnitt), anderswo um die Mitte
      const amGipfel = +bb[1] < 47.6262 && +bb[3] > 47.6262 && +bb[2] < 11.2578 && +bb[4] > 11.2578;
      const la = amGipfel ? 47.6262 : (+bb[1] + +bb[3]) / 2, lo = amGipfel ? 11.2578 : (+bb[2] + +bb[4]) / 2;
      const dl = amGipfel ? 0.0012 : (+bb[3] - +bb[1]) / 6, dn = amGipfel ? 0.0018 : (+bb[4] - +bb[2]) / 6;
      const el = [
        { type: 'way', id: 101, center: { lat: la + dl, lon: lo }, tags: { tourism: 'museum', name: 'Stadtmuseum', wikipedia: 'de:Stadtmuseum', opening_hours: 'Mo-Su 00:00-24:00', 'check_date:opening_hours': '2022-03-01', website: 'https://museum.example' } },
        { type: 'node', id: 102, lat: la - dl, lon: lo + dn, tags: { historic: 'castle', name: 'Alte Burg', wikidata: 'Q2' } },
        { type: 'node', id: 103, lat: la, lon: lo - dn, tags: { amenity: 'place_of_worship', name: 'Stadtkirche', wikidata: 'Q3' } },
        { type: 'node', id: 104, lat: la + dl, lon: lo + dn, tags: { tourism: 'viewpoint', name: 'Aussicht Schlossberg' } },
        { type: 'way', id: 105, center: { lat: la - dl, lon: lo - dn }, tags: { leisure: 'park', name: 'Hofgarten' } },
        { type: 'node', id: 106, lat: la + dl / 2, lon: lo + dn / 2, tags: { amenity: 'ice_cream', name: 'Eis-Café' } },
        { type: 'node', id: 107, lat: la - dl / 2, lon: lo, tags: { tourism: 'artwork', name: 'Bronzeschwein' } },
        { type: 'node', id: 108, lat: la, lon: lo + dn / 3, tags: { amenity: 'toilets' } }
      ];
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ elements: el }) });
    }
    const m = /around:\d+,(-?[\d.]+),(-?[\d.]+)/.exec(q);
    const lat = +m[1], lon = +m[2];
    if (q.includes('[!"highway"]')) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ elements: [
      { type: 'way', id: 41, center: { lat: lat + 0.0001, lon }, tags: { name: 'Schloss Test', historic: 'castle', wikidata: 'Q2', opening_hours: 'Mo-Su 00:00-24:00', fee: 'yes' } },
      { type: 'node', id: 42, lat: lat - 0.0001, lon: lon + 0.0001, tags: { name: 'Bäckerei Test', shop: 'bakery' } }
    ] }) });
    // Gipfelbuch: ein Gipfel gut 20 m neben dem ersten Punkt der Spur
    if (q.includes('"natural"="peak"')) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ elements: [
      { type: 'node', id: 51, lat: lat + 0.0002, lon, tags: { natural: 'peak', name: 'Aufnahmegipfel', ele: '1502' } },
      { type: 'node', id: 52, lat: lat + 0.01, lon, tags: { natural: 'peak', name: 'Fernberg', ele: '2100' } }
    ] }) });
    if (q.includes('planetarium')) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ elements: [
      { type: 'node', id: 31, lat: lat + 0.01, lon, tags: { tourism: 'museum', name: 'Heimatmuseum', opening_hours: 'Mo-Su 00:00-24:00', wikipedia: 'de:Heimatmuseum' } },
      { type: 'way', id: 32, center: { lat: lat + 0.002, lon }, tags: { leisure: 'sports_centre', sport: 'swimming', name: 'Hallenbad Test' } },
      { type: 'node', id: 33, lat, lon, tags: { amenity: 'cinema' } }
    ] }) });
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ elements: [
      { type: 'node', id: 11, lat: lat + 0.001, lon: lon + 0.0005, tags: { amenity: 'drinking_water' } },
      { type: 'node', id: 12, lat: lat + 0.004, lon: lon + 0.001, tags: { tourism: 'alpine_hut', name: 'Testhütte', opening_hours: 'Mai–Okt', wikidata: 'Q4' } },
      { type: 'way', id: 13, center: { lat: lat + 0.002, lon: lon - 0.001 }, tags: { leisure: 'playground' } },
      { type: 'node', id: 14, lat: lat + 0.006, lon: lon, tags: { natural: 'peak', name: 'Testberg', ele: '1234' } }
    ] }) });
  });
  await ctx.route(/api\.open-meteo\.com\/v1\/forecast.*current=/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ current: { time: '2026-11-02T12:00', temperature_2m: 18.4, weather_code: 1 } }) }));
  await ctx.route(/api\.open-meteo\.com\/v1\/forecast(?!.*current=)/, r => { zaehler.wetter++; r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ elevation: 612, daily: {
    time: ['2026-11-01', '2026-11-02', '2026-11-03'], weather_code: [1, 61, 95], temperature_2m_max: [14.2, 9.1, 11], temperature_2m_min: [3.1, 4, 2],
    precipitation_probability_max: [5, 80, 60], wind_speed_10m_max: [12, 25, 30], sunset: ['2026-11-01T16:52', '2026-11-02T16:50', '2026-11-03T16:49'] } }) }); });
  // Wetter für die Tour: stündlich für mehrere Punkte (später registriert, also vor der Tagesvorhersage geprüft); Böen 70 km/h
  await ctx.route(/api\.open-meteo\.com\/v1\/forecast.*hourly=temperature_2m/, r => {
    const url = new URL(r.request().url()), n = url.searchParams.get('latitude').split(',').length, ab = Math.floor(Date.now() / 3600e3) * 3600 - 86400;
    const ort = i => ({ elevation: 1000 + i, hourly: { time: Array.from({ length: 400 }, (_, k) => ab + k * 3600), temperature_2m: Array(400).fill(7 - i), precipitation_probability: Array(400).fill(20),
      weather_code: Array(400).fill(2), wind_speed_10m: Array(400).fill(30), wind_gusts_10m: Array(400).fill(70),
      freezing_level_height: Array(400).fill(2410), snowfall_height: Array(400).fill(null), uv_index: Array(400).fill(6.5) } });
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(n === 1 ? ort(0) : Array.from({ length: n }, (_, i) => ort(i))) });
  });
  await ctx.route(/api\.open-meteo\.com\/v1\/elevation/, r => {
    zaehler.hoehe++;
    const n = new URL(r.request().url()).searchParams.get('latitude').split(',').length;
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ elevation: Array.from({ length: n }, (_, i) => 700 + i * 3) }) });
  });
}

let ok = 0, fehler = 0;
// Testkarten aus test/testkarten.py (Python mit pmtiles, mapbox-vector-tile, pillow; in GitHub Actions installiert).
// Lokal ohne Python (Windows hat oft nur den Platzhalter aus dem Store) läuft der Rest des Klicktests trotzdem: der Teil
// „Offline-Karten in der App“ wird übersprungen und am Ende gemeldet. In GitHub Actions (CI) bleibt er Pflicht.
const uebersprungen = [];
function testkartenBauen(ordner) {
  if (fs.existsSync(path.join(ordner, 'probe', 'orte.json.gz'))) return true;
  const skript = path.join(__dirname, 'testkarten.py'), gruende = [];
  for (const [prog, ...vorne] of [['python3'], ['python'], ['py', '-3']]) {
    try { require('child_process').execFileSync(prog, [...vorne, skript], { stdio: 'pipe' }); return true; } catch (e) {
      gruende.push(prog + ': ' + String((e.stderr && e.stderr.length ? e.stderr : e.message) || '').trim().split(/\r?\n/).pop().slice(0, 60));
    }
  }
  if (process.env.CI) throw new Error('Testkarten nicht gebaut: ' + gruende.join(' | '));
  uebersprungen.push('Offline-Karten in der App (Testkarten nicht gebaut: ' + gruende.join(' | ') + ')');
  console.log('⚠ übersprungen: ' + uebersprungen[uebersprungen.length - 1]);
  return false;
}
// Seite über das Menü links oben öffnen (wie ein Nutzer: ☰ antippen, Eintrag wählen)
// Karte, Planen, Unterwegs und Touren stehen in der Leiste (Gegangen über den Umschalter unter Touren), der Rest im Menü
async function zuSeite(seite, ziel) {
  // Leiste: Karte, Entdecken, Planen, Unterwegs, Ich (Touren mit Geplant/Gegangen, Tagebuch, Reiseziele, Gipfelbuch); der Rest im Menü
  if (['karte', 'entdecken', 'planen', 'unterwegs', 'ich'].includes(ziel)) { await seite.click('#leiste [data-reiter=' + ziel + ']'); return; }
  if (['touren', 'gegangen', 'tagebuch', 'ziele', 'gipfelbuch', 'fotos'].includes(ziel)) {
    await seite.click('#leiste [data-reiter=ich]'); await seite.click('.ich-liste [data-ziel=' + (ziel === 'gegangen' ? 'touren' : ziel) + ']');
    if (ziel === 'gegangen') await seite.click('section[data-reiter=touren] .umschalter [data-ziel=gegangen]');
    return;
  }
  await seite.click('#bMenue'); await seite.click('#menue [data-ziel=' + ziel + ']');
}
// Planen hat Reiter (Route · Überblick · Vorbereiten): erst den passenden wählen, wenn eine Route da ist
async function planReiter(seite, t) { if (await seite.isVisible('#planReiter')) await seite.click('#planReiter [data-plan=' + t + ']'); }
function pruef(name, bed, info) {
  if (bed) { ok++; console.log('✓ ' + name); }
  else { fehler++; console.error('✗ ' + name + (info !== undefined ? ' → ' + JSON.stringify(info) : '')); }
}

(async () => {
  const srv = await server();
  const url = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, acceptDownloads: true, permissions: ['geolocation', 'clipboard-read', 'clipboard-write'], geolocation: { latitude: 47.7535, longitude: 11.3747, accuracy: 10 } });
  await dienste(ctx);
  const page = await ctx.newPage();
  const konsole = [];
  // 400 = absichtlich „kein Weg“, 504 = absichtlich ausgefallenes Overpass (Hüttensuche)
  page.on('console', m => { if (m.type() === 'error' && !/status of (400|504)/.test(m.text())) konsole.push(m.text()); });
  page.on('pageerror', e => { konsole.push(e.message); if (process.env.STAPEL) console.log('STAPEL', e.stack); });

  await page.goto(url);
  await page.waitForSelector('#karte .leaflet-tile-loaded', { timeout: 10000 });
  pruef('Seite lädt ohne Fehler', konsole.length === 0, konsole);
  pruef('Hinweis ohne Route sichtbar', await page.isVisible('#leerHinweis'));
  // Reihenfolge (Thomas, 05.11.): 1. Berg/Stadt, 2. Art und Tempo, 3. Hinweis, Runde (nur Laufen), letzte Tour, 4. Aktionsleiste
  pruef('Planen: Berg/Stadt, Art, Einstiege, Aktionsleiste untereinander', await page.evaluate(() => {
    const y = sel => document.querySelector(sel).getBoundingClientRect().top;
    return y('section[data-reiter=planen] .modus') < y('#einstellBox') && y('#einstellBox') < y('#einstiege') && y('#einstiege') < y('#aktionen'); }));
  pruef('Einstiege ohne Route: bei Wandern keine Runde, kein Stadtrundgang, Aufzeichnen in der Aktionsleiste', await page.isHidden('#eRunde') && !(await page.$('#eStadt')) &&
    await page.isHidden('#eLetzte') && await page.isVisible('#aktionen #eAufz'));
  await page.selectOption('#profilwahl', 'laufen');
  pruef('Einstieg „Runde mit Länge“ bei Laufen', await page.isVisible('#eRunde'));
  await page.click('#eRunde');
  pruef('Einstieg „Runde mit Länge“ öffnet die Wunschlänge', await page.isVisible('#rundFeld') && (await page.getAttribute('#bRunde', 'aria-expanded')) === 'true');
  await page.click('#bRunde');
  await page.selectOption('#profilwahl', 'wandern');
  pruef('Am PC: Art und Tempo offen, ohne Klappzeile; ohne Route keine Reiter', await page.isVisible('#profilwahl') && await page.isHidden('#bEinstell') && await page.isHidden('#planReiter'));
  pruef('Am PC: Zoom-Knöpfe da', await page.isVisible('#bPlus') && await page.isVisible('#bMinus'));
  // Prüfbericht vom 04.11.: am PC alle fünf Bereiche in der Leiste ohne Rollbalken; aktiver Bereich für Screenreader
  pruef('Am PC: Leiste zeigt alle fünf Bereiche ohne Rollbalken', await page.evaluate(() => { const n = document.getElementById('leiste'), r = n.getBoundingClientRect();
    return n.scrollWidth <= n.clientWidth + 1 && [...n.querySelectorAll('button')].every(b => { const q = b.getBoundingClientRect(); return q.left >= r.left - 1 && q.right <= r.right + 1; }); }));
  pruef('Leiste: aktiver Bereich mit aria-current, Seitentitel als Überschrift', (await page.getAttribute('#leiste [data-reiter=planen]', 'aria-current')) === 'page' &&
    (await page.getAttribute('#seitenTitel', 'role')) === 'heading' && (await page.$$('#leiste [aria-current]')).length === 1);
  pruef('Bedienflächen mindestens 44 px hoch', await page.evaluate(() => [...document.querySelectorAll('#aktionen .knopf, .modus button')].filter(b => b.offsetParent).every(b => b.getBoundingClientRect().height >= 43.5)));
  // Menü: Fokus im Menü, Rest nicht bedienbar, danach Fokus zurück; „Karte“ schaltet alle Seiten aus
  await page.click('#bMenue');
  pruef('Menü: Fokus im Menü, Hintergrund gesperrt', await page.evaluate(() => document.querySelector('#menue').contains(document.activeElement) && document.querySelector('#panel').inert && document.querySelector('#oben').inert));
  pruef('Menü ohne Dopplung zur Leiste', await page.evaluate(() => { const m = [...document.querySelectorAll('#menue [data-ziel]')].map(b => b.dataset.ziel);
    return m.length > 0 && !m.some(z => ['karte', 'entdecken', 'planen', 'unterwegs', 'touren', 'gegangen', 'ich', 'tagebuch', 'ziele', 'gipfelbuch'].includes(z)); }));
  await page.keyboard.press('Escape');
  pruef('Menü zu: Fokus zurück am Menü-Knopf, nichts gesperrt', await page.evaluate(() => document.activeElement.id === 'bMenue' && !document.querySelector('#panel').inert));
  // Darstellung: automatisch → hell → dunkel, gespeichert; Farben aus den Variablen
  await page.click('#bMenue'); await page.click('#bThema'); await page.click('#bThema');
  pruef('Dunkelmodus über das Menü, gespeichert', await page.evaluate(() => document.documentElement.dataset.thema === 'dunkel' &&
    JSON.parse(localStorage.getItem('gug.thema')) === 'dunkel' && getComputedStyle(document.body).backgroundColor === 'rgb(17, 21, 23)'));
  await page.click('#bThema');
  // Speicher gesperrt: Umschalten folgt trotzdem der laufenden Wahl
  await page.evaluate(() => { window.__setItem = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('voll'); }; });
  await page.click('#bThema'); await page.click('#bThema');
  pruef('Umschalten auch bei gesperrtem Speicher', await page.evaluate(() => document.documentElement.dataset.thema === 'dunkel'), await page.evaluate(() => [document.documentElement.dataset.thema, document.querySelector('#bThema').textContent, localStorage.getItem('gug.thema')]));
  await page.click('#bThema');
  await page.evaluate(() => { Storage.prototype.setItem = window.__setItem; });
  pruef('Darstellung zurück auf automatisch', await page.evaluate(() => !document.documentElement.dataset.thema) && (await page.textContent('#bThema')).includes('automatisch'));
  await page.keyboard.press('Escape');
  await page.click('[data-reiter=karte]');
  pruef('Karte: keine Seite mehr aktiv (nichts per Tastatur erreichbar)', await page.evaluate(() => !document.querySelector('.inhalt>section.an') && document.body.classList.contains('ohneBlatt')));
  pruef('PC: Blatt 440 px breit', await page.evaluate(() => Math.round(document.getElementById('panel').getBoundingClientRect().width)) === 440, await page.evaluate(() => document.getElementById('panel').getBoundingClientRect().width));
  await page.click('[data-reiter=planen]');
  pruef('Logo und Seitentitel im Kopf, Name im Menü', await page.evaluate(() => !!document.querySelector('#logo svg') && document.querySelector('.marke').textContent.includes('Tour planen') &&
    document.querySelector('.menue-kopf').textContent.includes('Gipfel & Gasse')));
  pruef('Browser-Symbol gesetzt', await page.evaluate(() => (document.querySelector('link[rel=icon]') || {}).href.startsWith('data:image/svg+xml;base64,')));
  pruef('Kopfzeile nennt den ersten Schritt', (await page.textContent('#kopfZahlen')).includes('Start'));

  // Penzberg in die Mitte, zwei Punkte setzen
  await page.evaluate(() => 0);
  const karte = await page.$('#karte');
  const kb = await karte.boundingBox();
  await page.mouse.click(kb.x + kb.width * 0.4, kb.y + kb.height * 0.45);
  await page.waitForTimeout(300);
  pruef('Startmarke da', (await page.$$('.wp.start')).length === 1);
  await page.mouse.click(kb.x + kb.width * 0.62, kb.y + kb.height * 0.35);
  await page.waitForSelector('#ergebnis:not([hidden])', { state: 'attached', timeout: 8000 });
  const laenge = await page.textContent('#zLaenge');
  pruef('Länge berechnet', /km|m$/.test(laenge) && laenge !== '–', laenge);
  pruef('Schwierigkeit T2 aus sac_scale', (await page.textContent('#zSchwer')) === 'T2');
  pruef('Aufstieg gezählt', /\d+ m/.test(await page.textContent('#zAuf')));
  pruef('Kinderwagen: eher nicht', (await page.textContent('#kinderwagen')).includes('eher nicht'));
  pruef('Wegtypen: drei Einträge', (await page.$$('#wege .eintrag')).length === 3);
  pruef('Kopfzeile mit Zahlen', (await page.textContent('#kopfZahlen')).includes('km'));
  await page.screenshot({ path: path.join(OUT, '1-route.png') });

  // Planen in Reitern: Route zuerst (Punkte), Überblick mit Zahlen und Profil, Vorbereiten mit Zeitplan
  pruef('Planen: Reiter Route · Überblick · Vorbereiten, Route offen', await page.isVisible('#planReiter') && (await page.getAttribute('#planReiter [data-plan=route]', 'aria-selected')) === 'true' &&
    await page.isVisible('#profilwahl') && await page.isHidden('#profil') && await page.isHidden('#bTourWetter'));
  await planReiter(page, 'vorbereiten');
  pruef('Planen: Vorbereiten mit Tag, Startzeit, Wetter und Packliste', await page.isVisible('#startZeit') && await page.isVisible('#bTourWetter') && await page.isVisible('#ergebnis [data-pack]') && await page.isHidden('#stopps'));
  await planReiter(page, 'ueberblick');
  pruef('Planen: Überblick mit Zahlen, Profil und Wegtypen', await page.isVisible('#zLaenge') && await page.isVisible('#profil') && await page.isVisible('#wege'));
  pruef('Planen: „▶ Los“ in der Aktionsleiste', await page.isVisible('#bPlanLos') && !(await page.isDisabled('#bPlanLos')));
  // Profil zeigen (ins Bild scrollen: es liegt im Blatt unter Zeitplan und Kennzahlen)
  await planReiter(page, 'ueberblick'); await page.$eval('#profil', e => e.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(150);
  const pb = await (await page.$('#profil')).boundingBox();
  await page.mouse.move(pb.x + pb.width * 0.5, pb.y + pb.height * 0.5);
  pruef('Profil zeigt Stelle', (await page.textContent('#profilinfo')).includes('Höhe'));
  // Hervorheben
  await planReiter(page, 'ueberblick'); await page.click('#wege .eintrag >> nth=0');
  pruef('Hervorhebung auf der Karte', await page.evaluate(() => document.querySelectorAll('.leaflet-overlay-pane path').length) >= 4);
  await page.screenshot({ path: path.join(OUT, '2-hervorheben.png') });
  await planReiter(page, 'route');

  // dritter Punkt, dann rückgängig
  await page.mouse.click(kb.x + kb.width * 0.75, kb.y + kb.height * 0.6);
  await page.waitForFunction(() => document.querySelectorAll('.wp').length === 3);
  const l3 = await page.textContent('#zLaenge');
  await page.click('#bZurueck');
  await page.waitForFunction(() => document.querySelectorAll('.wp').length === 2);
  pruef('Rückgängig', (await page.textContent('#zLaenge')) === laenge, [l3, laenge]);
  // Fadenkreuz: Tipp setzt nichts, holt die Stelle unter das Kreuz; „Punkt hier“ setzt genau dort
  await page.click('#bKreuz');
  pruef('Fadenkreuz mit Koordinaten und Abstand', await page.isVisible('#kreuz') && /^\d+\.\d{5}, \d+\.\d{5} · /.test(await page.textContent('#kreuzText')));
  await page.mouse.click(kb.x + kb.width * 0.85, kb.y + kb.height * 0.8);
  await page.waitForTimeout(600);
  pruef('Fadenkreuz: Tipp setzt keinen Punkt', (await page.$$('.wp')).length === 2);
  const kreuzMitte = async () => page.evaluate(() => { const r = document.querySelector('#kreuz').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  const [kx, ky] = await kreuzMitte();
  await page.click('#bKreuzSetzen');
  await page.waitForFunction(() => document.querySelectorAll('.wp').length === 3);
  const neu = await page.evaluate(() => { const m = [...document.querySelectorAll('.wp')].pop().getBoundingClientRect(); return [m.left + m.width / 2, m.top + m.height / 2]; });
  pruef('Fadenkreuz: Punkt genau unter dem Kreuz', Math.abs(neu[0] - kx) < 2 && Math.abs(neu[1] - ky) < 2, { neu, kreuz: [kx, ky] });
  await page.click('#bZurueck');
  await page.waitForFunction(() => document.querySelectorAll('.wp').length === 2);
  pruef('Fadenkreuz: Abstand nach Rückgängig zum neuen letzten Punkt', (await page.textContent('#kreuzText')) !== '' && (await page.textContent('#bKreuzSetzen')).includes('Punkt hier'));
  // Tipp auf die Route setzt mit Fadenkreuz kein Zwischenziel
  const routenMitte = await page.evaluate(() => { const p = document.querySelector('.leaflet-overlay-pane path[stroke="#e5532d"].leaflet-interactive'); const l = p.getTotalLength(); const q = p.getPointAtLength(l / 2); const m = p.getScreenCTM(); const x = q.x * m.a + m.e, y = q.y * m.d + m.f; return [x, y, document.elementFromPoint(x, y) === p]; });
  await page.mouse.click(routenMitte[0], routenMitte[1]);
  await page.waitForTimeout(500);
  pruef('Fadenkreuz: Tipp auf die Route setzt nichts', routenMitte[2] && (await page.$$('.wp')).length === 2, routenMitte);
  await page.click('#bMenue');
  pruef('Fadenkreuz-Feld bei offenem Menü gesperrt', await page.evaluate(() => document.querySelector('#kreuzFeld').inert));
  await page.keyboard.press('Escape');
  await page.click('#bKreuz');
  pruef('Fadenkreuz aus', await page.isHidden('#kreuz') && await page.isHidden('#kreuzFeld'));
  const vorher = zaehler.brouter;
  await page.click('#bZurueck'); await page.click('#bZurueck');  // bis leer und wieder…
  await page.keyboard.press('Control+z');
  // Rundtour
  while ((await page.$$('.wp')).length < 2) { await page.mouse.click(kb.x + kb.width * (0.4 + Math.random() * 0.2), kb.y + kb.height * 0.45); await page.waitForTimeout(200); }
  await page.waitForSelector('#ergebnis:not([hidden])', { state: 'attached' });
  await page.click('#bRund');
  await page.waitForFunction(() => document.querySelectorAll('.wp').length === 3);
  pruef('Rundtour: drei Punkte, letzter am Start', await page.evaluate(() => document.querySelector('.wp.ziel') !== null));
  pruef('Speicher der Teilstücke wirkt', zaehler.brouter - vorher <= 3, zaehler.brouter - vorher);
  // Rundtour: Start ziehen zieht das Ziel mit
  const s0 = await (await page.$('.wp.start')).boundingBox();
  await page.mouse.move(s0.x + 13, s0.y + 13); await page.mouse.down();
  await page.mouse.move(s0.x + 60, s0.y + 50, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(400);
  const lagen = await page.evaluate(() => [...document.querySelectorAll('.wp')].map(w => { const r = w.parentNode.getBoundingClientRect(); return [w.className, Math.round(r.x), Math.round(r.y)]; }));
  const st = lagen.find(x => x[0].includes('start')), zi = lagen.find(x => x[0].includes('ziel'));
  pruef('Rundtour: Ziel wandert mit dem Start', Math.abs(st[1] - zi[1]) < 40 && Math.abs(st[2] - zi[2]) < 40, lagen);

  // Name, speichern
  await planReiter(page, 'vorbereiten'); await page.fill('#tourname', 'Testrunde am See');
  await page.click('#bSpeichern');
  await zuSeite(page, 'touren');
  pruef('Tour in der Liste', (await page.textContent('#tourliste')).includes('Testrunde am See'));

  // GPX herunterladen und prüfen
  await page.click('[data-reiter=planen]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#bGpx')]);
  const gpxPfad = path.join(OUT, 'test.gpx');
  await dl.saveAs(gpxPfad);
  const gpx = fs.readFileSync(gpxPfad, 'utf8');
  pruef('GPX-Datei', dl.suggestedFilename() === 'Testrunde-am-See.gpx' && (gpx.match(/<trkpt/g) || []).length > 50 && gpx.includes('<ele>'), dl.suggestedFilename());

  // Neu laden: Entwurf kommt wieder, ohne neue Routenanfragen
  const vorLaden = zaehler.brouter;
  await page.reload();
  await page.waitForSelector('#ergebnis:not([hidden])', { state: 'attached', timeout: 8000 });
  pruef('Nach Neuladen wieder da', (await page.inputValue('#tourname')) === 'Testrunde am See' && (await page.$$('.wp')).length === 3);
  pruef('Neuladen ohne neue Anfragen', zaehler.brouter === vorLaden, zaehler.brouter - vorLaden);

  // Tempo „mit Kind“ macht die Zeit länger
  const z1 = await page.textContent('#zZeit');
  await planReiter(page, 'route'); await page.selectOption('#tempowahl', '0.7');
  const z2 = await page.textContent('#zZeit');
  pruef('Tempo mit Kind', z1 !== z2, [z1, z2]);
  // Laufen: Lauftempo statt „Zügig … Mit Kind“, Zeit aus Leistungs-km, Kilometer-Ansage einmal von selbst an
  await planReiter(page, 'route'); await page.selectOption('#profilwahl', 'laufen');
  await page.waitForSelector('#ergebnis:not([hidden])', { state: 'attached' });
  await page.waitForTimeout(300);
  pruef('Laufen: Lauftempo statt Gehtempo', await page.isVisible('#pacewahl') && await page.isHidden('#tempowahl'));
  // eigenes Laufprofil: Wanderprofil von BRouter mit überschriebenen Werten (Trail, höchstens SAC T2, Pfade vor Asphalt)
  const laufUrl = new URL(brouterAdressen[brouterAdressen.length - 1]).searchParams;
  pruef('Laufen: Trail-Profil an brouter.de (Wanderprofil mit eigenen Werten)', laufUrl.get('profile') === 'hiking-mountain' && laufUrl.get('profile:SAC_scale_limit') === '2' &&
    laufUrl.get('profile:path_preference') === '2' && laufUrl.get('profile:hiking_routes_preference') === '0' && laufUrl.get('profile:turnInstructionRoundabouts') === '1', [...laufUrl.entries()].filter(([k]) => k.startsWith('profile')));
  const lauf6 = await page.evaluate(() => [document.querySelector('#zZeit').textContent, document.querySelector('#zZeitText').textContent, document.querySelector('#zLaenge').textContent, document.querySelector('#zAuf').textContent]);
  pruef('Laufen: Laufzeit beim gewählten Tempo', lauf6[1] === 'Laufzeit bei 6:00 min/km', lauf6);
  await planReiter(page, 'route'); await page.selectOption('#pacewahl', '5');
  const lauf5 = await page.textContent('#zZeit');
  pruef('Laufen: schneller ist kürzer', lauf5 !== lauf6[0] && (await page.textContent('#zZeitText')).includes('5:00'), [lauf6[0], lauf5]);
  pruef('Laufen: Kilometer-Ansage von selbst an', await page.isChecked('#kmAnsage'));
  await planReiter(page, 'route'); await page.selectOption('#profilwahl', 'wandern');
  await page.waitForTimeout(300);
  pruef('Wandern: wieder Gehtempo', await page.isVisible('#tempowahl') && await page.isHidden('#pacewahl') && (await page.textContent('#zZeitText')).includes('Gehzeit'));
  // Zeitplan gegen den Sonnenuntergang (ohne Netz gerechnet)
  const setze = (id, wert) => page.evaluate(([i, w]) => { const el = document.getElementById(i); el.value = w; el.dispatchEvent(new Event('change')); }, [id, wert]);
  await setze('startTag', '2026-11-01');
  pruef('Zeitplan: spätester Start vor Sonnenuntergang', /Sonnenuntergang 1[5-7]:\d\d Uhr: spätestens um \d\d:\d\d Uhr losgehen/.test(await page.textContent('#zeitplan')), await page.textContent('#zeitplan'));
  await setze('startZeit', '16:00');
  pruef('Zeitplan: zu später Start wird gewarnt', (await page.textContent('#zeitplan')).includes('Knapp') && (await page.getAttribute('#zeitplan', 'class')).includes('warnung'), await page.textContent('#zeitplan'));
  await setze('startZeit', '08:00'); await setze('pausewahl', '45');
  // die Strecke ist je Lauf verschieden lang (Klicks auf die Karte): Ankunft aus der angezeigten Gehzeit nachrechnen
  const [gh, gm] = (await page.textContent('#zZeit')).match(/(\d+):(\d+)/).slice(1).map(Number);
  const ankunftMin = 8 * 60 + gh * 60 + gm + 45, soll = String(Math.floor(ankunftMin / 60) % 24).padStart(2, '0') + ':' + String(ankunftMin % 60).padStart(2, '0');
  const zp = await page.textContent('#zeitplan');
  const [uh, um] = zp.match(/Sonnenuntergang (\d\d):(\d\d)/).slice(1).map(Number);
  const knappSoll = uh * 60 + um - ankunftMin < 25;   // nahe an 30 min entscheidet die genaue Gehzeit: Grenzfall nicht prüfen
  const grenzfall = Math.abs(uh * 60 + um - ankunftMin - 30) <= 5;
  const [ah, am] = (zp.match(/Ankunft etwa (\d\d):(\d\d)/) || [0, 0, 0]).slice(1).map(Number);   // angezeigte Gehzeit ist gerundet: ±5 min
  pruef('Zeitplan: Ankunft = Start + Gehzeit + Pause, Warnung passt zur Reserve', zp.startsWith('Start 08:00 → Ankunft etwa') && Math.abs(ah * 60 + am - ankunftMin) <= 5 && zp.includes('(mit 45 min Pause)') &&
    (grenzfall || (zp.includes('Knapp') === knappSoll && (await page.getAttribute('#zeitplan', 'class')).includes('warnung') === knappSoll)), [zp, soll, knappSoll]);

  await planReiter(page, 'vorbereiten');
  // Passt die Tour zu mir? Faustregeln (Testroute: T2, wenig Aufstieg)
  const check = await page.$$eval('#tourCheck li', l => l.map(x => x.className + ':' + x.textContent));
  pruef('Passt die Tour zu mir: Trittsicherheit und Kondition', check.some(x => x.startsWith('hinweis:Bergweg (T2)')) && check.some(x => /^ok:Kondition leicht/.test(x)), check);
  // Bescheid geben: Nachricht mit Tour, Start, geplanter Rückkehr, Notruf-Hinweis und Link (im Browser in die Zwischenablage)
  await page.evaluate(() => { try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch (e) {} });
  await page.click('#bBescheidPlan');
  await page.waitForTimeout(200);
  const bescheid = await page.evaluate(() => navigator.clipboard.readText());
  pruef('Bescheid geben: Tour, Start, Rückkehr, Notruf und Link', /^Ich bin unterwegs: .* \(.* km.*etwa .* h\)\./.test(bescheid) && bescheid.includes('Start: https://www.google.com/maps/search/') &&
    /Zurück geplant gegen \d\d:\d\d Uhr/.test(bescheid) && bescheid.includes('Notruf 112') && bescheid.includes('https://thomas-aurh.github.io/gipfel-und-gasse/#tour-'), bescheid);
  await zuSeite(page, 'unterwegs');
  pruef('Bescheid: Hinweis unter Unterwegs mit geplanter Rückkehr', await page.isVisible('#bescheidBox') && (await page.textContent('#bescheidText')).startsWith('📣 Bescheid gegeben'));
  // Rückkehrzeit vorbei: Erinnerung; „Ankunft melden“ schickt „Bin gut angekommen“ und beendet die Erinnerung
  await page.evaluate(() => { const b = JSON.parse(localStorage.getItem('gug.bescheid')); b.bis = Date.now() - 60000; localStorage.setItem('gug.bescheid', JSON.stringify(b)); document.dispatchEvent(new Event('visibilitychange')); });
  pruef('Bescheid: nach der geplanten Rückkehr eine Erinnerung', (await page.getAttribute('#bescheidBox', 'class')).includes('warnung') && (await page.textContent('#bescheidText')).includes('Bist du gut angekommen') &&
    (await page.textContent('#meldung')).includes('Ankunft melden'));
  await page.click('#bAnkunft');
  await page.waitForTimeout(200);
  pruef('Bescheid: „Ankunft melden“ teilt die Ankunft, Erinnerung aus', (await page.evaluate(() => navigator.clipboard.readText())).startsWith('Bin gut angekommen') && await page.isHidden('#bescheidBox') &&
    (await page.evaluate(() => localStorage.getItem('gug.bescheid'))) === 'null');
  await zuSeite(page, 'planen'); await planReiter(page, 'vorbereiten');
  pruef('Anreise zum Start: Bus und Bahn und Auto', await page.isVisible('#anreise') && await page.evaluate(() => {
    const o = document.querySelector('#anreiseOepnv').href, a = document.querySelector('#anreiseAuto').href;
    return /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=-?\d+\.\d{5},-?\d+\.\d{5}&travelmode=transit$/.test(o) && a.endsWith('travelmode=driving') && o.split('&')[1] === a.split('&')[1]; }));
  pruef('Zeitplan im Entwurf gespeichert', await page.evaluate(() => { const e = JSON.parse(localStorage.getItem('gug.entwurf')); return e.zeit && e.zeit.start === '08:00' && e.zeit.pause === 45 && e.zeit.tag === '2026-11-01'; }));
  // Info auf der Karte: Antippen zeigt, was dort ist, statt einen Punkt zu setzen
  const wpVorInfo = (await page.$$('.wp')).length;
  await page.click('#bInfo');
  pruef('Info-Modus an: Hinweis sichtbar, gespeichert', await page.isVisible('#infoHinweis') && (await page.getAttribute('#bInfo', 'aria-pressed')) === 'true' &&
    (await page.evaluate(() => localStorage.getItem('gug.infoModus'))) === 'true');
  const kbInfo = await page.locator("#karte").boundingBox();
  await page.waitForTimeout(500);
  await page.mouse.click(kbInfo.x + kbInfo.width * 0.75, kbInfo.y + kbInfo.height * 0.35);
  await page.waitForSelector('.info-liste button', { timeout: 8000 });
  const infoListe = await page.$$eval('.info-liste button', l => l.map(x => x.textContent));
  pruef('Info: Liste der Orte an der Stelle, kein neuer Punkt', infoListe.length === 2 && infoListe[0].includes('Schloss Test') && infoListe[0].includes('Burg oder Schloss') &&
    infoListe[0].includes('durchgehend geöffnet') && (await page.$$('.wp')).length === wpVorInfo, infoListe);
  await page.click('.info-liste button >> nth=0');
  await page.waitForFunction(() => [...document.querySelectorAll('.leaflet-popup .wiki p')].some(p => p.textContent.includes('Alte Burg')), null, { timeout: 5000 }).catch(() => {});
  const infoText = await page.textContent('.leaflet-popup-content');
  pruef('Info: Fenster mit Art, geöffnet jetzt, Eintritt und Wikipedia', infoText.includes('Schloss Test') && infoText.includes('Durchgehend geöffnet') && infoText.includes('Eintritt: ja') &&
    infoText.includes('Das Alte Burg (Teststadt) ist') && infoText.includes('Als Stopp'), infoText);
  const gLink = await page.evaluate(() => { const a = [...document.querySelectorAll('.leaflet-popup a')].find(x => x.textContent.includes('Google Maps')); return a && a.href; });
  pruef('Info: Link zu Google Maps mit Name und Ort', !!gLink && gLink.startsWith('https://www.google.com/maps/search/?api=1&query=') && decodeURIComponent(gLink).includes('Schloss Test, ') &&
    !/query=\d/.test(gLink), gLink);
  await page.click('.leaflet-popup button:has-text("Liste")');
  pruef('Info: zurück zur Liste', (await page.$$('.info-liste button')).length === 2);
  const gStelle = await page.evaluate(() => { const a = [...document.querySelectorAll('.leaflet-popup a')].find(x => x.textContent.includes('Diese Stelle in Google Maps')); return a && a.href; });
  pruef('Info: jede Stelle auch in Google Maps (Ausweg, wenn Overpass ausfällt)', !!gStelle && /query=\d+\.\d+%2C\d+\.\d+/.test(gStelle), gStelle);
  // Einfall an Zenithora aus dem Info-Fenster: Name, Ort, Art als Notiz, Webseite bzw. OpenStreetMap als Link; im Browser die Web-Seite
  await page.evaluate(() => { window.__geoeffnet = []; window.gugOeffne = (u, art) => window.__geoeffnet.push([art, u]); });
  await page.click('.info-liste button >> nth=0');
  await page.click('.leaflet-popup button:has-text("An Zenithora")');
  const infoZt = await page.evaluate(() => window.__geoeffnet);
  const infoEinfall = infoZt.length === 1 && infoZt[0][0] === 'web' && infoZt[0][1].startsWith('https://thomas-aurh.github.io/zenithora/#einfall-') ? RR.b64urlLesen(infoZt[0][1].split('#einfall-')[1]) : null;
  pruef('Info: ✦ An Zenithora öffnet die Web-Seite von Zenithora mit dem Einfall', !!infoEinfall && infoEinfall.v === 1 && infoEinfall.quelle === 'gipfelundgasse' &&
    infoEinfall.titel === 'Schloss Test' && infoEinfall.notiz === 'Burg oder Schloss' && /^https:\/\//.test(infoEinfall.link) && typeof infoEinfall.lat === 'number' && typeof infoEinfall.lon === 'number', [infoZt, infoEinfall]);
  await page.click('.leaflet-popup button:has-text("Liste")');
  // als Reiseziel merken: Formular mit Name und Ort aus dem Info-Fenster
  await page.click('.info-liste button >> nth=0');
  await page.click('.leaflet-popup button:has-text("Merken")');
  pruef('Info: ⭐ Merken öffnet das Reiseziel mit Name und Ort', await page.isVisible('#zlForm') && (await page.inputValue('#zlName')) === 'Schloss Test' &&
    (await page.textContent('#zlOrt')).includes('Burg oder Schloss'));
  await page.click('#zlAbbrechen');
  await page.click('[data-reiter=planen]');
  await page.click('#bInfoAus');
  await page.waitForTimeout(500);
  await page.mouse.click(kbInfo.x + kbInfo.width * 0.75, kbInfo.y + kbInfo.height * 0.35);
  await page.waitForTimeout(300);
  pruef('Info aus: Antippen setzt wieder einen Punkt', (await page.$$('.wp')).length === wpVorInfo + 1 && !(await page.isVisible('#infoHinweis')));
  await page.click('#bZurueck');
  await page.waitForTimeout(300);
  // Entdecken: Wetter und Orte
  await zuSeite(page, 'entdecken');
  await page.waitForSelector('#wetter .wetter');
  pruef('Wetter: Gewitterwarnung mit Tag', (await page.textContent('#wetter')).includes('Gewitter am Di'), await page.textContent('#wetter .warnung'));
  // Wetter für: Start der Route (mit Ortsname und Höhe), Kartenmitte, gesuchter Ort
  await page.waitForFunction(() => document.querySelector('#wetter').textContent.includes('Vorhersage für'));
  const wStart = await page.textContent('#wetter p.klein');
  pruef('Wetter: am Start der Route, mit Ortsname und Höhe', wStart.includes('Stadtplatz, Teststadt') && wStart.includes('Start der Route') && wStart.includes('auf 612 m'), wStart);
  await page.selectOption('#wetterOrt', 'mitte');
  await page.waitForFunction(() => document.querySelector('#wetter p.klein') && document.querySelector('#wetter p.klein').textContent.includes('Kartenmitte'));
  pruef('Wetter: Kartenmitte wählbar', (await page.textContent('#wetter p.klein')).includes('Kartenmitte'));
  await page.selectOption('#wetterOrt', 'standort');
  await page.waitForFunction(() => document.querySelector('#wetter p.klein') && document.querySelector('#wetter p.klein').textContent.includes('dein Standort'), null, { timeout: 15000 });
  pruef('Wetter: am eigenen Standort', (await page.textContent('#wetter p.klein')).includes('dein Standort'));
  await page.selectOption('#wetterOrt', 'ort');
  pruef('Wetter: Ort suchen zeigt das Suchfeld', await page.isVisible('#wetterSuchfeld') && (await page.textContent('#wetter')).includes('suchen'));
  await page.fill('#wetterSuchfeld', 'Testg');
  await page.click('#bWetterSuche');
  await page.waitForSelector('#wetterTreffer li button');
  await page.click('#wetterTreffer li button:has-text("Testgipfel")');
  await page.waitForFunction(() => document.querySelector('#wetter p.klein') && document.querySelector('#wetter p.klein').textContent.includes('Testgipfel'));
  const wOrt = await page.textContent('#wetter p.klein');
  pruef('Wetter: für den gesuchten Gipfel, gespeichert', wOrt.includes('Testgipfel (Gipfel') && wOrt.includes('gesuchter Ort') && await page.isHidden('#wetterTreffer') &&
    (await page.evaluate(() => JSON.parse(localStorage.getItem('gug.wetterPlatz')).name)) === 'Testgipfel', wOrt);
  // verspätete Antworten überschreiben nichts: alte Suche nach neuer, GPS nach Wechsel zur Kartenmitte
  await ctx.route(/photon\.komoot\.io\/api.*q=Altsuche/, async r => { await new Promise(x => setTimeout(x, 800)); r.fulfill({ status: 200, contentType: 'application/json',
    headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ features: [{ geometry: { coordinates: [11.3, 47.7] }, properties: { name: 'Altort', osm_key: 'place', osm_value: 'village' } }] }) }); });
  await page.fill('#wetterSuchfeld', 'Altsuche');
  await page.click('#bWetterSuche');
  await page.fill('#wetterSuchfeld', 'Testg');
  await page.click('#bWetterSuche');
  await page.waitForTimeout(1200);
  const wTreffer = await page.textContent('#wetterTreffer');
  pruef('Wetter-Suche: ältere Antwort überschreibt die neuere nicht', wTreffer.includes('Testgipfel') && !wTreffer.includes('Altort'), wTreffer);
  await page.evaluate(() => { const g = navigator.geolocation, alt = g.getCurrentPosition.bind(g); window.__gpsAlt = alt;
    g.getCurrentPosition = (ok, f, o) => setTimeout(() => ok({ coords: { latitude: 47.9, longitude: 11.9, accuracy: 10 } }), 700); });
  await page.selectOption('#wetterOrt', 'standort');
  await page.selectOption('#wetterOrt', 'mitte');
  await page.waitForTimeout(1300);
  const wRennen = await page.textContent('#wetter p.klein');
  pruef('Wetter: verspäteter Standort überschreibt die Kartenmitte nicht', wRennen.includes('Kartenmitte') && !wRennen.includes('dein Standort'), wRennen);
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = window.__gpsAlt; });
  await page.selectOption('#wetterOrt', 'start');
  await page.waitForFunction(() => document.querySelector('#wetter p.klein') && document.querySelector('#wetter p.klein').textContent.includes('Start der Route'));
  // Regenplan: Regen morgen hebt den Knopf hervor; Liste nach Abstand mit Stand der Öffnungszeit, Fenster mit Kurzinfo
  pruef('Regenplan: Knopf bei Regen morgen hervorgehoben', (await page.textContent('#bDrinnen')).includes('Regen morgen') && await page.evaluate(() => document.querySelector('#bDrinnen').classList.contains('haupt')));
  await page.click('#bDrinnen');
  await page.waitForSelector('#drinnenListe li');
  const drinnen = await page.$$eval('#drinnenListe li', l => l.map(x => x.textContent));
  pruef('Regenplan: drinnen in der Nähe, nächstes zuerst, ohne Namenlose', drinnen.length === 2 && drinnen[0].includes('Hallenbad Test') && drinnen[1].includes('Heimatmuseum') &&
    drinnen[1].includes('durchgehend geöffnet') && (await page.textContent('#drinnenStatus')).includes('2 Orte'), drinnen);
  await page.click('#drinnenListe li:has-text("Heimatmuseum") .was');
  await page.waitForFunction(() => [...document.querySelectorAll('.leaflet-popup .wiki p')].some(p => p.textContent.includes('Heimatmuseum')), null, { timeout: 5000 }).catch(() => {});
  pruef('Regenplan: Fenster mit Öffnungszeit und Kurzinfo', (await page.textContent('.leaflet-popup-content')).includes('Durchgehend geöffnet') &&
    (await page.textContent('.leaflet-popup-content')).includes('Das Heimatmuseum ist'), await page.textContent('.leaflet-popup-content'));
  await page.click('.leaflet-popup-close-button');
  await page.click('#bOrte');
  await page.waitForSelector('#ortliste li');
  const orteText = await page.textContent('#ortliste');
  pruef('Orte entlang der Route', orteText.includes('Testhütte') && orteText.includes('Testberg (1234 m)'), orteText);
  pruef('Ortsmarken auf der Karte', (await page.$$('.ort-mk')).length >= 3);
  await page.click('#chips button >> nth=0');
  pruef('Kategorie ausblenden', (await page.$$('#chips button.aus')).length >= 1);
  await page.screenshot({ path: path.join(OUT, '3-entdecken.png') });

  // Suche
  await page.fill('#suchfeld', 'Testg');
  await page.waitForSelector('#treffer button');
  pruef('Suchtreffer', (await page.textContent('#treffer')).includes('Testgipfel'));
  await page.click('#treffer button >> nth=0');
  await page.waitForTimeout(400);
  pruef('Treffer zeigt Popup', (await page.textContent('.leaflet-popup-content')).includes('Testgipfel'));
  await page.click('.leaflet-popup-close-button');
  await page.waitForTimeout(450);

  // Gerade Linie: Höhen von Open-Meteo
  await page.click('[data-reiter=planen]');
  await page.click('#bNeu');
  pruef('Einstieg „Letzte Tour“ nennt die gespeicherte Tour', await page.isVisible('#eLetzte') && (await page.textContent('#eLetzteName')).includes('Testrunde am See'));
  await page.click('#eLetzte');
  await page.waitForFunction(() => document.querySelector('section[data-reiter=tour]').classList.contains('an') && document.querySelectorAll('#tourZahlen .zahl').length === 6);
  pruef('Einstieg „Letzte Tour“ öffnet die Tourseite', (await page.textContent('#tourName')) === 'Testrunde am See' && (await page.textContent('#seitenTitel')) === 'Tour' &&
    (await page.textContent('#tourZahlen')).includes(await page.textContent('#zLaenge')) && await page.isEnabled('#tLos') &&
    (await page.getAttribute('#leiste [data-reiter=ich]', 'class')).includes('an'));
  // Anreise und Parkplätze am Start (Overpass hier mit zwei Parkplätzen nachgebildet)
  pruef('Tourseite: Anreise mit Bus und Bahn und mit dem Auto zum Start', /travelmode=transit/.test(await page.getAttribute('#tOepnv', 'href')) && /travelmode=driving/.test(await page.getAttribute('#tAuto', 'href')));
  const parkRoute = r => {
    const q = decodeURIComponent((r.request().postData() || '').replace(/^data=/, ''));
    const m = /around:1000,(-?[\d.]+),(-?[\d.]+)/.exec(q);
    if (!m) return r.fallback();
    const la = +m[1], lo = +m[2];
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ elements: [
      { type: 'way', id: 61, center: { lat: la + 0.004, lon: lo }, tags: { amenity: 'parking', name: 'Wanderparkplatz Seeblick', fee: 'no', capacity: '40' } },
      { type: 'node', id: 62, lat: la + 0.001, lon: lo, tags: { amenity: 'parking', fee: 'yes', parking: 'multi-storey' } },
      { type: 'node', id: 63, lat: la + 0.0005, lon: lo, tags: { amenity: 'parking', access: 'private', name: 'Privat' } }
    ] }) });
  };
  await page.route(/overpass-api\.de/, parkRoute);
  await page.click('#tParken');
  await page.waitForFunction(() => document.querySelectorAll('#tParkListe li').length > 0, null, { timeout: 8000 }).catch(() => {});
  const park = await page.$$eval('#tParkListe li', l => l.map(x => x.textContent));
  pruef('Parkplätze: öffentliche nach Abstand, mit Gebühr, Plätzen und Art', park.length === 2 && /Parkplatz.*110 m vom Start · gebührenpflichtig · Parkhaus/.test(park[0]) &&
    /Wanderparkplatz Seeblick.*440 m vom Start · kostenlos · 40 Plätze · Wanderparkplatz/.test(park[1]), park);
  pruef('Parkplätze: „hin“ öffnet Google Maps mit dem Auto', /travelmode=driving/.test(await page.getAttribute('#tParkListe li >> nth=0 >> a', 'href')));
  await page.unroute(/overpass-api\.de/, parkRoute);
  await page.click('#tBearbeiten');
  await page.waitForSelector('#ergebnis:not([hidden])', { state: 'attached' });
  pruef('Tourseite: „Bearbeiten“ führt zum Planen', (await page.inputValue('#tourname')) === 'Testrunde am See' && await page.isHidden('#einstiege'));
  // „▶ Los“ auf der Tourseite: Unterwegs mit laufender Navigation; woanders zeigt ein Balken, dass sie läuft
  await zuSeite(page, 'touren');
  await page.click('#tourliste li:has-text("Testrunde am See") .was');
  await page.click('#tLos');
  await page.waitForFunction(() => /beenden/.test(document.querySelector('#bNavi').textContent), null, { timeout: 8000 });
  pruef('Tourseite: „▶ Los“ startet das Folgen unter Unterwegs', await page.evaluate(() => document.querySelector('section[data-reiter=unterwegs]').classList.contains('an')) && await page.isHidden('#laeuftBalken'));
  await zuSeite(page, 'planen');
  pruef('Balken: Navigation läuft, außerhalb von Unterwegs sichtbar', await page.isVisible('#laeuftBalken') && (await page.textContent('#laeuftBalken')).includes('Navigation läuft'), await page.textContent('#laeuftBalken'));
  await page.click('#laeuftBalken');
  pruef('Balken: Antippen öffnet Unterwegs', await page.evaluate(() => document.querySelector('section[data-reiter=unterwegs]').classList.contains('an')) && await page.isHidden('#laeuftBalken'));
  await page.click('#bNavi');
  await zuSeite(page, 'planen');
  pruef('Balken: nach dem Beenden weg', await page.isHidden('#laeuftBalken'));
  await page.click('#bNeu');
  await planReiter(page, 'route'); await page.selectOption('#profilwahl', 'linie');
  await page.mouse.click(kb.x + kb.width * 0.3, kb.y + kb.height * 0.3);
  await page.waitForTimeout(250);
  await page.mouse.click(kb.x + kb.width * 0.7, kb.y + kb.height * 0.7);
  await page.waitForSelector('#ergebnis:not([hidden])', { state: 'attached' });
  await page.waitForFunction(() => document.querySelector('#zHoch').textContent !== '–');
  pruef('Gerade Linie mit Höhen', zaehler.hoehe > 0 && (await page.textContent('#zHoch')).includes('m'));
  pruef('Gerade Linie gestrichelt', await page.evaluate(() => [...document.querySelectorAll('.leaflet-overlay-pane path')].some(p => p.getAttribute('stroke-dasharray'))));

  // GPX laden: kommt gleich unter „Geplant“, eine Datei öffnet ihre Tourseite; die offene Planung bleibt als eigene Tour
  await zuSeite(page, 'touren');
  const vorImport = (await page.$$('#tourliste li[data-tour]')).length;
  await page.setInputFiles('#gpxDatei', gpxPfad);
  await page.waitForFunction(() => document.querySelector('section[data-reiter=tour]').classList.contains('an') && document.querySelector('#tourName').textContent === 'Testrunde am See', null, { timeout: 8000 });
  pruef('GPX laden: gleich unter „Geplant“ gespeichert, Tourseite offen', (await page.textContent('#meldung')).includes('1 Tour unter „Geplant“ gespeichert') &&
    (await page.textContent('#tourArt')).includes('GPX-Spur'), await page.textContent('#meldung'));
  await page.click('#tBearbeiten');
  pruef('GPX geöffnet als Spur', (await page.textContent('#status')).includes('Geöffnete Spur'));
  pruef('Rückgängig bei geöffneter Spur gesperrt', await page.isDisabled('#bZurueck'));
  await zuSeite(page, 'touren');
  pruef('Import ersetzt keine geöffnete Tour', (await page.$$('#tourliste li[data-tour]')).length === vorImport + 1, [vorImport, (await page.$$('#tourliste li[data-tour]')).length]);
  pruef('Tour öffnen ist ein Knopf', (await page.$$('#tourliste button.oeffnen')).length >= 2);
  // mehrere Dateien auf einmal über Menü › Werkzeuge, eine davon kaputt: die guten kommen in die Liste, die kaputte wird genannt
  const gpxB = path.join(OUT, 'zweite.gpx'), fehlerDatei = path.join(OUT, 'kaputt.gpx');
  fs.writeFileSync(gpxB, gpx.replace(/<name>[^<]*<\/name>/, '<name>Zweite Runde</name>'));
  fs.writeFileSync(fehlerDatei, '<gpx></gpx>');
  await page.click('#bMenue');
  const [waehler] = await Promise.all([page.waitForEvent('filechooser'), page.click('#bMenueGpx')]);
  await waehler.setFiles([gpxB, fehlerDatei]);
  await page.waitForFunction(() => /Nicht lesbar/.test(document.getElementById("meldung").textContent), null, { timeout: 8000 }).catch(() => {});
  const mehrMeldung = await page.textContent('#meldung');
  pruef('Menü › GPX laden: gute Datei gespeichert, kaputte genannt', mehrMeldung.includes('1 Tour unter „Geplant“ gespeichert') && mehrMeldung.includes('Nicht lesbar: kaputt.gpx'), mehrMeldung);
  await zuSeite(page, 'touren');
  pruef('Menü › GPX laden: in der Liste „Geplant“', (await page.textContent('#tourliste')).includes('Zweite Runde'));
  await page.setInputFiles('#gpxDatei', fehlerDatei);
  await page.waitForTimeout(200);
  pruef('Kaputtes GPX meldet Fehler', (await page.textContent('#meldung')).includes('Nicht lesbar'));
  // GPX mit Wegpunkten, Art und Herkunft (Aufbau wie bei komoot): Lauf, Wegpunkte auf der Tourseite, Dauer laut Datei
  const gpxC = path.join(OUT, 'mit-wegpunkten.gpx');
  fs.writeFileSync(gpxC, '<?xml version="1.0"?><gpx version="1.1" creator="https://www.beispiel-touren.de" xmlns="http://www.topografix.com/GPX/1/1">' +
    '<metadata><name>Seerunde mit Hütte</name><author><link href="https://www.beispiel-touren.de"><text>x</text><type>text/html</type></link></author></metadata>' +
    '<wpt lat="47.7600" lon="11.3850"><name>Seehütte</name><sym>Fishing Hot Spot Facility</sym></wpt>' +
    '<wpt lat="47.7700" lon="11.4000"><name>Seeblick-Gipfel</name><sym>Summit</sym></wpt>' +
    '<trk><name>Seerunde mit Hütte</name><type>running</type><trkseg>' +
    '<trkpt lat="47.7535" lon="11.3747"><ele>600</ele><time>2019-08-27T07:00:00Z</time></trkpt>' +
    '<trkpt lat="47.7600" lon="11.3850"><ele>650</ele><time>2019-08-27T07:20:00Z</time></trkpt>' +
    '<trkpt lat="47.7700" lon="11.4000"><ele>700</ele><time>2019-08-27T07:45:00Z</time></trkpt></trkseg></trk></gpx>');
  await page.setInputFiles('#gpxDatei', gpxC);
  await page.waitForFunction(() => document.querySelector('#tourName').textContent === 'Seerunde mit Hütte' && document.querySelectorAll('#tourPunkte li').length === 2, null, { timeout: 8000 }).catch(() => {});
  const wp = await page.$$eval('#tourPunkte li', l => l.map(x => x.textContent));
  pruef('GPX: Wegpunkte aus der Datei auf der Tourseite, nach Lage an der Strecke', wp.length === 2 && wp[0].startsWith('🏠Seehütte') && wp[1].startsWith('⛰️Seeblick-Gipfel') && /bei [\d,]+ km/.test(wp[0]), wp);
  pruef('GPX: Herkunft, Art Laufen und Dauer laut Datei', (await page.textContent('#tourArt')).includes('aus beispiel-touren.de') &&
    (await page.textContent('#tourZahlen')).includes('Dauer laut Datei') && (await page.textContent('#tourZahlen')).includes('45 min') &&
    await page.evaluate(() => JSON.parse(localStorage.getItem('gug.touren')).find(t => t.name === 'Seerunde mit Hütte').profil === 'laufen'), await page.textContent('#tourZahlen'));
  pruef('GPX: Wegpunkte auf der Karte', await page.evaluate(() => [...document.querySelectorAll('.ort-mk')].filter(m => /🏠|⛰️/.test(m.textContent)).length >= 2));
  await page.click('#tBearbeiten'); await page.click('#bNeu');
  pruef('GPX: „Neu“ nimmt die Wegpunkte der Datei von der Karte', await page.evaluate(() => ![...document.querySelectorAll('.ort-mk')].some(m => m.textContent === '🏠')));
  await zuSeite(page, 'touren');

  pruef('Browser: kein Schalter „Hinweise an die Uhr“', await page.evaluate(() => document.querySelector('#uhrFeld').hidden));
  // Teilen-Link öffnen (die geplante Tour, nicht die importierte Spur)
  await page.click('#tourliste li:has-text("🥾") >> nth=0');
  await page.click('#tBearbeiten');   // die Liste öffnet die Tourseite, Bearbeiten das Planen
  await page.waitForSelector('#ergebnis:not([hidden])', { state: 'attached' });
  await planReiter(page, 'route'); await page.selectOption('#profilwahl', 'wandern');
  await page.waitForTimeout(500);
  await page.click('#bTeilen');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  pruef('Link kopiert', /#tour-wandern-/.test(link), link);
  const p2 = await ctx.newPage();
  await p2.goto(link);
  await p2.waitForSelector('#ergebnis:not([hidden])', { state: 'attached', timeout: 8000 });
  pruef('Link öffnet die Tour', (await p2.$$('.wp')).length === 3 && !(await p2.url()).includes('#'));
  await p2.close();

  // ungespeicherte Planung: Neuladen ohne neue Anfragen, geteilter Link verdrängt sie nicht spurlos
  await page.click('#bNeu');
  await page.mouse.click(kb.x + kb.width * 0.35, kb.y + kb.height * 0.5);
  await page.waitForTimeout(250);
  await page.mouse.click(kb.x + kb.width * 0.5, kb.y + kb.height * 0.55);
  await page.waitForSelector('#ergebnis:not([hidden])', { state: 'attached' });
  await page.waitForTimeout(200);
  const vorEnt = zaehler.brouter;
  await page.reload();
  await page.waitForSelector('#ergebnis:not([hidden])', { state: 'attached' });
  pruef('Entwurf ohne neue Anfragen geladen', zaehler.brouter === vorEnt && (await page.$$('.wp')).length === 2, zaehler.brouter - vorEnt);
  await page.evaluate(() => { location.hash = '#tour-wandern-47.70000_11.30000~47.71000_11.31000~47.72000_11.30000'; });
  await page.waitForFunction(() => document.querySelectorAll('.wp').length === 3);
  await page.click('#bZurueck');
  await page.waitForFunction(() => document.querySelectorAll('.wp').length === 2);
  pruef('Rückgängig holt die Planung vor dem Link zurück', true);

  // Abschnitt ohne Weg: Fallback gerade Linie mit Meldung
  await page.click('#bNeu');
  await page.evaluate(() => { location.hash = '#tour-wandern-0.0_0.0~0.01_0.01'; });
  await page.waitForSelector('#status .fehler', { timeout: 8000 });
  pruef('Kein Weg → Meldung', (await page.textContent('#status')).includes('nicht an einem Weg'));

  // Unterwegs: Route folgen mit GPS
  await page.click('#bNeu');
  // Mehrtagestour: am Zwischenziel übernachten teilt die Tour in Etappen, je Tag mit Zeitplan; bleibt beim Speichern; als Reise ins Tagebuch
  await page.evaluate(() => { location.hash = '#tour-wandern-47.75350_11.37470~47.76500_11.39000~47.77000_11.40000'; });
  await page.waitForFunction(() => document.querySelectorAll('.wp').length === 3 && !document.getElementById('ergebnis').hidden, null, { timeout: 8000 });
  await page.click('[data-reiter=planen]');
  // Wetter für die Tour: Start und Ziel zur Stunde, in der man dort ist; Böen über 60 km/h als Warnung; neuer Tag leert die Anzeige
  await planReiter(page, 'vorbereiten'); await page.click('#bTourWetter');
  await page.waitForFunction(() => document.getElementById('tourWetter').textContent.includes('°C'), null, { timeout: 8000 }).catch(() => {});
  const tw = await page.textContent('#tourWetter');
  pruef('Tourwetter: Start und Ziel mit Temperatur, Wind und Böen', tw.includes('Start') && tw.includes('Ziel') && tw.includes('7 °C') && tw.includes('Böen 70'), tw);
  pruef('Tourwetter: Warnung bei Sturmböen, ohne Startzeit ab 9 Uhr', tw.includes('Sturmböen auf der Tour') && tw.includes('ab der nächsten vollen Stunde gerechnet'), tw);
  pruef('Tourwetter: Nullgradgrenze und UV je Punkt, Rat für UV, keine Frost-Warnung unter der Nullgradgrenze', tw.includes('Nullgrad 2400 m') && tw.includes('UV 7 (hoch)') &&
    (await page.$$eval('#tourWetter .tw-rat', l => l.map(x => x.textContent))).join('|').includes('UV bis 7 (hoch)') && !tw.includes('Nullgradgrenze bei'), tw);
  // Packliste: aus Tourart und dem geladenen Wetter (Böen 70 km/h ⇒ Windjacke); Abhaken bleibt, eigenes Ding für alle Touren
  await planReiter(page, 'vorbereiten'); await page.click('#ergebnis [data-pack]');
  const packText = () => page.textContent('#ergebnis .pack');
  pruef('Packliste: Grundausstattung und Windjacke nach dem Wetter', (await packText()).includes('Regenjacke') && (await packText()).includes('Windjacke') &&
    (await packText()).includes('Böen bis 70') && !(await packText()).includes('Wetter für die Tour“ laden'), await packText());
  pruef('Packliste: Sonnencreme mit UV aus dem Tourwetter', (await packText()).includes('Sonnencreme') && (await packText()).includes('UV bis 7 (hoch)'), await packText());
  await planReiter(page, 'vorbereiten'); await page.check('#ergebnis .pack input[data-id=regenjacke]');
  pruef('Packliste: Abhaken zählt', /^1 von \d+ eingepackt/.test(await page.textContent('#ergebnis .pack-stand')) && await page.isChecked('#ergebnis .pack input[data-id=regenjacke]'), await page.textContent('#ergebnis .pack-stand'));
  await page.fill('#ergebnis .pack-eigen input', 'Fernglas');
  await page.click('#ergebnis .pack-eigen button[type=submit]');
  pruef('Packliste: eigenes Ding unter „Eigenes“', (await packText()).includes('Eigenes') && (await packText()).includes('Fernglas') &&
    (await page.evaluate(() => localStorage.getItem('gug.packEigene'))) === '["Fernglas"]');
  await planReiter(page, 'vorbereiten'); await page.fill('#startTag', '2026-07-10'); await page.dispatchEvent('#startTag', 'change');
  pruef('Tourwetter: anderer Tag leert die alte Vorhersage', (await page.textContent('#tourWetter')) === '');
  pruef('Packliste: ohne passende Vorhersage der Hinweis aufs Wetter, Haken bleibt', (await packText()).includes('Wetter für die Tour“ laden') && !(await packText()).includes('Windjacke') &&
    await page.isChecked('#ergebnis .pack input[data-id=regenjacke]'), await packText());
  // Familien-Check: Länge und Aufstieg gegen die Grenze (Standard bis 8 km und 400 Hm), Spielplatz oder Einkehr auf halber Strecke
  await planReiter(page, 'vorbereiten'); await page.click('#bFamilie');
  await page.waitForFunction(() => /halber Strecke/.test(document.getElementById('familie').textContent) && !/suche/.test(document.getElementById('familie').textContent), null, { timeout: 8000 }).catch(() => {});
  const fam = await page.textContent('#familie');
  pruef('Familien-Check: Urteil zur Grenze und Spielplatz auf halber Strecke', /^(✅|⚠️) .* (passt zu|mehr als) „bis 8 km und 400 Hm“/.test(fam) && fam.includes('🛝 Spielplatz bei'), fam);
  const tempoVorher = await page.inputValue('#tempowahl');
  await planReiter(page, 'route'); await page.selectOption('#tempowahl', tempoVorher === '0.85' ? '1' : '0.85'); await page.selectOption('#tempowahl', tempoVorher);
  pruef('Familien-Check: neue Auswertung leert ihn', (await page.textContent('#familie')) === '');
  // Umkehrzeit (die nachgebildete Route steigt je Abschnitt um rund 180 m an und fällt wieder): spätestens am höchsten Punkt
  const zpU = await page.textContent('#zeitplan');
  pruef('Umkehrzeit: im Zeitplan mit Uhrzeit und höchstem Punkt', /Umkehrzeit: spätestens \d\d:\d\d Uhr am höchsten Punkt \(\d+ m, bei [\d,]+ (k?m)\)/.test(zpU), zpU);
  // Ausstiege: eine Bushaltestelle mitten an der Route, ein Brunnen (kein Ausstieg); nur für diese Abfrage nachgebildet
  // die Abfrage nennt die Punkte der Route (around:400,lat,lon,lat,lon,…): Haltestelle am mittleren
  const mitte = { laenge: 0 };
  await page.route(/overpass-api\.de/, r => {
    const q = decodeURIComponent((r.request().postData() || '').replace(/^data=/, ''));
    const z = /around:\d+,([-\d.,]+)\)/.exec(q)[1].split(',').map(Number), k = Math.floor(z.length / 4) * 2;
    let m = 0;
    for (let i = 2; i < z.length; i += 2) m += abstand([z[i - 1], z[i - 2]], [z[i + 1], z[i]]);
    mitte.laenge = m;
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ elements: [
      { type: 'node', id: 61, lat: z[k] + 0.0003, lon: z[k + 1], tags: { highway: 'bus_stop', name: 'Testhalt' } },
      { type: 'node', id: 62, lat: z[k], lon: z[k + 1] + 0.0002, tags: { amenity: 'drinking_water' } }
    ] }) });
  });
  await planReiter(page, 'vorbereiten'); await page.click('#bAusstiege');
  await page.waitForFunction(() => document.querySelectorAll('#ausstiegListe li').length > 0 || /nicht abrufbar|Keine/.test(document.getElementById('ausstiegStatus').textContent), null, { timeout: 8000 }).catch(() => {});
  const ausT = await page.textContent('#ausstiegListe');
  pruef('Ausstiege: Bushaltestelle mit Lage und Gehzeit, kein Brunnen', mitte.laenge > 1200 ? /🚌Bushaltestelle Testhalt.*bei [\d,]+ k?m · nach etwa/.test(ausT) && !ausT.includes('Trinkwasser') : true, [ausT, await page.textContent('#ausstiegStatus'), mitte.laenge]);
  await page.unroute(/overpass-api\.de/);
  // Schatten: Wald genau über dem ersten Rahmen der Abfrage (erste rund 1,5 km der Route), Rest offen
  await page.route(/overpass-api\.de/, r => {
    const q = decodeURIComponent((r.request().postData() || '').replace(/^data=/, ''));
    const [s0, w0, n0, o0] = /way\["landuse"="forest"\]\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)/.exec(q).slice(1).map(Number);
    const ring = [[s0, w0], [s0, o0], [n0, o0], [n0, w0], [s0, w0]].map(([lat, lon]) => ({ lat, lon }));
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ elements: [{ type: 'way', id: 71, geometry: ring, tags: { landuse: 'forest' } }] }) });
  });
  await planReiter(page, 'vorbereiten'); await page.click('#bSchatten');
  await page.waitForFunction(() => /% im Wald|nicht abrufbar/.test(document.getElementById('schattenText').textContent), null, { timeout: 8000 }).catch(() => {});
  const schT = await page.textContent('#schattenText');
  const schPz = +((/Etwa (\d+) % im Wald/.exec(schT) || [])[1]);
  pruef('Schatten: Waldanteil zwischen 0 und 100 %, offene Stücke auf der Karte', schPz > 0 && schPz < 100 && (mitte.laenge < 1600 || await page.locator('path[stroke="#e8890c"]').count() > 0), [schT, mitte.laenge]);
  await page.unroute(/overpass-api\.de/);
  await planReiter(page, 'route'); await page.selectOption('#tempowahl', tempoVorher === '0.85' ? '1' : '0.85'); await page.selectOption('#tempowahl', tempoVorher);
  pruef('Ausstiege: neue Auswertung leert die Liste', (await page.textContent('#ausstiegListe')) === '');
  pruef('Schatten: neue Auswertung leert Text und Karte', (await page.textContent('#schattenText')) === '' && (await page.locator('path[stroke="#e8890c"]').count()) === 0);
  await planReiter(page, 'vorbereiten'); await page.fill('#startTag', ''); await page.dispatchEvent('#startTag', 'change');
  // Mehrtagestour über den Schalter im Reiter Route: „Mehrere Tage“ teilt nach Gehzeit, 3 Tage, zurück zu 1 Tag
  await planReiter(page, 'route');
  // Mehrtagestour als Art (Thomas, 05.11.): ganz oben „Mehrtagestour“ wählen, dann erscheinen ihre Optionen
  pruef('Tage: bei Wandern keine Optionen der Mehrtagestour, Art oben im Blatt', await page.isHidden('#tageBox') && await page.evaluate(() =>
    document.getElementById('einstellBox').getBoundingClientRect().top < document.getElementById('aktionen').getBoundingClientRect().top));
  const wpsVor = (await page.$$('.wp')).length;
  await page.selectOption('#profilwahl', 'mehrtag');
  await page.waitForSelector('#etappen:not([hidden])', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(300);
  // je Tag eine Karte mit Datum, Strecke, Zeit und den Punkten dieses Tages (Übernachtung als letzter Punkt von Tag 1)
  const tagKarten = () => page.$$eval('#etappen .etappe', l => l.map(e => [e.querySelector('b').textContent, e.querySelectorAll('.etappe-punkte .stopp').length]));
  pruef('Tage: „Mehrere Tage“ teilt in 2 Tage, Punkte in der Karte ihres Tages, Chips für die Zahl', JSON.stringify(await tagKarten()) === '[["Tag 1",2],["Tag 2",1]]' &&
    (await page.$$('#stopps .stopp')).length === 0 && (await page.getAttribute('#tageZahl [data-zahl="2"]', 'class')).includes('an') &&
    await page.isVisible('#etappen .nacht-knopf'), [await tagKarten(), wpsVor]);
  pruef('Tage: Route je Tag in eigener Farbe', await page.evaluate(() => { const f = new Set([...document.querySelectorAll('.leaflet-overlay-pane path.leaflet-interactive')].map(p => p.getAttribute('stroke'))); return f.has('#e5532d') && f.has('#1f6fd1'); }));
  pruef('Tage: Vorschlag nach Gehzeit markiert (kurze Tour: 2 Tage ★)', (await page.textContent('#tageZahl [data-zahl="2"]')).includes('★') && (await page.textContent('#tageHinweis')).startsWith('★ Vorschlag: 2 Tage'),
    await page.textContent('#tageHinweis'));
  // 3 Tage: neue Übernachtungen; die App legt sie auf eine Hütte in der Nähe (Overpass nachgebildet: je Punkt eine Hütte 300 m nördlich)
  let huettenFrage = '';
  const huettenRoute = r => {
    const q = decodeURIComponent((r.request().postData() || '').replace(/^data=/, ''));
    if (!q.includes('alpine_hut')) return r.fallback();
    huettenFrage = q;
    const el = [...q.matchAll(/around:\d+,(-?[\d.]+),(-?[\d.]+)/g)].map((m, k) => ({ type: 'node', id: 900 + k, lat: +m[1] + 0.0027, lon: +m[2], tags: { tourism: 'alpine_hut', name: 'Testhütte ' + (k + 1), phone: '+49 8857 1234', website: 'https://huette.example', opening_hours: 'May-Oct' } }));
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ elements: el }) });
  };
  await page.route(/overpass-api\.de/, huettenRoute);
  await page.click('#tageZahl [data-zahl="3"]');
  await page.waitForFunction(() => (document.getElementById('etappen').textContent.match(/Tag 3/) || []).length > 0, null, { timeout: 8000 }).catch(() => {});
  await page.waitForFunction(() => /Testhütte/.test(document.getElementById('etappen').textContent), null, { timeout: 8000 }).catch(() => {});
  pruef('Tage: 3 Tage setzt Übernachtungspunkte auf der Route', (await page.textContent('#etappen')).includes('Tag 3') && (await page.$$('.wp')).length >= 4, (await page.$$('.wp')).length);
  pruef('Tage: neue Übernachtung auf der Hütte in der Nähe, mit Namen', huettenFrage.includes('around:2000') && (await page.textContent('#etappen')).includes('bis Testhütte') &&
    (await page.$$eval('.wp-name', l => l.map(x => x.textContent).join(' | '))).includes('🛏 Testhütte'), [await page.$$eval('.wp-name', l => l.map(x => x.textContent)), (await page.textContent('#meldung'))]);
  pruef('Tage: Tageskarte mit Telefon, Webseite und Öffnung der Hütte', (await page.$$('#etappen a[href="tel:+4988571234"]')).length >= 1 && (await page.$$('#etappen a[href^="https://huette.example"]')).length >= 1 &&
    (await page.textContent('#etappen')).includes('🕘 May-Oct'), await page.$$eval('#etappen .huette-info', l => l.map(x => x.textContent)));
  await page.unroute(/overpass-api\.de/, huettenRoute);
  await page.selectOption('#profilwahl', 'wandern');
  await page.waitForFunction(n => document.getElementById('etappen').hidden && document.querySelectorAll('.wp').length === n, wpsVor, { timeout: 8000 }).catch(() => {});
  pruef('Tage: Art „Wandern“ nimmt die gesetzten Punkte und Übernachtungen zurück', await page.isHidden('#etappen') && (await page.$$('.wp')).length === wpsVor, (await page.$$('.wp')).length);
  // Hüttensuche, wenn Overpass klemmt (Pixel 05.11.: Zeitüberschreitung): beide Server fallen aus ⇒ Meldung mit
  // „Nochmal suchen“; danach hängt der Hauptserver ⇒ nach 6 s antwortet der zweite
  const huetteNichts = r => { const q = decodeURIComponent((r.request().postData() || '').replace(/^data=/, '')); if (!q.includes('alpine_hut')) return r.fallback(); r.fulfill({ status: 504, body: 'Gateway Timeout' }); };
  await page.route(/overpass-api\.de|overpass\.private\.coffee/, huetteNichts);
  await page.selectOption('#profilwahl', 'mehrtag');
  await page.waitForSelector('#tageZahl [data-zahl="3"]', { timeout: 8000 });
  await page.click('#tageZahl [data-zahl="3"]');
  await page.waitForFunction(() => /nicht abrufbar/.test(document.getElementById('meldung').textContent), null, { timeout: 8000 }).catch(() => {});
  pruef('Hütten: beide Server weg ⇒ Meldung mit „Nochmal suchen“', (await page.textContent('#meldung')).includes('nicht abrufbar') && (await page.textContent('#meldung button').catch(() => '')) === '🔍 Nochmal suchen',
    await page.textContent('#meldung'));
  await page.unroute(/overpass-api\.de|overpass\.private\.coffee/, huetteNichts);
  let haengtFertig = Promise.resolve();
  const huetteHaengt = r => {
    const q = decodeURIComponent((r.request().postData() || '').replace(/^data=/, ''));
    if (!q.includes('alpine_hut')) return r.fallback();
    haengtFertig = new Promise(x => setTimeout(x, 9000)).then(() => r.fulfill({ status: 504, body: 'Gateway Timeout' }).catch(() => {}));
    return haengtFertig;
  };
  await page.route(/overpass-api\.de/, huetteHaengt);
  await page.route(/overpass\.private\.coffee/, huettenRoute);
  const t0Huette = Date.now();
  await page.click('#meldung button');
  await page.waitForFunction(() => /Testhütte/.test(document.getElementById('etappen').textContent), null, { timeout: 14000 }).catch(() => {});
  const dauerHuette = Date.now() - t0Huette;
  pruef('Hütten: „Nochmal suchen“; hängt der Hauptserver, antwortet nach 6 s der zweite', (await page.textContent('#etappen')).includes('bis Testhütte') && dauerHuette > 5500 && dauerHuette < 12000, dauerHuette);
  await haengtFertig;
  await page.unroute(/overpass-api\.de/, huetteHaengt);
  await page.unroute(/overpass\.private\.coffee/, huettenRoute);
  await page.selectOption('#profilwahl', 'wandern');
  await page.waitForFunction(n => document.getElementById('etappen').hidden && document.querySelectorAll('.wp').length === n, wpsVor, { timeout: 8000 }).catch(() => {});
  // am Element auslösen: die Karte kann sich nach dem Einpassen noch bewegen (Klick auf „nicht stabil“ hinge sonst)
  await page.evaluate(() => document.querySelectorAll('.wp')[1].click());
  await page.waitForSelector('.leaflet-popup button:has-text("Hier übernachten")', { timeout: 5000 });
  await page.evaluate(() => [...document.querySelectorAll('.leaflet-popup button')].find(b => b.textContent.includes('Hier übernachten')).click());
  await planReiter(page, 'route'); await page.waitForSelector('#etappen:not([hidden])', { timeout: 5000 });
  const etText = await page.textContent('#etappen');
  pruef('Etappen: zwei Tage mit Strecke und Höhenmetern', etText.includes('Tag 1') && etText.includes('Tag 2') && etText.includes('🛏') && /↑ \d+ m/.test(etText), etText);
  pruef('Etappen: Zeitplan nennt die Etappen', (await page.textContent('#zeitplan')).includes('2 Etappen'), await page.textContent('#zeitplan'));
  pruef('Packliste: mit Übernachtung Hüttenschlafsack und Wäsche für 1 Nacht', (await page.textContent('#ergebnis .pack')).includes('Hüttenschlafsack') && (await page.textContent('#ergebnis .pack')).includes('Wechselwäsche für 1 Nacht'));
  await planReiter(page, 'vorbereiten'); await page.click('#ergebnis [data-pack]');
  pruef('Packliste: zuklappen', await page.isHidden('#ergebnis .pack'));
  await planReiter(page, 'vorbereiten'); await page.fill('#startTag', '2026-07-10'); await page.dispatchEvent('#startTag', 'change');
  await planReiter(page, 'vorbereiten'); await page.fill('#startZeit', '09:00'); await page.dispatchEvent('#startZeit', 'change');
  const etPlan = await page.textContent('#etappen');
  pruef('Etappen: mit Startzeit Ankunft und Sonnenuntergang je Tag, zweiter Tag am Folgetag', etPlan.includes('Fr., 10.7.') && etPlan.includes('Sa., 11.7.') && (etPlan.match(/Ankunft etwa/g) || []).length === 2, etPlan);
  // eigene Startzeit an Tag 2 (Frühstück auf der Hütte): Zeitplan und Ankunft von Tag 2 rechnen ab 7:30
  await planReiter(page, 'route'); await page.fill('#etappen input[data-tag="1"]', '07:30'); await page.dispatchEvent('#etappen input[data-tag="1"]', 'change');
  const etPlan2 = await page.textContent('#etappen');
  pruef('Etappen: eigene Startzeit an Tag 2', /Start 0?9:00, Ankunft/.test(etPlan2) && /Start 0?7:30, Ankunft/.test(etPlan2) && (await page.inputValue('#etappen input[data-tag="1"]')) === '07:30', etPlan2);
  // Übernachtung davor einfügen: die 7:30 gehört zur Hütte, also jetzt zu Tag 3 (nicht mehr zu Tag 2); streichen holt sie zurück
  // Tipp auf das erste Teilstück (Start → Hütte) setzt dort ein Zwischenziel, 🛏 im Fenster macht es zur Übernachtung
  const ersteMitte = await page.evaluate(() => {
    for (const p of document.querySelectorAll('.leaflet-overlay-pane path.leaflet-interactive')) {
      const q = p.getPointAtLength(p.getTotalLength() / 2), m = p.getScreenCTM(), x = q.x * m.a + m.e, y = q.y * m.d + m.f;
      if (document.elementFromPoint(x, y) === p) return [x, y];
    }
    return null;
  });
  if (ersteMitte) await page.mouse.click(ersteMitte[0], ersteMitte[1]);
  await page.waitForFunction(() => document.querySelectorAll('.wp').length === 4, null, { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => document.querySelectorAll('.wp')[1].click());
  await page.waitForSelector('.leaflet-popup button:has-text("Hier übernachten")', { timeout: 5000 }).catch(() => {});
  await page.evaluate(() => { const b = [...document.querySelectorAll('.leaflet-popup button')].find(b => b.textContent.includes('Hier übernachten')); if (b) b.click(); });
  await page.waitForSelector('#etappen input[data-tag="2"]', { timeout: 8000 }).catch(() => {});
  const startNachEinfuegen = await page.$$eval('#etappen input[type=time]', l => l.map(x => x.dataset.tag + '=' + x.value));
  pruef('Etappen: Startzeit wandert mit der Übernachtung (neue davor: Tag 3 statt Tag 2)', JSON.stringify(startNachEinfuegen) === '["1=","2=07:30"]', [ersteMitte, startNachEinfuegen]);
  await page.click('#bZurueck'); await page.click('#bZurueck');   // Übernachtung und Zwischenziel zurücknehmen
  await page.waitForFunction(() => !document.querySelector('#etappen input[data-tag="2"]') && document.querySelector('#etappen input[data-tag="1"]'), null, { timeout: 8000 }).catch(() => {});
  const startNachStreichen = await page.$$eval('#etappen input[type=time]', l => l.map(x => x.dataset.tag + '=' + x.value));
  pruef('Etappen: Übernachtung davor gestrichen, 7:30 wieder an Tag 2', JSON.stringify(startNachStreichen) === '["1=07:30"]', startNachStreichen);
  await (await page.$('#etappen')).screenshot({ path: path.join(OUT, '9d-etappen.png') });
  // Tag-Chips: nur Tag 2 zeigen (eine Etappenkarte, die Linie von Tag 1 blass), dann wieder alle
  const chips = await page.$$eval('#etappen .tag-chips .chip', l => l.map(c => c.textContent + '=' + c.getAttribute('aria-pressed')));
  pruef('Tag-Chips: Alle Tage (gewählt), Tag 1, Tag 2', JSON.stringify(chips) === JSON.stringify(['Alle Tage=true', 'Tag 1=false', 'Tag 2=false']), chips);
  const blassePfade = () => page.$$eval('.leaflet-overlay-pane path', l => l.filter(x => x.getAttribute('stroke-opacity') === '0.3').length);
  const zoomVorher = await page.evaluate(() => JSON.parse(localStorage.getItem('gug.blick')).z);
  await page.click('#etappen .tag-chips .chip >> nth=2');
  await page.waitForTimeout(400);
  const sichtbar = await page.$$eval('#etappen .etappe', l => l.filter(e => !e.hidden).map(e => e.dataset.tag));
  pruef('Tag-Chips: nur Tag 2 sichtbar, Tag 1 auf der Karte blass', JSON.stringify(sichtbar) === '["1"]' && (await blassePfade()) >= 1 &&
    (await page.getAttribute('#etappen .tag-chips .chip >> nth=2', 'aria-pressed')) === 'true', [sichtbar, await blassePfade(), zoomVorher]);
  await page.click('#etappen .tag-chips .chip >> nth=0');
  await page.waitForTimeout(300);
  pruef('Tag-Chips: Alle Tage zeigt wieder beide, nichts blass', (await page.$$eval('#etappen .etappe', l => l.filter(e => !e.hidden).length)) === 2 && (await blassePfade()) === 0);
  // Unterwegs: einem Tag folgen; vorgewählt Tag 1 (der geplante Tag liegt nicht heute), Tag 2 folgt nur der zweiten Etappe
  await zuSeite(page, 'unterwegs');
  pruef('Unterwegs: vor dem Start die Tour mit Strecke, Zeit und Tagen', /km · .* h.* · 2 Tage$/.test(await page.textContent('#uTourKarte')), await page.textContent('#uTourKarte'));
  const etWahl = await page.$$eval('#naviEtappe option', l => l.map(o => o.value + '=' + o.textContent));
  pruef('Folgen: Auswahl Tag 1, Tag 2, ganze Tour', await page.isVisible('#naviEtappeFeld') && etWahl.length === 3 && etWahl[0].startsWith('0=Tag 1: bis') && etWahl[1].startsWith('1=Tag 2: bis Ziel') &&
    etWahl[2].startsWith('=ganze Tour (2 Tage)') && (await page.inputValue('#naviEtappe')) === '0', etWahl);
  pruef('Folgen: große Knöpfe je Tag', (await page.$$('#naviTage button')).length === 3 && (await page.getAttribute('#naviTage button >> nth=0', 'class')) === 'an' &&
    (await page.textContent('#naviTage button >> nth=1')).startsWith('Tag 2'), await page.textContent('#naviTage'));
  await ctx.setGeolocation({ latitude: 47.7650, longitude: 11.3900, accuracy: 8 });
  await page.click('#naviTage button >> nth=1');
  pruef('Folgen: Knopf wählt den Tag', (await page.inputValue('#naviEtappe')) === '1' && (await page.getAttribute('#naviTage button >> nth=1', 'class')) === 'an');
  await page.click('#bNavi');
  await page.waitForFunction(() => /^Tag 2: /.test(document.getElementById('uAnkunft').textContent), null, { timeout: 8000 }).catch(() => {});
  const restTag2 = parseFloat((await page.textContent('#uRest')).replace(',', '.'));
  await page.click('#naviTage button >> nth=2');   // ganze Tour
  await page.waitForFunction(() => /^Ankunft/.test(document.getElementById('uAnkunft').textContent), null, { timeout: 8000 }).catch(() => {});
  const restGanz = parseFloat((await page.textContent('#uRest')).replace(',', '.'));
  pruef('Folgen: Tag 2 hat den Rest nur dieser Etappe', restTag2 > 0 && restGanz >= restTag2 && (await page.textContent('#uAnkunft')).startsWith('Ankunft'), [restTag2, restGanz, await page.textContent('#uAnkunft')]);
  await page.click('#bNavi');
  await page.click('#naviTage button >> nth=0');
  await page.click('[data-reiter=planen]');
  // Notiz an der Hütte: im Fenster an der Karte schreiben; steht in der Liste, am Punkt, im Druck und bleibt beim Speichern
  await page.evaluate(() => document.querySelectorAll('.wp')[1].click());
  await page.waitForSelector('.leaflet-popup button:has-text("Notiz")', { timeout: 5000 }).catch(() => {});
  await page.evaluate(() => { const b = [...document.querySelectorAll('.leaflet-popup button')].find(b => b.textContent.includes('Notiz')); if (b) b.click(); });
  await page.waitForSelector('#notizText', { timeout: 5000 }).catch(() => {});
  await page.fill('#notizText', '  Wasser   auffüllen ');
  await page.evaluate(() => document.getElementById('notizOk').click());
  await planReiter(page, 'route');
  const notizListe = await page.$$eval('.stopp-notiz', l => l.map(x => x.textContent));
  const notizMarke = await page.$$eval('.wp-name', l => l.map(x => x.textContent));
  pruef('Notiz: steht in der Liste (Leerraum bereinigt) und am Punkt', JSON.stringify(notizListe) === '["📝 Wasser auffüllen"]' && notizMarke.some(t => t.includes('📝')) &&
    (await page.$$('.stopp .notiz-knopf.an')).length === 1, [notizListe, notizMarke]);
  await page.evaluate(() => { window.__altPrint = window.print; window.__notizDruck = false; window.print = () => { window.__notizDruck = true; }; });
  await page.click('#bDrucken').catch(() => {});
  await page.waitForFunction(() => window.__notizDruck, null, { timeout: 8000 }).catch(() => {});
  const druckNotiz = await page.$$eval('#druckkopf .druck-notizen li', l => l.map(x => x.textContent));
  await page.evaluate(() => { window.dispatchEvent(new Event('afterprint')); window.print = window.__altPrint; });
  pruef('Notiz: im Druck mit dem Namen des Punkts', druckNotiz.length === 1 && druckNotiz[0].includes('Wasser auffüllen'), druckNotiz);
  await page.waitForFunction(() => !document.body.classList.contains('druck'), null, { timeout: 3000 }).catch(() => {});
  await planReiter(page, 'vorbereiten'); await page.fill('#tourname', 'Hüttentour');
  await page.click('#bSpeichern');
  const notizGespeichert = await page.evaluate(() => JSON.parse(localStorage.getItem('gug.touren')).find(t => t.name === 'Hüttentour').wps[1]);
  pruef('Notiz: als siebter Wert der Tour gespeichert, Übernachtung bleibt', notizGespeichert[5] === 1 && notizGespeichert[6] === 'Wasser auffüllen', notizGespeichert);
  await page.click('#bNeu');
  await zuSeite(page, 'touren');
  await page.click('#tourliste li:has-text("Hüttentour") .was');
  await page.click('#tBearbeiten');   // die Liste öffnet die Tourseite, Bearbeiten das Planen
  await planReiter(page, 'route'); await page.waitForSelector('#etappen:not([hidden])', { timeout: 8000 });
  pruef('Etappen: gespeicherte Tour behält die Übernachtung und die Startzeit an Tag 2', (await page.textContent('#etappen')).includes('Tag 2') && (await page.inputValue('#etappen input[data-tag="1"]')) === '07:30');
  pruef('Notiz: geöffnete Tour hat sie wieder', (await page.$$eval('.stopp-notiz', l => l.map(x => x.textContent))).join() === '📝 Wasser auffüllen',
    await page.$$eval('.stopp', l => l.map(x => x.textContent)));
  pruef('Etappen: geöffnete Mehrtagestour zeigt die Punkte in den Tageskarten', (await page.$$('#etappen .etappe-punkte .stopp')).length === 3);
  await page.click('#bEtappenReise');
  pruef('Etappen: als Reise ins Tagebuch (zwei Tage)', (await page.textContent('#seitenTitel')) === 'Reisetagebuch' && (await page.textContent('#tbTitel')).includes('Hüttentour'), await page.textContent('#tbTitel'));
  const reiseEt = await page.evaluate(() => JSON.parse(localStorage.getItem('gug.tagebuch')).reisen.find(r => r.name === 'Hüttentour').etappen);
  pruef('Etappen: die Reise bekommt die zwei Etappen mit (Ziel, Strecke, Höhenmeter, Gehzeit)', reiseEt && reiseEt.length === 2 && reiseEt[1].ziel === 'Ziel' && reiseEt[0].meter > 0 && reiseEt[0].zeit > 0, reiseEt);
  // Heft der Reise: Tabelle der Etappen
  await page.evaluate(() => { window.__heftDruck = null; window.__altPrint = window.print; window.print = () => { window.__heftDruck = true; };
    window.__altTimeout = window.setTimeout; window.setTimeout = (f, ms, ...x) => ms === 500 && window.__heftDruck ? 0 : window.__altTimeout(f, ms, ...x); });
  await page.click('#tbHeftKnopf');
  await page.waitForFunction(() => window.__heftDruck, null, { timeout: 8000 }).catch(() => {});
  const heftEt = await page.$$eval('#tbHeft .heft-etappen tr', l => l.map(z => z.textContent));
  await page.evaluate(() => { window.dispatchEvent(new Event('afterprint')); window.print = window.__altPrint; window.setTimeout = window.__altTimeout; });
  pruef('Heft: Etappen der Mehrtagestour als Tabelle', heftEt.length === 3 && heftEt[1].startsWith('1 · ') && heftEt[2].includes('Ziel') && heftEt[2].includes(' m'), heftEt);
  // aufräumen: Testreise und Testtour wieder weg (spätere Tests erwarten ein leeres Tagebuch)
  await page.click('#tbZurueck');
  await page.evaluate(() => {
    const tb = JSON.parse(localStorage.getItem('gug.tagebuch')); tb.reisen = tb.reisen.filter(r => r.name !== 'Hüttentour'); localStorage.setItem('gug.tagebuch', JSON.stringify(tb));
    const to = JSON.parse(localStorage.getItem('gug.touren')); localStorage.setItem('gug.touren', JSON.stringify(to.filter(t => t.name !== 'Hüttentour')));
  });
  await page.click('[data-reiter=planen]');
  // Ziel entfernen: die Übernachtung läge jetzt am Ziel und wird gestrichen (sonst käme sie mit einem neuen Ziel zurück)
  await page.evaluate(() => document.querySelectorAll('.wp')[2].click());
  await page.waitForSelector('.leaflet-popup button:has-text("Punkt entfernen")', { timeout: 5000 });
  await page.evaluate(() => [...document.querySelectorAll('.leaflet-popup button')].find(b => b.textContent.includes('Punkt entfernen')).click());
  await page.waitForFunction(() => document.getElementById('etappen').hidden && ![...document.querySelectorAll('.wp-name')].some(x => x.textContent.includes('🛏')), null, { timeout: 5000 }).catch(() => {});
  pruef('Etappen: Übernachtung am Ziel wird gestrichen', await page.isHidden('#etappen') && (await page.textContent('#meldung')).includes('Übernachtung lag jetzt am Ziel') &&
    !(await page.$$eval('.wp-name', l => l.map(x => x.textContent).join(' '))).includes('🛏'), [await page.isHidden('#etappen'), await page.$$eval('.wp-name', l => l.map(x => x.textContent).join(' | ')), (await page.textContent('#etappen')).slice(0, 80)]);
  await page.click('#bNeu');
  // ohne Route liegt der Zeitplan im verborgenen Reiter „Vorbereiten“: direkt leeren
  await page.evaluate(() => { for (const id of ['startTag', 'startZeit']) { const el = document.getElementById(id); el.value = ''; el.dispatchEvent(new Event('change')); } });
  await page.evaluate(() => { location.hash = '#tour-wandern-47.75350_11.37470~47.77000_11.40000'; });
  await page.waitForSelector('#ergebnis:not([hidden])', { state: 'attached' });
  // Route nach Steigung färben: Linie in den Farben der Stufen, Legende sichtbar, aus wieder einfarbig
  await page.waitForTimeout(500);
  await page.click('#bLagen'); await page.check('#lageSteigung');
  await page.screenshot({ path: path.join(OUT, '42-steigung.png') });
  const steilFarben = await page.$$eval('.leaflet-overlay-pane path', l => l.map(p => p.getAttribute('stroke')));
  pruef('Steigung: Route in Stufenfarben, Legende da', steilFarben.some(f => ['#2e9d3a', '#e6c200', '#f08c00', '#e0301e', '#8e2bb0'].includes(f)) && await page.isVisible('#steigLegende'), [...new Set(steilFarben)]);
  // Routing scheitert (Thomas 17.11.: graue Luftlinien sahen aus wie eine Route): Meldung über der Karte mit dem Grund,
  // die Ersatzlinie bleibt auch nach Steigung gestrichelt
  await page.route(/brouter\.de\/brouter/, r => r.fulfill({ status: 504, contentType: 'text/plain', body: 'Gateway Timeout' }));
  await page.evaluate(() => { location.hash = '#tour-wandern-47.74100_11.36100~47.73600_11.38100'; });
  await page.waitForFunction(() => document.getElementById('meldung').textContent.includes('Kein Weg gefunden'), null, { timeout: 15000 }).catch(() => {});
  const fehlMeldung = await page.textContent('#meldung');
  const gestrichelt = await page.$$eval('.leaflet-overlay-pane path', l => l.filter(p => p.getAttribute('stroke-dasharray') && +p.getAttribute('stroke-opacity') > 0.5).length);
  pruef('Routing scheitert: Meldung über der Karte mit Grund, Luftlinie auch nach Steigung gestrichelt', fehlMeldung.includes('Kein Weg gefunden') && fehlMeldung.includes('Abschnitt 1') && gestrichelt >= 1, [fehlMeldung, gestrichelt]);
  await page.unroute(/brouter\.de\/brouter/);
  await page.uncheck('#lageSteigung');
  const ohneSteil = await page.$$eval('.leaflet-overlay-pane path', l => l.map(p => p.getAttribute('stroke')));
  pruef('Steigung: aus, keine Stufenfarben mehr', !ohneSteil.some(f => ['#2e9d3a', '#e6c200', '#f08c00', '#8e2bb0'].includes(f)) && await page.isHidden('#steigLegende'), [...new Set(ohneSteil)]);
  await page.click('#bLagen');
  await zuSeite(page, 'unterwegs');
  pruef('Punkt-Alarm: Auswahl unter Unterwegs, 300 m vorher als Vorgabe', (await page.inputValue('#punktAlarm')) === '300');
  await page.click('#bNavi');
  await page.waitForFunction(() => document.querySelector('#uRest').textContent !== '–', null, { timeout: 8000 });
  const rest1 = await page.textContent('#uRest');
  await ctx.setGeolocation({ latitude: 47.7618, longitude: 11.3893, accuracy: 8 });
  await page.waitForFunction(r => document.querySelector('#uRest').textContent !== r, rest1, { timeout: 8000 });
  const rest2 = await page.textContent('#uRest');
  pruef('Rest wird kürzer', parseFloat(rest2.replace(',', '.')) < parseFloat(rest1.replace(',', '.')), [rest1, rest2]);
  // Streckenziel 0,2 km: wird beim Erreichen gemeldet, die Aufzeichnung läuft weiter
  // Ansagen und Ziel sind eingeklappt: aufklappen wie am Handy
  await page.click('#aEinst summary');
  await page.fill('#streckenziel', '0.2');
  await page.dispatchEvent('#streckenziel', 'change');
  // Aktivität: Rad zeigt km/h, wieder Wandern für die Aufzeichnung
  await page.click('#aktWahl [data-akt=rad]');
  pruef('Aktivität: Rad gewählt, Ø in km/h, „gefahren“', (await page.getAttribute('#aktWahl [data-akt=rad]', 'aria-checked')) === 'true' &&
    (await page.textContent('#aTempoText')) === 'Ø km/h' && (await page.textContent('#aStreckeText')) === 'gefahren');
  await page.click('#aktWahl [data-akt=wandern]');
  await page.click('#bAufz');
  pruef('Aufzeichnung: ⏸ sichtbar, Kopf mit Aktivität und Uhrzeit', await page.isVisible('#bAufzPause') && /^⏺ Wandern seit \d\d:\d\d · \d\d:\d\d Uhr$/.test(await page.textContent('#aKopf')), await page.textContent('#aKopf'));
  // je 80 m: der Sprungfilter lässt höchstens 15 m/s durch, darum gut 3,5 s zwischen den Punkten
  for (let i = 1; i <= 4; i++) {
    await ctx.setGeolocation({ latitude: 47.7618 + i * 0.0006, longitude: 11.3893 + i * 0.0006, accuracy: 6 }); await page.waitForTimeout(3600);
    if (i === 2) {
      // Ausreißer 1,1 km daneben, dann wieder auf dem Weg: zählt nicht zur Strecke
      const vorSprung = await page.textContent('#aStrecke').then(t => /^\d+ m$/.test(t) ? parseInt(t) : null);
      await ctx.setGeolocation({ latitude: 47.7718, longitude: 11.3905, accuracy: 6 }); await page.waitForTimeout(400);
      await ctx.setGeolocation({ latitude: 47.7618 + i * 0.0006 + 0.0001, longitude: 11.3893 + i * 0.0006, accuracy: 6 }); await page.waitForTimeout(400);
      const nachSprung = await page.textContent('#aStrecke').then(t => /^\d+ m$/.test(t) ? parseInt(t) : null);
      pruef('Aufzeichnung: GPS-Sprung von 1,1 km zählt nicht', vorSprung != null && nachSprung - vorSprung < 30, [vorSprung, nachSprung]);
    }
  }
  pruef('Aufzeichnung: Streckenziel gemeldet und angezeigt', (await page.textContent('#aBewegung')).includes('Ziel 200 m erreicht') && (await page.textContent('#bAufz')).includes('beenden'),
    [await page.textContent('#aBewegung'), await page.textContent('#meldung')]);
  // ⏸ von Hand: ein Punkt 300 m weiter in der Pause zählt nicht, nach ▶ zählt auch der Weg dorthin nicht
  const vorPause = await page.textContent('#aStrecke');
  await page.click('#bAufzPause');
  pruef('Pause von Hand: Knopf „▶ Weiter“, Anzeige', (await page.textContent('#bAufzPause')) === '▶ Weiter' && (await page.textContent('#aBewegung')).includes('Pause (von Hand)'), await page.textContent('#aBewegung'));
  await ctx.setGeolocation({ latitude: 47.7618 + 4 * 0.0006 + 0.0027, longitude: 11.3893 + 4 * 0.0006, accuracy: 6 }); await page.waitForTimeout(400);
  await page.click('#bAufzPause');
  await ctx.setGeolocation({ latitude: 47.7618 + 4 * 0.0006 + 0.0028, longitude: 11.3893 + 4 * 0.0006, accuracy: 6 }); await page.waitForTimeout(600);
  pruef('Pause von Hand: Weg in der Pause zählt nicht', (await page.textContent('#aStrecke')) === vorPause && (await page.textContent('#bAufzPause')) === '⏸ Pause', [vorPause, await page.textContent('#aStrecke')]);
  // Reiseziele: eines an der Spur (rund 100 m daneben), eines weit weg; beim Beenden wird gespeichert, nur das nahe ist besucht
  const zieleVorher = await page.evaluate(() => {
    const alt = localStorage.getItem('gug.ziele');
    localStorage.setItem('gug.ziele', JSON.stringify({ listen: [{ id: 'lt', name: 'Test' }], ziele: [
      { id: 'zn', liste: 'lt', name: 'Bank am Weg', lat: 47.7635, lon: 11.3920, stich: [], stand: 'idee' },
      { id: 'zw', liste: 'lt', name: 'Weit weg', lat: 47.80, lon: 11.45, stich: [], stand: 'idee' }] }));
    return alt;
  });
  await page.click('#bAufz');
  await page.waitForFunction(() => !document.getElementById('aGespeichert').hidden, null, { timeout: 8000 }).catch(() => {});
  const gespeichert = await page.textContent('#aGespeichert');
  pruef('Beenden speichert gleich, mit Name nach der Aktivität', /Gespeichert: Wanderung \d\d\.\d\d\., \d\d:\d\d/.test(gespeichert) && (await page.isHidden('#bAufzSpeichern')) && (await page.isHidden('#bAufzPause')), gespeichert);
  const zieleNach = await page.evaluate(() => JSON.parse(localStorage.getItem('gug.ziele')).ziele.map(z => [z.id, z.stand, z.besuchtWie]));
  pruef('Reiseziel an der Aufzeichnung von selbst besucht, das ferne nicht, mit Meldung', JSON.stringify(zieleNach) === JSON.stringify([['zn', 'besucht', 'tour'], ['zw', 'idee', '']]) &&
    (await page.textContent('#meldung')).includes('Reiseziel besucht: Bank am Weg'), [zieleNach, await page.textContent('#meldung')]);
  await page.click('#meldung button');
  pruef('Reiseziel: Rückgängig in der Meldung macht es wieder offen', (await page.evaluate(() => JSON.parse(localStorage.getItem('gug.ziele')).ziele[0].stand)) === 'idee');
  await page.evaluate(alt => { if (alt == null) localStorage.removeItem('gug.ziele'); else localStorage.setItem('gug.ziele', alt); }, zieleVorher);
  const gespTour = await page.evaluate(() => JSON.parse(localStorage.getItem('gug.touren')).find(t => t.art === 'aufzeichnung'));
  pruef('Aufzeichnung gemessen und gespeichert, mit Aktivität', (await page.textContent('#aStrecke')) !== '–' && gespTour && gespTour.aktivitaet === 'wandern' && gespTour.profil === 'wandern', gespTour && [gespTour.aktivitaet, gespTour.profil]);
  await page.fill('#streckenziel', '');
  await page.dispatchEvent('#streckenziel', 'change');
  // Notfall: Koordinaten zum Vorlesen, Senden über die Zwischenablage (ohne Teilen-Menü im Browser), 112 als Telefon-Link
  await zuSeite(page, 'notfall');
  pruef('Notfall: eigene Seite über das Menü', (await page.textContent('#seitenTitel')) === 'Notfall' && await page.isVisible('#bNotruf'));
  // alpines Notsignal: im Browser blinkt der Bildschirm (sechs Zeichen je Minute), Knopf beendet es wieder
  await page.click('#bNotsignal');
  pruef('Notsignal: an, erstes Zeichen sofort (Bildschirm hell), Hinweis auf SOS-EU-ALP', (await page.getAttribute('#bNotsignal', 'aria-pressed')) === 'true' && await page.isVisible('#notsignalBlitz') &&
    (await page.textContent('section[data-reiter=notfall]')).includes('SOS-EU-ALP'));
  await page.waitForTimeout(1800);
  pruef('Notsignal: nach 1,5 s Pause bis zum nächsten Zeichen', await page.isHidden('#notsignalBlitz'));
  await page.click('#bNotsignal');
  pruef('Notsignal: aus', (await page.getAttribute('#bNotsignal', 'aria-pressed')) === 'false' && await page.isHidden('#notsignalBlitz'));
  const notOrt = await page.textContent('#notfallOrt');
  pruef('Notfall: Koordinaten in Dezimalgrad und Grad/Minuten', /47\.76\d{3}, 11\.39\d{3}/.test(notOrt) && notOrt.includes('° ') && notOrt.includes('N'), notOrt);
  await page.evaluate(() => { try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch (e) {} });
  await page.click('#bStandortSenden');
  await page.waitForTimeout(300);
  const ablage = await page.evaluate(() => navigator.clipboard.readText());
  pruef('Notfall: Standort-Text mit Koordinaten und Kartenlink', ablage.startsWith('Mein Standort: 47.76') && ablage.includes('openstreetmap.org/?mlat='), ablage);
  pruef('Notfall: 112 als Telefon-Link', (await page.getAttribute('#bNotruf', 'href')) === 'tel:112');
  await zuSeite(page, 'unterwegs');
  await page.screenshot({ path: path.join(OUT, '4-unterwegs.png') });
  pruef('Route bleibt beim Speichern der Aufzeichnung', (await page.textContent('#bNavi')).includes('beenden') && (await page.$$('.wp')).length === 2);
  await page.click('#bNavi');
  // GPS kam mit „Route folgen“ und geht mit dem Ende von Folgen und Aufzeichnen wieder aus (📍 nie angetippt)
  pruef('GPS aus nach Folgen und Aufzeichnen', await page.evaluate(() => !document.querySelector('.ich') && document.querySelector('#gpsStatus').textContent === 'GPS aus.'),
    await page.textContent('#gpsStatus'));
  // Gipfelbuch: die gespeicherte Aufzeichnung kam am Aufnahmegipfel vorbei (bis 50 m), am Fernberg nicht
  await page.waitForFunction(() => document.getElementById('meldung').textContent.includes('Gipfelbuch') || document.getElementById('meldung').textContent.includes('Wieder oben'), null, { timeout: 8000 }).catch(() => {});
  await zuSeite(page, 'gipfelbuch');
  const gb = await page.textContent('#gbListe');
  pruef('Gipfelbuch: Gipfel aus der Aufzeichnung, mit Höhe', gb.includes('Aufnahmegipfel') && gb.includes('1502 m') && !gb.includes('Fernberg'), gb);
  pruef('Gipfelbuch: Kennzahlen', (await page.textContent('#gbZahlen')).includes('höchster: Aufnahmegipfel'), await page.textContent('#gbZahlen'));
  await page.click('#gbSuchen');
  await page.waitForFunction(() => !document.getElementById('gbSuchen').disabled, null, { timeout: 8000 });
  pruef('Gipfelbuch: schon geprüfte Tour wird übersprungen, nichts doppelt', (await page.textContent('#gbStatus')).includes('schon durchsucht') && (await page.$$('#gbListe li')).length === 1, await page.textContent('#gbStatus'));
  // mit 📍 eingeschaltet bleibt GPS nach dem Folgen an
  const gpsBleibt = await page.evaluate(async () => {
    const k = id => document.getElementById(id).click(), warte = ms => new Promise(r => setTimeout(r, ms));
    k('bOrt'); await warte(300); k('bNavi'); await warte(300); k('bNavi'); await warte(200);
    const an = !!document.querySelector('.ich') && document.querySelector('#gpsStatus').textContent !== 'GPS aus.';
    k('bOrt'); await warte(100);   // Folgen war an: 📍 schaltet aus
    return [an, document.querySelector('#gpsStatus').textContent];
  });
  pruef('GPS bleibt an, wenn es mit 📍 eingeschaltet war; 📍 schaltet aus', gpsBleibt[0] && gpsBleibt[1] === 'GPS aus.', gpsBleibt);
  await zuSeite(page, 'touren');
  pruef('Touren getrennt: Aufzeichnung nicht bei den geplanten', !(await page.textContent('#tourliste')).includes('Wanderung') && (await page.textContent('#tourliste')).includes('Testrunde'));
  await page.click('section[data-reiter=touren] .umschalter [data-ziel=gegangen]');
  const spurLinien = (await page.$$('path.tour-spur')).length;
  const gegangenMitSpur = await page.evaluate(() => JSON.parse(localStorage.getItem('gug.touren') || '[]').filter(t => t.art === 'aufzeichnung' && t.spur && t.spur.length > 1).length);
  pruef('Gegangene Tour als Linie auf der Karte (Ebene „Meine Touren“), geplante ohne', spurLinien >= 1 && spurLinien === gegangenMitSpur, [spurLinien, gegangenMitSpur]);
  pruef('Aufzeichnung bei den gegangenen Touren, mit Statistik', (await page.textContent('#gangliste')).includes('Wanderung') && (await page.textContent('#gangStatistik')).includes('Tour') &&
    (await page.textContent('#seitenTitel')) === 'Gegangene Touren' && (await page.getAttribute('#leiste [data-reiter=ich]', 'class')).includes('an'));
  // Statistik je Woche und Monat: Zeilen und 12 Säulen, aktueller Monat mit Zahl und Wert beim Antippen
  pruef('Statistik: diese Woche und dieser Monat', (await page.textContent('#gangZeitraum')).includes('Diese Woche:') && (await page.textContent('#gangZeitraum')).includes('Dieser Monat:') &&
    /1 Tour/.test(await page.textContent('#gangZeitraum')), await page.textContent('#gangZeitraum'));
  const saeulen = await page.$$eval('#gangMonate .saeule', l => l.map(b => ({ h: b.querySelector('i').style.height, zahl: !!b.querySelector('b'), label: b.getAttribute('aria-label') })));
  pruef('Statistik: 12 Monate, aktueller Monat voll mit Zahl, andere leer', saeulen.length === 12 && saeulen[11].h === '100%' && saeulen[11].zahl && saeulen.slice(0, 11).every(x => x.h === '0%' && !x.zahl), saeulen.slice(10));
  await page.click('#gangMonate .saeule >> nth=11');
  pruef('Statistik: Antippen zeigt den Wert', /\d{4}: [\d,]+ km, 1 Tour/.test(await page.textContent('#meldung')), await page.textContent('#meldung'));
  pruef('Statistik: als Tabelle mit 12 Zeilen', (await page.$$('#gangMonate table tr')).length === 13);
  // gespeicherte Touren als Punkte: geplante und gegangene getrennt, Öffnen aus dem Fenster
  const tourMk = await page.$$eval('.tour-mk', l => l.map(e => e.className));
  pruef('Touren als Punkte auf der Karte (geplant und gegangen)', tourMk.some(c => c.includes('geplant')) && tourMk.some(c => c.includes('gegangen')), tourMk);
  await page.click('.tour-mk.gegangen', { force: true });
  await page.waitForSelector('.leaflet-popup button:has-text("Öffnen")');
  pruef('Tour-Punkt: Fenster mit Art und Öffnen', (await page.textContent('.leaflet-popup')).includes('gegangen'));
  await page.click('.leaflet-popup button:has-text("Öffnen")');
  await page.waitForTimeout(300);
  // ---------- Reisetagebuch ----------
  await zuSeite(page, 'tagebuch');
  pruef('Tagebuch: leer mit Hinweis', (await page.textContent('#tbReisen')).includes('Noch keine Reise') && await page.isHidden('#tbHeute'));
  pruef('Tagebuch im Browser: kein Schalter für die Galerie', await page.isHidden('#tbGalerieAuch'));
  const tagPlus = n => page.evaluate(n => { const d = new Date(Date.now() + n * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }, n);
  await page.click('#tbNeueReise');
  await page.fill('#tbName', 'Testurlaub');
  await page.fill('#tbVon', await tagPlus(-1));
  await page.fill('#tbBis', await tagPlus(-3));
  await page.click('#tbReiseForm button[type=submit]');
  pruef('Tagebuch: „bis“ vor „von“ abgelehnt', await page.isVisible('#tbReiseForm') && (await page.textContent('#meldung')).includes('vor'));
  await page.fill('#tbBis', await tagPlus(1));
  await page.click('#tbReiseForm button[type=submit]');
  pruef('Tagebuch: Reise angelegt, 3 Tage', (await page.textContent('#tbTitel')) === 'Testurlaub' && (await page.textContent('#tbZeitraum')).includes('3 Tage'), await page.textContent('#tbZeitraum'));
  pruef('Tagebuch: heutige Aufzeichnung bei der Reise', (await page.$$('#tbTouren li[data-tour]')).length >= 1);
  await page.click('#tbZurueck');
  pruef('Tagebuch: Reise läuft heute, Knopf „Eintrag für heute“', (await page.textContent('#tbHeute')).includes('Testurlaub') && (await page.textContent('#tbReisen')).includes('0 Einträge'));
  await page.click('#tbHeute');
  await page.waitForFunction(() => document.querySelector('#tbOrtWetter').textContent.includes('°C'), null, { timeout: 15000 });
  pruef('Tagebuch: Ort und Wetter von selbst', (await page.textContent('#tbOrtWetter')).includes('Stadtplatz, Teststadt') && (await page.textContent('#tbOrtWetter')).includes('18 °C'), await page.textContent('#tbOrtWetter'));
  await page.fill('#tbText', 'Erster Tag: <b>Sonne</b> und Eis am See.');
  const fotoPng = fs.readFileSync(path.join(OUT, '1-route.png'));
  await page.setInputFiles('#tbFotoDatei', [{ name: 'see.png', mimeType: 'image/png', buffer: fotoPng }, { name: 'eis.png', mimeType: 'image/png', buffer: fotoPng }]);
  await page.waitForFunction(() => document.querySelectorAll('#tbFotosNeu figure').length === 2, null, { timeout: 8000 });
  await page.click('#tbFotosNeu figure >> nth=1 >> button.weg');
  await page.waitForFunction(() => document.querySelectorAll('#tbFotosNeu figure').length === 1);
  await page.click('#tbEintragSpeichern');
  await page.waitForSelector('.tb-eintrag');
  await page.waitForFunction(() => document.querySelectorAll('.tb-eintrag .tb-fotos img').length === 1, null, { timeout: 5000 });
  const karteTb = await page.textContent('.tb-eintrag');
  pruef('Tagebuch: Eintrag mit Text (als Text), Ort, Wetter, einem Foto', karteTb.includes('<b>Sonne</b>') && karteTb.includes('Teststadt') && karteTb.includes('heiter'), karteTb);
  const fotoGroesse = await page.evaluate(async () => { const img = document.querySelector('.tb-eintrag .tb-fotos img'); const b = await (await fetch(img.src)).blob(); return [b.type, img.naturalWidth]; });
  pruef('Tagebuch: Foto verkleinert als JPEG gespeichert', fotoGroesse[0] === 'image/jpeg' && fotoGroesse[1] <= 1600, fotoGroesse);
  await page.click('.tb-eintrag .tb-fotos button.gross');
  pruef('Tagebuch: Foto groß, Fokus auf Schließen', await page.isVisible('#tbBild') && await page.evaluate(() => document.activeElement.id === 'tbBildZu'));
  await page.keyboard.press('Escape');
  pruef('Tagebuch: Escape schließt, Fokus zurück aufs Foto', await page.isHidden('#tbBild') && await page.evaluate(() => document.activeElement.classList.contains('gross')));
  // zweimal schnell hintereinander (früher hängten beide Aufrufe ihre Kacheln an: Foto doppelt)
  await page.evaluate(() => { const b = document.querySelector('.tb-eintrag button[title="Eintrag bearbeiten"]'); b.click(); b.click(); });
  await page.waitForFunction(() => document.querySelectorAll('#tbFotosNeu figure').length === 1, null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(400);
  pruef('Tagebuch: Bearbeiten zeigt Text und Foto', (await page.inputValue('#tbText')).startsWith('Erster Tag') && (await page.$$('#tbFotosNeu figure')).length === 1);
  await page.fill('#tbText', 'Erster Tag: Sonne, Eis und Baden.');
  await page.click('#tbEintragSpeichern');
  await page.waitForFunction(() => document.querySelector('.tb-eintrag .text') && document.querySelector('.tb-eintrag .text').textContent.includes('Baden'));
  pruef('Tagebuch: geändert, Ort und Uhrzeit bleiben', (await page.$$('.tb-eintrag')).length === 1 && (await page.textContent('.tb-eintrag')).includes('Teststadt'));
  // Gipfelbuch mit Fotos vom Gipfel: das Foto des Eintrags hat (hier nachgetragen) seinen Ort am Aufnahmegipfel
  await page.evaluate(() => {
    const gb = JSON.parse(localStorage.getItem('gug.gipfelbuch')), g = Object.values(gb.gipfel).find(x => x.name === 'Aufnahmegipfel');
    const tb = JSON.parse(localStorage.getItem('gug.tagebuch')), e = tb.eintraege[0];
    e.fotoInfo = { [e.fotos[0]]: { lat: g.lat + 0.0003, lon: g.lon, zeit: null } };
    localStorage.setItem('gug.tagebuch', JSON.stringify(tb));
  });
  await zuSeite(page, 'gipfelbuch');
  await page.waitForFunction(() => document.querySelectorAll('#gbListe .gb-fotos img[src]').length === 1, null, { timeout: 5000 }).catch(() => {});
  pruef('Gipfelbuch: Foto vom Gipfel (33 m daneben) beim Gipfel, mit Zahl', (await page.$$('#gbListe .gb-fotos button')).length === 1 &&
    (await page.textContent('#gbListe')).includes('📷 1'), await page.textContent('#gbListe'));
  await page.click('#gbListe .gb-fotos button');
  pruef('Gipfelbuch: Foto groß, die Seite bleibt (nicht zur Karte)', await page.isVisible('#tbBild') && (await page.textContent('#seitenTitel')) === 'Gipfelbuch');
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const gb = JSON.parse(localStorage.getItem('gug.gipfelbuch')), g = Object.values(gb.gipfel).find(x => x.name === 'Aufnahmegipfel');
    const tb = JSON.parse(localStorage.getItem('gug.tagebuch')), e = tb.eintraege[0];
    e.fotoInfo = { [e.fotos[0]]: { lat: g.lat + 0.003, lon: g.lon, zeit: null } };
    localStorage.setItem('gug.tagebuch', JSON.stringify(tb));
  });
  await zuSeite(page, 'karte'); await zuSeite(page, 'gipfelbuch');
  pruef('Gipfelbuch: Foto 330 m unterhalb gehört nicht dazu', (await page.$$('#gbListe .gb-fotos')).length === 0 && !(await page.textContent('#gbListe')).includes('📷'));
  // Ich › Fotos: alle Bilder, groß mit Reise und Tour des Tages; Querverweise zur Reise und zur Tour
  await zuSeite(page, 'fotos');
  await page.waitForFunction(() => document.querySelectorAll('#fotoRaster img[src]').length >= 1, null, { timeout: 5000 }).catch(() => {});
  pruef('Fotos: Raster unter „Ich“', (await page.$$('#fotoRaster button')).length === 1 && (await page.textContent('#fotoStatus')).includes('1 Foto') &&
    (await page.getAttribute('#leiste [data-reiter=ich]', 'class')).includes('an'));
  await page.click('#fotoRaster button >> nth=0');
  await page.waitForFunction(() => /Testurlaub/.test(document.getElementById('tbBildText').textContent), null, { timeout: 5000 }).catch(() => {});
  pruef('Fotos: groß mit Reise, Datum und Tour des Tages', await page.isVisible('#tbBild') && (await page.textContent('#tbBildText')).startsWith('1/1 · Testurlaub · ') &&
    await page.isVisible('#tbBildReise') && await page.isVisible('#tbBildTour') && await page.isHidden('#tbBildVor') && await page.isHidden('#tbBildNach'),
    [await page.textContent('#tbBildText'), await page.isVisible('#tbBildTour')]);
  // Teilen: Browser mit Teilen-Funktion bekommt das Foto als Datei, mit Reise im Begleittext
  await page.evaluate(() => { window.__geteilt = null; Object.defineProperty(navigator, 'canShare', { configurable: true, value: d => !!(d && d.files) }); Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { window.__geteilt = { n: d.files.length, name: d.files[0].name, typ: d.files[0].type, groesse: d.files[0].size, text: d.text }; } }); });
  await page.click('#tbBildTeilen');
  await page.waitForFunction(() => !!window.__geteilt, null, { timeout: 5000 }).catch(() => {});
  const geteilt = await page.evaluate(() => window.__geteilt || document.getElementById('meldung').textContent);
  pruef('Fotos: Teilen gibt das Foto als Datei weiter', !!geteilt && geteilt.n === 1 && /^gipfel-und-gasse-\d{4}-\d\d-\d\d-1\.jpg$/.test(geteilt.name) && geteilt.groesse > 100 &&
    geteilt.text.startsWith('Testurlaub') && await page.isVisible('#tbBild'), geteilt);
  await page.click('#tbBildReise');
  await page.waitForFunction(() => document.querySelector('section[data-reiter=tagebuch]').classList.contains('an') && !!document.querySelector('.tb-eintrag.hervor'), null, { timeout: 5000 }).catch(() => {});
  pruef('Fotos: „Zur Reise“ springt zum Eintrag', await page.isHidden('#tbBild') && (await page.textContent('#tbTitel')).includes('Testurlaub') && (await page.$$('.tb-eintrag.hervor')).length === 1);
  await zuSeite(page, 'fotos');
  await page.click('#fotoRaster button >> nth=0');
  await page.waitForSelector('#tbBildTour:not([hidden])', { timeout: 5000 }).catch(() => {});
  await page.click('#tbBildTour');
  await page.waitForFunction(() => document.querySelector('section[data-reiter=tour]').classList.contains('an'), null, { timeout: 5000 }).catch(() => {});
  pruef('Fotos: „Zur Tour“ öffnet die gegangene Tour, dort die Fotos des Tages', await page.isHidden('#tbBild') && await page.isVisible('#tourFotosBox') && (await page.$$('#tourFotos button')).length === 1);
  await page.waitForSelector('.foto-mk img[src]', { timeout: 5000 }).catch(() => {});
  pruef('Fotos: auf der Karte der Tour als Bild', (await page.$$('.foto-mk')).length === 1 && (await page.textContent('#tourFotosTitel')).includes('auf der Karte'), await page.textContent('#tourFotosTitel'));
  await page.click('.foto-mk');
  await page.waitForSelector('#tbBild:not([hidden])', { timeout: 5000 }).catch(() => {});
  pruef('Fotos: Antippen auf der Karte zeigt das Foto groß', await page.isVisible('#tbBild') && (await page.textContent('#tbBildText')).startsWith('1/1'));
  await page.click('#tbBildZu');
  await zuSeite(page, 'tagebuch');
  if (await page.isVisible('#tbZurueck')) await page.click('#tbZurueck');
  await page.click('#tbReisen li:has-text("Testurlaub") .was').catch(() => {});
  await page.waitForSelector('.tb-eintrag', { timeout: 5000 }).catch(() => {});
  // Eintrag als Punkt auf der Karte; „Öffnen“ springt zum Eintrag
  pruef('Tagebuch: Eintrag als Punkt auf der Karte', (await page.$$('.tb-mk')).length === 1);
  await page.click('[data-reiter=karte]');
  await page.evaluate(() => document.querySelector('.tb-mk').parentElement.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForSelector('.leaflet-popup button:has-text("Öffnen")');
  pruef('Tagebuch-Punkt: Fenster mit Reise und Text', (await page.textContent('.leaflet-popup')).includes('Testurlaub') && (await page.textContent('.leaflet-popup')).includes('Baden'));
  await page.click('.leaflet-popup button:has-text("Öffnen")');
  await page.waitForTimeout(200);
  pruef('Tagebuch-Punkt: Öffnen zeigt den Eintrag hervorgehoben', await page.isVisible('#tbReise') && (await page.$$('.tb-eintrag.hervor')).length === 1);
  await zuSeite(page, 'karte');
  await page.click('#bLagen');
  await page.uncheck('#lageTagebuch');
  pruef('Kartenwahl: Tagebuch-Ebene abschaltbar', (await page.$$('.tb-mk')).length === 0);
  await page.check('#lageTagebuch');
  await page.keyboard.press('Escape'); await page.click('#karte', { position: { x: 5, y: 300 } }).catch(() => {});
  // Heft: Druck abfangen, Inhalt prüfen und als echtes PDF drucken
  await zuSeite(page, 'tagebuch');
  await page.evaluate(() => { window.__heftDruck = null; window.__altPrint = window.print; window.print = () => { window.__heftDruck = { klasse: document.documentElement.classList.contains('heft'), thema: document.documentElement.dataset.thema }; };
    window.__altTimeout = window.setTimeout; window.setTimeout = (f, ms, ...x) => ms === 500 && window.__heftDruck ? 0 : window.__altTimeout(f, ms, ...x); });
  await page.click('#tbHeftKnopf');
  await page.waitForFunction(() => window.__heftDruck, null, { timeout: 8000 });
  const heft = await page.evaluate(() => ({ d: window.__heftDruck, h1: document.querySelector('#tbHeft h1').textContent, svg: !!document.querySelector('#tbHeft svg circle'),
    tage: document.querySelectorAll('#tbHeft h2').length, fotos: document.querySelectorAll('#tbHeft .heft-fotos img').length, text: document.querySelector('#tbHeft').textContent }));
  pruef('Heft: Titel, Skizze mit Orten, Tag, Foto, hell', heft.d.klasse && heft.d.thema === 'hell' && heft.h1 === 'Testurlaub' && heft.svg && heft.tage === 1 && heft.fotos === 1 && heft.text.includes('Baden'), heft);
  await page.screenshot({ path: path.join(OUT, '11-heft.png'), fullPage: true });
  const heftPdf = await page.pdf({ path: path.join(OUT, '11-heft.pdf'), format: 'A4', printBackground: true });
  pruef('Heft: PDF entsteht', heftPdf.length > 5000);
  await page.evaluate(() => { window.dispatchEvent(new Event('afterprint')); window.print = window.__altPrint; window.setTimeout = window.__altTimeout; });
  pruef('Heft: danach wieder die App, Heft geleert', !(await page.evaluate(() => document.documentElement.classList.contains('heft'))) && await page.isVisible('#tbReise') &&
    (await page.evaluate(() => document.querySelector('#tbHeft').children.length)) === 0);
  // Speichern, während ein Foto noch verkleinert wird, und doppelt getippt: ein Eintrag, mit Foto
  await page.click('#tbNeuerEintrag');
  await page.fill('#tbText', 'Zweiter Tag');
  await page.setInputFiles('#tbFotoDatei', { name: 'b.png', mimeType: 'image/png', buffer: fotoPng });
  await page.evaluate(() => { const b = document.querySelector('#tbEintragSpeichern'); b.click(); b.click(); });
  await page.waitForFunction(() => document.querySelectorAll('.tb-eintrag').length >= 2, null, { timeout: 8000 });
  await page.waitForTimeout(400);
  const zweiter = await page.evaluate(() => JSON.parse(localStorage.getItem('gug.tagebuch')).eintraege.filter(e => e.text === 'Zweiter Tag'));
  pruef('Tagebuch: Doppeltipp legt einen Eintrag an, wartendes Foto ist dabei', zweiter.length === 1 && zweiter[0].fotos.length === 1, zweiter);
  await page.click('.tb-eintrag:has-text("Zweiter Tag") button[title="Eintrag löschen"]');
  await page.click('.tb-eintrag:has-text("Zweiter Tag") button[title="Eintrag löschen"]');
  await page.waitForFunction(() => document.querySelectorAll('.tb-eintrag').length === 1);
  // ---------- Reiseziele ----------
  await zuSeite(page, 'ziele');
  pruef('Reiseziele: erste Liste von selbst, Hinweis wie es geht', (await page.textContent('#zlListe')).includes('Meine Ziele') && (await page.textContent('#zlStatus')).includes('Datei laden'));
  await page.click('#zlNeu');
  await page.fill('#zlSuche', 'Testg');
  await page.click('#zlSucheLos');
  await page.click('#zlTreffer li:has-text("Testgipfel")');
  pruef('Reiseziele: Ort aus der Suche, Name vorbelegt', (await page.inputValue('#zlName')) === 'Testgipfel' && (await page.textContent('#zlOrt')).includes('📍'));
  await page.fill('#zlNotiz', 'Mit Oma im Juni');
  await page.click('#zlStich button:has-text("Berg")');
  await page.click('#zlForm button[type=submit]');
  await page.waitForSelector('#zlZiele li');
  const zl1 = await page.textContent('#zlZiele');
  pruef('Reiseziele: Ziel gespeichert, mit Stichwort und Entfernung, Stern auf der Karte', zl1.includes('Testgipfel') && zl1.includes('Berg') && zl1.includes('Idee') && /km|m/.test(zl1) &&
    (await page.$$('.zl-mk')).length === 1, zl1);
  // Liste einfügen: Zeilen aus einer Notiz, Orte werden gesucht, Abbrechen ändert nichts
  await page.click('#zlEinfuegen');
  await page.fill('#zlText', 'Testgipfel West\nKloster Test; Testg; mit Biergarten\n');
  await page.click('#zlTextLos');
  // auf den Status genau dieses Imports warten (Art und Anzahl), nicht nur auf Häkchen
  await page.waitForFunction(() => document.querySelector('#zlImportStatus').textContent.startsWith('Eingefügt: 2 Ziele, 2 mit Ort'), null, { timeout: 15000 }).catch(() => {});
  pruef('Liste einfügen: jede Zeile ein Ziel, Orte gesucht, zum Abhaken', (await page.textContent('#zlImportTitel')) === 'Eingefügte Ziele' &&
    (await page.$$('#zlImportListe input:checked')).length === 2 && (await page.textContent('#zlImportListe')).includes('Kloster Test') &&
    (await page.textContent('#zlImportZiel')).includes('Neue Liste „Eingefügt'), await page.textContent('#zlImportStatus'));
  await page.click('#zlImportAbbrechen');
  pruef('Liste einfügen: Abbrechen leert die Vorschau', (await page.$$('#zlImportListe li')).length === 0 && (await page.textContent('#zlImportStatus')) === '');
  pruef('Liste einfügen: Abbrechen übernimmt nichts', (await page.evaluate(() => JSON.parse(localStorage.getItem('gug.ziele')).ziele.length)) === 1 && await page.isVisible('#zlUebersicht'));
  // Datei laden: Text (Orte werden gesucht) und GPX (mit Koordinaten)
  const txtPfad = path.join(OUT, 'Sommerziele.txt');
  fs.writeFileSync(txtPfad, '# Ideen\nTestgipfel Süd\nStadtplatz https://beispiel.de\n');
  await page.setInputFiles('#zlDatei', txtPfad);
  // nicht auf „2 Häkchen“ warten: die abgebrochene Liste von eben hatte auch zwei (Wackler bis 04.11.)
  await page.waitForFunction(() => document.querySelector('#zlImportStatus').textContent.startsWith('Text: 2 Ziele, 2 mit Ort'), null, { timeout: 15000 }).catch(() => {});
  pruef('Datei laden: Text, beide Orte gesucht und gefunden', (await page.$$('#zlImportListe input:checked')).length === 2 && (await page.textContent('#zlImportStatus')).includes('2 mit Ort'),
    await page.textContent('#zlImportStatus'));
  await page.click('#zlImportOk');
  await page.waitForTimeout(200);
  pruef('Datei laden: neue Liste nach dem Dateinamen, Link mitgenommen', (await page.textContent('#zlListe')).includes('Sommerziele') && (await page.$$('#zlZiele li')).length === 2 &&
    (await page.evaluate(() => JSON.parse(localStorage.getItem('gug.ziele')).ziele.some(z => z.link === 'https://beispiel.de'))));
  const zlGpxPfad = path.join(OUT, 'punkte.gpx');
  fs.writeFileSync(zlGpxPfad, '<?xml version="1.0"?><gpx><wpt lat="47.6" lon="11.3"><name>Walchensee</name><desc>Baden</desc></wpt><wpt lat="47.7" lon="11.2"><name>Kochelsee</name></wpt></gpx>');
  await page.setInputFiles('#zlDatei', zlGpxPfad);
  await page.waitForSelector('#zlImport:not([hidden])');
  await page.selectOption('#zlImportZiel', { label: 'Meine Ziele' });
  await page.click('#zlImportListe li:has-text("Kochelsee") input');
  await page.click('#zlImportOk');
  await page.waitForTimeout(200);
  const zlAlle = await page.evaluate(() => JSON.parse(localStorage.getItem('gug.ziele')));
  pruef('Datei laden: GPX in eine bestehende Liste, abgewähltes bleibt weg', zlAlle.ziele.length === 4 && zlAlle.ziele.some(z => z.name === 'Walchensee' && z.notiz === 'Baden') &&
    !zlAlle.ziele.some(z => z.name === 'Kochelsee') && (await page.$$('.zl-mk')).length === 4, zlAlle.ziele.map(z => z.name));
  // als GPX weitergeben und wieder lesbar
  const [zlDl] = await Promise.all([page.waitForEvent('download'), page.click('#zlAusgeben')]);
  const zlGpx = fs.readFileSync(await zlDl.path(), 'utf8');
  pruef('Reiseziele als GPX: Wegpunkte mit Namen und Notiz', zlDl.suggestedFilename() === 'Meine-Ziele.gpx' && zlGpx.includes('<name>Walchensee</name>') && zlGpx.includes('<desc>Mit Oma im Juni</desc>'),
    [zlDl.suggestedFilename(), zlGpx.slice(0, 300)]);
  await page.screenshot({ path: path.join(OUT, '8c-reiseziele.png') });
  // Filter: Stichwort Berg
  await page.click('#zlStichFilter button:has-text("Berg")');
  pruef('Reiseziele: Filter nach Stichwort', (await page.$$('#zlZiele li')).length === 1 && (await page.textContent('#zlStatus')).includes('1 von 2'), await page.textContent('#zlStatus'));
  await page.click('#zlStichFilter button:has-text("Berg")');
  // auf der Karte: Fenster mit Notiz, Wetter am Ziel
  await page.click('#zlZiele li:has-text("Testgipfel") .was');
  await page.waitForSelector('.leaflet-popup:has-text("Mit Oma")', { timeout: 5000 });
  pruef('Reiseziel auf der Karte: Fenster mit Notiz und Anreise', (await page.textContent('.leaflet-popup-content')).includes('Bus und Bahn'));
  await page.click('.leaflet-popup button:has-text("Wetter")');
  await page.waitForFunction(() => (document.querySelector('#wetter p.klein') || {}).textContent && document.querySelector('#wetter p.klein').textContent.includes('Testgipfel'), null, { timeout: 5000 }).catch(() => {});
  pruef('Reiseziel: Wetter dort', (await page.inputValue('#wetterOrt')) === 'ort' && (await page.textContent('#wetter')).includes('Testgipfel'), await page.textContent('#wetter'));
  await page.selectOption('#wetterOrt', 'start');
  // Sicherung: alle Touren samt Planung in einer Datei; eine verlorene Tour kommt beim Laden zurück
  // Erinnerung an die Sicherung: noch nie gesichert ⇒ Hinweis unter „Ich“, Stand unter „Sicherung“
  await zuSeite(page, 'daten');
  pruef('Sicherung: Stand auf der Seite „Sicherung“', (await page.textContent('#sicherungStand')).startsWith('Noch nie gesichert'), await page.textContent('#sicherungStand'));
  await zuSeite(page, 'ich');
  pruef('Sicherung: Hinweis unter „Ich“, solange nie gesichert', await page.isVisible('#sicherungMahnung') && (await page.textContent('#sicherungMahnung')).includes('Noch nie gesichert') &&
    (await page.textContent('#sicherungMahnung')).includes('Touren'), await page.textContent('#sicherungMahnung'));
  const alleTouren = () => page.$$eval('#tourliste li[data-tour], #gangliste li[data-tour]', l => l.length);
  // „💾 Jetzt sichern“ im Hinweis speichert gleich (wie der Knopf auf der Seite „Sicherung“)
  const [sich] = await Promise.all([page.waitForEvent('download'), page.click('#bMahnungSichern')]);
  await zuSeite(page, 'daten');
  const sichPfad = path.join(OUT, 'sicherung.zip');
  pruef('Sicherung: nach dem Speichern „heute“, nichts Neues, Hinweis weg', (await page.textContent('#sicherungStand')).includes('(heute); seitdem nichts Neues') &&
    await page.evaluate(() => { const z = JSON.parse(localStorage.getItem('gug.sicherungZuletzt')); return z.bestand.touren > 0; }), await page.textContent('#sicherungStand'));
  await zuSeite(page, 'ich');
  pruef('Sicherung: Hinweis nach dem Speichern weg', await page.isHidden('#sicherungMahnung'));
  // eine Tour nach der Sicherung geändert (Name) ⇒ unter „Sicherung“ „geändert: 1 Tour“; zurückgeändert ⇒ wieder nichts Neues
  const tourMerk = await page.evaluate(() => localStorage.getItem('gug.touren'));
  await page.evaluate(() => { const l = JSON.parse(localStorage.getItem('gug.touren')); l[0].name += ' (umbenannt)'; localStorage.setItem('gug.touren', JSON.stringify(l)); });
  await zuSeite(page, 'daten');
  pruef('Sicherung: geänderte Tour zählt', (await page.textContent('#sicherungStand')).includes('(heute); seitdem geändert: 1 Tour.'), await page.textContent('#sicherungStand'));
  await page.evaluate(m => localStorage.setItem('gug.touren', m), tourMerk);
  await zuSeite(page, 'ich'); await zuSeite(page, 'daten');
  pruef('Sicherung: zurückgeändert wieder nichts Neues', (await page.textContent('#sicherungStand')).includes('(heute); seitdem nichts Neues'), await page.textContent('#sicherungStand'));
  await zuSeite(page, 'ich');
  // alte Sicherung mit weniger Touren ⇒ Hinweis mit „seitdem neu“; „Später“ blendet ihn aus
  const sichMerk = await page.evaluate(() => localStorage.getItem('gug.sicherungZuletzt'));
  await page.evaluate(() => { const z = JSON.parse(localStorage.getItem('gug.sicherungZuletzt')); z.zeit = new Date(Date.now() - 30 * 864e5).toISOString(); z.bestand.touren = 0; localStorage.setItem('gug.sicherungZuletzt', JSON.stringify(z)); });
  await zuSeite(page, 'karte'); await zuSeite(page, 'ich');
  pruef('Sicherung: alte Sicherung mit neuen Touren erinnert', await page.isVisible('#sicherungMahnung') && (await page.textContent('#sicherungMahnung')).includes('vor 30 Tagen') && (await page.textContent('#sicherungMahnung')).includes('seitdem neu'), await page.textContent('#sicherungMahnung'));
  await page.click('#bMahnungSpaeter');
  await zuSeite(page, 'karte'); await zuSeite(page, 'ich');
  pruef('Sicherung: „Später“ blendet den Hinweis aus', await page.isHidden('#sicherungMahnung'));
  // Füllstand: unter „Sicherung“ steht er, ab 70 % ein Hinweis unter „Ich“ (Füllstoff in einem fremden Schlüssel zählt mit)
  await zuSeite(page, 'daten');
  pruef('Speicher: Füllstand unter „Sicherung“', /Speicher für Touren: \d+,\d von etwa 5,0 MB belegt \(\d+ %\)/.test(await page.textContent('#speicherStand')), await page.textContent('#speicherStand'));
  await zuSeite(page, 'ich');
  pruef('Speicher: wenig belegt, kein Hinweis', await page.isHidden('#speicherMahnung'));
  await page.evaluate(() => localStorage.setItem('fuellstoff', 'x'.repeat(3.8e6)));
  await zuSeite(page, 'karte'); await zuSeite(page, 'ich');
  pruef('Speicher: ab 70 % Hinweis unter „Ich“', await page.isVisible('#speicherMahnung') && /zu [78]\d % voll/.test(await page.textContent('#speicherMahnung')), await page.textContent('#speicherMahnung'));
  await page.evaluate(() => localStorage.removeItem('fuellstoff'));
  await zuSeite(page, 'karte'); await zuSeite(page, 'ich');
  pruef('Speicher: Hinweis weg, wenn wieder Platz ist', await page.isHidden('#speicherMahnung'));
  await page.evaluate((m) => { localStorage.setItem('gug.sicherungZuletzt', m); localStorage.removeItem('gug.sicherungSpaeter'); }, sichMerk);
  await zuSeite(page, 'daten');
  await sich.saveAs(sichPfad);
  // ZIP: sicherung.json und je Foto eine Bilddatei unter fotos/
  const sichZip = RR.zipLesen(new Uint8Array(fs.readFileSync(sichPfad)));
  const sichDaten = JSON.parse(Buffer.from(sichZip.find(x => x.name === 'sicherung.json').daten).toString('utf8'));
  sichDaten.fotos = {};
  for (const [id, n] of Object.entries(sichDaten.fotoDateien || {})) { const x = sichZip.find(z => z.name === n); if (x && x.daten) sichDaten.fotos[id] = x.daten; }
  await zuSeite(page, 'touren');
  const tourenVorher = await alleTouren();
  await zuSeite(page, 'daten');
  const fotoIds = Object.keys(sichDaten.fotos || {});
  pruef('Sicherung: Tagebuch samt Foto als eigene JPEG-Datei', sichDaten.tagebuch && sichDaten.tagebuch.eintraege.length === 1 && fotoIds.length === 1 &&
    RR.bildArt(sichDaten.fotos[fotoIds[0]]) === 'image/jpeg' && /^fotos\/f[\w-]+\.jpg$/.test(sichDaten.fotoDateien[fotoIds[0]]) && sichZip.length === 2 && !sichZip.some(x => x.fehler),
    [sichDaten.tagebuch, sichZip.map(x => x.name + ' ' + x.fehler)]);
  pruef('Sicherung: Reiseziele dabei', sichDaten.reiseziele && sichDaten.reiseziele.ziele.length === 4 && sichDaten.reiseziele.listen.length === 2);
  pruef('Sicherung: eine ZIP-Datei mit allen Touren und Wegpunkten', sich.suggestedFilename().endsWith('.zip') && sichDaten.app === 'gipfel-und-gasse' && sichDaten.version === 2 &&
    sichDaten.touren.length === tourenVorher && sichDaten.touren.some(t => t.wps && t.wps.length >= 2), [sich.suggestedFilename(), sichDaten.touren.length, tourenVorher]);
  await page.evaluate(() => { const l = JSON.parse(localStorage.getItem('gug.touren')); l.shift(); localStorage.setItem('gug.touren', JSON.stringify(l)); });
  // Tagebuch samt Fotospeicher weg (wie nach einer Neuinstallation)
  await page.evaluate(() => localStorage.removeItem('gug.ziele'));
  await page.evaluate(() => new Promise(ok => { localStorage.removeItem('gug.tagebuch'); const r = indexedDB.open('gug-tagebuch'); r.onsuccess = () => { const t = r.result.transaction('fotos', 'readwrite'); t.objectStore('fotos').clear(); t.oncomplete = ok; }; }));
  await page.click('[data-reiter=planen]'); await zuSeite(page, 'daten');
  await page.setInputFiles('#sicherungDatei', sichPfad);
  await page.waitForTimeout(300);
  pruef('Sicherung laden: fehlende Tour zurück, keine doppelt', (await alleTouren()) === tourenVorher && (await page.textContent('#meldung')).includes('1 Touren'),
    [await alleTouren(), await page.textContent('#meldung')]);
  pruef('Sicherung laden: Reiseziele zurück', (await page.evaluate(() => JSON.parse(localStorage.getItem('gug.ziele') || '{"ziele":[]}').ziele.length)) === 4 && (await page.textContent('#meldung')).includes('4 Reiseziele'));
  await zuSeite(page, 'tagebuch');
  // das Tagebuch öffnet die zuletzt angesehene Reise wieder
  pruef('Tagebuch: zurück in der zuletzt offenen Reise', await page.isVisible('#tbReise') && (await page.textContent('#tbTitel')) === 'Testurlaub');
  await page.waitForFunction(() => document.querySelectorAll('.tb-eintrag .tb-fotos img').length === 1, null, { timeout: 5000 }).catch(() => {});
  pruef('Sicherung laden: Tagebuch mit Foto zurück', (await page.textContent('#tbEintraege')).includes('Baden') && (await page.$$('.tb-eintrag .tb-fotos img')).length === 1);
  // ältere Sicherung (ein JSON, Fotos als Daten-Adressen) lässt sich weiter laden
  const altPfad = path.join(OUT, 'sicherung-alt.json');
  const altSich = Object.assign({}, sichDaten, { version: 1, fotos: {} });
  delete altSich.fotoDateien;
  for (const id of fotoIds) altSich.fotos[id] = 'data:image/jpeg;base64,' + Buffer.from(sichDaten.fotos[id]).toString('base64');
  fs.writeFileSync(altPfad, JSON.stringify(altSich));
  await page.evaluate(() => new Promise(ok => { localStorage.removeItem('gug.tagebuch'); const r = indexedDB.open('gug-tagebuch'); r.onsuccess = () => { const t = r.result.transaction('fotos', 'readwrite'); t.objectStore('fotos').clear(); t.oncomplete = ok; }; }));
  await zuSeite(page, 'daten');
  await page.setInputFiles('#sicherungDatei', altPfad);
  await page.waitForFunction(() => /Tagebuch-Einträge übernommen/.test(document.getElementById('meldung').textContent), null, { timeout: 5000 }).catch(() => {});
  await zuSeite(page, 'tagebuch');
  if (await page.isVisible('#tbZurueck')) await page.click('#tbZurueck');
  await page.click('#tbReisen li:has-text("Testurlaub") .was').catch(() => {});
  await page.waitForFunction(() => document.querySelectorAll('.tb-eintrag .tb-fotos img[src]').length === 1, null, { timeout: 5000 }).catch(() => {});
  pruef('Sicherung laden: ältere JSON-Sicherung mit Foto', (await page.$$('.tb-eintrag .tb-fotos img[src]')).length === 1, await page.textContent('#meldung'));
  // Löschen mit Rückfrage
  await page.click('.tb-eintrag button[title="Eintrag löschen"]');
  await page.click('.tb-eintrag button[title="Eintrag löschen"]');
  await page.waitForFunction(() => !document.querySelector('.tb-eintrag'));
  await page.click('#tbReiseLoeschen'); await page.click('#tbReiseLoeschen');
  await page.waitForTimeout(200);
  pruef('Tagebuch: Eintrag und Reise gelöscht', await page.isVisible('#tbUebersicht') && (await page.textContent('#tbReisen')).includes('Noch keine Reise'));

  // ---------- Stadt ----------
  await page.click('[data-reiter=planen]');
  await page.click('#bNeu');
  await planReiter(page, 'route'); await page.click('.modus [data-modus=stadt]');
  pruef('Stadtmodus: Stadtplan, Sehenswürdigkeiten, Stadtspaziergang', await page.evaluate(() =>
    document.querySelector('input[name=basis][value=osm]').checked && document.querySelector('#lageSehens').checked && document.querySelector('#profilwahl').value === 'stadt'));
  await page.fill('#suchfeld', 'Testg');
  await page.waitForSelector('#treffer button');
  await page.click('#treffer button >> nth=0');
  await page.click('.leaflet-popup-close-button');
  await page.waitForSelector('.ort-mk.bekannt', { timeout: 8000 });
  pruef('Sehenswürdigkeiten auf der Karte, bekannte hervorgehoben', (await page.$$('.ort-mk.bekannt')).length === 3 && (await page.$$('.ort-mk')).length === 7, (await page.$$('.ort-mk')).length);
  await page.screenshot({ path: path.join(OUT, '8-stadt-karte.png') });
  await zuSeite(page, 'entdecken');
  pruef('Stadt-Liste im Entdecken', (await page.textContent('#stadtListe')).includes('⭐ Stadtmuseum') && !(await page.isVisible('#bergBox')));
  pruef('Stadt-Liste: Öffnungszeit als Stand jetzt', (await page.textContent('#stadtListe')).includes('● durchgehend geöffnet'), await page.textContent('#stadtListe'));
  await page.evaluate(() => { window.__gelesen = []; window.speechSynthesis.speak = u => window.__gelesen.push(u.text); window.speechSynthesis.cancel = () => window.__gelesen.push('stopp'); });
  await page.click('#stadtListe li:has-text("Stadtmuseum") .was');
  await page.waitForSelector('.leaflet-popup .wiki p', { timeout: 5000 });
  const popStadt = await page.textContent('.leaflet-popup-content');
  pruef('Ort-Fenster: Quelle und Prüfdatum der Öffnungszeiten', popStadt.includes('laut OpenStreetMap, Stand 03/2022'), popStadt);
  pruef('Ort-Fenster: geöffnet jetzt und Wikipedia-Kurzinfo mit Bild', popStadt.includes('Durchgehend geöffnet') && popStadt.includes('Das Stadtmuseum ist ein Ort zum Testen.') &&
    popStadt.includes('CC BY-SA') && !!(await page.$('.leaflet-popup .wiki img')), popStadt);
  await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, '8b-ort-fenster.png') });
  await page.click('.leaflet-popup .wiki-vor');
  pruef('Ort-Fenster: Vorlesen liest die Kurzinfo', (await page.evaluate(() => window.__gelesen)).includes('Das Stadtmuseum ist ein Ort zum Testen.') && (await page.textContent('.leaflet-popup .wiki-vor')).includes('Stopp'));
  await page.click('.leaflet-popup-close-button');
  pruef('Fenster zu beendet das Vorlesen', (await page.evaluate(() => window.__gelesen)).slice(-1)[0] === 'stopp');
  await page.click('#stadtListe li:has-text("Alte Burg") .was');
  await page.waitForFunction(() => [...document.querySelectorAll('.leaflet-popup .wiki p')].some(p => p.textContent.includes('Alte Burg')), null, { timeout: 5000 }).catch(() => {});
  pruef('Ort-Fenster: Wikipedia über Wikidata (deutscher Artikel)', await page.evaluate(() => [...document.querySelectorAll('.leaflet-popup .wiki p')].some(p => p.textContent.includes('Das Alte Burg (Teststadt) ist'))));
  await page.click('.leaflet-popup-close-button');
  await page.click('#stadtListe li >> nth=0 >> button');
  pruef('Stopp aus der Liste', (await page.$$('.wp')).length === 1 && (await page.textContent('#meldung')).includes('Start'));
  // Rundgang nach Zeitbudget: so viele Orte, wie in die Zeit passen, nach dem Routen nachgemessen; danach zurück zum Start allein
  await zuSeite(page, 'entdecken');
  await page.selectOption('#rundAnzahl', 'z60');
  await page.click('#bRundgang');
  await page.waitForFunction(() => /Rundgang für 1:00 h/.test(document.getElementById('meldung').textContent), null, { timeout: 10000 }).catch(() => {});
  const zMeldung = await page.textContent('#meldung'), zStopps = (await page.$$('.wp')).length - 2;
  pruef('Rundgang in 1 Stunde: Orte passend zur Zeit, Dauer genannt', /Rundgang für 1:00 h: \d+ Orte?, etwa [\d:]+ (h|min) mit Besichtigung/.test(zMeldung) && zStopps >= 1 && zStopps < 12, [zMeldung, zStopps]);
  for (let i = 0; i < 6 && (await page.$$('.wp')).length > 1; i++) { await page.click('#bZurueck'); await page.waitForTimeout(300); }
  pruef('Rundgang in 1 Stunde: Rückgängig bis zum Start', (await page.$$('.wp')).length === 1);
  await zuSeite(page, 'entdecken');
  await page.selectOption('#rundAnzahl', '6');
  await page.click('#bRundgang');
  await page.waitForSelector('#ergebnis:not([hidden])', { state: 'attached', timeout: 8000 });
  await page.waitForTimeout(300);
  const nWp = (await page.$$('.wp')).length;
  pruef('Rundgang vorgeschlagen', nWp >= 5, nWp);
  const namen = await page.$$eval('.wp-name', l => l.map(x => x.textContent));
  pruef('Start kommt im Rundgang nicht doppelt vor', new Set(namen).size === namen.length, namen);
  pruef('Stopps mit Besichtigungszeit', (await page.$$('#stopps select')).length >= 4 && (await page.textContent('#zZeitText')).includes('Besichtigung'), await page.textContent('#zZeitText'));
  pruef('Namen an den Punkten', (await page.$$('.wp-name')).length >= 4);
  const zA = await page.textContent('#zZeit');
  await planReiter(page, 'route'); await page.selectOption('#stopps select >> nth=1', '180');
  pruef('Besichtigungszeit ändert die Gesamtzeit', (await page.textContent('#zZeit')) !== zA, [zA, await page.textContent('#zZeit')]);
  pruef('Reihenfolge-Knopf sichtbar', await page.isVisible('#bOrdnen'));
  await page.screenshot({ path: path.join(OUT, '9-stadt-rundgang.png') });
  // speichern und wieder öffnen: Namen und Minuten bleiben
  await planReiter(page, 'vorbereiten'); await page.fill('#tourname', 'Altstadt-Runde');
  await page.click('#bSpeichern');
  await page.click('#bNeu');
  await zuSeite(page, 'touren');
  pruef('Stadttour mit Symbol', (await page.textContent('#tourliste')).includes('🏛️'));
  await page.click('#tourliste li >> nth=0');
  await page.click('#tBearbeiten');   // die Liste öffnet die Tourseite, Bearbeiten das Planen
  await page.waitForSelector('#ergebnis:not([hidden])', { state: 'attached' });
  pruef('Tempo der Tour wiederhergestellt', (await page.inputValue('#tempowahl')) === '0.7');
  pruef('Gespeicherte Stopps mit Namen und Zeiten', (await page.$$('.wp-name')).length >= 4 && (await page.inputValue('#stopps select >> nth=1')) === '180');
  // Öffnungszeiten der Stopps (aus OSM, mit der Tour gespeichert): mit Startzeit die Ankunft und „geöffnet?“
  pruef('Stopps: ohne Startzeit der Hinweis im Zeitplan', (await page.textContent('#zeitplan')).includes('Mit Startzeit prüft die App'), await page.textContent('#zeitplan'));
  await planReiter(page, 'vorbereiten'); await page.fill('#startZeit', '10:00');
  await planReiter(page, 'vorbereiten'); await page.dispatchEvent('#startZeit', 'change');
  const stoppText = await page.textContent('#stopps');
  pruef('Stopps: Ankunft und geöffnet bei Ankunft', /an 1\d:\d\d Uhr/.test(stoppText) && stoppText.includes('durchgehend geöffnet'), stoppText);
  pruef('Stopps: Quelle, Alter mit Warnung, Webseite und Google Maps', stoppText.includes('laut OpenStreetMap, Stand 03/2022 ⚠️ über 2 Jahre alt') &&
    (await page.$$eval('#stopps a', l => l.map(a => a.href))).some(h => h === 'https://museum.example/') &&
    (await page.$$eval('#stopps a', l => l.map(a => a.href))).some(h => h.startsWith('https://www.google.com/maps/search/Stadtmuseum/@')), stoppText);
  pruef('Stopps: Hinweis zur Verlässlichkeit', stoppText.includes('nicht immer aktuell'));
  await planReiter(page, 'route');
  await (await page.$('#stopps')).screenshot({ path: path.join(OUT, '9c-stopps-oeffnung.png') });
  await planReiter(page, 'vorbereiten'); await page.fill('#startZeit', '');
  await planReiter(page, 'vorbereiten'); await page.dispatchEvent('#startZeit', 'change');
  // Führung: beim Losgehen die Kurzinfos der Stopps mit Wikipedia-Artikel laden (Stopps aus der Stadt-Liste bringen ihn mit)
  await zuSeite(page, 'unterwegs');
  await page.click('#uRouteEinst summary');
  await page.check('#fuehrung');
  await page.click('#bNavi');
  await page.waitForFunction(() => document.getElementById('meldung').textContent.includes('Führung:'), null, { timeout: 12000 }).catch(() => {});
  const fuehrungMeldung = await page.textContent('#meldung');
  pruef('Führung: Texte der Stopps geladen', /Führung: Texte für [1-9]\d* von [1-9]\d* Stopps geladen/.test(fuehrungMeldung), fuehrungMeldung);
  await page.click('#bNavi');
  await page.uncheck('#fuehrung');
  await page.click('[data-reiter=planen]');
  // Drucken: Druckdialog abfangen, die Rückkehr nach 500 ms aufhalten und die Seite als echtes PDF drucken
  await page.evaluate(() => {
    window.print = () => { window.__gedruckt = true; };
    const st = window.setTimeout;
    window.__st0 = st;
    window.setTimeout = (f, ms, ...a) => ms === 500 && window.__gedruckt ? 0 : st(f, ms, ...a);
  });
  await page.click('[data-reiter=planen]');
  // aus dem Dunkelmodus drucken: Papier bekommt trotzdem die helle Palette
  const themaWahl = async w => { await page.click('#bMenue'); while (!(await page.textContent('#bThema')).includes(w)) await page.click('#bThema'); await page.keyboard.press('Escape'); };
  await themaWahl('dunkel');
  await page.click('#bDrucken');
  await page.waitForFunction(() => window.__gedruckt, null, { timeout: 8000 });
  const druck = await page.evaluate(() => ({ hell: document.documentElement.dataset.thema === 'hell' && getComputedStyle(document.querySelector('#druckkopf')).color !== 'rgb(230, 235, 231)', klasse: document.body.classList.contains('druck'), kopf: document.querySelector('#druckkopf').textContent, profil: !!document.querySelector('#druckfuss img') }));
  const pdf = await page.pdf({ path: path.join(OUT, '10-druck.pdf'), format: 'A4', printBackground: true });
  pruef('Druckansicht mit Kopf, Stopps und Profil, hell auch aus dem Dunkelmodus', druck.hell && druck.klasse && druck.kopf.includes('Altstadt-Runde') && druck.kopf.includes('Stopps:') && druck.profil, druck);
  pruef('PDF hat genau eine Seite', (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length === 1);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  pruef('Nach dem Drucken wieder normal, Dunkelmodus zurück', await page.evaluate(() => !document.body.classList.contains('druck') && document.documentElement.dataset.thema === 'dunkel'));
  // wie im Handy-Browser: print kehrt sofort zurück, afterprint kommt nicht. Die Druckansicht bleibt (früher nach 500 ms
  // zurück, die Vorschau hätte die normale Seite gezeigt), bis man die Seite wieder antippt oder eine Taste drückt
  await page.evaluate(() => { window.setTimeout = window.__st0; window.__gedruckt = false; });
  await page.click('#bDrucken');
  await page.waitForFunction(() => window.__gedruckt, null, { timeout: 8000 });
  await page.waitForTimeout(1500);
  const druckBleibt = await page.evaluate(() => document.body.classList.contains('druck'));
  await page.keyboard.press('Shift');
  pruef('Drucken im Handy-Browser: Druckansicht bleibt ohne afterprint, Antippen holt die App zurück', druckBleibt &&
    await page.evaluate(() => !document.body.classList.contains('druck') && document.documentElement.dataset.thema === 'dunkel'), druckBleibt);
  await themaWahl('automatisch');
  await planReiter(page, 'route'); await page.click('.modus [data-modus=berg]');
  pruef('Zurück in Berg: topografisch, Wanderwege', await page.evaluate(() => document.querySelector('input[name=basis][value=topo]').checked && document.querySelector('#lageWander').checked && !document.querySelector('#lageSehens').checked));

  // Löschen mit Rückfrage
  await zuSeite(page, 'touren');
  const vorL = (await page.$$('#tourliste li')).length;
  await page.click('#tourliste li >> nth=0 >> button[title=Löschen]');
  await page.click('#tourliste li >> nth=0 >> button[title=Löschen]');
  pruef('Löschen nach zweitem Tipp', (await page.$$('#tourliste li')).length === vorL - 1);

  pruef('Keine Skriptfehler im ganzen Lauf', konsole.length === 0, konsole);

  // Touren aus dem früheren Namen „Murmel“ werden übernommen
  const alt = await browser.newContext();
  await dienste(alt);
  await alt.addInitScript(() => {
    if (!localStorage.getItem('gug.uebernommen')) localStorage.setItem('murmel.touren', JSON.stringify([{ id: 'talt', name: 'Alte Murmel-Tour', datum: '2026-11-01T10:00:00Z', profil: 'wandern', wps: null, spur: [[47.75, 11.37, 600], [47.76, 11.38, 650]], stuecke: null, art: 'spur', kurz: { laenge: 1300, auf: 50, ab: 0, zeit: 0.4 } }]));
  });
  const pa = await alt.newPage();
  await pa.goto(url);
  await zuSeite(pa, 'touren');
  pruef('Alte Touren übernommen', (await pa.textContent('#tourliste')).includes('Alte Murmel-Tour'));
  await alt.close();

  // Karte in einer Welt-Kopie (Thomas 17.11.: „datafile W345_N45.rd5 not found“, nur Luftlinien): gespeicherter Ausschnitt
  // und Entwurf mit Länge −348,6° statt 11,4°. Nach dem Start liegen Karte, Punkte und Anfragen wieder bei 11,x°
  const welt = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  await dienste(welt);
  await welt.addInitScript(() => {
    if (localStorage.getItem('gug.weltTest')) return;
    localStorage.setItem('gug.weltTest', '1');
    localStorage.setItem('gug.blick', JSON.stringify({ lat: 47.755, lon: -348.62, z: 14 }));
    localStorage.setItem('gug.entwurf', JSON.stringify({ wps: [{ lat: 47.7600, lon: -348.6170 }, { lat: 47.7530, lon: -348.6150 }], name: '', tourId: null, modus: 'berg', zeit: null }));
  });
  const pw = await welt.newPage();
  const vorWelt = brouterAdressen.length;
  await pw.goto(url);
  await pw.waitForFunction(() => { const e = JSON.parse(localStorage.getItem('gug.entwurf') || 'null'); return e && e.spur; }, null, { timeout: 10000 }).catch(() => {});
  const weltNeu = brouterAdressen.slice(vorWelt).map(u => new URL(u).searchParams.get('lonlats'));
  const weltEnt = await pw.evaluate(() => JSON.parse(localStorage.getItem('gug.entwurf')).wps.map(w => w.lon));
  pruef('Welt-Kopie: Entwurf zurück auf 11,x°, Router bekommt 11,x° (nicht −348°)', weltEnt.every(l => l > 11 && l < 12) && weltNeu.length > 0 && weltNeu.every(l => l.startsWith('11.')), [weltEnt, weltNeu]);
  // Karte über die Datumsgrenze geschoben: springt zurück, ein Klick setzt den Punkt mit Länge in −180 … 180
  await pw.evaluate(() => { localStorage.setItem('gug.blick', JSON.stringify({ lat: 47.755, lon: -348.62, z: 14 })); });
  await pw.reload();
  await pw.waitForTimeout(500);
  const kbWelt = await (await pw.$("#karte")).boundingBox();
  await pw.mouse.click(kbWelt.x + kbWelt.width * 0.5, kbWelt.y + kbWelt.height * 0.4);
  await pw.waitForTimeout(600);
  const weltKlick = await pw.evaluate(() => JSON.parse(localStorage.getItem('gug.entwurf')).wps.map(w => w.lon));
  const weltBlick = await pw.evaluate(() => JSON.parse(localStorage.getItem('gug.blick')).lon);
  pruef('Welt-Kopie: gespeicherter Ausschnitt korrigiert, neuer Punkt mit 11,x°', weltKlick.length === 3 && weltKlick.every(l => l > 11 && l < 12) && weltBlick > 11 && weltBlick < 12, [weltKlick, weltBlick]);
  await welt.close();

  // ---------- Ort-Link (z. B. aus Zenithora): Karte am Ort öffnen, Markierung mit Namen, als Start übernehmen ----------
  const olCtx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  await dienste(olCtx);
  const pol = await olCtx.newPage();
  const olFehler = [];
  pol.on('pageerror', e => olFehler.push(e.message));
  await pol.goto(url + '#ort-47.60000_11.34000~Kochelsee%20%2B%20Walchensee');
  await pol.waitForFunction(() => /Kochelsee \+ Walchensee/.test((document.querySelector('.leaflet-popup-content') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
  const olPop = await pol.evaluate(() => (document.querySelector('.leaflet-popup-content') || {}).textContent || '');
  pruef('Ort-Link: Markierung mit Namen und „Als Start“', olPop.includes('Kochelsee + Walchensee') && olPop.includes('Als Start'), olPop);
  pruef('Ort-Link: Adresse danach ohne #ort', !(await pol.evaluate(() => location.hash)));
  await pol.evaluate(() => [...document.querySelectorAll('.leaflet-popup-content .popup-knopf')].find(b => b.textContent === 'Als Start').click());
  await pol.waitForFunction(() => document.querySelectorAll('.wp').length === 1, null, { timeout: 5000 }).catch(() => {});
  pruef('Ort-Link: Ort als Start übernommen', (await pol.$$('.wp')).length === 1);
  await pol.evaluate(() => { location.hash = '#ort-47.70000_11.40000'; });
  await pol.waitForFunction(() => /47\.7000/.test((document.querySelector('.leaflet-popup-content') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
  const olPopOhne = await pol.evaluate(() => (document.querySelector('.leaflet-popup-content') || {}).textContent || '');
  pruef('Ort-Link ohne Namen bei geöffneter Seite: Koordinaten und „Als Ziel“', olPopOhne.includes('47.7000') && olPopOhne.includes('Als Ziel'), olPopOhne);
  pruef('Ort-Link: keine Fehler', olFehler.length === 0, olFehler);
  await olCtx.close();

  // ---------- Übergabe aus Zenithora: #reise-…, #ziele-… (Rückfrage, Liste, Tagebuch, nichts doppelt), Einfall „✦ An Zenithora“ ----------
  // neutrale Beispiele (öffentliches Repo); die Unterkunft ohne Koordinaten findet die nachgebildete Ortssuche („Testgipfel“)
  const ueReise = RR.b64urlKodieren({ v: 1, quelle: 'zenithora', id: 'reise-7', titel: 'Seen und Täler', von: '2027-08-14', bis: '2027-08-24',
    ziele: [{ name: 'Badesee (Idee)', lat: 47.60, lon: 11.34, notiz: 'früh hin', link: 'https://beispiel.example/see' }, { name: 'Talschluss', lat: 47.65, lon: 11.30 }],
    unterkunft: { name: 'Ferienwohnung am See', adresse: 'Musterweg 1, Beispielort' } });
  const ueZiele = RR.b64urlKodieren({ v: 1, quelle: 'zenithora', id: 'merkliste', liste: 'Zenithora – Merkliste', ziele: [{ name: 'Burgruine', lat: 47.70, lon: 11.45, notiz: 'Aussicht' }] });
  const ueCtx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  await dienste(ueCtx);
  await ueCtx.addInitScript(() => { window.__geoeffnet = []; window.gugOeffne = (u, art) => window.__geoeffnet.push([art, u]); });
  const pue = await ueCtx.newPage();
  const ueFehler = [];
  pue.on('pageerror', e => ueFehler.push(e.message));
  const ueDaten = () => pue.evaluate(() => ({ ziele: JSON.parse(localStorage.getItem('gug.ziele') || '{"listen":[],"ziele":[]}'), tb: JSON.parse(localStorage.getItem('gug.tagebuch') || '{"reisen":[]}') }));
  await pue.goto(url + '#reise-' + ueReise);
  await pue.waitForSelector('#rueckfrage:not([hidden])', { timeout: 8000 }).catch(() => {});
  const rf1 = await pue.evaluate(() => [document.getElementById('rfTitel').textContent, document.getElementById('rfText').textContent, document.getElementById('rfListe').textContent]);
  pruef('Reise aus Zenithora: Rückfrage mit Titel, Zeitraum und Zahl der Ziele', rf1[0] === 'Reise aus Zenithora übernehmen?' && rf1[1] === '„Seen und Täler“ · 14.08.2027 – 24.08.2027 · 2 Ziele' &&
    rf1[2].includes('neue Liste „Seen und Täler“') && rf1[2].includes('Ferienwohnung am See') && rf1[2].includes('Reise mit Zeitraum anlegen'), rf1);
  pruef('Reise aus Zenithora: Adresse gleich ohne Anker, vor der Antwort nichts gespeichert', !(await pue.evaluate(() => location.hash)) && (await ueDaten()).ziele.ziele.length === 0);
  await pue.screenshot({ path: path.join(OUT, '50-zenithora-rueckfrage.png') });
  await pue.click('#rfJa');
  await pue.waitForFunction(() => document.getElementById('meldung').textContent.startsWith('✦'), null, { timeout: 8000 }).catch(() => {});
  let ud = await ueDaten();
  const ueListe = ud.ziele.listen.find(l => l.quelle === 'zenithora:reise-7');
  pruef('Reise aus Zenithora: Liste mit drei Zielen (geplant), Unterkunft über die Ortssuche mit Stichwort', !!ueListe && ueListe.name === 'Seen und Täler' && ud.ziele.ziele.length === 3 &&
    ud.ziele.ziele.every(z => z.liste === ueListe.id && z.stand === 'geplant' && z.quelle === 'zenithora:reise-7') &&
    ud.ziele.ziele.some(z => z.name === 'Ferienwohnung am See' && z.stich.includes('Unterkunft') && z.lat === 47.6262 && z.notiz === 'Musterweg 1, Beispielort') &&
    ud.ziele.ziele.some(z => z.name === 'Badesee (Idee)' && z.notiz === 'früh hin' && z.link === 'https://beispiel.example/see'), ud.ziele);
  pruef('Reise aus Zenithora: Reise im Tagebuch mit Zeitraum', ud.tb.reisen.length === 1 && ud.tb.reisen[0].name === 'Seen und Täler' && ud.tb.reisen[0].von === '2027-08-14' &&
    ud.tb.reisen[0].bis === '2027-08-24' && ud.tb.reisen[0].quelle === 'zenithora:reise-7', ud.tb);
  pruef('Reise aus Zenithora: Meldung, Reiseziele-Liste gewählt, ⭐ auf der Karte', (await pue.textContent('#meldung')).includes('Neue Liste „Seen und Täler“ mit 3 Zielen') &&
    (await pue.textContent('#meldung')).includes('Reise im Tagebuch angelegt') && (await pue.inputValue('#zlListe')) === ueListe.id && (await pue.$$('.zl-mk')).length === 3, await pue.textContent('#meldung'));
  // derselbe Link noch einmal (Seite offen, hashchange): Rückfrage sagt „abgleichen“, danach nichts doppelt
  await pue.evaluate(t => { location.hash = '#reise-' + t; }, ueReise);
  await pue.waitForSelector('#rueckfrage:not([hidden])', { timeout: 5000 }).catch(() => {});
  const rf2 = await pue.textContent('#rfListe');
  pruef('Reise zum zweiten Mal: Rückfrage nennt Abgleich und die Reise im Tagebuch', rf2.includes('wird abgeglichen') && rf2.includes('steht schon drin'), rf2);
  await pue.click('#rfJa');
  await pue.waitForFunction(() => document.getElementById('meldung').textContent.includes('abgeglichen'), null, { timeout: 8000 }).catch(() => {});
  ud = await ueDaten();
  pruef('Reise zum zweiten Mal: keine zweite Liste, keine doppelten Ziele, keine zweite Reise', ud.ziele.listen.length === 1 && ud.ziele.ziele.length === 3 && ud.tb.reisen.length === 1 &&
    (await pue.textContent('#meldung')).includes('0 neu, 3 aktualisiert, 0 entfernt'), [ud.ziele.listen.length, ud.ziele.ziele.length, ud.tb.reisen.length, await pue.textContent('#meldung')]);
  // Merkliste: Abbrechen legt nichts an, danach übernehmen (Stand Idee)
  await pue.evaluate(t => { location.hash = '#ziele-' + t; }, ueZiele);
  await pue.waitForSelector('#rueckfrage:not([hidden])', { timeout: 5000 }).catch(() => {});
  pruef('Merkliste aus Zenithora: Rückfrage', (await pue.textContent('#rfTitel')) === 'Merkliste aus Zenithora übernehmen?' && (await pue.textContent('#rfText')) === '„Zenithora – Merkliste“ · 1 Ziel', await pue.textContent('#rfText'));
  await pue.click('#rfNein');
  pruef('Merkliste: Abbrechen legt nichts an', await pue.isHidden('#rueckfrage') && (await ueDaten()).ziele.listen.length === 1);
  await pue.evaluate(t => { location.hash = '#ziele-' + t; }, ueZiele);
  await pue.waitForSelector('#rueckfrage:not([hidden])', { timeout: 5000 }).catch(() => {});
  await pue.click('#rfJa');
  await pue.waitForFunction(() => document.getElementById('meldung').textContent.includes('Merkliste'), null, { timeout: 5000 }).catch(() => {});
  ud = await ueDaten();
  const ueMerk = ud.ziele.listen.find(l => l.quelle === 'zenithora:merkliste');
  pruef('Merkliste: eigene Liste, Ziel als Idee, kein Tagebuch', !!ueMerk && ueMerk.name === 'Zenithora – Merkliste' && ud.ziele.ziele.filter(z => z.liste === ueMerk.id).length === 1 &&
    ud.ziele.ziele.find(z => z.liste === ueMerk.id).stand === 'idee' && ud.tb.reisen.length === 1, ud.ziele);
  // ungültige Nutzlast: still übergangen (keine Rückfrage, keine Meldung, nichts angelegt), Anker weg
  await pue.evaluate(() => { document.getElementById('meldung').textContent = ''; });
  const ueVorher = JSON.stringify(await ueDaten());
  for (const kaputt of ['#reise-' + RR.b64urlKodieren({ v: 2, quelle: 'zenithora', id: 'x', titel: 'T' }), '#reise-!!', '#ziele-' + RR.b64urlKodieren({ v: 1, quelle: 'zenithora', id: 'a b' }), '#reise-e30']) {
    await pue.evaluate(h => { location.hash = h; }, kaputt);
    await pue.waitForTimeout(150);
  }
  pruef('Ungültige Nutzlast: still übergangen, Anker weg', await pue.isHidden('#rueckfrage') && !(await pue.textContent('#meldung')) && JSON.stringify(await ueDaten()) === ueVorher &&
    !(await pue.evaluate(() => location.hash)), await pue.textContent('#meldung'));
  // Einfall an Zenithora aus der Reiseziele-Liste (✦) und aus dem Fenster eines Ziels: im Browser die Web-Seite
  await pue.selectOption('#zlListe', ueListe.id);
  await pue.click('#zlZiele li:has-text("Badesee") button[aria-label="An Zenithora"]');
  let ueOffen = await pue.evaluate(() => window.__geoeffnet);
  const ueEinfall = ueOffen.length === 1 && ueOffen[0][0] === 'web' && ueOffen[0][1].startsWith('https://thomas-aurh.github.io/zenithora/#einfall-') ? RR.b64urlLesen(ueOffen[0][1].split('#einfall-')[1]) : null;
  pruef('Reiseziel ✦ An Zenithora: Web-Seite mit Name, Ort, Notiz und Link', JSON.stringify(ueEinfall) === JSON.stringify({ v: 1, quelle: 'gipfelundgasse', titel: 'Badesee (Idee)', lat: 47.6, lon: 11.34,
    notiz: 'früh hin', link: 'https://beispiel.example/see' }), [ueOffen, ueEinfall]);
  await pue.click('#zlZiele li:has-text("Talschluss") .was');
  await pue.waitForSelector('.leaflet-popup:has-text("Talschluss")', { timeout: 5000 });
  await pue.click('.leaflet-popup button:has-text("An Zenithora")');
  ueOffen = await pue.evaluate(() => window.__geoeffnet);
  pruef('Reiseziel-Fenster: ✦ An Zenithora', ueOffen.length === 2 && RR.b64urlLesen(ueOffen[1][1].split('#einfall-')[1]).titel === 'Talschluss', ueOffen);
  pruef('Übergabe: keine Skriptfehler', ueFehler.length === 0, ueFehler);
  await ueCtx.close();
  // Android-Browser (ohne App-Brücke): intent://-Link mit der Web-Seite als Ersatz; Rückfrage am Telefon als Bild
  const ueTel = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });
  await dienste(ueTel);
  await ueTel.addInitScript(() => { window.__geoeffnet = []; window.gugOeffne = (u, art) => window.__geoeffnet.push([art, u]); });
  const put = await ueTel.newPage();
  await put.goto(url + '#reise-' + ueReise);
  await put.waitForSelector('#rueckfrage:not([hidden])', { timeout: 8000 }).catch(() => {});
  await put.waitForTimeout(300);
  await put.screenshot({ path: path.join(OUT, '51-zenithora-rueckfrage-telefon.png') });
  const rfBox = await put.evaluate(() => { const r = document.querySelector('.rf-karte').getBoundingClientRect(); return [r.left, r.right, document.documentElement.scrollWidth]; });
  pruef('Telefon: Rückfrage passt in die Breite', rfBox[0] >= 8 && rfBox[1] <= 390 - 8 && rfBox[2] <= 390, rfBox);
  await put.click('#rfJa');
  await put.waitForFunction(() => document.getElementById('meldung').textContent.startsWith('✦'), null, { timeout: 8000 }).catch(() => {});
  await put.waitForTimeout(400);
  await put.screenshot({ path: path.join(OUT, '52-zenithora-uebernommen-telefon.png') });
  pruef('Telefon: nach dem Übernehmen die Karte mit den Zielen', (await put.evaluate(() => document.body.dataset.seite)) === 'karte' && (await put.$$('.zl-mk')).length === 3);
  await put.click('.zl-mk >> nth=0');
  await put.waitForSelector('.leaflet-popup button:has-text("An Zenithora")', { timeout: 5000 });
  await put.click('.leaflet-popup button:has-text("An Zenithora")');
  const telOffen = await put.evaluate(() => window.__geoeffnet);
  await put.click('.leaflet-popup-close-button');
  await zuSeite(put, 'ziele');
  await put.waitForTimeout(300);
  await (await put.$('#zlZiele')).screenshot({ path: path.join(OUT, '53-zenithora-liste-telefon.png') });
  pruef('Telefon: Reiseziele-Liste mit ✦ je Ziel', (await put.$$('#zlZiele li button[aria-label="An Zenithora"]')).length === 3);
  pruef('Android-Browser: intent-Link mit Paket und Web-Seite als Ersatz', telOffen.length === 1 && telOffen[0][0] === 'intent' && /^intent:\/\/einfall\/[A-Za-z0-9_-]+#Intent;scheme=zenithora;package=io\.github\.thomasaurh\.zenithora;S\.browser_fallback_url=https%3A%2F%2Fthomas-aurh\.github\.io%2Fzenithora%2F%23einfall-[A-Za-z0-9_-]+;end$/.test(telOffen[0][1]), telOffen);
  // Rückblick nach der Reise: Aufzeichnungen und Gipfel im Zeitraum der übernommenen Reise, dazu eine Reise ohne Zenithora-Herkunft
  await put.evaluate(() => {
    const t = (tag, std) => new Date(2027, 7, tag, std, 0).getTime();
    const aufz = (id, name, t0, min, meter, auf) => { const spur = [];
      for (let i = 0; i <= min * 2; i++) spur.push([47.6 + i * 1e-4, 11.3, 700, t0 + i * 30000]);
      return { id, name, datum: new Date(t0).toISOString(), profil: 'wandern', art: 'aufzeichnung', wps: null, stuecke: null, spur, kurz: { laenge: meter, auf, ab: auf, zeit: 9 } }; };
    const touren = JSON.parse(localStorage.getItem('gug.touren') || '[]').concat([aufz('rb1', 'Seerunde', t(15, 9), 120, 8240, 421), aufz('rb2', 'Talwanderung', t(17, 10), 90, 12345, 600),
      aufz('rb3', 'Vorher', t(10, 10), 60, 5000, 100)]);
    localStorage.setItem('gug.touren', JSON.stringify(touren));
    localStorage.setItem('gug.gipfelbuch', JSON.stringify({ gipfel: { n77: { name: 'Testspitze', ele: 1800, lat: 47.61, lon: 11.3, besuche: [{ datum: new Date(t(17, 12)).toISOString(), tour: 'rb2', name: 'Talwanderung' }] } }, geprueft: ['rb1', 'rb2', 'rb3'] }));
    const tb = JSON.parse(localStorage.getItem('gug.tagebuch'));
    tb.reisen.push({ id: 'reigen', name: 'Eigene Reise', von: '2027-08-14', bis: '2027-08-24' });
    tb.eintraege.push({ id: 'e1', reise: tb.reisen[0].id, zeit: t(15, 20), text: 'Am See', fotos: [] }, { id: 'e2', reise: tb.reisen[0].id, zeit: t(17, 20), text: 'Im Tal', fotos: [] });
    localStorage.setItem('gug.tagebuch', JSON.stringify(tb));
  });
  await zuSeite(put, 'tagebuch');
  await put.click('#tbReisen li:has-text("Eigene Reise") .was');
  pruef('Rückblick: Reise ohne Zenithora-Herkunft hat keinen Knopf', await put.isVisible('#tbTitel') && (await put.textContent('#tbTitel')) === 'Eigene Reise' && await put.isHidden('#tbZtMelden'));
  await put.click('#tbZurueck');
  await put.click('#tbReisen li:has-text("Seen und Täler") .was');
  await put.waitForSelector('#tbZtMelden:not([hidden])', { timeout: 5000 }).catch(() => {});
  await put.waitForTimeout(300);
  await put.screenshot({ path: path.join(OUT, '54-zenithora-rueckblick-telefon.png') });
  pruef('Rückblick: Knopf „↩ An Zenithora melden“ an der Reise aus Zenithora', await put.isVisible('#tbZtMelden') && (await put.textContent('#tbZtMelden')) === '↩ An Zenithora melden');
  await put.click('#tbZtMelden');
  const rbOffen = (await put.evaluate(() => window.__geoeffnet)).slice(1);
  const rbTeil = rbOffen.length === 1 && rbOffen[0][0] === 'intent' ? /^intent:\/\/rueckblick\/([A-Za-z0-9_-]+)#Intent;scheme=zenithora;package=io\.github\.thomasaurh\.zenithora;S\.browser_fallback_url=([^;]+);end$/.exec(rbOffen[0][1]) : null;
  const rbN = rbTeil ? RR.b64urlLesen(rbTeil[1]) : null;
  pruef('Rückblick: intent-Link mit Host rueckblick und Web-Seite als Ersatz', !!rbTeil && decodeURIComponent(rbTeil[2]) === 'https://thomas-aurh.github.io/zenithora/#rueckblick-' + rbTeil[1], rbOffen);
  pruef('Rückblick: Nutzlast mit Reise-Kennung, Touren, Summen, Gipfeln, Einträgen und Tagen', !!rbN && rbN.v === 1 && rbN.quelle === 'gipfelundgasse' && rbN.reise === 'reise-7' &&
    rbN.titel === 'Seen und Täler' && rbN.von === '2027-08-14' && rbN.bis === '2027-08-24' && rbN.touren === 2 && rbN.km === 20.6 && rbN.hm === 1021 && rbN.stunden === 3.5 &&
    rbN.gipfel.join() === 'Testspitze' && rbN.fotos === 0 && rbN.eintraege === 2 &&
    JSON.stringify(rbN.tage) === JSON.stringify([{ tag: '2027-08-15', tour: 'Seerunde', km: 8.2, hm: 421 }, { tag: '2027-08-17', tour: 'Talwanderung', km: 12.3, hm: 600 }]), rbN);
  await ueTel.close();

  // ---------- Android-App: Oberfläche mit nachgebildetem Navi-Plugin ----------
  const bruecke = require('./bruecke');
  const UA_ANDROID = v => 'Mozilla/5.0 (Linux; Android ' + v + '; Pixel) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36';
  const appCtx = await browser.newContext({ viewport: { width: 412, height: 900 }, isMobile: true, hasTouch: true, userAgent: UA_ANDROID(14) });
  await dienste(appCtx);
  await appCtx.addInitScript(bruecke.mit(() => {
    const aufrufe = [];
    let hoerer = null;
    window.__navi = { aufrufe, melden: st => hoerer && hoerer(st) };
    window.__bruecke({
      Karten: { liste: async () => ({ installiert: [] }), status: async () => ({ laufend: [] }), addListener: () => {} },
      Navi: {
        // stumm wie stand() im Plugin: bleibt bis „laut“
        starten: async o => { aufrufe.push(['starten', o]); if (o.aufzeichnen) window.__navi.spurDa = true; return { laeuft: o.folgen || o.aufzeichnen, folgen: !!o.folgen, aufzeichnen: !!o.aufzeichnen, stumm: window.__navi.stumm || undefined }; },
        status: async () => ({ laeuft: false, folgen: false, aufzeichnen: false }),
        aufzeichnungHolen: async o => {
          aufrufe.push(['aufzeichnungHolen', o]);
          // wie der Dienst: eine Spur gibt es erst nach einer Aufzeichnung, „leeren“ nimmt sie weg
          const da = window.__navi.spurDa;
          if (o && o.leeren) window.__navi.spurDa = false;
          if (!da && !(o && o.ab != null)) return { spur: [] };
          const spur = [[47.75, 11.37, 600, Date.now() - 600000], [47.751, 11.371, 610, Date.now() - 300000], [47.752, 11.372, null, Date.now()]];
          // mit „ab“: nur die Punkte ab dieser Nummer, dazu die Anzahl (wie NaviPlugin)
          return o && o.ab != null ? { start: Date.now() - 600000, anzahl: spur.length, spur: spur.slice(o.ab) } : { start: Date.now() - 600000, spur };
        },
        teilen: async o => { aufrufe.push(['teilen', { name: o.name, laenge: (o.text || '').length, gpx: (o.text || '').startsWith('<?xml'), daten: o.daten ? o.daten.length : 0, mime: o.mime, entwurf: !!o.entwurf }]); },
        dateiStueck: async o => { aufrufe.push(['dateiStueck', { name: o.name, laenge: o.daten.length, erstes: !!o.erstes, pk: o.daten.startsWith('UEsDB') }]); },
        drucken: async o => { aufrufe.push(['drucken', { name: o.name, druck: document.body.classList.contains('druck') }]); },
        textTeilen: async o => { aufrufe.push(['textTeilen', { text: o.text }]); },
        erinnern: async o => { aufrufe.push(['erinnern', { zeit: o.zeit, titel: o.titel, text: o.text }]); return { mitteilungen: true }; },
        erinnernAus: async () => { aufrufe.push(['erinnernAus', {}]); },
        lampe: async o => { aufrufe.push(['lampe', { an: o.an }]); },
        fotoInGalerie: async o => { aufrufe.push(['fotoInGalerie', { laenge: o.daten.length, name: o.name, mime: o.mime }]); },
        vorlesen: async o => { aufrufe.push(['vorlesen', { text: o.text }]); },
        vorlesenStopp: async () => { aufrufe.push(['vorlesenStopp', {}]); },
        pause: async o => { aufrufe.push(['pause', o]); return { laeuft: true, aufzeichnen: true, aufz: { meter: 1200, start: Date.now() - 600000, punkte: 30, auf: 5, pause: !!o.an, hand: !!o.an } }; },
        laut: async () => { aufrufe.push(['laut', {}]); window.__navi.stumm = false; return { laeuft: true, aufzeichnen: true }; },
        route: async () => {
          aufrufe.push(['route', {}]);
          if (window.__routeLangsam) await new Promise(r => setTimeout(r, 400));
          return { pts: [[47.76, 11.385], [47.765, 11.39], [47.77, 11.4]], laenge: 1830, umgeplant: window.__routeFassung || 1 };
        },
        addListener: (n, f) => { if (n === 'position') hoerer = f; if (n === 'geteilt') window.__navi.geteilt = f; }
      }
    });
  }));
  const pa2 = await appCtx.newPage();
  const appFehler = [];
  pa2.on('pageerror', e => appFehler.push(e.message));
  await pa2.goto(url + '#tour-wandern-47.75350_11.37470~47.77000_11.40000');
  await pa2.waitForSelector('#ergebnis:not([hidden])', { state: 'attached' });
  pruef('App: Hinweis für gesperrten Bildschirm', (await pa2.textContent('#unterwegsHinweis')).includes('gesperrtem Bildschirm'));
  // Bescheid geben in der App: Teilen-Menü und eine Mitteilung von Android zur geplanten Rückkehr; Ankunft löscht sie
  await zuSeite(pa2, 'unterwegs');
  await pa2.click('#bBescheid');
  await pa2.waitForTimeout(200);
  const erin = (await pa2.evaluate(() => window.__navi.aufrufe)).filter(x => x[0] === 'erinnern');
  pruef('App: Bescheid stellt eine Erinnerung als Mitteilung zur Rückkehr', erin.length === 1 && erin[0][1].zeit > Date.now() && erin[0][1].titel === 'Bist du gut angekommen?' &&
    (await pa2.evaluate(() => window.__navi.aufrufe)).some(x => x[0] === 'textTeilen' && x[1].text.startsWith('Ich bin unterwegs')), erin);
  await pa2.click('#bAnkunft');
  await pa2.waitForTimeout(200);
  pruef('App: Ankunft melden löscht die Erinnerung', (await pa2.evaluate(() => window.__navi.aufrufe)).some(x => x[0] === 'erinnernAus'));
  // Notsignal in der App: Taschenlampe an und wieder aus
  await zuSeite(pa2, 'notfall');
  await pa2.click('#bNotsignal'); await pa2.waitForTimeout(300); await pa2.click('#bNotsignal'); await pa2.waitForTimeout(100);
  const lampe = (await pa2.evaluate(() => window.__navi.aufrufe)).filter(x => x[0] === 'lampe').map(x => x[1].an);
  pruef('App: Notsignal mit der Taschenlampe', lampe[0] === true && lampe[lampe.length - 1] === false && await pa2.isHidden('#notsignalBlitz'), lampe);
  await zuSeite(pa2, 'unterwegs');
  await pa2.click('#bNavi');
  await pa2.waitForTimeout(200);
  const a1 = await pa2.evaluate(() => window.__navi.aufrufe);
  const st1 = a1.find(x => x[0] === 'starten');
  pruef('App: Route folgen schickt Route an den Dienst', st1 && st1[1].folgen === true && st1[1].pts.length > 10 && Array.isArray(st1[1].pts[0]) && st1[1].ansagen === true, st1 && Object.keys(st1[1]));
  pruef('App: Punkt-Alarm mit 300 m an den Dienst', st1 && st1[1].alarm === 300, st1 && st1[1].alarm);
  pruef('App: Knopf zeigt „Folgen beenden“', (await pa2.textContent('#bNavi')).includes('beenden'));
  pruef('App: Route mit Abschnitts-Merker (4 Werte je Punkt)', st1[1].pts[0].length === 4 && st1[1].pts[0][3] === 0);
  pruef('App: „Link teilen“ ausgeblendet', await pa2.isHidden('#bTeilen'));
  pruef('App: Dunkelgrenze und Umkehrzeit an den Dienst', typeof st1[1].dunkelAb === 'number' && typeof st1[1].umkehrZeit === 'number' && typeof st1[1].umkehrD === 'number' &&
    (st1[1].dunkelAb === 0 || st1[1].untergang - st1[1].dunkelAb === 30 * 60000), [st1[1].dunkelAb, st1[1].untergang, st1[1].umkehrD]);
  // Akku aus dem Dienst: reicht 30 min, bis zum Ziel 54 min ⇒ Warnung in der Anzeige (angesagt hat der Dienst)
  await pa2.evaluate(() => window.__navi.melden({ laeuft: true, folgen: true, aufzeichnen: false, lat: 47.76, lon: 11.385, gen: 6, t: Date.now(), rest: { meter: 2345, auf: 120, stunden: 0.9 }, abw: 10, abseits: false, akku: { prozent: 18, stunden: 0.5 } }));
  pruef('App: Akku mit Schätzung und Restzeit', /🔋 18 % · reicht bei diesem Verbrauch etwa 30 min · bis zum Ziel 55 min/.test(await pa2.textContent('#uAkku')), await pa2.textContent('#uAkku'));
  pruef('App: Akku reicht nicht ⇒ Warnung', !(await pa2.isHidden('#uSicher')) && (await pa2.textContent('#uSicher')).includes('Der Akku reicht'), await pa2.textContent('#uSicher'));
  await pa2.evaluate(() => window.__navi.melden({ laeuft: true, folgen: true, aufzeichnen: false, lat: 47.76, lon: 11.385, gen: 6, t: Date.now(), rest: { meter: 2345, auf: 120, stunden: 0.9 }, abw: 10, abseits: false, akku: { prozent: 80, stunden: null, laedt: true } }));
  pruef('App: Akku lädt ⇒ keine Warnung', (await pa2.textContent('#uAkku')).includes('lädt') && !(await pa2.textContent('#uSicher')).includes('Akku'), [await pa2.textContent('#uAkku'), await pa2.textContent('#uSicher')]);
  await pa2.evaluate(() => window.__navi.melden({ laeuft: true, folgen: true, aufzeichnen: false, lat: 47.76, lon: 11.385, gen: 6, t: Date.now(), rest: { meter: 2345, auf: 120, stunden: 0.9 }, abw: 72, abseits: true }));
  pruef('App: ohne Gewitter keine Warnung', await pa2.isHidden('#uWetter'));
  await pa2.evaluate(() => window.__navi.melden({ laeuft: true, folgen: true, aufzeichnen: false, lat: 47.76, lon: 11.385, gen: 6, t: Date.now(), gewitter: 'Gewitter möglich gegen 15 Uhr', rest: { meter: 2345, auf: 120, stunden: 0.9 }, abw: 72, abseits: true }));
  pruef('App: Gewitterwarnung des Dienstes sichtbar', (await pa2.textContent('#uWetter')).includes('Gewitter möglich gegen 15 Uhr') && await pa2.isVisible('#uWetter'));
  await zuSeite(pa2, 'planen');
  pruef('App: Balken zeigt die laufende Navigation mit Rest', await pa2.isVisible('#laeuftBalken') && (await pa2.textContent('#laeuftBalken')).includes('noch 2,3 km'), await pa2.textContent('#laeuftBalken'));
  await zuSeite(pa2, 'unterwegs');
  pruef('App: Meldung des Dienstes angezeigt', (await pa2.textContent('#uRest')) === '2,3 km' && (await pa2.textContent('#uAuf')) === '120 m' && !(await pa2.isHidden('#abseits')));
  // Pfeil am Standortpunkt: ohne Kompass die Bewegungsrichtung des Dienstes, mit Kompass dessen Richtung (hat Vorrang)
  const pfeil = () => pa2.evaluate(() => { const p = document.querySelector('.ich .ich-pfeil'); return p ? (p.hidden ? 'aus' : p.style.transform) : 'fehlt'; });
  pruef('App: Standortpunkt ohne Richtung ohne Pfeil', (await pfeil()) === 'aus', await pfeil());
  await pa2.evaluate(() => window.__navi.melden({ laeuft: true, folgen: true, aufzeichnen: false, lat: 47.7601, lon: 11.385, gen: 6, t: Date.now(), richtung: 45, rest: { meter: 2300, auf: 120, stunden: 0.9 }, abw: 72, abseits: true }));
  await pa2.waitForTimeout(100);
  pruef('App: Pfeil in Gehrichtung (GPS)', (await pfeil()) === 'rotate(45deg)', await pfeil());
  await pa2.evaluate(() => window.__navi.melden({ laeuft: true, folgen: true, aufzeichnen: false, lat: 47.7601, lon: 11.385, gen: 6, t: Date.now(), rest: { meter: 2300, auf: 120, stunden: 0.9 }, abw: 72, abseits: true }));
  await pa2.waitForTimeout(100);
  pruef('App: im Stehen ohne Kompass kein alter Pfeil', (await pfeil()) === 'aus', await pfeil());
  await pa2.evaluate(() => window.__navi.melden({ laeuft: true, folgen: true, aufzeichnen: false, lat: 47.7601, lon: 11.385, gen: 6, t: Date.now(), richtung: 45, rest: { meter: 2300, auf: 120, stunden: 0.9 }, abw: 72, abseits: true }));
  await pa2.waitForTimeout(100);
  await pa2.evaluate(() => {
    const art = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.dispatchEvent(new DeviceOrientationEvent(art, { alpha: 270, beta: 0, gamma: 0, absolute: true }));
  });
  await pa2.waitForTimeout(100);
  { await pa2.click('[data-reiter=karte]'); await pa2.waitForTimeout(400); const b = await (await pa2.$('.ich')).boundingBox(); await pa2.screenshot({ path: path.join(OUT, '9-pfeil.png'), clip: { x: b.x - 40, y: b.y - 40, width: b.width + 80, height: b.height + 80 } }); await zuSeite(pa2, 'unterwegs'); }
  pruef('App: Pfeil zeigt die Kompassrichtung (Osten)', (await pfeil()) === 'rotate(90deg)', await pfeil());
  await pa2.evaluate(() => window.__navi.melden({ laeuft: true, folgen: true, aufzeichnen: false, lat: 47.7602, lon: 11.385, gen: 6, t: Date.now(), richtung: 180, rest: { meter: 2300, auf: 120, stunden: 0.9 }, abw: 72, abseits: true }));
  await pa2.waitForTimeout(100);
  pruef('App: Kompass hat Vorrang vor der GPS-Richtung', (await pfeil()) === 'rotate(90deg)', await pfeil());
  // über Norden hinweg auf dem kurzen Weg: 357° dann 2° ergibt −3° und 2°, nicht 357° und 2° (sonst dreht er fast ganz herum)
  const kompass = alpha => pa2.evaluate(a => {
    const art = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.dispatchEvent(new DeviceOrientationEvent(art, { alpha: a, beta: 0, gamma: 0, absolute: true }));
  }, alpha);
  await kompass(3); await pa2.waitForTimeout(80); const w1 = await pfeil();
  await kompass(358); await pa2.waitForTimeout(80); const w2 = await pfeil();
  pruef('App: Pfeil dreht über Norden auf dem kurzen Weg', w1 === 'rotate(-3deg)' && w2 === 'rotate(2deg)', [w1, w2]);
  // Umplanen: Ziele und Profil gehen an den Dienst; meldet er eine neue Route, zeigt die App sie blau
  pruef('App: Ziele und Profil fürs Umplanen', st1[1].profil === 'hiking-mountain' && st1[1].ziele.length === 1 && st1[1].ziele[0].length === 5 &&
    Math.abs(st1[1].ziele[0][0] - 47.77) < 1e-6 && st1[1].ziele[0][2] > 1000, st1[1].ziele);
  const blau = () => pa2.evaluate(() => document.querySelectorAll('.leaflet-overlay-pane path.umplan').length);
  await pa2.evaluate(() => window.__navi.melden({ laeuft: true, folgen: true, aufzeichnen: false, lat: 47.76, lon: 11.385, gen: 6, t: Date.now(), rest: { meter: 1830, auf: 80, stunden: 0.6 }, abw: 3, abseits: false, umgeplant: 1 }));
  await pa2.waitForTimeout(200);
  pruef('App: neu geplante Strecke blau auf der Karte, Meldung', (await blau()) === 1 && (await pa2.textContent('#meldung')).includes('1,8 km'), await pa2.textContent('#meldung'));
  await pa2.evaluate(() => window.__navi.melden({ laeuft: true, folgen: true, aufzeichnen: false, lat: 47.76, lon: 11.385, gen: 6, t: Date.now(), rest: { meter: 1800, auf: 80, stunden: 0.6 }, abw: 3, abseits: false, umgeplant: 1 }));
  await pa2.waitForTimeout(100);
  pruef('App: gleiche Meldung holt die Strecke nicht noch einmal', (await pa2.evaluate(() => window.__navi.aufrufe.filter(x => x[0] === 'route').length)) === 1);
  // anderes Tempo: nur Einstellungen an den Dienst, die umgeplante Strecke bleibt
  await pa2.evaluate(() => { const t = document.querySelector('#tempowahl'); t.value = '0.7'; t.dispatchEvent(new Event('change')); });
  await pa2.waitForTimeout(300);
  const nachTempo = (await pa2.evaluate(() => window.__navi.aufrufe.filter(x => x[0] === 'starten'))).pop();
  pruef('App: Tempo ändern schickt keine Route (Umplanung bleibt)', nachTempo[1].tempo === 0.7 && !nachTempo[1].pts && (await blau()) === 1, Object.keys(nachTempo[1]));
  await pa2.click('#bNavi');
  await pa2.waitForTimeout(200);
  pruef('App: Folgen beendet, neu geplante Strecke weg', (await blau()) === 0);
  // verspätete Antwort nach dem Beenden zeichnet nichts mehr
  await pa2.click('#bNavi');
  await pa2.waitForTimeout(200);
  await pa2.evaluate(() => { window.__routeLangsam = true; window.__routeFassung = 2; window.__navi.melden({ laeuft: true, folgen: true, aufzeichnen: false, lat: 47.76, lon: 11.385, gen: 6, t: Date.now(), rest: { meter: 1800, auf: 80, stunden: 0.6 }, abw: 3, abseits: false, umgeplant: 2 }); });
  await pa2.click('#bNavi');
  await pa2.waitForTimeout(600);
  pruef('App: verspätete Antwort nach dem Beenden wird verworfen', (await blau()) === 0);
  await pa2.evaluate(() => { window.__routeLangsam = false; window.__routeFassung = 1; });
  await pa2.click('#bNavi');
  await pa2.waitForTimeout(200);
  // Aufzeichnung über „Beenden“ in der Mitteilung gestoppt: wird gleich gespeichert, Dauer bis zum Ende
  await pa2.click('#bAufz');
  const t0 = Date.now();
  await pa2.evaluate(t => window.__navi.melden({ laeuft: true, folgen: false, aufzeichnen: true, aufz: { meter: 800, start: t - 1800000, punkte: 40, auf: 30 } }), t0);
  await pa2.evaluate(t => window.__navi.melden({ laeuft: false, folgen: false, aufzeichnen: false, aufz: { meter: 820, start: t - 1800000, ende: t - 600000, punkte: 41, auf: 30 } }), t0);
  await pa2.waitForFunction(() => !document.getElementById('aGespeichert').hidden, null, { timeout: 5000 }).catch(() => {});
  pruef('App: nach „Beenden“ in der Mitteilung gleich gespeichert', (await pa2.textContent('#aGespeichert')).includes('Gespeichert: Wanderung') &&
    (await pa2.evaluate(() => window.__navi.aufrufe.some(x => x[0] === 'aufzeichnungHolen' && x[1].leeren === true))), await pa2.textContent('#aGespeichert'));
  // Verwerfen: zweimal tippen nimmt die Tour wieder heraus
  const vorVerwerfen = await pa2.evaluate(() => JSON.parse(localStorage.getItem('gug.touren') || '[]').filter(t => t.art === 'aufzeichnung').length);
  await pa2.click('#aVerwerfen'); await pa2.click('#aVerwerfen');
  pruef('App: Verwerfen nach zweitem Tippen', (await pa2.evaluate(() => JSON.parse(localStorage.getItem('gug.touren') || '[]').filter(t => t.art === 'aufzeichnung').length)) === vorVerwerfen - 1 &&
    (await pa2.textContent('#aGespeichert')).startsWith('Verworfen'), vorVerwerfen);
  // Spur der Aufzeichnung auf der Karte: erst ab Punkt 0, dann nur die neuen (hier keine mehr), Linie mit allen Punkten
  await pa2.waitForTimeout(150);
  const spurAbrufe = (await pa2.evaluate(() => window.__navi.aufrufe.filter(x => x[0] === 'aufzeichnungHolen' && x[1].ab != null).map(x => x[1].ab)));
  const appSpurLinie = await pa2.evaluate(() => document.querySelectorAll('path.aufz-spur').length);   // Leaflet schneidet außerhalb des Ausschnitts ab: nur die Linie zählen
  pruef('App: Spur der Aufzeichnung als Linie auf der Karte, neue Punkte ab dem letzten', appSpurLinie === 1 && spurAbrufe[0] === 0 && spurAbrufe.slice(1).every(n => n === 3), [appSpurLinie, spurAbrufe]);
  pruef('App: Dauer bis zum Ende der Aufzeichnung', (await pa2.textContent('#aDauer')) === '20 min', await pa2.textContent('#aDauer'));
  pruef('App: Ø Tempo der Aufzeichnung (20 min auf 820 m)', (await pa2.textContent('#aTempo')) === '24:23 min/km', await pa2.textContent('#aTempo'));
  // Auto-Pause: Tempo aus der Bewegungszeit, Pause sichtbar
  await pa2.evaluate(t => window.__navi.melden({ laeuft: true, folgen: false, aufzeichnen: true, aufz: { meter: 2000, start: t - 1200000, bewegung: 600000, pause: true, punkte: 50, auf: 10 } }), t0);
  pruef('App: Ø Tempo aus der Bewegungszeit (10 min auf 2 km), Pause angezeigt', (await pa2.textContent('#aTempo')) === '5:00 min/km' &&
    (await pa2.textContent('#aBewegung')).includes('Bewegung 10 min') && (await pa2.textContent('#aBewegung')).includes('Pause'), [await pa2.textContent('#aTempo'), await pa2.textContent('#aBewegung')]);
  await pa2.evaluate(t => window.__navi.melden({ laeuft: false, folgen: false, aufzeichnen: false, aufz: { meter: 820, start: t - 1800000, ende: t - 600000, punkte: 41, auf: 30 } }), t0);
  pruef('App: Gehen schickt Faktor und keine Lauf-Kennung', st1[1].lauf === false && st1[1].tempo === 1 && typeof st1[1].kmAnsage === 'boolean', [st1[1].lauf, st1[1].tempo, st1[1].kmAnsage]);
  // Kilometer-Ansage umschalten geht gleich an den Dienst
  const vorKm = (await pa2.evaluate(() => window.__navi.aufrufe.filter(x => x[0] === 'starten').length));
  await pa2.click('#bAufz');
  await pa2.waitForTimeout(150);
  await pa2.evaluate(() => { const k = document.querySelector('#kmAnsage'); k.checked = !k.checked; k.dispatchEvent(new Event('change')); });
  await pa2.waitForTimeout(150);
  const kmAufrufe = (await pa2.evaluate(() => window.__navi.aufrufe.filter(x => x[0] === 'starten')));
  pruef('App: Kilometer-Ansage umgeschaltet an den Dienst', kmAufrufe.length >= vorKm + 2 && kmAufrufe[kmAufrufe.length - 1][1].kmAnsage === (await pa2.isChecked('#kmAnsage')));
  // Hinweise an die Uhr: nur in der App sichtbar, geht an den Dienst und bleibt gespeichert
  pruef('App: Schalter „Hinweise an die Uhr“ sichtbar', !(await pa2.evaluate(() => document.querySelector('#uhrFeld').hidden)));
  pruef('App: Uhr-Hinweise anfangs aus', kmAufrufe[kmAufrufe.length - 1][1].uhr === false, kmAufrufe[kmAufrufe.length - 1][1].uhr);
  await pa2.evaluate(() => { const k = document.querySelector('#uhrHinweise'); k.checked = true; k.dispatchEvent(new Event('change')); });
  await pa2.waitForTimeout(150);
  const uhrAufruf = (await pa2.evaluate(() => window.__navi.aufrufe.filter(x => x[0] === 'starten'))).pop()[1];
  pruef('App: Uhr-Hinweise eingeschaltet an den Dienst und gespeichert', uhrAufruf.uhr === true && (await pa2.evaluate(() => localStorage.getItem('gug.uhrHinweise'))) === 'true',
    [uhrAufruf.uhr, await pa2.evaluate(() => localStorage.getItem('gug.uhrHinweise'))]);
  await pa2.evaluate(() => { const k = document.querySelector('#uhrHinweise'); k.checked = false; k.dispatchEvent(new Event('change')); });
  await pa2.waitForTimeout(100);
  // während der Aufzeichnung (ohne Routenführung) auf Laufen: Lauf-Kennung, Tempo und Ansage gehen an den Dienst
  await pa2.evaluate(() => { localStorage.removeItem('gug.kmAnsageGewaehlt'); const k = document.querySelector('#kmAnsage'); k.checked = false;
    const p = document.querySelector('#profilwahl'); p.value = 'laufen'; p.dispatchEvent(new Event('change')); });
  await pa2.waitForTimeout(200);
  const nachLauf = (await pa2.evaluate(() => window.__navi.aufrufe.filter(x => x[0] === 'starten'))).pop()[1];
  pruef('App: Laufen während der Aufzeichnung an den Dienst', nachLauf.lauf === true && nachLauf.kmAnsage === true && nachLauf.tempo === 6, [nachLauf.lauf, nachLauf.kmAnsage, nachLauf.tempo]);
  // Aktivität Rad während der Aufzeichnung: Rad-Kennung an den Dienst, Ø und jetzt in km/h, Kilometer-Liste mit km/h
  await pa2.click('#aktWahl [data-akt=rad]');
  await pa2.waitForTimeout(150);
  const nachRad = (await pa2.evaluate(() => window.__navi.aufrufe.filter(x => x[0] === 'starten'))).pop()[1];
  await pa2.evaluate(t => window.__navi.melden({ laeuft: true, folgen: false, aufzeichnen: true, v: 5, ele: 812.4, lat: 47.76, lon: 11.39, gen: 5,
    aufz: { meter: 3000, start: t - 900000, bewegung: 600000, punkte: 60, auf: 10, kmZeiten: [200000, 180000, 220000] } }), Date.now());
  pruef('App: Rad an den Dienst, km/h, Höhe, Kilometer-Liste', nachRad.rad === true && nachRad.lauf === false && (await pa2.textContent('#aTempo')) === '18,0 km/h' &&
    (await pa2.textContent('#aJetzt')) === '18,0 km/h' && (await pa2.textContent('#aHoehe')) === '812 m' && (await pa2.textContent('#aKmTitel')).includes('Kilometer (3) · schnellster: km 2 in 3:00') &&
    (await pa2.$$('#aKmListe li')).length === 3, [nachRad.rad, await pa2.textContent('#aTempo'), await pa2.textContent('#aJetzt'), await pa2.textContent('#aKmTitel')]);
  // ⏸ von Hand: an den Dienst, Knopf wird „▶ Weiter“
  await pa2.click('#bAufzPause');
  await pa2.waitForTimeout(150);
  pruef('App: Pause von Hand an den Dienst', (await pa2.evaluate(() => window.__navi.aufrufe.filter(x => x[0] === 'pause').pop()))[1].an === true &&
    (await pa2.textContent('#bAufzPause')) === '▶ Weiter', await pa2.textContent('#bAufzPause'));
  await pa2.click('#aktWahl [data-akt=laufen]');
  await pa2.waitForTimeout(150);
  // Streckenziel während der Aufzeichnung: gleich an den Dienst, Rest in der Anzeige
  await pa2.click('#aEinst summary');
  await pa2.fill('#streckenziel', '8');
  await pa2.dispatchEvent('#streckenziel', 'change');
  await pa2.waitForTimeout(150);
  const mitZiel = (await pa2.evaluate(() => window.__navi.aufrufe.filter(x => x[0] === 'starten'))).pop()[1];
  await pa2.evaluate(t => window.__navi.melden({ laeuft: true, folgen: false, aufzeichnen: true, aufz: { meter: 5500, start: t - 1800000, bewegung: 1800000, punkte: 60, auf: 10 } }), Date.now());
  pruef('App: Streckenziel an den Dienst, Rest angezeigt', mitZiel.streckenziel === 8 && (await pa2.textContent('#aBewegung')).includes('noch 2,5 km bis 8'), [mitZiel.streckenziel, await pa2.textContent('#aBewegung')]);
  // Kopfhörer getrennt: Dienst meldet stumm, Hinweis mit Knopf; der Knopf schaltet über das Plugin wieder ein
  await pa2.evaluate(t => (window.__navi.stumm = true) && window.__navi.melden({ laeuft: true, folgen: false, aufzeichnen: true, stumm: true, aufz: { meter: 5500, start: t - 1800000, punkte: 60, auf: 10 } }), Date.now());
  const stummSichtbar = await pa2.isVisible('#uStumm');
  await pa2.click('#bLaut');
  await pa2.waitForTimeout(150);
  pruef('App: Kopfhörer getrennt angezeigt, „Ansagen wieder an“ ruft den Dienst', stummSichtbar && (await pa2.isHidden('#uStumm')) &&
    (await pa2.evaluate(() => window.__navi.aufrufe.some(x => x[0] === 'laut'))), stummSichtbar);
  await pa2.fill('#streckenziel', '');
  await pa2.dispatchEvent('#streckenziel', 'change');
  await pa2.evaluate(() => { const p = document.querySelector('#profilwahl'); p.value = 'wandern'; p.dispatchEvent(new Event('change')); });
  await pa2.waitForTimeout(200);
  await pa2.click('#bAufz');
  await pa2.waitForTimeout(400);
  // beim Start fragt die App einmal nach einer liegengebliebenen Aufzeichnung; beim Speichern holt sie und leert danach
  const a2 = (await pa2.evaluate(() => window.__navi.aufrufe)).filter(x => x[0] === 'aufzeichnungHolen');
  pruef('App: Aufzeichnung geholt und danach geleert', a2.length >= 2 && a2[a2.length - 1][1].leeren === true && a2[a2.length - 2][1].leeren === false, a2);
  await zuSeite(pa2, 'gegangen');
  pruef('App: Aufzeichnung bei den gegangenen Touren', (await pa2.textContent('#gangliste')).includes('Wanderung'), await pa2.textContent('#gangliste'));
  pruef('App: gespeicherte Aufzeichnung als Linie unter „Meine Touren“', (await pa2.$$('path.tour-spur')).length >= 1);
  await pa2.click('[data-reiter=planen]');
  // Telefon: Kennzahlen und Profil zuerst; Art und Tempo sowie Name und Zeitplan je eine Zeile zum Aufklappen
  pruef('Telefon: Art und Tempo als eine Zeile', await pa2.isHidden('#profilwahl') && /^🥾 Wandern · /.test(await pa2.textContent('#einstellText')), await pa2.textContent('#einstellText'));
  await planReiter(pa2, 'route'); await pa2.click('#bEinstell');
  pruef('Telefon: Zeile klappt Art und Tempo auf', await pa2.isVisible('#profilwahl') && (await pa2.getAttribute('#bEinstell', 'aria-expanded')) === 'true');
  await planReiter(pa2, 'route'); await pa2.click('#bEinstell');
  pruef('Telefon: Zeile zu, Art und Tempo wieder weg', await pa2.isHidden('#profilwahl'));
  // Telefon: drei Reiter statt einer langen Liste; Zeitplan und Name im Reiter „Vorbereiten“ ohne Klappzeile
  pruef('Telefon: Reiter Route, Überblick, Vorbereiten', await pa2.isVisible('#planReiter') && (await pa2.$$('#planReiter [data-plan]')).length === 3);
  await planReiter(pa2, 'ueberblick');
  pruef('Telefon: Überblick mit Kennzahlen vor dem Profil, ohne Zeitplan', await pa2.evaluate(() => {
    const y = id => document.getElementById(id).getBoundingClientRect().top;
    return y('ergebnisKopf') < y('profilbox'); }) && await pa2.isVisible('#profil') && await pa2.isHidden('#startZeit'));
  await planReiter(pa2, 'vorbereiten');
  pruef('Telefon: Vorbereiten zeigt den Zeitplan gleich, ohne Klappzeile', await pa2.isVisible('#startZeit') && await pa2.isHidden('#bPlanDetails'));
  pruef('Telefon: Name der Tour über „Los“ und „Speichern“', await pa2.isVisible('#tourname') && await pa2.evaluate(() =>
    document.getElementById('nameZeile').getBoundingClientRect().bottom <= document.getElementById('aktionen').getBoundingClientRect().top + 1));
  await planReiter(pa2, 'route');
  // Karte am Touchscreen: Zoom mit zwei Fingern, Fadenkreuz nur beim Planen
  pruef('Telefon: keine Zoom-Knöpfe', await pa2.isHidden('#bPlus') && await pa2.isHidden('#bMinus'));
  pruef('Telefon: Fadenkreuz beim Planen da', await pa2.isVisible('#bKreuz'));
  await pa2.click('#bKreuz');
  await zuSeite(pa2, 'touren');
  pruef('Telefon: Fadenkreuz außerhalb des Planens weg und aus', await pa2.isHidden('#bKreuz') && await pa2.isHidden('#kreuz') && (await pa2.getAttribute('#bKreuz', 'aria-pressed')) === 'false');
  await pa2.click('[data-reiter=planen]');
  // Telefon: weitere Funktionen hinter „Mehr“, aufgeklappt sichtbar
  pruef('Telefon: GPX, Drucken & Co. erst hinter „Mehr“', await pa2.isHidden('#bGpx') && await pa2.isVisible('#bMehr') && await pa2.isVisible('#bSpeichern'));
  await pa2.click('#bMehr');
  pruef('Telefon: „Mehr“ zeigt alle Funktionen', await pa2.isVisible('#bGpx') && await pa2.isVisible('#bDrucken') && await pa2.isVisible('#bUmkehren') && await pa2.isVisible('#bRund'));
  await pa2.click('#bGpx');
  await pa2.waitForTimeout(200);
  const teilen = (await pa2.evaluate(() => window.__navi.aufrufe)).find(x => x[0] === 'teilen');
  pruef('App: GPX über das Teilen-Menü', teilen && teilen[1].gpx && teilen[1].name.endsWith('.gpx'), teilen);
  // Notfall in der App: Standort aus dem Dienst, Senden über das Teilen-Menü von Android
  await pa2.evaluate(() => window.__navi.melden({ laeuft: false, lat: 47.6122, lon: 11.3117, gen: 9, t: Date.now() }));
  // Vorlesen der Kurzinfo über die Sprachausgabe von Android (Testhütte: nur Wikidata, englischer Artikel)
  await zuSeite(pa2, 'entdecken');
  await pa2.evaluate(() => document.querySelector('#bOrte').click());
  await pa2.waitForSelector('#ortliste li');
  await pa2.evaluate(() => [...document.querySelectorAll('#ortliste li')].find(l => l.textContent.includes('Testhütte')).click());
  await pa2.waitForSelector('.leaflet-popup .wiki-vor', { timeout: 5000 });
  await pa2.evaluate(() => document.querySelector('.leaflet-popup .wiki-vor').click());
  await pa2.evaluate(() => document.querySelector('.leaflet-popup-close-button').click());
  await pa2.waitForTimeout(100);
  const vorl = (await pa2.evaluate(() => window.__navi.aufrufe)).filter(x => x[0].startsWith('vorlesen'));
  pruef('App: Vorlesen über Android, beim Schließen gestoppt', vorl.length >= 2 && vorl[0][0] === 'vorlesen' && vorl[0][1].text === 'Das Test hut ist ein Ort zum Testen.' && vorl[vorl.length - 1][0] === 'vorlesenStopp', vorl);
  await zuSeite(pa2, 'notfall');
  await pa2.click('#bStandortSenden');
  await pa2.waitForTimeout(200);
  const notApp = (await pa2.evaluate(() => window.__navi.aufrufe)).filter(x => x[0] === 'textTeilen' && x[1].text.startsWith('Mein Standort'));
  pruef('App: Standort senden über das Teilen-Menü', notApp.length === 1 && notApp[0][1].text.includes('47.61220, 11.31170'), notApp);
  // Sicherung in der App: genau ein Teilen-Fenster mit einer JSON-Datei
  await zuSeite(pa2, 'daten');
  const vorTeilen = (await pa2.evaluate(() => window.__navi.aufrufe)).filter(x => x[0] === 'teilen').length;
  await pa2.evaluate(() => localStorage.removeItem('gug.sicherungZuletzt'));
  await pa2.click('#bSichern');
  await pa2.waitForFunction(n => window.__navi.aufrufe.filter(x => x[0] === 'teilen').length > n, vorTeilen, { timeout: 5000 }).catch(() => {});
  const teilenS = (await pa2.evaluate(() => window.__navi.aufrufe)).filter(x => x[0] === 'teilen');
  const stuecke = (await pa2.evaluate(() => window.__navi.aufrufe)).filter(x => x[0] === 'dateiStueck');
  pruef('App: Sicherung als eine ZIP-Datei über das Teilen-Menü', teilenS.length === vorTeilen + 1 && teilenS[teilenS.length - 1][1].name.endsWith('.zip') && teilenS[teilenS.length - 1][1].entwurf &&
    stuecke.length >= 1 && stuecke[0][1].erstes && stuecke[0][1].pk && stuecke.every(x => x[1].name === teilenS[teilenS.length - 1][1].name), [teilenS.slice(-1), stuecke]);
  // gemerkt erst, wenn im Teilen-Menü ein Ziel gewählt wurde (Ereignis „geteilt“ vom TeilenEmpfaenger); Abbrechen meldet nichts
  const sichName = teilenS[teilenS.length - 1][1].name;
  pruef('App: Sicherung ohne gewähltes Ziel nicht gemerkt', await pa2.evaluate(() => localStorage.getItem('gug.sicherungZuletzt')) === null &&
    (await pa2.textContent('#sicherungStand')).startsWith('Noch nie gesichert'), await pa2.textContent('#sicherungStand'));
  await pa2.evaluate(n => window.__navi.geteilt && window.__navi.geteilt({ name: 'andere-datei.gpx', ziel: 'com.google.android.gm' }), sichName);
  pruef('App: Teilen einer anderen Datei merkt die Sicherung nicht', await pa2.evaluate(() => localStorage.getItem('gug.sicherungZuletzt')) === null);
  await pa2.evaluate(n => window.__navi.geteilt({ name: n, ziel: 'com.google.android.apps.docs' }), sichName);
  pruef('App: nach gewähltem Ziel gemerkt, Stand „heute“', await pa2.evaluate(() => !!localStorage.getItem('gug.sicherungZuletzt')) &&
    (await pa2.textContent('#sicherungStand')).includes('(heute); seitdem nichts Neues'), await pa2.textContent('#sicherungStand'));
  pruef('App: Hinweis zu Touren passt zur App', (await pa2.textContent('#tourenHinweis')).includes('in der App'));
  // Tagebuch in der App: mit der Kamera aufgenommene Fotos gehen zusätzlich als Original in die Galerie, Galerie-Fotos nicht
  await zuSeite(pa2, 'tagebuch');
  await pa2.click('#tbNeueReise');
  await pa2.fill('#tbName', 'Galerietest');
  await pa2.click('#tbReiseForm button[type=submit]');
  await pa2.click('#tbNeuerEintrag');
  pruef('App: Schalter „auch in der Galerie“ sichtbar und an', await pa2.isVisible('#tbGalerieAuch') && await pa2.isChecked('#tbGalerieAuch'));
  const bildPng = fs.readFileSync(path.join(OUT, '1-route.png'));
  await pa2.setInputFiles('#tbFotoKamera', { name: 'kamera.jpg', mimeType: 'image/jpeg', buffer: bildPng });
  await pa2.waitForFunction(() => window.__navi.aufrufe.some(x => x[0] === 'fotoInGalerie'), null, { timeout: 5000 }).catch(() => {});
  await pa2.setInputFiles('#tbFotoDatei', { name: 'alt.png', mimeType: 'image/png', buffer: bildPng });
  await pa2.waitForFunction(() => document.querySelectorAll('#tbFotosNeu figure').length === 2, null, { timeout: 5000 }).catch(() => {});
  const galerie = (await pa2.evaluate(() => window.__navi.aufrufe.filter(x => x[0] === 'fotoInGalerie')));
  pruef('App: Kamerafoto als Original in die Galerie, Galeriefoto nicht', galerie.length === 1 && galerie[0][1].laenge > 1000 &&
    /^Gipfel-und-Gasse_\d{8}_\d{6}\.jpg$/.test(galerie[0][1].name) && galerie[0][1].mime === 'image/jpeg', galerie);
  pruef('App: beide Fotos im Eintrag', (await pa2.$$('#tbFotosNeu figure')).length === 2);
  // Foto teilen in der App: als Bilddatei über das Teilen-Menü von Android
  const vorFoto = (await pa2.evaluate(() => window.__navi.aufrufe)).filter(x => x[0] === 'teilen').length;
  await pa2.click('#tbFotosNeu figure .gross >> nth=0');
  await pa2.click('#tbBildTeilen');
  await pa2.waitForFunction(n => window.__navi.aufrufe.filter(x => x[0] === 'teilen').length > n, vorFoto, { timeout: 5000 }).catch(() => {});
  const fotoT = (await pa2.evaluate(() => window.__navi.aufrufe)).filter(x => x[0] === 'teilen').slice(vorFoto);
  pruef('App: Foto teilen als Bild über das Teilen-Menü', fotoT.length === 1 && fotoT[0][1].daten > 1000 && /^image\//.test(fotoT[0][1].mime) && fotoT[0][1].name.endsWith('.jpg'), fotoT);
  await pa2.click('#tbBildZu');
  await pa2.click('#tbEintragAbbrechen');
  // Android 9: kein Schalter, kein Versuch (die Galerie geht erst ab Android 10)
  const alt9 = await browser.newContext({ viewport: { width: 412, height: 900 }, isMobile: true, hasTouch: true, userAgent: UA_ANDROID(9) });
  await dienste(alt9);
  await alt9.addInitScript(bruecke.mit(() => { window.__bruecke({ Karten: { liste: async () => ({ installiert: [] }), status: async () => ({ laufend: [] }), addListener: () => {} },
    Navi: { starten: async () => ({}), status: async () => ({}), aufzeichnungHolen: async () => ({ spur: [] }), fotoInGalerie: async () => { window.__galerie = true; }, addListener: () => {} } }); }));
  const p9 = await alt9.newPage();
  await p9.goto(url);
  await zuSeite(p9, 'tagebuch');
  await p9.click('#tbNeueReise'); await p9.fill('#tbName', 'Alt'); await p9.click('#tbReiseForm button[type=submit]');
  await p9.click('#tbNeuerEintrag');
  await p9.setInputFiles('#tbFotoKamera', { name: 'k.jpg', mimeType: 'image/jpeg', buffer: bildPng });
  await p9.waitForFunction(() => document.querySelectorAll('#tbFotosNeu figure').length === 1, null, { timeout: 5000 }).catch(() => {});
  pruef('App unter Android 10: kein Galerie-Schalter, kein Versuch, Foto trotzdem im Eintrag', await p9.isHidden('#tbGalerieAuch') &&
    !(await p9.evaluate(() => window.__galerie)) && (await p9.$$('#tbFotosNeu figure')).length === 1);
  await alt9.close();
  // Zurück-Taste: erst Kartenwahl schließen, dann aus dem Tagebuch zu „Ich“, dann zum Planen, danach darf die App in den Hintergrund
  await zuSeite(pa2, 'tagebuch');
  await pa2.click('#bLagen');
  const zr1 = await pa2.evaluate(() => window.gugZurueck());
  const zr2 = await pa2.evaluate(() => window.gugZurueck());
  const zrIch = await pa2.evaluate(() => document.querySelector('section[data-reiter=ich]').classList.contains('an'));
  const zr3 = await pa2.evaluate(() => window.gugZurueck());
  const zr4 = await pa2.evaluate(() => window.gugZurueck());
  pruef('App: Zurück-Taste schließt erst Kartenwahl, dann Tagebuch › Ich › Planen, dann App', zr1 === true && zr2 === true && zrIch && zr3 === true && zr4 === false &&
    await pa2.isHidden('#lagenwahl') && (await pa2.getAttribute('[data-reiter=planen]', 'class')).includes('an'), [zr1, zr2, zrIch, zr3, zr4]);
  await pa2.click('[data-reiter=planen]');
  await pa2.click('#bDrucken');
  await pa2.waitForFunction(() => window.__navi.aufrufe.some(x => x[0] === 'drucken'), null, { timeout: 8000 });
  await pa2.waitForTimeout(300);
  const druckA = (await pa2.evaluate(() => window.__navi.aufrufe)).find(x => x[0] === 'drucken');
  pruef('App: Drucken über Android im Druckzustand, danach zurück', druckA[1].druck === true && !(await pa2.evaluate(() => document.body.classList.contains('druck'))));
  // App: Rückfrage aus einem Link schließt die Zurück-Taste; ✦ An Zenithora erst über das App-Schema, nach 1,5 s die Web-Seite (Zenithora fehlt)
  await pa2.evaluate(t => { location.hash = '#ziele-' + t; }, ueZiele);
  await pa2.waitForSelector('#rueckfrage:not([hidden])', { timeout: 5000 }).catch(() => {});
  const zrRf = await pa2.evaluate(() => window.gugZurueck());
  pruef('App: Zurück-Taste schließt die Rückfrage, nichts übernommen', zrRf === true && await pa2.isHidden('#rueckfrage') &&
    !(await pa2.evaluate(() => (JSON.parse(localStorage.getItem('gug.ziele') || '{"listen":[]}').listen || []).some(l => l.quelle))));
  await pa2.evaluate(() => {
    window.__geoeffnet = []; window.gugOeffne = (u, art) => window.__geoeffnet.push([art, u, Date.now()]);
    const d = JSON.parse(localStorage.getItem('gug.ziele') || '{"listen":[],"ziele":[]}');
    d.listen.push({ id: 'zt', name: 'Für Zenithora' });
    d.ziele.push({ id: 'zt1', liste: 'zt', name: 'Wasserfall', lat: 47.62, lon: 11.31, notiz: '', link: '', stich: [], stand: 'idee' });
    localStorage.setItem('gug.ziele', JSON.stringify(d)); localStorage.setItem('gug.zielListe', JSON.stringify('zt'));
  });
  await zuSeite(pa2, 'ziele');
  await pa2.click('#zlZiele li:has-text("Wasserfall") button[aria-label="An Zenithora"]');
  await pa2.waitForTimeout(1800);
  const appOffen = await pa2.evaluate(() => window.__geoeffnet);
  pruef('App: ✦ An Zenithora öffnet zenithora://einfall/…, nach 1,5 s die Web-Seite', appOffen.length === 2 && appOffen[0][0] === 'app' && /^zenithora:\/\/einfall\/[A-Za-z0-9_-]+$/.test(appOffen[0][1]) &&
    RR.b64urlLesen(appOffen[0][1].slice(20)).titel === 'Wasserfall' && appOffen[1][0] === 'web' && appOffen[1][1] === 'https://thomas-aurh.github.io/zenithora/#einfall-' + appOffen[0][1].slice(20) &&
    appOffen[1][2] - appOffen[0][2] >= 1400, appOffen);
  pruef('App: keine Skriptfehler', appFehler.length === 0, appFehler);
  await appCtx.close();

  // ---------- Hangneigung als Ebene: Höhenkacheln aus dem Netz (hier eine 38°-Ebene), Farbe orange (35–40°) ----------
  {
    const hctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
    await dienste(hctx);
    const hangAnfragen = [];
    await hctx.route(/elevation-tiles-prod\/terrarium\//, r => {
      const m = /terrarium\/(\d+)\/(\d+)\/(\d+)\.png/.exec(r.request().url());
      hangAnfragen.push(+m[1]);
      r.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: hangKachel(+m[1], +m[3]) });
    });
    const ph = await hctx.newPage();
    await ph.addInitScript(() => { if (!localStorage.getItem('gug.blick')) localStorage.setItem('gug.blick', JSON.stringify({ lat: 47.42, lon: 11.0, z: 14 })); });
    await ph.goto(url);
    await ph.waitForFunction(() => window.__gugBereit);
    await ph.waitForTimeout(300);
    pruef('Hangneigung: aus, solange nicht gewählt (keine Anfragen)', hangAnfragen.length === 0, hangAnfragen.length);
    await ph.click('#bLagen'); await ph.check('#lageHang');
    pruef('Hangneigung: Legende mit Stufen und Hinweis auf den Lawinenlagebericht', await ph.isVisible('#hangLegende') &&
      (await ph.textContent('#hangLegende')).includes('Keine Lawinenbeurteilung') && (await ph.getAttribute('#hangLegende a', 'href')) === 'https://www.avalanches.org');
    await ph.waitForFunction(() => [...document.querySelectorAll('canvas.leaflet-tile-loaded')].length > 0, null, { timeout: 8000 }).catch(() => {});
    const farbe = await ph.evaluate(() => {
      const c = [...document.querySelectorAll('canvas.leaflet-tile-loaded')][0];
      return c ? Array.from(c.getContext('2d').getImageData(128, 128, 1, 1).data) : null;
    });
    pruef('Hangneigung: 38° erscheint orange, aus Kacheln bis Stufe 13 (darüber vergrößert)', farbe && farbe[0] === 245 && farbe[1] === 140 && farbe[2] === 0 && farbe[3] === 255 &&
      hangAnfragen.length > 0 && Math.max(...hangAnfragen) === 13, [farbe, [...new Set(hangAnfragen)]]);
    pruef('Hangneigung: Wahl bleibt gespeichert', await ph.evaluate(() => JSON.parse(localStorage.getItem('gug.lagen')).hang === true));
    // MTB-Routen als Ebene: Kacheln von Waymarked Trails (mtb), Wahl gespeichert
    const mtbKachel = ph.waitForRequest(/tile\.waymarkedtrails\.org\/mtb\/\d+\/\d+\/\d+\.png/, { timeout: 8000 }).catch(() => null);
    await ph.check('#lageMtb');
    pruef('MTB-Routen: Ebene lädt Kacheln von Waymarked Trails und bleibt gewählt', !!(await mtbKachel) &&
      await ph.evaluate(() => JSON.parse(localStorage.getItem('gug.lagen')).mtb === true));
    // MTB-Trails nach Schwierigkeit im Browser (ohne Kartenpaket): Overpass fragt nur den Ausschnitt
    let trailAnfrage = '';
    await ph.route(/overpass-api\.de/, r => {
      trailAnfrage = decodeURIComponent((r.request().postData() || '').replace(/^data=/, ''));
      r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ elements: [
        { type: 'way', id: 7, tags: { highway: 'path', 'mtb:scale': '2', name: 'Testtrail' }, geometry: [{ lat: 47.42, lon: 10.99 }, { lat: 47.42, lon: 11.01 }] }] }) });
    });
    await ph.check('#lageTrails');
    await ph.waitForFunction(() => /Trails im Ausschnitt/.test(document.getElementById('trailZahl').textContent), null, { timeout: 8000 }).catch(() => {});
    pruef('MTB-Trails im Browser: über Overpass, nur mtb:scale im Ausschnitt', (await ph.textContent('#trailZahl')) === '1 Trails im Ausschnitt (aus OpenStreetMap über Overpass).' &&
      /way\["mtb:scale"\]\["highway"\]\(47\.\d+,1[01]\.\d+,47\.\d+,11\.\d+\);out geom 4000;/.test(trailAnfrage), [await ph.textContent('#trailZahl'), trailAnfrage]);
    // Tipp auf den Trail: Name und Stufe (Mitte des Kartenausschnitts liegt auf der Linie)
    await ph.evaluate(() => { document.getElementById('lagenwahl').hidden = true; });
    const box = await ph.locator('#karte').boundingBox();
    await ph.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await ph.waitForTimeout(300);
    await ph.screenshot({ path: path.join(OUT, '40-trails.png') });
    pruef('MTB-Trails: Antippen zeigt Name und Stufe, setzt keinen Punkt', (await ph.textContent('#meldung')).includes('Testtrail · S2: größere Hindernisse') && (await ph.$$('.wp')).length === 0, await ph.textContent('#meldung'));
    await hctx.close();
  }

  // ---------- Aufzeichnung im Browser übersteht Neuladen (Chrome verwirft Tabs im Hintergrund) ----------
  {
    const actx = await browser.newContext({ viewport: { width: 1100, height: 800 }, permissions: ['geolocation'], geolocation: { latitude: 47.7600, longitude: 11.3800, accuracy: 6 } });
    await dienste(actx);
    const pz = await actx.newPage();
    const start = Date.now() - 40 * 60000;
    const sich = { laeuft: true, start, ende: null, meter: 0, km: 0, kmZeit: 0, pauseMs: 0, gesichert: Date.now() - 5 * 60000,
      pts: [0, 1, 2].map(i => ({ lat: 47.7500 + i * 0.002, lon: 11.3700 + i * 0.002, ele: 600 + i * 10, t: start + i * 60000 })) };
    sich.meter = 2 * 270;
    await pz.addInitScript(v => { if (!sessionStorage.getItem('gesetzt')) { localStorage.setItem('gug.aufzSicherung', v); sessionStorage.setItem('gesetzt', '1'); } }, JSON.stringify(sich));
    await pz.goto(url);
    await pz.waitForFunction(() => window.__gugBereit);
    pruef('Aufzeichnung: nach dem Neuladen läuft sie weiter, mit Meldung und Spur', (await pz.textContent('#bAufz')).includes('beenden') &&
      (await pz.textContent('#meldung')).includes('läuft weiter') && (await pz.textContent('#aStrecke')) !== '–', [await pz.textContent('#bAufz'), await pz.textContent('#meldung')]);
    await pz.waitForTimeout(600);
    // je 22 m in 0,7 s: unter der Grenze des Sprungfilters (15 m/s)
    for (let i = 1; i <= 2; i++) { await actx.setGeolocation({ latitude: 47.7600 + i * 0.0002, longitude: 11.3800, accuracy: 6 }); await pz.waitForTimeout(700); }
    await pz.reload();
    await pz.waitForFunction(() => window.__gugBereit);
    const gesichert = await pz.evaluate(() => JSON.parse(localStorage.getItem('gug.aufzSicherung')));
    pruef('Aufzeichnung: neue Punkte beim Verlassen gesichert, nach erneutem Laden noch da', gesichert && gesichert.laeuft && gesichert.pts.length >= 5 && (await pz.textContent('#bAufz')).includes('beenden'), gesichert && gesichert.pts.length);
    await zuSeite(pz, 'unterwegs');
    await pz.click('#bAufz');
    // Beenden speichert gleich: Tour da, Sicherung gelöscht
    await pz.waitForFunction(() => localStorage.getItem('gug.aufzSicherung') === 'null', null, { timeout: 8000 }).catch(() => {});
    const toureNach = await pz.evaluate(() => JSON.parse(localStorage.getItem('gug.touren') || '[]').filter(t => t.art === 'aufzeichnung').length);
    pruef('Aufzeichnung: beim Beenden als Tour gespeichert, Sicherung gelöscht', (await pz.evaluate(() => localStorage.getItem('gug.aufzSicherung'))) === 'null' &&
      toureNach === 1 && (await pz.textContent('#aGespeichert')).includes('Gespeichert:'), toureNach);
    // nach mehr als 12 h ohne Sicherung: nicht weiterzeichnen, gleich speichern
    await pz.evaluate(v => { const o = JSON.parse(v); o.gesichert = Date.now() - 13 * 3600e3; localStorage.setItem('gug.aufzSicherung', JSON.stringify(o)); }, JSON.stringify(sich));
    await pz.reload();
    await pz.waitForFunction(() => window.__gugBereit);
    await pz.waitForFunction(() => localStorage.getItem('gug.aufzSicherung') === 'null', null, { timeout: 8000 }).catch(() => {});
    pruef('Aufzeichnung: alt (über 12 h) nicht weitergezeichnet, gleich gespeichert', (await pz.textContent('#bAufz')).includes('Neue Aufzeichnung') &&
      (await pz.textContent('#aGespeichert')).includes('Gespeichert:') &&
      (await pz.evaluate(() => JSON.parse(localStorage.getItem('gug.touren') || '[]').filter(t => t.art === 'aufzeichnung').length)) === 2, await pz.textContent('#aGespeichert'));
    await actx.close();
  }

  // ---------- Offline-Karten in der App: Pakete aus test/testkarten.py, Dateien mit echten Byte-Bereichen ----------
  const kartenOrdner = path.join(__dirname, 'out', 'karten');
  // ohne Python (lokal) übersprungen und am Ende gemeldet, in GitHub Actions Pflicht
  if (testkartenBauen(kartenOrdner)) {
    const offCtx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
    await dienste(offCtx);
    const bereiche = [];
    await offCtx.route(/\/_karten_\//, r => {
      const m = /\/_karten_\/([a-z0-9-]+)\/([a-z0-9.-]+)$/.exec(new URL(r.request().url()).pathname);
      const f = m && path.join(kartenOrdner, m[1], m[2]);
      if (!f || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      // wie der Kartenserver der App im WebView des Pixel (gemessen 02.11.): mit Range-Kopfzeile springt das WebView in der
      // Antwort selbst noch einmal an den Anfang des Bereichs, ab Byte 0 fällt das nicht auf, weiter hinten kommen falsche
      // Bytes; ?von=&bis= in der Adresse liest richtig
      const u = new URL(r.request().url()), kopf = r.request().headers()['range'];
      const ausAdresse = u.searchParams.has('von') ? 'bytes=' + u.searchParams.get('von') + '-' + (u.searchParams.get('bis') || '') : null;
      const range = kopf || ausAdresse, doppelt = !!kopf;
      const daten = fs.readFileSync(f);
      const t = range && /bytes=(\d+)-(\d*)/.exec(range);
      if (!t) return r.fulfill({ status: 200, body: daten, headers: { 'Accept-Ranges': 'bytes' } });
      const von = +t[1], bis = Math.min(daten.length - 1, t[2] ? +t[2] : daten.length - 1);
      bereiche.push(m[2] + ':' + von + '-' + bis);
      // seit 03.11. auf dem Pixel gemessen: auch über die Adresse kommt ab der Dateimitte nichts an („Failed to fetch“).
      // Nachgebildet für die Kartendateien ab Byte 1: die Karte darf nur über die App-Brücke (Karten.lesen) zeichnen.
      if (von > 0 && /\.pmtiles$/.test(m[2])) return r.abort('failed');
      const ab = doppelt ? Math.min(daten.length, 2 * von) : von;
      r.fulfill({ status: 206, body: daten.subarray(ab, ab + bis - von + 1), headers: { 'Content-Range': 'bytes ' + von + '-' + bis + '/' + daten.length, 'Accept-Ranges': 'bytes' } });
    });
    // kein Netz für Höhen: die gerade Linie muss ihre Höhen aus dem Paket holen
    await offCtx.route(/api\.open-meteo\.com\/v1\/elevation/, r => r.fulfill({ status: 503, body: 'kein Netz' }));
    await offCtx.addInitScript(bruecke.mit(() => {
      const paket = { id: 'probe', name: 'Probegebiet', bbox: [11.30, 47.55, 11.40, 47.62], maxzoom: 14, hoehe_maxzoom: 12, stand: '2026-10-31',
        dateien: [{ name: 'karte.pmtiles', groesse: 538 }, { name: 'hoehe.pmtiles', groesse: 281086 }, { name: 'routing-e10-n45.rd5', kachel: 'E10_N45', groesse: 1000, sha256: 'ab12' }, { name: 'orte.json.gz', groesse: 400 }] };
      // Nachbarpaket mit derselben Routendaten-Kachel (Name und Prüfsumme gleich): die App übernimmt sie aus „probe“
      const nachbar = { id: 'nachbar', name: 'Nachbargebiet', bbox: [11.40, 47.55, 11.50, 47.62], maxzoom: 14, stand: '2026-11-30',
        dateien: [{ name: 'karte.pmtiles', groesse: 2 * 1048576, sha256: 'cd34' }, { name: 'routing-e10-n45.rd5', kachel: 'E10_N45', groesse: 1000, sha256: 'ab12' }] };
      window.__routing = []; window.__naviStart = [];
      window.__bruecke({
        Karten: {
          liste: async () => ({ installiert: [paket], verfuegbar: { pakete: [Object.assign({}, paket, { stand: '2026-11-30', name: 'Probegebiet mit Gipfel' }), nachbar] }, frei: 5e9 }),
          status: async () => ({ laufend: [] }), laden: async () => {}, loeschen: async () => {}, addListener: () => {},
          // wie KartenPlugin.lesen: Stück der Datei als Base64
          lesen: async o => window.paketStueck(o.id, o.datei, o.von, o.laenge)
        },
        Routing: {
          // Offline-Engine: antwortet wie BRouter (Nachbildung aus dem Test), ohne Netz
          route: async o => { window.__routing.push(o); return { geojson: await window.brouterNach(o.punkte.map(p => p.join(',')).join('|')) }; }
        },
        Navi: {
          starten: async o => { window.__naviStart.push(o); return { laeuft: true, folgen: !!o.folgen }; }, status: async () => ({ laeuft: false }), aufzeichnungHolen: async () => ({ spur: [] }),
          teilen: async () => {}, drucken: async () => {}, addListener: () => {}
        }
      });
      localStorage.setItem('gug.blick', JSON.stringify({ lat: 47.585, lon: 11.35, z: 13 }));
    }));
    await offCtx.exposeFunction('paketStueck', (id, datei, von, laenge) => {
      const f = path.join(kartenOrdner, id, datei);
      if (!/^[a-z0-9-]+$/.test(id) || !/^[a-z0-9.-]+$/.test(datei) || !fs.existsSync(f)) throw new Error('Kartenserver: Datei fehlt');
      const daten = fs.readFileSync(f), b = daten.subarray(von, Math.min(daten.length, von + laenge));
      bereiche.push(datei + ':' + von + '-' + (von + b.length - 1) + ' (Brücke)');
      return { daten: b.toString('base64'), laenge: b.length, dateiLaenge: daten.length };
    });
    // die Offline-Nachbildung nutzt dieselbe Routenerzeugung, zählt aber nicht als Anfrage an brouter.de
    await offCtx.exposeFunction('brouterNach', ll => { const j = brouter('https://brouter.de/brouter?lonlats=' + ll); zaehler.brouter--; return JSON.stringify(j); });
    const po = await offCtx.newPage();
    const offFehler = [];
    po.on('pageerror', e => offFehler.push(e.message));
    await po.goto(url);
    await po.waitForFunction(() => !document.querySelector('.nur-offline').hidden, null, { timeout: 8000 });
    pruef('Offline: Auswahl erscheint mit installiertem Paket', true);
    await zuSeite(po, 'touren');
    pruef('Offline: Nachbarpaket nennt die geteilte Routendaten-Kachel (schon auf dem Handy)', /Nachbargebiet.*davon 0 MB schon auf dem Handy \(lädt 2 MB\)/.test(await po.textContent('#paketliste')),
      await po.textContent('#paketliste'));
    pruef('Offline: Paket in der Liste, neuere Daten gemeldet', (await po.textContent('#paketliste')).includes('auf dem Handy') && (await po.textContent('#paketliste')).includes('neuere Daten'));
    // Prüfung auf dem Gerät: Lesen in Teilen, Kopf, Kachel an der Kartenmitte
    await po.evaluate(() => document.querySelector('#bOfflinePruefen').click());
    await po.waitForFunction(() => !document.querySelector('#bOfflinePruefen').disabled && document.querySelector('#offlineBericht').textContent.includes('Kachel '), null, { timeout: 8000 }).catch(() => {});
    const bericht = await po.textContent('#offlineBericht');
    pruef('Offline prüfen: beide Lesewege gemeldet, Adresse liest, Kopf und Kachel an der Kartenmitte', /Lesen in Teilen \(Adresse\): Status 206.*Kennung „PMTiles“ v3 ✓/.test(bericht) &&
      /Lesen in Teilen \(Kopfzeile\): (Status 200|Status 206)/.test(bericht) && !/Kopf oder Kachel: FEHLER/.test(bericht) && /Kopf: Zoom \d+–\d+.*✓/.test(bericht) &&
      /Kachel \d+\/\d+\/\d+ \(Kartenmitte\): \d+ Bytes/.test(bericht) && /hoehe\.pmtiles über Brücke: 16 Bytes ✓/.test(bericht) && /Kacheln lesen über: App-Brücke/.test(bericht) && /Stück Anfang über Brücke \(0\+16384\): 538 Bytes.*Kennung „PMTiles“ ✓/.test(bericht) && await po.evaluate(() => !document.querySelector('#bOfflineBericht').hidden), bericht);
    await po.click('#bLagen');
    await po.check('input[name=basis][value=offline]');
    await po.check('#lageRelief');
    await po.click('#bLagen');
    await po.waitForTimeout(2500);
    // Vektorkarte: Kacheln von protomaps-leaflet sind Canvas mit Inhalt; Relief ebenso
    // Vektorkarte und Relief getrennt: beide müssen sichtbaren Inhalt haben
    const gezeichnet = await po.evaluate(() => {
      const voll = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4 * 97) if (d[i] > 0) n++; return n; };
      const ebenen = [...document.querySelectorAll('.leaflet-tile-pane .leaflet-layer')];
      const zaehlen = es => es.flatMap(e => [...e.querySelectorAll('canvas')]).map(voll);
      // Vektorkarte: mehr als eine Farbe je Kachel. Bei Lesefehlern malt protomaps-leaflet nur den grauen Hintergrund und
      // meldet die Kachel trotzdem als geladen (Fehler nur in console.error), so sah es auf dem Pixel aus
      const farben = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, f = new Set(); for (let i = 0; i < d.length; i += 4 * 53) f.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); return f.size; };
      const karte = ebenen.filter(e => e.style.zIndex !== '2').flatMap(e => [...e.querySelectorAll('canvas')]);
      return { relief: zaehlen(ebenen.filter(e => e.style.zIndex === '2')), karte: karte.map(farben) };
    });
    pruef('Offline: Vektorkarte zeichnet Inhalt, nicht nur den Hintergrund', gezeichnet.karte.filter(n => n > 1).length >= 4, gezeichnet.karte);
    pruef('Offline: Relief zeichnet', gezeichnet.relief.filter(n => n > 10).length >= 4, gezeichnet.relief);
    pruef('Offline: Kartendateien über die App-Brücke gelesen', bereiche.some(b => b.startsWith('karte.pmtiles') && b.endsWith('(Brücke)')) && bereiche.some(b => b.startsWith('hoehe.pmtiles') && b.endsWith('(Brücke)')), bereiche.slice(0, 6));
    // Rahmen des installierten Pakets bei gewählter Offline-Karte, Name aus der Angebotsliste
    const rahmen = await po.evaluate(() => ({ n: document.querySelectorAll('path.paket-rahmen').length, name: [...document.querySelectorAll('.paket-rahmen-name')].map(e => e.textContent).join('|') }));
    pruef('Offline: Rahmen des Pakets mit Namen', rahmen.n === 1 && rahmen.name.includes('Probegebiet mit Gipfel'), rahmen);
    const ohneRahmen = await po.evaluate(() => {
      const wahl = v => { const r = document.querySelector('input[name=basis][value=' + v + ']'); r.checked = true; r.dispatchEvent(new Event('change')); };
      wahl('topo'); const n = document.querySelectorAll('path.paket-rahmen').length; wahl('offline'); return n;
    });
    pruef('Offline: Rahmen nur bei gewählter Offline-Karte', ohneRahmen === 0, ohneRahmen);
    await po.screenshot({ path: path.join(OUT, '11-offline-relief.png') });
    // gerade Linie über den Berg: Höhen aus dem Paket (Gipfel 1800 m)
    await po.click('[data-reiter=planen]');
    await planReiter(po, 'route'); await po.selectOption('#profilwahl', 'linie');
    const kb2 = await (await po.$('#karte')).boundingBox();
    await po.mouse.click(kb2.x + kb2.width * 0.3, kb2.y + kb2.height * 0.5);
    await po.waitForTimeout(300);
    await po.mouse.click(kb2.x + kb2.width * 0.7, kb2.y + kb2.height * 0.5);
    await po.waitForSelector('#ergebnis:not([hidden])', { state: 'attached' });
    await po.waitForFunction(() => document.querySelector('#zHoch').textContent !== '–', null, { timeout: 8000 });
    const hoch = parseInt(await po.textContent('#zHoch'), 10);
    pruef('Offline: Höhen der geraden Linie aus dem Paket', hoch > 1700 && hoch < 1810, hoch);
    await po.screenshot({ path: path.join(OUT, '12-offline-linie.png') });
    // Route offline: BRouter in der App, brouter.de wird nicht gefragt; Abbiegehinweise gehen an den Navigationsdienst
    await po.click('#bNeu');
    await planReiter(po, 'route'); await po.selectOption('#profilwahl', 'wandern');
    const vorOnline = zaehler.brouter;
    await po.mouse.click(kb2.x + kb2.width * 0.35, kb2.y + kb2.height * 0.45);
    await po.waitForTimeout(300);
    await po.mouse.click(kb2.x + kb2.width * 0.65, kb2.y + kb2.height * 0.55);
    await po.waitForSelector('#ergebnis:not([hidden])', { state: 'attached' });
    await po.waitForTimeout(300);
    const routing = await po.evaluate(() => window.__routing);
    pruef('Offline-Routing: Engine in der App gefragt, nicht brouter.de', routing.length === 1 && routing[0].profil === 'hiking-mountain' && zaehler.brouter === vorOnline, [routing.length, zaehler.brouter - vorOnline]);
    pruef('Offline-Routing: Wegtypen aus den Routendaten', (await po.textContent('#wege')).includes('Pfad'));
    await zuSeite(po, 'unterwegs');
    await po.click('#bNavi');
    await po.waitForTimeout(300);
    const naviStart = await po.evaluate(() => window.__naviStart);
    // der letzte Aufruf mit Route (danach schickt die App noch die Ausstiege nach, sobald sie geladen sind)
    const mitRoute = naviStart.filter(o => o.pts);
    const hw = mitRoute.length ? mitRoute[mitRoute.length - 1].hinweise : null;
    pruef('Abbiegehinweise an den Navigationsdienst', hw && hw.length === 2 && hw[0][1] === 2 && hw[1][1] === 6 && hw[0][0] < hw[1][0], hw);
    // Orte entlang der Route aus dem Paket: Overpass wird nicht gefragt
    await zuSeite(po, 'entdecken');
    const vorOverpass = zaehler.overpass;
    await po.click('#bOrte');
    await po.waitForFunction(() => /Orte|Keine/.test(document.querySelector('#orteStatus').textContent) && !document.querySelector('#bOrte').disabled, null, { timeout: 8000 });
    const offOrteText = await po.textContent('#ortliste');
    pruef('Offline-Orte: aus dem Kartenpaket, ohne Overpass', zaehler.overpass === vorOverpass && (await po.textContent('#orteStatus')).includes('Aus dem Kartenpaket') &&
      offOrteText.includes('Probehütte') && offOrteText.includes('Probegipfel (1800 m)') && !offOrteText.includes('Probemuseum'), [zaehler.overpass - vorOverpass, await po.textContent('#orteStatus'), offOrteText]);
    // Suche: Treffer aus dem Paket zusammen mit den Online-Treffern
    await po.fill('#suchfeld', 'Probeg');
    await po.waitForFunction(() => document.querySelector('#treffer').textContent.includes('Probegipfel'), null, { timeout: 8000 });
    pruef('Offline-Suche: Treffer aus dem Paket neben den Online-Treffern', (await po.textContent('#treffer')).includes('Gipfel'));
    // ohne Netz: nur das Paket, Photon wird nicht gefragt
    await po.evaluate(() => { Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }); });
    const vorPhoton = zaehler.photon;
    await po.fill('#suchfeld', 'probehutte');
    await po.waitForFunction(() => document.querySelector('#treffer').textContent.includes('Probehütte'), null, { timeout: 8000 });
    pruef('Offline-Suche ohne Netz: Paket allein, Schreibweise egal', zaehler.photon === vorPhoton && (await po.textContent('#treffer')).includes('Berghütte · Probedorf'),
      [zaehler.photon - vorPhoton, await po.textContent('#treffer')]);
    await po.evaluate(() => { delete navigator.onLine; });
    // Suchtreffer außerhalb des Pakets: Kartenwahl bleibt „Offline-Karte“, gezeigt wird die topografische Karte
    pruef('Plan-Hinweis zu Zwischenzielen sichtbar', await po.evaluate(() => !document.querySelector('#planHinweis').hidden));
    await po.evaluate(() => localStorage.setItem('gug.tippGesehen', 'true'));
    // Mehrtagestour im Paketgebiet: die Übernachtung kommt auf die Hütte aus dem Paket, Overpass wird nicht gefragt
    await zuSeite(po, 'planen');
    const vorOverpassH = zaehler.overpass;
    await po.selectOption('#profilwahl', 'mehrtag');
    await po.waitForSelector('#tageZahl [data-zahl="2"]', { timeout: 8000 }).catch(() => {});
    if (!/Probehütte/.test(await po.textContent('#etappen').catch(() => ''))) await po.click('#tageZahl [data-zahl="2"]').catch(() => {});
    await po.waitForFunction(() => /Probehütte/.test(document.getElementById('etappen').textContent), null, { timeout: 8000 }).catch(() => {});
    pruef('Hütten aus dem Kartenpaket: Übernachtung auf der Probehütte, ohne Overpass', (await po.textContent('#etappen')).includes('bis Probehütte') && zaehler.overpass === vorOverpassH,
      [zaehler.overpass - vorOverpassH, (await po.textContent('#etappen')).slice(0, 160), await po.textContent('#meldung')]);
    // MTB-Trails nach Schwierigkeit aus dem Kartenpaket: ohne Overpass, Zahl und Quelle in der Legende
    await po.fill('#suchfeld', 'Probehütte');
    await po.waitForFunction(() => [...document.querySelectorAll('#treffer button')].some(b => b.textContent.includes('Probehütte')), null, { timeout: 8000 }).catch(() => {});
    await po.click('#treffer button:has-text("Probehütte")').catch(() => {});
    await po.waitForTimeout(800);
    const vorOverpassT = zaehler.overpass;
    await po.click('#bLagen'); await po.check('#lageTrails');
    await po.waitForFunction(() => /Trails im Ausschnitt/.test(document.getElementById('trailZahl').textContent), null, { timeout: 8000 }).catch(() => {});
    pruef('MTB-Trails aus dem Kartenpaket: beide Probetrails, ohne Overpass', (await po.textContent('#trailZahl')) === '2 Trails im Ausschnitt (aus dem Kartenpaket).' &&
      zaehler.overpass === vorOverpassT && await po.isVisible('#trailLegende'), [await po.textContent('#trailZahl'), zaehler.overpass - vorOverpassT, await po.evaluate(() => document.querySelector('#karte') && 0)]);
    await po.uncheck('#lageTrails');
    await po.click('#bLagen');
    // Wege in der Nähe aus dem Kartenpaket: Liste mit Länge und Verlauf ohne Waymarked Trails und Overpass
    const vorOverpassW = zaehler.overpass;
    let wmtFragen = 0;
    const wmtZaehlen = r => { wmtFragen++; r.fallback(); };
    await po.route(/waymarkedtrails\.org\/api/, wmtZaehlen);
    await zuSeite(po, 'entdecken');
    await po.selectOption('#wegeUmkreis', '2000');
    await po.click('#bWege');
    await po.waitForFunction(() => /aus dem Kartenpaket/.test(document.getElementById('wegeStatus').textContent), null, { timeout: 8000 }).catch(() => {});
    const offWege = await po.$$eval('#wegeListe li', l => l.map(x => x.textContent));
    pruef('Wege aus dem Kartenpaket: nur die Wanderroute, mit Länge, Rundweg und Netz', offWege.length === 1 && /Proberunde.*[\d,]+ km · Rundweg · örtlich · Nr\. P1/.test(offWege[0]), [offWege, await po.textContent('#wegeStatus')]);
    await po.click('#wegeListe li >> nth=0');
    await po.waitForFunction(() => /„Proberunde“: /.test(document.getElementById('wegeStatus').textContent), null, { timeout: 8000 }).catch(() => {});
    pruef('Wege aus dem Kartenpaket: Verlauf sofort, in zwei Stücken, ohne Netzdienst', /„Proberunde“: [\d,]+ (m|km) in 2 Stücken/.test(await po.textContent('#wegeStatus')) &&
      zaehler.overpass === vorOverpassW && wmtFragen === 0, [await po.textContent('#wegeStatus'), zaehler.overpass - vorOverpassW, wmtFragen]);
    await po.unroute(/waymarkedtrails\.org\/api/, wmtZaehlen);
    await zuSeite(po, 'planen');
    await po.selectOption('#profilwahl', 'wandern');
    await po.waitForTimeout(500);
    await po.fill('#suchfeld', 'Teststadt');
    await po.waitForFunction(() => [...document.querySelectorAll('#treffer button')].some(b => b.textContent.includes('Teststadt')), null, { timeout: 8000 });
    await po.click('#treffer button:has-text("Teststadt")');
    await po.waitForTimeout(800);
    pruef('Offline-Karte außerhalb des Pakets: Wahl bleibt, topografisch gezeigt mit Hinweis', await po.evaluate(() => document.querySelector('input[name=basis][value=offline]').checked &&
      !document.querySelector('#offlineAussen').hidden && [...document.querySelectorAll('.leaflet-tile-pane img')].some(i => i.src.includes('opentopomap'))));
    pruef('Kartenwahl führt zu den Kartenpaketen', await po.evaluate(() => !document.querySelector('#bPakete').hidden));
    // Suchtreffer als Zwischenziel vor dem Ziel einfügen
    const vorPunkte = await po.$$eval('.wp', l => l.length);
    await po.click('.leaflet-popup button:has-text("Als Zwischenziel")');
    await po.waitForTimeout(600);
    const punkte = await po.$$eval('.wp', l => l.map(e => e.textContent));
    pruef('Suchtreffer als Zwischenziel: vor dem Ziel eingefügt', punkte.length === vorPunkte + 1 && punkte[punkte.length - 1] === 'Z' && punkte.includes('1'), punkte);
    pruef('Offline: keine Skriptfehler', offFehler.length === 0, offFehler);
    await offCtx.close();
  }

  // Telefon
  const tel = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await dienste(tel);
  const pt = await tel.newPage();
  const telFehler = [];
  pt.on('pageerror', e => telFehler.push(e.message));
  await pt.goto(url + '#tour-wandern-47.75350_11.37470~47.77000_11.40000~47.75350_11.37470');
  await pt.waitForSelector('#ergebnis:not([hidden])', { state: 'attached' });
  await pt.waitForTimeout(500);
  await pt.screenshot({ path: path.join(OUT, '5-telefon.png') });
  await pt.tap('#griff');
  await pt.waitForTimeout(400);
  pruef('Telefon: Blatt groß', await pt.evaluate(() => document.querySelector('#panel').classList.contains('gross')));
  await pt.screenshot({ path: path.join(OUT, '6-telefon-gross.png') });
  await pt.tap('#griff');
  await pt.waitForTimeout(400);
  await pt.screenshot({ path: path.join(OUT, '7-telefon-klein.png') });
  await pt.tap('#bKreuz');
  pruef('Telefon: Fadenkreuz über dem Blatt', await pt.evaluate(() => { const k = document.querySelector('#kreuzFeld').getBoundingClientRect(); return k.bottom < document.querySelector('#panel').getBoundingClientRect().top && k.left >= 0 && k.right <= innerWidth; }));
  await pt.screenshot({ path: path.join(OUT, '8-telefon-kreuz.png') });
  const blattStufe = async gross => { for (let i = 0; i < 4 && (await pt.evaluate(() => document.querySelector('#panel').classList.contains('gross'))) !== gross; i++) { await pt.tap('#griff'); await pt.waitForTimeout(400); } };
  await blattStufe(true);
  pruef('Telefon: großes Blatt blendet Fadenkreuz aus, nichts verdeckt', await pt.isHidden('#kreuzFeld'));
  await blattStufe(false);
  pruef('Telefon: kleineres Blatt zeigt Fadenkreuz wieder', await pt.isVisible('#kreuzFeld'));
  // Blatt ziehen: am Kopf (Titel) folgt es dem Finger und rastet ein; im Inhalt nach unten, wenn er oben steht
  const stufe = () => pt.evaluate(() => { const c = document.querySelector('#panel').classList; return c.contains('klein') ? 'klein' : c.contains('gross') ? 'gross' : 'mittel'; });
  const ziehen = async (sel, dy, schritte) => {
    const r = await pt.locator(sel).boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    await pt.mouse.move(x, y); await pt.mouse.down();
    for (let i = 1; i <= schritte; i++) { await pt.mouse.move(x, y + dy * i / schritte); await pt.waitForTimeout(16); }
    await pt.mouse.up(); await pt.waitForTimeout(400);
  };
  const zuStufe = async ziel => { for (let i = 0; i < 4 && await stufe() !== ziel; i++) { await pt.tap('#griff'); await pt.waitForTimeout(400); } };
  await zuStufe('mittel');
  await pt.mouse.move(195, 760);
  const hVor = await pt.evaluate(() => document.querySelector('#panel').getBoundingClientRect().height);
  {
    const r = await pt.locator('#seitenTitel').boundingBox();
    await pt.mouse.move(r.x + 5, r.y + 5); await pt.mouse.down(); await pt.mouse.move(r.x + 5, r.y + 65, { steps: 5 });
    const hMitte = await pt.evaluate(() => document.querySelector('#panel').getBoundingClientRect().height);
    pruef('Blatt folgt beim Ziehen dem Finger', Math.abs(hVor - 60 - hMitte) < 12, [hVor, hMitte]);
    await pt.mouse.up(); await pt.waitForTimeout(400);
  }
  pruef('Blatt: am Titel langsam ein Stück nach unten rastet wieder ein', ['mittel', 'klein'].includes(await stufe()) && await pt.evaluate(() => !document.querySelector('#panel').style.height), await stufe());
  await zuStufe('mittel');
  await ziehen('#seitenTitel', 250, 4);
  pruef('Blatt: am Titel nach unten ziehen klappt es zu', await stufe() === 'klein', await stufe());
  await pt.tap('#seitenTitel'); await pt.waitForTimeout(400);
  pruef('Blatt: Titel antippen klappt es wieder auf', await stufe() === 'mittel', await stufe());
  await ziehen('#seitenTitel', -320, 30);
  pruef('Blatt: am Titel nach oben ziehen macht es groß', await stufe() === 'gross', await stufe());
  // Wisch im Inhalt (Touch): steht er oben, klappt das Blatt eine Stufe zu; ist er gescrollt, scrollt er nur
  const wisch = (dy, scroll) => pt.evaluate(([dy, scroll]) => new Promise(fertig => {
    const el = document.querySelector('#panel .inhalt'); el.scrollTop = scroll;
    const ziel = document.querySelector('#ergebnisKopf') || el, r = el.getBoundingClientRect(), x = r.left + 100, y0 = r.top + 60;
    const t = y => new Touch({ identifier: 1, target: ziel, clientX: x, clientY: y });
    const send = (typ, y) => ziel.dispatchEvent(new TouchEvent(typ, { bubbles: true, cancelable: true, touches: typ === 'touchend' ? [] : [t(y)], changedTouches: [t(y)] }));
    send('touchstart', y0);
    let i = 0;
    const schritt = () => { i++; send('touchmove', y0 + dy * i / 6); if (i < 6) setTimeout(schritt, 16); else { send('touchend', y0 + dy); setTimeout(fertig, 400); } };
    setTimeout(schritt, 16);
  }), [dy, scroll]);
  await planReiter(pt, 'ueberblick');   // der längste Reiter: Inhalt lässt sich scrollen
  await wisch(260, 40);
  pruef('Blatt: Wisch im gescrollten Inhalt klappt nicht zu', await stufe() === 'gross', await stufe());
  await wisch(260, 0);
  pruef('Blatt: Wisch nach unten im Inhalt (oben) klappt eine Stufe zu', await stufe() === 'mittel', await stufe());
  await zuStufe('mittel');
  // Info-Fenster am Telefon: geht über dem Blatt auf, nicht dahinter (auch wenn knapp über dem Blatt angetippt)
  // (das Fadenkreuz ist hier noch an; mit ihm holt ein Tipp die Stelle unters Kreuz, darum kurz aus)
  await pt.evaluate(() => { document.querySelector('#bKreuz').click(); document.querySelector('#bInfo').click(); });
  await pt.waitForTimeout(500);
  {
    // knapp unter der Suche angetippt: das Fenster ginge nach oben unter die Suchleiste, die Karte muss es herunterschieben
    // (unter dem Info-Hinweis, der unter der Suche steht)
    const hinweisUnten = await pt.evaluate(() => document.querySelector('#infoHinweis').getBoundingClientRect().bottom);
    await pt.touchscreen.tap(150, hinweisUnten + 20);
    await pt.waitForSelector('.info-liste button', { timeout: 8000 });
    await pt.waitForTimeout(600);
    const lage = await pt.evaluate(() => { const p = document.querySelector('.leaflet-popup').getBoundingClientRect(); return { oben: p.top, unten: p.bottom,
      blatt: document.querySelector('#panel').getBoundingClientRect().top, suche: document.querySelector('#infoHinweis').getBoundingClientRect().bottom }; });
    pruef("Telefon: Info-Fenster über dem Blatt und unter Suche und Hinweis", lage.unten <= lage.blatt && lage.oben >= lage.suche, lage);
    await pt.evaluate(() => { document.querySelector('.leaflet-popup-close-button').click(); document.querySelector('#bInfoAus').click(); document.querySelector('#bKreuz').click(); });
    await pt.waitForTimeout(500);
  }
  // Runde mit Wunschlänge ab dem Start: vier Punkte (Start, zwei Ecken, Start), andere Richtung ändert die Ecken
  await pt.tap('#bKreuz');
  await blattStufe(false);
  const klick = sel => pt.evaluate(q => document.querySelector(q).click(), sel);
  await klick('#bMehr');
  await klick('#bRunde');
  pruef('Runde: Auswahl der Länge sichtbar', await pt.evaluate(() => !document.querySelector('#rundFeld').hidden));
  await pt.selectOption('#rundLaenge', '8');
  await klick('#bRundeLos');
  await pt.waitForFunction(() => !document.querySelector('#bRundeLos').disabled && document.querySelector('#meldung').textContent.includes('Runde'), null, { timeout: 15000 });
  const runde = await pt.evaluate(() => JSON.parse(localStorage.getItem('gug.entwurf')).wps);
  pruef('Runde: Start, zwei Ecken, zurück zum Start', runde.length === 4 && runde[0].lat === runde[3].lat && runde[0].lon === runde[3].lon &&
    Math.abs(runde[0].lat - 47.7535) < 1e-6, runde);
  pruef('Runde: Meldung mit Länge', /Runde: [\d,]+ km \(gewünscht 8(,0)? km\)/.test(await pt.textContent('#meldung')), await pt.textContent('#meldung'));
  await klick('#bRundeAnders');
  await pt.waitForFunction(() => !document.querySelector('#bRundeLos').disabled, null, { timeout: 15000 });
  const runde2 = await pt.evaluate(() => JSON.parse(localStorage.getItem('gug.entwurf')).wps);
  pruef('Runde: andere Richtung, gleicher Start', runde2.length === 4 && runde2[0].lat === runde[0].lat && (runde2[1].lat !== runde[1].lat || runde2[1].lon !== runde[1].lon));
  await klick('#bZurueck'); await pt.waitForTimeout(600);
  pruef('Runde: Rückgängig holt die vorige Runde zurück', JSON.stringify((await pt.evaluate(() => JSON.parse(localStorage.getItem('gug.entwurf')).wps))) === JSON.stringify(runde));
  // Höhenprofil antippen setzt eine Marke auf die Karte; am Touchscreen gibt es kein „Maus weg“, sie muss mit der Route gehen
  const profilMarkeDa = () => pt.evaluate(() => !!document.querySelector('#karte path[fill="#1f2a22"]'));
  await pt.evaluate(() => { const c = document.querySelector('#profil'), r = c.getBoundingClientRect();
    c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); });
  pruef('Telefon: Antippen des Profils zeigt die Stelle auf der Karte', await profilMarkeDa());
  await klick('#bNeu'); await pt.waitForTimeout(300);
  pruef('Telefon: „Neu“ nimmt die Marke vom Profil mit', !(await profilMarkeDa()));
  await klick('#bZurueck'); await pt.waitForTimeout(600);
  // während die Runde noch rechnet, „Neu“: die überholte Runde darf die neue (leere) Planung nicht überschreiben
  await pt.evaluate(() => { document.querySelector('#bRundeLos').click(); setTimeout(() => document.querySelector('#bNeu').click(), 30); });
  await pt.waitForFunction(() => !document.querySelector('#bRundeLos').disabled, null, { timeout: 15000 });
  await pt.waitForTimeout(800);
  pruef('Runde: „Neu“ während der Berechnung gewinnt', (await pt.evaluate(() => JSON.parse(localStorage.getItem('gug.entwurf')).wps.length)) === 0);
  // Ich: Sammlungen als Kacheln; Tagebuch gehört in der Leiste zu „Ich“
  await zuSeite(pt, 'ich');
  pruef('Ich: Touren (geplant und gegangen), Tagebuch, Reiseziele, Gipfelbuch', await pt.evaluate(() => [...document.querySelectorAll('.ich-liste [data-ziel]')].map(b => b.dataset.ziel).join()) === 'touren,tagebuch,ziele,gipfelbuch,fotos');
  await pt.tap('.ich-liste [data-ziel=tagebuch]'); await pt.waitForTimeout(200);
  pruef('Ich: Tagebuch öffnet, „Ich“ bleibt in der Leiste markiert', await pt.evaluate(() => document.querySelector('section[data-reiter=tagebuch]').classList.contains('an') &&
    document.querySelector('#leiste [data-reiter=ich]').classList.contains('an')));
  pruef('Leiste: Karte, Entdecken, Planen, Unterwegs, Ich', await pt.evaluate(() => [...document.querySelectorAll('#leiste button')].map(b => b.dataset.reiter).join()) === 'karte,entdecken,planen,unterwegs,ich');
  pruef('Leiste: aria-current wandert mit (Ich)', (await pt.getAttribute('#leiste [data-reiter=ich]', 'aria-current')) === 'page' && (await pt.$$('#leiste [aria-current]')).length === 1);
  // Kartennachweis am Telefon: eine Zeile, „OpenStreetMap“ sichtbar; Antippen klappt ihn auf, ohne einen Punkt zu setzen
  const nachweis = () => pt.evaluate(() => { const a = document.querySelector('.leaflet-control-attribution'), r = a.getBoundingClientRect(); return { h: r.height, offen: a.classList.contains('offen'), text: a.textContent }; });
  const nw1 = await nachweis();
  pruef('Telefon: Kartennachweis einzeilig, beginnt mit den OSM-Kartendaten', nw1.h < 24 && !nw1.offen && /^Kartendaten © OpenStreetMap-Mitwirkende/.test(nw1.text), nw1);
  const wpVor = (await pt.$$('.wp')).length;
  await pt.tap('.leaflet-control-attribution'); await pt.waitForTimeout(200);
  const nw2 = await nachweis();
  pruef('Telefon: Antippen klappt den Nachweis auf, setzt keinen Punkt', nw2.offen && nw2.h > nw1.h && (await pt.$$('.wp')).length === wpVor, nw2);
  // leere Planung am Telefon: Einstiege im halb offenen Blatt; „Stadtrundgang“ schaltet die Stadt ein und führt zu Entdecken
  await pt.reload(); await pt.waitForTimeout(500);
  pruef('Telefon: Start ohne Route mit der reinen Karte', await pt.evaluate(() => document.body.classList.contains('ohneBlatt') &&
    document.querySelector('#leiste [data-reiter=karte]').classList.contains('an')) && await pt.isHidden('#eRunde'));
  await pt.screenshot({ path: path.join(OUT, '7b-telefon-start.png') });
  // Unterwegs ohne Route: Knöpfe zu Planen und zu den Touren; Erklärtexte stehen gesammelt unter Menü › Info
  await zuSeite(pt, 'unterwegs');
  pruef('Telefon: Unterwegs ohne Route mit Knöpfen zu Planen und Touren, ohne Erklärtext oben', await pt.isVisible('#uZuPlanen') && await pt.isVisible('#uZuTouren') &&
    await pt.isHidden('#unterwegsHinweis') && await pt.isHidden('#bNavi'));
  await pt.tap('#uZuTouren'); await pt.waitForTimeout(200);
  pruef('Telefon: „Tour öffnen“ führt zu den Touren', await pt.evaluate(() => document.querySelector('section[data-reiter=touren]').classList.contains('an')));
  await zuSeite(pt, 'unterwegs');
  await pt.tap('#uZuPlanen'); await pt.waitForTimeout(200);
  pruef('Telefon: „Route planen“ führt zu Planen', await pt.evaluate(() => document.querySelector('section[data-reiter=planen]').classList.contains('an')));
  await zuSeite(pt, 'info');
  pruef('Info: Erklärtexte der Bereiche gesammelt', await pt.isVisible('#unterwegsHinweis') && (await pt.textContent('.info-bereiche')).includes('Gipfelbuch') &&
    (await pt.textContent('.info-bereiche')).includes('Reisetagebuch'));
  await pt.keyboard.press('Escape').catch(() => {});
  await pt.reload(); await pt.waitForTimeout(500);
  // auf der reinen Karte planen: Start antippen meldet sich, mit dem Ziel geht es zum Planen mit dem Ergebnis
  const kk = await (await pt.$('#karte')).boundingBox();
  // mit dem Finger setzt erst langes Drücken einen Punkt (ein kurzer Tipp nur den Hinweis)
  const cdp = await tel.newCDPSession(pt);
  const halten = async (x, y, ms) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: kk.x + x, y: kk.y + y }] });
    await pt.waitForTimeout(ms);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await pt.waitForTimeout(250);
  };
  pruef('Telefon: Hinweis nennt langes Drücken', (await pt.textContent('#leerHinweis')).includes('Lange auf die Karte drücken'), await pt.textContent('#leerHinweis'));
  await pt.tap('#karte', { position: { x: kk.width * 0.35, y: kk.height * 0.45 } }); await pt.waitForTimeout(250);
  pruef('Telefon: kurzer Tipp setzt keinen Punkt, sagt, wie es geht', (await pt.$$('.wp')).length === 0 && (await pt.textContent('#meldung')).includes('länger'), await pt.textContent('#meldung'));
  await halten(kk.width * 0.35, kk.height * 0.45, 250);
  pruef('Telefon: zu kurz gedrückt setzt keinen Punkt', (await pt.$$('.wp')).length === 0);
  await halten(kk.width * 0.35, kk.height * 0.45, 800);
  pruef('Telefon: Start auf der reinen Karte (lange gedrückt) wird gemeldet', (await pt.$$('.wp')).length === 1 && (await pt.textContent('#meldung')).includes('Start gesetzt'), await pt.textContent('#meldung'));
  await halten(kk.width * 0.6, kk.height * 0.3, 800);
  await pt.waitForSelector('#ergebnis:not([hidden])', { state: 'attached', timeout: 8000 });
  // das Blatt öffnet sich animiert (in GitHub Actions langsamer): auf den Zustand warten, nicht auf einen Zeitpunkt
  const planOffen = () => !document.body.classList.contains('ohneBlatt') && document.querySelector('section[data-reiter=planen]').classList.contains('an') &&
    /^[\d,]+ k?m · /.test(document.getElementById('kopfZahlen').textContent);   // kurze Route: „960 m“, sonst „1,2 km“
  await pt.waitForFunction(planOffen, null, { timeout: 8000 }).catch(() => {});
  await pt.waitForSelector('#planReiter', { state: 'visible', timeout: 5000 }).catch(() => {});
  pruef('Telefon: erste Route auf der Karte öffnet Planen', await pt.evaluate(planOffen) && await pt.isVisible('#planReiter'),
    await pt.evaluate(() => ({ ohneBlatt: document.body.classList.contains('ohneBlatt'), wps: document.querySelectorAll('.wp').length,
      planen: document.querySelector('section[data-reiter=planen]').classList.contains('an'), kopf: document.getElementById('kopfZahlen').textContent,
      blatt: document.getElementById('panel').className })));
  // Tourseite am Telefon: speichern, in der Liste antippen
  await klick('#bSpeichern'); await zuSeite(pt, 'touren');
  await pt.tap('#tourliste li >> nth=0'); await pt.waitForTimeout(400);
  pruef('Telefon: Tour antippen öffnet die Tourseite mit „▶ Los“', await pt.isVisible('#tLos') && (await pt.$$('#tourZahlen .zahl')).length === 6);
  await pt.screenshot({ path: path.join(OUT, '7c-telefon-tour.png') });
  await zuSeite(pt, 'ich'); await pt.waitForTimeout(200);
  await pt.screenshot({ path: path.join(OUT, '7d-telefon-ich.png') });
  await zuSeite(pt, 'planen');
  await klick('#bNeu'); await pt.waitForTimeout(300);
  pruef('Telefon: Planen ohne Route: Aufzeichnen in der Aktionsleiste, ohne Stadtrundgang', await pt.isVisible('#aktionen #eAufz') && !(await pt.$('#eStadt')));
  await klick('#eAufz'); await pt.waitForTimeout(200);
  pruef('Einstieg „Aufzeichnen“ führt zu Unterwegs', await pt.evaluate(() => document.querySelector('section[data-reiter=unterwegs]').classList.contains('an')) && await pt.isVisible('#bAufz'));
  pruef('Telefon: keine Fehler', telFehler.length === 0, telFehler);

  // ---------- Tourlisten suchen, sortieren, nach Art filtern; Stopps umsortieren ----------
  const fc = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  await dienste(fc);
  const testTour = (id, name, profil, km, hm, tage) => ({ id, name, datum: new Date(Date.now() - tage * 864e5).toISOString(), profil, tempo: 1, art: 'plan',
    modus: profil === 'stadt' ? 'stadt' : 'berg', wps: [[47.75, 11.37], [47.76, 11.38]], stuecke: null, spur: [[47.75, 11.37, 600], [47.76, 11.38, 650]], kurz: { laenge: km * 1000, auf: hm, ab: hm, zeit: 1 } });
  await fc.addInitScript(l => { if (!localStorage.getItem('gug.touren')) localStorage.setItem('gug.touren', l); }, JSON.stringify([
    testTour('t1', 'Herzogstand', 'wandern', 9, 900, 1), testTour('t2', 'Abendlauf am See', 'laufen', 6, 40, 3), testTour('t3', 'Altstadt Verona', 'stadt', 4, 30, 2), testTour('t4', 'Zur Tutzinger Hütte', 'wandern', 14, 1100, 5)]));
  const pf = await fc.newPage();
  const pfFehler = [];
  pf.on('pageerror', e => pfFehler.push(e.message));
  await pf.goto(url);
  await zuSeite(pf, 'touren');
  const tnamen = () => pf.$$eval('#tourliste li .oeffnen', l => l.map(x => x.childNodes[0].textContent));
  pruef('Tourliste: Suche und Sortierung ab drei Touren', await pf.isVisible('[data-liste=tourliste] .tf-suche') && (await tnamen()).length === 4);
  pruef('Tourliste: neueste zuerst', (await tnamen())[0] === 'Herzogstand', await tnamen());
  await pf.fill('[data-liste=tourliste] .tf-suche', 'hütte');
  pruef('Tourliste: Suche nach Name (ohne Groß und klein)', JSON.stringify(await tnamen()) === '["Zur Tutzinger Hütte"]', await tnamen());
  await pf.fill('[data-liste=tourliste] .tf-suche', 'gibtsnicht');
  pruef('Tourliste: nichts gefunden sagt es', (await pf.textContent('#tourliste')).includes('Keine Tour passt'));
  await pf.fill('[data-liste=tourliste] .tf-suche', '');
  await pf.selectOption('[data-liste=tourliste] .tf-sort', 'lang');
  pruef('Tourliste: längste zuerst', JSON.stringify(await tnamen()) === '["Zur Tutzinger Hütte","Herzogstand","Abendlauf am See","Altstadt Verona"]', await tnamen());
  await pf.selectOption('[data-liste=tourliste] .tf-sort', 'hm');
  pruef('Tourliste: meiste Höhenmeter zuerst', (await tnamen())[0] === 'Zur Tutzinger Hütte' && (await tnamen())[3] === 'Altstadt Verona', await tnamen());
  await pf.selectOption('[data-liste=tourliste] .tf-art', 'laufen');
  pruef('Tourliste: nur Laufen', JSON.stringify(await tnamen()) === '["Abendlauf am See"]', await tnamen());
  await pf.selectOption('[data-liste=tourliste] .tf-art', 'stadt');
  pruef('Tourliste: nur Stadt', JSON.stringify(await tnamen()) === '["Altstadt Verona"]', await tnamen());
  await pf.selectOption('[data-liste=tourliste] .tf-art', '');
  await pf.selectOption('[data-liste=tourliste] .tf-familie', '8-400');
  pruef('Tourliste: Familie bis 8 km und 400 Hm', JSON.stringify(await tnamen()) === '["Abendlauf am See","Altstadt Verona"]', await tnamen());
  pruef('Tourliste: Familien-Grenze gemerkt', await pf.evaluate(() => JSON.parse(localStorage.getItem('gug.familie')) === '8-400'));
  await pf.selectOption('[data-liste=tourliste] .tf-familie', '');
  pruef('Gegangene: ohne Touren keine Suchleiste', await pf.evaluate(() => document.querySelector('[data-liste=gangliste]').hidden));
  // Stopps umsortieren: ▲▼ an Zwischenpunkten und Ziel, nicht am Start; Rückgängig holt die alte Reihenfolge
  await pf.evaluate(() => { location.hash = '#tour-wandern-47.75350_11.37470~47.76000_11.38000~47.77000_11.40000~47.78000_11.41000'; });
  await zuSeite(pf, 'planen');
  await pf.waitForSelector('#ergebnis:not([hidden])', { state: 'attached' });
  const treihe = () => pf.evaluate(() => JSON.parse(localStorage.getItem('gug.entwurf')).wps.map(w => w.lat));
  const tvorher = await treihe();
  pruef('Stopps: Liste auch am Berg ab drei Punkten, mit ▲▼', (await pf.$$('#stopps .stopp')).length === 4 && (await pf.$$('#stopps .stopp:nth-child(1) .schieben')).length === 0 &&
    (await pf.$$('#stopps .stopp:nth-child(2) .schieben')).length === 2 && await pf.isDisabled('#stopps .stopp:nth-child(2) .schieben >> nth=0') && await pf.isDisabled('#stopps .stopp:nth-child(4) .schieben >> nth=1'));
  await planReiter(pf, 'route'); await pf.click('#stopps .stopp:nth-child(2) .schieben >> nth=1');
  await pf.waitForFunction(v => JSON.parse(localStorage.getItem('gug.entwurf')).wps[1].lat !== v, tvorher[1], { timeout: 8000 });
  pruef('Stopps: ▼ tauscht mit dem nächsten', JSON.stringify(await treihe()) === JSON.stringify([tvorher[0], tvorher[2], tvorher[1], tvorher[3]]), await treihe());
  await planReiter(pf, 'route'); await pf.click('#stopps .stopp:nth-child(4) .schieben >> nth=0');
  await pf.waitForFunction(v => JSON.parse(localStorage.getItem('gug.entwurf')).wps[3].lat !== v, tvorher[3], { timeout: 8000 });
  pruef('Stopps: ▲ holt das Ziel nach vorn', JSON.stringify(await treihe()) === JSON.stringify([tvorher[0], tvorher[2], tvorher[3], tvorher[1]]), await treihe());
  await pf.click('#bZurueck'); await pf.click('#bZurueck');
  await pf.waitForFunction(v => JSON.stringify(JSON.parse(localStorage.getItem('gug.entwurf')).wps.map(w => w.lat)) === v, JSON.stringify(tvorher), { timeout: 8000 }).catch(() => {});
  pruef('Stopps: Rückgängig holt die alte Reihenfolge', JSON.stringify(await treihe()) === JSON.stringify(tvorher), await treihe());
  // Ziehen am Griff ≡: den zweiten Stopp unter den dritten ziehen
  await planReiter(pf, 'route');
  pruef('Stopps: Griff zum Ziehen nur an verschiebbaren Zeilen', (await pf.$$('#stopps .stopp .griff')).length === 3 && (await pf.$$('#stopps .stopp:nth-child(1) .griff')).length === 0);
  {
    const g = await pf.$('#stopps .stopp:nth-child(2) .griff'), gb = await g.boundingBox();
    const z3 = await (await pf.$('#stopps .stopp:nth-child(3)')).boundingBox();
    await pf.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await pf.mouse.down();
    await pf.mouse.move(gb.x + gb.width / 2, z3.y + z3.height * 0.8, { steps: 6 });
    const markiert = await pf.$$('#stopps .stopp.ziel-unter');
    await pf.mouse.up();
    await pf.waitForFunction(v => JSON.parse(localStorage.getItem('gug.entwurf')).wps[1].lat !== v, tvorher[1], { timeout: 8000 }).catch(() => {});
    pruef('Stopps: Ziehen am Griff verschiebt den Stopp (mit Linie, wo er landet)', markiert.length === 1 && JSON.stringify(await treihe()) === JSON.stringify([tvorher[0], tvorher[2], tvorher[1], tvorher[3]]), await treihe());
  }
  // Ziehen an den unteren Rand des Blatts: der Inhalt scrollt mit, die Zeile bleibt am Finger; danach Rückgängig
  {
    const vp = pf.viewportSize();
    await pf.setViewportSize({ width: vp.width, height: 520 });
    await planReiter(pf, 'route');
    const box = await pf.$('#panel .inhalt');
    await pf.evaluate(() => { const b = document.querySelector('#panel .inhalt'); b.scrollTop = 0; document.querySelector('#stopps').scrollIntoView({ block: 'start' }); b.scrollTop -= 20; });
    const reiheVor = JSON.stringify(await treihe());
    const s0 = await box.evaluate(b => b.scrollTop), kann = await box.evaluate(b => b.scrollHeight - b.clientHeight - b.scrollTop);
    const g = await pf.$('#stopps .stopp:nth-child(2) .griff'), gb = await g.boundingBox(), bb = await box.boundingBox();
    await pf.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await pf.mouse.down();
    await pf.mouse.move(gb.x + gb.width / 2, bb.y + bb.height - 6, { steps: 8 });
    await pf.waitForTimeout(400);
    const s1 = await box.evaluate(b => b.scrollTop);
    const amFinger = await pf.evaluate(y => { const z = document.querySelector('#stopps .stopp.zieht'); if (!z) return false; const r = z.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - y) < 40; }, bb.y + bb.height - 6);
    // lange am Rand halten: höchstens bis zum Ende des Inhalts, nicht ins Leere (die verschobene Zeile darf es nicht verlängern)
    await pf.waitForTimeout(1500);
    const s2 = await box.evaluate(b => b.scrollTop);
    await pf.mouse.up();
    const rv = JSON.parse(reiheVor);
    await pf.waitForFunction(v => JSON.stringify(JSON.parse(localStorage.getItem('gug.entwurf')).wps.map(w => w.lat)) !== v, reiheVor, { timeout: 8000 }).catch(() => {});
    pruef('Stopps: Ziehen am unteren Rand scrollt mit, Zeile bleibt am Finger', kann > 10 && s1 > s0 && amFinger, { kann, s0, s1, amFinger });
    pruef('Stopps: am Rand gehalten scrollt es nur bis zum Ende', s2 <= s0 + kann + 2, { s0, kann, s2 });
    const nachher = await treihe();
    pruef('Stopps: nach dem Mitscrollen landet der Stopp am Ende', JSON.stringify(nachher) === JSON.stringify([rv[0], rv[2], rv[3], rv[1]]), nachher);
    if (JSON.stringify(nachher) !== reiheVor) {   // nur zurücknehmen, was dieser Block verschoben hat
      await pf.click('#bZurueck');
      await pf.waitForFunction(v => JSON.stringify(JSON.parse(localStorage.getItem('gug.entwurf')).wps.map(w => w.lat)) === v, reiheVor, { timeout: 8000 }).catch(() => {});
    }
    pruef('Stopps: Rückgängig nach dem Ziehen', JSON.stringify(await treihe()) === reiheVor, await treihe());
    await box.evaluate(b => { b.scrollTop = 0; });
    await pf.setViewportSize(vp);
  }
  // Punkt entfernen meldet sich mit „Rückgängig“ in der Meldung
  await planReiter(pf, 'route');
  await pf.evaluate(() => document.querySelectorAll('.wp')[1].click());
  await pf.waitForSelector('.leaflet-popup button:has-text("Punkt entfernen")', { timeout: 5000 });
  await pf.evaluate(() => [...document.querySelectorAll('.leaflet-popup button')].find(b => b.textContent.includes('Punkt entfernen')).click());
  await pf.waitForSelector('#meldung button', { timeout: 3000 }).catch(() => {});
  pruef('Meldung: „entfernt.“ mit Knopf Rückgängig', (await pf.textContent('#meldung')).includes('entfernt.') && (await pf.textContent('#meldung button')) === '↶ Rückgängig' &&
    (await treihe()).length === 3, await pf.textContent('#meldung'));
  await pf.click('#meldung button');
  await pf.waitForFunction(() => JSON.parse(localStorage.getItem('gug.entwurf')).wps.length === 4, null, { timeout: 8000 }).catch(() => {});
  pruef('Meldung: Rückgängig holt den Punkt zurück, Meldung weg', (await treihe()).length === 4 && !(await pf.textContent('#meldung')).includes('entfernt'), await treihe());
  // Wanderwege in der Nähe: markierte Routen (Overpass hier nachgebildet), Verlauf zeigen, als Tour übernehmen
  const wegeRoute = async r => {
    const q = decodeURIComponent((r.request().postData() || '').replace(/^data=/, ''));
    const json = b => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(b) });
    // langsam wie Overpass in den Bergen, damit die Ladeanzeige erscheint
    if (/"route"~/.test(q)) await new Promise(x => setTimeout(x, 1200));
    if (/"route"~/.test(q)) return json({ elements: [
      { type: 'relation', id: 901, center: { lat: 47.756, lon: 11.378 }, tags: { route: 'hiking', name: 'Seerundweg', network: 'lwn', roundtrip: 'yes', distance: '3' } },
      { type: 'relation', id: 902, center: { lat: 47.80, lon: 11.40 }, tags: { route: 'hiking', name: 'Maximiliansweg', network: 'nwn' } }] });
    if (/relation\(901\)/.test(q)) return json({ elements: [{ type: 'relation', id: 901, members: [
      { type: 'way', role: '', geometry: [{ lat: 47.7535, lon: 11.3747 }, { lat: 47.7560, lon: 11.3790 }] },
      { type: 'way', role: '', geometry: [{ lat: 47.7590, lon: 11.3820 }, { lat: 47.7560, lon: 11.3790 }] }] }] });
    return r.fallback();
  };
  await pf.route(/overpass-api\.de/, wegeRoute);
  await zuSeite(pf, 'entdecken');
  pruef('Ladeanzeige: ohne Anfrage unsichtbar', await pf.isHidden('#ladeZeichen'));
  await pf.click('#bWege');
  await pf.waitForTimeout(700);
  pruef('Ladeanzeige: bei langer Anfrage das Logo mit Wanderer', await pf.isVisible('#ladeZeichen') && await pf.isVisible('#ladeZeichen .wanderer') &&
    await pf.evaluate(() => !document.querySelector('#ladeZeichen [id="gugRund"]') && !!document.querySelector('#ladeZeichen #gugRundL')));
  await pf.screenshot({ path: path.join(OUT, '12-ladeanzeige.png'), clip: { x: 300, y: 40, width: 700, height: 140 } });
  pruef('Ladeanzeige: im Logo oben kein Wanderer', await pf.isHidden('#logo .wanderer'));
  await pf.waitForSelector('#wegeListe li', { timeout: 8000 }).catch(() => {});
  pruef('Ladeanzeige: nach der Antwort wieder weg', await pf.isHidden('#ladeZeichen'));
  const wege = await pf.$$eval('#wegeListe li', l => l.map(x => x.textContent));
  pruef('Wanderwege: Liste mit Länge, Rundweg, Fernweg zuletzt', wege.length === 2 && /Seerundweg.*3 km · Rundweg · örtlich/.test(wege[0]) && wege[1].includes('Maximiliansweg'), wege);
  pruef('Wanderwege: Waymarked Trails überlastet, dann Overpass', (await pf.textContent('#wegeStatus')).includes('über Overpass'), await pf.textContent('#wegeStatus'));
  await pf.click('#wegeListe li >> nth=0');
  await pf.waitForFunction(() => /Seerundweg“: /.test(document.getElementById('wegeStatus').textContent), null, { timeout: 8000 }).catch(() => {});
  pruef('Wanderwege: Antippen zeigt den Verlauf mit Länge', /„Seerundweg“: [\d,]+ (m|km)\./.test(await pf.textContent('#wegeStatus')), await pf.textContent('#wegeStatus'));
  await pf.click('#wegeListe li >> nth=0 >> button');
  await pf.waitForFunction(() => document.querySelector('section[data-reiter=tour]').classList.contains('an') && document.getElementById('tourName').textContent === 'Seerundweg', null, { timeout: 8000 }).catch(() => {});
  pruef('Wanderwege: „＋ Tour“ speichert unter „Geplant“ mit Herkunft', (await pf.textContent('#tourArt')).includes('aus OpenStreetMap') &&
    await pf.evaluate(() => JSON.parse(localStorage.getItem('gug.touren')).some(t => t.name === 'Seerundweg' && t.art === 'spur' && t.spur.length === 3 && t.spur.every(p => p[2] != null))), await pf.textContent('#tourArt'));
  await pf.unroute(/overpass-api\.de/, wegeRoute);
  // erste Quelle Waymarked Trails (Liste nach Ausschnitt in Web-Mercator-Metern), Verlauf weiter über Overpass
  let wmtUrl = '';
  const wmtRoute = r => { wmtUrl = r.request().url(); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ results: [{ type: 'relation', id: 905, name: 'Maximiliansweg', group: 'NAT' }, { type: 'relation', id: 906, name: 'Rund um den Rabenkopf', group: 'LOC', ref: 'R4' }] }) }); };
  await pf.route(/hiking\.waymarkedtrails\.org\/api/, wmtRoute);
  await zuSeite(pf, 'entdecken');
  await pf.click('#bWege');
  await pf.waitForFunction(() => /über Waymarked Trails/.test(document.getElementById('wegeStatus').textContent), null, { timeout: 8000 }).catch(() => {});
  const wegeW = await pf.$$eval('#wegeListe li', l => l.map(x => x.textContent));
  pruef('Wanderwege: zuerst Waymarked Trails, örtliche vor Fernwegen', wegeW.length === 2 && wegeW[0].includes('Rund um den Rabenkopf') && wegeW[0].includes('Nr. R4') && wegeW[1].includes('Fernwanderweg') &&
    /\/list\/by_area\?bbox=\d+,\d+,\d+,\d+&limit=60/.test(wmtUrl), [wegeW, wmtUrl]);
  await pf.unroute(/hiking\.waymarkedtrails\.org\/api/, wmtRoute);
  // MTB-Routen: eigene Schnittstelle bei Waymarked Trails, „＋ Tour“ speichert als Fahrrad
  let mtbUrl = '';
  let gpxGeholt = '';
  const mtbRoute = r => {
    if (/\/geometry\/gpx$/.test(r.request().url())) {
      gpxGeholt = r.request().url();
      return r.fulfill({ status: 200, contentType: 'application/gpx+xml', headers: { 'Access-Control-Allow-Origin': '*' }, body: '<?xml version="1.0"?><gpx><trk><trkseg>' +
        [[47.7535, 11.3747], [47.7550, 11.3770], [47.7560, 11.3790], [47.7590, 11.3820]].map(([a, b]) => '<trkpt lat="' + a + '" lon="' + b + '"/>').join('') + '</trkseg></trk></gpx>' });
    }
    mtbUrl = r.request().url(); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ results: [{ type: 'relation', id: 905, name: 'Bike-Transalp', group: 'NAT' }, { type: 'relation', id: 909, name: 'MTB-Runde Rabenkopf', group: 'LOC' }] }) });
  };
  await pf.route(/mtb\.waymarkedtrails\.org\/api/, mtbRoute);
  await pf.route(/overpass-api\.de/, wegeRoute);
  await pf.selectOption('#wegeArt', 'mtb');
  pruef('MTB-Routen: Knopf und Hinweis passen zur Art', (await pf.textContent('#bWege')) === 'MTB-Routen suchen' && (await pf.textContent('#wegeStatus')).includes('keine einzelnen Singletrails'), await pf.textContent('#bWege'));
  await pf.click('#bWege');
  await pf.waitForFunction(() => /MTB-Routen \(OpenStreetMap, über Waymarked Trails/.test(document.getElementById('wegeStatus').textContent), null, { timeout: 8000 }).catch(() => {});
  const mtb = await pf.$$eval('#wegeListe li', l => l.map(x => x.textContent));
  pruef('MTB-Routen: Liste von mtb.waymarkedtrails.org, örtliche vor nationalen', mtb.length === 2 && mtb[0].startsWith('🚵') && mtb[0].includes('MTB-Runde Rabenkopf') && mtb[1].includes('national') &&
    /mtb\.waymarkedtrails\.org\/api\/v1\/list\/by_area\?bbox=/.test(mtbUrl), [mtb, mtbUrl]);
  await pf.click('#wegeListe li >> nth=0 >> button');
  await pf.waitForFunction(() => (JSON.parse(localStorage.getItem('gug.touren')) || []).some(t => t.name === 'MTB-Runde Rabenkopf'), null, { timeout: 8000 }).catch(() => {});
  pruef('MTB-Routen: „＋ Tour“ speichert als Fahrrad', await pf.evaluate(() => JSON.parse(localStorage.getItem('gug.touren')).some(t => t.name === 'MTB-Runde Rabenkopf' && t.profil === 'rad' && t.quelle === 'OpenStreetMap')));
  pruef('Wege in der Nähe: Verlauf als GPX von Waymarked Trails (4 Punkte statt der 3 von Overpass)', /mtb\.waymarkedtrails\.org\/api\/v1\/details\/relation\/909\/geometry\/gpx$/.test(gpxGeholt) &&
    await pf.evaluate(() => JSON.parse(localStorage.getItem('gug.touren')).find(t => t.name === 'MTB-Runde Rabenkopf').spur.length === 4), gpxGeholt);
  await pf.unroute(/mtb\.waymarkedtrails\.org\/api/, mtbRoute);
  await pf.unroute(/overpass-api\.de/, wegeRoute);
  await zuSeite(pf, 'entdecken');
  await pf.selectOption('#wegeArt', 'wandern');
  // Ordner (Bibliothek): anlegen, Tour einsortieren, filtern, umbenennen, löschen (die Touren bleiben)
  await zuSeite(pf, 'touren');
  pf.once('dialog', d => d.accept('Karwendel'));
  await pf.click('#ordnerGeplant button:has-text("＋ Ordner")');
  await pf.waitForTimeout(200);
  pruef('Ordner: neuer Ordner gewählt, Liste leer mit Hinweis', (await pf.textContent('#ordnerGeplant button.an')) === 'Karwendel (0)' &&
    (await pf.textContent('#tourliste')).includes('Im Ordner „Karwendel“ liegt hier noch nichts'), await pf.textContent('#ordnerGeplant'));
  await pf.click('#ordnerGeplant button:has-text("Alle")');
  await pf.click('#tourliste li:has-text("Seerundweg") .oeffnen');
  await pf.waitForSelector('#tourOrdner', { state: 'visible', timeout: 8000 }).catch(() => {});
  await pf.selectOption('#tourOrdner', 'Karwendel');
  await pf.waitForTimeout(200);
  // Farbe des Ordners auf der offenen Route und als Marke auf der Karte
  const ordnerFarbe = await pf.evaluate(() => getComputedStyle(document.querySelector('#ordnerGeplant [data-ordner="Karwendel"] .ordner-farbe')).backgroundColor);
  const linienFarben = await pf.$$eval('.leaflet-overlay-pane path', l => l.map(p => p.getAttribute('stroke')));
  pruef('Ordner-Farbe: Marke auf der Karte und Route in der Farbe des Ordners', await pf.isVisible('#ordnerMarke') && (await pf.textContent('#ordnerMarke')) === 'Karwendel' &&
    linienFarben.includes(await pf.evaluate(() => JSON.parse(localStorage.getItem('gug.ordnerFarben')).Karwendel)), [ordnerFarbe, linienFarben, await pf.textContent('#ordnerMarke')]);
  await zuSeite(pf, 'touren');
  pruef('Ordner: Liste zeigt den Ordner an der Tour', (await pf.textContent('#tourliste li:has-text("Seerundweg")')).includes('Karwendel'), await pf.textContent('#tourliste'));
  await pf.click('#ordnerGeplant button:has-text("Karwendel")');
  const imOrdner = await pf.$$eval('#tourliste li[data-tour]', l => l.map(x => x.textContent));
  pruef('Ordner: gewählt zeigt nur seine Touren', imOrdner.length === 1 && imOrdner[0].includes('Seerundweg') && (await pf.textContent('#ordnerGeplant button.an')) === 'Karwendel (1)', imOrdner);
  // andere Farbe wählen: gespeichert, Route zieht mit
  await pf.click('#ordnerGeplant .farbknopf[title="Farbe #ad1457"]');
  await pf.waitForTimeout(200);
  await pf.screenshot({ path: path.join(OUT, '41-ordner-farbe.png') });
  pruef('Ordner-Farbe: gewählt, gespeichert, Route in der neuen Farbe', await pf.evaluate(() => JSON.parse(localStorage.getItem('gug.ordnerFarben')).Karwendel === '#ad1457') &&
    (await pf.$$eval('.leaflet-overlay-pane path', l => l.map(p => p.getAttribute('stroke')))).includes('#ad1457') && await pf.isVisible('#ordnerGeplant .farbknopf.an[title="Farbe #ad1457"]'));
  pf.once('dialog', d => d.accept('Karwendel Nord'));
  await pf.click('#ordnerGeplant button[title="Ordner umbenennen"]');
  await pf.waitForTimeout(200);
  pruef('Ordner: umbenannt, Tour und Farbe ziehen mit', (await pf.textContent('#ordnerGeplant button.an')) === 'Karwendel Nord (1)' &&
    await pf.evaluate(() => JSON.parse(localStorage.getItem('gug.ordnerFarben'))['Karwendel Nord'] === '#ad1457') &&
    await pf.evaluate(() => JSON.parse(localStorage.getItem('gug.touren')).find(t => t.name === 'Seerundweg').ordner === 'Karwendel Nord'), await pf.textContent('#ordnerGeplant'));
  pf.once('dialog', d => d.accept());
  await pf.click('#ordnerGeplant button[title^="Ordner löschen"]');
  await pf.waitForTimeout(200);
  pruef('Ordner: gelöscht, die Tour bleibt ohne Ordner, Marke weg', !(await pf.textContent('#ordnerGeplant')).includes('Karwendel') && await pf.isHidden('#ordnerMarke') &&
    await pf.evaluate(() => { const t = JSON.parse(localStorage.getItem('gug.touren')).find(x => x.name === 'Seerundweg'); return !!t && !t.ordner; }), await pf.textContent('#ordnerGeplant'));
  // direkt aus der Liste: 📁 an der Tour, „＋ Neuer Ordner …“ legt an und sortiert ein
  pf.once('dialog', d => d.accept('Mit Kind'));
  await pf.selectOption('#tourliste li:has-text("MTB-Runde Rabenkopf") .ordner-knopf', '__neu__');
  await pf.waitForTimeout(200);
  pruef('Ordner aus der Liste: neuer Ordner, Tour liegt drin, Knopf zeigt wieder 📁', await pf.evaluate(() => JSON.parse(localStorage.getItem('gug.touren')).find(t => t.name === 'MTB-Runde Rabenkopf').ordner === 'Mit Kind') &&
    (await pf.textContent('#ordnerGeplant')).includes('Mit Kind (1)') && (await pf.inputValue('#tourliste li:has-text("MTB-Runde Rabenkopf") .ordner-knopf')) === '__halt__', await pf.textContent('#ordnerGeplant'));
  await pf.selectOption('#tourliste li:has-text("Seerundweg") .ordner-knopf', 'Mit Kind');
  await pf.waitForTimeout(200);
  await pf.screenshot({ path: path.join(OUT, '43-ordner-liste.png'), clip: { x: 0, y: 150, width: 440, height: 380 } });
  pruef('Ordner aus der Liste: vorhandenen Ordner wählen', (await pf.textContent('#ordnerGeplant')).includes('Mit Kind (2)'), await pf.textContent('#ordnerGeplant'));
  // in Planen neben dem Namen: zeigt den Ordner der offenen Tour, Ändern legt sie um
  await pf.click('#tourliste li:has-text("Seerundweg") .oeffnen');
  await pf.waitForTimeout(300);
  await pf.click('#tBearbeiten');
  await pf.waitForSelector('#planOrdner', { state: 'visible', timeout: 8000 }).catch(() => {});
  pruef('Ordner in Planen: Auswahl neben dem Namen zeigt den Ordner der Tour', (await pf.inputValue('#planOrdner')) === 'Mit Kind', await pf.inputValue('#planOrdner'));
  await pf.selectOption('#planOrdner', '');
  await pf.waitForTimeout(200);
  pruef('Ordner in Planen: „Kein Ordner“ nimmt die Tour heraus', await pf.evaluate(() => !JSON.parse(localStorage.getItem('gug.touren')).find(t => t.name === 'Seerundweg').ordner));
  await zuSeite(pf, 'entdecken');
  // überlasteter Dienst: kurze Meldung statt der Fehlerseite des Servers
  const vollRoute = r => r.fulfill({ status: 504, contentType: 'text/html', body: '# 502 Gateway Timeout This Overpass API server is currently at capacity. All query workers are busy.' });
  await pf.route(/overpass-api\.de|overpass\.private\.coffee/, vollRoute);
  await pf.click('#bWege');
  await pf.waitForFunction(() => /nicht abrufbar/.test(document.getElementById('wegeStatus').textContent), null, { timeout: 8000 }).catch(() => {});
  pruef('Wanderwege: Überlast verständlich gemeldet', /Dienst gerade überlastet \(alle Server belegt\), bitte in ein paar Minuten noch einmal/.test(await pf.textContent('#wegeStatus')) &&
    !(await pf.textContent('#wegeStatus')).includes('workers'), await pf.textContent('#wegeStatus'));
  await pf.unroute(/overpass-api\.de|overpass\.private\.coffee/, vollRoute);
  pruef('Tourliste und Stopps: keine Fehler', pfFehler.length === 0, pfFehler);
  await fc.close();

  // ---------- Plan gegen gegangen: Tourseite einer Aufzeichnung mit ihrer Planung ----------
  const vc = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  await dienste(vc);
  await vc.addInitScript(() => {
    if (localStorage.getItem('gug.touren')) return;
    const t0 = Date.UTC(2026, 9, 10, 8), plan = [], gang = [];
    for (let i = 0; i <= 20; i++) { plan.push([+(47.70 + i * 0.001).toFixed(5), 11.40, 600]); gang.push([+(47.70 + i * 0.001).toFixed(5), i < 15 ? 11.40 : 11.4027, 600, t0 + i * 60000]); }
    localStorage.setItem('gug.touren', JSON.stringify([
      { id: 'g1', name: 'Aufzeichnung 10.10.', datum: new Date(t0).toISOString(), profil: 'wandern', art: 'aufzeichnung', wps: null, stuecke: null, spur: gang, kurz: { laenge: 2250, auf: 0, ab: 0, zeit: 0.5 } },
      { id: 'p1', name: 'Geplante Runde', datum: new Date(t0 - 864e5).toISOString(), profil: 'wandern', tempo: 1, art: 'plan', wps: [[47.70, 11.40], [47.72, 11.40]], stuecke: null, spur: plan, kurz: { laenge: 2220, auf: 0, ab: 0, zeit: 0.6 } }]));
  });
  const pv2 = await vc.newPage();
  await pv2.goto(url);
  await zuSeite(pv2, 'gegangen');
  await pv2.click('#gangliste li .oeffnen'); await pv2.waitForTimeout(400);
  pruef('Plan gegen gegangen: Planung nahe am Start vorgeschlagen, noch nicht verglichen', await pv2.isVisible('#tourVergleich') &&
    (await pv2.$$eval('#tourVergleichWahl option', o => o.map(x => x.value))).join() === ',p1' && (await pv2.inputValue('#tourVergleichWahl')) === '');
  await pv2.selectOption('#tourVergleichWahl', 'p1'); await pv2.waitForTimeout(200);
  const vText = await pv2.textContent('#tourVergleichErgebnis');
  pruef('Plan gegen gegangen: Strecke, Zeit geplant gegen Bewegung, Anteil und Abweichung, Planung gestrichelt', vText.includes('Strecke2,2 km2,3 km') && vText.includes('35 min') && vText.includes('20 min in Bewegung') &&
    /7\d % auf der Planung/.test(vText) && vText.includes('weiteste Abweichung 202 m') && (await pv2.$$('path.plan-vergleich')).length === 1 &&
    (await pv2.evaluate(() => JSON.parse(localStorage.getItem('gug.touren')).find(t => t.id === 'g1').plan)) === 'p1', vText);
  await vc.close();

  // ---------- Reiseziele nachträglich: „Gegangene Touren durchsuchen“ hakt Ziele an alten Aufzeichnungen ab ----------
  const zc = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  await dienste(zc);
  await zc.addInitScript(() => {
    if (localStorage.getItem('gug.touren')) return;
    const spur = [], t0 = Date.UTC(2026, 9, 3, 9);
    for (let i = 0; i <= 40; i++) spur.push([47.70 + i * 5e-4, 11.40, 600, t0 + i * 30000]);
    localStorage.setItem('gug.touren', JSON.stringify([{ id: 'alt', name: 'Alte Runde', datum: new Date(t0).toISOString(), profil: 'wandern', art: 'aufzeichnung',
      wps: null, stuecke: null, spur, kurz: { laenge: 2200, auf: 0, ab: 0, zeit: 0.6 } }]));
    localStorage.setItem('gug.ziele', JSON.stringify({ listen: [{ id: 'l', name: 'Ideen' }], ziele: [
      { id: 'an', liste: 'l', name: 'Kapelle am Weg', lat: 47.71, lon: 11.4015, stich: [], stand: 'geplant' },
      { id: 'weg', liste: 'l', name: 'Ganz woanders', lat: 48.1, lon: 11.6, stich: [], stand: 'idee' }] }));
  });
  const pz2 = await zc.newPage();
  await pz2.goto(url);
  await zuSeite(pz2, 'ziele');
  await pz2.click('#zlSuchen');
  await pz2.waitForTimeout(200);
  const nachgetragen = await pz2.evaluate(() => JSON.parse(localStorage.getItem('gug.ziele')).ziele.map(z => [z.id, z.stand, (z.besuchtAm || '').slice(0, 10)]));
  pruef('Reiseziele nachträglich: Ziel an alter Aufzeichnung besucht, mit deren Datum; fernes nicht', JSON.stringify(nachgetragen) === JSON.stringify([['an', 'besucht', '2026-10-03'], ['weg', 'idee', '']]) &&
    (await pz2.textContent('#meldung')).includes('Kapelle am Weg') && (await pz2.textContent('#zlZiele')).includes('besucht am 3.10.2026 (Aufzeichnung)'), [nachgetragen, await pz2.textContent('#meldung')]);
  await pz2.click('#zlSuchen');
  await pz2.waitForTimeout(200);
  pruef('Reiseziele nachträglich: zweimal suchen findet nichts Neues', (await pz2.textContent('#meldung')).startsWith('Keine weiteren Reiseziele'), await pz2.textContent('#meldung'));
  await zc.close();

  // ---------- Eigenes Tempo aus Aufzeichnungen: „Eigenes“ in der Tempo-Wahl, gewählt bleibt es nach dem Neuladen ----------
  const tc = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  await dienste(tc);
  await tc.addInitScript(() => {
    if (localStorage.getItem('gug.touren')) return;
    const aufz = (id, tage) => { const t0 = Date.now() - tage * 864e5, spur = [];
      for (let i = 0; i <= 150; i++) spur.push([47.70 + i * 4e-4, 11.40, 600, t0 + i * 30000]);   // 75 min in Bewegung
      return { id, name: 'Aufzeichnung ' + id, datum: new Date(t0).toISOString(), profil: 'wandern', art: 'aufzeichnung', wps: null, stuecke: null, spur, kurz: { laenge: 6000, auf: 0, ab: 0, zeit: 1.5 } }; };
    localStorage.setItem('gug.touren', JSON.stringify([aufz('a', 1), aufz('b', 2), aufz('c', 3)]));
  });
  const pe = await tc.newPage();
  await pe.goto(url);
  const eigenText = await pe.evaluate(() => { const o = document.getElementById('tempoEigen'); return o ? [o.value, o.textContent] : null; });
  pruef('Eigenes Tempo: in der Tempo-Wahl aus drei Aufzeichnungen (6 km in 75 min = ×1,20)', eigenText && eigenText[0] === '1.20' && eigenText[1] === 'Eigenes (×1,20 aus 3 Touren)', eigenText);
  await pe.selectOption('#tempowahl', '1.20');
  await pe.reload();
  const nachLaden = await pe.evaluate(() => [document.querySelector('#tempowahl').selectedOptions[0].id, localStorage.getItem('gug.tempo')]);
  pruef('Eigenes Tempo: gewählt bleibt es nach dem Neuladen (nicht „Zügig“ mit gleichem Wert)', nachLaden[0] === 'tempoEigen' && nachLaden[1] === '1.2', nachLaden);
  // Jahreskarte aus denselben drei Aufzeichnungen: Jahr wählen, Linien auf der Karte, Hinweis mit ✕
  await zuSeite(pe, 'gegangen');
  await pe.waitForTimeout(100);
  const jahrJetzt = String(new Date(Date.now() - 864e5).getFullYear());
  pruef('Jahreskarte: Jahr wählbar, Text mit Touren und km', await pe.isVisible('#jahrBox') && (await pe.inputValue('#jahrWahl')) === jahrJetzt &&
    /\d+ Touren an \d+ Tagen · \d+ km/.test(await pe.textContent('#jahrText')), [await pe.inputValue('#jahrWahl'), await pe.textContent('#jahrText')]);
  await pe.click('#bJahrKarte');
  await pe.waitForTimeout(200);
  pruef('Jahreskarte: Linien je Tour, Hinweis über der Karte', (await pe.locator('path.jahr-spur').count()) === 3 && await pe.isVisible('#jahrHinweis') &&
    (await pe.textContent('#jahrHinweisText')).includes('3 Touren'), [await pe.locator('path.jahr-spur').count(), await pe.textContent('#jahrHinweisText')]);
  await pe.click('#bJahrAus');
  pruef('Jahreskarte: ✕ blendet sie aus', (await pe.locator('path.jahr-spur').count()) === 0 && await pe.isHidden('#jahrHinweis'));
  await tc.close();

  await browser.close();
  srv.close();
  console.log('Klicktest: ' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen · Anfragen ' + JSON.stringify(zaehler));
  if (uebersprungen.length) console.log('⚠ Nicht vollständig, übersprungen: ' + uebersprungen.join('; ') + '. Vollständig läuft er in GitHub Actions.');
  process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
