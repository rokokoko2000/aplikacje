/* Wgrywanie, podgląd i podpisywanie dokumentów PDF (podpis = obrazek z FolderPDF.podpis()).
   PodpisPDF.otworz({ tytul, opis, katalogi, lista(), dodaj(w), usun(w) })
   opcjonalnie: etykieta (tekst w polu wgrywania), nazwaPliku(nazwa, podpisany),
   plik (dokument otwierany od razu), znak { s, x, y, w, h } – miejsce podpisu w punktach, y = dolna krawędź */
(function () {
  var B = (document.currentScript && document.currentScript.src || "").replace(/[^\/]*$/, ""), F = window.FolderPDF, libP = null;
  function js(n) { return new Promise(function (ok, no) { var s = document.createElement("script"); s.src = B + n; s.onload = ok; s.onerror = function () { no(new Error("nie udało się wczytać biblioteki PDF – przy pierwszym użyciu potrzebny jest internet")) }; document.head.appendChild(s) }) }
  function libs() { return libP || (libP = Promise.all([window.pdfjsLib ? 0 : js("pdf.min.js"), window.PDFLib ? 0 : js("pdf-lib.min.js")]).then(function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = B + "pdf.worker.min.js" }, function (e) { libP = null; throw e })) }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] }) }
  function dzis() { var d = new Date(); return ("0" + d.getDate()).slice(-2) + "." + ("0" + (d.getMonth() + 1)).slice(-2) + "." + d.getFullYear() }

  /* zdjęcie albo skan → strona A4 */
  async function obrazNaPdf(f) {
    var im = await createImageBitmap(f, { imageOrientation: "from-image" }), sk = Math.min(1, 2400 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * sk); c.height = Math.round(im.height * sk);
    var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    var d = await PDFLib.PDFDocument.create(), j = await d.embedJpg(c.toDataURL("image/jpeg", 0.88)), W = c.width > c.height ? 841.89 : 595.28, H = c.width > c.height ? 595.28 : 841.89, s = Math.min(W / j.width, H / j.height);
    d.addPage([W, H]).drawImage(j, { x: (W - j.width * s) / 2, y: (H - j.height * s) / 2, width: j.width * s, height: j.height * s }); return d.save();
  }

  /* wpisanie podpisów do pliku; pdf.js przelicza położenie także na stronach obróconych */
  async function zloz(bajty, doc, znaki, pod) {
    var d; try { d = await PDFLib.PDFDocument.load(bajty.slice()) } catch (e) {
      /* plik zabezpieczony przed zmianami – nowy dokument z obrazów stron */
      d = await PDFLib.PDFDocument.create();
      for (var n = 1; n <= doc.numPages; n++) { var pg = await doc.getPage(n), v1 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: 2.2 }), c = document.createElement("canvas"); c.width = v.width; c.height = v.height; await pg.render({ canvasContext: c.getContext("2d"), viewport: v }).promise; var j = await d.embedJpg(c.toDataURL("image/jpeg", 0.9)); d.addPage([v1.width, v1.height]).drawImage(j, { x: 0, y: 0, width: v1.width, height: v1.height }) }
      d._raster = true;
    }
    if (znaki.length) {
      var im = await d.embedPng(pod.url), fo = await d.embedFont(PDFLib.StandardFonts.Helvetica), st = d.getPages();
      for (var i = 0; i < znaki.length; i++) {
        var z = znaki[i], p = await doc.getPage(z.s + 1), V = d._raster ? null : p.getViewport({ scale: 1 }), vh = p.getViewport({ scale: 1 }).height, R = V ? ((p.rotate % 360) + 360) % 360 : 0;
        var pt = function (x, y) { var q = V ? V.convertToPdfPoint(x, y) : [x, vh - y]; return { x: q[0], y: q[1], rotate: PDFLib.degrees(R) } };
        st[z.s].drawImage(im, Object.assign(pt(z.x, z.y + z.h), { width: z.w, height: z.h }));
        st[z.s].drawText(z.data, Object.assign(pt(z.x + (z.w - fo.widthOfTextAtSize(z.data, z.f)) / 2, z.y + z.h + z.f * 1.1), { size: z.f, font: fo, color: PDFLib.rgb(0.07, 0.07, 0.07) }));
      }
    }
    return d.save();
  }

  function otworz(o) {
    var w = F.okno(o.tytul, 1240), akt = null, kolejka = [], znaki = [], pod = null, tryb = false, brudne = false, autoP = null, SK = 1, zoom = 1, nrW = 0;
    var P = "height:auto;line-height:1.4;border:1px solid var(--bd);border-radius:6px;padding:5px 12px;font-size:13.5px;cursor:pointer;background:transparent;color:var(--ac)", G = P + ";background:var(--ac);color:#fff;border-color:var(--ac)";
    w.el.firstElementChild.style.height = "96vh"; w.b.style.cssText = "display:flex;gap:14px;padding:12px 14px;min-height:0;flex:1;overflow:auto;flex-wrap:wrap";
    w.b.innerHTML = '<div style="flex:0 1 300px;min-width:250px;font-size:13.5px"><div data-o style="color:var(--mu);margin-bottom:10px;overflow-wrap:anywhere"></div>' +
      '<div data-drop role="button" tabindex="0" style="border:2px dashed var(--bd);border-radius:10px;padding:18px 10px;text-align:center;cursor:pointer"><b>' + esc(o.etykieta || "Wgraj protokół wykonawcy") + '</b><br>przeciągnij pliki tutaj albo kliknij i wybierz<br><span style="color:var(--mu);font-size:12.5px">PDF albo skan JPG / PNG</span></div><input data-f type="file" accept=".pdf,application/pdf,image/png,image/jpeg,image/webp" multiple hidden>' +
      '<div data-k></div><h3 style="font-size:14px;margin:16px 0 4px">Zapisane protokoły <span data-ik></span></h3><div data-l></div>' +
      '<h3 style="font-size:14px;margin:16px 0 4px">Podpis</h3><div data-p></div><div data-fo style="margin-top:14px;color:var(--mu);font-size:12.5px"></div></div>' +
      '<div style="flex:1 1 420px;min-width:0;display:flex;flex-direction:column;min-height:min(420px,70vh);height:100%"><div data-n style="display:none;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><button type="button" data-pod style="' + G + '">Podpisz</button><button type="button" data-zap style="' + P + '">Zapisz w katalogu</button><button type="button" data-zm aria-label="Pomniejsz" style="' + P + '">−</button><button type="button" data-zp aria-label="Powiększ" style="' + P + '">+</button><span data-nz style="color:var(--mu);font-size:12.5px;overflow-wrap:anywhere"></span></div><div data-m role="status" style="font-size:13.5px;margin-bottom:6px"></div><div data-v style="flex:1;min-height:0;overflow:auto;background:#7d7d78;border-radius:8px;padding:12px;text-align:center;display:none"></div></div>';
    var q = function (s) { return w.b.querySelector("[data-" + s + "]") }, V = q("v"), M = function (t, zle) { q("m").textContent = t || ""; q("m").style.color = zle ? "var(--no)" : "var(--tx)" };
    q("o").textContent = o.opis; q("ik").innerHTML = F.ikona([o.katalogi]);
    /* podpis w z góry znanym miejscu (dokument z aplikacji) */
    function autoZnak() {
      if (!autoP || !pod || !akt || akt.f !== autoP || !akt.d || znaki.length || !o.znak) return false; autoP = null;
      var m = o.znak, W = szer(V.querySelector('[data-s="' + m.s + '"]')), z = { s: m.s, w: W, data: dzis(), x: m.x + (m.w - W) / 2, y: m.y - W * pod.h / pod.w }; znaki.push(z); pokazZnak(z); brudne = true;
      if (z.el) z.el.scrollIntoView({ block: "center" }); M("Podpis wstawiony w miejscu podpisu. Możesz go przesunąć albo zmienić rozmiar, potem kliknij „Zapisz w katalogu”."); return true;
    }
    w.przed = function () { if (brudne && !confirm("Dokument nie został jeszcze zapisany. Zamknąć bez zapisywania?")) return false; window.removeEventListener("podpis-zmiana", rPod); return true };

    function rList() {
      var L = o.lista(); q("l").innerHTML = L.length ? L.map(function (x, i) { return '<div style="border-bottom:1px solid var(--bd);padding:6px 0"><div style="overflow-wrap:anywhere">' + esc(x.plik) + '</div><div style="color:var(--mu);font-size:12px;margin:2px 0 4px">' + (x.podpis ? "podpisany " : "bez podpisu, zapisany ") + esc(x.data) + (x.kat ? "" : " · pobrany poza katalogiem") + "</div>" + (x.kat ? '<button type="button" data-ot="' + i + '" style="' + P + ';padding:2px 9px;font-size:12.5px">Otwórz</button> ' : "") + '<button type="button" data-us="' + i + '" style="' + P + ';padding:2px 9px;font-size:12.5px;color:var(--no)">Usuń z listy</button></div>' }).join("") : '<div style="color:var(--mu)">Jeszcze żadnego – możesz dodać kilka.</div>';
    }
    q("l").onclick = function (e) {
      var b = e.target.closest("button"); if (!b) return; var x = o.lista()[+(b.dataset.ot || b.dataset.us)];
      if (b.dataset.ot) F.otworzPlik(x.kat, x.plik).then(function (bl) { if (bl) M("Nie udało się otworzyć pliku: " + bl + ".", 1) });
      else if (b.dataset.ok) { o.usun(x); rList(); M("Usunięto z listy. Plik w katalogu pozostał.") } else { b.dataset.ok = 1; b.textContent = "Na pewno?" }
    };
    function rPod() { return F.podpis().then(function (p) { pod = p; q("p").innerHTML = (p ? '<div style="background:#fff;border:1px solid var(--bd);border-radius:6px;padding:6px;text-align:center"><img alt="Podpis" src="' + p.url + '" style="max-width:100%;max-height:64px"></div>' : '<div style="color:var(--mu)">Nie wgrano jeszcze podpisu.</div>') + '<button type="button" style="' + P + ';margin-top:6px">' + (p ? "Zmień podpis" : "Wgraj podpis") + "</button>"; q("p").querySelector("button").onclick = F.oknoPodpisu; autoZnak() }) }
    window.addEventListener("podpis-zmiana", rPod);
    F.wybrany().then(function (n) { q("fo").textContent = n ? "Pliki zapiszą się w folderze „" + n + "”." : F.dziala ? "Nie wybrano folderu na PDF – plik zostanie pobrany. Folder wybierzesz w ustawieniach aplikacji." : "Ta przeglądarka nie zapisuje w katalogach – plik zostanie pobrany." });

    function rKol() { q("k").innerHTML = kolejka.length ? '<div style="margin-top:8px;color:var(--mu)">Czekają w kolejce: ' + kolejka.map(function (f) { return esc(f.name) }).join(", ") + "</div>" : "" }
    function dodaj(fl) {
      var zle = []; [].forEach.call(fl, function (f) { if (/\.pdf$/i.test(f.name) || f.type === "application/pdf" || /^image\/(png|jpeg|webp)$/.test(f.type)) kolejka.push(f); else zle.push(f.name) });
      rKol(); if (!akt && kolejka.length) nast(); if (zle.length) M("Pominięto (obsługuję PDF, JPG i PNG): " + zle.join(", "), 1);
    }
    function nast() { var f = kolejka.shift(); rKol(); if (f) wczytaj(f) }
    async function wczytaj(f) {
      var ja = ++nrW; akt = { f: f }; znaki = []; tryb = false; M("Otwieram „" + f.name + "”…");
      try {
        await libs(); var b = /^image\//.test(f.type) ? await obrazNaPdf(f) : new Uint8Array(await f.arrayBuffer());
        var d = await pdfjsLib.getDocument({ data: b.slice() }).promise; if (ja !== nrW) return;
        akt = { f: f, b: b, d: d }; brudne = true; zoom = 1; q("n").style.display = "flex"; V.style.display = "block"; q("nz").textContent = f.name + " · stron: " + d.numPages;
        await rysuj(); var t = new TextDecoder("latin1").decode(b);
        M(/\/ByteRange\s*\[/.test(t) ? "Uwaga: ten plik ma już podpis elektroniczny. Wstawienie obrazka podpisu unieważni go – zachowaj oryginał." : "Kliknij „Podpisz”, a potem miejsce na stronie, w którym ma się znaleźć podpis.", /\/ByteRange\s*\[/.test(t)); if (!autoZnak() && akt.f === autoP && !pod) M("Najpierw wgraj podpis (po lewej) – wstawi się sam w miejscu podpisu.", 1);
      } catch (e) { if (ja !== nrW) return; akt = null; brudne = false; V.style.display = q("n").style.display = "none"; M("Nie udało się otworzyć „" + f.name + "”: " + (e && e.name === "PasswordException" ? "plik jest chroniony hasłem" : (e && e.message) || "błąd") + ".", 1); if (kolejka.length) nast() }
    }
    async function rysuj() {
      var d = akt.d, ja = nrW; V.innerHTML = ""; var sz = Math.max(280, Math.min(V.clientWidth - 30, 900)) * zoom;
      for (var n = 1; n <= d.numPages; n++) {
        var p = await d.getPage(n), v1 = p.getViewport({ scale: 1 }), s = sz / v1.width, dp = Math.min(2, window.devicePixelRatio || 1), v = p.getViewport({ scale: s * dp });
        if (ja !== nrW || !akt || akt.d !== d) return;
        var k = document.createElement("div"); k.dataset.s = n - 1; k._sk = s; k._w = v1.width; k._h = v1.height; k.style.cssText = "position:relative;display:block;margin:0 auto 12px;background:#fff;box-shadow:0 1px 5px rgba(0,0,0,.4);width:" + sz + "px;height:" + v1.height * s + "px" + (tryb ? ";cursor:crosshair" : "");
        var c = document.createElement("canvas"); c.width = v.width; c.height = v.height; c.style.cssText = "width:100%;height:100%;display:block"; k.appendChild(c); V.appendChild(k);
        await p.render({ canvasContext: c.getContext("2d"), viewport: v }).promise;
      }
      znaki.forEach(pokazZnak);
    }
    /* szerokość podpisu w punktach: ostatnio ustawiona ręcznie albo oryginalna wielkość obrazka (najwyżej pół strony) */
    function szer(k) { var v = 0; try { v = +localStorage.getItem("podpis-szer") } catch (e) { } v = v || pod.pt || pod.w * 0.75; return Math.min(v, k._w * 0.5, k._h * 0.3 * pod.w / pod.h) }
    function kursor() { V.querySelectorAll("[data-s]").forEach(function (k) { k.style.cursor = tryb ? "crosshair" : "" }) }
    function pokazZnak(z) {
      var k = V.querySelector('[data-s="' + z.s + '"]'); if (!k) return; var s = k._sk, e = document.createElement("div"); z.el = e;
      e.style.cssText = "position:absolute;outline:1.5px dashed #1f5fbf;cursor:move;touch-action:none;user-select:none";
      e.innerHTML = '<img alt="Podpis" draggable="false" src="' + pod.url + '" style="width:100%;display:block;pointer-events:none"><div style="text-align:center;color:#121212;font-family:Helvetica,Arial,sans-serif;line-height:1.3;white-space:nowrap;pointer-events:none">' + z.data + '</div><button type="button" title="Usuń podpis" aria-label="Usuń podpis" style="position:absolute;right:-11px;top:-11px;width:22px;height:22px;border-radius:50%;border:0;background:#b3261e;color:#fff;padding:0;line-height:22px;font-size:12px;cursor:pointer">' + (window.Ikona ? Ikona("x", 12) : "✕") + '</button><span data-r title="Zmień rozmiar" style="position:absolute;right:-7px;bottom:-7px;width:14px;height:14px;background:#1f5fbf;border:2px solid #fff;border-radius:3px;cursor:nwse-resize;touch-action:none"></span>';
      function ust() { z.h = z.w * pod.h / pod.w; z.f = Math.max(7, Math.min(12, z.w * 0.085)); z.x = Math.max(0, Math.min(k._w - z.w, z.x)); z.y = Math.max(0, Math.min(k._h - z.h - z.f * 1.4, z.y)); e.style.left = z.x * s + "px"; e.style.top = z.y * s + "px"; e.style.width = z.w * s + "px"; e.children[0].style.height = z.h * s + "px"; e.children[1].style.fontSize = z.f * s + "px" }
      e.querySelector("button").onclick = function (ev) { ev.stopPropagation(); znaki = znaki.filter(function (x) { return x !== z }); e.remove() };
      e.onclick = function (ev) { ev.stopPropagation() };
      e.onpointerdown = function (ev) {
        if (ev.target.tagName === "BUTTON") return; ev.preventDefault(); e.setPointerCapture(ev.pointerId); var r = ev.target.dataset.r !== undefined, X = ev.clientX, Y = ev.clientY, a = { x: z.x, y: z.y, w: z.w };
        e.onpointermove = function (m) { var dx = (m.clientX - X) / s, dy = (m.clientY - Y) / s; if (r) z.w = Math.max(40, Math.min(k._w - z.x, (k._h - z.y) * 0.9 * pod.w / pod.h, a.w + dx)); else { z.x = a.x + dx; z.y = a.y + dy } ust() };
        e.onpointerup = e.onpointercancel = function () { e.onpointermove = null; if (r) try { localStorage.setItem("podpis-szer", Math.round(z.w)) } catch (er) { } };
      };
      k.appendChild(e); ust();
    }
    V.onclick = function (e) {
      if (!tryb || !pod) return; var k = e.target.closest("[data-s]"); if (!k) return; var r = k.getBoundingClientRect(), W = szer(k), z = { s: +k.dataset.s, w: W, data: dzis() };
      z.x = (e.clientX - r.left) / k._sk - W / 2; z.y = (e.clientY - r.top) / k._sk - W * pod.h / pod.w / 2; znaki.push(z); pokazZnak(z); tryb = false; kursor(); brudne = true;
      M("Podpis wstawiony. Możesz go przesunąć, a niebieskim rogiem zmienić rozmiar. Potem kliknij „Zapisz w katalogu”.");
    };
    q("pod").onclick = function () { if (!pod) { M("Najpierw wgraj podpis, a potem kliknij „Podpisz” jeszcze raz.", 1); F.oknoPodpisu(); return } tryb = true; kursor(); M("Kliknij na stronie miejsce, w którym ma się znaleźć podpis.") };
    async function skala(m) { if (!akt || !akt.d) return; zoom = Math.max(0.5, Math.min(2.5, zoom * m)); nrW++; await rysuj() }
    q("zm").onclick = function () { skala(1 / 1.25) }; q("zp").onclick = function () { skala(1.25) };
    q("zap").onclick = async function () {
      if (!akt || !akt.d) return; if (!znaki.length && !this.dataset.ok) { this.dataset.ok = 1; this.textContent = "Zapisz bez podpisu"; M("Na dokumencie nie ma podpisu. Kliknij jeszcze raz, aby zapisać go bez podpisu."); return }
      var b = this, A = akt, Z = znaki; b.disabled = true; F.start(); M("Zapisuję…");
      try {
        var out = Z.length ? await zloz(A.b, A.d, Z, pod) : A.b, baza = F.nazwa(A.f.name.replace(/\.[^.]+$/, "")).slice(0, 80).trim();
        var pl = new Blob([out], { type: "application/pdf" }), r = await F.wydajOpis(o.katalogi, o.nazwaPliku ? o.nazwaPliku(baza, Z.length > 0) : "Protokół wykonawcy - " + baza + (Z.length ? " - podpisany" : "") + ".pdf", pl);
        o.dodaj({ plik: r.plik, kat: r.katalogi, data: dzis(), podpis: Z.length > 0 });
        brudne = false; akt = null; znaki = []; nrW++; V.innerHTML = ""; V.style.display = q("n").style.display = "none"; rList(); if (kolejka.length) await wczytaj(kolejka.shift()), rKol(); M(r.tekst + "."); if (F.podglad) F.podglad(pl, r.plik, r.tekst + ".");
      } catch (e) { M("Nie udało się zapisać: " + ((e && e.message) || "błąd") + ".", 1) }
      b.disabled = false; delete b.dataset.ok; b.textContent = "Zapisz w katalogu";
    };
    var D = q("drop"), I = q("f"); D.onclick = function () { I.click() }; D.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); I.click() } };
    I.onchange = function () { var a = [].slice.call(I.files); I.value = ""; dodaj(a) };
    w.el.addEventListener("dragover", function (e) { e.preventDefault(); D.style.borderColor = "var(--ac)"; D.style.background = "var(--hd)" });
    w.el.addEventListener("dragleave", function (e) { if (!w.el.contains(e.relatedTarget)) D.style.borderColor = D.style.background = "" });
    w.el.addEventListener("drop", function (e) { e.preventDefault(); D.style.borderColor = D.style.background = ""; dodaj(e.dataTransfer.files) });
    rList();
    rPod().then(function () {
      if (!o.plik) return; kolejka.unshift(o.plik); autoP = o.plik; nast();
    });
  }
  window.PodpisPDF = { otworz: otworz };
})();
