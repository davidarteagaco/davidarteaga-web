/* Movimiento sobrio de marca: aparición suave al hacer scroll y videos que se reproducen
   en silencio solo cuando están a la vista. Respeta «reducir movimiento» del sistema. */
(() => {
  const s = document.currentScript;
  const sel = (s && s.dataset.reveal) || "";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const css = document.createElement("style");
  css.textContent =
    ".mv-r{opacity:0;transform:translateY(22px);transition:opacity .9s cubic-bezier(.2,.7,.2,1),transform .9s cubic-bezier(.2,.7,.2,1)}" +
    ".mv-r.mv-in{opacity:1;transform:none}" +
    ".mv-zoom img{transition:transform 9s ease-out;transform:scale(1.08)}.mv-zoom.mv-in img{transform:scale(1)}" +
    "video[data-auto]{background:#05080f}" +
    "@media (prefers-reduced-motion:reduce){.mv-r{opacity:1;transform:none;transition:none}.mv-zoom img{transform:none;transition:none}}";
  document.head.appendChild(css);
  if (!("IntersectionObserver" in window)) return;

  if (sel && !calm) {
    const els = [...document.querySelectorAll(sel)];
    els.forEach((el, i) => {
      el.classList.add("mv-r");
      { const art = el.querySelector(".art"); if (art && art.querySelector("img")) art.classList.add("mv-zoom", "mv-r"); }
    });
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("mv-in");
      e.target.querySelectorAll(".mv-zoom").forEach((z) => z.classList.add("mv-in"));
      io.unobserve(e.target);
    }), { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    els.forEach((el) => io.observe(el));
  }

  const vids = document.querySelectorAll("video[data-auto]");
  vids.forEach((v) => { v.muted = true; v.loop = true; v.playsInline = true; });
  if (calm) return; // sin reproducción automática: el usuario usa los controles
  const vio = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target;
    if (e.intersectionRatio >= 0.35) { v.preload = "auto"; v.play().catch(() => {}); }
    else v.pause();
  }), { threshold: [0, 0.35] });
  vids.forEach((v) => vio.observe(v));
})();
