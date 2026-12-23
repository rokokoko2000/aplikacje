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

  /* klucz katalogu zlecenia; nazwę ustala pelna(), a istniejący katalog zlecenia jest używany ponownie,
     nawet gdy zakres prac albo dopisek się zmienił. */
  function zlecenie(ido, zam, zakres) {
    var o = {}; try { o = JSON.parse(localStorage.getItem("zestawienie-ofert-v1") || "{}") || {} } catch (e) { }
    if (!klucz(ido) && klucz(zam)) { var z = ((o.zam && o.zam.rows) || []).filter(function (r) { return klucz(r.Sygnatura) === klucz(zam) })[0]; if (z) ido = z["Zlecenie - prace dodatkowe"] }
    var k = klucz(ido); if (!k) return null;
    if (!String(zakres || "").trim()) { var r = (o.rows || []).concat(o.premia || []).filter(function (x) { return klucz(x.ido) === k && x.zakres })[0]; zakres = r ? r.zakres : "" }
    return { nr: nazwa(k), opis: skroc(nazwa(zakres), 60) };
  }
  function miesiac(iso) { var m = /^(\d{4})-(\d{2})/.exec(iso || ""); if (!m) { var d = new Date(); m = [0, String(d.getFullYear()), ("0" + (d.getMonth() + 1)).slice(-2)] } return [m[1], m[2]] }

  /* ===== Układ katalogów =====
     Zlecenia › „20261214_3_Naprawa pompy ppoż (IDO-08704)”  – data i nr kolejny z numeru (pierwszej) oferty
     Zlecenia › „20261214_3_Naprawa pompy ppoż”              – oferta bez IDO/ODO
     Zlecenia › „VFA0167-IDO-08704-2026 Naprawa pompy ppoż”  – zlecenie bez oferty
     Zamówienia ryczałtowe › „VFA0167-ZAM-09324-2026 Zakup narzędzi”
     Wcześniejsze „Zlecenia IDO-ODO” i „Zamówienia bez IDO-ODO” są nadal odczytywane. */
  var GZ = "Zlecenia", GZS = "Zlecenia IDO-ODO", GR = "Zamówienia ryczałtowe", GRS = "Zamówienia bez IDO-ODO", GO = "Oferty bez IDO-ODO";
  /* „314122026VFA0167” → „20261214_3” */
  function prefOf(nr) {
    var m = /^(\d+)/.exec(String(nr || "").trim()); if (!m || m[1].length < 9) return "";
    var g = m[1], dd = g.slice(-8, -6), mm = g.slice(-6, -4); if (+dd < 1 || +dd > 31 || +mm < 1 || +mm > 12) return "";
    return g.slice(-4) + mm + dd + "_" + (+g.slice(0, -8));
  }
  function tagIdo(n) { var m = /(?:^|-)((?:IDO|ODO)-\d+)-\d{4}$/.exec(n); return m ? m[1] : n }
  function prefKol(a, b) { var x = a.split("_"), y = b.split("_"); return x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] - y[1] }
  /* powiązania oferta – IDO/ODO z „Ofert”: of[data_nr] = { idos, zakres }, ido[numer] = { of: [data_nr], zakres } */
  function powiaz() {
    var o = {}, c = { of: {}, ido: {} }; try { o = JSON.parse(localStorage.getItem("zestawienie-ofert-v1") || "{}") || {} } catch (e) { }
    function id(v, z) { var n = nazwa(klucz(v)); if (!n) return null; var x = c.ido[n] || (c.ido[n] = { of: [], zakres: "" }); if (!x.zakres && z) x.zakres = z; return x }
    (o.rows || []).forEach(function (r) {
      var p = prefOf(r.nr), n = nazwa(klucz(r.ido)), x = id(r.ido, r.zakres);
      if (p) { var y = c.of[p] || (c.of[p] = { idos: [], zakres: "" }); if (!y.zakres) y.zakres = r.zakres || ""; if (n && y.idos.indexOf(n) < 0) y.idos.push(n); if (x && x.of.indexOf(p) < 0) x.of.push(p) }
    });
    (o.premia || []).forEach(function (r) { id(r.ido, r.zakres) });
    ((o.webcon && o.webcon.rows) || []).forEach(function (w) { id(w.s, "") });
    for (var k in c.ido) c.ido[k].of.sort(prefKol);
    return c;
  }
  /* co mówi nazwa katalogu: p – data_nr oferty, t – „IDO-08704”, ido – pełny numer zlecenia, opis */
  function zNazwy(nazwaK, c) {
    var s = nazwaK.normalize("NFC"), m = /^(\d{8}_\d+)(?:[_ ]+(.*))?$/.exec(s), w = { p: m ? m[1] : "", t: "", ido: "", opis: "" }, r;
    if (!m) {
      r = /^([^ ]+-(?:IDO|ODO)-\d+-\d{4})(?: (.*))?$/i.exec(s);
      if (r) { w.ido = r[1].toUpperCase(); w.opis = r[2] || ""; return w }
      var U = s.toUpperCase(), n = Object.keys(c.ido).filter(function (k) { return U === k || U.indexOf(k + " ") === 0 })[0]; if (n) { w.ido = n; w.opis = s.slice(n.length).trim() } return w;
    }
    r = /^(.*?) ?\(([^()]+)\)$/.exec(m[2] || ""); var of = c.of[w.p], rok = w.p.slice(0, 4), l;
    if (r && (/^(IDO|ODO)-\d+$/i.test(r[2]) || c.ido[r[2].toUpperCase()])) {
      w.t = r[2].toUpperCase(); w.opis = r[1];
      var ma = function (k) { return tagIdo(k) === w.t };
      l = of ? of.idos.filter(ma) : []; if (!l.length) l = Object.keys(c.ido).filter(function (k) { return ma(k) && c.ido[k].of.indexOf(w.p) < 0 && (tagIdo(k) === k || Math.abs(k.slice(-4) - rok) <= 1) }).sort(function (a, b) { return (b.slice(-4) === rok) - (a.slice(-4) === rok) });
      w.ido = l[0] || (of && of.idos[0]) || (/^(IDO|ODO)-\d+$/.test(w.t) ? "VFA0167-" + w.t + "-" + rok : w.t);
    } else { w.opis = m[2] || ""; if (of && of.idos.length) w.ido = of.idos[0] }
    return w;
  }
  function pelna(k, c) {
    if (/^\d{8}_\d+$/.test(k.nr)) { var z = k.opis || skroc(nazwa((c.of[k.nr] || {}).zakres), 60); return k.nr + (z ? "_" + z : "") }
    var i = c.ido[k.nr], op = k.opis || skroc(nazwa(i && i.zakres), 60);
    return i && i.of.length ? i.of[0] + (op ? "_" + op : "") + " (" + tagIdo(k.nr) + ")" : (k.nr + " " + op).trim();
  }
  async function podkat(h, n) { try { return await h.getDirectoryHandle(n) } catch (e) { if (e && e.name === "NotFoundError") return null; throw e } }
  /* katalogi pasujące do klucza { nr }, najlepszy pierwszy: [{ g: grupa, h: uchwyt, w: opis nazwy, pkt }] */
  async function pasujace(h, grupa, k, c) {
    var L = [], zl = grupa === GZ || grupa === GZS, gr = zl ? [GZ, GZS] : grupa === GR ? [GR, GRS] : grupa === GRS ? [GRS, GR] : [grupa];
    var of = /^\d{8}_\d+$/.test(k.nr) && c.of[k.nr], cel = of && of.idos[0] || k.nr;
    for (var i = 0; i < gr.length; i++) {
      var g = await podkat(h, gr[i]); if (!g) continue;
      for await (var d of g.values()) if (d.kind === "directory") {
        if (!zl) { var n = d.name.normalize("NFC").toUpperCase(); if (n === k.nr || n.indexOf(k.nr + " ") === 0) L.push({ g: gr[i], h: d, pkt: 2 - i }); continue }
        var w = zNazwy(d.name, c); if (w.ido ? w.ido !== cel : w.p !== cel) continue;
        L.push({ g: gr[i], h: d, w: w, pkt: w.p && w.t ? 4 : w.p ? 1 : gr[i] === GZ ? 3 : 2 });
      }
    }
    return L.sort(function (a, b) { return b.pkt - a.pkt || (a.h.name < b.h.name ? -1 : 1) });
  }
  /* przejście do katalogu; utworz – brakujące katalogi powstają; zwraca { d, sc: [nazwy] } */
  async function dojdz(h, katalogi, utworz) {
    var d = h, sc = [], i = 0, k = katalogi[1];
    if (k && typeof k === "object") {
      var c = powiaz(), x = (await pasujace(h, katalogi[0], k, c))[0];
      if (x) { d = x.h; sc = [x.g, d.name] }
      else {
        if (!utworz) throw Object.assign(new Error("Nie ma takiego katalogu"), { name: "NotFoundError" });
        var g = katalogi[0] === GZS ? GZ : katalogi[0], n = g === GZ ? pelna(k, c) : (k.nr + " " + (k.opis || "")).trim();
        d = await (await h.getDirectoryHandle(g, { create: true })).getDirectoryHandle(n, { create: true }); sc = [g, n];
      }
      i = 2;
    }
    for (; i < katalogi.length; i++) { d = await d.getDirectoryHandle(nazwa(katalogi[i]), { create: !!utworz }); sc.push(d.name) }
    return { d: d, sc: sc };
  }
  /* jedna operacja na katalogach naraz – także między otwartymi kartami */
  var kolejkaP = Promise.resolve();
  function zamek(f) { if (navigator.locks) return navigator.locks.request("folder-pdf", f); var p = kolejkaP.then(f); kolejkaP = p.catch(function () { }); return p }

  async function jest(h, n) { try { await h.getFileHandle(n); return true } catch (e) { if (e && e.name === "NotFoundError") return false; throw e } }
  /* ten sam plik (identyczna zawartość) nie jest zapisywany drugi raz, gdy bezKopii */
  async function taki(d, n, blob) { var f = await (await d.getFileHandle(n)).getFile(); if (f.size !== blob.size) return false; var a = new Uint8Array(await f.arrayBuffer()), b = new Uint8Array(await blob.arrayBuffer()); for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true }
  async function zapisz(h, katalogi, fn, blob, bezKopii) {
    /* folder główny mógł zostać usunięty albo odłączony */
    var i, D = await dojdz(h, katalogi, true), d = D.d, sc = [h.name].concat(D.sc);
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
    var z = await zamek(function () { return zapisz(h, katalogi, fn, blob, true) }), d = await znajdz(h, katalogi), mt = 0;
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
      return zamek(function () { return zapisz(s.h, katalogi, fn, blob, bezKopii) }).then(function (z) { return { tekst: (z.byl ? "Plik jest już zapisany: " : "Zapisano: ") + z.sciezka, plik: z.plik, katalogi: z.katalogi } }, function (e) {
        pobierz(fn, blob); return { plik: fn, katalogi: null, tekst: "Pobrano " + fn + " – nie udało się zapisać w folderze „" + s.h.name + "” (" + (e && e.name === "NotFoundError" ? "folder nie istnieje, wskaż go ponownie" : (e && e.message) || "błąd") + ")" };
      });
    });
  }

  /* ===== Katalogi już utworzone – zapamiętane, żeby pokazać ikonkę bez pytania o zgodę ===== */
  var ZN = "folder-pdf-katalogi";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] }) }
  function grKl(g) { return g === GZS ? GZ : g === GR || g === GRS ? "Zamówienia" : g }
  function kl(katalogi) { return [grKl(katalogi[0])].concat(katalogi.slice(1)).map(function (k) { return typeof k === "string" ? nazwa(k) : k.nr }).join("/") }
  var znaneC = null;
  function znane() { if (!znaneC) { try { var o0 = JSON.parse(localStorage.getItem(ZN) || "{}") || {}; znaneC = {}; for (var q in o0) { var i = q.indexOf("/"); znaneC[i < 0 ? grKl(q) : grKl(q.slice(0, i)) + q.slice(i)] = 1 } } catch (e) { znaneC = {} } } return znaneC }
  function ustawZnane(o) { znaneC = o; try { localStorage.setItem(ZN, JSON.stringify(o)) } catch (e) { } odswiez() }
  function znany(katalogi) { var o = znane(); if (!o[kl(katalogi)]) { o[kl(katalogi)] = 1; ustawZnane(o) } }
  async function spisz(h) {
    var o = {}, c = powiaz();
    async function idz(d, p, g) {
      for await (var w of d.values()) if (w.kind === "directory") {
        var q = p.concat(w.name), gr = p[0];
        if (p.length === 1 && (gr === GZ || gr === GZS)) { var x = zNazwy(w.name, c); if (x.ido) o[GZ + "/" + x.ido] = 1; if (x.p) o[GZ + "/" + x.p] = 1; continue }
        if (p.length === 1 && (gr === GR || gr === GRS)) { o["Zamówienia/" + w.name.split(" ")[0].toUpperCase()] = 1; continue }
        o[p.length ? q.join("/") : grKl(w.name)] = 1; if (g > 1 && /^\d{4}$/.test(w.name) || g === 3) await idz(w, q, g - 1);
      }
    }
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
  function idoKat(ido) { var k = klucz(ido); return k ? [GZ, { nr: nazwa(k), opis: "" }] : null }
  /* katalog oferty bez IDO/ODO; null, gdy numer oferty nie ma daty */
  function ofKat(nr, zakres) { var p = prefOf(nr); return p ? [GZ, { nr: p, opis: skroc(nazwa(zakres), 60) }] : null }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-fk]"); if (!b) return; e.preventDefault(); e.stopPropagation();
    var m = b.closest("[data-fi]"), l = JSON.parse(m.dataset.fi);
    if (m.dataset.fs) pokazPierwszy(l); else pokaz(l[+b.dataset.fk]);
  }, true);

  async function znajdz(h, katalogi) { return (await dojdz(h, katalogi)).d }
  function otworzBlob(f, n) {
    var t = /\.pdf$/i.test(n) ? "application/pdf" : /\.(png|jpe?g|webp|gif)$/i.test(n) ? "image/" + n.split(".").pop().toLowerCase().replace("jpg", "jpeg") : /\.txt$/i.test(n) ? "text/plain;charset=utf-8" : "";
    if (!t) { pobierz(n, f); return }
    var u = URL.createObjectURL(new Blob([f], { type: t })), o = window.open(u, "_blank"); if (!o) pobierz(n, f); setTimeout(function () { URL.revokeObjectURL(u) }, 600000);
  }

  /* ===== Porządkowanie katalogów =====
     plan: [{ z: [grupa, katalog] albo ścieżka katalogu z plikiem, plik, jako, do: [grupa, katalog] }]
     auto – tylko dołączenie ofert, które dostały IDO/ODO; istniejące katalogi zleceń zachowują wtedy nazwy */
  async function planuj(h, auto) {
    var c = powiaz(), G = {}, ops = [], g, d;
    function grupa(id) { return G[id] || (G[id] = { id: id, kat: [], pliki: [] }) }
    for (var n of [GZ, GZS]) { g = await podkat(h, n); if (g) for await (d of g.values()) if (d.kind === "directory") { var w = zNazwy(d.name, c), id = w.ido || w.p; if (id) grupa(id).kat.push({ g: n, n: d.name, w: w }) } }
    g = await podkat(h, GO);
    if (g) await (async function idz(k, sc) {
      for await (var e of k.values()) {
        if (e.kind === "directory") { await idz(e, sc.concat(e.name)); continue }
        var m = /^(.*?)( \(\d+\))?\.pdf$/i.exec(e.name), p = m && prefOf(m[1]); if (!p) continue;
        var of = c.of[p]; grupa(of && of.idos[0] || p).pliki.push({ z: sc, plik: e.name, jako: "Oferta " + m[1] + ".pdf" });
      }
    })(g, [GO]);
    for (var i in G) {
      var x = G[i], ido = !/^\d{8}_\d+$/.test(i), I = c.ido[i], zOf = I && I.of.length, cel = null;
      if (auto && !(ido && /-\d+-\d{4}$/.test(i))) continue;
      x.kat.sort(function (a, b) { return a.n < b.n ? -1 : 1 });
      var wsk = function (f) { return x.kat.filter(f)[0] };
      if (ido) cel = wsk(function (k) { return k.g === GZ && k.w.p && k.w.t === tagIdo(i) }) || (!zOf || auto) && wsk(function (k) { return k.g === GZ && !k.w.p }) || auto && wsk(function (k) { return !k.w.p });
      else cel = wsk(function (k) { return k.g === GZ });
      var opis = (x.kat.filter(function (k) { return k.w.opis })[0] || { w: {} }).w.opis || "", dok = cel ? [cel.g, cel.n] : [GZ, pelna({ nr: i, opis: skroc(nazwa(ido ? I && I.zakres : (c.of[i] || {}).zakres), 60) || opis }, c)];
      x.kat.forEach(function (k) { if (k !== cel && !(k.g === dok[0] && k.n === dok[1]) && (!auto || k.w.p && !k.w.t)) ops.push({ z: [k.g, k.n], do: dok }) });
      x.pliki.forEach(function (p) { ops.push({ z: p.z, plik: p.plik, jako: p.jako, do: dok }) });
    }
    if (!auto && (g = await podkat(h, GRS))) {
      var R = {}, o = {}; try { o = JSON.parse(localStorage.getItem("zestawienie-ofert-v1") || "{}") || {} } catch (e) { }
      ((o.zam && o.zam.rows) || []).forEach(function (r) { if (/^rycza[łl]t/i.test(String(r["Rodzaj rozliczenia"] || "").trim())) R[nazwa(klucz(r.Sygnatura))] = 1 });
      var nowe = {}, gr = await podkat(h, GR); if (gr) for await (d of gr.values()) if (d.kind === "directory") nowe[d.name.split(" ")[0].toUpperCase()] = d.name;
      for await (d of g.values()) if (d.kind === "directory") { var nr = d.name.split(" ")[0].toUpperCase(); if (R[nr]) ops.push({ z: [GRS, d.name], do: [GR, nowe[nr] || d.name] }) }
    }
    return ops;
  }
  async function pusty(d) { for await (var x of d.values()) return false; return true }
  /* przeniesienie jednego pliku: zmiana miejsca bez kopiowania, a gdy przeglądarka tego nie umie – kopia, sprawdzenie i usunięcie źródła */
  async function przeniesPlik(src, zk, cel, jako) {
    var f = await src.getFile(), m = /^(.*?)(\.[^.]+)?$/.exec(jako), n = jako, i;
    for (i = 2; await jest(cel, n); i++) { if (await taki(cel, n, f)) { await zk.removeEntry(src.name); return { n: n, st: f.lastModified, nm: (await (await cel.getFileHandle(n)).getFile()).lastModified } } n = m[1] + " (" + i + ")" + (m[2] || "") }
    var st = f.lastModified, roz = f.size, staraN = src.name;
    if (typeof src.move === "function") {
      try { await src.move(cel, n) } catch (e) { }
      if (await jest(cel, n)) { var q = await (await cel.getFileHandle(n)).getFile(); if (q.size === roz && !(await jest(zk, staraN))) return { n: n, st: st, nm: q.lastModified }; if (await jest(zk, staraN)) await cel.removeEntry(n) }
    }
    var t = null; src = await zk.getFileHandle(staraN);
    try {
      var c = await cel.getFileHandle(n, { create: true }), s; t = n; s = await c.createWritable(); await s.write(await src.getFile()); await s.close();
      if (!(await taki(cel, n, await src.getFile()))) throw new Error("kopia jest niepełna");
      await zk.removeEntry(staraN); t = null; return { n: n, st: st, nm: (await c.getFile()).lastModified };
    } catch (e) { if (t && await jest(zk, staraN)) try { await cel.removeEntry(t) } catch (e2) { } throw e }
  }
  async function wykonaj(h, ops) {
    var w = { ile: 0, pliki: [], bledy: [], mapa: [] };
    async function idz(d, cel, a, b) {
      var L = []; for await (var e of d.values()) L.push(e);
      for (e of L) try {
        if (e.kind === "directory") { var p = await cel.getDirectoryHandle(e.name, { create: true }); await idz(e, p, a + "/" + e.name, b + "/" + e.name); if (await pusty(e)) await d.removeEntry(e.name) }
        else { var r = await przeniesPlik(e, d, cel, e.name); w.ile++; w.pliki.push(r.n); w.mapa.push({ z: a + "/" + e.name, na: b + "/" + r.n, st: r.st, nm: r.nm }) }
      } catch (er) { w.bledy.push(a + "/" + e.name) }
    }
    for (var o of ops) try {
      var zr = h, rodz = [], cel = await (await h.getDirectoryHandle(o.do[0], { create: true })).getDirectoryHandle(o.do[1], { create: true });
      for (var s of o.z) { rodz.push(zr); zr = await zr.getDirectoryHandle(s) }
      if (o.plik) { var r = await przeniesPlik(await zr.getFileHandle(o.plik), zr, cel, o.jako); w.ile++; w.pliki.push(r.n) }
      else await idz(zr, cel, o.z[o.z.length - 1], o.do[1]);
      /* puste katalogi źródłowe znikają */
      for (var i = o.z.length - 1; i >= 0 && await pusty(zr); i--) { await rodz[i].removeEntry(o.z[i]); zr = rodz[i] }
    } catch (er) { w.bledy.push(o.z.concat(o.plik || []).join("/")) }
    return w;
  }
  /* automatycznie: oferta dostała IDO/ODO; pytaj – czy wolno poprosić o zgodę (tylko po kliknięciu lub wpisaniu); po(w) – przed zwolnieniem katalogów */
  function dolacz(pytaj, po) {
    var z = pytaj ? start().then(function (s) { P = null; return s.h }) : uchwyt().then(function (h) { return h && h.queryPermission({ mode: "readwrite" }).then(function (s) { return s === "granted" ? h : null }) });
    return z.then(function (h) { return h ? zamek(async function () { var o = await planuj(h, true); if (!o.length) return { ile: 0, bledy: [] }; var w = await wykonaj(h, o); if (po) po(w); await spisz(h); return w }) : { ile: 0, bledy: [] } }).catch(function () { return { ile: 0, bledy: [] } });
  }
  /* okno z listą zmian do potwierdzenia */
  function uporzadkuj(po) {
    var w = okno("Uporządkuj katalogi", 860); w.b.textContent = "Sprawdzam katalogi…";
    start().then(async function (s) {
      P = null; if (!s.h) { w.b.textContent = s.blad ? "Nie mogę sprawdzić katalogów – " + s.blad + "." : "Najpierw wybierz folder na PDF."; return }
      var O = await zamek(function () { return planuj(s.h, false) }); if (!O.length) { w.b.textContent = "Wszystkie katalogi są już w nowym układzie."; return }
      w.b.innerHTML = '<p style="margin:0 0 10px">Do przeniesienia: <b>' + O.length + '</b>. Pliki zostaną te same, zmieni się tylko ich miejsce. Zamknij wcześniej otwarte dokumenty z tych katalogów.</p><div style="max-height:55vh;overflow:auto;border:1px solid var(--bd);border-radius:6px">' + O.map(function (o) { return '<div style="padding:7px 10px;border-bottom:1px solid var(--bd);font-size:13px;overflow-wrap:anywhere"><span style="color:var(--mu)">' + esc(o.z.concat(o.plik || []).join(" › ")) + "</span><br>→ " + esc(o.do.concat(o.plik ? o.jako : []).join(" › ")) + "</div>" }).join("") + '</div><div style="margin-top:12px;display:flex;gap:8px"><button type="button" data-tak style="' + PR + ';background:var(--ac);color:#fff;border-color:var(--ac)">Przenieś</button><button type="button" data-nie style="' + PR + '">Anuluj</button></div>';
      w.b.querySelector("[data-nie]").onclick = w.zamknij;
      w.b.querySelector("[data-tak]").onclick = function () {
        var praca = true; w.przed = function () { return !praca }; w.b.textContent = "Przenoszę pliki – nie zamykaj strony…";
        zamek(async function () { var r = await wykonaj(s.h, O); if (po) po(r); await spisz(s.h); return r }).then(function (r) {
          w.b.innerHTML = "<p style=\"margin:0\">Przeniesiono plików: <b>" + r.ile + "</b>.</p>" + (r.bledy.length ? '<p style="color:var(--no)">Nie udało się przenieść (zostały w starym miejscu):</p><ul>' + r.bledy.map(function (b) { return "<li>" + esc(b) + "</li>" }).join("") + "</ul><p>Zamknij te pliki, jeśli są otwarte, i uruchom porządkowanie jeszcze raz.</p>" : "");
        }).catch(function (e) { w.b.textContent = "Przerwano: " + ((e && e.message) || "błąd") + ". Uruchom porządkowanie jeszcze raz – dokończy resztę." }).then(function () { praca = false });
      };
    }).catch(function (e) { w.b.textContent = "Nie udało się sprawdzić katalogów: " + ((e && e.message) || "błąd") });
  }
  /* pliki z katalogów zleceń o nazwie pasującej do wzorca (tylko odczyt, do 2 podkatalogów w głąb);
     pytaj – czy wolno poprosić o zgodę (tylko po kliknięciu); null, gdy nie wybrano folderu */
  async function plikiZlecen(wzor, pytaj) {
    var h = await uchwyt(); if (!h) return null;
    var z = await h.queryPermission({ mode: "read" }); if (z !== "granted" && pytaj) z = await h.requestPermission({ mode: "readwrite" });
    var w = { folder: h.name, zgoda: z, pliki: [] }, c = powiaz(); if (z !== "granted") return w;
    async function idz(d, kat, sc, ile) {
      for await (var e of d.values()) {
        if (e.kind === "file") { if (wzor.test(e.name.normalize("NFC"))) try { w.pliki.push({ kat: kat, sc: sc + "/" + e.name, f: await e.getFile() }) } catch (x) { } }
        else if (ile) await idz(e, kat, sc + "/" + e.name, ile - 1);
      }
    }
    await zamek(async function () { for (var n of [GZ, GZS]) { var g = await podkat(h, n); if (g) for await (var k of g.values()) if (k.kind === "directory") await idz(k, zNazwy(k.name, c).ido, k.name, 2) } });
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
      var baza, D; try { D = await dojdz(s.h, katalogi); baza = D.d } catch (e) {
        if (e && e.name === "NotFoundError") { var o = znane(); delete o[kl(katalogi)]; ustawZnane(o); w.b.textContent = "Tego katalogu już nie ma w folderze „" + s.h.name + "” – został usunięty, przeniesiony albo ma inną nazwę." } else w.b.textContent = "Nie udało się otworzyć katalogu: " + ((e && e.message) || "błąd"); return
      }
      var sc = [s.h.name].concat(D.sc.slice(0, -1)), st = [baza];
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
  window.FolderPDF = { start: start, wydaj: wydaj, zlecenie: zlecenie, miesiac: miesiac, wydajOpis: wydajOpis, ikona: ikona, ikonaSt: ikonaSt, dolacz: dolacz, uporzadkuj: uporzadkuj, ofKat: ofKat, plikiZlecen: plikiZlecen, folder: folder, saKatalogi: saKatalogi, idoKat: idoKat, nazwa: nazwa, pokaz: pokaz, otworzPlik: otworzPlik, spisPlikow: spisPlikow, okno: okno, podglad: podglad, stalyPdf: stalyPdf, podpis: podpis, oknoPodpisu: oknoPodpisu, zapiszW: zapiszW, wybrany: function () { return uchwyt().then(function (h) { return h ? h.name : "" }) }, dziala: dziala };
  /* odświeżenie listy katalogów, jeżeli przeglądarka już ma zgodę na folder */
  uchwyt().then(function (h) { if (h) return h.queryPermission({ mode: "readwrite" }).then(function (s) { if (s === "granted") return spisz(h) }) }).catch(function () { });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", rysuj); else rysuj();
})();
