/* Maquette — e-mails de la plateforme. Données 100 % fictives. */
(function () {
  "use strict";

  var YODAN_BRAND = { id: "yodan", nom: "YODAN", type: "Équipe YODAN", couleur: "#296DA8", logo: "logo-yodan.png" };
  var CLIENTS = [
    { id: "kanan", nom: "Kanan Industries", type: "Entreprise", couleur: "#1F7A4D", logo: "logo-kanan.svg" },
    { id: "ebene", nom: "Mutuelle Ébène Santé", type: "Mutuelle", couleur: "#6B3FA0", logo: "logo-ebene.svg" },
    { id: "sans-logo", nom: "Société Lagune Services", type: "Entreprise", couleur: null, logo: null },
    { id: "clair", nom: "Coopérative Soleil d'Or", type: "Mutuelle", couleur: "#F2C230", logo: null },
  ];
  var YODAN = "#296DA8";

  /* Fictif : contexte commun à tous les e-mails. */
  var CTX = {
    campagne: { nom: "Bien-être au travail 2026", debut: "2026-12-01", fin: "2026-12-15" },
    envoi: "2026-12-10",
    lienCampagne: "https://plateforme.exemple.test/c/9f3a2b7e",
    lienResultat: "https://plateforme.exemple.test/r/Qm4tZ8wLx2",
    lienConnexion: "https://plateforme.exemple.test/connexion",
    code: "482913",
    codeMinutes: 10,
    resultatJours: 14,
    motDePasse: "Kp7-wQ2m-9Lr",
  };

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
  function addDays(iso, n) { var d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function spaced(code) { return code.slice(0, 3) + " " + code.slice(3); }

  /*
   * Définition de chaque e-mail. brand : "client" (couleurs + logo du client), "compte" (client, ou YODAN
   * pour un compte de l'équipe YODAN), "yodan" (toujours YODAN). Les textes sont échappés au rendu.
   */
  var EMAILS = [
    {
      id: "invitation", nom: "Invitation", pour: "Participant", brand: "client",
      build: function (c, x) {
        return {
          subject: "Réalisez votre Bilan de Santé Psychologique !",
          title: "Réalisez votre Bilan de Santé Psychologique !",
          campagne: true,
          blocks: [
            { p: "Nous vous invitons à prendre quelques minutes pour faire le point sur votre santé psychologique et votre bien-être." },
            { p: "👉 Cliquez ici pour réaliser votre bilan :" },
            { button: "Réaliser mon bilan", url: x.lienCampagne },
            { p: "🔒 Votre démarche est personnelle et confidentielle.", strong: true },
            { p: "Prendre soin de soi, c'est aussi prendre soin de sa santé mentale." },
            { p: "Merci pour votre participation !", strong: true, dark: true },
          ],
        };
      },
    },
    {
      id: "relance", nom: "Relance", pour: "Participant", brand: "client",
      build: function (c, x) {
        return {
          subject: "Rappel : votre Bilan de Santé Psychologique vous attend",
          title: "Il est encore temps de réaliser votre bilan !",
          campagne: true,
          blocks: [
            { p: "Vous avez été invité(e) à faire le point sur votre santé psychologique et votre bien-être. Quelques minutes suffisent." },
            { highlight: "La campagne se termine le " + frDate(x.campagne.fin) + "." },
            { button: "Réaliser mon bilan", url: x.lienCampagne },
            { p: "🔒 Votre démarche est personnelle et confidentielle.", strong: true },
            { small: "Si vous avez déjà réalisé votre bilan, vous pouvez ignorer ce message." },
          ],
        };
      },
    },
    {
      id: "otp", nom: "Code de vérification", pour: "Participant · comptes", brand: "compte",
      build: function (c, x) {
        return {
          subject: "Votre code de vérification",
          title: "Votre code de vérification",
          blocks: [
            { p: "Saisissez ce code sur la page où il vous a été demandé :" },
            { code: spaced(x.code) },
            { p: "Il est valable " + x.codeMinutes + " minutes et ne peut servir qu'une seule fois." },
            { small: "Vous n'êtes pas à l'origine de cette demande ? Ignorez ce message : personne ne peut accéder à votre espace sans ce code. Nous ne vous demanderons jamais ce code par téléphone, SMS ou WhatsApp." },
          ],
        };
      },
    },
    {
      id: "resultat", nom: "Résultat disponible", pour: "Participant", brand: "client",
      build: function (c, x) {
        return {
          subject: "Un document vous attend",
          title: "Un document confidentiel vous attend",
          blocks: [
            { p: "Un document vous concernant est disponible sur la plateforme sécurisée." },
            { p: "Pour le consulter, ouvrez le lien ci-dessous, puis saisissez le code de vérification que vous recevrez par e-mail." },
            { button: "Ouvrir le lien sécurisé", url: x.lienResultat },
            { highlight: "Ce lien est personnel et valable jusqu'au " + frDate(addDays(x.envoi, x.resultatJours)) + ". Ne le transférez pas." },
            { small: "Pour protéger votre confidentialité, aucune information vous concernant ne figure dans cet e-mail." },
          ],
        };
      },
    },
    {
      id: "acces", nom: "Accès à la plateforme", pour: "Comptes client · équipe YODAN", brand: "compte",
      build: function (c, x) {
        return {
          subject: "Votre accès à la plateforme YODAN",
          title: "Bienvenue sur la plateforme YODAN",
          blocks: [
            { p: c.id === "yodan" ? "Un accès à la plateforme YODAN vous a été ouvert." : "Un accès à la plateforme YODAN vous a été ouvert pour " + c.nom + "." },
            { label: "Votre mot de passe temporaire", code: x.motDePasse },
            { p: "À la première connexion, vous choisirez votre mot de passe personnel, puis vous confirmerez avec un code reçu par e-mail." },
            { button: "Se connecter", url: x.lienConnexion },
            { small: "Ne communiquez jamais ce mot de passe. Si vous n'attendiez pas cet accès, ignorez ce message et prévenez votre administrateur." },
          ],
        };
      },
    },
    {
      id: "psychologue", nom: "Invitation psychologue", pour: "Psychologue", brand: "yodan",
      build: function (c, x) {
        return {
          subject: "Invitation : votre espace psychologue YODAN",
          title: "Bienvenue dans votre espace psychologue",
          blocks: [
            { p: "Un espace psychologue vous a été ouvert sur la plateforme YODAN. Vous y retrouverez les entretiens qui vous sont confiés." },
            { label: "Votre mot de passe temporaire", code: x.motDePasse },
            { p: "À la première connexion, vous choisirez votre mot de passe personnel, puis vous confirmerez avec un code reçu par e-mail." },
            { button: "Accéder à mon espace", url: x.lienConnexion },
            { small: "Pour des raisons de confidentialité, aucune information sur les participants ne figure dans nos e-mails : tout se consulte dans votre espace sécurisé." },
          ],
        };
      },
    },
  ];

  function brandFor(email, client) {
    return email.brand === "yodan" ? YODAN_BRAND : client;
  }

  /** Construit le bloc HTML (styles en ligne, comme dans un vrai e-mail) et la version texte. */
  function buildEmail(emailId, client, ctx, opts) {
    opts = opts || {};
    ctx = ctx || CTX;
    var email = EMAILS.filter(function (e) { return e.id === emailId; })[0];
    var b = brandFor(email, client);
    var t = theme(b.couleur);
    var m = email.build(b, ctx);
    var images = opts.images !== false;
    var periode = "du " + frDate(ctx.campagne.debut) + " au " + frDate(ctx.campagne.fin);

    var logo = b.logo && images
      ? '<img src="' + esc(b.logo) + '" alt="' + esc(b.nom) + '" height="44" style="display:block;height:44px;max-width:220px;border:0">'
      : '<span style="font-family:Arial,sans-serif;font-size:18px;font-weight:700;color:' + t.ink + '">' + esc(b.nom) + "</span>";

    var body = m.blocks.map(function (k) {
      if (k.button) {
        return '<p style="margin:0 0 8px"><a data-part="bouton" href="' + esc(k.url) + '" style="display:inline-block;background:' + t.primary + ";color:" + t.onPrimary + ';font-weight:700;padding:12px 22px;border-radius:4px;text-decoration:none">' + esc(k.button) + "</a></p>" +
          '<p style="margin:0 0 18px;font-size:12px;color:#576671;word-break:break-all">Si le bouton ne fonctionne pas, copiez ce lien&nbsp;: <span data-part="lien">' + esc(k.url) + "</span></p>";
      }
      if (k.code) {
        return '<div data-part="code" style="margin:0 0 16px;text-align:center;background:' + t.soft + ';border-radius:6px;padding:14px">' +
          (k.label ? '<div style="font-size:13px;color:#576671;margin-bottom:4px">' + esc(k.label) + "</div>" : "") +
          '<div style="font-family:Consolas,monospace;font-size:28px;font-weight:700;letter-spacing:4px;color:' + t.ink + '">' + esc(k.code) + "</div></div>";
      }
      if (k.highlight) {
        return '<p style="margin:0 0 16px;border-left:4px solid ' + t.primary + ";background:" + t.soft + ';padding:8px 12px;border-radius:4px">' + esc(k.highlight) + "</p>";
      }
      if (k.small) { return '<p style="margin:16px 0 0;font-size:12px;color:#576671">' + esc(k.small) + "</p>"; }
      var style = "margin:0 0 14px" + (k.strong ? ";font-weight:700" : "") + (k.dark ? ";color:#002C4C" : "");
      return '<p style="' + style + '">' + esc(k.p) + "</p>";
    }).join("");

    var html =
      '<div style="max-width:560px;margin:0 auto;font-family:Arial,sans-serif;color:#2F3E4C;font-size:15px;line-height:1.55">' +
        '<div style="background:#ffffff;border-radius:8px;overflow:hidden;border-top:5px solid ' + t.primary + '">' +
          '<div style="padding:20px 24px;border-bottom:1px solid #E6EBF2" data-part="logo">' + logo + "</div>" +
          '<div style="padding:24px">' +
            '<h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#002C4C">' + esc(m.title) + "</h1>" +
            (m.campagne
              ? '<div data-part="campagne" style="background:' + t.soft + ";border-left:4px solid " + t.primary + ';border-radius:4px;padding:10px 14px;margin:0 0 18px;font-size:14px">' +
                  '<div style="color:' + t.ink + ';font-weight:700">' + esc(ctx.campagne.nom) + "</div>" +
                  '<div style="color:#576671">Proposée par ' + esc(b.nom) + " · ouverte " + esc(periode) + "</div></div>"
              : "") +
            body +
          "</div>" +
        "</div>" +
      "</div>";

    var text = [m.title, ""].concat(m.campagne ? [ctx.campagne.nom + " — " + b.nom, "Campagne ouverte " + periode, ""] : [])
      .concat(m.blocks.map(function (k) {
        if (k.button) { return k.button + " : " + k.url; }
        if (k.code) { return (k.label ? k.label + " : " : "") + k.code; }
        return k.p || k.highlight || k.small;
      }).join("\n\n")).join("\n");

    return { subject: m.subject, html: html, text: text, theme: t, brand: b };
  }

  var NOTES = {
    _commun:
      "<h2>Modèle commun</h2><ul>" +
      "<li>Même bloc pour tous les e-mails : bandeau couleur, logo, titre, texte, bouton + lien de secours.</li>" +
      "<li><strong>Couleurs et logo du client</strong> pour les e-mails des participants ; YODAN pour l'équipe YODAN et les psychologues.</li>" +
      "<li>Sans logo (ou images bloquées) : nom du client en texte.</li>" +
      "<li>Aucune donnée de santé ni nom de participant dans les objets et les corps (ISO 27799).</li></ul>",
    invitation:
      "<h2>Invitation</h2><ul><li>Texte fourni, avec campagne et période.</li></ul>" +
      "<h2>Questions à valider</h2><ul>" +
      "<li><strong>Objet</strong> : « Réalisez votre Bilan de Santé Psychologique ! » s'affiche sur l'écran verrouillé. Alternative neutre : « Kanan Industries — Bien-être au travail 2026 : votre invitation ».</li>" +
      "<li>Émojis 👉 🔒 gardés ? (rendu inégal sur Outlook de bureau)</li>" +
      "<li>Remettre la mention « un code de vérification vous sera demandé » ?</li></ul>",
    relance:
      "<h2>Relance</h2><ul><li>Même ton que l'invitation ; met en avant la <strong>date de fin</strong>.</li>" +
      "<li>Phrase « si vous avez déjà réalisé votre bilan… » par sécurité.</li></ul>" +
      "<h2>Questions à valider</h2><ul><li>Objet : même question que pour l'invitation (version neutre : « Rappel : Bien-être au travail 2026 »).</li></ul>",
    otp:
      "<h2>Code de vérification</h2><ul><li>Code en gros, espacé (482 913), facile à recopier sur mobile.</li>" +
      "<li>Durée de validité (10 min) et usage unique.</li>" +
      "<li>Mise en garde contre l'hameçonnage : on ne demande jamais le code par téléphone.</li>" +
      "<li>Aux couleurs du client pour un participant ou un compte client ; YODAN pour l'équipe YODAN (choisir « YODAN » dans la liste).</li></ul>" +
      "<h2>Questions à valider</h2><ul><li>Mettre le code dans l'objet (« 482913 est votre code ») ? Plus rapide sur mobile, mais visible sur l'écran verrouillé : <em>non recommandé</em>.</li></ul>",
    resultat:
      "<h2>Résultat disponible</h2><ul><li>Objet et texte <strong>neutres</strong> : ni « résultat », ni « bilan » (le contenu peut être sensible).</li>" +
      "<li>Date limite du lien (14 jours) écrite en clair.</li>" +
      "<li>Rappel que le code sera demandé à l'ouverture.</li></ul>",
    acces:
      "<h2>Accès à la plateforme</h2><ul><li>Pour les comptes d'un client (superviseurs, assistante sociale…) et de l'équipe YODAN.</li>" +
      "<li>Mot de passe temporaire mis en évidence, étapes de la première connexion expliquées.</li></ul>" +
      "<h2>Question sécurité <span class='badge'>adaptable</span></h2><ul>" +
      "<li>Envoyer un mot de passe par e-mail est risqué : s'il est transféré ou si la boîte est piratée, l'accès l'est aussi.</li>" +
      "<li><strong>Option 1 (actuelle)</strong> : mot de passe temporaire, changé à la 1<sup>re</sup> connexion + code. Simple.</li>" +
      "<li><strong>Option 2</strong> : lien d'activation valable 48 h, la personne choisit son mot de passe. Plus sûr, un peu plus de code.</li></ul>",
    psychologue:
      "<h2>Invitation psychologue</h2><ul><li>Toujours aux couleurs YODAN (le psychologue travaille pour YODAN, pas pour le client).</li>" +
      "<li>Rappelle qu'aucune donnée de participant n'est envoyée par e-mail.</li></ul>" +
      "<h2>Question sécurité <span class='badge'>adaptable</span></h2><ul><li>Même choix que pour « Accès à la plateforme » (mot de passe temporaire ou lien d'activation).</li></ul>",
  };

  window.Mock = { CLIENTS: CLIENTS, YODAN_BRAND: YODAN_BRAND, EMAILS: EMAILS, CTX: CTX, theme: theme, contrast: contrast, buildEmail: buildEmail, esc: esc, frDate: frDate, addDays: addDays };

  var state = { email: "invitation", client: CLIENTS[0], device: "pc" };
  var $ = function (id) { return document.getElementById(id); };

  function render() {
    var mail = buildEmail(state.email, state.client, CTX);
    var email = EMAILS.filter(function (e) { return e.id === state.email; })[0];
    $("subject").innerHTML = "Objet : <strong>" + esc(mail.subject) + "</strong> · De : " + esc(mail.brand.nom) + " via YODAN · Pour : " + esc(email.pour);
    $("mail").innerHTML = mail.html;
    $("device").className = "device " + state.device;
    $("notes-body").innerHTML = NOTES[state.email] + NOTES._commun;
    document.querySelectorAll("#tabs button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.email === state.email)); });
  }

  document.addEventListener("DOMContentLoaded", function () {
    $("tabs").innerHTML = EMAILS.map(function (e) {
      return '<button type="button" data-email="' + e.id + '" aria-pressed="false">' + esc(e.nom) + "<small>" + esc(e.pour) + "</small></button>";
    }).join("");
    $("tabs").addEventListener("click", function (ev) {
      var b = ev.target.closest("button"); if (b) { state.email = b.dataset.email; render(); }
    });
    $("client-select").innerHTML = CLIENTS.concat([YODAN_BRAND]).map(function (c) {
      return '<option value="' + c.id + '">' + esc(c.nom) + " (" + c.type + (c.logo ? "" : ", sans logo") + ")</option>";
    }).join("");
    $("client-select").addEventListener("change", function (e) {
      state.client = CLIENTS.concat([YODAN_BRAND]).filter(function (c) { return c.id === e.target.value; })[0]; render();
    });
    document.querySelectorAll("[data-device]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.device = b.dataset.device;
        document.querySelectorAll("[data-device]").forEach(function (o) { var on = o === b; o.classList.toggle("on", on); o.setAttribute("aria-pressed", String(on)); });
        render();
      });
    });
    $("notes-toggle").addEventListener("click", function () {
      var hidden = !$("notes").hidden;
      $("notes").hidden = hidden;
      $("layout").classList.toggle("with-notes", !hidden);
      this.setAttribute("aria-pressed", String(!hidden));
    });
    render();
    if (window.runTests) { window.runTests(); }
  });
})();
