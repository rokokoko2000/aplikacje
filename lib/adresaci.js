/* Adresaci – jedna lista wspólna dla wszystkich aplikacji na tej stronie (Awizacje, Oferty).
   Adresaci.lista()            – tablica adresatów { imie, naj, hale[], mail, tel }
   Adresaci.ustaw(L), zapisz() – zmiana listy z zewnątrz (np. import z Excela)
   Adresaci.montuj(el)         – wstawia zakładkę (tabela, wyszukiwarka, dodawanie, usuwanie)
   Adresaci.poZmianie(f)       – f() po każdej zmianie, także zrobionej w drugiej aplikacji */
(function () {
  var KEY = "adresaci-v1", STARY = "awizacje-v1", HALE = ["DC1", "DC2", "DC3", "DC4", "DC5", "DC6A", "DC6B", "DC7"];
  var L = [], surowe = null, sluch = [], el = null, blad = false;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] }) }
  function fmtTel(v) { var d = String(v || "").replace(/\D/g, ""); if (!d) return String(v || ""); if (d.length > 9 && d.indexOf("48") === 0) d = d.slice(2); d = d.slice(0, 9); return d.replace(/(\d{3})(?=\d)/g, "$1-") }
  function zlyMail(m) { return !!m && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m) }
  var KOSZ = window.Ikona ? Ikona("kosz", 18) : "✕";

  /* wczytanie z pamięci przeglądarki; przy pierwszym użyciu lista jest przejmowana z Awizacji. Zwraca true, gdy coś się zmieniło. */
  function wczytaj() {
    var r = null, n; try { r = localStorage.getItem(KEY) } catch (e) { }
    if (r !== null && r === surowe) return false;
    try { n = r !== null ? JSON.parse(r) : (JSON.parse(localStorage.getItem(STARY) || "{}") || {}).adr } catch (e) { n = null }
    if (r === null && surowe !== null) return false;
    L = Array.isArray(n) ? n : []; surowe = r;
    if (r === null && L.length) zapiszP();
    return true;
  }
  function zapiszP() { var s = JSON.stringify(L); try { localStorage.setItem(KEY, s); surowe = s; blad = false } catch (e) { blad = true } }
  function zapisz() { zapiszP(); sluch.forEach(function (f) { f() }) }
  function odswiez() { if (wczytaj()) { rysuj(); sluch.forEach(function (f) { f() }) } }
  window.addEventListener("storage", function (e) { if (e.key === KEY || e.key === null) odswiez() });
  /* strona przywrócona przyciskiem „Wstecz” albo z tła nie dostaje powiadomień o zmianach */
  window.addEventListener("pageshow", odswiez); window.addEventListener("focus", odswiez);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) odswiez() });

  function najemcy() { var l = []; L.forEach(function (a) { var n = (a.naj || "").trim(); if (n && l.indexOf(n) < 0) l.push(n) }); return l.sort(function (a, b) { return a.localeCompare(b, "pl") }) }
  function q(s) { return el.querySelector("[data-adr-" + s + "]") }
  function info() { q("info").textContent = blad ? "Nie udało się zapisać – brak miejsca w pamięci przeglądarki." : L.length + " adresatów · najemców: " + najemcy().length }
  function podp() { document.getElementById("adr_najl").innerHTML = najemcy().map(function (x) { return "<option>" + esc(x) + "</option>" }).join("") }
  function rysuj() {
    if (!el) return;
    var s = q("q").value.trim().toLowerCase(), fh = q("h").value;
    var W = L.map(function (a, i) { return { a: a, i: i } }).filter(function (x) {
      var a = x.a; if (window.Filtry && !Filtry.widac("adr_tab", x.i)) return false; if (fh && (a.hale || []).indexOf(fh) < 0) return false;
      return !s || [a.imie, a.naj, a.mail, a.tel, (a.hale || []).join(" ")].join(" ").toLowerCase().indexOf(s) >= 0;
    });
    document.getElementById("adr_tab").innerHTML = '<table class="z at"><thead><tr><th>Imię i nazwisko</th><th>Najemca</th><th>Hala</th><th>Adres e-mail</th><th>Nr telefonu</th><th></th></tr></thead><tbody>' +
      W.map(function (x) {
        var a = x.a; return '<tr data-ai="' + x.i + '"><td><input data-a="imie" value="' + esc(a.imie) + '" aria-label="Imię i nazwisko"></td><td><input data-a="naj" list="adr_najl" value="' + esc(a.naj) + '" aria-label="Najemca"></td><td class="hl">' +
          HALE.map(function (h) { return '<label class="chip"><input type="checkbox" data-h="' + h + '"' + ((a.hale || []).indexOf(h) >= 0 ? " checked" : "") + ">" + h + "</label>" }).join("") +
          '</td><td><input data-a="mail" inputmode="email" value="' + esc(a.mail) + '" aria-label="Adres e-mail"' + (zlyMail(a.mail) ? ' class="badm"' : "") + '></td><td><input data-a="tel" inputmode="tel" placeholder="000-000-000" value="' + esc(fmtTel(a.tel)) + '" aria-label="Nr telefonu"></td><td class="del"><button class="s" type="button" data-adel title="Usuń adresata">' + KOSZ + "</button></td></tr>";
      }).join("") + "</tbody></table>" + (W.length ? "" : '<div class="empty">' + (L.length ? "Nikt nie pasuje do filtrów." : "Brak adresatów – kliknij „+ Nowy adresat”.") + "</div>");
    podp(); info();
  }
  function montuj(e) {
    el = e; el.classList.add("adrk");
    var cs = document.createElement("style"); cs.textContent =
      ".adrk .chip{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--bd);border-radius:14px;color:var(--tx);cursor:pointer;background:var(--card);white-space:nowrap}.adrk .chip:has(input:checked){background:var(--hd);border-color:var(--ac)}" +
      ".adrk table.at{width:auto}.adrk .at td{vertical-align:middle}.adrk .at td input{min-width:140px}.adrk .at td.hl{padding:4px 6px;min-width:300px}.adrk .at td.hl .chip{margin:2px;padding:1px 8px 1px 5px;font-size:12px}.adrk .at th{cursor:default}.adrk .at input.badm{color:var(--no)}" +
      ".adrk .z.at td.hl .chip input{width:14px;min-width:0;height:14px;padding:0;margin:0;flex:none;accent-color:var(--ac)}.adrk .z td.del{padding:0 6px;white-space:nowrap}.adrk .tw{max-height:none;min-height:0}";
    document.head.appendChild(cs);
    el.innerHTML = '<div class="bar"><button type="button" data-adr-dodaj>+ Nowy adresat</button><span class="sp"></span><span data-adr-info class="note" style="margin:0"></span></div>' +
      '<div class="flt"><input type="search" data-adr-q placeholder="Szukaj: osoba, najemca, e-mail…" aria-label="Szukaj adresata"><select data-adr-h aria-label="Hala"><option value="">Hala: wszystkie</option>' + HALE.map(function (h) { return "<option>" + h + "</option>" }).join("") + "</select></div>" +
      '<div class="tw" id="adr_tab"></div><datalist id="adr_najl"></datalist>' +
      '<p class="note">Lista jest wspólna dla Awizacji i Ofert – zmiana w jednej aplikacji jest od razu widoczna w drugiej (na tym samym urządzeniu i w tej samej przeglądarce). Jeden najemca może mieć kilka hal – zaznacz wszystkie, w których jest. Przy awizacji wybierasz adresatów: wszystkich, wybranych najemców albo wybrane hale. Adresy trafiają do pola UDW maila.</p>';
    var t = document.getElementById("adr_tab");
    t.addEventListener("input", function (e) {
      var i = e.target, tr = i.closest("tr[data-ai]"), a = tr && L[+tr.dataset.ai]; if (!a) return;
      if (i.dataset.h) a.hale = HALE.filter(function (h) { return tr.querySelector('[data-h="' + h + '"]').checked });
      else {
        if (i.dataset.a === "tel") { var nv = fmtTel(i.value); if (/^[\d-]*$/.test(i.value.replace(/\s|\+/g, "")) && nv !== i.value) i.value = nv }
        a[i.dataset.a] = i.value.trim(); if (i.dataset.a === "mail") i.classList.toggle("badm", zlyMail(a.mail));
      }
      zapisz(); info();
    });
    t.addEventListener("change", function (e) { if (e.target.dataset.a === "naj") podp() });
    t.addEventListener("click", function (e) {
      var b = e.target.closest("[data-adel]"); if (!b) return;
      if (b.dataset.ok !== "1") { b.dataset.ok = "1"; b.textContent = "Usunąć?"; setTimeout(function () { if (b.isConnected) { b.dataset.ok = ""; b.innerHTML = KOSZ } }, 3000); return }
      L.splice(+b.closest("tr").dataset.ai, 1); zapisz(); rysuj();
    });
    q("dodaj").onclick = function () { L.push({ imie: "", naj: "", hale: [], mail: "", tel: "" }); q("q").value = ""; q("h").value = ""; zapisz(); rysuj(); var ins = t.querySelectorAll('[data-a="imie"]'); if (ins.length) ins[ins.length - 1].focus() };
    q("q").addEventListener("input", rysuj); q("h").addEventListener("input", rysuj);
    window.adrRysuj = rysuj; rysuj();
    if (window.Filtry) Filtry.tabela({ id: "adr_tab", el: t, klucz: "ai", rysuj: "adrRysuj" });
  }
  wczytaj();
  window.Adresaci = { HALE: HALE, lista: function () { return L }, ustaw: function (n) { L = n || [] }, zapisz: zapisz, najemcy: najemcy, montuj: montuj, rysuj: rysuj, poZmianie: function (f) { sluch.push(f) } };
})();
