# Gipfel & Gasse: Stand

Was Gipfel & Gasse kann, steht im [README](README.md) und in [`web/README.md`](web/README.md). Hier steht, was offen ist, warum es so gebaut ist und wohin es ausgeliefert wird.
Gepflegt beim Session-Abschluss (Skill `projekt-abschluss`).

## Offen

- **Installierbare Web-App (04.12., PR #150):** Manifest und Service Worker auf GitHub Pages. Gemessen am 04.12. auf der
  veröffentlichten Seite (Chromium über Playwright): Service Worker für `/gipfel-und-gasse/` aktiv, Seite lädt ohne Netz
  neu, keine Fehler. Nicht geprüft: „Installieren“ bzw. „Zum Startbildschirm“ in Chrome auf dem Pixel und in Safari auf dem
  iPhone, Symbol auf dem Startbildschirm, Start ohne Netz aus dem installierten Symbol.
- **Füllstand des Speichers (04.12., PR #146):** Menü › Sicherung zeigt die Belegung gegen 5 Mio. Zeichen (in Chrome
  gemessen, Firefox und Safari nicht), ab 70 % Mahnung unter Ich; im Browser höchstens einmal je Seitenaufruf
  `navigator.storage.persist`. Nicht geprüft: ob Firefox nachfragt und Safari die Zusage gibt.
- **Erinnerung an die Sicherung (04.12.):** Einheitstests und Klicktest, Hinweis am Telefon als Bild angesehen. Nicht
  geprüft am Pixel. Seit PR #149: in der App gemerkt erst, wenn im Teilen-Menü ein Ziel gewählt wurde (TeilenEmpfaenger,
  im Klicktest nachgebildet; ob Android das Ereignis auf dem Pixel schickt, auch wenn die App dabei in den Hintergrund geht,
  ist ungeprüft); geänderte Touren zählen über eine Prüfzahl je Tour, geänderte Tagebuch-Einträge nicht.
- **Prüfrunde am Pixel (04.12.):** [`docs/pruefrunde.md`](docs/pruefrunde.md) fasst die Punkte unten, die sich mit einer
  Runde von 3 bis 4 km klären lassen, zu 25 Fragen zusammen. Rückmeldung je Nummer, danach hier nachziehen.
- **Übergabe mit Zenithora (01.12., PR #134):** Reise und Merkliste aus Zenithora herein, „✦ An Zenithora“ und „↩ An
  Zenithora melden“ (Rückblick nach der Reise) hinaus. Geprüft:
  Einheitstests (Lesen der Nutzlast, Abgleich ohne Doppeltes, Herkunft in Speicher und Sicherung, Einfall-Adressen,
  Rückblick: Touren im Zeitraum je Tag, Summen, Gipfel, Fotos und Einträge, Grenzen 30 Gipfel und 40 Tage),
  Java `OrtLinkTest` (Host `anker`, nur in GitHub Actions), Klicktest (Rückfrage, Liste und Tagebuch-Reise, zweites Öffnen,
  Merkliste, ungültige Nutzlast still, Abbrechen, Zurück-Taste, Adressen für Web, Android-Browser und App), Rückfrage und
  Liste am Telefon als Bild angesehen. Kreuzprobe mit dem Zenithora-Bau (zenithora #11): Reise aus Zenithora wird gelesen, Rückblick und Einfall
  kommen dort an. Nicht geprüft: nicht am Pixel; ob `zenithora://einfall/…` aus der App heraus Zenithora öffnet und der
  Rückfall nach 1,5 s die Web-Seite im Browser öffnet; ob der `intent://`-Link im Chrome auf Android ohne Zenithora-App
  auf die Web-Seite fällt; Unterkunft-Suche mit echtem Photon (die erste Fundstelle wird genommen, kann danebenliegen).
  Rückblick: im Klicktest nur im Android-Browser (intent-Link) samt Knopf am Telefon als Bild; nicht mit echten
  Aufzeichnungen einer Reise (Tage nach Ortszeit des Geräts; eine Aufzeichnung über Mitternacht zählt zum Starttag).
- **Hinweise an die Uhr (24.11., PRs #130 und #131, Stufe 1 für die Pixel Watch 5):** Thomas testet, sobald die Uhr da
  ist. Geprüft: Java-Einheitstests `uhrText` und `uhrPfeil`, Klicktest (Schalter nur in der App, geht an den Dienst,
  bleibt gespeichert), Bau 328 auf der Download-Seite gemessen. Nicht geprüft, erst mit Uhr und Pixel: ob die Uhr
  vibriert, obwohl der Kanal „Hinweise an die Uhr“ auf dem Handy ohne Vibration ist (sonst dort Vibration einschalten
  oder die Vorgabe ändern); ob die Live-Anzeige von „Navigation läuft“ auf der Uhr erscheint; ob eine ersetzte
  Mitteilung erneut vibriert; ob Pfeile und Emoji auf der Uhr lesbar sind; ob „🔊 Ansagen an“ an der Uhr erscheint und
  wirkt. Stufe 2 (eigene Wear-OS-App) erst nach diesem Test entscheiden; Plan dafür siehe Entscheidungen (02.12.).
- **Unterwegs neu (18.11., PR #126, Bau 319):** Aktivität (Wandern, Spaziergang, Laufen, Rad, MTB), Beenden speichert
  gleich, ⏸ Pause von Hand, Tempo jetzt und Höhe, Kilometer-Liste. Geprüft in Einheitstests (Web und Java `AutoPauseTest`)
  und im Klicktest (Browser und App mit nachgebildetem Dienst), Handybreite als Bild angesehen. Thomas am 18.11. auf dem
  Pixel (Bau 319): die liegengebliebene Radfahrt wurde beim Öffnen gespeichert, ⏸ Pause „hat geklappt“. Nicht geprüft:
  ob die GPS-Geschwindigkeit „jetzt“ beim Rad brauchbar ist, Kilometer-Liste nach einem Neustart des Dienstes.
- **GPS-Sprünge, Ton, Streckenziel (18.11., PR #125, Bau 317):** Ideen aus dem Laufpilot. Geprüft in Einheitstests (Web
  und Java `NaviRechnenTest`) und im Klicktest (Sprung 1,1 km, Streckenziel, Kopfhörer-Hinweis). Nicht geprüft auf dem
  Pixel: ob Musik und Podcast bei Ansagen leiser werden, ob `AUDIO_BECOMING_NOISY` beim Trennen von Bluetooth-Kopfhörern
  kommt, ob 15 m/s echte Ausreißer im Wald und in der Stadt fangen, ohne gute Punkte zu verlieren.
- **Schatten und Jahreskarte (17.11.):** geprüft in Einheitstests und im Klicktest (Wald nachgebildet, Jahreskarte mit
  drei Aufzeichnungen am PC und Telefon angesehen). Nicht geprüft: echte Overpass-Antwort für Wald (aus der Cloud gesperrt):
  Größe der Antwort bei großen Wald-Multipolygonen, Antwortzeit, ob 40 s reichen; Waldränder in OSM ungenau, Wege am
  Waldrand zählen zufällig. Jahreskarte: Tempo der Karte mit vielen langen Aufzeichnungen auf dem Pixel.
- **Umkehrzeit, Ausstiege, Akku (17.11.):** geprüft in Einheitstests (Web und Java `NaviRechnenTest`) und im Klicktest
  (Umkehrzeit im Zeitplan, Ausstiege mit nachgebildetem Overpass, Werte an den Dienst, Akku-Anzeige aus dem Dienst);
  `NaviService` und `NaviPlugin` nur in GitHub Actions gebaut. Nicht geprüft auf dem Pixel: Ansagen bei gesperrtem
  Bildschirm, ob `BatteryManager` den Stand im Dienst liefert und ob die Schätzung beim Gehen (Bildschirm meist aus)
  brauchbar ist; im Browser nur, wo `navigator.getBattery` geht (Chrome, nicht Firefox/Safari). Ausstiege kommen
  aus OSM: Bushaltestellen ohne Fahrplan (Busse am Wochenende, im Winter?), Bergbahnen ohne Betriebszeit, Parkplatz heißt nur
  „Straße“. Die Umkehrzeit rechnet mit dem gewählten Tempo, nicht mit dem gemessenen.
- **Routing nur Luftlinie (17.11., behoben in #121):** Ursache „datafile W345_N45.rd5 not found“: Karte und gespeicherter
  Ausschnitt standen in einer Welt-Kopie von Leaflet (Länge −348,6° statt 11,4°), jeder neue Punkt bekam diese Länge.
  Gemessen vorher: brouter.de liefert die Penzberg-Runde mit allen Profilen, auch Laufen. Nach #121 am Pixel nachprüfen:
  App öffnen (Ausschnitt und Entwurf werden korrigiert), Runde neu planen.
- **Langes Drücken und Notizen an Punkten (16.11., PRs #118, #119):** nur im Klicktest geprüft (Berührung über CDP
  nachgebildet). Nicht geprüft auf dem Pixel: ob 550 ms sich richtig anfühlen, ob das Vibrieren im WebView ankommt, ob
  der Browser beim Halten ein eigenes Menü zeigt; Textfeld der Notiz mit Bildschirmtastatur; Vorlesen der Notiz am Punkt
  (Dienst, gesperrter Bildschirm; im Browser braucht es echtes GPS). Punkte ohne Namen, aber mit Notiz, gehen als
  „Stopp n“ an den Dienst und werden darum auch vom Punkt-Alarm angesagt.
- **Aufzeichnung, Tempo, Plan gegen gegangen (15.11., Bau 292):** nur im Klicktest geprüft. Nicht geprüft auf dem Pixel:
  ob die blaue Spur in der App mitwächst (Oberfläche holt alle 5 s neue Punkte vom Dienst) und nach dem Speichern als
  Linie unter „Meine Touren“ bleibt; ob 90 s als Pausengrenze für „Eigenes Tempo“ zum Takt des Dienstes passen; wie der
  Vergleich mit der Planung bei echten Abweichungen aussieht. Ältere Aufzeichnungen haben keine Art gespeichert (Läufe
  filtert nur die 7-km/h-Grenze).
- **Ort-Link (07.11., Bau 267):** geprüft in Einheitstests und im Klicktest (GitHub Actions grün). Nicht geprüft: auf der
  veröffentlichten Web-App (GitHub Pages) aus Zenithora heraus. Der https-Link öffnet die Web-App im Browser; die
  Android-App öffnet seit #132 `gipfelundgasse://ort/…` (am 01.12. aus Zenithora am Handy bestätigt).
- **Steigung einfärben und Punkt-Alarm (06.11., Bau 261):** geprüft in Einheitstests und im Klicktest (Farben an und aus,
  Vorgabe 300 m, App schickt `alarm` an den Dienst); Java nur in GitHub Actions gebaut. Nicht geprüft: Alarm unterwegs auf
  dem Pixel (Ansage bei gesperrtem Bildschirm), im Browser nicht mit echter Bewegung; ob die Steigungsfarben zum Gelände
  passen. Hütten, Gipfel und Brunnen kommen nur dazu, wenn „Orte entlang der Route“ geladen ist. Nach dem Umplanen
  unterwegs übernimmt der Dienst seit 15.11. die noch nicht erreichten Punkte aus GPX und Orte-Liste auf die neue Strecke
  (höchstens 150 m daneben; Java-Test `UmplanenTest`), am Pixel nicht geprüft.
- **Tourvorschläge aus dem Kartenpaket (06.11., Bau 261, Pakete vom 06.11. 13:59 UTC):** gemessen im Ablauf
  „Kartenpakete“: Oberbayern 3670 Routen (3020 Wandern, 650 MTB), Orte-Datei 8,3 MB; um Kochel 9 Wanderrouten in 62 ms.
  Nicht geprüft: auf dem Pixel im Flugmodus; der Verlauf als GPX von Waymarked Trails (`details/relation/<id>/geometry/gpx`,
  aus dem Quellcode abgeleitet, Rückfall Overpass). Höhenmeter stehen erst nach dem Antippen bzw. „＋ Tour“ fest.
- **Ordner für Touren:** Thomas am 06.11. auf dem Pixel: Ordner und Trails „funktioniert“ (Bau 255), Einsortieren über 📁 in
  der Liste und „Ordner“ in Planen „funktioniert“ (Bau 263; vorher fehlte es, die Auswahl auf der Tourseite war zu
  versteckt). Offen: ob die Ordnerfarbe der Linie auf der Karte kräftig genug ist, ob die Leiste mit vielen Ordnern zu
  voll wird.
- **MTB-Routen (beschildert):** Thomas am 06.11. auf dem Pixel (Bau 249): Liste geht, 3 Routen in 10 km um Kochel. Offen:
  ob die Kartenebene (Kacheln von Waymarked Trails) Routen zeigt; der Verlauf blieb damals bei „Lade Verlauf …“ (Overpass),
  seit Bau 261 zuerst als GPX von Waymarked Trails.
- **MTB-Trails nach Schwierigkeit:** gemessen im Ablauf „Kartenpakete“: Oberbayern 24 303 Trails, zwischen Kochelsee und
  Walchensee 253. Thomas am 06.11. auf dem Pixel: Bau 251 „laggt beim Zoomen und Scrollen ein bisschen“, danach als
  Kacheln gezeichnet; Bau 255 „funktioniert“. Offen: Antwortzeit von Overpass außerhalb eines Pakets, Akku.
- **Weitere Datenquellen (Recherche 06.11.):** offizielles MTB- und Singletrail-Netz des Landes Tirol (tiris, GeoJSON u. a.,
  Lizenz je nach Seite CC0 oder CC BY 4.0, an der Datei selbst zu prüfen) als eigene Ebene angeboten, Thomas hat noch
  nicht entschieden. Freizeitwege Bayern (CC BY 4.0, über 200 000 km laut Bayernportal) erst, wenn feststeht, dass der
  Download mehr als die am 04.11. verworfenen Fernwege enthält (aus der Cloud gesperrt).

- **Hangneigung:** Thomas am 05.11. auf dem Pixel (Bau 233): funktioniert, beim Scrollen „laggt es ein bisschen“. Danach
  schneller gemacht (Neigung je Höhenkachel nur einmal gerechnet, Farben aus einer Tabelle, eine Kachel je Bild);
  gemessen im Browser mit 4× gedrosselter CPU beim Verschieben: blockiert 0,6 statt 2,9 s, längste Aufgabe 0,16 statt
  0,5 s. Thomas am 05.11. auf dem Pixel (Bau 237): „lädt jetzt schnell und flüssig“. Offen: Akku bei längerer Nutzung.
  Lawinengefahr bewusst nicht in der App (nur Link).

- **Stopps ziehen:** Thomas am 05.11. auf dem Pixel (Bau 233): Ziehen geht, das Blatt scrollt dabei nicht mit. Offen:
  ob sich das Mitscrollen am Rand des Blatts (seit 04.12., PR #148, 48 px Rand) mit dem Finger richtig anfühlt.

- **Bescheid geben und Notsignal:** Notsignal von Thomas am 05.11. auf dem Pixel geprüft (Bau 241, „hat funktioniert“).
  Offen: Teilen-Menü der App mit dem langen Text; die Erinnerung als Mitteilung von Android (AlarmManager, ohne
  Erlaubnis für genaue Wecker: Android darf um Minuten verschieben) noch nicht auf dem Pixel gesehen; Ton des
  Notsignals bei stummem Handy unklar.

- **Mehrtagestour, Hüttensuche:** Thomas am 05.11. auf dem Pixel (Bau 241, Oberstdorf–Holzgau): Tageszahl passt (2 Tage
  ★ je 4:20 h), die Hüttensuche lief in eine Zeitüberschreitung von Overpass, die Übernachtung blieb ohne Namen. Danach:
  zuerst die Hütten aus dem Kartenpaket (ohne Netz, sofort), sonst Overpass mit dem zweiten Server nach 6 s parallel,
  bei Fehler „🔍 Nochmal suchen“ in der Meldung. Am Pixel nachzuprüfen; ob die Abfrage selbst bei Overpass zu langsam ist,
  ist aus der Cloud nicht messbar (Overpass gesperrt). Tag-Chips von Thomas am 05.11. auf dem Pixel geprüft (Bau 233). Von der App gesetzte Punkte gelten nur bis zum Speichern als
  „automatisch“ (danach als eigene Punkte, sie bleiben bei einer Tagestour).

- **Fotos unter „Ich“ (04.11.) nur im Klicktest geprüft:** Wischen im WebView, Ladezeit bei vielen Fotos (jedes Bild
  wird aus IndexedDB gelesen), Verknüpfung nur über den Tag (ohne Aufzeichnung an dem Tag kein „Zur Tour“).
  „📤 Teilen“ von Thomas am 04.11. auf dem Pixel geprüft (Bau 197).
- **Sicherung als ZIP und Fotos auf der Tourkarte (04.11.) nur im Klicktest geprüft:** auf dem Pixel offen: Sicherung
  mit vielen Fotos (Dauer, Speicher, Stücke über `NaviPlugin.dateiStueck`), Laden der ZIP aus Drive im WebView (Dateiwahl
  mit `.zip`), ob die Kamera und die Galerie-Auswahl Ort und Zeit in den EXIF-Daten lassen (Android entfernt den Ort ohne
  ACCESS_MEDIA_LOCATION oft), wie gut die Stelle nach der Zeit trifft. Fotos von vor dem 04.11. haben keine Foto-Infos:
  bei ihnen zählt die Zeit des Eintrags.
- **Wanderwege in der Nähe:** auf dem Pixel (Bau 190, 193) scheiterte Overpass (Zeitüberschreitung, Überlast). Seitdem
  erst Waymarked Trails; dessen Antwortformat ist aus dem Quellcode (`wmt_api`) abgelesen, nicht gegen den echten Dienst
  gemessen (aus der Cloud gesperrt). Der Verlauf beim Antippen kommt weiter von Overpass. Offen: Antwortzeit bei 5 und 10 km in den
  Bergen, wie gut sich echte Relationen zu einem Verlauf fügen; ohne Netz nicht verfügbar (nicht im Kartenpaket).
- **GPX laden, Anreise und Parkplätze:** von Thomas am 04.11. auf dem Pixel geprüft (Bau 186): GPX-Import mit Wegpunkten
  (Datei aus komoot) und Parkplätze am Start. Nicht geprüft: mehrere Dateien auf einmal im WebView der App, die Links
  zu Google Maps für Anreise und „🚗 hin“.
- **Familien-Check und Rundgang nach Zeit (04.11.) nur nachgebildet geprüft:** echte Overpass-Antworten zum Mittelstück
  der Route (Spielplatz, Einkehr), ob 250 m neben der Route das Gemeinte trifft; wie gut die Schätzung (Luftlinie × 1,3 bei
  4 km/h) und das Nachmessen die Zeit in einer echten Altstadt treffen. Die Wiederholung im Schritt „Download-Seite
  erneuern“ greift erst beim nächsten 502.
- **Übersicht vom 04.11. auf dem Pixel nur angesehen** (Bau 165 bis 174: Einstiege, Start mit der Karte, Leiste, „Ich“,
  Tourliste). Nicht geprüft: „▶ Los“ auf der Tourseite mit Ansagen und der Balken bei laufender Navigation in der App,
  Klappzeilen mit Route, ▲▼ an den Stopps, Suche in den Tourlisten, Zoom nur mit zwei Fingern.
- **Android-App (Stufen 1–5) gebaut, auf dem Pixel nicht geprüft.** Bis zur Korrektur in #5 lief die Anbindung an
  Android auf dem Handy gar nicht (Capacitor-Kern fehlte, Routen nur als gerade Linie). Von Thomas am 01.11. auf dem
  Pixel geprüft (Verona, neue APK): Route über Wege (online) und Standort auf der Karte. Offen bleibt der Rest unten. Geprüft in GitHub Actions: Bau, Java-Tests,
  Probe-Rendering der echten Oberbayern-Karte, Probe-Routen auf den echten Routendaten; lokal in der Cloud-Session:
  Oberfläche im Klicktest (`web/test/ui.js`, nicht in GitHub Actions) mit nachgebildeten Diensten. Nicht geprüft, weil kein Gerät in der Cloud: Installation und Erlaubnisse, GPS und Ansagen
  bei gesperrtem Bildschirm, Akkuverbrauch, Download der Pakete, Tempo von Vektorkarte und Offline-Routing, Teilen und
  Drucken. Nächster Schritt: APK von der Download-Seite installieren, unter Touren › Offline-Karten „Oberbayern“ laden
  und eine kurze Runde gehen (Ansage alle 1 km, Abseits-Warnung durch Abweichen, Abbiegeansage).
- **Umplanen unterwegs (#14) nicht auf dem Handy geprüft:** geprüft sind die Rechnung (Java-Tests `UmplanenTest`, in
  GitHub Actions) und die Anzeige in der App (Klicktest mit nachgebildetem Dienst). Ungeprüft: echtes Abweichen mit
  gesperrtem Bildschirm, Rechenzeit offline auf dem Pixel, Abruf bei brouter.de aus dem Dienst. Im Browser wird nicht
  umgeplant (dort nur die Abseits-Warnung).
- **Pfeil in Blickrichtung (#15) nicht auf dem Handy geprüft:** Kompass im WebView der App und Querformat nur im
  Klicktest nachgebildet.
- **Laufen (#17) nicht auf dem Handy geprüft:** Kilometer-Ansage aus dem Dienst bei gesperrtem Bildschirm, Genauigkeit
  der Zeit je km bei schwachem GPS. Routen fürs Laufen: Trail-Profil (15.11., Wanderprofil mit eigenen Werten); gemessen in
  der Routing-Probe auf den echten Routendaten (Penzberg → Herzogstand 22,1 statt 21,6 km als Wandern). Offen: ob es auf
  Thomas' Laufstrecken Pfade statt Asphalt wählt (am Pixel), Anfrage an brouter.de selbst aus der Cloud gesperrt.
- **Reisetagebuch (#16):** von Thomas am 02.11. auf dem Pixel benutzt (Eintrag, Ort, Wetter). „Foto aufnehmen“ öffnete
  die Kamera nicht; nach #18 und #19 am 02.11. von Thomas geprüft: Kamera öffnet, Original liegt in der Galerie.
  Capacitor legt das Kamerafoto zusätzlich im App-Ordner (Android/data/…/Pictures) ab und räumt es nicht weg. Offen:
  Größe der Sicherung mit vielen Fotos. Fotos liegen im Speicher der App (IndexedDB): wer die App deinstalliert, löscht
  sie mit, darum vorher „Sicherung speichern“.
- **Gewitterwarnung (#23) nicht auf dem Handy geprüft:** echter Abruf aus dem Dienst bei gesperrtem Bildschirm und ob
  die Vorhersage (WMO-Code ab 95) zu oft oder zu selten warnt.
- **Auto-Pause und Runde (#22) nicht auf dem Handy geprüft:** ob 10 s an der Ampel im Takt des Dienstes sauber als
  Pause zählen, wie gut die Runde die Wunschlänge trifft (im Klicktest mit nachgebildetem Routing).
- **Stufe 5 (Orte und Suche ohne Netz) gebaut:** geprüft mit Testdaten (Einheitstests, Klicktest) und im Ablauf
  „Kartenpakete“ mit den echten Orten (Probe-Suche Zugspitze, Marienplatz u. a.). Nicht geprüft: Ladezeit und Speicher
  der Orte-Datei auf dem Handy (auf dem Pixel liegt sie seit 02.11., 7 MB).
- **Emulator-Test (05.11., Job `emulator`):** startet die Debug-APK in Android 14 (x86_64), lädt die Oberfläche,
  folgt einer Route mit Position aus `adb emu geo fix` und beendet den Dienst (`web/test/emulator.js`). Nicht abgedeckt:
  gesperrter Bildschirm, Ansagen, Prozess-Tod, Offline-Karten und -Routing, Drucken und Teilen.
- **Web mit den echten Diensten am PC geprüft (03.11., Browser über 127.0.0.1):** Karte, Routing über BRouter (mit
  Wegtypen, Untergrund und SAC-Stufe), Suche über Photon, Höhen. Overpass beantwortete das Info-Antippen an dem Abend
  nicht (beide Server Zeitüberschreitung bzw. 502), die App meldete das sauber. Ungeprüft: die Seite unter GitHub Pages
  (siehe Auslieferung), Kacheln bei `file://`.
- **Stadt nicht mit echten Daten geprüft:** Fußwege des Profils `hiking-mountain` in der Stadt, Fülle der Karte
  (höchstens 250 Marken), Dauer der Overpass-Abfrage. Nächster Schritt: Rundgang in der Münchner Altstadt planen.
- **Web-App auf dem Telefon nicht geprüft:** GPS, Vibration, Bildschirm wach halten und Teilen-Menü im Browser
  (eigene Wege, nicht die der Android-App); geht jetzt über die Pages-Adresse (siehe Auslieferung).
- **Drucken im Handy-Browser (05.11. geändert) nicht auf dem Telefon geprüft:** ob Chrome auf Android afterprint
  schickt; sonst holt das erste Antippen die App zurück.
- **Android-Durchsicht (03.11.) nicht auf dem Gerät geprüft:** Fortsetzen nach Prozess-Tod (Mitteilung „Navigation
  unterbrochen“, Antippen setzt fort), Meldung bei GPS- oder Sprachausfall. Nachstellen: Navigation starten, App per
  `adb shell am kill io.github.thomasaurh.gipfelundgasse` im Hintergrund beenden, Mitteilung antippen.
- **Führung (03.11.) nicht auf dem Gerät geprüft:** Vorlesen der Kurzinfo am Stopp bei gesperrtem Bildschirm (Dienst),
  Länge der Ansage, echte Wikipedia-Antworten (im Klicktest nachgebildet). Im Browser nur der Ladevorgang geprüft, das
  Vorlesen am Stopp braucht echtes GPS.
- **Gipfelbuch (03.11.) nicht mit echten Daten geprüft:** Erkennung mit echtem Overpass und mit dem Kartenpaket in der App
  (im Klicktest nachgebildet). Gipfel ohne Namen zählen nicht. Fotos vom Gipfel (05.11.) treffen nur, wenn das Foto
  seinen Ort hat oder zur Zeit der Aufzeichnung entstand.
- **Mehrtagestour:** seit 04.11. Startzeit je Tag, Folgen je Etappe (Browser und Dienst der App) und Etappen im Druck;
  nur im Klicktest geprüft (in der App nur die Übergabe an den Dienst nachgebildet, kein echtes Folgen auf dem Pixel).
- **Packliste (04.11.) nur im Klicktest geprüft:** ob die Dinge und Mengen auf echten Touren passen (Thomas' Urteil steht
  aus); Wetter kommt nur, wenn „Wetter für die Tour“ für denselben Plan geladen ist.
- **Routendaten geteilt (15.11.):** Oberbayern und Allgäu bringen beide die Kachel E10_N45 (190 MB) mit. Seit 15.11.
  übernimmt ein zweites Paket gleiche Dateien (Name und Prüfsumme) per hartem Verweis aus dem ersten, statt sie zu laden;
  nur im Klicktest (Anzeige) geprüft, Java nur in GitHub Actions gebaut. Wurden die Pakete zu verschiedenen Zeiten gebaut
  (andere Prüfsumme), lädt die App wie bisher. Schon doppelt geladene Kacheln bleiben doppelt, bis eines der Pakete gelöscht und neu geladen wird (ein Update übernimmt zuerst die eigene Kopie).
- **Info ohne Netz kennt keine Läden** (`karten/orte.py` nimmt keine Geschäfte auf); mit Netz findet Info sie über
  Overpass. Läden ins Paket: von Thomas am 02.11. verworfen, er schaut über den Google-Maps-Link nach.
- **Reiseziele (#28) nicht auf dem Handy geprüft:** Dateiwahl und Namensdialog (prompt) im WebView der App, KML-Export
  aus Google My Maps nur mit einem nachgebauten Beispiel. „Automatisch besucht“ seit 15.11.: gespeicherte
  Aufzeichnung oder neuer Tagebuch-Eintrag mit Ort bis 300 m am Ziel (mit Rückgängig); nur im Klicktest geprüft. Ob 300 m
  bei Städten oder großen Orten reichen (Ziel ist ein Punkt, meist die Ortsmitte), ist offen; ältere Touren und Tagebuch-Orte
  über „🔍 Gegangene Touren durchsuchen“ (seit 15.11.).
- **Info auf der Karte (#27):** auf dem Pixel am 02.11. „zu viele Anfragen“ (429) vom Overpass-Hauptserver; seit #31
  fragt die App dann overpass.private.coffee (aus der Cloud nicht erreichbar, also ungeprüft). Ungeprüft: Antwortzeit von Overpass beim Antippen, ob der Umkreis
  (etwa 30 Bildpunkte) das Gemeinte trifft. Große Flächen (Schlosspark) findet Overpass nur über ihren Rand.
- **Orte-Infos (#26) nicht mit den echten Diensten geprüft:** Wikipedia (CORS, Antwortzeit), Wikidata, Vorlesen mit der Android-Sprachausgabe; Öffnungszeiten nur mit Testeinträgen.
- **Ideen, nicht gebaut:** kleines Offline-Paket um ein Reiseziel bzw. eigene zugeschnittene Routendaten (kleineres Paket).
- **Tourwetter (#44) nur nachgebildet geprüft:** Antwortform der echten Open-Meteo-Schnittstelle per curl gemessen
  (Liste je Punkt, UTC-Stunden, `elevation=nan`), im Browser und in der App aber nur mit nachgebildeter Antwort.
- **Prüfdatum der Öffnungszeiten ohne Netz (#47):** in den Kartenpaketen seit dem Bau vom 03.11. abends (von Hand
  gestartet). Oberbayern gemessen: 3847 von 12 711 Orten mit Öffnungszeiten (30 %) tragen ein Prüfdatum, 886 davon älter
  als 2 Jahre; Museen 28 %, Gasthäuser 33 %, Hütten 21 %. Datei 7,15 statt 7,10 MB. Auf dem Pixel nicht geprüft: das
  Paket aktualisieren (Menü › Offline-Karten) und „Stand …“ in einem Ort-Fenster ohne Netz.

## Entscheidungen

- **Zenithora nur aus einer Session mit Zenithora als Start-Repo ändern** (04.12., gemessen): Eine Session, die mit
  Gipfel & Gasse startet und Zenithora erst nachträglich dazuholt, kann es lesen und klonen, aber nicht pushen (403
  „Claude doesn't have GitHub access“), auch nach Neuverbinden von GitHub; eine daraus gestartete Kind-Session erbt die
  Sperre. Den Commit über die API am Push vorbei hochzuladen ist verworfen (Umweg um eine Sperre).
- **Übergabe mit Zenithora über Anker** (01.12., Format mit Zenithora abgestimmt, steht in `web/README.md`): Nutzlast als
  JSON → UTF-8 → base64url ohne `=`, `v: 1`, streng geprüft; `#reise-…` und `#ziele-…` herein, `#einfall-…` hinaus. Anker
  statt eigener Pfade, weil die Web-App eine einzige Datei auf GitHub Pages ist (keine Pfade, kein Server; der Anker geht
  nie ans Netz) und weil Start und `hashchange` Ort- und Tour-Link schon so lesen; die Android-App braucht dafür nur einen
  allgemeinen Link `gipfelundgasse://anker/<anker>` statt je Art eines Intent-Filters. Erst Rückfrage, dann anlegen (ein
  fremder Link schreibt nichts von selbst). Herkunft `zenithora:<Kennung>` an Liste, Zielen und Tagebuch-Reise, damit ein
  zweites Öffnen abgleicht statt doppelt anlegt; Ziele werden nach Namen zugeordnet, von Hand dazugelegte und besuchte
  bleiben. Eine Tagebuch-Reise braucht von und bis: ohne Zeitraum keine Reise (nur die Liste). Eine Unterkunft ohne
  gefundenen Ort bleibt als Text an der Liste (Ziele brauchen Koordinaten). Verworfen: `confirm()` (sieht in der App
  fremd aus, im Klicktest nicht anzusehen). Rückblick nach der Reise (`#rueckblick-…`): Knopf nur an Tagebuch-Reisen
  mit Herkunft aus Zenithora (sonst fehlt die Kennung der Reise); Touren wie bei „Gegangene Touren in dieser Zeit“
  (`reiseTouren`), mehrere am selben Tag in einer Zeile von `tage` zusammen; Bewegungszeit aus der Spur, ohne
  Zeitstempel die gespeicherte Dauer; Gipfel ohne Doppelte, nach dem ersten Besuch im Zeitraum.

- **Uhr über weitergegebene Mitteilungen, keine eigene Wear-OS-App** (24.11.): Wear OS hat keine WebView, die App läuft
  dort nicht; die dauerhafte Mitteilung gibt Android nie an die Uhr weiter. Darum kurze, wegwischbare Mitteilungen im
  eigenen Kanal (Handy ohne Ton und Vibration, 60 s, Symbol davor) und Live-Anzeige für „Navigation läuft“, Schalter
  Vorgabe aus. Verworfen vorerst: eigene Uhr-App über die Data Layer (blind gebaut ohne Uhr und Emulator, Installation
  nur per WLAN-ADB), Vibration auf dem Handy (brummt in der Tasche bei jeder Abzweigung).
- **Uhr: eigene App statt fremder** (02.12., Thomas): Thomas will Gipfel & Gasse auf der Uhr, keine fremde App wie
  GlanceMap (Wear-OS-Karten-App, MIT) daneben; der Hinweis darauf ist wieder raus. Falls Stufe 2 kommt: schlanke
  Navi-Anzeige ohne Karte (Pfeil und Meter zur Abzweigung, Rest-km und -Hm, Ankunft, Warnungen, Pause/Ansagen), das
  Handy rechnet (`NaviRechnen`), die Uhr zeigt über die Data Layer an; Wear-Emulator in GitHub Actions; vorher
  `grill-me`. Haken: ohne Play Store kommt die Uhr-APK nicht mit, jedes Update per WLAN-ADB. Eine Karte auf der Uhr
  wäre viel größer (Kartencode aus GlanceMap wäre dafür übernehmbar, MIT).
- **Android-Namen gegen compileSdk 36 prüfen** (24.11.): `Notification.EXTRA_REQUEST_PROMOTED_ONGOING` kam erst mit
  API 37, der Bau war rot. Vor dem Einsatz eines neuen Android-Namens „Added in API level“ nachsehen; jüngere Extras als
  Text (`"android.requestPromotedOngoing"`) mit `SDK_INT`-Abfrage. Reines Java (z. B. `NaviRechnen`) lässt sich in der
  Cloud mit `javac` übersetzen, alles mit Android-Klassen nur in GitHub Actions.

- **Beenden speichert die Aufzeichnung** (18.11., Thomas' Wahl nach der verlorenen Radfahrt): sofort als gegangene Tour,
  „Verwerfen“ (zweimal tippen) nimmt sie heraus; ebenso nach „Beenden“ in der Mitteilung und für eine liegengebliebene
  Aufzeichnung beim Öffnen. Verworfen: Nachfrage beim Beenden, getrennte Knöpfe wie bisher.
- **Aktivität getrennt von der Art in Planen** (18.11.): eigene Wahl unter Unterwegs, folgt der Art aus Planen, bis man
  wählt; MTB speichert als Profil `rad`, Spaziergang als `stadt`, dazu Feld `aktivitaet`. Beim Folgen einer Route geht für
  die Restzeit die Art der Route an den Dienst; MTB bleibt als Aktivität (Thomas, 18.11.). Verworfen: MTB als eigenes
  Routing-Profil (nicht in den Offline-Profilen).
- **Pause von Hand als Lücke in der Spur** (18.11.): fünfter Wert 1 wie bei mehrteiligen GPX-Dateien, der Weg in der Pause
  zählt nicht. Verworfen: Weg über die Pause mitzählen (wer zur Hütte geht, hätte sonst Weg ohne Zeit).
- **GPS-Sprünge zurückhalten, Lücken überbrücken** (18.11., aus dem Laufpilot): Grenze 15 m/s (Rad 25), bestätigt der
  nächste Punkt den Sprung, zählt er (Bahn, Seilbahn). Verworfen: Lücken nicht verbinden wie der Laufpilot (im Wald wäre
  die Strecke zu kurz). Kopfhörer getrennt: Ansagen stumm bis „Ansagen an“, Vibration bleibt.
- **Schatten aus OSM-Waldflächen über Overpass** (17.11., Thomas: „Mache 6 und 7“): kleine Rahmen entlang der Route,
  `out geom`, Punkt-in-Fläche ohne Zusammensetzen der Ringe; nur auf Knopfdruck, nur mit Netz. Verworfen: Wald ins
  Kartenpaket (große Datei), Vektorkacheln der Offline-Karte auswerten (nur in der App, viel Code), Sonnenstand und
  Hangschatten (zu ungenau für den Nutzen).
- **Jahreskarte aus den gespeicherten Aufzeichnungen** (17.11.): keine neuen Daten, Farbe je Monat, Gipfel aus dem Gipfelbuch.
- **Umkehrzeit am höchsten Punkt, Warnungen im Dienst** (17.11., Thomas: „Mache 1, 2 und 3“): Umkehrpunkt ist der
  höchste Punkt der Route, Grenze wie im Zeitplan 30 min vor Sonnenuntergang am Ziel; nur am Berg (in der Stadt aus).
  Jede Warnung einmal je Navigation, im Dienst der App (gesperrter Bildschirm), im Browser über Meldung, Vibration und
  Vorlesen. Verworfen: Umkehrzeit aus dem gemessenen Tempo (zu wackelig in den ersten Kilometern; die Warnung „Ankunft nach
  Dunkelheit“ rechnet ohnehin ab dem Standort).
- **Ausstiege aus den Orten entlang der Route** (17.11.): dieselbe Abfrage wie „Orte entlang der Route“ (Kartenpaket,
  sonst Overpass), Bus/Bahn, Bergbahn, Parkplatz und Hütte bis 400 m, nicht in den ersten und letzten 500 m, je Art einer
  pro Kilometer. Beim Start der Navigation von selbst geladen (eine Abfrage, ohne Netz aus dem Paket). Verworfen:
  Fahrpläne (kein stabiles offenes Format, siehe Anreise), Talwege als Ausstieg (nicht sicher erkennbar).
- **Akku über den gemessenen Verbrauch** (17.11.): Dienst liest `BatteryManager` höchstens jede Minute (keine Erlaubnis
  nötig), Schätzung über die letzte Stunde; Laden setzt sie zurück. Verworfen: feste Verbrauchswerte je Gerät (unbekannt).
- **Punkt erst nach langem Drücken, nur mit dem Finger** (16.11., Thomas: „geht zu schnell“): 550 ms ruhig (12 px), der
  Punkt kommt beim Halten, nicht beim Loslassen; Maus klickt wie bisher, Info, Fadenkreuz und Trails bleiben beim kurzen Tipp.
  Verworfen: das `contextmenu` des Browsers (Dauer je Gerät verschieden), Loslassen nach der Zeit (man weiß nicht, wann genug ist).
- **Startzeit je Tag an der Übernachtung** (16.11.): `w.start` am Wegpunkt; gespeichert weiter als `zeit.tage`, beim Laden
  zurück auf die Übernachtungen. Verworfen: die Liste bei jedem Einfügen und Streichen mitschieben (viele Stellen).
- **Notiz als siebter Wert des Wegpunkts** (16.11.): davor `Info|0` und `Übernachtung 1|0` als Platzhalter; vorgelesen über
  den vorhandenen Stopp-Text des Dienstes, ohne Java-Änderung.
- **Laufprofil als Werte statt eigener Datei** (15.11., Thomas' Wahl „Trail“): `laufen-trail` = `hiking-mountain` mit
  `SAC_scale_limit=2`, `hiking_routes_preference=0`, `path_preference=2`; online als `profile:Name=Wert`, ohne Netz über
  die keyValues, beim Umplanen genauso (Tabelle in `Profile.java` und `PROFIL_WERTE`, müssen gleich bleiben). Verworfen:
  Profil bei brouter.de hochladen (`custom_…`, der Server räumt es weg), eigene .brf-Datei (doppelte Pflege), zwei
  Profile Trail/Straße (Thomas: Trail).
- **Live-Spur der App per Nachfrage** (15.11.): die Oberfläche holt höchstens alle 5 s nur die neuen Punkte
  (`aufzeichnungHolen({ ab })` mit `anzahl`). Verworfen: die ganze Spur in jedem Positions-Ereignis (wächst mit der Tour).
- **Gleiche Kartendateien per hartem Verweis teilen** (15.11.): ein Paket übernimmt eine Datei mit gleichem Namen und
  gleicher Prüfsumme aus einem anderen installierten Paket (derselbe Weg wie beim Update). Verworfen: gemeinsamer Ordner
  für Routendaten (größerer Umbau von Laden, Löschen und Kartenserver).
- **Eigenes Tempo als Wahl, nicht von selbst** (15.11., Thomas' Wahl): Faktor Formelzeit durch Bewegungszeit über die
  neuesten zehn passenden Aufzeichnungen, ab drei als „Eigenes“ in der Tempo-Wahl; gewählt wird es von Thomas.
- **Reiseziele von selbst besucht** (15.11.): bis 300 m an Aufzeichnung oder Tagebuch-Ort, mit Rückgängig; nachträglich
  über „🔍 Gegangene Touren durchsuchen“ (erster Besuch zählt). Plan gegen gegangen: Verknüpfung beim Speichern, sonst
  Vorschlag bis 1 km vom Start, auf der Planung heißt bis 50 m daneben.
- **MIT-Lizenz** (11.11., Thomas' Wahl): `LICENSE` mit Inhaber `thomas-aurh` (kein voller Name, das Repo ist öffentlich).
  Gilt für eigenen Code, Gestaltung, Logo und Symbole; OSM-Daten (ODbL) und Bibliotheken behalten ihre Lizenzen.
  Verworfen: GPL-3.0 (strenger, für ein Privatprojekt unnötig), keine Lizenz (nur Ansehen erlaubt, rechtlich unklar).
- **Ort-Link für Zenithora** (07.11., Thomas: Verknüpfung mit dem Urlaubsplaner Zenithora im Repo other-projects):
  `#ort-<lat>_<lon>~<Name>` zeigt den Ort wie einen Suchtreffer (Markierung, Name, „Als Start/Ziel“); Entwurf und Tour
  bleiben unberührt, die Adresse verliert das `#ort` danach. Verworfen: den Tour-Link mit einem Punkt mitbenutzen (setzt
  den Start, schiebt aber die Karte nicht hin und ersetzt die Planung).

- **Kartenebenen mit vielen Linien als Kacheln** (06.11.): MTB-Trails wie die Hangneigung als `L.GridLayer`, je Kachel
  einmal gemalt; Antippen sucht den Trail selbst. Verworfen: eine Leaflet-Linie je Trail (Leinwand bei jedem Verschieben
  neu gemalt, 3,5 s blockiert bei 3000 Trails) und eine Linie je Stufe (brachte nichts: gemessen, bevor gebaut wurde).
- **Tourvorschläge im Kartenpaket ohne Fernwege** (06.11.): Routen mit Verlauf in der Orte-Datei, Fernwege
  (`iwn/nwn/icn/ncn`) und Routen über 80 km weg, sonst würde die Datei groß; online bleibt Waymarked Trails.
- **Punkt-Alarm über die Stopps des Dienstes** (06.11.): Zusatzpunkte gehen als Stopps ohne Besichtigungszeit an den
  Navigationsdienst, der Abstand als `alarm`; kein zweiter Mechanismus im Dienst. Nicht gebaut aus Locus Map: Live-Tracking
  (bräuchte einen Server), Cockpit, Geocaching.
- **Ordner als Feld der Tour** (06.11., Thomas' Wahl „Touren in Ordner“): je Tour höchstens ein Ordner (`ordner`), leere
  Ordner in `gug.ordner`; gilt für geplante und gegangene. Verworfen: Ordner auch für Fotos und Tagebuch (anders
  gespeichert, viel Umbau), echte Dateiordner auf dem Handy (Android erlaubt das nur eingeschränkt).
- **MTB-Trails aus Paket und Overpass** (06.11., Thomas' Wahl): wie die Hüttensuche erst das Kartenpaket, außerhalb
  Overpass nur für den sichtbaren Ausschnitt (eine leichte Abfrage, nicht der Umkreis von 10 km). Die Trails liegen in der
  Orte-Datei statt in einer eigenen Datei (kein neuer Download-Weg, alte Apps übergehen den Schlüssel).
- **Keine Trailforks-Daten** (06.11.): Nutzung laut deren Data Use Policy nur über die API mit freigeschaltetem
  Schlüssel, für Privatprojekte meist nicht vergeben, und ein Schlüssel läge offen in Repo und APK. Stattdessen MTB-Routen
  aus OpenStreetMap; einzelne Trails von Trailforks gehen als GPX über „GPX laden“.
- **Gerätetest im Emulator** (05.11.): Debug-APK in Android 14 (x86_64) in GitHub Actions, Oberfläche direkt über das
  DevTools-Protokoll der WebView. Verworfen: Playwright `connectOverCDP` (die WebView kennt keine Browser-Kontexte, Lauf
  vom 05.11. scheiterte daran). Der Job hält die APK nicht auf (`apk` braucht ihn nicht), muss aber vor dem Merge grün sein.
- **Overpass mit frühem zweitem Server** (05.11., nur Hüttensuche): nach 6 s parallel overpass.private.coffee, die erste
  Antwort zählt. Grund: Zeitüberschreitung am Pixel; vorher 30 s Warten je Server. Andere Abfragen bleiben nacheinander
  (keine doppelte Last ohne Not).

- **Planen-Reihenfolge** (05.11., Thomas): 1. Berg und Natur | Stadt, 2. Art und Tempo (Mehrtagestour ist eine Art, kein
  eigener Schalter), 3. Einstiege, 4. Name der Tour, darunter ▶ Los · 💾 · ↶ · ✕ · ⏺ · ⋯. Erklärtexte stehen gesammelt
  unter Menü › Info, nicht oben auf den Seiten (Thomas: „bündle solche Sachen“).
- **Hangneigung selbst gerechnet** (05.11.): aus den Mapzen Terrain Tiles (offen, CORS, auch im Kartenpaket) statt einer
  fremden Kartenebene (swisstopo deckt nur die Schweiz). Lawinengefahr bewusst nicht in der App, nur der Link zu den
  Lageberichten (avalanches.org): eine veraltete oder falsch gelesene Gefahrenstufe wäre gefährlicher als keine.
- **Rückkehr-Erinnerung ohne genauen Wecker** (05.11.): AlarmManager.setAndAllowWhileIdle, keine Erlaubnis
  SCHEDULE_EXACT_ALARM (Sondererlaubnis in den Einstellungen); Android darf um einige Minuten verschieben, das reicht.
- **Browser-Aufzeichnung im localStorage** (05.11.): alle 15 s und beim Verlassen; eine Lücke zählt als Pause, nach 12 h
  ohne Sicherung nur noch speichern (sonst liefe eine vergessene Aufzeichnung am nächsten Tag weiter).

- **Tourvorschläge aus offenen Daten** (04.11.): markierte Wanderwege aus OpenStreetMap statt kuratierter Touren, weil es
  keine offene Datenbank mit Tourvorschlägen gibt. Verworfen: Outdooractive/alpenvereinaktiv (Lizenz, Schlüssel läge offen
  in der App, jede Ansicht zu zählen), komoot (keine offene Schnittstelle, nur GPX-Export), Freizeitwege Bayern (nur
  wenige Fernwege als GPX).
- **Übersicht in Stufen** (04.11., Thomas' Wahl): erst Planen, Karte und Einstiege umbauen (wenig Umbruch), danach
  vielleicht Leiste Entdecken · Planen · Touren · Ich und eine eigene Seite je Tour mit „▶ Los“ statt der Seite
  Unterwegs, wenn die erste Stufe auf dem Pixel gefällt. Berg/Stadt bleibt vorerst getrennt von „Art“ (02.11.).
- **Dopplungen** (02.11.): Menü ☰ zeigt nur, was die Leiste unten nicht hat; Berg/Stadt und „Art“ bleiben getrennt
  (Thomas: „gar nicht so schlecht“), ebenso die drei Runden-Funktionen. Läden nicht ins Kartenpaket, dafür der Link zu
  Google Maps (Thomas schaut Öffnungszeiten lieber dort).
- **Kartenpakete über die App-Brücke lesen** (03.11.): `Karten.lesen` liefert Stücke als Base64 (höchstens 8 MB je
  Stück), weil das WebView Bereiche aus `shouldInterceptRequest` ab der Dateimitte nicht auslieferte, weder mit
  Range-Kopfzeile noch über `?von=&bis=` (#32, verworfen). fetch bleibt für den Browser und als Vergleich in der Prüfung;
  der Kartenserver bleibt für Orte-Datei und alte APKs. Falle beim Messen: protomaps-leaflet malt bei Lesefehlern den
  grauen Hintergrund und meldet die Kachel als geladen (Fehler nur in `console.error`), „geladen“ heißt also nicht
  „gezeichnet“; Prüfung und Klicktest zählen darum Kacheln mit nur Hintergrund. Overpass mit einem zweiten öffentlichen Server
  (overpass.private.coffee, laut OSM-Wiki weltweit) statt Warten.
- **Öffnungszeiten der Stopps gegen den Zeitplan** (03.11.): Quelle bleibt OpenStreetMap (`opening_hours`, mit dem
  Stopp gespeichert), kein zweiter Dienst (Stichprobe gegen Google Maps: [docs/oeffnungszeiten-abgleich.md](docs/oeffnungszeiten-abgleich.md)). Abdeckung im Oberbayern-Paket gemessen: Hütten 21 %, Museen 58 %, Gasthäuser
  58 %, Cafés 66 % mit Zeiten; Burgen, Kirchen und Bergbahnen kaum (unter 6 %). Der Leser versteht jetzt auch Saison
  ohne Uhrzeit („Jun-Aug“), offenes Ende („11:30+“), Monate mit Doppelpunkt und Tage mit Datum („May 1-Sep 15“);
  lesbar damit Hütten 90 %, Museen 78 %, Gasthäuser 97 %. Feiertage bleiben außen vor (steht im Text dazu).
  Abgleich mit Google (03.11., `docs/oeffnungszeiten-abgleich.md`): 11 von 19 gleich, keine Quelle durchweg richtig;
  darum zeigt die App Quelle, Prüfdatum (`check_date`) und Links zu Webseite und Google Maps statt eines zweiten Dienstes.
- **Orte-Infos** (02.11.): Öffnungszeiten mit eigenem kleinem Leser (Wochentage, Monate, Zeiten, `;` und `,`), alles
  andere bleibt Rohtext; verworfen die Bibliothek opening_hours.js (groß, für eine HTML-Datei zu schwer). Anreise über die
  dokumentierte URL-Schnittstelle von Google Maps (öffnet am Telefon die App, rechnet Bus und Bahn); verworfen Links zu
  DB oder Bayern-Fahrplan (kein dokumentiertes, stabiles Format). Wikipedia nur, wenn ein Ort-Fenster aufgeht.
- **Name Gipfel & Gasse und eigenes Logo** (01.11.): Thomas' Wahl, weil die App seit dem Stadtmodus Berg und Stadt
  kann. Logo als rundes Abzeichen (Gipfel, Giebel, Zwiebelturm, Route), dazu ein vereinfachtes Symbol für kleine
  Größen. Frühere Namen Wegwerk und Murmel; deren gespeicherte Touren übernimmt die App einmalig. Verworfen: Stadt Land
  Pfad, Kundschafter, Spürnase, Kartograf, Fährte u. a.; Bergzeit und Bergfex sind bereits Marken.
- **Dunkelmodus über Farbvariablen** (02.11.): folgt dem System, im Menü fest auf hell oder dunkel stellbar; Kartenbild
  nachts per Filter abgedunkelt statt eigener dunkler Kartenstile (offline-tauglich, keine weiteren Pakete).
- **Umplanen zum nächsten Ziel, im Navigationsdienst** (02.11., Thomas' Wahl): länger als 15 s abseits ⇒ ab dem
  Standort neu zum nächsten offenen Ziel, danach wie geplant; ohne Netz mit den Routendaten der Pakete, sonst
  brouter.de; höchstens ein Versuch je Minute. Im Dienst statt in der Oberfläche, damit es bei gesperrtem Bildschirm
  läuft. Verworfen: zurück auf die Route (führt zurück, auch wenn ein Parallelweg passt), erst fragen.
- **Laufen mit Leistungs-Kilometern** (02.11., Thomas' Wahl: Lauf-Profil mit Pace, Kilometer-Ansagen): Zeit =
  (km + Hm/100) × Lauftempo, wie die Leistungs-km im Trailrunning (ITRA). Auto-Pause und Rundkurs kamen mit #22.
- **Reisetagebuch** (02.11., Thomas' Wahl aus Vorbild Polarsteps/Day One): Reisen mit Zeitraum, Einträge mit Text und
  Fotos, Ort, Uhrzeit und Wetter automatisch; Fotos auf 1600 px verkleinert in IndexedDB, in der Sicherung als
  Daten-Adresse. Einträge auf der Karte und Heft kamen mit #21.
- **Signierschlüssel auf GitHub erzeugt, verschlüsselt im Entwurfs-Release** (02.11.): nur ein Geheimnis nötig
  (`KEYSTORE_PASSWORT`), der Schlüssel verlässt GitHub nie unverschlüsselt. Verworfen: den Ersatzschlüssel verschlüsselt
  aus dem Cache holen (ginge ohne Neuinstallation, die Schutzautomatik der Sitzung hat das Herausgeben gestoppt) und
  einen Schlüssel in der Sitzung erzeugen (er ginge durch den Chat).
- **Leiste Karte · Entdecken · Planen · Unterwegs · Ich** (04.11., Thomas' Wahl): Touren gehören zu „Ich“ (Thomas nach dem
  Test von Bau 172: „Der Touren-Punkt gehört zu Ich“), Unterwegs zurück in die Leiste; dazu „▶ Los“ auf der Tourseite und der
  Balken bei laufender Navigation. Karte bleibt, weil die App am Telefon mit der reinen Karte startet. Berg/Stadt bleibt
  getrennt von „Art“. Löst die Leiste vom 02.11. ab.
- **Navigation: Menü links oben plus Leiste unten** (02.11., Thomas' Wahl nach Vorbild gängiger Tourenplaner): jede
  Funktion eine eigene Seite, die vier häufigsten mit einem Tipp erreichbar; geplante und gegangene Touren getrennt.
  Verworfen: nur Menü (ein Tipp mehr für Planen und Unterwegs), Reiter im Blatt (wirkte überladen).
- **Orte und Suche ohne Netz aus einer Datei je Paket** (01.11.): `orte.json.gz` mit derselben Auswahl wie die
  Overpass-Abfragen der App und einer Suchliste (Orte, Gipfel, Seen, Straßen, benannte Orte), gebaut aus den
  OSM-Auszügen Bayern und Österreich von Geofabrik (zusammen decken sie die Region). Mit Paket gehen Orte und Stadt
  immer offline (schnell, schont Overpass), die Suche mischt Paket und Photon. Verworfen: Orte aus den Vektorkacheln
  (zu wenige Merkmale), Overpass im Bau (zu große Abfrage für einen freien Dienst), SQLite-Suche nativ (mehr Code, für
  eine Region unnötig).
- **Offline-Routing mit BRouter in der App** (01.11.): dieselbe Engine und dieselben Profile wie online, deshalb gleiche
  Routen und gleiche Antwort (GeoJSON samt Abbiegehinweisen), die Oberfläche bleibt unverändert. Quellen in fester Fassung
  beim Bau geholt (nicht im Repo), Routendaten als fertige 5°-Kacheln von brouter.de im Paket. Verworfen: GraphHopper
  (andere Profile und Daten), eigene zugeschnittene Routendaten (später möglich, spart Platz, aber aufwendiger Bau).
- **Offline-Karten als PMTiles mit eigenem Datei-Server** (01.11.): je Region eine Vektorkarte (Protomaps-Weltdatensatz,
  zugeschnitten) und ein Höhen-Paket (Terrarium-Kacheln bis Zoom 12), gezeichnet in Leaflet (protomaps-leaflet,
  Höhenlinien und Relief selbst gerechnet), damit die Oberfläche bleibt. Ein eigener Java-Server liefert Byte-Bereiche,
  weil Capacitors lokaler Server Bereiche falsch ausliefert und bei 2 GB endet. Download über den Download-Manager von
  Android (läuft im Hintergrund weiter), standardmäßig nur im WLAN, mit SHA-256-Prüfung. Verworfen: Rasterkacheln von
  OpenTopoMap herunterladen (verboten), MapLibre statt Leaflet (Oberfläche neu), Kacheln einzeln als Dateien (zu viele).
- **Android als Hybrid-App, APK selbst installieren, Kartenpakete aus öffentlichem Repo** (01.11., Thomas' Wahl):
  Nur eine native App darf bei gesperrtem Bildschirm GPS nutzen und offline Karten zeichnen. Hybrid (Capacitor) behält
  die Web-Oberfläche, nativ werden nur Hintergrund-GPS, Ansagen, Routing und Pakete. Gebaut in GitHub Actions, weil die
  Cloud-Umgebung Android-Werkzeuge und Kartenquellen sperrt. Verworfen: komplett nativ (Oberfläche doppelt),
  Play Store (Konto, Prüfung, Datenschutzerklärung), Pakete per Kabel (jedes Update Handarbeit).
- **Stadtmodus in derselben App** (01.11.): ein Umschalter statt zweier Apps; Planung, Profil, Touren und GPX sind
  gleich, nur Karte, Orte und Stopps unterscheiden sich. Sehenswürdigkeiten zeichnet die App selbst aus OSM-Daten
  (Overpass), weil es keine freie Sightseeing-Kartenquelle ohne Schlüssel gibt. „Bekannt“ heißt: mit Wikipedia- oder
  Wikidata-Eintrag. Verworfen: Carto-Kacheln (Nutzungsgrenzen), eigene Beliebtheitswerte (keine freie Quelle).
- **Drucken statt Karten-Export als Bild** (01.11.): der Druckdialog des Browsers kann PDF, Kacheln bleiben scharf.
- **Eigene App statt Nachbau von komoot** (01.11.): Funktionen wie bei Tourenplanern üblich, aber eigener Name, eigene
  Gestaltung, eigener Code.
- **Eine HTML-Datei ohne eigenen Server** (01.11.): wie das Tafelwerk; Leaflet eingebettet. Routen, Suche, Orte und
  Wetter kommen von freien Diensten (BRouter, Photon, Overpass, Open-Meteo), nur auf Handlung hin. Verworfen: eigener
  Routing-Server (zu viel Betrieb für eine Familie), GraphHopper und openrouteservice (brauchen API-Schlüssel, der im
  Browser offen läge).
- **BRouter als Routendienst** (01.11.): frei, ohne Schlüssel, Wanderprofil mit Bergwegen, liefert Höhen und die
  OSM-Merkmale je Abschnitt; daraus entstehen Wegtypen, Untergrund, SAC-Stufe und das Kinderwagen-Urteil ohne zweiten Dienst.
- **Gehzeit nach DIN 33466** (01.11.): dieselbe Formel wie die Wegweiser der Alpenvereine; Tempo „mit Kind“ als Faktor 0,7.
- **Kein Artifact auf claude.ai** (01.11.): dort sind fremde Bilder, Anfragen an andere Server und GPS gesperrt.

## Auslieferung

- **Android:** Merge auf `main` ⇒ GitHub Actions (`app.yml`) baut, signiert mit dem festen Schlüssel (Entwurfs-Release
  `signierschluessel` + Geheimnis `KEYSTORE_PASSWORT`, beide nie löschen) und ersetzt die APK im Release `neueste`:
  https://github.com/thomas-aurh/gipfel-und-gasse/releases/tag/neueste (Datei `Gipfel-und-Gasse.apk`, Titel nennt den
  Bau). Nach jedem Bau geprüft: Fingerabdruck `20:D3:8E:B0…59:48:B2`.
- **Fehlerbild Download-Seite:** GitHub antwortet zeitweise mit `HTTP 502` (04.11. zweimal). Seitdem wiederholt der
  Schritt „Download-Seite erneuern“ jeden Aufruf bis zu fünfmal (Pause 5 bis 20 s), Löschen darf scheitern. Bricht er
  trotzdem ab: erst `gh release view neueste --json assets,name` messen (APK und Baunummer), dann den Job einmal neu
  anstoßen; das Skript räumt einen halben Lauf selbst auf (`-neu`/`-alt`).
- **Kartenpakete:** Ablauf „Kartenpakete“ (`kartenpakete.yml`), monatlich am 3. und von Hand (Actions › Kartenpakete ›
  Run workflow); legt Karte, Höhen, Routendaten und die Orte-Datei (Orte, Suche, MTB-Trails, beschilderte Routen) samt
  `pakete.json` in den Release `kartenpakete`, die Größen stehen dort und in der App-Liste. Die App holt die Liste von
  dort. Ein Neubau ersetzt meist alle Dateien eines Pakets (neue Karte von Protomaps): auf dem Handy dann rund 800 MB
  neu laden, die App verlangt dafür das Paket plus 200 MB frei.
- **Web:** https://thomas-aurh.github.io/gipfel-und-gasse/ (GitHub Pages, Quelle „GitHub Actions“, am 03.11. auf
  Thomas' Wunsch eingerichtet). Ablauf `pages.yml`: nach jedem Merge auf `main`, der `web/` betrifft, bauen, prüfen
  (`web/pruefen.sh`) und `web/dist/Gipfel-und-Gasse.html` als `index.html` veröffentlichen, daneben `web/pwa/`
  (Manifest, Service Worker, Symbole; seit 04.12. installierbar). Daten (Touren, Tagebuch)
  liegen je Browser; zwischen PC und Handy über „Sicherung speichern/laden“.

## Erledigt

- **04.12. (PRs #145 bis #150, Bau 378)** GitHub Actions auf Node-24-Fassungen, Gradle mit `--warning-mode all` (#145);
  Füllstand des Speichers mit Mahnung ab 70 % und `storage.persist` (#146); Klicktest läuft lokal ohne Python, Offline-Karten
  dann übersprungen und gemeldet, in CI Pflicht (#147); Stopps ziehen scrollt am Rand mit (#148); Sicherung in der App erst
  gemerkt, wenn im Teilen-Menü ein Ziel gewählt ist, geänderte Touren über Prüfzahl (#149); Web-App installierbar, startet
  ohne Netz (#150). Einheitstests 460, Klicktest 551 (CI). Pages-Veröffentlichung mit den neuen Actions grün.
- **04.12. (PRs #139 bis #142, Bau 355, Kartenpakete neu)** Tourwetter mit Nullgradgrenze, Schneefall statt Regen über der
  Schneefallgrenze und UV-Index samt Rat (Grödel, Sonnencreme in der Packliste) (#139); Prüfrunde am Pixel als
  [`docs/pruefrunde.md`](docs/pruefrunde.md) (#140); Routing-Probe der Kartenpakete übersteht dieselbe Kachel aus zwei
  Regionen (#141; der Monatsbau war daran gescheitert, Neubau auf `main` am 04.12. grün, `pakete.json` 19:11 UTC); Erinnerung an die Sicherung unter Ich (14 Tage und Neues seit der letzten, „Später“ für 7 Tage) (#142).
  Einheitstests 450, Klicktest 538. Zenithora-Anhänge gebaut, aber nicht hochgeladen (siehe Entscheidungen).
- **02.12. (PRs #136 bis #138, nur Doku)** GlanceMap geprüft und als Uhr-Weg verworfen (Thomas will die eigene App);
  Plan für eine schlanke eigene Uhr-App unter Entscheidungen.
- **01.12. (PR #134, Bau 339)** Übergabe mit Zenithora: `#reise-…` und `#ziele-…` nach Rückfrage in Reiseziele und Reisetagebuch,
  derselbe Link zweimal legt nichts doppelt an; „✦ An Zenithora“ im Info-Fenster, im Fenster eines Reiseziels und in der
  Liste; Android nimmt `gipfelundgasse://anker/<anker>` an (Intent-Filter, `OrtLink.anker`). Nach der Reise meldet
  „↩ An Zenithora melden“ an einer Tagebuch-Reise aus Zenithora den Rückblick (`#rueckblick-…`, `rueckblickNutzlast`).
- **01.12. (PR #132, Bau 333)** Ort-Link von außen öffnet die App: Intent-Filter `gipfelundgasse://ort`, `OrtLink.java`
  prüft den Pfad, `MainActivity` setzt den Anker `#ort-…`, sobald die Oberfläche steht (auch beim Kaltstart).
  Thomas am 01.12. am Handy: der Sprung aus Zenithora funktioniert.
- **24.11. (PRs #130, #131, Bau 328)** Pixel Watch 5 geprüft: Die App läuft auf Wear OS nicht (keine WebView). Dafür
  „⌚ Hinweise an die Uhr“: kurze Mitteilungen bei Abzweigung, abseits, Stopp, Ziel und Warnungen, die Android an die
  Uhr weitergibt, mit Pfeil oder Symbol davor und „🔊 Ansagen an“ bei stummen Ansagen (#131); „Navigation läuft“ als
  Live-Anzeige. Einheitstests 399, Klicktest 505.

- **18.11. (PRs #125, #126, Bau 319)** Aus dem Laufpilot: GPS-Sprünge zählen nicht, Ansagen mit Audiofokus, Kopfhörer
  getrennt macht stumm, Streckenziel (#125). Unterwegs neu: Aktivität, Beenden speichert, Pause von Hand, Tempo jetzt,
  Höhe, Kilometer-Liste, Blöcke Aufzeichnen und Route folgen (#126). Einheitstests 399, Java 24, Klicktest grün.

- **17.11. (PR #124)** Schatten: Waldanteil der Route mit längstem offenem Stück und offenen Stücken auf der Karte;
  Jahreskarte unter Gegangen mit Summen, Rekorden und Gipfeln. Einheitstests 388, Klicktest 490.

- **17.11. (PR #122, Bau 310)** Umkehrzeit im Zeitplan und unterwegs (Warnung 15 min vorher, bei der Umkehrzeit und bei Ankunft
  nach Dunkelheit), Ausstiege entlang der Route (Bus/Bahn, Bergbahn, Parkplatz, Hütte) in Planen und Unterwegs,
  Akku-Schätzung gegen die Restzeit; der Navigationsdienst sagt alles bei gesperrtem Bildschirm an und rechnet
  Umkehrpunkt und Ausstiege nach dem Umplanen um. Einheitstests 373, Java `NaviRechnenTest` 17, Klicktest 485.

- **17.11. (PRs #120, #121)** Routing-Fehler als Meldung über der Karte, Luftlinie auch nach Steigung gestrichelt (#120);
  Längen aus einer Welt-Kopie (−348°) zurück in −180 … 180: Karte, gespeicherter Ausschnitt, neue und gezogene Punkte,
  Entwurf und geöffnete Touren (#121). Einheitstests 351, Klicktest 478.

- **16.11. (PRs #117 bis #119)** Startzeit je Tag wandert mit der Übernachtung (#117); am Telefon setzt erst langes Drücken
  einen Punkt (#118); Notizen an Punkten der Tour, dazu behoben: eine geöffnete Mehrtagestour zeigte keine Punkte in den
  Tageskarten (#119). Einheitstests 350, Klicktest 475.

- **15.11. (PRs #108 bis #115, Bau 292, Kartenpakete neu)** Aufzeichnungen auf der Karte: Spur live in der App,
  gespeicherte als Linie (#108); eigenes Laufprofil „Trail“, Routing-Probe auf echten Daten 22,1 statt 21,6 km (#109);
  Punkt-Alarm bleibt nach dem Umplanen (#110); Reiseziele von selbst besucht (#111) und nachträglich (#114);
  Routendaten-Kachel nur einmal auf dem Handy (#112); eigenes Tempo aus Aufzeichnungen (#113); Plan gegen gegangen auf
  der Tourseite (#115). Einheitstests 348, Klicktest 465.

- **07.11. (Ort-Link, PR #105, Bau 267)** `#ort-<lat>_<lon>~<Name>` öffnet die Karte an einem Ort mit Markierung (`ortLinkLesen`,
  `ortLinkSchreiben` in 00-rechnen.js, Start und `hashchange` in 80-start.js), Einheits- und Klicktest; Zenithora
  verlinkt bei jeder Idee hierher.

- **06.11. (PRs #96 bis #103, Bau 249 bis 263, Kartenpakete neu)** MTB-Routen von Waymarked Trails als Liste und Ebene
  (#96); MTB-Trails nach Schwierigkeit aus dem Kartenpaket oder Overpass (#97), als Kacheln flüssig (#98); Ordner für
  Touren (#99) mit Farben, Farblabel und Linie in der Ordnerfarbe (#101), Einsortieren über 📁 in der Liste und beim
  Speichern (#103); Tourvorschläge aus dem Kartenpaket, Verlauf online als GPX (#100); Route nach Steigung färben und
  Punkt-Alarm (#102). Keine Trailforks-Daten (nur über API mit Schlüssel). Einheitstests 336, Klicktest 447.

- **05.11. (abends, PRs #90 bis #94, Bau 243)** Hangneigung flüssig (Neigung je Höhenkachel einmal, Farbtabelle, eine
  Kachel je Bild; #91). Drucken und Heft im Handy-Browser erst nach der Vorschau zurück (nachDruck); BRouter wirklich
  höchstens drei gleichzeitig (R.warteschlange, Gegenprobe: die alte ließ vier zu); Gerätetest im Emulator (Job `emulator`,
  10 Schritte; #92). Hüttensuche: Kartenpaket zuerst, zweiter Overpass-Server nach 6 s, „🔍 Nochmal suchen“ (#93).
  Markdown-Dateien untereinander verlinkt (#94). Einheitstests 312, Klicktest 422.

- **05.11. (PRs bis #88, Bau 231)** Schritt 3a (Leiste am PC, 44 px, 320 px, Kartennachweis einzeilig, Begriffe);
  Unterwegs ohne Route mit Knöpfen, Erklärtexte unter Menü › Info; Planen neu geordnet (Berg/Stadt, Art/Tempo mit neuer
  Art „Mehrtagestour“, Einstiege, Aktionsleiste; Name über ▶ Los; von Thomas am Pixel geprüft bis Bau 221); Mehrtagestour
  mit Tagesvorschlag ★, Hütten bis 2 km, Tag-Chips und Etappen im Heft; „📣 Bescheid geben“ mit Android-Mitteilung zur
  Rückkehr, „Passt die Tour zu mir?“, Hütten-Infos; alpines Notsignal und SOS-EU-ALP; Stopps am Griff ≡ ziehen,
  „↶ Rückgängig“ in Meldungen, Blatt am PC 440 px; Browser-Aufzeichnung übersteht Neuladen, keine doppelten Foto-Kacheln;
  Hangneigung als Kartenebene; Fotos vom Gipfel im Gipfelbuch. Einheitstests 311, Klicktest 418.

- **04.11. (Abend, Tage gebündelt)** Thomas am Pixel (Bau 205): „Hier sollten die Infos zu den Tagen gebündelt sein.“ Jetzt
  je Tag eine Karte mit Datum, Strecke, Höhenmetern, Gehzeit, Start und den Punkten dieses Tages (Übernachtung als letzter
  Punkt); „länger als das Tageslicht“ statt eines spätesten Starts mitten in der Nacht (auch bei einer Tagestour, mit
  Hinweis auf „Mehrere Tage“); Reiterleiste klebt nicht mehr über der Aktionsleiste. Klicktest 369.

- **04.11. (Abend, Mehrtagestour intuitiv)** Schritt 2 des Umbaus: Schalter „1 Tag | Mehrere Tage“ im Reiter Route,
  Teilung in 2 bis 5 gleich lange Tage nach Gehzeit (R.tagesAufteilung: vorhandener Punkt bis 15 % daneben, sonst neuer
  Punkt auf der Route), Punktliste nach Tagen mit 🛏 je Punkt, Route und Etappen je Tag in eigener Farbe, unterwegs
  große Knöpfe je Tag statt Auswahlfeld. Thomas: „das mit dem Punkt antippen hat funktioniert“, aber zu versteckt.
  Einheitstests 293, Klicktest 369.
- **04.11. (Abend, Planen in Reitern)** Schritt 1 des Umbaus für mehr Übersicht (Thomas: „alles intuitiver“): Planen in drei
  Reitern Route · Überblick · Vorbereiten statt einer langen Liste; „▶ Los“ in der Aktionsleiste; am Telefon Rückgängig,
  Neu und Mehr als Zeichen, damit die Leiste in eine Zeile passt; Warnpunkt am Reiter Vorbereiten. Klicktest 362.
- **04.11. (Abend, Packliste und Mehrtagestour)** „🎒 Packliste“ im Planen und auf der Tourseite (R.packliste,
  R.packWetter): je Tourart, Gehzeit, Höhenmetern, Höhe, Tagen und geladenem Tourwetter, mit Kind; Abhaken je Tour,
  eigene Dinge für alle. Mehrtagestour: eigene Startzeit ab Tag 2 (gespeichert in `zeit.tage`), gilt für Etappen, Stopps,
  Tourwetter und Druck; Unterwegs „Folgen“ je Tag (R.etappeAusschnitt, Browser und Dienst der App), Druck mit Etappen je
  Tag. Thomas' Wunsch. Einheitstests 289, Klicktest 359.
- **04.11. (Abend, Sicherung als ZIP, Fotos auf der Tourkarte)** Sicherung als ZIP (eigener ZIP-Schreiber und -Leser,
  ungepackt, CRC-32): `sicherung.json` (version 2, `fotoDateien`) und je Foto `fotos/<id>.jpg`; die App schreibt in
  Stücken zu 3 MB (`NaviPlugin.dateiStueck`) und teilt die fertige Datei (`teilen` mit `entwurf`); ältere JSON-Sicherungen
  laden weiter; ZIP an den ersten Bytes erkannt. Fotos: Ort und Aufnahmezeit aus dem EXIF des Originals (`R.exifLesen`),
  je Foto im Eintrag (`fotoInfo`, mit in der Sicherung); Tourkarte zeigt die Fotos als Bilder an ihrer Stelle
  (`R.fotoOrt`: Foto-GPS, sonst Zeit auf der Spur, sonst Ort des Eintrags), Antippen öffnet das Bild. Thomas' Wunsch.
  Einheitstests 281, Klicktest 350.
- **04.11. (Abend, Fotos)** Ich › Fotos: alle Bilder des Tagebuchs als Raster, großes Bild mit Blättern (Wischen, ‹ ›,
  Pfeiltasten), Reise und Zeitpunkt; Querverweise „Zur Reise“ (Eintrag hervorgehoben) und zur gegangenen Tour desselben
  Tages (zeitlich nächste); Tourseite zeigt die Fotos des Tages (Thomas' Wunsch, Vorbild Fotos im Profil gängiger
  Tourenplaner). Dazu „📤 Teilen“ im großen Bild: App über das Teilen-Menü von Android (Bilddatei, Begleittext Reise ·
  Tour · Datum), Browser über die Teilen-Funktion des Browsers, sonst Herunterladen. Klicktest 347, Einheitstests 266.
- **04.11. (Abend, Wanderwege 2)** Befund auf dem Pixel (Bau 193): Ladeanzeige funktioniert, Overpass antwortete „502 …
  at capacity“. Wanderwege kommen jetzt zuerst von Waymarked Trails (`list/by_area`, Ausschnitt in EPSG:3857, eigene
  Datenbank aus OSM, CORS offen), Overpass nur noch als Ersatz und für den Verlauf einer Route. Fehler von Diensten kurz
  und verständlich („Dienst gerade überlastet …“) statt der Fehlerseite. Klicktest 341, Einheitstests 265.
- **04.11. (Abend, Ladeanzeige)** Befund von Thomas auf dem Pixel (Bau 190): „Wanderwege suchen“ bei 5 km am Walchensee
  endete mit Zeitüberschreitung, ohne dass man sah, dass etwas lädt. Abfrage jetzt über die Wege im Umkreis und deren
  Routen (`way(around) → rel(bw)`, ohne Mittelpunkt) statt Routen direkt im Umkreis; bei Zeitüberschreitung der Hinweis
  auf einen kleineren Umkreis. Ladeanzeige für alle Dienste (ab 0,4 s): Logo mit Wanderer auf dem Weg zum Gipfel
  (SVG-Animation, ruhig bei „weniger Bewegung“), nicht im Druck-Logo. Klicktest 338, Einheitstests 261.
  Logo mit himmelblauem Himmel (Thomas' Wunsch), App-Symbole und Startbilder neu erzeugt (`werkzeuge/symbole.js`, ohne
  den Wanderer, der zwischen `<!--wanderer-->`-Markierungen im Logo steht).
- **04.11. (Abend, Wanderwege)** „🥾 Wanderwege in der Nähe“ in *Entdecken*: markierte Routen aus OSM (`route=hiking|foot`)
  über Overpass, Verlauf aus den Wegstücken der Relation (Alternativen weg, Lücken als Abschnitte), „＋ Tour“ speichert
  unter „Geplant“. Quellen geprüft: OSM offen (ODbL); Freizeitwege Bayern CC BY 4.0, aber nur wenige Fernwege als GPX;
  Outdooractive nur mit gekaufter Lizenz und Zähl-Pflicht, verworfen. Einheitstests 260, Klicktest 334.
- **04.11. (Abend, später)** GPX-Import übernimmt Wegpunkte (Symbol und Name → Hütte, Gipfel, Parkplatz, Punkt; „Blick …“
  bleibt Punkt), Art aus `<type>`, Herkunft aus `creator` und Dauer aus den Zeitstempeln; Tourseite und Karte zeigen sie,
  die Sicherung nimmt sie mit. Anlass: Datei aus komoot (8 Highlights, Art „hike“, Zeitstempel) ging bis auf die Spur
  verloren. Einheitstests 256, Klicktest 331.
- **04.11. (Abend)** GPX laden über Menü › Werkzeuge und unter Touren, mehrere Dateien auf einmal, jede gleich unter
  „Geplant“ gespeichert (Thomas' Wunsch; vorher nur geöffnet, Speichern von Hand). Tourseite mit Anreise zum Start
  (Google Maps, Bus und Bahn oder Auto) und Parkplätzen bis 1 km um den Start (OpenStreetMap, ohne private; Abstand,
  Gebühr, Plätze, Parkhaus, Wanderparkplatz; „🚗 hin“). Klicktest 327, Einheitstests 250.
- **04.11. (später Nachmittag)** Download-Seite: GitHub-Aufrufe bis zu fünfmal wiederholt (Bau 167 und 169 waren an 502
  gescheitert). Familien-Filter in den geplanten Touren (bis 5/8/12 km und 200/400/700 Hm) und „👨‍👩‍👧 Familien-Check“ im
  Planen (Grenze, Spielplatz oder Einkehr auf halber Strecke, nur das Mittelstück bei Overpass). Stadtrundgang nach
  Zeitbudget (1 bis 4 Stunden, nach dem Routen nachgemessen, zu langer Rundgang verliert den letzten Ort). Klicktest 321,
  Einheitstests 248.
- **04.11. (Nachmittag)** Durchsicht: Prüfung und Klicktest grün, alles Ausgelieferte auf `main`. Übersicht nach dem
  Vorbild gängiger Tourenplaner, jede Stufe von Thomas auf dem Pixel angesehen: Planen mit Kennzahlen und Höhenprofil
  zuerst, Art/Tempo und Name/Zeitplan als Klappzeilen, Einstiege ohne Route, Zoom-Knöpfe nur mit Maus (#57); Start am
  Telefon mit der reinen Karte (#59); Marke vom Höhenprofil blieb ohne Route stehen, behoben (#58); Stopps mit ▲▼,
  Tourlisten mit Suche, Sortierung und Art (#60); Leiste Karte · Entdecken · Planen · Unterwegs · Ich, „Ich“ mit Touren,
  Tagebuch, Reisezielen, Gipfelbuch, Tourseite mit „▶ Los“, Balken bei laufender Navigation (#60, #61, #62).
  Klicktest 315. Bau 167 und 169 brachen beim Erneuern der Download-Seite mit HTTP 502 von GitHub ab (APK gebaut,
  Code unschuldig); Neulauf des Jobs grün.
- **04.11.** Klicktest als Pflichtprüfung in GitHub Actions (Job `klicktest`, Chromium und Testkarten; die APK für die
  Download-Seite entsteht erst danach), bei Fehler mit Bildschirmfotos als Anhang. Wackler „Reiseziele, Datei laden“
  behoben: der Test wartete auf „2 Häkchen“ und fand die der eben abgebrochenen Einfügen-Liste, die unsichtbar stehen
  blieb; jetzt wartet er auf den Status genau dieses Imports, und Abbrechen leert die Vorschau (Gegenprobe rot,
  danach 6 von 6 grün). Die Vermutung vom 03.11. (GPS aus #53) war falsch (#55).
  Lauf „Kartenpakete“ von Hand: `pakete.json` trägt den neuen Namen „Oberbayern mit München, Innsbruck und Salzburg“
  (gemessen 04.11.); Rahmen der Pakete von Thomas am 04.11. auf dem Pixel bestätigt (Bau 161). Auf kleinen Zoomstufen
  reicht die Offline-Karte über den Rahmen hinaus (ganze Kacheln), außerhalb der Kacheln bleibt sie dunkel.

- **03.11. (abends)** `KartenServer` bedient `/_karten_/…` nur noch für die eigene App-Adresse (Schema und Host der
  Capacitor-Brücke, sonst 403; Java-Test `BereichTest.nurEigeneAdresse`). Im Browser geht GPS mit dem Ende von Folgen
  und Aufzeichnen wieder aus, wenn es nur dafür eingeschaltet war; mit 📍 eingeschaltet bleibt es an (Klicktest mit
  Gegenprobe) (#53).
- **03.11.** Offline-Karte: Kartendateien über die App-Brücke (`Karten.lesen`) statt über das WebView, Prüfung zählt
  Kacheln mit nur Hintergrund (#34). Von Thomas am 03.11. auf dem Pixel bestätigt (Bau 107): Karte zeichnet bei
  Penzberg und Innsbruck (liegt im Rechteck von „Oberbayern“, Südkante 47,25°); in Verona und Kempten (außerhalb der
  installierten Pakete) zeigt sie wie vorgesehen topografisch mit Hinweis. Rahmen der installierten Pakete auf der
  Offline-Karte (gestrichelt, Name oben links), Paket Oberbayern umbenannt in „Oberbayern mit München, Innsbruck und
  Salzburg“ (#36).

- **03.11.** Code-Durchsicht mit Prüfern: Web (#38, u. a. Seilbahn-Sprung zählte bis 1000 Hm, Import-Parser) und
  Android (#39, Neustart nach Prozess-Tod, sicheres Schreiben der Sitzung). Neu: Öffnungszeiten der Stopps gegen den
  Zeitplan mit erweitertem Leser (#40), Führung mit Wikipedia-Kurzinfo am Stopp (#41), Gipfelbuch (#42), Mehrtagestour
  mit Etappen (#43), Wetter für die Tour an Start, Gipfel und Ziel (#44). Abgleich der Öffnungszeiten OSM gegen Google
  an 30 Orten (#45, `docs/oeffnungszeiten-abgleich.md`), daraus Quelle, Prüfdatum und Links an den Zeiten (#46) und das
  Prüfdatum im Kartenpaket (#47, Pakete am Abend neu gebaut, #52). Web-Seite über GitHub Pages (#49); Info-Fenster mit
  „Diese Stelle in Google Maps“ als Ausweg, als Overpass ausfiel (#50). Jeder Feature-PR vor dem Merge von einem
  unabhängigen Prüfer gelesen, Befunde behoben.

- **02.11. (zweite Hälfte)** Blatt unten am Kopf ziehen und im Inhalt zuwischen; Menü ☰ ohne die Seiten der Leiste,
  eigenes Zeichen für Kartenart (#25). Ort-Fenster mit „geöffnet bis …“ aus `opening_hours`, Wikipedia-Kurzinfo samt
  Vorlesen, Anreise zum Start, „☔ Drinnen in der Nähe“ (#26). Info-Modus ⓘ: Antippen zeigt, was dort ist, statt einen
  Punkt zu setzen; Fenster nicht mehr hinter Blatt oder Suche (#27). Reiseziele mit Listen, ⭐-Ebene, eintippen,
  einfügen, Datei laden (Text, CSV, GPX, KML, GeoJSON), als GPX weitergeben (#28). Link „In Google Maps“ in allen
  Ort-Fenstern, von Thomas auf dem Pixel bestätigt (#30). Overpass mit zweitem Server bei 429 (#31). Offline-Karte:
  Prüfung auf dem Gerät (#29, #31), Lesen nur über `?von=&bis=` (#32); behoben ist die leere Karte damit erst, wenn
  Thomas' Prüfung es zeigt (siehe Offen).

- **02.11.** Ablauf „Kartenpakete“ bei Pull Requests, die nur die App betreffen: prüft die veröffentlichten Pakete statt
  neu zu bauen (Minuten statt einer halben Stunde) (#11).

- **01.11.** Eigenes öffentliches Repo (Code aus other-projects umgezogen) und Android-App in vier Stufen:
  Capacitor-Gerüst mit Bau und Download über GitHub Actions (#1); Vordergrunddienst mit GPS bei gesperrtem Bildschirm,
  Ansagen, Abseits-Warnung, Aufzeichnung, GPX teilen, Drucken (#1); Offline-Karten als Pakete je Region mit
  Paketverwaltung, eigenem Datei-Server, Höhenlinien und Relief (#2); Offline-Routing mit BRouter und
  Abbiegeansagen (#3). Kartenpakete für Oberbayern im Release `kartenpakete`. Copilot-Hinweise zu #1–#3 behoben.
  Danach: Capacitor-Kern eingebaut, ohne ihn liefen die Android-Funktionen auf dem Handy nicht (#5, Fehlerbild aus
  Verona); Stufe 5 Orte und Suche ohne Netz (#6); Touren als Punkte auf der Karte, Zwischenziele aus der Suche,
  Paket-Update nur für geänderte Dateien, Offline-Karte außerhalb des Pakets topografisch (#7); Durchsicht: Sicherung
  aller Touren als eine Datei, Aktionsleiste oben in Planen, Zurück-Taste, Kartenpakete aus der Kartenwahl, Region
  Allgäu und Bodensee, kleinere Fehler (#8); Zeitplan mit Startzeit, Pausen und Sonnenuntergang (ohne Netz gerechnet),
  Notfall in Unterwegs (Koordinaten, Standort senden, 112); Aktionsleiste am Telefon mit „Mehr“ statt seitlich
  wischbar (Funktionen waren unsichtbar), Blatt nach der ersten Route halb offen (#9); Navigation neu: Menü ☰ links oben
  mit allen Seiten, Leiste unten mit Karte, Planen, Unterwegs, Touren; Touren getrennt in Geplant und Gegangen (mit
  Statistik); Offline-Karten, Notfall, Sicherung als eigene Seiten (#10).
- **02.11.** Aufgeräumt und neu gestaltet: Hinweise gekürzt, Bedienung unter Info, Zwischenpunkt-Tipp verschwindet nach
  der ersten Nutzung; Dunkelmodus (automatisch, hell, dunkel im Menü, Karte nachts gedimmt); Karten mit Schatten,
  Listen als Kacheln, aktive Leiste hervorgehoben (#12).
  Kartenpakete: App-PRs prüfen die veröffentlichten Pakete statt neu zu bauen (#11). Fadenkreuz zum genauen Setzen
  von Punkten, Koordinaten und Abstand zum letzten Punkt (#13).
  Automatisches Umplanen beim Navigieren zum nächsten Ziel, neue Strecke blau auf der Karte (#14).
  Standortpunkt mit Pfeil in Blickrichtung (Kompass, beim Gehen GPS-Richtung); Download-Link bleibt beim Bau
  erreichbar (APK wird ersetzt statt die Seite neu anzulegen) (#15).
  Laufen: Art „Laufen“ mit Lauftempo (min/km, 100 Hm wie 1 km), Ø Tempo und Kilometer-Ansage beim Aufzeichnen (#17).
  Reisetagebuch als Menüpunkt: Reisen mit Zeitraum, Einträge mit Text und Fotos, Ort und Wetter von selbst, gegangene
  Touren der Reise; Fotos kommen mit in die Sicherung (#16).
  Laufen: Auto-Pause (Stehen über 10 s zählt nicht zur Bewegungszeit, Ansage „Pause“/„Weiter“) und Runde mit
  Wunschlänge ab dem Start (Dreieck, nach dem Routen nachbemessen) (#22).
  Kamera aus dem Tagebuch: Kamera-App im Manifest angemeldet (ohne sie wich Capacitor ab Android 11 still auf die
  Dateiauswahl aus, Befund von Thomas in Verona) (#18).
  Mit der Kamera aufgenommene Tagebuch-Fotos zusätzlich als Original in die Galerie (Bilder › Gipfel und Gasse,
  abschaltbar, ab Android 10) (#19).
  Gewitterwarnung unterwegs (alle 30 min beim Folgen oder Aufzeichnen, nächste drei Stunden, Ansage; in der App aus dem
  Dienst) und Statistik je Woche und Monat mit Säulen der letzten 12 Monate (#23).
  Fester Signierschlüssel aktiv (#20): angelegt in Lauf 79, Lauf 80 holte denselben aus dem Entwurfs-Release
  (Fingerabdruck `20:D3:8E:B0:…:59:48:B2` in beiden); Thomas hat einmal neu installiert (Bau 80). Wetter für Start,
  eigenen Standort, Kartenmitte oder einen gesuchten Ort, mit Ortsname und Höhe der Vorhersage (#24).
  Tagebuch: Einträge als Punkte auf der Karte (Ebene abschaltbar, „Öffnen“ springt zum Eintrag) und Reise als Heft
  zum Drucken oder als PDF (Kennzahlen, Skizze der Wege und Orte, Tage mit Einträgen und Fotos) (#21).

- **01.11.** Hinweise aus dem Copilot-Review zu #5 behoben: Restaufstieg ab der aktuellen Stelle, GPX-Abschnitte und
  Zeitstempel bleiben erhalten, GPX-Import ersetzt keine geöffnete Tour, Tempo der Tour wird wiederhergestellt,
  Speichern während der Berechnung gesperrt, Reihenfolge für offene Touren ohne Rückweg, Zeitlimit bis der Inhalt
  gelesen ist, späte Such- und Overpass-Antworten verworfen, Ziel nur nahe der Route, Rückgängig nach Link samt Wegewahl,
  Leaflet-Lizenztext in der Datei, Tastaturbedienung für Tour öffnen und GPX öffnen.

- **01.11.** Umbenannt in Gipfel & Gasse, eigenes Logo und Browser-Symbol, Logo im Druck; Touren aus Murmel und Wegwerk
  werden übernommen.

- **01.11.** Stadtmodus: Umschalter Berg/Stadt, Sehenswürdigkeiten im Ausschnitt mit ⭐ für bekannte, Stopps mit
  Besichtigungszeit (in Gesamt- und Restzeit), Rundgang vorschlagen, Reihenfolge optimieren, Karte drucken (A4/PDF);
  höchstens drei BRouter-Anfragen gleichzeitig; Prüfung prüft jetzt auch die fertige HTML-Datei.

- **01.11.** Durchsicht: Rundtour-Start zieht das Ziel mit; Rückgängig bei geöffneter GPX-Spur gesperrt (vorher
  gemischte Anzeige); laufende Berechnung überschreibt keine frisch geöffnete Tour mehr; gleiche Abschnitte werden nicht
  doppelt angefragt; Entwurf speichert die berechneten Stücke (Neuladen ohne neue Anfragen); geteilter Link verdrängt
  die eigene Planung nicht spurlos; Restzeit beim Rad mit Rad-Formel; GPS-Verweigerung beendet Folgen und Aufzeichnen;
  Aufzeichnungsdauer minutengenau; Profil am Telefon scrollbar; Overpass-Obergrenze 1500. Umbenannt in Gipfel & Gasse.

- **01.11.** Gipfel & Gasse angelegt: Planen mit BRouter, Höhenprofil, Gehzeit, Wegtypen und Untergrund, Kinderwagen-Urteil,
  Orte entlang der Route, Wetter, Suche, Touren und GPX, Teilen-Link, Route folgen und Aufzeichnen; Einheitstests und
  Klicktest.
