/* Tests de cohérence — lancés avec index.html?tests=1 (ou window.runTests()). */
(function () {
  "use strict";

  var CAMPAGNE = { nom: "Bien-être au travail 2026", debut: "2026-12-01", fin: "2026-12-15" };

  window.runTests = function (force) {
    if (!force && !/[?&]tests=1/.test(location.search)) { return null; }
    var M = window.Mock, results = [];
    function t(nom, fn) {
      try { results.push({ nom: nom, ok: fn() === true }); } catch (e) { results.push({ nom: nom + " (" + e.message + ")", ok: false }); }
    }
    function doc(html) { var d = document.createElement("div"); d.innerHTML = html; return d; }

    t("bouton_lisible_sur_couleur_du_client", function () {
      return M.CLIENTS.every(function (c) { var th = M.theme(c.couleur); return M.contrast(th.primary, th.onPrimary) >= 4.5 && M.contrast(th.ink, "#ffffff") >= 4.5; });
    });
    t("client_sans_couleur_prend_la_couleur_yodan", function () { return M.theme(null).primary === "#296DA8"; });
    t("logo_affiche_si_present", function () {
      var m = M.buildEmail(M.CLIENTS[0], CAMPAGNE, "https://x.exemple.test/c/1");
      var img = doc(m.html).querySelector('[data-part="logo"] img');
      return !!img && img.getAttribute("alt") === M.CLIENTS[0].nom;
    });
    t("sans_logo_ou_images_bloquees_nom_du_client_en_texte", function () {
      return [M.buildEmail(M.CLIENTS[2], CAMPAGNE, "l"), M.buildEmail(M.CLIENTS[0], CAMPAGNE, "l", { images: false })].every(function (m, i) {
        var part = doc(m.html).querySelector('[data-part="logo"]');
        return !part.querySelector("img") && part.textContent === M.CLIENTS[i === 0 ? 2 : 0].nom;
      });
    });
    t("campagne_et_periode_presentes_html_et_texte", function () {
      var m = M.buildEmail(M.CLIENTS[1], CAMPAGNE, "l");
      var bloc = doc(m.html).querySelector('[data-part="campagne"]').textContent;
      return [bloc, m.text].every(function (s) { return s.indexOf(CAMPAGNE.nom) >= 0 && s.indexOf("du 01/12/2026 au 15/12/2026") >= 0 && s.indexOf(M.CLIENTS[1].nom) >= 0; });
    });
    t("lien_identique_dans_bouton_et_texte", function () {
      var lien = "https://x.exemple.test/c/abc";
      var m = M.buildEmail(M.CLIENTS[0], CAMPAGNE, lien);
      return doc(m.html).querySelector('[data-part="bouton"]').getAttribute("href") === lien && m.text.indexOf(lien) >= 0;
    });
    t("contenu_identique_pour_tous_sauf_le_lien", function () {
      var a = M.buildEmail(M.CLIENTS[0], CAMPAGNE, "LIEN-A"), b = M.buildEmail(M.CLIENTS[0], CAMPAGNE, "LIEN-B");
      return a.subject === b.subject && a.html.split("LIEN-A").join("") === b.html.split("LIEN-B").join("") && a.text.split("LIEN-A").join("") === b.text.split("LIEN-B").join("");
    });
    t("objet_sans_lien_ni_adresse", function () {
      return ["texte", "neutre"].every(function (o) { var s = M.buildEmail(M.CLIENTS[0], CAMPAGNE, "https://x.exemple.test/c/1", { objet: o }).subject; return !/https?:|@/.test(s); });
    });
    t("objet_neutre_sans_mot_sante", function () {
      return !/sant[ée]|psycho/i.test(M.buildEmail(M.CLIENTS[0], CAMPAGNE, "l", { objet: "neutre" }).subject);
    });
    t("nom_client_et_campagne_echappes", function () {
      var c = { nom: '<img src=x onerror="alert(1)">', couleur: "#000000", logo: null };
      var d = doc(M.buildEmail(c, { nom: "<b>X</b>", debut: CAMPAGNE.debut, fin: CAMPAGNE.fin }, "l").html);
      return !d.querySelector("b") && !d.querySelector('[data-part="logo"] img');
    });
    t("couleur_invalide_ignoree", function () { return M.theme("red;background:url(x)").primary === "#296DA8"; });
    t("periode_debut_avant_fin", function () { return CAMPAGNE.debut <= CAMPAGNE.fin && M.frDate("2026-12-01") === "01/12/2026"; });

    var ko = results.filter(function (r) { return !r.ok; });
    console.log("Tests : " + (results.length - ko.length) + " OK / " + ko.length + " KO");
    results.forEach(function (r) { console.log((r.ok ? "OK  " : "KO  ") + r.nom); });
    var box = document.getElementById("tests-box");
    if (box) {
      box.innerHTML = '<div class="tests ' + (ko.length ? "ko" : "ok") + '">Tests : ' + (results.length - ko.length) + " OK / " + ko.length + " KO" +
        (ko.length ? "<ul>" + ko.map(function (r) { return "<li>" + window.Mock.esc(r.nom) + "</li>"; }).join("") + "</ul>" : "") + "</div>";
    }
    return { ok: results.length - ko.length, ko: ko.length, details: results };
  };
})();
