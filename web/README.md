# Gipfel & Gasse

Überblick und Installation: [README](../README.md) · offen und entschieden: [STAND](../STAND.md)

Tourenplaner für Wanderungen, Stadtrundgänge und Radtouren auf OpenStreetMap, gedacht für Familienausflüge, Bergtouren und Städtereisen. Eine einzige
HTML-Datei, ohne Konto und ohne eigenen Server. Die Idee kommt von Apps wie komoot; Name, Gestaltung und Code sind eigen.

## Was es kann

| Bereich | Was passiert |
|---|---|
| **Berg oder Stadt** | Umschalter oben im Reiter Planen. Berg: topografische Karte, markierte Wanderwege, Orte entlang der Route. Stadt: Stadtplan, Sehenswürdigkeiten auf der Karte, Stopps mit Besichtigungszeit. |
| **Sehenswürdigkeiten** | ab Zoomstufe 14 auf der Karte: Museen und Galerien, Sehenswürdigkeiten (Denkmäler, Burgen, bekannte Kirchen), Aussicht, Parks, Kunst und Brunnen, Eis und Café, Spielplätze, Touristinfo, Toiletten. Orte mit Wikipedia-Eintrag sind größer und mit ⭐. Antippen zeigt Öffnungszeiten, Eintritt, Wikipedia und „➕ Als Stopp“. |
| **Stopps und Rundgang** | Stopps tragen Namen und Besichtigungszeit (vorgeschlagen, z. B. Museum 60 min, änderbar); die Gesamtzeit rechnet sie ein, unterwegs auch die Restzeit. „✨ Rundgang vorschlagen“ verbindet die bekanntesten 4 bis 10 Orte im Ausschnitt zu einer kurzen Runde ab dem Start. „⇅ Reihenfolge optimieren“ ordnet eigene Stopps neu. |
| **Karte drucken** | A4-Seite mit Name, Kennzahlen, Stopps, Karte samt Route und Höhenprofil; im Druckdialog auch als PDF speicherbar. Topografisch oder als Stadtplan, je nach gewählter Karte. |
| **Planen** | Auf die Karte tippen (am Telefon: kurz gedrückt halten, bis es vibriert; ein kurzer Tipp setzt dort nichts) setzt Start, Zwischenziele und Ziel. Punkte lassen sich ziehen, antippen und entfernen; ein Tipp auf die Route (am Telefon: gedrückt halten) fügt dort einen Punkt ein. Rückgängig (auch Strg+Z), zurück zum Start (Rundtour), umkehren. Arten: Wandern, Stadtspaziergang, Fahrrad, kürzester Weg, gerade Linie (weglos). |
| **Kennzahlen** | Strecke, Gehzeit nach DIN 33466 mit Tempo (zügig, normal, gemütlich, mit Kind), Auf- und Abstieg, höchster Punkt, Schwierigkeit nach SAC-Skala (T1 bis T6). |
| **Höhenprofil** | nach Steigung gefärbt; mit dem Finger oder der Maus darüber zeigt die Stelle auf der Karte, Doppeltipp springt hin. |
| **Wegtypen und Untergrund** | Anteile in km und Prozent (Pfad, Forstweg, Straße …; befestigt, Schotter, Naturboden, Fels); antippen hebt die Stellen auf der Karte hervor. |
| **Kinderwagen** | Einschätzung ja, mit Mühe, eher nicht oder unklar, mit Gründen (Treppen, Bergwege, Pfade, Naturboden, Steigung). |
| **Entdecken** | Wetter für drei Tage am Start mit Gewitterwarnung und Sonnenuntergang. Orte entlang der Route: Hütten und Einkehr, Gipfel und Aussicht, Trinkwasser, Spielplätze, Baden, Rastplätze, Wasserfälle, Bus und Bahn, Toiletten, Parkplätze. Ohne Route rund um die Kartenmitte. |
| **Suche** | Orte, Gipfel, Hütten (während des Tippens). Treffer als Start oder nächster Punkt übernehmen. |
| **Unterwegs** | Standort, Route folgen (Rest in km, Restzeit, noch bergauf, Ankunft, Warnung mit Vibration, wenn man mehr als 50 m abseits ist), Aufzeichnen und als Tour speichern. Hält den Bildschirm wach. Nächster Ausstieg vorn und zurück, Warnung vor der Umkehrzeit und vor Dunkelheit, Akku-Schätzung gegen die Restzeit. |
| **Touren** | speichern im Browser, öffnen, löschen (zweimal tippen), GPX herunterladen und öffnen, alle als GPX sichern, Link teilen. |
| **Ort-Link** | `…/gipfel-und-gasse/#ort-<Breite>_<Länge>~<Name>` öffnet die Karte an diesem Ort mit Markierung und Namen wie ein Suchtreffer („Als Start“ bzw. „Als Ziel“); eine offene Planung bleibt. Der Name ist URL-kodiert und darf fehlen. Zenithora (Repo other-projects) verlinkt so bei jeder Urlaubsidee hierher. In der Android-App öffnet `gipfelundgasse://ort/<Breite>_<Länge>~<Name>` denselben Ort direkt (Intent-Filter, `OrtLink.java`); Zenithora nutzt das am Handy und fällt ohne App auf die Web-Seite zurück. |
| **Übergabe mit Zenithora** | Nutzlast als JSON → UTF-8 → base64url ohne `=` (höchstens 8000 Zeichen, `v: 1`, streng geprüft, Unbekanntes und Ungültiges still übergangen; `uebergabeLesen` in 00-rechnen.js). `#reise-<nutzlast>` (Titel, Zeitraum, bis 40 Ziele mit Ort, Notiz, https-Link, Unterkunft) fragt „Reise aus Zenithora übernehmen?“ und legt dann eine Reiseziele-Liste an (Ziele „geplant“, Unterkunft mit Stichwort „Unterkunft“, ohne Koordinaten über die Ortssuche gefunden, sonst als Text an der Liste) und mit Zeitraum eine Reise im Reisetagebuch. `#ziele-<nutzlast>` übernimmt die Merkliste als eigene Liste (Ziele „Idee“). Herkunft `zenithora:<Kennung>` steht an Liste, Zielen und Reise: derselbe Link noch einmal gleicht die Liste ab (nach Namen aktualisiert, neue dazu, fehlende weg, von Hand dazugelegte und besuchte bleiben) und legt keine zweite Reise an. In der Android-App öffnet `gipfelundgasse://anker/<anker>` jeden Anker. „✦ An Zenithora“ im Info-Fenster eines Orts, im Fenster eines Reiseziels und als ✦ in der Liste gibt den Ort als Einfall (`#einfall-<nutzlast>`) an Zenithora: in der App erst `zenithora://einfall/…`, nach 1,5 s ohne Wechsel die Web-Seite; im Browser auf Android ein `intent://`-Link, sonst die Web-Seite im neuen Tab. Nach der Reise meldet „↩ An Zenithora melden“ an einer Tagebuch-Reise aus Zenithora den Rückblick (`#rueckblick-<nutzlast>`, App `zenithora://rueckblick/…`, gleiche Wege): Kennung der Zenithora-Reise, Titel, Zeitraum, gegangene Touren im Zeitraum mit Summe km, Hm und Bewegungszeit, je Tag eine Zeile (bis 40), Gipfel aus dem Gipfelbuch mit Besuch im Zeitraum (bis 30), Fotos und Einträge der Reise (`rueckblickNutzlast`). |
| **Karten** | OpenTopoMap (topografisch) oder Stadtplan (OpenStreetMap Standard), darüber markierte Wanderwege, Radrouten (Waymarked Trails) oder die Sehenswürdigkeiten, die Gipfel & Gasse selbst aus OSM-Daten zeichnet. |

Eine offene Planung übersteht das Neuladen der Seite, samt berechneter Abschnitte (es wird nichts neu angefragt).
Bei einer Rundtour zieht das Verschieben des Starts das Ziel mit.

## Starten

`dist/Gipfel-und-Gasse.html` im Browser öffnen, mit Internetverbindung (Karten, Routen, Suche, Wetter kommen aus dem Netz).
Am besten über `https://` ausliefern statt als Datei: Der OpenStreetMap-Kartendienst verlangt eine Herkunftsangabe
(Referer), die ein Browser bei `file://` nicht schickt, und GPS braucht auf dem Telefon eine sichere Adresse.
Als Artifact auf claude.ai geht es nicht: Dort sind fremde Kacheln, Anfragen an andere Server und GPS gesperrt.

## Bauen

```bash
sh build.sh
```

- `dist/Gipfel-und-Gasse.html`: fertige Datei mit Leaflet, Offline-Bündel, Gestaltung und App-Code (Offline-Bündel nur nach `npm ci` im Hauptordner).
- `dist/check.js`: nur der App-Code, für die Syntaxprüfung.

`sh pruefen.sh` baut, prüft die Syntax und rechnet die Einheitstests. Genau das läuft bei jedem Pull Request auf GitHub.

Klicktest `node test/ui.js` (auch in GitHub Actions, Job `klicktest`): braucht `npx playwright install chromium-headless-shell` und für
den Teil mit den Offline-Karten `python3` mit `pmtiles mapbox-vector-tile pillow` (`test/testkarten.py`); ohne sie
überspringt er lokal diesen Teil und meldet das am Ende („⚠ Nicht vollständig, übersprungen: …“), alles andere läuft (am
PC ohne Python am 04.12.: 513 bestanden). Er versucht `python3`, `python` und `py -3`; in GitHub Actions (`CI` gesetzt)
bleibt der Teil Pflicht und ein Fehler bricht ab. Fallen beim Schreiben neuer Schritte:
- Marker und Fenster von Leaflet per `page.evaluate(() => element.click())` auslösen, nicht mit `page.click`: die Karte
  bewegt sich nach dem Einpassen noch, Playwright wartet dann auf „stabil“ bis zur Zeitüberschreitung.
- Nach einer Änderung auf das Ergebnis warten (`waitForFunction`), nicht sofort lesen.
- Testdaten (Touren, Reisen), die spätere Schritte nicht erwarten, am Ende des Schritts wieder entfernen.
- Eine Umleitung (`page.route`) erst aufheben, wenn ihre Anfrage beantwortet ist: sonst geht die hängende Anfrage ins
  echte Netz (in der Cloud gesperrt, gibt einen Skriptfehler). Absichtliche Fehler der Dienste (400, 504) filtert die
  Prüfung „Keine Skriptfehler“, andere nicht.
- Der Klicktest liest `dist/`: nach einer Änderung erst `sh pruefen.sh` (oder `sh build.sh`), sonst prüft er den alten
  Stand und ein „gerade behobener“ Fehler bleibt im Bild (06.11. passiert).
- Wer in einem Schritt die Seite wechselt, geht am Ende zurück: spätere Schritte erwarten ihre Seite (sonst Zeitüberschreitung
  bei einem Knopf, der nicht sichtbar ist).
- Nummern in Testdaten (z. B. Relationen) nicht von früheren Schritten übernehmen: Zwischenspeicher wie `wegeCache`
  liefern sonst den alten Verlauf, und der neue Weg wird gar nicht durchlaufen.
- Oberfläche: ein natives `<select>` als Knopf in der Liste braucht eine feste Breite, sonst ist es so breit wie sein
  längster Eintrag und fängt den Tipp auf die Zeile ab.
- Tempo erst messen, dann bauen (Skript mit gedrosselter CPU und Long Tasks wie bei Hangneigung und MTB-Trails): die
  naheliegende Verbesserung bringt oft nichts.
- Neue Blöcke im Klicktest mit eigenen Variablennamen (Präfix je Block): alles läuft in einer Funktion, ein doppeltes
  `const` (07.11.: `po`) ist ein SyntaxError, und der ganze Test startet nicht.
- In der Cloud brechen die App-Schritte („App: Hinweis für gesperrten Bildschirm“ und folgende) ab, wenn das
  Offline-Bündel fehlt (fehlen nur die Python-Pakete und ist `CI` nicht gesetzt, wird der Teil mit den Offline-Karten übersprungen): erst `npm ci` im Hauptordner und `pip install mapbox-vector-tile==2.2.0
  pmtiles==3.8.1 pillow==12.3.0` (wie `app.yml`), dann läuft der ganze Klicktest auch dort grün (15.11. gemessen).
- Nach jeder Änderung, auch einer Umbenennung per `sed`, vor dem Push noch einmal `sh pruefen.sh` und den Klicktest:
  15.11. nach dem letzten Lauf umbenannt, der neue Name war im selben Test schon vergeben, Job `klicktest` rot.
- Mehrere Pull Requests gleichzeitig: neue Klicktest-Blöcke nicht alle an dieselbe Stelle (vor `await fc.close()`)
  hängen, sonst gibt jeder Merge einen Konflikt im nächsten (15.11. dreimal); lieber neben den Schritt des Bereichs.
- Nachgebildete Dienste antworten wie die echten: liefert das Plugin ein Feld in jeder Antwort (z. B. `stumm` in
  `stand()`), muss die Nachbildung es auch in `starten` liefern, sonst blendet eine Zwischenantwort den Zustand aus
  (18.11.: Klick auf „Ansagen wieder an“ ging ins Leere, weil ein `change` beim Verlassen des Feldes dazwischenkam).
- GPS-Punkte im Test mit echtem Tempo: der Sprungfilter verwirft mehr als 15 m/s, 80 m in 0,25 s gilt als Sprung
  (18.11.); lieber kürzere Schritte oder längere Pausen zwischen `setGeolocation`.
- Gerätetest `test/emulator.js` nur in GitHub Actions (Job `emulator`, kein Android in der Cloud): die WebView über das
  DevTools-Protokoll ansprechen, nicht mit Playwright (`connectOverCDP` scheitert an fehlenden Browser-Kontexten).

## Aufbau

| Datei/Ordner | Inhalt |
|---|---|
| `src/logo.svg` | Logo: Abzeichen mit Gipfel, Altstadtgiebel und Zwiebelturm, eine gestrichelte Route führt von der Gasse auf den Gipfel. `build.sh` setzt es in den Kopf; der Druck nimmt es oben rechts mit. |
| `src/symbol.svg` | vereinfachte Fassung für das Browser-Symbol (16 bis 32 px): Berg, Zwiebelturm, roter Gipfelpunkt |
| `src/head.html` | Gestaltung (CSS); unter 760 px Breite wird die Seitenleiste zum Blatt unten |
| `src/body.html` | Gerüst: Karte, Suche, Kartenknöpfe, Reiter Planen, Entdecken, Unterwegs, Touren, Info |
| `src/00-rechnen.js` | reine Rechnungen ohne DOM und Netz: Abstand, Höhenmeter mit Schwelle, Gehzeit DIN 33466, Fahrzeit, SAC-Skala, Wegtyp und Untergrund aus OSM-Merkmalen, Kinderwagen-Urteil, BRouter-Antwort lesen, Strecke auswerten, Position auf der Strecke, GPX lesen und schreiben, Teilen-Link und Ort-Link, Overpass-Abfrage und Orte, Wettercodes, Höhendaten (Terrarium, Schummerung, Höhenlinien), Abbiegehinweise und Übergänge an Zwischenzielen |
| `src/10-dienste.js` | Anfragen an BRouter (in der App zuerst offline, sonst brouter.de mit Abbiegehinweisen), Photon, Overpass, Open-Meteo; Profile (Wandern → `hiking-mountain`, Laufen → `laufen-trail`: Wanderprofil mit eigenen Werten, höchstens SAC T2, Pfade und Forstwege vor Asphalt, markierte Wege ohne Vorzug; dieselbe Tabelle in `android/…/Profile.java`; Fahrrad → `trekking`, kürzester Weg → `shortest`) |
| `src/20-karte.js` | Karte, Kartenarten, Meldungen, Speicher im Browser |
| `src/30-planen.js` | Wegpunkte, Teilstücke (zwischengespeichert, damit Ziehen nur das betroffene Stück neu anfragt), Route zeichnen, Kennzahlen, Hervorhebung |
| `src/40-profil.js` | Höhenprofil auf Canvas |
| `src/50-entdecken.js` | Suche, Orte entlang der Route, Wetter (Ort wählbar), Öffnungszeiten jetzt, Wikipedia-Kurzinfo und Vorlesen, Link zu Google Maps, drinnen bei Regen |
| `src/52-info.js` | Info-Modus: Antippen zeigt, was dort ist (Kartenpaket und Overpass); Fenster nicht hinter Blatt und Suche |
| `src/55-stadt.js` | Umschalter Berg/Stadt, Sehenswürdigkeiten im Ausschnitt (Overpass), Stopps, Rundgang vorschlagen |
| `src/57-drucken.js` | Druckansicht A4: Kopf, Karte, Höhenprofil |
| `src/58-offline.js` | in der App: Offline-Karte, Höhenlinien und Relief, Höhen ohne Netz, Routen ohne Netz, Orte und Suche aus der Orte-Datei des Pakets, Paketverwaltung, „Offline-Karte prüfen“; liest die Pakete in Teilen über `?von=&bis=` (im Browser ohne Wirkung) |
| `src/60-touren.js` | Touren speichern und öffnen, GPX, Teilen-Link, Sicherung |
| `src/65-tagebuch.js` | Reisetagebuch: Reisen, Einträge mit Fotos, Ort und Wetter, Heft (PDF), Rückblick an Zenithora |
| `src/67-ziele.js` | Reiseziele: Listen, ⭐-Ebene, eintippen, Liste einfügen, Datei laden (Text, CSV, GPX, KML, GeoJSON), als GPX; Übernahme aus Zenithora, „✦ An Zenithora“ |
| `src/69-jahreskarte.js` | Jahreskarte: gegangene Touren eines Jahres auf der Karte, Summen, Rekorde, Gipfel des Jahres |
| `src/70-unterwegs.js` | GPS, Route folgen, Aufzeichnen, Bildschirm wach halten |
| `src/72-sicherheit.js` | Ausstiege entlang der Route (Planen und Unterwegs), Warnungen zu Umkehrzeit und Dunkelheit, Akku-Schätzung; in der App sagt der Dienst die Warnungen an |
| `src/73-schatten.js` | Schatten: Waldanteil der Route (Overpass), offene Stücke auf der Karte |
| `src/75-app.js` | in der App: Route folgen und Aufzeichnen über den Navigationsdienst, GPX über Teilen, Drucken über Android |
| `src/80-start.js` | Reiter, Blatt unten, Entwurf und Link beim Start, Rückfrage und Übergabe aus Zenithora (`#reise-`, `#ziele-`) |
| `vendor/leaflet/` | Leaflet 1.9.4 (unverändert aus npm) |
| `test/syntax.js` | prüft die Skripte in der fertigen HTML-Datei |
| `test/einheit.js` | Einheitstests der Rechnungen (Node, ohne Browser) |
| `test/ui.js` | Klicktest mit Playwright und Chromium; bildet die Dienste nach (siehe dort), Bildschirmfotos nach `test/out/` |
| `test/emulator.js` | Gerätetest im Android-Emulator (nur GitHub Actions, Job `emulator`): Debug-APK installieren, Oberfläche über die WebView-Entwicklerschnittstelle bedienen, Navigationsdienst mit Position aus `adb emu geo fix` |

## Wie gerechnet wird

- **Gehzeit (DIN 33466):** 4 km/h in der Ebene, 300 Hm/h bergauf, 500 Hm/h bergab; die größere der beiden Zeiten plus die
  Hälfte der kleineren. Ohne Pausen. Tempo teilt die Zeit (mit Kind: 0,7, also rund 40 % länger).
- **Fahrzeit Rad:** grob 16 km/h plus 600 Hm/h bergauf.
- **Höhenmeter:** gezählt wird erst ab 5 m Änderung, damit das Rauschen des Höhenmodells nicht mitzählt.
- **Schwierigkeit:** höchste SAC-Stufe (`sac_scale`) auf der Route. Fehlt das Merkmal, steht „–“; das heißt nicht „leicht“.
- **Untergrund ohne `surface`:** nur bei Straßen (befestigt) und Forstwegen mit `tracktype` erschlossen, sonst „unbekannt“.
- **Rundgang:** Reihenfolge nach Luftlinie, erst „nächster Nachbar“, dann 2-opt (Teilstücke umdrehen, solange die Runde
  kürzer wird). Für bis zu zehn Orte reicht das; die Wege selbst rechnet danach BRouter.
- **Besichtigungszeit:** Vorschlag je Art (Museum 60, Sehenswürdigkeit 20, bekannte 30, Park 20, Aussicht 15, Kunst 5 min).
- **Umkehrzeit:** höchster Punkt der Route (nur wenn danach noch mindestens 500 m bzw. 10 % kommen und er mindestens 100 m
  über dem tiefsten liegt); Umkehrzeit = Sonnenuntergang am Ziel − 30 min − Zeit vom höchsten Punkt bis zum Ziel (samt
  Besichtigungen danach und anteiligen Pausen). Unterwegs: Ankunft = jetzt + Restzeit, Warnung, wenn sie hinter
  Sonnenuntergang − 30 min liegt.
- **Schatten:** Wald = `landuse=forest` oder `natural=wood`, abgefragt in Rahmen von je rund 1,5 km Strecke; die Route in
  Stücken von höchstens 25 m, jedes nach seiner Mitte im Wald oder offen (Gerade-Ungerade über alle Ränder, auch Lichtungen).
- **Jahreskarte:** Zeit = Bewegungszeit aus den Zeitstempeln der Spur (Abstände über 90 s zählen als Pause), sonst die
  geschätzte Gehzeit; Gipfel aus dem Gipfelbuch mit einem Besuch in dem Jahr.
- **Akku:** Verbrauch je Stunde über die letzte Stunde (erst ab 10 min und 2 % Verbrauch), Rest geteilt durch Verbrauch.
- **Abseits der Route:** mehr als 50 m (oder 1,5 × GPS-Ungenauigkeit) für mindestens 15 Sekunden.

## Grenzen

- **Im Browser keine Offline-Karten.** Die Nutzungsregeln von OpenStreetMap und OpenTopoMap verbieten das
  Massen-Herunterladen von Kacheln. Ohne Netz: die Android-App mit Kartenpaket, oder die GPX-Datei in eine andere App.
- **Im Browser GPS nur bei eingeschaltetem Bildschirm** und ohne Sprach- und Abbiegeansagen; das kann nur die Android-App.
- **Touren nur in diesem Browser**, kein Abgleich zwischen Geräten.
- **Freie Dienste mit Fair-Use-Regeln:** für eine Familie unproblematisch, für viele Nutzer bräuchte es eigene Server
  (BRouter und Kacheln lassen sich selbst betreiben).

## Fremde Inhalte und Lizenzen

- **Leaflet** 1.9.4, BSD-2-Clause, © Volodymyr Agafonkin und CloudMade; Lizenz in `vendor/leaflet/LICENSE`. In die fertige Datei eingebettet.
- **Kartendaten** © OpenStreetMap-Mitwirkende, Open Database License (ODbL). Hinweis steht auf der Karte und in exportierten GPX-Dateien.
- **Kacheln:** OpenTopoMap (CC-BY-SA, Höhen SRTM), OpenStreetMap Standard, Waymarked Trails (CC-BY-SA). Werden beim Ansehen geladen, nicht mitgeliefert.
- **Dienste:** BRouter (Routen), Photon (Suche, betrieben von komoot), Overpass API (Orte), Open-Meteo (Wetter und Höhen, CC-BY 4.0). Werden nur auf Handlung hin angefragt.
- **Höhenkacheln für die Hangneigung:** Mapzen Terrain Tiles (AWS Open Data; Quellen u. a. SRTM, EU-DEM, Österreich OGD 10 m, Nennung als Quellenangabe der Ebene). Nur geladen, wenn die Ebene an ist.
- Alles andere (Code, Gestaltung, Logo und Symbol) ist selbst gemacht.
