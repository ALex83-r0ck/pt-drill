// Prüft die Testversion der App im Emulator: Brücke, Widget, Wecker bei beendeter App.
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { _android } from "playwright";

const PKG = "de.ptdrill.app.debug", CLS = "de.ptdrill.app", OUT = process.env.SHOTS || "shots-android";
const adb = (...a) => execFileSync("adb", a, { encoding: "utf8", maxBuffer: 1e8, timeout: 60000 });
const sh = c => adb("shell", c);
const check = (ok, m) => { if (!ok) throw new Error(m); console.log("ok:", m.split(":")[0]); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, m, s = 30) => { let v; for (let i = 0; i < s * 2; i++) { try { if (v = await f()) return v; } catch {} await sleep(500); } throw new Error("Zeit abgelaufen: " + m); };
const shot = async n => writeFile(`${OUT}/${n}.png`, execFileSync("adb", ["exec-out", "screencap", "-p"], { maxBuffer: 1e8, timeout: 30000 }));

// Verbindet sich frisch mit der laufenden App. Eine alte Verbindung erkennt den neuen Prozess nicht zuverlässig
let dev = null;
const attach = async () => {
  for (let i = 1; ; i++) {
    console.log("verbinde", new Date().toISOString().slice(14, 19));
    try { if (dev) await Promise.race([dev.close().catch(() => {}), sleep(5000)]); [dev] = await _android.devices(); const p = await (await dev.webView({ pkg: PKG }, { timeout: 20000 })).page(); p.setDefaultTimeout(20000); return p; }
    catch (e) { console.log(`Verbindung ${i} fehlgeschlagen: ${e.message.split("\n")[0]} | Prozess: ${sh(`ps -A | grep ptdrill || true`).trim()} | Sockets: ${sh("grep -o webview_devtools.* /proc/net/unix || true").trim()}`); if (i === 3) throw e; }
  }
};
const kill = async () => { console.log("beende App", new Date().toISOString().slice(14, 19)); sh("input keyevent KEYCODE_HOME"); await sleep(1500); sh(`run-as ${PKG} kill -9 $(pidof ${PKG})`); await sleep(1000); };

await mkdir(OUT, { recursive: true });
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript", webmanifest: "application/manifest+json", png: "image/png", css: "text/css", woff2: "font/woff2" };
const srv = createServer(async (q, r) => {
  const f = new URL(q.url, "http://x").pathname.replace(/^\/$/, "/index.html").slice(1);
  try { if (f.includes("..")) throw 0; r.writeHead(200, { "content-type": TYPES[f.split(".").pop()] || "application/octet-stream" }).end(await readFile(new URL("../../" + f, import.meta.url))); } catch { r.writeHead(404).end(); }
}).listen(8123);

let failed = null;
try {
  adb("reverse", "tcp:8123", "tcp:8123"); adb("install", "-r", process.argv[2]); sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`); adb("logcat", "-c");
  sh(`am start -n ${PKG}/${CLS}.MainActivity`);
  const page = await attach();
  await page.waitForSelector("#v-heute .brief"); check(await page.evaluate(() => typeof PTApp.sync === "function" && document.documentElement.classList.contains("app")), "Brücke vorhanden");
  // 12-Stunden-Fasten, dessen Ziel in 25 Sekunden erreicht ist
  const goal = await page.evaluate(() => {
    const now = Date.now(), d = new Date(), t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    localStorage.setItem("drill-v1", JSON.stringify({ profile: { kind: "profile", body: { joints: [], weight: 90, height: 180, age: 45 } }, tests: [], sessions: [{ id: "s1", date: t, type: "M", name: "Crosstrainer", week: 0, day: 0, min: 0, reps: {}, kcal: 122.5 }], weights: [], protein: { [t]: 60 }, water: { [t]: 1000 }, fast: { on: true, plan: 12, time: "18:00", note: true, cur: { start: now - 12 * 36e5 + 40000, seen: 2 }, log: [] }, own: { on: true, units: [{ id: "u1", name: "Rücken und Bauch", mix: false, items: [{ e: "bug", sets: 3, v: 10, rest: 60 }] }], days: Array(7).fill("u1") } }));
    location.reload(); return now + 40000;
  });
  const state = await until(() => { const m = sh(`run-as ${PKG} cat shared_prefs/state.xml`); return m.includes("Crosstrainer") || m.includes("Rücken und Bauch") ? m : null; }, "Stand kommt nicht im Handy an");
  check(/&quot;kcal&quot;:122.5/.test(state) && /&quot;protein&quot;:60/.test(state), "Widget-Daten: " + state);
  await until(() => /RTC_WAKEUP[^\n]*de\.ptdrill\.app\.debug/.test(sh("dumpsys alarm")), "Kein Wecker gestellt", 15); console.log("ok: Wecker gestellt");
  await until(() => sh("dumpsys notification --noredact").includes("Fasten bis"), "Laufende Mitteilung fehlt"); await shot("app");
  sh(`am start -n ${PKG}/${CLS}.PreviewActivity`); await sleep(1500); await shot("widget");
  // App beenden wie das System es tut. Der Wecker muss trotzdem auslösen
  await kill();
  const alive = (() => { try { return sh(`pidof ${PKG}`).trim(); } catch { return ""; } })(); check(!alive, "App ist beendet: " + alive); check(Date.now() < goal, "Zeitplan: Test war zu langsam, Ziel schon vorbei");
  await until(() => sh("dumpsys notification --noredact").includes("Ziel erreicht"), "Wecker löst bei beendeter App nicht aus", 45);
  console.log(`ok: Wecker nach ${Math.round((Date.now() - goal) / 1000)} s`); sh("cmd statusbar expand-notifications"); await sleep(4000); await shot("mitteilung"); sh("cmd statusbar collapse");
  // Tipp auf Fasten öffnet die richtige Seite, auch wenn die App vorher beendet war. Mehrmals, weil es auf den Zeitpunkt ankommt
  let p2;
  for (let i = 1; i <= 4; i++) {
    if (i > 1) await kill();
    sh(`am start -n ${PKG}/${CLS}.MainActivity --es page fasten`); p2 = await attach(); await p2.waitForSelector("#v-fasten [data-fdial]");
    check((await p2.locator("#v-fasten").innerText()).includes("Wecker ausschalten"), "Fastenseite öffnet, Durchgang " + i);
  }
  await shot("fasten");
  // Offline: Server weg, Seite kommt aus dem Speicher
  await until(() => p2.evaluate(async () => !!(await caches.match("index.html"))), "Offline-Speicher fehlt"); srv.close(); srv.closeAllConnections(); sh(`am force-stop ${PKG}`); await sleep(1500); sh(`am start -n ${PKG}/${CLS}.MainActivity`);
  const p3 = await attach(); await p3.waitForSelector("#v-heute .gauges"); check((await p3.locator(".gauges").innerText()).includes("122,5"), "Offline-Start mit Daten"); await shot("offline");
} catch (e) { failed = e; try { await shot("fehler"); } catch {} }
const log = adb("logcat", "-d", "-v", "brief"); await writeFile(`${OUT}/logcat.txt`, log);
const crash = log.split("\n").filter(l => /FATAL EXCEPTION|E\/AndroidRuntime.*ptdrill/.test(l));
if (failed || crash.length) { console.error(failed || "Absturz", crash.slice(0, 5).join("\n")); console.error(log.split("\n").filter(l => /ptdrill|AndroidRuntime|WebViewFactory|cr_/.test(l)).slice(-40).join("\n").slice(0, 12000)); process.exit(1); }
console.log("App-Test bestanden."); process.exit(0);
