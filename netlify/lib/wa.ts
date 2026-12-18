// رسائل واتساب التلقائية عن طريق Kapso
// المتغيرات المطلوبة في Netlify: KAPSO_API_KEY و KAPSO_PHONE_ID (و KAPSO_WABA_ID اختياري، يتعرف عليه لحاله)
// إذا المتغيرات مو موجودة، ما ينرسل شي وكل شي يشتغل عادي.
import { getStore } from "@netlify/blobs";

const BASE = "https://api.kapso.ai/meta/whatsapp/v24.0";
const PLATFORM = "https://api.kapso.ai/platform/v1";
export const STAGE_READY = 5;

export type WaKind = "received" | "ready" | "remind" | "thanks";

// _v2 = الاسم الصحيح «إليغانزا». old = القالب القديم المعتمد، نستخدمه لين توافق Meta على الجديد.
// القوالب: Meta لازم توافق عليها قبل الإرسال. {{1}} وغيرها تتعبّى من بيانات الطلب.
export const TEMPLATES: Record<WaKind, { name: string; old: string; text: string; example: string[] }> = {
  received: {
    name: "elg_order_received_v2", old: "elg_order_received",
    text: "أهلاً {{1}} 🤍\nاستلمنا طلبك رقم {{2}} في إليغانزا، وبدأ الخيّاط شغله عليه.\nموعد التسليم المتوقع: {{3}}\nتقدر تتابع مراحل ثوبك من تطبيق إليغانزا برقم ملفك {{4}}، وبنبلغك هنا أول ما يجهز.",
    example: ["محمد", "1750", "15 ديسمبر", "1023"],
  },
  ready: {
    name: "elg_order_ready_v2", old: "elg_order_ready",
    text: "{{1}}، ثوبك جاهز ✨\nطلبك رقم {{2}} خلص من الكي والتغليف وينتظرك في إليغانزا.\nحيّاك في أي وقت يناسبك، ولو تبي توصيل ردّ علينا هنا.",
    example: ["محمد", "1750"],
  },
  remind: {
    name: "elg_pickup_reminder_v2", old: "elg_pickup_reminder",
    text: "مرحباً {{1}} 🤍\nثوبك (طلب رقم {{2}}) جاهز من {{3}} أيام وما زال ينتظرك في إليغانزا.\nمرّنا متى ما ناسبك، ولو تبي توصيل ردّ علينا هنا.",
    example: ["محمد", "1750", "4"],
  },
  thanks: {
    name: "elg_thank_you_v2", old: "elg_thank_you",
    text: "شكراً {{1}} على ثقتك في إليغانزا 🤍\nنتمنى الثوب يعجبك ويلبس عليك بالعافية.\nرأيك يهمنا ويساعد غيرك يعرفنا، قيّمنا من هنا: {{2}}\nوأي ملاحظة على المقاس، ردّ علينا هنا ونضبطها لك.",
    example: ["محمد", "https://maps.app.goo.gl/9LafRiz9AbYE6GYRA"],
  },
};

const env = (k: string) => (globalThis as any).Netlify?.env.get(k) as string | undefined;
export const waReady = () => !!(env("KAPSO_API_KEY") && env("KAPSO_PHONE_ID"));
const headers = () => ({ "X-API-Key": env("KAPSO_API_KEY") as string, "content-type": "application/json" });

// 05xxxxxxxx → 9665xxxxxxxx ، +971… → 971…
export function toIntl(p: string) {
  const d = String(p || "").replace(/[^\d]/g, "");
  if (/^05\d{8}$/.test(d)) return "966" + d.slice(1);
  return d.startsWith("00") ? d.slice(2) : d;
}

const firstName = (n: string) => (String(n || "").trim().split(/\s+/)[0] || "عميلنا").slice(0, 30);
const dueText = (due: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due || "")) return "بنبلغك أول ما يجهز";
  return new Date(due + "T12:00:00+03:00").toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "long", timeZone: "Asia/Riyadh" });
};

async function call(path: string, init: RequestInit = {}) {
  const r = await fetch(BASE + path, { ...init, headers: headers(), signal: AbortSignal.timeout(8000) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j?.error?.message || j?.error || "خطأ " + r.status), { status: r.status, code: Number(j?.error?.code) || 0 });
  return j;
}

export async function sendTemplate(phone: string, kind: WaKind, params: string[]) {
  const t = TEMPLATES[kind];
  const send = (name: string) => call("/" + env("KAPSO_PHONE_ID") + "/messages", {
    method: "POST",
    body: JSON.stringify({
      messaging_product: "whatsapp", to: toIntl(phone), type: "template",
      template: { name, language: { code: "ar" },
        components: [{ type: "body", parameters: params.map((x) => ({ type: "text", text: String(x).slice(0, 300) || "-" })) }] },
    }),
  });
  try { return await send(t.name); }
  catch (e: any) {
    // نرجع للقديم بس إذا واتساب رفض القالب نفسه (يعني ما انرسل شي). انقطاع الاتصال ما نعيده عشان ما توصل مرتين.
    const tpl = (e.code >= 132000 && e.code < 133000) || (e.status >= 400 && e.status < 500 && /template/i.test(e.message));
    if (!tpl) throw e;
    return send(t.old);
  }
}

function paramsFor(kind: WaKind, o: any, extra: { review?: string } = {}) {
  const n = firstName(o.name);
  if (kind === "received") return [n, o.id, dueText(o.due), o.file || o.id];
  if (kind === "ready") return [n, o.id];
  if (kind === "remind") return [n, o.id, String(Math.max(1, Math.floor((Date.now() - (o.done || o.updated)) / 864e5)))];
  return [n, extra.review || TEMPLATES.thanks.example[1]];
}

// يرسل مرة وحدة فقط لكل نوع ولكل طلب، ويسجّل النتيجة على الطلب. ما يرمي خطأ أبداً.
export async function notify(o: any, kind: WaKind, extra: { review?: string } = {}) {
  if (!waReady() || !o || !o.phone) return;
  if (o.wa && o.wa[kind]) return;
  const s = getStore({ name: "eleganza-extras", consistency: "strong" });
  const key = "order/" + o.id;
  let ok = false, error = "";
  try { await sendTemplate(o.phone, kind, paramsFor(kind, o, extra)); ok = true; } catch (e: any) { error = String(e?.message || e).slice(0, 200); }
  for (let i = 0; i < 5; i++) {
    const r = await s.getWithMetadata(key, { type: "json" });
    if (!r) return;
    const x: any = r.data;
    x.wa = x.wa || {};
    if (ok) { x.wa[kind] = Date.now(); delete x.wa.err; } else x.wa.err = { kind, t: Date.now(), msg: error };
    if ((await s.setJSON(key, x, { onlyIfMatch: r.etag })).modified) { o.wa = x.wa; return; }
  }
}

/* ===== لصفحة المالك: إنشاء القوالب ومتابعة حالتها ===== */
async function wabaId(): Promise<string> {
  const fixed = env("KAPSO_WABA_ID");
  if (fixed) return fixed;
  const r = await fetch(PLATFORM + "/whatsapp/phone_numbers", { headers: headers(), signal: AbortSignal.timeout(8000) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("تعذّر قراءة رقم الواتساب من Kapso");
  const pid = env("KAPSO_PHONE_ID");
  const n = (j.data || []).find((x: any) => String(x.phone_number_id || x.id) === pid) || (j.data || [])[0];
  const id = n && (n.business_account_id || n.waba_id || n.whatsapp_business_account_id);
  if (!id) throw new Error("ما لقيت حساب واتساب للأعمال. أضف KAPSO_WABA_ID في Netlify");
  return String(id);
}

export async function listTemplates() {
  const w = await wabaId();
  const j = await call("/" + w + "/message_templates?limit=100");
  const mine = new Set(Object.values(TEMPLATES).flatMap((t) => [t.name, t.old]));
  return (j.data || []).filter((t: any) => mine.has(t.name)).map((t: any) => ({ name: t.name, status: t.status, category: t.category }))
    .sort((a: any, b: any) => Number(b.name.endsWith("_v2")) - Number(a.name.endsWith("_v2")));
}

export async function createTemplates() {
  const w = await wabaId();
  const have = new Set((await listTemplates()).map((t: any) => t.name));
  const out: { name: string; ok: boolean; msg?: string }[] = [];
  for (const t of Object.values(TEMPLATES)) {
    if (have.has(t.name)) { out.push({ name: t.name, ok: true, msg: "موجود" }); continue; }
    try {
      await call("/" + w + "/message_templates", { method: "POST", body: JSON.stringify({
        name: t.name, language: "ar", category: "UTILITY", allow_category_change: true,
        components: [{ type: "BODY", text: t.text, example: { body_text: [t.example] } }] }) });
      out.push({ name: t.name, ok: true });
    } catch (e: any) { out.push({ name: t.name, ok: false, msg: String(e?.message || e).slice(0, 200) }); }
  }
  return out;
}

const L: [string, string][] = [["elg_order_received", "تأكيد استلام الطلب"], ["elg_order_ready", "ثوبك جاهز"], ["elg_pickup_reminder", "تذكير بالاستلام"], ["elg_thank_you", "شكر وطلب تقييم"]];
export const LABELS: Record<string, string> = Object.fromEntries(L.flatMap(([n, t]) => [[n + "_v2", t + " · إليغانزا"], [n, t + " · القديم"]]));
