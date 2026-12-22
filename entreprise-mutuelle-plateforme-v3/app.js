/*
 * Maquette Plateforme Entreprise & Mutuelle — interface.
 * Les écrans n'affichent que ce que renvoient les fonctions de data.js (mêmes règles que les tests).
 * Données 100 % fictives.
 */
"use strict";

(function () {
  const E = window.EM, TX = window.EM_TEXTES, NOTES = window.EM_NOTES;
  const S = {
    db: null, now: E.NOW0, accountId: null, mode: "login", screen: null, params: {}, device: "pc", notes: true,
    login: { step: "cred" }, part: { step: "done" }, flash: null, modal: null, blobs: {},
    ui: { cl: {}, kf: {}, pf: {}, care: { state: "ACTIVE" }, hist: {}, val: {}, dash: {}, psy: {}, itw: {}, extraGroups: [] }, share: null,
  };
  const LOGO_YODAN = "logo-yodan.png?v=1";

  /* ---------- Utilitaires ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const me = () => (S.accountId ? E.byId(S.db.accounts, S.accountId) : null);
  const client = (id) => E.byId(S.db.clients, id);
  const camp = (id) => E.byId(S.db.campaigns, id);
  const unitName = (clientId, unitId) => E.unitOf(S.db, clientId, unitId)?.nom || "—";
  const zoneBadge = (z, txt) => `<span class="badge ${z}">${esc(txt || E.ZONE[z].libelle)}</span>`;
  const opt = (v, label, sel) => `<option value="${esc(v)}"${String(sel ?? "") === String(v) ? " selected" : ""}>${esc(label)}</option>`;
  /* Étiquette mobile : coupure possible après « / » (ex. « Région/​entreprise »), via une espace sans chasse. */
  const td = (label, content, cls = "") => `<td data-label="${esc(String(label).replace(/\//g, "/\u200B"))}"${cls ? ` class="${cls}"` : ""}>${content}</td>`;
  const plural = (n, w, many = "") => `${n} ${n > 1 ? many || `${w}s` : w}`;
  const itwBadge = (st) => `<span class="badge ${st === "VALIDE" ? "VERT" : st === "BROUILLON" ? "info" : "ORANGE"}">${E.INTERVIEW[st]}</span>`;
  const statusBadge = (st) => `<span class="badge ${st === "EN_COURS" ? "VERT" : st === "A_VENIR" ? "info" : "off"}">${E.CAMPAIGN_STATUS[st]}</span>`;

  function download(name, text) {
    const blob = new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  /** E-mail simulé. `action` (optionnel) : bouton « lien » de l'e-mail, ex. ouvrir le lien sécurisé du rapport. */
  function pushMail(to, mail, action = null) {
    const box = $("#mailbox");
    const el = document.createElement("div");
    el.className = "mail";
    el.innerHTML = `<div class="h"><span>Boîte mail simulée · à ${esc(to)}</span><button type="button" aria-label="Fermer">×</button></div><strong>${esc(mail.objet)}</strong><div>${esc(mail.corps)}</div>${action ? `<button type="button" class="btn sm" style="margin-top:.4rem" data-act="${esc(action.act)}" ${Object.entries(action.data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")}>${esc(action.label)}</button>` : ""}`;
    el.querySelector("button").onclick = () => el.remove();
    box.prepend(el);
    setTimeout(() => el.remove(), action ? 60000 : 25000);
  }
  function toast(msg, err = false) {
    const el = document.createElement("div");
    el.className = `mail toast${err ? " err" : ""}`;
    el.setAttribute("role", err ? "alert" : "status");
    el.innerHTML = `<div class="h"><span>${err ? "Action refusée" : "Fait"}</span><button type="button" aria-label="Fermer">×</button></div>${esc(msg)}`;
    el.querySelector("button").onclick = () => el.remove();
    $("#mailbox").prepend(el);
    setTimeout(() => el.remove(), err ? 9000 : 4500);
  }
  function attempt(fn) {
    try { return fn(); } catch (e) { if (e.business) { toast(e.message, true); return undefined; } throw e; }
  }
  function log(action, target, clientId, onBehalf = false) { E.addLog(S.db, { at: S.now, actorId: S.accountId, clientId, action, target, onBehalf }); }

  /* ---------- Navigation ---------- */
  const HOME = { ADMIN_YODAN: "clients", PSYCHOLOGUE: "interviews", SUP_PRINCIPAL: "dashboard", SUP_SECONDAIRE: "dashboard", ADMIN_MUTUELLE: "accounts", ASSISTANTE_SOCIALE: "campaigns", VALIDATEUR: "validation" };
  const NAV = {
    ADMIN_YODAN: [["clients", "Clients"], ["psychologues", "Psychologues"], ["interviews", "Entretiens"], ["validation", "Validation"], ["care", "À prendre en charge"], ["history", "Historique"], ["team", "Équipe Yodan"]],
    PSYCHOLOGUE: [["interviews", "Mes entretiens"]],
    SUP_PRINCIPAL: [["dashboard", "Tableau de bord"]],
    SUP_SECONDAIRE: [["dashboard", "Tableau de bord"], ["validation", "Décisions"]],
    VALIDATEUR: [["validation", "Décisions"], ["campaigns", "Campagnes"]],
    ADMIN_MUTUELLE: [["accounts", "Comptes"], ["delais", "Délais par région/entreprise"], ["history", "Historique interne"]],
    ASSISTANTE_SOCIALE: [["campaigns", "Campagnes"]],
  };
  const NAV_PARENT = { clientForm: "clients", campaigns: "clients", campaignForm: "clients", campaign: "clients", interview: "interviews" };
  /** Menu du rôle ; superviseur principal : « Campagnes » seulement si l'option est activée pour son client (v1.6). */
  function navFor(a) { return a.role === "SUP_PRINCIPAL" && E.canAccess(a, "campaigns", S.db) ? [...NAV.SUP_PRINCIPAL, ["campaigns", "Campagnes"]] : NAV[a.role]; }
  /** Rôles client qui créent des campagnes pour leur propre organisation (sans voir la liste nominative). */
  const OWN_CAMPAIGNS = ["ASSISTANTE_SOCIALE", "VALIDATEUR", "SUP_PRINCIPAL"];

  function go(screen, params = {}) {
    const a = me();
    if (!E.canAccess(a, screen, S.db)) { toast("Écran non accessible pour ce rôle.", true); screen = HOME[a.role]; params = {}; }
    if (OWN_CAMPAIGNS.includes(a.role) && ["campaigns", "campaignForm"].includes(screen)) { params = { ...params, clientId: a.clientId }; }
    S.screen = screen; S.params = params; S.flash = null; S.modal = null;
    if (screen === "detail" || screen === "interview") {
      const r = E.byId(S.db.responses, params.responseId);
      if (r && E.canSeeResponse(S.db, a, r, S.now)) { log("Consultation d'un dossier individuel", r.pseudo, r.clientId); }
    }
    if (screen === "interview") { S.ui.itw = { responseId: params.responseId, errors: [], version: "COMPLET" }; }
    if (screen === "clientForm") { S.ui.cf = draftFromClient(params.clientId); }
    if (screen === "campaign") { S.ui.dash = { campaignId: params.campaignId }; S.ui.pf = {}; }
    if (screen === "dashboard") { S.ui.dash = { campaignId: latestCampaign(a.clientId)?.id || "" }; }
    render();
    window.scrollTo(0, 0);
  }
  function latestCampaign(clientId) { return S.db.campaigns.filter((k) => k.clientId === clientId && E.day(k.start) <= S.now).sort((x, y) => E.day(y.start) - E.day(x.start))[0]; }
  function loginAs(accountId) { S.accountId = accountId; S.mode = "app"; S.ui.pf = {}; S.ui.psy = {}; const a = me(); go(HOME[a.role]); }

  /* ---------- Thème ---------- */
  function currentTheme() {
    if (S.mode === "participant" && S.part.campaignId) { const c = client(camp(S.part.campaignId).clientId); return { ...E.theme(c.theme), logo: c.logo || LOGO_YODAN }; }
    if (S.mode === "share" && S.share) { const c = client(E.byId(S.db.responses, S.share.responseId).clientId); return { ...E.theme(c.theme), logo: c.logo || LOGO_YODAN }; }
    if (S.mode === "app" && me()?.clientId) { const c = client(me().clientId); return { ...E.theme(c.theme), logo: c.logo || LOGO_YODAN }; }
    return { ...E.theme("#296DA8"), logo: LOGO_YODAN };
  }
  function applyTheme() {
    const t = currentTheme(), app = $("#app");
    app.style.setProperty("--brand", t.primary); app.style.setProperty("--on-brand", t.onPrimary);
    app.style.setProperty("--brand-ink", t.ink); app.style.setProperty("--brand-soft", t.soft);
  }

  /* ================= Rendu principal ================= */
  function render() {
    syncMockBar();
    const app = $("#app");
    app.classList.toggle("compact", S.device === "mobile" || window.innerWidth < 700);
    let html;
    if (S.mode === "login") { html = viewLogin(); }
    else if (S.mode === "participant") { html = viewParticipant(); }
    else if (S.mode === "share") { html = viewShare(); }
    else { html = shell(viewScreen()); }
    const focus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.filter : null;
    const caret = focus ? document.activeElement.selectionStart : null;
    app.innerHTML = html;
    applyTheme();
    if (focus) { const el = app.querySelector(`[data-filter="${focus}"]`); if (el) { el.focus(); try { el.setSelectionRange(caret, caret); } catch (e) { /* select */ } } }
    renderModal();
    renderNotes();
    afterRender();
  }

  function shell(content) {
    const a = me();
    const c = a.clientId ? client(a.clientId) : null;
    const t = currentTheme();
    const active = (OWN_CAMPAIGNS.includes(a.role) && S.screen === "campaignForm" ? "campaigns" : NAV_PARENT[S.screen]) || (S.screen === "accounts" && a.role === "ADMIN_YODAN" ? "clients" : S.screen === "detail" ? (S.params.from || "validation") : S.screen);
    return `<header class="topbar">
      <img class="logo" src="${esc(t.logo)}" alt="${esc(c ? c.nom : "YODAN")}">
      <nav class="nav" aria-label="Navigation principale">${navFor(a).map(([k, l]) => `<button type="button" data-act="nav" data-screen="${k}"${active === k ? ' aria-current="page"' : ""}>${l}</button>`).join("")}</nav>
      <div class="who"><strong>${esc(a.nom)}</strong>${esc(E.ROLES[a.role])}${c ? ` · ${esc(c.nom)}` : ""}<br><button type="button" class="link small" data-act="logout">Se déconnecter</button></div>
    </header><div class="page">${S.flash ? `<div class="banner ${S.flash.kind || "ok"}">${S.flash.html}</div>` : ""}${content}</div>`;
  }

  function viewScreen() {
    const a = me();
    if (!E.canAccess(a, S.screen, S.db)) { return `<div class="banner err">Accès refusé.</div>`; }
    switch (S.screen) {
      case "clients": return viewClients();
      case "clientForm": return viewClientForm();
      case "accounts": return viewAccounts(a.role === "ADMIN_YODAN" ? S.params.clientId : a.clientId);
      case "delais": return `<div class="page-head"><div><p class="eyebrow">${esc(client(a.clientId).nom)}</p><h1>Délais de prise en charge</h1></div></div>${delaysCard(a.clientId)}`;
      case "campaigns": return viewCampaigns();
      case "campaignForm": return viewCampaignForm();
      case "campaign": return viewCampaign();
      case "detail": return viewDetail();
      case "validation": return viewValidation();
      case "care": return viewCare();
      case "history": return viewHistory();
      case "dashboard": return viewSupDashboard();
      case "psychologues": return viewPsychologues();
      case "interviews": return viewInterviews();
      case "interview": return viewInterview();
      case "team": return viewTeam();
      default: return "";
    }
  }

  /* ================= Connexion ================= */
  function viewLogin() {
    const L = S.login;
    const err = L.error ? `<div class="banner err" role="alert">${esc(L.error)}</div>` : "";
    const info = L.info ? `<div class="banner ok">${esc(L.info)}</div>` : "";
    let body = "";
    if (L.step === "cred") {
      body = `<h1>Connexion</h1><p class="muted center small" style="text-align:center">Plateforme d'évaluation de la santé psychologique au travail</p>${info}${err}
      <form class="stack-form" data-form="login-cred" novalidate>
        <label class="field"><span>E-mail</span><input type="email" name="email" autocomplete="username" value="${esc(L.email || "")}" required></label>
        <label class="field"><span>Mot de passe</span><input type="password" name="password" autocomplete="current-password" required></label>
        <div class="between"><label class="choices"><label><input type="checkbox" name="remember"${L.remember ? " checked" : ""}> Se souvenir de moi (1 semaine)</label></label>
          <button type="button" class="link" data-act="forgot">Mot de passe oublié ?</button></div>
        <button class="btn" type="submit">Continuer</button>
      </form>`;
    } else if (L.step === "otp") {
      body = `<h1>Code de vérification</h1><p class="small muted">Un code à 6 chiffres a été envoyé à <strong>${esc(L.email)}</strong>. Il expire dans 10 minutes.</p>${err}
      <form class="stack-form" data-form="login-otp" novalidate>
        <label class="field"><span>Code reçu par e-mail</span><input class="otp-input" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label>
        <button class="btn" type="submit">Valider</button>
        <div class="between"><button type="button" class="link" data-act="otp-resend">Renvoyer le code</button><button type="button" class="link" data-act="login-back">Changer d'e-mail</button></div>
      </form>`;
    } else if (L.step === "change") {
      body = `<h1>Nouveau mot de passe</h1><p class="small muted">${L.flow === "forgot" ? "Choisissez votre nouveau mot de passe." : "Première connexion : remplacez le mot de passe temporaire reçu par e-mail."}</p>${err}
      <form class="stack-form" data-form="login-change" novalidate>
        <label class="field"><span>Nouveau mot de passe</span><input type="password" name="p1" autocomplete="new-password" required><span class="hint">12 caractères minimum, au moins une lettre et un chiffre.</span></label>
        <label class="field"><span>Confirmation</span><input type="password" name="p2" autocomplete="new-password" required></label>
        <button class="btn" type="submit">Enregistrer</button>
      </form>`;
    } else if (L.step === "forgot") {
      body = `<h1>Mot de passe oublié</h1><p class="small muted">Saisissez votre e-mail : vous recevrez un code pour choisir un nouveau mot de passe.</p>${err}
      <form class="stack-form" data-form="login-forgot" novalidate>
        <label class="field"><span>E-mail</span><input type="email" name="email" value="${esc(L.email || "")}" required></label>
        <button class="btn" type="submit">Recevoir un code</button>
        <button type="button" class="link" data-act="login-back">Retour à la connexion</button>
      </form>`;
    }
    return `<div class="login"><div class="card"><img class="logo" src="${LOGO_YODAN}" alt="YODAN">${body}</div></div>`;
  }
  const newOtp = () => String(Math.floor(100000 + Math.random() * 900000));
  function sendOtp(email) { S.login.otp = newOtp(); pushMail(email, TX.emails.otp(S.login.otp)); }

  /* ================= Parcours participant ================= */
  const PRESETS = {
    VERT: [4, 4, 4, 4, 4, 1, 3, 3, 1, 1, 1, 1, 1, 1, 4, 4, 4, 4, 4, 0, 0, 0],
    ORANGE: [3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 1, 0, 0],
    ROUGE: [1, 1, 1, 1, 1, 3, 1, 1, 3, 4, 4, 4, 4, 4, 2, 2, 2, 2, 2, 2, 1, 1],
  };
  const PART_STEPS = ["Identité", "Consentement", "Questionnaire", "Test", "Résultat"];
  function partStepIndex(step) { return { email: 0, otp: 0, consent: 1, profile: 2, test: 3, result: 4 }[step]; }

  function viewParticipant() {
    const P = S.part;
    const k = camp(P.campaignId), c = client(k.clientId), t = currentTheme();
    const head = `<div class="part-head"><span class="logo-box"><img src="${esc(t.logo)}" alt="${esc(c.nom)}"></span><div class="t">${esc(k.nom)}<small>${esc(c.nom)} · évaluation confidentielle</small></div></div>`;
    const idx = partStepIndex(P.step);
    const steps = `<div class="steps" aria-label="Étapes">${PART_STEPS.map((s, i) => `<span class="${i === idx ? "on" : ""}">${i + 1}. ${s}</span>`).join(" › ")}</div><div class="progress"><span style="width:${((idx + (P.step === "test" ? P.section / 5 : 0)) / 4) * 100}%"></span></div>`;
    const err = P.error ? `<div class="banner err" role="alert">${P.error}</div>` : "";
    let body = "";
    const st = E.campaignStatus(k, S.now);
    if (P.step === "email") {
      if (!c.active || st !== "EN_COURS") {
        body = `<h1>Évaluation indisponible</h1><div class="banner warn">${esc(E.checkParticipantAccess(S.db, k, "x@x.x", S.now).reason)}</div>`;
      } else {
        body = `${steps}<h1>Bienvenue</h1><p>Ce questionnaire confidentiel évalue votre santé psychologique au travail. Il prend environ 10 minutes. Vos réponses individuelles ne sont jamais transmises à votre hiérarchie.</p>${err}
        <form data-form="part-email" novalidate class="card">
          <label class="field"><span>Votre e-mail${E.campaignDomains(S.db, k).length ? " professionnel" : ""} <span class="req">*</span></span><input type="email" name="email" value="${esc(P.email || "")}" autocomplete="email" required>
          <span class="hint">${E.campaignDomains(S.db, k).length ? `Adresse en ${esc(E.campaignDomains(S.db, k).map((d) => "@" + d).join(" ou "))}. ` : ""}Nous vous envoyons un code pour confirmer qu'elle est à vous.</span></label>
          <div class="form-actions"><button class="btn" type="submit">Recevoir un code</button></div>
        </form>`;
      }
    } else if (P.step === "otp") {
      body = `${steps}<h1>Code de vérification</h1><p class="muted">Code envoyé à <strong>${esc(P.email)}</strong>.</p>${err}
      <form data-form="part-otp" novalidate class="card"><label class="field"><span>Code à 6 chiffres</span><input class="otp-input" name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required></label>
      <div class="form-actions"><button type="button" class="btn ghost" data-act="part-back" data-step="email">Changer d'e-mail</button><button class="btn" type="submit">Valider</button></div></form>`;
    } else if (P.step === "consent") {
      const p = P.profile;
      const mut = c.type === "M";
      body = `${steps}<h1>Votre accord</h1><p>Avant de commencer, nous avons besoin de votre accord sur ${mut ? "trois" : "deux"} points.</p>${err}
      <form data-form="part-consent" novalidate>
        <label class="consent"><input type="checkbox" name="consentDonnees"${p.consentDonnees ? " checked" : ""}><span><strong>Traitement de mes données.</strong> ${esc(TX.consentement.donnees)}</span></label>
        <label class="consent"><input type="checkbox" name="consentContact"${p.consentContact ? " checked" : ""}><span><strong>Entretien avec un psychologue.</strong> ${esc(TX.consentement.contact)}</span></label>
        ${mut ? `<label class="consent"><input type="checkbox" name="consentAvis"${p.consentAvis ? " checked" : ""}><span><strong>Transmission de l'avis à ma mutuelle.</strong> ${esc(TX.consentement.avis)}</span></label>` : ""}
        <p class="small muted">Vous pouvez retirer votre accord à tout moment en écrivant à Yodan. Version du texte : ${esc(TX.consentement.version)}.</p>
        <div class="form-actions"><button class="btn" type="submit">J'accepte et je continue</button></div>
      </form>`;
    } else if (P.step === "profile") {
      body = `${steps}<h1>Questionnaire général</h1>${err}${profileForm(k, c, P.profile, P.email)}`;
    } else if (P.step === "test") {
      const sec = E.SECTIONS[P.section];
      let base = 0; for (let i = 0; i < P.section; i++) { base += E.SECTIONS[i].items.length; }
      body = `${steps}<p class="eyebrow muted small">Partie ${P.section + 1} sur 5</p><h1>${esc(sec.titre)}</h1><p>${esc(sec.consigne)}</p>${err}
      <form data-form="part-test" novalidate>
        ${sec.items.map((it, j) => {
          const q = base + j, text = typeof it === "string" ? it : it.text, scale = E.SCALES[typeof it === "string" ? sec.scale : it.scale];
          const miss = P.missing && P.answers[q] == null;
          return `<fieldset class="item${miss ? " missing" : ""}"><legend>${q + 1}. ${esc(text)}</legend><div class="scale">${scale.map((lab, v) => { const val = v + sec.offset; return `<label><input type="radio" name="q${q}" value="${val}"${P.answers[q] === val ? " checked" : ""}> ${esc(lab)}</label>`; }).join("")}</div>${miss ? '<p class="small" style="color:var(--rouge);margin:.3rem 0 0">Réponse obligatoire.</p>' : ""}</fieldset>`;
        }).join("")}
        <div class="form-actions">${P.section > 0 ? '<button type="button" class="btn ghost" data-act="part-prev">Précédent</button>' : ""}<button class="btn" type="submit">${P.section < 4 ? "Suivant" : "Voir mon résultat"}</button></div>
      </form>`;
    } else if (P.step === "done") {
      body = `<h1>Merci</h1><p>Votre participation est enregistrée. Vous pouvez fermer cette page.</p><p class="small muted">${esc(TX.mentionCommune)}</p>`;
    } else if (P.step === "result") {
      const r = E.byId(S.db.responses, P.responseId);
      const z = r.result.profil, I = TX.interpretation[z];
      const v = E.imc(r.poids, r.taille), cat = E.imcCategorie(v);
      body = `${steps}<h1>Votre résultat</h1>
      <div class="result-card ${z}"><h2>${esc(I.titre)}</h2>${I.paragraphes.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
      <div class="card" style="margin-bottom:1rem"><h3>Entretien avec un psychologue</h3><p style="margin:0">${esc(TX.entretien)} Numéro indiqué : <strong>${esc(r.tel)}</strong>.</p></div>
      <div class="card imc-box" style="margin-bottom:1rem"><h3>Votre IMC</h3>${imcBlock(v, cat)}</div>
      <p class="small muted">${esc(TX.mentionCommune)}</p>
      <div class="form-actions"><button class="btn ghost" type="button" data-act="part-restart">Terminer</button></div>`;
    }
    return `<div class="part">${head}<div class="part-body">${body}</div></div>`;
  }
  /* ================= Rapport d'entretien généré (v1.6) ================= */
  const levelTxt = (z) => (z === "VERT" ? "Bon" : z === "ORANGE" ? "Modéré" : "Préoccupant");
  /** Rendu unique du rapport (aperçu, export PDF, page du salarié) à partir de E.buildReport. */
  function reportHtml(rep, { draft = false } = {}) {
    const A = TX.avis;
    return `<article class="report">
      <header class="report-head"><div><strong>Rapport d'entretien</strong> <span class="badge ${rep.version === "SALARIE" ? "info" : "off"} plain">${rep.version === "SALARIE" ? "version salarié" : "version complète"}</span><br><span class="small muted">${esc(rep.client)} · ${esc(rep.campagne)} · ${esc(rep.unite)}</span></div>
        <div class="small">Identifiant ${esc(rep.pseudo)}<br>Entretien du ${rep.dateEntretien ? E.fmtDate(E.day(rep.dateEntretien)) : "—"}${rep.psychologue ? `<br>${esc(rep.psychologue)}, psychologue` : ""}</div></header>
      ${draft ? '<div class="banner warn">Aperçu d\'un brouillon : le rapport ne pourra être extrait ou envoyé qu\'après « Envoyer le rapport ».</div>' : ""}
      <h3>I. Résultats du test</h3><p><strong>${esc(rep.resultat.libelle)}</strong> · ${esc(rep.resultat.risque)} · score global ${rep.resultat.scoreGlobal}/10</p>
      <div class="table-wrap"><table class="rt"><thead><tr><th>Partie</th><th class="num">Sur 100</th><th>Niveau</th></tr></thead><tbody>${rep.resultat.dims.map((d) => `<tr>${td("Partie", `${esc(d.label)}${d.source ? ` <span class="muted small">${d.source}</span>` : ""}`)}${td("Sur 100", d.s100, "num")}${td("Niveau", zoneBadge(d.zone, levelTxt(d.zone)))}</tr>`).join("")}</tbody></table></div>
      <h3>II. Interprétation</h3>${rep.interpretation.map((x) => `<p>${esc(x)}</p>`).join("")}
      <h3>III. Avis du psychologue</h3><p class="small muted">${esc(A.appreciation)}</p>
      <dl class="kv report-kv"><dt>1. Concordance avec les résultats du test</dt><dd>${esc(A.concordance[rep.avis.concordance] || "—")}</dd>
        <dt>2. Synthèse de l'entretien</dt><dd class="prewrap">${esc(rep.avis.synthese || "—")}</dd>
        <dt>3. Orientation proposée</dt><dd>${esc(A.orientation[rep.avis.orientation] || "—")}</dd>
        ${"commentaire" in rep ? `<dt>4. Commentaire adressé au décideur</dt><dd>${rep.commentaire ? esc(rep.commentaire) : '<span class="muted">—</span>'}</dd>` : ""}</dl>
      <p class="small muted report-foot">Document confidentiel${rep.version === "SALARIE" ? " destiné à la personne concernée" : " · reste chez Yodan"}.${rep.validatedAt ? ` Avis validé le ${E.fmtDateTime(rep.validatedAt)}.` : ""}</p>
    </article>`;
  }
  /** « Extraire » : ouvre le rapport seul dans un nouvel onglet et lance l'impression (enregistrer en PDF). Aucun envoi réseau. */
  function printReport(rep) {
    const css = "body{font-family:Exo,Arial,sans-serif;color:#2F3E4C;max-width:780px;margin:24px auto;padding:0 16px;font-size:14px}h3{font-family:Exo,Arial,sans-serif;font-weight:600;color:#002C4C;font-size:1rem;border-bottom:1px solid #c9d3de;margin:1.1rem 0 .4rem;padding-bottom:.2rem}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #e1e6ec;padding:.3rem .4rem;text-align:left}.num{text-align:right}.report-head{display:flex;justify-content:space-between;gap:1rem;border-bottom:3px solid #296DA8;padding-bottom:.6rem}.small{font-size:.85rem}.muted{color:#576671}dl{display:grid;grid-template-columns:220px 1fr;gap:.4rem .8rem}dt{font-weight:500;color:#576671}dd{margin:0}.prewrap{white-space:pre-wrap}.badge{font-size:.75rem;border:1px solid #c9d3de;border-radius:50px;padding:0 .45rem}.banner{display:none}@media print{body{margin:0}}";
    const w = window.open("", "_blank");
    if (!w) { toast("Fenêtre bloquée par le navigateur : autorisez les fenêtres pour extraire le PDF.", true); return; }
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Rapport d'entretien ${esc(rep.pseudo)}</title><style>${css}</style></head><body>${reportHtml(rep)}<p class="muted small">Maquette — données fictives.</p></body></html>`);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
  }
  /** Rapport autonome (un fichier du ZIP) : même gabarit que l'extraction PDF, prêt à imprimer. */
  const REPORT_CSS = "body{font-family:Exo,Arial,sans-serif;color:#2F3E4C;max-width:780px;margin:24px auto;padding:0 16px;font-size:14px}h3{font-family:Exo,Arial,sans-serif;font-weight:600;color:#002C4C;font-size:1rem;border-bottom:1px solid #c9d3de;margin:1.1rem 0 .4rem;padding-bottom:.2rem}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #e1e6ec;padding:.3rem .4rem;text-align:left}.num{text-align:right}.report-head{display:flex;justify-content:space-between;gap:1rem;border-bottom:3px solid #296DA8;padding-bottom:.6rem}.small{font-size:.85rem}.muted{color:#576671}dl{display:grid;grid-template-columns:220px 1fr;gap:.4rem .8rem}dt{font-weight:500;color:#576671}dd{margin:0}.prewrap{white-space:pre-wrap}.badge{font-size:.75rem;border:1px solid #c9d3de;border-radius:50px;padding:0 .45rem}.banner{display:none}@media print{body{margin:0}}";
  const reportDoc = (rep) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Rapport d'entretien ${esc(rep.pseudo)}</title><style>${REPORT_CSS}</style></head><body>${reportHtml(rep)}<p class="muted small">Maquette — données fictives.</p></body></html>`;
  /** Téléchargement en lot (décision du 17/12/2026) : un ZIP assemblé dans le navigateur, un fichier par participant. */
  function downloadZip(name, files) {
    const blob = new Blob([E.zipFiles(files)], { type: "application/zip" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  /*
   * Lot hybride (17/12/2026) : le navigateur demande les rapports un par un (le serveur génère chaque PDF), affiche la
   * progression et le temps restant, puis assemble le ZIP. Maquette : la génération est simulée au rythme mesuré dans
   * l'application (~0,7 s par rapport, avec une variation).
   */
  const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  /** Lots déjà téléchargés pendant la session (campagne + filtre + version), pour les marquer « téléchargé ». */
  function batchDone(campaignId = S.batch && S.batch.plan.campaignId) {
    const key = `${campaignId}|${S.ui.pf.unitId || ""}|${(S.batch && S.batch.plan.version) || S.ui.batchVersion || "COMPLET"}`;
    S.ui.batchDone = S.ui.batchDone || {};
    return (S.ui.batchDone[key] = S.ui.batchDone[key] || {});
  }
  const warnUnload = (e) => { e.preventDefault(); e.returnValue = ""; };
  function batchModalHtml() {
    const B = S.batch, k = camp(B.plan.campaignId), total = B.plan.ids.length, pct = Math.round((B.done / total) * 100);
    const what = `${esc(client(k.clientId).nom)} · ${esc(k.nom)} · version ${B.plan.version === "SALARIE" ? "salarié" : "complète"}${B.plan.parts > 1 ? ` · <strong>lot ${B.plan.part}/${B.plan.parts}</strong> (rapports ${B.plan.from} à ${B.plan.to} sur ${B.plan.total})` : ""}`;
    const bar = `<div class="batch-progress" role="progressbar" aria-label="Rapports générés" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${B.done}" aria-valuetext="${B.done} sur ${total} rapports"><span style="width:${pct}%"></span></div>`;
    if (B.state === "RUN") {
      const left = E.batchRemaining(B.done, total, Date.now() - B.start);
      return `<h2>Téléchargement en cours…</h2><p class="small muted">${what}</p>${bar}
        <p class="batch-status" aria-live="polite"><strong>${B.done} / ${total} rapports</strong> (${pct} %) · temps restant : ${E.fmtDuration(left)}</p>
        <div class="banner warn">Gardez cette page ouverte : les rapports sont préparés un par un, puis le ZIP s'enregistre automatiquement à la fin.</div>
        <div class="form-actions"><button type="button" class="btn ghost" data-act="batch-cancel">Annuler le téléchargement</button></div>`;
    }
    const done = B.done ? `${plural(B.done, "rapport")} déjà généré${B.done > 1 ? "s" : ""} (inscrit${B.done > 1 ? "s" : ""} dans leur historique d'envoi)` : "aucun rapport généré";
    const end = B.state === "DONE"
      ? `<h2>Téléchargement terminé</h2><p class="small muted">${what}</p>${bar}<div class="banner ok"><strong>${plural(total, "rapport")}</strong> dans le fichier <strong>${esc(B.fileName)}</strong>, en ${((sec) => (sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)} min ${sec % 60} s`))(Math.max(1, Math.round((B.end - B.start) / 1000)))}. Vérifiez votre dossier de téléchargements.</div>`
      : B.state === "CANCELLED"
        ? `<h2>Téléchargement annulé</h2><p class="small muted">${what}</p>${bar}<div class="banner">Annulé à ${B.done} / ${total} : ${done}. Aucun fichier n'a été enregistré.</div>`
        : `<h2>Téléchargement interrompu</h2><p class="small muted">${what}</p>${bar}<div class="banner err" role="alert">${esc(B.error)} Arrêt à ${B.done} / ${total} : ${done}. Aucun fichier n'a été enregistré.</div>`;
    const next = B.state === "DONE" && B.plan.part < B.plan.parts
      ? `<button type="button" class="btn" data-act="reports-batch-next">Télécharger le lot ${B.plan.part + 1}/${B.plan.parts}</button>` : "";
    return `${end}<div class="form-actions"><button type="button" class="btn${next ? " ghost" : ""}" data-act="batch-close">Fermer</button>${next}</div>`;
  }
  function updateBatch() {
    if (!S.batch || !S.modal) { return; }
    S.modal.html = batchModalHtml();
    const box = $("#modal-root .modal");
    if (box) { box.innerHTML = S.modal.html; const b = box.querySelector("button"); if (b && document.activeElement !== b) { b.focus(); } }
  }
  async function runBatch(plan) {
    const B = S.batch = { plan, done: 0, files: [], start: Date.now(), end: 0, state: "RUN", error: "", fileName: "" };
    openModal(batchModalHtml());
    window.addEventListener("beforeunload", warnUnload);
    const tick = setInterval(updateBatch, 1000); // temps restant rafraîchi même entre deux rapports
    try {
      for (const id of plan.ids) {
        await sleep(E.BATCH_SECONDS_PER_REPORT * 1000 * (0.7 + Math.random() * 0.6));
        if (B.state !== "RUN") { break; }
        try {
          const rep = E.batchReport(S.db, me(), plan.campaignId, plan.version, id, S.now);
          B.files.push({ name: E.reportFileName(rep), text: reportDoc(rep) }); B.done += 1;
        } catch (e) {
          if (!e.business) { throw e; }
          B.state = "ERROR"; B.error = e.message;
        }
        updateBatch();
      }
      if (B.state === "RUN") {
        B.state = "DONE"; B.end = Date.now();
        B.fileName = `rapports-entretien-${plan.campaignId}-${E.isoDate(S.now)}-${plan.version === "SALARIE" ? "salarie" : "complet"}${plan.parts > 1 ? `-lot-${plan.part}-sur-${plan.parts}` : ""}.zip`;
        downloadZip(B.fileName, B.files);
        batchDone()[plan.part] = true;
      }
    } finally {
      clearInterval(tick);
      window.removeEventListener("beforeunload", warnUnload);
      B.files = []; // rien ne reste en mémoire une fois le ZIP enregistré ou le lot arrêté
      updateBatch();
    }
  }

  /**
   * Historique d'envoi d'un entretien (17/12/2026), repliable, fermé par défaut : extrait du journal (E.interviewHistory).
   * Les envois au salarié portent l'état de leur lien (actif, expiré, remplacé). L'ouverture/fermeture est retenue pendant la session.
   */
  function sendHistory(r) {
    const list = E.interviewHistory(S.db, me(), r, S.now);
    if (!list.length) { return '<p class="small muted" style="margin:.4rem 0 0">Historique d\'envoi : aucun envoi ni export.</p>'; }
    const shares = r.interview.shares || [];
    const who = (e) => esc(E.byId(S.db.accounts, e.actorId).nom);
    const label = (e) => {
      if (e.action.startsWith("Rapport d'entretien envoyé au salarié")) { const sh = shares.find((x) => x.at === e.at), st = sh && E.shareState(sh, S.now); return `Envoyé au salarié${st ? ` <span class="badge ${st === "ACTIF" ? "VERT" : "off"} plain">${st === "ACTIF" ? "lien actif" : st === "EXPIRE" ? "lien expiré" : "lien remplacé"}</span>` : ""}`; }
      const m = e.action.match(/version (salarié|complète)(, en lot)?/);
      return `Export${m && m[2] ? " en lot" : " PDF"}${m ? ` · version ${m[1]}` : ""}`;
    };
    const open = (S.ui.sendHist || {})[r.id];
    return `<details class="send-history" data-send-hist="${r.id}"${open ? " open" : ""}>
      <summary>Historique d'envoi <span class="badge off plain">${list.length}</span></summary>
      <ul class="timeline small">${list.map((e) => `<li><span class="nowrap">${E.fmtDateTime(e.at)}</span> · ${label(e)} · <span class="muted">${who(e)}</span></li>`).join("")}</ul></details>`;
  }

  /* ================= Page du salarié : lien sécurisé du rapport (v1.6) ================= */
  function viewShare() {
    const X = S.share, r = E.byId(S.db.responses, X.responseId), c = client(r.clientId), t = currentTheme();
    const head = `<div class="part-head"><span class="logo-box"><img src="${esc(t.logo)}" alt="${esc(c.nom)}"></span><div class="t">Document confidentiel<small>${esc(c.nom)} · lien sécurisé</small></div></div>`;
    const err = X.error ? `<div class="banner err" role="alert">${esc(X.error)}</div>` : "";
    let body;
    if (X.step === "landing") {
      body = `<h1>Un document vous attend</h1><p>Pour protéger vos informations, confirmez votre identité : un code va être envoyé à votre adresse e-mail.</p>${err}
        <div class="form-actions"><button class="btn" type="button" data-act="share-send-code">Recevoir un code</button></div>`;
    } else if (X.step === "code") {
      body = `<h1>Code de vérification</h1><p class="muted">Code envoyé à votre adresse e-mail. Il expire dans 10 minutes.</p>${err}
        <form data-form="share-code" novalidate class="card"><label class="field"><span>Code à 6 chiffres</span><input class="otp-input" name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required></label>
        <div class="form-actions"><button class="btn" type="submit">Valider</button></div></form>`;
    } else if (X.step === "report") {
      body = `${reportHtml(X.report)}<div class="form-actions no-print"><button class="btn ghost" type="button" data-act="share-print">Télécharger (PDF)</button><button class="btn" type="button" data-act="share-close">Fermer</button></div>`;
    } else {
      body = `<h1>Lien indisponible</h1>${err}<p class="small muted">Pour recevoir un nouveau lien, contactez le psychologue qui vous a reçu(e).</p><div class="form-actions"><button class="btn ghost" type="button" data-act="share-close">Fermer</button></div>`;
    }
    return `<div class="part">${head}<div class="part-body">${body}</div></div>`;
  }
  function imcBlock(v, cat) {
    if (v == null) { return '<p class="muted">Renseignez le poids et la taille.</p>'; }
    const pos = Math.max(0, Math.min(100, ((v - 14) / (45 - 14)) * 100));
    return `<p style="margin:0"><strong>${String(v).replace(".", ",")} kg/m²</strong> · ${esc(cat.categorie)}</p><div class="gauge" aria-hidden="true"><i style="left:${pos}%"></i></div><p class="small" style="margin:.3rem 0 0">${esc(E.imcMessage(v))}</p><p class="small muted" style="margin:.2rem 0 0">${esc(TX.imcPrecaution)}</p>`;
  }
  function profileForm(k, c, p, email) {
    const sel = (name, label, values, cur) => `<label class="field"><span>${label} <span class="req">*</span></span><select name="${name}" required><option value="">Choisir…</option>${values.map((v) => opt(v, v, cur)).join("")}</select></label>`;
    const W = E.UNIT_WORD[c.type];
    const v = E.imc(p.poids, p.taille);
    /* Campagne ciblée (v1.6) : seules ses directions / régions sont proposées ; une seule ⇒ imposée, en lecture seule.
       v1.9 : seules les régions/entreprises qui acceptent le domaine de l'e-mail sont proposées (e-mail pro par région/entreprise). */
    const all = E.campaignUnitIds(S.db, k), allowed = E.unitsForEmail(S.db, k, email);
    const target = allowed.map((id) => c.units.find((u) => u.id === id));
    const byMail = allowed.length < all.length;
    const unitField = target.length === 1
      ? `<label class="field"><span>${W.One}</span><input type="text" value="${esc(target[0].nom)}" readonly><input type="hidden" name="unitId" value="${esc(target[0].id)}"><span class="hint">${byMail ? `Déduite de votre adresse (@${esc(E.domainOf(email))}).` : `Campagne réservée à cette ${W.one}.`}</span></label>`
      : `<label class="field"><span>${W.One} <span class="req">*</span></span><select name="unitId"><option value="">Choisir…</option>${target.map((u) => opt(u.id, u.nom, p.unitId)).join("")}</select>${k.unitIds && k.unitIds.length ? `<span class="hint">${W.Many} concernées par cette campagne.</span>` : ""}</label>`;
    return `<form data-form="part-profile" novalidate class="card"><div class="form-grid">
      <label class="field"><span>Nom <span class="req">*</span></span><input type="text" name="nom" value="${esc(p.nom)}" autocomplete="family-name"></label>
      <label class="field"><span>Prénom <span class="req">*</span></span><input type="text" name="prenom" value="${esc(p.prenom)}" autocomplete="given-name"></label>
      <label class="field full"><span>E-mail</span><input type="email" value="${esc(email)}" readonly><span class="hint">Saisi à l'étape Identité : non modifiable ici.</span></label>
      <label class="field"><span>Téléphone <span class="req">*</span></span><input type="tel" name="tel" value="${esc(p.tel)}" autocomplete="tel"><span class="hint">Pour l'entretien avec un psychologue, proposé à tous.</span></label>
      ${c.type === "M" ? `<label class="field"><span>Numéro d'assuré <span class="req">*</span></span><input type="text" name="numeroAssure" value="${esc(p.numeroAssure || "")}" maxlength="${E.ASSURE_MAX}" autocomplete="off" spellcheck="false" autocapitalize="characters"><span class="hint">Tel qu'il figure sur votre carte d'adhérent ou d'assuré (lettres et chiffres).</span></label>` : ""}
      ${unitField}
      ${sel("genre", "Genre", E.OPTIONS.genre, p.genre)}
      ${sel("age", "Tranche d'âge", E.OPTIONS.age, p.age)}
      ${sel("ancEnt", "Ancienneté dans l'entreprise", E.OPTIONS.anciennete, p.ancEnt)}
      ${sel("ancPoste", "Ancienneté au poste de travail", E.OPTIONS.anciennete, p.ancPoste)}
      <label class="field"><span>Poids (kg) <span class="req">*</span></span><input type="number" name="poids" min="30" max="250" step="1" value="${esc(p.poids ?? "")}" data-imc></label>
      <label class="field"><span>Taille (cm) <span class="req">*</span></span><input type="number" name="taille" min="120" max="230" step="1" value="${esc(p.taille ?? "")}" data-imc></label>
      <div class="full imc-box" id="imc-live">${imcBlock(v, E.imcCategorie(v))}</div>
      <fieldset class="field full"><legend>Antécédents médicaux <span class="req">*</span></legend><div class="choices">
        <label><input type="checkbox" name="aucun" data-ante-none${p.aucunAntecedent ? " checked" : ""}> Aucun</label>
        ${E.OPTIONS.antecedents.map((x) => `<label><input type="checkbox" name="ante" value="${esc(x)}" data-ante${(p.antecedents || []).includes(x) ? " checked" : ""}> ${esc(x)}</label>`).join("")}
      </div></fieldset>
    </div><div class="form-actions"><button class="btn" type="submit">Commencer le test</button></div></form>`;
  }

  /* ================= Clients ================= */
  function viewClients() {
    const f = S.ui.cl;
    const rows = S.db.clients.filter((c) => (!f.nom || c.nom.toLowerCase().includes(f.nom.toLowerCase())) && (!f.secteur || c.secteur === f.secteur) && (!f.type || c.type === f.type) && (!f.statut || (f.statut === "on") === c.active));
    return `<div class="page-head"><div><p class="eyebrow">Admin Yodan</p><h1>Clients</h1></div><button class="btn" type="button" data-act="client-new">+ Créer un client</button></div>
    <div class="filters card">
      <label class="field"><span>Nom</span><input type="text" data-filter="cl.nom" value="${esc(f.nom || "")}"></label>
      <label class="field"><span>Secteur d'activité</span><select data-filter="cl.secteur"><option value="">Tous</option>${E.SECTEURS.map(([k, l]) => opt(k, `${k} — ${l}`, f.secteur)).join("")}</select></label>
      <label class="field"><span>Type</span><select data-filter="cl.type"><option value="">Tous</option>${opt("E", "Entreprise", f.type)}${opt("M", "Mutuelle / Assurance", f.type)}</select></label>
      <label class="field"><span>Statut</span><select data-filter="cl.statut"><option value="">Tous</option>${opt("on", "Actif", f.statut)}${opt("off", "Désactivé", f.statut)}</select></label>
    </div>
    <p class="count">${plural(rows.length, "client")}</p>
    <div class="table-wrap"><table class="rt"><thead><tr><th>Client</th><th>Type</th><th>Secteur</th><th class="num">Effectif</th><th class="num">Campagnes</th><th>Statut</th><th>Actions</th></tr></thead><tbody>
    ${rows.length ? rows.map((c) => {
      const eff = c.effectifs[c.effectifs.length - 1];
      return `<tr class="${c.active ? "" : "row-off"}">
        ${td("Client", `<strong>${esc(c.nom)}</strong><br><span class="small muted">${c.emailPro ? "@" + esc(E.domainOf(c.emailPro)) : "Sans e-mail pro (campagnes ouvertes)"}${c.units.some((u) => u.emailPro) ? ` · ${plural(c.units.filter((u) => u.emailPro).length, "e-mail pro par région/entreprise", "e-mails pro par région/entreprise")}` : ""}</span>`)}
        ${td("Type", c.type === "E" ? "Entreprise" : "Mutuelle / Assurance")}
        ${td("Secteur", `<span title="${esc(E.SECTEURS.find(([k]) => k === c.secteur)[1])}">${c.secteur} — ${esc(E.SECTEURS.find(([k]) => k === c.secteur)[1].slice(0, 28))}…</span>`)}
        ${td("Effectif", `${eff.valeur}<br><span class="small muted">au ${E.fmtDate(E.day(eff.date))}</span>${E.effectifGap(c, S.now).ok ? "" : `<br><span class="badge ORANGE plain" title="La somme des ${E.UNIT_WORD[c.type].many} ne correspond pas à l'effectif global">≠ ${E.UNIT_WORD[c.type].many}</span>`}`, "num")}
        ${td("Campagnes", S.db.campaigns.filter((k) => k.clientId === c.id).length, "num")}
        ${td("Statut", c.active ? '<span class="badge VERT">Actif</span>' : '<span class="badge off">Désactivé</span>')}
        ${td("Actions", `<div class="actions"><button class="btn sm" type="button" data-act="nav" data-screen="campaigns" data-client="${c.id}">Voir les campagnes</button><button class="btn sm ghost" type="button" data-act="nav" data-screen="clientForm" data-client="${c.id}">Configurer</button><button class="btn sm ghost" type="button" data-act="nav" data-screen="accounts" data-client="${c.id}">Comptes</button><button class="btn sm ${c.active ? "danger" : "ghost"}" type="button" data-act="client-toggle" data-id="${c.id}">${c.active ? "Désactiver" : "Activer"}</button></div>`)}
      </tr>`; }).join("") : `<tr class="empty"><td colspan="7">Aucun client ne correspond aux filtres.</td></tr>`}
    </tbody></table></div>`;
  }

  /* ---------- Fiche client ---------- */
  function draftFromClient(id) {
    if (!id) { return { type: "E", tests: ["BSPA"], effectifDate: E.isoDate(S.now), unitRows: [emptyRow("units")], theme: "#296DA8", logo: "", options: { supCreeCampagnes: false }, unitEffectifs: {}, errors: [] }; }
    const c = client(id), eff = c.effectifs[c.effectifs.length - 1];
    const unitEffectifs = Object.fromEntries(c.units.map((u) => [u.id, E.unitEffectifAt(u, S.now) ?? ""]));
    const unitEmails = Object.fromEntries(c.units.map((u) => [u.id, u.emailPro || ""]));
    return { id, nom: c.nom, type: c.type, emailPro: c.emailPro, secteur: c.secteur, effectif: eff.valeur, effectifDate: E.isoDate(S.now), tests: c.tests.slice(), unitRows: [emptyRow("units")], theme: c.theme || "#296DA8", logo: c.logo, options: { ...(c.options || {}) }, unitEffectifs, unitEmails, errors: [] };
  }
  function viewClientForm() {
    const d = S.ui.cf, c = d.id ? client(d.id) : null;
    const W = E.UNIT_WORD[d.type];
    const t = E.theme(d.theme);
    return `<div class="crumbs"><button type="button" data-act="nav" data-screen="clients">Clients</button> ›</div>
    <div class="page-head"><div><p class="eyebrow">Admin Yodan</p><h1>${c ? "Configurer " + esc(c.nom) : "Créer un client"}</h1></div></div>
    ${d.errors.length ? `<div class="banner err" role="alert"><strong>À corriger :</strong><ul>${d.errors.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
    <form data-form="client" novalidate id="client-form">
      <section class="card section-card"><h3>Identité</h3><div class="form-grid">
        <label class="field"><span>Nom <span class="req">*</span></span><input type="text" name="nom" value="${esc(d.nom || "")}"></label>
        <fieldset class="field"><legend>Type <span class="req">*</span></legend><div class="choices">
          <label><input type="radio" name="type" value="E"${d.type === "E" ? " checked" : ""}${c ? " disabled" : ""} data-live> Entreprise</label>
          <label><input type="radio" name="type" value="M"${d.type === "M" ? " checked" : ""}${c ? " disabled" : ""} data-live> Mutuelle / Assurance</label></div>
          <span class="hint">${c ? "Non modifiable après la création." : "Détermine les rôles disponibles et la règle de délai."}</span></fieldset>
        <label class="field"><span>Secteur d'activité <span class="req">*</span></span><select name="secteur"><option value="">Choisir…</option>${E.SECTEURS.map(([k, l]) => opt(k, `${k} — ${l}`, d.secteur)).join("")}</select><span class="hint">Liste officielle CIAP 2014 (21 sections), non modifiable.</span></label>
        <label class="field"><span>E-mail professionnel</span><input type="email" name="emailPro" value="${esc(d.emailPro || "")}"><span class="hint">Son nom de domaine limite l'accès aux campagnes. Vide = campagnes ouvertes à tous.</span></label>
      </div></section>

      <section class="card section-card"><h3>Effectif daté</h3><div class="form-grid">
        <label class="field"><span>Effectif global <span class="req">*</span></span><input type="number" name="effectif" min="1" value="${esc(d.effectif ?? "")}" data-eff-live><span class="hint">Nombre de salariés ou d'adhérents, saisi à la main.</span></label>
        <label class="field"><span>À la date du <span class="req">*</span></span><input type="date" name="effectifDate" value="${esc(d.effectifDate)}"></label>
        ${c ? `<div class="full small"><strong>Historique :</strong> ${c.effectifs.map((e) => `${e.valeur} au ${E.fmtDate(E.day(e.date))}`).join(" · ")}. <span class="muted">Une nouvelle valeur ajoute une ligne ; chaque campagne garde l'effectif de sa date de lancement.</span></div>` : ""}
      </div>
      <h4 style="margin:1rem 0 .3rem">Effectif par ${W.one}${d.type === "M" ? " et e-mail professionnel" : ""}</h4>
      ${c ? `<p class="small muted" style="margin-top:0">Saisi à la main, à la même date que l'effectif global. Sert au taux de participation quand on filtre une ${W.one} ou pour une campagne ciblée.</p>
        <div class="table-wrap"><table class="rt"><thead><tr><th>${W.One}</th><th class="num">Effectif</th>${c.type === "M" ? "<th>E-mail professionnel (facultatif)</th>" : ""}<th>Historique</th></tr></thead><tbody>
        ${c.units.map((u) => `<tr>${td(W.One, esc(u.nom))}${td("Effectif", `<input type="number" min="0" name="ueff-${u.id}" value="${esc(d.unitEffectifs[u.id] ?? "")}" aria-label="Effectif ${esc(u.nom)}" data-eff-live style="width:100px;padding:.3rem;border:1px solid #b8c3d0;border-radius:4px">`, "num")}${c.type === "M" ? td("E-mail professionnel", `<input type="email" name="umail-${u.id}" value="${esc((d.unitEmails || {})[u.id] ?? "")}" placeholder="${d.emailPro ? `vide = @${esc(E.domainOf(d.emailPro))}` : "vide = ouverte à tous"}" aria-label="E-mail professionnel ${esc(u.nom)}" style="width:100%;min-width:0;box-sizing:border-box;padding:.3rem;border:1px solid #b8c3d0;border-radius:4px">`) : ""}${td("Historique", `<span class="small muted">${(u.effectifs || []).map((e) => `${e.valeur} au ${E.fmtDate(E.day(e.date))}`).join(" · ") || "aucun"}</span>`)}</tr>`).join("")}
        </tbody></table></div><div id="eff-gap">${effectifGapBanner(d, c)}</div>`
      : `<p class="small muted" style="margin-top:0">À saisir après la création, une fois les ${W.many} enregistrées.</p>`}
      </section>

      <section class="card section-card"><h3>Tests proposés</h3><div class="choices">
        <label><input type="checkbox" name="tests" value="BSPA"${d.tests.includes("BSPA") ? " checked" : ""}> BSPA</label>
        <label class="disabled"><input type="checkbox" disabled> Autres tests (après le pilote)</label></div></section>

      <section class="card section-card"><h3>${W.Many}</h3>
        ${c ? `<p class="small">Existantes : ${c.units.map((u) => `<span class="badge plain info">${esc(u.nom)}</span>`).join(" ")}</p>` : ""}
        <p class="small muted" style="margin:0 0 .4rem">${c ? `Ajouter des ${W.many}` : `${W.Many} <span class="req">*</span>`} : une ligne par ${W.one}, avec son effectif (facultatif, daté comme l'effectif global).</p>
        ${listBox({ kind: "units", rows: d.unitRows, cols: CRUD_COLS.units(d.type), msg: d.unitsMsg, caption: c ? `${W.Many} à ajouter` : W.Many,
          saveLabel: c ? `Enregistrer les ${W.many}` : "Enregistrer la liste",
          hint: c ? `Les ${W.many} enregistrées s'ajoutent aussitôt au client (avec leur effectif${d.type === "M" ? " et leur e-mail pro" : ""}). Une ${W.one} déjà utilisée ne se supprime pas.` : `Liste retenue pour la création du client (au moins une ${W.one}).` })}
        ${d.type === "M" ? `<p class="small muted" style="margin:.5rem 0 0">E-mail professionnel (facultatif, comme celui du client) : son nom de domaine limite l'accès des personnes de cette ${W.one}. Vide = domaine du client${d.emailPro ? ` (@${esc(E.domainOf(d.emailPro))})` : ", ou ouverte à tous"}.</p>` : ""}
      </section>

      ${c ? `<section class="card section-card"><h3>Options</h3><div class="choices">
        <label><input type="checkbox" name="supCreeCampagnes"${d.options && d.options.supCreeCampagnes ? " checked" : ""}> Le superviseur principal peut créer des campagnes</label></div>
        <span class="hint">Il crée et cible ses campagnes (liste, dates, ${W.many}) ; l'attribution des psychologues reste réservée à Yodan. Il ne voit jamais la liste nominative des réponses. Changement tracé dans l'historique.</span></section>` : ""}

      ${c ? "" : `<section class="card section-card"><h3>Compte principal · ${d.type === "E" ? "Superviseur principal" : "Administrateur de la mutuelle"}</h3><div class="form-grid">
        <label class="field"><span>Nom <span class="req">*</span></span><input type="text" name="compteNom" value="${esc(d.compteNom || "")}"></label>
        <label class="field"><span>E-mail <span class="req">*</span></span><input type="email" name="compteEmail" value="${esc(d.compteEmail || "")}"><span class="hint">Un mot de passe temporaire y sera envoyé ; il devra être changé à la première connexion.</span></label>
      </div></section>`}

      <section class="card section-card"><h3>Personnalisation de l'espace client</h3><div class="two-col">
        <div>
          <label class="field"><span>Couleur principale</span><span style="display:flex;gap:.5rem;align-items:center"><input type="color" name="theme" value="${esc(t.primary)}" data-theme-input style="width:56px;height:38px;border:0;padding:0"><code id="theme-code">${esc(t.primary)}</code><button type="button" class="btn sm ghost" data-act="theme-reset">Couleurs Yodan</button></span></label>
          <label class="field" style="margin-top:.8rem"><span>Logo (PNG, JPG ou SVG, 2 Mo max.)</span><input type="file" accept=".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml" data-logo-input><span class="hint">Fond transparent conseillé.</span></label>
          <div style="display:flex;gap:.6rem;align-items:center;margin-top:.5rem"><img id="logo-preview" class="logo-preview" src="${esc(d.logo || LOGO_YODAN)}" alt="Aperçu du logo"><button type="button" class="btn sm ghost" data-act="logo-reset">Logo Yodan</button></div>
        </div>
        <div><p class="small muted" style="margin-top:0">Aperçu (espace client, pages d'évaluation, PDF) :</p><div id="theme-preview">${themePreview(d)}</div></div>
      </div></section>

      <div class="form-actions"><button type="button" class="btn ghost" data-act="nav" data-screen="clients">Annuler</button><button class="btn" type="submit">${c ? "Enregistrer" : "Créer le client"}</button></div>
    </form>`;
  }
  /** Colonnes des tableaux de saisie (v1.8). Directions / régions : nom + effectif. Participants : sans direction (choisie au questionnaire). */
  const CRUD_COLS = {
    /* v1.9 : Mutuelle / Assurance ⇒ e-mail pro facultatif par région/entreprise (comme celui du client). */
    units: (type) => [{ key: "nom", label: E.UNIT_WORD[type].One }, { key: "effectif", label: "Effectif", type: "number" }, ...(type === "M" ? [{ key: "emailPro", label: "E-mail professionnel (facultatif)", type: "email" }] : [])],
    invitees: () => [{ key: "nom", label: "Nom" }, { key: "prenom", label: "Prénom" }, { key: "email", label: "E-mail professionnel", type: "email" }, { key: "tel", label: "Téléphone", type: "tel" }],
  };
  function emptyRow(kind) { return kind === "units" ? { nom: "", effectif: "", emailPro: "" } : { nom: "", prenom: "", email: "", tel: "" }; }
  /** Relit les champs du tableau `kind` (noms « kind-i-clé ») dans les lignes du brouillon. */
  function readCrud(form, kind, rows) {
    const fd = new FormData(form);
    return (rows || []).map((r, i) => { const o = { ...r }; Object.keys(r).forEach((k) => { const v = fd.get(`${kind}-${i}-${k}`); if (v !== null) { o[k] = String(v); } }); return o; });
  }
  /** Ajoute des lignes importées après les lignes remplies (les lignes vides de fin sont retirées). */
  function appendRows(rows, added) { const kept = (rows || []).filter((r) => Object.values(r).some((v) => String(v).trim())); return [...kept, ...added]; }
  /**
   * Liste de configuration (v1.8) : tableau CRUD (chaque ligne modifiable sur place, « Supprimer » par ligne, « Ajouter une ligne »).
   * En dessous, « Enregistrer » à gauche, « Importer » et « Télécharger le modèle » à droite. Un import ajoute ses lignes au tableau, à relire avant d'enregistrer.
   * @param {{ kind: "units"|"invitees", rows: object[], cols: {key: string, label: string, type?: string}[], caption: string, msg?: {kind: string, html: string}|null, saveLabel: string, hint: string, client?: string }} o
   */
  function listBox(o) {
    const n = o.rows.filter((r) => Object.values(r).some((v) => String(v).trim())).length;
    const input = (c, r, i) => `<input type="${c.type || "text"}"${c.type === "number" ? ' min="0" step="1" inputmode="numeric"' : ""} name="${o.kind}-${i}-${c.key}" value="${esc(r[c.key] ?? "")}" aria-label="${esc(`${c.label}, ligne ${i + 1}`)}">`;
    return `<div class="list-box" data-list="${o.kind}">
      <div class="table-wrap"><table class="rt crud"><caption class="sr-only">${esc(o.caption)}</caption>
        <thead><tr><th class="num">N°</th>${o.cols.map((c) => `<th>${esc(c.label)}</th>`).join("")}<th><span class="sr-only">Actions</span></th></tr></thead><tbody>
        ${o.rows.length ? o.rows.map((r, i) => `<tr>${td("Ligne", i + 1, "num muted")}${o.cols.map((c) => td(c.label, input(c, r, i))).join("")}${td("Actions", `<button type="button" class="btn sm danger" data-act="crud-del" data-kind="${o.kind}" data-i="${i}" aria-label="Supprimer la ligne ${i + 1}">Supprimer</button>`)}</tr>`).join("")
          : `<tr><td colspan="${o.cols.length + 2}" class="small muted">Aucune ligne : ajoutez-en une ou importez un fichier.</td></tr>`}
      </tbody></table></div>
      <div class="crud-foot"><button type="button" class="btn sm ghost" data-act="crud-add" data-kind="${o.kind}">+ Ajouter une ligne</button><span class="small muted">${plural(n, "ligne remplie", "lignes remplies")} · ${o.hint}</span></div>
      <div class="list-tools">
        <button type="button" class="btn sm" data-act="list-save" data-kind="${o.kind}">${o.saveLabel}</button>
        <span class="list-tools-right"><label class="btn sm ghost">Importer (.csv)<input type="file" accept=".csv,.txt" data-import-${o.kind === "units" ? "units" : "list"} hidden></label><button type="button" class="btn sm ghost" data-act="list-template" data-kind="${o.kind}"${o.client ? ` data-client="${o.client}"` : ""}>Télécharger le modèle</button></span>
      </div>
      ${o.msg ? `<div class="banner ${o.msg.kind}" role="status" style="margin-top:.6rem">${o.msg.html}</div>` : ""}
    </div>`;
  }
  /** Avertissement (non bloquant) : somme des directions ≠ effectif global, ou direction sans effectif. Calculé sur la saisie en cours. */
  function effectifGapBanner(d, c) {
    const W = E.UNIT_WORD[c.type];
    const vals = c.units.map((u) => ({ nom: u.nom, v: d.unitEffectifs[u.id] === "" || d.unitEffectifs[u.id] == null ? null : Number(d.unitEffectifs[u.id]) }));
    const missing = vals.filter((x) => x.v == null).map((x) => x.nom), somme = vals.reduce((s2, x) => s2 + (x.v || 0), 0), global = Number(d.effectif) || 0;
    if (!missing.length && somme === global) { return `<p class="small" style="margin:.5rem 0 0"><span class="badge VERT plain">OK</span> La somme des ${W.many} (${somme}) correspond à l'effectif global.</p>`; }
    return `<div class="banner warn" style="margin-top:.6rem">Avertissement : ${missing.length ? `${plural(missing.length, W.one, W.many)} sans effectif (${esc(missing.join(", "))}). ` : ""}${somme !== global ? `Somme des ${W.many} : <strong>${somme}</strong>, effectif global : <strong>${global}</strong> (écart ${somme - global > 0 ? "+" : ""}${somme - global}). ` : ""}L'enregistrement reste possible.</div>`;
  }
  /**
   * Jauge d'une dimension (v1.8, 10/12/2026) : la jauge seule, sans chiffre ni pourcentage à côté. Bandes rouge / orange / vert aux seuils
   * du BSPA, remplissage jusqu'à la moyenne sur 100, de la couleur de la zone. Toutes les parties, E compris. Valeur lue par les lecteurs d'écran (aria-label).
   */
  function dimGauge(x) {
    const lab = `<span>${esc(x.label)}${x.source ? ` <span class="muted small">(${x.source})</span>` : ""}</span>`;
    if (!x.zone) {
      /* Aucun bilan (vue Admin Yodan, sans seuil) : jauge vide, ni couleur ni zone, pour ne pas afficher un faux « Préoccupant ». */
      return `<div class="dim">${lab}<div class="dgauge" role="img" aria-label="${esc(x.label)} : aucun bilan" title="Aucun bilan"><div class="dg-track"></div></div><span class="val">–</span></div>`;
    }
    /* v1.8.2 (10/12/2026) : retour des chiffres des seuils sous la jauge et du score moyen (sur 100) dans la pastille, comme en v1.7. */
    const t = E.DIM_SEUILS[x.key], ticks = [t.orange, t.vert].sort((a, b) => a - b), fr = (v) => String(Math.round(v));
    return `<div class="dim" data-dim="${x.key}">${lab}
      <div class="dgauge" role="img" aria-label="${esc(x.label)} : moyenne ${x.moyenne} sur 100, ${E.DIM_ZONE_LIB[x.zone]}. ${esc(E.DIM_LECTURE[x.key])}" title="${esc(E.DIM_LECTURE[x.key])}">
        <div class="dg-track">${E.dimBands(x.key).map((b) => `<i class="dg-band z-${b.zone}" style="left:${b.from}%;width:${b.to - b.from}%"></i>`).join("")}<span class="dg-fill z-${x.zone}" style="width:${x.moyenne}%"></span>${ticks.map((v) => `<b class="dg-tick" style="left:${v}%"></b>`).join("")}</div>
        <div class="dg-scale" aria-hidden="true">${ticks.map((v) => `<span style="left:${v}%">${fr(v)}</span>`).join("")}</div>
      </div><span class="val z-${x.zone}" data-zone="${x.zone}" title="Score moyen sur 100">${x.moyenne}</span></div>`;
  }
  /**
   * Signaux d'alerte (v1.8.3, 10/12/2026) : la partie E n'est pas une moyenne sur 100 ⇒ carte à part, sous « Profils » et « Dimensions ».
   * Jauge de répartition des bilans par zone, en nombres (vert → orange → rouge). Rouge = signal fort exactement
   * (un item au maximum ou total ≥ 4/6). Masquée sous le seuil d'anonymat avec le reste du tableau de bord.
   */
  function alertCard(x) {
    const R = x.repartition, tot = E.ZONES.reduce((s2, z) => s2 + R[z].n, 0);
    /* v1.8.2 (10/12/2026) : nombres de bilans (et non plus pourcentages) dans les segments ; largeur toujours proportionnelle. */
    const bil = (n) => `${n} bilan${n > 1 ? "s" : ""}`;
    const aria = tot ? `${x.label} : ${E.ZONES.map((z) => `${E.DIM_ZONE_LIB[z]} ${bil(R[z].n)}`).join(", ")} sur ${tot} ; rouge = signal fort` : `${x.label} : aucun bilan`;
    const segs = tot ? E.ZONES.filter((z) => R[z].n).map((z) => `<span class="z-${z}" data-zone="${z}" data-n="${R[z].n}" style="width:${(R[z].n / tot) * 100}%" title="${E.DIM_ZONE_LIB[z]}${z === "ROUGE" ? " (signal fort)" : ""} : ${bil(R[z].n)} sur ${tot}">${(R[z].n / tot) * 100 >= 4 ? R[z].n : ""}</span>`).join("") : "";
    return `<div class="card alert-card" data-dim="${x.key}"><h3>${esc(x.label)}</h3>
      <p class="small muted" style="margin-top:-.3rem">Nombre de bilans dans chaque zone, sur <strong class="alert-total">${tot}</strong> bilan${tot > 1 ? "s" : ""}.</p>
      <div class="zsplit" role="img" aria-label="${esc(aria)}" title="${esc(E.DIM_LECTURE.E)}">${segs}</div>
      <div class="mini-legend"><span><i class="s-VERT"></i>Vert : bon</span><span><i class="s-ORANGE"></i>Orange : modéré</span><span><i class="s-ROUGE"></i>Rouge : signal fort (un item au niveau maximal ou un total d'au moins 4 sur 6)</span></div></div>`;
  }
  function themePreview(d) {
    const t = E.theme(d.theme);
    return `<div class="theme-preview"><div class="tp-head" style="background:${t.primary};color:${t.onPrimary}"><img src="${esc(d.logo || LOGO_YODAN)}" alt="">${esc(d.nom || "Nom du client")}</div>
      <div class="tp-body"><span class="btn sm" style="background:${t.primary};border-color:${t.primary};color:${t.onPrimary}">Bouton</span><span style="color:${t.ink};text-decoration:underline">Lien</span>
      <span class="small muted">Contraste texte/fond : ${E.contrast(t.primary, t.onPrimary).toFixed(1)} : 1 (≥ 4,5 requis)</span></div></div>`;
  }
  function readClientForm(form) {
    const fd = new FormData(form), d = S.ui.cf;
    ["nom", "emailPro", "secteur", "effectif", "effectifDate", "compteNom", "compteEmail", "theme"].forEach((k) => { if (fd.has(k)) { d[k] = fd.get(k); } });
    if (!d.id && fd.get("type")) { d.type = fd.get("type"); }
    d.tests = fd.getAll("tests");
    d.options = { ...(d.options || {}), supCreeCampagnes: !!fd.get("supCreeCampagnes") };
    d.unitEffectifs = d.unitEffectifs || {};
    d.unitRows = readCrud(form, "units", d.unitRows);
    d.unitEmails = d.unitEmails || {};
    for (const [k, v] of fd.entries()) { if (k.startsWith("ueff-")) { d.unitEffectifs[k.slice(5)] = String(v).trim(); } if (k.startsWith("umail-")) { d.unitEmails[k.slice(6)] = String(v).trim(); } }
  }

  /* ================= Comptes ================= */
  function viewAccounts(clientId) {
    const a = me(), c = client(clientId), W = E.UNIT_WORD[c.type];
    const list = S.db.accounts.filter((x) => x.clientId === clientId);
    const cov = c.type === "M" ? E.coverage(S.db, clientId) : null;
    const holes = cov ? cov.filter((x) => x.validateurs.length !== 1 || x.secondaires.length !== 1) : [];
    return `${a.role === "ADMIN_YODAN" ? `<div class="crumbs"><button type="button" data-act="nav" data-screen="clients">Clients</button> › ${esc(c.nom)}</div>` : ""}
    <div class="page-head"><div><p class="eyebrow">${esc(c.nom)} · ${c.type === "E" ? "Entreprise" : "Mutuelle / Assurance"}</p><h1>Comptes</h1></div><button class="btn" type="button" data-act="account-new" data-client="${c.id}">+ Créer un compte</button></div>
    ${a.role === "ADMIN_YODAN" ? `<div class="banner">Vous agissez <strong>pour le compte de ${esc(c.nom)}</strong>, à sa demande. Chaque action est inscrite dans l'historique avec la mention « par Yodan pour le compte du client ».</div>` : ""}
    ${!c.active ? '<div class="banner warn">Client désactivé : ses comptes ne peuvent pas se connecter.</div>' : ""}
    ${cov ? `<section class="card section-card"><h3>Couverture des ${W.many}</h3>${holes.length ? `<div class="banner warn">${plural(holes.length, W.one, W.many)} sans médecin-conseil ou superviseur secondaire unique : ses cas orange ne pourront pas être décidés.</div>` : `<p class="small muted" style="margin-top:0">Chaque ${W.one} a un médecin-conseil (niveau 1) et un superviseur secondaire (niveau 2), tous deux décideurs.</p>`}
      <div class="table-wrap"><table class="rt"><thead><tr><th>${W.One}</th><th>Médecin-conseil (niveau 1)</th><th>Superviseur secondaire (niveau 2)</th><th class="num">Délai</th></tr></thead><tbody>
      ${cov.map((x) => `<tr>${td(W.One, esc(x.unit.nom))}${td("Médecin-conseil", x.validateurs.length ? esc(x.validateurs.map((v) => v.nom).join(", ")) : '<span class="badge ORANGE">Aucun</span>')}${td("Superviseur secondaire", x.secondaires.length ? esc(x.secondaires.map((v) => v.nom).join(", ")) : '<span class="badge ORANGE">Aucun</span>')}${td("Délai", plural(x.unit.delayDays, "jour"), "num")}</tr>`).join("")}
      </tbody></table></div></section>` : ""}
    <section class="card section-card"><h3>Liste des comptes</h3><div class="table-wrap"><table class="rt"><thead><tr><th>Nom</th><th>E-mail</th><th>Rôle</th><th>${W.Many}</th><th>Statut</th><th>Dernière connexion</th><th>Actions</th></tr></thead><tbody>
    ${list.map((x) => {
      const editable = a.role === "ADMIN_YODAN" || x.role !== "ADMIN_MUTUELLE";
      return `<tr class="${x.active ? "" : "row-off"}">${td("Nom", esc(x.nom))}${td("E-mail", esc(x.email))}${td("Rôle", esc(E.ROLES[x.role]))}
      ${td(W.Many, ["VALIDATEUR", "SUP_SECONDAIRE"].includes(x.role) ? esc(x.units.map((u) => unitName(c.id, u)).join(", ")) : '<span class="muted">Toutes</span>')}
      ${td("Statut", x.active ? (x.mustChange ? '<span class="badge info">Actif · mot de passe temporaire</span>' : '<span class="badge VERT">Actif</span>') : '<span class="badge off">Désactivé</span>')}
      ${td("Dernière connexion", x.lastLogin ? E.fmtDateTime(x.lastLogin) : '<span class="muted">Jamais</span>')}
      ${td("Actions", editable ? `<div class="actions"><button class="btn sm ghost" type="button" data-act="account-edit" data-id="${x.id}">Modifier</button><button class="btn sm ghost" type="button" data-act="account-pwd" data-id="${x.id}">Renvoyer le mot de passe</button><button class="btn sm ${x.active ? "danger" : "ghost"}" type="button" data-act="account-toggle" data-id="${x.id}">${x.active ? "Désactiver" : "Réactiver"}</button></div>` : '<span class="small muted">Géré par Yodan</span>')}</tr>`;
    }).join("")}</tbody></table></div></section>
    ${c.type === "M" && a.role === "ADMIN_YODAN" ? delaysCard(c.id) : ""}`;
  }
  function delaysCard(clientId) {
    const c = client(clientId);
    return `<section class="card section-card"><h3>Délai de prise en charge par région/entreprise</h3>
    <p class="small muted" style="margin-top:0">Période qui démarre à la <strong>validation de l'avis du psychologue</strong> (pas à la fin du test) et pendant laquelle le superviseur secondaire peut revenir sur la décision du médecin-conseil. 7 jours par défaut. Un changement s'applique aux tests terminés ensuite.</p>
    <div class="table-wrap"><table class="rt"><thead><tr><th>Région/entreprise</th><th>Délai (jours)</th><th></th></tr></thead><tbody>
    ${c.units.map((u) => `<tr>${td("Région/entreprise", esc(u.nom))}${td("Délai (jours)", `<input type="number" min="1" max="60" value="${u.delayDays}" id="delay-${u.id}" aria-label="Délai pour ${esc(u.nom)}" style="width:90px;padding:.3rem;border:1px solid #b8c3d0;border-radius:4px">`)}${td("", `<button class="btn sm" type="button" data-act="delay-save" data-client="${c.id}" data-unit="${u.id}">Enregistrer</button>`)}</tr>`).join("")}
    </tbody></table></div></section>`;
  }
  function accountModal(draft, errors = []) {
    const a = me(), c = client(draft.clientId), W = E.UNIT_WORD[c.type];
    const roles = E.ROLES_BY_TYPE[c.type].filter((r) => a.role === "ADMIN_YODAN" || r !== "ADMIN_MUTUELLE");
    const needUnits = ["VALIDATEUR", "SUP_SECONDAIRE"].includes(draft.role);
    const others = S.db.accounts.filter((x) => x.clientId === c.id && x.active && x.id !== draft.id && x.role === draft.role);
    return `<h2>${draft.id ? "Modifier le compte" : "Créer un compte"}</h2>
    ${errors.length ? `<div class="banner err" role="alert"><ul>${errors.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
    <form data-form="account" novalidate><div class="form-grid">
      <label class="field"><span>Nom <span class="req">*</span></span><input type="text" name="nom" value="${esc(draft.nom || "")}"></label>
      <label class="field"><span>E-mail <span class="req">*</span></span><input type="email" name="email" value="${esc(draft.email || "")}"></label>
      <label class="field full"><span>Rôle <span class="req">*</span></span><select name="role" data-account-role>${roles.map((r) => opt(r, E.ROLES[r], draft.role)).join("")}</select></label>
      ${needUnits ? `<fieldset class="field full"><legend>${W.Many} attribuées <span class="req">*</span></legend><div class="choices">
        ${c.units.map((u) => { const taken = others.find((x) => x.units.includes(u.id)); return `<label class="${taken ? "disabled" : ""}"><input type="checkbox" name="units" value="${u.id}"${(draft.units || []).includes(u.id) ? " checked" : ""}${taken ? " disabled" : ""}> ${esc(u.nom)}${taken ? ` <span class="small muted">(couverte par ${esc(taken.nom)})</span>` : ""}</label>`; }).join("")}
      </div><span class="hint">Chaque ${W.one} a un et un seul ${E.ROLES[draft.role].toLowerCase()}.</span></fieldset>` : ""}
    </div>
    ${!draft.id ? '<p class="small muted">Un mot de passe temporaire est envoyé par e-mail ; il devra être changé à la première connexion.</p>' : ""}
    <div class="form-actions"><button type="button" class="btn ghost" data-act="modal-close">Annuler</button><button class="btn" type="submit">${draft.id ? "Enregistrer" : "Créer le compte"}</button></div></form>`;
  }

  /* ================= Campagnes ================= */
  /** Cible d'une campagne : « Toutes » ou la liste des directions / régions ciblées (v1.6). */
  function targetLabel(k) {
    const c = client(k.clientId), W = E.UNIT_WORD[c.type];
    return k.unitIds && k.unitIds.length ? esc(k.unitIds.map((id) => unitName(c.id, id)).join(", ")) : `<span class="muted">Toutes les ${W.many}</span>`;
  }
  function viewCampaigns() {
    const c = client(S.params.clientId), f = S.ui.kf, admin = me().role === "ADMIN_YODAN";
    const rows = S.db.campaigns.filter((k) => k.clientId === c.id
      && (!f.nom || k.nom.toLowerCase().includes(f.nom.toLowerCase())) && (!f.test || k.test === f.test) && (!f.statut || E.campaignStatus(k, S.now) === f.statut)
      && (!f.from || E.day(k.end) >= E.day(f.from)) && (!f.to || E.day(k.start) <= E.day(f.to)))
      .sort((x, y) => E.day(y.start) - E.day(x.start));
    const psyCell = (k) => k.psychologueIds.length
      ? (admin ? esc(k.psychologueIds.map((id) => E.byId(S.db.accounts, id)).map((p) => p.nom + (p.active ? "" : " (désactivé)")).join(", ")) : `<span class="badge VERT plain">${plural(k.psychologueIds.length, "psychologue")} attribué${k.psychologueIds.length > 1 ? "s" : ""}</span>`)
      : `<span class="badge ORANGE">À attribuer${admin ? "" : " par Yodan"}</span>`;
    return `${admin ? `<div class="crumbs"><button type="button" data-act="nav" data-screen="clients">Clients</button> › ${esc(c.nom)}</div>` : ""}
    <div class="page-head"><div><p class="eyebrow">${esc(c.nom)}${admin ? "" : " · " + esc(E.ROLES[me().role])}</p><h1>Campagnes</h1></div><button class="btn" type="button" data-act="nav" data-screen="campaignForm" data-client="${c.id}"${c.active ? "" : " disabled"}>+ Créer une campagne</button></div>
    ${admin ? "" : `<p class="muted small" style="margin-top:-.5rem">Vous lancez les évaluations de votre ${c.type === "M" ? "mutuelle" : "organisation"}. Les psychologues sont attribués par Yodan.${me().role === "VALIDATEUR" ? " Les dossiers à décider sont dans « Décisions »." : me().role === "SUP_PRINCIPAL" ? " Option activée par Yodan pour votre organisation. Les résultats restent visibles uniquement en statistiques, dans le tableau de bord." : " Les résultats individuels et les décisions ne sont pas visibles ici."}</p>`}
    <div class="filters card">
      <label class="field"><span>Nom</span><input type="text" data-filter="kf.nom" value="${esc(f.nom || "")}"></label>
      <label class="field"><span>Période du</span><input type="date" data-filter="kf.from" value="${esc(f.from || "")}"></label>
      <label class="field"><span>au</span><input type="date" data-filter="kf.to" value="${esc(f.to || "")}"></label>
      <label class="field"><span>Test</span><select data-filter="kf.test"><option value="">Tous</option>${c.tests.map((t) => opt(t, t, f.test)).join("")}</select></label>
      <label class="field"><span>Statut</span><select data-filter="kf.statut"><option value="">Tous</option>${Object.entries(E.CAMPAIGN_STATUS).map(([k, l]) => opt(k, l, f.statut)).join("")}</select></label>
    </div>
    <div class="table-wrap"><table class="rt"><thead><tr><th>Campagne</th><th>Cible</th><th>Test</th><th>Période</th><th>Statut</th><th>Psychologues</th><th class="num">Personnes sélectionnées</th><th class="num">Bilans</th><th>Actions</th></tr></thead><tbody>
    ${rows.length ? rows.map((k) => `<tr>${td("Campagne", `<strong>${esc(k.nom)}</strong>`)}${td("Cible", targetLabel(k))}${td("Test", k.test)}${td("Période", `${E.fmtDate(E.day(k.start))} → ${E.fmtDate(E.day(k.end))}`)}${td("Statut", statusBadge(E.campaignStatus(k, S.now)))}
      ${td("Psychologues", psyCell(k))}
      ${td("Personnes sélectionnées", S.db.invitees.filter((i) => i.campaignId === k.id).length, "num")}${td("Bilans", S.db.responses.filter((r) => r.campaignId === k.id && r.completedAt <= S.now).length, "num")}
      ${td("Actions", `<div class="actions">${admin ? `<button class="btn sm" type="button" data-act="nav" data-screen="campaign" data-campaign="${k.id}">Entrer</button><button class="btn sm ghost" type="button" data-act="psy-assign" data-id="${k.id}">Psychologues</button>` : ""}<button class="btn sm ghost" type="button" data-act="qr" data-id="${k.id}">Voir le QR code</button>${endButton(k)}</div>`)}</tr>`).join("") : `<tr class="empty"><td colspan="9">Aucune campagne.</td></tr>`}
    </tbody></table></div>`;
  }
  /** « Rouvrir » (terminée) ou « Prolonger » (en cours) : nouvelle date de fin (07/12/2026). */
  function endButton(k, cls = "btn sm") {
    const act = E.campaignEndAction(S.db, me(), k, S.now);
    return act ? `<button class="${cls}${act === "Rouvrir" ? "" : " ghost"}" type="button" data-act="campaign-end" data-id="${k.id}">${act}</button>` : "";
  }
  function campaignEndModal(k, error = "", value = "") {
    const st = E.campaignStatus(k, S.now), reopen = st === "TERMINEE", min = E.minCampaignEnd(k, S.now);
    return `<h2>${reopen ? "Rouvrir la campagne" : "Prolonger la campagne"}</h2>
    <dl class="kv"><dt>Campagne</dt><dd>${esc(k.nom)}</dd><dt>Période actuelle</dt><dd>${E.fmtDate(E.day(k.start))} → ${E.fmtDate(E.day(k.end))}</dd><dt>Statut</dt><dd>${statusBadge(st)}</dd></dl>
    ${error ? `<div class="banner err" role="alert" style="margin-top:1rem">${esc(error)}</div>` : ""}
    <form data-form="campaign-end" data-id="${k.id}" novalidate>
      <label class="field" style="margin-top:1rem"><span>Nouvelle date de fin <span class="req">*</span></span><input type="date" name="end" min="${min}" value="${esc(value)}" required>
        <span class="hint">${reopen ? "La campagne redevient « En cours » dès aujourd'hui : le lien et le QR code fonctionnent à nouveau." : `La campagne reste ouverte jusqu'à la nouvelle date (au plus tôt le ${E.fmtDate(E.day(min))}).`} Aucun e-mail n'est envoyé automatiquement${me().role === "ADMIN_YODAN" ? " ; la relance reste possible depuis l'onglet Participants" : ""}.</span></label>
      <div class="form-actions"><button type="button" class="btn ghost" data-act="modal-close">Annuler</button><button class="btn" type="submit">${reopen ? "Rouvrir" : "Prolonger"}</button></div>
    </form>`;
  }
  /** Exemple de liste (données fictives) : lignes du tableau des participants. */
  function sampleList(c) {
    const dom = c.emailPro ? E.domainOf(c.emailPro) : "mail.exemple.test";
    const ppl = [["Kouassi", "Awa"], ["Traoré", "Yao"], ["Bamba", "Mariam"], ["Diallo", "Serge"], ["Aka", "Esther"], ["Konan", "Ibrahim"]];
    return ppl.map(([n, p], i) => ({ nom: n, prenom: p, email: `${p.toLowerCase()}.${n.toLowerCase().replace("é", "e")}${700 + i}@${dom}`, tel: `07 00 11 22 ${String(30 + i)}` }));
  }
  function viewCampaignForm() {
    const c = client(S.params.clientId), d = S.ui.kd || (S.ui.kd = { test: c.tests[0], inviteeRows: [emptyRow("invitees")], psychologueIds: [], unitIds: [], holder: true, errors: [] });
    /* Comme l'application : le titulaire du compte client est proposé (case cochée par défaut) comme premier participant. */
    const holder = E.holderOf(S.db, c.id);
    const parsed = d.checked ? E.inviteesWithHolder(S.db, c, E.checkInviteeRows(S.db, c.id, d.inviteeRows, d.unitIds), d) : null;
    const W = E.UNIT_WORD[c.type];
    const admin = me().role === "ADMIN_YODAN";
    const psys = S.db.accounts.filter((x) => x.role === "PSYCHOLOGUE" && x.active);
    const psySection = admin
      ? `<section class="card section-card"><h3>Psychologues chargés des entretiens <span class="small muted">(facultatif)</span></h3>
        <fieldset class="field"><legend>Psychologues actifs</legend><div class="choices">${psys.map((p) => `<label><input type="checkbox" name="psychologueIds" value="${p.id}"${(d.psychologueIds || []).includes(p.id) ? " checked" : ""}> ${esc(p.nom)}${p.mustChange ? ' <span class="small muted">(invitation en attente)</span>' : ""}</label>`).join("")}</div>
        <span class="hint">Facultatif : vous pourrez les attribuer plus tard depuis la liste des campagnes. Tant qu'aucun psychologue n'est attribué, les entretiens ne peuvent pas commencer.</span></fieldset></section>`
      : '<div class="banner">Les psychologues seront attribués par Yodan. Tant qu\'aucun psychologue n\'est attribué, les entretiens ne peuvent pas commencer.</div>';
    return `${admin ? `<div class="crumbs"><button type="button" data-act="nav" data-screen="clients">Clients</button> › <button type="button" data-act="nav" data-screen="campaigns" data-client="${c.id}">${esc(c.nom)}</button> ›</div>` : '<div class="crumbs"><button type="button" data-act="nav" data-screen="campaigns">← Campagnes</button></div>'}
    <div class="page-head"><div><p class="eyebrow">${esc(c.nom)}</p><h1>Créer une campagne</h1></div></div>
    ${d.errors.length ? `<div class="banner err" role="alert"><strong>À corriger :</strong><ul>${d.errors.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
    <form data-form="campaign" novalidate>
      <section class="card section-card"><h3>Campagne</h3><div class="form-grid">
        <label class="field"><span>Nom <span class="req">*</span></span><input type="text" name="nom" value="${esc(d.nom || "")}" placeholder="Ex. : Bilan annuel 2027"></label>
        <label class="field"><span>Test <span class="req">*</span></span><select name="test">${c.tests.map((t) => opt(t, t, d.test)).join("")}</select><span class="hint">Parmi les tests activés pour ce client.</span></label>
        <label class="field"><span>Date de début <span class="req">*</span></span><input type="date" name="start" value="${esc(d.start || "")}"></label>
        <label class="field"><span>Date de fin <span class="req">*</span></span><input type="date" name="end" value="${esc(d.end || "")}"></label>
      </div><p class="small muted">Le statut (à venir, en cours, terminée) découle des dates. Effectif retenu : celui enregistré à la date de début.</p></section>
      <section class="card section-card"><h3>Cible</h3>
        <fieldset class="field"><legend>${W.Many} concernées</legend><div class="choices">${c.units.map((u) => `<label><input type="checkbox" name="unitIds" value="${u.id}"${(d.unitIds || []).includes(u.id) ? " checked" : ""}> ${esc(u.nom)}</label>`).join("")}</div>
        <span class="hint">Cochez une ou plusieurs ${W.many}. Aucune case cochée = toutes les ${W.many} (campagne générale). Au questionnaire, chaque personne choisit sa ${W.one} parmi celles cochées (rattachement d'office si une seule est cochée).</span></fieldset></section>
      <section class="card section-card"><h3>Personnes à évaluer</h3>
        <p class="small muted" style="margin-top:0">Une ligne par personne <span class="req">*</span> : nom, prénom, e-mail professionnel, téléphone (obligatoire, pour l'appel d'entretien). La ${W.one} n'est pas demandée ici : la personne la choisit au questionnaire. Cette liste sert au suivi et aux relances ; elle ne limite pas l'accès.</p>
        ${holder ? `<fieldset class="holder-box"><legend><strong>Premier participant : titulaire du compte (${esc(E.ROLES[holder.role])})</strong></legend>
          <label class="check"><input type="checkbox" name="holder" value="1"${d.holder ? " checked" : ""}> Inclure ${esc(holder.email)} dans la campagne</label>
          <p class="hint" style="margin:.3rem 0 0">Seul son e-mail est nécessaire : il complétera son nom, son téléphone et sa ${W.one} en répondant au questionnaire. Décochez s'il ne participe pas.</p></fieldset>` : ""}
        ${listBox({ kind: "invitees", rows: d.inviteeRows, cols: CRUD_COLS.invitees(), caption: "Personnes à évaluer", client: c.id,
          saveLabel: "Enregistrer la liste",
          hint: "Le modèle contient l'en-tête et deux lignes fictives à remplacer.",
          msg: !parsed && d.importMsg ? d.importMsg : parsed ? { kind: parsed.errors.length || !parsed.rows.length ? "warn" : "ok", html: `${parsed.errors.length || !parsed.rows.length ? "Liste à corriger : " : "Liste enregistrée : "}${parsed.rows.length} personne${parsed.rows.length > 1 ? "s" : ""} valide${parsed.rows.length > 1 ? "s" : ""}${parsed.errors.length ? `, ${plural(parsed.errors.length, "erreur")} :<ul>${parsed.errors.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "."}` } : null })}
      </section>
      ${psySection}
      <div class="form-actions"><button type="button" class="btn ghost" data-act="nav" data-screen="campaigns" data-client="${c.id}">Annuler</button><button class="btn" type="submit">Créer la campagne</button></div>
    </form>`;
  }
  function readCampaignForm(form) { const fd = new FormData(form), d = S.ui.kd; ["nom", "test", "start", "end"].forEach((k) => { d[k] = fd.get(k); }); d.holder = !!fd.get("holder"); d.psychologueIds = fd.getAll("psychologueIds"); d.unitIds = fd.getAll("unitIds"); d.inviteeRows = readCrud(form, "invitees", d.inviteeRows); }
  function psyAssignModal(k, error = "") {
    const psys = S.db.accounts.filter((x) => x.role === "PSYCHOLOGUE" && (x.active || k.psychologueIds.includes(x.id)));
    return `<h2>Psychologues de la campagne</h2><p class="muted" style="margin-top:0">${esc(k.nom)} · ${esc(client(k.clientId).nom)}</p>
    ${error ? `<div class="banner err" role="alert">${esc(error)}</div>` : ""}
    <form data-form="psy-assign" data-id="${k.id}" novalidate><div class="choices">${psys.map((p) => `<label class="${p.active ? "" : "disabled"}"><input type="checkbox" name="psychologueIds" value="${p.id}"${k.psychologueIds.includes(p.id) && p.active ? " checked" : ""}${p.active ? "" : " disabled"}> ${esc(p.nom)}${p.active ? "" : ' <span class="small muted">(désactivé : rapports conservés)</span>'}</label>`).join("")}</div>
    <p class="small muted">Un psychologue retiré perd l'accès aux dossiers de la campagne ; ses rapports et avis déjà saisis sont conservés.</p>
    <div class="form-actions"><button type="button" class="btn ghost" data-act="modal-close">Annuler</button><button class="btn" type="submit">Enregistrer</button></div></form>`;
  }

  function qrCanvasUrl(text) {
    if (typeof window.qrcode !== "function") { return null; }
    const qr = window.qrcode(0, "M"); qr.addData(text); qr.make();
    const n = qr.getModuleCount(), cell = 8, m = 4, size = (n + m * 2) * cell;
    const cv = document.createElement("canvas"); cv.width = cv.height = size;
    const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, size, size); g.fillStyle = "#000";
    for (let r = 0; r < n; r++) { for (let c = 0; c < n; c++) { if (qr.isDark(r, c)) { g.fillRect((c + m) * cell, (r + m) * cell, cell, cell); } } }
    return cv.toDataURL("image/png");
  }
  function qrModal(k, created = false) {
    const link = E.campaignLink(k), url = qrCanvasUrl(link);
    return `<h2>${created ? "Campagne créée" : "QR code de la campagne"}</h2><p class="muted" style="margin-top:0">${esc(k.nom)} · ${esc(client(k.clientId).nom)}</p>
    <div class="qr-box">${url ? `<img src="${url}" alt="QR code du lien de la campagne">` : '<div class="banner warn">QR code indisponible (bibliothèque non chargée, hors ligne).</div>'}</div>
    <p class="small"><strong>Lien unique :</strong></p><div class="copy-line"><span style="flex:1">${esc(link)}</span><button type="button" class="btn sm ghost" data-act="copy" data-text="${esc(link)}">Copier</button></div>
    <div class="form-actions">${url ? `<a class="btn ghost" href="${url}" download="qr-campagne-${esc(k.token)}.png">Télécharger le QR code (PNG)</a>` : ""}${created ? `<button type="button" class="btn" data-act="nav" data-screen="campaign" data-campaign="${k.id}">Entrer dans la campagne</button>` : '<button type="button" class="btn" data-act="modal-close">Fermer</button>'}</div>`;
  }

  /* ================= Campagne : tableau de bord + participants ================= */
  function viewCampaign() {
    const k = camp(S.params.campaignId), c = client(k.clientId), tab = S.params.tab || "dash";
    return `<div class="crumbs"><button type="button" data-act="nav" data-screen="clients">Clients</button> › <button type="button" data-act="nav" data-screen="campaigns" data-client="${c.id}">${esc(c.nom)}</button> ›</div>
    <div class="page-head"><div><p class="eyebrow">${esc(c.nom)} · ${k.test}</p><h1>${esc(k.nom)}</h1><div class="small">${statusBadge(E.campaignStatus(k, S.now))} ${E.fmtDate(E.day(k.start))} → ${E.fmtDate(E.day(k.end))} · cible : ${targetLabel(k)}</div>
      <div class="small" style="margin-top:.3rem">Psychologues : ${k.psychologueIds.length ? esc(k.psychologueIds.map((id) => E.byId(S.db.accounts, id).nom).join(", ")) : '<span class="badge ORANGE">à attribuer</span>'}</div></div>
      <div class="actions">${endButton(k, "btn")}<button class="btn ghost" type="button" data-act="psy-assign" data-id="${k.id}">Psychologues</button><button class="btn ghost" type="button" data-act="qr" data-id="${k.id}">Lien et QR code</button></div></div>
    <div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="${tab === "dash"}" data-act="tab" data-tab="dash">Tableau de bord</button><button type="button" role="tab" aria-selected="${tab === "parts"}" data-act="tab" data-tab="parts">Participants</button></div>
    ${tab === "dash" ? dashboardBlock(me(), { ...S.ui.dash, clientId: c.id }) : participantsBlock(k)}`;
  }

  function viewSupDashboard() {
    const a = me(), c = client(a.clientId);
    return `<div class="page-head"><div><p class="eyebrow">${esc(c.nom)} · ${esc(E.ROLES[a.role])}</p><h1>Tableau de bord</h1></div></div>
    ${a.role === "SUP_SECONDAIRE" ? `<div class="banner">Vos régions/entreprises : ${esc(a.units.map((u) => unitName(c.id, u)).join(", "))}.</div>` : ""}
    ${dashboardBlock(a, { ...S.ui.dash, clientId: c.id })}`;
  }

  function dashboardBlock(a, f) {
    const c = client(f.clientId), W = E.UNIT_WORD[c.type];
    const units = E.allowedUnits(S.db, a, c.id);
    const d = E.dashboard(S.db, a, f, S.now);
    const g = f.popKey ? E.GROUPS.find((x) => x.key === f.popKey) : null;
    const filters = `<div class="filters card">
      <label class="field"><span>${W.One}</span><select data-filter="dash.unitId"><option value="">${a.role === "SUP_SECONDAIRE" ? "Toutes mes régions/entreprises" : "Toutes"}</option>${units.map((u) => opt(u, unitName(c.id, u), f.unitId)).join("")}</select></label>
      <label class="field"><span>Campagne</span><select data-filter="dash.campaignId"><option value="">Toutes les campagnes</option>${S.db.campaigns.filter((k) => k.clientId === c.id).sort((x, y) => E.day(y.start) - E.day(x.start)).map((k) => opt(k.id, k.nom, f.campaignId)).join("")}</select></label>
      <label class="field"><span>Population</span><select data-filter="dash.popKey"><option value="">Tout le monde</option>${E.GROUPS.map((x) => opt(x.key, x.label, f.popKey)).join("")}</select></label>
      ${g ? `<label class="field"><span>${esc(g.label)}</span><select data-filter="dash.popValue"><option value="">Choisir…</option>${g.values.map((v) => opt(v, v, f.popValue)).join("")}</select></label>` : ""}
      <div class="grow"><button class="btn ghost" type="button" data-act="dash-export"${d ? "" : " disabled"}>Exporter en PDF</button></div>
    </div>`;
    if (!d) { return filters + '<div class="banner err">Accès refusé.</div>'; }
    /*
     * v1.13 : « Exporter en PDF ». Chaque bloc `[data-pdf]` est capturé séparément (une image par section), puis les sections sont
     * empilées dans un PDF A4 sans jamais être coupées. L'en-tête (client, campagne, filtres, date) est répété en haut de chaque page ;
     * `.no-export` = commandes exclues (filtres, boutons, pastilles).
     */
    const ctx = dashExportContext(a, f);
    const head = `<div class="export-head"><div><p class="eyebrow">${esc(ctx.eyebrow)}</p><h2>${esc(ctx.titre)}</h2>
      <p class="small">${ctx.filtres.map((x) => `${esc(x[0])} : <strong>${esc(x[1])}</strong>`).join(" · ")}</p></div>
      <p class="small muted">Exporté le ${esc(ctx.date)} · données agrégées</p></div>`;
    const area = (html) => `${filters}<div class="dash-export-area" id="dash-capture">${head}${html}</div>`;
    const p = d.participation, kf = f.campaignId ? camp(f.campaignId) : null;
    const effLabel = f.unitId ? `Effectif de la ${W.one} à la date de la campagne`
      : kf && kf.unitIds && kf.unitIds.length ? `Effectif des ${W.many} ciblées à la date de la campagne`
      : a.role === "SUP_SECONDAIRE" ? "Effectif de vos régions/entreprises à la date de la campagne" : "Effectif global à la date de la campagne";
    const part = `<div class="particip" data-pdf="participation">
      <div class="card"><div class="v">${p.effectif ?? "—"}</div><div class="l">${effLabel}${p.effectif == null ? (f.campaignId ? ` (effectif non saisi pour ${f.unitId ? `cette ${W.one}` : `ces ${W.many}`} à cette date)` : " (choisir une campagne)") : ""}</div></div>
      <div class="card"><div class="v">${p.selectionnes ?? "—"}</div><div class="l">Personnes sélectionnées${p.selectionnes == null ? ` (la liste n'est pas répartie par ${W.one})` : ""}</div></div>
      <div class="card"><div class="v">${p.repondu}${p.taux != null ? ` <span class="small muted">(${String(p.taux).replace(".", ",")} % de l'effectif)</span>` : ""}</div><div class="l">Personnes ayant répondu</div></div>
      <div class="card"><div class="v">${p.horsListe}</div><div class="l">dont hors liste</div></div></div>`;
    if (d.masked) { return area(part + `<div class="card masked-card" data-pdf="masque"><h3>Statistiques masquées</h3><p class="muted">Moins de ${E.SEUIL_ANONYMAT} réponses pour cette sélection : les résultats ne sont pas affichés, pour qu'aucune personne ne puisse être reconnue.</p></div>`); }
    const K = d.kpis, tot = K.bilans || 1;
    const tiles = `<div class="tiles" data-pdf="chiffres-cles">
      <div class="tile"><div class="v">${K.bilans}</div><div class="l">Bilans terminés</div></div>
      <div class="tile VERT"><div class="v">${K.VERT}</div><div class="l">Satisfaisant</div></div>
      <div class="tile ORANGE"><div class="v">${K.ORANGE}</div><div class="l">Vigilance</div></div>
      <div class="tile ROUGE"><div class="v">${K.ROUGE}</div><div class="l">À prendre en charge</div></div></div>`;
    const donut = (() => {
      const R = 52, C = 2 * Math.PI * R; let off = 0;
      const segs = E.ZONES.map((z) => { const len = (K[z] / tot) * C; const s = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="var(--${z.toLowerCase()})" stroke-width="20" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"></circle>`; off += len; return s; }).join("");
      return `<div class="donut-wrap"><svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label="Répartition des profils">${segs}<text x="70" y="78" text-anchor="middle" font-family="Bebas Neue, Impact" font-size="28" fill="#002C4C">${K.bilans}</text></svg>
        <ul class="legend">${E.ZONES.map((z) => `<li><span><span class="sw s-${z}"></span>${E.ZONE[z].libelle}</span><strong>${K[z]}</strong><span class="muted">${Math.round((K[z] / tot) * 100)} %</span></li>`).join("")}</ul></div>`;
    })();
    /* v1.8.3 : jauges de moyenne pour A à D seulement ; la partie E (signaux d'alerte) a sa propre carte, sous cette rangée. */
    const dims = `<div class="dims">${d.dims.filter((x) => x.key !== "E").map((x) => dimGauge(x)).join("")}
      <p class="small muted dims-note">Bien-être et vécu au travail : plus c'est haut, mieux c'est. Stress et épuisement : plus c'est bas, mieux c'est.</p></div>`;
    /* « Ce que disent les réponses » (v1.6) : part des bilans ayant donné une des réponses les plus défavorables (1 sur 3 choix, 2 à partir de 4), question par question. */
    /* v1.12 : les 5 parties sont rendues ; l'écran n'affiche que la partie choisie, le PDF les montre toutes (une section par partie), chacune avec son titre. */
    const pk = S.ui.dashPart || "A";
    const partBlock = (sec) => {
      const its = d.items.filter((x) => x.part === sec.key);
      const sameLabels = its.every((x) => x.defavLabels.join("|") === its[0].defavLabels.join("|"));
      return `<div class="sig-part${sec.key === pk ? "" : " export-only"}" data-part="${sec.key}" data-pdf="reponses-${sec.key}"><h4 class="export-only">${sec.key}. ${esc(sec.titre)}</h4>
      ${sameLabels ? `<p class="small" style="margin:.6rem 0 .2rem">Réponses comptées : <strong>${esc(its[0].defavLabels.map((l) => `« ${l} »`).join(" ou "))}</strong></p>` : ""}
      <div class="hbars">${its.map((x) => `<div class="hbar" title="${esc(`${x.n} bilans sur ${K.bilans}`)}"><div class="t">${esc(x.text)}${sameLabels ? "" : `<span class="small muted"> · ${esc(x.defavLabels.map((l) => `« ${l} »`).join(" ou "))}</span>`}</div>
        <div class="track" role="img" aria-label="${esc(`${x.taux} % (${x.n} bilans sur ${K.bilans})`)}"><span class="fill" style="width:${x.taux}%"></span></div><span class="v">${x.taux} %<span class="small muted"> · ${x.n}</span></span></div>`).join("")}</div>
      <p class="small muted" style="margin:.5rem 0 0">Partie « ${esc(sec.titre)} ». Indicateur collectif : il ne désigne personne et ne remplace pas l'entretien.</p></div>`;
    };
    const signals = `<div class="card"><div data-pdf="reponses-intro"><h3>Ce que disent les réponses</h3>
      <p class="small muted" style="margin-top:-.3rem">Pour chaque question : part des ${K.bilans} bilans ayant choisi la réponse la plus défavorable (questions à 3 choix) ou l'une des 2 plus défavorables (4 choix ou plus). Mêmes bilans que les chiffres ci-dessus.</p></div>
      <div class="chips no-export" role="group" aria-label="Partie du questionnaire">${E.SECTIONS.map((x) => `<button type="button" data-act="dash-part" data-part="${x.key}" aria-pressed="${x.key === pk}">${x.key}. ${esc(x.titre)}</button>`).join("")}</div>
      ${E.SECTIONS.map(partBlock).join("")}</div>`;
    const shown = shownGroupKeys();
    const groups = `<div class="chips no-export" role="group" aria-label="Groupes affichés">${E.GROUPS.map((x) => `<button type="button" data-act="group-toggle" data-key="${x.key}" aria-pressed="${shown.includes(x.key)}">${esc(x.label)}</button>`).join("")}</div>
      <div class="group-grid">${d.groups.filter((x) => shown.includes(x.key)).map((grp) => `<div class="card"><h3>${esc(grp.label)}</h3>
        ${grp.rows.map((r) => r.masked
          ? `<div class="grow-row"><span>${esc(r.label)}</span><div class="stack masked" title="Moins de ${E.SEUIL_ANONYMAT} réponses"></div><span class="small muted">&lt; 5</span></div>`
          : `<div class="grow-row"><span>${esc(r.label)}</span><div class="stack" aria-label="${esc(`${r.label} : ${r.VERT} satisfaisant, ${r.ORANGE} vigilance, ${r.ROUGE} à prendre en charge`)}">${r.total ? E.ZONES.map((z) => `<span class="s-${z}" style="width:${(r[z] / r.total) * 100}%"></span>`).join("") : ""}</div><strong>${r.total}</strong></div>`).join("")}
        <div class="mini-legend"><span><i class="s-VERT"></i>Satisfaisant</span><span><i class="s-ORANGE"></i>Vigilance</span><span><i class="s-ROUGE"></i>À prendre en charge</span>${grp.rows.some((r) => r.masked) ? "<span>▨ moins de 5</span>" : ""}</div>
        ${grp.multi ? '<p class="small muted" style="margin:.3rem 0 0">Plusieurs choix possibles par personne.</p>' : ""}</div>`).join("")}</div>`;
    const comp = `<div class="card" data-pdf="comparaison"><h3>Comparaison des campagnes</h3><div class="table-wrap"><table class="rt"><thead><tr><th>Campagne</th><th class="num">Bilans</th><th class="num">Satisfaisant</th><th class="num">Vigilance</th><th class="num">À prendre en charge</th><th class="num">Bien-être moyen</th></tr></thead><tbody>
      ${d.comparison.map((x) => x.masked ? `<tr>${td("Campagne", esc(x.nom))}${td("Bilans", '<span class="muted">moins de 5</span>', "num")}${td("Satisfaisant", "—", "num")}${td("Vigilance", "—", "num")}${td("À prendre en charge", "—", "num")}${td("Bien-être moyen", "—", "num")}</tr>`
        : `<tr${x.campaignId === f.campaignId ? ' style="font-weight:700"' : ""}>${td("Campagne", esc(x.nom))}${td("Bilans", x.bilans, "num")}${td("Satisfaisant", x.VERT, "num")}${td("Vigilance", x.ORANGE, "num")}${td("À prendre en charge", x.ROUGE, "num")}${td("Bien-être moyen", x.bienEtre ?? "—", "num")}</tr>`).join("")}
    </tbody></table></div></div>`;
    return area(`${!d.threshold ? '<div class="banner small" data-pdf="avertissement">Vue Admin Yodan : le seuil d\'anonymat (moins de 5) ne s\'applique pas.</div>' : ""}${tiles}${part}
      <div class="dash-row" data-pdf="profils-dimensions"><div class="card"><h3>Profils</h3>${donut}</div><div class="dash-col"><div class="card dims-card"><h3>Dimensions (moyenne sur 100)</h3>${dims}</div>
        ${alertCard(d.dims.find((x) => x.key === "E"))}</div></div>
      ${signals}
      <div data-pdf="groupes"><h2>Par groupe</h2>${groups}</div>${comp}`);
  }

  /** Groupes affichés (par défaut + pastilles activées) : ce sont eux qui figurent dans le PDF exporté. */
  const shownGroupKeys = () => E.GROUPS.filter((x) => x.defaut || S.ui.extraGroups.includes(x.key)).map((x) => x.key);
  const dashClientId = (a) => (a.role === "ADMIN_YODAN" ? camp(S.params.campaignId).clientId : a.clientId);
  /** Mise en page A4 (mm) : portrait, marges 10 mm, en-tête répété, pied de page (numéro). */
  const PDF_PAGE = { w: 210, h: 297, margin: 10, gap: 4, foot: 7 };

  /**
   * Mise en page des sections dans le PDF (fonction pure, testée).
   * Même échelle pour toutes les sections (les textes gardent la même taille d'une page à l'autre) ; une section ne se coupe jamais :
   * elle passe à la page suivante si elle ne tient pas, et une section plus haute qu'une page entière est réduite pour y tenir (centrée).
   * @param {{ x: number, w: number, h: number }[]} sections  position et taille en px CSS, x relatif au bord gauche de la zone
   * @param {number} contentWidthPx  largeur de la zone capturée (px CSS)
   * @param {number} headHeightPx    hauteur de l'en-tête répété (px CSS)
   * @returns {{ scale: number, headH: number, pages: { index: number, x: number, y: number, w: number, h: number }[][] }}
   */
  function pdfLayout(sections, contentWidthPx, headHeightPx, page = PDF_PAGE) {
    const innerW = page.w - 2 * page.margin, scale = innerW / contentWidthPx, headH = headHeightPx * scale;
    const top = page.margin + headH + page.gap, bottom = page.h - page.margin - page.foot, avail = bottom - top;
    const pages = [[]];
    let y = top;
    sections.forEach((sec, index) => {
      let w = sec.w * scale, h = sec.h * scale, x = page.margin + sec.x * scale;
      if (h > avail) { const k = avail / h; w *= k; h = avail; x = page.margin + (innerW - w) / 2; }
      if (y + h > bottom + 1e-6 && pages[pages.length - 1].length) { pages.push([]); y = top; }
      pages[pages.length - 1].push({ index, x, y, w, h });
      y += h + page.gap;
    });
    return { scale, headH, pages };
  }

  /** Fond opaque derrière un élément (sinon une section transparente, ex. une partie dans une carte, sortirait sur fond noir). */
  function opaqueBackground(el) {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const bg = getComputedStyle(n).backgroundColor;
      if (bg && bg !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(bg)) { return bg; }
    }
    return "#ffffff";
  }

  /** Export PDF du tableau de bord : une capture par section `[data-pdf]`, assemblées en A4. `belowSeuil` : export confirmé malgré l'alerte de seuil (tracé). */
  function exportDashboardPdf(a, clientId, el, belowSeuil) {
    const node = $("#dash-capture");
    if (!node) { return; }
    if (!window.htmlToImage || !window.jspdf) { toast("Export indisponible : les bibliothèques d'export n'ont pas pu être chargées (connexion ?).", true); return; }
    const ctx = dashExportContext(a, { ...S.ui.dash, clientId });
    const label = el ? el.textContent : "";
    const progress = (txt) => { if (el && el.isConnected) { el.textContent = txt; } };
    if (el) { el.disabled = true; }
    node.classList.add("exporting");
    const cs = getComputedStyle(node), padL = parseFloat(cs.paddingLeft), box = node.getBoundingClientRect();
    const contentW = node.clientWidth - padL - parseFloat(cs.paddingRight);
    const head = $(".export-head", node), secs = [...node.querySelectorAll("[data-pdf]")];
    const measure = (e) => { const r = e.getBoundingClientRect(); return { x: r.left - box.left - padL, w: r.width, h: r.height }; };
    const layout = pdfLayout(secs.map(measure), contentW, head.getBoundingClientRect().height);
    const shot = (e) => { const r = e.getBoundingClientRect(); return window.htmlToImage.toPng(e, {
      pixelRatio: exportPixelRatio(r.width, r.height), width: Math.ceil(r.width), height: Math.ceil(r.height), cacheBust: true,
      backgroundColor: opaqueBackground(e), filter: (n) => !(n.classList && n.classList.contains("no-export")),
      /* La marge extérieure de la section serait reprise dans la capture et décalerait le contenu (bas coupé) : on l'annule sur la copie. */
      style: { margin: "0" } }); };
    const images = [];
    /* Captures l'une après l'autre (pas en parallèle) : mémoire maîtrisée sur mobile, progression lisible. */
    const chain = [head, ...secs].reduce((p, e, i, all) => p.then(() => { progress(`Préparation du PDF… ${i + 1}/${all.length}`); return shot(e).then((u) => images.push(u)); }), Promise.resolve());
    return chain.then(() => {
      const { jsPDF } = window.jspdf, P = PDF_PAGE, doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
      const total = layout.pages.length, headW = P.w - 2 * P.margin;
      const pageRgb = (getComputedStyle($("#app")).backgroundColor.match(/\d+/g) || [255, 255, 255]).slice(0, 3).map(Number);
      doc.setProperties({ title: `Tableau de bord · ${ctx.titre}`, subject: "Données agrégées", creator: "Yodan (maquette)" });
      layout.pages.forEach((items, pi) => {
        if (pi) { doc.addPage(); }
        doc.setFillColor(...pageRgb); doc.rect(0, 0, P.w, P.h, "F");
        doc.addImage(images[0], "PNG", P.margin, P.margin, headW, layout.headH, "head", "FAST");
        items.forEach((it) => doc.addImage(images[it.index + 1], "PNG", it.x, it.y, it.w, it.h, `s${it.index}`, "FAST"));
        doc.setFontSize(8); doc.setTextColor(87, 102, 113);
        doc.text(`${ctx.eyebrow} - ${ctx.titre} - données agrégées`, P.margin, P.h - P.margin + 2);
        doc.text(`Page ${pi + 1} / ${total}`, P.w - P.margin, P.h - P.margin + 2, { align: "right" });
      });
      doc.save(ctx.fichier);
      log(`Export PDF du tableau de bord (agrégé${belowSeuil ? ", sous le seuil d'anonymat : alerte acceptée" : ""})`, ctx.titre, clientId);
      return { pages: total, sections: secs.map((e) => e.dataset.pdf) };
    }).catch(() => toast("Le PDF n'a pas pu être généré. Réessayez, ou utilisez un autre navigateur.", true))
      .finally(() => { node.classList.remove("exporting"); if (el && el.isConnected) { el.disabled = false; el.textContent = label; } });
  }

  /** En-tête du PDF exporté (répété sur chaque page) : remplace les filtres, absents du PDF. */
  function dashExportContext(a, f) {
    const c = client(f.clientId), W = E.UNIT_WORD[c.type], g = f.popKey ? E.GROUPS.find((x) => x.key === f.popKey) : null;
    const kf = f.campaignId ? camp(f.campaignId) : null;
    return {
      eyebrow: `${c.nom} · Tableau de bord`,
      titre: kf ? kf.nom : "Toutes les campagnes",
      filtres: [[W.One, f.unitId ? unitName(c.id, f.unitId) : a.role === "SUP_SECONDAIRE" ? "Toutes mes régions/entreprises" : "Toutes"],
        ["Population", g ? `${g.label}${f.popValue ? ` = ${f.popValue}` : ""}` : "Tout le monde"]],
      date: E.fmtDate(S.now),
      fichier: `tableau-de-bord-${String(kf ? kf.nom : c.nom).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${E.isoDate(S.now)}.pdf`,
    };
  }

  /** Taille de pixel des captures : 3× (haute résolution), réduite si besoin pour rester sous ~16 millions de pixels (limite des canvas sur iOS). */
  function exportPixelRatio(w, h) { return Math.max(1, Math.min(3, Math.sqrt(16e6 / Math.max(1, w * h)))); }

  /** Liste des participants d'une campagne. `psy` : vue du psychologue (mêmes colonnes, sans « Sans réponse », ni export, ni relance). */
  function participantsBlock(k, { psy = false } = {}) {
    const f = S.ui.pf, c = client(k.clientId);
    const all = E.participantRows(S.db, me(), k.id, S.now).filter((r) => !psy || r.responseId);
    const author = psy && me().role === "ADMIN_YODAN"; // colonne « Rédigé par » (onglet Entretiens de l'Admin Yodan)
    const authorOf = (r) => { const av = E.byId(S.db.responses, r.responseId).interview.avis; const x = av && av.savedAt <= S.now ? E.byId(S.db.accounts, av.by) : null; return x ? `${esc(x.nom)}<br><span class="small muted">${esc(E.ROLES[x.role])}</span>` : "—"; };
    const q = (s) => String(s || "").toLowerCase();
    const mut = c.type === "M"; // v1.11 : numéro d'assuré (colonne + filtre) pour les clients Mutuelle / Assurance
    const rows = all.filter((r) => (!f.nom || q(r.nom).includes(q(f.nom))) && (!f.email || q(r.email).includes(q(f.email))) && (!f.tel || r.tel.replace(/\s/g, "").includes(String(f.tel).replace(/\s/g, "")))
      && (!mut || E.matchAssure(r.numeroAssure, f.assure))
      && (!f.statut || r.statut === f.statut) && (!f.zone || r.zone === f.zone) && (!f.entretien || r.entretien === f.entretien) && (!f.unitId || r.unitId === f.unitId));
    const kUnits = E.campaignUnitIds(S.db, k), W = E.UNIT_WORD[c.type];
    S.ui.lastParticipantRows = rows;
    return `<div class="filters card">
      <label class="field"><span>Nom</span><input type="text" data-filter="pf.nom" value="${esc(f.nom || "")}"></label>
      <label class="field"><span>E-mail</span><input type="text" data-filter="pf.email" value="${esc(f.email || "")}"></label>
      <label class="field"><span>Téléphone</span><input type="text" data-filter="pf.tel" value="${esc(f.tel || "")}"></label>
      ${mut ? `<label class="field"><span>N° d'assuré</span><input type="text" data-filter="pf.assure" value="${esc(f.assure || "")}" autocomplete="off" spellcheck="false"></label>` : ""}
      ${kUnits.length > 1 ? `<label class="field"><span>${W.One}</span><select data-filter="pf.unitId"><option value="">Toutes</option>${kUnits.map((u) => opt(u, unitName(c.id, u), f.unitId)).join("")}</select></label>` : ""}
      <label class="field"><span>Statut</span><select data-filter="pf.statut"><option value="">Tous</option>${[...(psy ? [] : ["Sans réponse"]), "Risque faible", "Risque modéré", "Risque critique"].map((s) => opt(s, s, f.statut)).join("")}</select></label>
      <label class="field"><span>Couleur</span><select data-filter="pf.zone"><option value="">Toutes</option>${E.ZONES.map((z) => opt(z, E.ZONE[z].couleur, f.zone)).join("")}</select></label>
      <label class="field"><span>Entretien</span><select data-filter="pf.entretien"><option value="">Tous</option>${Object.entries(E.INTERVIEW).map(([k2, l]) => opt(k2, l, f.entretien)).join("")}</select></label>
      ${psy ? "" : `<div class="grow"><button class="btn ghost" type="button" data-act="parts-export" data-id="${k.id}">Exporter (tableur)</button></div>`}
    </div>
    <p class="count">${rows.length} sur ${plural(all.length, "participant")}${psy ? ` ayant répondu` : ""}</p>
    <div class="table-wrap"><table class="rt"><thead><tr><th>Nom</th><th>E-mail</th><th>Téléphone</th>${mut ? "<th>N° d'assuré</th>" : ""}<th>${E.UNIT_WORD[c.type].One}</th><th>Statut</th><th>Couleur</th><th>Entretien</th>${author ? "<th>Rédigé par</th>" : ""}<th>Dernière relance</th><th>Actions</th></tr></thead><tbody>
    ${rows.length ? rows.slice(0, 150).map((r) => `<tr>${td("Nom", `${esc(r.nom)}${r.horsListe ? ' <span class="badge plain info">hors liste</span>' : ""}`)}${td("E-mail", esc(r.email))}${td("Téléphone", `<span class="nowrap">${esc(r.tel)}</span>`)}${mut ? td("N° d'assuré", r.numeroAssure ? `<span class="nowrap">${esc(r.numeroAssure)}</span>` : '<span class="muted">—</span>') : ""}${td(E.UNIT_WORD[c.type].One, esc(unitName(c.id, r.unitId)))}
      ${td("Statut", r.zone ? `${esc(r.statut)} <span class="muted small">· score ${r.scoreGlobal}/10</span>` : '<span class="muted">Sans réponse</span>')}
      ${td("Couleur", r.zone ? zoneBadge(r.zone, E.ZONE[r.zone].couleur) : "—")}
      ${td("Entretien", r.entretien ? itwBadge(r.entretien) : "—")}
      ${author ? td("Rédigé par", authorOf(r)) : ""}
      ${td("Dernière relance", r.lastReminder ? E.fmtDate(r.lastReminder) : "—")}
      ${td("Actions", `<div class="actions">${psy ? `<button class="btn sm${r.entretien === "VALIDE" ? " ghost" : ""}" type="button" data-act="nav-itw" data-id="${r.responseId}">${r.entretien === "VALIDE" ? "Consulter" : r.entretien === "BROUILLON" ? "Reprendre" : "Ouvrir"}</button>` : r.responseId ? `<button class="btn sm ghost" type="button" data-act="detail" data-id="${r.responseId}" data-from="campaign">Voir le détail</button>` : `<button class="btn sm ghost" type="button" data-act="remind" data-id="${r.inviteeId}">Relancer par e-mail</button>`}</div>`)}</tr>`).join("")
      : `<tr class="empty"><td colspan="${9 + (author ? 1 : 0) + (mut ? 1 : 0)}">Aucun participant ne correspond aux filtres.</td></tr>`}
    </tbody></table></div>${rows.length > 150 ? '<p class="count">150 premières lignes affichées (maquette).</p>' : ""}`;
  }

  /* ================= Détail d'un participant ================= */
  function viewDetail() {
    const a = me(), r = E.byId(S.db.responses, S.params.responseId);
    const back = S.params.from === "campaign" ? `<button type="button" data-act="nav" data-screen="campaign" data-campaign="${r?.campaignId}">← Retour aux participants</button>` : S.params.from === "care" ? '<button type="button" data-act="nav" data-screen="care">← Retour à « À prendre en charge »</button>' : '<button type="button" data-act="nav" data-screen="validation">← Retour à la validation</button>';
    if (!r || !E.canSeeResponse(S.db, a, r, S.now)) { return `<div class="crumbs">${back}</div><div class="banner err">Ce dossier n'est pas (ou plus) dans votre périmètre.</div>`; }
    const admin = a.role === "ADMIN_YODAN", c = client(r.clientId), k = camp(r.campaignId);
    return `<div class="crumbs no-print">${back}</div>
    <div class="print-head"><img src="${esc(c.logo || LOGO_YODAN)}" alt=""><div><strong>Bilan individuel — confidentiel</strong><br><span class="small">${esc(k.nom)} · édité le ${E.fmtDate(S.now)}</span></div></div>
    <div class="page-head"><div><p class="eyebrow">${esc(c.nom)} · ${esc(k.nom)} · ${esc(unitName(c.id, r.unitId))}</p><h1>${admin ? esc(`${r.prenom} ${r.nom}`) : "Participant " + esc(r.pseudo)}</h1>
      <div class="small muted">Identifiant ${esc(r.pseudo)} · test terminé le ${E.fmtDateTime(r.completedAt)}</div></div>
      ${admin ? `<div class="actions no-print"><button class="btn ghost" type="button" data-act="print" data-id="${r.id}">Exporter en PDF</button><button class="btn ghost" type="button" data-act="send-result" data-id="${r.id}">Envoyer le résultat au participant</button></div>` : ""}</div>
    <div class="two-col">
      ${resultCard(r)}
      <div>
        ${careCard(a, r)}
        ${interviewSection(a, r)}
        ${admin && r.resultSentAt ? `<p class="small muted">Résultat envoyé le ${E.fmtDateTime(r.resultSentAt)} (lien sécurisé).</p>` : ""}
        ${admin ? generalCard(r) : ""}
      </div></div>`;
  }
  /* Blocs de la fiche partagés entre l'Admin Yodan et le psychologue de la campagne (même contenu). */
  function resultCard(r, { numbered = false } = {}) {
    const z = r.result.profil;
    return `<section class="card${numbered ? " section-card" : ""}"><h3>${numbered ? "I. Résultats du test" : "Résultat"}</h3><div class="result-head"><span class="big-badge ${z}">${esc(E.ZONE[z].libelle)}</span><div><strong>${esc(E.ZONE[z].risque)}</strong><br>Score global : <strong>${r.result.scoreGlobal}/10</strong>${r.result.signalFort ? ' · <span class="badge ROUGE">signal d\'alerte fort</span>' : ""}</div></div>
        <div class="table-wrap" style="margin-top:.8rem"><table class="rt"><thead><tr><th>Partie</th><th class="num">Score brut</th><th class="num">Sur 100</th><th>Niveau</th></tr></thead><tbody>
        ${E.DIMS.map((d) => { const x = r.result.dims[d.key]; return `<tr>${td("Partie", `${esc(d.label)}${d.source ? ` <span class="muted small">${d.source}</span>` : ""}`)}${td("Score brut", `${x.brut} <span class="muted small">(${x.echelle})</span>`, "num")}${td("Sur 100", Math.round(x.s100), "num")}${td("Niveau", zoneBadge(x.zone, x.zone === "VERT" ? "Bon" : x.zone === "ORANGE" ? "Modéré" : "Préoccupant"))}</tr>`; }).join("")}
        </tbody></table></div>
        <h3 style="margin-top:1rem">${numbered ? "II. Interprétation" : "Interprétation"}</h3>${TX.interpretation[z].paragraphes.map((p) => `<p class="small">${esc(p)}</p>`).join("")}</section>`;
  }
  /** Prise en charge : état, délai, historique des décisions ; boutons seulement pour les rôles qui décident (decisionButtons). */
  function careCard(a, r) {
    const c = client(r.clientId), st = E.careState(S.db, r, S.now);
    const names = (id) => { const x = E.byId(S.db.accounts, id); return x ? `${x.nom} (${E.ROLES[x.role]})` : "—"; };
    const decLabel = (d) => d.role === "ADMIN_YODAN" ? ' <span class="badge yodan plain">validée par YODAN</span>' : "";
    return `<section class="card section-card"><h3>Prise en charge</h3><p style="margin-top:0"><strong>${esc(E.careLabel(S.db, r, S.now))}</strong>${st.since ? ` · depuis le ${E.fmtDate(st.since)}` : ""}${st.closedAt ? ` · close le ${E.fmtDate(st.closedAt)}` : ""}</p>
          ${c.type === "M" ? `<p class="small muted">Délai de la région/entreprise : ${plural(r.delayDays, "jour")}, ${E.deadlineOf(S.db, r, S.now) ? `échéance le ${E.fmtDateTime(E.deadlineOf(S.db, r, S.now))}` : "il démarrera à la validation de l'avis du psychologue"}.</p>` : ""}
          ${r.decisions.length ? `<ul class="timeline">${r.decisions.filter((d) => d.at <= S.now).map((d) => `<li class="${d.revokedAt != null && d.revokedAt <= S.now ? "revoked" : ""}">${E.fmtDateTime(d.at)} · ${esc(names(d.by))} : prise en charge <strong>${d.value ? "Oui" : "Non"}</strong>${decLabel(d)}${d.revokedAt != null && d.revokedAt <= S.now ? ` — annulée le ${E.fmtDate(d.revokedAt)} par ${esc(names(d.revokedBy))}` : ""}</li>`).join("")}</ul>` : ""}
          ${decisionButtons(a, r, st)}
        </section>`;
  }
  function generalCard(r) {
    const v = E.imc(r.poids, r.taille), cat = E.imcCategorie(v);
    return `<section class="card section-card"><h3>Questionnaire général</h3><dl class="kv">
          <dt>E-mail</dt><dd>${esc(r.email)}</dd>${r.numeroAssure ? `<dt>N° d'assuré</dt><dd>${esc(r.numeroAssure)}</dd>` : ""}<dt>Genre</dt><dd>${esc(r.genre)}</dd><dt>Tranche d'âge</dt><dd>${esc(r.age)}</dd>
          <dt>Ancienneté entreprise</dt><dd>${esc(r.ancEnt)}</dd><dt>Ancienneté au poste</dt><dd>${esc(r.ancPoste)}</dd>
          <dt>Poids / taille</dt><dd>${r.poids} kg · ${r.taille} cm</dd><dt>IMC</dt><dd>${String(v).replace(".", ",")} kg/m² · ${esc(cat.categorie)}</dd>
          <dt>Antécédents</dt><dd>${r.antecedents.length ? esc(r.antecedents.join(", ")) : "Aucun"}</dd>
          <dt>Consentement</dt><dd>${E.fmtDateTime(r.consentAt)} · ${esc(r.consentVersion)}${r.consentAvis ? " · transmission de l'avis acceptée" : ""}</dd><dt>Liste de campagne</dt><dd>${r.inviteeId ? "Oui" : "Hors liste"}</dd></dl></section>`;
  }
  function decisionButtons(a, r, st, short = false) {
    if (r.result.profil !== "ORANGE") { return ""; }
    const yesNo = (off = false) => `<div class="actions no-print">${short ? "" : '<span class="small" style="align-self:center">Prise en charge :</span>'}<button class="btn sm yes" type="button" data-act="decide" data-id="${r.id}" data-value="1"${off ? " disabled" : ""}>Oui</button><button class="btn sm no" type="button" data-act="decide" data-id="${r.id}" data-value="0"${off ? " disabled" : ""}>Non</button></div>${off ? '<p class="small muted" style="margin:.3rem 0 0">Disponible après la validation de l\'avis du psychologue.</p>' : ""}`;
    if (!["ADMIN_YODAN", "VALIDATEUR", "SUP_SECONDAIRE"].includes(a.role)) { return ""; }
    if (st.state === "INTERVIEW") { return yesNo(true); }
    if (E.yodanDecision(r, S.now)) { return '<p class="small" style="margin:.3rem 0 0"><span class="badge yodan plain">Validée par YODAN</span> décision définitive</p>'; }
    if (a.role === "ADMIN_YODAN") { return st.state === "PENDING" ? yesNo() : ""; }
    if (st.state === "PENDING") { return yesNo(); }
    if (st.state === "PROVISIONAL" && a.role === "SUP_SECONDAIRE") { return `<div class="actions no-print"><button class="btn sm danger" type="button" data-act="revoke" data-id="${r.id}">${short ? "Annuler" : "Annuler la décision"}</button><button class="btn sm ghost" type="button" data-act="decide" data-id="${r.id}" data-value="${st.decision.value ? 0 : 1}">${short ? "" : "Décider à sa place : "}${st.decision.value ? "Non" : "Oui"}</button></div>`; }
    return "";
  }
  /** Avis orienté décision (champs fermés), en lecture. */
  function avisBlock(av) {
    const A = TX.avis, psy = E.byId(S.db.accounts, av.by);
    return `<dl class="kv"><dt>Entretien réalisé le</dt><dd>${av.date ? E.fmtDate(E.day(av.date)) : "—"}</dd>
      <dt>Risque du test</dt><dd>${esc(A.risque[av.risque] || "—")}</dd>
      <dt>Recommandation</dt><dd>${av.reco === true ? "Prise en charge recommandée" : av.reco === false ? "Pas de prise en charge recommandée" : "—"}</dd>
      ${av.reco ? `<dt>Accompagnement</dt><dd>${esc(A.type[av.type] || "—")}</dd><dt>Urgence</dt><dd>${av.urgence === "PRIORITAIRE" ? '<span class="badge ROUGE plain">Prioritaire</span>' : esc(A.urgence[av.urgence] || "—")}</dd>` : ""}
      <dt>Commentaire</dt><dd>${av.commentaire ? esc(av.commentaire) : '<span class="muted">—</span>'}</dd>
      <dt>Psychologue</dt><dd>${esc(psy ? psy.nom : "—")}${av.validatedAt ? ` · validé le ${E.fmtDateTime(av.validatedAt)}` : ' · <span class="badge info plain">brouillon</span>'}</dd></dl>`;
  }
  /** Section Entretien de la fiche : ce que voit le rôle (interviewView). */
  function interviewSection(a, r) {
    const V = E.interviewView(S.db, a, r, S.now), st = E.interviewState(r, S.now);
    if (!["ADMIN_YODAN", "VALIDATEUR", "SUP_SECONDAIRE"].includes(a.role)) { return ""; }
    const status = `<p style="margin-top:0">${itwBadge(st)}${V.avis && a.role === "ADMIN_YODAN" ? ` · ${esc(E.byId(S.db.accounts, V.avis.by).nom)}` : ""}${a.role === "ADMIN_YODAN" ? ` · téléphone <strong>${esc(r.tel)}</strong>` : ""}</p>`;
    const avis = V.avis ? `<h4 style="margin:.6rem 0 .3rem">Avis orienté décision</h4>${avisBlock(V.avis)}` : `<p class="small muted">${st === "VALIDE" ? "" : "L'avis n'existe pour les décideurs qu'une fois validé par le psychologue."}</p>`;
    const report = V.canSeeReport
      ? `<h4 style="margin:.8rem 0 .3rem">Rapport d'entretien <span class="badge off plain">reste chez Yodan</span></h4>${st === "VALIDE"
        ? `<div class="actions"><button type="button" class="btn sm ghost" data-act="report-preview" data-id="${r.id}" data-version="COMPLET">Voir le rapport</button><button type="button" class="btn sm ghost" data-act="report-export" data-id="${r.id}" data-version="COMPLET">Extraire (PDF)</button></div>${sendHistory(r)}`
        : `<p class="small muted">Généré quand le psychologue envoie son rapport.</p>${a.role === "ADMIN_YODAN" ? `<button type="button" class="btn sm ghost" data-act="nav-itw" data-id="${r.id}">${st === "BROUILLON" ? "Reprendre l'avis" : "Rédiger l'avis"} (onglet Entretiens)</button>` : ""}`}`
      : '<p class="small muted" style="margin-bottom:0">Le rapport d\'entretien (synthèse et orientation du psychologue) reste chez Yodan : il n\'est pas visible ici.</p>';
    return `<section class="card section-card"><h3>Entretien psychologue</h3>${status}${avis}${report}</section>`;
  }

  /* ================= Validation ================= */
  function viewValidation() {
    const a = me(), f = S.ui.val;
    const isAdmin = a.role === "ADMIN_YODAN";
    /* v1.11 : recherche par numéro d'assuré pour l'Admin Yodan seulement (décideurs de la mutuelle : dossiers sous pseudonyme),
       proposée tant qu'un client Mutuelle / Assurance peut être dans la liste. */
    const showAssure = isAdmin && (!f.clientId || client(f.clientId).type === "M");
    const rows = E.validationQueue(S.db, a, S.now, showAssure ? f : { ...f, assure: "" });
    const clients = S.db.clients.filter((c) => c.active);
    const campaigns = S.db.campaigns.filter((k) => (isAdmin ? !f.clientId || k.clientId === f.clientId : k.clientId === a.clientId));
    const c = a.clientId ? client(a.clientId) : null;
    const avisCell = (r, st) => {
      const V = E.interviewView(S.db, a, r, S.now);
      if (!V.avis) { return `<span class="badge ORANGE">${E.INTERVIEW[E.interviewState(r, S.now)]}</span>`; }
      return `${V.avis.reco ? `<span class="badge VERT plain">Prise en charge recommandée</span>` : '<span class="badge off plain">Prise en charge non recommandée</span>'}${V.avis.urgence === "PRIORITAIRE" ? ' <span class="badge ROUGE plain">prioritaire</span>' : ""}<br><span class="small muted">${esc(TX.avis.risque[V.avis.risque])}</span>`;
    };
    const waitCell = (r, st) => {
      if (st.state === "INTERVIEW") { return '<span class="badge off plain">Entretien en attente</span><br><span class="small muted">délai non démarré</span>'; }
      if (E.yodanDecision(r, S.now)) { return `<span class="badge yodan plain">Validée par YODAN</span><br><span class="small muted">le ${E.fmtDate(E.yodanDecision(r, S.now).at)}</span>`; }
      if (st.state === "PROVISIONAL") { return `<span class="badge info">${esc(E.careLabel(S.db, r, S.now))}</span><br><span class="small muted">par ${esc(E.byId(S.db.accounts, st.decision.by).nom)}</span>`; }
      return `<span class="badge ${st.overdueDays != null ? "ROUGE" : "ORANGE"} plain">Décision ouverte · ${esc(E.waitLabel(S.db, r, S.now))}</span>`;
    };
    return `<div class="page-head"><div><p class="eyebrow">${isAdmin ? "Admin Yodan · cas orange de tous les clients" : `${esc(c.nom)} · ${esc(E.ROLES[a.role])} · ${esc(a.units.map((u) => unitName(c.id, u)).join(", "))}`}</p><h1>${isAdmin ? "Validation" : "Décisions de prise en charge"}</h1></div></div>
    <p class="muted small" style="margin-top:-.5rem">${isAdmin ? "Vous voyez le rapport et l'avis de chaque dossier. Votre décision est immédiate et définitive, pour une Entreprise comme pour une Mutuelle (mention « validée par YODAN »)." : a.role === "VALIDATEUR" ? "La décision s'ouvre quand l'avis du psychologue est validé ; le délai de la région/entreprise démarre à ce moment. Votre décision s'applique à la fin du délai ; le superviseur secondaire peut l'annuler d'ici là." : "Vous pouvez annuler une décision du médecin-conseil ou décider à sa place tant que le délai court. Rien n'est possible avant la validation de l'avis."}</p>
    <div class="filters card">
      ${isAdmin ? `<label class="field"><span>Client</span><select data-filter="val.clientId"><option value="">Tous</option>${clients.map((x) => opt(x.id, `${x.nom} (${x.type === "E" ? "Entreprise" : "Mutuelle"})`, f.clientId)).join("")}</select></label>` : ""}
      <label class="field"><span>Campagne</span><select data-filter="val.campaignId"><option value="">Toutes</option>${campaigns.map((k) => opt(k.id, (isAdmin && !f.clientId ? client(k.clientId).nom + " · " : "") + k.nom, f.campaignId)).join("")}</select></label>
      <label class="field"><span>État</span><select data-filter="val.etat"><option value="">Tous</option>${opt("INTERVIEW", "Entretien en attente", f.etat)}${opt("PENDING", "Décision ouverte", f.etat)}${isAdmin ? "" : opt("PROVISIONAL", "Décision pendant le délai", f.etat) + opt("YODAN", "Validée par YODAN", f.etat)}</select></label>
      ${showAssure ? `<label class="field"><span>N° d'assuré</span><input type="text" data-filter="val.assure" value="${esc(f.assure || "")}" autocomplete="off" spellcheck="false">${f.clientId ? "" : '<span class="hint">Clients Mutuelle / Assurance.</span>'}</label>` : ""}
    </div>
    <p class="count">${rows.length} cas</p>
    <div class="table-wrap"><table class="rt"><thead><tr><th>Identifiant</th><th>${isAdmin ? "Client" : "Région/entreprise"}</th><th>Campagne</th><th class="num">Score global</th><th>Avis du psychologue</th><th>Attente</th><th>Actions · prise en charge ?</th></tr></thead><tbody>
    ${rows.length ? rows.map((r) => { const st = E.careState(S.db, r, S.now); const see = E.canSeeResponse(S.db, a, r, S.now); return `<tr>${td("Identifiant", `<strong>${esc(r.pseudo)}</strong>${isAdmin && r.numeroAssure ? `<br><span class="small muted nowrap">N° d'assuré ${esc(r.numeroAssure)}</span>` : ""}`)}${td(isAdmin ? "Client" : "Région/entreprise", esc(isAdmin ? client(r.clientId).nom : unitName(r.clientId, r.unitId)))}${td("Campagne", esc(camp(r.campaignId).nom))}${td("Score global", `${r.result.scoreGlobal}/10`, "num")}
      ${td("Avis du psychologue", avisCell(r, st))}${td("Attente", waitCell(r, st))}
      ${td("Actions", `<div class="actions">${see ? `<button class="btn sm ghost" type="button" data-act="detail" data-id="${r.id}" data-from="validation">${isAdmin ? "Rapport, avis et détail" : "Voir le détail et l'avis"}</button>` : ""}</div><div style="margin-top:.3rem">${decisionButtons(a, r, st, true)}</div>`)}</tr>`; }).join("")
      : `<tr class="empty"><td colspan="7">${showAssure && E.normAssure(f.assure) ? "Aucun cas ne correspond à ce numéro d'assuré." : "Aucun cas orange à traiter."}</td></tr>`}
    </tbody></table></div>`;
  }

  /* ================= À prendre en charge ================= */
  function viewCare() {
    const f = S.ui.care, q = (s) => String(s || "").toLowerCase();
    const all = E.careRows(S.db, me(), S.now, f);
    const rows = all.filter((r) => (!f.nom || q(r.nom).includes(q(f.nom))) && (!f.email || q(r.email).includes(q(f.email))) && (!f.tel || r.tel.replace(/\s/g, "").includes(String(f.tel).replace(/\s/g, ""))) && (!f.zone || r.zone === f.zone) && (!f.state || r.state === f.state));
    S.ui.lastCareRows = rows;
    return `<div class="page-head"><div><p class="eyebrow">Admin Yodan</p><h1>À prendre en charge</h1></div></div>
    <p class="muted small" style="margin-top:-.5rem">Prises en charge confirmées, toujours après l'avis validé du psychologue : risque critique, ou risque modéré décidé « Oui ». « Passer à clos » ne concerne que la prise en charge.</p>
    <div class="filters card">
      <label class="field"><span>Nom</span><input type="text" data-filter="care.nom" value="${esc(f.nom || "")}"></label>
      <label class="field"><span>E-mail</span><input type="text" data-filter="care.email" value="${esc(f.email || "")}"></label>
      <label class="field"><span>Téléphone</span><input type="text" data-filter="care.tel" value="${esc(f.tel || "")}"></label>
      <label class="field"><span>Niveau de risque</span><select data-filter="care.zone"><option value="">Tous</option>${opt("ORANGE", "Risque modéré", f.zone)}${opt("ROUGE", "Risque critique", f.zone)}</select></label>
      <label class="field"><span>Client</span><select data-filter="care.clientId"><option value="">Tous</option>${S.db.clients.map((c) => opt(c.id, c.nom, f.clientId)).join("")}</select></label>
      <label class="field"><span>Campagne</span><select data-filter="care.campaignId"><option value="">Toutes</option>${S.db.campaigns.filter((k) => !f.clientId || k.clientId === f.clientId).map((k) => opt(k.id, k.nom, f.campaignId)).join("")}</select></label>
      <label class="field"><span>État</span><select data-filter="care.state"><option value="">Tous</option>${opt("ACTIVE", "En cours", f.state)}${opt("CLOSED", "Close", f.state)}</select></label>
      <div class="grow"><button class="btn ghost" type="button" data-act="care-export">Exporter les prises en charge en cours</button></div>
    </div>
    <p class="count">${plural(rows.length, "personne")}</p>
    <div class="table-wrap"><table class="rt"><thead><tr><th>Nom</th><th>E-mail</th><th>Téléphone</th><th>Statut</th><th>Depuis</th><th>Campagne</th><th>Action</th></tr></thead><tbody>
    ${rows.length ? rows.slice(0, 150).map((r) => `<tr>${td("Nom", `<button type="button" class="link" data-act="detail" data-id="${r.responseId}" data-from="care">${esc(r.nom)}</button>`)}${td("E-mail", esc(r.email))}${td("Téléphone", `<span class="nowrap">${esc(r.tel)}</span>`)}
      ${td("Statut", `${zoneBadge(r.zone, E.ZONE[r.zone].risque)} <span class="badge ${r.state === "ACTIVE" ? "info" : "off"} plain">${r.state === "ACTIVE" ? "En cours" : "Close le " + E.fmtDate(r.closedAt)}</span>`)}
      ${td("Depuis", E.fmtDate(r.since))}${td("Campagne", `<button type="button" class="link" data-act="nav" data-screen="campaign" data-campaign="${r.campaignId}">${esc(camp(r.campaignId).nom)}</button><br><span class="small muted">${esc(client(r.clientId).nom)}</span>`)}
      ${td("Action", r.state === "ACTIVE" ? `<button class="btn sm" type="button" data-act="care-close" data-id="${r.responseId}">Passer à clos</button>` : "—")}</tr>`).join("")
      : '<tr class="empty"><td colspan="7">Aucune prise en charge ne correspond aux filtres.</td></tr>'}
    </tbody></table></div>`;
  }

  /* ================= Psychologues (Admin Yodan) ================= */
  function viewPsychologues() {
    const list = S.db.accounts.filter((x) => x.role === "PSYCHOLOGUE");
    return `<div class="page-head"><div><p class="eyebrow">Admin Yodan</p><h1>Psychologues</h1></div><button class="btn" type="button" data-act="psy-new">+ Créer un compte psychologue</button></div>
    <p class="muted small" style="margin-top:-.5rem">Le psychologue rédige le rapport d'entretien et l'avis orienté décision pour les campagnes qui lui sont attribuées. Il y voit la même liste de participants que l'Admin Yodan (nom, e-mail, téléphone), limitée à ceux qui ont répondu.</p>
    <div class="table-wrap"><table class="rt"><thead><tr><th>Nom</th><th>E-mail</th><th>Statut</th><th class="num">Campagnes</th><th class="num">Rapports en cours</th><th class="num">Avis validés</th><th>Dernière connexion</th><th>Actions</th></tr></thead><tbody>
    ${list.map((p) => { const s = E.psychologueStats(S.db, p.id, S.now); return `<tr class="${p.active ? "" : "row-off"}">${td("Nom", `<strong>${esc(p.nom)}</strong>`)}${td("E-mail", esc(p.email))}
      ${td("Statut", p.active ? (p.mustChange ? '<span class="badge info">Invitation envoyée</span>' : '<span class="badge VERT">Actif</span>') : '<span class="badge off">Désactivé</span>')}
      ${td("Campagnes", s.campagnes, "num")}${td("Rapports en cours", s.enCours, "num")}${td("Avis validés", s.valides, "num")}
      ${td("Dernière connexion", p.lastLogin ? E.fmtDateTime(p.lastLogin) : '<span class="muted">Jamais</span>')}
      ${td("Actions", `<div class="actions">${p.active && p.mustChange ? `<button class="btn sm ghost" type="button" data-act="account-pwd" data-id="${p.id}">Renvoyer l'invitation</button>` : ""}<button class="btn sm ${p.active ? "danger" : "ghost"}" type="button" data-act="psy-toggle" data-id="${p.id}">${p.active ? "Désactiver" : "Réactiver"}</button></div>`)}</tr>`; }).join("")}
    </tbody></table></div>`;
  }
  /* ================= Équipe Yodan (comme l'application) ================= */
  function viewTeam() {
    const list = S.db.accounts.filter((x) => x.role === "ADMIN_YODAN"), self = me();
    return `<div class="page-head"><div><p class="eyebrow">Admin Yodan</p><h1>Équipe Yodan</h1></div><button class="btn" type="button" data-act="team-new">+ Créer un compte Admin Yodan</button></div>
    <p class="muted small" style="margin-top:-.5rem">Chaque membre de l'équipe a son propre compte, ce qui permet au journal de savoir qui a fait quoi. Un Admin Yodan a accès à tous les clients : ne créez un compte que pour une personne qui en a besoin, et désactivez-le dès qu'elle quitte l'équipe. Il reste toujours au moins un compte actif.</p>
    <div class="table-wrap"><table class="rt"><thead><tr><th>Nom</th><th>E-mail</th><th>Statut</th><th>Dernière connexion</th><th>Actions</th></tr></thead><tbody>
    ${list.map((x) => `<tr class="${x.active ? "" : "row-off"}">${td("Nom", `<strong>${esc(x.nom)}</strong>${x.id === self.id ? ' <span class="muted small">(vous)</span>' : ""}`)}${td("E-mail", esc(x.email))}
      ${td("Statut", !x.active ? '<span class="badge off">Désactivé</span>' : x.mustChange ? '<span class="badge info">Mot de passe temporaire envoyé</span>' : '<span class="badge VERT">Actif</span>')}
      ${td("Dernière connexion", x.lastLogin ? E.fmtDateTime(x.lastLogin) : '<span class="muted">Jamais</span>')}
      ${td("Actions", x.id === self.id ? '<span class="muted small">—</span>' : `<div class="actions">${x.active ? `<button class="btn sm ghost" type="button" data-act="account-pwd" data-id="${x.id}">Renvoyer le mot de passe</button>` : ""}<button class="btn sm ${x.active ? "danger" : "ghost"}" type="button" data-act="team-toggle" data-id="${x.id}">${x.active ? "Désactiver" : "Réactiver"}</button></div>`)}</tr>`).join("")}
    </tbody></table></div>`;
  }
  function teamModal(d, errors = []) {
    return `<h2>Créer un compte Admin Yodan</h2>${errors.length ? `<div class="banner err" role="alert"><ul>${errors.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
    <form data-form="team" novalidate><div class="form-grid">
      <label class="field"><span>Nom <span class="req">*</span></span><input type="text" name="nom" value="${esc(d.nom || "")}" autocomplete="off"></label>
      <label class="field"><span>E-mail <span class="req">*</span></span><input type="email" name="email" value="${esc(d.email || "")}" autocomplete="off"></label></div>
    <p class="small muted">Le compte a accès à tous les clients. Un mot de passe temporaire est envoyé par e-mail ; il devra être changé à la première connexion. Un code de vérification est demandé à chaque connexion.</p>
    <div class="form-actions"><button type="button" class="btn ghost" data-act="modal-close">Annuler</button><button class="btn" type="submit">Créer le compte</button></div></form>`;
  }
  function psyModal(d, errors = []) {
    return `<h2>Créer un compte psychologue</h2>${errors.length ? `<div class="banner err" role="alert"><ul>${errors.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
    <form data-form="psy" novalidate><div class="form-grid">
      <label class="field"><span>Nom <span class="req">*</span></span><input type="text" name="nom" value="${esc(d.nom || "")}"></label>
      <label class="field"><span>E-mail <span class="req">*</span></span><input type="email" name="email" value="${esc(d.email || "")}"></label></div>
    <p class="small muted">Une invitation est envoyée par e-mail pour définir le mot de passe. Double authentification (code par e-mail) à chaque connexion.</p>
    <div class="form-actions"><button type="button" class="btn ghost" data-act="modal-close">Annuler</button><button class="btn" type="submit">Créer et inviter</button></div></form>`;
  }

  /* ================= Espace Psychologue ================= */
  function viewInterviews() {
    const a = me(), f = S.ui.psy, admin = a.role === "ADMIN_YODAN";
    const head = `<div class="page-head"><div><p class="eyebrow">${esc(a.nom)} · ${esc(E.ROLES[a.role])}</p><h1>${admin ? "Entretiens" : "Mes entretiens"}</h1></div></div>`
      + (admin ? '<p class="muted small" style="margin-top:-.5rem">L\'Admin Yodan est aussi psychologue : même écran et mêmes actions, pour toutes les campagnes. Choisissez un client puis une campagne ; votre nom est enregistré comme auteur.</p>' : "");
    // Liste par campagne, comme l'onglet « Participants » de l'Admin Yodan (l'intitulé Service / Région dépend du client).
    const mine = E.interviewCampaigns(S.db, a, admin ? f.clientId || "" : "");
    const todo = (x) => E.psyRows(S.db, a, S.now, { campaignId: x.id, state: "A_FAIRE" }).length;
    const clientSel = admin ? `<label class="field"><span>Client</span><select data-filter="psy.clientId"><option value="">Tous</option>${S.db.clients.filter((c) => c.active).sort((x, y) => x.nom.localeCompare(y.nom)).map((c) => opt(c.id, c.nom, f.clientId)).join("")}</select></label>` : "";
    if (!mine.length) { return `${head}${admin ? `<div class="filters card">${clientSel}</div>` : ""}<div class="banner">${admin ? "Aucune campagne pour ce client." : "Aucune campagne ne vous est attribuée pour le moment."}</div>`; }
    // Admin : par défaut, la première campagne avec des entretiens à faire (sinon la plus récente).
    const k = mine.find((x) => x.id === f.campaignId) || (admin && mine.find((x) => todo(x) > 0)) || mine[0];
    const all = E.psyRows(S.db, a, S.now, { campaignId: k.id, unitId: S.ui.pf.unitId || "" });
    const count = (st) => all.filter((x) => x.state === st).length;
    return `${head}
    <div class="filters card">${clientSel}
      <label class="field" style="max-width:440px;flex-basis:300px"><span>Campagne</span><select data-filter="psy.campaignId">${mine.map((x) => opt(x.id, `${admin && f.clientId ? "" : client(x.clientId).nom + " · "}${x.nom}${todo(x) ? ` (${todo(x)} à faire)` : ""}`, k.id)).join("")}</select></label>
    </div>
    ${admin ? `<p class="small muted" style="margin:-.4rem 0 .8rem">${statusBadge(E.campaignStatus(k, S.now))} ${E.fmtDate(E.day(k.start))} → ${E.fmtDate(E.day(k.end))} · Psychologues : ${k.psychologueIds.length ? esc(k.psychologueIds.map((id) => E.byId(S.db.accounts, id).nom).join(", ")) : '<span class="badge ORANGE">à attribuer</span>'}</p>` : ""}
    <div class="tiles"><div class="tile ORANGE"><div class="v">${count("A_FAIRE")}</div><div class="l">Entretiens à faire${S.ui.pf.unitId ? ` · ${esc(unitName(k.clientId, S.ui.pf.unitId))}` : ""}</div></div><div class="tile"><div class="v">${count("BROUILLON")}</div><div class="l">Avis en cours</div></div><div class="tile VERT"><div class="v">${count("VALIDE")}</div><div class="l">Rapports envoyés</div></div></div>
    <div class="actions" style="margin:-.2rem 0 .9rem"><button class="btn sm ghost" type="button" data-act="reports-batch" data-id="${k.id}"${count("VALIDE") ? "" : " disabled"}>Télécharger les rapports en lot (${count("VALIDE")})</button>
      <span class="small muted">${count("VALIDE") ? `Rapports envoyés de cette campagne${S.ui.pf.unitId ? ` · ${esc(unitName(k.clientId, S.ui.pf.unitId))}` : ""}, en ZIP (un fichier par participant).` : "Aucun rapport envoyé pour le moment."}</span></div>
    ${participantsBlock(k, { psy: true })}`;
  }

  function viewInterview() {
    const a = me(), r = E.byId(S.db.responses, S.params.responseId);
    const back = `<div class="crumbs"><button type="button" data-act="nav" data-screen="interviews">← ${a.role === "ADMIN_YODAN" ? "Entretiens" : "Mes entretiens"}</button></div>`;
    if (!r || !E.canSeeResponse(S.db, a, r, S.now)) { return `${back}<div class="banner err">Ce dossier n'est pas dans vos campagnes.</div>`; }
    const k = camp(r.campaignId), c = client(r.clientId), z = r.result.profil, A = TX.avis;
    const V = E.interviewView(S.db, a, r, S.now), st = E.interviewState(r, S.now), locked = st === "VALIDE";
    const ui = S.ui.itw, version = ui.version || "COMPLET";
    const av = ui.avis || (V.avis ? { ...V.avis } : { date: E.isoDate(S.now), concordance: "", synthese: "", orientation: "", risque: "", reco: null, type: "", urgence: "", commentaire: "" });
    ui.avis = av;
    const radio = (name, value, label, cur, dis) => `<label${dis ? ' class="disabled"' : ""}><input type="radio" name="${name}" value="${value}"${String(cur) === String(value) ? " checked" : ""}${dis ? " disabled" : ""} data-avis-live> ${esc(label)}</label>`;
    const authorAcc = V.avis ? E.byId(S.db.accounts, V.avis.by) : null;
    const adminBanner = a.role !== "ADMIN_YODAN" ? "" : `<div class="banner">Vous ${locked ? "consultez" : "rédigez"} en tant qu'<strong>Admin Yodan</strong>${locked ? "" : " : votre nom sera enregistré comme auteur de l'avis et chaque action est tracée dans l'Historique"}. Psychologue(s) de la campagne : ${k.psychologueIds.length ? esc(k.psychologueIds.map((id) => E.byId(S.db.accounts, id).nom).join(", ")) : "aucun (à attribuer)"}.</div>`
      + (st === "BROUILLON" && authorAcc && authorAcc.id !== a.id ? `<div class="banner warn">Brouillon de <strong>${esc(authorAcc.nom)}</strong> (${esc(E.ROLES[authorAcc.role])}), enregistré le ${E.fmtDateTime(V.avis.savedAt)}. Si vous l'enregistrez, vous en devenez l'auteur.</div>` : "")
      + (locked && authorAcc ? `<div class="banner ok">Avis validé par <strong>${esc(E.byId(S.db.accounts, V.avis.validatedBy || V.avis.by).nom)}</strong> (${esc(E.ROLES[E.byId(S.db.accounts, V.avis.validatedBy || V.avis.by).role])}).</div>` : "");
    const errors = ui.errors.length ? `<div class="banner err" role="alert"><strong>À corriger avant l'envoi du rapport :</strong><ul>${ui.errors.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : "";
    /* III. Avis du psychologue (rapport) */
    const psyAvis = locked
      ? `<dl class="kv report-kv"><dt>Entretien réalisé le</dt><dd>${av.date ? E.fmtDate(E.day(av.date)) : "—"}</dd><dt>1. Concordance avec les résultats du test</dt><dd>${esc(A.concordance[av.concordance] || "—")}</dd>
          <dt>2. Synthèse de l'entretien</dt><dd class="prewrap">${esc(av.synthese || "—")}</dd><dt>3. Orientation proposée</dt><dd>${esc(A.orientation[av.orientation] || "—")}</dd></dl>`
      : `<div class="form-grid">
          <label class="field"><span>Entretien réalisé le <span class="req">*</span></span><input type="date" name="date" value="${esc(av.date)}" min="${E.isoDate(r.completedAt)}" max="${E.isoDate(S.now)}"></label>
          <fieldset class="field full"><legend>1. Concordance avec les résultats du test <span class="req">*</span></legend><div class="choices">${E.CONCORDANCES.map((x) => radio("concordance", x, A.concordance[x], av.concordance)).join("")}</div></fieldset>
          <label class="field full"><span>2. Synthèse de l'entretien <span class="req">*</span></span><textarea name="synthese" rows="7" maxlength="${A.syntheseMax}" data-count="syn-count">${esc(av.synthese || "")}</textarea>
            <span class="hint">${esc(A.consigneSynthese)} <span id="syn-count">${String(av.synthese || "").length}</span> / ${A.syntheseMax} caractères.</span></label>
          <label class="field full"><span>3. Orientation proposée <span class="req">*</span></span><select name="orientation"><option value="">Choisir…</option>${E.ORIENTATIONS.map((x) => opt(x, A.orientation[x], av.orientation)).join("")}</select></label>
        </div>
        <div class="form-actions"><button class="btn ghost" type="submit" name="intent" value="save">Enregistrer le brouillon</button><button class="btn" type="submit" name="intent" value="validate">Envoyer le rapport…</button></div>
        <p class="hint" style="margin:0">« Envoyer le rapport » génère le rapport d'entretien, verrouille l'avis et transmet l'avis orienté décision aux décideurs. Rien n'est envoyé au salarié à cette étape.</p>`;
    /* 1- Rapport d'entretien : versions, aperçu, envoi au salarié, extraction */
    const report = `<section class="card section-card"><h3>1- Rapport d'entretien</h3>
        <fieldset class="field"><legend>Version</legend><div class="choices">${E.REPORT_VERSIONS.map((x) => `<label><input type="radio" name="reportVersion" value="${x}"${x === version ? " checked" : ""} data-report-version> ${x === "COMPLET" ? "Complète (avec le commentaire au décideur)" : "Salarié (sans le point 4)"}</label>`).join("")}</div></fieldset>
        <div class="actions"><button class="btn sm ghost" type="button" data-act="report-preview" data-id="${r.id}">Générer le rapport</button>
          <button class="btn sm ghost" type="button" data-act="report-share" data-id="${r.id}"${locked ? "" : " disabled"}>Envoyer au participant</button>
          <button class="btn sm ghost" type="button" data-act="report-export" data-id="${r.id}"${locked ? "" : " disabled"}>Extraire (PDF)</button></div>
        <p class="hint" style="margin:.4rem 0 0">${locked ? "« Envoyer au participant » : au salarié lui-même, à l'adresse de son bilan, toujours en version salarié, par un lien valable 24 h protégé par un code." : "Aperçu possible dès maintenant ; envoi et extraction après « Envoyer le rapport »."}</p>
        ${sendHistory(r)}</section>`;
    /* 2- Avis orienté décision (inchangé) ; le commentaire est le point 4 du rapport complet */
    const decision = `<section class="card section-card"><h3>2- Avis orienté décision</h3>
        <p class="small muted" style="margin-top:0">Seule cette couche sort de Yodan, en champs fermés, vers les décideurs (sans la synthèse ni l'orientation).</p>
        ${locked ? avisBlock(V.avis) : `<div class="form-grid">
          <fieldset class="field full"><legend>Niveau de risque du test (${esc(E.ZONE[z].risque.toLowerCase())}) <span class="req">*</span></legend><div class="choices">${E.RISQUES.map((x) => radio("risque", x, A.risque[x], av.risque)).join("")}</div></fieldset>
          <fieldset class="field full"><legend>Recommandation de prise en charge <span class="req">*</span></legend><div class="choices">${radio("reco", "1", "Oui", av.reco === true ? "1" : "")}${radio("reco", "0", "Non", av.reco === false ? "0" : "")}</div></fieldset>
          <fieldset class="field"><legend>Type d'accompagnement${av.reco ? ' <span class="req">*</span>' : ""}</legend><div class="choices">${E.TYPES.map((x) => radio("type", x, A.type[x], av.type, av.reco !== true)).join("")}</div>${av.reco !== true ? '<span class="hint">Seulement si la recommandation est « Oui ».</span>' : ""}</fieldset>
          <fieldset class="field"><legend>Degré d'urgence${av.reco ? ' <span class="req">*</span>' : ""}</legend><div class="choices">${E.URGENCES.map((x) => radio("urgence", x, A.urgence[x], av.urgence, av.reco !== true)).join("")}</div></fieldset>
          <label class="field full"><span>4. Commentaire adressé au décideur</span><textarea name="commentaire" rows="3" maxlength="${A.commentaireMax}">${esc(av.commentaire)}</textarea><span class="hint"><strong>${esc(A.consigneCommentaire)}</strong> ${A.commentaireMax} caractères maximum. Absent de la version salarié.</span></label>
        </div>`}</section>`;
    const left = `<div>${resultCard(r, { numbered: true })}
        <section class="card section-card"><h3>III. Avis du psychologue</h3><p class="small muted" style="margin-top:0">${esc(A.appreciation)}</p>${errors}${psyAvis}
        ${locked ? '<div class="banner ok" style="margin-top:.8rem">Rapport envoyé : l\'avis est verrouillé. L\'avis orienté décision est visible des décideurs.</div>' : ""}</section></div>`;
    const right = `<div>${generalCard(r)}${careCard(a, r)}${report}${decision}</div>`;
    return `${back}
    <div class="page-head"><div><p class="eyebrow">${esc(c.nom)} · ${esc(k.nom)} · ${esc(unitName(c.id, r.unitId))}</p><h1>${esc(`${r.prenom} ${r.nom}`)}</h1><div class="small muted">Identifiant ${esc(r.pseudo)} · test terminé le ${E.fmtDateTime(r.completedAt)} · ${itwBadge(st)}</div></div></div>
    ${adminBanner}
    <section class="card section-card"><h3>Coordonnées pour l'entretien</h3><dl class="kv">
      <dt>Téléphone</dt><dd><strong class="nowrap">${esc(r.tel)}</strong></dd><dt>E-mail</dt><dd>${esc(r.email)}</dd><dt>${E.UNIT_WORD[c.type].One}</dt><dd>${esc(unitName(c.id, r.unitId))}</dd></dl>
      ${c.type === "M" ? '<p class="small muted" style="margin-bottom:0">Le participant a accepté la transmission de l\'avis orienté décision (pas du rapport) aux professionnels de santé de sa mutuelle.</p>' : ""}</section>
    ${locked ? `<div class="two-col">${left}${right}</div>` : `<form data-form="avis" novalidate class="two-col">${left}${right}</form>`}`;
  }
  function readAvisForm(form) {
    const fd = new FormData(form), av = S.ui.itw.avis;
    av.date = String(fd.get("date") || ""); av.risque = String(fd.get("risque") || "");
    av.concordance = String(fd.get("concordance") || ""); av.synthese = String(fd.get("synthese") || ""); av.orientation = String(fd.get("orientation") || "");
    const reco = fd.get("reco"); av.reco = reco === "1" ? true : reco === "0" ? false : null;
    av.type = av.reco ? String(fd.get("type") || "") : ""; av.urgence = av.reco ? String(fd.get("urgence") || "") : "";
    av.commentaire = String(fd.get("commentaire") || "");
  }

  /* ================= Historique ================= */
  function viewHistory() {
    const a = me(), f = S.ui.hist;
    const list = E.historyFor(S.db, a, f);
    const actorIds = [...new Set(E.historyFor(S.db, a, {}).map((e) => e.actorId).filter(Boolean))];
    const who = (e) => { if (!e.actorId) { return '<span class="muted">Participant (sans compte)</span>'; } const x = E.byId(S.db.accounts, e.actorId); return `${esc(x.nom)}<br><span class="small muted">${esc(E.ROLES[x.role])}${x.clientId ? " · " + esc(client(x.clientId).nom) : ""}</span>`; };
    return `<div class="page-head"><div><p class="eyebrow">${a.role === "ADMIN_YODAN" ? "Admin Yodan" : esc(client(a.clientId).nom)}</p><h1>${a.role === "ADMIN_YODAN" ? "Historique" : "Historique interne"}</h1></div></div>
    <p class="muted small" style="margin-top:-.5rem">Journal en écriture seule. Il ne contient aucune donnée de santé : ni score, ni réponse, ni résultat de décision.</p>
    <div class="filters card">
      <label class="field"><span>Compte</span><select data-filter="hist.actorId"><option value="">Tous</option>${actorIds.map((id) => { const x = E.byId(S.db.accounts, id); return opt(id, `${x.nom} (${E.ROLES[x.role]})`, f.actorId); }).join("")}</select></label>
      <label class="field"><span>Du</span><input type="date" data-filter="hist.from" value="${esc(f.from || "")}"></label>
      <label class="field"><span>Au</span><input type="date" data-filter="hist.to" value="${esc(f.to || "")}"></label>
    </div>
    <p class="count">${plural(list.length, "action")}${list.length > 200 ? " · 200 plus récentes affichées" : ""}</p>
    <div class="table-wrap"><table class="rt"><thead><tr><th>Date</th><th>Auteur</th><th>Action</th><th>Information</th></tr></thead><tbody>
    ${list.length ? list.slice(0, 200).map((e) => `<tr>${td("Date", `<span class="nowrap">${E.fmtDateTime(e.at)}</span>`)}${td("Auteur", who(e))}${td("Action", `${esc(e.action)}${e.onBehalf ? ' <span class="badge yodan plain">par Yodan pour le compte du client</span>' : ""}`)}${td("Information", `${esc(e.target)}${e.clientId && a.role === "ADMIN_YODAN" ? `<br><span class="small muted">${esc(client(e.clientId).nom)}</span>` : ""}`)}</tr>`).join("") : '<tr class="empty"><td colspan="4">Aucune action sur cette période.</td></tr>'}
    </tbody></table></div>`;
  }

  /* ================= Modale ================= */
  function openModal(html, wide = false) { S.modal = { html, wide }; renderModal(); }
  function closeModal() {
    if (S.batch && S.batch.state === "RUN") { S.batch.state = "CANCELLED"; updateBatch(); return; } // fermer pendant le lot = annuler
    if (S.batch) { S.batch = null; }
    S.modal = null; renderModal();
  }
  function renderModal() {
    const root = $("#modal-root");
    root.innerHTML = S.modal ? `<div class="modal${S.modal.wide ? " wide" : ""}" role="dialog" aria-modal="true">${S.modal.html}</div>` : "";
    if (S.modal) { applyThemeTo(root); const f = root.querySelector("input, select, button"); if (f) { f.focus(); } }
  }
  function applyThemeTo(el) { const t = currentTheme(); el.style.setProperty("--brand", t.primary); el.style.setProperty("--on-brand", t.onPrimary); el.style.setProperty("--brand-ink", t.ink); el.style.setProperty("--brand-soft", t.soft); }
  function confirmModal(title, text, act, data, label = "Confirmer") {
    openModal(`<h2>${esc(title)}</h2><p>${text}</p><div class="form-actions"><button type="button" class="btn ghost" data-act="modal-close">Annuler</button><button type="button" class="btn" data-act="${act}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")}>${esc(label)}</button></div>`);
  }

  /* ================= Actions (clics) ================= */
  const ACT = {
    nav(el) { const p = {}; if (el.dataset.client) { p.clientId = el.dataset.client; } if (el.dataset.campaign) { p.campaignId = el.dataset.campaign; } if (el.dataset.screen === "campaignForm") { S.ui.kd = null; } if (el.dataset.screen === "campaigns") { S.ui.kf = {}; } go(el.dataset.screen, p); },
    logout() { S.mode = "login"; S.accountId = null; S.login = { step: "cred", info: "Vous êtes déconnecté(e)." }; render(); },
    tab(el) { S.params.tab = el.dataset.tab; render(); },
    detail(el) { go("detail", { responseId: el.dataset.id, from: el.dataset.from }); },
    "modal-close": closeModal,
    copy(el) { (navigator.clipboard ? navigator.clipboard.writeText(el.dataset.text) : Promise.reject()).then(() => toast("Lien copié."), () => toast("Copie impossible dans ce navigateur.", true)); },
    print(el) { const r = E.byId(S.db.responses, el.dataset.id); log("Export PDF du bilan individuel", r.pseudo, r.clientId); window.print(); },
    "send-result"(el) {
      const r = E.byId(S.db.responses, el.dataset.id);
      confirmModal("Envoyer le résultat", `Un e-mail <strong>sans aucune donnée de santé</strong> sera envoyé à ${esc(r.email)} avec un lien sécurisé. Le participant confirme son identité par un code OTP avant de télécharger son PDF.`, "send-result-ok", { id: r.id }, "Envoyer");
    },
    "send-result-ok"(el) { const r = E.byId(S.db.responses, el.dataset.id); r.resultSentAt = S.now; log("Envoi du résultat au participant (lien sécurisé)", r.pseudo, r.clientId); pushMail(r.email, TX.emails.resultat()); closeModal(); render(); },
    decide(el) {
      const r = E.byId(S.db.responses, el.dataset.id), v = el.dataset.value === "1", c = client(r.clientId), st = E.careState(S.db, r, S.now);
      const txt = me().role === "ADMIN_YODAN" ? `Décision prise par Yodan${c.type === "M" ? " pour le compte de la mutuelle" : ""} : elle s'applique immédiatement, ne peut plus être modifiée et apparaît « validée par YODAN ».`
        : st.deadline && S.now < st.deadline ? `La décision s'appliquera à la fin du délai, le ${E.fmtDateTime(st.deadline)}. D'ici là, le superviseur secondaire peut l'annuler.` : "Le délai est écoulé : la décision s'applique immédiatement.";
      confirmModal(`Prise en charge : ${v ? "Oui" : "Non"} pour ${r.pseudo}`, esc(txt) + (v ? " La prise en charge se fait toujours avec l'accord de la personne." : ""), "decide-ok", { id: r.id, value: v ? 1 : 0 });
    },
    "decide-ok"(el) { attempt(() => { E.decide(S.db, me(), el.dataset.id, el.dataset.value === "1", S.now); toast("Décision enregistrée."); }); closeModal(); render(); },
    revoke(el) { confirmModal("Annuler la décision du médecin-conseil", "Le cas redevient « décision ouverte » ; le médecin-conseil ou vous-même pourrez décider à nouveau tant que le délai court.", "revoke-ok", { id: el.dataset.id }, "Annuler la décision"); },
    "revoke-ok"(el) { attempt(() => { E.revoke(S.db, me(), el.dataset.id, S.now); toast("Décision annulée : le cas est de nouveau en attente."); }); closeModal(); render(); },
    "care-close"(el) { const r = E.byId(S.db.responses, el.dataset.id); confirmModal("Clore la prise en charge", `Clore la prise en charge de ${esc(r.prenom + " " + r.nom)} ? Le statut de l'entretien n'est pas modifié.`, "care-close-ok", { id: r.id }, "Passer à clos"); },
    "care-close-ok"(el) { attempt(() => { E.closeCare(S.db, me(), el.dataset.id, S.now); toast("Prise en charge close."); }); closeModal(); render(); },
    "nav-itw"(el) { go("interview", { responseId: el.dataset.id }); },
    "campaign-end"(el) { openModal(campaignEndModal(camp(el.dataset.id))); },
    /* Rapport d'entretien généré (v1.6) : aperçu, extraction PDF, envoi au salarié par lien sécurisé 24 h. */
    "report-preview"(el) {
      const r = E.byId(S.db.responses, el.dataset.id), a = me(), version = el.dataset.version || S.ui.itw.version || "COMPLET";
      if (!E.interviewView(S.db, a, r, S.now).canSeeReport) { toast("Accès refusé.", true); return; }
      const validated = E.avisValidatedAt(r, S.now) != null, form = $('[data-form="avis"]');
      if (form) { readAvisForm(form); }
      const rep = validated ? E.buildReport(S.db, r, version) : E.buildReport(S.db, r, version, { ...S.ui.itw.avis, by: a.id, validatedAt: null });
      log(`Consultation du rapport d'entretien (version ${version === "SALARIE" ? "salarié" : "complète"})`, r.pseudo, r.clientId);
      openModal(`${reportHtml(rep, { draft: !validated })}<div class="form-actions"><button type="button" class="btn ghost" data-act="modal-close">Fermer</button>${validated ? `<button type="button" class="btn" data-act="report-export" data-id="${r.id}" data-version="${version}">Extraire (PDF)</button>` : ""}</div>`, true);
    },
    "report-export"(el) {
      const r = E.byId(S.db.responses, el.dataset.id), version = el.dataset.version || S.ui.itw.version || "COMPLET";
      const rep = attempt(() => E.exportReport(S.db, me(), r.id, version, S.now));
      if (rep) { printReport(rep); }
      render();
    },
    /* Téléchargement en lot (17/12/2026, hybride) : version + durée estimée, puis fenêtre de progression.
       Au-delà de 300 rapports : découpage en lots de 300 au plus, téléchargés l'un après l'autre (un ZIP chacun). */
    "reports-batch"(el) {
      const k = camp(el.dataset.id), n = E.psyRows(S.db, me(), S.now, { campaignId: k.id, unitId: S.ui.pf.unitId || "", state: "VALIDE" }).length;
      const parts = E.batchParts(n), done = batchDone(k.id), speed = `environ ${String(E.BATCH_SECONDS_PER_REPORT).replace(".", ",")} s par rapport`;
      const intro = `<p><strong>${plural(n, "rapport")} envoyé${n > 1 ? "s" : ""}</strong> · ${esc(client(k.clientId).nom)} · ${esc(k.nom)}${S.ui.pf.unitId ? ` · ${esc(unitName(k.clientId, S.ui.pf.unitId))}` : ""}. Les entretiens à faire ou en brouillon ne sont pas inclus.</p>
        <fieldset class="field"><legend>Version</legend><div class="choices">${E.REPORT_VERSIONS.map((x) => `<label><input type="radio" name="batchVersion" value="${x}"${x === (S.ui.batchVersion || "COMPLET") ? " checked" : ""} data-batch-version> ${x === "COMPLET" ? "Complète (avec le commentaire au décideur)" : "Salarié (sans le point 4)"}</label>`).join("")}</div></fieldset>`;
      const foot = '<p class="small muted">Un fichier ZIP par lot, un rapport par participant, nommé par identifiant (P-XXXXX), jamais par nom. Chaque rapport téléchargé est inscrit dans son historique d\'envoi.</p>';
      if (parts === 1) {
        openModal(`<h2>Télécharger les rapports en lot</h2>${intro}
          <div class="banner warn"><strong>L'opération peut prendre du temps : ${E.fmtDuration(E.batchEstimate(n))}</strong> (${speed}). Une barre indique la progression ; gardez la page ouverte jusqu'à la fin. Vous pouvez annuler à tout moment.</div>${foot}
          <div class="form-actions"><button type="button" class="btn ghost" data-act="modal-close">Annuler</button><button type="button" class="btn" data-act="reports-batch-ok" data-id="${k.id}" data-part="1">Télécharger (ZIP)</button></div>`);
        return;
      }
      const sizes = Array.from({ length: parts }, (_, i) => Math.min(E.BATCH_MAX, n - i * E.BATCH_MAX));
      openModal(`<h2>Télécharger les rapports en lot</h2>${intro}
        <div class="banner warn"><strong>Plus de ${E.BATCH_MAX} rapports : ils sont répartis en ${parts} lots</strong>, à télécharger l'un après l'autre (un ZIP chacun). L'opération peut prendre du temps : ${E.fmtDuration(E.batchEstimate(n))} au total (${speed}). Gardez la page ouverte pendant chaque lot.</div>
        <ul class="batch-parts">${sizes.map((size, i) => { const from = i * E.BATCH_MAX + 1; return `<li><span><strong>Lot ${i + 1}/${parts}</strong> · rapports ${from} à ${from + size - 1} · ${E.fmtDuration(E.batchEstimate(size))}${done[i + 1] ? ' <span class="badge VERT plain">téléchargé</span>' : ""}</span><button type="button" class="btn sm${done[i + 1] ? " ghost" : ""}" data-act="reports-batch-ok" data-id="${k.id}" data-part="${i + 1}">${done[i + 1] ? "Retélécharger" : "Télécharger"} le lot ${i + 1}</button></li>`; }).join("")}</ul>
        <p class="small muted">Les lots suivent la date d'envoi des rapports : un rapport envoyé entre-temps rejoint le dernier lot, les lots déjà téléchargés ne changent pas.</p>${foot}
        <div class="form-actions"><button type="button" class="btn ghost" data-act="modal-close">Fermer</button></div>`);
    },
    "reports-batch-ok"(el) {
      const k = camp(el.dataset.id), version = ($('input[name="batchVersion"]:checked') || {}).value || "COMPLET";
      S.ui.batchVersion = version;
      const plan = attempt(() => E.batchPlan(S.db, me(), k.id, version, S.now, { unitId: S.ui.pf.unitId || "", part: Number(el.dataset.part) || 1 }));
      if (!plan) { closeModal(); render(); return; }
      runBatch(plan);
    },
    "reports-batch-next"() {
      const p = S.batch.plan;
      const plan = attempt(() => E.batchPlan(S.db, me(), p.campaignId, p.version, S.now, { unitId: p.unitId, part: p.part + 1 }));
      if (plan) { S.batch = null; runBatch(plan); }
    },
    "batch-cancel"() { if (S.batch && S.batch.state === "RUN") { S.batch.state = "CANCELLED"; updateBatch(); } },
    "batch-close"() { S.batch = null; closeModal(); render(); },
    "report-share"(el) {
      const r = E.byId(S.db.responses, el.dataset.id), active = (r.interview.shares || []).some((x) => x.at <= S.now && E.shareState(x, S.now) === "ACTIF");
      confirmModal("Envoyer le rapport au salarié", `Un e-mail <strong>sans aucune donnée de santé</strong> sera envoyé à <strong>${esc(r.email)}</strong> (adresse de son bilan). Il contient un lien valable ${E.SHARE_HOURS} h ; le salarié confirme son identité par un code reçu à la même adresse. Version envoyée : <strong>salarié</strong>, sans le commentaire au décideur.${active ? " Le lien envoyé précédemment sera annulé." : ""}`, "report-share-ok", { id: r.id }, "Envoyer");
    },
    "report-share-ok"(el) {
      const r = E.byId(S.db.responses, el.dataset.id);
      attempt(() => { const res = E.shareReport(S.db, me(), r.id, S.now); pushMail(r.email, res.mail, { label: "Ouvrir le lien (côté salarié)", act: "share-open", data: { id: r.id, share: res.share.id } }); toast("Rapport envoyé au salarié (lien valable 24 h)."); });
      closeModal(); render();
    },
    /* Page du salarié (maquette : on bascule l'écran ; « Fermer » revient au compte connecté). */
    "share-open"(el) {
      S.share = { responseId: el.dataset.id, shareId: el.dataset.share, step: "landing", error: "", back: { mode: S.mode, accountId: S.accountId } };
      S.mode = "share"; closeModal(); render();
    },
    "share-send-code"() {
      const X = S.share, r = E.byId(S.db.responses, X.responseId), sh = (r.interview.shares || []).find((x) => x.id === X.shareId);
      const st = sh ? E.shareState(sh, S.now) : null;
      if (st !== "ACTIF") { Object.assign(X, { step: "error", error: st === "EXPIRE" ? "Ce lien a expiré (validité 24 h)." : st === "REMPLACE" ? "Ce lien n'est plus valable : un lien plus récent vous a été envoyé." : "Lien inconnu." }); return render(); }
      X.otp = newOtp(); X.error = ""; X.step = "code"; pushMail(r.email, TX.emails.otp(X.otp)); render();
    },
    "share-print"() { printReport(S.share.report); },
    "share-close"() { const b = S.share.back; S.share = null; S.mode = b.mode; S.accountId = b.accountId; render(); },
    "psy-new"() { S.ui.pd = {}; openModal(psyModal(S.ui.pd)); },
    "team-new"() { S.ui.td = {}; openModal(teamModal(S.ui.td)); },
    "team-toggle"(el) { attempt(() => { const x = E.byId(S.db.accounts, el.dataset.id); E.setYodanAdminActive(S.db, me(), x.id, !x.active, S.now); toast(x.active ? "Compte réactivé." : "Compte désactivé : sessions fermées, ses actions restent dans le journal."); render(); }); },
    "psy-toggle"(el) { attempt(() => { const x = E.byId(S.db.accounts, el.dataset.id); E.setAccountActive(S.db, me(), x.id, !x.active, S.now); toast(x.active ? "Compte réactivé." : "Compte désactivé : sessions fermées, rapports et avis conservés."); }); render(); },
    "psy-assign"(el) { openModal(psyAssignModal(camp(el.dataset.id))); },
    "avis-validate-ok"() {
      const r = E.byId(S.db.responses, S.ui.itw.responseId);
      try {
        E.saveAvis(S.db, me(), r.id, S.ui.itw.avis, S.now);
        E.validateAvis(S.db, me(), r.id, S.now);
        S.ui.itw = { responseId: r.id, errors: [], version: S.ui.itw.version || "COMPLET" }; closeModal(); toast("Rapport généré et avis validé : l'avis orienté décision est visible des décideurs."); render();
      } catch (e) { if (!e.business) { throw e; } S.ui.itw.errors = e.list || [e.message]; closeModal(); render(); }
    },
    remind(el) { attempt(() => { const i = E.byId(S.db.invitees, el.dataset.id); const m = E.remind(S.db, me(), i.id, S.now); pushMail(i.email, m); toast("Relance envoyée."); }); render(); },
    qr(el) { openModal(qrModal(camp(el.dataset.id))); },
    "client-new"() { go("clientForm", {}); },
    "client-toggle"(el) {
      const c = client(el.dataset.id);
      confirmModal(c.active ? "Désactiver le client" : "Activer le client", c.active ? `${esc(c.nom)} n'aura plus accès à la plateforme et ses liens de campagne seront fermés. Ses données sont conservées.` : `${esc(c.nom)} retrouvera l'accès à la plateforme.`, "client-toggle-ok", { id: c.id }, c.active ? "Désactiver" : "Activer");
    },
    "client-toggle-ok"(el) { const c = client(el.dataset.id); c.active = !c.active; log(c.active ? "Activation du client" : "Désactivation du client", c.nom, c.id); closeModal(); toast(c.active ? "Client activé." : "Client désactivé."); render(); },
    "theme-reset"() { const inp = $("[data-theme-input]"); inp.value = "#296da8"; inp.dispatchEvent(new Event("input", { bubbles: true })); },
    "logo-reset"() { S.ui.cf.logo = ""; $("#logo-preview").src = LOGO_YODAN; refreshThemePreview(); },
    "account-new"(el) { const c = client(el.dataset.client); S.ui.ad = { clientId: c.id, role: E.ROLES_BY_TYPE[c.type].find((r) => me().role === "ADMIN_YODAN" || r !== "ADMIN_MUTUELLE"), units: [] }; openModal(accountModal(S.ui.ad)); },
    "account-edit"(el) { const x = E.byId(S.db.accounts, el.dataset.id); S.ui.ad = { id: x.id, clientId: x.clientId, nom: x.nom, email: x.email, role: x.role, units: x.units.slice(), active: x.active }; openModal(accountModal(S.ui.ad)); },
    "account-pwd"(el) { const x = E.byId(S.db.accounts, el.dataset.id); pushMail(x.email, E.resendPassword(S.db, me(), x.id, S.now)); toast("Mot de passe temporaire renvoyé."); render(); },
    "account-toggle"(el) { attempt(() => { const x = E.byId(S.db.accounts, el.dataset.id); E.setAccountActive(S.db, me(), x.id, !x.active, S.now); toast(x.active ? "Compte réactivé." : "Compte désactivé."); }); render(); },
    "delay-save"(el) { attempt(() => { E.setDelay(S.db, me(), el.dataset.client, el.dataset.unit, $(`#delay-${el.dataset.unit}`).value, S.now); toast("Délai enregistré (s'applique aux prochains tests terminés)."); }); render(); },
    "list-sample"(el) { readCampaignForm($('[data-form="campaign"]')); S.ui.kd.inviteeRows = appendRows(S.ui.kd.inviteeRows, sampleList(client(el.dataset.client))); S.ui.kd.checked = true; render(); },
    /** v1.8 : tableau CRUD des listes. Ajout d'une ligne vide (focus sur son 1er champ) ; suppression d'une ligne non enregistrée. */
    "crud-add"(el) {
      const kind = el.dataset.kind, d = crudDraft(kind);
      d[kind === "units" ? "unitRows" : "inviteeRows"].push(emptyRow(kind));
      render(); const ins = document.querySelectorAll(`[data-list="${kind}"] tbody tr:last-child input`); if (ins[0]) { ins[0].focus(); }
    },
    "crud-del"(el) {
      const kind = el.dataset.kind, d = crudDraft(kind), key = kind === "units" ? "unitRows" : "inviteeRows";
      d[key].splice(Number(el.dataset.i), 1);
      if (kind === "units") { d.unitsMsg = null; } else { d.checked = false; d.importMsg = null; }
      render();
    },
    "list-check"() { ACT["list-save"]({ dataset: { kind: "invitees" } }); },
    /** v1.7 : enregistre la liste à partir de la zone de saisie. Directions d'un client existant : ajoutées tout de suite ; sinon, liste contrôlée et retenue pour la suite du formulaire. */
    "list-save"(el) {
      if (el.dataset.kind === "invitees") {
        readCampaignForm($('[data-form="campaign"]')); const d = S.ui.kd; d.checked = true; d.importMsg = null;
        render(); return;
      }
      readClientForm($('[data-form="client"]'));
      const d = S.ui.cf, existing = d.id ? client(d.id) : null, type = existing ? existing.type : d.type, W = E.UNIT_WORD[type];
      const p = E.checkUnitRows(d.unitRows, type, existing ? existing.units.map((u) => u.nom) : []);
      const badge = (u) => `<span class="badge plain info">${esc(u.nom)}${u.effectif != null ? ` · ${u.effectif}` : ""}${u.emailPro ? ` · @${esc(E.domainOf(u.emailPro))}` : ""}</span>`;
      if (!p.units.length && !p.errors.length) { d.unitsMsg = { kind: "err", html: `Le tableau est vide : ajoutez ou importez des ${W.many}.` }; render(); return; }
      if (p.errors.length) { d.unitsMsg = { kind: "warn", html: `Liste à corriger :<ul>${p.errors.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` }; render(); return; }
      if (existing) {
        addUnits(existing, p.units, d);
        log(`Ajout de ${plural(p.units.length, W.one, W.many)}`, existing.nom, existing.id);
        d.unitRows = [emptyRow("units")];
        d.unitsMsg = { kind: "ok", html: `${plural(p.units.length, W.one, W.many)} ajoutée${p.units.length > 1 ? "s" : ""} : ${p.units.map(badge).join(" ")}` };
      } else {
        d.unitRows = p.units.map((u) => ({ nom: u.nom, effectif: u.effectif == null ? "" : String(u.effectif), emailPro: u.emailPro || "" }));
        d.unitsMsg = { kind: "ok", html: `Liste enregistrée : ${p.units.map(badge).join(" ")}. Elle sera créée avec le client.` };
      }
      render();
    },
    "list-template"(el) {
      if (el.dataset.kind === "invitees") { const c = client(el.dataset.client); download("modele-participants.csv", E.listTemplate("invitees", c.type, c)); return; }
      const f = $('[data-form="client"]'); if (f) { readClientForm(f); }
      const d = S.ui.cf, type = d.id ? client(d.id).type : d.type;
      download(`modele-${type === "M" ? "regions" : "directions"}.csv`, E.listTemplate("units", type));
    },
    /** v1.12 : sous le seuil d'anonymat (vue Admin Yodan), une fenêtre prévient avant l'export PDF ; non bloquante (« Exporter quand même »). */
    "dash-export"(el) {
      const a = me(), clientId = dashClientId(a);
      const low = E.thresholdBreaches(E.dashboard(S.db, a, { ...S.ui.dash, clientId }, S.now), shownGroupKeys());
      if (!low.length) { return exportDashboardPdf(a, clientId, el, false); }
      const max = 8;
      openModal(`<h2>Seuil d'anonymat non respecté</h2>
        <p>Ce PDF contient <strong>${plural(low.length, "groupe")} de moins de ${E.SEUIL_ANONYMAT} personnes</strong>. Le client ne les voit pas dans son tableau de bord : une personne pourrait y être reconnue. Vérifiez à qui le PDF sera transmis.</p>
        <ul class="small seuil-list">${low.slice(0, max).map((x) => `<li>${esc(x.bloc)} · ${esc(x.label)} : ${x.total}</li>`).join("")}${low.length > max ? `<li>et ${low.length - max} autre(s)</li>` : ""}</ul>
        <div class="form-actions"><button type="button" class="btn ghost" data-act="modal-close">Annuler</button><button type="button" class="btn" data-act="dash-export-ok">Exporter quand même</button></div>`);
    },
    "dash-export-ok"() {
      closeModal();
      const a = me();
      return exportDashboardPdf(a, dashClientId(a), $('[data-act="dash-export"]'), true);
    },
    "parts-export"(el) {
      const k = camp(el.dataset.id), rows = S.ui.lastParticipantRows || [], mut = client(k.clientId).type === "M";
      download("participants.csv", E.toCsv([["Nom", "E-mail", "Téléphone", ...(mut ? ["N° d'assuré"] : []), E.UNIT_WORD[client(k.clientId).type].One, "Statut", "Score global", "Couleur", "Entretien", "Dernière relance", "Hors liste"],
        ...rows.map((r) => [r.nom, r.email, r.tel, ...(mut ? [r.numeroAssure || ""] : []), unitName(k.clientId, r.unitId), r.statut, r.scoreGlobal ?? "", r.zone ? E.ZONE[r.zone].couleur : "", r.entretien ? E.INTERVIEW[r.entretien] : "", r.lastReminder ? E.fmtDate(r.lastReminder) : "", r.horsListe ? "oui" : ""])]));
      log(`Export tableur des participants (${rows.length} lignes)`, k.nom, k.clientId);
    },
    "care-export"() {
      const rows = (S.ui.lastCareRows || []).filter((r) => r.state === "ACTIVE");
      download("prises-en-charge-en-cours.csv", E.toCsv([["Nom", "E-mail", "Téléphone", "Niveau de risque", "Depuis", "Campagne", "Client"], ...rows.map((r) => [r.nom, r.email, r.tel, E.ZONE[r.zone].risque, E.fmtDate(r.since), camp(r.campaignId).nom, client(r.clientId).nom])]));
      log(`Export tableur des prises en charge en cours (${rows.length} lignes)`, "", null);
    },
    "dash-part"(el) { S.ui.dashPart = el.dataset.part; render(); },
    "group-toggle"(el) { const k = el.dataset.key, g = E.GROUPS.find((x) => x.key === k); if (g.defaut) { return; } const l = S.ui.extraGroups; S.ui.extraGroups = l.includes(k) ? l.filter((x) => x !== k) : [...l, k]; render(); },
    /* Connexion */
    "fill-login"(el) { S.login.email = el.dataset.email; S.login.error = null; render(); const p = $('[name="password"]'); if (p) { p.value = "motdepasse-demo-1"; p.focus(); } },
    forgot() { S.login = { step: "forgot", email: S.login.email }; render(); },
    "login-back"() { S.login = { step: "cred", email: S.login.email }; render(); },
    "otp-resend"() { sendOtp(S.login.email); toast("Nouveau code envoyé."); },
    /* Participant */
    "part-open"(el) { openCampaign(el.dataset.id); render(); },
    "part-fill-email"(el) { S.part.email = el.dataset.email; render(); },
    "part-back"(el) { S.part.step = el.dataset.step; S.part.error = null; render(); },
    "part-prev"() { savePartAnswers(); S.part.section -= 1; S.part.missing = false; S.part.error = null; render(); },
    "part-preset"(el) { S.part.answers = PRESETS[el.dataset.zone].slice(); S.part.section = 4; S.part.missing = false; render(); },
    "part-random-profile"() {
      const p = S.part.profile, k = camp(S.part.campaignId), c = client(k.clientId), pk = (a) => a[Math.floor(Math.random() * a.length)];
      Object.assign(p, { nom: p.nom || "Exemple", prenom: p.prenom || "Camille", tel: p.tel || "07 00 99 88 77", unitId: p.unitId || c.units[0].id, genre: pk(E.OPTIONS.genre), age: pk(E.OPTIONS.age), ancEnt: pk(E.OPTIONS.anciennete), ancPoste: pk(E.OPTIONS.anciennete), poids: 60 + Math.floor(Math.random() * 35), taille: 155 + Math.floor(Math.random() * 30), antecedents: [], aucunAntecedent: true });
      render();
    },
    "part-restart"() { S.part = { ...S.part, step: "done" }; render(); },
  };
  function openCampaign(id) { S.part = { step: "email", campaignId: id, profile: { antecedents: [] }, answers: Array(E.N_ITEMS).fill(null), section: 0 }; }
  function savePartAnswers() {
    const form = $('[data-form="part-test"]'); if (!form) { return; }
    new FormData(form).forEach((v, k) => { S.part.answers[Number(k.slice(1))] = Number(v); });
  }
  function refreshThemePreview() { const el = $("#theme-preview"); if (el) { el.innerHTML = themePreview(S.ui.cf); } }

  /* ================= Formulaires ================= */
  const FORMS = {
    "login-cred"(fd) {
      const email = String(fd.get("email") || "").trim().toLowerCase(), pwd = String(fd.get("password") || "");
      S.login.email = email; S.login.remember = !!fd.get("remember");
      const a = S.db.accounts.find((x) => x.email === email);
      if (!a || !pwd) { S.login.error = "E-mail ou mot de passe incorrect."; E.addLog(S.db, { at: S.now, actorId: null, clientId: a?.clientId, action: "Échec de connexion", target: "" }); return render(); }
      if (!a.active || (a.clientId && !client(a.clientId).active)) { S.login.error = "Accès désactivé. Contactez votre interlocuteur Yodan."; return render(); }
      S.login = { ...S.login, step: "otp", accountId: a.id, flow: "login", error: null };
      sendOtp(email); render();
    },
    "login-otp"(fd) {
      if (String(fd.get("code")).trim() !== S.login.otp) { S.login.error = "Code incorrect ou expiré."; return render(); }
      const a = E.byId(S.db.accounts, S.login.accountId);
      if (S.login.flow === "forgot") { S.login = { ...S.login, step: "change", error: null }; return render(); }
      if (a.mustChange) { S.login = { ...S.login, step: "change", error: null }; return render(); }
      finishLogin(a);
    },
    "login-change"(fd) {
      const p1 = String(fd.get("p1")), p2 = String(fd.get("p2"));
      if (p1.length < 12 || !/[a-z]/i.test(p1) || !/\d/.test(p1)) { S.login.error = "12 caractères minimum, avec au moins une lettre et un chiffre."; return render(); }
      if (p1 !== p2) { S.login.error = "Les deux mots de passe sont différents."; return render(); }
      const a = E.byId(S.db.accounts, S.login.accountId);
      a.mustChange = false;
      E.addLog(S.db, { at: S.now, actorId: a.id, clientId: a.clientId, action: "Changement du mot de passe", target: "" });
      if (S.login.flow === "forgot") { S.login = { step: "cred", email: a.email, info: "Mot de passe modifié. Connectez-vous." }; return render(); }
      finishLogin(a);
    },
    "login-forgot"(fd) {
      const email = String(fd.get("email") || "").trim().toLowerCase();
      const a = S.db.accounts.find((x) => x.email === email && x.active);
      S.login = { step: "otp", email, flow: "forgot", accountId: a?.id, info: null };
      if (a) { sendOtp(email); } else { S.login.otp = "______"; }
      render();
      toast("Si un compte existe pour cette adresse, un code vient d'être envoyé.");
    },
    "part-email"(fd) {
      const k = camp(S.part.campaignId), email = String(fd.get("email") || "").trim();
      S.part.email = email;
      const acc = E.checkParticipantAccess(S.db, k, email, S.now);
      if (!acc.ok) { S.part.error = esc(acc.reason); return render(); }
      S.part.otp = newOtp(); pushMail(email, TX.emails.otp(S.part.otp));
      S.part.step = "otp"; S.part.error = null; render();
    },
    "part-otp"(fd) {
      if (String(fd.get("code")).trim() !== S.part.otp) { S.part.error = "Code incorrect ou expiré."; return render(); }
      const k = camp(S.part.campaignId), inv = S.db.invitees.find((i) => i.campaignId === k.id && i.email === S.part.email.toLowerCase());
      if (inv) { Object.assign(S.part.profile, { nom: inv.nom, prenom: inv.prenom, tel: inv.tel }); } /* v1.8 : la direction / région n'est pas pré-remplie (absente de la liste). */
      S.part.step = "consent"; S.part.error = null; render();
    },
    "part-consent"(fd) {
      const p = S.part.profile, mut = client(camp(S.part.campaignId).clientId).type === "M";
      p.consentDonnees = !!fd.get("consentDonnees"); p.consentContact = !!fd.get("consentContact"); p.consentAvis = mut ? !!fd.get("consentAvis") : null;
      if (!p.consentDonnees || !p.consentContact || (mut && !p.consentAvis)) { S.part.error = mut ? "Les trois accords sont nécessaires pour commencer. Sans la transmission de l'avis, le parcours de prise en charge ne peut pas continuer." : "Les deux accords sont nécessaires pour commencer le test."; return render(); }
      p.consentAt = S.now; S.part.step = "profile"; S.part.error = null; render();
    },
    "part-profile"(fd) {
      const p = S.part.profile;
      ["nom", "prenom", "tel", "numeroAssure", "unitId", "genre", "age", "ancEnt", "ancPoste"].forEach((k) => { p[k] = String(fd.get(k) || "").trim(); });
      p.poids = Number(fd.get("poids")) || null; p.taille = Number(fd.get("taille")) || null;
      p.aucunAntecedent = !!fd.get("aucun"); p.antecedents = fd.getAll("ante");
      const errs = E.profileErrors(S.db, camp(S.part.campaignId), p, S.part.email);
      if (errs.length) { S.part.error = `<ul>${errs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`; return render(); }
      S.part.step = "test"; S.part.section = 0; S.part.error = null; render();
    },
    "part-test"() {
      savePartAnswers();
      const P = S.part; let base = 0; for (let i = 0; i < P.section; i++) { base += E.SECTIONS[i].items.length; }
      const n = E.SECTIONS[P.section].items.length;
      if (P.answers.slice(base, base + n).some((v) => v == null)) { P.missing = true; P.error = "Répondez à toutes les questions de cette page."; return render(); }
      P.missing = false; P.error = null;
      if (P.section < 4) { P.section += 1; render(); window.scrollTo(0, 0); return; }
      attempt(() => {
        const r = E.submitResponse(S.db, P.campaignId, { ...P.profile, email: P.email, answers: P.answers }, S.now);
        P.responseId = r.id; P.step = "result";
      });
      render();
    },
    client(fd, form) {
      readClientForm(form);
      const d = S.ui.cf, existing = d.id ? client(d.id) : null;
      const pu = E.checkUnitRows(d.unitRows, existing ? existing.type : d.type, existing ? existing.units.map((u) => u.nom) : []), newUnits = pu.units;
      const allUnits = [...(existing ? existing.units.map((u) => u.nom) : []), ...newUnits.map((u) => u.nom)];
      d.errors = [...E.clientErrors(S.db, { ...d, units: allUnits }), ...pu.errors];
      if (!d.effectifDate) { d.errors.push("Indiquez la date de l'effectif."); }
      if (d.errors.length) { render(); window.scrollTo(0, 0); return; }
      const theme = d.theme && d.theme.toLowerCase() !== "#296da8" ? d.theme : "";
      if (existing) {
        const optionChanged = !!(existing.options && existing.options.supCreeCampagnes) !== !!d.options.supCreeCampagnes;
        Object.assign(existing, { nom: d.nom.trim(), emailPro: (d.emailPro || "").trim().toLowerCase(), secteur: d.secteur, tests: d.tests, theme, logo: d.logo || "", options: { ...(existing.options || {}), supCreeCampagnes: !!d.options.supCreeCampagnes } });
        if (optionChanged) { log(`Option « le superviseur principal crée des campagnes » ${d.options.supCreeCampagnes ? "activée" : "désactivée"}`, existing.nom, existing.id); }
        existing.units.forEach((u) => {
          const raw = d.unitEffectifs[u.id];
          if (raw === "" || raw == null || Number(raw) === E.unitEffectifAt(u, E.day(d.effectifDate))) { return; }
          u.effectifs = (u.effectifs || []).filter((e) => e.date !== d.effectifDate);
          u.effectifs.push({ date: d.effectifDate, valeur: Number(raw) }); u.effectifs.sort((x, y) => E.day(x.date) - E.day(y.date));
        });
        /* v1.9 : e-mail pro par région/entreprise (Mutuelle / Assurance), facultatif ; changement tracé (sans l'adresse, seulement le domaine). */
        if (existing.type === "M") {
          existing.units.forEach((u) => {
            const v = String((d.unitEmails || {})[u.id] ?? u.emailPro ?? "").trim().toLowerCase();
            if (v === (u.emailPro || "")) { return; }
            if (v) { u.emailPro = v; } else { delete u.emailPro; }
            log(`E-mail pro de la région/entreprise ${v ? `réglé (@${E.domainOf(v)})` : "retiré (domaine du client)"}`, u.nom, existing.id);
          });
        }
        addUnits(existing, newUnits, d);
        const last = existing.effectifs[existing.effectifs.length - 1];
        if (Number(d.effectif) !== last.valeur) { existing.effectifs = existing.effectifs.filter((e) => e.date !== d.effectifDate); existing.effectifs.push({ date: d.effectifDate, valeur: Number(d.effectif) }); existing.effectifs.sort((x, y) => E.day(x.date) - E.day(y.date)); }
        log("Configuration du client", existing.nom, existing.id);
        const gap = E.effectifGap(existing, E.day(d.effectifDate));
        go("clients"); S.flash = gap.ok ? { html: `Client « ${esc(existing.nom)} » enregistré.` } : { kind: "warn", html: `Client « ${esc(existing.nom)} » enregistré. Avertissement : la somme des ${E.UNIT_WORD[existing.type].many} (${gap.somme}) ne correspond pas à l'effectif global (${gap.global})${gap.missing.length ? ` ; sans effectif : ${esc(gap.missing.join(", "))}` : ""}.` }; render();
      } else {
        S.db.seq.client += 1;
        const id = "C" + (S.db.seq.client);
        const c = { id, nom: d.nom.trim(), type: d.type, emailPro: (d.emailPro || "").trim().toLowerCase(), secteur: d.secteur, tests: d.tests, effectifs: [{ date: d.effectifDate, valeur: Number(d.effectif) }],
          units: newUnits.map((u, i) => ({ id: `${id}-${i + 1}`, nom: u.nom, delayDays: d.type === "M" ? 7 : null, effectifs: u.effectif == null ? [] : [{ date: d.effectifDate, valeur: u.effectif }], ...(u.emailPro ? { emailPro: u.emailPro } : {}) })), options: { supCreeCampagnes: !!d.options.supCreeCampagnes }, theme, logo: d.logo || "", active: true, createdAt: S.now };
        S.db.clients.push(c);
        log("Création de client", c.nom, c.id);
        const acc = E.saveAccount(S.db, me(), { clientId: id, nom: d.compteNom, email: d.compteEmail, role: d.type === "E" ? "SUP_PRINCIPAL" : "ADMIN_MUTUELLE", units: [] }, S.now);
        pushMail(acc.email, TX.emails.motDePasseTemporaire());
        go("clients"); S.flash = { html: `Client « ${esc(c.nom)} » créé. Le compte principal (${esc(acc.email)}) a reçu son mot de passe temporaire.` }; render();
      }
    },
    account(fd) {
      const d = S.ui.ad;
      d.nom = String(fd.get("nom") || ""); d.email = String(fd.get("email") || ""); d.role = fd.get("role"); d.units = fd.getAll("units");
      try {
        const a = E.saveAccount(S.db, me(), d, S.now);
        if (!d.id) { pushMail(a.email, TX.emails.motDePasseTemporaire()); }
        closeModal(); toast(d.id ? "Compte modifié." : "Compte créé ; mot de passe temporaire envoyé."); render();
      } catch (e) { if (!e.business) { throw e; } openModal(accountModal(d, e.list || [e.message])); }
    },
    campaign(fd, form) {
      readCampaignForm(form);
      const d = S.ui.kd;
      try {
        const k = E.createCampaign(S.db, me(), { ...d, invitees: d.inviteeRows, clientId: S.params.clientId }, S.now);
        S.ui.kd = null;
        if (me().role === "ADMIN_YODAN") { go("campaign", { campaignId: k.id }); } else { go("campaigns"); S.flash = { html: "Campagne créée. Yodan va attribuer les psychologues." }; render(); }
        openModal(qrModal(k, true));
      } catch (e) { if (!e.business) { throw e; } d.errors = e.list || [e.message]; d.checked = true; render(); window.scrollTo(0, 0); }
    },
    team(fd) {
      const d = S.ui.td; d.nom = String(fd.get("nom") || ""); d.email = String(fd.get("email") || "");
      try { const a = E.createYodanAdmin(S.db, me(), d, S.now); pushMail(a.email, TX.emails.motDePasseTemporaire()); closeModal(); toast("Compte créé ; mot de passe temporaire envoyé."); render(); }
      catch (e) { if (!e.business) { throw e; } openModal(teamModal(d, e.list || [e.message])); }
    },
    psy(fd) {
      const d = S.ui.pd; d.nom = String(fd.get("nom") || ""); d.email = String(fd.get("email") || "");
      try { const p = E.createPsychologue(S.db, me(), d, S.now); pushMail(p.email, TX.emails.invitationPsychologue()); closeModal(); toast("Compte créé ; invitation envoyée."); render(); }
      catch (e) { if (!e.business) { throw e; } openModal(psyModal(d, e.list || [e.message])); }
    },
    "campaign-end"(fd, form) {
      const k = camp(form.dataset.id), value = String(fd.get("end") || "");
      try { const res = E.changeCampaignEnd(S.db, me(), k.id, value, S.now); closeModal(); toast(`${res.action === "Réouverture de campagne" ? "Campagne rouverte" : "Campagne prolongée"} jusqu'au ${E.fmtDate(E.day(res.to))}.`); render(); }
      catch (e) { if (!e.business) { throw e; } openModal(campaignEndModal(k, e.message, value)); }
    },
    "psy-assign"(fd, form) {
      const k = camp(form.dataset.id);
      try { E.setCampaignPsychologues(S.db, me(), k.id, fd.getAll("psychologueIds"), S.now); closeModal(); toast("Psychologues enregistrés."); render(); }
      catch (e) { if (!e.business) { throw e; } openModal(psyAssignModal(k, e.message)); }
    },
    "share-code"(fd) {
      const X = S.share;
      if (String(fd.get("code") || "").trim() !== X.otp) { X.error = "Code incorrect."; return render(); }
      try { X.report = E.openShare(S.db, X.responseId, X.shareId, S.now); X.step = "report"; X.error = ""; }
      catch (e) { if (!e.business) { throw e; } X.step = "error"; X.error = e.message; }
      render();
    },
    avis(fd, form, submitter) {
      readAvisForm(form);
      const r = E.byId(S.db.responses, S.ui.itw.responseId);
      if (!submitter || submitter.value !== "validate") {
        attempt(() => { E.saveAvis(S.db, me(), r.id, S.ui.itw.avis, S.now); S.ui.itw.errors = []; toast("Brouillon enregistré (invisible pour les décideurs)."); });
        return render();
      }
      const errs = E.avisErrors(S.db, r, S.ui.itw.avis, S.now);
      if (errs.length) { S.ui.itw.errors = errs; return render(); }
      confirmModal("Envoyer le rapport", `Le rapport d'entretien de ${esc(r.pseudo)} est généré et l'avis est verrouillé. Seul l'avis orienté décision devient visible des décideurs. ${client(r.clientId).type === "M" ? "Le délai de la région/entreprise démarre maintenant." : ""} Le salarié ne reçoit rien tant que vous n'utilisez pas « Envoyer au participant ».`, "avis-validate-ok", {}, "Envoyer le rapport");
    },
  };
  function finishLogin(a) {
    a.lastLogin = S.now;
    E.addLog(S.db, { at: S.now, actorId: a.id, clientId: a.clientId, action: "Connexion", target: S.login.remember ? "se souvenir de moi" : "" });
    S.login = { step: "cred" };
    loginAs(a.id);
  }

  /* ================= Événements ================= */
  function bind() {
    document.addEventListener("click", (e) => {
      const el = e.target.closest("[data-act]");
      if (!el || !(el.closest("#app") || el.closest("#modal-root") || el.closest("#notes") || el.closest("#mailbox"))) { return; }
      if (el.disabled) { return; }
      const fn = ACT[el.dataset.act];
      if (fn) { e.preventDefault(); fn(el, e); }
    });
    document.addEventListener("submit", (e) => {
      const form = e.target.closest("[data-form]");
      if (!form) { return; }
      e.preventDefault();
      FORMS[form.dataset.form](new FormData(form), form, e.submitter);
    });
    const onFilter = (e) => {
      const el = e.target;
      if (el.dataset.filter) {
        const [grp, key] = el.dataset.filter.split(".");
        S.ui[grp] = { ...S.ui[grp], [key]: el.value };
        if (grp === "dash" && key === "popKey") { S.ui.dash.popValue = ""; }
        if (grp === "val" && key === "clientId") { S.ui.val.campaignId = ""; }
        if (grp === "care" && key === "clientId") { S.ui.care.campaignId = ""; }
        if (grp === "psy" && key === "campaignId") { S.ui.pf = {}; }
        if (grp === "psy" && key === "clientId") { S.ui.psy.campaignId = ""; S.ui.pf = {}; }
        render(); return;
      }
      if (el.matches("[data-imc]")) {
        const f = el.form, v = E.imc(Number(f.poids.value), Number(f.taille.value));
        $("#imc-live").innerHTML = imcBlock(v, E.imcCategorie(v)); return;
      }
      if (el.matches("[data-eff-live]")) { readClientForm(el.form); const box = $("#eff-gap"), c = S.ui.cf.id ? client(S.ui.cf.id) : null; if (box && c) { box.innerHTML = effectifGapBanner(S.ui.cf, c); } return; }
      if (el.matches("[data-count]")) { const n = $("#" + el.dataset.count); if (n) { n.textContent = el.value.length; } return; }
      if (el.matches("[data-theme-input]")) { S.ui.cf.theme = el.value; $("#theme-code").textContent = el.value; refreshThemePreview(); return; }
    };
    document.addEventListener("input", (e) => { if (e.target.matches("input[type=text][data-filter], [data-imc], [data-theme-input], [data-count], [data-eff-live]")) { onFilter(e); } });
    document.addEventListener("change", (e) => {
      const el = e.target;
      if (el.matches("select[data-filter], input[type=date][data-filter]")) { return onFilter(e); }
      if (el.matches("[data-live]")) { readClientForm(el.form); render(); return; }
      if (el.matches("[data-avis-live]")) { readAvisForm(el.form); render(); return; }
      if (el.matches("[data-report-version]")) { readAvisForm(el.form); S.ui.itw.version = el.value; render(); return; }
      if (el.matches("[data-account-role]")) { const f = el.form; Object.assign(S.ui.ad, { nom: f.nom.value, email: f.email.value, role: el.value, units: [] }); openModal(accountModal(S.ui.ad)); return; }
      if (el.matches("[data-ante-none]") && el.checked) { el.form.querySelectorAll("[data-ante]").forEach((x) => { x.checked = false; }); return; }
      if (el.matches("[data-ante]") && el.checked) { el.form.querySelector("[data-ante-none]").checked = false; return; }
      if (el.matches("[data-logo-input]")) { return readLogo(el); }
      if (el.matches("[data-import-units]")) { return readText(el, (t) => { readClientForm(el.form); const d = S.ui.cf, add = E.unitRowsFromText(t, d.id ? client(d.id).type : d.type); Object.assign(d, { unitRows: appendRows(d.unitRows, add), unitsMsg: { kind: "", html: `${plural(add.length, "ligne importée", "lignes importées")} dans le tableau : relisez-les puis cliquez « Enregistrer ».` } }); render(); }); }
      if (el.matches("[data-import-list]")) { return readText(el, (t) => { readCampaignForm(el.form); const d = S.ui.kd, add = E.inviteeRowsFromText(t); Object.assign(d, { inviteeRows: appendRows(d.inviteeRows, add), checked: false, importMsg: { kind: "", html: `${plural(add.length, "ligne importée", "lignes importées")} dans le tableau : relisez-les puis cliquez « Enregistrer la liste ».` } }); render(); }); }
    });
    document.addEventListener("change", (e) => { if (e.target.matches("[data-batch-version]")) { S.ui.batchVersion = e.target.value; const b = $(".modal [data-act=reports-batch-ok]"); if (b && $(".modal .batch-parts")) { ACT["reports-batch"](b); } } });
    document.addEventListener("toggle", (e) => { const id = e.target.dataset && e.target.dataset.sendHist; if (id) { S.ui.sendHist = { ...(S.ui.sendHist || {}), [id]: e.target.open }; } }, true);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && S.modal) { closeModal(); }
      /* Tableau CRUD (v1.8) : Entrée dans une cellule ne soumet pas tout le formulaire (création de campagne / client). */
      if (e.key === "Enter" && e.target.matches(".crud input")) { e.preventDefault(); }
    });
  }
  /** v1.7 : l'import s'ajoute à la suite de la saisie (la zone sert de prévisualisation et reste modifiable). */
  /** Brouillon qui porte le tableau `kind` (fiche client ou création de campagne), relu depuis le formulaire. */
  function crudDraft(kind) {
    if (kind === "units") { readClientForm($('[data-form="client"]')); return S.ui.cf; }
    readCampaignForm($('[data-form="campaign"]')); return S.ui.kd;
  }
  /** Ajoute des directions / régions contrôlées à un client existant ; leur effectif (s'il est saisi) est daté comme l'effectif global. */
  function addUnits(c, units, d) {
    const date = d.effectifDate || E.isoDate(S.now);
    units.forEach((u) => {
      const id = `${c.id}-${c.units.length + 1}`;
      c.units.push({ id, nom: u.nom, delayDays: c.type === "M" ? 7 : null, effectifs: u.effectif == null ? [] : [{ date, valeur: u.effectif }], ...(u.emailPro ? { emailPro: u.emailPro } : {}) });
      d.unitEffectifs = d.unitEffectifs || {}; d.unitEffectifs[id] = u.effectif == null ? "" : String(u.effectif);
      d.unitEmails = d.unitEmails || {}; d.unitEmails[id] = u.emailPro || "";
    });
  }
  function readText(input, cb) { const f = input.files[0]; if (!f) { return; } const rd = new FileReader(); rd.onload = () => cb(String(rd.result)); rd.readAsText(f); }
  function readLogo(input) {
    const f = input.files[0]; if (!f) { return; }
    if (!/^image\/(png|jpeg|svg\+xml)$/.test(f.type)) { toast("Format refusé : PNG, JPG ou SVG uniquement.", true); input.value = ""; return; }
    if (f.size > 2 * 1024 * 1024) { toast("Logo trop lourd : 2 Mo maximum.", true); input.value = ""; return; }
    const rd = new FileReader();
    rd.onload = () => { S.ui.cf.logo = rd.result; S.ui.cf.logoSize = f.size; $("#logo-preview").src = rd.result; refreshThemePreview(); };
    rd.readAsDataURL(f);
  }

  /* ================= Barre de maquette et notes ================= */
  function syncMockBar() {
    const sel = $("#role-select");
    const cur = S.mode === "app" ? S.accountId : S.mode === "participant" ? `participant:${camp(S.part.campaignId).clientId}` : S.mode;
    if (!sel.options.length) {
      const groups = [["Sans compte", [["login", "Page de connexion"], ...S.db.clients.filter((c) => c.active && S.db.campaigns.some((k) => k.clientId === c.id && E.campaignStatus(k, S.now) === "EN_COURS")).map((c) => [`participant:${c.id}`, `Participant — ${c.nom} (${c.type === "E" ? "Entreprise" : "Mutuelle / Assurance"})`])]]];
      const yodan = S.db.accounts.filter((a) => !a.clientId).map((a) => [a.id, `${E.ROLES[a.role]} — ${a.nom}${a.active ? "" : " · désactivé"}${a.mustChange ? " · invitation" : ""}`]);
      groups.push(["Yodan", yodan]);
      S.db.clients.forEach((c) => groups.push([`${c.nom}${c.active ? "" : " · désactivé"}`, S.db.accounts.filter((a) => a.clientId === c.id).map((a) => [a.id, `${E.ROLES[a.role]} — ${a.nom}${a.units.length ? " (" + a.units.map((u) => unitName(c.id, u)).join(", ") + ")" : ""}${a.mustChange ? " · 1re connexion" : ""}`])]));
      sel.innerHTML = groups.map(([g, list]) => `<optgroup label="${esc(g)}">${list.map(([v, l]) => opt(v, l, cur)).join("")}</optgroup>`).join("");
    }
    sel.value = cur;
    $("#now-label").textContent = E.fmtDateTime(S.now);
  }
  function rebuildRoleSelect() { $("#role-select").innerHTML = ""; }
  function noteKey() {
    if (S.mode === "login") { return "login"; }
    if (S.mode === "participant") { return "participant"; }
    if (S.mode === "share") { return "share"; }
    return S.screen === "campaign" && S.params.tab !== "parts" ? "dashboard" : S.screen;
  }
  function renderNotes() {
    const k = noteKey(), n = NOTES[k] || NOTES[S.screen];
    const extra = S.screen === "campaign" && k === "dashboard" ? NOTES.campaign : null;
    const block = (x) => `<h2>${esc(x.titre)}</h2><span class="tag">Choix</span><ul class="choix">${x.choix.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>${x.questions.length ? `<span class="tag">Questions à valider</span><ol class="questions">${x.questions.map((q) => `<li>${esc(q)}</li>`).join("")}</ol>` : ""}`;
    $("#notes-body").innerHTML = `${demoAids()}${extra ? block(extra) : ""}${n ? block(n) : ""}<span class="tag">Points transverses</span><ul>${NOTES.transverse.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      <span class="tag">Maquette</span><ul><li>Sélecteur « Rôle / compte » : voir l'application avec chaque profil. Les comptes sont fictifs.</li><li>« +1 jour » fait avancer la date simulée : statuts, délais et attentes sont recalculés.</li><li>E-mails envoyés : boîte mail simulée en bas à droite (aucun envoi réel).</li></ul>`;
  }
  /** Aides de démonstration : uniquement dans le panneau Notes UX, jamais dans l'écran maquetté. */
  function demoAids() {
    const items = [];
    const link = (act, label, data = {}) => `<button type="button" class="link" data-act="${act}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")}>${esc(label)}</button>`;
    const otpHint = "Le code OTP s'affiche dans la boîte mail simulée, en bas à droite.";
    if (S.mode === "login") {
      if (S.login.step === "cred") {
        items.push(`Cliquez un compte fictif pour remplir l'e-mail (mot de passe : n'importe lequel) :<ul>${S.db.accounts.map((a) => `<li>${link("fill-login", a.email, { email: a.email })} — ${esc(E.ROLES[a.role])}${a.clientId ? ` (${esc(client(a.clientId).nom)})` : ""}${a.mustChange ? " · <strong>1re connexion</strong>" : ""}${a.clientId && !client(a.clientId).active ? " · <strong>client désactivé</strong>" : ""}</li>`).join("")}</ul>`);
      }
      if (S.login.step === "otp") { items.push(otpHint); }
    }
    if (S.mode === "participant") {
      const P = S.part;
      items.push(`En réalité, le participant arrive directement par le lien unique ou le QR code. Ouvrir un autre lien :<ul>${S.db.campaigns.map((k) => { const c = client(k.clientId); return `<li>${link("part-open", k.nom, { id: k.id })} — ${esc(c.nom)} · ${E.CAMPAIGN_STATUS[E.campaignStatus(k, S.now)]}${c.active ? "" : " · client désactivé"} · ${c.emailPro ? "@" + esc(E.domainOf(c.emailPro)) + " uniquement" : "ouvert à tous"}</li>`; }).join("")}</ul>`);
      if (P.step === "email") {
        const inv = S.db.invitees.filter((i) => i.campaignId === P.campaignId && !S.db.responses.some((r) => r.inviteeId === i.id)).slice(0, 3);
        items.push(`Invités de la liste (identité préremplie ensuite) : ${inv.map((i) => link("part-fill-email", i.email, { email: i.email })).join(", ") || "—"}. Une adresse hors liste du bon domaine est aussi acceptée.`);
      }
      const pc = client(camp(P.campaignId).clientId), withMail = pc.units.filter((u) => u.emailPro);
      if (P.step === "email" && withMail.length) { items.push(`E-mail pro par région/entreprise : essayez ${withMail.map((u) => `${link("part-fill-email", `camille.exemple@${E.domainOf(u.emailPro)}`, { email: `camille.exemple@${E.domainOf(u.emailPro)}` })} (${esc(u.nom)})`).join(", ")}, ou une autre adresse : seules les régions/entreprises qui l'acceptent seront proposées au questionnaire.`); }
      if (P.step === "otp") { items.push(otpHint); }
      if (P.step === "profile") { items.push(`Questionnaire : ${link("part-random-profile", "remplir au hasard")}.`); }
      if (P.step === "test") { items.push(`Remplir tout le test pour un résultat ${link("part-preset", "vert", { zone: "VERT" })}, ${link("part-preset", "orange", { zone: "ORANGE" })} ou ${link("part-preset", "rouge", { zone: "ROUGE" })}.`); }
    }
    if (S.mode === "share") {
      items.push("Vue du salarié qui a cliqué le lien de l'e-mail. Le code est dans la boîte mail simulée. Pour voir l'expiration : revenez au psychologue, faites « +1 jour » (24 h), puis rouvrez le même lien ; ou renvoyez le rapport : l'ancien lien est « remplacé ».");
    }
    if (S.mode === "app") {
      if (S.screen === "campaignForm") { items.push(`Liste des personnes : ${link("list-sample", "insérer un exemple", { client: S.params.clientId })} (6 lignes fictives ajoutées au tableau). La ${E.UNIT_WORD[client(S.params.clientId).type].one} n'est plus dans la liste : la personne la choisit au questionnaire, parmi celles cochées dans « Cible ».`); }
      if (S.screen === "validation" || S.screen === "detail") { items.push("« +1 jour » (barre du haut) fait courir les délais Mutuelle, qui démarrent à la validation de l'avis : décision appliquée à l'échéance, puis « délai dépassé de X jours » sans décision."); }
      if (S.screen === "validation" && me().role === "ADMIN_YODAN") { items.push("v1.11 — Filtre « N° d'assuré » (Mutuelle Beta, Assurance Omega) : saisissez une partie du numéro, sans tenir compte des majuscules ni des tirets/espaces (ex. « mb 1 » ou « ao2026 »). Il disparaît si vous choisissez un client Entreprise."); }
      if (S.screen === "validation") { items.push("Pour voir le verrou de séquence : filtre « État : Entretien en attente » (boutons grisés), puis validez l'avis du dossier en vous connectant comme psychologue (sélecteur Rôle / compte)."); }
      if (S.screen === "detail" && me().role !== "ADMIN_YODAN") { items.push("Médecin-conseil et superviseur secondaire voient l'identifiant (P-XXXXX), le rapport du test et l'avis du psychologue ; jamais le nom, les coordonnées ni le rapport d'entretien."); }
      if (S.screen === "interviews" || S.screen === "campaign") { items.push("v1.11 — Campagne d'un client Mutuelle / Assurance : colonne et filtre « N° d'assuré » (recherche partielle, sans tenir compte des majuscules, espaces ni tirets). Les personnes sans réponse n'en ont pas : le numéro est saisi au questionnaire."); }
      if (S.screen === "interviews") { items.push("Filtre « Direction » ou « Région/entreprise » : il apparaît quand la campagne couvre plusieurs directions ; les compteurs suivent le filtre. Filtrez sur « Entretien à faire » puis ouvrez un dossier : remplissez l'avis (III + avis orienté décision) et « Envoyer le rapport ». Revenez ensuite côté médecin-conseil ou Admin Yodan."); }
      if (S.screen === "interview") { items.push("« Générer le rapport » montre l'aperçu, même en brouillon. Comparez les versions « Complète » et « Salarié » (le point 4 disparaît). Après « Envoyer le rapport » : « Extraire » ouvre l'impression (enregistrer en PDF) et « Envoyer au participant » dépose un e-mail neutre dans la boîte simulée, avec un bouton pour ouvrir le lien côté salarié. Essayez d'envoyer sans synthèse ni orientation : refus avec la liste des points à corriger."); }
      if (S.screen === "campaigns" && me().role === "SUP_PRINCIPAL") { items.push("Option activée pour Alpha Industries (fiche client › Options). Le superviseur principal de Mutuelle Beta ne voit pas ce menu : l'option est désactivée pour ce client. La campagne « Production & Logistique » a été créée par le superviseur principal d'Alpha et cible 2 directions."); }
      if (S.screen === "clientForm") { items.push("Effectif par direction : modifiez une valeur, l'avertissement d'écart se met à jour en direct. Gamma Services a volontairement un écart (20 + 35 ≠ 60). L'enregistrement n'est jamais bloqué."); }
      if (S.screen === "campaigns" && ["ASSISTANTE_SOCIALE", "VALIDATEUR"].includes(me().role)) { items.push("La campagne « Adhérents région Ouest » a été créée par l'assistante sociale : ses psychologues sont « à attribuer » par l'Admin Yodan (bouton « Psychologues » dans Clients › Mutuelle Beta › Campagnes)."); }
      if (S.screen === "dashboard" || S.screen === "campaign") { items.push("Seuil d'anonymat : comparez l'Admin Yodan et le superviseur principal d'Alpha, ou filtrez sur la direction « Finances »."); items.push("« Ce que disent les réponses » : changez de partie (A à E) ; filtrez une direction ou la campagne ciblée « Production & Logistique » : l'effectif affiché devient celui de la direction ou la somme des directions ciblées."); }
    }
    return items.length ? `<h2>Aides de démonstration</h2><div class="mock-help small"><ul style="margin:0;padding-left:1rem">${items.map((x) => `<li>${x}</li>`).join("")}</ul></div>` : "";
  }
  function renderTestsBox() {
    const box = $("#tests-box");
    if (new URLSearchParams(location.search).has("tests") && window.runTests) {
      const T = window.runTests();
      box.innerHTML = `<div class="tests-box ${T.ko ? "ko" : "ok"}"><strong>Tests : ${T.ok} OK / ${T.ko} KO</strong>${T.ko ? `<ul>${T.failed.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>`;
    } else {
      box.innerHTML = '<div class="tests-box"><a href="?tests=1">Lancer les tests de cohérence</a></div>';
    }
  }
  function afterRender() { /* réservé */ }

  function boot() {
    S.db = E.generate();
    bind();
    $("#role-select").addEventListener("change", (e) => {
      const v = e.target.value;
      S.modal = null;
      if (v === "login") { S.mode = "login"; S.accountId = null; S.login = { step: "cred" }; return render(); }
      if (v.startsWith("participant")) {
        /* Une page participant par client (campagne en cours, générale de préférence). */
        const cid = v.split(":")[1];
        const list = S.db.campaigns.filter((k) => E.campaignStatus(k, S.now) === "EN_COURS" && client(k.clientId).active && (!cid || k.clientId === cid));
        const k = list.find((x) => !(x.unitIds || []).length) || list[0];
        if (!k) { toast("Aucune campagne en cours pour ce client.", true); return render(); }
        S.mode = "participant"; S.accountId = null; openCampaign(k.id); return render();
      }
      const a = E.byId(S.db.accounts, v);
      if (a.mustChange || !a.active || (a.clientId && !client(a.clientId).active)) {
        S.mode = "login"; S.accountId = null; S.login = { step: "cred", email: a.email, info: null };
        return render();
      }
      loginAs(a.id);
    });
    $("#time-plus").onclick = () => { S.now += E.D; render(); toast(`Date simulée : ${E.fmtDate(S.now)}.`); };
    $("#time-reset").onclick = () => { S.db = E.generate(); S.now = E.NOW0; rebuildRoleSelect(); const a = me(); if (S.mode === "app" && a) { go(HOME[a.role]); } else { render(); } };
    document.querySelectorAll("[data-device]").forEach((b) => b.addEventListener("click", () => {
      S.device = b.dataset.device;
      document.querySelectorAll("[data-device]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
      $("#stage").classList.toggle("is-mobile", S.device === "mobile");
      render();
    }));
    $("#notes-toggle").addEventListener("click", (e) => { S.notes = !S.notes; e.target.setAttribute("aria-pressed", String(S.notes)); $("#layout").classList.toggle("with-notes", S.notes); });
    window.addEventListener("resize", () => $("#app").classList.toggle("compact", S.device === "mobile" || window.innerWidth < 700));
    S.mode = "login"; S.login = { step: "cred" }; render();
    renderTestsBox();
  }

  window.APP = { boot, S, render, go, loginAs, ACT, FORMS, PRESETS, dashboardBlock, dashExportContext, exportPixelRatio, exportDashboardPdf, pdfLayout, PDF_PAGE };
})();
