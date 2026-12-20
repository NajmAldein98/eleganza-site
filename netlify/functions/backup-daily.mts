// نسخة احتياطية يومية الساعة ٣ الفجر بتوقيت السعودية، مع محاولتين احتياط (٣:١٥ و٣:٣٠).
// النجاح صامت، ولو ما نجحت كل المحاولات يوصل إشعار للمدير.
import type { Config } from "@netlify/functions";
import { metas, snapshot } from "../lib/backup.ts";
import { pushOwner } from "../lib/push.ts";

export default async () => {
  const day = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10), last = new Date().getUTCMinutes() >= 30;
  try {
    if ((await metas()).some((m) => m.id === "d-" + day)) return;
    const m = await snapshot("daily");
    if (m?.drop) await pushOwner({ title: "⚠️ البيانات نقصت فجأة", body: "النسخة الاحتياطية اليوم فيها سجلات أقل بكثير من قبل. افتح الإعدادات وراجع النسخ.", url: "/staff/", tag: "backup" });
    if (m || !last) return;
  } catch (e) { console.error("backup", e); if (!last) return; }
  await pushOwner({ title: "⚠️ النسخة الاحتياطية ما اكتملت", body: "افتح الإعدادات في برنامج المحل واضغط «انسخ الآن».", url: "/staff/", tag: "backup" });
};

export const config: Config = { schedule: "0,15,30 0 * * *" };
