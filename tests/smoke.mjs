// Smoke test: klickt die App einmal komplett durch, auf Handy- und Desktop-Breite.
// Bricht ab (Exit-Code 1), sobald ein JavaScript-Fehler auftritt oder ein Schritt fehlschlägt.
// Aufruf: node tests/smoke.mjs   (braucht das npm-Paket "playwright" mit Chromium)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";

const ROOT = new URL("..", import.meta.url).pathname;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".woff2": "font/woff2" };
const SHOTS = process.env.SHOTS || "";

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^\/+/, "") || "index.html";
  try {
    const body = await readFile(join(ROOT, path));
    res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, r));
const URL_ = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch();
const errors = [];
let step = "";
const check = (ok, msg) => { if (!ok) throw new Error(`${step}: ${msg}`); };

// Feste Uhr: Was unter "Heute" steht, hängt vom Wochentag ab. Mit der echten Uhr wäre der Test nur montags grün.
const MONDAY = new Date(2027, 0, 4, 18, 0);
async function run(name, viewport) {
  const ctx = await browser.newContext({ viewport });
  await ctx.clock.install({ time: MONDAY });
  const p = await ctx.newPage();
  p.on("pageerror", e => errors.push(`[${name}] ${e.message}`));
  // Ganzseitige Screenshots vergrößern kurz das Fenster. Danach ist das Layout veraltet und der nächste
  // Klick geht daneben. Deshalb Layout neu berechnen und die Scrollposition wiederherstellen.
  const shot = async n => {
    if (!SHOTS) return;
    const y = await p.evaluate(() => scrollY);
    await p.screenshot({ path: `${SHOTS}/${name}-${n}.png`, fullPage: true });
    await p.evaluate(y => new Promise(r => { void document.body.offsetHeight; scrollTo(0, Math.min(y, document.documentElement.scrollHeight)); requestAnimationFrame(() => requestAnimationFrame(r)); }), y);
  };
  const width = () => p.evaluate(() => document.documentElement.scrollWidth);

  step = `${name} Start`;
  await p.goto(URL_);
  await p.waitForSelector("#v-heute .brief");
  check((await p.textContent("#v-heute")).includes("PROFIL"), "Onboarding Schritt 1 fehlt");
  await shot("1-start");

  step = `${name} Profil`;
  await p.click("text=Profil anlegen");
  await p.fill("#p-age", "41"); await p.fill("#p-weight", "92"); await p.fill("#p-height", "182");
  await p.check("#p-j-knie");
  await shot("2-profil");
  await p.click("text=Speichern und Plan anpassen");
  await p.waitForTimeout(200);
  check((await p.textContent("#v-heute")).includes("EINSTUFUNG"), "Onboarding Schritt 2 fehlt");

  step = `${name} Test`;
  await p.click("text=Einstufungstest starten");
  for (const [k, v] of [["push", 22], ["pull", 8], ["sit", 40], ["plank", 75], ["burp", 30]]) await p.fill(`#t-${k}`, String(v));
  await shot("3-test");
  await p.click("text=Speichern und Plan berechnen");
  await p.waitForSelector("#v-heute .order");
  const today = await p.textContent("#v-heute");
  for (const bad of ["Kniebeugen", "Ausfallschritte", "Burpees", "Hampelmann"])
    check(!today.includes(bad), `Knie-Profil: ${bad} dürfen nicht im Plan sein`);
  check(today.includes("Aufwärmen"), "Aufwärmen fehlt im Plan");
  check(today.includes("Runden im Wechsel"), "Kraft soll im Wechsel laufen, nicht Satz für Satz dieselbe Übung");
  check(today.includes("Rudern im Türrahmen"), "Rückenübung fehlt");
  check(today.includes("Aufwärmen: X-Bike"), "Aufwärmen soll auf dem X-Bike laufen");
  await shot("4-heute");

  step = `${name} Übungsdialog`;
  await p.click("#v-heute .order button >> nth=0").catch(() => {});
  if (await p.isVisible("#exd")) { await shot("5-dialog"); await p.click("#exd-x"); }

  step = `${name} Training`;
  await p.goto(URL_ + "#training");
  const pick = await p.textContent("#v-training");
  check(!/Tisch|Rucksack|Klimmz/.test(pick), "Übung mit Gerät im Plan");
  await p.click('#v-training [data-start="B"]');
  await p.waitForSelector(".drill .anim");
  await shot("6-training");
  check((await p.textContent(".drill .ex")).includes("Aufwärmen"), "Aufwärmen fehlt am Anfang");
  await p.click("#done"); await p.waitForTimeout(150); // Aufwärmen fertig
  check((await p.textContent(".drill .ex")).includes("Schattenboxen"), "Knie: Kondition sollte Schattenboxen sein");
  await p.click("#done"); await p.waitForTimeout(150);
  check(await p.isVisible("#skip"), "Pause nach dem Satz fehlt");
  await p.click("#skip"); await p.waitForTimeout(150);
  await p.click("#done"); await p.waitForTimeout(150); // ein Satz Liegestütze zählt
  await p.click("#end"); await p.waitForTimeout(200);
  check((await p.textContent("#v-training")).includes("Einheit abgeschlossen"), "Abschluss fehlt");
  await shot("7-fertig");
  check(await p.isVisible("[data-pain]"), "Knie-Check fehlt");
  await p.click('[data-pain="7"]'); await p.waitForTimeout(150);
  await p.goto(URL_ + "#plan"); await p.goto(URL_ + "#heute"); await p.waitForTimeout(150);
  check((await p.textContent("#v-heute")).includes("schmerzhaft"), "Knie-Hinweis nach Schmerz fehlt");

  step = `${name} Kalender`;
  await p.goto(URL_ + "#profil"); await p.waitForTimeout(150);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#ics")]);
  const ics = await readFile(await dl.path(), "utf8");
  check(ics.startsWith("BEGIN:VCALENDAR") && ics.includes("BEGIN:VALARM"), "Kalenderdatei kaputt");
  check(ics.split("\r\n").every(l => Buffer.byteLength(l) <= 75), "Kalenderzeile länger als 75 Byte");
  check(!/Kniebeugen|Burpees/.test(ics.replace(/\r\n /g, "")), "Kalender enthält Knie-Übungen");

  step = `${name} Seiten`;
  for (const r of ["plan", "fortschritt", "uebungen", "profil", "fasten"]) {
    await p.goto(URL_ + "#" + r); await p.waitForTimeout(150);
    check(await width() <= viewport.width, `#${r} scrollt seitlich (${await width()}px)`);
    const loose = await p.evaluate(() => [...document.querySelectorAll("section:not([hidden]) .anim svg")].filter(svg => {
      const a = svg.getBoundingClientRect(), b = svg.parentElement.getBoundingClientRect();
      return a.width > b.width + 1 || a.height > b.height + 1 || a.left < b.left - 1 || a.top < b.top - 1;
    }).length);
    check(loose === 0, `#${r}: ${loose} Figuren ragen aus ihrem Rahmen`);
    if (r === "uebungen") check(await p.evaluate(() => document.querySelectorAll("#v-uebungen .anim animate").length) > 100, "Übungen sind nicht animiert");
    if (r === "fortschritt") check(!(await p.textContent("#v-fortschritt")).includes("Noch keine Tests"), "Testwerte fehlen im Fortschritt");
    await shot("8-" + r);
  }
  await ctx.close();
}

// Einzelne Regeln, jeweils mit eigenem Speicherstand und eigenem Datum
async function rules() {
  const at = async (time, data, hash = "heute") => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Europe/Berlin" });
    await ctx.clock.install({ time: new Date(time) });
    const p = await ctx.newPage();
    p.on("pageerror", e => errors.push(`[${step}] ${e.message}`));
    await p.goto(URL_ + "manifest.webmanifest");
    await p.evaluate(d => { if (!localStorage.length) localStorage.setItem("drill-v1", JSON.stringify(d)); }, data);
    await p.goto(URL_ + "#" + hash);
    p.text = async s => (await p.textContent(s)).replace(/\s+/g, " ");
    p.data = () => p.evaluate(() => JSON.parse(localStorage.getItem("drill-v1")));
    p.done = () => ctx.close();
    return p;
  };
  const data = (body = {}, more = {}) => ({ profile: { kind: "profile", start: "2027-01-04", updated: "2027-01-04", base: { push: 22, pull: 8, sit: 40, plank: 75, burp: 30 }, body: { joints: ["knie"], ...body } }, tests: [], sessions: [], ...more });
  const T12 = "T12:00:00+01:00";

  step = "Wochentage";
  for (const [day, want] of [["04", "KRAFT"], ["05", "AUSDAUER"], ["06", "ZIRKEL"], ["07", "RUHETAG"], ["08", "PYRAMIDE"], ["09", "RUHETAG"], ["10", "RUHETAG"]]) {
    const p = await at(`2027-01-${day}${T12}`, data());
    check((await p.text("#v-heute .st")) === want, `${day}.01. soll ${want} sein`);
    if (want === "RUHETAG") check(!(await p.text("#v-heute")).includes("trainieren: Pyramide"), "Ruhetag bietet Krafttraining an");
    if (want === "AUSDAUER") check((await p.text("#v-heute")).includes("X-Bike"), "Ausdauer läuft nicht auf dem X-Bike");
    await p.done();
  }

  step = "Testwoche";
  let p = await at("2027-01-29" + T12, data());
  check((await p.text("#v-heute .st")) === "RUHETAG", "Freitag vor dem Test muss frei sein");
  await p.done();
  p = await at("2027-01-30" + T12, data({}, { tests: [{ id: "t1", kind: "test", date: "2027-01-30", push: 25, pull: 9, sit: 41, plank: 80, burp: 40 }] }));
  check((await p.text("#v-heute")).includes("eingetragen"), "Erledigter Test wird weiter verlangt");
  await p.done();

  step = "Zeitumstellung";
  const late = data(); late.profile.start = "2027-03-01";
  p = await at("2027-03-29T12:00:00+02:00", late, "plan");
  check((await p.text("#v-plan h2")) === "WOCHE 5", "Nach der Zeitumstellung hängt der Plan eine Woche hinterher");
  await p.done();

  step = "Neustart";
  p = await at("2027-02-08" + T12, data({}, { sessions: [{ id: "s1", kind: "session", date: "2027-01-04", type: "A", week: 1, day: 0, min: 20, reps: { push: 30 } }] }), "plan");
  await p.click("[data-restart]"); check((await p.data()).profile.start === "2027-01-04", "Neustart ohne Rückfrage");
  await p.click("[data-restart]"); await p.waitForTimeout(100);
  check((await p.data()).profile.start === "2027-02-08", "Neustart greift nicht");
  check(await p.locator("#v-plan .chip.ok").count() === 0, "Alte Einheiten gelten nach dem Neustart als erledigt");
  await p.done();

  step = "Timer";
  p = await at("2027-01-06" + T12, data(), "training");
  await p.click('#v-training [data-start="B"]');
  await p.click("#go"); await p.clock.fastForward(10_000); await p.waitForTimeout(400);
  check(/^2:(4|5)\d$/.test(await p.text("#cnt")), "Zeitübung läuft nicht nach der Uhr");
  await p.click("#pause"); await p.click("#done"); await p.click("#go"); await p.click("#pause"); await p.click("#done"); // Pause drücken, dann Fertig
  const before = await p.text("#cnt"); await p.waitForTimeout(1600);
  check(await p.text("#cnt") !== before, "Satzpause steht, wenn vorher pausiert wurde");
  await p.clock.fastForward(60_000); await p.waitForTimeout(400);
  check(await p.isVisible("#adjv"), "Satzpause endet nicht im Hintergrund");
  await p.click("#more"); const reps = await p.text("#adjv");
  await p.reload(); await p.waitForTimeout(200);
  check(await p.isVisible("#adjv") && (await p.text("#adjv")) === reps, "Neuladen verliert das Training");
  await p.goto(URL_ + "#heute"); check((await p.text("#v-heute")).includes("Training fortsetzen"), "Laufende Einheit fehlt auf Heute");
  await p.goto(URL_ + "#training"); await p.click("#done"); await p.click("#end"); await p.waitForTimeout(150);
  const s = (await p.data()).sessions;
  check(s.length === 1 && s[0].reps.push === Number(reps) && !s[0].reps.bike, "Aufwärmen oder offene Sätze landen in der Statistik");
  await p.click("text=Fertig"); await p.waitForSelector("#v-heute .brief"); await p.goto(URL_ + "#training"); await p.waitForTimeout(100);
  check(await p.isVisible('#v-training [data-start="A"]'), "Training-Tab hängt auf der Abschlussseite");
  await p.click('#v-training [data-start="A"]'); await p.click("#end"); await p.waitForTimeout(150);
  check((await p.data()).sessions.length === 1, "Leere Einheit wurde gespeichert");
  await p.done();

  step = "Knieschmerz";
  p = await at("2027-01-06" + T12, data({}, { sessions: [{ id: "s1", kind: "session", date: "2027-01-04", type: "A", week: 1, day: 0, min: 20, reps: { push: 30 }, pain: 7 }] }));
  const hurt = await p.text("#v-heute .order");
  check(!/Glute Bridge|Knieheben|Beinheben|Box-Squats|Wandsitzen/.test(hurt), "Beinübungen trotz Schmerz");
  await p.goto(URL_ + "#plan"); await p.waitForTimeout(100);
  check((await p.text("#v-plan .pd >> nth=4")).includes("Beinheben"), "Schmerz von heute streicht Beinübungen im ganzen Plan");
  await p.done();

  step = "Übungswechsel";
  p = await at("2027-01-04" + T12, data({ joints: ["schulter"] }, { tests: [{ id: "t1", kind: "test", date: "2027-01-04", push: 22, pull: 40, sit: 40, plank: 75, burp: 60 }] }), "profil");
  await p.uncheck("#p-j-schulter"); await p.fill("#p-weight", "82.5");
  await p.click("text=Speichern und Plan anpassen"); await p.waitForTimeout(150);
  check((await p.data()).profile.body.weight === 82.5, "Gewicht mit Komma geht nicht");
  const sw = await p.text("#v-heute");
  check(sw.includes("andere Testübungen") && /Rudern im Türrahmen ?je 4 pro Seite/.test(sw), "40 Superman werden als 40-mal Rudern verplant");
  await p.done();

  step = "Schulter";
  p = await at("2027-01-06" + T12, data({ joints: ["schulter"] }));
  check(!/Burpees|Mountain|Hampelmann|(^|[^-])Liegestütze/.test(await p.text("#v-heute .order")), "Schulter: ungeeignete Übung im Zirkel");
  await p.done();

  step = "Alte Geräteübungen";
  p = await at("2027-01-06" + T12, data({ bar: true }, { sessions: [{ id: "s1", kind: "session", date: "2027-01-04", type: "A", week: 1, day: 0, min: 20, reps: { dip: 30, neg: 9 } }] }), "fortschritt");
  check((await p.text("#v-fortschritt")).includes("Stuhl-Dips"), "Alte Einheiten verlieren ihre Übungen");
  await p.done();

  step = "Fasten";
  p = await at("2027-01-04T19:30:00+01:00", data(), "fasten"); // Montag Abend, Dienstag Ausdauer
  await p.click('[data-fplan="16"]'); await p.click('[data-f="on"]');
  const table = await p.text("#v-fasten table");
  check(/Mo ?Kraft ?10:00 bis 20:00/.test(table) && /Di ?Ausdauer ?12:00 bis 20:00/.test(table), "Essensfenster passt nicht zum Training: " + table);
  await p.click('#v-fasten [data-f="start"]');
  check((await p.text("[data-fdial]")).includes("von 16 h"), "Vor dem Ausdauertag gelten 16 Stunden");
  await p.reload(); check(await p.isVisible("[data-fdial]"), "Neuladen verliert das Fasten");
  await p.clock.fastForward(16 * 3600_000 + 60_000); await p.waitForTimeout(200);
  check((await p.text("[data-fdial]")).includes("erreicht"), "Ziel wird nicht erkannt");
  await p.click('#v-fasten [data-f="stop"]'); await p.click('#v-fasten [data-f="stop"]'); await p.waitForTimeout(100);
  const fl = (await p.data()).fast.log; check(fl.length === 1 && Math.round((fl[0].end - fl[0].start) / 36e5) === 16, "Fastenphase nicht gespeichert");
  await p.goto(URL_ + "#plan"); await p.waitForTimeout(100);
  check((await p.text("#v-plan")).includes("Essensfenster"), "Plan zeigt das Essensfenster nicht");
  const [bk] = await Promise.all([p.waitForEvent("download"), p.goto(URL_ + "#fortschritt").then(() => p.click("#exp"))]);
  const file = await bk.path(); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.goto(URL_ + "#fortschritt");
  await p.setInputFiles("#imp", { name: "b.json", mimeType: "application/json", buffer: await readFile(file) }); await p.waitForTimeout(200);
  check((await p.data()).fast?.log.length === 1, "Backup enthält das Fasten nicht");
  await p.done();
  p = await at("2027-01-05T20:00:00+01:00", { ...data(), fast: { on: true, plan: 16, time: "18:00", cur: { start: Date.parse("2027-01-05T19:55:00+01:00") }, log: [] } }, "fasten");
  check((await p.text("[data-fdial]")).includes("von 14 h"), "Vor dem Krafttag höchstens 14 Stunden");
  await p.done();
  p = await at("2027-01-06T18:00:00+01:00", { ...data(), fast: { on: true, plan: 16, time: "06:30", cur: null, log: [] } }, "fasten");
  check(/Mi ?Zirkel ?07:30 bis 17:30/.test(await p.text("#v-fasten table")), "Frühtraining: Fenster soll nach dem Training öffnen");
  await p.done();
  for (const b of [{ age: 16 }, { weight: 50, height: 180 }]) {
    p = await at("2027-01-06" + T12, data(b), "fasten");
    check(await p.locator('[data-f="on"]').count() === 0, "Fasten trotz Ausschlussgrund: " + JSON.stringify(b));
    await p.done();
  }

  step = "140 kg";
  const big = { weight: 140, height: 182, age: 41 };
  p = await at("2027-01-04" + T12, { ...data(big), profile: { kind: "profile", body: { joints: ["knie"], ...big } } }, "test");
  const tt = await p.text("#v-test");
  check(/Wand-Liegestütze/.test(tt) && /Dead Bug/.test(tt) && /Unterarmstütz erhöht/.test(tt), "Test ist zu schwer für das Profil");
  for (const [k, v] of [["push", 24], ["pull", 10], ["sit", 20], ["plank", 40], ["burp", 40]]) await p.fill(`#t-${k}`, String(v));
  await p.click("text=Speichern und Plan berechnen"); await p.waitForSelector("#v-heute .order");
  check((await p.text("#msg")).includes("Nächste Stufe: Liegestütze an der Arbeitsplatte"), "Stufe steigt nicht");
  const hv = await p.text("#v-heute");
  check(/Arbeitsplatte ?je 7 Wdh/.test(hv) && hv.includes("Box-Squats") && !/andere Testübungen/.test(hv), "Plan passt nicht zur neuen Stufe: " + hv.slice(0, 400));
  check(hv.includes("zulässige Benutzergewicht"), "Hinweis zum X-Bike fehlt");
  check(hv.includes("0 von 155 g"), "Eiweißziel falsch");
  await p.click('[data-prot="30"]'); await p.click('[data-prot="20"]'); check((await p.text("#v-heute")).includes("50 von 155 g"), "Eiweiß zählt nicht");
  await p.fill("#w-kg", "139.4"); await p.press("#w-kg", "Enter"); await p.waitForTimeout(100);
  check((await p.data()).weights[0].kg === 139.4 && (await p.data()).profile.body.weight === 139.4, "Gewicht nicht gespeichert");
  for (let w = 1; w <= 12; w++) { await p.goto(URL_ + "#plan"); await p.waitForSelector("#wsel"); await p.selectOption("#wsel", String(w));
    const t = await p.text("#v-plan"); check(!/Sit-ups|Mountain|Burpees|Hampelmann|Kniebeugen|Enge Lieg|Superman|NaN|undefined/.test(t), `Woche ${w}: ungeeignete Übung`); }
  await p.goto(URL_ + "#profil"); await p.fill("#p-bikemax", "120"); await p.click("text=Speichern und Plan anpassen"); await p.waitForTimeout(150);
  await p.goto(URL_ + "#plan"); await p.waitForTimeout(100);
  const pl2 = await p.text("#v-plan"); check(!pl2.includes("X-Bike") && pl2.includes("Zügiges Gehen"), "X-Bike trotz überschrittenem Gewicht");
  await p.done();

  step = "Intervalle";
  p = await at("2027-01-19" + T12, data());
  check((await p.text("#v-heute .order")).includes("1 min zügig"), "Intervalle fehlen in Woche 3");
  await p.click('#v-heute [data-start="L"]'); await p.click("#go"); await p.clock.fastForward(301_000); await p.waitForTimeout(400);
  check((await p.text(".drill .ex")).includes("Zügig") && await p.isVisible("#pause"), "Intervall startet nicht von selbst");
  await p.done();
  p = await at("2027-01-21" + T12, data()); await p.click('#v-heute [data-start="L"]'); await p.waitForTimeout(100);
  check(!(await p.text("#v-training")).includes("Zügig treten"), "Intervalle am Ruhetag"); await p.done();

  step = "Gewichtstrend";
  p = await at("2027-01-25" + T12, data(big, { weights: [["2027-01-04", 140], ["2027-01-11", 139.2], ["2027-01-18", 138.5], ["2027-01-25", 137.8]].map(([date, kg]) => ({ date, kg })) }), "fortschritt");
  check((await p.text("#v-fortschritt")).includes("0,7 kg pro Woche runter"), "Trend falsch");
  await p.done();

  step = "Tabellen";
  for (const b of [{ joints: [] }, { joints: ["hand"] }, { joints: ["schulter", "hand", "ruecken", "knie"] }, { joints: [], bike: false }, { joints: ["ruecken"], age: 60 }, { joints: [], bike: false, weight: 130, height: 175 }, { joints: ["schulter"], bar: true, table: true }]) {
    p = await at("2027-01-04" + T12, data(b), "plan");
    for (let w = 1; w <= 12; w++) {
      await p.selectOption("#wsel", String(w)); const t = await p.text("#v-plan");
      check(!/NaN|undefined|null/.test(t), `Woche ${w} mit ${JSON.stringify(b)}: kaputter Wert`);
    }
    await p.done();
  }
}

try {
  await run("mobil", { width: 390, height: 844 });
  await run("desktop", { width: 1366, height: 860 });
  await run("breit", { width: 1920, height: 1000 });
  await rules();
  check(errors.length === 0, "JavaScript-Fehler:\n" + errors.join("\n"));
  console.log("Smoke test bestanden.");
} catch (e) {
  console.error("Smoke test fehlgeschlagen:", e.message);
  if (errors.length) console.error(errors.join("\n"));
  process.exitCode = 1;
} finally {
  await browser.close(); server.close();
}
