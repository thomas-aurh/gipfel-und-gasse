// Planen: Wegpunkte setzen, Teilstücke holen, Ergebnis zeigen
const S = {
  wps: [],            // [{lat, lon, name?, min?}]: name und Besichtigungszeit (Minuten) bei Stopps
  modus: 'berg',      // berg oder stadt
  profil: 'wandern',
  tempo: 1,
  pace: 6,            // Lauftempo in min/km (nur beim Laufen)
  name: '',
  tourId: null,       // gespeicherte Tour, die gerade offen ist
  fest: null,         // importierte oder aufgezeichnete Spur: {pts} (nicht über Wegpunkte geplant)
  stuecke: [],
  ergebnis: null,
  verlauf: [],        // für Rückgängig: frühere Wegpunkt-Listen
  stueckeFuer: ''     // zu welchen Wegpunkten die Teilstücke gehören (für den Entwurf)
};
const cache = new Map();   // Teilstücke nach Profil und Koordinaten
const laufend = new Map(); // Anfragen, die gerade unterwegs sind: dasselbe Stück nicht doppelt anfragen
const ersatz = new Map();  // gespeicherte Teilstücke ohne Abbiegehinweise (vor Stufe 4): Ersatz, falls neu rechnen scheitert
let lauf = 0;              // jede Neuberechnung bekommt eine Nummer; ältere Antworten werden verworfen

function schluessel(a, b, p) { return p + ':' + a.lat.toFixed(6) + ',' + a.lon.toFixed(6) + '>' + b.lat.toFixed(6) + ',' + b.lon.toFixed(6); }

// Rückgängig merkt sich Wegpunkte und Wegewahl (ein geteilter Link kann beides ändern)
function merken() {
  S.verlauf.push(JSON.stringify({ wps: S.wps, profil: S.profil }));
  if (S.verlauf.length > 60) S.verlauf.shift();
}

function wegpunktDazu(lat, lon, index, extra) {
  if (S.fest) { melde('Das ist eine geöffnete Spur. Für eine neue Planung „✕ Neu“ tippen.'); return; }
  merken();
  const w = Object.assign({ lat, lon: R.laengeNorm(lon) }, extra || {});
  if (index == null) S.wps.push(w); else S.wps.splice(index, 0, w);
  neuBerechnen();
}

function wegpunktWeg(i) {
  merken();
  const w = S.wps[i];
  S.wps.splice(i, 1);
  melde((w && w.name ? '„' + w.name + '“' : 'Punkt') + ' entfernt.', 7, RUECK);
  neuBerechnen();
}

karte.on('click', e => {
  if (Date.now() - popupZuSeit < 400) return;
  if (!$('lagenwahl').hidden) return;
  // mit Fadenkreuz setzt ein Tipp nichts, er holt die Stelle unter das Kreuz
  if (kreuzAn) { kreuzHin(e.latlng); return; }
  // Info-Modus (52-info.js): Antippen zeigt, was dort ist, statt einen Punkt zu setzen
  if (infoAn) { infoZeigen(e.latlng); return; }
  if (trailAntippen && trailAntippen(e.latlng)) return;
  // mit dem Finger setzt erst langes Drücken einen Punkt (siehe unten), ein kurzer Tipp nicht
  if (beruehrt()) { langTippHinweis(); return; }
  wegpunktDazu(e.latlng.lat, e.latlng.lng);
});

// ---------- Langes Drücken setzt am Telefon einen Punkt ----------
// Ein kurzer Tipp (etwa beim Schieben der Karte) setzte zu leicht ungewollt einen Punkt. Mit dem Finger braucht es darum
// LANG_MS ruhiges Drücken; dann vibriert das Handy kurz und der Punkt steht, ohne loszulassen. Die Maus klickt wie bisher.
const LANG_MS = 550, LANG_WACKEL = 12;
const FINGER = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);   // für die Hinweistexte
let langDruck = null, langGesetzt = 0, letzteArt = '', langHinweisSeit = 0;
const routenLinie = new WeakMap();   // Pfad der Routenlinie → Nummer des Teilstücks (Zwischenziel einfügen)
// kam der Tipp gerade vom Finger? (Leaflets click trägt die Art nicht mit)
function beruehrt() { return letzteArt === 'touch'; }
function langTippHinweis() {
  if (Date.now() - langGesetzt < 1000) return;   // der Tipp gehörte zum langen Drücken
  if (Date.now() - langHinweisSeit < 20000) return;
  langHinweisSeit = Date.now();
  melde('Für einen Punkt etwas länger auf die Karte drücken.', 3);
}
function langAbbruch() { if (langDruck) { clearTimeout(langDruck.t); langDruck = null; } }
$('karte').addEventListener('pointerdown', ev => {
  letzteArt = ev.pointerType;
  langAbbruch();
  if (ev.pointerType !== 'touch' || !ev.isPrimary) return;   // zweiter Finger (Zoomen) bricht ab
  if (ev.target.closest('.leaflet-marker-icon, .leaflet-popup, .leaflet-control')) return;
  const k = routenLinie.has(ev.target) ? routenLinie.get(ev.target) : null;
  const x = ev.clientX, y = ev.clientY;
  langDruck = { x, y, t: setTimeout(() => {
    langDruck = null;
    if (Date.now() - popupZuSeit < 400 || !$('lagenwahl').hidden || kreuzAn || infoAn) return;
    if (k != null && S.fest) return;
    const ll = karte.mouseEventToLatLng({ clientX: x, clientY: y });
    langGesetzt = Date.now();
    if (navigator.vibrate) navigator.vibrate(30);
    if (k != null) wegpunktDazu(ll.lat, ll.lng, k + 1); else wegpunktDazu(ll.lat, ll.lng);
  }, LANG_MS) };
}, true);
$('karte').addEventListener('pointermove', ev => {
  if (langDruck && ev.isPrimary && Math.hypot(ev.clientX - langDruck.x, ev.clientY - langDruck.y) > LANG_WACKEL) langAbbruch();
}, true);
['pointerup', 'pointercancel'].forEach(art => $('karte').addEventListener(art, langAbbruch, true));
karte.on('movestart zoomstart', langAbbruch);
// kein Menü des Browsers beim langen Drücken auf die Karte
$('karte').addEventListener('contextmenu', ev => { if (beruehrt()) ev.preventDefault(); });

// Fadenkreuz wie in Locus: steht in der Mitte des sichtbaren Kartenteils (am Telefon über dem Blatt)
let kreuzAn = false;
function kreuzPunkt() {
  const k = $('karte').getBoundingClientRect();
  const tel = window.innerWidth <= 760;
  const unten = tel ? Math.min(k.bottom, $('panel').getBoundingClientRect().top) : k.bottom;
  return L.point(k.width / 2, Math.max(60, (unten - k.top) / 2));
}
function kreuzHin(ll) {
  // die angetippte Stelle unter das Kreuz schieben
  const p = kreuzPunkt(), mitte = karte.getSize().divideBy(2);
  karte.panTo(karte.containerPointToLatLng(karte.latLngToContainerPoint(ll).subtract(p.subtract(mitte))));
}
function kreuzZeigen() {
  if (!kreuzAn) return;
  const p = kreuzPunkt(), k = $('karte').getBoundingClientRect(), ll = karte.containerPointToLatLng(p);
  const x = k.left + p.x, y = k.top + p.y;
  // großes Blatt am Telefon: kein Platz über dem Blatt, dann Kreuz und Feld ausblenden, bis es wieder kleiner ist
  const platz = window.innerWidth > 760 || y + 36 + 52 <= $('panel').getBoundingClientRect().top;
  $('kreuz').hidden = $('kreuzFeld').hidden = !platz;
  if (!platz) return;
  Object.assign($('kreuz').style, { left: x + 'px', top: y + 'px' });
  Object.assign($('kreuzFeld').style, { left: x + 'px', top: (y + 36) + 'px' });
  const letzter = S.wps[S.wps.length - 1];
  $('kreuzText').textContent = ll.lat.toFixed(5) + ', ' + ll.lng.toFixed(5) +
    (letzter ? ' · ' + R.kmText(R.abstand(letzter, { lat: ll.lat, lon: ll.lng })) : '');
  $('bKreuzSetzen').textContent = S.wps.length ? '📍 Punkt hier' : '📍 Start hier';
}
function kreuz(an) {
  kreuzAn = an;
  $('kreuz').hidden = $('kreuzFeld').hidden = !an;
  $('bKreuz').classList.toggle('an', an);
  $('bKreuz').setAttribute('aria-pressed', String(an));
  kreuzZeigen();
}
$('bKreuz').onclick = () => kreuz(!kreuzAn);
$('bKreuzSetzen').onclick = () => {
  const ll = karte.containerPointToLatLng(kreuzPunkt());
  wegpunktDazu(ll.lat, ll.lng);
  kreuzZeigen();
};
karte.on('move zoom resize', kreuzZeigen);
window.addEventListener('resize', kreuzZeigen);

function zeichenWegpunkte() {
  kreuzZeigen();   // Abstand und „Start/Punkt hier“ hängen an den Wegpunkten (Neu, Rückgängig, Ziehen)
  ebenePunkte.clearLayers();
  const n = S.wps.length;
  S.wps.forEach((w, i) => {
    const art = i === 0 ? 'start' : (i === n - 1 && n > 1 ? 'ziel' : '');
    const text = i === 0 ? 'S' : (art === 'ziel' ? 'Z' : String(i));
    // Rundtour: Ziel liegt auf dem Start, darum leicht versetzt zeigen, damit beide greifbar bleiben
    const rund = art === 'ziel' && R.abstand(w, S.wps[0]) < 30;
    const m = L.marker([w.lat, w.lon], {
      draggable: true, autoPan: true, zIndexOffset: i === 0 ? 1000 : 0,
      icon: L.divIcon({ className: '', html: '<div class="wp ' + art + '">' + text + '</div>', iconSize: [26, 26], iconAnchor: rund ? [-2, 30] : [13, 13] })
    });
    if (w.name || w.nacht) m.bindTooltip((w.nacht ? '🛏 ' : '') + R.esc(w.name || 'Übernachtung') + (w.nacht ? ' · Tag ' + (stueckTag(i) + 1) + ' ab hier' : '') + (w.notiz ? ' 📝' : ''), { permanent: true, direction: 'right', offset: [14, 0], className: 'wp-name' });
    else if (w.notiz) m.bindTooltip('📝 ' + R.esc(w.notiz.length > 28 ? w.notiz.slice(0, 27) + '…' : w.notiz), { permanent: true, direction: 'right', offset: [14, 0], className: 'wp-name' });
    m.on('dragend', () => {
      const p = m.getLatLng();
      merken();
      // Rundtour: wer den Start verschiebt, verschiebt das Ziel mit
      const letzt = S.wps.length - 1;
      if (i === 0 && letzt >= 2 && R.abstand(S.wps[0], S.wps[letzt]) < 30) S.wps[letzt] = Object.assign({}, S.wps[letzt], { lat: p.lat, lon: R.laengeNorm(p.lng) });
      S.wps[i] = Object.assign({}, S.wps[i], { lat: p.lat, lon: R.laengeNorm(p.lng) });
      neuBerechnen();
    });
    m.on('click', () => {
      const box = document.createElement('div');
      box.innerHTML = '<b>' + (w.name ? R.esc(w.name) : i === 0 ? 'Start' : art === 'ziel' ? 'Ziel' : 'Stopp ' + i) + '</b><br>' +
        (w.notiz ? '<div class="klein wp-notiz">📝 ' + R.esc(w.notiz) + '</div>' : '');
      const nz = document.createElement('button');
      nz.className = 'popup-knopf'; nz.textContent = w.notiz ? '📝 Notiz ändern' : '📝 Notiz';
      nz.onclick = () => notizFenster(i);
      box.appendChild(nz); box.appendChild(document.createTextNode(' '));
      const k = document.createElement('button');
      k.className = 'popup-knopf'; k.textContent = 'Punkt entfernen';
      k.onclick = () => { karte.closePopup(); wegpunktWeg(i); };
      box.appendChild(k);
      // Mehrtagestour: an einem Zwischenziel übernachten teilt die Tour in Etappen
      if (i > 0 && i < S.wps.length - 1) {
        const n = document.createElement('button');
        n.className = 'popup-knopf'; n.textContent = w.nacht ? '🛏 Keine Übernachtung' : '🛏 Hier übernachten';
        n.onclick = () => { karte.closePopup(); nachtUmschalten(i); };
        box.appendChild(document.createTextNode(' ')); box.appendChild(n);
      }
      L.popup({ offset: [0, -8] }).setLatLng(m.getLatLng()).setContent(box).openOn(karte);
    });
    m.addTo(ebenePunkte);
  });
}

// Farbe je Tag einer Mehrtagestour (Tag 1 wie bisher rot)
const TAG_FARBEN = ['#e5532d', '#1f6fd1', '#8e44ad', '#16a085', '#c48a00', '#d6336c'];
const tagFarbe = k => TAG_FARBEN[k % TAG_FARBEN.length];
// Tag (0, 1, …) des Teilstücks k (von Punkt k nach k+1): Zahl der Übernachtungen bis Punkt k
function stueckTag(k) { let t = 0; for (let i = 1; i <= k && i < S.wps.length - 1; i++) if (S.wps[i] && S.wps[i].nacht) t++; return t; }
// Mehrtagestour: nur einen Tag zeigen (Chips über den Etappen); null = alle. Gilt nur für diese Sitzung
let tagFokus = null;

function zeichenRoute() {
  ebeneRoute.clearLayers();
  ebeneHervor.clearLayers();
  ordnerMarkeZeigen();
  const e = S.ergebnis;
  if (!e || e.pts.length < 2) return;
  // Tour in einem Ordner: Linie in dessen Farbe (eine Mehrtagestour behält ihre Tagesfarben)
  const ordner = routeOrdner(), mehrTage = !S.fest && S.wps.some((w, i) => i && i < S.wps.length - 1 && w.nacht);
  const farbe = k => (ordner && !mehrTage ? ordner.farbe : S.fest ? '#e5532d' : tagFarbe(stueckTag(k)));
  const ll = [[]];
  e.pts.forEach(p => { if (p.luecke && ll[ll.length - 1].length) ll.push([]); ll[ll.length - 1].push([p.lat, p.lon]); });
  L.polyline(ll, { color: '#fff', weight: 9, opacity: 0.9, interactive: false }).addTo(ebeneRoute);
  // nach Steigung: Teilstücke in der Farbe ihrer Stufe unter den (dann durchsichtigen) Linien, die Antippen behalten
  const steil = !!lagenWahl.steigung;
  if (steil) for (const s of R.steigungStuecke(e.pts)) L.polyline(s.ll, { color: s.farbe, weight: 5, opacity: 0.95, interactive: false }).addTo(ebeneRoute);  // gerade Linien (Fallback oder weglos) gestrichelt
  let d0 = 0;
  S.stuecke.forEach((s, k) => {
    const d1 = e.stueckEnde[k];
    // Lücken (mehrere Abschnitte einer GPX-Datei) als getrennte Linien
    const teil = [[]];
    e.pts.filter(p => p.d >= d0 - 0.01 && p.d <= d1 + 0.01).forEach(p => { if (p.luecke && teil[teil.length - 1].length) teil.push([]); teil[teil.length - 1].push([p.lat, p.lon]); });
    const blass = tagFokus != null && !S.fest && stueckTag(k) !== tagFokus;
    // nach Steigung bleibt eine gerade Linie (Ersatz ohne Weg oder weglos) sichtbar gestrichelt, sonst sähe sie aus wie eine Route
    const gerade = s.quelle === 'linie';
    const linie = L.polyline(teil, { color: farbe(k), weight: blass ? 4 : 5, opacity: steil && !gerade ? 0.01 : blass ? 0.3 : 0.95, dashArray: gerade ? '8 8' : null });
    linie.on('click', ev => {
      L.DomEvent.stop(ev);
      if (kreuzAn) { kreuzHin(ev.latlng); return; }
      if (infoAn) { infoZeigen(ev.latlng); return; }
      if (S.fest) return;
      if (beruehrt()) { langTippHinweis(); return; }   // mit dem Finger: langes Drücken (oben)
      wegpunktDazu(ev.latlng.lat, ev.latlng.lng, k + 1);
    });
    linie.addTo(ebeneRoute);
    if (linie.getElement()) routenLinie.set(linie.getElement(), k);
    d0 = d1;
  });
  if (S.fest) {
    const p0 = e.pts[0], p1 = e.pts[e.pts.length - 1];
    L.marker([p0.lat, p0.lon], { interactive: false, icon: L.divIcon({ className: '', html: '<div class="wp start">S</div>', iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(ebeneRoute);
    L.marker([p1.lat, p1.lon], { interactive: false, icon: L.divIcon({ className: '', html: '<div class="wp ziel">Z</div>', iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(ebeneRoute);
  }
}

async function neuBerechnen() {
  const nr = ++lauf;
  nachtAnRaendernWeg();
  zeichenWegpunkte();
  // ein früher Rücksprung beendet auch eine laufende Berechnung: deren Ergebnis wird verworfen (nr !== lauf),
  // ohne dass sie S.rechnet zurücksetzt, sonst blieben Speichern, GPX, Link und Drucken gesperrt
  if (S.fest) { S.rechnet = false; auswertenUndZeigen(); return; }
  if (S.wps.length < 2) {
    S.rechnet = false;
    S.stuecke = []; S.ergebnis = null;
    zeichenRoute(); zeigen();
    const weiter = 'Start gesetzt. Jetzt das Ziel ' + (FINGER ? 'lange drücken.' : 'antippen.');
    $('status').textContent = S.wps.length === 1 ? weiter : '';
    if (seite === 'karte' && S.wps.length === 1) melde(weiter, 4);   // ohne Blatt sähe man den Status nicht
    entwurfSichern();
    return;
  }
  const paare = [];
  for (let i = 0; i < S.wps.length - 1; i++) paare.push([S.wps[i], S.wps[i + 1]]);
  const offen = paare.filter(([a, b]) => !cache.has(schluessel(a, b, S.profil))).length;
  // bis das neue Ergebnis da ist: altes Ergebnis nicht speichern, exportieren oder in den Entwurf packen
  S.stueckeFuer = '';
  if (offen) { $('status').textContent = 'Route wird berechnet …'; S.rechnet = true; zeigen(); }
  const fehler = [];
  const stuecke = await Promise.all(paare.map(async ([a, b], i) => {
    const k = schluessel(a, b, S.profil);
    if (cache.has(k)) return cache.get(k);
    try {
      if (!laufend.has(k)) {
        const p = S.profil;
        laufend.set(k, teilstueck(a, b, p).then(s => { cache.set(k, s); return s; }).finally(() => laufend.delete(k)));
      }
      return await laufend.get(k);
    } catch (err) {
      if (ersatz.has(k)) return ersatz.get(k);   // alte gespeicherte Linie ist besser als eine gerade Ersatzlinie
      fehler.push('Abschnitt ' + (i + 1) + ': ' + kuerzen(err.message));
      const s = R.linie(a, b);
      s.quelle = 'linie';
      return s;
    }
  }));
  if (nr !== lauf) return;   // inzwischen neu geplant
  S.stuecke = stuecke;
  S.stueckeFuer = stueckSignatur();
  S.rechnet = false;
  auswertenUndZeigen();
  // erste Route am Telefon: Blatt halb öffnen, sonst sieht man nur den Kopf und keine Funktionen
  if (window.innerWidth <= 760 && $('panel').classList.contains('klein') && S.wps.length === 2) blatt('mittel');
  // auf der reinen Karte geplant (Start der App am Telefon): mit der ersten Route zum Planen, sonst sähe man das Ergebnis nicht
  if (seite === 'karte' && S.wps.length === 2) reiter('planen');
  $('status').innerHTML = fehler.length
    ? '<div class="fehler">Kein Weg gefunden, dort gerade Linie (gestrichelt). ' + R.esc(fehler.join(' · ')) + '</div>'
    : '';
  // auch als Meldung über der Karte: bei eingeklapptem Blatt sähe man den Status nicht und hielte die Luftlinie für die Route
  if (fehler.length) melde('⚠️ Kein Weg gefunden, dort Luftlinie (gestrichelt). ' + fehler[0] + (fehler.length > 1 ? ' (und ' + (fehler.length - 1) + ' weitere)' : ''), 12);
  entwurfSichern();
}

function kuerzen(t) {
  t = String(t || '');
  if (/island|not mapped|position not/i.test(t)) return 'Punkt liegt nicht an einem Weg';
  if (/Failed to fetch|keine Verbindung/i.test(t)) return 'keine Verbindung zum Routendienst';
  return t.length > 90 ? t.slice(0, 90) + '…' : t;
}

// Tempo für die Zeitrechnung: beim Laufen das Lauftempo (min/km), sonst der Faktor
function artAktuell() { return (PROFILE[S.profil] || PROFILE.wandern).art; }
function tempoAktuell() { return artAktuell() === 'lauf' ? S.pace : S.tempo; }
// Laufen zeigt die Auswahl des Lauftempos statt „Zügig … Mit Kind“
function tempoFelder() {
  const lauf = artAktuell() === 'lauf';
  $('pacewahlFeld').hidden = !lauf;
  $('tempowahlFeld').hidden = lauf;
  $('eRunde').hidden = !lauf;   // „Runde mit Länge“ gehört zum Laufen (unter „⋯“ gibt es sie für alle Arten)
}

function auswertenUndZeigen() {
  tempoFelder();
  $('familie').textContent = '';   // Familien-Check gilt für die alte Route
  // Marke vom Antippen des Höhenprofils gehört zur alten Route (am Touchscreen gibt es kein „Maus weg“, das sie entfernt)
  profilWeg();
  S.ergebnis = S.stuecke.length ? R.auswerten(S.stuecke, tempoAktuell(), artAktuell()) : null;
  zeichenRoute();
  zeigen();
}

function balken(ziel, eintraege, farben, fn) {
  const ges = eintraege.reduce((s, x) => s + x[1], 0) || 1;
  ziel.innerHTML = '';
  for (const [name, m] of eintraege) {
    if (m < 1) continue;
    const div = document.createElement('div');
    div.className = 'eintrag';
    div.innerHTML = '<span>' + R.esc(name) + '</span><span>' + R.kmText(m) + ' · ' + Math.max(1, Math.round(m / ges * 100)) + ' %</span>' +
      '<div class="spur"><i style="width:' + (m / ges * 100).toFixed(1) + '%;background:' + (farben[name] || '#9aa59c') + '"></i></div>';
    div.onclick = () => {
      const an = !div.classList.contains('an');
      document.querySelectorAll('.balken .eintrag.an').forEach(x => x.classList.remove('an'));
      ebeneHervor.clearLayers();
      if (an) { div.classList.add('an'); hervorheben(a => fn(a.tags) === name, farben[name] || '#333'); }
    };
    ziel.appendChild(div);
  }
}

function hervorheben(test, farbe) {
  const e = S.ergebnis;
  if (!e) return;
  const stuecke = [];
  for (const a of e.abschnitte) {
    if (!test(a)) continue;
    const teil = e.pts.filter(p => p.d >= a.von - 1 && p.d <= a.bis + 1).map(p => [p.lat, p.lon]);
    if (teil.length > 1) stuecke.push(teil);
  }
  if (!stuecke.length) return;
  L.polyline(stuecke, { color: '#111', weight: 11, opacity: 0.35, interactive: false }).addTo(ebeneHervor);
  L.polyline(stuecke, { color: farbe, weight: 6, opacity: 1, interactive: false }).addTo(ebeneHervor);
}

const FARBE_WEG = { 'Pfad': '#8b5a2b', 'Forst- und Feldweg': '#c49a5a', 'Fußweg': '#5c9d6a', 'Nebenstraße': '#9aa3ad', 'Straße': '#5f6b78', 'Radweg': '#3d7fc4', 'Treppe': '#b03a2e', 'Fähre': '#2c7fb8', 'Sonstiges': '#a0a0a0', 'Unbekannt': '#cfcfcf' };
const FARBE_BODEN = { 'Befestigt': '#6d7884', 'Schotter': '#c9a66b', 'Naturboden': '#8b5a2b', 'Fels': '#7b7b7b', 'Unbekannt': '#cfcfcf' };

// ---------- Passt die Tour zu mir? (Vorbereiten) ----------
function tourCheckZeigen() {
  const e = S.ergebnis, ul = $('tourCheck');
  ul.innerHTML = '';
  if (!e || S.fest && !e.sac && e.tief == null) { $('tourCheckBox').hidden = true; return; }
  const et = etappenAktuell();
  const pause = (+$('pausewahl').value || 0) / 60;
  const stunden = (et ? Math.max(...et.map(x => x.zeit)) : e.zeit + (S.fest ? 0 : besichtigung() / 60)) + pause;
  const l = R.tourCheck({ sac: e.sac, auf: e.auf, ab: e.ab, stunden, meter: e.laenge, hoch: e.hoch, tempo: tempoAktuell(), tage: et ? et.length : 1, art: artAktuell() });
  $('tourCheckBox').hidden = !l.length;
  for (const x of l) { const li = document.createElement('li'); li.className = x.art; li.textContent = x.text; ul.appendChild(li); }
}

// ---------- Planen in Reitern: Route · Überblick · Vorbereiten (ohne Route nur der Teil „Route“ mit den Einstiegen) ----------
let planTeil = 'route';
function planReiterZeigen() {
  const mitRoute = !!S.ergebnis;
  const teil = mitRoute ? planTeil : 'route';
  $('planReiter').hidden = !mitRoute;
  document.querySelectorAll('#planReiter [data-plan]').forEach(b => {
    const an = b.dataset.plan === teil;
    b.classList.toggle('an', an); b.setAttribute('aria-selected', String(an));
  });
  document.querySelectorAll('section[data-reiter=planen] .planteil').forEach(d => { d.hidden = d.dataset.planteil !== teil; });
  // Punkt am Reiter „Vorbereiten“: der Zeitplan warnt (knapp vor Sonnenuntergang, Stopp geschlossen)
  $('planWarnPunkt').hidden = !mitRoute || teil === 'vorbereiten' || !$('zeitplan').classList.contains('warnung');
}
function planTeilWaehlen(t) {
  planTeil = t;
  planReiterZeigen();
  $('panel').querySelector('.inhalt').scrollTop = 0;
  if (t === 'ueberblick' && typeof profilZeichnen === 'function' && S.ergebnis) profilZeichnen();   // Leinwand war verborgen
}
document.querySelectorAll('#planReiter [data-plan]').forEach(b => { b.onclick = () => planTeilWaehlen(b.dataset.plan); });
$('bPlanLos').onclick = () => {
  if (!S.ergebnis) return;
  const laeuft = /beenden/.test($('bNavi').textContent);
  reiter('unterwegs');
  if (!laeuft) $('bNavi').click();
};

function zeigen() {
  const e = S.ergebnis;
  $('einstiege').hidden = S.wps.length > 0 || !!S.fest;
  if (!$('einstiege').hidden) letzteTourZeigen();
  if (!e) profilWeg();   // ohne Route keine Marke vom Höhenprofil
  $('ergebnisRoute').hidden = !e;
  $('nameZeile').hidden = !e;
  if (e) planOrdnerZeigen();
  planReiterZeigen();
  einstellTextSetzen(); planDetailsTextSetzen();
  if (seite === 'tour') tourSeiteZeigen();   // Kennzahlen einer eben geöffneten Tour kommen nach dem Rechnen
  // Tipp zu Zwischenpunkten nur, bis man es einmal gemacht hat (drei Punkte)
  if (S.wps.length >= 3 && !SPEICHER.lesen('tippGesehen', false)) SPEICHER.schreiben('tippGesehen', true);
  $('planHinweis').hidden = S.wps.length < 2 || !!S.fest || SPEICHER.lesen('tippGesehen', false);
  $('ergebnis').hidden = !e;
  $('bZurueck').disabled = !S.verlauf.length || !!S.fest;
  $('bRund').disabled = S.wps.length < 2 || !!S.fest;
  $('bUmkehren').disabled = S.wps.length < 2 && !S.fest;
  $('bNeu').disabled = !S.wps.length && !S.fest;
  $('bOrdnen').hidden = S.wps.length < 4 || !!S.fest;
  $('bDrucken').disabled = !e || !!S.rechnet;
  $('bPlanLos').disabled = !e || !!S.rechnet;
  ['bSpeichern', 'bGpx', 'bTeilen'].forEach(id => { $(id).disabled = !e || !!S.rechnet; });
  $('bTeilen').disabled = !e || !!S.fest || !!S.rechnet;
  // Kopfzeile: Kennzahlen, sonst der nächste Schritt (am Telefon ist anfangs nur der Kopf zu sehen)
  $('kopfZahlen').textContent = e ? R.kmText(e.laenge) + ' · ' + R.zeitText(e.zeit + besichtigung() / 60) + (e.tief != null ? ' · ↑ ' + e.auf + ' m' : '')
    : S.wps.length === 1 ? (FINGER ? 'Jetzt das Ziel lange drücken' : 'Jetzt das Ziel antippen') : FINGER ? 'Auf die Karte lange drücken: Start' : 'Auf die Karte tippen: Start';
  stoppsZeigen();
  if (typeof unterwegsKarte === 'function') unterwegsKarte();
  if (!e) { profilZeichnen(); return; }
  tourCheckZeigen();
  const art = (PROFILE[S.profil] || PROFILE.wandern).art;
  const besicht = besichtigung();
  $('zLaenge').textContent = R.kmText(e.laenge);
  $('zZeit').textContent = R.zeitText(e.zeit + besicht / 60);
  $('zZeitText').textContent = besicht ? 'inkl. ' + R.zeitText(besicht / 60) + ' Besichtigung' : art === 'rad' ? 'Fahrzeit (grob)' : art === 'lauf' ? 'Laufzeit bei ' + R.paceText(S.pace) : 'Gehzeit ohne Pausen';
  $('zAuf').textContent = e.tief == null ? '–' : e.auf + ' m';
  $('zAb').textContent = e.tief == null ? '–' : e.ab + ' m';
  $('zHoch').textContent = e.hoch == null ? '–' : e.hoch + ' m';
  $('zSchwer').textContent = e.sac ? 'T' + e.sac.stufe : '–';
  $('zSchwer').parentNode.title = e.sac ? e.sac.text + ' (auf ' + R.kmText(e.sac.meter) + ')' : 'In OSM nicht erfasst';
  const kw = e.kinderwagen;
  const zeichen = { ja: '✅', 'mit Mühe': '⚠️', nein: '⛔', unklar: '❔' }[kw.urteil];
  const text = { ja: 'Kinderwagen: wahrscheinlich gut machbar', 'mit Mühe': 'Kinderwagen: nur mit geländegängigem Wagen', nein: 'Kinderwagen: eher nicht, besser Trage', unklar: 'Kinderwagen: unklar' }[kw.urteil];
  $('kinderwagen').innerHTML = '<span class="gross">' + zeichen + '</span><div><b>' + text + '</b>' +
    (kw.gruende.length ? '<br><span class="klein">' + R.esc(kw.gruende.join(' · ')) + '</span>' : '') +
    (e.sac ? '<br><span class="klein">Schwierigste Stelle: ' + R.esc(e.sac.text) + '</span>' : '') + '</div>';
  $('kinderwagen').hidden = !e.abschnitte.some(a => Object.keys(a.tags).length);
  balken($('wege'), e.wege, FARBE_WEG, R.wegtyp);
  balken($('boden'), e.boden, FARBE_BODEN, R.untergrund);
  zeitplanZeigen();
  // die Etappen sind eben neu gezeichnet: ihre Punkte (oben schon in die alten Karten gelegt) noch einmal hinein
  if (!$('etappen').hidden) stoppsZeigen();
  profilZeichnen();
}

// Zeitplan: Tag, Startzeit und Pausen gegen den Sonnenuntergang am Ziel (ohne Netz gerechnet)
function zeitplanZeigen() {
  const e = S.ergebnis, box = $('zeitplan');
  $('anreise').hidden = !e || !e.pts.length;
  if (!e || !e.pts.length) { box.hidden = true; return; }
  // Anreise zum Start (Fahrplan und Weg rechnet Google Maps; am Telefon öffnet sich die App)
  $('anreiseOepnv').href = R.anreiseLink(e.pts[0].lat, e.pts[0].lon, 'oepnv');
  $('anreiseAuto').href = R.anreiseLink(e.pts[0].lat, e.pts[0].lon, 'auto');
  const tag = $('startTag').value ? new Date($('startTag').value + 'T12:00') : new Date();
  const ziel = e.pts[e.pts.length - 1];
  const unter = R.sonnenuntergang(tag, ziel.lat, ziel.lon);
  const pause = +$('pausewahl').value || 0;
  const [h, m] = ($('startZeit').value || '').split(':').map(Number);
  const start = $('startZeit').value ? new Date(tag.getFullYear(), tag.getMonth(), tag.getDate(), h, m) : null;
  const z = R.zeitplan(start, e.zeit + besichtigung() / 60, pause, unter);
  const sonne = unter ? 'Sonnenuntergang ' + R.uhr(unter) + ' Uhr' : '';
  // liegt eine Uhrzeit an einem anderen Tag als der Tourtag (sehr lange Touren), steht das Datum dabei
  const amTag = d => d.toDateString() === tag.toDateString() ? '' : ' (' + d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' }) + ')';
  let text;
  if (start) {
    text = 'Start ' + R.uhr(start) + ' → Ankunft etwa ' + R.uhr(z.ankunft) + ' Uhr' + amTag(z.ankunft) + (pause ? ' (mit ' + R.zeitText(pause / 60) + ' Pause)' : '') + (sonne ? ' · ' + sonne : '');
    if (unter) text += z.knapp ? '. ⚠️ Knapp: spätestens um ' + R.uhr(z.spaetestens) + ' Uhr' + amTag(z.spaetestens) + ' losgehen (30 min Reserve).' : ' · ' + R.zeitText(z.puffer / 60) + ' Reserve.';
  } else {
    text = sonne && zuLangFuerTag(z.spaetestens, tag) ? '⚠️ Länger als das Tageslicht (' + sonne + '): als Mehrtagestour planen (Art „Mehrtagestour“).'
      : sonne ? sonne + ': spätestens um ' + R.uhr(z.spaetestens) + ' Uhr' + amTag(z.spaetestens) + ' losgehen' + (pause ? ' (mit ' + R.zeitText(pause / 60) + ' Pause)' : '') + ', mit 30 min Reserve. Startzeit eintragen zeigt die Ankunft.' : '';
  }
  // Umkehrzeit: spätestens dann am höchsten Punkt, sonst wird es vor der Ankunft dunkel
  const uk = umkehrFuer(e, S.wps, tag);
  if (uk && text && !/^⚠️ Länger/.test(text)) {
    text += ' ⛰️ Umkehrzeit: spätestens ' + R.uhr(uk.zeit) + ' Uhr' + amTag(uk.zeit) + ' am höchsten Punkt (' + uk.punkt.ele + ' m, bei ' + R.kmText(uk.punkt.d) + '), sonst wird es vor der Ankunft dunkel' +
      (start ? '; geplant dort etwa ' + R.uhr(new Date(z.ankunft - uk.rest * 3600e3)) + ' Uhr.' : '.');
  }
  // Mehrtagestour: Zeitplan je Tag in den Etappen statt eines Tages
  const et = etappenAktuell();
  let etKnapp = false;
  if (et) {
    etKnapp = etappenZeigen(et, tag, start ? [h, m] : null, pause);
    text = et.length + ' Etappen, ' + R.kmText(e.laenge) + ' in ' + R.zeitText(e.zeit + besichtigung() / 60) + ' Gehzeit: Zeitplan je Tag unter „Etappen“.' +
      (etKnapp ? ' ⚠️ An mindestens einem Tag wird es vor Sonnenuntergang knapp.' : '');
  } else {
    $('etappen').hidden = true; $('etappen').innerHTML = '';
    if (tagFokus != null) { tagFokus = null; zeichenRoute(); }
  }
  if (typeof naviEtappenFeld === 'function') naviEtappenFeld();
  tageSchalterZeigen();
  mehrtagAuto();
  // Stopps mit Öffnungszeiten: geschlossen oder knapp bei Ankunft?
  const probleme = start ? besuchProbleme() : 0;
  if (probleme) text += ' ⚠️ ' + (probleme === 1 ? 'Ein Stopp ist' : probleme + ' Stopps sind') + ' bei Ankunft geschlossen oder knapp (siehe Stopps).';
  else if (!start && S.wps.some(w => w.info && w.info.oh)) text += (text ? ' ' : '') + 'Mit Startzeit prüft die App, ob die Stopps bei Ankunft geöffnet sind.';
  if (typeof tourWetterPruefen === 'function') tourWetterPruefen();
  if (typeof packlisteNeu === 'function') packlisteNeu();   // offene Packliste folgt Zeitplan und Route
  if (typeof ausstiegePruefen === 'function') ausstiegePruefen();   // alte Ausstiege gehören nicht zur neuen Route
  if (typeof schattenPruefen === 'function') schattenPruefen();     // ebenso der Waldanteil
  planReiterZeigen();
  box.textContent = text;
  box.classList.toggle('warnung', !!((et ? etKnapp : z.knapp) || probleme || (!et && !start && z.spaetestens && z.spaetestens < new Date() && !$('startTag').value)));
  box.hidden = !text;
}
// Umkehrzeit einer Route (ganze Tour oder Etappe, mit ihren Wegpunkten) an einem Tag: { punkt, rest (Stunden vom
// Umkehrpunkt bis zum Ziel, mit Besichtigungen danach und dem Anteil der Pausen), untergang, zeit }; null in der Stadt,
// ohne Höhen, ohne Gipfel unterwegs oder ohne Sonnenuntergang
function umkehrFuer(e, wps, tag) {
  if (!e || S.modus === 'stadt' || !e.pts || e.pts.length < 2) return null;
  const p = R.umkehrPunkt(e.pts);
  if (!p) return null;
  const ziel = e.pts[e.pts.length - 1];
  const untergang = R.sonnenuntergang(tag, ziel.lat, ziel.lon);
  if (!untergang) return null;
  const r = R.rest(e.pts, p.d, tempoAktuell(), artAktuell());
  let min = 0;
  if (!S.fest && e.stueckEnde) wps.forEach((w, i) => { if (i > 0 && e.stueckEnde[i - 1] > p.d + 20 && !(i === wps.length - 1 && wps.length > 2 && R.abstand(w, wps[0]) < 30)) min += +w.min || 0; });
  const pause = (+$('pausewahl').value || 0) / 60 * (e.zeit ? Math.min(1, r.zeit / e.zeit) : 0);
  const rest = r.zeit + min / 60 + pause;
  return { punkt: p, rest, untergang, zeit: R.umkehrZeit(untergang, rest) };
}
// Startzeit und Pausen verschieben auch die Ankunft an den Stopps (Öffnungszeiten)
['startTag', 'startZeit', 'pausewahl'].forEach(id => $(id).addEventListener('change', () => { zeitplanZeigen(); stoppsZeigen(); entwurfSichern(); planDetailsTextSetzen(); }));
// Zeitplan der Planung (Tag, Startzeit, Pausen): gehört zu Entwurf und Tour
function zeitplanLesen() {
  const z = { tag: $('startTag').value || '', start: $('startZeit').value || '', pause: +$('pausewahl').value || 0 };
  const tage = tagesStartListe();
  while (tage.length && !tage[tage.length - 1]) tage.pop();
  if (tage.length) z.tage = tage;
  return z.tag || z.start || z.pause || z.tage ? z : null;
}
// Eigene Startzeit eines Tages der Mehrtagestour: hängt an der Übernachtung davor (w.start), nicht an der Nummer des
// Tages. Wer davor eine Übernachtung einfügt oder streicht, verschiebt sie so nicht auf einen anderen Tag.
// Gespeichert wird weiter die Liste zeit.tage (Index = Tag − 1), beim Laden kommt sie zurück an die Übernachtungen.
// Index der Übernachtung vor Tag k+1 (k ≥ 1: die k-te zwischen Start und Ziel), sonst −1
function nachtVorTag(k) {
  let n = 0;
  for (let i = 1; i < S.wps.length - 1; i++) if (S.wps[i] && S.wps[i].nacht && ++n === k) return i;
  return -1;
}
function eigenerStart(k) { const i = k > 0 ? nachtVorTag(k) : -1; return (i > 0 && S.wps[i].start) || ''; }
// Liste wie zeit.tage: [Tag 1 (immer leer), Tag 2, …]
function tagesStartListe() {
  const tage = [''];
  for (let i = 1; i < S.wps.length - 1; i++) if (S.wps[i] && S.wps[i].nacht) tage.push(S.wps[i].start || '');
  return tage;
}
// zeit.tage auf die Übernachtungen der geladenen Wegpunkte legen
function tagesStartAnwenden(tage) {
  if (!Array.isArray(tage)) return;
  let k = 0;
  for (let i = 1; i < S.wps.length - 1; i++) {
    if (!S.wps[i] || !S.wps[i].nacht) continue;
    k++;
    const w = Object.assign({}, S.wps[i]);
    if (/^\d{2}:\d{2}$/.test(tage[k] || '')) w.start = tage[k]; else delete w.start;
    S.wps[i] = w;
  }
}
// Startzeit an Tag k+1 einer Mehrtagestour ('HH:MM'): eigene, sonst die von Tag 1; '' ohne Startzeit
function tagStart(k) { return eigenerStart(k) || $('startZeit').value || ''; }
const minutenAus = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
function zeitplanSetzen(z) {
  $('startTag').value = (z && z.tag) || '';
  $('startZeit').value = (z && z.start) || '';
  $('pausewahl').value = String((z && z.pause) || 0);
  if (!$('pausewahl').value) $('pausewahl').value = '0';
}

// Besichtigungszeit aller Stopps in Minuten (das Ziel einer Rundtour ist der Start und zählt nicht doppelt)
function besichtigung(abIndex) {
  let min = 0;
  const n = S.wps.length;
  S.wps.forEach((w, i) => {
    if (i < (abIndex || 0)) return;
    if (i === n - 1 && n > 2 && R.abstand(w, S.wps[0]) < 30) return;
    min += +w.min || 0;
  });
  return min;
}

// Startzeit des Zeitplans als Date, sonst null
function zeitplanStart() {
  if (!$('startZeit').value) return null;
  const tag = $('startTag').value ? new Date($('startTag').value + 'T12:00') : new Date();
  const [h, m] = $('startZeit').value.split(':').map(Number);
  return new Date(tag.getFullYear(), tag.getMonth(), tag.getDate(), h, m);
}
// Ankunft an jedem Wegpunkt (Date, null ohne Startzeit): Weg bis dorthin nach derselben Formel wie die ganze Tour,
// davor liegende Besichtigungen und ein Anteil der Pausen (verteilt nach Gehzeit)
function stoppAnkunft() {
  const e = S.ergebnis, start = zeitplanStart();
  // während einer Neuberechnung gehört das alte Ergebnis noch zu den alten Wegpunkten: dann keine Ankunft
  if (!e || !start || S.fest || !e.stueckEnde || S.rechnet || e.stueckEnde.length !== S.wps.length - 1) return S.wps.map(() => null);
  const pause = (+$('pausewahl').value || 0) / 60;
  // Mehrtagestour: jede Etappe beginnt am nächsten Tag (eigene Startzeit oder die von Tag 1); Pausen gelten je Tag
  const et = etappenAktuell() || [{ von: 0, bis: S.wps.length - 1, vonD: 0, zeit: e.zeit }];
  let besicht = 0, k = 0;
  return S.wps.map((w, i) => {
    let h = 0;
    if (i > 0) {
      // Weg seit dem Morgen dieses Tages, für sich gerechnet (wie die Etappe selbst)
      const t = R.zeitZwischen(e.pts, et[k].vonD, e.stueckEnde[i - 1], tempoAktuell(), artAktuell());
      // an Tag k+1 ab dessen eigener Startzeit (gegen die von Tag 1 verschoben)
      const versatz = k && tagStart(k) ? (minutenAus(tagStart(k)) - minutenAus($('startZeit').value)) / 60 : 0;
      h = k * 24 + versatz + t + besicht / 60 + (et[k].zeit ? pause * t / et[k].zeit : 0);
    }
    besicht += +w.min || 0;
    const an = new Date(start.getTime() + h * 3600e3);
    // hier übernachtet: der nächste Tag zählt von hier
    if (i === et[k].bis && k < et.length - 1) { k++; besicht = 0; }
    return an;
  });
}

// ---------- Mehrtagestour: Schalter „1 Tag | Mehrere Tage“ und Zahl der Tage ----------
function tageSchalterZeigen() {
  const e = S.ergebnis, et = etappenAktuell();
  // Optionen der Mehrtagestour: bei der Art „Mehrtagestour“ (oder einer Tour, die schon Übernachtungen hat)
  $('tageBox').hidden = !e || !!S.fest || S.wps.length < 2 || !(S.profil === 'mehrtag' || et);
  if ($('tageBox').hidden) return;
  const mehr = !!et;
  $('tageHinweis').hidden = !mehr;
  const box = $('tageZahl');
  box.hidden = !mehr;
  box.innerHTML = '';
  if (!mehr) return;
  // Vorschlag nach Gehzeit (höchstens etwa 6,5 h am Tag); die gewählte Zahl steht immer mit in der Auswahl
  const vor = R.tageVorschlag(e.zeit + besichtigung() / 60);
  const zahlen = R.tageWahl(vor);
  if (!zahlen.includes(et.length)) { zahlen.push(et.length); zahlen.sort((a, b) => a - b); }
  for (const z of zahlen) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip' + (et.length === z ? ' an' : ''); b.dataset.zahl = z;
    b.textContent = z + ' Tage' + (z === vor ? ' ★' : '');
    if (z === vor) b.title = 'Vorschlag: etwa ' + R.zeitText((e.zeit + besichtigung() / 60) / z) + ' Gehzeit am Tag';
    b.onclick = () => tageTeilen(z);
    box.appendChild(b);
  }
  $('tageHinweis').textContent = '★ Vorschlag: ' + vor + ' Tage mit je etwa ' + R.zeitText((e.zeit + besichtigung() / 60) / vor) + ' Gehzeit. ' +
    'Neue Übernachtungen legt die App auf eine Hütte oder Unterkunft in der Nähe (bis 2 km, aus OpenStreetMap). 🛏 an einem Punkt beendet den Tag dort; Art „Wandern“ macht wieder eine Tagestour.';
}
// neue Übernachtungen auf die nächste Hütte oder Unterkunft legen: zuerst aus dem Kartenpaket (Berghütten, sofort und ohne
// Netz), für den Rest Overpass (nach 6 s auch der zweite Server); ohne Treffer bleiben sie auf der Route
let unterkunftLauf = 0;
const UNTERKUNFT_RADIUS = 2000;
async function unterkunftSuchen() {
  const nr = ++unterkunftLauf;
  const ziele = S.wps.map((w, i) => ({ w, i })).filter(x => x.w.auto && x.w.nacht && !x.w.name);
  if (!ziele.length) return;
  const belegt = new Set(), treffer = new Map();
  const waehlen = (json, liste) => { for (const x of liste) { const u = R.unterkunftWahl(json, x.w, UNTERKUNFT_RADIUS, belegt); if (u) { belegt.add(u.id); treffer.set(x.i, u); } } };
  let paket = null;
  try { paket = typeof unterkunftOffline === 'function' ? await unterkunftOffline(ziele.map(x => x.w), UNTERKUNFT_RADIUS) : null; } catch (err) { paket = null; }
  if (nr !== unterkunftLauf) return;
  if (paket) waehlen(paket, ziele);
  const rest = ziele.filter(x => !treffer.has(x.i));
  if (rest.length && navigator.onLine !== false) {
    let json = null;
    try { json = await overpassHolen(R.unterkunftAbfrage(rest.map(x => x.w), UNTERKUNFT_RADIUS), 25, 6); }
    catch (err) {
      if (nr !== unterkunftLauf) return;
      if (!treffer.size) {
        melde('Unterkünfte nicht abrufbar (' + err.message + '): die Übernachtungen bleiben vorerst auf der Route.', 12, { text: '🔍 Nochmal suchen', tun: unterkunftSuchen });
        return;
      }
    }
    if (nr !== unterkunftLauf) return;
    if (json) waehlen(json, rest);
  }
  // inzwischen etwas geändert (gezogen, anders geteilt): dann nichts verschieben
  if (ziele.some(x => S.wps[x.i] !== x.w)) return;
  if (!treffer.size && navigator.onLine === false) { melde('Ohne Netz: Hütten nur aus einem Kartenpaket, hier keins. Die Übernachtungen bleiben vorerst auf der Route.', 10, { text: '🔍 Nochmal suchen', tun: unterkunftSuchen }); return; }
  if (!treffer.size) { melde('Keine Hütte oder Unterkunft bis 2 km an den Übernachtungen in OpenStreetMap: sie bleiben auf der Route, ziehen verschiebt sie.', 7); return; }
  S.wps = S.wps.map((w, i) => treffer.has(i) ? Object.assign({}, w, { lat: treffer.get(i).lat, lon: treffer.get(i).lon, name: treffer.get(i).name }, treffer.get(i).info ? { info: treffer.get(i).info } : {}) : w);
  neuBerechnen();
  const fehlt = ziele.length - treffer.size;
  melde('🛏 ' + [...treffer.values()].map(u => u.name + ' (' + u.art + ')').join(', ') + (fehlt ? '; für ' + fehlt + (fehlt === 1 ? ' Nacht' : ' Nächte') + ' nichts bis 2 km' : '') + '.', 8);
}
// Tour in z Tage teilen: vorhandene Punkte nutzen, sonst neue (automatische) Punkte auf der Route; z = 1 nimmt alles zurück
function tageTeilen(z) {
  const e = S.ergebnis;
  if (!e || S.fest || S.rechnet || !e.stueckEnde || e.stueckEnde.length !== S.wps.length - 1) return;
  merken();
  const auf = z > 1 ? R.tagesAufteilung(e.pts, e.stueckEnde, S.wps, z, tempoAktuell(), artAktuell()) : { nacht: [], neu: [] };
  const nacht = new Set(auf.nacht);
  // automatisch gesetzte Punkte, die nicht mehr gebraucht werden, fallen weg; benannte und eigene Punkte bleiben
  let wps = S.wps.map((w, i) => { const x = Object.assign({}, w); delete x.nacht; if (nacht.has(i)) x.nacht = true; else delete x.start; x._i = i; return x; });
  for (const p of auf.neu.slice().sort((a, b) => b.vor - a.vor)) wps.splice(wps.findIndex(w => w._i === p.vor), 0, { lat: p.lat, lon: p.lon, nacht: true, auto: true });
  wps = wps.filter((w, i) => !(w.auto && !w.nacht && i > 0 && i < wps.length - 1));
  wps.forEach(w => delete w._i);
  const neuePunkte = wps.length !== S.wps.length || wps.some((w, i) => w.lat !== S.wps[i].lat || w.lon !== S.wps[i].lon);
  S.wps = wps;
  if (neuePunkte) neuBerechnen(); else { zeichenWegpunkte(); zeichenRoute(); zeigen(); entwurfSichern(); }
  melde(z > 1 ? z + ' Tage, gleich lang nach Gehzeit' + (auf.neu.length ? ': suche Hütten und Unterkünfte in der Nähe …' : '.') : 'Wieder eine Tagestour.', 6, RUECK);
  unterkunftLauf++;   // eine noch laufende Suche gilt für die alte Teilung
  if (z > 1 && auf.neu.length) unterkunftSuchen();
}
// Art „Mehrtagestour“: die Route teilt sich von selbst in den vorgeschlagenen Tagen, einmal je Route (wer danach
// Übernachtungen wegnimmt, bekommt sie nicht ungefragt zurück); Wechsel auf eine andere Art macht wieder eine Tagestour
const mehrtagGeteilt = new Set();
function mehrtagAuto() {
  const e = S.ergebnis;
  if (S.profil !== 'mehrtag' || !e || S.fest || S.rechnet || S.wps.length < 2 || S.wps.some(w => w.nacht)) return;
  const k = S.wps.map(w => w.lat.toFixed(5) + ',' + w.lon.toFixed(5)).join(';');
  if (mehrtagGeteilt.has(k)) return;
  mehrtagGeteilt.add(k);
  setTimeout(() => { if (S.profil === 'mehrtag' && !S.wps.some(w => w.nacht)) tageTeilen(R.tageVorschlag(e.zeit + besichtigung() / 60)); }, 0);
}

// ---------- Mehrtagestour: Etappen an den Übernachtungen ----------
function etappenAktuell() {
  const e = S.ergebnis;
  if (!e || S.fest || S.rechnet || !e.stueckEnde) return null;
  return R.etappen(e.pts, e.stueckEnde, S.wps, tempoAktuell(), artAktuell());
}
// Start oder Ziel mit Übernachtung (das Ziel wurde entfernt, die Reihenfolge verkürzt): Übernachtung streichen, sonst hinge
// sie unsichtbar am Rand und käme später ungefragt zurück
function nachtAnRaendernWeg() {
  const n = S.wps.length;
  for (const i of n ? [0, n - 1] : []) {
    if (!S.wps[i] || !S.wps[i].nacht) continue;
    const w = Object.assign({}, S.wps[i]); delete w.nacht; delete w.start; S.wps[i] = w;
    melde('Die Übernachtung lag jetzt am ' + (i === 0 ? 'Start' : 'Ziel') + ' und ist entfernt.', 5);
  }
}
function nachtUmschalten(i) {
  if (i <= 0 || i >= S.wps.length - 1) return;
  merken();
  const w = Object.assign({}, S.wps[i]);
  if (w.nacht) { delete w.nacht; delete w.start; } else w.nacht = true;
  S.wps[i] = w;
  zeichenWegpunkte(); zeichenRoute(); zeigen(); entwurfSichern();
  melde(w.nacht ? 'Übernachtung eingetragen: Tag ' + (stueckTag(i) + 1) + ' beginnt hier (siehe Reiter Route).' : 'Übernachtung entfernt.', 5);
}
// ---------- Notizen an Punkten der Tour ----------
// Freier Text je Wegpunkt (w.notiz), z. B. „Wasser auffüllen“ oder „Abzweig leicht zu übersehen“. Steht an der Karte, in
// der Liste der Stopps und im Druck, geht als <desc> in die GPX-Datei und wird unterwegs am Punkt vorgelesen.
const NOTIZ_MAX = 300;
function notizSetzen(w, text) {
  const i = S.wps.indexOf(w);
  if (i < 0) { melde('Der Punkt hat sich inzwischen geändert, die Notiz ist nicht gespeichert.', 6); return; }
  const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, NOTIZ_MAX);
  if ((w.notiz || '') === t) return;
  merken();
  const neu = Object.assign({}, w);
  if (t) neu.notiz = t; else delete neu.notiz;
  S.wps[i] = neu;
  zeichenWegpunkte(); stoppsZeigen(); entwurfSichern();
  melde(t ? 'Notiz gespeichert.' : 'Notiz gelöscht.', 4, RUECK);
}
function notizFenster(i) {
  const w = S.wps[i];
  if (!w || S.fest) return;
  const box = document.createElement('div');
  box.className = 'notiz-fenster';
  box.innerHTML = '<b>📝 Notiz zu ' + R.esc(w.name || (i === 0 ? 'Start' : i === S.wps.length - 1 ? 'Ziel' : 'Stopp ' + i)) + '</b>';
  const ta = document.createElement('textarea');
  ta.id = 'notizText'; ta.rows = 3; ta.maxLength = NOTIZ_MAX; ta.value = w.notiz || '';
  ta.placeholder = 'z. B. Wasser auffüllen, Abzweig leicht zu übersehen';
  ta.setAttribute('aria-label', 'Notiz zum Punkt');
  const ok = document.createElement('button');
  ok.className = 'popup-knopf'; ok.id = 'notizOk'; ok.textContent = 'Speichern';
  ok.onclick = () => { karte.closePopup(); notizSetzen(w, ta.value); };
  box.appendChild(ta); box.appendChild(ok);
  if (w.notiz) {
    const weg = document.createElement('button');
    weg.className = 'popup-knopf'; weg.textContent = 'Löschen';
    weg.onclick = () => { karte.closePopup(); notizSetzen(w, ''); };
    box.appendChild(document.createTextNode(' ')); box.appendChild(weg);
  }
  L.popup({ offset: [0, -8], maxWidth: 280 }).setLatLng([w.lat, w.lon]).setContent(box).openOn(karte);
  setTimeout(() => ta.focus(), 50);
}
// passt der Tag ins Tageslicht? Spätester Start vor 5 Uhr (oder am Vortag) heißt: länger als das Tageslicht
function zuLangFuerTag(spaetestens, d) { return !!spaetestens && spaetestens < new Date(d.getFullYear(), d.getMonth(), d.getDate(), 5, 0); }
// je Tag: Strecke, Höhenmeter, Gehzeit, Ziel; mit Startzeit Ankunft gegen den Sonnenuntergang am Etappenziel
function etappenZeigen(et, tag, startZeit, pause) {
  const box = $('etappen');
  box.innerHTML = '';
  let knapp = false;
  if (tagFokus != null && tagFokus >= et.length) { tagFokus = null; zeichenRoute(); }
  // Chips: alle Tage oder nur einer (Karte zeigt den Tag, die anderen blass; nur seine Karte bleibt offen)
  const chips = document.createElement('div');
  chips.className = 'tag-chips'; chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Tage zeigen');
  [null, ...et.map((_, k) => k)].forEach(k => {
    const c = document.createElement('button');
    c.type = 'button'; c.className = 'chip'; c.dataset.tag = k == null ? '' : k;
    c.textContent = k == null ? 'Alle Tage' : 'Tag ' + (k + 1);
    if (k != null) c.style.setProperty('--tagfarbe', tagFarbe(k));
    c.setAttribute('aria-pressed', String(tagFokus === k));
    c.onclick = () => tagZeigen(k, et);
    chips.appendChild(c);
  });
  box.appendChild(chips);
  et.forEach((s, k) => {
    const d = new Date(tag.getFullYear(), tag.getMonth(), tag.getDate() + k, 12);
    let besicht = 0;
    for (let i = k === 0 ? 0 : s.von + 1; i <= s.bis; i++) besicht += +S.wps[i].min || 0;   // Tag 1 mit der Besichtigung am Start
    const zeit = s.zeit + besicht / 60;
    const unter = s.ziel ? R.sonnenuntergang(d, s.ziel.lat, s.ziel.lon) : null;
    const sz = eigenerStart(k) ? eigenerStart(k).split(':').map(Number) : startZeit;
    const start = sz ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), sz[0], sz[1]) : null;
    const z = R.zeitplan(start, zeit, pause, unter);
    const zuLang = unter && zuLangFuerTag(z.spaetestens, d);
    if (z.knapp || zuLang) knapp = true;
    const ziel = S.wps[s.bis].name || (k === et.length - 1 ? 'Ziel' : 'Übernachtung ' + (k + 1));
    let plan = '';
    if (zuLang) plan = '⚠️ Länger als das Tageslicht (Sonnenuntergang ' + R.uhr(unter) + '): Tag kürzer planen oder mehr Tage wählen';
    else if (start && unter) plan = 'Start ' + R.uhr(start) + ', Ankunft etwa ' + R.uhr(z.ankunft) + ' Uhr · Sonnenuntergang ' + R.uhr(unter) + (z.knapp ? ' · ⚠️ knapp, spätestens ' + R.uhr(z.spaetestens) + ' Uhr los' : ' · ' + R.zeitText(z.puffer / 60) + ' Reserve');
    else if (unter) plan = 'spätestens um ' + R.uhr(z.spaetestens) + ' Uhr losgehen (Sonnenuntergang ' + R.uhr(unter) + ')';
    const div = document.createElement('div');
    div.className = 'etappe' + (z.knapp || zuLang ? ' knapp' : '');
    div.hidden = tagFokus != null && tagFokus !== k;
    div.dataset.tag = k;
    div.style.setProperty('--tagfarbe', tagFarbe(k));
    div.innerHTML = '<b>Tag ' + (k + 1) + '</b> · ' + R.esc(d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })) +
      ' · bis ' + R.esc(ziel) + (k < et.length - 1 ? ' 🛏' : '') + '<br><span class="klein">' + R.kmText(s.meter) + ' · ↑ ' + s.auf + ' m · ↓ ' + s.ab + ' m · ' +
      R.zeitText(zeit) + (s.hoch != null ? ' · höchster Punkt ' + s.hoch + ' m' : '') + (plan ? '<br>' + R.esc(plan) : '') + '</span>';
    // Unterkunft am Ende des Tages: Anrufen, Webseite (Reservierung), Öffnungszeiten aus OpenStreetMap
    const unterkunft = k < et.length - 1 && S.wps[s.bis].info;
    if (unterkunft && (unterkunft.tel || unterkunft.web || unterkunft.oh)) {
      const hi = document.createElement('div');
      hi.className = 'klein huette-info';
      if (unterkunft.tel) { const a = document.createElement('a'); a.href = 'tel:' + unterkunft.tel.replace(/[^\d+]/g, ''); a.textContent = '📞 ' + unterkunft.tel; hi.appendChild(a); }
      if (unterkunft.web) { const a = document.createElement('a'); a.href = unterkunft.web; a.target = '_blank'; a.rel = 'noopener'; a.textContent = '🌐 Webseite, reservieren'; hi.appendChild(a); }
      if (unterkunft.oh) { const sp = document.createElement('span'); sp.textContent = '🕘 ' + unterkunft.oh; hi.appendChild(sp); }
      div.appendChild(hi);
    }
    // ab Tag 2 eine eigene Startzeit (z. B. Frühstück auf der Hütte erst um 7); leer = wie Tag 1
    if (k > 0) {
      const lab = document.createElement('label');
      lab.className = 'klein etappe-start';
      lab.textContent = 'Start an Tag ' + (k + 1) + ' ';
      const inp = document.createElement('input');
      inp.type = 'time'; inp.step = 300; inp.value = eigenerStart(k); inp.dataset.tag = k;
      const leer = document.createElement('small');
      leer.textContent = inp.value ? '' : ' leer: wie Tag 1' + ($('startZeit').value ? ' (' + $('startZeit').value + ')' : '');
      inp.title = 'leer: wie an Tag 1' + ($('startZeit').value ? ' (' + $('startZeit').value + ')' : '');
      inp.onchange = () => {
        const i = nachtVorTag(k);
        if (i < 0) return;
        const w = Object.assign({}, S.wps[i]);
        if (/^\d{2}:\d{2}$/.test(inp.value)) w.start = inp.value; else delete w.start;
        S.wps[i] = w;
        entwurfSichern(); zeitplanZeigen();
        if (typeof stoppsZeigen === 'function') stoppsZeigen();
      };
      lab.appendChild(inp); lab.appendChild(leer);
      div.appendChild(lab);
    }
    // die Punkte dieses Tages (stoppsZeigen legt sie hier hinein)
    const pk = document.createElement('div');
    pk.className = 'etappe-punkte'; pk.dataset.tag = k;
    div.appendChild(pk);
    box.appendChild(div);
  });
  const b = document.createElement('button');
  b.className = 'knopf'; b.id = 'bEtappenReise'; b.textContent = '📔 Als Reise ins Tagebuch';
  b.onclick = () => etappenAlsReise(et, tag);
  box.appendChild(b);
  box.hidden = false;
  stoppsInEtappen();
  return knapp;
}
// einen Tag zeigen (k) oder alle (null): Karte auf den Tag, Linien der anderen Tage blass, nur seine Etappenkarte
function tagZeigen(k, et) {
  tagFokus = k;
  document.querySelectorAll('#etappen .tag-chips .chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.tag === (k == null ? '' : String(k)))));
  document.querySelectorAll('#etappen .etappe').forEach(d => { d.hidden = k != null && +d.dataset.tag !== k; });
  zeichenRoute();
  const e = S.ergebnis;
  if (!e) return;
  const s = k == null ? null : et[k];
  const pts = s ? e.pts.filter(p => p.d >= s.vonD - 0.01 && p.d <= s.bisD + 0.01) : e.pts;
  if (pts.length > 1) einpassen(L.latLngBounds(pts.map(p => [p.lat, p.lon])));
}
// Mehrtagestour: Punkte aus der Liste in die Karte ihres Tages (Tag, Strecke, Zeit und Punkte beieinander)
function stoppsInEtappen() {
  document.querySelectorAll('#stopps .stopp[data-tag]').forEach(z => {
    const ziel = document.querySelector('#etappen .etappe-punkte[data-tag="' + z.dataset.tag + '"]');
    if (ziel) ziel.appendChild(z);
  });
}
// Reise im Tagebuch über die Tage der Etappen anlegen (gegangene Touren dieser Tage zeigt das Tagebuch von selbst)
function etappenAlsReise(et, tag) {
  const tage = et.length;
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const von = iso(tag), bis = iso(new Date(tag.getFullYear(), tag.getMonth(), tag.getDate() + tage - 1));
  const name = ((S.name || '').trim() || 'Mehrtagestour').slice(0, 120);
  // die Etappen kommen mit (das Heft der Reise zeigt sie je Tag)
  const etappen = et.map((s, k) => ({ ziel: String(S.wps[s.bis].name || (k === tage - 1 ? 'Ziel' : 'Übernachtung ' + (k + 1))).slice(0, 120),
    meter: Math.round(s.meter), auf: Math.round(s.auf), ab: Math.round(s.ab), zeit: Math.round(s.zeit * 100) / 100 }));
  const d = tagebuchLesen();
  const da = d.reisen.find(r => r.name === name && r.von === von && r.bis === bis);
  if (da) {
    da.etappen = etappen;
    if (tagebuchSchreiben(d)) melde('Diese Reise steht schon im Tagebuch; die Etappen sind jetzt aktuell.', 5);
    return;
  }
  d.reisen.push({ id: 'r' + tbId(), name, von, bis, etappen });
  if (!tagebuchSchreiben(d)) return;
  melde('Reise „' + name + '“ (' + tage + ' Tage) im Tagebuch angelegt.', 5);
  reiter('tagebuch');
  reiseZeigen(d.reisen[d.reisen.length - 1].id);
}
// Zeile unter einem Stopp: geöffnet bei Ankunft? (nur mit Öffnungszeiten aus OSM)
function besuchHtml(w, an) {
  const oh = w.info && w.info.oh;
  if (!oh) return an && w.name ? '<small>an ' + R.uhr(an) + ' Uhr</small>' : '';
  const quelle = ohQuelleHtml(w);
  if (!an) return '<small>' + oeffnungKurz(oh) + '</small>' + quelle;
  const b = R.oeffnungBesuch(oh, an, +w.min || 0);
  if (b.zustand === 'unbekannt') return '<small>an ' + R.uhr(an) + ' Uhr · Öffnungszeiten: ' + R.esc(oh) + '</small>' + quelle;
  // vage: laut OSM wohl geöffnet, aber ohne sichere Uhrzeit (keine Warnung, aber auch kein grünes „geöffnet“)
  const zeichen = { offen: '●', knapp: '⚠️', zu: '⛔', vage: '❔' }[b.zustand];
  return '<small>an ' + R.uhr(an) + ' Uhr · <span class="oh oh-' + ({ offen: 'offen', knapp: 'bald', zu: 'zu', vage: 'vage' }[b.zustand]) + '">' + zeichen + ' ' + R.esc(b.text) + '</span></small>' + quelle;
}
// woher die Zeiten stammen, wie alt sie sind, und wo man nachsieht (OSM irrt bei Sanierung und Saisonpause, Abgleich 03.11.)
function ohQuelleHtml(w) {
  const i = w.info || {}, stand = R.ohStand(i.ohd, new Date());
  return '<small class="oh-quelle">laut OpenStreetMap' + (stand ? ', ' + R.esc(stand.text) + (stand.alt ? ' ⚠️ über 2 Jahre alt' : '') : '') + ' · ' +
    (i.web ? '<a href="' + R.esc(i.web) + '" target="_blank" rel="noopener">Webseite</a> · ' : '') +
    '<a href="' + R.esc(R.googleOrtLink(w.name || '', i.adr || '', w.lat, w.lon)) + '" target="_blank" rel="noopener">Google Maps</a></small>';
}
// Stopps, die bei Ankunft zu sind oder knapp werden (für den Hinweis im Zeitplan)
function besuchProbleme() {
  const an = stoppAnkunft();
  return S.wps.map((w, i) => w.info && w.info.oh && an[i] ? R.oeffnungBesuch(w.info.oh, an[i], +w.min || 0).zustand : '')
    .filter(z => z === 'zu' || z === 'knapp').length;
}

// Liste der Stopps mit Besichtigungszeit (sobald ein Punkt einen Namen hat oder im Stadtmodus)
const MINUTEN = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180];
function stoppsZeigen() {
  const box = $('stopps');
  box.innerHTML = '';
  // Liste in der Stadt, mit benannten Stopps oder ab einem Zwischenpunkt (dann lässt sich umsortieren)
  if (S.fest || S.wps.length < 2 || !(S.modus === 'stadt' || S.wps.length >= 3 || S.wps.some(w => w.name || w.nacht || w.notiz))) return;
  const n = S.wps.length, ankunft = stoppAnkunft();
  // verschiebbar ist alles außer dem Start und, bei einer Rundtour, dem Schluss (der Start bleibt, „⇄ Umkehren“ dreht die Tour)
  const rundTour = n > 2 && R.abstand(S.wps[n - 1], S.wps[0]) < 30, letzter = rundTour ? n - 2 : n - 1;
  const mehrtags = S.wps.some(w => w.nacht);
  document.querySelectorAll('#etappen .etappe-punkte').forEach(x => { x.innerHTML = ''; });
  S.wps.forEach((w, i) => {
    const rund = i === n - 1 && n > 2 && R.abstand(w, S.wps[0]) < 30;
    const d = document.createElement('div');
    d.className = 'stopp';
    d.dataset.i = i;
    // Tag des Punkts: der Start gehört zu Tag 1, jeder weitere Punkt zum Tag, an dessen Ende er liegt
    if (mehrtags) d.dataset.tag = i === 0 ? 0 : stueckTag(i - 1);
    const nr = i === 0 ? 'S' : rund ? 'S' : i === n - 1 ? 'Z' : String(i);
    d.innerHTML = '<span class="nr' + (nr === 'S' ? ' s' : '') + '">' + nr + '</span><span class="name">' +
      R.esc(w.name || (i === 0 ? 'Start' : rund ? 'zurück zum Start' : i === n - 1 ? 'Ziel' : w.nacht ? 'Übernachtung' : 'Stopp ' + i)) + (w.nacht ? ' 🛏' : '') + besuchHtml(w, ankunft[i]) + (w.notiz ? '<span class="klein stopp-notiz">📝 ' + R.esc(w.notiz) + '</span>' : '') + '</span>';
    if (!rund) {
      const sel = document.createElement('select');
      sel.title = 'Besichtigungszeit';
      const wert = +w.min || 0;
      MINUTEN.concat(MINUTEN.includes(wert) ? [] : [wert]).sort((a, b) => a - b).forEach(m => {
        const o = document.createElement('option'); o.value = m; o.textContent = m ? m + ' min' : '– min'; if (m === wert) o.selected = true; sel.appendChild(o);
      });
      sel.onchange = () => { S.wps[i] = Object.assign({}, S.wps[i], { min: +sel.value }); entwurfSichern(); zeigen(); };
      d.appendChild(sel);
    }
    if (i >= 1 && i <= letzter && letzter >= 2) {
      // Griff zum Ziehen (vorn in der Zeile); ▲▼ bleiben für Maus und Tastatur
      const g = document.createElement('button');
      g.type = 'button'; g.className = 'griff'; g.textContent = '≡'; g.title = 'Ziehen zum Umsortieren'; g.setAttribute('aria-label', 'Ziehen zum Umsortieren');
      g.onpointerdown = ev => stoppZiehen(ev, i, letzter);
      d.prepend(g);
      for (const [zeichen, d2, titel] of [['▲', -1, 'Nach oben'], ['▼', 1, 'Nach unten']]) {
        const b = document.createElement('button');
        b.className = 'schieben'; b.textContent = zeichen; b.title = titel; b.setAttribute('aria-label', titel);
        b.disabled = i + d2 < 1 || i + d2 > letzter;
        b.onclick = () => stoppVerschieben(i, d2);
        d.appendChild(b);
      }
    }
    // Mehrtagestour: an jedem Zwischenpunkt den Tag beenden (oder die Übernachtung wieder weg)
    if (mehrtags && i > 0 && i < n - 1) {
      const b = document.createElement('button');
      b.className = 'nacht-knopf' + (w.nacht ? ' an' : '');
      b.textContent = '🛏'; b.title = w.nacht ? 'Übernachtung entfernen' : 'Tag hier beenden';
      b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', String(!!w.nacht));
      b.onclick = () => nachtUmschalten(i);
      d.appendChild(b);
    }
    const nb = document.createElement('button');
    nb.type = 'button'; nb.className = 'notiz-knopf' + (w.notiz ? ' an' : ''); nb.textContent = '📝';
    nb.title = w.notiz ? 'Notiz ändern' : 'Notiz zum Punkt'; nb.setAttribute('aria-label', nb.title);
    nb.onclick = () => notizFenster(i);
    d.appendChild(nb);
    const x = document.createElement('button');
    x.title = 'Entfernen'; x.textContent = '✕';
    x.onclick = () => wegpunktWeg(i);
    d.appendChild(x);
    box.appendChild(d);
  });
  if (mehrtags) stoppsInEtappen();
  if (S.wps.some(w => w.info && w.info.oh)) {
    const hinweis = document.createElement('p');
    hinweis.className = 'klein oh-hinweis';
    hinweis.textContent = 'Öffnungszeiten aus OpenStreetMap, von Freiwilligen eingetragen und nicht immer aktuell (Sanierung, Saisonpause). ' +
      'In einer Stichprobe stimmten 11 von 19 mit Google überein, keine Quelle war durchweg richtig: vor dem Besuch über Webseite oder Google Maps nachsehen.';
    box.appendChild(hinweis);
  }
}

// Stopp an eine andere Stelle ziehen (Griff ≡): die Zeile folgt dem Finger, eine Linie zeigt, wo sie landet.
// Am oberen oder unteren Rand des Blatts scrollt der Inhalt mit (je näher am Rand, desto schneller), lange Listen gehen so ganz.
const ZIEH_RAND = 48;
function stoppZiehen(ev, i, letzter) {
  ev.preventDefault();
  const g = ev.currentTarget, zeile = g.closest('.stopp');
  const zeilen = [...document.querySelectorAll('#etappen .stopp[data-i], #stopps .stopp[data-i]')].filter(z => z.offsetParent && +z.dataset.i >= 1 && +z.dataset.i <= letzter);
  // Grenze beim Start festhalten: die verschobene Zeile (position:relative) vergrößert sonst die Scrollhöhe selbst,
  // und unten ginge es endlos ins Leere weiter
  const box = zeile.closest('.inhalt'), s0 = box ? box.scrollTop : 0, sMax = box ? Math.max(0, box.scrollHeight - box.clientHeight) : 0;
  const y0 = ev.clientY;
  let ziel = i, y = y0, uhr = 0;
  try { g.setPointerCapture(ev.pointerId); } catch (e) { /* ältere Browser */ }
  zeile.classList.add('zieht');
  const weg = () => zeilen.forEach(z => z.classList.remove('ziel-ober', 'ziel-unter'));
  const folgen = () => {
    zeile.style.transform = 'translateY(' + (y - y0 + (box ? box.scrollTop - s0 : 0)) + 'px)';
    weg();
    ziel = i;
    for (const z of zeilen) {
      if (z === zeile) continue;
      const r = z.getBoundingClientRect(), j = +z.dataset.i;
      if (j < i && y < r.top + r.height / 2) { ziel = Math.min(ziel, j); }
      if (j > i && y > r.top + r.height / 2) { ziel = Math.max(ziel, j); }
    }
    const zz = zeilen.find(z => +z.dataset.i === ziel);
    if (zz && ziel !== i) zz.classList.add(ziel < i ? 'ziel-ober' : 'ziel-unter');
  };
  // je Bild höchstens 16 px; hört auf, wenn der Finger den Rand verlässt oder der Inhalt am Ende ist
  const rollen = () => {
    uhr = 0;
    if (!box) return;
    const r = box.getBoundingClientRect();
    const v = y < r.top + ZIEH_RAND ? -(r.top + ZIEH_RAND - y) : y > r.bottom - ZIEH_RAND ? y - (r.bottom - ZIEH_RAND) : 0;
    if (!v) return;
    const vor = box.scrollTop;
    const neu = Math.max(0, Math.min(sMax, vor + Math.max(-16, Math.min(16, Math.round(v / 3) || Math.sign(v)))));
    if (neu === vor) return;
    box.scrollTop = neu;
    if (box.scrollTop === vor) return;
    folgen();
    uhr = requestAnimationFrame(rollen);
  };
  g.onpointermove = e => {
    y = e.clientY;
    folgen();
    if (!uhr) uhr = requestAnimationFrame(rollen);
  };
  g.onpointerup = g.onpointercancel = () => {
    g.onpointermove = g.onpointerup = g.onpointercancel = null;
    cancelAnimationFrame(uhr); uhr = 0;
    zeile.style.transform = ''; zeile.classList.remove('zieht'); weg();
    if (ziel !== i) stoppVerschiebenNach(i, ziel);
  };
}
function stoppVerschiebenNach(i, j) {
  if (i === j || j < 1 || j >= S.wps.length) return;
  merken();
  const w = S.wps.slice(), [x] = w.splice(i, 1);
  w.splice(j, 0, x);
  S.wps = w;
  neuBerechnen();
}

// Stopp eine Stelle nach oben oder unten; Rückgängig holt die alte Reihenfolge
function stoppVerschieben(i, d) {
  const j = i + d;
  if (j < 1 || j >= S.wps.length) return;
  merken();
  const w = S.wps.slice();
  [w[i], w[j]] = [w[j], w[i]];
  S.wps = w;
  neuBerechnen();
}

// Reihenfolge der Stopps verkürzen; Start bleibt, eine Rundtour bleibt eine Rundtour
$('bOrdnen').onclick = () => {
  const n = S.wps.length;
  if (n < 4) return;
  const rund = R.abstand(S.wps[0], S.wps[n - 1]) < 30;
  const mitte = rund ? S.wps.slice(1, -1) : S.wps.slice(1);
  const vorher = R.wegLaenge(S.wps[0], mitte, rund);
  const neu = R.wegOrdnen(S.wps[0], mitte, rund);
  const nachher = R.wegLaenge(S.wps[0], neu, rund);
  if (nachher >= vorher - 1) { melde('Die Reihenfolge ist schon kurz.'); return; }
  merken();
  S.wps = [S.wps[0]].concat(neu, rund ? [S.wps[n - 1]] : []);
  melde('Reihenfolge geändert: etwa ' + R.kmText(vorher - nachher) + ' kürzer (Luftlinie).', 7, RUECK);
  neuBerechnen();
};

// Bedienknöpfe
$('bZurueck').onclick = rueckgaengig;
function rueckgaengig() {
  if (!S.verlauf.length || S.fest) return;
  const v = JSON.parse(S.verlauf.pop());
  S.wps = Array.isArray(v) ? v : v.wps;
  if (v.profil && PROFILE[v.profil] && v.profil !== S.profil) { S.profil = v.profil; $('profilwahl').value = v.profil; }
  neuBerechnen();
}
$('bRund').onclick = () => { if (S.wps.length >= 2) wegpunktDazu(S.wps[0].lat, S.wps[0].lon); };

// Runde mit Wunschlänge: Dreieck ab dem Start (sonst Standort, sonst Kartenmitte), über Wege geroutet; ist die Länge
// mehr als 12 % daneben, wird das Dreieck mit dem gemessenen Umweg neu bemessen (höchstens dreimal)
let rundRichtung = Math.floor(Math.random() * 360), rundLaeuft = false;
$('bRunde').onclick = () => {
  const auf = $('rundFeld').hidden;
  $('rundFeld').hidden = !auf;
  $('bRunde').setAttribute('aria-expanded', String(auf));
};
async function rundkurs(andereRichtung) {
  if (rundLaeuft) return;
  if (S.fest) { melde('Das ist eine geöffnete Spur. Für eine neue Planung „✕ Neu“ tippen.'); return; }
  const soll = +$('rundLaenge').value * 1000;
  let start = S.wps[0], woher = '';
  if (!start) {
    if (standortFrisch()) { start = { lat: U.pos.lat, lon: U.pos.lon }; woher = ' ab deinem Standort'; }
    else { const c = karte.getCenter(); start = { lat: c.lat, lon: c.lng }; woher = ' ab der Kartenmitte'; }
  }
  if (andereRichtung) rundRichtung = (rundRichtung + 72) % 360;
  rundLaeuft = true;
  $('bRundeLos').disabled = $('bRundeAnders').disabled = true;
  merken();
  try {
    let umweg = 1.3;
    for (let versuch = 0; versuch < 3; versuch++) {
      const [p1, p2] = R.rundkursPunkte(start, soll, rundRichtung, umweg);
      const meine = [{ lat: start.lat, lon: start.lon }, p1, p2, { lat: start.lat, lon: start.lon }];
      S.wps = meine;
      const rechnung = neuBerechnen(), meinLauf = lauf;
      await rechnung;
      // inzwischen anders geplant (Punkt gesetzt oder gezogen, umgekehrt, Tour geöffnet, Neu): diese Runde nicht weiter
      // verfolgen; Punkt setzen und ziehen ändern dasselbe Feld, darum zählt die Laufnummer der Berechnung
      if (S.wps !== meine || lauf !== meinLauf) return;
      if (!S.ergebnis || S.stuecke.some(s => s.quelle === 'linie')) break;
      const ist = S.ergebnis.laenge;
      if (Math.abs(ist - soll) / soll <= 0.12) break;
      umweg = Math.min(3, Math.max(1, umweg * ist / soll));
    }
    if (S.ergebnis) {
      einpassen(L.latLngBounds(S.ergebnis.pts.map(p => [p.lat, p.lon])));
      melde('Runde' + woher + ': ' + R.kmText(S.ergebnis.laenge) + ' (gewünscht ' + R.kmText(soll) + '). Punkte lassen sich ziehen.', 6);
    }
  } finally {
    rundLaeuft = false;
    $('bRundeLos').disabled = false;
    $('bRundeAnders').disabled = !S.ergebnis;
  }
}
$('bRundeLos').onclick = () => rundkurs(false);
$('bRundeAnders').onclick = () => rundkurs(true);
$('bUmkehren').onclick = () => {
  if (S.fest) { spurUmkehren(S.fest.pts); S.stuecke = [{ pts: S.fest.pts, abschnitte: S.fest.abschnitte ? S.fest.abschnitte.slice().reverse() : [], quelle: 'spur' }]; auswertenUndZeigen(); return; }
  merken(); S.wps.reverse(); neuBerechnen();
};
// Spur umkehren: eine Lücke steht am ersten Punkt nach dem Sprung; umgekehrt ist das der Punkt, der vorher davor lag
function spurUmkehren(pts) {
  const luecke = pts.map(p => !!p.luecke);
  pts.forEach((p, i) => { if (luecke[i + 1]) p.luecke = true; else delete p.luecke; });
  pts.reverse();
}
$('bNeu').onclick = () => {
  ebeneDateiPunkte.clearLayers();   // Wegpunkte einer geöffneten GPX-Tour (60-touren.js)
  ebeneVergleich.clearLayers();
  ebeneFotos.clearLayers();
  if (S.wps.length) merken();
  S.wps = []; S.fest = null; S.tourId = null; S.name = ''; $('tourname').value = ''; zeitplanSetzen(null);
  delete $('planOrdner').dataset.neu;
  ebeneOrte.clearLayers();
  neuBerechnen();
};
$('profilwahl').onchange = e => {
  const vorher = S.profil;
  S.profil = e.target.value; SPEICHER.schreiben('profil', S.profil);
  // weg von der Mehrtagestour: Übernachtungen und gesetzte Punkte zurück (Rückgängig holt sie wieder)
  if (vorher === 'mehrtag' && S.profil !== 'mehrtag' && S.wps.some(w => w.nacht)) {
    merken();
    S.wps = S.wps.filter((w, i) => !(w.auto && i > 0 && i < S.wps.length - 1)).map(w => { const x = Object.assign({}, w); delete x.nacht; delete x.auto; delete x.start; return x; });
    melde('Wieder eine Tagestour.', 7, RUECK);
  }
  if (S.profil === 'mehrtag') mehrtagGeteilt.clear();
  tempoFelder();
  einstellTextSetzen();
  // wer laufen geht, will meist die Kilometer hören: einmal einschalten, abschalten bleibt möglich
  if (artAktuell() === 'lauf' && !SPEICHER.lesen('kmAnsageGewaehlt', false)) { $('kmAnsage').checked = true; SPEICHER.schreiben('kmAnsage', true); }
  aktivitaetAusPlanen();   // die Aktivität unter Unterwegs geht mit
  neuBerechnen();
};
$('pacewahl').onchange = e => { S.pace = +e.target.value; einstellTextSetzen(); SPEICHER.schreiben('pace', S.pace); if (S.stuecke.length) auswertenUndZeigen(); };
// „Mehr“ in der Aktionsleiste (nur am Telefon sichtbar): weitere Funktionen auf- und zuklappen
$('bMehr').onclick = () => {
  const offen = !$('aktionen').classList.contains('offen');
  $('aktionen').classList.toggle('offen', offen);
  $('bMehr').setAttribute('aria-expanded', String(offen));
  $('bMehr').innerHTML = offen ? '▴<span class="txt"> Weniger</span>' : '⋯<span class="txt"> Mehr</span>';
  $('bMehr').setAttribute('aria-label', offen ? 'Weniger' : 'Mehr');
};
// „Eigenes“ (aus den Aufzeichnungen) kann denselben Wert wie Zügig haben: welche Zeile gewählt ist, steht in tempoEigen
$('tempowahl').onchange = e => { S.tempo = +e.target.value; einstellTextSetzen(); SPEICHER.schreiben('tempo', S.tempo);
  SPEICHER.schreiben('tempoEigen', !!e.target.selectedOptions[0] && e.target.selectedOptions[0].id === 'tempoEigen'); if (S.stuecke.length) auswertenUndZeigen(); };
$('tourname').oninput = e => { S.name = e.target.value; entwurfSichern(); planDetailsTextSetzen(); };

// Aufklappbare Zeilen im Planen (am Telefon; am PC ist der Inhalt immer offen, die Kopfzeile versteckt)
function klapp(box, auf) {
  box.classList.toggle('offen', auf);
  box.querySelector('.klapp-kopf').setAttribute('aria-expanded', String(auf));
}
document.querySelectorAll('.klapp-kopf').forEach(b => { b.onclick = () => klapp(b.parentElement, !b.parentElement.classList.contains('offen')); });
// Art und Tempo in einer Zeile: „🥾 Wandern · Normal“ (Werte auch nach Tour öffnen oder Rundgang, darum aus den Feldern)
const ART_ZEICHEN = { wandern: '🥾', mehrtag: '🛏', stadt: '🚶', laufen: '🏃', rad: '🚲', kurz: '📏', linie: '📐' };
function gewaehlt(id) { const s = $(id); return s.selectedIndex >= 0 ? s.options[s.selectedIndex].text : ''; }
function einstellTextSetzen() {
  const p = $('profilwahl').value;
  $('einstellText').textContent = (ART_ZEICHEN[p] || '🥾') + ' ' + gewaehlt('profilwahl') + ' · ' + gewaehlt(artAktuell() === 'lauf' ? 'pacewahl' : 'tempowahl');
}
// Name und Zeitplan in einer Zeile: was eingetragen ist, sonst wozu die Zeile da ist
function planDetailsTextSetzen() {
  const teile = [];
  if ((S.name || '').trim()) teile.push(S.name.trim());
  if ($('startTag').value) teile.push(new Date($('startTag').value + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' }));
  if ($('startZeit').value) teile.push('ab ' + $('startZeit').value);
  if (+$('pausewahl').value) teile.push(gewaehlt('pausewahl') + ' Pause');
  $('planDetailsText').textContent = '🗓 ' + (teile.length ? teile.join(' · ') : 'Name, Tag und Startzeit');
}
// Einstiege ohne Route
$('eRunde').onclick = () => {
  $('rundFeld').hidden = false;
  $('bRunde').setAttribute('aria-expanded', 'true');
  $('rundFeld').scrollIntoView({ block: 'nearest' });
};
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); rueckgaengig(); }
});

// Entwurf: die gerade offene Planung übersteht ein Neuladen, samt berechneter Teilstücke,
// damit beim Neuladen nichts neu angefragt werden muss
function entwurfSichern() {
  if (S.fest) return;
  const ent = { wps: S.wps, name: S.name, tourId: S.tourId, modus: S.modus, zeit: zeitplanLesen() };
  if (S.stuecke.length && S.stueckeFuer === stueckSignatur()) Object.assign(ent, planPacken());
  if (!SPEICHER.schreiben('entwurf', ent)) SPEICHER.schreiben('entwurf', { wps: S.wps, name: S.name, tourId: S.tourId });
}
// wozu die berechneten Teilstücke gehören: Wegewahl und Koordinaten (Namen und Besichtigungszeiten ändern nichts am Weg)
function stueckSignatur() { return S.profil + '|' + S.wps.map(w => w.lat.toFixed(6) + ',' + w.lon.toFixed(6)).join(';'); }
function planPacken() {
  return {
    profil: S.profil,
    spur: spurPacken(R.auswerten(S.stuecke, 1).pts),
    stuecke: S.stuecke.map(s => ({ n: s.pts.length, q: s.quelle, a: s.abschnitte.map(a => [Math.round(a.m), tagsText(a.tags)]),
      h: (s.hinweise || []).map(x => [x.i, x.cmd, x.exit]) }))
  };
}
// Gegenstück: Teilstücke aus gepackter Spur zurückbauen und in den Speicher legen.
// Gerade Linien, die nur Ersatz für einen fehlgeschlagenen Abschnitt waren, kommen nicht in den Speicher:
// beim nächsten Ändern wird dort neu gefragt.
function planEntpacken(wps, profil, spur, stuecke) {
  const pts = spurEntpacken(spur), out = [];
  let i = 0;
  stuecke.forEach((s, k) => {
    const st = { pts: pts.slice(i, i + s.n), abschnitte: s.a.map(a => ({ m: a[0], tags: R.tagsLesen(a[1]) })), quelle: s.q,
      hinweise: (s.h || []).map(x => ({ i: x[0], cmd: x[1], exit: x[2] })) };
    i += s.n - 1;
    out.push(st);
    const sch = schluessel(wps[k], wps[k + 1], profil);
    // vor Stufe 4 gespeichert (kein Feld h): nicht in den Speicher, damit neu gerechnet wird; die Linie bleibt als Ersatz
    if (s.q === 'brouter' && !s.h) ersatz.set(sch, st);
    else if (s.q !== 'linie' || profil === 'linie') cache.set(sch, st);
  });
  return out;
}
