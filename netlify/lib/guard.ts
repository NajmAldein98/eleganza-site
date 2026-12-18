// حماية الدخول: عدّاد محاولات يتحجز قبل فحص الرمز (فالمحاولات المتوازية ما تتخطاه)، لكل جهاز وللكل.
import { getStore } from "@netlify/blobs";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const gs = () => getStore({ name: "eleganza-guard", consistency: "strong" });
type Rec = { n: number; until: number };
export type Rule = { key: string; max: number; ms: number };
export const MIN = 60 * 1000;
export const ipKey = (ip: string | undefined) => createHash("sha256").update(String(ip || "?")).digest("hex").slice(0, 24);

// يحجز محاولة في كل القواعد. يرجّع false لو وحدة منها مقفلة (أو ما قدر يسجّل: الأمان أولاً)
export async function take(rules: Rule[]): Promise<boolean> {
  for (const r of rules) if (!(await bump(r))) return false;
  return true;
}
async function bump(r: Rule): Promise<boolean> {
  const s = gs();
  for (let i = 0; i < 8; i++) {
    const got = await s.getWithMetadata(r.key, { type: "json" });
    const now = Date.now(); const old = got?.data as Rec | undefined;
    const rec: Rec = old && old.until > now ? old : { n: 0, until: now + r.ms };
    if (rec.n >= r.max) return false;
    const res = await s.setJSON(r.key, { n: rec.n + 1, until: rec.until }, got ? { onlyIfMatch: got.etag as string } : { onlyIfNew: true });
    if (res.modified) return true;
    await new Promise((z) => setTimeout(z, 15 + Math.random() * 60));
  }
  return false;
}
// دخول صحيح: نصفّر عدّاد الجهاز والحساب بس (العدّاد العام يبقى)
export const clear = (keys: string[]) => Promise.all(keys.map((k) => gs().delete(k))).then(() => undefined);

const eq = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
export const OWNER_RE = /^\d{4}$|^\d{6,12}$/; // ٤ أرقام يشتغل مؤقتاً لين يتغير الرمز، والأفضل ٨ أو أكثر
const want = () => Netlify.env.get("OWNER_CODE") || "";
export const ownerReady = () => OWNER_RE.test(want());
export const ownerWeak = () => want().length < 8;

// فحص رمز المالك: ٥ محاولات للجهاز كل ربع ساعة، و٢٠ للكل كل ساعة
export async function ownerCheck(code: unknown, ip: string | undefined): Promise<"ok" | "bad" | "locked"> {
  const k = "owner/ip/" + ipKey(ip);
  if (!(await take([{ key: k, max: 5, ms: 15 * MIN }, { key: "owner/all", max: 20, ms: 60 * MIN }]))) return "locked";
  if (!want() || !eq(String(code ?? ""), want())) return "bad";
  await clear([k]);
  return "ok";
}
// بصمة الرمز داخل جلسة المالك: لو تغيّر الرمز تنتهي كل الجلسات القديمة
export const ownerStamp = (secret: string) => createHmac("sha256", secret).update("owner:" + want()).digest("hex").slice(0, 16);
