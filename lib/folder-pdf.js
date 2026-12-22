/* Zapis plików PDF w katalogach wybranego folderu (Chrome / Edge na komputerze).
   Folder wybiera się raz – wspólnie dla wszystkich aplikacji na tej stronie.
   Gdy zapis do folderu nie jest możliwy, plik pobiera się tak jak zwykle. */
(function () {
  var BAZA = "folder-pdf", SKLAD = "uchwyty", KL = "glowny", P = null;
  var dziala = typeof window.showDirectoryPicker === "function" && !!window.indexedDB;

  function db(tryb, f) {
    return new Promise(function (ok, no) {
      var r = indexedDB.open(BAZA, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(SKLAD) };
      r.onerror = function () { no(r.error) };
      r.onsuccess = function () {
        var t = r.result.transaction(SKLAD, tryb), q = f(t.objectStore(SKLAD));
        t.oncomplete = function () { r.result.close(); ok(q.result) };
        t.onerror = t.onabort = function () { r.result.close(); no(t.error) };
      };
    });
  }
  function uchwyt() { return dziala ? db("readonly", function (s) { return s.get(KL) }).then(function (h) { return h || null }, function () { return null }) : Promise.resolve(null) }

  /* wywoływane od razu po kliknięciu – przeglądarka pyta o zgodę tylko w odpowiedzi na kliknięcie */
  function start() {
    P = uchwyt().then(function (h) {
      if (!h) return { h: null };
      return h.queryPermission({ mode: "readwrite" }).then(function (s) { return s === "granted" ? s : h.requestPermission({ mode: "readwrite" }) })
        .then(function (s) { return s === "granted" ? { h: h } : { h: null, blad: "brak zgody na zapis w folderze" } });
    }).catch(function () { return { h: null, blad: "brak dostępu do folderu" } });
    return P;
  }

  function nazwa(s) { return String(s || "").replace(/[\u0000-\u001f]+/g, " ").replace(/[\\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "") }
  function klucz(s) { return String(s || "").replace(/\s+/g, "").toUpperCase() }
  function skroc(s, n) { if (s.length <= n) return s; var t = s.slice(0, n), i = t.lastIndexOf(" "); return (i > n / 2 ? t.slice(0, i) : t).replace(/[ .,;:\-]+$/, "") }

  /* katalog zlecenia: „VFA0167-IDO-08704-2026 Naprawa pompy ppoż nr2”.
     Katalog o tym samym numerze jest używany ponownie, nawet gdy zakres prac albo dopisek się zmienił. */
  function zlecenie(ido, zam, zakres) {
    var o = {}; try { o = JSON.parse(localStorage.getItem("zestawienie-ofert-v1") || "{}") || {} } catch (e) { }
    if (!klucz(ido) && klucz(zam)) { var z = ((o.zam && o.zam.rows) || []).filter(function (r) { return klucz(r.Sygnatura) === klucz(zam) })[0]; if (z) ido = z["Zlecenie - prace dodatkowe"] }
    var k = klucz(ido); if (!k) return null;
    if (!String(zakres || "").trim()) { var r = (o.rows || []).concat(o.premia || []).filter(function (x) { return klucz(x.ido) === k && x.zakres })[0]; zakres = r ? r.zakres : "" }
    return { nr: nazwa(k), opis: skroc(nazwa(zakres), 60) };
  }
  function miesiac(iso) { var m = /^(\d{4})-(\d{2})/.exec(iso || ""); if (!m) { var d = new Date(); m = [0, String(d.getFullYear()), ("0" + (d.getMonth() + 1)).slice(-2)] } return [m[1], m[2]] }

  async function katalog(h, k) {
    if (typeof k === "string") return h.getDirectoryHandle(nazwa(k), { create: true });
    for await (var w of h.values()) if (w.kind === "directory") { var n = w.name.toUpperCase(); if (n === k.nr || n.indexOf(k.nr + " ") === 0) return w }
    return h.getDirectoryHandle((k.nr + " " + k.opis).trim(), { create: true });
  }
  async function jest(h, n) { try { await h.getFileHandle(n); return true } catch (e) { if (e && e.name === "NotFoundError") return false; throw e } }
  /* ten sam plik (identyczna zawartość) nie jest zapisywany drugi raz, gdy bezKopii */
  async function taki(d, n, blob) { var f = await (await d.getFileHandle(n)).getFile(); if (f.size !== blob.size) return false; var a = new Uint8Array(await f.arrayBuffer()), b = new Uint8Array(await blob.arrayBuffer()); for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true }
  async function zapisz(h, katalogi, fn, blob, bezKopii) {
    /* folder główny mógł zostać usunięty albo odłączony */
    var sc = [h.name], d = h, i;
    for (i = 0; i < katalogi.length; i++) { d = await katalog(d, katalogi[i]); sc.push(d.name) }
    var m = /^(.*?)(\.[^.]+)?$/.exec(nazwa(fn)), n = m[0];
    for (i = 2; await jest(d, n); i++) {
      if (bezKopii && await taki(d, n, blob)) { sc.push(n); znany(katalogi); return { sciezka: sc.join(" › "), plik: n, katalogi: katalogi, byl: true } }
      n = m[1] + " (" + i + ")" + (m[2] || "");
    }
    var f = await d.getFileHandle(n, { create: true }), w = await f.createWritable();
    await w.write(blob); await w.close();
    sc.push(n); znany(katalogi); return { sciezka: sc.join(" › "), plik: n, katalogi: katalogi };
  }
  /* zapis bez pobierania zastępczego (np. kopia raportu z Pobranych): h – folder ze zgodą na zapis; plik o tej samej zawartości nie jest zapisywany drugi raz */
  async function zapiszW(h, katalogi, fn, blob) {
    var z = await zapisz(h, katalogi, fn, blob, true), d = await znajdz(h, katalogi), mt = 0;
    try { mt = (await (await d.getFileHandle(z.plik)).getFile()).lastModified } catch (e) { }
    return { sciezka: z.sciezka, plik: z.plik, byl: !!z.byl, kat: d.name, mt: mt };
  }
  function pobierz(fn, blob) {
    var u = URL.createObjectURL(blob), a = document.createElement("a"); a.href = u; a.download = fn; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u) }, 60000);
  }
  /* zapis w folderze, a gdy się nie da – zwykłe pobranie; wydaj() zwraca tekst komunikatu, wydajOpis() także nazwę pliku i katalog */
  function wydaj(katalogi, fn, blob) { return wydajOpis(katalogi, fn, blob).then(function (w) { return w.tekst }) }
  function wydajOpis(katalogi, fn, blob, bezKopii) {
    return (P || start()).then(function (s) {
      P = null;
      if (!s.h) { pobierz(fn, blob); return { tekst: "Pobrano " + fn + (s.blad ? " (" + s.blad + ")" : ""), plik: fn, katalogi: null } }
      return zapisz(s.h, katalogi, fn, blob, bezKopii).then(function (z) { return { tekst: (z.byl ? "Plik jest już zapisany: " : "Zapisano: ") + z.sciezka, plik: z.plik, katalogi: z.katalogi } }, function (e) {
        pobierz(fn, blob); return { plik: fn, katalogi: null, tekst: "Pobrano " + fn + " – nie udało się zapisać w folderze „" + s.h.name + "” (" + (e && e.name === "NotFoundError" ? "folder nie istnieje, wskaż go ponownie" : (e && e.message) || "błąd") + ")" };
      });
    });
  }

  /* ===== Katalogi już utworzone – zapamiętane, żeby pokazać ikonkę bez pytania o zgodę ===== */
  var ZN = "folder-pdf-katalogi";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] }) }
  function kl(katalogi) { return katalogi.map(function (k) { return typeof k === "string" ? nazwa(k) : k.nr }).join("/") }
  var znaneC = null;
  function znane() { if (!znaneC) { try { znaneC = JSON.parse(localStorage.getItem(ZN) || "{}") || {} } catch (e) { znaneC = {} } } return znaneC }
  function ustawZnane(o) { znaneC = o; try { localStorage.setItem(ZN, JSON.stringify(o)) } catch (e) { } odswiez() }
  function znany(katalogi) { var o = znane(); if (!o[kl(katalogi)]) { o[kl(katalogi)] = 1; ustawZnane(o) } }
  async function spisz(h) {
    var o = {};
    async function idz(d, p, g) { for await (var w of d.values()) if (w.kind === "directory") { var n = p[0] && /IDO-ODO$/.test(p[0]) && !/^\d{4}$/.test(w.name) && p.length === 1 ? w.name.split(" ")[0].toUpperCase() : w.name, q = p.concat(n); o[q.join("/")] = 1; if (g > 1 && /^\d{4}$/.test(w.name) || g === 3) await idz(w, q, g - 1) } }
    await idz(h, [], 3); ustawZnane(o);
  }
  window.addEventListener("storage", function (e) { if (e.key === ZN) { znaneC = null; odswiez() } });
  var IK = window.Ikona ? Ikona("folder", 18) : "Katalog";
  function wnetrze(l, st) {
    var z = znane();
    if (st) {
      if (!dziala) return "";
      var j = l.filter(function (k) { return z[kl(k)] })[0], t = j ? "Otwórz katalog: " + kl(j) : "Katalog zamówienia – jeszcze go nie ma albo nie wybrano folderu na PDF";
      return '<button type="button" data-fk="0" class="stik' + (j ? " ok" : "") + '" title="' + esc(t) + '" aria-label="' + esc(t) + '">' + IK + "</button>";
    }
    for (var i = 0; i < l.length; i++) if (dziala && z[kl(l[i])]) return '<button type="button" data-fk="' + i + '" title="Otwórz katalog: ' + esc(kl(l[i])) + '" aria-label="Otwórz katalog" style="background:transparent;border:0;padding:2px 3px;height:auto;cursor:pointer;vertical-align:middle;display:inline-flex;line-height:1">' + IK + "</button>";
    return "";
  }
  /* miejsce na ikonkę katalogu: lista możliwych katalogów, pokazuje się pierwszy istniejący */
  function ikona(lista) { lista = lista.filter(Boolean); return '<span data-fi="' + esc(JSON.stringify(lista)) + '">' + wnetrze(lista) + "</span>" }
  /* ikonka widoczna zawsze: zielona, gdy któryś z katalogów istnieje, pomarańczowa, gdy żadnego nie ma; otwiera pierwszy istniejący */
  function ikonaSt(lista) { lista = lista.filter(Boolean); return '<span data-fs="1" data-fi="' + esc(JSON.stringify(lista)) + '">' + wnetrze(lista, 1) + "</span>" }
  function odswiez() { document.querySelectorAll("[data-fi]").forEach(function (e) { var h = wnetrze(JSON.parse(e.dataset.fi), e.dataset.fs); if (!h !== !e.firstChild || h) e.innerHTML = h }) }
  function idoKat(ido) { var k = klucz(ido); return k ? ["Zlecenia IDO-ODO", { nr: nazwa(k), opis: "" }] : null }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-fk]"); if (!b) return; e.preventDefault(); e.stopPropagation();
    var m = b.closest("[data-fi]"), l = JSON.parse(m.dataset.fi);
    if (m.dataset.fs) pokazPierwszy(l); else pokaz(l[+b.dataset.fk]);
  }, true);

  async function znajdz(h, katalogi) {
    var d = h; for (var i = 0; i < katalogi.length; i++) {
      var k = katalogi[i], x = null;
      if (typeof k === "string") x = await d.getDirectoryHandle(nazwa(k));
      else for await (var w of d.values()) if (w.kind === "directory") { var n = w.name.toUpperCase(); if (n === k.nr || n.indexOf(k.nr + " ") === 0) { x = w; break } }
      if (!x) throw Object.assign(new Error("Nie ma takiego katalogu"), { name: "NotFoundError" }); d = x;
    } return d;
  }
  function otworzBlob(f, n) {
    var t = /\.pdf$/i.test(n) ? "application/pdf" : /\.(png|jpe?g|webp|gif)$/i.test(n) ? "image/" + n.split(".").pop().toLowerCase().replace("jpg", "jpeg") : /\.txt$/i.test(n) ? "text/plain;charset=utf-8" : "";
    if (!t) { pobierz(n, f); return }
    var u = URL.createObjectURL(new Blob([f], { type: t })), o = window.open(u, "_blank"); if (!o) pobierz(n, f); setTimeout(function () { URL.revokeObjectURL(u) }, 600000);
  }

  /* przeniesienie plików „<nr>.pdf” (także „<nr> (2).pdf”) z grupy katalogów do katalogów docelowych;
     lista: [{ nr, kat() }]; pytaj – czy wolno poprosić o zgodę (tylko po kliknięciu lub wpisaniu) */
  var kolejkaP = Promise.resolve();
  function przenies(grupa, lista, pytaj) { var z = pytaj ? start().then(function (s) { P = null; return s.h }) : uchwyt().then(function (h) { return h && h.queryPermission({ mode: "readwrite" }).then(function (s) { return s === "granted" ? h : null }) }); return kolejkaP = kolejkaP.then(function () { return z }).then(function (h) { return h ? przeniesW(h, grupa, lista) : { ile: 0, bledy: [] } }).catch(function () { return { ile: 0, bledy: [] } }) }
  async function przeniesW(h, grupa, lista) {
    var w = { ile: 0, pliki: [], bledy: [] }, g, nr = {}; try { g = await h.getDirectoryHandle(grupa) } catch (e) { return w }
    lista.forEach(function (x) { nr[nazwa(x.nr).toUpperCase()] = x });
    async function idz(d, sc) {
      var P1 = [], D1 = []; for await (var e of d.values()) (e.kind === "file" ? P1 : D1).push(e);
      for (var f of P1) {
        var m = /^(.*?)( \(\d+\))?\.pdf$/i.exec(f.name), x = m && nr[m[1].toUpperCase()]; if (!x) continue;
        var kat = x.kat(), cel = h, nn = null; if (!kat) continue;
        try {
          for (var k of kat) cel = await katalog(cel, k);
          var src = await f.getFile(), baza = "Oferta " + m[1], n = baza + ".pdf", i = 2; while (await jest(cel, n)) n = baza + " (" + i++ + ").pdf";
          var q = await cel.getFileHandle(n, { create: true }), s = await q.createWritable(); nn = n; await s.write(src); await s.close();
          if ((await q.getFile()).size !== src.size) throw new Error("kopia jest niepełna");
          await d.removeEntry(f.name); nn = null; znany(kat); w.ile++; w.pliki.push(n);
        } catch (er) { if (nn) try { await cel.removeEntry(nn) } catch (e2) { } w.bledy.push(f.name) }
      }
      for (var p of D1) { await idz(p, sc.concat(p.name)); var pusty = true; for await (var r of p.values()) { pusty = false; break } if (pusty) try { await d.removeEntry(p.name); var o = znane(); delete o[sc.concat(p.name).join("/")]; ustawZnane(o) } catch (e3) { } }
    }
    await idz(g, [grupa]); return w;
  }
  /* pliki z katalogów zleceń o nazwie pasującej do wzorca (tylko odczyt, do 2 podkatalogów w głąb);
     pytaj – czy wolno poprosić o zgodę (tylko po kliknięciu); null, gdy nie wybrano folderu */
  async function plikiZlecen(wzor, pytaj) {
    var h = await uchwyt(); if (!h) return null;
    var z = await h.queryPermission({ mode: "read" }); if (z !== "granted" && pytaj) z = await h.requestPermission({ mode: "readwrite" });
    var w = { folder: h.name, zgoda: z, pliki: [] }, g; if (z !== "granted") return w;
    try { g = await h.getDirectoryHandle("Zlecenia IDO-ODO") } catch (e) { if (e && e.name === "NotFoundError") return w; throw e }
    async function idz(d, kat, sc, ile) {
      for await (var e of d.values()) {
        if (e.kind === "file") { if (wzor.test(e.name.normalize("NFC"))) try { w.pliki.push({ kat: kat, sc: sc + "/" + e.name, f: await e.getFile() }) } catch (x) { } }
        else if (ile) await idz(e, kat, sc + "/" + e.name, ile - 1);
      }
    }
    for await (var k of g.values()) if (k.kind === "directory") await idz(k, k.name.split(" ")[0].toUpperCase(), k.name, 2);
    return w;
  }
  /* wybrany folder ze zgodą na zapis; pytaj – czy wolno poprosić o zgodę (tylko po kliknięciu); null, gdy nie wybrano */
  async function folder(pytaj) { var h = await uchwyt(); if (!h) return null; var z = await h.queryPermission({ mode: "readwrite" }); if (z !== "granted" && pytaj) z = await h.requestPermission({ mode: "readwrite" }); return { h: h, zgoda: z } }
  /* czy są znane katalogi z danej grupy */
  function saKatalogi(grupa) { return Object.keys(znane()).some(function (k) { return k === grupa || k.indexOf(grupa + "/") === 0 }) }

  /* ===== Okna ===== */
  function okno(tytul, szer) {
    var o = document.createElement("div"), ost = document.activeElement; o.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:12px;z-index:100";
    o.innerHTML = '<div role="dialog" aria-modal="true" aria-label="' + esc(tytul) + '" style="background:var(--card);color:var(--tx);border:1px solid var(--bd);border-radius:12px;width:100%;max-width:' + szer + 'px;max-height:96vh;display:flex;flex-direction:column;overflow:hidden"><div style="display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--bd)"><b style="flex:1;font-size:16px;overflow-wrap:anywhere" data-t></b><button type="button" data-x aria-label="Zamknij" style="height:auto;line-height:1.4;background:transparent;color:var(--mu);border:1px solid var(--bd);border-radius:6px;padding:3px 10px;cursor:pointer">' + (window.Ikona ? Ikona("x", 14) : "✕") + '</button></div><div data-b style="padding:14px 16px;overflow:auto;min-height:0"></div></div>';
    o.querySelector("[data-t]").textContent = tytul;
    var api = { el: o, b: o.querySelector("[data-b]"), tytul: o.querySelector("[data-t]"), przed: null, zamknij: function () { if (api.przed && !api.przed()) return; o.remove(); document.removeEventListener("keydown", esck, true); if (ost && ost.isConnected) ost.focus() } };
    function esck(e) { if (e.key === "Escape" && o === [].slice.call(document.querySelectorAll("[data-fokno]")).pop()) { e.stopPropagation(); e.preventDefault(); api.zamknij() } }
    o.setAttribute("data-fokno", ""); document.addEventListener("keydown", esck, true); o.querySelector("[data-x]").onclick = api.zamknij;
    document.body.appendChild(o); o.querySelector("[data-x]").focus(); return api;
  }
  var PR = "height:auto;line-height:1.4;background:transparent;color:var(--ac);border:1px solid var(--bd);border-radius:6px;padding:5px 12px;font-size:13.5px;cursor:pointer";

  /* podgląd gotowego PDF z przyciskiem drukowania; telefony nie pokazują PDF w oknie strony, więc tam zostaje otwarcie w nowej karcie */
  function podglad(blob, fn, kom) {
    /* strona osadzona w innej (np. Protokół finansowy w Ofertach) – podgląd na całym oknie */
    try { if (window.parent !== window && window.parent.FolderPDF && window.parent.FolderPDF.podglad) return window.parent.FolderPDF.podglad(blob, fn, kom) } catch (e) { }
    var u = URL.createObjectURL(blob), zp = navigator.pdfViewerEnabled !== false, w = okno(fn, 1000), PG = PR + ";background:var(--ac);color:#fff;border-color:var(--ac)";
    w.b.innerHTML = '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">' + (zp ? '<button type="button" data-dr style="' + PG + '">Drukuj</button>' : "") + '<button type="button" data-nk style="' + (zp ? PR : PG) + '">' + (zp ? "Otwórz w nowej karcie" : "Otwórz do wydruku") + '</button><span style="flex:1 1 260px;font-size:13px;color:var(--mu);overflow-wrap:anywhere">' + esc(kom) + "</span></div>" + (zp ? '<iframe title="' + esc(fn) + '" style="display:block;width:100%;height:calc(96vh - 150px);border:1px solid var(--bd);border-radius:6px;background:#fff"></iframe>' : "");
    var f = w.b.querySelector("iframe"), nk = function () { if (!window.open(u, "_blank")) pobierz(fn, blob) }; w.b.querySelector("[data-nk]").onclick = nk;
    if (f) { f.src = u; var dr = w.b.querySelector("[data-dr]"); dr.onclick = function () { try { f.contentWindow.focus(); f.contentWindow.print() } catch (e) { nk() } }; dr.focus() }
    setTimeout(function () { URL.revokeObjectURL(u) }, 3600000);
  }
  /* stała data i identyfikator w PDF: niezmieniony dokument daje identyczny plik, więc nie zapisuje się drugi raz */
  function stalyPdf(d, data, klucz) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(data || ""), id = ""; klucz = String(klucz || "0");
    for (var i = 0; i < 32; i++) id += (klucz.charCodeAt(i % klucz.length) % 16).toString(16).toUpperCase();
    d.setCreationDate(m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date(2000, 0, 1, 12)); d.setFileId(id);
  }

  /* otwiera pierwszy katalog z listy, który naprawdę istnieje w folderze */
  function pokazPierwszy(lista) {
    return start().then(async function (s) {
      P = null; var t = "";
      if (!s.h) t = s.blad ? "Nie mogę otworzyć katalogu – " + s.blad + "." : "Najpierw wybierz folder na PDF (w ustawieniach aplikacji).";
      else {
        for (var k of lista) {
          try { await znajdz(s.h, k) } catch (e) { if (!e || e.name !== "NotFoundError") throw e; var o = znane(); if (o[kl(k)]) { delete o[kl(k)]; ustawZnane(o) } continue }
          znany(k); return pokaz(k);
        }
        t = "Nie ma jeszcze katalogu dla tego zamówienia w folderze „" + s.h.name + "”. Powstanie przy zapisaniu pierwszego dokumentu, np. protokołu.";
      }
      okno("Katalog", 560).b.textContent = t;
    }).catch(function (e) { okno("Katalog", 560).b.textContent = "Nie udało się otworzyć katalogu: " + ((e && e.message) || "błąd") });
  }
  /* zawartość katalogu */
  function pokaz(katalogi) {
    var w = okno("Katalog", 760); w.b.textContent = "Otwieram katalog…";
    start().then(async function (s) {
      P = null; if (!s.h) { w.b.textContent = s.blad ? "Nie mogę otworzyć katalogu – " + s.blad + "." : "Najpierw wybierz folder na PDF (w ustawieniach aplikacji)."; return }
      var baza; try { baza = await znajdz(s.h, katalogi) } catch (e) {
        if (e && e.name === "NotFoundError") { var o = znane(); delete o[kl(katalogi)]; ustawZnane(o); w.b.textContent = "Tego katalogu już nie ma w folderze „" + s.h.name + "” – został usunięty, przeniesiony albo ma inną nazwę." } else w.b.textContent = "Nie udało się otworzyć katalogu: " + ((e && e.message) || "błąd"); return
      }
      var sc = [s.h.name].concat(katalogi.slice(0, -1).map(function (k) { return typeof k === "string" ? nazwa(k) : k.nr })), st = [baza];
      async function lista() {
        var d = st[st.length - 1], L = []; w.tytul.textContent = d.name;
        for await (var x of d.values()) { var f = x.kind === "file" ? await x.getFile() : null; L.push({ h: x, f: f }) }
        L.sort(function (a, b) { return !a.f !== !b.f ? (a.f ? 1 : -1) : a.f ? b.f.lastModified - a.f.lastModified : a.h.name.localeCompare(b.h.name, "pl") });
        w.b.innerHTML = '<div style="font-size:12.5px;color:var(--mu);margin-bottom:10px;overflow-wrap:anywhere">' + esc(sc.concat(st.map(function (z) { return z.name })).join(" › ")) + "</div>" +
          (st.length > 1 ? '<button type="button" data-gora style="' + PR + ';margin-bottom:8px">' + (window.Ikona ? Ikona("gora", 14) : "↑") + ' Wyżej</button>' : "") +
          L.map(function (z, i) { return '<button type="button" data-i="' + i + '" style="display:flex;width:100%;gap:10px;align-items:center;text-align:left;background:transparent;color:var(--tx);border:0;border-bottom:1px solid var(--bd);border-radius:0;padding:9px 4px;height:auto;cursor:pointer;font-size:14px">' + (z.f ? (window.Ikona ? Ikona("plik", 18) : "") : IK) + '<span style="flex:1;overflow-wrap:anywhere">' + esc(z.h.name) + '</span><span style="color:var(--mu);font-size:12.5px;white-space:nowrap">' + (z.f ? new Date(z.f.lastModified).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" }) + " · " + Math.max(1, Math.round(z.f.size / 1024)) + " KB" : "katalog") + "</span></button>" }).join("") +
          (L.length ? "" : '<p style="color:var(--mu)">Katalog jest pusty.</p>') +
          (window.showOpenFilePicker ? '<div style="margin-top:12px"><button type="button" data-win style="' + PR + '">Otwórz w oknie Windows</button> <span style="font-size:12.5px;color:var(--mu)">systemowe okno plików ustawione na tym katalogu</span></div>' : "");
        w.b.onclick = function (e) {
          var b = e.target.closest("button"); if (!b) return;
          if (b.dataset.gora !== undefined) { st.pop(); lista(); return }
          if (b.dataset.win !== undefined) { window.showOpenFilePicker({ startIn: d, multiple: true }).then(function (a) { return Promise.all(a.map(function (q) { return q.getFile() })) }).then(function (a) { a.forEach(function (f) { otworzBlob(f, f.name) }) }, function () { }); return }
          var z = L[+b.dataset.i]; if (!z) return; if (z.f) otworzBlob(z.f, z.h.name); else { st.push(z.h); lista() }
        };
      }
      return lista();
    }).catch(function (e) { w.b.textContent = "Nie udało się otworzyć katalogu: " + ((e && e.message) || "błąd") });
  }
  /* pliki w katalogu (bez pytania o zgodę): { zgoda, pliki: [{ nazwa, data }] }; null, gdy nie ma folderu albo katalogu */
  async function spisPlikow(katalogi) {
    var h = await uchwyt(); if (!h) return null; if (await h.queryPermission({ mode: "readwrite" }) !== "granted") return { zgoda: false, pliki: [] };
    var d; try { d = await znajdz(h, katalogi) } catch (e) { return null } var L = [];
    for await (var w of d.values()) if (w.kind === "file") try { L.push({ nazwa: w.name, data: (await w.getFile()).lastModified }) } catch (e) { }
    return { zgoda: true, pliki: L.sort(function (a, b) { return b.data - a.data }) };
  }
  /* otwarcie jednego pliku z katalogu; zwraca "" albo opis błędu */
  function otworzPlik(katalogi, plik) {
    return start().then(async function (s) { P = null; if (!s.h) return s.blad || "nie wybrano folderu na PDF"; try { var d = await znajdz(s.h, katalogi), f = await (await d.getFileHandle(plik)).getFile(); otworzBlob(f, plik); return "" } catch (e) { return e && e.name === "NotFoundError" ? "tego pliku nie ma już w katalogu" : (e && e.message) || "błąd" } });
  }

  /* ===== Podpis (obrazek) – wspólny dla wszystkich aplikacji, tylko w tej przeglądarce ===== */
  function podpis() { return db("readonly", function (s) { return s.get("podpis") }).then(function (p) { return p || null }, function () { return null }) }
  /* rozdzielczość zapisana w pliku (PNG pHYs, JPEG JFIF); bez niej 96 punktów na cal, jak w przeglądarce */
  async function dpi(f) {
    try {
      var d = new DataView(await f.slice(0, 65536).arrayBuffer()), v = 0, i;
      if (d.getUint32(0) === 0x89504e47) { for (i = 8; i + 21 < d.byteLength; i += 12 + d.getUint32(i)) { if (d.getUint32(i + 4) === 0x70485973) { if (d.getUint8(i + 16) === 1) v = d.getUint32(i + 8) * 0.0254; break } } }
      else if (d.getUint16(0) === 0xffd8) { for (i = 2; i + 14 < d.byteLength && d.getUint8(i) === 0xff; i += 2 + d.getUint16(i + 2)) { if (d.getUint8(i + 1) === 0xe0 && d.getUint32(i + 4) === 0x4a464946) { v = d.getUint16(i + 12) * (d.getUint8(i + 11) === 2 ? 2.54 : d.getUint8(i + 11) === 1 ? 1 : 0); break } } }
      return v >= 50 && v <= 2400 ? v : 96;
    } catch (e) { return 96 }
  }
  /* białe tło staje się przezroczyste, puste marginesy są obcinane */
  async function wgrajPodpis(f) {
    var im; try { im = await createImageBitmap(f) } catch (e) { throw new Error("Tego pliku nie da się odczytać jako obrazu. Użyj PNG lub JPG.") }
    var sk = Math.min(1, 1400 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(im.width * sk)); c.height = Math.max(1, Math.round(im.height * sk));
    var x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0, c.width, c.height);
    var D = x.getImageData(0, 0, c.width, c.height), p = D.data, x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (var i = 0; i < p.length; i += 4) {
      var m = Math.min(p[i], p[i + 1], p[i + 2]); if (m > 200) p[i + 3] = Math.round(p[i + 3] * Math.max(0, (245 - m) / 45));
      if (p[i + 3] > 24) { var q = i / 4, a = q % c.width, b = (q - a) / c.width; if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b }
    }
    if (x1 < 0) throw new Error("Na obrazie nie widać podpisu (sam biały obszar).");
    x.putImageData(D, 0, 0); var o = document.createElement("canvas"); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext("2d").drawImage(c, -x0, -y0);
    var u = { url: o.toDataURL("image/png"), w: o.width, h: o.height, pt: o.width / sk * 72 / await dpi(f) }; try { localStorage.removeItem("podpis-szer") } catch (e) { } await db("readwrite", function (s) { return s.put(u, "podpis") }); window.dispatchEvent(new Event("podpis-zmiana")); return u;
  }
  function oknoPodpisu() {
    var w = okno("Podpis do dokumentów", 520);
    function rys(blad) {
      podpis().then(function (p) {
        w.b.innerHTML = '<div style="background:#fff;border:1px solid var(--bd);border-radius:8px;min-height:110px;display:flex;align-items:center;justify-content:center;padding:10px;color:#777">' + (p ? '<img alt="Podpis" src="' + p.url + '" style="max-width:100%;max-height:150px">' : "Nie wgrano jeszcze podpisu") + '</div><p style="font-size:13px;color:var(--mu);margin:10px 0">PNG lub JPG, np. skan podpisu na białej kartce – białe tło zniknie samo. Podpis jest wspólny dla wszystkich aplikacji i zostaje tylko w tej przeglądarce.</p>' +
          (blad ? '<p style="color:var(--no);font-size:13.5px">' + esc(blad) + "</p>" : "") + '<button type="button" data-w style="' + PR + ';background:var(--ac);color:#fff;border-color:var(--ac)">' + (p ? "Zmień podpis" : "Wgraj podpis") + "</button> " + (p ? '<button type="button" data-u style="' + PR + ';color:var(--no)">Usuń podpis</button>' : "") + '<input type="file" accept="image/png,image/jpeg,image/webp" hidden>';
        var f = w.b.querySelector("input"); w.b.querySelector("[data-w]").onclick = function () { f.click() };
        f.onchange = function () { if (f.files[0]) wgrajPodpis(f.files[0]).then(function () { rys() }, function (e) { rys(e.message) }) };
        var u = w.b.querySelector("[data-u]"); if (u) u.onclick = function () { db("readwrite", function (s) { return s.delete("podpis") }).then(function () { window.dispatchEvent(new Event("podpis-zmiana")); rys() }) };
      });
    }
    rys();
  }

  /* przycisk wyboru folderu w miejscu <span data-folder-pdf> */
  function rysuj() {
    var el = document.querySelector("[data-folder-pdf]"); if (!el) return;
    uchwyt().then(function (h) {
      el.innerHTML = ""; el.style.cssText = "display:inline-flex;flex-wrap:wrap;gap:6px;align-items:center";
      var st = "background:transparent;color:var(--ac);border:1px solid var(--bd);border-radius:6px;height:25px;padding:0 10px;font-size:13px;line-height:23px;cursor:pointer;white-space:nowrap";
      var g = document.createElement("button"); g.type = "button"; g.style.cssText = st; g.textContent = "Podpis do dokumentów"; g.title = "Wgraj lub zmień podpis (obrazek) używany do podpisywania dokumentów"; g.onclick = oknoPodpisu; el.appendChild(g);
      if (!dziala) return;
      var b = document.createElement("button"); b.type = "button"; b.style.cssText = st;
      b.textContent = h ? "Folder PDF: " + h.name : "Wybierz folder na PDF";
      b.title = h ? "Pliki PDF zapisują się w katalogach tego folderu. Kliknij, aby wybrać inny." : "Wskaż folder, w którym aplikacja będzie tworzyć katalogi i zapisywać pliki PDF";
      b.onclick = function () {
        window.showDirectoryPicker({ id: "folder-pdf", mode: "readwrite", startIn: "documents" }).then(function (n) { return db("readwrite", function (s) { return s.put(n, KL) }).then(function () { return spisz(n) }) }).then(rysuj, function (e) { if (!e || e.name !== "AbortError") alert("Nie udało się wybrać folderu: " + ((e && e.message) || "błąd")) });
      };
      el.appendChild(b);
      if (h) {
        var x = document.createElement("button"); x.type = "button"; x.style.cssText = st + ";color:var(--mu);padding:0 8px"; x.innerHTML = (window.Ikona ? Ikona("x", 12) : "✕");
        x.title = "Wyłącz zapis w folderze – PDF będą się pobierać jak zwykle"; x.setAttribute("aria-label", x.title);
        x.onclick = function () { db("readwrite", function (s) { return s.delete(KL) }).then(function () { ustawZnane({}) }).then(rysuj, rysuj) };
        el.appendChild(x);
      }
    });
  }
  var cs = document.createElement("style"); cs.textContent = "@media print{[data-folder-pdf]{display:none!important}}"; document.head.appendChild(cs);
  window.FolderPDF = { start: start, wydaj: wydaj, zlecenie: zlecenie, miesiac: miesiac, wydajOpis: wydajOpis, ikona: ikona, ikonaSt: ikonaSt, przenies: przenies, plikiZlecen: plikiZlecen, folder: folder, saKatalogi: saKatalogi, idoKat: idoKat, nazwa: nazwa, pokaz: pokaz, otworzPlik: otworzPlik, spisPlikow: spisPlikow, okno: okno, podglad: podglad, stalyPdf: stalyPdf, podpis: podpis, oknoPodpisu: oknoPodpisu, zapiszW: zapiszW, wybrany: function () { return uchwyt().then(function (h) { return h ? h.name : "" }) }, dziala: dziala };
  /* odświeżenie listy katalogów, jeżeli przeglądarka już ma zgodę na folder */
  uchwyt().then(function (h) { if (h) return h.queryPermission({ mode: "readwrite" }).then(function (s) { if (s === "granted") return spisz(h) }) }).catch(function () { });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", rysuj); else rysuj();
})();
