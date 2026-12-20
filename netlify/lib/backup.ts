// النسخ الاحتياطي: لقطة كاملة لبيانات البرنامج وبطاقات الولاء، محفوظة في مخزن مستقل (eleganza-backups).
// كل لقطة تنقرأ من جديد بعد الحفظ وتنفحص بصمتها وعددها قبل ما تنحسب ناجحة.
import { getStore } from "@netlify/blobs";
import { createHash, randomBytes } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";

const NAMES = { x: "eleganza-extras", l: "eleganza-loyalty" } as const;
type S = keyof typeof NAMES;
const src = (n: S) => getStore({ name: NAMES[n], consistency: "strong" });
const bk = () => getStore({ name: "eleganza-backups", consistency: "strong" });

type Rec = { e: string; v: string };                 // بصمة السجل ونصه كما هو
type Recs = Record<string, Rec>;                     // المفتاح: "x:order/1750" أو "l:card/ABC"
export type Kind = "daily" | "manual" | "safety";
export type Meta = { id: string; kind: Kind; at: number; day: string; n: number; orders: number; files: number; cards: number; size: number; sha: string; ok: true; drop?: boolean };

const ksa = (t = Date.now()) => new Date(t + 3 * 3600e3).toISOString().slice(0, 10);
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
// الفهارس تنبني لحالها، ومفتاح الكمبيوتر ما يدخل النسخ عشان ما يرجع مفتاح ملغي مع الاسترجاع
const skip = (k: string) => k.startsWith("x:idx/") || k === "x:config/pull-key";
const split = (k: string): [S, string] => [k.slice(0, 1) as S, k.slice(2)];
const count = (r: Recs, p: string) => Object.keys(r).filter((k) => k.startsWith(p)).length;
const COUNTERS = ["x:config/file-last", "x:config/order-last", "x:config/voucher-last"];
const SECRET_KEY = "l:config/token-secret";

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>, until = Infinity): Promise<boolean> {
  let i = 0, cut = false;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { if (Date.now() > until) { cut = true; return; } await fn(items[i++]); }
  }));
  return !cut;
}
async function liveList(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const n of Object.keys(NAMES) as S[])
    for await (const p of src(n).list({ paginate: true })) for (const b of p.blobs) { const k = n + ":" + b.key; if (!skip(k)) out[k] = b.etag; }
  return out;
}
const pack = (r: Recs) => gzipSync(Buffer.from(JSON.stringify(r)));
const unpack = (b: ArrayBuffer): Recs => JSON.parse(gunzipSync(Buffer.from(b)).toString("utf8"));
const put = (key: string, b: Buffer) => bk().set(key, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);

export async function metas(): Promise<Meta[]> {
  const { blobs } = await bk().list({ prefix: "meta/" });
  const all = (await Promise.all(blobs.map((b) => bk().get(b.key, { type: "json" })))).filter(Boolean) as Meta[];
  return all.sort((a, b) => b.at - a.at);
}
export async function load(id: string): Promise<{ meta: Meta; recs: Recs } | null> {
  if (!/^[dms]-[0-9A-Za-z-]{6,40}$/.test(id)) return null;
  const meta = (await bk().get("meta/" + id, { type: "json" })) as Meta | null;
  const raw = meta && (await bk().get("snap/" + id, { type: "arrayBuffer" }));
  if (!meta || !raw) return null;
  if (sha(new Uint8Array(raw)) !== meta.sha) throw new Error("النسخة تالفة، اختر نسخة ثانية");
  return { meta, recs: unpack(raw) };
}

// آخر نسخة يومية أو يدوية للتنزيل على كمبيوتر المحل: بدون مفاتيح الخادم ولا الأرقام السرية ولا اشتراكات الإشعارات
export async function exportLatest(): Promise<{ day: string; gz: Buffer } | null> {
  const m = (await metas()).find((x) => x.kind !== "safety"), b = m && (await load(m.id)); if (!b) return null;
  const data: Record<string, unknown> = {};
  for (const [k, r] of Object.entries(b.recs)) {
    if (k === SECRET_KEY || k.startsWith("x:push/") || k === "x:config/staff-code") continue;
    let v: any = r.v; try { v = JSON.parse(r.v); } catch { /* نص عادي */ }
    if (v && typeof v === "object" && !Array.isArray(v)) for (const f of ["salt", "pin", "hash", "fails", "lockUntil"]) delete v[f];
    data[k] = v;
  }
  const { day, at, orders, files, cards } = b.meta;
  return { day, gz: gzipSync(Buffer.from(JSON.stringify({ app: "eleganza-backup", day, at, orders, files, cards, count: Object.keys(data).length, data }))) };
}

// يبني لقطة. لو ما كفّى الوقت يحفظ اللي جمعه ويرجّع null، والاستدعاء الجاي يكمل من مكانه
export async function snapshot(kind: Kind, budget = 18000): Promise<Meta | null> {
  const now = Date.now(), list = await liveList(), known = await metas();
  let old: Recs = {};
  if (known[0]) try { old = (await load(known[0].id))?.recs || {}; } catch { old = {}; }
  const work = await bk().get("work", { type: "arrayBuffer" });
  if (work) try { old = { ...old, ...unpack(work) }; } catch { /* نبدأ من جديد */ }

  const recs: Recs = {}, need: string[] = [], until = Date.now() + budget; // المهلة تبدأ بعد القائمة عشان كل محاولة تتقدم
  for (const [k, e] of Object.entries(list)) if (old[k]?.e === e) recs[k] = old[k]; else need.push(k);
  const full = await pool(need, 40, async (k) => {
    const [n, key] = split(k), r = await src(n).getWithMetadata(key, { type: "text" });
    if (r) recs[k] = { e: list[k], v: r.data };  // البصمة من القائمة: لو تغيّر السجل بعدها ينقرأ من جديد المرة الجاية. لو انحذف بين القائمة والقراءة نتخطاه
  }, until);
  if (!full) { await put("work", pack(recs)); return null; }

  const sorted: Recs = {}; for (const k of Object.keys(recs).sort()) sorted[k] = recs[k];
  const body = pack(sorted), day = ksa(now);
  const id = kind === "daily" ? "d-" + day : kind[0] + "-" + now + "-" + randomBytes(3).toString("hex");
  const n = Object.keys(sorted).length, prev = known.find((m) => m.kind === "daily" && m.id !== id);
  const meta: Meta = { id, kind, at: now, day, n, orders: count(sorted, "x:order/"), files: count(sorted, "x:file/"), cards: count(sorted, "l:card/"), size: body.length, sha: sha(body), ok: true };
  // نقص كبير مفاجئ عن آخر نسخة: ننبّه المدير وما نحذف أي نسخة قديمة
  if (prev && (meta.orders < prev.orders * 0.8 || meta.files < prev.files * 0.8 || meta.cards < prev.cards * 0.8)) meta.drop = true;
  await put("snap/" + id, body);
  const back = await bk().get("snap/" + id, { type: "arrayBuffer" });
  if (!back || sha(new Uint8Array(back)) !== meta.sha || Object.keys(unpack(back)).length !== n) { await bk().delete("snap/" + id); throw new Error("فشل فحص النسخة بعد الحفظ"); }
  await bk().setJSON("meta/" + id, meta);
  await bk().delete("work");
  if (!meta.drop) await prune();
  return meta;
}
// نحتفظ بآخر ٣٠ يوم + أول نسخة من كل شهر لـ ١٢ شهر + آخر ١٠ يدوية + آخر ١٠ نسخ أمان
async function prune() {
  const all = await metas(), keep = new Set<string>();
  const daily = all.filter((m) => m.kind === "daily");
  daily.slice(0, 30).forEach((m) => keep.add(m.id));
  const month: Record<string, string> = {}; for (const m of daily) month[m.day.slice(0, 7)] = m.id; // الأقدم في الشهر يغلب
  Object.keys(month).sort().reverse().slice(0, 12).forEach((k) => keep.add(month[k]));
  for (const t of ["manual", "safety"]) all.filter((m) => m.kind === t).slice(0, 10).forEach((m) => keep.add(m.id));
  for (const m of all) if (!keep.has(m.id)) { await bk().delete("meta/" + m.id); await bk().delete("snap/" + m.id); }
}

const J = (v: string | undefined): any => { try { return JSON.parse(v || ""); } catch { return null; } };
const LABEL: [string, string, (o: any, k: string) => string][] = [
  ["x:order/", "طلب", (o) => "#" + o.id + " · " + (o.name || "")],
  ["x:file/", "ملف عميل", (o) => o.file + " · " + (o.name || "")],
  ["l:card/", "بطاقة ولاء", (o) => (o.label || "") + " · " + o.id],
  ["x:acc/", "قيد حسابات", (o) => o.date + " · " + (o.type === "in" ? "دخل " : "مصروف ") + o.amount + (o.note ? " · " + o.note : "")],
  ["x:inv/", "قماش", (o) => o.name || ""],
  ["x:emp/", "موظف", (o) => o.name || ""],
  ["x:empx/", "حركة موظف", (o, k) => k.split("/")[1] + " · " + (o.amount || "")],
  ["x:req/", "طلب من التطبيق", (o) => o.name || ""],
  ["x:gift/", "هدية", (_o, k) => k.split("/")[1]],
  ["x:booking/", "حجز موسم", (o) => o.name || ""],
];
// المفقود الآن مقارنة بالنسخة (سجلات انحذفت بعدها)
export async function missing(id: string) {
  const b = await load(id); if (!b) return null;
  const live = await liveList(), items: { key: string; type: string; label: string }[] = [];
  for (const [p, type, f] of LABEL) for (const k of Object.keys(b.recs)) if (k.startsWith(p) && !(k in live)) { const o = J(b.recs[k].v); if (o) items.push({ key: k, type, label: String(f(o, k.slice(2))).slice(0, 120) }); }
  const added = Object.keys(live).filter((k) => !(k in b.recs) && /^(x:(order|file)\/|l:card\/)/.test(k)).length;
  return { meta: b.meta, items: items.slice(0, 500), total: items.length, added };
}
// السجلات المرتبطة اللي لازم ترجع مع السجل عشان يشتغل صح
function related(recs: Recs, k: string): string[] {
  const o = J(recs[k]?.v), out = [k]; if (!o) return out;
  const pick = (p: string, f: (v: string, key: string) => boolean) => { for (const q of Object.keys(recs)) if (q.startsWith(p) && f(recs[q].v, q)) out.push(q); };
  if (k.startsWith("x:order/")) {
    for (const p of o.pays || []) if (p?.key) out.push("x:" + p.key);
    if (o.file) { out.push("x:file/" + o.file); pick("x:filephone/", (v) => v === String(o.file)); }
  }
  if (k.startsWith("x:file/")) pick("x:filephone/", (v) => v === String(o.file));
  if (k.startsWith("x:empx/") && o.accKey) out.push("x:" + o.accKey);
  if (k.startsWith("l:card/")) pick("l:phone/", (v) => v.includes(String(o.id)));
  return out.filter((q) => recs[q]);
}
// يرجّع سجلات محذوفة مختارة. يضيف بس: أي سجل موجود الآن ما ينلمس
export async function restoreSome(id: string, keys: string[]) {
  const b = await load(id); if (!b) return null;
  const want = [...new Set(keys.filter((k) => b.recs[k] && LABEL.some(([p]) => k.startsWith(p))).flatMap((k) => related(b.recs, k)))];
  let added = 0, exist = 0;
  await pool(want, 20, async (k) => { const [n, key] = split(k); if ((await src(n).set(key, b.recs[k].v, { onlyIfNew: true })).modified) added++; else exist++; });
  return { added, exist };
}
// يرجّع كل البيانات مثل ما كانت في النسخة. يشتغل على دفعات ويقدر يكمل لو انقطع.
// الإشعارات (push/) ما تنمسح ولا تتبدل عشان ما تنرسل رسائل مكررة، والعدادات ما ترجع لورى عشان ما تتكرر أرقام الفواتير.
export async function restoreAll(id: string, safety: string, budget = 8000) {
  const s = (await bk().get("meta/" + safety, { type: "json" })) as Meta | null;
  if (!s || s.kind !== "safety" || Date.now() - s.at > 3600e3) throw new Error("لازم نسخة أمان جديدة قبل الاسترجاع");
  const b = await load(id); if (!b) return null;
  const live = await liveList(), until = Date.now() + budget;
  const write: string[] = [], del: string[] = [];
  for (const [k, r] of Object.entries(b.recs)) {
    if (k === SECRET_KEY) continue;
    if (k in live && (live[k] === r.e || k.startsWith("x:push/"))) continue;
    write.push(k);
  }
  for (const k of Object.keys(live)) if (!(k in b.recs) && !k.startsWith("x:push/") && !COUNTERS.includes(k) && k !== SECRET_KEY) del.push(k);
  let changed = 0;
  const a = await pool(write, 40, async (k) => {
    const [n, key] = split(k), st = src(n), cur = k in live ? await st.get(key, { type: "text" }) : null, v = b.recs[k].v;
    if (cur === v || (COUNTERS.includes(k) && Number(cur) >= Number(v))) return;
    await st.set(key, v); changed++;
  }, until);
  if (!a) return { done: false, changed };
  const d = await pool(del, 40, async (k) => { const [n, key] = split(k); await src(n).delete(key); changed++; }, until);
  if (!d) return { done: false, changed };
  // مفتاح التوقيع آخر شيء، لأن تغييره يطلب دخول جديد
  const sk = b.recs[SECRET_KEY]; if (sk && (await src("l").get("config/token-secret", { type: "text" })) !== sk.v) await src("l").set("config/token-secret", sk.v);
  return { done: true, changed };
}
