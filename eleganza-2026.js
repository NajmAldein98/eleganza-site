/* إليغانزا ٢٠٢٦ — فرع جانبي: زر حجز ثابت للجوال + طي أقسام الرئيسية الطويلة
   خلف «اكتشف المزيد» مع بقاء روابطها تعمل (أي رابط قسم يفتح الطي تلقائياً). */
(function () {
  var WA = "966575300170";
  var ar = document.documentElement.lang !== "en";
  var msg = ar ? "السلام عليكم، أبي أحجز مقاسي" : "Hello, I'd like to book a measurement";
  var a = document.createElement("a");
  a.className = "elg-sticky";
  a.href = "https://wa.me/" + WA + "?text=" + encodeURIComponent(msg);
  a.target = "_blank"; a.rel = "noopener";
  a.textContent = ar ? "احجز مقاسك واتساب" : "Book a fitting on WhatsApp";
  document.body.appendChild(a);

  var foldIds = ["stories", "story", "quiz", "journey", "delivery", "gift", "faq", "prefs", "pay"];
  var folded = foldIds.map(function (id) { return document.getElementById(id); }).filter(Boolean);
  if (!folded.length) return;
  folded.forEach(function (s) { s.classList.add("elg-folded"); });

  var wrap = document.createElement("div");
  wrap.className = "elg-more-wrap";
  var btn = document.createElement("button");
  btn.type = "button"; btn.className = "btn s";
  btn.textContent = ar ? "اكتشف المزيد عن إليغانزا" : "Discover more about Eleganza";
  btn.setAttribute("aria-expanded", "false");
  wrap.appendChild(btn);
  folded[0].parentNode.insertBefore(wrap, folded[0]);

  function open(scrollTo) {
    folded.forEach(function (s) { s.classList.remove("elg-folded"); });
    btn.setAttribute("aria-expanded", "true");
    btn.textContent = ar ? "عرض أقل" : "Show less";
    if (scrollTo) setTimeout(function () { scrollTo.scrollIntoView({ behavior: "smooth" }); }, 60);
  }
  function close() {
    folded.forEach(function (s) { s.classList.add("elg-folded"); });
    btn.setAttribute("aria-expanded", "false");
    btn.textContent = ar ? "اكتشف المزيد عن إليغانزا" : "Discover more about Eleganza";
  }
  btn.addEventListener("click", function () {
    if (btn.getAttribute("aria-expanded") === "true") { close(); wrap.scrollIntoView({ behavior: "smooth" }); }
    else open(null);
  });
  function fromHash() {
    if (!location.hash) return;
    var el = document.querySelector(location.hash);
    if (el && el.classList.contains("elg-folded")) open(el);
  }
  addEventListener("hashchange", fromHash);
  fromHash();
})();
