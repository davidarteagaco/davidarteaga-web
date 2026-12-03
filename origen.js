/* Origen de cada visita: de qué red o sitio llegó la persona, para saberlo cuando escriba por WhatsApp.
   - Lee ?utm_source= (enlaces de las biografías: /ig, /fb, /in, /tt, /yt) o, si no hay, el sitio de procedencia.
   - Guarda el último origen conocido durante 30 días en este navegador (sin datos personales).
   - A los enlaces de WhatsApp les agrega al final del mensaje «Vengo de Instagram, por la página web.»;
     el bot lee esa línea y la muestra en el aviso a David y en el panel /contactos/.
   - Cuenta visitas y clics a WhatsApp por origen en /api/origen (solo números por día). */
(function () {
  var NOMBRE = { instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn", tiktok: "TikTok", youtube: "YouTube", google: "Google" };
  var ALIAS = { ig: "instagram", insta: "instagram", fb: "facebook", li: "linkedin", in: "linkedin", tt: "tiktok", yt: "youtube" };
  var CORTOS = { "/whatsapp": "Hola", "/diagnostico": "Quiero el diagnóstico rápido", "/agendar": "Quiero agendar una sesión" };
  var NUMEROS = /^(573042614507|573225347242)$/;
  var DIA = 864e5;

  function deSitio(h) {
    h = (h || "").toLowerCase();
    if (/(^|\.)instagram\.com$/.test(h)) return "instagram";
    if (/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/.test(h)) return "facebook";
    if (/(^|\.)(linkedin\.com|lnkd\.in)$/.test(h)) return "linkedin";
    if (/(^|\.)tiktok\.com$/.test(h)) return "tiktok";
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(h)) return "youtube";
    if (/(^|\.)google\.[a-z.]+$/.test(h)) return "google";
    if (/(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org)$/.test(h)) return "buscador";
    return "otro";
  }
  function leer() { try { return JSON.parse(localStorage.getItem("da_origen") || "null"); } catch (e) { return null; } }
  function guardar(o) { try { localStorage.setItem("da_origen", JSON.stringify(o)); } catch (e) {} }

  var nuevo = null;
  try {
    var q = new URLSearchParams(location.search);
    var u = (q.get("utm_source") || q.get("o") || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
    if (u) nuevo = ALIAS[u] || (NOMBRE[u] ? u : u === "web" ? "web" : deSitio(u + ".com"));
    else if (document.referrer) {
      var h = new URL(document.referrer).hostname;
      if (!/(^|\.)davidarteaga\.co$/.test(h) && !/vercel\.app$/.test(h)) nuevo = deSitio(h);
    }
  } catch (e) {}
  var o = leer();
  if (nuevo) { o = { s: nuevo, t: Date.now() }; guardar(o); }
  if (!o || Date.now() - o.t > 30 * DIA) o = { s: "web", t: Date.now() };
  var s = o.s;

  // Texto que se agrega al mensaje de WhatsApp.
  function linea() {
    return NOMBRE[s] ? "Vengo de " + NOMBRE[s] + ", por la página web." : "Vengo de la página web.";
  }
  function etiquetar(href) {
    try {
      var url = new URL(href, location.href);
      var texto;
      if (url.origin === location.origin && CORTOS[url.pathname.replace(/\/$/, "")]) {
        texto = CORTOS[url.pathname.replace(/\/$/, "")];
        url = new URL("https://wa.me/573042614507");
      } else if (url.hostname === "wa.me" && NUMEROS.test(url.pathname.slice(1))) {
        texto = url.searchParams.get("text") || (url.pathname.slice(1) === "573225347242" ? "Hola David." : "Hola");
      } else return null;
      if (!/vengo de /i.test(texto)) texto += "\n\n" + linea();
      return "https://wa.me" + url.pathname + "?text=" + encodeURIComponent(texto);
    } catch (e) { return null; }
  }
  function contar(e) {
    try {
      if (navigator.webdriver || /bot|crawl|spider|preview/i.test(navigator.userAgent)) return;
      var b = JSON.stringify({ s: s, e: e });
      if (navigator.sendBeacon) navigator.sendBeacon("/api/origen", b);
      else fetch("/api/origen", { method: "POST", body: b, keepalive: true });
    } catch (x) {}
  }

  document.addEventListener("click", function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
    if (!a) return;
    var nuevoHref = etiquetar(a.getAttribute("href"));
    if (!nuevoHref) return;
    a.href = nuevoHref;
    contar("whatsapp");
  }, true);

  try { if (!sessionStorage.getItem("da_visita")) { sessionStorage.setItem("da_visita", "1"); contar("visita"); } } catch (e) {}

  window.DAorigen = { clave: s, nombre: NOMBRE[s] || "Página web", linea: linea, etiquetar: etiquetar, contar: contar };
})();
