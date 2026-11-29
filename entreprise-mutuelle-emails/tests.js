/* Tests de cohérence — lancés avec index.html?tests=1 (ou window.runTests(true)). */
(function () {
  "use strict";

  window.runTests = function (force) {
    if (!force && !/[?&]tests=1/.test(location.search)) { return null; }
    var M = window.Mock, results = [];
    var IDS = M.EMAILS.map(function (e) { return e.id; });
    var TOUS = M.CLIENTS.concat([M.YODAN_BRAND]);
    function t(nom, fn) {
      try { results.push({ nom: nom, ok: fn() === true }); } catch (e) { results.push({ nom: nom + " (" + e.message + ")", ok: false }); }
    }
    function doc(html) { var d = document.createElement("div"); d.innerHTML = html; return d; }
    function each(fn) { return IDS.every(function (id) { return TOUS.every(function (c) { return fn(id, c, M.buildEmail(id, c)); }); }); }

    t("bouton_lisible_sur_couleur_du_client", function () {
      return TOUS.every(function (c) { var th = M.theme(c.couleur); return M.contrast(th.primary, th.onPrimary) >= 4.5 && M.contrast(th.ink, "#ffffff") >= 4.5; });
    });
    t("client_sans_couleur_prend_la_couleur_yodan", function () { return M.theme(null).primary === "#296DA8"; });
    t("couleur_invalide_ignoree", function () { return M.theme("red;background:url(x)").primary === "#296DA8"; });

    t("chaque_email_a_un_objet_un_titre_et_un_logo_ou_nom", function () {
      return each(function (id, c, m) {
        var d = doc(m.html), part = d.querySelector('[data-part="logo"]');
        return m.subject.length > 0 && !!d.querySelector("h1") && (!!part.querySelector("img") || part.textContent === m.brand.nom);
      });
    });
    t("sans_logo_ou_images_bloquees_nom_en_texte", function () {
      var a = M.buildEmail("invitation", M.CLIENTS[2]), b = M.buildEmail("invitation", M.CLIENTS[0], null, { images: false });
      return [[a, M.CLIENTS[2]], [b, M.CLIENTS[0]]].every(function (p) {
        var part = doc(p[0].html).querySelector('[data-part="logo"]');
        return !part.querySelector("img") && part.textContent === p[1].nom;
      });
    });
    t("emails_participant_aux_couleurs_du_client", function () {
      return ["invitation", "relance", "resultat"].every(function (id) { return M.buildEmail(id, M.CLIENTS[1]).brand === M.CLIENTS[1]; });
    });
    t("psychologue_toujours_aux_couleurs_yodan", function () {
      return TOUS.every(function (c) { return M.buildEmail("psychologue", c).brand === M.YODAN_BRAND; });
    });
    t("bouton_et_lien_de_secours_identiques", function () {
      return each(function (id, c, m) {
        var d = doc(m.html), btn = d.querySelector('[data-part="bouton"]'), lien = d.querySelector('[data-part="lien"]');
        return !btn || (!!lien && btn.getAttribute("href") === lien.textContent && m.text.indexOf(lien.textContent) >= 0);
      });
    });
    t("campagne_et_periode_dans_invitation_et_relance", function () {
      return ["invitation", "relance"].every(function (id) {
        var m = M.buildEmail(id, M.CLIENTS[0]), bloc = doc(m.html).querySelector('[data-part="campagne"]').textContent;
        return [bloc, m.text].every(function (s) { return s.indexOf(M.CTX.campagne.nom) >= 0 && s.indexOf("du 01/12/2026 au 15/12/2026") >= 0; });
      });
    });
    t("relance_affiche_la_date_de_fin", function () { return M.buildEmail("relance", M.CLIENTS[0]).text.indexOf("15/12/2026") >= 0; });
    t("resultat_lien_valable_14_jours", function () {
      return M.buildEmail("resultat", M.CLIENTS[0]).text.indexOf("jusqu'au " + M.frDate(M.addDays(M.CTX.envoi, 14))) >= 0 && M.addDays("2026-12-25", 14) === "2027-01-08";
    });
    t("otp_code_affiche_et_duree", function () {
      var m = M.buildEmail("otp", M.CLIENTS[0]);
      return doc(m.html).querySelector('[data-part="code"]').textContent.replace(/\s/g, "") === M.CTX.code && m.text.indexOf("10 minutes") >= 0;
    });
    t("secret_jamais_dans_objet", function () {
      return each(function (id, c, m) { return m.subject.indexOf(M.CTX.code) < 0 && m.subject.indexOf(M.CTX.motDePasse) < 0 && !/https?:|@/.test(m.subject); });
    });
    t("secret_uniquement_dans_son_email", function () {
      return each(function (id, c, m) {
        var aCode = m.html.indexOf("482") >= 0, aMdp = m.html.indexOf(M.CTX.motDePasse) >= 0;
        return aCode === (id === "otp") && aMdp === (id === "acces" || id === "psychologue");
      });
    });
    t("resultat_otp_acces_objet_sans_mot_sante", function () {
      return ["otp", "resultat", "acces"].every(function (id) { return !/sant[ée]|psycho|bilan|r[ée]sultat/i.test(M.buildEmail(id, M.CLIENTS[0]).subject); });
    });
    t("aucune_donnee_de_sante_individuelle", function () {
      return each(function (id, c, m) { return !/score|niveau de|risque|diagnostic|IMC|d[ée]pression|anxi[ée]t[ée]/i.test(m.text); });
    });
    t("contenu_identique_pour_tous_sauf_le_lien", function () {
      var a = Object.assign({}, M.CTX, { lienCampagne: "LIEN-A" }), b = Object.assign({}, M.CTX, { lienCampagne: "LIEN-B" });
      var ma = M.buildEmail("invitation", M.CLIENTS[0], a), mb = M.buildEmail("invitation", M.CLIENTS[0], b);
      return ma.subject === mb.subject && ma.html.split("LIEN-A").join("") === mb.html.split("LIEN-B").join("");
    });
    t("nom_client_et_campagne_echappes", function () {
      var c = { id: "x", nom: '<img src=x onerror="alert(1)">', couleur: "#000000", logo: null };
      var ctx = Object.assign({}, M.CTX, { campagne: { nom: "<b>X</b>", debut: "2026-12-01", fin: "2026-12-15" } });
      return IDS.every(function (id) { var d = doc(M.buildEmail(id, c, ctx).html); return !d.querySelector("b") && !d.querySelector("img[onerror]"); });
    });
    t("periode_debut_avant_fin", function () { return M.CTX.campagne.debut <= M.CTX.campagne.fin && M.CTX.envoi <= M.CTX.campagne.fin; });

    var ko = results.filter(function (r) { return !r.ok; });
    console.log("Tests : " + (results.length - ko.length) + " OK / " + ko.length + " KO");
    results.forEach(function (r) { console.log((r.ok ? "OK  " : "KO  ") + r.nom); });
    var box = document.getElementById("tests-box");
    if (box) {
      box.innerHTML = '<div class="tests ' + (ko.length ? "ko" : "ok") + '">Tests : ' + (results.length - ko.length) + " OK / " + ko.length + " KO" +
        (ko.length ? "<ul>" + ko.map(function (r) { return "<li>" + M.esc(r.nom) + "</li>"; }).join("") + "</ul>" : "") + "</div>";
    }
    return { ok: results.length - ko.length, ko: ko.length, details: results };
  };
})();
