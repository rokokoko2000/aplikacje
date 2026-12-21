/* Automatyczne wczytywanie raportów (.xlsx / .xls) z wybranego katalogu – Chrome / Edge na komputerze.
   Katalog jest tylko czytany. Sprawdzany przy otwarciu aplikacji, po powrocie do okna i co minutę, gdy okno jest widoczne.
   Raporty.montuj({ el, typy: [{ k, h, scal }], xlsx(), rozpoznaj(wiersze) -> k, prog(k) -> ms, stan(k), wolne(), wczytaj(k, plik), ask })
   dod (opcjonalnie): { sprawdz(klik) -> { zgoda, folder, czeka, kom: [[klucz, tekst, okno, źle]] } albo null } – drugie źródło z własną zgodą.
   scal: true – wczytywane są wszystkie nowsze pliki od najstarszego (dane się dopisują); false – tylko najnowszy.
   pdf (opcjonalnie): { wzor, h, opis, wczytaj(pliki, klik) -> { kom, usun: [klucze], czeka } } – pliki PDF z tego samego katalogu (np. raporty zgłoszeń). */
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
    var el = U.el, H = null, zgoda = "", pracuje = false, ost = 0, spr = 0, czeka = false, blad = "", typ = {}, proby = {}, wstrz = {}, kom = [], tCzeka = null, D = null, dPracuje = false, dOst = 0, dCzeka = false, dSpr = 0, ostH = null;
    if (!dziala) { el.hidden = true; return }
    var st = "height:auto;line-height:1.4;background:transparent;color:var(--ac);border:1px solid var(--bd);border-radius:6px;padding:3px 10px;font-size:13px;cursor:pointer";

    /* zwinięty: jedna linijka; rozwinięty: stan każdego raportu i ustawienia */
    var otw = false;
    function P(d, t, x) { return '<button type="button" ' + d + ' style="' + st + (x || "") + '">' + t + "</button>" }
    var GL = ";background:var(--ac);color:#fff;border-color:var(--ac)", MU = ";color:var(--mu)";
    function rysuj() {
      var ZL = kom.filter(function (k) { return k.zle }), NW = kom.filter(function (k) { return !k.zle }), zH = H && zgoda && zgoda !== "granted", zD = D && D.zgoda !== "granted", n = ZL.length + (blad ? 1 : 0), L = [], ik, t;
      var szcz = function (k) { return k.w ? " " + P('data-rs="' + esc(k.k) + '"', "Szczegóły") : "" }, w = H || D, czas = H ? spr : dSpr;
      if (w) {
        var uw = n || zH || zD; ik = uw ? '<b aria-hidden="true" style="color:var(--st-o)">!</b>' : '<b aria-hidden="true" style="color:var(--st-g)">✓</b>';
        if (n) t = "<b>Raporty: " + n + (n === 1 ? " sprawa" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? " sprawy" : " spraw") + " do sprawdzenia</b>" + (czas ? ", " + godz(czas) : "") + (otw ? "" : " – " + esc(blad || ZL[0].t));
        else if (zH || zD) t = "<b>Raporty wstrzymane</b> – przeglądarka prosi o ponowną zgodę";
        else if (!czas) { ik = ""; t = "Sprawdzam raporty…" }
        else t = "<b>Raporty aktualne</b>, " + godz(czas);
        L.push(ik + '<span style="overflow-wrap:anywhere;color:var(--tx)">' + t + "</span>");
        if (n === 1 && !blad && !otw) L.push(szcz(ZL[0]));
        if (zH) L.push(P('data-r="sprawdz"', "Wznów wczytywanie raportów", GL)); if (zD) L.push(P('data-r="dod"', "Wznów wczytywanie raportów zgłoszeń", GL));
        if (czeka || dCzeka) L.push("<span>nowy raport wczyta się, gdy skończysz edycję albo zamkniesz otwarte okno</span>"); else if (NW.length && !otw) L.push("<span>wczytano nowe: " + NW.length + "</span>");
        L.push(P('data-r="rozwin" aria-expanded="' + otw + '"', otw ? "Zwiń ▴" : "Rozwiń ▾"));
      }
      if (!H) L.push(P('data-r="wybierz" title="' + esc(U.typy.map(function (t) { return t.h }).join(", ")) + '"', "Wczytuj raporty automatycznie z katalogu…"));
      var h = '<div style="display:flex;gap:6px 8px;align-items:center;flex-wrap:wrap">' + L.join("") + "</div>";
      if (w && otw) {
        if (blad) h += '<div style="color:var(--no);margin-top:8px">' + esc(blad) + "</div>";
        h += ZL.map(function (k) { return '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;color:var(--no);margin-top:8px"><span style="overflow-wrap:anywhere">' + esc(k.t) + "</span>" + szcz(k) + P('data-rx="' + esc(k.k) + '" aria-label="Ukryj komunikat"', "✕", MU + ";padding:3px 7px") + "</div>" }).join("");
        var tr = function (a, b, c) { return '<tr><td style="padding:5px 16px 5px 0;color:var(--tx)">' + a + '</td><td style="padding:5px 16px 5px 0;overflow-wrap:anywhere">' + b + '</td><td style="padding:5px 0;color:var(--tx)">' + c + "</td></tr>" }, nowy = function (k) { return NW.filter(function (x) { return x.k === k })[0] };
        h += '<div style="overflow-x:auto"><table style="border-collapse:collapse;font-size:13px;margin:6px 0">' + (H ? U.typy.map(function (t) {
          var s = U.stan(t.k), k = nowy(t.k); return tr(esc(t.h), s && s.n ? esc(s.n) + ", plik z " + kiedy(s.m) : s && s.t ? "ostatni import: " + esc(s.t) : "jeszcze nie wczytano", k ? esc(k.kr || "wczytano") + szcz(k) : "");
        }).join("") + (U.pdf ? tr(esc(U.pdf.h), esc(U.pdf.opis || ""), ["zglp", "zglp-bez", "zglp-kop"].map(nowy).filter(Boolean).map(function (k) { return esc(k.t.replace(/ \(.*$/, "")) + szcz(k) }).join("<br>")) : "") : "") + (D ? tr("Raporty zgłoszeń z Singu (PDF)", "z katalogów zleceń w folderze „" + esc(D.folder) + "”", D.zgoda !== "granted" ? "brak zgody" : nowy("zgl") ? esc(nowy("zgl").t.replace(/^.*? – /, "")) + szcz(nowy("zgl")) : "bez zmian") : "") + "</table></div>";
        if (H) h += '<div style="display:flex;gap:6px 8px;align-items:center;flex-wrap:wrap"><span>Katalog: <b>' + esc(H.name) + "</b></span>" + (zH ? "" : P('data-r="sprawdz"', "Sprawdź teraz")) + P('data-r="wybierz"', "Zmień katalog", MU) + P('data-r="wylacz"', "Wyłącz", MU) + '</div><p class="note" style="margin:8px 0 0">Aplikacja rozpoznaje raport po nagłówkach kolumn, a nowszy po dacie modyfikacji pliku. Musi być otwarta. Przeglądarka nie pozwala wskazać samego folderu Pobrane – wskaż jego podfolder (np. Pobrane\\Raporty) i ustaw w Chrome, żeby pliki zapisywały się właśnie tam.</p>';
      }
      if (h === ostH) return; ostH = h;
      var a = document.activeElement, f = a && el.contains(a) ? ["r", "rs", "rx"].filter(function (x) { return a.dataset[x] !== undefined }).map(function (x) { return [x, a.dataset[x]] })[0] : null;
      el.innerHTML = h; el.style.cssText = "font-size:13px;color:var(--mu);margin:0 0 12px" + (w ? ";background:var(--card);border:1px solid var(--bd);border-radius:10px;padding:8px 12px" : "");
      if (f) { var b = [].filter.call(el.querySelectorAll("button"), function (x) { return x.dataset[f[0]] === f[1] })[0]; if (b) b.focus() }
    }
    function powiedz(k, t, w, zle, kr) { kom = kom.filter(function (x) { return x.k !== k }); kom.push({ k: k, t: t, w: w, zle: zle, kr: kr }) }

    async function pliki() {
      var L = []; for await (var w of H.values()) if (w.kind === "file" && /\.(xlsx|xlsm|xls)$/i.test(w.name) && !/^(~\$|\.)/.test(w.name)) try { L.push(await w.getFile()) } catch (e) { }
      return L.sort(function (a, b) { return b.lastModified - a.lastModified });
    }
    async function pdfy() {
      var L = []; for await (var w of H.values()) if (w.kind === "file" && U.pdf.wzor.test(w.name.normalize("NFC"))) try { L.push(await w.getFile()) } catch (e) { }
      return L.sort(function (a, b) { return b.lastModified - a.lastModified }).slice(0, 60);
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
            else powiedz(t.k, (w.wstrzymany ? "Nie wczytano: " : "Wczytano: ") + t.h + " – " + p.name + " (z " + kiedy(p.lastModified) + ")" + (w.tekst ? ". " + w.tekst : ""), w.okno, w.wstrzymany, w.tekst);
          }
        }
        if (U.pdf && !czeka) {
          var q = await U.pdf.wczytaj(await pdfy(), klik);
          if (q) { if (q.czeka) czeka = true; (q.usun || []).forEach(function (k) { kom = kom.filter(function (x) { return x.k !== k }) }); (q.kom || []).forEach(function (k) { powiedz(k[0], k[1], k[2], k[3]) }) }
        }
        spr = Date.now();
      } catch (e) { console.error(e); blad = e && e.name === "NotFoundError" ? "Nie ma już katalogu „" + H.name + "” – wskaż go ponownie." : "Nie udało się sprawdzić katalogu: " + ((e && e.message) || "błąd") }
      finally { pracuje = false; rysuj(); ponow() }
    }
    function ponow() { clearTimeout(tCzeka); if (czeka || dCzeka) tCzeka = setTimeout(auto, 5000) }
    async function sprawdzD(klik) {
      if (!U.dod || dPracuje || (!klik && Date.now() - dOst < 3000)) return; dPracuje = true; dOst = Date.now();
      try { D = await U.dod.sprawdz(klik); dCzeka = !!(D && D.czeka); if (D && D.zgoda === "granted") dSpr = Date.now(); if (D) (D.kom || []).forEach(function (k) { powiedz(k[0], k[1], k[2], k[3]) }) }
      catch (e) { console.error(e); powiedz("dod", "Nie udało się sprawdzić katalogów zleceń: " + ((e && e.message) || "błąd"), null, true) }
      finally { dPracuje = false; rysuj(); ponow() }
    }
    function auto() { if (document.visibilityState === "visible") { sprawdz(false); sprawdzD(false) } }
    el.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return; var d = b.dataset;
      if (d.rs !== undefined) { var w = kom.filter(function (k) { return k.k === d.rs })[0].w; U.ask(w.t, w.h, w.b); return }
      if (d.rx !== undefined) { kom = kom.filter(function (k) { return k.k !== d.rx }); rysuj(); return }
      if (d.r === "rozwin") { otw = !otw; rysuj() }
      if (d.r === "sprawdz") sprawdz(true).then(function () { return sprawdzD(D && D.zgoda === "granted") });
      if (d.r === "dod") sprawdzD(true);
      if (d.r === "wylacz") db("readwrite", function (s) { return s.delete(KL) }).then(function () { H = null; czeka = false; blad = ""; kom = []; rysuj() });
      if (d.r === "wybierz") window.showDirectoryPicker({ id: "raporty", mode: "read", startIn: "downloads" }).then(function (n) { return db("readwrite", function (s) { return s.put(n, KL) }).then(function () { H = n; typ = {}; spr = 0; kom = []; return sprawdz(true) }) }).catch(function (x) { if (x && x.name === "AbortError") return; blad = "Nie udało się wybrać katalogu: " + ((x && x.message) || "błąd"); rysuj() });
    });
    document.addEventListener("visibilitychange", auto); window.addEventListener("focus", auto); setInterval(auto, 60000);
    rysuj();
    db("readonly", function (s) { return s.get(KL) }).then(function (h) { if (h) { H = h; rysuj(); return sprawdz(false) } }).catch(function () { });
    if (U.dod) setTimeout(function () { sprawdzD(false) }, 0);
    /* dane wczytane na nowo z pamięci – szczegóły poprzednich importów wskazują na nieaktualne wiersze */
    return { usun: function (k) { kom = kom.filter(function (x) { return x.k !== k }); if (!pracuje) rysuj() }, zapomnij: function () { kom.forEach(function (k) { k.w = null }); if (!pracuje) rysuj() } };
  }
  window.Raporty = { montuj: montuj };
})();
