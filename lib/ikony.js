/* Jeden zestaw ikon dla wszystkich aplikacji: siatka 24×24, cienka linia (zawsze ok. 1 px, niezależnie od wielkości), delikatne wypełnienie.
   Standardowa wielkość w tabelach i na przyciskach: 18.
   W skrypcie: Ikona("folder", 18)   W HTML: <i data-ik="folder" data-r="18"></i>
   Nową ikonę dopisuje się do listy I: [kolor, kształty wypełnione, same linie]. */
(function () {
  var N = "currentColor", A = "var(--ik-a)", B = "var(--ik-b)", G = "var(--ik-g)", R = "var(--ik-r)", S = "var(--ik-s)";
  var DOK = "M6 3h8l5 5v13H6z", KW = "M6.5 3.5h11a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3v-11a3 3 0 0 1 3-3z";
  var I = {
    folder: [A, "M3 18V6.5A1.5 1.5 0 0 1 4.5 5H9l2.2 2.5h8.3A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z", "M3 11h18"],
    plik: [B, DOK, "M14 3v5h5M9 12.5h6.5M9 16.5h4.5"],
    alokacja: [G, DOK, "M14 3v5h5M9 17v-2.5M12 17v-5M15 17v-3.5"],
    oferta: [B, DOK, "M14 3v5h5M9 12h6M9 15h6M9 18h3"],
    protokol: [B, DOK, "M14 3v5h5M9 14.5l2.2 2.2 4-4.2"],
    podpis: [B, "M5 3h8l4 4v5l-5.5 5.5L10.5 21H5z", "M13 3v4h4M8 11h5M8 14.5h3M12 21l.8-3.2 6-6 2.4 2.4-6 6z"],
    archiwum: [S, "M4.5 9h15v10.5h-15z", "M3.5 4.5h17V9h-17zM9.5 13h5"],
    przywroc: [S, "M4.5 9h15v10.5h-15z", "M3.5 4.5h17V9h-17zM12 17v-5M9.8 14l2.2-2.2 2.2 2.2"],
    kalendarz: [B, "M5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5z", "M4 10h16M8.5 3v4M15.5 3v4"],
    ok: [G, KW, "M8 12.3l2.8 2.8L16 9.5"],
    nie: [R, KW, "M9 9l6 6M15 9l-6 6"],
    czeka: [S, "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z", "M12 7.5V12l3 2"],
    kosz: [N, "M6.5 7h11l-.8 12a1.5 1.5 0 0 1-1.5 1.4H8.8A1.5 1.5 0 0 1 7.3 19z", "M4 7h16M9.5 7V4.5h5V7M10.3 11v5.5M13.7 11v5.5"],
    x: [N, "", "M6 6l12 12M18 6L6 18"],
    kopiuj: [N, "M9 8.5h10.5V21H9z", "M15.5 8.5V4H5v12.5h4"],
    link: [N, "", "M9 5H5.5A1.5 1.5 0 0 0 4 6.5v12A1.5 1.5 0 0 0 5.5 20h12a1.5 1.5 0 0 0 1.5-1.5V15M13 4h7v7M20 4l-9 9"],
    gora: [N, "", "M12 20V4M5.5 10.5L12 4l6.5 6.5"],
    uwaga: [A, "M12 4l9 16H3z", "M12 10v4.5M12 17.3v.1"],
    lejek: [N, "M4 5h16l-6.2 7.5v5.7L10.2 20v-7.5z", ""],
    plan: [B, "M4.5 4h15v16h-15z", "M12 4v5M12 13v7M4.5 12H8M12 12h7.5"],
    uprawnienia: [B, "M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5z", "M8.5 11.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM5.8 15.8c.3-1.6 1.3-2.4 2.7-2.4s2.4.8 2.7 2.4M14 10h4M14 14h4"],
    kalibracja: [B, "M4 16.5a8 8 0 1 1 16 0z", "M12 16.5l3.5-5M12 8.5v1.5M7 12l1 .7M4 20h16"],
    obraz: [B, "M4.5 4.5h15A1.5 1.5 0 0 1 21 6v12a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V6a1.5 1.5 0 0 1 1.5-1.5z", "M3.5 17l5-5 4 4 2.5-2.5 5.5 5M15.5 10a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4z"],
    ustawienia: [B, "M12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4z", "M12 3v2.6M12 18.4V21M3 12h2.6M18.4 12H21M5.6 5.6l1.9 1.9M16.5 16.5l1.9 1.9M18.4 5.6l-1.9 1.9M7.5 16.5l-1.9 1.9M12 5.6a6.4 6.4 0 1 0 0 12.8 6.4 6.4 0 0 0 0-12.8z"],
    lista: [B, "", "M9 6h11M9 12h11M9 18h11M4.5 6h.1M4.5 12h.1M4.5 18h.1"]
  };
  var c = document.createElement("style");
  c.textContent = ":root{--ik-a:#b7791f;--ik-b:#1f5fbf;--ik-g:#17803d;--ik-r:#c0281f;--ik-s:#7d7d77}@media(prefers-color-scheme:dark){:root{--ik-a:#e6b04f;--ik-b:#6ea0f0;--ik-g:#5cc07f;--ik-r:#f08a80;--ik-s:#a0a09a}}svg.wz-ik path,svg.wz-ik rect{vector-effect:non-scaling-stroke}button:has(>svg.wz-kosz),button:has(>svg.wz-kalendarz){border-color:transparent!important;background:transparent!important;padding:0 3px!important}button:has(>svg.wz-kosz):hover,button:has(>svg.wz-kalendarz):hover{border-color:currentColor!important}svg.wz-ik{display:inline-block;vertical-align:middle;flex:none}button.on svg.wz-ik{color:inherit!important}[data-ik]{display:inline-flex;font-style:normal;line-height:1;vertical-align:middle}";
  document.head.appendChild(c);
  function svg(w, h, vb, k, t, n) { return '<svg class="wz-ik wz-' + n + '" width="' + w + '" height="' + h + '" viewBox="' + vb + '" aria-hidden="true" style="color:' + k + '" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">' + t + "</svg>" }
  window.Ikona = function (n, r) {
    r = r || 18;
if (n === "pf") return svg(Math.round(r * 26 / 24), r, "0 0 26 24", G, '<path d="M3 4h20A1.5 1.5 0 0 1 24.5 5.5v13A1.5 1.5 0 0 1 23 20H3a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 3 4z" fill="currentColor" fill-opacity=".2"/><path d="M1.9 4.5L13 9.2l11.1-4.70"/><text x="13" y="18.40" text-anchor="middle" font-family="Arial,sans-serif" font-size="9.50" font-weight="70" fill="currentColor" stroke="none">PF</text>', n);
    var i = I[n]; if (!i) return "";
    return svg(r, r, "0 0 24 24", i[0], (i[1] ? '<path d="' + i[1] + '" fill="currentColor" fill-opacity=".2"/>' : "") + (i[2] ? '<path d="' + i[2] + '"' + (n === "lista" || n === "uwaga" || n === "x" ? ' stroke-width="1.5"' : "") + "/>" : ""), n);
  };
  /* Ikonka kopiowania: Kopiuj("numer") – podany tekst, Kopiuj() – aktualna zawartość pola obok (wspólny rodzic, np. <div class="kop-w">) */
  var ck = document.createElement("style"); ck.textContent = "button.kop,.z td button.kop,.z.zar td.del button.kop{display:inline-flex;align-items:center;flex:none;background:transparent;border:0;padding:3px 4px;margin:0;height:auto;min-width:0;line-height:0;vertical-align:middle;color:var(--mu,#6b6b66);cursor:pointer;border-radius:5px;opacity:.75}button.kop:hover{opacity:1;background:var(--hd,rgba(127,127,127,.15));color:var(--ac,#1f5fbf)}button.kop.ok{opacity:1;color:var(--ik-g)}button.kop.zle{opacity:1;color:var(--ik-r)}button.kop svg{color:inherit!important}.kop-w{display:flex;align-items:center}.kop-w>input{flex:1;min-width:0}input:placeholder-shown~button.kop{display:none}"; document.head.appendChild(ck);
  window.Kopiuj = function (v) { if (v !== undefined && !String(v == null ? "" : v).trim()) return ""; var t = v === undefined ? "" : String(v).trim().replace(/[&<>"]/g, function (z) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[z] }); return '<button type="button" class="kop" tabindex="-1" data-kop="' + t + '" title="Kopiuj ' + (t || "numer") + '" aria-label="Kopiuj ' + (t || "numer") + '">' + window.Ikona("kopiuj", 15) + "</button>" };
  function zapas(t) { var a = document.createElement("textarea"), f = document.activeElement, ok = false; a.value = t; a.style.cssText = "position:fixed;top:0;left:0;opacity:0"; document.body.appendChild(a); a.select(); try { ok = document.execCommand("copy") } catch (e) { } a.remove(); if (f && f.focus) f.focus(); return ok }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button.kop"); if (!b) return; e.preventDefault(); e.stopPropagation();
    var i = b.parentNode.querySelector("input"), t = (b.dataset.kop || (i && i.value) || "").trim(); if (!t) return;
    var po = function (ok) { b.classList.add(ok ? "ok" : "zle"); b.innerHTML = window.Ikona(ok ? "ok" : "nie", 15); b.title = ok ? "Skopiowano " + t : "Nie udało się skopiować"; setTimeout(function () { if (!b.isConnected) return; b.classList.remove("ok", "zle"); b.innerHTML = window.Ikona("kopiuj", 15); b.title = "Kopiuj " + (b.dataset.kop || "numer") }, 1300) };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { po(true) }, function () { po(zapas(t)) }); else po(zapas(t));
  }, true);
  function wstaw() { document.querySelectorAll("[data-ik]").forEach(function (e) { var s = window.Ikona(e.dataset.ik, +e.dataset.r || 18); if (s) e.innerHTML = s }) }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wstaw); else wstaw();
})();
