// Real-browser end-to-end test. Needs the app running (./run.sh dev start) and demo cards (scripts/make_id_cards.py).
//   npm run e2e            (env: BASE=http://127.0.0.1:8080  CHROME=/snap/bin/chromium)
import { mkdirSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import puppeteer from "puppeteer-core";

const BASE = process.env.BASE ?? "http://127.0.0.1:8080";
const CARDS = resolve(import.meta.dirname, "../../demo/id-cards");
const card = key => join(CARDS, readdirSync(CARDS).find(f => f.includes(key)));
let fails = 0;
const check = (label, ok, extra = "") => { console.log((ok ? "  ok   " : "  FAIL ") + label + (ok ? "" : "  " + extra)); fails += ok ? 0 : 1; };

const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/snap/bin/chromium", headless: "new", args: ["--no-sandbox", "--disable-gpu"] });
const newPage = async () => { const ctx = await browser.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport({ width: 390, height: 844 }); return p; };
const text = p => p.evaluate(() => document.body.innerText);
const waitText = (p, s, ms = 20000) => p.waitForFunction(t => document.body.innerText.includes(t), { timeout: ms }, s);
const click = (p, sel, s) => p.evaluate((sel, s) => { const e = [...document.querySelectorAll(sel)].find(x => x.textContent.includes(s)); if (!e) throw new Error(`no ${sel} with "${s}"`); e.click(); }, sel, s);
const upload = async (p, file) => (await p.waitForSelector('.file-btn input[type="file"]')).uploadFile(file);
const scanResult = async (p, name, label) => {   // wait for the result; if it never comes, report the toast the screen showed
  let toast = "";
  for (let i = 0; i < 75; i++) {
    const [body, t] = await p.evaluate(() => [document.body.innerText, document.querySelector(".toast")?.innerText ?? ""]);
    if (t) toast = t;
    if (body.includes(name)) { check(label, true); return true; }
    await new Promise(r => setTimeout(r, 200));
  }
  check(label, false, `toast: "${toast}" | screen: ` + (await text(p)).replace(/\s+/g, " ").slice(0, 160));
  return false;
};
const go = async (p, path) => { await p.goto(BASE + path, { waitUntil: "networkidle0" }); };

try {
  console.log("signed out");
  const anon = await newPage();
  await go(anon, "/?lang=en");
  check("gateway offers Citizen and Institution", (await text(anon)).includes("Citizen") && (await text(anon)).includes("Institution"));
  for (const path of ["/info", "/log", "/share", "/scan", "/result"]) { await go(anon, path); check(`${path} bounces to the gateway`, new URL(anon.url()).pathname === "/"); }
  const api = await anon.evaluate(async () => (await fetch("/api/me")).status);
  check("no session -> /api/me is 401", api === 401);

  console.log("refused cards");
  for (const [key, msg] of [["expired", "Card expired"], ["lost", "reported lost"], ["X2_mismatch", "does not match"], ["X1_tampered", "Card not valid"]]) {
    const p = await newPage(); await go(p, "/login/citizen?lang=en");
    await click(p, "button", "Scan ID card"); await upload(p, card(key));
    await waitText(p, msg).then(() => check(`${key} card refused ("${msg}")`, true), () => check(`${key} card refused ("${msg}")`, false, "message never appeared"));
    check(`${key}: no phone step shown`, !(await text(p)).includes("Matches government records"));
    await p.close();
  }

  console.log("citizen sign-in");
  const cit = await newPage(); await go(cit, "/login/citizen?lang=en");
  await click(cit, "button", "Scan ID card"); await upload(cit, card("0076_PICH-Bopha_ok"));
  await waitText(cit, "Matches government records"); check("valid card is matched with government records", true);
  const vals = await cit.evaluate(() => [...document.querySelectorAll("input[readonly]")].map(i => i.value));
  check("name + ID fields filled from the card; ID masked", vals[0] === "PICH Bopha" && vals[1].includes("•") && !vals[1].includes("DOC-0192"), JSON.stringify(vals));
  check("no phone field on sign-in", !(await cit.$('input[type="tel"]')));
  await click(cit, "button", "Sign in");
  await cit.waitForSelector(".tabs, .dock", { timeout: 15000 });
  await cit.evaluate(() => fetch("/api/me/shares/end-all", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }));   // known starting state
  await cit.reload({ waitUntil: "networkidle0" });
  await waitText(cit, "No QR yet"); check("signed in: no QR exists until I choose what to share", !(await cit.$(".qr-svg")));

  console.log("the citizen chooses what the QR shows");
  const clickExact = (p, sel, label) => p.evaluate((sel, label) => { const e = [...document.querySelectorAll(sel)].find(x => x.textContent.trim() === label); if (!e) throw new Error(`no ${sel} "${label}"`); e.click(); }, sel, label);
  await click(cit, "a", "Make a QR"); await cit.waitForSelector(".fields .field");
  const pressed = await cit.evaluate(() => [...document.querySelectorAll(".field")].filter(f => f.getAttribute("aria-pressed") === "true").length);
  check("seven items to choose from, none pre-selected", pressed === 0 && (await cit.$$(".field")).length === 7);
  check("cannot make a QR with nothing selected", await cit.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.includes("Pick at least one")).disabled));
  await clickExact(cit, ".field", "HEF"); await clickExact(cit, ".field", "Shocks"); await clickExact(cit, ".chip", "5 min");
  await click(cit, "button", "Make QR"); await cit.waitForSelector(".qr-svg svg", { timeout: 15000 });
  const home1 = await text(cit);
  check("home shows the QR with only the chosen items + a countdown", home1.includes("HEF") && home1.includes("Shocks") && !home1.includes("NSSF") && /0\d:\d\d left/.test(home1), home1.slice(0, 200));
  mkdirSync(resolve(import.meta.dirname, "../../.run"), { recursive: true });
  const qrFile = resolve(import.meta.dirname, "../../.run/e2e-qr.png");   // under $HOME: snap Chromium cannot read /tmp
  await (await cit.$(".qr-box")).screenshot({ path: qrFile });

  console.log("an institution scans it");
  const inst = await newPage(); await go(inst, "/login/institution?lang=en"); await waitText(inst, "Social Affairs Office");
  const rows = await inst.evaluate(() => [...document.querySelectorAll(".pick-row")].length);
  check("picker lists the seeded institutes", rows === 8, String(rows));
  await click(inst, ".pick-row", "SW-01"); await inst.type('input[type="password"]', "demo-sw01"); await click(inst, "button", "Sign in");
  await inst.waitForSelector(".scan-tile", { timeout: 15000 });
  const home = await text(inst);
  check("institution home: just an Open scanner button (no person data)", home.includes("Open scanner") && !home.includes("PICH"));
  await inst.click(".scan-tile"); await upload(inst, qrFile);
  if (!(await scanResult(inst, "PICH Bopha", "scan opens the result"))) throw new Error("scan failed");
  const res = await text(inst);
  check("it shows exactly HEF + shocks", res.includes("HEF") && res.includes("Shocks") && res.includes("Returnee") || res.includes("Flood") || res.includes("Job loss"));
  check("it does NOT show anything else (no IDPoor, NSSF, Family Package, ID, payments)", !["IDPoor", "NSSF", "Family Package", "National ID", "Payments", "Suggestions"].some(x => res.includes(x)), res.slice(0, 300));
  check("a countdown to the lifeline is shown", /0\d:\d\d left/.test(res));
  check("result is not stored (nothing in local/session storage)", await inst.evaluate(() => !JSON.stringify({ ...localStorage, ...sessionStorage }).includes("PICH")));

  console.log("another institution cannot use the same QR");
  const hc = await newPage(); await go(hc, "/login/institution?lang=en"); await waitText(hc, "Health Centre");
  await click(hc, ".pick-row", "HC-01"); await hc.type('input[type="password"]', "demo-hc01"); await click(hc, "button", "Sign in");
  await hc.waitForSelector(".scan-tile"); await hc.click(".scan-tile"); await upload(hc, qrFile);
  let toast = ""; for (let i = 0; i < 30 && !toast; i++) { toast = await hc.evaluate(() => document.querySelector(".toast")?.innerText ?? ""); await new Promise(r => setTimeout(r, 200)); }
  check("health centre is refused: the QR belongs to the first scanner", toast.includes("belongs to another institution"), toast);

  console.log("the citizen sees who scanned, and ends the QR");
  await cit.reload({ waitUntil: "networkidle0" }); await waitText(cit, "Scanned by Social Affairs Office"); check("home shows who scanned my QR", true);
  await click(cit, "button", "End");
  for (let i = 0; i < 40 && !(await text(inst)).includes("Open scanner"); i++) await new Promise(r => setTimeout(r, 500));
  const after = await text(inst);
  check("ending the QR wipes the scanner's screen (within seconds)", after.includes("Open scanner") && !after.includes("PICH Bopha"), after.slice(0, 200));
  await inst.click(".scan-tile"); await upload(inst, qrFile);
  let t2 = ""; for (let i = 0; i < 40 && !t2.includes("not valid or expired"); i++) { t2 = await inst.evaluate(() => document.querySelector(".toast")?.innerText ?? ""); await new Promise(r => setTimeout(r, 200)); }
  check("the ended QR cannot be scanned again", t2.includes("not valid or expired"), t2);

  console.log("a second QR with different contents");
  await go(cit, "/share"); await clickExact(cit, ".field", "IDPoor"); await clickExact(cit, ".field", "ID"); await click(cit, "button", "Make QR");
  await cit.waitForSelector(".qr-svg svg", { timeout: 15000 });
  await (await cit.$(".qr-box")).screenshot({ path: qrFile });
  await go(hc, "/"); await hc.waitForSelector(".scan-tile"); await hc.click(".scan-tile"); await upload(hc, qrFile);
  await scanResult(hc, "PICH Bopha", "the health centre scans the second QR");
  const r2 = await text(hc);
  check("it shows IDPoor + ID only (no HEF, shocks)", r2.includes("IDPoor") && r2.includes("National ID") && !r2.includes("HEF") && !r2.includes("Shocks") && !r2.includes("NSSF"), r2.slice(0, 300));
  await cit.goto(BASE + "/log", { waitUntil: "networkidle0" });
  const log = await text(cit);
  check("log lists my QRs and the institutions that read them", log.includes("Social Affairs Office") && log.includes("Boeng Keng Kang Health Centre"));

  console.log("sign out");
  await go(cit, "/info"); await cit.waitForSelector('button[aria-label="Sign out"]');
  const t0 = Date.now(); await cit.click('button[aria-label="Sign out"]');
  await cit.waitForFunction(() => document.body.innerText.includes("Institution") && !document.querySelector('button[aria-label="Sign out"]'), { timeout: 5000 });
  check(`sign-out is instant (${Date.now() - t0} ms)`, Date.now() - t0 < 1000);
  check("the session really ended (/api/me is 401)", (await cit.evaluate(async () => (await fetch("/api/me")).status)) === 401);
  await inst.click('button[aria-label="Sign out"]'); await inst.waitForFunction(() => document.body.innerText.includes("Citizen"), { timeout: 5000 });
  check("institution sign-out is instant too", (await inst.evaluate(async () => (await fetch("/api/scan/status/x")).status)) === 401);
} catch (e) { check("flow completed", false, String(e)); }
finally { await browser.close(); }
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
