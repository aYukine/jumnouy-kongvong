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
const sleep = ms => new Promise(r => setTimeout(r, ms));
const text = p => p.evaluate(() => document.body.innerText);
const waitText = (p, s, ms = 20000) => p.waitForFunction(t => document.body.innerText.includes(t), { timeout: ms }, s);
const click = (p, sel, s) => p.evaluate((sel, s) => { const e = [...document.querySelectorAll(sel)].find(x => x.textContent.includes(s)); if (!e) throw new Error(`no ${sel} with "${s}"`); e.click(); }, sel, s);
const clickExact = (p, sel, label) => p.evaluate((sel, label) => { const e = [...document.querySelectorAll(sel)].find(x => x.textContent.trim() === label); if (!e) throw new Error(`no ${sel} "${label}"`); e.click(); }, sel, label);
const upload = async (p, file) => (await p.waitForSelector('.file-btn input[type="file"]')).uploadFile(file);
const go = async (p, path) => { await p.goto(BASE + path, { waitUntil: "networkidle0" }); };
const scanResult = async (p, name, label) => {   // wait for the result; if it never comes, report the toast the screen showed
  let toast = "";
  for (let i = 0; i < 75; i++) {
    const [body, t] = await p.evaluate(() => [document.body.innerText, document.querySelector(".toast")?.innerText ?? ""]);
    if (t) toast = t;
    if (body.includes(name)) { check(label, true); return true; }
    await sleep(200);
  }
  check(label, false, `toast: "${toast}" | screen: ` + (await text(p)).replace(/\s+/g, " ").slice(0, 160));
  return false;
};
const toastOf = async (p, needle) => { let t = ""; for (let i = 0; i < 40 && !t.includes(needle); i++) { t = await p.evaluate(() => document.querySelector(".toast")?.innerText ?? ""); await sleep(200); } return t; };

try {
  console.log("signed out");
  const anon = await newPage();
  await go(anon, "/?lang=en");
  check("gateway offers Citizen and Institution", (await text(anon)).includes("Citizen") && (await text(anon)).includes("Institution"));
  for (const path of ["/info", "/log", "/share", "/scan", "/result"]) { await go(anon, path); check(`${path} bounces to the gateway`, new URL(anon.url()).pathname === "/"); }
  check("no session -> /api/me is 401", (await anon.evaluate(async () => (await fetch("/api/me")).status)) === 401);

  console.log("refused cards");
  for (const [key, msg] of [["expired", "Card expired"], ["lost", "reported lost"], ["X2_mismatch", "does not match"], ["X1_tampered", "Card not valid"]]) {
    const p = await newPage(); await go(p, "/login/citizen?lang=en");
    await click(p, "button", "Scan ID card"); await upload(p, card(key));
    await waitText(p, msg).then(() => check(`${key} card refused ("${msg}")`, true), () => check(`${key} card refused ("${msg}")`, false, "message never appeared"));
    check(`${key}: no sign-in step shown`, !(await text(p)).includes("Matches government records"));
    await p.close();
  }

  console.log("citizen sign-in (ID card alone)");
  const cit = await newPage(); await go(cit, "/login/citizen?lang=en");
  await click(cit, "button", "Scan ID card"); await upload(cit, card("0076_PICH-Bopha_ok"));
  await waitText(cit, "Matches government records"); check("valid card is matched with government records", true);
  const vals = await cit.evaluate(() => [...document.querySelectorAll("input[readonly]")].map(i => i.value));
  check("name + ID fields filled from the card; ID masked", vals[0] === "PICH Bopha" && vals[1].includes("•") && !vals[1].includes("DOC-0192"), JSON.stringify(vals));
  check("no phone field on sign-in", !(await cit.$('input[type="tel"]')));
  check("first time: a face check before any PIN", (await text(cit)).includes("Face check") && !(await cit.$("input.pin")));
  await click(cit, "button", "Start face check");
  await cit.waitForSelector(".facebox.checking", { timeout: 3000 }); check("the demo animation plays", !!(await cit.$(".scanline")));
  await cit.waitForSelector("input.pin", { timeout: 15000 });
  for (const f of await cit.$$("input.pin")) await f.type("246810");
  await click(cit, "button", "Sign in");
  await cit.waitForSelector(".tabs, .dock", { timeout: 15000 });
  await cit.evaluate(() => fetch("/api/me/revoke", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }));   // known starting state: no open visits
  

  console.log("the citizen's home is a rotating QR (no choices to make)");
  const tabs = await cit.evaluate(() => [...document.querySelectorAll(".tab")].map(t => t.innerText.trim()));
  check("citizen tabs: Home, Info, Log (no Share)", tabs.join(",") === "Home,Info,Log", tabs.join(","));
  await cit.waitForSelector(".qr-svg svg", { timeout: 15000 });
  const qrFile = resolve(import.meta.dirname, "../../.run/e2e-qr.png");   // under $HOME: snap Chromium cannot read /tmp
  mkdirSync(resolve(import.meta.dirname, "../../.run"), { recursive: true });
  const snap = async () => { await cit.reload({ waitUntil: "networkidle0" }); await cit.waitForSelector(".qr-svg svg"); await (await cit.$(".qr-box")).screenshot({ path: qrFile }); };
  await snap();
  const qrHtml = () => cit.evaluate(() => document.querySelector(".qr-svg")?.innerHTML ?? "");
  const before = await qrHtml();

  const login = async (p, code, pass) => {
    await go(p, "/login/institution?lang=en"); await p.waitForSelector('input[autocomplete="username"]');
    await p.type('input[autocomplete="username"]', code.toLowerCase()); await p.type('input[type="password"]', pass);   // lower-case on purpose: the code is case-tolerant
    await click(p, "button", "Sign in"); await p.waitForSelector(".scan-tile", { timeout: 15000 });
  };
  const scan = async p => { await go(p, "/"); await p.waitForSelector(".scan-tile"); await p.click(".scan-tile"); await upload(p, qrFile); };

  console.log("social-affairs office (its type sees everything it is approved for)");
  const sw = await newPage(); await login(sw, "SW-01", "demo-sw01");
  const home = await text(sw);
  check("institution home: just an Open scanner button (no person data)", home.includes("Open scanner") && !home.includes("PICH"));
  await sw.click(".scan-tile"); await upload(sw, qrFile);
  await waitText(sw, "Waiting for approval");
  check("the institution waits: no data before approval", !(await text(sw)).includes("PICH"));
  await waitText(cit, "wants to see your data");
  check("the citizen is asked, with the items listed", await text(cit).then(x => ["Social Affairs Office", "IDPoor", "Don't approve"].every(w => x.includes(w))));
  await cit.type(".sheet.ask input.pin", "246810"); await clickExact(cit, "button", "Approve");
  if (!(await scanResult(sw, "PICH Bopha", "after approval the result opens"))) throw new Error("scan failed");
  const r1 = await text(sw);
  check("shows all four programmes, shocks, ID and payments", ["IDPoor", "HEF", "NSSF", "Family Package", "Shocks", "National ID", "Payment"].every(x => r1.includes(x)), r1.slice(0, 300));
  check("shows the person as an ID card (photo, number, birth date)", !!(await sw.$(".idcard img")) && (await text(sw)).includes("DOC-0192"));
  check("also shows the priority score", !!(await sw.$(".score")));
  check("a countdown to the end of the visit is shown", /\b\d\d:\d\d\b/.test(r1));
  check("result is not stored (nothing in local/session storage)", await sw.evaluate(() => !JSON.stringify({ ...localStorage, ...sessionStorage }).includes("PICH")));

  console.log("first scanner owns a code");
  const hc = await newPage(); await login(hc, "HC-01", "demo-hc01");
  await hc.click(".scan-tile"); await upload(hc, qrFile);
  check("health centre is refused: that code belongs to the first scanner", (await toastOf(hc, "belongs to another")).includes("belongs to another institution"));

  console.log("the citizen sees the visit, and ends it");
  await go(cit, "/log"); await waitText(cit, "Open now");
  const logOpen = await text(cit);
  check("log shows the open visit and who", logOpen.includes("Social Affairs Office") && logOpen.includes("End access"));
  await click(cit, "button", "End access");
  for (let i = 0; i < 40 && !(await text(sw)).includes("Open scanner"); i++) await sleep(500);
  const after = await text(sw);
  check("ending access wipes the scanner's screen (within seconds)", after.includes("Open scanner") && !after.includes("PICH Bopha"), after.slice(0, 200));
  await sw.click(".scan-tile"); await upload(sw, qrFile);
  check("the code that was on screen no longer works", (await toastOf(sw, "not valid or expired")).includes("not valid or expired"));

  console.log("health centre (its type sees HEF + IDPoor + NSSF only)");
  await go(cit, "/"); await snap();
  await scan(hc); await waitText(cit, "wants to see your data"); await click(cit, "button", "Don't approve");
  await waitText(hc, "didn't approve");
  check("refused: the institution is told so and sees no data", !(await text(hc)).includes("PICH"));
  await go(cit, "/"); await snap();
  await scan(hc); await waitText(cit, "wants to see your data"); await cit.type(".sheet.ask input.pin", "246810"); await clickExact(cit, "button", "Approve");
  await scanResult(hc, "PICH Bopha", "health centre scans a fresh QR");
  const r2 = await text(hc);
  check("shows HEF + IDPoor + NSSF", r2.includes("HEF") && r2.includes("IDPoor") && r2.includes("NSSF"), r2.slice(0, 200));
  check("does NOT show Family Package, shocks, ID, payments or a score", !["Family Package", "Shocks", "Valid"].some(x => r2.includes(x)) && !(await hc.$(".score")), r2.slice(0, 300));

  console.log("the QR rotates");
  await go(cit, "/"); await cit.waitForSelector(".qr-svg svg"); const first = await qrHtml();
  await sleep(27000);
  const later = await qrHtml();
  check("the QR changes by itself after ~25 s", first !== later && first.length > 0 && later.length > 0);
  check("(and it is not the code from the start of this test)", before !== later);

  console.log("sign out");
  await go(cit, "/info"); await cit.waitForSelector('button[aria-label="Sign out"]');
  const t0 = Date.now(); await cit.click('button[aria-label="Sign out"]');
  await cit.waitForFunction(() => document.body.innerText.includes("Institution") && !document.querySelector('button[aria-label="Sign out"]'), { timeout: 5000 });
  check(`sign-out is instant (${Date.now() - t0} ms)`, Date.now() - t0 < 1000);
  check("the session really ended (/api/me is 401)", (await cit.evaluate(async () => (await fetch("/api/me")).status)) === 401);
  await sw.click('button[aria-label="Sign out"]'); await sw.waitForFunction(() => document.body.innerText.includes("Citizen"), { timeout: 5000 });
  check("institution sign-out is instant too", (await sw.evaluate(async () => (await fetch("/api/scan/status/x")).status)) === 401);
} catch (e) { check("flow completed", false, String(e)); }
finally { await browser.close(); }
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
