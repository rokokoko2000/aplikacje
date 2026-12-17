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
  async function zapisz(h, katalogi, fn, blob) {
    /* folder główny mógł zostać usunięty albo odłączony */
    var sc = [h.name], d = h, i;
    for (i = 0; i < katalogi.length; i++) { d = await katalog(d, katalogi[i]); sc.push(d.name) }
    var m = /^(.*?)(\.[^.]+)?$/.exec(nazwa(fn)), n = m[0];
    for (i = 2; await jest(d, n); i++) n = m[1] + " (" + i + ")" + (m[2] || "");
    var f = await d.getFileHandle(n, { create: true }), w = await f.createWritable();
    await w.write(blob); await w.close();
    sc.push(n); return sc.join(" › ");
  }
  function pobierz(fn, blob) {
    var u = URL.createObjectURL(blob), a = document.createElement("a"); a.href = u; a.download = fn; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u) }, 60000);
  }
  /* zapis w folderze, a gdy się nie da – zwykłe pobranie; zwraca tekst komunikatu */
  function wydaj(katalogi, fn, blob) {
    return (P || start()).then(function (s) {
      P = null;
      if (!s.h) { pobierz(fn, blob); return "Pobrano " + fn + (s.blad ? " (" + s.blad + ")" : "") }
      return zapisz(s.h, katalogi, fn, blob).then(function (sc) { return "Zapisano: " + sc }, function (e) {
        pobierz(fn, blob); return "Pobrano " + fn + " – nie udało się zapisać w folderze „" + s.h.name + "” (" + (e && e.name === "NotFoundError" ? "folder nie istnieje, wskaż go ponownie" : (e && e.message) || "błąd") + ")";
      });
    });
  }

  /* przycisk wyboru folderu w miejscu <span data-folder-pdf> */
  function rysuj() {
    var el = document.querySelector("[data-folder-pdf]"); if (!el || !dziala) return;
    uchwyt().then(function (h) {
      el.innerHTML = ""; el.style.cssText = "float:right;display:inline-flex;gap:6px;align-items:center";
      var st = "background:transparent;color:var(--ac);border:1px solid var(--bd);border-radius:6px;height:25px;padding:0 10px;font-size:13px;line-height:23px;cursor:pointer;white-space:nowrap";
      var b = document.createElement("button"); b.type = "button"; b.style.cssText = st;
      b.textContent = h ? "Folder PDF: " + h.name : "Wybierz folder na PDF";
      b.title = h ? "Pliki PDF zapisują się w katalogach tego folderu. Kliknij, aby wybrać inny." : "Wskaż folder, w którym aplikacja będzie tworzyć katalogi i zapisywać pliki PDF";
      b.onclick = function () {
        window.showDirectoryPicker({ id: "folder-pdf", mode: "readwrite", startIn: "documents" }).then(function (n) { return db("readwrite", function (s) { return s.put(n, KL) }) }).then(rysuj, function (e) { if (!e || e.name !== "AbortError") alert("Nie udało się wybrać folderu: " + ((e && e.message) || "błąd")) });
      };
      el.appendChild(b);
      if (h) {
        var x = document.createElement("button"); x.type = "button"; x.style.cssText = st + ";color:var(--mu);padding:0 8px"; x.textContent = "✕";
        x.title = "Wyłącz zapis w folderze – PDF będą się pobierać jak zwykle"; x.setAttribute("aria-label", x.title);
        x.onclick = function () { db("readwrite", function (s) { return s.delete(KL) }).then(rysuj, rysuj) };
        el.appendChild(x);
      }
    });
  }
  var cs = document.createElement("style"); cs.textContent = "@media print{[data-folder-pdf]{display:none!important}}"; document.head.appendChild(cs);
  window.FolderPDF = { start: start, wydaj: wydaj, zlecenie: zlecenie, miesiac: miesiac };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", rysuj); else rysuj();
})();
