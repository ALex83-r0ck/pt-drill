# PT Drill

Calisthenics-Trainer im Militärstil für Smartphone und Desktop. Ein Einstufungstest misst deinen Ausgangswert, daraus entsteht ein 12-Wochen-Plan mit Progression. Ein geführter Timer begleitet dich Satz für Satz durch jedes Training. Es ist kein Gerät nötig außer einer Klimmzugstange.

> **Status:** Prototyp. `index.html` ist die komplette App in einer Datei und wird gerade im echten Training getestet. Die installierbare Offline-Version (PWA) entsteht als Nächstes in diesem Repo.

## Funktionen

- **Einstufungstest:** fünf Disziplinen. Daraus berechnen sich alle Wiederholungen im Plan.
- **12-Wochen-Plan:** Kraft, Zirkel, Pyramide und Lauf im Wochenrhythmus, mit wachsender Last und Entlastungswochen.
- **Workout-Timer:** Übung und Zielzahl Satz für Satz, automatische Pausen mit Countdown-Piepen und deutscher Sprachansage. Die tatsächlich geschafften Wiederholungen trägst du mit +/− ein.
- **Fortschritt:** Verlaufskurve pro Testdisziplin, Zahl der Einheiten, Trainingsminuten, Liste der letzten Einheiten.
- **Übungsbibliothek:** 12 Übungen mit Ausführung, je einer leichteren und einer schwereren Variante.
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

## Technik

- Reines HTML, CSS und JavaScript, ohne Framework und ohne Build-Schritt
- Geplant als **Progressive Web App**: auf dem Homescreen installierbar, offline nutzbar über einen Service Worker
- Daten bleiben lokal im Browser (`localStorage`)

## Lokal starten

Ein Service Worker funktioniert nur über `http://localhost` oder HTTPS, nicht über `file://`:

```bash
python3 -m http.server 8080
```

Dann `http://localhost:8080` im Browser öffnen.

## Roadmap

- [ ] PWA: Manifest, Service Worker, App-Icons
- [ ] Belastungskurve nach den Testwochen anpassen
- [ ] Trainingstage frei wählbar
- [ ] Export und Import der Daten (JSON) als Backup und zum Gerätewechsel
- [ ] Optional: Sync zwischen Geräten

## Hinweis

Dieses Programm ersetzt keine ärztliche Untersuchung und kein professionelles Coaching. Bei Schmerzen abbrechen. Vor dem Start eines intensiven Trainings, besonders bei Vorerkrankungen, ärztlich abklären lassen.
