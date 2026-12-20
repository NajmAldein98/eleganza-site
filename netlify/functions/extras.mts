// خادم إضافات إليغانزا — Netlify Functions + Netlify Blobs
// المسارات: /api/elg/<action>
// يستخدم نفس OWNER_CODE ونفس مفتاح التوقيع حق بطاقة الولاء، فدخول المالك واحد للاثنين.
import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { createHmac, randomBytes, timingSafeEqual, scryptSync } from "node:crypto";
import { notify, waReady, listTemplates, createTemplates, sendTemplate, LABELS } from "../lib/wa.ts";
import { vapid, saveSub, dropSub, allSubs, pushFile, pushTeam, pushFiles, once, first } from "../lib/push.ts";
import { metas, snapshot, exportLatest, missing, restoreSome, restoreAll } from "../lib/backup.ts";
import { take, clear, ipKey, ownerCheck, ownerReady, ownerStamp, ownerWeak, MIN } from "../lib/guard.ts";

const ALLOWED_ORIGINS = ["https://eleganza-tailor.com", "https://www.eleganza-tailor.com", "https://eleganza-tailor.netlify.app"];
const STAGES = 6; // تم الاستلام، تجهيز القماش، الخياطة، الفحص، الكي والتغليف، جاهز
const MAX_FAILS = 6, LOCK_MS = 15 * 60 * 1000;

const db = () => getStore({ name: "eleganza-extras", consistency: "strong" });
const loyaltyStore = () => getStore({ name: "eleganza-loyalty", consistency: "strong" });
let SECRET = "";
async function loadSecret() {
  if (SECRET) return;
  const env = Netlify.env.get("TOKEN_SECRET");
  if (env) { SECRET = env; return; }
  const s = loyaltyStore();
  await s.set("config/token-secret", randomBytes(48).toString("base64url"), { onlyIfNew: true });
  SECRET = (await s.get("config/token-secret")) as string;
}

function cors(req: Request) {
  const o = req.headers.get("origin") || "";
  const h: Record<string, string> = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "vary": "Origin" };
  if (ALLOWED_ORIGINS.includes(o)) { h["access-control-allow-origin"] = o; h["access-control-allow-headers"] = "content-type"; h["access-control-allow-methods"] = "GET,POST,OPTIONS"; }
  return h;
}
const json = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors(req) });
const err = (req: Request, msg: string, status = 400) => json(req, { error: msg }, status);

function sign(payload: object) {
  const p = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return p + "." + createHmac("sha256", SECRET).update(p).digest("base64url");
}
function verify(token: unknown): any {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [p, s] = token.split(".");
  const good = createHmac("sha256", SECRET).update(p).digest("base64url");
  if (!s || s.length !== good.length || !timingSafeEqual(Buffer.from(s), Buffer.from(good))) return null;
  try { const d = JSON.parse(Buffer.from(p, "base64url").toString()); return d.exp && Date.now() > d.exp ? null : d; } catch { return null; }
}
const ownerOk = (t: unknown) => { const d = verify(t); return d && d.role === "owner" && d.v === ownerStamp(SECRET); };
const normPhone = (p: unknown) => {
  // السعودي: 05xxxxxxxx. غير السعودي: لازم مع مفتاح الدولة (+ أو 00) وينحفظ بصيغة +<الأرقام>
  const raw = String(p || "").trim();
  let d = raw.replace(/[^\d]/g, "");
  const intl = raw.startsWith("+") || d.startsWith("00");
  if (d.startsWith("00")) d = d.slice(2);
  if (intl || d.startsWith("966")) {
    if (/^9665\d{8}$/.test(d)) return "0" + d.slice(3);
    if (!intl) return null;
    return /^[1-9]\d{7,14}$/.test(d) ? "+" + d : null;
  }
  if (d.startsWith("5") && d.length === 9) d = "0" + d;
  return /^05\d{8}$/.test(d) ? d : null;
};
const hkey = (p: string) => createHmac("sha256", SECRET).update(p).digest("hex").slice(0, 32);
const str = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const rid = (n: number) => { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; const b = randomBytes(n); let s = ""; for (const x of b) s += A[x % A.length]; return s; };

type Order = { id: string; cert: string; file?: string; name: string; phone: string; item: string; fabric: string; tailor: string; stage: number;
  due: string; note: string; created: number; updated: number; done?: number; history: { t: number; stage: number }[]; fails?: number; lockUntil?: number;
  qty?: number; unit?: number; disc?: number; pays?: { t: number; amount: number; method: string; key: string; no?: number; d?: string }[];
  delivered?: number; invName?: string; invM?: number; ref?: string; discWhy?: string; ship?: number; pnote?: string; member?: string; issued?: string; fee?: number; meas?: Record<string, string>; mp?: boolean; pm?: string; ext?: boolean;
  items?: { fabric: string; color: string; qty: number; price: number; meters: number; opts: Record<string, string> }[]; sub?: number;
  invLines?: { name: string; m: number }[]; cost?: { fab: number; lab: number; ext: number }; wa?: Record<string, any> };
// تكلفة الطلب: القماش (الأمتار × تكلفة المتر من المخزون) + أجرة الخياطة والإكسسوارات لكل ثوب
// إعدادات المحل: رابط تقييم قوقل ونص مكافآت الدعوة
const SET_DEF = { review: "https://maps.app.goo.gl/9LafRiz9AbYE6GYRA", refFriend: "خصم ٥٠ ريال على أول طلب", refReward: "ختم إضافي في بطاقة الولاء عن كل صديق يفصّل عندنا",
  loyal6: 50, refAmt: 50, ship: 30, shipPer: 5 };
const settings = async () => ({ ...SET_DEF, ...(((await db().get("config/settings", { type: "json" })) as any) || {}) });
async function costOf(lines: { name: string; m: number }[], qty: number) {
  const c = ((await db().get("config/costs", { type: "json" })) as any) || {};
  const inv = lines.length ? await listJSON<Inv>("inv/") : [];
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const fab = lines.reduce((a, l) => a + l.m * (inv.find((x) => x.name === l.name)?.cost || 0), 0);
  return { fab: r2(fab), lab: r2(qty * (Number(c.labor) || 0)), ext: r2(qty * (Number(c.extras) || 0)) };
}
// بنود الطلب: كل ثوب بقماشه ولونه وعدده وسعره ومواصفاته
function cleanItems(v: unknown) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 20).map((x: any) => {
    const opts: Record<string, string> = {};
    for (const [k, val] of Object.entries(x?.opts || {}).slice(0, 20)) { const kk = str(k, 30), vv = str(val, 30); if (kk && vv) opts[kk] = vv; }
    return { kind: str(x?.kind, 20), note: str(x?.note, 200), due: /^20\d\d-\d\d-\d\d$/.test(String(x?.due || "")) ? String(x.due) : "", fabric: str(x?.fabric, 60), color: str(x?.color, 30), qty: Math.max(1, Math.min(99, parseInt(x?.qty) || 1)), price: money2(x?.price), meters: Math.round(Math.max(0, Math.min(9999, Number(x?.meters) || 0)) * 100) / 100, opts, ...(x?.nocost ? { nocost: true } : {}) };
  }).filter((x) => x.fabric || x.price || Object.keys(x.opts).length || x.color || x.note);
}
// الفاتورة: الإجمالي = العدد × سعر الثوب − الخصم، والمدفوع مجموع الدفعات (كل دفعة تنقيد في الحسابات)
const money2 = (v: unknown) => { const n = Math.round(Number(v) * 100) / 100; return n > 0 && n < 10000000 ? n : 0; };
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });

type Member = { id: string; name: string; meas?: Record<string, string>; measAt?: number; created: number };
type CFile = { file: string; name: string; phone: string; meas?: Record<string, string>; measAt?: number; members?: Member[]; salt?: string; pin?: string; fails?: number; lockUntil?: number; created: number };
// المقاسات: يضيفها ويعدّلها المدير، ويشوفها الموظفون، وما توصل للعميل أبداً
const MEAS_KEYS = ["length", "shoulder", "chest", "waist", "hip", "sleeve", "arm", "neck", "cuff", "hem", "notes"];
// المقاسات: خانات مرقّمة (مثل len1، len2) + نوع الأزرار والحشوة + أنواع الخياطة + ملاحظات
const cleanMeas = (m: any) => {
  const o: Record<string, string> = {};
  for (const [k, raw] of Object.entries(m || {}).slice(0, 60)) {
    if (!(MEAS_KEYS.includes(k) || /^[a-z]{2,4}[1-3]$/.test(k) || ["btn", "pad", "sty"].includes(k))) continue;
    const v = str(raw, k === "notes" ? 300 : k === "sty" ? 400 : k === "btn" || k === "pad" ? 20 : 12); if (v) o[k] = v;
  }
  return o;
};
// صاحب الملف أو أحد أفراده (مثل ابنه): نفس رقم الملف والجوال، ولكل واحد اسمه ومقاساته
const person = (f: CFile, member?: string) => { const m = member ? (f.members || []).find((x) => x.id === member) : null;
  return m ? { member: m.id, name: m.name, meas: m.meas || {}, measAt: m.measAt || null } : { member: "", name: f.name, meas: f.meas || {}, measAt: f.measAt || null }; };
const pinHash = (pin: string, salt: string) => scryptSync(pin, salt, 32).toString("hex");
// ملف العميل: رقم ثابت لكل جوال، يتولّد أول مرة يتسجّل له طلب
async function ensureFile(phone: string, name: string): Promise<string> {
  const s = db(); const ik = "filephone/" + hkey(phone);
  const have = await s.get(ik); if (have) return have as string;
  const last = Number(await s.get("config/file-last")) || 0;
  let n = Math.max(10001 + (await s.list({ prefix: "file/" })).blobs.length, last + 1);
  for (let i = 0; i < 30; i++, n++) {
    const rec: CFile = { file: String(n), name, phone, created: Date.now() };
    if ((await s.setJSON("file/" + n, rec, { onlyIfNew: true })).modified) {
      if ((await s.set(ik, String(n), { onlyIfNew: true })).modified) { await s.set("config/file-last", String(Math.max(n, last))); return String(n); }
      await s.delete("file/" + n); return (await s.get(ik)) as string;
    }
  }
  throw new Error("file");
}
// مخزون الأقمشة: كل قماش برصيده بالمتر، وينقص لحاله مع الطلبات
type Inv = { id: string; name: string; meters: number; min: number; cost: number; supplier: string; created: number; faces?: number; mname?: string };
async function invMove(name: string | undefined, delta: number, note: string): Promise<boolean> {
  if (!name || !delta) return false;
  const it = (await listJSON<Inv>("inv/")).find((x) => x.name === name); if (!it) return false;
  await update<Inv>("inv/" + it.id, (x) => { x.meters = Math.round((x.meters + delta) * 100) / 100; });
  await db().setJSON("invlog/" + it.id + "/" + Date.now() + "-" + rid(3), { t: Date.now(), delta, note });
  return true;
}
/* أرقام السندات: عدّاد واحد متسلسل لكل دفعات الفواتير (يبدأ من 1001) */
async function takeVno(n = 1): Promise<number> {
  const s = db();
  for (let i = 0; i < 10; i++) {
    const r = await s.getWithMetadata("config/voucher-last", { type: "text" });
    const cur = Number(r?.data) || 1000;
    const res = r ? await s.set("config/voucher-last", String(cur + n), { onlyIfMatch: r.etag }) : await s.set("config/voucher-last", String(cur + n), { onlyIfNew: true });
    if (res.modified) return cur + 1;
  }
  throw new Error("حاول مرة ثانية");
}
async function listJSON<T>(prefix: string): Promise<T[]> {
  const s = db(); const { blobs } = await s.list({ prefix });
  const all = await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" })));
  return all.filter(Boolean) as T[];
}
// فهرس مختصر محفوظ: يقرأ بس الملفات اللي تغيّرت من آخر مرة (حسب etag)، عشان البحث يكون سريع
let IDX_PARTIAL = false;
async function cachedIndex<T, V>(prefix: string, idxKey: string, map: (x: T) => V): Promise<V[]> {
  const t0 = Date.now(); const s = db(); const blobs: { key: string; etag: string }[] = [];
  for await (const page of s.list({ prefix, paginate: true })) blobs.push(...page.blobs);
  const old = ((await s.get(idxKey, { type: "json" })) || {}) as Record<string, { e: string; v: V }>;
  const next: Record<string, { e: string; v: V }> = {}; const need: { key: string; etag: string }[] = [];
  for (const b of blobs) { const o = old[b.key]; if (o && o.e === b.etag) next[b.key] = o; else need.push(b); }
  for (let i = 0; i < need.length; i += 50) {
    if (Date.now() - t0 > 6000) { IDX_PARTIAL = true; break; } // نكمل في الطلب الجاي بدل ما يتعلق
    const got = await Promise.all(need.slice(i, i + 50).map((b) => s.get(b.key, { type: "json" })));
    got.forEach((x, j) => { if (x) next[need[i + j].key] = { e: need[i + j].etag, v: map(x as T) }; });
  }
  if (need.length || Object.keys(old).length !== blobs.length) await s.setJSON(idxKey, next);
  return Object.values(next).map((x) => x.v);
}
async function update<T>(key: string, fn: (x: T) => string | void): Promise<T | string> {
  const s = db();
  for (let i = 0; i < 5; i++) {
    const r = await s.getWithMetadata(key, { type: "json" });
    if (!r) return "غير موجود";
    const x = r.data as T; const e = fn(x); if (typeof e === "string") return e;
    if ((await s.setJSON(key, x, { onlyIfMatch: r.etag })).modified) return x;
  }
  return "حاول مرة ثانية";
}
const certView = (o: Order) => ({ item: o.item, fabric: o.fabric, date: o.done || o.updated, ready: o.stage >= STAGES - 1, id: o.id });
async function seatsInfo() {
  const s = db();
  const cfg: any = (await s.get("config/seats", { type: "json" })) || { open: false, title: "", total: 0, deadline: "", season: "s0" };
  const { blobs } = await s.list({ prefix: "slot/" + cfg.season + "/" });
  return { cfg, booked: blobs.length, left: Math.max(0, (cfg.total || 0) - blobs.length) };
}

export default async (req: Request, context: Context) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (!ownerReady()) return err(req, "الخادم غير مُعد بعد", 500);
  await loadSecret();
  const action = context.params.action;
  const body: any = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const s = db();

  /* ===== إشعارات الجوال ===== */
  if (action === "push-key") return json(req, { key: (await vapid()).publicKey });
  if (action === "push-sub") {
    const d = verify(body.token);
    if (!d || !["cust", "staff", "owner"].includes(d.role)) return err(req, "سجّل دخولك من جديد", 401);
    let info: any = { role: d.role, lang: body.lang === "en" ? "en" : "ar" };
    if (d.role === "cust") { const f = (await s.get("file/" + d.file, { type: "json" })) as CFile | null; if (!f) return err(req, "سجّل دخولك من جديد", 401); info = { ...info, file: f.file, phone: f.phone }; }
    return (await saveSub(body.sub, info)) ? json(req, { ok: true }) : err(req, "اشتراك غير صالح");
  }
  if (action === "push-unsub") { await dropSub(str(body.endpoint, 800)); return json(req, { ok: true }); }
  if (action === "app-rush") {
    const d = verify(body.token); if (!d || d.role !== "cust") return err(req, "سجّل دخولك من جديد", 401);
    const f = (await s.get("file/" + d.file, { type: "json" })) as CFile | null; if (!f) return err(req, "سجّل دخولك من جديد", 401);
    await pushTeam({ title: "⚡ تعديل مستعجل من التطبيق", body: f.name + " (ملف " + f.file + "): " + str(body.what, 80), url: "/staff/", tag: "rush-" + f.file });
    return json(req, { ok: true });
  }

  /* ===== للعموم ===== */
  if (action === "seats") {
    const { cfg, left, booked } = await seatsInfo();
    return json(req, { open: !!cfg.open && (!cfg.deadline || Date.parse(cfg.deadline + "T23:59:59+03:00") > Date.now()), title: cfg.title, total: cfg.total, left, booked, deadline: cfg.deadline });
  }
  if (action === "book") {
    let phone = normPhone(body.phone); let name = str(body.name, 40);
    const cd = verify(body.token);
    if (cd && cd.role === "cust") { const f = (await s.get("file/" + cd.file, { type: "json" })) as CFile | null; if (f) { phone = f.phone; name = f.name; } }
    if (name.length < 2) return err(req, "اكتب اسمك");
    if (!phone) return err(req, "رقم الجوال غير صحيح. السعودي يبدأ بـ 05، وغير السعودي اكتبه مع مفتاح الدولة مثل +971");
    const { cfg, booked } = await seatsInfo();
    if (!cfg.open) return err(req, "الحجز مقفل حالياً");
    const dupe = await s.get("bookphone/" + cfg.season + "/" + hkey(phone));
    if (dupe) return err(req, "هذا الرقم حاجز مقعد من قبل");
    let n = booked + 1;
    while (n <= cfg.total) {
      if ((await s.set("slot/" + cfg.season + "/" + String(n).padStart(5, "0"), "1", { onlyIfNew: true })).modified) break;
      n++;
    }
    if (n > cfg.total) return err(req, "خلصت المقاعد، تواصل معنا واتساب");
    await s.set("bookphone/" + cfg.season + "/" + hkey(phone), String(n));
    await s.setJSON("booking/" + cfg.season + "/" + String(n).padStart(5, "0"), { n, name, phone, pieces: Math.max(1, Math.min(20, parseInt(body.pieces) || 1)), t: Date.now() });
    return json(req, { ok: true, n, left: cfg.total - n });
  }
  if (action === "prefs") {
    const phone = normPhone(body.phone);
    if (!phone) return err(req, "رقم الجوال غير صحيح. السعودي يبدأ بـ 05، وغير السعودي اكتبه مع مفتاح الدولة مثل +971");
    const a = body.answers || {};
    const clean: Record<string, string[]> = {};
    for (const k of ["weight", "style", "colors", "occasions", "news", "fit"]) {
      const v = Array.isArray(a[k]) ? a[k] : a[k] ? [a[k]] : [];
      clean[k] = v.slice(0, 6).map((x: unknown) => str(x, 40)).filter(Boolean);
    }
    const rec = { name: str(body.name, 40), phone, answers: clean, t: Date.now() };
    await s.setJSON("pref/" + hkey(phone), rec);
    return json(req, { ok: true });
  }
  if (action === "track") {
    const id = str(body.id, 10).replace(/\D/g, ""); const last4 = str(body.last4, 4);
    if (!id || !/^\d{4}$/.test(last4)) return err(req, "اكتب رقم الطلب وآخر ٤ أرقام من جوالك");
    const kI = "track/ip/" + ipKey(context.ip), kO = "track/id/" + id;
    if (!(await take([{ key: kI, max: 12, ms: 15 * MIN }, { key: kO, max: MAX_FAILS, ms: LOCK_MS }, { key: "track/all", max: 400, ms: 60 * MIN }]))) return err(req, "محاولات كثيرة، جرّب بعد ربع ساعة", 429);
    const o = (await s.get("order/" + id, { type: "json" })) as Order | null;
    if (!o || o.phone.slice(-4) !== last4) return err(req, "الرقم ما يطابق الطلب", 401);
    await clear([kI, kO]);
    return json(req, { id: o.id, item: o.item, stage: o.stage, due: o.due, history: o.history.slice(-10), cert: o.stage >= STAGES - 1 ? o.cert : null });
  }
  if (action === "cert") {
    const c = str(body.c, 16).toUpperCase();
    if (!/^[A-Z0-9]{6,16}$/.test(c)) return err(req, "رمز غير صحيح");
    const id = await s.get("cert/" + c);
    const o = id ? ((await s.get("order/" + id, { type: "json" })) as Order | null) : null;
    return o ? json(req, certView(o)) : err(req, "ما لقينا هذا الثوب", 404);
  }
  if (action === "gift") {
    const from = str(body.from, 40), to = str(body.to, 40), phone = normPhone(body.phone);
    if (from.length < 2 || to.length < 2) return err(req, "اكتب اسمك واسم المُهدى إليه");
    if (!phone) return err(req, "رقم الجوال غير صحيح. السعودي يبدأ بـ 05، وغير السعودي اكتبه مع مفتاح الدولة مثل +971");
    const code = rid(8);
    const g = { code, from, to, phone, occasion: str(body.occasion, 30), msg: str(body.msg, 240), count: Math.max(1, Math.min(10, parseInt(body.count) || 1)), status: "new", t: Date.now() };
    await s.setJSON("gift/" + code, g);
    return json(req, { code });
  }
  if (action === "gift-view") {
    const c = str(body.code, 12).toUpperCase();
    const g: any = /^[A-Z0-9]{8}$/.test(c) ? await s.get("gift/" + c, { type: "json" }) : null;
    return g ? json(req, { code: g.code, from: g.from, to: g.to, occasion: g.occasion, msg: g.msg, count: g.count, status: g.status }) : err(req, "ما لقينا هذي الهدية", 404);
  }
  /* ===== تطبيق العميل: الدخول برقم الملف وآخر ٤ أرقام من الجوال ===== */
  if (action === "app-login") {
    const file = str(body.file, 8).replace(/\D/g, ""); const pass = str(body.pass, 8).replace(/\D/g, "");
    if (!file || !pass) return err(req, "اكتب رقم الملف وكلمة المرور");
    const kI = "cust/ip/" + ipKey(context.ip), kF = "cust/file/" + file;
    if (!(await take([{ key: kI, max: 10, ms: 15 * MIN }, { key: kF, max: MAX_FAILS, ms: LOCK_MS }, { key: "cust/all", max: 400, ms: 60 * MIN }]))) return err(req, "محاولات كثيرة، جرّب بعد ربع ساعة", 429);
    const f = (await s.get("file/" + file, { type: "json" })) as CFile | null;
    const ok = !!f && (f.pin && f.salt ? pinHash(pass, f.salt) === f.pin : pass === f.phone.slice(-4));
    if (!f || !ok) return err(req, "رقم الملف غير صحيح أو كلمة المرور غلط", 401);
    await clear([kI, kF]);
    return json(req, { needPin: !f.pin, token: sign({ role: "cust", file, exp: Date.now() + 180 * 24 * 3600 * 1000 }), name: f.name });
  }
  if (action === "app-me" || action === "app-pin") {
    const d = verify(body.token);
    if (!d || d.role !== "cust") return err(req, "سجّل دخولك من جديد", 401);
    const f = (await s.get("file/" + d.file, { type: "json" })) as CFile | null;
    if (!f) return err(req, "سجّل دخولك من جديد", 401);
    if (action === "app-pin") {
      const pin = str(body.pin, 8);
      if (!/^\d{4,6}$/.test(pin)) return err(req, "الرقم السري من ٤ إلى ٦ أرقام");
      if (pin === f.phone.slice(-4) || /^(\d)\1+$/.test(pin) || "0123456789".includes(pin)) return err(req, "اختر رقم أصعب: مو آخر ٤ أرقام من جوالك ولا أرقام مكررة أو متسلسلة");
      const salt = randomBytes(12).toString("hex");
      await update<CFile>("file/" + d.file, (x) => { x.salt = salt; x.pin = pinHash(pin, salt); });
      return json(req, { ok: true });
    }
    const all = await listJSON<Order>("order/");
    const orders = all.filter((o) => o.phone === f.phone).sort((a, b) => b.created - a.created).map((o) => ({
      id: o.id, item: o.item, fabric: o.fabric, stage: o.stage, due: o.due, created: o.created, done: o.done || null,
      history: o.history.slice(-10), cert: o.stage >= STAGES - 1 ? o.cert : null }));
    let loyalty = null;
    try {
      const ls = loyaltyStore();
      const cid = await ls.get("phone/" + createHmac("sha256", SECRET).update(f.phone).digest("hex"));
      const c: any = cid ? await ls.get("card/" + cid, { type: "json" }) : null;
      if (c) loyalty = { stamps: (c.stamps || []).length, total: 10, discountAt: 5, discountPending: !!c.discountPending, freePending: c.freePending || 0 };
    } catch {}
    const reqs = (await listJSON<any>("req/")).filter((r) => r.file === f.file).sort((a, b) => b.t - a.t).slice(0, 5)
      .map((r) => ({ id: r.id, t: r.t, status: r.status, qty: r.qty, fabric: r.fabric, order: r.order || null }));
    const st = await settings();
    const refFiles = new Set(all.filter((o) => o.ref === f.file && o.file && o.file !== f.file).map((o) => o.file));
    return json(req, { file: f.file, name: f.name, phone4: f.phone.slice(-4), hasPin: !!f.pin, orders, loyalty,
      ref: { count: refFiles.size, friend: st.refFriend, reward: st.refReward },
      hasMeas: !!(f.meas && Object.keys(f.meas).length), measAt: f.measAt || null, reqs });
  }
  /* ===== اطلب ثوبك بدون زيارة: العميل يطلب على مقاساته المحفوظة، والمدير يأكد السعر ===== */
  if (action === "app-fabrics" || action === "app-reorder") {
    const d = verify(body.token);
    if (!d || d.role !== "cust") return err(req, "سجّل دخولك من جديد", 401);
    if (action === "app-fabrics") {
      const inv = await listJSON<Inv>("inv/");
      return json(req, { fabrics: inv.filter((i) => i.meters >= 4).map((i) => i.name).sort((a, b) => a.localeCompare(b, "ar")) });
    }
    const f = (await s.get("file/" + d.file, { type: "json" })) as CFile | null;
    if (!f) return err(req, "سجّل دخولك من جديد", 401);
    if (!f.meas || !Object.keys(f.meas).length) return err(req, "مقاساتك مو محفوظة عندنا للحين، زورنا أول مرة ناخذ مقاسك");
    const mine = (await listJSON<any>("req/")).filter((r) => r.file === f.file && r.status === "new");
    if (mine.length >= 3) return err(req, "عندك طلبات قيد المراجعة، بنتواصل معك قريب");
    const design = Array.isArray(body.design) ? body.design.slice(0, 16).map((x: any) => [str(x?.[0], 30), str(x?.[1], 40)]) : [];
    const r = { id: "R" + rid(5), file: f.file, name: f.name, phone: f.phone, qty: Math.max(1, Math.min(10, parseInt(body.qty) || 1)),
      fabric: str(body.fabric, 60), design, fit: str(body.fit, 120), delivery: body.delivery === "delivery" ? "delivery" : "pickup",
      address: str(body.address, 200), when: str(body.when, 10), note: str(body.note, 300), status: "new", t: Date.now() };
    await s.setJSON("req/" + r.t + "-" + r.id, r);
    await pushTeam({ title: "📲 طلب جديد من التطبيق " + r.id, body: f.name + " · " + r.qty + " ثوب" + (r.fabric ? " · " + r.fabric : ""), url: "/staff/", tag: "req-" + r.id });
    return json(req, { id: r.id });
  }

  /* ===== تنزيل النسخة على كمبيوتر المحل: بمفتاح خاص للتنزيل فقط ===== */
  if (action === "backup-pull") {
    const pk: any = await s.get("config/pull-key", { type: "json" }), k = createHmac("sha256", SECRET).update("pull:" + str(body.key, 64)).digest("hex");
    if (!pk || typeof pk.h !== "string" || pk.h.length !== k.length || !timingSafeEqual(Buffer.from(pk.h), Buffer.from(k))) {
      const free = await take([{ key: "pull/ip/" + ipKey(context.ip), max: 10, ms: 15 * MIN }]);
      return err(req, free ? "المفتاح غير صحيح أو ملغي" : "محاولات كثيرة، جرّب بعد ربع ساعة", free ? 401 : 429);
    }
    const f = await exportLatest(); if (!f) return err(req, "ما فيه نسخة للحين", 404);
    await s.setJSON("config/pull-key", { ...pk, last: Date.now() }, { onlyIfMatch: (await s.getWithMetadata("config/pull-key"))?.etag });
    return new Response(new Uint8Array(f.gz), { headers: { "content-type": "application/gzip", "cache-control": "no-store", "x-backup-day": f.day } });
  }

  if (action === "owner-login") {
    const r = await ownerCheck(body.code, context.ip); // نفس العدّاد يحسب محاولات رمز الموظفين كمان
    if (r === "locked") return err(req, "محاولات كثيرة، جرّب بعد ربع ساعة", 429);
    if (r === "ok") return json(req, { role: "owner", weak: ownerWeak(), token: sign({ role: "owner", v: ownerStamp(SECRET), exp: Date.now() + 30 * 24 * 3600 * 1000 }) });
    const code = String(body.code || "");
    const sc: any = await s.get("config/staff-code", { type: "json" });
    if (sc && /^\d{4,10}$/.test(code) && pinHash(code, sc.salt) === sc.hash) {
      await clear(["owner/ip/" + ipKey(context.ip)]);
      return json(req, { role: "staff", token: sign({ role: "staff", exp: Date.now() + 30 * 24 * 3600 * 1000 }) });
    }
    return err(req, "الرمز غير صحيح", 401);
  }

  /* ===== للموظفين: عرض الطلبات وتغيير المرحلة فقط ===== */
  const td = verify(body.token);
  if (td && td.role === "staff") {
    if (action === "orders") {
      const list = await listJSON<Order>("order/");
      return json(req, { role: "staff", orders: list.sort((a, b) => b.created - a.created).map((o) => ({
        id: o.id, file: o.file, name: o.name, item: o.item, fabric: o.fabric, tailor: o.tailor, stage: o.stage, due: o.due, note: o.note, created: o.created, issued: o.issued, done: o.done, delivered: o.delivered, member: o.member, qty: o.qty, items: (o.items || []).map(({ price, ...x }) => x) })) });
    }
    if (action === "meas-get") {
      const f = (await s.get("file/" + str(body.file, 8), { type: "json" })) as CFile | null;
      if (!f) return err(req, "الملف غير موجود", 404);
      return json(req, { file: f.file, ...person(f, str(body.member, 8)), canEdit: false });
    }
    if (action === "order-stage") {
      const stage = Math.max(0, Math.min(STAGES - 1, parseInt(body.stage)));
      if (isNaN(stage)) return err(req, "مرحلة غير صحيحة");
      const r = await update<Order>("order/" + str(body.id, 10), (x) => {
        if (x.stage !== stage) { x.stage = stage; x.history.push({ t: Date.now(), stage }); if (stage === STAGES - 1 && !x.done) x.done = Date.now(); x.updated = Date.now(); }
      });
      if (typeof r === "string") return err(req, r);
      if (r.stage === STAGES - 1) { await notify(r, "ready"); await pushReady(r); }
      return json(req, { order: { id: r.id, file: r.file, name: r.name, item: r.item, fabric: r.fabric, tailor: r.tailor, stage: r.stage, due: r.due, note: r.note, created: r.created } });
    }
    if (action === "order-deliver") return deliver(req, body);
    if (action === "order-tailor") return setTailor(req, body);
    return err(req, "هذي الصلاحية للمدير فقط", 403);
  }

  /* ===== للمالك فقط ===== */
  if (!ownerOk(body.token)) return err(req, "للمالك فقط", 401);

  if (action === "meas-get") {
    const f = (await s.get("file/" + str(body.file, 8), { type: "json" })) as CFile | null;
    if (!f) return err(req, "الملف غير موجود", 404);
    return json(req, { file: f.file, ...person(f, str(body.member, 8)), canEdit: true });
  }
  if (action === "meas-set") {
    const mid = str(body.member, 8);
    const r = await update<CFile>("file/" + str(body.file, 8), (x) => {
      if (mid) { const m = (x.members || []).find((y) => y.id === mid); if (!m) return "الشخص غير موجود في الملف"; m.meas = cleanMeas(body.meas); m.measAt = Date.now(); }
      else { x.meas = cleanMeas(body.meas); x.measAt = Date.now(); } });
    return typeof r === "string" ? err(req, r) : json(req, { ok: true, ...person(r, mid) });
  }
  /* ===== البحث عن عميل: بالاسم أو الجوال أو رقم الملف (يشمل أفراد الملف) ===== */
  if (action === "clients-index") {
    IDX_PARTIAL = false;
    const files = await cachedIndex<CFile, any>("file/", "idx/files", (f) => ({ file: f.file, name: f.name, phone: f.phone, hasMeas: !!(f.meas && Object.keys(f.meas).length),
      members: (f.members || []).map((m) => ({ id: m.id, name: m.name, hasMeas: !!(m.meas && Object.keys(m.meas).length) })) }));
    const ords = await cachedIndex<Order, any>("order/", "idx/orders", (o) => ({ f: o.file || "", t: o.created }));
    const cnt: Record<string, { n: number; l: number }> = {};
    for (const o of ords) if (o.f) { const c = (cnt[o.f] = cnt[o.f] || { n: 0, l: 0 }); c.n++; c.l = Math.max(c.l, o.t || 0); }
    const partial = IDX_PARTIAL; IDX_PARTIAL = false;
    return json(req, { partial, clients: files.map((f: any) => ({ ...f, orders: cnt[f.file]?.n || 0, last: cnt[f.file]?.l || null })) });
  }
  if (action === "clients-search") {
    const q = str(body.q, 40).trim(); if (!q) return json(req, { clients: [] });
    const digits = q.replace(/\D/g, ""), ql = q.toLowerCase();
    const files = await listJSON<CFile>("file/");
    const orders = await listJSON<Order>("order/");
    const hit = files.filter((f) => f.file === digits || (digits.length >= 3 && (f.file.includes(digits) || f.phone.replace(/\D/g, "").includes(digits))) ||
      f.name.toLowerCase().includes(ql) || (f.members || []).some((m) => m.name.toLowerCase().includes(ql)));
    return json(req, { clients: hit.slice(0, 20).map((f) => { const os = orders.filter((o) => o.file === f.file);
      return { file: f.file, name: f.name, phone: f.phone, hasMeas: !!(f.meas && Object.keys(f.meas).length), members: (f.members || []).map((m) => ({ id: m.id, name: m.name, hasMeas: !!(m.meas && Object.keys(m.meas).length) })),
        orders: os.length, last: os.reduce((a, o) => Math.max(a, o.created), 0) || null }; }) });
  }
  /* ===== العميل نسي رقمه السري: يرجع الدخول بآخر ٤ أرقام، ويختار رقم جديد ===== */
  if (action === "pin-reset") {
    const fn = str(body.file, 8).replace(/\D/g, "");
    const r = await update<CFile>("file/" + fn, (x) => { delete x.salt; delete x.pin; });
    if (typeof r === "string") return err(req, r);
    await clear(["cust/file/" + fn]);
    return json(req, { ok: true });
  }
  if (action === "member-add") {
    const name = str(body.name, 40).trim(); if (name.length < 2) return err(req, "اكتب اسم الشخص");
    const m: Member = { id: rid(5), name, meas: {}, created: Date.now() };
    const r = await update<CFile>("file/" + str(body.file, 8), (x) => { if ((x.members || []).length >= 15) return "وصل الملف للحد الأعلى"; (x.members = x.members || []).push(m); });
    return typeof r === "string" ? err(req, r) : json(req, { member: { id: m.id, name: m.name }, members: (r.members || []).map((y) => ({ id: y.id, name: y.name })) });
  }
  if (action === "member-del") {
    const r = await update<CFile>("file/" + str(body.file, 8), (x) => { x.members = (x.members || []).filter((y) => y.id !== str(body.member, 8)); });
    return typeof r === "string" ? err(req, r) : json(req, { ok: true });
  }
  /* ===== ملف عميل: إضافة جديد أو تعديل الاسم والجوال (رقم الملف ما يتغير) ===== */
  if (action === "file-save") {
    const name = str(body.name, 40).trim(), phone = normPhone(body.phone), fno = str(body.file, 8).replace(/\D/g, "");
    if (name.length < 2) return err(req, "اكتب اسم العميل");
    if (!phone) return err(req, "رقم الجوال غير صحيح");
    const ik = "filephone/" + hkey(phone), owner = (await s.get(ik)) as string | null;
    if (!fno) {
      if (owner) return err(req, "هذا الجوال له ملف من قبل: رقم " + owner);
      const n = await ensureFile(phone, name);
      return json(req, { file: n, created: true });
    }
    const old = (await s.get("file/" + fno, { type: "json" })) as CFile | null;
    if (!old) return err(req, "الملف غير موجود", 404);
    if (owner && owner !== fno) return err(req, "هذا الجوال مسجّل في ملف ثاني: رقم " + owner);
    if (old.phone !== phone) {
      if (!(await s.set(ik, fno, { onlyIfNew: true })).modified && (await s.get(ik)) !== fno) return err(req, "هذا الجوال مسجّل في ملف ثاني");
      await s.delete("filephone/" + hkey(old.phone));
    }
    const r = await update<CFile>("file/" + fno, (x) => { x.name = name; x.phone = phone; });
    return typeof r === "string" ? err(req, r) : json(req, { file: fno, name, phone });
  }
  /* ===== شخص داخل ملف يطلع بملف مستقل: مقاساته وطلباته السابقة تنتقل معه ===== */
  if (action === "member-split") {
    const fno = str(body.file, 8), mid = str(body.member, 8), phone = normPhone(body.phone);
    if (!phone) return err(req, "اكتب جوال الشخص (لازم لكل ملف جوال خاص)");
    if (await s.get("filephone/" + hkey(phone))) return err(req, "هذا الجوال له ملف من قبل: رقم " + (await s.get("filephone/" + hkey(phone))));
    const f = (await s.get("file/" + fno, { type: "json" })) as CFile | null;
    const m = f && (f.members || []).find((y) => y.id === mid);
    if (!f || !m) return err(req, "الشخص غير موجود في الملف", 404);
    const n = await ensureFile(phone, m.name);
    await update<CFile>("file/" + n, (x) => { if (m.meas && Object.keys(m.meas).length) { x.meas = m.meas; x.measAt = m.measAt || Date.now(); } });
    let moved = 0;
    for await (const page of s.list({ prefix: "order/", paginate: true })) for (const b of page.blobs) {
      const o = (await s.get(b.key, { type: "json" })) as Order | null;
      if (o && o.file === fno && o.member === mid) { await update<Order>(b.key, (x) => { x.file = n; x.member = ""; x.phone = phone; }); moved++; }
    }
    await update<CFile>("file/" + fno, (x) => { x.members = (x.members || []).filter((y) => y.id !== mid); });
    return json(req, { file: n, moved });
  }
  /* ===== استيراد العملاء القدامى (للمدير): ملف لكل جوال، والباقين أشخاص داخله. يضيف بس، ما يغيّر الموجود ===== */
  if (action === "clients-import") {
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 60) : [];
    let last = Number(await s.get("config/file-last")) || 10000;
    let made = 0, exist = 0, bad = 0; const first = last + 1;
    for (const r of rows) {
      const phone = normPhone(r && r.phone), name = str(r && r.name, 40);
      if (!phone || name.length < 2) { bad++; continue; }
      const ik = "filephone/" + hkey(phone);
      if (await s.get(ik)) { exist++; continue; }
      const members: Member[] = (Array.isArray(r.members) ? r.members : []).map((x: unknown) => str(x, 40)).filter((x: string) => x.length >= 2).slice(0, 15)
        .map((x: string) => ({ id: rid(5), name: x, meas: {}, created: Date.now() }));
      let ok = false;
      for (let i = 0; i < 30 && !ok; i++) {
        const n = String(++last);
        const rec: CFile = { file: n, name, phone, created: Date.now(), ...(members.length ? { members } : {}) };
        if ((await s.setJSON("file/" + n, rec, { onlyIfNew: true })).modified) {
          if ((await s.set(ik, n, { onlyIfNew: true })).modified) ok = true; else { await s.delete("file/" + n); exist++; break; }
        }
      }
      if (ok) made++;
    }
    const cur = Number(await s.get("config/file-last")) || 0;
    await s.set("config/file-last", String(Math.max(cur, last)));
    return json(req, { made, exist, bad, from: made ? first : 0, to: made ? last : 0 });
  }
  /* ===== الحسابات اليومية (للمدير فقط) ===== */
  if (action === "acc-add" || action === "acc-update") {
    const e = body.entry || {};
    const date = str(e.date, 10), type = e.type === "out" ? "out" : e.type === "in" ? "in" : "";
    const amount = Math.round(Number(e.amount) * 100) / 100;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return err(req, "التاريخ غير صحيح");
    if (!type) return err(req, "اختر دخل أو مصروف");
    if (!(amount > 0 && amount < 10000000)) return err(req, "اكتب المبلغ");
    const rec: any = { date, type, amount, cat: str(e.cat, 40) || "أخرى", method: str(e.method, 20) || "نقد", note: str(e.note, 200), order: str(e.order, 10), t: Date.now() };
    const party = str(e.party, 80);
    let key = str(body.key, 80), old: any = null;
    if (action === "acc-update") {
      if (!key.startsWith("acc/") || !(await s.get(key))) return err(req, "القيد غير موجود", 404);
      old = await s.get(key, { type: "json" });
      if (!key.startsWith("acc/" + date + "/")) { await s.delete(key); key = "acc/" + date + "/" + key.split("/").pop(); }
    } else key = "acc/" + date + "/" + Date.now() + "-" + rid(4);
    // سند للقيد: الافتراضي «بدون»، ولو اختار «سند» ياخذ رقم من نفس تسلسل السندات (ويبقى رقمه لو تعدّل القيد)
    if (e.vch) { rec.vno = old?.vno || (await takeVno()); if (party) rec.party = party; }
    if (old?.vno && !rec.vno) await s.delete("vch/" + old.vno);
    if (action === "acc-update") await s.setJSON(key, { ...rec, t: old.t, edited: Date.now() });
    else await s.setJSON(key, rec);
    if (rec.vno) await s.setJSON("vch/" + rec.vno, { ...rec, key, t: old?.t || rec.t });
    return json(req, { ok: true, key, vno: rec.vno || 0 });
  }
  if (action === "acc-del") {
    const key = str(body.key, 80);
    if (!key.startsWith("acc/")) return err(req, "القيد غير موجود", 404);
    const old: any = await s.get(key, { type: "json" });
    if (old?.vno) await s.delete("vch/" + old.vno);
    await s.delete(key); return json(req, { ok: true });
  }
  /* ===== إرسال إشعار للعملاء: عروض، مواسم، قماش جديد ===== */
  if (action === "push-stats") {
    const L = await allSubs();
    return json(req, { cust: new Set(L.filter((x) => x.role === "cust").map((x) => x.file)).size, team: L.filter((x) => x.role !== "cust").length, devices: L.length });
  }
  if (action === "push-send") {
    const title = str(body.title, 60), text = str(body.body, 240);
    if (!title || !text) return err(req, "اكتب عنوان الإشعار ونصّه");
    let files: Set<string> | null = null;
    const kw = str(body.kw, 40).trim();
    if (body.aud === "fabric") {
      if (!kw) return err(req, "اكتب اسم القماش أو جزء منه");
      files = new Set((await listJSON<Order>("order/")).filter((o) => o.file && [o.fabric, ...(o.items || []).map((i) => i.fabric + " " + (i.color || ""))].join(" ").includes(kw)).map((o) => o.file as string));
    }
    const url = ["/offers/", "/app/", "/"].includes(body.url) ? body.url : "/app/";
    const n = await pushFiles(files, { title, body: text, url, tag: "bc-" + Date.now() });
    return json(req, { sent: n, matched: files ? files.size : null });
  }
  /* سندات القيود اليدوية (غير دفعات الفواتير) */
  if (action === "vch-list") return json(req, { list: await listJSON<any>("vch/") });
  if (action === "acc-list") {
    const from = str(body.from, 10), to = str(body.to, 10);
    const ok = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
    let prefix = "acc/";
    if (ok(from) && ok(to) && from.slice(0, 7) === to.slice(0, 7)) prefix = "acc/" + from.slice(0, 7);
    const { blobs } = await s.list({ prefix });
    const keys = blobs.map((b) => b.key).filter((k) => { const d = k.slice(4, 14); return (!ok(from) || d >= from) && (!ok(to) || d <= to); });
    const rows = await Promise.all(keys.map(async (k) => ({ key: k, ...((await s.get(k, { type: "json" })) as any) })));
    const cl = await listJSON<any>("close/" + (prefix.length > 4 ? prefix.slice(4) : ""));
    const targets = ((await s.get("config/targets", { type: "json" })) as any) || {};
    return json(req, { entries: rows.filter((r) => r.date).sort((a, b) => (a.date + a.t).localeCompare(b.date + b.t)),
      closes: cl.filter((c) => (!ok(from) || c.date >= from) && (!ok(to) || c.date <= to)), targets });
  }
  if (action === "order-deliver") return deliver(req, body);
  if (action === "order-tailor") return setTailor(req, body);
  if (action === "reqs") {
    const { blobs } = await s.list({ prefix: "req/" });
    const rows = await Promise.all(blobs.map(async (b) => ({ key: b.key, ...((await s.get(b.key, { type: "json" })) as any) })));
    return json(req, { reqs: rows.sort((a, b) => b.t - a.t).slice(0, 100) });
  }
  if (action === "req-status") {
    const key = str(body.key, 80); if (!key.startsWith("req/")) return err(req, "غير موجود", 404);
    const st = ["new", "confirmed", "done", "rejected"].includes(body.status) ? body.status : "";
    if (!st) return err(req, "حالة غير معروفة");
    const r = await update<any>(key, (x) => { x.status = st; if (body.order) x.order = str(body.order, 10); x.updated = Date.now(); });
    return typeof r === "string" ? err(req, r) : json(req, { req: { key, ...r } });
  }
  // حملة الموسم: العملاء اللي مقاساتهم محفوظة
  if (action === "meas-clients") {
    const files = (await listJSON<CFile>("file/")).filter((f) => f.meas && Object.keys(f.meas).length);
    const orders = await listJSON<Order>("order/");
    const last: Record<string, { t: number; n: number }> = {};
    for (const o of orders) if (o.file) { const x = last[o.file] || { t: 0, n: 0 }; x.n++; x.t = Math.max(x.t, o.created); last[o.file] = x; }
    return json(req, { clients: files.map((f) => ({ file: f.file, name: f.name, phone: f.phone, measAt: f.measAt || null, lastOrder: last[f.file]?.t || null, orders: last[f.file]?.n || 0 }))
      .sort((a, b) => (a.lastOrder || 0) - (b.lastOrder || 0)) });
  }
  /* ===== تقفيل الصندوق اليومي ===== */
  if (action === "close-set") {
    const date = str(body.date, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return err(req, "التاريخ غير صحيح");
    if (body.remove) { await s.delete("close/" + date); return json(req, { ok: true }); }
    const n = (v: unknown) => Math.round((Number(v) || 0) * 100) / 100;
    const rec = { date, opening: n(body.opening), expected: n(body.expected), counted: n(body.counted), diff: n(n(body.counted) - n(body.expected)), note: str(body.note, 200), t: Date.now() };
    await s.setJSON("close/" + date, rec); return json(req, { close: rec });
  }
  if (action === "target-set") {
    const m = str(body.month, 7); if (!/^\d{4}-\d{2}$/.test(m)) return err(req, "الشهر غير صحيح");
    const t = ((await s.get("config/targets", { type: "json" })) as any) || {};
    const a = money2(body.amount); if (a) t[m] = a; else delete t[m];
    await s.setJSON("config/targets", t); return json(req, { targets: t });
  }
  /* ===== مخزون الأقمشة ===== */
  if (action === "inv-list") {
    const items = await listJSON<Inv>("inv/");
    return json(req, { items: items.sort((a, b) => a.name.localeCompare(b.name, "ar")) });
  }
  if (action === "inv-save") {
    const i = body.item || {}; const name = str(i.name, 60); if (!name) return err(req, "اكتب اسم القماش");
    const all = await listJSON<Inv>("inv/");
    if (all.some((x) => x.name === name && x.id !== i.id)) return err(req, "فيه قماش بنفس الاسم");
    const base = { name, min: money2(i.min), cost: money2(i.cost), supplier: str(i.supplier, 60), faces: Number(i.faces) === 1 ? 1 : 2, mname: str(i.mname, 60) };
    if (i.id) { const r = await update<Inv>("inv/" + str(i.id, 12), (x) => { Object.assign(x, base); }); return typeof r === "string" ? err(req, r) : json(req, { item: r }); }
    const it: Inv = { id: rid(8), ...base, meters: 0, created: Date.now() };
    await s.setJSON("inv/" + it.id, it);
    const m = money2(i.meters); if (m) { await invMove(name, m, "رصيد افتتاحي"); it.meters = m; }
    return json(req, { item: it });
  }
  if (action === "inv-move") {
    const it = (await s.get("inv/" + str(body.id, 12), { type: "json" })) as Inv | null; if (!it) return err(req, "غير موجود", 404);
    const d = Math.round(Number(body.delta) * 100) / 100; if (!d || Math.abs(d) > 100000) return err(req, "اكتب الكمية");
    await invMove(it.name, d, str(body.note, 120) || (d > 0 ? "توريد" : "صرف"));
    // التوريد بسعر: ينقيد مصروف أقمشة في الحسابات
    const cost = money2(body.cost);
    if (d > 0 && cost && body.toAcc !== false) await s.setJSON("acc/" + today() + "/" + Date.now() + "-" + rid(4), { date: today(), type: "out", amount: cost, cat: "أقمشة ومواد", method: str(body.method, 20) || "تحويل بنكي", note: "توريد " + d + " م " + it.name, order: "", t: Date.now(), auto: true });
    return json(req, { item: await s.get("inv/" + it.id, { type: "json" }) });
  }
  if (action === "inv-log") {
    const l = await listJSON<any>("invlog/" + str(body.id, 12) + "/");
    return json(req, { log: l.sort((a, b) => b.t - a.t).slice(0, 60) });
  }
  if (action === "inv-del") { await s.delete("inv/" + str(body.id, 12)); return json(req, { ok: true }); }
  /* ===== الموظفين: رواتب وسلف ومكافآت وخصومات ===== */
  if (action === "emp-list") {
    const m = str(body.month, 7);
    const emps = await listJSON<any>("emp/");
    const items = /^\d{4}-\d{2}$/.test(m) ? await Promise.all((await s.list({ prefix: "empx/" + m + "/" })).blobs.map(async (b) => ({ key: b.key, ...((await s.get(b.key, { type: "json" })) as any) }))) : [];
    return json(req, { emps: emps.sort((a, b) => a.created - b.created), items: items.sort((a, b) => a.t - b.t) });
  }
  if (action === "emp-save") {
    const e = body.emp || {}; const name = str(e.name, 40); if (!name) return err(req, "اكتب اسم الموظف");
    const base = { name, role: str(e.role, 30), phone: str(e.phone, 20), salary: money2(e.salary), active: e.active !== false };
    if (e.id) { const r = await update<any>("emp/" + str(e.id, 12), (x) => { Object.assign(x, base); }); return typeof r === "string" ? err(req, r) : json(req, { emp: r }); }
    const emp = { id: rid(8), ...base, created: Date.now() }; await s.setJSON("emp/" + emp.id, emp); return json(req, { emp });
  }
  /* ===== التقارير ===== */
  if (action === "empx-all") { // كل حركات الموظفين (كل الشهور)
    const items = await Promise.all((await s.list({ prefix: "empx/" })).blobs.map(async (b) => ({ key: b.key, ...((await s.get(b.key, { type: "json" })) as any) })));
    return json(req, { emps: await listJSON<any>("emp/"), items: items.sort((a, b) => a.t - b.t) });
  }
  if (action === "notes-get") return json(req, { notes: ((await s.get("config/acct-notes", { type: "json" })) as any[]) || [] });
  if (action === "notes-save") { // ملاحظات المحاسب: مالية · خطط تطويرية · أهداف
    const L = (Array.isArray(body.notes) ? body.notes : []).slice(0, 300).map((n: any) => ({ id: str(n.id, 12) || rid(6), k: ["fin", "plan", "goal"].includes(n.k) ? n.k : "fin", text: str(n.text, 500), done: !!n.done, t: Number(n.t) || Date.now(), due: /^20\d\d-\d\d-\d\d$/.test(String(n.due || "")) ? String(n.due) : "",
      amount: money2(n.amount), from: /^20\d\d-\d\d-\d\d$/.test(String(n.from || "")) ? String(n.from) : "", to: /^20\d\d-\d\d-\d\d$/.test(String(n.to || "")) ? String(n.to) : "", freq: str(n.freq, 4),
      inst: (Array.isArray(n.inst) ? n.inst : []).slice(0, 400).map((x: any) => ({ d: /^20\d\d-\d\d-\d\d$/.test(String(x.d || "")) ? String(x.d) : "", a: money2(x.a), done: !!x.done, dt: /^20\d\d-\d\d-\d\d$/.test(String(x.dt || "")) ? String(x.dt) : "", where: str(x.where, 200), acc: str(x.acc, 80) })) })).filter((n: any) => n.text);
    await s.setJSON("config/acct-notes", L); return json(req, { notes: L });
  }
  if (action === "emp-del") { await s.delete("emp/" + str(body.id, 12)); return json(req, { ok: true }); }
  if (action === "empx-add") {
    const x = body.item || {}; const m = str(x.month, 7); if (!/^\d{4}-\d{2}$/.test(m)) return err(req, "الشهر غير صحيح");
    const type = ["adv", "bonus", "ded", "paid"].includes(x.type) ? x.type : ""; if (!type) return err(req, "نوع غير معروف");
    const amount = money2(x.amount); if (!amount) return err(req, "اكتب المبلغ");
    const emp = (await s.get("emp/" + str(x.emp, 12), { type: "json" })) as any; if (!emp) return err(req, "الموظف غير موجود", 404);
    let accKey = "";
    if ((type === "adv" || type === "paid") && x.toAcc !== false) {
      accKey = "acc/" + today() + "/" + Date.now() + "-" + rid(4);
      await s.setJSON(accKey, { date: today(), type: "out", amount, cat: type === "adv" ? "سلف موظفين" : "رواتب وأجور", method: str(x.method, 20) || "نقد", note: (type === "adv" ? "سلفة " : "راتب " + m + " · ") + emp.name + (x.note ? " · " + str(x.note, 80) : ""), order: "", t: Date.now(), auto: true });
    }
    const key = "empx/" + m + "/" + Date.now() + "-" + rid(4);
    const rec = { emp: emp.id, month: m, type, amount, note: str(x.note, 120), method: str(x.method, 20), accKey, t: Date.now() };
    await s.setJSON(key, rec); return json(req, { item: { key, ...rec } });
  }
  if (action === "empx-del") {
    const key = str(body.key, 80); if (!key.startsWith("empx/")) return err(req, "غير موجود", 404);
    const r = (await s.get(key, { type: "json" })) as any; if (r?.accKey?.startsWith("acc/")) await s.delete(r.accKey);
    await s.delete(key); return json(req, { ok: true });
  }

  if (action === "staff-code-set") {
    const c = str(body.code, 12);
    if (!/^\d{6,10}$/.test(c)) return err(req, "رمز الموظفين لازم يكون من ٦ إلى ١٠ أرقام");
    if (c === Netlify.env.get("OWNER_CODE")) return err(req, "اختر رمزاً غير رمز المدير");
    const salt = randomBytes(12).toString("hex");
    await s.setJSON("config/staff-code", { salt, hash: pinHash(c, salt), t: Date.now() });
    return json(req, { ok: true });
  }

  if (action === "orders") {
    const list = await listJSON<Order>("order/");
    for (const o of list) if (!o.file) { o.file = await ensureFile(o.phone, o.name); await update<Order>("order/" + o.id, (x) => { x.file = o.file; }); }
    // الدفعات القديمة بدون رقم سند: تاخذ أرقام بالترتيب حسب وقتها (مرة وحدة)
    const miss = list.flatMap((o) => (o.pays || []).filter((p) => !p.no).map((p) => ({ o, p }))).sort((a, b) => a.p.t - b.p.t);
    if (miss.length) {
      let n = await takeVno(miss.length); const by: Record<string, Record<number, number>> = {};
      for (const m of miss) { m.p.no = n; (by[m.o.id] = by[m.o.id] || {})[m.p.t] = n; n++; }
      for (const id of Object.keys(by)) await update<Order>("order/" + id, (x) => { for (const p of x.pays || []) if (!p.no && by[id][p.t]) p.no = by[id][p.t]; });
    }
    const costs = ((await s.get("config/costs", { type: "json" })) as any) || { labor: 0, extras: 0 };
    return json(req, { orders: list.sort((a, b) => b.created - a.created).map(({ fails, lockUntil, ...o }) => o), costs, settings: await settings() });
  }
  /* ===== الخطة المالية: الفواتير الثابتة + الميزانيات + يوم الرواتب ===== */
  if (action === "plan-get") {
    const plan = ((await s.get("config/plan", { type: "json" })) as any) || { bills: [], budgets: {}, payday: 27 };
    const m = /^\d{4}-\d{2}$/.test(String(body.month)) ? body.month : today().slice(0, 7);
    const paid = await listJSON<any>("billpaid/" + m + "/");
    const prior = ((await s.get("config/prior", { type: "json" })) as any) || {};
    return json(req, { plan, paid, prior });
  }
  /* مبيعات الأشهر اللي قبل التطبيق (من ملفات Excel) عشان تنبيه ضريبة القيمة المضافة يحسب آخر ١٢ شهر صح */
  if (action === "prior-set") {
    const p: Record<string, number> = {};
    for (const [k, v] of Object.entries(body.prior || {})) { const n = money2(v); if (/^\d{4}-\d{2}$/.test(k) && n) p[k] = n; }
    await s.setJSON("config/prior", p); return json(req, { prior: p });
  }
  if (action === "plan-save") {
    const p = body.plan || {};
    const bills = (Array.isArray(p.bills) ? p.bills : []).slice(0, 40).map((b: any) => ({
      id: str(b.id, 10) || rid(6), name: str(b.name, 40), cat: str(b.cat, 40) || "مصاريف متنوعة", amount: money2(b.amount),
      day: Math.max(1, Math.min(31, parseInt(b.day) || 1)),
      every: ["monthly", "2m", "3m", "6m", "yearly", "custom"].includes(b.every) ? b.every : "monthly",
      // الأشهر اللي تستحق فيها (لكل الأنواع غير الشهري)
      months: [...new Set((Array.isArray(b.months) ? b.months : b.month ? [b.month] : []).map((m: any) => parseInt(m)).filter((m: number) => m >= 1 && m <= 12))].sort((x: any, y: any) => x - y).slice(0, 12),
      method: str(b.method, 20) || "تحويل بنكي" })).filter((b: any) => b.name);
    const budgets: Record<string, number> = {};
    for (const [k, v] of Object.entries(p.budgets || {})) { const n = money2(v); if (n) budgets[str(k, 40)] = n; }
    const plan = { bills, budgets, payday: Math.max(1, Math.min(31, parseInt(p.payday) || 27)) };
    await s.setJSON("config/plan", plan); return json(req, { plan });
  }
  if (action === "bill-pay") {
    const m = str(body.month, 7); if (!/^\d{4}-\d{2}$/.test(m)) return err(req, "الشهر غير صحيح");
    const plan = ((await s.get("config/plan", { type: "json" })) as any) || { bills: [] };
    const b = (plan.bills || []).find((x: any) => x.id === body.id); if (!b) return err(req, "الفاتورة غير موجودة", 404);
    const pk = "billpaid/" + m + "/" + b.id;
    if (body.undo) { const r = (await s.get(pk, { type: "json" })) as any; if (r?.accKey) await s.delete(r.accKey); await s.delete(pk); return json(req, { ok: true }); }
    if (await s.get(pk)) return err(req, "انقيدت من قبل");
    const amount = money2(body.amount) || b.amount; if (!amount) return err(req, "اكتب المبلغ");
    const accKey = "acc/" + today() + "/" + Date.now() + "-" + rid(4);
    await s.setJSON(accKey, { date: today(), type: "out", amount, cat: b.cat, method: str(body.method, 20) || b.method, note: b.name + " · " + m, order: "", t: Date.now(), auto: true });
    const rec = { id: b.id, month: m, amount, accKey, t: Date.now() }; await s.setJSON(pk, rec);
    return json(req, { paid: rec });
  }
  /* ===== حذف ملف عميل (للتجارب): رمز المالك، وما ينحذف لو له طلبات ===== */
  if (action === "file-delete") {
    const oc = await ownerCheck(body.code, context.ip);
    if (oc === "locked") return err(req, "محاولات كثيرة، جرّب بعد ربع ساعة", 429);
    if (oc !== "ok") return err(req, "رمز المالك غير صحيح", 401);
    const fn = str(body.file, 8);
    const f = (await s.get("file/" + fn, { type: "json" })) as CFile | null; if (!f) return err(req, "الملف غير موجود", 404);
    const n = (await listJSON<Order>("order/")).filter((o) => o.file === fn).length;
    if (n) return err(req, "للملف " + n + " طلب. احذف طلباته أول، بعدها احذف الملف");
    await s.delete("file/" + fn); if ((await s.get("filephone/" + hkey(f.phone))) === fn) await s.delete("filephone/" + hkey(f.phone));
    return json(req, { ok: true });
  }
  if (action === "settings-get") return json(req, { settings: await settings() });
  if (action === "settings-set") {
    const v = { review: str(body.review, 300), refFriend: str(body.refFriend, 120), refReward: str(body.refReward, 160),
      loyal6: Math.max(0, Math.min(100, Number(body.loyal6) || 0)), refAmt: money2(body.refAmt), ship: money2(body.ship), shipPer: Math.max(1, Math.min(50, parseInt(body.shipPer) || 5)),
      seller: str(body.seller, 120), vatNo: String(body.vatNo || "").replace(/\D/g, "").slice(0, 15) };
    if (v.vatNo && !/^3\d{13}3$/.test(v.vatNo)) return err(req, "الرقم الضريبي لازم ١٥ رقم يبدأ وينتهي بـ 3");
    if (v.review && !/^https:\/\//.test(v.review)) return err(req, "رابط التقييم لازم يبدأ بـ https://");
    await s.setJSON("config/settings", v); return json(req, { settings: await settings() });
  }
  if (action === "refs") {
    const orders = await listJSON<Order>("order/");
    const by: Record<string, Set<string>> = {}; const names: Record<string, string[]> = {};
    for (const o of orders) if (o.ref && o.file && o.ref !== o.file) { (by[o.ref] = by[o.ref] || new Set()).add(o.file); (names[o.ref] = names[o.ref] || []); if (!names[o.ref].includes(o.name)) names[o.ref].push(o.name); }
    const rows = await Promise.all(Object.keys(by).map(async (k) => { const f = (await s.get("file/" + k, { type: "json" })) as CFile | null; return { file: k, name: f?.name || "", phone: f?.phone || "", count: by[k].size, friends: names[k].slice(0, 10) }; }));
    return json(req, { refs: rows.sort((a, b) => b.count - a.count) });
  }
  // نسخة احتياطية كاملة (بدون الأرقام السرية)
  if (action === "backup") {
    const out: Record<string, any> = {};
    for (const p of ["file/", "order/", "acc/", "vch/", "inv/", "invlog/", "emp/", "empx/", "close/", "req/", "pref/", "gift/", "booking/"]) {
      const { blobs } = await s.list({ prefix: p });
      out[p.slice(0, -1)] = await Promise.all(blobs.map(async (b) => {
        const v: any = await s.get(b.key, { type: "json" }); if (v && typeof v === "object") { delete v.salt; delete v.pin; delete v.fails; delete v.lockUntil; }
        return { key: b.key, ...(v && typeof v === "object" ? v : { value: v }) };
      }));
    }
    // بطاقات الولاء في مخزن مستقل
    const ls = loyaltyStore();
    out.card = await Promise.all((await ls.list({ prefix: "card/" })).blobs.map(async (b) => { const { salt, hash, fails, lockUntil, ...c } = ((await ls.get(b.key, { type: "json" })) || {}) as any; return { key: b.key, ...c }; }));
    for (const k of ["seats", "targets", "costs", "settings", "plan", "prior", "acct-notes"]) out["config_" + k] = await s.get("config/" + k, { type: "json" });
    return json(req, { at: Date.now(), data: out });
  }
  /* ===== النسخ الاحتياطي التلقائي والاسترجاع (للمدير فقط) ===== */
  if (action === "backup-list") { const pk: any = await s.get("config/pull-key", { type: "json" }); return json(req, { list: await metas(), pc: pk ? { t: pk.t, last: pk.last || null } : null }); }
  if (action === "backup-key-new") {
    const key = rid(32); await s.setJSON("config/pull-key", { h: createHmac("sha256", SECRET).update("pull:" + key).digest("hex"), t: Date.now() });
    return json(req, { key });
  }
  if (action === "backup-key-off") { await s.delete("config/pull-key"); return json(req, { ok: true }); }
  if (action === "backup-run") { const m = await snapshot(body.safety ? "safety" : "manual", 8000); return json(req, m ? { done: true, meta: m } : { done: false }); }
  if (action === "backup-missing") { const r = await missing(str(body.id, 60)); return r ? json(req, r) : err(req, "النسخة غير موجودة", 404); }
  if (action === "backup-restore-some") {
    const keys = (Array.isArray(body.keys) ? body.keys : []).slice(0, 100).map((k: unknown) => str(k, 200)); if (!keys.length) return err(req, "اختر سجل واحد على الأقل");
    const r = await restoreSome(str(body.id, 60), keys); return r ? json(req, r) : err(req, "النسخة غير موجودة", 404);
  }
  // استرجاع كامل: يتأكد من رمز المالك أول مرة، ويعطي إذن مؤقت يكمل فيه باقي الدفعات
  if (action === "backup-restore-auth") {
    const oc = await ownerCheck(body.code, context.ip);
    if (oc === "locked") return err(req, "محاولات كثيرة، جرّب بعد ربع ساعة", 429);
    if (oc !== "ok") return err(req, "رمز المالك غير صحيح", 401);
    return json(req, { pass: sign({ role: "restore", id: str(body.id, 60), exp: Date.now() + 30 * 60 * 1000 }) });
  }
  if (action === "backup-restore-all") {
    const ps = verify(body.pass); if (!ps || ps.role !== "restore" || ps.id !== str(body.id, 60)) return err(req, "اكتب رمز المالك من جديد", 401);
    try { const r = await restoreAll(str(body.id, 60), str(body.safety, 60)); return r ? json(req, r) : err(req, "النسخة غير موجودة", 404); }
    catch (e: any) { return err(req, String(e?.message || e)); }
  }
  if (action === "costs-set") {
    // بنود تكلفة الثوب يضيفها المالك ويحذفها براحته؛ مجموعها يصير تكلفة الثوب الواحد
    const items = Array.isArray(body.items) ? body.items.slice(0, 20).map((x: any) => ({ name: str(x?.name, 40), amount: money2(x?.amount) })).filter((x: any) => x.name || x.amount) : null;
    const c: any = { labor: items ? Math.round(items.reduce((a: number, x: any) => a + x.amount, 0) * 100) / 100 : money2(body.labor), extras: items ? 0 : money2(body.extras),
      meters: money2(body.meters) || 4, margin: Math.max(0, Math.min(90, Number(body.margin) || 40)), t: Date.now() };
    if (items) c.items = items;
    await s.setJSON("config/costs", c); return json(req, { costs: c });
  }
  if (action === "order-save") {
    const o = body.order || {};
    const phone = normPhone(o.phone);
    if (!phone) return err(req, "رقم جوال العميل غير صحيح");
    const fields = { name: str(o.name, 40), phone, item: str(o.item, 80), fabric: str(o.fabric, 60), tailor: str(o.tailor, 30), due: str(o.due, 10), note: str(o.note, 200) };
    if (!fields.name || (!fields.item && !(Array.isArray(o.items) && o.items.length))) return err(req, "اكتب اسم العميل وأضف ثوب واحد على الأقل");
    const stage = Math.max(0, Math.min(STAGES - 1, parseInt(o.stage) || 0));
    const file = await ensureFile(phone, fields.name);
    const bill: any = { qty: Math.max(1, Math.min(99, parseInt(o.qty) || 1)), unit: money2(o.unit), disc: money2(o.disc),
      discWhy: ["loyal6", "free11", "ref", "offer", "other"].includes(o.discWhy) && money2(o.disc) ? o.discWhy : "", ship: money2(o.ship) };
    const refIn = str(o.ref, 8).replace(/\D/g, "");
    if (refIn) {
      if (refIn === file) return err(req, "كود الدعوة هو نفس رقم ملف العميل");
      if (!(await s.get("file/" + refIn))) return err(req, "كود الدعوة (رقم الملف) غير موجود");
      bill.ref = refIn;
    } else bill.ref = "";
    // من أين عرفنا العميل (لقياس التسويق)
    bill.src = ["انستقرام","تيك توك","سناب شات","قوقل ماب","الموقع","صديق أو قريب","مرّ من المحل","عميل قديم","أخرى"].includes(o.src) ? o.src : "";
    // تفاصيل «أخرى»: للمدير فقط (ما ترجع أبداً في ردّ الموظفين)
    bill.srcOther = bill.src === "أخرى" ? str(o.srcOther, 80) : "";
    const items = cleanItems(o.items);
    if (items.length) {
      bill.qty = items.reduce((a, x) => a + x.qty, 0);
      bill.sub = Math.round(items.reduce((a, x) => a + x.qty * x.price, 0) * 100) / 100;
      bill.unit = Math.round(bill.sub / bill.qty * 100) / 100;
      fields.fabric = [...new Set(items.map((x) => x.fabric).filter(Boolean))].join("، ").slice(0, 120);
      if (!fields.item) fields.item = bill.qty + (bill.qty === 1 ? " ثوب" : bill.qty === 2 ? " ثوبين" : " ثياب");
    } else bill.sub = Math.round(bill.qty * bill.unit * 100) / 100;
    bill.items = items; bill.pnote = str(o.pnote, 400); bill.member = str(o.member, 8);
    bill.fee = money2(o.fee); // رسوم المشغّل (مدى/تابي…) تنخصم من الربح
    if (o.mp != null) bill.mp = !!o.mp; // «التكلفة» من وضع التعديل: الربح = المبلغ الكلي − رسوم المشغّل
    if (o.pm != null) bill.pm = str(o.pm, 20);
    if (o.ext) bill.ext = true; // شغل خارجي (تعديل ثوب مو من عندنا)
    bill.issued = /^20\d\d-\d\d-\d\d$/.test(String(o.issued || "")) ? String(o.issued) : "";
    // الأمتار لكل قماش (مجموع البنود)
    const want: Record<string, number> = {};
    if (items.length) for (const x of items) { if (x.fabric && x.meters) want[x.fabric] = (want[x.fabric] || 0) + x.meters; }
    else if (fields.fabric && money2(o.invM)) want[fields.fabric] = money2(o.invM);
    const old = o.id ? ((await s.get("order/" + str(o.id, 10), { type: "json" })) as Order | null) : null;
    const oldLines = old ? (old.invLines || (old.invName && old.invM ? [{ name: old.invName, m: old.invM }] : [])) : [];
    const syncInv = async (id: string) => {
      const note = "طلب #" + id + " · " + fields.name;
      const newLines = Object.entries(want).map(([name, m]) => ({ name, m: Math.round(m * 100) / 100 }));
      const same = JSON.stringify([...oldLines].sort((a, b) => a.name.localeCompare(b.name))) === JSON.stringify([...newLines].sort((a, b) => a.name.localeCompare(b.name)));
      if (same) return { invLines: oldLines, invName: "", invM: 0 };
      for (const l of oldLines) await invMove(l.name, l.m, "إرجاع " + note);
      const kept: { name: string; m: number }[] = [];
      for (const l of newLines) if (await invMove(l.name, -l.m, note)) kept.push(l);
      return { invLines: kept, invName: "", invM: 0 };
    };
    const m = cleanMeas(body.meas || {});
    const memberId = str(o.member, 8);
    // نسخة المقاسات تنحفظ داخل الطلب نفسه: تعديل ملف العميل بعدين ما يغيّر الفواتير السابقة
    const fRec = (await s.get("file/" + file, { type: "json" })) as CFile | null;
    const curP = fRec ? person(fRec, memberId) : { meas: {}, measAt: null };
    bill.meas = Object.keys(m).length ? m : (old && old.meas ? old.meas : curP.meas);
    // ملف العميل يتحدّث بالمقاسات الجديدة، إلا لو عدّلت طلب قديم وفيه مقاسات أحدث منه في الملف
    const fileOk = !old || !(curP.measAt && curP.measAt > (old.created || 0) + 60000);
    if (Object.keys(m).length && fileOk) await update<CFile>("file/" + file, (x) => {
      const mm = memberId ? (x.members || []).find((y) => y.id === memberId) : null;
      if (mm) { mm.meas = m; mm.measAt = Date.now(); } else if (!memberId) { x.meas = m; x.measAt = Date.now(); } });
    // دفعة جديدة مع الطلب: تنحفظ في الطلب، وتنقيد دخل في الحسابات لو طلبت
    const payAmt = money2(body.pay?.amount), payMethod = str(body.pay?.method, 20) || "نقد";
    // تاريخ القيد في الحسابات = تاريخ إصدار الفاتورة لو كان قبل اليوم (فاتورة متأخرة)
    const accDay = bill.issued && bill.issued < today() ? bill.issued : today();
    const addPay = async (id: string) => {
      if (!payAmt) return null;
      let key = "";
      if (body.pay?.toAcc !== false) {
        key = "acc/" + accDay + "/" + Date.now() + "-" + rid(4);
        await s.setJSON(key, { date: accDay, type: "in", amount: payAmt, cat: "تفصيل ثياب", method: payMethod, note: "دفعة طلب #" + id + " · " + fields.name, order: id, t: Date.now(), auto: true });
      }
      return { t: Date.now(), amount: payAmt, method: payMethod, key, no: await takeVno(), d: accDay };
    };
    if (o.id) {
      if (!old) return err(req, "الطلب غير موجود", 404);
      const pay = await addPay(str(o.id, 10));
      // تغيّر تاريخ الإصدار: قيود الدفعات اللي كانت على التاريخ القديم تنتقل للتاريخ الجديد
      const dayOf = (x: Order) => x.issued || new Date(x.created).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
      const oldDay = dayOf(old), newDay = bill.issued || dayOf(old), moves: Record<string, string> = {};
      if (oldDay !== newDay && newDay <= today()) for (const p of old.pays || []) {
        if (!p.key || !p.key.startsWith("acc/" + oldDay + "/")) continue;
        const e = (await s.get(p.key, { type: "json" })) as any; if (!e || !e.auto) continue;
        const nk = "acc/" + newDay + "/" + p.key.split("/").pop();
        await s.setJSON(nk, { ...e, date: newDay }); await s.delete(p.key); moves[p.key] = nk;
      }
      const inv = await syncInv(str(o.id, 10));
      const cost = await costOf(inv.invLines, items.length ? items.reduce((n, x: any) => n + (x.nocost ? 0 : x.qty), 0) : bill.qty);
      const r = await update<Order>("order/" + str(o.id, 10), (x) => {
        Object.assign(x, fields, bill, inv, { cost }); x.file = file; for (const p of x.pays || []) if (p.key && moves[p.key]) p.key = moves[p.key]; if (pay) (x.pays = x.pays || []).push(pay);
        if (x.stage !== stage) { x.stage = stage; x.history.push({ t: Date.now(), stage }); if (stage === STAGES - 1 && !x.done) x.done = Date.now(); }
        x.updated = Date.now();
      });
      if (typeof r === "string") return err(req, r);
      if (r.stage === STAGES - 1) { await notify(r, "ready"); await pushReady(r); }
      if (!urgentTxt(old?.note || "") && urgentTxt(r.note)) await pushTeam({ title: "⚡ تعديل مستعجل #" + r.id, body: r.name + " · " + r.note, url: "/staff/", tag: "urg-" + r.id });
      return json(req, { order: r });
    }
    const oLast = Number(await s.get("config/order-last")) || 0;
      let n = Math.max(1741, oLast + 1);
    let order: Order | null = null;
    for (let i = 0; i < 20 && !order; i++, n++) {
      const cand: Order = { id: String(n), cert: rid(10), file, ...fields, ...bill, pays: [], stage, created: Date.now(), updated: Date.now(), history: [{ t: Date.now(), stage }], ...(stage === STAGES - 1 ? { done: Date.now() } : {}) };
      if ((await s.setJSON("order/" + cand.id, cand, { onlyIfNew: true })).modified) { order = cand; await s.set("config/order-last", String(Math.max(n, oLast))); }
    }
    if (!order) return err(req, "حاول مرة ثانية");
    await s.set("cert/" + order.cert, order.id);
    const pay = await addPay(order.id);
    const inv = await syncInv(order.id);
    const cost = await costOf(inv.invLines, items.length ? items.reduce((n, x: any) => n + (x.nocost ? 0 : x.qty), 0) : bill.qty);
    { const r = await update<Order>("order/" + order.id, (x) => { if (pay) (x.pays = x.pays || []).push(pay); Object.assign(x, inv, { cost }); }); if (typeof r !== "string") order = r; }
    if (body.wa !== false) await notify(order, order.stage === STAGES - 1 ? "ready" : "received");
    if (order.stage === STAGES - 1) await pushReady(order); else await pushNewOrder(order);
    return json(req, { order });
  }
  // حذف دفعة خاطئة: تنشال من الطلب ومن الحسابات
  /* ===== سداد: دفعة جديدة على الفاتورة، تنقيد في الحسابات اليوم ===== */
  if (action === "order-pay") {
    const id = str(body.id, 10), amount = money2(body.amount), method = str(body.method, 20) || "نقد";
    if (!(amount > 0)) return err(req, "اكتب المبلغ");
    const o0 = (await s.get("order/" + id, { type: "json" })) as Order | null;
    if (!o0) return err(req, "الطلب غير موجود", 404);
    const dReq = String(body.date || ""), day = /^20\d\d-\d\d-\d\d$/.test(dReq) && dReq <= today() ? dReq : today(); // تاريخ السداد اللي يختاره المدير
    const key = "acc/" + day + "/" + Date.now() + "-" + rid(4);
    await s.setJSON(key, { date: day, type: "in", amount, cat: "تفصيل ثياب", method, note: "سداد طلب #" + id + " · " + o0.name, order: id, t: Date.now(), auto: true });
    const no = await takeVno();
    const r = await update<Order>("order/" + id, (x) => { (x.pays = x.pays || []).push({ t: Date.now(), amount, method, key, no, d: day }); x.updated = Date.now(); });
    if (typeof r === "string") { await s.delete(key); return err(req, r); }
    return json(req, { order: r });
  }
  /* ===== تعديل دفعة (المبلغ / الطريقة / التاريخ) بدون ما يتغير رقم الفاتورة، وتتعدل في الحسابات معها ===== */
  if (action === "pay-edit") {
    const id = str(body.id, 10), t = Number(body.t), amount = money2(body.amount), method = str(body.method, 20);
    if (!(amount > 0)) return err(req, "اكتب المبلغ");
    const o0 = (await s.get("order/" + id, { type: "json" })) as Order | null;
    if (!o0) return err(req, "الطلب غير موجود", 404);
    const p0 = (o0.pays || []).find((y) => y.t === t);
    if (!p0) return err(req, "الدفعة غير موجودة", 404);
    const dReq = String(body.date || "");
    let key = p0.key || "";
    if (key.startsWith("acc/")) {
      const e = ((await s.get(key, { type: "json" })) as Record<string, unknown> | null) || { type: "in", cat: "تفصيل ثياب", note: "سداد طلب #" + id + " · " + o0.name, order: id, t: Date.now(), auto: true };
      const oldDay = key.split("/")[1], day = /^20\d\d-\d\d-\d\d$/.test(dReq) && dReq <= today() ? dReq : oldDay;
      const ne = { ...e, date: day, amount, method: method || String(e.method || p0.method || "نقد"), edited: Date.now() };
      if (day !== oldDay) { const nk = "acc/" + day + "/" + key.split("/").pop(); await s.setJSON(nk, ne); await s.delete(key); key = nk; }
      else await s.setJSON(key, ne);
    }
    const r = await update<Order>("order/" + id, (x) => { const p = (x.pays || []).find((y) => y.t === t); if (!p) return "الدفعة غير موجودة"; p.amount = amount; if (method) p.method = method; p.key = key; if (key.startsWith("acc/")) p.d = key.split("/")[1]; else if (/^20\d\d-\d\d-\d\d$/.test(dReq) && dReq <= today()) p.d = dReq; x.updated = Date.now(); });
    if (typeof r === "string") return err(req, r);
    return json(req, { order: r });
  }
  if (action === "pay-del") {
    const t = Number(body.t); let accKey = "";
    const r = await update<Order>("order/" + str(body.id, 10), (x) => { const p = (x.pays || []).find((y) => y.t === t); if (p) accKey = p.key; x.pays = (x.pays || []).filter((y) => y.t !== t); });
    if (typeof r === "string") return err(req, r);
    if (accKey.startsWith("acc/")) await s.delete(accKey);
    return json(req, { order: r });
  }
  // عميل قديم: نجيب ملفه ومقاساته من رقم الجوال
  if (action === "client-find") {
    const p = normPhone(body.phone); if (!p) return json(req, { found: false });
    const fn = await s.get("filephone/" + hkey(p)); if (!fn) return json(req, { found: false });
    const f = (await s.get("file/" + fn, { type: "json" })) as CFile | null;
    if (!f) return json(req, { found: false });
    const orders = (await listJSON<Order>("order/")).filter((o) => o.file === f.file).length;
    return json(req, { found: true, file: f.file, name: f.name, meas: f.meas || {}, measAt: f.measAt || null, orders });
  }
  /* ===== تغيير رقم فاتورة (للمدير): ينقل الطلب لرقم فاضي ويحدّث دفعاته في الحسابات ===== */
  if (action === "order-renum") {
    const id = str(body.id, 10), to = str(body.to, 10).replace(/\D/g, "");
    if (!to || to.length < 3) return err(req, "اكتب الرقم الجديد");
    if (to === id) return err(req, "نفس الرقم");
    const o = (await s.get("order/" + id, { type: "json" })) as Order | null;
    if (!o) return err(req, "الطلب غير موجود", 404);
    if (await s.get("order/" + to)) return err(req, "الرقم " + to + " مستخدم لطلب ثاني");
    const n: Order = { ...o, id: to, updated: Date.now() };
    if (!(await s.setJSON("order/" + to, n, { onlyIfNew: true })).modified) return err(req, "الرقم " + to + " مستخدم لطلب ثاني");
    await s.set("cert/" + o.cert, to);
    for (const p of o.pays || []) if (p.key && p.key.startsWith("acc/")) {
      const e = (await s.get(p.key, { type: "json" })) as any;
      if (e) { e.order = to; if (typeof e.note === "string") e.note = e.note.split(id).join(to); await s.setJSON(p.key, e); }
    }
    await s.delete("order/" + id);
    // الرقم الجاي = أكبر رقم موجود + ١
    const ids = (await s.list({ prefix: "order/" })).blobs.map((b) => Number(b.key.slice(6))).filter((x) => x > 0);
    await s.set("config/order-last", String(Math.max(1740, ...ids)));
    return json(req, { ok: true, id: to, next: Math.max(1740, ...ids) + 1 });
  }
  if (action === "order-delete") {
    const id = str(body.id, 10);
    const o = (await s.get("order/" + id, { type: "json" })) as Order | null;
    if (!o) return err(req, "غير موجود", 404);
    // حذف الطلب ينظّف وراه: دفعاته تنشال من الحسابات، وقماشه يرجع للمخزون
    let pays = 0;
    for (const p of o.pays || []) if (p.key && p.key.startsWith("acc/")) { await s.delete(p.key); pays++; }
    for (const l of o.invLines || (o.invName && o.invM ? [{ name: o.invName, m: o.invM }] : [])) await invMove(l.name, l.m, "إرجاع طلب محذوف #" + id);
    await s.delete("cert/" + o.cert); await s.delete("order/" + id);
    return json(req, { ok: true, pays });
  }
  if (action === "prefs-list") {
    const list = await listJSON<any>("pref/");
    return json(req, { prefs: list.sort((a, b) => b.t - a.t) });
  }
  if (action === "pref-delete") {
    const p = normPhone(body.phone); if (!p) return err(req, "رقم غير صحيح");
    await s.delete("pref/" + hkey(p)); return json(req, { ok: true });
  }
  if (action === "seats-set") {
    const { cfg } = await seatsInfo();
    const next = { open: !!body.open, title: str(body.title, 60), total: Math.max(0, Math.min(5000, parseInt(body.total) || 0)), deadline: str(body.deadline, 10),
      season: body.reset ? "s" + Date.now() : cfg.season };
    await s.setJSON("config/seats", next);
    return json(req, { ok: true, ...(await seatsInfo()) });
  }
  if (action === "bookings") {
    const { cfg, left, booked } = await seatsInfo();
    const list = await listJSON<any>("booking/" + cfg.season + "/");
    return json(req, { cfg, left, booked, bookings: list.sort((a, b) => a.n - b.n) });
  }
  /* ===== رسائل الواتساب التلقائية (Kapso) ===== */
  if (action === "wa-status") {
    if (!waReady()) return json(req, { ready: false });
    try { return json(req, { ready: true, templates: (await listTemplates()).map((t: any) => ({ ...t, label: LABELS[t.name] || t.name })) }); }
    catch (e: any) { return json(req, { ready: true, templates: [], error: String(e?.message || e) }); }
  }
  if (action === "wa-setup") {
    if (!waReady()) return err(req, "أضف KAPSO_API_KEY و KAPSO_PHONE_ID في Netlify أول");
    try { return json(req, { results: (await createTemplates()).map((x) => ({ ...x, label: LABELS[x.name] || x.name })) }); }
    catch (e: any) { return err(req, String(e?.message || e)); }
  }
  if (action === "wa-test") {
    if (!waReady()) return err(req, "أضف KAPSO_API_KEY و KAPSO_PHONE_ID في Netlify أول");
    const p = normPhone(body.phone); if (!p) return err(req, "رقم الجوال غير صحيح");
    try { await sendTemplate(p, "ready", ["تجربة", "0000"]); return json(req, { ok: true }); }
    catch (e: any) { return err(req, String(e?.message || e)); }
  }
  if (action === "wa-resend") {
    const kind = ["received", "ready", "remind", "thanks"].includes(body.kind) ? body.kind : null;
    if (!kind) return err(req, "نوع غير معروف");
    const o = (await s.get("order/" + str(body.id, 10), { type: "json" })) as Order | null;
    if (!o) return err(req, "الطلب غير موجود", 404);
    if (o.wa) delete o.wa[kind];
    await notify(o, kind, { review: (await settings()).review });
    return o.wa && o.wa[kind] ? json(req, { ok: true, wa: o.wa }) : err(req, (o.wa && o.wa.err && o.wa.err.msg) || "ما انرسلت");
  }
  if (action === "gifts") {
    const list = await listJSON<any>("gift/");
    return json(req, { gifts: list.sort((a, b) => b.t - a.t) });
  }
  if (action === "gift-status") {
    const st = ["new", "paid", "used", "cancelled"].includes(body.status) ? body.status : null;
    if (!st) return err(req, "حالة غير معروفة");
    const r = await update<any>("gift/" + str(body.code, 12), (g) => { g.status = st; });
    return typeof r === "string" ? err(req, r) : json(req, { gift: r });
  }
  return err(req, "طلب غير معروف", 404);
};

// إشعار «ثوبك جاهز» لجوال العميل (مرة وحدة لكل طلب)
const pushReady = (o: Order) => once("ready/" + o.id, () => pushFile(o.file, { title: "ثوبك جاهز ✨", body: "هلا " + first(o.name) + "، طلبك رقم " + o.id + " جاهز وينتظرك في إليغانزا. حيّاك في أي وقت.", url: "/app/", tag: "ord-" + o.id }));
// إشعار للفريق عن طلب جديد (والمستعجل يطلع بعنوان مختلف)
const urgentTxt = (t: string) => /مستعجل|عاجل|urgent/i.test(t || "");
const pushNewOrder = (o: Order) => pushTeam({ title: (urgentTxt(o.note) ? "⚡ طلب مستعجل #" : "🧵 طلب جديد #") + o.id, body: o.name + " · " + (o.item || "") + (o.due ? " · التسليم " + o.due : ""), url: "/staff/", tag: "new-" + o.id });

async function setTailor(req: Request, body: any) {
  const t = str(body.tailor, 30);
  const r = await update<Order>("order/" + str(body.id, 10), (x) => { x.tailor = t; x.updated = Date.now(); });
  return typeof r === "string" ? err(req, r) : json(req, { ok: true, id: r.id, tailor: r.tailor });
}
async function deliver(req: Request, body: any) {
  const r = await update<Order>("order/" + str(body.id, 10), (x) => { if (body.undo) delete x.delivered; else { if (x.stage < STAGES - 1) return "الثوب لسه ما صار جاهز"; x.delivered = Date.now(); } x.updated = Date.now(); });
  if (typeof r === "string") return err(req, r);
  if (r.delivered) await notify(r, "thanks", { review: (await settings()).review });
  return json(req, { id: r.id, delivered: r.delivered || null });
}
export const config: Config = { path: "/api/elg/:action", method: ["GET", "POST", "OPTIONS"] };
