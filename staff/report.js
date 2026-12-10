/* ===== تبويب «التقرير»: تقرير العملاء · تقرير الموظفين · الحركة المالية + ملاحظات المحاسب ===== */
(() => {
  const S = () => window.STAFF, X = () => window.STAFF.x;
  const $ = id => document.getElementById(id);
  const esc = s => S().esc(s), sar = n => X().sar(n || 0), num = n => X().num(n);
  const MAIN_EMP = [["عبيد الله", "خياط"], ["شفيق", "خياط"], ["إبراهيم", "قصاص"], ["أيمن", "تشييك"], ["عمرو", "مدير"], ["نجم", "محاسب"]];
  const R = { mode: "cust", acc: null, empx: null, notes: null, range: "month", from: "", to: "" };
  const today = () => new Date(Date.now() + 108e5).toISOString().slice(0, 10);
  const addD = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const dAr = d => d ? X().dstr(d + "T12:00:00Z") : "—";
  const oDay = o => o.issued || new Date(o.created).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
  const norm = t => String(t || "").replace(/[أإآا]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();
  const card = (h, body) => '<div class="card" style="margin-top:12px">' + (h ? '<h2 style="margin-top:0">' + h + '</h2>' : '') + body + '</div>';
  const stat = (l, v, c, dk) => '<div class="rst' + (dk ? ' rk" data-dk="' + dk + '" title="اضغط للتفاصيل' : '') + '"><span>' + l + (dk ? ' <small>›</small>' : '') + '</span><b' + (c ? ' style="color:' + c + '"' : '') + '>' + v + '</b></div>';

  function load() {
    const root = $("repRoot");
    root.innerHTML = '<div class="card"><div class="fg" id="repTabs">' +
      [["cust", "👤 تقرير العملاء"], ["emp", "🧵 تقرير الموظفين"], ["fin", "💰 الحركة المالية"], ["vch", "🧾 السندات"]].map(([k, l]) => '<button type="button" data-rm="' + k + '"' + (R.mode === k ? ' class="on"' : '') + '>' + l + '</button>').join("") +
      '</div></div><div id="repBody"></div>';
    draw();
  }
  function draw() {
    document.querySelectorAll("#repTabs [data-rm]").forEach(b => b.classList.toggle("on", b.dataset.rm === R.mode));
    if (R.mode === "cust") custView(); else if (R.mode === "emp") empView(); else if (R.mode === "vch") vchView(); else finView();
  }

  /* ---------- ١) تقرير العملاء ---------- */
  function custView() {
    $("repBody").innerHTML = card("", '<input id="rcQ" type="search" placeholder="🔍 ابحث عن العميل: الاسم أو الجوال أو رقم الملف" autocomplete="off"><div id="rcR"></div>') + '<div id="rcOut"></div>';
    X().loadCidx();
    $("rcQ").oninput = () => {
      const q = $("rcQ").value.trim(), box = $("rcR"); if (!q) { box.innerHTML = ""; return; }
      const C = X().cidx() ? X().csFind(q).slice(0, 12) : [];
      const d = q.replace(/\D/g, ""), O = S().orders();
      // عميل مو مسجّل بملف: طلبات باسمه أو جواله بدون رقم ملف
      const loose = O.filter(o => !o.file && ((d.length >= 4 && String(o.phone || "").replace(/\D/g, "").includes(d)) || (!d && norm(o.name).includes(norm(q)))));
      box.innerHTML = C.map(c => '<button type="button" class="rrow" data-rc="' + esc(c.file) + '"><b>' + esc(c.name) + '</b><span class="mut" dir="ltr">' + esc(c.file) + ' · ' + esc(c.phone) + '</span></button>').join("") +
        (loose.length ? '<button type="button" class="rrow" data-rcl="' + esc(q) + '"><b>' + esc(loose[0].name) + '</b><span class="mut">غير مسجّل بملف · ' + num(loose.length) + ' طلب</span></button>' : '') +
        (!C.length && !loose.length ? '<p class="mut">ما لقيت عميل بهالبحث. <b>غير مسجّل بالبرنامج.</b></p>' : '');
    };
    $("rcR").onclick = e => {
      const b = e.target.closest("[data-rc],[data-rcl]"); if (!b) return;
      if (b.dataset.rc) { const c = X().cidx().find(x => x.file === b.dataset.rc); custReport(c, S().orders().filter(o => o.file === c.file)); }
      else { const q = b.dataset.rcl, d = q.replace(/\D/g, ""); const L = S().orders().filter(o => !o.file && ((d.length >= 4 && String(o.phone || "").replace(/\D/g, "").includes(d)) || (!d && norm(o.name).includes(norm(q))))); custReport({ name: L[0].name, phone: L[0].phone, file: "", members: [] }, L); }
      $("rcR").innerHTML = "";
    };
  }
  function custData(c, L) {
    L = L.slice().sort((a, b) => oDay(b).localeCompare(oDay(a)));
    let tot = 0, paid = 0, left = 0, th = 0; const pays = [];
    L.forEach(o => { const b = S().bill(o); tot += b.total; paid += b.paid; left += Math.max(0, b.left); th += (o.items && o.items.length ? o.items.reduce((a, x) => a + (x.qty || 1), 0) : (o.qty || 1));
      (o.pays || []).forEach(p => pays.push({ ...p, order: o.id })); });
    pays.sort((a, b) => b.t - a.t);
    return { L, tot, paid, left, th, pays, first: L.length ? oDay(L[L.length - 1]) : "", last: L.length ? oDay(L[0]) : "" };
  }
  function custHTML(c, D, forPdf) {
    const mem = (c.members || []).map(m => m.name);
    const head = '<div class="rgrid">' + stat("الحالة", c.file ? "✓ مسجّل بالبرنامج · ملف " + esc(c.file) : "غير مسجّل بملف") + stat("الجوال", '<span dir="ltr">' + esc(c.phone || "—") + '</span>') +
      stat("المقاسات", c.file ? (c.hasMeas ? "محفوظة ✓" : "ما فيه مقاسات") : "—") + stat("الأشخاص في الملف", mem.length ? esc(mem.join("، ")) : "—") +
      stat("عدد الطلبات", num(D.L.length)) + stat("عدد الثياب", num(D.th)) + stat("أول طلب", dAr(D.first)) + stat("آخر طلب", dAr(D.last)) +
      stat("إجمالي الفواتير", sar(D.tot)) + stat("المدفوع", sar(D.paid), "#3f9a6e") + stat("المتبقي", sar(D.left), D.left > 0 ? "#c0503f" : "") + stat("متوسط الطلب", sar(D.L.length ? D.tot / D.L.length : 0)) + '</div>';
    const ords = D.L.length ? '<table class="rtb"><tr><th>الطلب</th><th>التاريخ</th><th>التفاصيل</th><th>المرحلة</th><th>الإجمالي</th><th>المتبقي</th></tr>' + D.L.map(o => { const b = S().bill(o);
      return '<tr><td>#' + esc(o.id) + (o.member ? '<br><small>' + esc(((c.members || []).find(m => m.id === o.member) || {}).name || "") + '</small>' : '') + '</td><td>' + dAr(oDay(o)) + '</td><td>' + esc(o.ext ? "خارجي: " + (o.pnote || "") : (o.items && o.items.length ? o.items.map(x => (x.kind && x.kind !== "ثوب" ? x.kind + ": " : "") + (x.qty > 1 ? x.qty + "× " : "") + (x.fabric || "")).join(" | ") : o.item || "")) + '</td><td>' + (o.delivered ? "مستلم ✓" : esc(S().stages()[o.stage] || "")) + '</td><td>' + sar(b.total) + '</td><td>' + (b.left > 0 ? sar(b.left) : "✓") + '</td></tr>'; }).join("") + '</table>' : '<p class="mut">ما له طلبات.</p>';
    const pays = D.pays.length ? '<table class="rtb"><tr><th>التاريخ</th><th>الطلب</th><th>الطريقة</th><th>المبلغ</th></tr>' + D.pays.map(p => '<tr><td>' + X().fmt(p.t) + '</td><td>#' + esc(p.order) + '</td><td>' + esc(p.method || "") + '</td><td>' + sar(p.amount) + '</td></tr>').join("") + '</table>' : '<p class="mut">ما فيه دفعات.</p>';
    return head + '<h3 class="sh">الطلبات والفواتير</h3>' + ords + '<h3 class="sh">الدفعات</h3>' + pays;
  }
  function custReport(c, L) {
    const D = custData(c, L);
    $("rcOut").innerHTML = card('👤 ' + esc(c.name), '<div class="row" style="gap:8px;margin-bottom:8px"><button class="sm g" type="button" id="rcPdf">📄 طباعة التقرير PDF</button></div>' + custHTML(c, D));
    $("rcPdf").onclick = () => X().printDoc('<div class="doc">' + X().docHead("تقرير عميل", c.file ? "ملف " + esc(c.file) : "") + '<h3 class="sh">' + esc(c.name) + '</h3>' + custHTML(c, D, true) + '<p class="rft">تاريخ التقرير: ' + X().dstr() + '</p></div>', "تقرير " + c.name);
  }

  /* ---------- ٢) تقرير الموظفين ---------- */
  async function empView() {
    $("repBody").innerHTML = card("", '<div class="fg">' + MAIN_EMP.map(([n, r]) => '<button type="button" data-re="' + esc(n) + '">' + esc(n) + ' <small class="mut">' + r + '</small></button>').join("") + '</div><input id="reQ" type="search" placeholder="🔍 أو اكتب اسم موظف" autocomplete="off" style="margin-top:8px">') + '<div id="reOut"><p class="mut" style="margin:12px 4px">اختر موظف.</p></div>';
    $("repBody").querySelectorAll("[data-re]").forEach(b => b.onclick = () => { $("reQ").value = b.dataset.re; empReport(b.dataset.re); });
    let t = 0; $("reQ").oninput = () => { clearTimeout(t); t = setTimeout(() => { const q = $("reQ").value.trim(); if (q.length >= 2) empReport(q); }, 350); };
  }
  async function needAll() {
    if (!R.empx) R.empx = await S().api("empx-all", {});
    if (!R.accAll) R.accAll = (await S().api("acc-list", {})).entries || [];
  }
  const TYP = { adv: "سلفة", bonus: "مكافأة", ded: "خصم", paid: "راتب مصروف" };
  async function empReport(q) {
    $("reOut").innerHTML = '<p class="mut" style="margin:12px 4px">لحظة…</p>';
    try { await needAll(); } catch (e) { $("reOut").innerHTML = '<p class="msg bad">' + esc(e.message) + '</p>'; return; }
    const nq = norm(q), E = R.empx.emps.filter(e => norm(e.name).includes(nq)), ids = new Set(E.map(e => e.id));
    const items = R.empx.items.filter(x => ids.has(x.emp)), linked = new Set(items.map(x => x.accKey).filter(Boolean));
    const acc = R.accAll.filter(a => a.type === "out" && !linked.has(a.key) && norm(a.note).includes(nq)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const sum = k => items.filter(x => x.type === k).reduce((a, x) => a + x.amount, 0);
    const accT = acc.reduce((a, x) => a + x.amount, 0), out = sum("paid") + sum("adv") + accT;
    const html = '<div class="rgrid">' + stat("الموظف", E.length ? esc(E.map(e => e.name + (e.role ? " (" + e.role + ")" : "")).join("، ")) : esc(q) + ' <small class="mut">— مو مسجّل في تبويب الموظفين</small>') +
      stat("الراتب", E.length && E[0].salary ? sar(E[0].salary) : "—") + stat("رواتب مصروفة", sar(sum("paid"))) + stat("سلف", sar(sum("adv")), "#c0503f") + stat("مكافآت", sar(sum("bonus"))) + stat("خصومات", sar(sum("ded"))) +
      stat("مصاريف ثانية باسمه", sar(accT)) + stat("إجمالي اللي انصرف له", sar(out), "#B69A66") + '</div>' +
      '<h3 class="sh">حركات الموظف (رواتب · سلف · مكافآت · خصومات)</h3>' + (items.length ? '<table class="rtb"><tr><th>الشهر</th><th>النوع</th><th>المبلغ</th><th>ملاحظة</th></tr>' + items.slice().reverse().map(x => '<tr><td>' + esc(x.month) + '</td><td>' + (TYP[x.type] || x.type) + '</td><td>' + sar(x.amount) + '</td><td>' + esc(x.note || "") + '</td></tr>').join("") + '</table>' : '<p class="mut">ما فيه حركات مسجّلة له في تبويب الموظفين.</p>') +
      '<h3 class="sh">مصاريف في الحسابات مكتوب فيها اسمه</h3>' + (acc.length ? '<table class="rtb"><tr><th>التاريخ</th><th>التصنيف</th><th>المبلغ</th><th>الوصف</th></tr>' + acc.map(a => '<tr><td>' + esc(a.date) + '</td><td>' + esc(a.cat) + '</td><td>' + sar(a.amount) + '</td><td>' + esc(a.note || "") + '</td></tr>').join("") + '</table>' : '<p class="mut">ما فيه.</p>');
    $("reOut").innerHTML = card('🧵 ' + esc(q), '<div class="row" style="gap:8px;margin-bottom:8px"><button class="sm g" type="button" id="rePdf">📄 طباعة التقرير PDF</button><button class="sm" type="button" id="reRf">↻ تحديث</button></div>' + html);
    $("rePdf").onclick = () => X().printDoc('<div class="doc">' + X().docHead("تقرير موظف", "") + '<h3 class="sh">' + esc(q) + '</h3>' + html + '<p class="rft">تاريخ التقرير: ' + X().dstr() + '</p></div>', "تقرير " + q);
    $("reRf").onclick = () => { R.empx = null; R.accAll = null; empReport(q); };
  }

  /* ---------- ٤) السندات: كل دفعة على فاتورة = سند قبض برقم متسلسل ---------- */
  const V = { by: "date", f: "", t: "", q: "" };
  const ONES = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة", "عشرة", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"];
  const TENS = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
  const HUND = ["", "مائة", "مائتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"];
  const w3 = n => { const h = Math.floor(n / 100), r = n % 100, P = []; if (h) P.push(HUND[h]); if (r) P.push(r < 20 ? ONES[r] : (r % 10 ? ONES[r % 10] + " و" + TENS[Math.floor(r / 10)] : TENS[r / 10])); return P.join(" و"); };
  const grp = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n <= 10 ? w3(n) + " " + few : w3(n) + " " + many;
  function words(v) {
    const x = Math.round((Number(v) || 0) * 100), n = Math.floor(x / 100), hl = x % 100; if (!n && !hl) return "صفر ريال";
    const m = Math.floor(n / 1e6), k = Math.floor(n / 1000) % 1000, r = n % 1000, P = [];
    if (m) P.push(grp(m, "مليون", "مليونان", "ملايين", "مليون")); if (k) P.push(grp(k, "ألف", "ألفان", "آلاف", "ألف")); if (r) P.push(w3(r));
    return (n ? P.join(" و") + " ريال" : "") + (hl ? (n ? " و" : "") + w3(hl) + " هللة" : "") + " فقط لا غير";
  }
  const pDay = p => p.d || (/^acc\/20\d\d-\d\d-\d\d\//.test(p.key || "") ? p.key.slice(4, 14) : new Date(p.t + 108e5).toISOString().slice(0, 10));
  const accV = e => ({ acc: e, kind: e.type === "out" ? "out" : "in", uid: "a" + e.vno, o: { id: e.order || "", name: e.party || e.note || e.cat || "—", phone: "", file: "" }, p: { t: e.t, amount: e.amount, method: e.method, no: e.vno }, no: e.vno, d: e.date });
  const allV = () => S().orders().flatMap(o => (o.pays || []).map(p => ({ o, p, kind: "in", uid: o.id + ":" + p.t, no: p.no || 0, d: pDay(p) }))).concat((V.acc || []).map(accV)).sort((a, b) => (b.no - a.no) || (b.p.t - a.p.t));
  function accDoc(v) {
    const e = v.acc, inn = v.kind === "in";
    return '<div class="doc">' + X().docHead(inn ? "سند قبض" : "سند صرف", "رقم السند " + v.no) +
      '<div class="ig4"><div><span>تاريخ السند</span><b>' + dAr(v.d) + '</b></div><div><span>التصنيف</span><b>' + esc(e.cat || "—") + '</b></div><div><span>طريقة الدفع</span><b>' + esc(e.method || "نقد") + '</b></div><div><span>رقم الطلب</span><b dir="ltr">' + (e.order ? "#" + esc(e.order) : "—") + '</b></div></div>' +
      '<table class="tb" style="margin-top:14px"><tbody>' +
      '<tr><td style="width:150px">' + (inn ? "استلمنا من السيد" : "صرفنا إلى") + '</td><td><b>' + esc(e.party || "—") + '</b></td></tr>' +
      '<tr><td>مبلغ وقدره</td><td><b style="font-size:17px">' + sar(e.amount) + '</b><br><span>' + words(e.amount) + '</span></td></tr>' +
      '<tr><td>وذلك عن</td><td>' + esc(e.note || e.cat || "") + '</td></tr></tbody></table>' +
      '<div class="ig4" style="margin-top:34px"><div><span>' + (inn ? "توقيع المستلم" : "توقيع المستلم (اللي استلم المبلغ)") + '</span><b>.........................</b></div><div><span>' + (inn ? "توقيع الدافع" : "توقيع المحاسب") + '</span><b>.........................</b></div><div><span>الختم</span><b>&nbsp;</b></div></div></div>';
  }
  window.VCH = { reset: () => { V.acc = null; }, printAcc: e => X().printDoc(accDoc(accV(e)), (e.type === "out" ? "سند صرف " : "سند قبض ") + e.vno) };
  function vDoc(v) {
    if (v.acc) return accDoc(v);
    const { o, p } = v, b = S().bill(o), upto = (o.pays || []).filter(x => x.t <= p.t).reduce((a, x) => a + x.amount, 0);
    return '<div class="doc">' + X().docHead("سند قبض", "رقم السند " + (v.no || "—")) +
      '<div class="ig4"><div><span>تاريخ السند</span><b>' + dAr(v.d) + '</b></div><div><span>رقم الفاتورة</span><b dir="ltr">#' + esc(o.id) + '</b></div><div><span>رقم الملف</span><b dir="ltr">' + esc(o.file || "—") + '</b></div><div><span>الجوال</span><b dir="ltr">' + esc(o.phone || "—") + '</b></div></div>' +
      '<table class="tb" style="margin-top:14px"><tbody>' +
      '<tr><td style="width:150px">استلمنا من السيد</td><td><b>' + esc(o.name) + '</b></td></tr>' +
      '<tr><td>مبلغ وقدره</td><td><b style="font-size:17px">' + sar(p.amount) + '</b><br><span>' + words(p.amount) + '</span></td></tr>' +
      '<tr><td>طريقة الدفع</td><td>' + esc(p.method || "نقد") + '</td></tr>' +
      '<tr><td>وذلك عن</td><td>سداد من قيمة الفاتورة رقم #' + esc(o.id) + '</td></tr></tbody></table>' +
      '<div class="tot"><div class="tl"></div><table><tr><td>إجمالي الفاتورة</td><td class="n">' + sar(b.total) + '</td></tr><tr><td>المدفوع حتى هذا السند</td><td class="n">' + sar(upto) + '</td></tr><tr class="g"><td>المتبقي بعد هذا السند</td><td class="n">' + sar(Math.max(0, Math.round((b.total - upto) * 100) / 100)) + '</td></tr></table></div>' +
      '<div class="ig4" style="margin-top:34px"><div><span>توقيع المستلم</span><b>.........................</b></div><div><span>توقيع العميل</span><b>.........................</b></div><div><span>الختم</span><b>&nbsp;</b></div></div></div>';
  }
  function vchView() {
    const T = today(); if (!V.f && V.by === "date") { V.f = T.slice(0, 7) + "-01"; V.t = T; }
    if (V.acc == null) { V.acc = []; S().api("vch-list").then(r => { V.acc = r.list || []; if (R.mode === "vch") vchView(); }).catch(() => {}); }
    const L0 = allV(), nos = L0.map(v => v.no).filter(Boolean);
    $("repBody").innerHTML = card("🧾 السندات", '<input id="vQ" type="search" placeholder="🔍 رقم الفاتورة أو اسم العميل أو رقم جواله" autocomplete="off" value="' + esc(V.q) + '">' +
      '<details id="vD" style="margin-top:10px"' + (V.q ? '' : ' open') + '><summary style="cursor:pointer;font-weight:700">▾ اختيار السندات (من … إلى)</summary>' +
      '<div class="fg" style="margin-top:8px"><span class="mut">حسب</span><button type="button" data-vb="date"' + (V.by === "date" ? ' class="on"' : '') + '>📅 التاريخ</button><button type="button" data-vb="no"' + (V.by === "no" ? ' class="on"' : '') + '>🔢 رقم السند</button></div>' +
      (V.by === "date" ? '<div class="fg" style="margin-top:6px">' + [["d", "اليوم"], ["w", "آخر ٧ أيام"], ["m", "هالشهر"], ["l", "الشهر الماضي"], ["y", "هالسنة"], ["a", "الكل"]].map(([k, l]) => '<button type="button" data-vq="' + k + '">' + l + '</button>').join("") + '</div>' : '') +
      '<div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><label>من<input id="vF" ' + (V.by === "date" ? 'type="date"' : 'inputmode="numeric" placeholder="' + (nos.length ? Math.min(...nos) : "") + '"') + ' dir="ltr" value="' + esc(V.f) + '"></label><label>إلى<input id="vT" ' + (V.by === "date" ? 'type="date"' : 'inputmode="numeric" placeholder="' + (nos.length ? Math.max(...nos) : "") + '"') + ' dir="ltr" value="' + esc(V.t) + '"></label><button class="sm g" type="button" id="vGo">عرض</button></div></details>') + '<div id="vOut"></div>';
    const drawOut = () => {
      const q = V.q.trim(), d = q.replace(/\D/g, ""); let L = L0, H = "", cust = null;
      if (q) {
        const ord = d && !/\D/.test(q.replace(/[#\s]/g, "")) ? S().orders().find(o => o.id === d) : null;
        if (ord) L = L0.filter(v => v.o.id === ord.id);
        else {
          const hit = o => (d.length >= 4 && String(o.phone || "").replace(/\D/g, "").includes(d)) || (!d && norm(o.name).includes(norm(q)));
          L = L0.filter(v => hit(v.o));
          const OS = S().orders().filter(hit).sort((a, b) => oDay(b).localeCompare(oDay(a)));
          if (OS.length) cust = OS;
        }
        if (ord) cust = [ord];
        H = '<p class="mut" style="margin:8px 4px">البحث يشمل كل التواريخ.</p>';
      } else if (V.by === "date") L = L0.filter(v => (!V.f || v.d >= V.f) && (!V.t || v.d <= V.t));
      else { const a = Number(V.f) || 0, b = Number(V.t) || Infinity; L = L0.filter(v => v.no >= a && v.no <= b); }
      L = L.slice().sort((a, b) => (a.no - b.no) || (a.p.t - b.p.t));
      const LI = L.filter(v => v.kind === "in"), LO = L.filter(v => v.kind === "out");
      const tot = LI.reduce((a, v) => a + v.p.amount, 0), totO = LO.reduce((a, v) => a + v.p.amount, 0), M = {}; LI.forEach(v => { const k = v.p.method || "نقد"; M[k] = (M[k] || 0) + v.p.amount; });
      const per = q ? "بحث: " + esc(q) : V.by === "date" ? "الفترة: " + (V.f ? dAr(V.f) : "البداية") + " ← " + (V.t ? dAr(V.t) : "اليوم") : "السندات من رقم " + (V.f || "الأول") + " إلى " + (V.t || "الأخير");
      const table = pdf => L.length ? '<table class="rtb"><tr><th>رقم السند</th><th>التاريخ</th><th>الفاتورة</th><th>العميل</th><th>الطريقة</th><th>المبلغ</th>' + (pdf ? '' : '<th></th>') + '</tr>' +
        L.map(v => '<tr><td><b dir="ltr">' + (v.no || "—") + '</b>' + (v.acc ? '<br><small class="mut">' + (v.kind === "out" ? "صرف" : "قبض") + ' · قيد</small>' : '') + '</td><td>' + dAr(v.d) + '</td><td dir="ltr">' + (v.o.id ? "#" + esc(v.o.id) : "—") + '</td><td>' + esc(v.o.name) + (v.o.phone ? '<br><small class="mut" dir="ltr">' + esc(v.o.phone) + '</small>' : '') + '</td><td>' + esc(v.p.method || "نقد") + '</td><td><b' + (v.kind === "out" ? ' style="color:#c0503f">−' : '>') + sar(v.p.amount) + '</b></td>' + (pdf ? '' : '<td><button type="button" class="sm" data-vo="' + esc(v.uid) + '">📄 فتح</button></td>') + '</tr>').join("") +
        '<tr><td colspan="5"><b>مجموع سندات القبض (' + num(LI.length) + ')</b></td><td><b>' + sar(tot) + '</b></td>' + (pdf ? '' : '<td></td>') + '</tr>' + (LO.length ? '<tr><td colspan="5"><b>مجموع سندات الصرف (' + num(LO.length) + ')</b></td><td><b style="color:#c0503f">−' + sar(totO) + '</b></td>' + (pdf ? '' : '<td></td>') + '</tr>' : '') + '</table>' : '<p class="mut">ما فيه سندات.</p>';
      const sum = pdf => '<p class="mut" style="margin:0 0 8px">' + per + '</p><div class="rgrid">' + stat("عدد السندات", num(L.length)) + stat("مجموع سندات القبض", sar(tot), "#3f9a6e") + (LO.length ? stat("سندات الصرف (" + num(LO.length) + ")", sar(totO), "#c0503f") : "") + Object.entries(M).sort((a, b) => b[1] - a[1]).map(([k, v]) => stat(esc(k), sar(v))).join("") + '</div>' + table(pdf);
      const custH = cust ? '<h3 class="sh">🧾 فواتير ' + esc(cust[0].name) + ' (' + num(cust.length) + ')</h3><table class="rtb"><tr><th>الفاتورة</th><th>التاريخ</th><th>الإجمالي</th><th>المدفوع</th><th>المتبقي</th><th></th></tr>' +
        cust.map(o => { const b = S().bill(o); return '<tr><td dir="ltr"><b>#' + esc(o.id) + '</b></td><td>' + dAr(oDay(o)) + '</td><td>' + sar(b.total) + '</td><td>' + sar(b.paid) + '</td><td>' + (b.left > 0 ? '<b style="color:#c0503f">' + sar(b.left) + '</b>' : '✓') + '</td><td><button type="button" class="sm" data-vi="' + o.id + '">📄 الفاتورة</button></td></tr>'; }).join("") + '</table>' : '';
      $("vOut").innerHTML = card("", H + '<div class="row" style="gap:8px;margin-bottom:10px;flex-wrap:wrap"><button class="sm g" type="button" id="vPr"' + (L.length ? '' : ' disabled') + '>📄 تقرير السندات PDF</button><button class="sm g" type="button" id="vAll"' + (L.length ? '' : ' disabled') + '>🧾 طباعة كل السندات (' + num(L.length) + ')</button></div>' + custH + '<h3 class="sh">السندات</h3>' + sum(false));
      $("vPr").onclick = () => X().printDoc('<div class="doc">' + X().docHead("تقرير السندات", per) + sum(true) + '<p class="rft">تاريخ التقرير: ' + X().dstr() + '</p></div>', "تقرير السندات");
      $("vAll").onclick = () => { if (L.length > 60 && !confirm(num(L.length) + " سند، الملف بياخذ شوي وقت. أكمل؟")) return; X().printDoc(L.map(vDoc).join(""), "سندات " + (L[0].no || "") + (L.length > 1 ? "-" + (L[L.length - 1].no || "") : "")); };
      $("vOut").onclick = e => {
        const a = e.target.closest("[data-vo]"); if (a) { const v = L.find(x => x.uid === a.dataset.vo); if (v) X().printDoc(vDoc(v), "سند " + (v.no || "") + " فاتورة " + v.o.id); return; }
        const i = e.target.closest("[data-vi]"); if (i) { const o = S().orders().find(x => x.id === i.dataset.vi); if (o) X().printOrder(o, "inv"); }
      };
    };
    drawOut();
    let tm; $("vQ").oninput = () => { clearTimeout(tm); tm = setTimeout(() => { V.q = $("vQ").value; drawOut(); }, 250); };
    $("repBody").querySelectorAll("[data-vb]").forEach(b => b.onclick = () => { V.by = b.dataset.vb; V.f = ""; V.t = ""; V.q = ""; vchView(); });
    $("repBody").querySelectorAll("[data-vq]").forEach(b => b.onclick = () => { const k = b.dataset.vq, m = T.slice(0, 7);
      if (k === "d") { V.f = V.t = T; } else if (k === "w") { V.f = addD(T, -6); V.t = T; } else if (k === "m") { V.f = m + "-01"; V.t = T; }
      else if (k === "l") { const d = new Date(Date.parse(m + "-01T12:00:00Z") - 864e5).toISOString().slice(0, 10); V.f = d.slice(0, 7) + "-01"; V.t = d; }
      else if (k === "y") { V.f = T.slice(0, 4) + "-01-01"; V.t = T; } else { V.f = ""; V.t = ""; }
      V.q = ""; vchView(); });
    $("vGo").onclick = () => { V.f = $("vF").value.trim(); V.t = $("vT").value.trim(); if (V.by === "no") { V.f = V.f.replace(/\D/g, ""); V.t = V.t.replace(/\D/g, ""); } V.q = ""; vchView(); };
    // لو فيه دفعات قديمة لسى بدون رقم سند: نحدّث الطلبات مرة عشان تاخذ أرقامها
    if (L0.some(v => !v.no) && !V.re) { V.re = 1; Promise.resolve(X().loadOrders()).then(() => { if (R.mode === "vch") vchView(); }); }
  }

  /* ---------- ٣) الحركة المالية + ملاحظات المحاسب ---------- */
  function rangeOf(k) {
    const t = today(), m = t.slice(0, 7);
    if (k === "day") return [t, t];
    if (k === "week") return [addD(t, -6), t];
    if (k === "month") return [m + "-01", t];
    if (k === "last") { const d = new Date(Date.parse(m + "-01T12:00:00Z") - 864e5).toISOString().slice(0, 10); return [d.slice(0, 7) + "-01", d]; }
    if (k === "year") return [t.slice(0, 4) + "-01-01", t];
    return [R.from || m + "-01", R.to || t];
  }
  async function finView() {
    const [f, t] = rangeOf(R.range);
    $("repBody").innerHTML = card("", '<div class="fg">' + [["day", "اليوم"], ["week", "آخر ٧ أيام"], ["month", "هالشهر"], ["last", "الشهر الماضي"], ["year", "هالسنة"], ["custom", "من… إلى"]].map(([k, l]) => '<button type="button" data-rr="' + k + '"' + (R.range === k ? ' class="on"' : '') + '>' + l + '</button>').join("") + '</div>' +
      '<div class="row" style="gap:8px;margin-top:8px' + (R.range === "custom" ? '' : ';display:none') + '"><label>من<input type="date" id="rfF" dir="ltr" value="' + f + '"></label><label>إلى<input type="date" id="rfT" dir="ltr" value="' + t + '"></label><button class="sm g" type="button" id="rfGo">اعرض</button></div>') +
      '<div id="rfOut"><p class="mut" style="margin:12px 4px">لحظة…</p></div><div id="rnOut"></div>';
    $("repBody").querySelectorAll("[data-rr]").forEach(b => b.onclick = () => { R.range = b.dataset.rr; finView(); });
    if ($("rfGo")) $("rfGo").onclick = () => { R.from = $("rfF").value; R.to = $("rfT").value; finView(); };
    notesView();
    let E;
    try { E = (await S().api("acc-list", { from: f, to: t })).entries || []; } catch (e) { $("rfOut").innerHTML = '<p class="msg bad">' + esc(e.message) + '</p>'; return; }
    E = E.filter(e => e.date >= f && e.date <= t);
    const IN = E.filter(e => e.type === "in"), OUT = E.filter(e => e.type === "out"), s = a => a.reduce((x, e) => x + (Number(e.amount) || 0), 0);
    const grp = (a, k) => { const m = {}; a.forEach(e => { const g = e[k] || "أخرى"; m[g] = (m[g] || 0) + (Number(e.amount) || 0); }); return Object.entries(m).sort((x, y) => y[1] - x[1]); };
    const days = {}; E.forEach(e => { const d = days[e.date] = days[e.date] || { i: 0, o: 0 }; d[e.type === "in" ? "i" : "o"] += Number(e.amount) || 0; });
    const O = S().orders().filter(o => { const d = oDay(o); return d >= f && d <= t; });
    let inv = 0, left = 0; O.forEach(o => { const b = S().bill(o); inv += b.total; left += Math.max(0, b.left); });
    const ti = s(IN), to = s(OUT), own = s(OUT.filter(e => e.cat === "مسحوبات المالك" || e.cat === "تحويل للاحتياطي"));
    const tbl = (rows, h, keys) => rows.length ? '<table class="rtb"><tr>' + h.map(x => '<th>' + x + '</th>').join("") + '</tr>' + rows.map((r, i) => '<tr' + (keys ? ' class="rk" data-dk="' + esc(keys[i]) + '"' : '') + '>' + r.map(x => '<td>' + x + '</td>').join("") + '</tr>').join("") + '</table>' : '<p class="mut">ما فيه.</p>';
    const gIN = grp(IN, "cat"), gOUT = grp(OUT, "cat"), gM = grp(IN, "method"), dK = Object.keys(days).sort();
    const html = '<p class="mut" style="margin:0 0 8px">الفترة: ' + dAr(f) + (f !== t ? ' ← ' + dAr(t) : '') + '</p><div class="rgrid">' +
      stat("الدخل", sar(ti), "#3f9a6e", "in") + stat("المصروف", sar(to), "#c0503f", "out") + stat("الصافي", sar(ti - to), ti - to < 0 ? "#c0503f" : "#B69A66", "all") + stat("منها مسحوبات واحتياطي", sar(own), "", "own") +
      stat("طلبات الفترة", num(O.length), "", "ord") + stat("قيمة فواتيرها", sar(inv), "", "ord") + stat("باقي عند العملاء منها", sar(left), left > 0 ? "#c0503f" : "", "left") + stat("عدد القيود", num(E.length), "", "all") + '</div><div id="rfDet"></div>' +
      '<h3 class="sh">الدخل حسب التصنيف</h3>' + tbl(gIN.map(([k, v]) => [esc(k), sar(v)]), ["التصنيف", "المبلغ"], gIN.map(([k]) => "ci:" + k)) +
      '<h3 class="sh">المصروف حسب التصنيف</h3>' + tbl(gOUT.map(([k, v]) => [esc(k), sar(v)]), ["التصنيف", "المبلغ"], gOUT.map(([k]) => "co:" + k)) +
      '<h3 class="sh">حسب طريقة الدفع (الدخل)</h3>' + tbl(gM.map(([k, v]) => [esc(k), sar(v)]), ["الطريقة", "المبلغ"], gM.map(([k]) => "mi:" + k)) +
      '<h3 class="sh">يوم بيوم</h3>' + tbl(dK.map(d => [dAr(d), sar(days[d].i), sar(days[d].o), sar(days[d].i - days[d].o)]), ["اليوم", "دخل", "مصروف", "صافي"], dK.map(d => "dy:" + d));
    $("rfOut").innerHTML = card("💰 الحركة المالية", '<div class="row" style="gap:8px;margin-bottom:8px"><button class="sm g" type="button" id="rfPdf">📄 طباعة التقرير PDF</button></div>' + html);
    /* اضغط على أي رقم أو سطر: تطلع تفاصيله كاملة (من وين ومتى) */
    const entT = L => L.length ? '<table class="rtb"><tr><th>التاريخ</th><th>النوع</th><th>التصنيف</th><th>الطريقة</th><th>المبلغ</th><th>الوصف</th></tr>' + L.slice().sort((a, b) => (b.date + b.t).localeCompare(a.date + a.t)).map(e => '<tr><td>' + dAr(e.date) + '</td><td style="color:' + (e.type === "in" ? "#3f9a6e" : "#c0503f") + '">' + (e.type === "in" ? "دخل" : "مصروف") + '</td><td>' + esc(e.cat || "") + '</td><td>' + esc(e.method || "") + '</td><td><b>' + sar(e.amount) + '</b></td><td>' + esc(e.note || "") + (e.order ? ' <small class="mut">· طلب #' + esc(e.order) + '</small>' : '') + (e.auto ? ' <small class="mut">· تلقائي</small>' : '') + '</td></tr>').join("") + '</table>' : '<p class="mut">ما فيه.</p>';
    const ordT = L => L.length ? '<table class="rtb"><tr><th>الطلب</th><th>العميل</th><th>التاريخ</th><th>الإجمالي</th><th>المدفوع</th><th>المتبقي</th></tr>' + L.map(o => { const b = S().bill(o); return '<tr><td>#' + esc(o.id) + '</td><td>' + esc(o.name) + (o.file ? ' <small class="mut">· ملف ' + esc(o.file) + '</small>' : '') + '</td><td>' + dAr(oDay(o)) + '</td><td>' + sar(b.total) + '</td><td>' + sar(b.paid) + '</td><td>' + (b.left > 0 ? '<b style="color:#c0503f">' + sar(b.left) + '</b>' : '✓') + '</td></tr>'; }).join("") + '</table>' : '<p class="mut">ما فيه.</p>';
    function detail(k) {
      let h = "", body = "";
      if (k === "in") { h = "كل الدخل"; body = entT(IN); }
      else if (k === "out") { h = "كل المصروف"; body = entT(OUT); }
      else if (k === "all") { h = "كل القيود"; body = entT(E); }
      else if (k === "own") { h = "مسحوبات واحتياطي"; body = entT(OUT.filter(e => e.cat === "مسحوبات المالك" || e.cat === "تحويل للاحتياطي")); }
      else if (k === "ord") { h = "طلبات الفترة"; body = ordT(O.slice().sort((a, b) => oDay(b).localeCompare(oDay(a)))); }
      else if (k === "left") { h = "باقي عند العملاء (كل شخص وكم عليه)";
        const P = {}; O.forEach(o => { const b = S().bill(o); if (b.left > 0) { const key = o.file || o.phone || o.name; (P[key] = P[key] || { name: o.name, file: o.file, phone: o.phone, sum: 0, L: [] }).sum += b.left; P[key].L.push(o); } });
        const L = Object.values(P).sort((a, b) => b.sum - a.sum);
        body = L.length ? '<table class="rtb"><tr><th>العميل</th><th>الجوال</th><th>الطلبات</th><th>المتبقي عليه</th></tr>' + L.map(p => '<tr><td><b>' + esc(p.name) + '</b>' + (p.file ? ' <small class="mut">· ملف ' + esc(p.file) + '</small>' : '') + '</td><td dir="ltr">' + esc(p.phone || "") + '</td><td>' + p.L.map(o => '#' + esc(o.id) + ' (' + sar(Math.max(0, S().bill(o).left)) + ')').join("<br>") + '</td><td><b style="color:#c0503f">' + sar(p.sum) + '</b></td></tr>').join("") + '</table>' : '<p class="mut">ما فيه مبالغ باقية.</p>'; }
      else { const [t, v] = [k.slice(0, 2), k.slice(3)];
        if (t === "ci") { h = "دخل: " + v; body = entT(IN.filter(e => (e.cat || "أخرى") === v)); }
        if (t === "co") { h = "مصروف: " + v; body = entT(OUT.filter(e => (e.cat || "أخرى") === v)); }
        if (t === "mi") { h = "دخل بطريقة: " + v; body = entT(IN.filter(e => (e.method || "أخرى") === v)); }
        if (t === "dy") { h = "قيود يوم " + dAr(v); body = entT(E.filter(e => e.date === v)); } }
      $("rfDet").innerHTML = '<div class="rdet"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>🔎 ' + esc(h) + '</b><button type="button" class="sm" id="rfDx">✕ إغلاق</button></div>' + body + '</div>';
      $("rfDx").onclick = () => { $("rfDet").innerHTML = ""; };
      $("rfDet").scrollIntoView({ behavior: "smooth", block: "start" });
    }
    $("rfOut").onclick = e => { const t = e.target.closest("[data-dk]"); if (t) detail(t.dataset.dk); };
    $("rfPdf").onclick = () => X().printDoc('<div class="doc">' + X().docHead("تقرير الحركة المالية", "") + html + notesHTML(true) + '<p class="rft">تاريخ التقرير: ' + X().dstr() + '</p></div>', "الحركة المالية " + f + " " + t);
  }
  const NK = [["fin", "📝 ملاحظات مالية"], ["plan", "🛠 خطط تطويرية"], ["goal", "🎯 أهداف لازم تتحقق"]];
  /* تقسيط المبلغ على المدة */
  const FQ = [["", "بدون تقسيم"], ["d1", "يومياً"], ["d3", "كل ٣ أيام"], ["w", "أسبوعياً"], ["m", "شهرياً"], ["h", "كل نص سنة"], ["n2", "مرتين"], ["n3", "٣ مرات"], ["n4", "٤ مرات"], ["n6", "٦ مرات"], ["n8", "٨ مرات"], ["n12", "١٢ مرة"]];
  const addM = (d, n) => { const [y, m, dd] = d.split("-").map(Number), t = new Date(Date.UTC(y, m - 1 + n, 1)), last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return t.toISOString().slice(0, 8) + String(Math.min(dd, last)).padStart(2, "0"); };
  function sched(from, to, fq, amount) {
    if (!from || !to || !fq || !(amount > 0) || to < from) return [];
    let D = [];
    if (fq === "d1" || fq === "d3" || fq === "w") { const st = fq === "d1" ? 1 : fq === "d3" ? 3 : 7; for (let d = from; d <= to && D.length < 400; d = addD(d, st)) D.push(d); }
    else if (fq === "m" || fq === "h") { const st = fq === "m" ? 1 : 6; for (let k = 0; D.length < 400; k += st) { const d = addM(from, k); if (d > to) break; D.push(d); } }
    else { const n = Number(fq.slice(1)), span = (Date.parse(to + "T12:00:00Z") - Date.parse(from + "T12:00:00Z")) / 864e5; for (let k = 0; k < n; k++) D.push(addD(from, n > 1 ? Math.round(span * k / (n - 1)) : 0)); }
    const each = Math.floor(amount / D.length * 100) / 100;
    return D.map((d, k) => ({ d, a: k === D.length - 1 ? Math.round((amount - each * (D.length - 1)) * 100) / 100 : each, done: false }));
  }
  const kindOf = n => /^\s*(مكين|مكائن|ماكين)/.test(n.text) ? "red" : /احتياط|إيجار|ايجار|حصال/.test(n.text) ? "green" : "";
  const gapDays = n => n.inst && n.inst.length > 1 ? (Date.parse(n.inst[1].d) - Date.parse(n.inst[0].d)) / 864e5 : 999;
  function remindOn(n, x) { // شهري أو أكثر: يذكّرك يوم ١٥ من شهره · أقل: قبلها بيومين
    if (n.freq === "m" || n.freq === "h" || gapDays(n) >= 28) { const r = x.d.slice(0, 8) + "15"; return r < x.d ? r : addD(x.d, -2); }
    return addD(x.d, -2);
  }
  function planAlerts(N) {
    const T = today(), L = [];
    (N || []).forEach(n => (n.inst || []).forEach(x => { if (!x.done && remindOn(n, x) <= T) L.push({ lvl: x.d < T ? 3 : 2, txt: (x.d < T ? "متأخر: " : "تذكير: ") + "قسط «" + n.text + "» " + sar(x.a) + " · موعده " + dAr(x.d), n, x }); }));
    return L;
  }
  window.PLAN_ALERTS = () => planAlerts(R.notes || (() => { try { return JSON.parse(localStorage.getItem("elg_notes") || "[]"); } catch (e) { return []; } })());
  function noteHTML(n, pdf) {
    const k = kindOf(n), col = k === "green" ? "#3f9a6e" : k === "red" ? "#c0503f" : "";
    const tag = k === "green" ? '<small style="color:#3f9a6e"> · ادخار (يتحسب ربح لين تصرفه)</small>' : k === "red" ? '<small style="color:#c0503f"> · صرف</small>' : "";
    let body = "";
    if (n.amount > 0) {
      const I = n.inst || [], got = I.filter(x => x.done).reduce((a, x) => a + x.a, 0), pc = Math.min(100, Math.round(got / n.amount * 100)), all = I.length && I.every(x => x.done);
      body = '<div class="pl"><div class="plh"><span>المبلغ <b>' + sar(n.amount) + '</b></span>' + (n.from ? '<span>المدة ' + dAr(n.from) + ' ← ' + dAr(n.to) + '</span>' : '') + (n.freq ? '<span>' + (FQ.find(f => f[0] === n.freq) || [, ""])[1] + ' · ' + num(I.length) + ' قسط × ' + sar(I.length ? I[0].a : 0) + '</span>' : '') + '<span>انجمع <b style="color:#3f9a6e">' + sar(got) + '</b> · باقي <b>' + sar(Math.max(0, n.amount - got)) + '</b></span></div>' +
        '<div class="pbar"><i style="width:' + pc + '%;background:' + (col || "#B69A66") + '"></i></div>' + (all ? '<b style="color:#3f9a6e">✅ اكتمل جمع المبلغ</b>' : '') +
        (I.length ? (pdf ? '' : '<details' + (I.length <= 6 ? ' open' : '') + '><summary class="mut" style="cursor:pointer;font-size:13px">الأقساط</summary>') + '<table class="rtb"><tr><th></th><th>الموعد</th><th>المبلغ</th><th>وين انحط / فايدته</th></tr>' + I.map((x, i) => '<tr' + (x.done ? ' style="opacity:.75"' : x.d < today() ? ' style="color:#c0503f"' : '') + '><td>' + (pdf ? (x.done ? "✓" : "◻") : '<input type="checkbox" data-ni="' + n.id + ':' + i + '"' + (x.done ? ' checked' : '') + '>') + '</td><td>' + dAr(x.d) + '</td><td>' + sar(x.a) + '</td><td>' + (x.done ? esc(x.where || "") + (x.dt ? ' <small class="mut">· ' + dAr(x.dt) + '</small>' : '') : '') + '</td></tr>').join("") + '</table>' + (pdf ? '' : '</details>') : '') + '</div>';
    }
    return '<li' + (n.done ? ' class="dn"' : '') + ' style="flex-wrap:wrap">' + (n.amount > 0 ? '' : (pdf ? (n.done ? "✓ " : "◻ ") : '<input type="checkbox" data-nd="' + n.id + '"' + (n.done ? ' checked' : '') + '> ')) + '<span><b' + (col ? ' style="color:' + col + '"' : '') + '>' + esc(n.text) + '</b>' + tag + (n.due ? ' <small class="mut">· قبل ' + dAr(n.due) + '</small>' : '') + '</span>' + (pdf ? '' : '<button type="button" class="sm r" data-nx="' + n.id + '">حذف</button>') + body + '</li>';
  }
  function notesHTML(pdf) {
    const N = R.notes || [];
    return NK.map(([k, l]) => { const L = N.filter(n => n.k === k);
      return '<h3 class="sh">' + l + '</h3>' + (L.length ? '<ul class="rnl">' + L.map(n => noteHTML(n, pdf)).join("") + '</ul>' : '<p class="mut">ما فيه.</p>'); }).join("");
  }
  async function notesView() {
    if (!R.notes) { try { R.notes = (await S().api("notes-get", {})).notes; } catch (e) { R.notes = []; } }
    const box = $("rnOut"); if (!box) return;
    box.innerHTML = card("🗂 ملاحظات المحاسب", '<div id="rnA"></div><form id="rnF"><div class="row" style="gap:8px;flex-wrap:wrap"><select id="rnK" style="width:auto">' + NK.map(([k, l]) => '<option value="' + k + '">' + l + '</option>').join("") + '</select><input id="rnT" placeholder="اكتب الملاحظة أو الخطة أو الهدف… (مثال: احتياطي، مكينة خياطة)" style="flex:1;min-width:220px" maxlength="500"></div>' +
      '<div class="f" style="margin-top:8px"><label>المبلغ اللي تحتاجه (اختياري)<input id="rnM2" inputmode="decimal" dir="ltr" placeholder="0"></label><label>من<input type="date" id="rnFr" dir="ltr"></label><label>إلى<input type="date" id="rnTo" dir="ltr"></label><label>التقسيم<select id="rnQ">' + FQ.map(([k, l]) => '<option value="' + k + '">' + l + '</option>').join("") + '</select></label></div>' +
      '<p class="mut" id="rnP" style="font-size:13px;margin:6px 0"></p><button class="sm g">＋ إضافة</button></form><div id="rnL">' + notesHTML() + '</div><div class="msg" id="rnM"></div>');
    const drawA = () => { const A = planAlerts(R.notes); $("rnA").innerHTML = A.length ? '<div class="rdet" style="margin-top:0"><b>🔔 تذكيرات الخطط</b>' + A.map(a => '<div style="margin-top:6px;color:' + (a.lvl === 3 ? "#e0574a" : "inherit") + '">' + (a.lvl === 3 ? "🔴 " : "🟠 ") + esc(a.txt) + '</div>').join("") + '</div>' : ""; };
    const persist = () => { try { localStorage.setItem("elg_notes", JSON.stringify(R.notes)); } catch (e) {} };
    const save = async () => { try { R.notes = (await S().api("notes-save", { notes: R.notes })).notes; persist(); $("rnL").innerHTML = notesHTML(); drawA(); } catch (e) { S().say("rnM", e.message, true); } };
    const prev = () => { const a = Number(String($("rnM2").value).replace(/[^\d.]/g, "")), I = sched($("rnFr").value, $("rnTo").value, $("rnQ").value, a);
      $("rnP").textContent = I.length ? "يتقسّم على " + num(I.length) + " قسط، كل قسط " + sar(I[0].a) + (I.length > 1 ? " · أول قسط " + dAr(I[0].d) + " وآخره " + dAr(I[I.length - 1].d) : "") : (a && $("rnQ").value ? "حدد «من» و«إلى»" : ""); };
    ["rnM2", "rnFr", "rnTo", "rnQ"].forEach(id => { $(id).oninput = prev; $(id).onchange = prev; });
    persist(); drawA();
    $("rnF").onsubmit = e => { e.preventDefault(); const t = $("rnT").value.trim(); if (!t) return; const a = Number(String($("rnM2").value).replace(/[^\d.]/g, "")) || 0;
      const n = { id: Math.random().toString(36).slice(2, 8), k: $("rnK").value, text: t, done: false, t: Date.now(), due: $("rnTo").value, amount: a, from: $("rnFr").value, to: $("rnTo").value, freq: $("rnQ").value, inst: [] };
      n.inst = sched(n.from, n.to, n.freq, a); if (a && !n.inst.length) n.inst = [{ d: n.to || today(), a, done: false }];
      R.notes.unshift(n); ["rnT", "rnM2", "rnFr", "rnTo"].forEach(id => $(id).value = ""); $("rnQ").value = ""; $("rnP").textContent = ""; save(); };
    $("rnL").onclick = e => { const x = e.target.closest("[data-nx]"); if (x && confirm("حذف الملاحظة؟")) { R.notes = R.notes.filter(n => n.id !== x.dataset.nx); save(); } };
    $("rnL").onchange = async e => {
      const c = e.target.closest("[data-nd]"); if (c) { const n = R.notes.find(n => n.id === c.dataset.nd); if (n) { n.done = c.checked; save(); } return; }
      const q = e.target.closest("[data-ni]"); if (!q) return; const [id, i] = q.dataset.ni.split(":"), n = R.notes.find(n => n.id === id), x = n && n.inst[+i]; if (!x) return;
      if (q.checked) {
        const k = kindOf(n), w = prompt("تم جمع " + sar(x.a) + " لـ«" + n.text + "».\nوين حطيته أو وش فايدته؟", k === "green" ? "حصالة / حساب الاحتياطي" : k === "red" ? "دفعة " + n.text : "");
        if (w === null) { q.checked = false; return; }
        x.done = true; x.where = w; x.dt = today();
        if (k === "red") { try { const r = await S().api("acc-add", { entry: { date: today(), type: "out", amount: x.a, cat: "مكائن ومعدات", method: "نقد", note: n.text + " · قسط " + dAr(x.d) + (w ? " · " + w : "") } }); x.acc = r.key || (r.entry && r.entry.key) || ""; } catch (er) { S().say("rnM", "ما انقيد المصروف: " + er.message, true); } }
      } else {
        if (x.acc && !confirm("إلغاء القسط يحذف مصروفه من الحسابات. أكمل؟")) { q.checked = true; return; }
        if (x.acc) { try { await S().api("acc-del", { key: x.acc }); } catch (er) {} }
        x.done = false; x.where = ""; x.dt = ""; x.acc = "";
      }
      if (n.amount > 0) n.done = n.inst.every(y => y.done);
      save();
    };
  }
  // التذكيرات تطلع في «الحسابات» حتى لو ما فتحت التقرير
  setTimeout(() => { if (S() && S().role() !== "staff") S().api("notes-get", {}).then(r => { R.notes = R.notes || r.notes; try { localStorage.setItem("elg_notes", JSON.stringify(r.notes)); } catch (e) {} }).catch(() => {}); }, 2500);

  document.addEventListener("click", e => { const b = e.target.closest("#repTabs [data-rm]"); if (b) { R.mode = b.dataset.rm; draw(); } });
  window.REPORT = { load: () => { R.acc = null; R.empx = null; R.accAll = null; if (window.REPORT_MODE) { R.mode = window.REPORT_MODE; window.REPORT_MODE = ""; } load(); } };
})();
