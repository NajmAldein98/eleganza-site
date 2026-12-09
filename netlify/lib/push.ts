// إشعارات الجوال (Web Push) لتطبيق العملاء وبرنامج الفريق — مجانية، بدون أي خدمة خارجية.
// مفاتيح VAPID تتولّد مرة وحدة وتنحفظ في التخزين الخاص (ما تحتاج إعداد في Netlify).
// الاشتراكات: push/sub/<hash> = { role: "cust" | "staff" | "owner", file?, phone?, sub, t }
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";
import webpush from "web-push";

const st = () => getStore({ name: "eleganza-extras", consistency: "strong" });
let KEYS: { publicKey: string; privateKey: string } | null = null;

export async function vapid() {
  if (KEYS) return KEYS;
  const s = st();
  let k: any = await s.get("push/vapid", { type: "json" });
  if (!k) { await s.setJSON("push/vapid", webpush.generateVAPIDKeys(), { onlyIfNew: true }); k = await s.get("push/vapid", { type: "json" }); }
  KEYS = k; webpush.setVapidDetails("https://eleganza-tailor.com", k.publicKey, k.privateKey);
  return k as { publicKey: string; privateKey: string };
}

export type Role = "cust" | "staff" | "owner";
export type Sub = { role: Role; file?: string; phone?: string; sub: any; t: number; lang?: string };
const keyOf = (endpoint: string) => "push/sub/" + createHash("sha256").update(endpoint).digest("hex").slice(0, 40);

export async function saveSub(sub: any, info: Omit<Sub, "sub" | "t">) {
  if (!sub || typeof sub.endpoint !== "string" || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) return false;
  const clean = { endpoint: sub.endpoint.slice(0, 800), keys: { p256dh: String(sub.keys.p256dh).slice(0, 200), auth: String(sub.keys.auth).slice(0, 100) } };
  await st().setJSON(keyOf(clean.endpoint), { ...info, sub: clean, t: Date.now() });
  return true;
}
export async function dropSub(endpoint: string) { if (endpoint) await st().delete(keyOf(String(endpoint))); }

export async function allSubs(): Promise<(Sub & { key: string })[]> {
  const s = st(); const out: any[] = [];
  for await (const p of s.list({ prefix: "push/sub/", paginate: true }))
    for (const b of p.blobs) { const x = await s.get(b.key, { type: "json" }); if (x) out.push({ ...(x as any), key: b.key }); }
  return out;
}

export type Msg = { title: string; body: string; url?: string; tag?: string };

async function sendTo(list: (Sub & { key: string })[], m: Msg) {
  if (!list.length) return 0;
  await vapid();
  let n = 0;
  const payload = JSON.stringify({ title: m.title, body: m.body, url: m.url || "/app/", tag: m.tag || "" });
  for (let i = 0; i < list.length; i += 20) {
    await Promise.all(list.slice(i, i + 20).map(async (x) => {
      try { await webpush.sendNotification(x.sub, payload, { TTL: 3 * 24 * 3600, urgency: "normal" }); n++; }
      catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) await st().delete(x.key); }
    }));
  }
  return n;
}

// ما يرمي خطأ أبداً: الإشعار إضافة، وفشله ما يوقف شغل المحل
const safe = async (f: () => Promise<number>) => { try { return await f(); } catch { return 0; } };

export const pushFile = (file: string | undefined, m: Msg) => safe(async () => file ? sendTo((await allSubs()).filter((x) => x.role === "cust" && x.file === file), m) : 0);
export const pushPhone = (phone: string, m: Msg) => safe(async () => phone ? sendTo((await allSubs()).filter((x) => x.role === "cust" && x.phone === phone), m) : 0);
// للفريق: يوصل للموظفين وللمدير
export const pushTeam = (m: Msg) => safe(async () => sendTo((await allSubs()).filter((x) => x.role === "staff" || x.role === "owner"), m));
export const pushOwner = (m: Msg) => safe(async () => sendTo((await allSubs()).filter((x) => x.role === "owner"), m));
export const pushFiles = (files: Set<string> | null, m: Msg) => safe(async () => sendTo((await allSubs()).filter((x) => x.role === "cust" && (!files || (x.file && files.has(x.file)))), m));

// يرسل مرة وحدة بس لكل مفتاح (مثلاً: ready/1750)
export async function once(key: string, f: () => Promise<number>) {
  const s = st(); const k = "push/once/" + key;
  if (await s.get(k)) return 0;
  await s.set(k, String(Date.now()));
  return safe(f);
}

export const first = (n: string) => (String(n || "").trim().split(/\s+/)[0] || "").slice(0, 30);
