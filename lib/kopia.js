/* Kopia zapasowa – archiwizacja danych wszystkich aplikacji do jednego pliku JSON i wgranie całej bazy z takiego pliku.
   Kopia.montuj(el) – wstawia przyciski. Sam skrypt, dołączony do każdej aplikacji, przeładowuje jej otwarte okna po wgraniu kopii,
   żeby stare dane z pamięci okna nie nadpisały wgranych. Nowa aplikacja: dopisz początek nazw jej kluczy do KLUCZE. */
(function () {
  var FORMAT = "moje-aplikacje-kopia", WERSJA = 1, ZNAK = "aplikacje-kopia-wgrana", OST = "aplikacje-kopia-data";
  /* tylko klucze tych aplikacji – pod tym samym adresem działają też inne strony (np. Turnieje), których kopia nie rusza */
  var KLUCZE = ["zestawienie-ofert", "oferty-", "protokol_fin", "awizacje-", "adresaci-", "pomiary_", "podpis-szer", "protokoly-"];
  var KA = "var(--ac,#1f5fbf)", BT = "font:inherit;font-size:14px;padding:8px 14px;border-radius:8px;cursor:pointer;height:auto;line-height:1.3;margin:0;width:auto;border:1px solid " + KA + ";", GL = BT + "background:" + KA + ";color:#fff", PB = BT + "background:transparent;color:" + KA, CZ = BT + "background:#b3261e;border-color:#b3261e;color:#fff";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] }) }
  function nasz(k) { return KLUCZE.some(function (p) { return k.indexOf(p) === 0 }) }
  function dd(n) { return ("0" + n).slice(-2) }
  function kiedy(iso) { var d = new Date(iso); return isNaN(d) ? "" : dd(d.getDate()) + "." + dd(d.getMonth() + 1) + "." + d.getFullYear() + " " + dd(d.getHours()) + ":" + dd(d.getMinutes()) }

  /* po wgraniu kopii w innym oknie to okno wczytuje się od nowa */
  function znak() { try { return localStorage.getItem(ZNAK) || "" } catch (e) { return "" } }
  var z0 = znak(), wTrakcie = false;
  function sprawdz() { if (!wTrakcie && znak() !== z0) { z0 = znak(); window.kopiaWgrana = true; location.reload() } }
  window.addEventListener("storage", function (e) { if (e.key === ZNAK) sprawdz() });
  window.addEventListener("pageshow", sprawdz); window.addEventListener("focus", sprawdz);

  /* --- bazy IndexedDB: spis pomiarów oświetlenia i obraz podpisu (wybrany folder na PDF zależy od komputera, więc nie wchodzi do kopii) --- */
  function otworz(baza, sklad, opc) { return new Promise(function (ok, no) { var r = indexedDB.open(baza, 1); r.onupgradeneeded = function () { r.result.createObjectStore(sklad, opc) }; r.onsuccess = function () { ok(r.result) }; r.onerror = function () { no(r.error) }; r.onblocked = function () { no(new Error("baza jest zajęta przez inne okno")) } }) }
  function dzialaj(baza, sklad, opc, tryb, f) { return otworz(baza, sklad, opc).then(function (d) { return new Promise(function (ok, no) { var t = d.transaction(sklad, tryb), q = f(t.objectStore(sklad)); t.oncomplete = function () { d.close(); ok(q && q.result) }; t.onerror = t.onabort = function () { d.close(); no(t.error || new Error("błąd zapisu bazy")) } }) }) }
  function spis(tryb, f) { return dzialaj("protokoly_oswietlenie", "spis", { keyPath: "id" }, tryb, f) }
  function podpis(tryb, f) { return dzialaj("folder-pdf", "uchwyty", undefined, tryb, f) }

  /* Inwentaryzacja: tylko postęp (oznaczenia, liczenie, dodane); lista urządzeń zostaje w osobnym pliku danych */
  function inw(tryb, f) { return dzialaj("weryfikacja-urzadzen-inwentaryzacja", "kv", undefined, tryb, f) }

  async function zbierz() {
    var l = {}; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (nasz(k)) l[k] = localStorage.getItem(k) }
    return { format: FORMAT, wersja: WERSJA, data: new Date().toISOString(), dane: l, spisPomiarow: await spis("readonly", function (s) { return s.getAll() }) || [], podpis: await podpis("readonly", function (s) { return s.get("podpis") }) || null, inwentaryzacja: await inw("readonly", function (s) { return s.get("state") }) || null };
  }
  async function zapiszBazy(o) {
    await spis("readwrite", function (s) { s.clear(); o.spisPomiarow.forEach(function (r) { s.put(r) }) });
    await podpis("readwrite", function (s) { return o.podpis ? s.put(o.podpis, "podpis") : s.delete("podpis") });
    /* starsze kopie nie miały inwentaryzacji – wtedy zostaje obecna */
    if ("inwentaryzacja" in o) await inw("readwrite", function (s) { return o.inwentaryzacja ? s.put(o.inwentaryzacja, "state") : s.delete("state") });
  }
  function zapiszLokalne(l) {
    var st = [], k; for (var i = 0; i < localStorage.length; i++) { k = localStorage.key(i); if (nasz(k)) st.push(k) }
    /* starsze kopie nie miały ustawień prośby o PF ani aplikacji Protokoły – wtedy zostają obecne */
    st.forEach(function (x) { if ((x.indexOf("oferty-") === 0 || x.indexOf("protokoly-") === 0) && !(x in l)) return; localStorage.removeItem(x) }); for (k in l) if (nasz(k)) localStorage.setItem(k, l[k]);
  }
  /* wszystko albo nic: gdy zapis się nie uda, wracają dotychczasowe dane */
  async function zastap(o) {
    var st = await zbierz(); wTrakcie = true;
    try { zapiszLokalne(o.dane); await zapiszBazy(o) }
    catch (e) {
      try { zapiszLokalne(st.dane); await zapiszBazy(st) } catch (e2) { console.error(e2); throw new Error("Wgranie się nie powiodło i nie udało się w pełni przywrócić poprzednich danych. Wgraj kopię jeszcze raz.") }
      finally { wTrakcie = false }
      throw new Error("Nie udało się wgrać kopii (" + (e && e.name === "QuotaExceededError" ? "brak miejsca w pamięci przeglądarki" : (e && e.message) || "błąd zapisu") + "). Dotychczasowe dane zostały bez zmian.");
    }
    try { localStorage.setItem(ZNAK, String(Date.now())) } catch (e) { }
  }
  function czytaj(t) {
    var o; try { o = JSON.parse(t.replace(/^\uFEFF/, "")) } catch (e) { throw new Error("Plik jest uszkodzony albo to nie jest plik JSON.") }
    if (!o || o.format !== FORMAT) throw new Error("To nie jest kopia danych z „Moich aplikacji”.");
    if (!(o.wersja <= WERSJA)) throw new Error("Kopia pochodzi z nowszej wersji aplikacji. Odśwież stronę i spróbuj ponownie.");
    if (!o.dane || typeof o.dane !== "object" || Array.isArray(o.dane) || !Array.isArray(o.spisPomiarow) || o.spisPomiarow.some(function (r) { return !r || r.id == null })) throw new Error("Plik kopii jest niekompletny.");
    var l = {}; Object.keys(o.dane).forEach(function (k) { if (nasz(k)) { if (typeof o.dane[k] !== "string") throw new Error("Plik kopii jest niekompletny."); l[k] = o.dane[k] } });
    ["zestawienie-ofert-v1", "awizacje-v1", "adresaci-v1", "protokol_fin_lista", "protokoly-v1", "protokoly-ust-v1"].forEach(function (k) { if (l[k] != null) try { JSON.parse(l[k]) } catch (e) { throw new Error("Plik kopii jest uszkodzony (" + k + ").") } });
    if (o.inwentaryzacja != null && (typeof o.inwentaryzacja !== "object" || typeof o.inwentaryzacja.items !== "object")) throw new Error("Plik kopii jest niekompletny (inwentaryzacja).");
    if (!Object.keys(l).length && !o.spisPomiarow.length && !o.inwentaryzacja) throw new Error("Ta kopia jest pusta.");
    o.dane = l; return o;
  }
  function licz(o) {
    var j = function (k) { try { return JSON.parse(o.dane[k] || "null") || {} } catch (e) { return {} } }, n = function (a) { return Array.isArray(a) ? a.length : 0 }, of = j("zestawienie-ofert-v1"), aw = j("awizacje-v1"), ad = j("adresaci-v1");
    return [["Oferty (z archiwum)", n(of.rows)], ["Premie", n(of.premia)], ["Zlecenia z WEBCON", n(of.webcon && of.webcon.rows)], ["Zamówienia", n(of.zam && of.zam.rows)], ["Raporty alokacji kosztów", n(of.alok && of.alok.r)], ["Protokoły finansowe", n(j("protokol_fin_lista"))], ["Protokoły z przeglądów", n(j("protokoly-v1").rows)], ["Awizacje", n(aw.rows)], ["Pozwolenia i prace pożarowe", n(aw.pz)], ["Adresaci", n(Array.isArray(ad) ? ad : aw.adr)], ["Pomiary oświetlenia w spisie", n(o.spisPomiarow)], ["Inwentaryzacja – sprawdzone", o.inwentaryzacja && o.inwentaryzacja.items ? Object.keys(o.inwentaryzacja.items).length : 0], ["Podpis", o.podpis ? "tak" : "brak"]];
  }

  function okno(tytul, html, prz) {
    var ak = document.activeElement, o = document.createElement("div"); o.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:14px;z-index:200"; o.setAttribute("data-kopia-okno", "");
    o.innerHTML = '<div role="dialog" aria-modal="true" aria-label="' + esc(tytul) + '" style="background:var(--card,#fff);color:var(--tx,#1c1c1a);border:1px solid var(--bd,#dcdcd6);border-radius:12px;padding:18px 20px;max-width:560px;width:100%;max-height:94vh;overflow:auto;font-size:14px"><h2 style="margin:0 0 10px;font-size:18px">' + esc(tytul) + "</h2>" + html + '<p data-kopia-kom role="status" style="margin:10px 0 0;min-height:1.2em"></p><div data-p style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:8px"></div></div>';
    var zam = function () { document.removeEventListener("keydown", esck, true); o.remove(); if (ak && ak.focus) ak.focus() }, esck = function (e) { if (e.key === "Escape" && !wTrakcie) { e.stopPropagation(); zam() } };
    document.addEventListener("keydown", esck, true);
    prz.forEach(function (p, i) { var b = document.createElement("button"); b.type = "button"; b.textContent = p[0]; b.style.cssText = p[1]; b.onclick = function () { if (p[2]) p[2](zam, o, b); else zam() }; o.querySelector("[data-p]").appendChild(b); if (!i) setTimeout(function () { b.focus() }, 0) });
    document.body.appendChild(o); return o;
  }
  function kom(o, t) { o.querySelector("[data-kopia-kom]").textContent = t }

  async function pobierz() {
    var o = await zbierz(), d = new Date(), fn = "Kopia Moje aplikacje " + d.getFullYear() + "-" + dd(d.getMonth() + 1) + "-" + dd(d.getDate()) + " " + dd(d.getHours()) + "-" + dd(d.getMinutes()) + ".json", b = new Blob([JSON.stringify(o, null, 1)], { type: "application/json" }), a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = fn; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href) }, 60000);
    try { localStorage.setItem(OST, o.data) } catch (e) { } return fn;
  }
  async function wgraj(f) {
    var o, ob; try { o = czytaj(await f.text()); ob = licz(await zbierz()) } catch (e) { okno("Nie można wgrać kopii", "<p>" + esc(e.message || "Nie udało się odczytać pliku.") + "</p><p>Dotychczasowe dane zostały bez zmian.</p>", [["OK", GL]]); return }
    var np = licz(o), td = "padding:4px 8px;border-bottom:1px solid var(--bd,#dcdcd6);";
    okno("Uwaga: wszystkie dane zostaną zastąpione", '<p style="margin:0 0 8px"><b style="color:#b3261e">Obecne dane we wszystkich aplikacjach zostaną usunięte i zastąpione danymi z pliku.</b> Tego nie można cofnąć, chyba że najpierw zapiszesz kopię obecnych danych.</p><p style="margin:0 0 8px;overflow-wrap:anywhere">Plik: <b>' + esc(f.name) + "</b>" + (kiedy(o.data) ? ", kopia z <b>" + kiedy(o.data) + "</b>" : "") + '</p><table style="border-collapse:collapse;width:100%;font-size:13px"><thead><tr><th style="' + td + 'text-align:left">Dane</th><th style="' + td + 'text-align:right">Teraz</th><th style="' + td + 'text-align:right">W pliku</th></tr></thead><tbody>' + np.map(function (x, i) { var r = x[1] !== ob[i][1]; return '<tr><td style="' + td + '">' + x[0] + '</td><td style="' + td + 'text-align:right">' + ob[i][1] + '</td><td style="' + td + "text-align:right" + (r ? ";font-weight:700" : "") + '">' + x[1] + "</td></tr>" }).join("") + "</tbody></table>",
      [["Anuluj", PB], ["Najpierw zapisz obecne dane", PB, function (z, w, b) { pobierz().then(function (fn) { kom(w, "Zapisano: " + fn) }, function () { kom(w, "Nie udało się zapisać kopii obecnych danych.") }) }], ["Zastąp wszystkie dane", CZ, function (z, w, b) {
        var B = w.querySelectorAll("[data-p] button"); B.forEach(function (x) { x.disabled = true }); kom(w, "Wgrywam dane…");
        zastap(o).then(function () { kom(w, "Gotowe – dane zostały wgrane. Wczytuję aplikację od nowa…"); setTimeout(function () { location.reload() }, 900) }, function (e) { B.forEach(function (x) { x.disabled = false }); kom(w, e.message) });
      }]]);
  }
  /* ===== Automatyczna kopia: raz dziennie, katalog „Kopie danych” w folderze na PDF, ILE ostatnich plików ===== */
  var AUT = "aplikacje-kopia-auto", KAT = "Kopie danych", ILE = 14, WZ = /^Kopia automatyczna \d{4}-\d\d-\d\d( \d\d-\d\d)?\.json$/, autoT = false;
  function dzien() { var d = new Date(); return d.getFullYear() + "-" + dd(d.getMonth() + 1) + "-" + dd(d.getDate()) }
  function autStan() { var o = {}; try { o = JSON.parse(localStorage.getItem(AUT) || "{}") || {} } catch (e) { } return o }
  function autZapisz(o) { try { localStorage.setItem(AUT, JSON.stringify(o)) } catch (e) { } window.dispatchEvent(new Event("kopia-auto")); return o }
  /* klik – po kliknięciu: wolno prosić o zgodę; mimo – zapis także wtedy, gdy danych jest dużo mniej niż w poprzedniej kopii */
  async function auto(klik, mimo) {
    var st = autStan(); if (!window.FolderPDF || !FolderPDF.folder || !FolderPDF.dziala) return st; if (autoT || wTrakcie || (!klik && st.d === dzien() && !st.blad)) return st; autoT = true;
    try {
      var f = await FolderPDF.folder(klik); if (!f) return autZapisz({ d: st.d, t: st.t, blad: "folder" }); if (f.zgoda !== "granted") return autZapisz({ d: st.d, t: st.t, blad: "zgoda" });
      var zap = async function () {
        var k = await f.h.getDirectoryHandle(KAT, { create: true }), L = []; for await (var w of k.values()) if (w.kind === "file" && WZ.test(w.name)) L.push(w.name); L.sort();
        var n = "Kopia automatyczna " + dzien() + ".json", jest = L.some(function (x) { return x.indexOf("Kopia automatyczna " + dzien()) === 0 });
        if (jest && !klik) return autZapisz({ d: dzien(), t: st.d === dzien() ? st.t : Date.now() });
        var t = JSON.stringify(await zbierz()), b = new Blob([t], { type: "application/json" });
        if (L.length && !mimo) { var p = await (await k.getFileHandle(L[L.length - 1])).getFile(); if (b.size < p.size / 2) return autZapisz({ d: st.d, t: st.t, blad: "mniej" }) }
        if (jest) n = "Kopia automatyczna " + dzien() + " " + dd(new Date().getHours()) + "-" + dd(new Date().getMinutes()) + ".json";
        var h = await k.getFileHandle(n, { create: true }), s = await h.createWritable(); await s.write(b); await s.close();
        if ((await h.getFile()).size !== b.size) throw new Error("plik kopii jest niepełny");
        if (L.indexOf(n) < 0) L.push(n); L.sort(); while (L.length > ILE) await k.removeEntry(L.shift()).catch(function () { });
        return autZapisz({ d: dzien(), t: Date.now() });
      };
      return await (navigator.locks ? navigator.locks.request("kopia-auto", zap) : zap());
    } catch (e) { console.error(e); return autZapisz({ d: st.d, t: st.t, blad: "zapis", opis: (e && e.message) || "błąd" }) } finally { autoT = false }
  }
  function autOpis(o) {
    var t = o.t ? "Ostatnia automatyczna kopia: " + kiedy(o.t) + "." : "Nie ma jeszcze automatycznej kopii.";
    return { folder: t + " Wybierz „Folder PDF” w ustawieniach, żeby kopie zapisywały się same.", zgoda: t + " Przeglądarka prosi o ponowną zgodę na zapis w folderze.", mniej: t + " Nowa kopia została wstrzymana, bo danych jest ponad połowę mniej niż w poprzedniej. Sprawdź, czy nic nie zniknęło.", zapis: t + " Ostatni zapis się nie udał: " + (o.opis || "błąd") + "." }[o.blad] || t;
  }
  function autKlik() { return autStan().blad === "mniej" ? new Promise(function (ok) { okno("Zapisać mniejszą kopię?", "<p>Danych jest teraz ponad połowę mniej niż w poprzedniej automatycznej kopii. Jeśli coś zniknęło, najpierw wgraj starszą kopię z katalogu „" + KAT + "”.</p>", [["Anuluj", PB], ["Zapisz mimo to", GL, function (z) { z(); ok(auto(true, true)) }]]) }) : auto(true) }
  if (window.FolderPDF || document.querySelector('script[src*="folder-pdf.js"]')) {
    var autCicho = function () { if (document.visibilityState === "visible") auto(false) };
    setTimeout(autCicho, 4000); setInterval(autCicho, 600000); document.addEventListener("visibilitychange", autCicho);
  }
  function montuj(el) {
    el.innerHTML = '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button type="button" data-kz style="' + GL + '">Zapisz kopię wszystkich danych (JSON)</button><button type="button" data-kw style="' + PB + '">Wgraj całą bazę z pliku</button><input type="file" accept=".json,application/json" hidden></div><p data-ki role="status" style="margin:8px 0 0;font-size:13px;color:var(--mu,#6b6b66)"></p><p style="margin:6px 0 0;font-size:13px;color:var(--mu,#6b6b66)">Kopia obejmuje Oferty, Awizacje, Protokoły, Pomiar oświetlenia awaryjnego i postęp Inwentaryzacji (bez listy urządzeń – ta jest w pliku danych), razem z ustawieniami, logo i obrazem podpisu. Nie zawiera plików PDF z folderu na dysku ani wyboru tego folderu. Plik ma dane kontaktowe i podpis – przechowuj go w bezpiecznym miejscu. Wgranie kopii zastępuje wszystkie obecne dane.</p>';
    if (window.FolderPDF && FolderPDF.folder && FolderPDF.dziala) {
      var au = document.createElement("div"); au.style.cssText = "margin-top:12px;padding-top:12px;border-top:1px solid var(--bd,#dcdcd6);font-size:13px"; el.appendChild(au);
      var rysA = function () { var o = autStan(); au.innerHTML = '<b>Automatyczna kopia raz dziennie</b><p role="status" style="margin:4px 0 8px;' + (o.blad ? "color:var(--no,#b3261e)" : "") + '">' + esc(autOpis(o)) + '</p><button type="button" style="' + PB + '">Zapisz kopię w folderze teraz</button><p style="margin:6px 0 0;color:var(--mu,#6b6b66)">Pliki trafiają do katalogu „' + KAT + '” w folderze na PDF. Zostaje ' + ILE + " ostatnich.</p>"; au.querySelector("button").onclick = autKlik }; rysA(); window.addEventListener("kopia-auto", rysA);
    }
    var i = el.querySelector("[data-ki]"), f = el.querySelector("input"), ost = function () { var d = ""; try { d = kiedy(localStorage.getItem(OST) || "") } catch (e) { } i.textContent = d ? "Ostatnia kopia z tej przeglądarki: " + d : "W tej przeglądarce nie zapisano jeszcze kopii." }; ost();
    el.querySelector("[data-kz]").onclick = function () { pobierz().then(function (fn) { i.textContent = "Zapisano w pobranych plikach: " + fn }, function (e) { console.error(e); i.textContent = "Nie udało się zapisać kopii: " + ((e && e.message) || "błąd") }) };
    el.querySelector("[data-kw]").onclick = function () { f.click() }; f.onchange = function () { var x = f.files[0]; f.value = ""; if (x) wgraj(x) };
  }
  window.Kopia = { montuj: montuj, stan: function () { var o = autStan(); return { blad: o.blad || "", opis: autOpis(o) } }, auto: autKlik };
})();
