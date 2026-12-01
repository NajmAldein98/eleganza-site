// تذكير يومي بالواتساب: الثوب جاهز من ٣ أيام أو أكثر وما استلمه صاحبه
// يشتغل كل يوم الساعة ١١ الصبح بتوقيت السعودية، ويرسل التذكير مرة وحدة بس لكل طلب.
import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { notify, waReady, STAGE_READY } from "../lib/wa.ts";

export default async () => {
  if (!waReady()) return;
  const s = getStore({ name: "eleganza-extras", consistency: "strong" });
  const { blobs } = await s.list({ prefix: "order/" });
  for (const b of blobs) {
    const o: any = await s.get(b.key, { type: "json" });
    if (!o || o.stage < STAGE_READY || o.delivered || (o.wa && o.wa.remind)) continue;
    const since = o.done || o.updated;
    if (since && Date.now() - since >= 3 * 864e5 && Date.now() - since < 30 * 864e5) await notify(o, "remind");
  }
};

export const config: Config = { schedule: "0 8 * * *" };
