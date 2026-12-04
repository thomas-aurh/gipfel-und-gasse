// Meine Touren: speichern, öffnen, GPX hinein und hinaus, Link teilen
function tourenLesen() { return SPEICHER.lesen('touren', []); }
// Dauerhafter Speicher (nur im Browser, siehe speicherSchuetzen): oben, weil tourenSchreiben sie liest
let speicherGeschuetzt = null, speicherGefragt = false;
function tourenSchreiben(liste) {
  // gefragt wird nur, wenn eine Tour dazukommt (nicht beim Löschen, Umsortieren oder Umbenennen)
  const dazu = !NATIV && !speicherGefragt && speicherGeschuetzt !== true && liste.length > tourenLesen().length;
  if (!SPEICHER.schreiben('touren', liste)) { melde('Speichern ging nicht: Der Browser-Speicher ist voll oder gesperrt.', 6); return false; }
  if (dazu) speicherSchuetzen();
  return true;
}

// Spur platzsparend: [lat, lon, ele] mit 5 Nachkommastellen und ganzen Metern
// Spur platzsparend: [lat, lon, ele] und, nur wenn vorhanden, Zeit (ms) und Lücken-Merker
function spurPacken(pts) {
  return pts.map(p => {
    const x = [+p.lat.toFixed(5), +p.lon.toFixed(5), p.ele == null ? null : Math.round(p.ele)];
    if (p.t || p.luecke) x.push(p.t || 0);
    if (p.luecke) x.push(1);
    return x;
  });
}
function spurEntpacken(a) {
  return a.map(x => { const p = { lat: x[0], lon: x[1], ele: x[2] }; if (x[3]) p.t = x[3]; if (x[4]) p.luecke = true; return p; });
}

function tourSpeichern() {
  const e = S.ergebnis;
  if (!e) return;
  const liste = tourenLesen();
  const name = (S.name || '').trim() || (S.fest ? 'Spur' : 'Tour') + ' vom ' + new Date().toLocaleDateString('de-DE');
  const tour = {
    id: S.tourId || ('t' + Date.now().toString(36)),
    // erneutes Speichern behält das ursprüngliche Datum (Statistik je Jahr)
    name, datum: ((liste.find(t => t.id === (S.tourId || '')) || {}).datum) || new Date().toISOString(),
    profil: S.profil, tempo: S.tempo, pace: S.pace,
    // [lat, lon, Name, Minuten, Info|0, Übernachtung 1|0, Notiz]: hintere Werte nur, wenn sie oder spätere gesetzt sind
    wps: S.fest ? null : S.wps.map(w => (w.name || w.min || w.info || w.nacht || w.notiz) ? [+w.lat.toFixed(6), +w.lon.toFixed(6), w.name || '', +w.min || 0]
      .concat(w.info || w.nacht || w.notiz ? [w.info || 0] : [], w.nacht || w.notiz ? [w.nacht ? 1 : 0] : [], w.notiz ? [w.notiz] : []) : [+w.lat.toFixed(6), +w.lon.toFixed(6)]),
    modus: S.modus,
    zeit: S.fest ? null : zeitplanLesen(),
    spur: spurPacken(e.pts),
    stuecke: S.fest ? null : planPacken().stuecke,
    art: S.fest ? (S.fest.art || 'spur') : 'plan',
    kurz: { laenge: e.laenge, auf: e.auf, ab: e.ab, zeit: e.zeit + (S.fest ? 0 : besichtigung() / 60) }
  };
  // Ordner aus der Auswahl neben dem Namen (bei einer gespeicherten Tour steht dort ihr Ordner)
  const ordner = $('nameZeile').hidden ? ((liste.find(t => t.id === tour.id) || {}).ordner || '') : planOrdnerWert();
  if (ordner) tour.ordner = ordner;
  const i = liste.findIndex(t => t.id === tour.id);
  if (i >= 0) liste[i] = tour; else liste.unshift(tour);
  if (!tourenSchreiben(liste)) return;
  S.tourId = tour.id; S.name = name; $('tourname').value = name;
  delete $('planOrdner').dataset.neu;
  zeichenRoute();   // Linie und Marke in der Farbe des Ordners
  entwurfSichern();
  tourenZeigen();
  melde('Gespeichert: ' + name + (tour.ordner ? ' (Ordner „' + tour.ordner + '“)' : ''));
}
// Spur (z. B. Aufzeichnung) direkt ablegen, ohne die offene Planung zu ersetzen
// extra (aus GPX-Dateien): profil, punkte [[lat, lon, Name, Art]], quelle, dateiDauer
function spurAlsTour(name, pts, art, extra) {
  extra = extra || {};
  const profil = PROFILE[extra.profil] ? extra.profil : 'wandern', pArt = PROFILE[profil].art;
  const e = R.auswerten([{ pts, abschnitte: [] }], pArt === 'lauf' ? S.pace : S.tempo, pArt);
  const liste = tourenLesen();
  const tour = { id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, datum: new Date().toISOString(), profil, tempo: S.tempo, pace: S.pace, wps: null,
    spur: spurPacken(e.pts), stuecke: null, art, kurz: { laenge: e.laenge, auf: e.auf, ab: e.ab, zeit: e.zeit } };
  if (extra.punkte && extra.punkte.length) tour.punkte = extra.punkte;
  if (extra.quelle) tour.quelle = extra.quelle;
  if (extra.dateiDauer) tour.dateiDauer = extra.dateiDauer;
  if (extra.plan) tour.plan = extra.plan;
  // Aufzeichnung: Aktivität (wandern, spaziergang, laufen, rad, mtb) und Bewegungszeit je Kilometer (ms)
  if (extra.aktivitaet) tour.aktivitaet = extra.aktivitaet;
  if (extra.kmZeiten && extra.kmZeiten.length) tour.kmZeiten = extra.kmZeiten.map(x => Math.round(+x) || 0);   // Aufzeichnung: die geplante Tour, die beim Gehen offen war (Plan gegen gegangen)
  liste.unshift(tour);
  if (!tourenSchreiben(liste)) return false;
  tourenZeigen();
  melde('Gespeichert: ' + name);
  if (art === 'aufzeichnung') {
    // Reiseziele an der Spur abhaken (sofort, mit Rückgängig); danach das Gipfelbuch (im Hintergrund, braucht Paket oder Netz)
    const ab = zieleAbhaken(e.pts, 'tour', pts[0] && pts[0].t);
    if (ab) melde(ab.text, 8, { tun: ab.zurueck });
    gipfelNachTour(liste[0], ab);
  }
  return liste[0].id;
}
// beim Speichern einer Aufzeichnung: die geöffnete Planung (nicht selbst eine Aufzeichnung), sonst null
function offenePlanung() {
  const t = S.tourId && S.ergebnis && tourenLesen().find(x => x.id === S.tourId);
  return t && t.art !== 'aufzeichnung' ? t.id : null;
}
function tagsText(t) { return Object.entries(t).map(([k, v]) => k + '=' + v).join(' '); }

// Einstieg „Letzte Tour“ im leeren Planen: die zuletzt gespeicherte geplante Tour
function letzteTourZeigen() {
  const t = tourenLesen().find(x => x.art === 'plan');
  $('eLetzte').hidden = !t;
  if (!t) return;
  $('eLetzte').dataset.id = t.id;
  $('eLetzteName').textContent = t.name + (t.kurz && t.kurz.laenge ? ' · ' + R.kmText(t.kurz.laenge) : '');
}
$('eLetzte').onclick = () => tourAnsehen($('eLetzte').dataset.id);
$('eAufz').onclick = () => reiter('unterwegs');

// Tourseite: die Tour liegt geöffnet auf der Karte; hier Kennzahlen und die nächsten Schritte (Los, Bearbeiten, Teilen)
function tourAnsehen(id) {
  parkLauf++; $('tParkListe').innerHTML = ''; $('tParkStatus').hidden = true;
  tourOeffnen(id);
  if (S.tourId === id) reiter('tour');
}
function tourSeiteZeigen() {
  const t = tourenLesen().find(x => x.id === S.tourId);
  $('tourName').textContent = S.name || (t && t.name) || 'Tour';
  $('tourArt').textContent = t ? tourZeichen(t) + ' ' + ({ aufzeichnung: AKTIVITAETEN[t.aktivitaet] ? AKTIVITAETEN[t.aktivitaet].name + ' · ' + AKTIVITAETEN[t.aktivitaet].weg : 'gegangen', spur: 'GPX-Spur' }[t.art] || 'geplant') + (t.quelle ? ' aus ' + t.quelle : '') +
    ' · gespeichert am ' + new Date(t.datum).toLocaleDateString('de-DE') : '';
  const zahl = (id, text) => '<div class="zahl"><b>' + R.esc($(id).textContent) + '</b><span>' + R.esc(text) + '</span></div>';
  $('tourZahlen').innerHTML = S.ergebnis ? zahl('zLaenge', 'Strecke') + zahl('zZeit', $('zZeitText').textContent) + zahl('zAuf', 'Aufstieg') +
    zahl('zAb', 'Abstieg') + zahl('zHoch', 'Höchster Punkt') + zahl('zSchwer', 'Schwierigkeit') +
    (t && t.dateiDauer ? '<div class="zahl"><b>' + R.esc(R.zeitText(t.dateiDauer, true)) + '</b><span>Dauer laut Datei</span></div>' : '') : '';
  tourOrdnerWahl(t);
  planVergleichZeigen(t);
  // Kilometer-Liste der Aufzeichnung (Bewegungszeit je km)
  const akt = t && AKTIVITAETEN[t.aktivitaet];
  kmListeZeigen($('tourKmFeld'), $('tourKmTitel'), $('tourKmListe'), (t && t.art === 'aufzeichnung' && t.kmZeiten) || [], akt ? akt.art : 'fuss');
  dateiPunkteZeigen(t);
  tourFotosZeigen(t);
  packlisteNeu();
  $('tLos').disabled = !S.ergebnis || !!S.rechnet;
  $('tLos').textContent = /beenden/.test($('bNavi').textContent) ? '🧭 Zur Navigation' : '▶ Los';
  $('tTeilen').hidden = $('bTeilen').hidden; $('tTeilen').disabled = $('bTeilen').disabled;
  $('tGpx').disabled = $('bGpx').disabled; $('tDrucken').disabled = $('bDrucken').disabled;
  tourAnreiseZeigen();
}
// Plan gegen gegangen (nur bei Aufzeichnungen): die verknüpfte Planung oder eine, die nahe am Start beginnt (bis 1 km);
// Strecke, Aufstieg, Zeit geplant gegen Bewegungszeit, Anteil auf der Planung (bis 50 m) und weiteste Abweichung.
// Die Planung liegt dabei gestrichelt auf der Karte
function aufzeichnungsPlan(gang) { return (gang.plan && tourenLesen().find(x => x.id === gang.plan && x.art !== 'aufzeichnung')) || null; }
function planVergleichZeigen(gang) {
  const box = $('tourVergleich'), sel = $('tourVergleichWahl');
  ebeneVergleich.clearLayers();
  if (!gang || gang.art !== 'aufzeichnung') { box.hidden = true; return; }
  const alle = tourenLesen(), plan = aufzeichnungsPlan(gang);
  const kandidaten = R.planKandidaten(alle, gang, 1000).filter(t => !plan || t.id !== plan.id).slice(0, 8);
  if (!plan && !kandidaten.length) { box.hidden = true; return; }
  box.hidden = false;
  sel.innerHTML = '<option value="">– nicht vergleichen –</option>' + (plan ? [plan] : []).concat(kandidaten)
    .map(t => '<option value="' + R.esc(t.id) + '">' + R.esc(t.name) + '</option>').join('');
  sel.value = plan ? plan.id : '';
  sel.onchange = () => {
    const liste = tourenLesen(), g = liste.find(x => x.id === gang.id);
    if (!g) return;
    if (sel.value) g.plan = sel.value; else delete g.plan;
    if (tourenSchreiben(liste)) planVergleichZeigen(g);
  };
  const erg = $('tourVergleichErgebnis');
  if (!plan) { erg.innerHTML = '<span class="klein">Eine Planung wählen, die zu dieser Tour gehört (beginnt bis 1 km vom Start).</span>'; return; }
  const pPts = spurEntpacken(plan.spur || []), gPts = spurEntpacken(gang.spur || []);
  const v = R.planVergleich(pPts, gPts, 50), h = R.bewegungStunden(gang.spur);
  const zeile = (was, geplant, gegangen) => '<tr><th>' + was + '</th><td>' + R.esc(geplant) + '</td><td>' + R.esc(gegangen) + '</td></tr>';
  erg.innerHTML = '<table class="vergleich"><tr><th></th><th>geplant</th><th>gegangen</th></tr>' +
    zeile('Strecke', R.kmText(plan.kurz.laenge), R.kmText(gang.kurz.laenge)) +
    zeile('Aufstieg', Math.round(+plan.kurz.auf || 0) + ' m', Math.round(+gang.kurz.auf || 0) + ' m') +
    zeile('Zeit', R.zeitText(plan.kurz.zeit), h != null ? R.zeitText(h, true) + ' in Bewegung' : '–') + '</table>' +
    (v ? '<p class="klein">' + Math.round(v.anteil * 100) + ' % auf der Planung (bis 50 m daneben)' + (v.maxAbw > 50 ? ', weiteste Abweichung ' + R.kmText(v.maxAbw) : '') + '.</p>' : '');
  if (pPts.length > 1) L.polyline(pPts.map(p => [p.lat, p.lon]), { color: '#555', weight: 3, opacity: 0.8, dashArray: '6 6', interactive: false, className: 'plan-vergleich' }).addTo(ebeneVergleich);
}

// Wegpunkte aus der GPX-Datei (z. B. Highlights aus komoot): auf der Karte und als Liste mit Lage an der Strecke
const PUNKT_ZEICHEN = { gipfel: '⛰️', einkehr: '🏠', parken: '🅿️', punkt: '📍' };
function dateiPunkteZeigen(t) {
  const ul = $('tourPunkte');
  ebeneDateiPunkte.clearLayers();
  ul.innerHTML = '';
  const pk = (t && t.punkte) || [];
  $('tourPunkteBox').hidden = !pk.length;
  if (!pk.length) return;
  const pts = S.ergebnis && S.ergebnis.pts;
  const liste = pk.map(p => {
    const lage = pts && pts.length > 1 ? R.aufStrecke(pts, { lat: p[0], lon: p[1] }) : null;
    return { lat: p[0], lon: p[1], name: p[2] || 'Wegpunkt', art: p[3], d: lage ? lage.d : null, abw: lage ? lage.abw : null };
  }).sort((a, b) => (a.d == null ? 1e9 : a.d) - (b.d == null ? 1e9 : b.d));
  $('tourPunkteTitel').textContent = 'Wegpunkte aus der Datei (' + liste.length + ')';
  for (const p of liste) {
    const z = PUNKT_ZEICHEN[p.art] || '📍';
    const wo = p.d != null ? 'bei ' + R.kmText(p.d) + (p.abw > 100 ? ' · ' + R.kmText(p.abw) + ' abseits' : '') : '';
    const m = L.marker([p.lat, p.lon], { icon: L.divIcon({ className: '', html: '<div class="ort-mk">' + z + '</div>', iconSize: [30, 30], iconAnchor: [15, 15] }) })
      .bindPopup('<b>' + z + ' ' + R.esc(p.name) + '</b>' + (wo ? '<br><span class="klein">' + R.esc(wo) + '</span>' : '')).addTo(ebeneDateiPunkte);
    const li = document.createElement('li');
    li.innerHTML = '<span class="zeichen">' + z + '</span><span class="was">' + R.esc(p.name) + (wo ? '<small>' + R.esc(wo) + '</small>' : '') + '</span>';
    li.onclick = () => { karte.setView([p.lat, p.lon], Math.max(karte.getZoom(), 15)); m.openPopup(); };
    ul.appendChild(li);
  }
}

// Anreise zum Start (Google Maps) und Parkplätze in der Nähe (OpenStreetMap, Kartenpaket oder Overpass)
function tourAnreiseZeigen() {
  const p = S.ergebnis && S.ergebnis.pts[0];
  ['tOepnv', 'tAuto', 'tParken'].forEach(id => { $(id).hidden = !p; });
  if (!p) return;
  $('tOepnv').href = R.anreiseLink(p.lat, p.lon, 'oepnv');
  $('tAuto').href = R.anreiseLink(p.lat, p.lon, 'auto');
}
let parkLauf = 0;
$('tParken').onclick = async () => {
  const p = S.ergebnis && S.ergebnis.pts[0];
  if (!p) return;
  const nr = ++parkLauf, st = $('tParkStatus'), ul = $('tParkListe');
  st.hidden = false; st.textContent = 'Suche Parkplätze bis 1 km um den Start …'; ul.innerHTML = '';
  try {
    const json = await orteHolen([{ lat: p.lat, lon: p.lon }], 1000);
    if (nr !== parkLauf) return;
    const plaetze = R.parkplaetze(R.orteLesen(json, null), p).slice(0, 6);
    st.textContent = plaetze.length ? plaetze.length + (plaetze.length === 1 ? ' Parkplatz' : ' Parkplätze') + ' bis 1 km um den Start' + (json.offline ? ' (aus dem Kartenpaket)' : '') + ':'
      : 'Kein öffentlicher Parkplatz bis 1 km um den Start in OpenStreetMap.';
    ebeneOrte.clearLayers();
    for (const o of plaetze) {
      const li = document.createElement('li');
      li.innerHTML = '<span class="zeichen">🅿️</span><span class="was">' + R.esc(o.name) + '<small>' + R.esc(R.parkText(o)) + '</small></span>' +
        '<a class="knopf" target="_blank" rel="noopener" href="' + R.esc(R.anreiseLink(o.lat, o.lon, 'auto')) + '">🚗 hin</a>';
      li.querySelector('a').onclick = ev => ev.stopPropagation();
      li.onclick = () => karte.setView([o.lat, o.lon], Math.max(karte.getZoom(), 16));
      ul.appendChild(li);
      L.marker([o.lat, o.lon], { icon: L.divIcon({ className: '', html: '<div class="ort-mk">🅿️</div>', iconSize: [30, 30], iconAnchor: [15, 15] }) })
        .bindPopup('<b>🅿️ ' + R.esc(o.name) + '</b><br><span class="klein">' + R.esc(R.parkText(o)) + '</span>').addTo(ebeneOrte);
    }
  } catch (err) {
    if (nr === parkLauf) st.textContent = 'Parkplätze nicht abrufbar: ' + err.message;
  }
};

$('tLos').onclick = () => {
  const laeuft = /beenden/.test($('bNavi').textContent);
  reiter('unterwegs');
  if (!laeuft) $('bNavi').click();
};
$('tBearbeiten').onclick = () => reiter('planen');
$('tTeilen').onclick = () => $('bTeilen').click();
$('tGpx').onclick = () => $('bGpx').click();
$('tDrucken').onclick = () => $('bDrucken').click();

function tourOeffnen(id) {
  const t = tourenLesen().find(x => x.id === id);
  if (!t) return;
  ebeneDateiPunkte.clearLayers();
  ebeneVergleich.clearLayers();
  ebeneFotos.clearLayers();
  // Fotos einer gegangenen Tour bleiben auf der Karte, solange die Tour offen ist (auch ohne die Tourseite)
  if (t.art === 'aufzeichnung') setTimeout(() => { if (S.tourId === t.id) tourFotosZeigen(t); }, 0);
  // Wegpunkte einer GPX-Tour bleiben auch im Planen auf der Karte, solange die Tour offen ist
  if (t.punkte) setTimeout(() => { if (S.tourId === t.id) dateiPunkteZeigen(t); }, 0);
  const pts = spurEntpacken(t.spur);
  lauf++;   // eine noch laufende Berechnung darf die geöffnete Tour nicht überschreiben
  S.rechnet = false;   // sie setzt das selbst nicht mehr zurück
  S.verlauf = []; S.tourId = t.id; S.name = t.name; $('tourname').value = t.name; zeitplanSetzen(t.zeit);
  S.profil = t.profil || 'wandern'; $('profilwahl').value = S.profil;
  // Tempo der Tour wiederherstellen, damit Geh- und Restzeit stimmen
  const tempoOpt = t.tempo && [...$('tempowahl').options].find(o => +o.value === +t.tempo);
  if (tempoOpt) { S.tempo = +t.tempo; $('tempowahl').value = tempoOpt.value; }
  if (t.pace && [...$('pacewahl').options].some(o => +o.value === +t.pace)) { S.pace = +t.pace; $('pacewahl').value = String(S.pace); }
  if (t.wps && t.stuecke) {
    // geplante Tour: Teilstücke aus der Spur zurückbauen, damit nichts neu angefragt werden muss
    S.fest = null;
    S.wps = t.wps.map(w => w.length > 2 ? Object.assign({ lat: w[0], lon: R.laengeNorm(w[1]), name: w[2] || undefined, min: w[3] || 0 }, w[4] ? { info: w[4] } : {}, w[5] === 1 ? { nacht: true } : {}, typeof w[6] === 'string' && w[6] ? { notiz: w[6] } : {}) : { lat: w[0], lon: R.laengeNorm(w[1]) });
    tagesStartAnwenden(t.zeit && t.zeit.tage);
    if (t.modus) modusSetzen(t.modus, { karte: true });
    S.stuecke = planEntpacken(S.wps, S.profil, t.spur, t.stuecke);
    S.stueckeFuer = stueckSignatur();
    zeichenWegpunkte();
    auswertenUndZeigen();
    // ältere Tour ohne Abbiegehinweise: im Hintergrund neu rechnen (scheitert das, bleibt die gespeicherte Linie)
    if (t.stuecke.some(s => s.q === 'brouter' && !s.h)) neuBerechnen();
    $('status').textContent = '';
  } else {
    spurAnzeigen(pts, t.name, t.art);
  }
  entwurfSichern();
  if (S.ergebnis) einpassen(L.latLngBounds(S.ergebnis.pts.map(p => [p.lat, p.lon])));
  reiter('planen');
}

// feste Spur (GPX oder Aufzeichnung) anzeigen
function spurAnzeigen(pts, name, art) {
  lauf++; S.rechnet = false;
  S.verlauf = [];
  S.wps = []; S.fest = { pts, art: art || 'spur', abschnitte: [] };
  S.stuecke = [{ pts, abschnitte: [], quelle: 'spur' }];
  S.name = name || ''; $('tourname').value = S.name;
  zeichenWegpunkte();
  auswertenUndZeigen();
  $('status').innerHTML = '<div class="hinweis">Geöffnete Spur: Strecke und Höhen stammen aus der Datei. Wegtypen kennt Gipfel & Gasse hier nicht. Für eine neue Planung „✕ Neu“.</div>';
}

function tourLoeschen(id) {
  const t = tourenLesen().find(x => x.id === id);
  if (!t) return;
  // Kennungen aus einer Sicherung können Zeichen wie " oder ] enthalten
  const li = document.querySelector('[data-tour="' + CSS.escape(id) + '"]');
  if (li && !li.dataset.sicher) {
    li.dataset.sicher = '1';
    li.querySelector('.was small').textContent = 'Nochmal 🗑 tippen löscht die Tour.';
    setTimeout(() => { if (li.isConnected) { delete li.dataset.sicher; tourenZeigen(); } }, 4000);
    return;
  }
  if (!tourenSchreiben(tourenLesen().filter(x => x.id !== id))) return;   // Speicher gesperrt: nichts ändern, Meldung steht schon
  if (S.tourId === id) S.tourId = null;
  tourenZeigen();
  melde('Gelöscht: ' + t.name);
}

function tourZeichen(t) {
  if (t.art === 'aufzeichnung' && AKTIVITAETEN[t.aktivitaet]) return AKTIVITAETEN[t.aktivitaet].zeichen;
  return t.art === 'aufzeichnung' ? '⏺' : t.art === 'spur' ? '📄' : (t.profil === 'rad' ? '🚲' : t.modus === 'stadt' || t.profil === 'stadt' ? '🏛️' : '🥾');
}

// gespeicherte Touren als Punkte am Start: geplante blau umrandet, gegangene (Aufzeichnungen) grün mit Haken und mit
// ihrer Spur als Linie (in der Farbe des Ordners); Lücken in der Spur (Pause, Neustart) bleiben Lücken
function tourenPunkte(liste) {
  ebeneTouren.clearLayers();
  for (const t of liste) {
    // nur der erste Punkt: die Spur nicht ganz entpacken
    const a = t.spur && t.spur.length ? { lat: t.spur[0][0], lon: t.spur[0][1] } : t.wps && t.wps[0] ? { lat: t.wps[0][0], lon: t.wps[0][1] } : null;
    if (!a) continue;
    const gegangen = t.art === 'aufzeichnung';
    const popup = () => {
      const box = document.createElement('div');
      box.innerHTML = '<b>' + R.esc(t.name) + '</b><br><span class="klein">' + (gegangen ? 'gegangen' : t.art === 'spur' ? 'GPX-Spur' : 'geplant') + ' · ' +
        R.kmText(t.kurz.laenge) + ' · ↑ ' + Math.round(+t.kurz.auf || 0) + ' m · ' + R.zeitText(t.kurz.zeit) + ' · ' + new Date(t.datum).toLocaleDateString('de-DE') + '</span><br>';
      const k = document.createElement('button');
      k.className = 'popup-knopf'; k.textContent = 'Öffnen';
      k.onclick = () => { karte.closePopup(); tourAnsehen(t.id); };
      box.appendChild(k);
      return box;
    };
    if (gegangen && t.spur.length > 1) {
      const teile = [[]];
      for (const x of t.spur) { if (x[4] && teile[teile.length - 1].length) teile.push([]); teile[teile.length - 1].push([x[0], x[1]]); }
      L.polyline(teile.filter(z => z.length > 1), { color: t.ordner ? farbeVon(t.ordner) : '#2f6b3a', weight: 3, opacity: 0.75, className: 'tour-spur' })
        .bindPopup(popup).addTo(ebeneTouren);
    }
    const m = L.marker([a.lat, a.lon], {
      title: t.name, zIndexOffset: -500,
      icon: L.divIcon({ className: '', html: '<div class="tour-mk ' + (gegangen ? 'gegangen' : 'geplant') + '"' + (t.ordner ? ' style="border-color:' + farbeVon(t.ordner) + '"' : '') + '>' + (gegangen ? '✓' : tourZeichen(t)) + '</div>', iconSize: [28, 28], iconAnchor: [14, 14] })
    });
    m.bindPopup(popup);
    m.addTo(ebeneTouren);
  }
}

// Touren getrennt: geplante (Planungen und geöffnete GPX-Spuren) und gegangene (Aufzeichnungen) mit Statistik
// ---------- Ordner (Bibliothek): jede Tour in höchstens einem Ordner; leere Ordner merkt sich 'ordner' ----------
let ordnerGewaehlt = SPEICHER.lesen('ordnerWahl', '');   // '' alle, sonst der Name
function ordnerGespeichert() { return SPEICHER.lesen('ordner', []); }
function ordnerFarben() { return SPEICHER.lesen('ordnerFarben', {}); }
function farbeVon(name) { return R.ordnerFarbe(name, ordnerFarben()); }
function farbeSetzen(name, farbe) { const f = ordnerFarben(); if (farbe) f[name] = farbe; else delete f[name]; SPEICHER.schreiben('ordnerFarben', f); }
// Ordner und Farbe der offenen Tour (für Linie und Marke auf der Karte), sonst null
function routeOrdner() {
  if (!S.tourId) return null;
  const t = tourenLesen().find(x => x.id === S.tourId);
  return t && t.ordner ? { name: t.ordner, farbe: farbeVon(t.ordner) } : null;
}
function ordnerMarkeZeigen() {
  const m = $('ordnerMarke'), o = S.ergebnis ? routeOrdner() : null;
  m.hidden = !o;
  if (!o) return;
  m.innerHTML = '<i style="--f:' + o.farbe + '"></i>' + R.esc(o.name);
  m.title = 'Ordner „' + o.name + '“';
}
function ordnerAlle() { return R.ordnerListe(tourenLesen(), ordnerGespeichert()).map(o => o.name); }
function ordnerNeu(dann) {
  const name = R.ordnerName(prompt('Name des neuen Ordners', '') || '');
  if (!name) return '';
  if (!ordnerAlle().includes(name)) {
    farbeSetzen(name, R.ordnerFarbeFrei(ordnerAlle(), ordnerFarben()));
    SPEICHER.schreiben('ordner', ordnerGespeichert().concat([name]));
  }
  if (dann) dann(name);
  return name;
}
function ordnerUmbenennen(alt) {
  const neu = R.ordnerName(prompt('Neuer Name des Ordners', alt) || '');
  if (!neu || neu === alt) return;
  const liste = tourenLesen();
  liste.forEach(t => { if (t.ordner === alt) t.ordner = neu; });
  if (!tourenSchreiben(liste)) return;
  SPEICHER.schreiben('ordner', [...new Set(ordnerGespeichert().map(n => (n === alt ? neu : n)).concat([neu]))]);
  const farbe = farbeVon(alt);
  farbeSetzen(alt, null); farbeSetzen(neu, farbe);   // die Farbe zieht mit
  zeichenRoute();
  ordnerGewaehlt = neu; SPEICHER.schreiben('ordnerWahl', neu);
  tourenZeigen();
  melde('Ordner umbenannt in „' + neu + '“.');
}
function ordnerLoeschen(name) {
  const liste = tourenLesen(), drin = liste.filter(t => t.ordner === name).length;
  if (!confirm('Ordner „' + name + '“ löschen?' + (drin ? ' Die ' + drin + ' Touren darin bleiben erhalten (ohne Ordner).' : ''))) return;
  liste.forEach(t => { if (t.ordner === name) delete t.ordner; });
  if (!tourenSchreiben(liste)) return;
  SPEICHER.schreiben('ordner', ordnerGespeichert().filter(n => n !== name));
  farbeSetzen(name, null);
  zeichenRoute();
  ordnerGewaehlt = ''; SPEICHER.schreiben('ordnerWahl', '');
  tourenZeigen();
  melde('Ordner „' + name + '“ gelöscht.');
}
function tourInOrdner(id, name) {
  const liste = tourenLesen(), t = liste.find(x => x.id === id);
  if (!t) return;
  if (name) t.ordner = name; else delete t.ordner;
  if (!tourenSchreiben(liste)) return;
  tourenZeigen();
  if (S.tourId === id) zeichenRoute();   // Linie und Marke in der Farbe des Ordners
  melde(name ? '„' + t.name + '“ liegt jetzt im Ordner „' + name + '“.' : '„' + t.name + '“ ohne Ordner.', 4);
}
// Leiste über einer Liste: Alle · 📁 Ordner (Zahl) · ＋ Ordner; beim gewählten Ordner Umbenennen und Löschen
function ordnerLeiste(box, alle, teil) {
  const ordner = R.ordnerListe(alle, ordnerGespeichert(), teil);
  if (ordnerGewaehlt && !ordner.some(o => o.name === ordnerGewaehlt)) { ordnerGewaehlt = ''; SPEICHER.schreiben('ordnerWahl', ''); }
  box.innerHTML = '';
  const knopf = (text, an, f, titel, farbe) => {
    const b = document.createElement('button');
    b.textContent = text; if (an) b.className = 'an'; if (titel) b.title = titel; b.onclick = f;
    if (farbe) { const i = document.createElement('i'); i.className = 'ordner-farbe'; i.style.setProperty('--f', farbe); b.prepend(i); }
    box.appendChild(b); return b;
  };
  const waehlen = n => () => { ordnerGewaehlt = n; SPEICHER.schreiben('ordnerWahl', n); tourenZeigen(); };
  knopf('Alle', !ordnerGewaehlt, waehlen(''));
  for (const o of ordner) knopf(o.name + ' (' + o.zahl + ')', o.name === ordnerGewaehlt, waehlen(o.name), 'Ordner „' + o.name + '“', farbeVon(o.name)).dataset.ordner = o.name;
  knopf('＋ Ordner', false, () => ordnerNeu(n => waehlen(n)()), 'Neuen Ordner anlegen');
  if (ordnerGewaehlt) {
    knopf('✏️', false, () => ordnerUmbenennen(ordnerGewaehlt), 'Ordner umbenennen');
    knopf('🗑', false, () => ordnerLoeschen(ordnerGewaehlt), 'Ordner löschen (die Touren bleiben)');
    // Farbe des gewählten Ordners: acht Töne zum Antippen
    const reihe = document.createElement('span');
    reihe.className = 'ordner-farbwahl';
    for (const f of R.ORDNER_FARBEN) {
      const b = document.createElement('button');
      b.className = 'farbknopf' + (f === farbeVon(ordnerGewaehlt) ? ' an' : '');
      b.style.setProperty('--f', f); b.style.background = f; b.title = 'Farbe ' + f; b.setAttribute('aria-label', 'Farbe ' + f);
      b.onclick = () => { farbeSetzen(ordnerGewaehlt, f); tourenZeigen(); zeichenRoute(); };
      reihe.appendChild(b);
    }
    box.appendChild(reihe);
  }
}
// Auswahl „Ordner“ neben dem Namen in Planen: gespeicherte Tour → ihr Ordner (Ändern legt sie gleich um); neue Tour →
// der in der Liste gewählte Ordner; 💾 Speichern legt sie dorthin (tourSpeichern liest die Auswahl)
function ordnerOptionen(sel, wert) {
  sel.innerHTML = '';
  const opt = (v, text) => { const o = document.createElement('option'); o.value = v; o.textContent = text; sel.appendChild(o); };
  opt('', 'Kein Ordner');
  for (const n of ordnerAlle()) opt(n, '● ' + n);
  opt('__neu__', '＋ Neuer Ordner …');
  sel.value = wert || '';
  sel.style.borderLeft = wert ? '8px solid ' + farbeVon(wert) : '';
}
function planOrdnerZeigen() {
  const t = S.tourId && tourenLesen().find(x => x.id === S.tourId);
  const sel = $('planOrdner');
  const wert = t ? (t.ordner || '') : (sel.dataset.neu != null ? sel.dataset.neu : SPEICHER.lesen('ordnerWahl', ''));
  ordnerOptionen(sel, ordnerAlle().includes(wert) ? wert : '');
}
$('planOrdner').addEventListener('change', () => {
  const sel = $('planOrdner');
  let n = sel.value;
  if (n === '__neu__') n = ordnerNeu() || '';
  const t = S.tourId && tourenLesen().find(x => x.id === S.tourId);
  if (t) tourInOrdner(t.id, n); else sel.dataset.neu = n;
  planOrdnerZeigen();
  if (!t) ordnerOptionen(sel, n);
});
function planOrdnerWert() {
  const v = $('planOrdner').value;
  return v && v !== '__neu__' && ordnerAlle().includes(v) ? v : '';
}

// Auswahl auf der Tourseite
function tourOrdnerWahl(t) {
  const sel = $('tourOrdner');
  $('tourOrdnerZeile').hidden = !t;
  if (!t) return;
  sel.innerHTML = '';
  const opt = (v, text) => { const o = document.createElement('option'); o.value = v; o.textContent = text; sel.appendChild(o); };
  opt('', 'Kein Ordner');
  for (const n of ordnerAlle()) opt(n, '● ' + n);
  opt('__neu__', '＋ Neuer Ordner …');
  sel.value = t.ordner || '';
  sel.style.borderLeft = t.ordner ? '8px solid ' + farbeVon(t.ordner) : '';
  sel.onchange = () => {
    if (sel.value === '__neu__') { const n = ordnerNeu(); if (n) tourInOrdner(t.id, n); tourOrdnerWahl(tourenLesen().find(x => x.id === t.id)); return; }
    tourInOrdner(t.id, sel.value);
  };
}

// Tempo-Wahl: „Eigenes“ aus den gegangenen Aufzeichnungen (ab drei passenden). War es gewählt und ändert sich der Faktor
// (neue Aufzeichnung), wandert die Wahl mit
function tempoEigenZeigen(liste) {
  const sel = $('tempowahl'), e = R.eigenesTempo(liste || tourenLesen(), 10);
  let opt = $('tempoEigen');
  const warEigen = !!opt && sel.value === opt.value && sel.selectedOptions[0] === opt;
  if (!e) { if (opt) { opt.remove(); if (warEigen) { S.tempo = 1; sel.value = '1'; SPEICHER.schreiben('tempo', 1); SPEICHER.schreiben('tempoEigen', false); } } return; }
  if (!opt) { opt = document.createElement('option'); opt.id = 'tempoEigen'; sel.insertBefore(opt, sel.firstChild); }
  opt.value = e.faktor.toFixed(2);
  opt.textContent = 'Eigenes (×' + e.faktor.toFixed(2).replace('.', ',') + ' aus ' + e.anzahl + ' Touren)';
  if (warEigen) { opt.selected = true; S.tempo = +opt.value; SPEICHER.schreiben('tempo', S.tempo); }
}

function tourenZeigen() {
  const liste = tourenLesen();
  tempoEigenZeigen(liste);
  tourenPunkte(liste);
  const gegangen = liste.filter(t => t.art === 'aufzeichnung'), geplant = liste.filter(t => t.art !== 'aufzeichnung');
  ordnerLeiste($('ordnerGeplant'), liste, geplant);
  ordnerLeiste($('ordnerGegangen'), liste, gegangen);
  const imOrdner = l => (ordnerGewaehlt ? l.filter(t => t.ordner === ordnerGewaehlt) : l);
  const leerOrdner = 'Im Ordner „' + ordnerGewaehlt + '“ liegt hier noch nichts. Eine Tour öffnen und oben „📁 Ordner“ wählen.';
  listeZeigen($('tourliste'), imOrdner(geplant), ordnerGewaehlt && geplant.length ? leerOrdner : 'Noch keine geplanten Touren. Plane eine Route und tippe auf 💾 Speichern, oder öffne eine GPX-Datei.');
  listeZeigen($('gangliste'), imOrdner(gegangen), ordnerGewaehlt && gegangen.length ? leerOrdner : 'Noch keine gegangenen Touren. Unter „Unterwegs“ aufzeichnen, danach „Als Tour speichern“.');
  const sum = (f) => gegangen.reduce((s, t) => s + (+t.kurz[f] || 0), 0);
  // gemessene Dauer und Aufnahmetag aus den Zeitstempeln der Spur; ohne Zeitstempel die geschätzte Gehzeit und das Speicherdatum
  const dauer = t => { const a = t.spur[0] && t.spur[0][3], b = t.spur[t.spur.length - 1] && t.spur[t.spur.length - 1][3]; return a && b > a ? (b - a) / 3.6e6 : (+t.kurz.zeit || 0); };
  const tag = t => (t.spur[0] && t.spur[0][3]) ? new Date(t.spur[0][3]) : new Date(t.datum);
  const jahr = new Date().getFullYear(), diesesJahr = gegangen.filter(t => tag(t).getFullYear() === jahr);
  $('gangStatistik').innerHTML = gegangen.length ? [
    [gegangen.length, gegangen.length === 1 ? 'Tour' : 'Touren'], [R.kmText(sum('laenge')), 'Strecke'], [Math.round(sum('auf')) + ' m', 'bergauf'],
    [R.zeitText(gegangen.reduce((s, t) => s + dauer(t), 0), true), 'unterwegs'], [diesesJahr.length, 'Touren ' + jahr], [R.kmText(diesesJahr.reduce((s, t) => s + (+t.kurz.laenge || 0), 0)), 'Strecke ' + jahr]
  ].map(([w, t]) => '<div class="zahl"><b>' + R.esc(String(w)) + '</b><span>' + R.esc(t) + '</span></div>').join('') : '';
  $('gangStatistik').hidden = !gegangen.length;
  zeitraeumeZeigen(gegangen);
  if (typeof jahrBoxZeigen === 'function') setTimeout(jahrBoxZeigen, 0);   // 69-jahreskarte.js läuft erst nach dieser Datei
}

// Suchen, Sortieren und (bei geplanten) Art: die Leiste über der Liste erscheint ab drei Touren
function tourArt(t) {
  if (t.art === 'spur') return 'spur';
  if (t.profil === 'laufen') return 'laufen';
  if (t.profil === 'rad') return 'rad';
  if (t.modus === 'stadt' || t.profil === 'stadt') return 'stadt';
  return 'wandern';
}
function tourenFiltern(liste, f) {
  const suche = (f.querySelector('.tf-suche').value || '').trim().toLowerCase();
  const art = f.querySelector('.tf-art') ? f.querySelector('.tf-art').value : '';
  const fam = R.FAMILIE[f.querySelector('.tf-familie') ? f.querySelector('.tf-familie').value : ''];
  const sort = f.querySelector('.tf-sort').value;
  const kurz = (t, k) => +((t.kurz || {})[k]) || 0;
  const wann = t => Date.parse(t.datum) || 0;
  const aus = liste.filter(t => (!suche || String(t.name || '').toLowerCase().includes(suche)) && (!art || tourArt(t) === art) &&
    (!fam || (kurz(t, 'laenge') <= fam.meter && kurz(t, 'auf') <= fam.hm)));
  const vergleich = { neu: (a, b) => wann(b) - wann(a), alt: (a, b) => wann(a) - wann(b), name: (a, b) => String(a.name).localeCompare(String(b.name), 'de'),
    lang: (a, b) => kurz(b, 'laenge') - kurz(a, 'laenge'), kurz: (a, b) => kurz(a, 'laenge') - kurz(b, 'laenge'), hm: (a, b) => kurz(b, 'auf') - kurz(a, 'auf') }[sort];
  return vergleich ? aus.slice().sort(vergleich) : aus;
}
document.querySelectorAll('.tourfilter').forEach(f => {
  f.querySelectorAll('input, select').forEach(e => e.addEventListener(e.tagName === 'INPUT' ? 'input' : 'change', () => {
    // die gewählte Familien-Grenze gilt auch für den Familien-Check im Planen
    if (e.classList.contains('tf-familie') && e.value) SPEICHER.schreiben('familie', e.value);
    tourenZeigen();
  }));
});

function listeZeigen(ul, liste, leer) {
  ul.innerHTML = '';
  if (!liste.length) { ul.innerHTML = '<li style="cursor:default"><span class="was klein">' + R.esc(leer) + '</span></li>'; return; }
  const f = document.querySelector('.tourfilter[data-liste="' + ul.id + '"]');
  if (f) {
    f.hidden = liste.length < 3;
    if (!f.hidden) {
      liste = tourenFiltern(liste, f);
      if (!liste.length) { ul.innerHTML = '<li style="cursor:default"><span class="was klein">Keine Tour passt zur Suche.</span></li>'; return; }
    }
  }
  for (const t of liste) {
    const li = document.createElement('li');
    li.dataset.tour = t.id;
    const zeichen = tourZeichen(t);
    // Öffnen ist ein echter Knopf, damit es auch mit Tastatur und Bildschirmleser geht
    li.innerHTML = '<span class="zeichen">' + zeichen + '</span><button class="was oeffnen" title="Tour öffnen">' + R.esc(t.name) + '<small>' +
      R.kmText(t.kurz.laenge) + ' · ↑ ' + Math.round(+t.kurz.auf || 0) + ' m · ' + R.zeitText(t.kurz.zeit) + ' · ' + new Date(t.datum).toLocaleDateString('de-DE') +
      (t.ordner && !ordnerGewaehlt ? ' · <i class="ordner-farbe" style="--f:' + farbeVon(t.ordner) + '"></i>' + R.esc(t.ordner) : '') + '</small></button>' +
      '<span class="aktionen"><select class="ordner-knopf" title="In einen Ordner legen" aria-label="Ordner für „' + R.esc(t.name) + '“"></select><button title="Als GPX herunterladen">⬇</button><button title="Löschen">🗑</button></span>';
    li.onclick = () => tourAnsehen(t.id);
    const [bG, bL] = li.querySelectorAll('.aktionen button');
    bG.onclick = ev => { ev.stopPropagation(); gpxHerunter(t.name, spurEntpacken(t.spur), t.wps ? t.wps.map((w, i) => ({ lat: w[0], lon: w[1], name: w[2] || (i === 0 ? 'Start' : 'Punkt ' + (i + 1)), notiz: typeof w[6] === 'string' ? w[6] : '' })) : []); };
    bL.onclick = ev => { ev.stopPropagation(); tourLoeschen(t.id); };
    const ok = li.querySelector('.ordner-knopf');
    ordnerOptionen(ok, t.ordner || '');
    const leer = document.createElement('option'); leer.value = '__halt__'; leer.textContent = '📁'; leer.hidden = true;
    ok.prepend(leer); ok.value = '__halt__'; ok.style.borderLeft = '';
    ok.onclick = ev => ev.stopPropagation();
    ok.onchange = ev => {
      ev.stopPropagation();
      let n = ok.value;
      if (n === '__halt__') return;
      if (n === '__neu__') { n = ordnerNeu(); if (!n) { ok.value = '__halt__'; return; } }
      tourInOrdner(t.id, n);
    };
    ul.appendChild(li);
  }
}

function dateiname(name) { return (name || 'tour').replace(/[^\wäöüÄÖÜß -]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'tour'; }

// Datei ausgeben: im Browser herunterladen; die App ersetzt das durch das Teilen-Menü (75-app.js)
function dateiAusgeben(datei, text, mime) { blobAusgeben(datei, new Blob([text], { type: mime }), mime); }
let blobAusgeben = async function (datei, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = datei;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
// In der App (75-app.js): teilenGewaehlt(datei, f) ruft f, sobald im Teilen-Menü für diese Datei ein Ziel gewählt wurde
let teilenGewaehlt = null;

function gpxHerunter(name, pts, wps) {
  dateiAusgeben(dateiname(name) + '.gpx', R.gpxSchreiben(name, pts, wps), 'application/gpx+xml');
}

// Sicherung: alle Touren samt Planung (Wegpunkte, Stücke, Hinweise) als eine Datei; Laden ergänzt, was fehlt
// Das Reisetagebuch kommt samt Fotos mit (65-tagebuch.js)
async function sicherungSpeichern() {
  const liste = tourenLesen();
  const tb = await tagebuchFuerSicherung();
  const ziele = zieleLesenSp();
  if (!liste.length && !tb.tagebuch.reisen.length && !ziele.ziele.length && !Object.keys(gipfelbuchLesen().gipfel).length) { melde('Keine Touren, kein Tagebuch, keine Reiseziele und kein Gipfelbuch gespeichert.'); return; }
  const tag = new Date().toISOString().slice(0, 10);
  // ZIP statt eines einzigen Textes: Fotos als eigene Dateien (öffnen sich auch am PC), kein riesiger Text im Speicher
  const dateien = [], fotoDateien = {};
  for (const [id, blob] of Object.entries(tb.fotos)) {
    const b = new Uint8Array(await blob.arrayBuffer());
    const art = R.bildArt(b);
    if (!art) { tb.fehlen++; continue; }
    fotoDateien[id] = 'fotos/' + id + ({ 'image/png': '.png', 'image/webp': '.webp' }[art] || '.jpg');
    dateien.push({ name: fotoDateien[id], daten: b });
  }
  const json = JSON.stringify({ app: 'gipfel-und-gasse', version: 2, erstellt: new Date().toISOString(), touren: liste, ordner: ordnerGespeichert(), ordnerFarben: ordnerFarben(), tagebuch: tb.tagebuch, fotoDateien, reiseziele: ziele, gipfelbuch: gipfelbuchLesen() });
  dateien.unshift({ name: 'sicherung.json', daten: new TextEncoder().encode(json) });
  const datei = 'gipfel-und-gasse-sicherung-' + tag + '.zip', stand = { zeit: new Date().toISOString(), bestand: sicherungBestandJetzt() };
  // gemerkt für die Erinnerung: im Browser mit dem Herunterladen, in der App erst, wenn im Teilen-Menü ein Ziel gewählt
  // wurde (Abbrechen zählt nicht; vor dem Öffnen angemeldet); gemerkt wird der Stand von eben, nicht der beim Wählen
  const merken = () => { SPEICHER.schreiben('sicherungZuletzt', stand); sicherungHinweisZeigen(); };
  if (teilenGewaehlt) teilenGewaehlt(datei, merken);
  await blobAusgeben(datei, new Blob(R.zipTeile(dateien), { type: 'application/zip' }), 'application/zip');
  if (!teilenGewaehlt) merken();
  // nicht still: ein Foto, das sich nicht lesen ließ, fehlt in dieser Sicherung
  if (tb.fehlen) melde('Achtung: ' + tb.fehlen + (tb.fehlen === 1 ? ' Foto ließ' : ' Fotos ließen') + ' sich nicht lesen und fehlen in der Sicherung.', 8);
}

// Erinnerung an die Sicherung: Stand unter „Sicherung“, Hinweis unter „Ich“ (bis zu 7 Tage wegzuklicken)
function sicherungBestandJetzt() {
  return R.sicherungBestand({ touren: tourenLesen(), tagebuch: tagebuchLesen(), ziele: zieleLesenSp(), gipfel: gipfelbuchLesen().gipfel });
}
function sicherungHinweisZeigen() {
  const h = R.sicherungHinweis(sicherungBestandJetzt(), SPEICHER.lesen('sicherungZuletzt', null));
  $('sicherungStand').textContent = h.text;
  const spaeter = SPEICHER.lesen('sicherungSpaeter', 0) || 0;
  const box = $('sicherungMahnung');
  box.hidden = !h.faellig || Date.now() - spaeter < 7 * 864e5;
  box.querySelector('span').textContent = '💾 ' + h.text + ' Fotos und Tagebuch gehen verloren, wenn das Gerät verloren geht oder ' + (NATIV ? 'die App gelöscht wird.' : 'die Website-Daten gelöscht werden.');
}

// Füllstand des Browser-Speichers: Touren liegen im localStorage (etwa 5 MB je Adresse). Ist er voll, scheitert das
// Speichern einer Tour oder Aufzeichnung; darum ab 70 % ein Hinweis unter „Ich“, der nicht wegzuklicken ist.
function speicherZeichen() {
  let n = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || ''; n += k.length + (localStorage.getItem(k) || '').length; }
  } catch (e) { /* ohne Speicher: 0 */ }
  return n;
}
// Im Browser: darf er Touren und Fotos löschen, wenn das Gerät knapp an Platz ist? (In der App liegen sie bei der App.)
// persisted() fragt nie nach; persist() kann in Firefox eine Rückfrage zeigen, darum erst, wenn eine Tour dazukommt.
if (!NATIV && navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(p => { speicherGeschuetzt = p; }).catch(() => {});
function speicherSchuetzen() {
  if (NATIV || speicherGefragt || speicherGeschuetzt === true || !navigator.storage || !navigator.storage.persist) return;
  speicherGefragt = true;   // höchstens einmal je Seitenaufruf (ob Firefox eine Ablehnung behält, ist ungeprüft)
  navigator.storage.persist().then(p => { speicherGeschuetzt = p; }).catch(() => { speicherGeschuetzt = false; });
}
function speicherZeigen() {
  const s = R.speicherStand(speicherZeichen());
  $('speicherStand').textContent = s.text + (speicherGeschuetzt === true ? ' Vom Browser vor dem Aufräumen geschützt.'
    : speicherGeschuetzt === false ? ' Der Browser darf die Daten löschen, wenn das Gerät knapp an Platz ist: Sicherung speichern.' : '');
  const box = $('speicherMahnung');
  box.hidden = !s.warnen;
  box.querySelector('span').textContent = '⚠️ Der Speicher für Touren ist zu ' + s.prozent + ' % voll. Ist er voll, lässt sich keine Tour und ' +
    'keine Aufzeichnung mehr speichern. Erst „Sicherung speichern“, dann nicht mehr gebrauchte Touren löschen.';
  return s;
}

$('bMahnungSichern').onclick = $('bSpeicherSichern').onclick = () => $('bSichern').click();
$('bMahnungSpaeter').onclick = () => { SPEICHER.schreiben('sicherungSpaeter', Date.now()); sicherungHinweisZeigen(); };

// ZIP (seit 04.11.): sicherung.json, Fotos als Dateien; ältere Sicherungen sind ein JSON mit Fotos als Daten-Adressen
function sicherungAusZip(bytes) {
  const eintraege = R.zipLesen(bytes);
  const j = eintraege.find(x => x.name === 'sicherung.json');
  if (!j) throw new Error('keine Sicherung von Gipfel & Gasse (sicherung.json fehlt in der ZIP-Datei)');
  if (!j.daten) throw new Error('sicherung.json ' + j.fehler);
  let d;
  try { d = JSON.parse(new TextDecoder().decode(j.daten)); } catch (e) { throw new Error('keine Sicherung von Gipfel & Gasse (sicherung.json kein JSON)'); }
  const nachName = new Map(eintraege.map(x => [x.name, x]));
  d.fotos = {};
  for (const [id, name] of Object.entries((d && d.fotoDateien) || {})) {
    const x = nachName.get(name);
    if (x && x.daten) d.fotos[id] = x.daten;
  }
  return d;
}
async function sicherungEinlesen(text) {
  const neu = R.sicherungLesen(text);
  const liste = tourenLesen(), ids = new Set(liste.map(t => t.id));
  const dazu = neu.filter(t => !ids.has(t.id));
  // die drei Teile unabhängig: passen die Touren nicht in den Speicher, kommen Tagebuch und Reiseziele trotzdem
  const tourenOk = !dazu.length || tourenSchreiben(dazu.concat(liste));
  // leere Ordner der Sicherung dazu (Ordner mit Touren kommen mit den Touren)
  try {
    const d = typeof text === 'string' ? JSON.parse(text) : text;
    if (d && Array.isArray(d.ordner)) SPEICHER.schreiben('ordner', [...new Set(ordnerGespeichert().concat(d.ordner.map(R.ordnerName).filter(Boolean)))]);
    // Farben nur für Ordner ohne eigene Farbe auf diesem Gerät
    if (d && d.ordnerFarben && typeof d.ordnerFarben === 'object') {
      const f = ordnerFarben();
      for (const [n, c] of Object.entries(d.ordnerFarben)) if (R.ordnerName(n) && R.ORDNER_FARBEN.includes(c) && !f[n]) f[R.ordnerName(n)] = c;
      SPEICHER.schreiben('ordnerFarben', f);
    }
  } catch (e) { /* ohne Ordner */ }
  const tb = await tagebuchEinlesen(text);
  const zl = zieleEinlesen(text);
  const gb = gipfelbuchEinlesen(text);
  tourenZeigen();
  const teile = [];
  if (!tourenOk) teile.push(dazu.length + ' Touren NICHT übernommen (Speicher voll)');
  else if (dazu.length) teile.push(dazu.length + ' Touren übernommen' + (neu.length > dazu.length ? ' (' + (neu.length - dazu.length) + ' waren schon da)' : ''));
  if (tb) teile.push(tb + ' Reisen und Tagebuch-Einträge übernommen');
  if (zl) teile.push(zl + ' Reiseziele übernommen');
  if (gb) teile.push(gb + ' Gipfelbesuche ins Gipfelbuch übernommen');
  melde(teile.length ? 'Aus der Sicherung: ' + teile.join(', ') + '.' : 'Alles aus der Sicherung ist schon da.', 6);
}

$('bSpeichern').onclick = tourSpeichern;
$('bGpx').onclick = () => {
  if (!S.ergebnis) return;
  const n = (S.name || '').trim() || 'Gipfel-und-Gasse-Tour';
  gpxHerunter(n, S.ergebnis.pts, S.wps.map((w, i) => ({ lat: w.lat, lon: w.lon, name: w.name || (i === 0 ? 'Start' : i === S.wps.length - 1 ? 'Ziel' : 'Punkt ' + (i + 1)), notiz: w.notiz || '' })));
};
// nicht still scheitern: wer sich auf die Sicherung verlässt, muss wissen, dass keine Datei entstand
$('bSichern').onclick = () => sicherungSpeichern().catch(e => melde('Sicherung fehlgeschlagen: ' + (e && e.message || e) + '. Es wurde keine Datei gespeichert.', 10));
$('bSicherungLaden').onclick = () => $('sicherungDatei').click();
$('sicherungDatei').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const b = new Uint8Array(await f.arrayBuffer());
    // ZIP an den ersten Bytes erkennen (PK), nicht am Namen: Drive und Mail benennen Dateien gern um
    await sicherungEinlesen(b[0] === 0x50 && b[1] === 0x4b ? sicherungAusZip(b) : new TextDecoder().decode(b));
  } catch (err) { melde('Sicherung nicht lesbar: ' + err.message, 6); }
};
$('bTeilen').onclick = async () => {
  if (!S.wps.length) return;
  const url = location.href.split('#')[0] + '#' + R.linkSchreiben(S.profil, S.wps);
  if (location.protocol === 'file:') melde('Hinweis: Die Datei liegt nur auf diesem Gerät; der Link öffnet die Tour nur, wo Gipfel & Gasse unter derselben Adresse liegt.', 7);
  try {
    if (navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent)) { await navigator.share({ title: S.name || 'Gipfel-und-Gasse-Tour', url }); return; }
    await navigator.clipboard.writeText(url);
    melde('Link kopiert.');
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    $('status').innerHTML = '<div class="hinweis">Link zum Kopieren:<br><input class="feld" readonly value="' + R.esc(url) + '" onclick="this.select()"></div>';
  }
};

// GPX laden (Touren und Menü › Werkzeuge): jede Datei kommt gleich als geplante Tour (Spur) in die Liste;
// eine Datei öffnet danach ihre Tourseite, mehrere die Liste „Geplant“
$('bGpxOeffnen').onclick = () => $('gpxDatei').click();
$('bMenueGpx').onclick = () => { menue(false); $('gpxDatei').click(); };
$('gpxDatei').onchange = async e => {
  const dateien = [...e.target.files];
  e.target.value = '';
  if (!dateien.length) return;
  const neu = [], fehler = [];
  for (const f of dateien) {
    try {
      const g = R.gpxLesen(await f.text());
      let pts = g.pts.length ? g.pts : g.wpt;
      if (pts.length < 2) throw new Error('weniger als zwei Punkte');
      pts = pts.map(p => { const q = { lat: p.lat, lon: p.lon, ele: p.ele }; if (p.t) q.t = p.t; if (p.luecke) q.luecke = true; return q; });
      if (pts.some(p => p.ele == null)) { melde('Höhen fehlen in ' + f.name + ', werden ergänzt …'); await hoehenFuellen(pts); }
      const punkte = (g.pts.length ? g.wpt : []).slice(0, 200).map(w => [+w.lat.toFixed(6), +w.lon.toFixed(6), w.name || '', R.gpxPunktArt(w.sym, w.name)]);
      const id = spurAlsTour(g.name || f.name.replace(/\.gpx$/i, ''), pts, 'spur',
        { profil: R.gpxProfil(g.typ), punkte, quelle: g.quelle, dateiDauer: R.gpxDauer(pts) });
      if (!id) throw new Error('Speicher voll');
      neu.push(id);
    } catch (err) {
      fehler.push(f.name + ': ' + err.message);
    }
  }
  if (neu.length === 1) tourAnsehen(neu[0]);
  else if (neu.length) reiter('touren');
  const text = (neu.length ? (neu.length === 1 ? '1 Tour' : neu.length + ' Touren') + ' unter „Geplant“ gespeichert.' : '') +
    (fehler.length ? ' Nicht lesbar: ' + fehler.join('; ') : '');
  melde(text.trim(), fehler.length ? 8 : 5);
};

// Woche und Monat im Vergleich, darunter Kilometer der letzten 12 Monate als Säulen (Wert beim Antippen, Tabelle zum Aufklappen)
function zeitraeumeZeigen(gegangen) {
  const st = R.statistik(gegangen, Date.now());
  const km = z => (z.km >= 10 ? Math.round(z.km) : Math.round(z.km * 10) / 10).toLocaleString('de-DE') + ' km';
  const zeile = (name, z, vor, vorName) => '<b>' + name + ':</b> ' + km(z) + ' · ' + z.touren + (z.touren === 1 ? ' Tour' : ' Touren') +
    (z.auf ? ' · ↑ ' + Math.round(z.auf) + ' m' : '') + ' <span class="klein">(' + vorName + ' ' + km(vor) + ')</span>';
  $('gangZeitraum').innerHTML = zeile('Diese Woche', st.woche, st.vorwoche, 'Vorwoche') + '<br>' + zeile('Dieser Monat', st.monat, st.vormonat, 'Vormonat');
  $('gangZeitraum').hidden = !gegangen.length;
  const fig = $('gangMonate');
  fig.hidden = !gegangen.length;
  if (!gegangen.length) return;
  const max = Math.max(...st.monate.map(m => m.km));
  const maxI = st.monate.findIndex(m => m.km === max);
  const wert = m => km(m) + ', ' + m.touren + (m.touren === 1 ? ' Tour' : ' Touren');
  fig.innerHTML = '<figcaption>Kilometer je Monat</figcaption><div class="saeulen" role="img" aria-label="Kilometer der letzten 12 Monate">' +
    st.monate.map((m, i) => {
      const h = max > 0 ? Math.round(m.km / max * 100) : 0;
      // Zahl nur am höchsten und am aktuellen Monat (nicht an jeder Säule)
      const zahl = (i === maxI || i === 11) && m.km > 0 ? '<b style="bottom:calc(' + h + '% + 2px)">' + km(m).replace(' km', '') + '</b>' : '';
      return '<button type="button" class="saeule" title="' + R.esc(m.name + ' ' + m.jahr + ': ' + wert(m)) + '" aria-label="' + R.esc(m.name + ' ' + m.jahr + ': ' + wert(m)) + '">' +
        '<i style="height:' + h + '%"></i>' + zahl + '</button>';
    }).join('') + '</div><div class="namen">' + st.monate.map(m => '<span>' + R.esc(m.name.slice(0, 3)) + '</span>').join('') + '</div>' +
    '<details><summary>Als Tabelle</summary><table><tr><th>Monat</th><th>Strecke</th><th>Touren</th></tr>' +
    st.monate.slice().reverse().map(m => '<tr><td>' + R.esc(m.name + ' ' + m.jahr) + '</td><td>' + km(m) + '</td><td>' + m.touren + '</td></tr>').join('') + '</table></details>';
  // Antippen zeigt den Wert (am Telefon gibt es kein Überfahren)
  fig.querySelectorAll('.saeule').forEach(b => { b.onclick = () => melde(b.getAttribute('aria-label'), 3); });
}
