/* Maquette — e-mail d'invitation participant. Données 100 % fictives. */
(function () {
  "use strict";

  var CLIENTS = [
    { id: "kanan", nom: "Kanan Industries", type: "Entreprise", couleur: "#1F7A4D", logo: "logo-kanan.svg" },
    { id: "ebene", nom: "Mutuelle Ébène Santé", type: "Mutuelle", couleur: "#6B3FA0", logo: "logo-ebene.svg" },
    { id: "sans-logo", nom: "Société Lagune Services", type: "Entreprise", couleur: null, logo: null },
    { id: "clair", nom: "Coopérative Soleil d'Or", type: "Mutuelle", couleur: "#F2C230", logo: null },
  ];
  var YODAN = "#296DA8";

  /* Même calcul que App\Support\Theme : texte lisible (contraste ≥ 4,5) sur la couleur du client. */
  function rgb(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }); }
  function toHex(a) { return "#" + a.map(function (v) { return ("0" + Math.round(Math.max(0, Math.min(255, v))).toString(16)).slice(-2); }).join(""); }
  function lum(hex) {
    var c = rgb(hex).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function theme(hex) {
    var primary = /^#[0-9a-f]{6}$/i.test(hex || "") ? hex : YODAN;
    var on = ["#ffffff", "#002C4C", "#000000"].filter(function (t) { return contrast(primary, t) >= 4.5; })[0] || "#000000";
    var ink = primary;
    for (var f = 0.05; contrast(ink, "#ffffff") < 4.5 && f < 1; f += 0.05) {
      ink = toHex(rgb(primary).map(function (v) { return v * (1 - f); }));
    }
    var soft = toHex(rgb(primary).map(function (v) { return v + (255 - v) * 0.88; }));
    return { primary: primary, onPrimary: on, ink: ink, soft: soft };
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function frDate(iso) { var p = (iso || "").split("-"); return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : ""; }

  /**
   * Construit l'e-mail. Le seul élément propre au participant est le lien : le texte est identique pour tous
   * (aucune donnée personnelle ni de santé dans l'e-mail).
   */
  function buildEmail(client, campagne, lien, opts) {
    opts = opts || {};
    var t = theme(client.couleur);
    var periode = "du " + frDate(campagne.debut) + " au " + frDate(campagne.fin);
    var subject = opts.objet === "neutre"
      ? client.nom + " — " + campagne.nom + " : votre invitation"
      : "Réalisez votre Bilan de Santé Psychologique !";
    var preheader = "Prenez quelques minutes pour faire le point. Campagne ouverte " + periode + ".";
    var images = opts.images !== false;

    var logo = client.logo && images
      ? '<img src="' + esc(client.logo) + '" alt="' + esc(client.nom) + '" height="44" style="display:block;height:44px;max-width:220px;border:0">'
      : '<span style="font-family:Arial,sans-serif;font-size:18px;font-weight:700;color:' + t.ink + '">' + esc(client.nom) + "</span>";

    var html =
      '<div style="max-width:560px;margin:0 auto;font-family:Arial,sans-serif;color:#2F3E4C;font-size:15px;line-height:1.55">' +
        '<div style="display:none;max-height:0;overflow:hidden">' + esc(preheader) + "</div>" +
        '<div style="background:#ffffff;border-radius:8px;overflow:hidden;border-top:5px solid ' + t.primary + '">' +
          '<div style="padding:20px 24px;border-bottom:1px solid #E6EBF2" data-part="logo">' + logo + "</div>" +
          '<div style="padding:24px">' +
            '<h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#002C4C">Réalisez votre Bilan de Santé Psychologique&nbsp;!</h1>' +
            '<div data-part="campagne" style="background:' + t.soft + ';border-left:4px solid ' + t.primary + ';border-radius:4px;padding:10px 14px;margin:0 0 18px;font-size:14px">' +
              '<div style="color:' + t.ink + ';font-weight:700">' + esc(campagne.nom) + "</div>" +
              '<div style="color:#576671">Proposée par ' + esc(client.nom) + " · ouverte " + esc(periode) + "</div>" +
            "</div>" +
            "<p style=\"margin:0 0 14px\">Nous vous invitons à prendre quelques minutes pour faire le point sur votre santé psychologique et votre bien-être.</p>" +
            '<p style="margin:0 0 10px">👉 Cliquez ici pour réaliser votre bilan&nbsp;:</p>' +
            '<p style="margin:0 0 8px"><a data-part="bouton" href="' + esc(lien) + '" style="display:inline-block;background:' + t.primary + ";color:" + t.onPrimary + ';font-weight:700;padding:12px 22px;border-radius:4px;text-decoration:none">Réaliser mon bilan</a></p>' +
            '<p style="margin:0 0 18px;font-size:12px;color:#576671;word-break:break-all">Si le bouton ne fonctionne pas, copiez ce lien&nbsp;: ' + esc(lien) + "</p>" +
            '<p style="margin:0 0 14px">🔒 <strong>Votre démarche est personnelle et confidentielle.</strong></p>' +
            '<p style="margin:0 0 14px">Prendre soin de soi, c\'est aussi prendre soin de sa santé mentale.</p>' +
            '<p style="margin:0;font-weight:700;color:#002C4C">Merci pour votre participation&nbsp;!</p>' +
          "</div>" +
        "</div>" +
      "</div>";

    var text = [
      client.nom + " — " + campagne.nom,
      "Campagne ouverte " + periode,
      "",
      "Réalisez votre Bilan de Santé Psychologique !",
      "",
      "Nous vous invitons à prendre quelques minutes pour faire le point sur votre santé psychologique et votre bien-être.",
      "",
      "Cliquez ici pour réaliser votre bilan :",
      lien,
      "",
      "Votre démarche est personnelle et confidentielle.",
      "",
      "Prendre soin de soi, c'est aussi prendre soin de sa santé mentale.",
      "",
      "Merci pour votre participation !",
    ].join("\n");

    return { subject: subject, preheader: preheader, html: html, text: text, theme: t };
  }

  var NOTES =
    "<h2>Ce que montre l'écran</h2><ul>" +
    "<li>L'e-mail reçu par chaque participant à la création de la campagne, avec le <strong>texte fourni</strong>.</li>" +
    "<li>En-tête : <strong>logo du client</strong> (ou son nom en texte s'il n'a pas de logo / si les images sont bloquées).</li>" +
    "<li>Encadré : <strong>nom de la campagne</strong>, client et <strong>période</strong>, aux couleurs du client (même calcul de contraste que l'application).</li>" +
    "<li>Le lien est un bouton + l'adresse en clair en secours.</li></ul>" +
    "<h2>Confidentialité</h2><ul>" +
    "<li>Le texte est <strong>identique pour tous</strong> : seul le lien change. Aucun nom, score ni donnée de santé individuelle.</li>" +
    "<li>Le lien ne contient aucune donnée personnelle (lien de campagne existant).</li></ul>" +
    "<h2>Questions à valider</h2><ul>" +
    "<li><strong>Objet</strong> : A « Réalisez votre Bilan de Santé Psychologique ! » ou B neutre « Client — Campagne : votre invitation » ? L'objet s'affiche sur l'écran verrouillé du téléphone et dans les messageries partagées : B est plus discret (règle ISO 27799 : pas de mention de santé visible dans les notifications).</li>" +
    "<li><strong>Logo dans l'e-mail</strong> : image hébergée (bloquée par défaut dans Outlook) ou image intégrée à l'e-mail (toujours visible, e-mail un peu plus lourd) ?</li>" +
    "<li><strong>Émojis</strong> 👉 🔒 : gardés ? Ils s'affichent mal sur certains Outlook de bureau.</li>" +
    "<li>Libellé du bouton : « Réaliser mon bilan » ?</li>" +
    "<li>Même modèle pour l'e-mail de <strong>relance</strong> (avec « Rappel » dans l'objet) ?</li></ul>";

  window.Mock = { CLIENTS: CLIENTS, theme: theme, contrast: contrast, buildEmail: buildEmail, esc: esc, frDate: frDate };

  var state = { client: CLIENTS[0], device: "pc" };
  var $ = function (id) { return document.getElementById(id); };
  var LIEN = "https://plateforme.exemple.test/c/9f3a2b7e";

  var CAMPAGNE = { nom: "Bien-être au travail 2026", debut: "2026-12-01", fin: "2026-12-15" };

  function render() {
    $("mail").innerHTML = buildEmail(state.client, CAMPAGNE, LIEN).html;
    $("device").className = "device " + state.device;
  }

  function toggle(attr, key) {
    document.querySelectorAll("[data-" + attr + "]").forEach(function (b) {
      b.addEventListener("click", function () {
        state[key] = b.getAttribute("data-" + attr);
        document.querySelectorAll("[data-" + attr + "]").forEach(function (o) {
          var on = o === b; o.classList.toggle("on", on); o.setAttribute("aria-pressed", String(on));
        });
        render();
      });
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    $("client-select").innerHTML = CLIENTS.map(function (c) {
      return '<option value="' + c.id + '">' + esc(c.nom) + " (" + c.type + (c.logo ? "" : ", sans logo") + ")</option>";
    }).join("");
    $("client-select").addEventListener("change", function (e) {
      state.client = CLIENTS.filter(function (c) { return c.id === e.target.value; })[0]; render();
    });
    toggle("device", "device");
    $("notes-toggle").addEventListener("click", function () {
      var hidden = !$("notes").hidden;
      $("notes").hidden = hidden;
      $("layout").classList.toggle("with-notes", !hidden);
      this.setAttribute("aria-pressed", String(!hidden));
    });
    $("notes-body").innerHTML = NOTES;
    render();
    if (window.runTests) { window.runTests(); }
  });
})();
