// إشعارات يومية تلقائية
// ١١ الصبح (السعودية): للعملاء (تذكير الاستلام، طلب التقييم بعد أسبوع، تذكير التجديد بعد ٣ شهور) وللفريق (مواعيد تسليم قريبة)
// ١٠ الليل (السعودية): للمدير (ملخص اليوم وتقفيل الصندوق، وتقدّم هدف الشهر)
// كل إشعار ينرسل مرة وحدة بس.
import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { pushFile, pushTeam, pushOwner, once, first, allSubs } from "../lib/push.ts";

const DAY = 864e5, READY = 5;
const st = () => getStore({ name: "eleganza-extras", consistency: "strong" });
async function list<T>(prefix: string): Promise<T[]> {
  const s = st(); const out: T[] = [];
  for await (const p of s.list({ prefix, paginate: true }))
    for (const b of p.blobs) { const x = await s.get(b.key, { type: "json" }); if (x) out.push(x as T); }
  return out;
}
const ksa = (t = Date.now()) => new Date(t + 3 * 3600e3).toISOString().slice(0, 10);
const sar = (n: number) => Math.round(n).toLocaleString("en-US") + " ريال";

async function morning() {
  const subs = await allSubs();
  const custFiles = new Set(subs.filter((x) => x.role === "cust").map((x) => x.file));
  const orders = await list<any>("order/");
  const set: any = (await st().get("config/settings", { type: "json" })) || {};
  const review = set.review || "https://maps.app.goo.gl/hA5cTmBiFtg6ndQj8";
  const now = Date.now();

  for (const o of orders) {
    if (!o.file || !custFiles.has(o.file)) continue;
    // ثوب جاهز من ٣ أيام وما انستلم
    const since = o.done || o.updated;
    if (o.stage >= READY && !o.delivered && since && now - since >= 3 * DAY && now - since < 30 * DAY)
      await once("remind/" + o.id, () => pushFile(o.file, { title: "ثوبك ينتظرك 🤍", body: "هلا " + first(o.name) + "، ثوبك (طلب " + o.id + ") جاهز من " + Math.floor((now - since) / DAY) + " أيام. مرّنا متى ما ناسبك، ولو تبي توصيل كلمنا.", url: "/app/", tag: "ord-" + o.id }));
    // بعد الاستلام بأسبوع: رأيك
    if (o.delivered && now - o.delivered >= 7 * DAY && now - o.delivered < 14 * DAY)
      await once("rate/" + o.id, () => pushFile(o.file, { title: "وش رأيك بالثوب؟ ⭐", body: "صار لك أسبوع مع ثوبك من إليجانزا. رأيك يهمنا، وتقييمك في قوقل يفرق معنا كثير.", url: review, tag: "rate-" + o.id }));
  }

  // تذكير التجديد: ٣ شهور من آخر طلب، وما عنده طلب مفتوح
  const by: Record<string, { last: number; open: boolean; name: string }> = {};
  for (const o of orders) {
    if (!o.file) continue;
    const x = (by[o.file] = by[o.file] || { last: 0, open: false, name: o.name });
    if (o.created > x.last) { x.last = o.created; x.name = o.name; }
    if (!o.delivered && now - o.created < 60 * DAY) x.open = true; // طلب قديم ما تسجّل تسليمه ما يوقف التذكير
  }
  for (const [file, x] of Object.entries(by)) {
    if (!custFiles.has(file) || x.open || !x.last || now - x.last < 90 * DAY) continue;
    await once("renew/" + file + "/" + x.last, () => pushFile(file, { title: "وقت ثوب جديد؟ ✨", body: "هلا " + first(x.name) + "، صار لك ٣ شهور من آخر ثوب. مقاساتك محفوظة عندنا، اطلب الجديد من التطبيق بضغطة.", url: "/app/", tag: "renew" }));
  }

  // للفريق: مواعيد تسليم اليوم وبكرة
  const today = ksa(), tmr = ksa(now + DAY);
  const due = orders.filter((o) => !o.delivered && o.stage < READY && (o.due === today || o.due === tmr || (o.due && o.due < today)));
  if (due.length) {
    const late = due.filter((o) => o.due < today).length;
    await once("due/" + today, () => pushTeam({ title: "📅 مواعيد تسليم قريبة: " + due.length + " طلب",
      body: (late ? late + " متأخر · " : "") + due.slice(0, 6).map((o) => "#" + o.id + " " + first(o.name) + (o.due === today ? " (اليوم)" : o.due === tmr ? " (بكرة)" : " (متأخر)")).join("، "), url: "/staff/", tag: "due" }));
  }
}

async function evening() {
  const s = st(); const today = ksa(), month = today.slice(0, 7);
  const acc = await list<any>("acc/" + month);
  const sum = (rows: any[], t: string) => rows.filter((r) => r.type === t).reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const day = acc.filter((r) => r.date === today);
  const tin = sum(day, "in"), tout = sum(day, "out");
  const close: any = await s.get("close/" + today, { type: "json" });
  const orders = (await list<any>("order/")).filter((o) => ksa(o.created) === today).length;
  const targets: any = (await s.get("config/targets", { type: "json" })) || {};
  const goal = Number(targets[month]) || 0, mIn = sum(acc, "in"), pct = goal ? Math.floor((mIn / goal) * 100) : 0;

  await once("close/" + today, () => pushOwner({ title: "📊 ملخص اليوم",
    body: "الدخل " + sar(tin) + " · المصروف " + sar(tout) + " · الصافي " + sar(tin - tout) + "\n" + orders + " طلب جديد · " +
      (close ? "الصندوق مقفول" + (close.diff ? " (فرق " + sar(close.diff) + ")" : " بدون فرق ✓") : "الصندوق ما انقفل للحين") + (goal ? " · هدف الشهر " + pct + "%" : ""),
    url: "/staff/", tag: "close" }));

  if (goal) for (const m of [100, 75, 50]) if (pct >= m) {
    await once("target/" + month + "/" + m, () => pushOwner({ title: m === 100 ? "🏆 حققت هدف الشهر!" : "🎯 وصلت " + m + "% من هدف الشهر",
      body: "دخل الشهر " + sar(mIn) + " من " + sar(goal) + (m < 100 ? " · باقي " + sar(goal - mIn) : ""), url: "/staff/", tag: "target" }));
    break;
  }
}

export default async () => {
  const h = new Date().getUTCHours();
  if (h >= 17) await evening(); else await morning();
};

export const config: Config = { schedule: "0 8,19 * * *" };
