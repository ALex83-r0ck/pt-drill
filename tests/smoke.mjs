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

const knee = true;
// noChair: ohne Stuhl, mit Rucksack. Sonst: Stuhl ja, kein Tisch, kein Rucksack
async function run(name, viewport, { noChair = false } = {}) {
  const ctx = await browser.newContext({ viewport });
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
  if (noChair) { await p.uncheck("#p-chair"); await p.check("#p-pack"); }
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
  check(!today.includes("Tisch"), "Ohne Tisch darf kein Rudern am Tisch im Plan sein");
  check(today.includes(noChair ? "Rucksack-Rudern" : "Rudern im Türrahmen"), "Rücken-Alternative fehlt");
  await shot("4-heute");

  step = `${name} Übungsdialog`;
  await p.click("#v-heute .order button >> nth=0").catch(() => {});
  if (await p.isVisible("#exd")) { await shot("5-dialog"); await p.click("#exd-x"); }

  step = `${name} Training`;
  await p.goto(URL_ + "#training");
  const pick = await p.textContent("#v-training");
  if (noChair) check(!pick.includes("Stuhl") && pick.includes("Enge Liegestütze"), "Ohne Stuhl: Stuhl-Übungen im Plan");
  else check(pick.includes("Stuhl-Dips"), "Mit Stuhl fehlen die Stuhl-Dips");
  await p.click('#v-training [data-start="B"]');
  await p.waitForSelector(".drill .anim");
  await shot("6-training");
  check((await p.textContent(".drill .ex")).includes("Aufwärmen"), "Aufwärmen fehlt am Anfang");
  await p.click("#done"); await p.waitForTimeout(150); // Aufwärmen fertig
  if (knee) check((await p.textContent(".drill .ex")).includes("Schattenboxen"), "Knie: Kondition sollte Schattenboxen sein");
  await p.click("#done"); await p.waitForTimeout(150);
  check(await p.isVisible("#skip"), "Pause nach dem Satz fehlt");
  await p.click("#end"); await p.waitForTimeout(200);
  check((await p.textContent("#v-training")).includes("Einheit abgeschlossen"), "Abschluss fehlt");
  await shot("7-fertig");
  check(await p.isVisible("[data-pain]"), "Gelenk-Check fehlt");
  await p.click('[data-pain="7"]'); await p.waitForTimeout(150);
  await p.goto(URL_ + "#plan"); await p.goto(URL_ + "#heute"); await p.waitForTimeout(150);
  check((await p.textContent("#v-heute")).includes("schmerzhaft"), "Knie-Hinweis nach Schmerz fehlt");

  step = `${name} Seiten`;
  step = `${name} Kalender`;
  await p.goto(URL_ + "#profil"); await p.waitForTimeout(150);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#ics")]);
  const ics = await readFile(await dl.path(), "utf8");
  check(ics.startsWith("BEGIN:VCALENDAR") && ics.includes("BEGIN:VALARM"), "Kalenderdatei kaputt");
  check(ics.split("\r\n").every(l => Buffer.byteLength(l) <= 75), "Kalenderzeile länger als 75 Byte");
  check(!/Kniebeugen|Burpees/.test(ics.replace(/\r\n /g, "")), "Kalender enthält Knie-Übungen");

  step = `${name} Seiten`;
  for (const r of ["plan", "fortschritt", "uebungen", "profil"]) {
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

try {
  await run("mobil", { width: 390, height: 844 });
  await run("desktop", { width: 1366, height: 860 });
  await run("breit", { width: 1920, height: 1000 }, { noChair: true });
  check(errors.length === 0, "JavaScript-Fehler:\n" + errors.join("\n"));
  console.log("Smoke test bestanden.");
} catch (e) {
  console.error("Smoke test fehlgeschlagen:", e.message);
  if (errors.length) console.error(errors.join("\n"));
  process.exitCode = 1;
} finally {
  await browser.close(); server.close();
}
