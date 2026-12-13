/*
 * MAQUETTE — enveloppe autour des vraies pages de Lamifi Pulse : bandeau, barre d'outils, Notes UX,
 * bascule PC / Mobile, et quelques adaptations « hors serveur » (QR fictif, liens entre pages).
 * Chargé AVANT le script de l'application : ne modifie pas le code de l'app.
 */
(function () {
  "use strict";

  var VIEWS = [
    { id: "participant", page: "index.html", label: "Participant (téléphone)" },
    { id: "admin", page: "console.html", label: "Console animateur" },
    { id: "screen", page: "ecran.html", label: "Écran salle" },
  ];
  var DEVICE_KEY = "lamifiPulseMaquette:device";
  var params = new URLSearchParams(location.search);
  var inFrame = params.get("frame") === "1";
  var view = document.body.getAttribute("data-mock-view");
  var db = window.MOCK_API.load();
  var session = db.sessions.find(function (s) { return s.code === "DEMO42"; }) || db.sessions[0];

  /* ---------- Préparation avant le script de l'app (remplace ce que ferait Blade / le serveur) ---------- */

  if (view === "participant") {
    var root = document.getElementById("app");
    if (session) {
      root.dataset.sessionEpoch = session.id + "." + session.reset_count;
      root.dataset.daysPerQuarter = String(session.days_per_quarter);
      root.dataset.evaluationOpen = session.status === "open" ? "1" : "0";
    }
  }
  if (view === "admin") {
    // PIN fictif saisi d'office (1234) ; session de démo ouverte par défaut.
    sessionStorage.setItem("lamifi_admin_pin", window.MOCK_API.ADMIN_PIN);
    if (!localStorage.getItem("lamifi_admin_active_session") && session) {
      localStorage.setItem("lamifi_admin_active_session", JSON.stringify({
        id: session.id, code: session.code, name: session.name, status: session.status,
        salary_monthly: session.salary_monthly, headcount_ref: session.headcount_ref,
        days_per_month: session.days_per_month, days_per_quarter: session.days_per_quarter,
        cost_factor: session.cost_factor, epoch: session.id + "." + session.reset_count, pending_emails: 0,
      }));
    }
  }

  // Adresses du serveur réel remplacées par leurs équivalents de maquette.
  function patchServerUrls(scope) {
    (scope || document).querySelectorAll('img[src^="/api/"]').forEach(function (img) {
      img.setAttribute("src", "static/images/qr-fictif.svg");
    });
    (scope || document).querySelectorAll('a[href^="/screen/"]').forEach(function (a) {
      a.setAttribute("href", "ecran.html");
    });
    var url = document.getElementById("participant-url");
    if (url && url.textContent.indexOf("/s/") !== -1 && url.textContent.indexOf("exemple.test") === -1) {
      url.textContent = "https://pulse.exemple.test/s/" + url.textContent.split("/s/")[1];
    }
  }
  new MutationObserver(function () { patchServerUrls(); }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["src", "href"] });

  if (inFrame) {
    document.documentElement.classList.add("mk-in-frame");
    return;
  }

  /* ---------- Barre d'outils ---------- */

  var device = localStorage.getItem(DEVICE_KEY) || "pc";

  var banner = document.createElement("div");
  banner.className = "mk-banner";
  banner.setAttribute("role", "note");
  banner.textContent = "Maquette — données fictives";

  var bar = document.createElement("header");
  bar.className = "mock-bar mk-bar";
  bar.innerHTML =
    '<div class="mock-title">Lamifi Pulse — mise à jour sondages<span>maquette v1.2 (13/12/2026) : écrans actuels de l\'application + onglets (console et participant), pré/post-tests, plusieurs sondages ouverts, sondage et évaluation indépendants, aucun % côté participant, contraintes de saisie</span></div>' +
    '<label class="mk-field"><span>Vue</span><select id="mk-view">' +
    VIEWS.map(function (v) { return '<option value="' + v.page + '"' + (v.id === view ? " selected" : "") + ">" + v.label + "</option>"; }).join("") +
    "</select></label>" +
    '<div class="mk-field"><span>Simulations</span><div class="mk-actions">' +
    '<button type="button" id="mk-new-participant" title="Oublie ce navigateur : on repart comme un autre participant">Nouveau participant</button>' +
    '<button type="button" id="mk-post" title="Clôture le pré-test, fait répondre 12 participants fictifs au post-test, puis le clôture">Simuler le post-test</button>' +
    '<button type="button" id="mk-reset" title="Remet les données fictives de départ">Réinitialiser</button>' +
    "</div></div>" +
    '<div class="mk-device" role="group" aria-label="Affichage">' +
    '<button type="button" data-device="pc" aria-pressed="' + (device === "pc") + '">PC</button>' +
    '<button type="button" data-device="mobile" aria-pressed="' + (device === "mobile") + '">Mobile</button></div>' +
    '<button type="button" class="mk-notes-toggle" id="mk-notes-toggle" aria-pressed="false" aria-controls="mk-notes">Notes UX</button>';

  document.body.insertBefore(bar, document.body.firstChild);
  document.body.insertBefore(banner, bar);

  var notes = document.createElement("aside");
  notes.className = "mk-notes";
  notes.id = "mk-notes";
  notes.hidden = true;
  notes.setAttribute("aria-label", "Notes UX");
  notes.innerHTML = '<button type="button" class="mk-notes-close" aria-label="Fermer les notes">×</button><div id="tests-box"></div>' + window.MOCK_NOTES(view);
  document.body.appendChild(notes);

  function toggleNotes(open) {
    notes.hidden = !open;
    document.getElementById("mk-notes-toggle").setAttribute("aria-pressed", String(open));
    try { localStorage.setItem("lamifiPulseMaquette:notes", open ? "1" : "0"); } catch (e) { /* confort */ }
  }
  document.getElementById("mk-notes-toggle").addEventListener("click", function () { toggleNotes(notes.hidden); });
  notes.querySelector(".mk-notes-close").addEventListener("click", function () { toggleNotes(false); });
  if (localStorage.getItem("lamifiPulseMaquette:notes") === "1" || params.get("tests") === "1") {
    toggleNotes(true);
  }

  document.getElementById("mk-view").addEventListener("change", function (e) {
    location.href = e.target.value + (params.get("tests") === "1" ? "?tests=1" : "");
  });

  function clearParticipantBrowser() {
    Object.keys(localStorage).forEach(function (k) {
      if (/^lamifi_(submitted|poll_voter|poll_votes|epoch)_/.test(k)) {
        localStorage.removeItem(k);
      }
    });
  }
  document.getElementById("mk-new-participant").addEventListener("click", function () {
    clearParticipantBrowser();
    location.reload();
  });
  document.getElementById("mk-post").addEventListener("click", function () {
    window.MOCK_API.simulatePostTest();
    location.reload();
  });
  document.getElementById("mk-reset").addEventListener("click", function () {
    clearParticipantBrowser();
    localStorage.removeItem("lamifi_admin_active_session");
    window.MOCK_API.reset();
    location.reload();
  });

  /* ---------- Bascule PC / Mobile : la même page dans un cadre de téléphone (vraies règles CSS mobiles) ---------- */

  document.querySelectorAll(".mk-device button").forEach(function (b) {
    b.addEventListener("click", function () {
      localStorage.setItem(DEVICE_KEY, b.dataset.device);
      location.reload();
    });
  });

  if (device === "mobile") {
    document.documentElement.classList.add("mk-mobile");
    var stage = document.createElement("div");
    stage.className = "mk-phone-stage";
    var frame = document.createElement("iframe");
    frame.className = "mk-phone";
    frame.title = "Aperçu mobile";
    var query = new URLSearchParams(location.search);
    query.set("frame", "1");
    query.delete("tests");
    frame.src = location.pathname.split("/").pop() + "?" + query.toString() + location.hash;
    stage.appendChild(frame);
    document.body.insertBefore(stage, notes);
  }
})();
