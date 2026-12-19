/* Filtry w nagłówkach kolumn (jak w Excelu) – wspólne dla wszystkich tabel.
   Filtry.tabela({ id, el, klucz, rysuj, pasek })
     el     – element, którego zawartość aplikacja wstawia na nowo (kontener tabeli albo tbody)
     klucz  – nazwa data-… wiersza; podana razem z rysuj oznacza, że aplikacja sama pomija wiersze (Filtry.widac), więc sumy się zgadzają
     rysuj  – nazwa funkcji rysującej tabelę; bez niej wiersze są tylko chowane
     pasek  – element, przed którym pokazuje się informacja o włączonych filtrach
   Filtry obowiązują do zamknięcia karty przeglądarki. */
(function () {
  var T = {}, KL = "filtry:" + location.pathname + ":", otw = null;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] }) }
  var cs = document.createElement("style"); cs.textContent =
    "th.fl-th{padding-bottom:21px!important;vertical-align:top!important}" +
    ".fl-b{position:absolute!important;left:3px;bottom:2px;width:22px!important;min-width:0!important;height:17px!important;padding:0!important;margin:0!important;border:1px solid transparent!important;border-radius:4px!important;background:transparent!important;color:var(--mu)!important;cursor:pointer;display:inline-flex!important;align-items:center;justify-content:center;line-height:1!important}" +
    "th.ck .fl-b{left:50%;transform:translateX(-50%)}.fl-b:hover{border-color:var(--ac)!important;color:var(--ac)!important}.fl-b.on{background:var(--ac)!important;color:#fff!important}" +
    ".fl-o{position:fixed;z-index:90;width:290px;max-width:calc(100vw - 16px);background:var(--card);color:var(--tx);border:1px solid var(--bd);border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.28);padding:10px;font-size:13.5px;text-align:left}" +
    ".fl-o input[type=search],.fl-o .fl-r input{width:100%;min-width:0;box-sizing:border-box;font:inherit;height:28px;padding:3px 7px;background:var(--bg);color:var(--tx);border:1px solid var(--bd);border-radius:6px}" +
    ".fl-r{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px}.fl-r label{font-size:12px;color:var(--mu)}" +
    ".fl-l{max-height:min(250px,38vh);overflow:auto;border:1px solid var(--bd);border-radius:6px;margin:8px 0;padding:4px 0}.fl-l label{display:flex;flex-direction:row;gap:7px;align-items:flex-start;padding:3px 8px;cursor:pointer;color:var(--tx);font-size:13.5px;margin:0}.fl-l label:hover{background:var(--hd,var(--bg))}.fl-l input{width:16px;height:16px;margin:1px 0 0;padding:0;flex:none;accent-color:var(--ac)}.fl-l span{flex:1;overflow-wrap:anywhere;max-height:4.2em;overflow:hidden}.fl-l small{color:var(--mu)}" +
    ".fl-k{display:flex;gap:8px;justify-content:flex-end}.fl-k button,.fl-p button{height:27px;padding:0 12px;font:inherit;font-size:13px;line-height:1;border-radius:6px;border:1px solid var(--bd);background:transparent;color:var(--ac);cursor:pointer}.fl-k .fl-ok{background:var(--ac);color:#fff;border-color:var(--ac)}" +
    ".fl-p{display:flex;gap:10px;flex-wrap:wrap;align-items:center;font-size:13px;margin:0 0 8px}.fl-p b{color:var(--ac)}@media print{.fl-b,.fl-p{display:none!important}}";
  document.head.appendChild(cs);
  var LEJ = window.Ikona ? Ikona("lejek", 13) : '<svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M.8 1h10.4L7.3 5.9v4.2L4.7 11.4V5.9z" fill="currentColor"/></svg>';

  function pl(v) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v); return m ? m[3] + "." + m[2] + "." + m[1] : v }
  function cz(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim() }
  /* wartości komórki: zwykle jedna, przy kilku osobach, halach lub zamówieniach – kilka */
  function wart(td) {
    if (!td) return [""]; if (td.dataset.fv !== undefined) return [td.dataset.fv];
    var ch = td.querySelectorAll("input[type=checkbox]"), w = [];
    if (ch.length === 1) return [ch[0].checked ? "Tak" : "Nie"];
    if (ch.length) ch.forEach(function (c) { if (c.checked) w.push(cz(c.parentNode.textContent)) });
    else {
      var p = td.querySelectorAll("input,select,textarea");
      if (p.length) p.forEach(function (e) { w.push(cz(e.tagName === "SELECT" ? (e.selectedOptions[0] || {}).textContent : e.type === "date" ? pl(e.value) : e.value)) });
      else {
        var k = td.cloneNode(true); k.querySelectorAll("button,[data-fi],svg").forEach(function (e) { e.remove() }); k.querySelectorAll("br").forEach(function (e) { e.replaceWith(" ") });
        if (k.children.length > 1 && [].every.call(k.children, function (e) { return e.tagName === "DIV" }) && !cz([].filter.call(k.childNodes, function (n) { return n.nodeType === 3 }).map(function (n) { return n.data }).join(""))) [].forEach.call(k.children, function (e) { w.push(cz(e.textContent)) });
        else w.push(cz(k.textContent) || cz(td.title) || cz([].map.call(td.querySelectorAll("button:not([data-fk])"), function (b) { return b.textContent }).join(" ")));
      }
    }
    w = w.filter(function (x, i) { return x && w.indexOf(x) === i }); return w.length ? w : [""];
  }
  function liczba(s) { return /^-?\d[\d \u00a0]*(,\d+)?( ?(zł|%))?$/.test(s) ? parseFloat(s.replace(/[^\d,\-]/g, "").replace(",", ".")) : NaN }
  function dzien(s) { var m = /^(\d\d)\.(\d\d)\.(\d{4})(?: \d\d:\d\d)?$/.exec(s); return m ? m[3] + "-" + m[2] + "-" + m[1] : "" }
  function pasuje(f, W) {
    return W.some(function (v) {
      if (f.od || f.do) { var x = f.typ === "d" ? dzien(v) : liczba(v); if (f.typ === "d" ? !x : isNaN(x)) return false; if (f.od && x < (f.typ === "d" ? f.od : +f.od)) return false; if (f.do && x > (f.typ === "d" ? f.do : +f.do)) return false }
      return f.tylko ? f.tylko.indexOf(v) >= 0 : f.bez ? f.bez.indexOf(v) < 0 : true;
    });
  }
  function tab(t) { return t.el.tagName === "TBODY" ? t.el.closest("table") : t.el.querySelector("table") }
  function naglowki(t) { var b = tab(t), r = b && (b.tHead ? b.tHead.rows[0] : b.rows[0]); return r ? [].slice.call(r.cells) : [] }
  function nazwa(th) { if (th._fl) return th._fl; var k = th.cloneNode(true); k.querySelectorAll(".ar,.fl-b").forEach(function (e) { e.remove() }); k.querySelectorAll("span,br").forEach(function (e) { e.before(" ") }); return th._fl = cz(k.textContent) }
  function wiersze(t) { var b = tab(t); if (!b) return []; return [].filter.call(b.tBodies[0] ? b.tBodies[0].rows : [], function (r) { return r.cells[0] && r.cells[0].tagName === "TD" && !r.cells[0].classList.contains("empty") }) }
  function zbierz(t) { var n = naglowki(t).length; return wiersze(t).map(function (r) { return { r: r, k: t.klucz ? r.dataset[t.klucz] : "", nowy: r.classList.contains("new"), w: [].slice.call(r.cells, 0, n).map(wart) } }) }
  function aktywne(t) { return Object.keys(t.f) }
  function przechodzi(t, x, N, bezK) { return aktywne(t).every(function (k) { var i = N.indexOf(k); return k === bezK || i < 0 || pasuje(t.f[k], x.w[i]) }) }

  function przelicz(t) {
    if (t.praca) return; t.praca = true;
    try {
      var akt = aktywne(t).length, byly = t.ukr; t.ukr = null;
      if (t.rysuj && akt && byly) window[t.rysuj]();
      var D = zbierz(t), N = naglowki(t).map(nazwa); t.dane = D; t.N = N; var ile = D.length, wid = ile;
      if (akt) {
        var u = {}; wid = 0; D.forEach(function (x) { var ok = x.nowy || przechodzi(t, x, N); if (ok) wid++; else u[x.k] = 1; if (!t.rysuj) x.r.style.display = ok ? "" : "none" });
        if (t.rysuj && wid < ile) { t.ukr = u; window[t.rysuj]() }
      } else if (!t.rysuj) D.forEach(function (x) { x.r.style.display = "" });
      ozdob(t); pasek(t, wid, ile);
    } finally { t.praca = false; t.ob.takeRecords() }
  }
  function ozdob(t) {
    naglowki(t).forEach(function (th) {
      var n = nazwa(th); if (!n) return; var b = th.querySelector(".fl-b");
      if (!b) {
        b = document.createElement("button"); b.type = "button"; b.className = "fl-b"; b.innerHTML = LEJ; th.classList.add("fl-th");
        if (getComputedStyle(th).position === "static") th.style.position = "relative";
        b.onclick = function (e) { e.stopPropagation(); e.preventDefault(); if (otw && otw.t === t && otw.n === n) zamknij(); else okno(t, n) }; th.appendChild(b);
      }
      b.classList.toggle("on", !!t.f[n]); b.title = t.f[n] ? "Filtr włączony – kliknij, aby zmienić" : "Filtruj: " + n; b.setAttribute("aria-label", b.title);
    });
  }
  function pasek(t, wid, ile) {
    var a = aktywne(t), p = t.p, byl = !!(p && p.isConnected);
    if (!a.length) { if (byl) { p.remove(); window.dispatchEvent(new Event("resize")) } return }
    if (!byl) { p = t.p = document.createElement("div"); p.className = "fl-p"; p.setAttribute("role", "status"); (t.pasek || t.el.closest(".tw,.w,.zt") || t.el).before(p) }
    p.innerHTML = "<span>Filtry kolumn: <b>" + a.map(esc).join(", ") + "</b> · widać " + wid + " z " + ile + '</span><button type="button">Wyczyść filtry</button>';
    p.querySelector("button").onclick = function () { t.f = {}; zapisz(t); odswiez(t) };
    if (!byl) window.dispatchEvent(new Event("resize"));
  }
  function zapisz(t) { try { sessionStorage.setItem(KL + t.id, JSON.stringify(t.f)) } catch (e) { } }
  function odswiez(t) { if (t.rysuj) { t.ukr = null; window[t.rysuj](); t.ob.takeRecords() } przelicz(t) }

  function zamknij() { if (!otw) return; otw.o.remove(); document.removeEventListener("pointerdown", poza, true); document.removeEventListener("keydown", klaw, true); window.removeEventListener("resize", zamknij); window.removeEventListener("scroll", przew, true); otw = null }
  function poza(e) { if (otw && !otw.o.contains(e.target) && !(e.target.closest && e.target.closest(".fl-b"))) zamknij() }
  function przew(e) { if (otw && !otw.o.contains(e.target)) zamknij() }
  function klaw(e) { if (!otw) return; if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); zamknij() } else if (e.key === "Enter" && otw.o.contains(e.target) && e.target.tagName === "INPUT") { e.preventDefault(); otw.ok() } }

  function okno(t, n) {
    zamknij(); odswiez(t); var i = t.N.indexOf(n), th = naglowki(t)[i]; if (!th) return;
    var f = t.f[n] || {}, il = {}; t.dane.forEach(function (x) { if (przechodzi(t, x, t.N, n)) x.w[i].forEach(function (v) { il[v] = (il[v] || 0) + 1 }) });
    var L = Object.keys(il), pelne = L.filter(Boolean), typ = pelne.length && pelne.every(dzien) ? "d" : pelne.length && pelne.every(function (v) { return !isNaN(liczba(v)) }) ? "n" : "";
    L.sort(function (a, b) { if (!a || !b) return a ? -1 : b ? 1 : 0; return typ === "d" ? dzien(b).localeCompare(dzien(a)) || b.localeCompare(a) : typ === "n" ? liczba(a) - liczba(b) : a.localeCompare(b, "pl", { numeric: true }) });
    var zaz = {}; L.forEach(function (v) { zaz[v] = f.tylko ? f.tylko.indexOf(v) >= 0 : f.bez ? f.bez.indexOf(v) < 0 : true });
    var o = document.createElement("div"); o.className = "fl-o"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "Filtr: " + n);
    o.innerHTML = '<div style="font-weight:600;margin-bottom:8px">' + esc(n) + "</div>" + (typ ? '<div class="fl-r"><label>od<input data-od ' + (typ === "d" ? 'type="date"' : 'inputmode="decimal"') + '></label><label>do<input data-do ' + (typ === "d" ? 'type="date"' : 'inputmode="decimal"') + "></label></div>" : "") +
      '<input type="search" placeholder="Szukaj na liście…" aria-label="Szukaj na liście"><div class="fl-l"></div><div class="fl-k"><button type="button" class="fl-cz">Wyczyść filtr</button><button type="button" class="fl-ok">Zastosuj</button></div>';
    document.body.appendChild(o); var q = o.querySelector("input[type=search]"), l = o.querySelector(".fl-l"), od = o.querySelector("[data-od]"), dd = o.querySelector("[data-do]");
    if (od) { od.value = f.od ? String(f.od).replace(typ === "n" ? "." : "", typ === "n" ? "," : "") : ""; dd.value = f.do ? String(f.do).replace(typ === "n" ? "." : "", typ === "n" ? "," : "") : "" }
    function widoczne() { var s = q.value.trim().toLowerCase(); return L.filter(function (v) { return !s || (v || "(puste)").toLowerCase().indexOf(s) >= 0 }) }
    function lista() {
      var W = widoczne(), n1 = W.filter(function (v) { return zaz[v] }).length;
      l.innerHTML = (W.length ? '<label><input type="checkbox" data-w><span><b>' + (q.value.trim() ? "Zaznacz wyszukane" : "Zaznacz wszystko") + "</b></span></label>" : '<div style="padding:6px 8px;color:var(--mu)">Nic nie pasuje.</div>') + W.slice(0, 500).map(function (v) { return '<label><input type="checkbox" data-v="' + L.indexOf(v) + '"' + (zaz[v] ? " checked" : "") + "><span>" + (v ? esc(v) : "<i>(puste)</i>") + "</span><small>" + il[v] + "</small></label>" }).join("") + (W.length > 500 ? '<div style="padding:6px 8px;color:var(--mu)">Pokazano 500 z ' + W.length + " – zawęź wyszukiwaniem.</div>" : "");
      var w = l.querySelector("[data-w]"); if (w) { w.checked = n1 === W.length; w.indeterminate = n1 > 0 && n1 < W.length }
    }
    q.oninput = function () { if (q.value.trim()) { var W = widoczne(); L.forEach(function (v) { zaz[v] = W.indexOf(v) >= 0 }) } else L.forEach(function (v) { zaz[v] = true }); lista() };
    l.onchange = function (e) { var c = e.target; if (c.dataset.w !== undefined) widoczne().forEach(function (v) { zaz[v] = c.checked }); else zaz[L[+c.dataset.v]] = c.checked; var s = l.scrollTop; lista(); l.scrollTop = s };
    function num(v) { v = v.trim().replace(/[ \u00a0]/g, "").replace(",", "."); return v && !isNaN(+v) ? v : "" }
    function ok() {
      var tak = L.filter(function (v) { return zaz[v] }), nie = L.filter(function (v) { return !zaz[v] }), g = {};
      if (nie.length) { if (tak.length <= nie.length) g.tylko = tak; else g.bez = nie }
      if (od) { var a = typ === "d" ? od.value : num(od.value), b = typ === "d" ? dd.value : num(dd.value); if (a) g.od = a; if (b) g.do = b; if (a || b) g.typ = typ }
      if (Object.keys(g).length) t.f[n] = g; else delete t.f[n]; zamknij(); zapisz(t); odswiez(t);
    }
    o.querySelector(".fl-ok").onclick = ok; o.querySelector(".fl-cz").onclick = function () { delete t.f[n]; zamknij(); zapisz(t); odswiez(t) };
    lista(); var r = th.getBoundingClientRect(), h = o.offsetHeight, sz = o.offsetWidth;
    o.style.left = Math.max(8, Math.min(r.left, innerWidth - sz - 8)) + "px"; o.style.top = Math.max(8, Math.min(r.bottom + 2, innerHeight - h - 8)) + "px";
    otw = { o: o, t: t, n: n, ok: ok }; document.addEventListener("pointerdown", poza, true); document.addEventListener("keydown", klaw, true); window.addEventListener("resize", zamknij); window.addEventListener("scroll", przew, true); q.focus({ preventScroll: true });
  }

  window.Filtry = {
    tabela: function (t) {
      if (!t.el) return; t.f = {}; t.ukr = null; try { t.f = JSON.parse(sessionStorage.getItem(KL + t.id) || "{}") || {} } catch (e) { }
      T[t.id] = t; t.ob = new MutationObserver(function () { przelicz(t) }); t.ob.observe(t.el, { childList: true }); przelicz(t);
    },
    /* usuwa wszystkie filtry kolumn danej tabeli */
    wyczysc: function (id) { var t = T[id]; if (t && Object.keys(t.f || {}).length) { t.f = {}; zapisz(t); odswiez(t) } },
    /* czy wiersz o danym kluczu ma być widoczny */
    widac: function (id, k) { var t = T[id]; return !(t && t.ukr && t.ukr[k]) }
  };
})();
