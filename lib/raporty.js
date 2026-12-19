/* Automatyczne wczytywanie raportów (.xlsx / .xls) z wybranego katalogu – Chrome / Edge na komputerze.
   Katalog jest tylko czytany. Sprawdzany przy otwarciu aplikacji, po powrocie do okna i co minutę, gdy okno jest widoczne.
   Raporty.montuj({ el, typy: [{ k, h, scal }], xlsx(), rozpoznaj(wiersze) -> k, prog(k) -> ms, stan(k), wolne(), wczytaj(k, plik), ask })
   dod (opcjonalnie): { sprawdz(klik) -> { zgoda, folder, czeka, kom: [[klucz, tekst, okno, źle]] } albo null } – drugie źródło z własną zgodą.
   scal: true – wczytywane są wszystkie nowsze pliki od najstarszego (dane się dopisują); false – tylko najnowszy. */
(function () {
  var BAZA = "folder-pdf", SKLAD = "uchwyty", KL = "raporty";
  var dziala = typeof window.showDirectoryPicker === "function" && !!window.indexedDB;
  function db(tryb, f) {
    return new Promise(function (ok, no) {
      var r = indexedDB.open(BAZA, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(SKLAD) };
      r.onerror = function () { no(r.error) };
      r.onsuccess = function () { var t = r.result.transaction(SKLAD, tryb), q = f(t.objectStore(SKLAD)); t.oncomplete = function () { r.result.close(); ok(q.result) }; t.onerror = t.onabort = function () { r.result.close(); no(t.error) } };
    });
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] }) }
  function dd(n) { return ("0" + n).slice(-2) }
  function kiedy(ms) { var d = new Date(ms); return dd(d.getDate()) + "." + dd(d.getMonth() + 1) + "." + d.getFullYear() + " " + dd(d.getHours()) + ":" + dd(d.getMinutes()) }
  function godz(ms) { var d = new Date(ms); return dd(d.getHours()) + ":" + dd(d.getMinutes()) }
  function klucz(f) { return f.name + "|" + f.lastModified + "|" + f.size }

  function montuj(U) {
    var el = U.el, H = null, zgoda = "", pracuje = false, ost = 0, spr = 0, czeka = false, blad = "", typ = {}, proby = {}, wstrz = {}, kom = [], tCzeka = null, D = null, dPracuje = false, dOst = 0, dCzeka = false;
    if (!dziala) { el.hidden = true; return }
    var st = "height:auto;line-height:1.4;background:transparent;color:var(--ac);border:1px solid var(--bd);border-radius:6px;padding:3px 10px;font-size:13px;cursor:pointer";

    function rysuj() {
      var h = "";
      if (!H) h = '<button type="button" data-r="wybierz" style="' + st + '" title="' + esc(U.typy.map(function (t) { return t.h }).join(", ")) + '">Wczytuj raporty automatycznie z katalogu…</button>';
      else {
        h = '<span>Katalog raportów: <b>' + esc(H.name) + "</b></span>";
        if (zgoda !== "granted") h += '<button type="button" data-r="sprawdz" style="' + st + ';background:var(--ac);color:#fff;border-color:var(--ac)">Wznów wczytywanie raportów</button><span>przeglądarka prosi o ponowną zgodę na odczyt</span>';
        else h += '<button type="button" data-r="sprawdz" style="' + st + '">Sprawdź teraz</button>' + (spr ? "<span>sprawdzono " + godz(spr) + "</span>" : "");
        h += '<button type="button" data-r="stan" style="' + st + '">Stan</button><button type="button" data-r="wybierz" style="' + st + ';color:var(--mu)">Zmień katalog</button><button type="button" data-r="wylacz" style="' + st + ';color:var(--mu)">Wyłącz</button>';
      }
      if (D && D.zgoda !== "granted") h += '<button type="button" data-r="dod" style="' + st + ';background:var(--ac);color:#fff;border-color:var(--ac)">Wznów wczytywanie raportów zgłoszeń</button><span>z katalogów zleceń w folderze „' + esc(D.folder) + "”</span>";
      var m = "";
      if (blad) m += '<div style="color:var(--no)">' + esc(blad) + "</div>";
      if (czeka || dCzeka) m += "<div>Jest nowy raport – wczyta się, gdy skończysz edycję albo zamkniesz otwarte okno.</div>";
      kom.forEach(function (k, i) { m += '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;color:' + (k.zle ? "var(--no)" : "var(--tx)") + '"><span style="overflow-wrap:anywhere">' + esc(k.t) + "</span>" + (k.w ? '<button type="button" data-rs="' + i + '" style="' + st + '">Szczegóły</button>' : "") + '<button type="button" data-rx="' + i + '" aria-label="Ukryj komunikat" style="' + st + ';color:var(--mu);padding:3px 7px">✕</button></div>' });
      el.innerHTML = '<div style="display:flex;gap:6px 8px;align-items:center;flex-wrap:wrap">' + h + '</div><div role="status" style="display:flex;flex-direction:column;gap:4px' + (m ? ";margin-top:6px" : "") + '">' + m + "</div>";
    }
    function powiedz(k, t, w, zle) { kom = kom.filter(function (x) { return x.k !== k }); kom.push({ k: k, t: t, w: w, zle: zle }) }

    async function pliki() {
      var L = []; for await (var w of H.values()) if (w.kind === "file" && /\.(xlsx|xlsm|xls)$/i.test(w.name) && !/^(~\$|\.)/.test(w.name)) try { L.push(await w.getFile()) } catch (e) { }
      return L.sort(function (a, b) { return b.lastModified - a.lastModified });
    }
    /* rodzaj raportu po nagłówkach, nie po nazwie pliku; plik w trakcie zapisu nie daje się odczytać – ponowna próba przy kolejnym sprawdzeniu */
    async function rodzaj(f) {
      var k = klucz(f); if (k in typ) return typ[k]; if (proby[k] >= 3) return "";
      try {
        var X = await U.xlsx(), wb = X.read(await f.arrayBuffer(), { type: "array", sheetRows: 12 });
        typ[k] = U.rozpoznaj(X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: null, raw: true })) || ""; delete proby[k]; return typ[k];
      } catch (e) {
        proby[k] = (proby[k] || 0) + 1; if (proby[k] === 3) powiedz("plik:" + f.name, "Nie udało się odczytać pliku „" + f.name + "”. Dotychczasowe dane zostały bez zmian.", null, true); return "";
      }
    }
    async function sprawdz(klik) {
      if (!H || pracuje || (!klik && Date.now() - ost < 3000)) return; pracuje = true; ost = Date.now();
      try {
        zgoda = await H.queryPermission({ mode: "read" }); if (zgoda !== "granted" && klik) zgoda = await H.requestPermission({ mode: "read" });
        if (zgoda !== "granted") return;
        blad = ""; czeka = false; if (klik) { proby = {}; wstrz = {} }
        var min = Math.min.apply(null, U.typy.map(function (t) { return U.prog(t.k) })), L = (await pliki()).filter(function (f) { return f.lastModified > min }).slice(0, 40), wg = {};
        for (var f of L) { var r = await rodzaj(f); if (r && f.lastModified > U.prog(r)) (wg[r] = wg[r] || []).push(f) }
        petla: for (var t of U.typy) {
          var P = wg[t.k] || []; P = t.scal ? P.slice().reverse() : P.slice(0, 1);
          for (var p of P) {
            if (wstrz[klucz(p)]) continue;
            if (!U.wolne()) { czeka = true; break petla }
            var w; try { w = await U.wczytaj(t.k, p) } catch (e) { console.error(e); w = { blad: "nieoczekiwany błąd" } }
            if (w.czeka) { czeka = true; break petla }
            if (w.blad || w.wstrzymany) wstrz[klucz(p)] = 1;
            if (w.blad) powiedz(t.k, t.h + " – nie wczytano pliku „" + p.name + "”: " + w.blad, null, true);
            else powiedz(t.k, (w.wstrzymany ? "Nie wczytano: " : "Wczytano: ") + t.h + " – " + p.name + " (z " + kiedy(p.lastModified) + ")" + (w.tekst ? ". " + w.tekst : ""), w.okno, w.wstrzymany);
          }
        }
        spr = Date.now();
      } catch (e) { console.error(e); blad = e && e.name === "NotFoundError" ? "Nie ma już katalogu „" + H.name + "” – wskaż go ponownie." : "Nie udało się sprawdzić katalogu: " + ((e && e.message) || "błąd") }
      finally { pracuje = false; rysuj(); ponow() }
    }
    function ponow() { clearTimeout(tCzeka); if (czeka || dCzeka) tCzeka = setTimeout(auto, 5000) }
    async function sprawdzD(klik) {
      if (!U.dod || dPracuje || (!klik && Date.now() - dOst < 3000)) return; dPracuje = true; dOst = Date.now();
      try { D = await U.dod.sprawdz(klik); dCzeka = !!(D && D.czeka); if (D) (D.kom || []).forEach(function (k) { powiedz(k[0], k[1], k[2], k[3]) }) }
      catch (e) { console.error(e); powiedz("dod", "Nie udało się sprawdzić katalogów zleceń: " + ((e && e.message) || "błąd"), null, true) }
      finally { dPracuje = false; rysuj(); ponow() }
    }
    function auto() { if (document.visibilityState === "visible") { sprawdz(false); sprawdzD(false) } }
    function stan() {
      U.ask("Wczytane raporty", "<p>Katalog: <b>" + esc(H.name) + "</b></p>" + U.typy.map(function (t) { var s = U.stan(t.k); return "<p><b>" + esc(t.h) + "</b><br>" + (s && s.n ? esc(s.n) + " – plik z " + kiedy(s.m) + ", wczytany " + kiedy(s.k) : s && s.t ? "ostatni import: " + esc(s.t) : "jeszcze nie wczytano") + "</p>" }).join("") + '<p class="note">Rodzaj raportu jest rozpoznawany po nagłówkach kolumn, a „nowszy” oznacza późniejszą datę modyfikacji pliku. Katalog jest tylko czytany. Aplikacja musi być otwarta.</p>', [["OK"]]);
    }
    el.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return; var d = b.dataset;
      if (d.rs !== undefined) { var w = kom[+d.rs].w; U.ask(w.t, w.h, w.b); return }
      if (d.rx !== undefined) { kom.splice(+d.rx, 1); rysuj(); return }
      if (d.r === "sprawdz") sprawdz(true).then(function () { return sprawdzD(D && D.zgoda === "granted") });
      if (d.r === "dod") sprawdzD(true);
      if (d.r === "stan") stan();
      if (d.r === "wylacz") db("readwrite", function (s) { return s.delete(KL) }).then(function () { H = null; czeka = false; blad = ""; kom = []; rysuj() });
      if (d.r === "wybierz") window.showDirectoryPicker({ id: "raporty", mode: "read", startIn: "documents" }).then(function (n) { return db("readwrite", function (s) { return s.put(n, KL) }).then(function () { H = n; typ = {}; spr = 0; kom = []; return sprawdz(true) }) }).catch(function (x) { if (x && x.name === "AbortError") return; blad = "Nie udało się wybrać katalogu: " + ((x && x.message) || "błąd"); rysuj() });
    });
    document.addEventListener("visibilitychange", auto); window.addEventListener("focus", auto); setInterval(auto, 60000);
    rysuj();
    db("readonly", function (s) { return s.get(KL) }).then(function (h) { if (h) { H = h; rysuj(); return sprawdz(false) } }).catch(function () { });
    if (U.dod) setTimeout(function () { sprawdzD(false) }, 0);
    /* dane wczytane na nowo z pamięci – szczegóły poprzednich importów wskazują na nieaktualne wiersze */
    return { usun: function (k) { kom = kom.filter(function (x) { return x.k !== k }); if (!pracuje) rysuj() }, zapomnij: function () { kom.forEach(function (k) { k.w = null }) } };
  }
  window.Raporty = { montuj: montuj };
})();
