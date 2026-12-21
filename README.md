# PT Drill

Calisthenics-Trainer im Militärstil für Smartphone und Desktop. Ein Einstufungstest misst deinen Ausgangswert, daraus entsteht ein 12-Wochen-Plan mit Progression. Ein geführter Timer begleitet dich Satz für Satz durch jedes Training. Es ist kein Gerät nötig außer einer Klimmzugstange.

> **Status:** Installierbare Web-App (PWA), funktioniert offline. Die Belastungskurve wird gerade im echten Training getestet.

## Funktionen

- **Einstufungstest:** fünf Disziplinen. Daraus berechnen sich alle Wiederholungen im Plan.
- **12-Wochen-Plan:** Kraft, Zirkel, Pyramide und Lauf im Wochenrhythmus, mit wachsender Last und Entlastungswochen.
- **Workout-Timer:** Übung und Zielzahl Satz für Satz, automatische Pausen mit Countdown-Piepen und deutscher Sprachansage. Die tatsächlich geschafften Wiederholungen trägst du mit +/− ein.
- **Fortschritt:** Verlaufskurve pro Testdisziplin, Zahl der Einheiten, Trainingsminuten, Liste der letzten Einheiten.
- **Übungsbibliothek:** 12 Übungen mit Bildern (Start- und Endposition), Ausführung, je einer leichteren und einer schwereren Variante. Die Bilder erscheinen auch im Timer bei der aktuellen Übung.
- **Offline und installierbar:** Als App auf den Homescreen legen, ohne App Store. Funktioniert ohne Netz.
- **Backup:** Daten als JSON-Datei herunterladen und wieder laden, auch auf einem anderen Gerät.
- **Automatische Skalierung:** Bei weniger als 3 Klimmzügen gibt es negative Klimmzüge, bei weniger als 8 Liegestützen erhöhte Liegestütze.

### Einstufungstest

| Disziplin | Messung |
|---|---|
| Liegestütze | maximale Wiederholungen am Stück |
| Klimmzüge | maximale Wiederholungen am Stück |
| Sit-ups | Wiederholungen in 2 Minuten |
| Unterarmstütz | Haltezeit in Sekunden |
| Burpees | Wiederholungen in 3 Minuten |

Neu getestet wird am Samstag der Wochen 4 und 8 sowie in Woche 12 (Abschlusstest). Danach passt sich der Plan an.

## Wochenplan

| Mo | Di | Mi | Do | Fr | Sa | So |
|---|---|---|---|---|---|---|
| Kraft | Lauf | Zirkel | Ruhe | Kraft | Pyramide | Ruhe |

Die Satzlast als Anteil deines Testmaximums:

| Woche | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Last | 55 % | 60 % | 65 % | 50 % *(Entlastung)* | 65 % | 70 % | 75 % | 55 % *(Entlastung)* | 75 % | 80 % | 85 % | Test |

Die Prozentwerte sind ein Startwert, kein offizieller Standard. Sie werden nach den ersten Wochen im Training angepasst.

## Installieren

Die App läuft über GitHub Pages: **https://alex83-r0ck.github.io/pt-drill/**

- **Android (Chrome):** Seite öffnen, Menü ⋮, dann „App installieren“ oder „Zum Startbildschirm hinzufügen“.
- **iPhone (Safari):** Seite öffnen, Teilen-Symbol, dann „Zum Home-Bildschirm“. Nur Safari kann das unter iOS.
- **Desktop (Chrome, Edge):** Installations-Symbol rechts in der Adressleiste.

Updates kommen automatisch. Nach einem neuen Deploy erscheint unten „Neue Version verfügbar“, ein Tipp auf „Neu laden“ aktiviert sie.

### Am Laptop und Desktop

Ab etwa 1000 px Breite zeigt das Training rechts den kompletten Ablauf mit dem aktuellen Schritt. Die Übungsbibliothek wird zur Liste mit Detailansicht. Der Countdown läuft im Tab-Titel mit, du siehst die Pause also auch, wenn du in einem anderen Tab bist. Den Wochenplan kannst du drucken.

| Taste | Wirkung |
|---|---|
| `1` bis `5` | Heute, Plan, Training, Fortschritt, Übungen (gesperrt während eines laufenden Trainings) |
| `←` `→` | Im Plan: vorige oder nächste Woche |
| `Leertaste` | Satz erledigt, Pause überspringen, Zeitübung starten oder pausieren |
| `Enter` | Wie Leertaste, bei Zeitübungen: Fertig |
| `↑` `↓` | Geschaffte Wiederholungen korrigieren (in der Pause: `+` gibt 15 s mehr) |
| `P` | Zeitübung pausieren |
| `Esc` | Training abbrechen, mit Rückfrage: zweimal drücken |

### Deine Daten

Alle Daten bleiben **nur auf dem jeweiligen Gerät**, im Speicher des Browsers. Es gibt keinen Server und kein Konto, und nichts wird übertragen. Das heißt aber auch:

- Handy und Laptop synchronisieren sich **nicht** automatisch. Zum Umziehen: unter *Fortschritt*, dann *Backup herunterladen* und auf dem anderen Gerät *Backup laden*.
- Wenn du Browserdaten löschst oder die App deinstallierst, sind die Daten weg. iOS kann den Speicher von Web-Apps nach längerer Nichtnutzung leeren. **Mach regelmäßig ein Backup.**

## Technik

- Reines HTML, CSS und JavaScript, ohne Framework und ohne Build-Schritt
- `sw.js`: Service Worker, Cache-first, alle Dateien vorab gecacht
- `manifest.webmanifest`: App-Name, Farben und Icons für die Installation
- Schriften liegen lokal in `fonts/`. Es gehen keine Anfragen an Google Fonts, was beim Datenschutz (DSGVO) relevant ist.
- Gespeichert wird über `localStorage`, mit `navigator.storage.persist()` als Schutz vor automatischem Löschen

```
index.html             App (Logik, Oberfläche, Styles)
sw.js                  Service Worker
manifest.webmanifest   PWA-Manifest
fonts/                 Barlow, Barlow Condensed, Saira Stencil One (SIL OFL 1.1)
icons/                 App-Icons inkl. maskable und Apple Touch Icon
.github/workflows/     Deploy auf GitHub Pages
```

## Lokal starten

Ein Service Worker funktioniert nur über `http://localhost` oder HTTPS, nicht über `file://`:

```bash
python3 -m http.server 8080
```

Dann `http://localhost:8080` im Browser öffnen. Lokal bleibt die Cache-Version `__BUILD__`. Damit du Änderungen sofort siehst, in den DevTools unter *Application → Service Workers* „Update on reload“ aktivieren.

## Deployment

Jeder Push auf `main` baut und veröffentlicht die Seite über GitHub Actions (`.github/workflows/pages.yml`). Dabei wird `__BUILD__` in `sw.js` durch den Commit-Hash ersetzt. Dadurch bekommt jede Version einen eigenen Cache, und installierte Apps sehen das Update.

Einmalig nötig: im Repo unter **Settings → Pages → Build and deployment → Source** auf **GitHub Actions** stellen.

## Roadmap

- [x] PWA: Manifest, Service Worker, App-Icons
- [x] Export und Import der Daten (JSON) als Backup und zum Gerätewechsel
- [ ] Belastungskurve nach den Testwochen anpassen
- [ ] Trainingstage frei wählbar
- [ ] Optional: Sync zwischen Geräten

## Lizenzen

Die Schriften stehen unter der SIL Open Font License 1.1, die Lizenztexte liegen in `fonts/`.

## Hinweis

Dieses Programm ersetzt keine ärztliche Untersuchung und kein professionelles Coaching. Bei Schmerzen abbrechen. Vor dem Start eines intensiven Trainings, besonders bei Vorerkrankungen, ärztlich abklären lassen.
