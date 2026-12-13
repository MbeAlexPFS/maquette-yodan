/*
 * LAMIFI V2 — Espace patient (maquette) : cœur de l'interface.
 * Coquille (PC / mobile), écrans publics (inscription, connexion, mot de passe oublié), paiement simulé,
 * fenêtre d'urgence, et un tiroir « Maquette » discret (horloge, compte, réseau, PC / mobile, messages e-mail / SMS / push simulés).
 * Les écrans de l'espace connecté sont dans pages.js. Données 100 % fictives ; état conservé dans le navigateur (confort).
 */
(function (L) {
  "use strict";
  const STORE = "lamifi-espace-patient:v1";
  const ui = { route: "accueil", params: {}, device: "mobile", simOpen: false, simTab: "sim", mailTab: "email", modal: null, toasts: [], pub: { route: "login" }, lastActivity: Date.now(), locked: false };
  let S = null;
  const A = (window.APP = { L, ui, act: {}, forms: {}, change: {}, pages: {}, titles: {} });
  Object.defineProperty(A, "S", { get: () => S, set: (v) => { S = v; } });

  /* ======================= Outils ======================= */
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  A.esc = esc;
  A.acc = () => L.acc(S);
  A.chip = (couleur, txt) => `<span class="chip ${couleur}">${esc(txt)}</span>`;
  A.statusChip = (s) => A.chip({ "Programmé": "blue", "En cours": "orange", "Terminé": "green", "Annulé": "grey" }[s] || "grey", s);
  // Les simulations ne s'affichent plus dans l'écran : elles sont rangées dans le tiroir « Maquette » (rubrique « Sur cet écran »).
  A._ctx = [];
  A.sim = (action, label, data) => {
    const html = `<button type="button" class="sim" data-a="${action}" ${Object.entries(data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")}>${esc(label)}</button>`;
    if (!A._ctx.includes(html)) A._ctx.push(html);
    return "";
  };
  /* Icônes vectorielles au trait (dessinées pour la maquette, sans bibliothèque externe) */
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
    bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    sos: '<rect x="3" y="3" width="18" height="18" rx="6"/><path d="M12 8v8M8 12h8"/>',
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
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
    gift: '<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8c-1.5-3-5-3.5-5-1.5S10 8 12 8zm0 0c1.5-3 5-3.5 5-1.5S14 8 12 8z"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
  };
  A.svg = (name, cls) => `<svg class="ic ${cls || ""}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ICONS.sparkle}</svg>`;
  A.icon = (k) => A.svg({ accueil: "home", praticiens: "search", rdv: "calendar", tests: "clipboard", ecoute: "phone", dossier: "folder", offres: "card", support: "help", compte: "user", notifs: "bell", notifications: "bell", urgences: "sos", plus: "grid" }[k] || "sparkle");
  A.SERVICE_ICON = { ecoute: "phone", consultation: "heart", debriefing: "chat", test: "clipboard" };
  A.save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* stockage indisponible : la maquette fonctionne sans */ } };
  A.commit = () => { A.save(); A.render(); };
  A.toast = (msg, kind) => {
    const t = { id: Math.random(), msg, kind: kind || "ok" };
    ui.toasts.push(t); renderToasts();
    setTimeout(() => { ui.toasts = ui.toasts.filter((x) => x !== t); renderToasts(); }, kind === "err" ? 6000 : 4000);
  };
  A.go = (route, params) => { ui.route = route; ui.params = params || {}; ui.modal = null; A.render(); const st = document.querySelector(".content"); if (st) st.scrollTop = 0; window.scrollTo(0, 0); };
  A.modal = (render, opts) => { ui.modal = Object.assign({ render }, opts || {}); A.render(); setTimeout(() => { const f = document.querySelector("#modal-root [autofocus], #modal-root .modal button, #modal-root .modal input"); if (f) f.focus(); }, 30); };
  A.closeModal = () => { const m = ui.modal; ui.modal = null; if (m && m.onClose) m.onClose(); A.render(); };
  A.printHtml = (html) => {
    const area = document.getElementById("print-area");
    area.innerHTML = html; document.body.classList.add("printing");
    setTimeout(() => { window.print(); document.body.classList.remove("printing"); area.innerHTML = ""; }, 50);
  };
  A.fieldErr = (e, k) => (e && e[k] ? `<span class="err" role="alert">${esc(e[k])}</span>` : "");
  A.unreadNotifs = () => { const a = A.acc(); return a ? a.notifs.filter((n) => !n.read).length : 0; };

  /* ======================= Rendu principal ======================= */
  /*
   * Mise à jour « à la manière d'AJAX » : on remplace le contenu sans recharger la page, en conservant
   * la position de défilement (page, listes horizontales, feuille du bas) et le champ en cours de saisie.
   * Seule une vraie navigation (A.go) remonte en haut de l'écran.
   */
  const KEEP = [".content", ".chips-scroll", ".day-strip", ".tabs", ".h-scroll", ".modal", ".sim-body"];
  const snapScroll = () => KEEP.map((sel) => [...document.querySelectorAll(sel)].map((el) => [el.scrollTop, el.scrollLeft]));
  const restoreScroll = (snap) => KEEP.forEach((sel, i) => [...document.querySelectorAll(sel)].forEach((el, j) => { const v = snap[i][j]; if (v) { el.scrollTop = v[0]; el.scrollLeft = v[1]; } }));
  A.render = () => {
    const app = document.getElementById("app");
    const snap = snapScroll(), winY = window.scrollY, act = document.activeElement;
    const focusKey = act && act.matches && act.matches("input, textarea, select") ? (act.id ? "#" + act.id : act.name ? `[name="${act.name}"]` : act.dataset.k ? `[data-k="${act.dataset.k}"]` : null) : null;
    const caret = focusKey && typeof act.selectionStart === "number" ? act.selectionStart : null;
    const stage = document.getElementById("stage");
    stage.classList.toggle("device-mobile", ui.device === "mobile");
    document.body.classList.toggle("is-mobile", ui.device === "mobile");
    const a = A.acc();
    A._ctx = [];
    if (ui.locked && a) app.innerHTML = lockScreen(a);
    else if (a) app.innerHTML = shell(a);
    else app.innerHTML = publicShell();
    const firstShow = ui.modal && !ui.modal.shown;
    document.getElementById("modal-root").innerHTML = ui.modal ? `<div class="modal-back ${firstShow ? "anim" : ""}" data-a="modal-back"><div class="modal ${ui.modal.cls || ""} ${firstShow ? "anim" : ""}" role="${ui.modal.alert ? "alertdialog" : "dialog"}" aria-modal="true">${ui.modal.render()}</div></div>` : "";
    if (ui.modal) ui.modal.shown = true;
    document.body.classList.toggle("has-modal", !!ui.modal);
    renderSim(); renderToasts();
    restoreScroll(snap);
    if (Math.abs(window.scrollY - winY) > 1) window.scrollTo(0, winY);
    if (focusKey) { const f = document.querySelector("#app " + focusKey + ", #modal-root " + focusKey); if (f && document.activeElement !== f) { f.focus({ preventScroll: true }); if (caret !== null && typeof f.setSelectionRange === "function") try { f.setSelectionRange(caret, caret); } catch (e) { /* type sans curseur */ } } }
  };

  const NAV = [["accueil", "Accueil"], ["praticiens", "Praticiens"], ["rdv", "Mes rendez-vous"], ["tests", "Tests"], ["ecoute", "Centre d'écoute"], ["dossier", "Mon dossier"], ["offres", "Offres & paiements"], ["support", "Support"], ["compte", "Mon compte"]];
  const TABBAR = [["accueil", "Accueil"], ["praticiens", "Praticiens"], ["rdv", "RDV"], ["tests", "Tests"], ["plus", "Plus"]];
  const navGroup = (r) => ({ praticien: "praticiens", reserver: "praticiens", visio: "rdv", passation: "tests", resultat: "tests", notifications: "notifs" }[r] || r);

  function shell(a) {
    const page = (A.pages[ui.route] || A.pages.accueil)(a);
    const grp = navGroup(ui.route);
    const unread = A.unreadNotifs();
    const title = A.titles[ui.route] || "";
    return `
    <div class="shell route-${esc(ui.route)}">
      <aside class="side" aria-label="Navigation principale">
        <div class="brand"><img class="brand-mark" src="logo-yodan-icone.png?v=1" alt=""><span><strong>LAMIFI</strong><small>par YODAN</small></span></div>
        <nav>${NAV.map(([k, l]) => `<a href="#" class="nav ${grp === k ? "on" : ""}" data-a="go" data-r="${k}" ${grp === k ? 'aria-current="page"' : ""}><span class="ni" aria-hidden="true">${A.icon(k)}</span>${l}</a>`).join("")}</nav>
        <a href="#" class="nav nav-urg ${grp === "urgences" ? "on" : ""}" data-a="go" data-r="urgences"><span class="ni" aria-hidden="true">${A.icon("urgences")}</span>Urgences</a>
        <div class="side-foot">${!S.online ? '<span class="chip orange">Hors ligne</span>' : ""}<small>Données chiffrées · hébergées en Côte d'Ivoire</small></div>
      </aside>
      <div class="main">
        <header class="topbar">
          <div class="tb-left">${ui.params.back ? `<button type="button" class="icon-btn" data-a="go" data-r="${esc(ui.params.back)}" aria-label="Retour">${A.svg("back")}</button>` : `<span class="tb-brand"><img class="brand-mark sm" src="logo-yodan-icone.png?v=1" alt="">LAMIFI</span>`}<span class="tb-title">${esc(title)}</span></div>
          <div class="tb-right">
            ${!S.online ? '<span class="chip orange" title="Mode hors ligne simulé">Hors ligne</span>' : ""}
            <button type="button" class="icon-btn bell" data-a="go" data-r="notifications" aria-label="Notifications (${unread} non lues)">${A.svg("bell")}${unread ? `<span class="badge-count" data-badge="notifs">${unread}</span>` : ""}</button>
            <button type="button" class="btn-urg" data-a="go" data-r="urgences" aria-label="Urgences">${A.svg("sos")}<span>Urgences</span></button>
            <button type="button" class="avatar" data-a="go" data-r="compte" aria-label="Mon compte">${esc(a.prenom[0] + a.nom[0])}</button>
          </div>
        </header>
        <div class="content" id="content">${page}</div>
        <nav class="tabbar" aria-label="Navigation mobile">${TABBAR.map(([k, l]) => `<a href="#" class="${grp === k || (k === "plus" && ["ecoute", "dossier", "offres", "support", "compte", "notifs", "urgences"].includes(grp)) ? "on" : ""}" data-a="go" data-r="${k}"><span class="tab-ic" aria-hidden="true">${A.icon(k)}</span>${l}</a>`).join("")}</nav>
      </div>
    </div>`;
  }
  A.pages.plus = (a) => { const u = A.unreadNotifs(); return `
    <div class="page-head"><h1>Plus</h1></div>
    ${A.profileCard(a, `<button type="button" class="btn pc-btn block" data-a="go" data-r="compte" data-back="plus">Accéder à mon compte ${A.svg("chevron")}</button>`)}
    <h4 class="sec-label">Mon espace</h4>
    <div class="list-card">${A.setRow("ecoute", "", "phone", "teal", "Centre d'écoute", "Parler à quelqu'un, même hors ligne")}
      ${A.setRow("dossier", "", "folder", "violet", "Mon dossier", "Comptes rendus, documents, partage")}
      ${A.setRow("offres", "", "card", "orange", "Offres & paiements", "Abonnement, pass, cadeaux")}
      ${A.setRow("notifications", "", "bell", "blue", "Notifications", "", u ? `<span class="badge-n">${u}</span>` : "")}</div>
    <h4 class="sec-label">Aide</h4>
    <div class="list-card">${A.setRow("support", "", "help", "teal", "Support", "Réponse sous 24 h ouvrées")}
      <a href="#" class="li-row set-row urg" data-a="go" data-r="urgences"><span class="dot-ic red">${A.svg("sos")}</span><span class="grow"><strong>Urgences</strong><small class="muted">Numéros d'aide, disponibles hors ligne</small></span><span class="chev">${A.svg("chevron")}</span></a></div>`; };
  A.titles.plus = "Menu";

  function lockScreen(a) {
    return `<div class="public"><div class="auth-card narrow">
      <div class="brand big"><img class="brand-mark" src="logo-yodan-icone.png?v=1" alt=""><span><strong>LAMIFI</strong><small>Session verrouillée</small></span></div>
      <p>Pour protéger vos données, votre session a été verrouillée après ${L.CONFIG.inactiviteMin} minutes d'inactivité.</p>
      <form data-f="unlock" class="stack"><label class="field"><span>Mot de passe</span><input type="password" name="pwd" autocomplete="current-password" required autofocus></label>
      <button class="btn primary block">Déverrouiller</button></form>
      ${ui.device === "mobile" && a.biometric ? `<button type="button" class="btn ghost block" data-a="bio-unlock">◉ Déverrouiller avec l'empreinte / le visage</button>` : ""}
      <button type="button" class="link" data-a="logout">Se déconnecter</button></div></div>`;
  }
  A.forms.unlock = (d) => { const a = A.acc(); if (a.pwd === L.pwdHash(d.pwd)) { ui.locked = false; ui.lastActivity = Date.now(); A.render(); } else A.toast("Mot de passe incorrect.", "err"); };
  A.act["bio-unlock"] = () => { ui.locked = false; ui.lastActivity = Date.now(); A.toast("Déverrouillé par biométrie (simulé)."); A.render(); };

  /* ======================= Écrans publics ======================= */
  function publicShell() {
    const r = ui.pub.route;
    const body = r === "signup" ? signup() : r === "forgot" ? forgot() : r === "urgences" ? `<div class="auth-card wide">${A.pages.urgences(null)}<button class="btn ghost" data-a="pub" data-r="login">← Retour à la connexion</button></div>` : r === "deleted" ? deleted() : login();
    return `<div class="public"><div class="public-inner ${r === "urgences" ? "wide" : ""}">
      ${body}
      ${r === "urgences" ? "" : `<p class="pub-foot"><button type="button" class="link urg-link" data-a="pub" data-r="urgences">Besoin d'aide urgente ?</button></p>`}
    </div></div>`;
  }
  A.act.pub = (d) => { ui.pub = { route: d.r, step: d.step ? Number(d.step) : 1, data: ui.pub.data || {} }; ui.modal = null; A.render(); };

  function login() {
    const p = ui.pub;
    const showBio = ui.device === "mobile" && S.accounts[L.DEMO.email] && S.accounts[L.DEMO.email].biometric;
    A.sim("fill-demo", "Remplir : Aïcha (patiente démo)", { who: "demo" }); A.sim("fill-demo", "Remplir : Awa (proche)", { who: "proche" });
    return `<div class="auth-card">
      <div class="auth-logo"><img class="brand-mark" src="logo-yodan-icone.png?v=1" alt=""><strong>LAMIFI</strong></div>
      <div><h1>Bonjour 👋</h1><p class="muted">Heureux de vous revoir. Connectez-vous à votre espace.</p></div>
      ${p.info ? `<div class="notice ok">${esc(p.info)}</div>` : ""}
      ${p.error ? `<div class="notice danger" role="alert">${esc(p.error)}</div>` : ""}
      <form data-f="login" class="stack" novalidate>
        <label class="field"><span>E-mail</span><input type="email" name="email" autocomplete="username" value="${esc(p.email || "")}" required></label>
        <div class="field"><div class="between"><label for="login-pwd" class="lbl">Mot de passe</label><button type="button" class="link small" data-a="pub" data-r="forgot">Oublié ?</button></div><input type="password" id="login-pwd" name="pwd" autocomplete="current-password" required></div>
        <button class="btn primary block">Se connecter</button>
      </form>
      ${showBio ? `<button type="button" class="btn ghost block" data-a="bio-login">Se connecter avec l'empreinte / le visage</button>` : ""}
      <p class="center small">Nouveau sur LAMIFI ? <button type="button" class="link" data-a="pub" data-r="signup" data-step="1">Créer un compte</button></p>
    </div>`;
  }
  A.act["fill-demo"] = (d) => { ui.pub.email = d.who === "demo" ? L.DEMO.email : L.DEMO.proche; A.render(); const f = document.querySelector('[name="pwd"]'); if (f) { f.value = L.DEMO.pwd; f.focus(); } };
  A.forms.login = (d) => {
    const r = L.login(S, d.email, d.pwd, Date.now());
    ui.pub.email = d.email;
    if (!r.ok) { ui.pub.error = r.err; ui.pub.info = null; A.commit(); return; }
    if (r.needVerify) { ui.pub = { route: "signup", step: 4, data: { email: r.acc.email, tel: r.acc.tel }, error: "Votre compte n'est pas encore vérifié : saisissez le code reçu." }; L.sendOtp(S, r.acc.email, r.acc.tel, "email", "signup", S.now); A.commit(); return; }
    loggedIn();
  };
  A.act["bio-login"] = () => { S.session = { email: L.DEMO.email, since: S.now }; A.toast("Connexion biométrique réussie (simulée)."); loggedIn(); };
  function loggedIn() { ui.pub = { route: "login" }; ui.locked = false; ui.lastActivity = Date.now(); ui.route = "accueil"; ui.params = {}; A.commit(); }
  A.act.logout = () => { S.session = null; ui.locked = false; ui.pub = { route: "login", info: "Vous êtes déconnecté(e). Votre session a été révoquée." }; A.commit(); };

  /* ---------- Inscription en 4 étapes ---------- */
  function signup() {
    const p = ui.pub, d = p.data || {}, e = p.errors || {}, step = p.step || 1;
    const steps = ["Identité", "Mot de passe", "Conditions", "Code"];
    const head = `<ol class="stepper" aria-label="Étapes">${steps.map((s, i) => `<li class="${i + 1 === step ? "on" : i + 1 < step ? "done" : ""}"><span>${i + 1 < step ? "✓" : i + 1}</span>${s}</li>`).join("")}</ol>`;
    let body = "";
    if (step === 1) body = `
      <form data-f="su1" class="stack" novalidate>
        <div class="grid2"><label class="field"><span>Prénom</span><input name="prenom" value="${esc(d.prenom || "")}" autocomplete="given-name" required>${A.fieldErr(e, "prenom")}</label>
        <label class="field"><span>Nom</span><input name="nom" value="${esc(d.nom || "")}" autocomplete="family-name" required>${A.fieldErr(e, "nom")}</label></div>
        <label class="field"><span>E-mail</span><input type="email" name="email" value="${esc(d.email || "")}" autocomplete="email" required>${A.fieldErr(e, "email")}</label>
        <label class="field"><span>Téléphone (format international)</span><input type="tel" name="tel" value="${esc(d.tel || "+225 ")}" autocomplete="tel" required><small class="hint">Ex. +225 07 00 00 00 03</small>${A.fieldErr(e, "tel")}</label>
        <label class="field"><span>Langue</span><select name="langue"><option value="fr">Français</option><option value="en" ${d.langue === "en" ? "selected" : ""}>English</option></select></label>
        <button class="btn primary block">Continuer</button>
        <div class="sim-box">${A.sim("su-fill", "Remplir avec une identité fictive")} ${A.sim("su-fill", "Tester « e-mail déjà utilisé »", { dup: 1 })}</div>
      </form>`;
    if (step === 2) body = `
      <form data-f="su2" class="stack" novalidate>
        <label class="field"><span>Mot de passe</span><input type="password" name="pwd" autocomplete="new-password" data-c="pwd-live" required></label>
        <ul class="rules" id="pwd-rules">${pwdRulesHtml("")}</ul>
        <label class="field"><span>Confirmer le mot de passe</span><input type="password" name="pwd2" autocomplete="new-password" required>${A.fieldErr(e, "pwd")}</label>
        <p class="hint">Le mot de passe n'est jamais affiché en clair ni envoyé par e-mail. Mêmes règles sur le web et l'application mobile.</p>
        <div class="row"><button type="button" class="btn ghost" data-a="pub" data-r="signup" data-step="1">Retour</button><button class="btn primary grow">Continuer</button></div>
      </form>`;
    if (step === 3) body = `
      <form data-f="su3" class="stack" novalidate>
        <label class="check"><input type="checkbox" name="cgu" ${d.cgu ? "checked" : ""}> <span>J'accepte les <a href="#" data-a="doc" data-doc="cgu">conditions générales d'utilisation</a> (${esc(L.CONFIG.cgu.version)}).</span></label>
        <label class="check"><input type="checkbox" name="conf" ${d.conf ? "checked" : ""}> <span>J'ai lu la <a href="#" data-a="doc" data-doc="conf">politique de confidentialité</a> : finalités, durée de conservation, droits (accès, rectification, effacement) auprès de l'ARTCI.</span></label>
        ${A.fieldErr(e, "cgu")}
        <p class="hint">Votre accord est enregistré avec la date, l'heure et la version du texte. Le consentement au traitement de vos données de santé vous sera demandé séparément, plus tard, si vous complétez votre profil de santé.</p>
        <fieldset class="field"><legend>Recevoir mon code de vérification par</legend>
          <div class="seg"><label><input type="radio" name="canal" value="email" ${d.canal !== "sms" ? "checked" : ""}> E-mail</label><label><input type="radio" name="canal" value="sms" ${d.canal === "sms" ? "checked" : ""}> SMS</label></div></fieldset>
        <div class="row"><button type="button" class="btn ghost" data-a="pub" data-r="signup" data-step="2">Retour</button><button class="btn primary grow">Créer mon compte</button></div>
      </form>`;
    if (step === 4) {
      const o = S.otp, left = o ? Math.max(0, L.CONFIG.otp.renvoiSec - Math.floor((Date.now() - o.realSentAt) / 1000)) : 0;
      body = `
      ${p.error ? `<div class="notice danger" role="alert">${esc(p.error)}</div>` : ""}
      <p>Nous avons envoyé un code à 6 chiffres ${o && o.channel === "sms" ? "par SMS au <strong>" + esc(d.tel || "") + "</strong>" : "à <strong>" + esc(d.email || "") + "</strong>"}. Il est valable ${L.CONFIG.otp.validiteMin} minutes (${L.CONFIG.otp.essais} essais).</p>
      <form data-f="su4" class="stack" novalidate>
        <label class="field"><span>Code de vérification</span><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" class="otp" required autofocus></label>
        <button class="btn primary block">Vérifier</button>
      </form>
      <div class="between"><span></span>
        <button type="button" class="link" data-a="otp-resend" ${left > 0 ? "disabled" : ""} data-countdown-resend="1">${left > 0 ? `Renvoyer le code (${left} s)` : "Renvoyer le code"}</button></div>
      <div class="sim-box">${A.sim("otp-expire", "Faire expirer le code")}</div>`;
    }
    return `<div class="auth-card"><div class="auth-logo"><img class="brand-mark" src="logo-yodan-icone.png?v=1" alt=""><strong>LAMIFI</strong></div><h1>Créer un compte</h1>${head}${body}<p class="center"><button type="button" class="link" data-a="pub" data-r="login">J'ai déjà un compte</button></p></div>`;
  }
  const pwdRulesHtml = (v) => { const r = L.pwdRules(v); return [["longueur", "8 caractères minimum"], ["lettre", "au moins une lettre"], ["chiffre", "au moins un chiffre"]].map(([k, l]) => `<li class="${r[k] ? "ok" : ""}">${r[k] ? "✓" : "○"} ${l}</li>`).join(""); };
  A.pwdRulesHtml = pwdRulesHtml;
  A.change["pwd-live"] = (el) => { document.getElementById("pwd-rules").innerHTML = pwdRulesHtml(el.value); };
  A.act["su-fill"] = (d) => { ui.pub.data = Object.assign(ui.pub.data || {}, d.dup ? { prenom: "Test", nom: "Doublon", email: L.DEMO.email, tel: "+225 07 00 00 00 09" } : { prenom: "Koffi", nom: "Démo", email: "koffi.demo" + (Object.keys(S.accounts).length + 1) + "@exemple.test", tel: "+225 07 00 00 00 03" }); A.render(); };
  A.forms.su1 = (d) => { const e = L.registerStart(S, d, S.now); ui.pub.data = Object.assign(ui.pub.data || {}, d); ui.pub.errors = e; if (!Object.keys(e).length) ui.pub.step = 2; A.render(); };
  A.forms.su2 = (d) => {
    if (!L.pwdOk(d.pwd)) { ui.pub.errors = { pwd: "Le mot de passe ne respecte pas les règles." }; return A.render(); }
    if (d.pwd !== d.pwd2) { ui.pub.errors = { pwd: "Les deux mots de passe ne correspondent pas." }; return A.render(); }
    ui.pub.pwd = d.pwd; ui.pub.errors = {}; ui.pub.step = 3; A.render();
  };
  A.forms.su3 = (d) => {
    ui.pub.data.cgu = !!d.cgu; ui.pub.data.conf = !!d.conf; ui.pub.data.canal = d.canal;
    if (!d.cgu || !d.conf) { ui.pub.errors = { cgu: "Vous devez accepter les CGU et la politique de confidentialité pour créer un compte." }; return A.render(); }
    const x = ui.pub.data;
    const acc = L.newAccount({ email: x.email, prenom: x.prenom, nom: x.nom, tel: L.normPhone(x.tel), pwd: ui.pub.pwd, langue: x.langue }, S.now);
    acc.consents.push({ type: "cgu", version: L.CONFIG.cgu.version + " + " + L.CONFIG.cgu.confidentialite, at: S.now });
    S.accounts[acc.email] = acc;
    delete ui.pub.pwd; // le mot de passe n'est pas conservé en mémoire d'écran
    ui.pub.data.email = acc.email; ui.pub.data.tel = acc.tel;
    L.sendOtp(S, acc.email, acc.tel, d.canal === "sms" ? "sms" : "email", "signup", S.now);
    ui.pub.step = 4; ui.pub.errors = {}; ui.pub.error = null; A.commit();
    A.toast("Code envoyé. (Maquette : lisez-le dans « Maquette › Messages », en bas à gauche.)");
  };
  A.forms.su4 = (d) => {
    const r = L.checkOtp(S, d.code, Date.now());
    if (!r.ok) { ui.pub.error = r.err; return A.commit(); }
    const acc = S.accounts[S.otp.email];
    acc.verified = true; S.otp = null;
    S.session = { email: acc.email, since: S.now };
    L.notify(S, acc, { type: "support", title: "Bienvenue sur LAMIFI", body: "Votre compte est vérifié. Choisissez une offre et complétez votre profil de santé pour accéder aux tests et au débriefing.", lock: "LAMIFI : bienvenue ! Votre compte est vérifié.", channels: ["email"], link: { route: "offres" } }, S.now);
    loggedIn(); A.toast("Compte vérifié : bienvenue " + acc.prenom + " !");
  };
  A.act["otp-resend"] = () => { if (!L.canResend(S, Date.now())) return; const o = S.otp; if (!o) return; const acc = S.accounts[o.email]; L.sendOtp(S, o.email, acc ? acc.tel : "", o.channel, o.purpose, S.now); ui.pub.error = null; A.commit(); A.toast("Nouveau code envoyé (l'ancien n'est plus valable)."); };
  A.act["otp-expire"] = () => { if (S.otp) S.otp.expired = true; A.commit(); A.toast("Code expiré (simulation). Essayez-le pour voir le message."); };

  /* ---------- Mot de passe oublié ---------- */
  function forgot() {
    const p = ui.pub, step = p.step || 1;
    if (step === 1) return `<div class="auth-card"><h2>Mot de passe oublié</h2>
      <form data-f="fg1" class="stack"><label class="field"><span>E-mail du compte</span><input type="email" name="email" value="${esc(p.email || "")}" required autofocus></label>
      <button class="btn primary block">Recevoir un code</button></form>
      <p class="center"><button type="button" class="link" data-a="pub" data-r="login">Retour à la connexion</button></p></div>`;
    return `<div class="auth-card"><h2>Nouveau mot de passe</h2>
      <div class="notice">Si un compte existe pour cette adresse, un code temporaire vient d'y être envoyé.</div>
      ${p.error ? `<div class="notice danger" role="alert">${esc(p.error)}</div>` : ""}
      <form data-f="fg2" class="stack" novalidate>
        <label class="field"><span>Code reçu</span><input name="code" inputmode="numeric" maxlength="6" class="otp" autocomplete="one-time-code" required></label>
        <label class="field"><span>Nouveau mot de passe</span><input type="password" name="pwd" autocomplete="new-password" data-c="pwd-live" required></label>
        <ul class="rules" id="pwd-rules">${pwdRulesHtml("")}</ul>
        <label class="field"><span>Confirmer</span><input type="password" name="pwd2" autocomplete="new-password" required></label>
        <p class="hint">Par sécurité, toutes vos sessions ouvertes (web et mobile) seront déconnectées.</p>
        <button class="btn primary block">Changer mon mot de passe</button></form></div>`;
  }
  A.forms.fg1 = (d) => {
    const email = (d.email || "").toLowerCase().trim(), acc = S.accounts[email];
    ui.pub.email = email; ui.pub.step = 2; ui.pub.error = null;
    if (acc) L.sendOtp(S, email, acc.tel, "email", "reset", S.now); else S.otp = null; // réponse identique : ne révèle pas l'existence du compte
    A.commit();
  };
  A.forms.fg2 = (d) => {
    const r = L.checkOtp(S, d.code, Date.now());
    if (!r.ok || !S.otp || S.otp.purpose !== "reset") { ui.pub.error = r.err || "Code invalide."; return A.commit(); }
    if (!L.pwdOk(d.pwd) || d.pwd !== d.pwd2) { ui.pub.error = "Le nouveau mot de passe ne respecte pas les règles ou la confirmation diffère."; return A.commit(); }
    const acc = S.accounts[S.otp.email];
    L.resetPassword(S, acc, d.pwd, S.now); S.otp = null; S.session = null;
    ui.pub = { route: "login", email: acc.email, info: "Mot de passe modifié. Toutes vos sessions ont été déconnectées : reconnectez-vous." };
    A.commit();
  };
  function deleted() {
    return `<div class="auth-card"><h2>Compte supprimé</h2><div class="notice ok">Votre compte est désactivé et vos données sont anonymisées dans la plateforme. Les copies de sauvegarde existantes sont détruites à l'issue de leur durée de conservation (${L.CONFIG.conservationAns} ans), sans être réutilisées.</div>
      <button class="btn primary block" data-a="pub" data-r="login">Retour à l'accueil</button></div>`;
  }
  A.act.doc = (d) => A.modal(() => `<h2>${d.doc === "cgu" ? "Conditions générales d'utilisation" : "Politique de confidentialité"}</h2>
    <p class="muted">${esc(d.doc === "cgu" ? L.CONFIG.cgu.version : L.CONFIG.cgu.confidentialite)} — texte fictif pour la maquette.</p>
    ${d.doc === "cgu" ? "<p>LAMIFI met en relation des patients et des professionnels de santé mentale. Les tests sont des outils d'orientation et ne constituent pas un diagnostic médical…</p>" :
      `<ul><li><strong>Finalités</strong> : accompagnement psychologique, rendez-vous, tests, centre d'écoute.</li><li><strong>Hébergement</strong> : en Côte d'Ivoire, données chiffrées.</li><li><strong>Employeur</strong> : ne reçoit jamais vos résultats individuels.</li><li><strong>Accès</strong> : vos praticiens (avec votre consentement) et l'administrateur médical YODAN ; chaque accès est tracé et visible dans votre dossier.</li><li><strong>Conservation</strong> : jusqu'à ${L.CONFIG.conservationAns} ans pour les données cliniques ; effacement sur demande (anonymisation immédiate, sauvegardes détruites à échéance).</li><li><strong>Vos droits</strong> : accès, rectification, effacement — autorité de contrôle : ARTCI.</li></ul>`}
    <div class="modal-actions"><button class="btn primary" data-a="close">Fermer</button></div>`);
  A.act.close = () => A.closeModal();
  A.act["modal-back"] = (d, el, ev) => { if (ev.target === el && !(ui.modal && ui.modal.sticky)) A.closeModal(); };

  /* ======================= Paiement simulé (partagé) ======================= */
  /*
   * opts : { titre, montant (affichage — recalculé côté « serveur »), lignes:[], onPay(moyen, issue) → résultat L.* }
   * Étapes : choix du moyen → validation chez l'opérateur (simulé) → activation.
   */
  A.payment = (opts) => {
    if (!S.online) return A.offline("Le paiement nécessite une connexion.");
    const st = { step: 1, moyen: "momo", tel: (A.acc() || {}).tel || "", error: null };
    const render = () => {
      if (st.step === 1) return `<h2>Paiement</h2>
        <div class="pay-sum"><div>${esc(opts.titre)}</div>${(opts.lignes || []).map((l) => `<div class="muted small">${esc(l)}</div>`).join("")}<div class="pay-amount">${L.money(opts.montant)}</div><small class="muted">Montant et devise (XOF) calculés par LAMIFI à partir du catalogue.</small></div>
        ${st.error ? `<div class="notice danger" role="alert">${esc(st.error)}</div>` : ""}
        <fieldset class="field"><legend>Moyen de paiement</legend>
          ${L.MOYENS.map((m) => `<label class="option ${st.moyen === m.id ? "on" : ""}"><input type="radio" name="moyen" value="${m.id}" data-c="pay-moyen" ${st.moyen === m.id ? "checked" : ""}><span><strong>${m.label}</strong><small>${m.detail}</small></span></label>`).join("")}</fieldset>
        ${st.moyen === "momo" ? `<label class="field"><span>Numéro Mobile Money</span><input value="${esc(L.maskNum(st.tel || "+2250000000000"))}" readonly><small class="hint">Numéro de votre compte (masqué).</small></label>` : `<p class="hint">Vous serez redirigé(e) vers la page sécurisée de l'opérateur (simulée) : LAMIFI ne voit jamais votre numéro de carte.</p>`}
        <div class="modal-actions"><button class="btn ghost" data-a="pay-cancel">Annuler</button><button class="btn primary" data-a="pay-next">Payer ${L.money(opts.montant)}</button></div>`;
      if (st.step === 2) return `<h2>Validation chez l'opérateur</h2>
        <div class="operator">
          <p>${st.moyen === "momo" ? "Une demande de confirmation a été envoyée sur votre téléphone. Validez-la avec votre code secret Mobile Money." : "Page de paiement par carte (simulée)."}</p>
          <div class="op-amount">${L.money(opts.montant)} → LAMIFI</div>
          <div class="spinner" aria-hidden="true"></div><p class="muted small">En attente de votre confirmation…</p></div>
        ${A.sim("pay-issue", "Opérateur : paiement accepté", { issue: "ok" })}${A.sim("pay-issue", "Opérateur : refusé (solde insuffisant)", { issue: "refus" })}${A.sim("pay-issue", "Opérateur : pas de réponse (délai dépassé)", { issue: "timeout" })}`;
      if (st.step === 3) return `<h2>Activation…</h2><div class="center"><div class="spinner" aria-hidden="true"></div><p>Paiement confirmé. Activation de votre achat en cours (moins de 10 secondes).</p></div>`;
      return `<h2>C'est fait ✓</h2>${st.doneHtml || ""}<div class="modal-actions"><button class="btn primary" data-a="close">Continuer</button></div>`;
    };
    A._pay = st; A._payOpts = opts;
    A.modal(render, { sticky: true, cls: "pay", onClose: () => { if (st.step === 4 && opts.after) opts.after(st.result); } });
  };
  A.change["pay-moyen"] = (el) => { A._pay.moyen = el.value; A.render(); };
  A.act["pay-cancel"] = () => { if (A._payOpts.onCancel) A._payOpts.onCancel(); A.closeModal(); };
  A.act["pay-next"] = () => {
    const st = A._pay;
    if (st.moyen === "momo") L.send(S, { channel: "sms", to: st.tel, subject: "", body: `PaySim (fictif) : confirmez le paiement de ${L.money(A._payOpts.montant)} à LAMIFI en composant votre code secret. Ne communiquez jamais ce code.`, at: S.now });
    st.step = 2; A.commit();
    // Simulation : l'opérateur accepte seul au bout de 3 s (refus / délai dépassé forçables depuis le tiroir « Maquette »).
    const token = st.token = (st.token || 0) + 1;
    setTimeout(() => { if (A._pay === st && st.step === 2 && st.token === token && ui.modal) A.act["pay-issue"]({ issue: "ok" }); }, 3000);
  };
  A.act["pay-issue"] = (d) => {
    const st = A._pay, opts = A._payOpts;
    if (!st || st.step !== 2) return;
    if (d.issue !== "ok") { const r = opts.onPay(st.moyen, d.issue); st.step = 1; st.error = r && r.err ? r.err : "Paiement non abouti."; return A.commit(); }
    st.step = 3; A.render();
    setTimeout(() => {
      const r = opts.onPay(st.moyen, "ok");
      if (!r || !r.ok) { st.step = 1; st.error = (r && r.err) || "Erreur inattendue."; A.commit(); return; }
      st.step = 4; st.result = r; st.doneHtml = opts.done ? opts.done(r) : `<div class="notice ok">Paiement confirmé et activé.</div>`;
      A.commit();
    }, 1200);
  };

  /* Hors ligne : explique ce qui reste possible (tests, appels) au lieu d'ouvrir un parcours voué à l'échec */
  A.offline = (titre) => A.modal(() => `<div class="sheet-head"><h2>${esc(titre || "Connexion requise")}</h2></div>
    <p class="muted">Vous êtes hors ligne. Réessayez au retour du réseau. Aucun montant n'a été débité.</p>
    <ul class="facts"><li>${A.svg("clipboard")}Les tests restent disponibles (synchronisés plus tard)</li><li>${A.svg("phone")}Le centre d'écoute et les numéros d'urgence restent joignables</li></ul>
    <div class="modal-actions"><button class="btn primary" data-a="close">J'ai compris</button></div>`, { cls: "sheet" });

  /* ---------- Reçu (aperçu + « PDF » via impression) ---------- */
  A.receiptHtml = (a, p) => `<div class="receipt">
    <div class="between"><div class="brand"><img src="logo-yodan.png?v=1" alt="YODAN" style="height:44px"><span><strong>LAMIFI</strong><small>Abidjan (fictif)</small></span></div><div class="right"><strong>Reçu ${esc(p.recu)}</strong><br><small>${L.fmtDT(p.at)}</small></div></div>
    <hr><p><strong>Client :</strong> ${esc(a.prenom)} ${esc(a.nom)}</p>
    <table class="table"><thead><tr><th>Désignation</th><th class="right">Montant</th></tr></thead><tbody><tr><td>${esc(p.libelle)}</td><td class="right">${L.money(p.montant)}</td></tr></tbody>
    <tfoot><tr><th>Total payé (XOF)</th><th class="right">${L.money(p.montant)}</th></tr></tfoot></table>
    <p class="small muted">Moyen : ${p.moyen === "carte" ? "Carte bancaire" : "Mobile Money"} (simulé) · Document fictif généré par la maquette.</p></div>`;
  A.act.receipt = (d) => {
    const a = A.acc(), p = a.purchases.find((x) => x.id === d.id);
    if (!p) return;
    A.modal(() => `${A.receiptHtml(a, p)}<div class="modal-actions"><button class="btn ghost" data-a="close">Fermer</button><button class="btn primary" data-a="print-receipt" data-id="${p.id}">Télécharger le PDF</button></div>`);
  };
  A.act["print-receipt"] = (d) => { const a = A.acc(); A.printHtml(A.receiptHtml(a, a.purchases.find((x) => x.id === d.id))); };

  /* ======================= Urgence (modale prioritaire, fonctionne hors ligne) ======================= */
  A.urgence = (contexte) => {
    A.modal(() => `<div class="urg-modal">
      <h2>Vous n'êtes pas seul(e)</h2>
      <p>Merci d'avoir répondu avec sincérité. Ce que vous ressentez compte, et de l'aide est disponible <strong>maintenant</strong>, à toute heure.</p>
      <div class="urg-nums">${L.URGENCES.filter((u) => u.national).map((u) => `<button type="button" class="urg-call" data-a="call" data-num="${esc(u.numero)}" data-label="${esc(u.label)}"><strong class="${u.numero.length > 6 ? "long" : ""}">${esc(u.numero)}</strong><span>${esc(u.label)}</span></button>`).join("")}</div>
      <p class="small">Ce message s'affiche directement sur votre appareil, même sans connexion. <strong>Aucune information n'est transmise à votre employeur.</strong></p>
      <div class="modal-actions"><button class="btn ghost" data-a="go" data-r="urgences">Voir l'annuaire et les conseils</button><button class="btn ghost" data-a="go" data-r="praticiens">Prendre un rendez-vous</button><button class="btn primary" data-a="close">${contexte === "passation" ? "Continuer le test" : "Fermer"}</button></div></div>`, { alert: true, cls: "urg", sticky: true });
  };
  A.act.call = (d) => A.toast(`Appel simulé vers ${d.num} (${d.label}). Sur mobile, le composeur s'ouvre directement.`);

  /* ======================= Tiroir « Maquette » (hors interface patient) ======================= */
  /*
   * Un seul point d'entrée discret, en bas à gauche, pour tout ce qui relève de la démonstration :
   * compte affiché, horloge simulée, réseau, PC / mobile, simulations propres à l'écran courant
   * et messages envoyés par LAMIFI (e-mail / SMS / WhatsApp / push, tous fictifs).
   */
  const MAIL_TABS = [["email", "E-mails"], ["sms", "SMS"], ["whatsapp", "WhatsApp"], ["push", "Push"]];
  const nowLabel = () => L.fmtJour(S.now) + " · " + L.fmtT(S.now);
  function simPanel() {
    const cur = S.session ? S.session.email : "";
    const opts = [["", "Visiteur (non connecté)"]].concat(Object.values(S.accounts).filter((a) => a.verified).map((a) => [a.email, `${a.prenom} ${a.nom}${a.email === L.DEMO.email ? " — patiente démo" : a.email === L.DEMO.proche ? " — proche" : ""}`]));
    const t = window.LAMIFI_TESTS && window.LAMIFI_TESTS.last;
    return `
      <section><h4>Compte affiché</h4><select data-c="sim-account" aria-label="Compte affiché">${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
        <small class="muted">Mot de passe des comptes démo : <code>${esc(L.DEMO.pwd)}</code> · code cadeau : <code>${esc(L.fmtGift(L.DEMO.giftCode))}</code></small></section>
      <section><h4>Date simulée</h4><div class="between"><strong id="sim-now">${nowLabel()}</strong></div>
        <div class="row wrap"><button type="button" class="sim" data-a="sim-time" data-step="h">+1 h</button><button type="button" class="sim" data-a="sim-time" data-step="d">+1 jour</button><button type="button" class="sim" data-a="sim-reset">Réinitialiser</button></div>
        <form data-f="sim-goto" class="sim-goto"><label class="sr-only" for="sim-dt">Aller à une date et une heure</label><input id="sim-dt" type="datetime-local" name="t" value="${ui.simDt || new Date(S.now).toISOString().slice(0, 16)}" min="${new Date(L.START).toISOString().slice(0, 16)}" max="${new Date(L.START + L.SAUT_MAX_JOURS * L.D).toISOString().slice(0, 16)}" step="60" data-c="sim-dt" required><button class="sim">Aller</button></form>
        <small class="muted">Heure d'Abidjan (GMT). Revenir en arrière régénère les données de démo.</small></section>
      <section><h4>Appareil et réseau</h4><div class="row wrap">
        <div class="seg-toggle small" role="group" aria-label="Affichage">${[["pc", "PC"], ["mobile", "Mobile"]].map(([k, l]) => `<button type="button" class="${ui.device === k ? "on" : ""}" aria-pressed="${ui.device === k}" data-a="sim-device" data-device="${k}">${l}</button>`).join("")}</div>
        <button type="button" class="sim ${S.online ? "" : "on"}" data-a="sim-net" aria-pressed="${!S.online}">${S.online ? "En ligne — couper le réseau" : "Hors ligne — rétablir"}</button></div></section>
      <section><h4>Sur cet écran</h4>${A._ctx.length ? `<div class="sim-list">${A._ctx.join("")}</div>` : '<p class="muted small">Rien de particulier à simuler ici.</p>'}</section>
      ${t ? `<section><h4>Tests de cohérence</h4><p class="${t.ko ? "err" : "ok-txt"}"><strong>${t.ok} OK / ${t.ko} KO</strong></p>${t.ko ? `<ul class="small">${t.details.filter((r) => !r.ok).map((r) => `<li>${esc(r.name)} — ${esc(r.err)}</li>`).join("")}</ul>` : ""}</section>` : ""}`;
  }
  function mailPanel() {
    const list = S.outbox.filter((m) => m.channel === ui.mailTab);
    return `<div class="tabs small">${MAIL_TABS.map(([k, l]) => { const n = S.outbox.filter((m) => m.channel === k && !m.read).length; return `<button type="button" class="${ui.mailTab === k ? "on" : ""}" data-a="mail-tab" data-tab="${k}">${l}${n ? ` (${n})` : ""}</button>`; }).join("")}</div>
      ${ui.mailTab === "push" ? '<div class="lockscreen"><div class="ls-time">' + L.fmtT(S.now) + '</div>' : ""}
      <div class="mail-list">${list.length ? list.slice(0, 60).map((m) => `<div class="mail-item ${m.read ? "" : "unread"} ${ui.mailTab}" data-a="mail-read" data-id="${m.id}">
        <div class="between"><strong>${esc(m.subject || (m.channel === "push" ? "LAMIFI" : m.channel.toUpperCase()))}</strong><small>${L.fmtDT(m.at)}${m.deferred ? " · différé" : ""}</small></div>
        <small class="muted">À : ${esc(m.channel === "email" ? m.to : L.maskNum(m.to || "+2250000000000"))}</small>
        <div class="mail-body">${esc(m.body).replace(/\n/g, "<br>")}</div></div>`).join("") : `<p class="empty">Aucun message.</p>`}</div>
      ${ui.mailTab === "push" ? "</div>" : ""}
      ${S.queue.length ? `<p class="small muted">${S.queue.length} message(s) en attente de la fin des heures de silence.</p>` : ""}
      <button type="button" class="link small" data-a="mail-allread">Tout marquer comme lu</button>`;
  }
  function renderSim() {
    const el = document.getElementById("sim");
    if (!el) return;
    const unread = S.outbox.filter((m) => !m.read).length;
    if (!ui.simOpen) { el.innerHTML = `<button type="button" class="sim-fab" data-a="sim-open" title="Outils de la maquette (données fictives)"><span aria-hidden="true">⚙</span><span class="sim-fab-txt">Maquette</span>${unread ? `<span class="badge-count" aria-label="${unread} message(s) non lu(s)">${unread}</span>` : ""}</button>`; return; }
    el.innerHTML = `<div class="sim-drawer" role="dialog" aria-label="Outils de la maquette">
      <div class="sim-head"><div><strong>Maquette</strong><small>Données 100 % fictives · hors interface patient</small></div><button type="button" class="icon-btn" data-a="sim-close" aria-label="Fermer">✕</button></div>
      <div class="seg-toggle sim-tabs">${[["sim", "Simulation"], ["mail", `Messages${unread ? ` (${unread})` : ""}`]].map(([k, l]) => `<button type="button" class="${ui.simTab === k ? "on" : ""}" data-a="sim-tab" data-tab="${k}">${l}</button>`).join("")}</div>
      <div class="sim-body">${ui.simTab === "mail" ? mailPanel() : simPanel()}</div></div>`;
  }
  A.renderSim = renderSim;
  A.act["sim-open"] = (d) => { ui.simOpen = true; if (d && d.tab) ui.simTab = d.tab; renderSim(); };
  A.act["open-mail"] = (d) => { ui.simOpen = true; ui.simTab = "mail"; if (d && d.tab) ui.mailTab = d.tab; renderSim(); };
  A.act["sim-close"] = () => { ui.simOpen = false; renderSim(); };
  A.act["sim-tab"] = (d) => { ui.simTab = d.tab; renderSim(); };
  A.act["mail-tab"] = (d) => { ui.mailTab = d.tab; renderSim(); };
  A.act["mail-read"] = (d) => { const m = S.outbox.find((x) => x.id === d.id); if (m) m.read = true; A.save(); renderSim(); };
  A.act["mail-allread"] = () => { S.outbox.forEach((m) => { m.read = true; }); A.save(); renderSim(); };
  A.change["sim-account"] = (el) => {
    const v = el.value;
    S.session = v ? { email: v, since: S.now } : null;
    ui.route = "accueil"; ui.params = {}; ui.modal = null; ui.locked = false; ui.pub = { route: "login" };
    A.commit();
  };
  A.act["sim-time"] = (d) => { L.advance(S, d.step === "d" ? L.D : L.H); A.commit(); };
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
  A.act["sim-net"] = () => {
    S.online = !S.online;
    if (S.online) { const a = A.acc(); const n = a ? L.sync(S, a, S.now) : 0; A.toast(n ? `Connexion rétablie : ${n} résultat(s) synchronisé(s).` : "Connexion rétablie."); } else A.toast("Hors ligne : tests, centre d'écoute et urgences restent disponibles.", "warn");
    A.commit();
  };
  A.act["sim-device"] = (d) => { ui.device = d.device === "mobile" ? "mobile" : "pc"; A.render(); };

  function renderToasts() {
    const el = document.getElementById("toasts");
    el.innerHTML = ui.toasts.map((t) => `<div class="toast ${t.kind}" role="status">${esc(t.msg)}</div>`).join("");
  }

  /* ======================= Événements (délégation) ======================= */
  A.act.go = (d) => {
    if (d.r === "urgences" && !A.acc()) return A.act.pub({ r: "urgences" });
    const params = {};
    Object.keys(d).forEach((k) => { if (k !== "a" && k !== "r") params[k] = d[k]; });
    A.go(d.r, params);
  };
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
    document.addEventListener("input", (ev) => { const el = ev.target.closest("[data-c]"); if (el && el.dataset.live !== "change" && (el.tagName === "INPUT" || el.tagName === "TEXTAREA") && el.type !== "radio" && el.type !== "checkbox") onChange(ev); });
    document.addEventListener("keydown", (ev) => { ui.lastActivity = Date.now(); if (ev.key === "Escape") { if (ui.simOpen) A.act["sim-close"](); else if (ui.modal && !ui.modal.sticky) A.closeModal(); } });
  }

  /* ======================= Horloge (temps réel + sauts) ======================= */
  function startClock() {
    let lastMinute = Math.floor(S.now / L.MIN), saveCount = 0;
    setInterval(() => {
      const before = A.unreadNotifs(), outBefore = S.outbox.length;
      L.advance(S, 1000);
      const nl = document.getElementById("sim-now"); if (nl) nl.textContent = nowLabel();
      document.querySelectorAll("[data-until]").forEach((el) => { const left = Number(el.dataset.until) - S.now; el.textContent = left > 0 ? `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}` : "expiré"; });
      const rs = document.querySelector("[data-countdown-resend]");
      if (rs && S.otp) { const left = Math.max(0, L.CONFIG.otp.renvoiSec - Math.floor((Date.now() - S.otp.realSentAt) / 1000)); rs.disabled = left > 0; rs.textContent = left > 0 ? `Renvoyer le code (${left} s)` : "Renvoyer le code"; }
      const m = Math.floor(S.now / L.MIN);
      const busy = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      if ((m !== lastMinute || A.unreadNotifs() !== before || S.outbox.length !== outBefore) && !busy && !ui.modal) A.render();
      else if (S.outbox.length !== outBefore) renderSim();
      if (A.unreadNotifs() > before) { const a = A.acc(); if (a) A.toast("🔔 " + a.notifs[0].title, "info"); }
      lastMinute = m;
      if (A.acc() && !ui.locked && Date.now() - ui.lastActivity > L.CONFIG.inactiviteMin * L.MIN) { ui.locked = true; ui.modal = null; A.render(); }
      if (++saveCount % 10 === 0) A.save();
    }, 1000);
  }

  /* ======================= Démarrage ======================= */
  A.boot = () => {
    try { const raw = localStorage.getItem(STORE); if (raw) { const s = JSON.parse(raw); if (s && s.v === 1) S = s; } } catch (e) { S = null; }
    if (!S) S = L.seed();
    const qs = new URLSearchParams(location.search);
    if (qs.get("demo") === "1" && !S.session) S.session = { email: L.DEMO.email, since: S.now };
    if (window.matchMedia && window.matchMedia("(max-width: 760px)").matches) ui.device = "mobile";
    wireEvents(); A.render(); startClock();
  };
})(window.LAMIFI);
