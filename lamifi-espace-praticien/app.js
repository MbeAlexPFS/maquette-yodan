/*
 * LAMIFI V2 — Espace praticien (maquette) : cœur de l'interface.
 * Web d'abord (vue PC par défaut) ; une vue mobile praticien volontairement réduite (agenda, demandes, notifications).
 * Écrans publics (connexion, inscription en 3 étapes), coquille, tiroir « Maquette » (hors interface praticien).
 * Même charte et mêmes composants que la maquette patient (lamifi-espace-patient). Données 100 % fictives.
 */
(function (L) {
  "use strict";
  const STORE = "lamifi-espace-praticien:v4";
  const ui = { route: "accueil", params: {}, device: "pc", simOpen: false, simTab: "sim", mailTab: "email", modal: null, toasts: [], pub: { route: "login" }, lastActivity: Date.now(), locked: false };
  let S = null;
  const A = (window.APP = { L, ui, act: {}, forms: {}, change: {}, pages: {}, titles: {} });
  Object.defineProperty(A, "S", { get: () => S, set: (v) => { S = v; } });

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  A.esc = esc;
  A.acc = () => L.acc(S);
  A.chip = (couleur, txt) => `<span class="chip ${couleur}">${esc(txt)}</span>`;
  A.statusChip = (s) => A.chip(L.STATUT_COL[s] || "grey", s);
  A._ctx = [];
  A.sim = (action, label, data) => {
    const html = `<button type="button" class="sim" data-a="${action}" ${Object.entries(data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")}>${esc(label)}</button>`;
    if (!A._ctx.includes(html)) A._ctx.push(html);
    return "";
  };
  const ICONS = {
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    micoff: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M4 4l16 16"/>',
    cam: '<rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="m16 10 5-3v10l-5-3"/>',
    camoff: '<rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="m16 10 5-3v10l-5-3M3 3l18 18"/>',
    hangup: '<path d="M3 14.5c5-4.7 13-4.7 18 0l-2.2 2.6-3.6-1.5v-2.4a10 10 0 0 0-6.4 0v2.4l-3.6 1.5z"/>',
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/>',
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="3"/><path d="M9 4.5V3h6v1.5M9 11h6M9 15h4"/>',
    phone: '<path d="M5 3h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 5.1 5.1l1.4-2.3L19 13.5V17a2 2 0 0 1-2.2 2A16 16 0 0 1 3 5.2 2 2 0 0 1 5 3z"/>',
    folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6.5 15h4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.4M12 17h.01"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20.5c1.2-3.5 4.3-5.5 8-5.5s6.8 2 8 5.5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.9-3.2 3.4-5 6.5-5s5.6 1.8 6.5 5"/><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4M17.5 15.3c2 .6 3.4 2.2 4 4.7"/>',
    bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    inbox: '<path d="M3 13h5l1.5 2.5h5L16 13h5"/><path d="M5.5 5h13L21 13v5.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5V13z"/>',
    filter: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    back: '<path d="m15 6-6 6 6 6"/>',
    video: '<rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="m15.5 10.5 6-3.5v10l-6-3.5"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    heart: '<path d="M12 20s-8-4.6-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.4 12 20 12 20z"/>',
    chat: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v10a1.5 1.5 0 0 1-1.5 1.5H9l-5 4z"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
    sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v3.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V16"/>',
    pill: '<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="m9.5 9.5 5 5"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  };
  A.svg = (name, cls) => `<svg class="ic ${cls || ""}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ICONS.sparkle}</svg>`;
  A.ICON = { accueil: "home", agenda: "calendar", demandes: "inbox", rdv: "clock", patients: "users", avis: "star", support: "help", compte: "user", notifications: "bell", plus: "grid" };
  A.icon = (k) => A.svg(A.ICON[k] || "sparkle");
  A.save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* stockage indisponible : la maquette fonctionne sans */ } };
  A.commit = () => { A.save(); A.render(); };
  A.toast = (msg, kind) => {
    const t = { id: Math.random(), msg, kind: kind || "ok" };
    ui.toasts.push(t); renderToasts();
    setTimeout(() => { ui.toasts = ui.toasts.filter((x) => x !== t); renderToasts(); }, kind === "err" ? 6000 : 4000);
  };
  // Réponse « serveur » refusée : message clair + code (403 / 409 / 422) visible dans le toast pour la démonstration.
  A.fail = (r) => A.toast(r.err + (r.code && r.code !== 422 ? ` (HTTP ${r.code})` : ""), "err");
  // Navigation : quand on part d'un écran en le désignant comme « retour », on mémorise ses paramètres (patient, onglet…)
  // pour que la flèche Retour y revienne à l'identique (bug du 12/12 : retour du compte rendu → dossier sans patient → 403).
  A.nav = (u, route, params) => { params = params || {}; if (params.back && params.back === u.route) u.prev = { route: u.route, params: u.params }; u.route = route; u.params = params; };
  A.backOf = (u) => { const b = u.params.back; return { route: b, params: u.prev && u.prev.route === b ? Object.assign({}, u.prev.params) : {} }; };
  A.act.back = () => { const r = A.backOf(ui); A.go(r.route, r.params); };
  // Avatar du praticien : sa photo si elle existe, sinon ses initiales.
  A.prAvInner = (a) => (a.photo ? `<img src="${esc(a.photo.src)}" alt="">` : esc(a.prenom[0] + a.nom.replace(/[^A-Z]/g, "")[0]));
  A.go = (route, params) => { A.nav(ui, route, params); ui.modal = null; A.render(); const st = document.querySelector(".content"); if (st) st.scrollTop = 0; window.scrollTo(0, 0); };
  A.modal = (render, opts) => { ui.modal = Object.assign({ render }, opts || {}); A.render(); setTimeout(() => { const f = document.querySelector("#modal-root [autofocus], #modal-root .modal input, #modal-root .modal textarea, #modal-root .modal button"); if (f) f.focus(); }, 30); };
  A.closeModal = () => { const m = ui.modal; ui.modal = null; if (m && m.onClose) m.onClose(); A.render(); };
  A.printHtml = (html) => {
    const area = document.getElementById("print-area");
    area.innerHTML = html; document.body.classList.add("printing");
    setTimeout(() => { window.print(); document.body.classList.remove("printing"); area.innerHTML = ""; }, 50);
  };
  A.fieldErr = (e, k) => (e && e[k] ? `<span class="err" role="alert">${esc(e[k])}</span>` : "");
  A.unreadNotifs = () => { const a = A.acc(); return a ? a.notifs.filter((n) => !n.read).length : 0; };
  A.now = () => S.now;
  A.mobile = () => ui.device === "mobile";

  /* ======================= Rendu (sans rechargement, scroll et saisie conservés) ======================= */
  const KEEP = [".content", ".chips-scroll", ".day-strip", ".tabs", ".h-scroll", ".modal", ".sim-body", ".week-scroll"];
  const snapScroll = () => KEEP.map((sel) => [...document.querySelectorAll(sel)].map((el) => [el.scrollTop, el.scrollLeft]));
  const restoreScroll = (snap) => KEEP.forEach((sel, i) => [...document.querySelectorAll(sel)].forEach((el, j) => { const v = snap[i][j]; if (v) { el.scrollTop = v[0]; el.scrollLeft = v[1]; } }));
  A.render = () => {
    const app = document.getElementById("app");
    const snap = snapScroll(), winY = window.scrollY, act = document.activeElement;
    const focusKey = act && act.matches && act.matches("input, textarea, select") ? (act.id ? "#" + act.id : act.name ? `[name="${act.name}"]` : null) : null;
    const caret = focusKey && typeof act.selectionStart === "number" ? act.selectionStart : null;
    document.getElementById("stage").classList.toggle("device-mobile", A.mobile());
    document.body.classList.toggle("is-mobile", A.mobile());
    const a = A.acc();
    A._ctx = [];
    if (ui.locked && a) app.innerHTML = lockScreen(a);
    else if (a) app.innerHTML = shell(a);
    else app.innerHTML = publicShell();
    const firstShow = ui.modal && !ui.modal.shown;
    document.getElementById("modal-root").innerHTML = ui.modal ? `<div class="modal-back ${firstShow ? "anim" : ""}" data-a="modal-back"><div class="modal ${ui.modal.cls || ""} ${firstShow ? "anim" : ""}" role="dialog" aria-modal="true">${ui.modal.render()}</div></div>` : "";
    if (ui.modal) ui.modal.shown = true;
    document.body.classList.toggle("has-modal", !!ui.modal);
    renderSim(); renderToasts();
    restoreScroll(snap);
    if (Math.abs(window.scrollY - winY) > 1) window.scrollTo(0, winY);
    if (focusKey) { const f = document.querySelector("#app " + focusKey + ", #modal-root " + focusKey); if (f && document.activeElement !== f) { f.focus({ preventScroll: true }); if (caret !== null && typeof f.setSelectionRange === "function") try { f.setSelectionRange(caret, caret); } catch (e) { /* type sans curseur */ } } }
  };

  const NAV = [["accueil", "Tableau de bord"], ["agenda", "Agenda"], ["demandes", "Demandes"], ["rdv", "Rendez-vous"], ["patients", "Mes patients"], ["avis", "Mes avis"], ["support", "Support"], ["compte", "Mon compte"]];
  const NEED_WORK = ["agenda", "demandes", "rdv", "patients", "visio", "patient", "cr"];
  // Mobile praticien : agenda, demandes (confirmer / refuser), notifications. Vidéo et rédaction clinique : sur le web.
  const MOBILE_OK = ["accueil", "agenda", "demandes", "rdv", "notifications", "plus", "compte", "support"];
  const TABBAR = [["accueil", "Aujourd'hui"], ["agenda", "Agenda"], ["demandes", "Demandes"], ["notifications", "Alertes"], ["plus", "Plus"]];
  const navGroup = (r) => ({ visio: "rdv", patient: "patients", cr: "patients" }[r] || r);
  A.NEED_WORK = NEED_WORK;

  function shell(a) {
    let page;
    if (NEED_WORK.includes(ui.route) && !L.canWork(a)) page = A.blocked(a);
    else if (A.mobile() && !MOBILE_OK.includes(ui.route)) page = A.webOnly();
    else page = (A.pages[ui.route] || A.pages.accueil)(a);
    const grp = navGroup(ui.route), unread = A.unreadNotifs(), title = A.titles[ui.route] || "";
    const nDem = L.demandes(S, a.prId).length;
    return `
    <div class="shell route-${esc(ui.route)}">
      <aside class="side" aria-label="Navigation principale">
        <div class="brand"><img class="brand-mark" src="logo-yodan-icone.png?v=1" alt=""><span><strong>LAMIFI</strong><small>Espace praticien</small></span></div>
        <nav>${NAV.map(([k, l]) => { const lock = NEED_WORK.includes(k) && !L.canWork(a); return `<a href="#" class="nav ${grp === k ? "on" : ""} ${lock ? "locked" : ""}" data-a="go" data-r="${k}" ${grp === k ? 'aria-current="page"' : ""}><span class="ni" aria-hidden="true">${A.icon(k)}</span>${l}${lock ? `<span class="nav-end">${A.svg("lock")}</span>` : k === "demandes" && nDem ? `<span class="badge-n nav-end">${nDem}</span>` : ""}</a>`; }).join("")}</nav>
        <div class="side-foot">${!S.online ? '<span class="chip orange">Hors ligne</span>' : ""}<small>Dossiers chiffrés · accès tracés · hébergés en Côte d'Ivoire</small></div>
      </aside>
      <div class="main">
        <header class="topbar">
          <div class="tb-left">${ui.params.back ? `<button type="button" class="icon-btn" data-a="back" aria-label="Retour">${A.svg("back")}</button>` : `<span class="tb-brand"><img class="brand-mark sm" src="logo-yodan-icone.png?v=1" alt="">LAMIFI <small class="tb-pro">Pro</small></span>`}<span class="tb-title">${esc(title)}</span></div>
          <div class="tb-right">
            ${!S.online ? '<span class="chip orange">Hors ligne</span>' : ""}
            <button type="button" class="icon-btn bell" data-a="go" data-r="notifications" aria-label="Notifications (${unread} non lues)">${A.svg("bell")}${unread ? `<span class="badge-count">${unread}</span>` : ""}</button>
            <button type="button" class="avatar" data-a="go" data-r="compte" aria-label="Mon compte">${A.prAvInner(a)}</button>
          </div>
        </header>
        <div class="content" id="content">${a.statut !== "actif" ? A.statusBanner(a) : ""}${page}</div>
        <nav class="tabbar" aria-label="Navigation mobile">${TABBAR.map(([k, l]) => `<a href="#" class="${grp === k || (k === "plus" && ["compte", "support", "avis", "patients"].includes(grp)) ? "on" : ""}" data-a="go" data-r="${k}"><span class="tab-ic" aria-hidden="true">${A.icon(k)}${k === "demandes" && nDem ? `<span class="badge-count">${nDem}</span>` : ""}</span>${l}</a>`).join("")}</nav>
      </div>
    </div>`;
  }
  A.statusBanner = (a) => {
    const m = { en_attente: ["orange", "clock", "Dossier en attente de validation par YODAN", "Agenda, rendez-vous et dossiers patients s'ouvriront après validation."],
      refuse: ["red", "x", "Dossier refusé", "Motif : " + (a.motifRefus || "—")],
      a_verifier: ["orange", "shield", "Modification en cours de vérification", "Vous êtes retiré(e) de l'annuaire le temps de la vérification. Vos rendez-vous continuent."] }[a.statut];
    return `<div class="status-banner ${m[0]}" role="status"><span class="dot-ic ${m[0]}">${A.svg(m[1])}</span><div class="grow"><strong>${m[2]}</strong><small>${esc(m[3])}</small></div>${a.statut === "refuse" ? `<button class="btn small white" data-a="tk-new" data-cat="Compte et agrément">Contacter le support</button>` : ""}</div>`;
  };
  A.blocked = (a) => `<div class="empty-state big">${A.svg("lock")}<strong>Disponible après validation de votre dossier</strong><small class="muted">${a.statut === "refuse" ? "Votre dossier a été refusé : consultez le motif ci-dessus." : "YODAN vérifie votre licence et vos pièces. Vous serez prévenu(e) par e-mail."}</small><button class="btn soft" data-a="go" data-r="accueil">Suivre mon dossier</button></div>${A.sim("bo-valider", "Back-office : valider le dossier")}`;
  A.webOnly = () => `<div class="empty-state big">${A.svg("grid")}<strong>À faire sur le web</strong><small class="muted">L'application mobile praticien sert à consulter l'agenda et à confirmer ou refuser les demandes. Téléconsultation, dossiers et comptes rendus se font depuis un ordinateur.</small><button class="btn soft" data-a="sim-device" data-device="pc">Passer en vue PC (maquette)</button></div>`;
  A.pages.plus = (a) => `
    <div class="page-head"><h1>Plus</h1></div>
    <a href="#" class="pc-link" data-a="go" data-r="compte" data-back="plus">${A.profileCard(a)}</a>
    <div class="list-card mt">${A.setRow("rdv", "", "clock", "blue", "Rendez-vous", "Liste et historique")}
      ${A.setRow("avis", "", "star", "orange", "Mes avis", "")}
      ${A.setRow("support", "", "help", "teal", "Support", "Réponse sous 24 h ouvrées")}</div>
    <p class="small muted mt">${A.svg("grid")} Patients, comptes rendus et téléconsultation : sur le web.</p>`;
  A.titles.plus = "Plus";

  function lockScreen(a) {
    return `<div class="public"><div class="auth-card narrow">
      <div class="brand big"><img class="brand-mark" src="logo-yodan-icone.png?v=1" alt=""><span><strong>LAMIFI</strong><small>Session verrouillée</small></span></div>
      <p>Pour protéger les dossiers de vos patients, la session a été verrouillée après ${L.CONFIG.inactiviteMin} minutes d'inactivité.</p>
      <form data-f="unlock" class="stack"><label class="field"><span>Mot de passe</span><input type="password" name="pwd" autocomplete="current-password" required autofocus></label>
      <button class="btn primary block">Déverrouiller</button></form>
      ${A.mobile() && a.biometric ? `<button type="button" class="btn ghost block" data-a="bio-unlock">◉ Déverrouiller avec l'empreinte / le visage</button>` : ""}
      <button type="button" class="link" data-a="logout">Se déconnecter</button></div></div>`;
  }
  A.act["bio-unlock"] = () => { ui.locked = false; ui.lastActivity = Date.now(); A.toast("Déverrouillé par biométrie (simulé)."); A.render(); };
  A.forms.unlock = (d) => { const a = A.acc(); if (a.pwd === L.pwdHash(d.pwd)) { ui.locked = false; ui.lastActivity = Date.now(); A.render(); } else A.toast("Mot de passe incorrect.", "err"); };

  /* ======================= Écrans publics : connexion, inscription ======================= */
  function publicShell() {
    const r = ui.pub.route;
    return `<div class="public"><div class="public-inner ${r === "signup" ? "signup" : ""}">${r === "signup" ? A.signup() : r === "deleted" ? deleted() : login()}</div></div>`;
  }
  A.act.pub = (d) => { ui.pub = { route: d.r, step: d.step ? Number(d.step) : 1, data: ui.pub.data || {}, pieces: ui.pub.pieces || {} }; ui.modal = null; A.render(); };
  function login() {
    const p = ui.pub, bio = A.mobile() ? L.bioAccount(S) : null;
    A.sim("fill-demo", "Remplir : Dr Marc Yao (psychologue)", { who: "yao" }); A.sim("fill-demo", "Remplir : Dr N'Guessan (psychiatre)", { who: "nguessan" }); A.sim("fill-demo", "Remplir : Mme Kouassi (dossier en attente)", { who: "kouassi" });
    return `<div class="auth-card">
      <div class="auth-logo"><img class="brand-mark" src="logo-yodan-icone.png?v=1" alt=""><strong>LAMIFI</strong><span class="chip blue">Praticien</span></div>
      <div><h1>Espace praticien</h1><p class="muted">Agenda, rendez-vous et dossiers de vos patients.</p></div>
      ${p.info ? `<div class="notice ok">${esc(p.info)}</div>` : ""}${p.error ? `<div class="notice danger" role="alert">${esc(p.error)}</div>` : ""}
      <form data-f="login" class="stack" novalidate>
        <label class="field"><span>E-mail professionnel</span><input type="email" name="email" autocomplete="username" value="${esc(p.email || "")}" required></label>
        <label class="field"><span>Mot de passe</span><input type="password" id="login-pwd" name="pwd" autocomplete="current-password" required></label>
        <button class="btn primary block">Se connecter</button>
      </form>
      ${bio ? `<button type="button" class="btn ghost block" data-a="bio-login">Se connecter avec l'empreinte / le visage</button><p class="center small muted">Activé pour ${esc(L.prName(bio))} sur ce téléphone.</p>` : ""}
      <p class="center small">Vous êtes psychologue, psychiatre ou thérapeute ? <button type="button" class="link" data-a="pub" data-r="signup" data-step="1">Rejoindre LAMIFI</button></p>
    </div>`;
  }
  A.act["fill-demo"] = (d) => { ui.pub.email = L.DEMO[d.who]; A.render(); const f = document.querySelector('[name="pwd"]'); if (f) { f.value = L.DEMO.pwd; f.focus(); } };
  A.forms.login = (d) => {
    const r = L.login(S, d.email, d.pwd);
    ui.pub.email = d.email;
    if (!r.ok) { ui.pub.error = r.err; return A.render(); }
    // 2FA pour les rôles étendus (superviseur) : simulé par un écran de code.
    if (r.acc.twoFA) { S.session = null; ui.pub.twoFA = r.acc.email; ui.pub.error = null; L.send(S, { channel: "sms", to: r.acc.tel, subject: "", body: "LAMIFI : votre code de connexion est 482 913 (fictif). Ne le communiquez jamais.", at: S.now, who: "praticien" }); return A.modal(twoFAModal, { sticky: true, cls: "sheet" }); }
    loggedIn();
  };
  const twoFAModal = () => `<div class="sheet-head"><h2>Vérification en deux étapes</h2></div><p class="small muted">Rôle superviseur : un code a été envoyé par SMS (Maquette › Messages).</p>
    <form data-f="twofa" class="stack"><label class="field"><span>Code à 6 chiffres</span><input name="code" class="otp" inputmode="numeric" maxlength="7" autocomplete="one-time-code" required autofocus></label><button class="btn primary block">Valider</button></form>${A.sim("fill-2fa", "Remplir le code (482 913)")}`;
  A.act["fill-2fa"] = () => { const f = document.querySelector('[name="code"]'); if (f) f.value = "482913"; };
  A.forms.twofa = (d) => { if ((d.code || "").replace(/\D/g, "") !== "482913") return A.toast("Code incorrect.", "err"); S.session = { email: ui.pub.twoFA, since: S.now }; ui.modal = null; loggedIn(); };
  // Appareil enregistré + biométrie = deux facteurs : pas de code SMS, même pour un superviseur (à valider).
  A.act["bio-login"] = () => { const r = L.loginBio(S, L.bioAccount(S)); if (!r.ok) { ui.pub.error = r.err; return A.render(); } A.toast("Connexion biométrique réussie (simulée)."); loggedIn(); };
  function loggedIn() { ui.pub = { route: "login" }; ui.locked = false; ui.lastActivity = Date.now(); ui.route = "accueil"; ui.params = {}; A.commit(); }
  A.act.logout = () => { S.session = null; ui.locked = false; ui.pub = { route: "login", info: "Vous êtes déconnecté(e)." }; A.commit(); };
  function deleted() { return `<div class="auth-card"><h2>Demande enregistrée</h2><div class="notice ok">Votre demande de suppression est transmise à YODAN. Vos données d'identité seront anonymisées ; les comptes rendus rédigés restent dans les dossiers des patients (obligation de conservation).</div><button class="btn primary block" data-a="pub" data-r="login">Retour</button></div>`; }

  A.act.close = () => A.closeModal();
  A.act["modal-back"] = (d, el, ev) => { if (ev.target === el && !(ui.modal && ui.modal.sticky)) A.closeModal(); };

  /* ======================= Tiroir « Maquette » (hors interface praticien) ======================= */
  const MAIL_TABS = [["email", "E-mails"], ["sms", "SMS"], ["whatsapp", "WhatsApp"], ["push", "Push"]];
  const nowLabel = () => L.fmtJour(S.now) + " · " + L.fmtT(S.now);
  const QUESTIONS = [
    "Biométrie : la connexion par empreinte / visage (appareil enregistré + biométrie) dispense-t-elle du code SMS pour un superviseur ? Choix de la maquette : oui (deux facteurs).",
    "Changement de mot de passe : les autres appareils sont déconnectés et la biométrie reste active sur cet appareil. À confirmer.",
    "Fournisseur SMS / WhatsApp local à retenir (contrat de sous-traitance, lieu d'hébergement des messages).",
  ];
  const DECISIONS = [
    "M3 — Le praticien valide chaque demande, même payée en ligne : rien n'est imposé.",
    "M8 — Alertes par les mêmes canaux configurables que le patient (push, e-mail, SMS, WhatsApp).",
    "M1, M2, M5, commission 80 % : choix par défaut de la maquette validés.",
  ];
  function simPanel() {
    const cur = S.session ? S.session.email : "";
    const opts = [["", "Visiteur (non connecté)"]].concat(Object.values(S.accounts).filter((a) => !a.deleted).map((a) => [a.email, `${L.prName(a)} — ${L.STATUT_COMPTE[a.statut].toLowerCase()}`]));
    const t = window.LAMIFI_TESTS && window.LAMIFI_TESTS.last, a = A.acc();
    return `
      <section><h4>Compte affiché</h4><select data-c="sim-account" aria-label="Compte affiché">${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
        <small class="muted">Mot de passe des comptes démo : <code>${esc(L.DEMO.pwd)}</code></small></section>
      <section><h4>Date simulée</h4><strong id="sim-now">${nowLabel()}</strong>
        <div class="row wrap"><button type="button" class="sim" data-a="sim-time" data-step="m">+15 min</button><button type="button" class="sim" data-a="sim-time" data-step="h">+1 h</button><button type="button" class="sim" data-a="sim-time" data-step="d">+1 jour</button><button type="button" class="sim" data-a="sim-reset">Réinitialiser</button></div>
        <form data-f="sim-goto" class="sim-goto"><label class="sr-only" for="sim-dt">Aller à une date et une heure</label><input id="sim-dt" type="datetime-local" name="t" value="${ui.simDt || new Date(S.now).toISOString().slice(0, 16)}" min="${new Date(L.START).toISOString().slice(0, 16)}" max="${new Date(L.START + L.SAUT_MAX_JOURS * L.D).toISOString().slice(0, 16)}" step="60" data-c="sim-dt" required><button class="sim">Aller</button></form>
        <small class="muted">Heure d'Abidjan (GMT). Revenir en arrière régénère les données de démo.</small></section>
      <section><h4>Appareil et réseau</h4><div class="row wrap">
        <div class="seg-toggle small" role="group" aria-label="Affichage">${[["pc", "Web (PC)"], ["mobile", "Mobile"]].map(([k, l]) => `<button type="button" class="${ui.device === k ? "on" : ""}" aria-pressed="${ui.device === k}" data-a="sim-device" data-device="${k}">${l}</button>`).join("")}</div>
        <button type="button" class="sim ${S.online ? "" : "on"}" data-a="sim-net">${S.online ? "En ligne — couper" : "Hors ligne — rétablir"}</button></div></section>
      <section><h4>Côté patient / back-office</h4><div class="sim-list">
        <button type="button" class="sim" data-a="sim-book">Un patient réserve un créneau</button>
        ${a && a.statut !== "actif" ? `<button type="button" class="sim" data-a="bo-valider">Back-office : valider le dossier</button><button type="button" class="sim" data-a="bo-refuser">Back-office : refuser (motif)</button>` : ""}
        ${a && S.avis.some((x) => x.prId === a.prId && x.statut === "En modération") ? `<button type="button" class="sim" data-a="sim-avis">Back-office : approuver l'avis en attente</button>` : ""}</div></section>
      <section><h4>Sur cet écran</h4>${A._ctx.length ? `<div class="sim-list">${A._ctx.join("")}</div>` : '<p class="muted small">Rien de particulier à simuler ici.</p>'}</section>
      ${t ? `<section><h4>Tests de cohérence</h4><p class="${t.ko ? "err" : "ok-txt"}"><strong>${t.ok} OK / ${t.ko} KO</strong></p>${t.ko ? `<ul class="small">${t.details.filter((r) => !r.ok).map((r) => `<li>${esc(r.name)} — ${esc(r.err)}</li>`).join("")}</ul>` : ""}</section>` : `<section><h4>Tests de cohérence</h4><button type="button" class="sim" data-a="sim-tests">Lancer les tests</button></section>`}
      <section><h4>Questions à valider</h4><ul class="small q-list">${QUESTIONS.map((q) => `<li>${esc(q)}</li>`).join("")}</ul></section>
      <section><h4>Décisions validées (12/12/2026)</h4><ul class="small q-list">${DECISIONS.map((q) => `<li>${esc(q)}</li>`).join("")}</ul></section>`;
  }
  function mailPanel() {
    const list = S.outbox.filter((m) => m.channel === ui.mailTab);
    return `<div class="tabs small">${MAIL_TABS.map(([k, l]) => { const n = S.outbox.filter((m) => m.channel === k && !m.read).length; return `<button type="button" class="${ui.mailTab === k ? "on" : ""}" data-a="mail-tab" data-tab="${k}">${l}${n ? ` (${n})` : ""}</button>`; }).join("")}</div>
      <div class="mail-list">${list.length ? list.slice(0, 60).map((m) => `<div class="mail-item ${m.read ? "" : "unread"}" data-a="mail-read" data-id="${m.id}">
        <div class="between"><strong>${esc(m.subject || "LAMIFI")}</strong><small>${L.fmtDT(m.at)}${m.deferred ? " · différé" : ""}</small></div>
        <small class="muted">${m.who === "patient" ? "Au patient" : "Au praticien"} · ${esc(m.channel === "email" ? m.to : "••••" + String(m.to || "").slice(-2))}</small>
        <div class="mail-body">${esc(m.body).replace(/\n/g, "<br>")}</div></div>`).join("") : `<p class="empty">Aucun message.</p>`}</div>
      ${S.queue.length ? `<p class="small muted">${S.queue.length} message(s) en attente de la fin des heures de silence.</p>` : ""}
      <button type="button" class="link small" data-a="mail-allread">Tout marquer comme lu</button>`;
  }
  function renderSim() {
    const el = document.getElementById("sim");
    if (!el) return;
    const unread = S.outbox.filter((m) => !m.read).length;
    if (!ui.simOpen) { el.innerHTML = `<button type="button" class="sim-fab" data-a="sim-open" title="Outils de la maquette (données fictives)"><span aria-hidden="true">⚙</span><span class="sim-fab-txt">Maquette</span>${unread ? `<span class="badge-count">${unread}</span>` : ""}</button>`; return; }
    el.innerHTML = `<div class="sim-drawer" role="dialog" aria-label="Outils de la maquette">
      <div class="sim-head"><div><strong>Maquette</strong><small>Données 100 % fictives · hors interface praticien</small></div><button type="button" class="icon-btn" data-a="sim-close" aria-label="Fermer">✕</button></div>
      <div class="seg-toggle sim-tabs">${[["sim", "Simulation"], ["mail", `Messages${unread ? ` (${unread})` : ""}`]].map(([k, l]) => `<button type="button" class="${ui.simTab === k ? "on" : ""}" data-a="sim-tab" data-tab="${k}">${l}</button>`).join("")}</div>
      <div class="sim-body">${ui.simTab === "mail" ? mailPanel() : simPanel()}</div></div>`;
  }
  A.renderSim = renderSim;
  A.act["sim-open"] = () => { ui.simOpen = true; renderSim(); };
  A.act["sim-close"] = () => { ui.simOpen = false; renderSim(); };
  A.act["sim-tab"] = (d) => { ui.simTab = d.tab; renderSim(); };
  A.act["mail-tab"] = (d) => { ui.mailTab = d.tab; renderSim(); };
  A.act["mail-read"] = (d) => { const m = S.outbox.find((x) => x.id === d.id); if (m) m.read = true; A.save(); renderSim(); };
  A.act["mail-allread"] = () => { S.outbox.forEach((m) => { m.read = true; }); A.save(); renderSim(); };
  A.act["sim-tests"] = () => { if (window.LAMIFI_TESTS) window.LAMIFI_TESTS.run(); };
  A.change["sim-account"] = (el) => { S.session = el.value ? { email: el.value, since: S.now } : null; ui.route = "accueil"; ui.params = {}; ui.modal = null; ui.locked = false; ui.pub = { route: "login" }; A.commit(); };
  A.act["sim-time"] = (d) => { L.advance(S, d.step === "d" ? L.D : d.step === "m" ? 15 * L.MIN : L.H); A.commit(); };
  A.act["time-to"] = (d) => { L.setNow(S, Number(d.t)); A.commit(); A.toast("Horloge avancée au " + L.fmtDT(S.now) + ".", "info"); };
  A.change["sim-dt"] = (el) => { ui.simDt = el.value; };
  A.forms["sim-goto"] = (d) => {
    const v = String(d.t || ""), t = Date.parse(v + (v.length === 16 ? ":00Z" : "Z")), p = L.planSaut(S.now, t);
    if (!p.ok) return A.toast(p.err, "err");
    if (p.mode === "retour" && !confirm("Revenir au " + L.fmtDT(t) + " ? Les données de démonstration seront régénérées (vos saisies seront perdues), vous restez connecté(e) avec le même compte.")) return;
    const r = L.sauterA(S, t, L.seed); S = r.state; ui.simDt = null;
    if (r.mode === "retour") { ui.route = "accueil"; ui.params = {}; ui.modal = null; }
    A.commit(); A.toast((r.mode === "retour" ? "Démo régénérée, horloge au " : "Horloge au ") + L.fmtDT(S.now) + ".", "info");
  };
  A.act["sim-reset"] = () => { if (!confirm("Revenir au vendredi 11/12/2026 08:30 et régénérer les données de démonstration ?")) return; S = L.seed(); ui.route = "accueil"; ui.params = {}; ui.modal = null; ui.pub = { route: "login" }; A.commit(); A.toast("Données de démonstration régénérées."); };
  A.act["sim-net"] = () => { S.online = !S.online; A.toast(S.online ? "Connexion rétablie." : "Hors ligne : l'agenda déjà chargé reste consultable.", S.online ? "ok" : "warn"); A.commit(); };
  A.act["sim-device"] = (d) => { ui.device = d.device === "mobile" ? "mobile" : "pc"; A.render(); };
  A.act["sim-book"] = () => {
    const a = A.acc(); if (!a || !L.canWork(a)) return A.toast("Connectez-vous avec un praticien validé.", "warn");
    const slot = S.slots.filter((s) => s.prId === a.prId && s.start > S.now + 2 * L.H && L.slotState(S, s) === "libre").sort((x, y) => x.start - y.start)[0];
    if (!slot) return A.toast("Aucun créneau libre : générez d'abord votre agenda.", "warn");
    const pats = Object.keys(S.patients), pid = pats[(S.bookings.length * 7) % pats.length];
    const r = L.patientBooks(S, slot.id, pid, slot.mode === "cabinet" ? "cabinet" : "video", L.MOTIFS[S.bookings.length % L.MOTIFS.length], S.now);
    if (!r.ok) return A.fail(r);
    if (!S.patients[pid].consents[a.prId]) S.patients[pid].consents[a.prId] = { on: true, at: S.now };
    A.commit(); A.toast("Nouvelle demande à traiter.", "info");
  };
  A.act["bo-valider"] = () => { const a = A.acc(); L.validate(S, a, S.now); A.commit(); A.toast("Dossier validé par le back-office (simulé).", "info"); };
  A.act["bo-refuser"] = () => { const a = A.acc(); L.refuse(S, a, "Diplôme illisible : merci d'en déposer une copie nette (motif fictif).", S.now); A.commit(); };
  A.act["sim-avis"] = () => { const a = A.acc(), x = S.avis.find((v) => v.prId === a.prId && v.statut === "En modération"); if (x) { L.approveAvis(S, x.id, S.now); A.commit(); } };

  function renderToasts() { document.getElementById("toasts").innerHTML = ui.toasts.map((t) => `<div class="toast ${t.kind}" role="status">${esc(t.msg)}</div>`).join(""); }

  /* ======================= Événements (délégation) ======================= */
  A.act.go = (d) => { const params = {}; Object.keys(d).forEach((k) => { if (k !== "a" && k !== "r") params[k] = d[k]; }); A.go(d.r, params); };
  function wireEvents() {
    document.addEventListener("click", (ev) => {
      ui.lastActivity = Date.now();
      const el = ev.target.closest("[data-a]");
      if (!el) return;
      const fn = A.act[el.dataset.a];
      if (!fn) return;
      if (el.tagName === "A" || el.dataset.a !== "modal-back") ev.preventDefault();
      fn(Object.assign({}, el.dataset), el, ev);
    });
    document.addEventListener("submit", (ev) => {
      const f = ev.target.closest("[data-f]");
      if (!f) return;
      ev.preventDefault();
      const fd = new FormData(f), d = {};
      fd.forEach((v, k) => { d[k] = d[k] !== undefined ? [].concat(d[k], v) : v; });
      const fn = A.forms[f.dataset.f];
      if (fn) fn(d, f);
    });
    const onChange = (ev) => { const el = ev.target.closest("[data-c]"); if (el && A.change[el.dataset.c]) A.change[el.dataset.c](el, ev); };
    document.addEventListener("change", onChange);
    document.addEventListener("input", (ev) => { const el = ev.target.closest("[data-c]"); if (el && el.dataset.live !== "change" && (el.tagName === "INPUT" || el.tagName === "TEXTAREA") && el.type !== "radio" && el.type !== "checkbox" && el.type !== "file") onChange(ev); });
    document.addEventListener("keydown", (ev) => { ui.lastActivity = Date.now(); if (ev.key === "Escape") { if (ui.simOpen) A.act["sim-close"](); else if (ui.modal && !ui.modal.sticky) A.closeModal(); } });
  }

  /* ======================= Horloge ======================= */
  function startClock() {
    let lastMinute = Math.floor(S.now / L.MIN), saveCount = 0;
    setInterval(() => {
      const before = A.unreadNotifs(), outBefore = S.outbox.length;
      L.advance(S, 1000);
      const nl = document.getElementById("sim-now"); if (nl) nl.textContent = nowLabel();
      document.querySelectorAll("[data-until]").forEach((el) => { const left = Number(el.dataset.until) - S.now; el.textContent = left > 0 ? `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}` : "maintenant"; });
      const m = Math.floor(S.now / L.MIN);
      const busy = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      if ((m !== lastMinute || A.unreadNotifs() !== before) && !busy && !ui.modal) A.render();
      else if (S.outbox.length !== outBefore) renderSim();
      if (A.unreadNotifs() > before) { const a = A.acc(); if (a) A.toast("🔔 " + a.notifs[0].title, "info"); }
      lastMinute = m;
      if (A.acc() && !ui.locked && Date.now() - ui.lastActivity > L.CONFIG.inactiviteMin * L.MIN) { ui.locked = true; ui.modal = null; A.render(); }
      if (++saveCount % 10 === 0) A.save();
    }, 1000);
  }

  A.boot = () => {
    try { const raw = localStorage.getItem(STORE); if (raw) { const s = JSON.parse(raw); if (s && s.v === 1) S = s; } } catch (e) { S = null; }
    if (!S) S = L.seed();
    const qs = new URLSearchParams(location.search);
    if (qs.get("demo") === "1" && !S.session) S.session = { email: L.DEMO.yao, since: S.now };
    if (window.matchMedia && window.matchMedia("(max-width: 760px)").matches) ui.device = "mobile";
    wireEvents(); A.render(); startClock();
  };
})(window.LAMIFI);
