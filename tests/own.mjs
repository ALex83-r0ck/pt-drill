// Eigener Plan und Kraftstation. Aufruf: node tests/own.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const SHOTS = process.env.SHOTS || "";
const server = createServer(async (q, r) => {
  const f = q.url === "/" ? "index.html" : /^\/(fonts|icons)\/[\w.-]+$/.test(q.url) ? q.url.slice(1) : null;
  try { const body = await readFile(new URL("../" + f, import.meta.url)); r.writeHead(200, f === "index.html" ? { "content-type": "text/html; charset=utf-8" } : {}).end(body); }
  catch { r.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, r));
const URL_ = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch(), errors = [];
const check = (ok, msg) => { if (!ok) throw new Error(msg); };
const U = (items, x = {}) => ({ on: true, units: [{ id: "u1", name: "Oberkörper", mix: false, items }], days: ["u1", null, null, null, null, null, null], ...x });
const it = (e, sets = 2, v = 10, rest = 0) => ({ e, sets, v, rest });

async function open(data, hash = "heute", width = 390) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, acceptDownloads: true });
  await ctx.clock.install({ time: new Date(2027, 0, 4, 18, 0) }); // Montag
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  p.on("pageerror", e => errors.push(e.message));
  await p.addInitScript(d => { if (d && !localStorage.getItem("drill-v1")) localStorage.setItem("drill-v1", JSON.stringify(d)); }, data);
  await p.goto(URL_ + "#" + hash); await p.waitForTimeout(100);
  p.state = () => p.evaluate(() => JSON.parse(localStorage.getItem("drill-v1")));
  p.text = async s => { await p.evaluate(() => document.querySelectorAll("#v-heute .exs").forEach(d => d.open = true)); return p.locator(s).innerText(); };
  p.shot = async n => { await p.evaluate(() => document.fonts.ready); if (SHOTS) await p.screenshot({ path: `${SHOTS}/own-${n}.png`, fullPage: true }); check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n + ": Seite ist breiter als der Bildschirm"); };
  p.done = () => ctx.close();
  return p;
}
const profile = body => ({ kind: "profile", body: { joints: [], ...body } });

// Vom leeren Handy bis zur gespeicherten Einheit, ohne Test
async function setup() {
  const p = await open(null);
  await p.click("text=Profil anlegen");
  await p.fill("#p-weight", "70"); await p.fill("#p-height", "168"); await p.check("#p-gym"); await p.shot("profil");
  const theme = () => p.evaluate(() => document.documentElement.dataset.theme);
  check(await theme() === "light", "Hell ist nicht Standard");
  await p.click('[data-theme-set="dark"]'); check(await theme() === "dark" && await p.inputValue("#p-weight") === "70", "Umschalten verliert Eingaben");
  await p.reload(); await p.waitForTimeout(100); check(await theme() === "dark", "Ansicht wird nicht gemerkt");
  await p.click('[data-theme-set="light"]'); await p.fill("#p-weight", "70"); await p.fill("#p-height", "168"); await p.check("#p-gym");
  await p.click("text=Speichern und Plan anpassen");
  await p.click("text=Ohne Test: Plan selbst zusammenstellen");
  await p.click("text=Erste Einheit anlegen");
  await p.fill("#u-name", "Ober & <b>Rücken"); await p.press("#u-name", "Tab");
  await p.selectOption("#u-add", "glat"); await p.selectOption("#u-add", "gpress"); await p.selectOption("#u-add", "bike");
  await p.click('[data-mv="-1"][data-i="1"]');
  await p.fill("#i-s-0", "2"); await p.press("#i-s-0", "Tab"); await p.fill("#i-v-2", "15"); await p.press("#i-v-2", "Tab");
  await p.shot("editor");
  let o = (await p.state()).own;
  check(o.units[0].items.map(x => x.e).join() === "gpress,glat,bike" && o.units[0].items[0].sets === 2 && o.units[0].items[2].v === 900, "Editor speichert falsch: " + JSON.stringify(o));
  await p.click("#v-einheit >> text=Fertig");
  await p.selectOption("#day-0", { index: 1 }); await p.selectOption("#day-1", { index: 1 });
  check((await p.text("#v-plan")).includes("48 Stunden"), "Hinweis auf fehlende Pause fehlt"); await p.shot("plan");
  await p.goto(URL_ + "#heute"); await p.waitForTimeout(100);
  const h = await p.text("#v-heute"); check(h.includes("<B>RÜCKEN") && h.includes("Brustpresse"), "Heute zeigt die Einheit nicht"); await p.shot("heute");
  await p.goto(URL_ + "#profil"); const [d] = await Promise.all([p.waitForEvent("download"), p.click("#ics")]);
  const ics = await readFile(await d.path(), "utf8"); check(ics.split("BEGIN:VEVENT").length === 25 && !/undefined|NaN/.test(ics), "Kalender: 24 Termine erwartet");
  await p.goto(URL_ + "#fasten"); await p.goto(URL_ + "#fortschritt"); await p.waitForTimeout(100);
  await p.done();
}
// Training mit Platten, Steigerung, Verlauf, Backup
async function train() {
  const p = await open({ profile: profile({ weight: 70, height: 168, gym: true, bike: false }), own: U([it("glat"), it("gtri", 1)]) });
  await p.click('[data-start="u1"]'); await p.click("#done"); // Aufwärmen
  await p.click('[data-pin="1"]'); await p.click('[data-pin="1"]');
  check((await p.text(".drill")).includes("12,6 kg"), "Platte 3 muss 12,6 kg sein"); await p.shot("training");
  await p.click("#done"); await p.click("#done"); await p.click("#minus"); await p.click("#done");
  check(await p.locator('[data-up="glat"]').count() === 1 && await p.locator('[data-up="gtri"]').count() === 0, "Steigerung nur bei vollen Sätzen"); await p.shot("fertig");
  await p.click('[data-up="glat"]');
  const s = await p.state(), x = s.sessions[0];
  check(s.pins.glat === 4 && x.pin.glat === 3 && x.week === 0 && x.unit === "u1" && x.reps.glat === 20, "Einheit falsch gespeichert: " + JSON.stringify(x));
  await p.goto(URL_ + "#fortschritt"); await p.waitForTimeout(100);
  const f = await p.text("#v-fortschritt"); check(f.includes("12.6 kg") && f.includes("Oberkörper") && !/W0|undefined|NaN/.test(f), "Fortschritt falsch");
  const [d] = await Promise.all([p.waitForEvent("download"), p.click("#exp")]), file = await readFile(await d.path()); await p.done();
  const q = await open(null, "fortschritt"); await q.setInputFiles("#imp", { name: "b.json", mimeType: "application/json", buffer: file }); await q.waitForTimeout(300);
  const t = await q.state();
  check(JSON.stringify(t.own) === JSON.stringify(s.own) && t.pins.glat === 4 && t.sessions[0].name === "Oberkörper" && t.sessions[0].pin.glat === 3 && t.profile.body.gym, "Backup verliert den eigenen Plan"); await q.done();
}
// Über dem zulässigen Gewicht: Station gesperrt, überall
async function limit() {
  const own = U([it("glat"), it("cntpush")]), base = { push: 22, pull: 8, sit: 40, plank: 60, burp: 30 };
  let p = await open({ profile: profile({ weight: 140, height: 182, gym: true, joints: ["knie"] }), own });
  let h = await p.text("#v-heute"); check(h.includes("Wird ausgelassen: Latzug") && h.includes("125 kg"), "Sperre wird nicht erklärt"); await p.shot("gesperrt");
  check(!(await p.text("#v-heute .order")).includes("Latzug"), "Latzug trotz Sperre");
  await p.click('[data-edit], [data-go="plan"]'); await p.click('[data-edit="u1"]');
  check(await p.locator('#u-add option[value="glat"]').isDisabled(), "Gesperrte Übung wählbar"); await p.done();
  for (const [weight, want] of [[140, false], [125, true], [undefined, false]]) {
    p = await open({ profile: { ...profile({ weight, height: 182, gym: true }), start: "2027-01-04", updated: "2027-01-04", base } });
    check((await p.text("#v-heute .order")).includes("Latzug") === want, `Automatischer Plan bei ${weight} kg falsch`); await p.done();
  }
}
// Knie-Check gilt auch im eigenen Plan, Wechsel zurück behält die Einheiten
async function knee() {
  const s = pain => [{ id: "s1", date: "2027-01-03", type: "U", week: 0, day: 6, min: 20, reps: { box: 60 }, pain }];
  for (const [pain, re, no] of [[4, /2 × 7/, /2 × 10[^]*2 × 10/], [7, /Wand-Lieg/, /Box-Squats/]]) {
    const p = await open({ profile: profile({ weight: 90, height: 180, joints: ["knie"] }), sessions: s(pain), own: U([it("boxsq"), it("wpush")], { }) });
    const t = await p.text("#v-heute .order"); check(re.test(t) && !no.test(t), `Knie ${pain}: ${t}`); await p.done();
  }
  const p = await open({ profile: profile({ weight: 90, height: 180 }), own: U([it("wpush", 3), it("bug", 1)], {}) }, "plan");
  await p.click('[data-edit="u1"]'); await p.click('[data-mix="1"]'); check((await p.state()).own.units[0].mix, "Runden nicht gespeichert");
  await p.click("#v-einheit >> text=Fertig"); await p.click('[data-own="off"]'); await p.waitForTimeout(100);
  check((await p.text("#v-heute")).includes("EINSTUFUNG") && (await p.state()).own.units.length === 1, "Zurück zum automatischen Plan");
  await p.click('[data-own="on"]'); await p.click('[data-udel="u1"]'); await p.click('[data-udel="u1"]');
  const o = (await p.state()).own; check(!o.units.length && o.days.every(d => d === null), "Löschen lässt Tage zurück"); await p.done();
}

// Steigerung ohne Gerät, auch über das Ende einer Stufe hinaus
async function progress() {
  const go = async (items, body, miss) => {
    const p = await open({ profile: profile({ weight: 70, height: 168, bike: false, ...body }), own: U(items) });
    await p.click('[data-start="u1"]'); await p.click("#done");
    for (let i = 0; !(await p.locator("#v-training >> text=Einheit abgeschlossen").count()); i++) {
      if (await p.locator("#go").count()) { await p.click("#go"); await p.clock.fastForward(61_000); await p.waitForTimeout(350); }
      else { if (i === miss) await p.click("#minus"); await p.click("#done"); }
    }
    return p;
  };
  let p = await go([it("bug", 1), it("wpush", 1, 20), it("plank", 1, 30), it("slr", 1, 20), it("sbird", 1)], {}, 4);
  const btn = await p.locator("[data-more]").evaluateAll(b => b.map(x => `${x.dataset.more}:${x.textContent}`));
  check(btn.join("|") === "bug:12 Wdh.|wpush:Liegestütze an der Arbeitsplatte: 8 Wdh.|plank:35 s", "Steigerung falsch: " + btn.join("|"));
  check((await p.text("#v-training")).includes("Schwerer: 3 Sekunden halten"), "Hinweis am oberen Ende fehlt"); await p.shot("steigerung");
  await p.click('[data-more="bug"]'); await p.click('[data-more="wpush"]');
  const x = (await p.state()).own.units[0].items; check(x[0].v === 12 && x[1].e === "cntpush" && x[1].v === 8 && x[2].v === 30, "Steigerung nicht gespeichert: " + JSON.stringify(x)); await p.done();
  p = await go([it("boxsq", 1), it("bug", 1)], { joints: ["knie"] }); check(await p.locator("[data-more]").count() === 2, "Beine ohne Schmerz");
  await p.click('[data-pain="4"]'); check(await p.locator('[data-more="boxsq"]').count() === 0 && await p.locator('[data-more="bug"]').count() === 1, "Mehr Beinarbeit trotz Knieschmerz"); await p.done();
}
// Erinnerung kommt, lässt sich verschieben und verschwindet nach dem Sichern
async function backup() {
  const s = (...d) => d.map((date, i) => ({ id: "s" + (i + 1), date, type: "U", week: 0, day: 0, min: 20, reps: { bug: 10 } })), own = U([it("bug")]);
  const card = p => p.locator("#bakcard").count();
  let p = await open({ own, sessions: s("2026-12-28", "2026-12-30", "2027-01-02") }); check(!await card(p), "Backup-Hinweis zu früh"); await p.done();
  p = await open({ own, sessions: s("2026-12-10", "2026-12-30", "2027-01-02") }); check(await card(p) === 1, "Backup-Hinweis fehlt"); await p.shot("backup");
  await p.click('[data-bak="later"]'); check(!await card(p), "Später wirkt nicht");
  await p.clock.setFixedTime(new Date(2027, 0, 11, 18)); await p.reload(); await p.waitForTimeout(100); check(await card(p) === 1, "Hinweis kommt nicht wieder");
  await Promise.all([p.waitForEvent("download"), p.click('[data-bak="now"]')]); await p.waitForTimeout(100); check(!await card(p), "Hinweis bleibt nach dem Backup");
  await p.clock.setFixedTime(new Date(2027, 2, 1, 18)); await p.reload(); await p.waitForTimeout(100); check(!await card(p), "Hinweis ohne neue Einheiten"); await p.done();
}
// Jede Stationsübung ist auswählbar, hat Anleitung und Figur. Ohne unteren Seilzug fallen dessen Übungen weg
async function gym() {
  const b = { weight: 70, height: 168, gym: true }, own = U([it("glat"), it("gkick")]);
  let p = await open({ profile: profile(b), own }, "uebungen");
  const all = await p.locator("#libl button:visible").count(), known = +(await p.text("#v-uebungen .lab")).split(" ")[0]; check(all === known, `Bibliothek zeigt ${all} von ${known} Übungen`);
  await p.fill("#q", "kickback"); check(await p.locator("#libl button:visible").count() === 1, "Suche filtert nicht"); await p.fill("#q", "");
  await p.click('[data-lib="1"]'); const ids = await p.locator("#libl button:visible").evaluateAll(l => l.map(x => x.dataset.ex));
  check(ids.length === 31, "31 Stationsübungen erwartet, " + ids.length); if (SHOTS) await p.screenshot({ path: `${SHOTS}/own-lib.png`, fullPage: true });
  for (const e of ids) { await p.click(`#libl [data-ex="${e}"]`); const t = await p.text("#exd-in"); check(!/undefined|NaN/.test(t) && await p.locator("#exd-in .seq svg").count() === 2, e + ": Dialog unvollständig"); await p.click("#exd-x"); }
  await p.goto(URL_ + "#plan"); await p.click('[data-edit="u1"]');
  await p.waitForSelector("#u-add");
  const opt = await p.locator('#u-add optgroup[label^="Station"] option').evaluateAll(o => o.map(x => x.value));
  check([...opt].sort().join() === [...ids].sort().join(), "Auswahl und Bibliothek unterscheiden sich"); await p.done();
  p = await open({ profile: profile({ ...b, gymLow: false }), own });
  const t = await p.text("#v-heute .order"); check(t.includes("Latzug") && !t.includes("Kickback"), "Unterer Seilzug abgewählt, Übung trotzdem da");
  await p.goto(URL_ + "#profil"); check(!await p.isChecked("#p-gymlow"), "Auswahl im Profil verloren"); await p.done();
}
// Früher gefundene Fehler
async function regress() {
  const own = U([it("bug")]);
  let p = await open({ own }); // nur das Gewicht eingetragen: Profil ist noch nicht fertig
  await p.click('#trk [data-to="w-kg"]'); await p.fill("#w-kg", "70"); await p.press("#w-kg", "Enter"); await p.goto(URL_ + "#heute"); await p.waitForTimeout(100);
  check((await p.text("#v-heute")).includes("Profil fehlt noch"), "Profilhinweis verschwindet zu früh"); await p.done();
  // Vier Wochen Serie, danach drei Wochen Pause: Abzeichen bleibt
  const sessions = ["2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07"].flatMap((m, w) => [0, 1, 2].map(d => ({ id: `s${w}${d}`, date: `${m.slice(0, 8)}${String(+m.slice(8) + (m === "2026-11-30" ? 0 : d)).padStart(2, "0")}`, type: "A", week: 1, day: d, min: 20, reps: { bug: 10 } })));
  p = await open({ sessions }, "fortschritt");
  check(await p.locator('.badge.on:has-text("Vier Wochen")').count() === 1, "Abzeichen verschwindet nach einer Pause"); await p.done();
  // Bibliothek: nur sichtbare Figuren laufen
  p = await open(null, "uebungen");
  const run = (first, msg) => p.waitForFunction(first => { const a = [...document.querySelectorAll("#libl .pic svg")].map(s => s.animationsPaused()); return a[0] === !first && a.at(-1) === first && a.filter(x => !x).length < 12; }, first, { polling: 100 }).catch(() => { throw new Error(msg); });
  await run(true, "Unsichtbare Figuren laufen"); await p.evaluate(() => scrollTo(0, 1e6)); await run(false, "Sichtbare Figur steht"); await p.done();
  // Karte und gestartetes Training müssen gleich sein (Dienstag, Woche 3, eigener Plan)
  const plan = { ...profile({ weight: 80, height: 180 }), start: "2026-12-15", updated: "2026-12-15", base: { push: 22, pull: 8, sit: 40, plank: 60, burp: 30 } };
  for (const on of [true, false]) {
    p = await open({ profile: { ...plan, start: "2026-12-21" }, own: { ...own, on } }, "training", 1366);
    await p.clock.setFixedTime(new Date(2027, 0, 5, 18)); await p.reload(); await p.waitForTimeout(100);
    await p.click('[data-tf="prog"]'); const card = (await p.locator('.card:has([data-start="L"])').textContent()).includes("Zügig treten"); await p.click('[data-start="L"]');
    const run = (await p.locator("#v-training").textContent()).includes("Zügig treten");
    check(card === run && run === !on, `Intervalle: Karte ${card}, Training ${run}, eigener Plan ${on}`); await p.done();
  }
  // Alte Trainingszeit wird übernommen
  p = await open({ sessions: [] }); await p.evaluate(() => localStorage.setItem("drill-ics", "06:30")); await p.reload(); await p.waitForTimeout(100);
  check((await p.state()).fast.time === "06:30" && await p.evaluate(() => localStorage.getItem("drill-ics")) === null, "Alte Uhrzeit verloren"); await p.done();
}

// Kurzprogramm, Startphase und Ausblick
async function outlook() {
  const S = (id, date, x = {}) => ({ id: "s" + id, date, type: "U", week: 0, day: 0, unit: "u1", name: "O", min: 20, reps: { glat: 30 }, pin: { glat: 5 }, ...x });
  const heavy = { weight: 120, height: 180, gym: true, joints: ["knie"] }, own = U([it("glat")]);
  let p = await open({ profile: profile(heavy), own });
  check((await p.text("#startcard")).includes("Dein Start"), "Startkarte fehlt vor der ersten Einheit");
  await p.click('[data-start="K"]'); let t = await p.locator("#v-training").textContent();
  check(t.includes("Kurz und locker") === false && t.includes("Glute Bridge") && !/Kniebeugen|Box-Squats/.test(t), "Kurzprogramm passt nicht zum Knie");
  await p.click("#done"); while (await p.locator("#done,#skip").count()) await p.locator("#done,#skip").first().click();
  t = await p.text("#v-training"); check(t.includes("Kurz, aber gemacht"), "Abschluss fehlt"); await p.click('[data-pain="7"]');
  const s = (await p.state()).sessions; check(s.length === 1 && s[0].type === "K" && s[0].kcal >= 0, "Kurzprogramm falsch gespeichert");
  await p.click("text=Fertig"); await p.waitForSelector("#startcard");
  t = await p.text("#startcard"); check(t.includes("Startwoche 1 von 4") && t.includes("1 von 1"), "Startwoche falsch: " + t);
  check(await p.locator('#v-heute [data-start="K"]').count() === 0, "Kurzprogramm wird nach dem Training noch angeboten"); await p.shot("start");
  await p.goto(URL_ + "#training"); await p.click('[data-tf="prog"]'); check(!/Glute Bridge/.test(await p.locator('.card:has([data-start="K"])').textContent()), "Beine im Kurzprogramm trotz Knieschmerz");
  await p.goto(URL_ + "#ausblick"); await p.waitForTimeout(100); t = await p.text("#v-ausblick");
  check(t.includes("4 bis 10 kg weniger") && t.includes("110 bis 116") && t.includes("bis zu 16 kg") && t.includes("nur ein Tag"), "Gewichtsspanne falsch: " + t); await p.shot("ausblick");
  const f = p.waitForEvent("download"); await p.goto(URL_ + "#fortschritt"); await p.click("#exp"); check(JSON.parse(await readFile(await (await f).path(), "utf8")).sessions[0].type === "K", "Backup ohne Kurzprogramm"); await p.done();
  // Freitag angefangen: Montag ist noch Startwoche 1. Nach vier Wochen ist die Karte weg
  for (const [d, want] of [["2027-01-01", "1 von 4"], ["2026-12-31", "2 von 4"], ["2026-12-14", "4 von 4"], ["2026-12-07", ""]]) {
    p = await open({ profile: profile(heavy), own, sessions: [S(1, d)] });
    check(want ? (await p.text("#startcard")).includes("Startwoche " + want) : await p.locator("#startcard").count() === 0, `Start am ${d}: ${want || "keine Karte"} erwartet`); await p.done();
  }
  const out = async (body, x = {}) => { const q = await open({ profile: profile(body), own, ...x }, "ausblick"); const r = await q.text("#v-ausblick"); check(!/undefined|NaN|Infinity/.test(r), "Ausblick kaputt: " + r); await q.done(); return r; };
  check((await out({ weight: 65, height: 170 })).includes("muss nicht runter"), "Abnehmprognose bei Normalgewicht");
  check((await out({ weight: 74, height: 170 })).includes("72 bis"), "Prognose unter BMI 25");
  check((await out({ weight: 100, height: 170, age: 16 })).includes("Unter 18"), "Abnehmprognose unter 18");
  check((await out({})).includes("Profil öffnen"), "Hinweis auf fehlendes Profil fehlt");
  const st = async d => (await out(heavy, { sessions: [S(1, d), S(2, "2027-01-02")] })); // 21 kg am Latzug
  check((await st("2026-12-30")).match(/Latzug\s+21 kg.*?26 bis 30 kg/s), "Kraftspanne falsch");
  check((await st("2026-01-02")).includes("trainierst schon länger"), "Einsteigerwerte nach einem Jahr");
  // Mit Test im automatischen Plan, Desktop
  const v = { push: 12, pull: 8, sit: 20, plank: 0, burp: 30 };
  p = await open({ profile: { ...profile({ weight: 90, height: 180 }), start: "2027-01-04", updated: "2027-01-04", base: v }, tests: [{ id: "t1", date: "2027-01-04", ...v }] }, "heute", 1366);
  await p.locator('#v-heute [data-start="K"]').waitFor(); await p.click('#startcard [data-go="ausblick"]'); await p.waitForSelector("#out-k table");
  t = await p.text("#out-k"); check(t.includes("5 bis 15 s") && t.includes("14 bis 17") && !/NaN/.test(t), "Testprognose falsch: " + t); await p.shot("ausblick-desktop"); await p.done();
}

// Startseite und Tracker
async function tracker() {
  const day = { protein: { "2027-01-03": 90 }, water: { "2027-01-03": 1200 } };
  let p = await open({ profile: profile({ weight: 90, height: 180, bike: true }), own: U([it("wpush"), it("bug")]), ...day }), t = await p.text("#trk");
  check(/0 g\s+von 135 g/.test(t) && /0,0 l\s+von 2,0 l/.test(t), "Kacheln falsch: " + t); // Montag ist Trainingstag: 1,5 + 0,5 l
  await p.click('#trk [data-item="w250"]'); check(/0,25 l/.test(await p.text("#trk")), "+250 ml zählt nicht"); await p.evaluate(() => { document.querySelector("#v-heute .exs").open = false; scrollTo(0, 0); }); await p.shot("dashboard");
  const top = await p.locator("#trk").evaluate(e => e.getBoundingClientRect().top); check(top < 844, "Tracker am Handy erst nach dem Scrollen: " + top);
  await p.click('#trk [data-go="tracker"] >> nth=0'); await p.waitForSelector("#t-eat");
  await p.click('[data-item="shake"]'); await p.click('[data-item="quark"]'); await p.click("#moreeat summary"); await p.click('[data-item="tofu"]');
  check(await p.isVisible('[data-item="linsen"]'), "Liste klappt beim Eintragen zu"); await p.click('[data-item="milch"]');
  await p.fill("#g-own", "11"); await p.press("#g-own", "Enter");
  let s = await p.state(); check(s.protein["2027-01-04"] === 24 + 30 + 18 + 8 + 11 && s.water["2027-01-04"] === 250 + 300 + 250, "Summen falsch: " + JSON.stringify([s.protein, s.water]));
  await p.shot("tracker"); await p.click('[aria-label="Protein-Shake entfernen"]');
  s = await p.state(); check(s.protein["2027-01-04"] === 67 && s.water["2027-01-04"] === 500 && s.items.l.length === 5, "Zurücknehmen falsch");
  await p.click('[data-wgoal="2000"]'); check((await p.text("#t-drink")).includes("0,5 von 2,5 l"), "Trinkziel falsch");
  check(await p.locator("#pchart rect").count() === 7 && (await p.locator("#pchart").textContent()).includes("90"), "Wochendiagramm falsch");
  // Backup nimmt alles mit
  await p.goto(URL_ + "#fortschritt"); const [d] = await Promise.all([p.waitForEvent("download"), p.click("#exp")]), file = await d.path();
  const q = await open(null, "fortschritt"); await q.setInputFiles("#imp", file); await q.waitForFunction(() => document.querySelector("#impmsg")?.textContent.includes("Importiert"));
  s = await q.state(); check(s.water["2027-01-04"] === 500 && s.water["2027-01-03"] === 1200 && s.wgoal === 2000 && s.protein["2027-01-04"] === 67, "Backup verliert Tracker"); await q.done();
  // Neuer Tag: Zähler auf null, auch ohne Neuladen
  await p.goto(URL_ + "#heute"); await p.clock.setFixedTime(new Date(2027, 0, 5, 8)); await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p.waitForTimeout(100);
  t = await p.text("#trk"); check(/0 g\s+von/.test(t) && /0,0 l\s+von 2,0 l/.test(t), "Neuer Tag zeigt alte Werte: " + t);
  await p.goto(URL_ + "#tracker"); check((await p.text("#t-list")).includes("Noch nichts"), "Einträge von gestern stehen noch da"); await p.done();
  // Fasten: Kachel läuft mit, Wasser stört nicht, Essen schon
  p = await open({ profile: profile({ weight: 90, height: 180 }), own: U([it("wpush")]), fast: { on: true, plan: 14, log: [], time: "18:00" } });
  await p.click('#trk [data-f="start"]'); await p.clock.fastForward(3_600_000); await p.waitForTimeout(100); check((await p.text("#trk")).includes("1:00 h"), "Fastenkachel steht: " + await p.text("#trk"));
  await p.click('#trk [data-item="w250"]'); check(await p.locator("#msg").isHidden(), "Wasser soll das Fasten nicht beenden");
  await p.goto(URL_ + "#tracker"); await p.click('[data-item="eier"]'); check((await p.text("#msg")).includes("Fasten vorbei"), "Hinweis beim Essen fehlt"); await p.done();
  // Unter 18: kein Fasten, dafür Trainingsminuten. Desktop mit automatischem Plan
  const v = { push: 12, pull: 8, sit: 20, plank: 30, burp: 30 };
  p = await open({ profile: { ...profile({ weight: 60, height: 170, age: 16 }), start: "2027-01-04", updated: "2027-01-04", base: v } }, "heute", 1366);
  check((await p.text("#trk")).includes("diese Woche") && !(await p.text("#trk")).includes("Fasten"), "Fastenkachel trotz Sperre"); await p.shot("dashboard-desktop");
  await p.goto(URL_ + "#fortschritt"); await p.click('#v-fortschritt [data-pw="3"]'); await p.waitForSelector("#wsel"); check((await p.text("#v-plan h2")) === "WOCHE 3", "Programmkarte öffnet die Woche nicht"); await p.done();
}

// Vorlagen: passend zum Profil, planbar, kopierbar, sichern
async function templates() {
  const base = { push: 12, pull: 8, sit: 20, plank: 30, burp: 30 }, auto = b => ({ ...profile(b), start: "2027-01-04", updated: "2027-01-04", base });
  const cards = async p => p.evaluate(() => [...document.querySelectorAll("#v-training [data-start]")].map(b => [b.dataset.start, b.closest(".card").textContent]));
  const allCards = async p => { const l = []; for (const k of ["prog", "gym", "cardio", "frei", "sitz"]) { await p.click(`[data-tf="${k}"]`); l.push(...await cards(p)); } return l; };
  const count = async (body, extra = {}) => { const p = await open({ profile: profile(body), ...extra }, "training"); const c = await allCards(p); check(!c.some(x => /undefined|NaN/.test(x[1])), "Vorlage kaputt"); await p.done(); return c; };
  const G = { weight: 90, height: 180, gym: true }, st = c => c.filter(x => /^v/.test(x[0]));
  const [fit, knee, noLow, shoulder, all, off] = await Promise.all([count(G), count({ ...G, joints: ["knie"] }), count({ ...G, gymLow: false }), count({ ...G, joints: ["schulter"] }), count({ ...G, joints: ["knie", "schulter", "hand", "ruecken"], weight: 120, bikeMax: 100 }), count({ weight: 90, height: 180 })]);
  check(st(fit).length === 19, "19 Vorlagen erwartet, " + st(fit).length); check(st(off).length === 12, "Ohne Station 12 Vorlagen erwartet, " + st(off).length);
  const has = (c, re) => st(c).filter(x => re.test(x[1])).map(x => x[0]).join();
  check(!has(knee, /Beinstrecker|Beinbeuger|Kniebeugen|Hampelmann|Ausfallschritte/), "Knie: " + has(knee, /Beinstrecker|Beinbeuger|Kniebeugen|Hampelmann/));
  check(!has(noLow, /Rudern sitzend|Kickback|Durchziehen|Bizeps-Curl|Curl am Pult|Seitheben/), "Unterer Seilzug abgewählt, Vorlage nutzt ihn: " + has(noLow, /Rudern sitzend|Kickback|Durchziehen|Bizeps-Curl|Curl am Pult|Seitheben/));
  check(!has(shoulder, /Brustpresse|Latzug|Butterfly|Face Pull/), "Schulter wird belastet");
  check(!has(all, /X-Bike|Beinstrecker|Brustpresse|Crunch|Holzhacker/) && /Zügig gehen/.test(all.find(x => x[0] === "vint")[1]), "Alle Gelenke: unpassende Übung");
  const hurt = await count({ ...G, joints: ["knie"] }, { sessions: [{ id: "s1", date: "2027-01-03", type: "A", week: 1, day: 6, min: 20, reps: { push: 10 }, pain: 7 }] });
  check(!has(hurt, /Glute Bridge|Kickback|Knieheben|Zügig treten|Beinheben/), "Knieschmerz: " + has(hurt, /Glute Bridge|Kickback|Knieheben|Zügig treten|Beinheben/));
  // Filter, Kopie anpassen
  let p = await open({ profile: profile(G) }, "training"); await p.click('[data-tf="cardio"]'); check((await cards(p)).length === 5, "Filter Cardio falsch");
  await p.click('[data-tf="gym"]'); await p.shot("vorlagen"); await p.click('[data-copy="voben"]'); await p.waitForSelector("#u-name"); await p.fill("#i-s-0", "5"); await p.press("#i-s-0", "Tab");
  let o = (await p.state()).own; check(o.units.length === 1 && o.units[0].items[0].sets === 5 && o.units[0].name === "Oberkörper", "Kopie falsch");
  // Musterwoche, Vorlage auf einen Tag legen, Intervalle starten
  await p.goto(URL_ + "#plan"); await p.click("#v-plan [data-own=on]").catch(() => {}); if (!(await p.state()).own.on) { await p.goto(URL_ + "#heute"); await p.click('[data-own="on"]'); }
  await p.waitForSelector("[data-week3]"); await p.click("[data-week3]"); check((await p.state()).own.days.join() === "vganza,,vlocker,,vganzb,,", "Musterwoche falsch"); await p.shot("musterwoche");
  await p.selectOption("#day-0", "vint"); await p.goto(URL_ + "#heute"); await p.waitForTimeout(100); check((await p.text("#v-heute")).includes("INTERVALLE 1 ZU 2"), "Vorlage fehlt auf Heute");
  await p.click('#v-heute [data-start="vint"]'); await p.click("#go"); await p.clock.fastForward(301_000); await p.waitForTimeout(400);
  check((await p.text(".drill .ex")).includes("Zügig treten") && await p.isVisible("#pause"), "Intervall startet nicht von selbst"); await p.click("#end"); await p.waitForTimeout(100);
  const s = (await p.state()).sessions[0]; check(s.unit === "vint" && s.week === 0 && s.reps.bike >= 300, "Einheit falsch gespeichert: " + JSON.stringify(s));
  await p.goto(URL_ + "#heute"); await p.waitForTimeout(100); check((await p.text("#v-heute")).includes("Erledigt"), "Vorlage gilt nicht als erledigt");
  await p.goto(URL_ + "#fortschritt"); const [d] = await Promise.all([p.waitForEvent("download"), p.click("#exp")]), file = await d.path();
  const q = await open(null, "fortschritt"); await q.setInputFiles("#imp", file); await q.waitForFunction(() => document.querySelector("#impmsg")?.textContent.includes("Importiert"));
  const r = await q.state(); check(r.own.days[0] === "vint" && r.sessions[0].name === "Intervalle 1 zu 2", "Backup verliert Vorlagen"); await q.done(); await p.done();
  // Automatischer Plan: Krafttag an der Station, passende Vorlage ersetzt den Tag, unpassende nicht
  for (const [id, week] of [["vganza", 1], ["vlocker", 0]]) {
    p = await open({ profile: auto(G) }); const t = await p.text("#v-heute .order"); check(/Brustpresse/.test(t) && /Latzug/.test(t) && /Rudern sitzend/.test(t) && !/Liegestütze/.test(t), "Krafttag nutzt die Station nicht: " + t);
    await p.goto(URL_ + "#training"); await p.click(`[data-tf="${id === "vlocker" ? "cardio" : "gym"}"]`); await p.click(`[data-start="${id}"]`); await p.waitForSelector(".drill"); await p.click("#go"); await p.clock.fastForward(60_000); await p.waitForTimeout(300);
    if (id === "vganza") { await p.click("#done"); await p.click("#done"); } await p.click("#end"); await p.waitForTimeout(100);
    const x = (await p.state()).sessions; check(x?.length === 1 && x[0].week === week, `${id}: Woche ${week} erwartet`); await p.done();
  }
}

// 3 oder 5 Tage pro Woche
async function fiveDays() {
  const base = { push: 12, pull: 8, sit: 20, plank: 30, burp: 30 }, body = { weight: 120, height: 180, gym: true };
  const auto = b => ({ ...profile({ ...body, ...b }), start: "2027-01-04", updated: "2027-01-04", base });
  let p = await open({ profile: auto(), sessions: [] }, "ausblick"), t = await p.text("#out-5");
  check(/−4 bis −10 kg\s+−5 bis −11 kg/.test(t) && /27 bis 39 min\s+33 bis 45 min/.test(t) && t.includes("Fang mit drei Tagen an"), "Vergleich falsch: " + t); await p.shot("fuenf");
  check((await p.text("#out-w")).includes("4 bis 10 kg"), "Drei Tage sind nicht Standard"); await p.click('[data-d5="1"]'); check((await p.text("#out-w")).includes("5 bis 11 kg") && (await p.text("#out-c")).includes("45 Minuten"), "Umschalten wirkt nicht");
  await p.click('[data-five="on"]'); await p.waitForSelector("#wsel"); const types = () => p.locator("#v-plan .ty").allInnerTexts();
  const norm = async () => (await types()).map(x => x.toLowerCase()).join();
  check(await norm() === "kraft,ausdauer,zirkel,ausdauer,pyramide,ruhe,ruhe", "Fünf Tage im Plan falsch: " + await norm());
  await p.selectOption("#wsel", "3"); const thu = await p.locator("#v-plan .pd >> nth=3").textContent(), tue = await p.locator("#v-plan .pd >> nth=1").textContent(); check(!thu.includes("Zügig") && tue.includes("Zügig"), "Intervalle am Donnerstag");
  await p.selectOption("#wsel", "4"); check(await norm() === "kraft,ausdauer,zirkel,ruhe,ruhe,test,ruhe", "Testwoche falsch: " + await norm());
  await p.goto(URL_ + "#profil"); check(await p.inputValue("#p-five") === "1", "Auswahl fehlt im Profil"); await p.click("text=Speichern und Plan anpassen"); check((await p.state()).profile.body.five === true, "Profil verliert die fünf Tage");
  await p.goto(URL_ + "#ausblick"); await p.click('[data-five="off"]'); check(!(await p.state()).profile.body.five, "Zurück auf 4 Tage geht nicht"); await p.done();
  // Eigener Plan: nur nach Rückfrage ersetzen, kein Krafttag direkt nach dem anderen
  p = await open({ profile: profile(body), own: U([it("glat")]) }, "ausblick"); await p.click('[data-five="on"]'); check((await p.state()).own.days[0] === "u1", "Woche ohne Rückfrage ersetzt");
  await p.click('[data-five="on"]'); check((await p.state()).own.days.join() === "vganza,vlocker,vganzb,vlocker,vganza,,", "Fünf-Tage-Woche falsch"); await p.waitForSelector("#day-0"); check(!(await p.text("#v-plan")).includes("48 Stunden"), "Zu wenig Pause"); await p.done();
  // Vier von vier Einheiten bleiben auch nach dem Wechsel eine volle Woche
  const done = ["2026-12-28", "2026-12-29", "2026-12-30", "2027-01-01"].map((d, i) => ({ id: "s" + i, date: d, type: "ALBC"[i], week: 1, day: [0, 1, 2, 4][i], min: 20, reps: { push: 5 } }));
  p = await open({ profile: { ...auto({ five: true }), start: "2026-12-28" }, sessions: done }, "fortschritt"); check(await p.locator('.badge.on:has-text("Woche komplett")').count() === 1, "Abzeichen geht durch den Wechsel verloren"); await p.done();
  p = await open({ profile: profile({ weight: 62, height: 170 }), own: U([it("bug")]) }, "ausblick"); t = await p.text("#out-5"); check(!t.includes("kg") && !/NaN|undefined/.test(t), "Abnehmvergleich bei Normalgewicht"); await p.done();
}

// Bewegung außerhalb der App nachtragen
async function moves() {
  const base = { push: 12, pull: 8, sit: 20, plank: 30, burp: 30 }, auto = { ...profile({ weight: 90, height: 180 }), start: "2026-12-28", updated: "2026-12-28", base };
  let p = await open({ profile: auto }); await p.click('#trk [data-to="m-kcal"]'); await p.waitForSelector("#t-move");
  check(await p.evaluate(() => document.activeElement.id) === "m-kcal", "Feld nicht angesprungen");
  await p.click("#t-move form button"); check((await p.text("#msg")).includes("Kalorien oder Minuten"), "Leerer Eintrag geht durch");
  await p.selectOption("#m-kind", "cross"); await p.fill("#m-kcal", "122.5"); await p.click("#t-move form button"); await p.waitForTimeout(100);
  let s = (await p.state()).sessions; check(s.length === 1 && s[0].kcal === 122.5 && s[0].name === "Crosstrainer" && s[0].week === 0, "Eintrag falsch (Montag ist Krafttag): " + JSON.stringify(s));
  check(!(await p.text("#t-move .list")).includes("≈"), "Gerätewert als Schätzung angezeigt"); check((await p.text("#t-move")).includes("122,5 kcal heute") && !(await p.text("#t-move")).includes("0 min"), "Anzeige falsch"); await p.shot("bewegung");
  // Dienstag letzter Woche war Ausdauertag: 20 Minuten X-Bike ohne kcal
  await p.selectOption("#m-kind", "bike"); await p.fill("#m-date", "2026-12-29"); await p.fill("#m-min", "20"); await p.press("#m-min", "Enter"); await p.waitForTimeout(100);
  s = (await p.state()).sessions; check(s[1].kcal === 150 && s[1].week === 1 && s[1].day === 1 && s[1].est === 1 && s[1].reps.bike === 1200, "Nachtrag falsch: " + JSON.stringify(s[1]));
  await p.goto(URL_ + "#heute"); await p.waitForTimeout(100); check(/122,5 kcal/.test(await p.text("#trk")), "Kachel falsch"); await p.shot("bewegung-start");
  await p.goto(URL_ + "#fortschritt"); await p.waitForTimeout(100); const t = await p.text("#v-fortschritt"); check(/Crosstrainer/.test(t) && t.indexOf("Crosstrainer") < t.indexOf("29.12. · X-Bike") && !/NaN|undefined/.test(t), "Verlauf falsch");
  const [d] = await Promise.all([p.waitForEvent("download"), p.click("#exp")]), file = await d.path(), q = await open(null, "fortschritt"); await q.setInputFiles("#imp", file); await q.waitForFunction(() => document.querySelector("#impmsg")?.textContent.includes("Importiert"));
  s = (await q.state()).sessions; check(s[0].kcal === 122.5 && s[0].name === "Crosstrainer", "Backup verliert Bewegung"); await q.done();
  await p.goto(URL_ + "#tracker"); await p.click("#t-move [data-del]"); await p.click("#t-move [data-del]"); check((await p.state()).sessions.length === 1 && (await p.text("#t-move")).includes("0 kcal heute"), "Löschen falsch"); await p.done();
}

// Einstufungstest: Anleitung, Uhr und Signale
async function testGuide() {
  for (const width of [390, 1366]) {
    const p = await open({ profile: profile({ weight: 120, height: 180, joints: ["knie"] }) }, "test", width);
    await p.evaluate(() => { window.__f = []; const o = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function () { window.__f.push(this.frequency.value); return o.call(this); }; });
    const beeps = async () => p.evaluate(() => window.__f.splice(0)), t = await p.text("#v-test"), sec = async n => { await p.clock.runFor(n * 1000); };
    check(/2 Minuten Zeit/.test(t) && /Ohne Zeitlimit, am Stück/.test(t) && /So lange du kannst/.test(t) && /ab 20 kommt die nächste/.test(t) && /schwächeren ein/.test(t) && /Nichts da\? Dann an die Wand/.test(t) && !/undefined|NaN/.test(t), "Anleitung unvollständig: " + t);
    check(await p.locator("[data-tt]").count() === 5, "Nicht jede Übung hat einen Startknopf"); await p.shot("test-" + width);
    // Dead Bug: 5 s bereit machen, 2 Minuten, Schlusston
    await p.click('[data-tt="sit"]'); check((await p.text("#tlab")).includes("Bereit machen"), "Vorbereitung fehlt"); await sec(5.3);
    check((await beeps()).includes(1100) && /^(2:00|1:5\d)$/.test(await p.text("#tclk")), "Startsignal fehlt: " + await p.text("#tclk")); if (SHOTS) await p.screenshot({ path: `${SHOTS}/own-testuhr-${width}.png` });
    await sec(118); check((await beeps()).filter(x => x === 880).length === 2, "Halbzeit oder 10-Sekunden-Signal fehlt"); await sec(4);
    check((await beeps()).filter(x => x === 990).length === 3 && (await p.text("#tclk")) === "Zeit um", "Schlusssignal fehlt"); check(await p.evaluate(() => document.activeElement.id) === "t-sit", "Feld nicht angesprungen");
    await p.fill("#t-sit", "18");
    // Pause, dann Stoppuhr mit der Leertaste stoppen
    await p.click('[data-trest="plank"]'); await sec(181); await sec(1); check((await p.text("#tmsg")).includes("Weiter mit") && await p.evaluate(() => document.activeElement.dataset.tt) === "plank", "Pause führt nicht weiter");
    await p.click('[data-tt="plank"]'); await sec(5.3); await sec(42); await p.keyboard.press("Space"); const v = +await p.inputValue("#t-plank"); check(v >= 41 && v <= 43, "Stoppuhr trägt falsch ein: " + v);
    // Abbrechen beim Bereitmachen trägt nichts ein, Eingaben bleiben
    await p.click('[data-tt="push"]'); await sec(2); await p.click("#tstop"); check(await p.locator("#tbox").isHidden() && await p.inputValue("#t-push") === "" && await p.inputValue("#t-sit") === "18", "Abbrechen falsch");
    await p.click('[data-tt="push"]'); await sec(5.3); await sec(20); await p.click("#tstop"); await p.fill("#t-push", "12"); await p.fill("#t-pull", "5"); await p.fill("#t-burp", "40");
    await p.click("text=Speichern und Plan berechnen"); await p.waitForSelector("#v-heute .exs"); check((await p.state()).tests[0].sit === 18, "Test nicht gespeichert"); await p.done();
  }
}

// Fastenphasen, Signale, Kalenderwecker und Mitteilung
async function fastPhases() {
  const p = await open({ profile: { ...profile({ weight: 90, height: 180 }), start: "2027-01-04", updated: "2027-01-04", base: { push: 12, pull: 8, sit: 20, plank: 30, burp: 30 } }, fast: { on: true, plan: 16, time: "18:00", cur: null, log: [] } }, "fasten");
  await p.evaluate(() => {
    window.__f = []; const o = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function () { window.__f.push(this.frequency.value); return o.call(this); };
    window.__n = []; Notification.requestPermission = async () => "granted"; Object.defineProperty(Notification, "permission", { get: () => "granted" });
    navigator.serviceWorker.getRegistration = async () => ({ showNotification: async (t, x) => { window.__n.push([t, x]); }, getNotifications: async () => [{ close: () => window.__n.push(["zu"]) }] });
  });
  const now = () => p.text("[data-fphase] .fnow"), beeps = () => p.evaluate(() => window.__f.splice(0)), notes = () => p.evaluate(() => window.__n.splice(0)), jump = async h => { await p.clock.fastForward(h * 3600_000); await p.clock.runFor(900); await p.waitForTimeout(80); };
  await p.click('#v-fasten [data-f="start"]'); check((await now()).includes("Verdauung"), "Erste Phase fehlt");
  await p.click('[data-f="note"]'); await p.waitForTimeout(80); let n = await notes(); check(n.at(-1)[0] === "Fasten bis Di 10:00 Uhr" && n.at(-1)[1].silent && /Fettverbrennung Di 06:00/.test(n.at(-1)[1].body), "Mitteilung falsch: " + JSON.stringify(n));
  const [d] = await Promise.all([p.waitForEvent("download"), p.click('[data-f="ics"]')]), ics = await readFile(await d.path(), "utf8");
  check((ics.match(/BEGIN:VALARM/g) || []).length === 3 && ics.includes("DTSTART:20270105T060000") && ics.includes("DTSTART:20270105T100000") && ics.endsWith("END:VCALENDAR\r\n"), "Fastenwecker falsch: " + ics);
  await beeps(); await jump(4.01); check((await now()).includes("Umschalten") && (await beeps()).length >= 1, "Phase 4 h ohne Signal");
  await jump(8.01); check((await now()).includes("Das machst du toll") && (await p.text("#msg")).includes("Fettverbrennung"), "Phase 12 h fehlt"); await p.shot("fasten-phase");
  n = await notes(); check(n.at(-1)[0] === "Fettverbrennung" && !n.at(-1)[1].silent, "Phase meldet sich nicht"); await beeps();
  await jump(0.1); check((await beeps()).length === 0, "Signal kommt doppelt");
  // Beginn verschieben ist kein neues Ereignis
  await p.fill("#f-start", "2027-01-04T16:00"); await p.dispatchEvent("#f-start", "change"); await jump(0.02); check((await beeps()).length === 0 && (await now()).includes("Volle Fettverbrennung"), "Verschobener Beginn löst Signale aus");
  // Ziel erst Stunden später gesehen: Hinweis ohne Ton
  await jump(4); check((await now()).includes("Ziel erreicht") && (await beeps()).length === 0 && await p.locator('[data-f="ics"]').count() <= 1, "Spätes Ziel falsch");
  await p.goto(URL_ + "#heute"); await p.waitForTimeout(80); check((await p.text("#trk")).includes("Ziel 16 h erreicht"), "Kachel falsch");
  await p.goto(URL_ + "#fasten"); check(await p.locator('[data-f="ics"]').count() === 0, "Wecker nach dem Ziel"); await p.click('#v-fasten [data-f="stop"]'); await p.click('#v-fasten [data-f="stop"]'); await p.waitForTimeout(80);
  check((await notes()).at(-1)[0] === "zu" && (await p.state()).fast.log.length === 1, "Ende räumt die Mitteilung nicht weg"); await p.done();
}

// Jahresausblick mit Diagrammen
async function year() {
  const v = { push: 12, pull: 8, sit: 20, plank: 30, burp: 30 };
  for (const width of [390, 1366]) {
    const p = await open({ profile: { ...profile({ weight: 120, height: 180 }), start: "2027-01-04", updated: "2027-01-04", base: v }, tests: [{ id: "t1", date: "2027-01-04", ...v }] }, "ausblick", width);
    const t = await p.text("#out-y"); check(t.includes("6 bis 14 kg") && t.includes("nur etwa 1 bis 3 kg") && t.includes("17 bis 22") && t.includes("19.000 bis 25.000 kcal") && !/NaN|undefined|Infinity/.test(t), "Jahreswerte falsch: " + t);
    // Nach 3 Monaten wie die 12-Wochen-Tabelle, danach langsamer
    const m = await p.evaluate(() => [...document.querySelectorAll("#out-y table")][0].textContent); check(m.includes("Mit Essen"), "Tabelle fehlt: " + m);
    await p.locator("#ychart").scrollIntoViewIfNeeded(); const b = await p.locator("#ychart").boundingBox(); await p.mouse.move(b.x + b.width - 14, b.y + 100); check((await p.text("#ychart-r")).includes("Nach 12 Monaten: Training und Essen 106 bis 114 kg"), "Ablesen falsch: " + await p.text("#ychart-r"));
    await p.focus("#ychart"); await p.keyboard.press("ArrowLeft"); check((await p.text("#ychart-r")).includes("Nach 11 Monaten"), "Pfeiltasten gehen nicht"); await p.shot("jahr-" + width);
    if (width === 390) { await p.evaluate(() => document.documentElement.dataset.theme = "dark"); await p.shot("jahr-dunkel"); }
    await p.done();
  }
  for (const b of [{ weight: 62, height: 170 }, {}, { weight: 100, height: 170, age: 16 }]) { const p = await open({ profile: profile(b), own: U([it("bug")]) }, "ausblick"), t = await p.text("#out-y"); check(await p.locator("#ychart").count() === 0 && !/NaN|undefined/.test(t) && !/kg weniger/.test(t), "Abnehmkurve ohne Anlass: " + t); await p.done(); }
}

// Übungen im Sitzen: eigene Vorlagen, zählen nicht als Trainingstag
async function sitting() {
  const v = { push: 12, pull: 8, sit: 20, plank: 30, burp: 30 };
  const p = await open({ profile: { ...profile({ weight: 90, height: 180, joints: ["knie"] }), start: "2027-01-04", updated: "2027-01-04", base: v } });
  check((await p.text("#trk")).includes("am Schreibtisch"), "Kachel Sitzpause fehlt"); await p.click('#trk [data-start="vsitzp"]'); check(!(await p.locator("#v-training").textContent()).includes("X-Bike"), "Sitzpause mit Aufwärmen auf dem X-Bike");
  for (let i = 0; i < 60 && !(await p.locator("text=Fertig").count() && !(await p.locator("#done,#skip,#go").count())); i++) { const b = p.locator("#done,#go,#skip").first(); if (!await b.count()) break; await b.click(); await p.clock.runFor(41_000); }
  const s = (await p.state()).sessions; check(s.length === 1 && s[0].type === "S" && s[0].week === 0 && s[0].name === "Sitzpause" && s[0].reps.kext > 0, "Sitzpause falsch gespeichert: " + JSON.stringify(s));
  await p.goto(URL_ + "#heute"); await p.waitForTimeout(100); const t = await p.text("#v-heute"); check(t.includes("heute schon 1-mal") && t.includes("0/4") && t.includes("Dein Start") && await p.locator('#v-heute [data-start="A"]').count() === 1, "Sitzpause zählt als Training"); await p.shot("sitz-start");
  await p.goto(URL_ + "#training"); await p.click('[data-tf="sitz"]'); await p.shot("sitz");
  const [d] = await Promise.all([p.waitForEvent("download"), p.click("[data-sitics]")]), ics = await readFile(await d.path(), "utf8"); check((ics.match(/RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR/g) || []).length === 3 && ics.includes("DTSTART:20270105T100000"), "Erinnerungen falsch");
  await p.goto(URL_ + "#uebungen"); await p.click('[data-lib="2"]'); check(await p.locator("#libl button:visible").count() === 10, "Filter Im Sitzen falsch"); await p.shot("sitz-lib"); await p.done();
}

// Dashboard: Tagesziele, Verläufe, Schnelleingabe
async function board() {
  const v = { push: 12, pull: 8, sit: 20, plank: 30, burp: 30 }, d = i => `2027-01-0${i}`, prof = { ...profile({ weight: 90, height: 180 }), start: "2026-12-28", updated: "2026-12-28", base: v };
  const data = { profile: prof, sessions: [{ id: "s1", date: d(1), type: "C", week: 1, day: 4, min: 30, reps: { push: 40 }, kcal: 220 }, { id: "s2", date: d(4), type: "A", week: 2, day: 0, min: 30, reps: { push: 40 }, kcal: 200 }, { id: "s3", date: d(4), type: "M", name: "X-Bike", week: 0, day: 0, min: 20, reps: { bike: 1200 }, kcal: 122.5 }], weights: [{ date: "2026-12-28", kg: 91 }, { date: d(4), kg: 90 }], water: { [d(4)]: 1800 }, protein: { [d(4)]: 60 }, fast: { on: true, plan: 14, time: "18:00", cur: { start: new Date(2027, 0, 4, 5, 0).getTime(), seen: 3 }, log: [] } };
  for (const width of [320, 390, 768, 1366]) {
    const p = await open(data, "heute", width), t = await p.text(".gauges");
    check(/1\/4/.test(t) && t.includes("322,5 kcal") && t.includes("1 von 3 Tageszielen") && t.includes("offen: Eiweiß, Trinken"), "Tagesziele falsch: " + t);
    check((await p.text(".b7")).includes("323") && (await p.text(".k7")).includes("543 kcal") && await p.locator(".spark").count() === 1 && (await p.text("[data-ftile]")).includes("Fettverbrennung"), "Kacheln falsch");
    await p.click('.quick [data-item="w250"]'); check((await p.text(".gauges")).includes("2 von 3"), "Trinkziel zählt nicht"); await p.evaluate(() => { document.querySelectorAll("#v-heute .exs").forEach(d => d.open = innerWidth >= 900); document.querySelector("#msg").hidden = true; }); await p.shot("board-" + width); await p.done();
  }
}

// Android-App: Die Seite spricht mit der Brücke statt mit dem Browser
async function bridge() {
  const p = await open({ profile: { ...profile({ weight: 90, height: 180 }), start: "2027-01-04", updated: "2027-01-04", base: { push: 12, pull: 8, sit: 20, plank: 30, burp: 30 } }, fast: { on: true, plan: 16, time: "18:00", cur: null, log: [] } }, "heute");
  await p.addInitScript(() => { const l = window.__na = []; let ok = false; window.PTApp = { sync: j => l.push(["sync", JSON.parse(j)]), save: (...a) => { l.push(["save", ...a]); setTimeout(() => window.ptSaved(true)); }, say: t => l.push(["say", t]), awake: b => l.push(["awake", b]), canNotify: () => ok, askNotify: () => { ok = true; setTimeout(() => window.ptNotify(true)); } }; });
  const last = async k => p.evaluate(k => window.__na.filter(x => x[0] === k).at(-1), k), wait = () => p.clock.runFor(400);
  await p.reload(); await wait(); let [, s] = await last("sync");
  check(s.day === "2027-01-04" && s.days.length === 14 && s.days[0].train === "Kraft" && s.days[1].train === "Ausdauer" && s.days[3].train === "Ruhetag" && s.days[0].water === 2000 && s.days[3].water === 1500 && !s.done && s.fast === null, "Widget-Daten falsch: " + JSON.stringify(s));
  await p.click('.quick [data-item="w250"]'); await wait(); check((await last("sync"))[1].water === 250, "Trinken fehlt im Widget");
  await p.goto(URL_ + "#fasten"); await p.click('#v-fasten [data-f="start"]'); await p.click('[data-f="note"]'); await wait(); s = (await last("sync"))[1];
  check(s.alarm && s.fast.phases.length === 6 && s.fast.phases.at(-1).goal && s.fast.phases.at(-1).at === s.fast.end && s.fast.end - s.fast.start === 16 * 36e5, "Wecker falsch: " + JSON.stringify(s));
  check((await p.text("#v-fasten")).includes("Wecker ausschalten") && await p.locator('[data-f="ics"]').count() === 0, "Weckerkarte falsch"); await p.shot("app-fasten");
  await p.goto(URL_ + "#fortschritt"); await p.click("#exp"); await wait(); const f = await last("save"); check(f[2] === "application/json" && JSON.parse(f[3]).app === "pt-drill" && (await p.text("#msg")).includes("Backup erstellt"), "Backup in der App falsch");
  await p.goto(URL_ + "#fasten"); await p.click('#v-fasten [data-f="stop"]'); await p.click('#v-fasten [data-f="stop"]'); await wait(); check((await last("sync"))[1].fast === null, "Ende kommt nicht an"); await p.done();
}

const names = ["Einrichten", "Training", "Gewichtssperre", "Knie und Wechsel", "Frühere Fehler", "Steigerung", "Backup-Erinnerung", "Stationsübungen", "Ausblick", "Tracker", "Vorlagen", "Fünf Tage", "Bewegung", "Einstufungstest", "Fastenphasen", "Jahresausblick", "Im Sitzen", "Dashboard", "Android-Brücke"];
const res = await Promise.allSettled([setup(), train(), limit(), knee(), regress(), progress(), backup(), gym(), outlook(), tracker(), templates(), fiveDays(), moves(), testGuide(), fastPhases(), year(), sitting(), board(), bridge()]);
res.forEach((r, i) => { if (r.status === "rejected") { console.error(`${names[i]} fehlgeschlagen:`, r.reason.message); process.exitCode = 1; } });
if (errors.length) { console.error("JavaScript-Fehler:\n" + errors.join("\n")); process.exitCode = 1; }
if (!process.exitCode) console.log("Eigener Plan und Station bestanden.");
await browser.close(); server.close();
