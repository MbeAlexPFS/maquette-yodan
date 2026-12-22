/* Maquette Lonaci v4 — écran ④ Connexion du back-office (demande du 22/12/2026) :
   - « Mot de passe oublié » : adresse e-mail → code à 6 chiffres reçu par e-mail (OTP) → nouveau mot de passe ;
   - e-mail d'invitation envoyé à la création d'un compte psychologue → lien unique (72 h) → choix du mot de passe ;
   - une BOÎTE MAIL FICTIVE (outil de la maquette, ouverte depuis la barre, JAMAIS dans l'écran) montre ce que reçoivent les personnes.
   Règle (CLAUDE.md §9) : l'écran ④ est identique au produit final, sans aucun élément de démo.
   Reprend l'écran de connexion et l'écran « Code de connexion » de l'application (admin/login, admin/login-code).
   Données 100 % FICTIVES : comptes en @exemple.test, mot de passe de démonstration commun, codes et liens générés dans le navigateur.
   En production : codes et jetons stockés seulement sous forme d'EMPREINTE (hash), mots de passe hachés (bcrypt / argon2),
   rien de tout cela dans le journal (règle 4.1.4). Ici, la maquette garde tout en mémoire pour pouvoir le montrer. */
(function () {
  'use strict';
  const P = window.PJR, D = P.dash;
  const $ = (s) => document.querySelector(s);
  const esc = D.esc;
  const MIN = 6e4, HOUR = 36e5;
  const pad = (n) => String(n).padStart(2, '0');
  const fmtDT = (d) => pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  const fmtT = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
  const user = (id) => D.USERS.find((u) => u.id === id);
  const byEmail = (email) => D.USERS.find((u) => u.email.toLowerCase() === String(email || '').trim().toLowerCase());
  const fail = (err) => ({ err });

  /* ---------- Paramètres (alignés sur l'application : App\Support\TwoFactor) ---------- */
  const OTP_MINUTES = 10, MAX_ATTEMPTS = 5, RESEND_SECONDS = 60;
  const RESET_WINDOW_MINUTES = 15; // après un code juste : temps laissé pour choisir le nouveau mot de passe
  const INVITE_HOURS = 72;
  const PWD_MIN = 8; // décision du 22/12 : 8 caractères + majuscule + minuscule + chiffre + caractère spécial
  /** Règles du mot de passe (une seule liste pour l'écran, la vérification et les tests). */
  const PWD_RULES = [
    ['len', 'Au moins ' + PWD_MIN + ' caractères', (p) => p.length >= PWD_MIN],
    ['upper', 'Une lettre majuscule', (p) => /[A-ZÀ-ÖØ-Þ]/.test(p)],
    ['lower', 'Une lettre minuscule', (p) => /[a-zß-öø-ÿ]/.test(p)],
    ['digit', 'Un chiffre', (p) => /\d/.test(p)],
    ['special', 'Un caractère spécial (ex. ! ? - _ @ #)', (p) => /[^A-Za-zÀ-ÖØ-öø-ÿ0-9\s]/.test(p)],
  ];
  const DEMO_PWD = 'Maquette-2026';
  /** Décision du 22/12 : la règle ne touche PAS les mots de passe déjà en base. Serge B. garde un ancien mot de passe
   *  (8 caractères, sans majuscule ni caractère spécial) : il se connecte normalement, sans changement imposé. */
  const LEGACY = { 4: 'ancien2024' }; // mot de passe FICTIF commun aux comptes de démonstration
  const BASE_URL = 'https://jeu-responsable.exemple.test';

  /* ---------- État privé (sauvegardé / restauré par le bac à sable des tests) ---------- */
  let S = null, skew = 0, seq = 0;
  const t = (at) => (at ? new Date(at) : new Date(+D.now() + skew));
  const digits6 = () => { const v = new Uint32Array(1); window.crypto.getRandomValues(v); return String(v[0] % 1e6).padStart(6, '0'); };
  const token = (n) => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; const v = new Uint32Array(n); window.crypto.getRandomValues(v); return Array.from(v, (x) => A[x % A.length]).join(''); };
  function init() {
    S = { pwd: {}, sessions: {}, mails: [], invites: {}, mfa: null, reset: null, ui: { step: 'login', email: '', err: '', flash: '', mailId: null, invite: null } };
    D.USERS.forEach((u) => { if (!u.pendingInvite) S.pwd[u.id] = LEGACY[u.id] || DEMO_PWD; S.sessions[u.id] = 0; });
  }
  const journal = (at, action, who, o) => P.journal.push(at, action, Object.assign({ who }, o || {}));

  /* ---------- Boîte mail fictive : ce qui part réellement (jamais de donnée de santé, jamais de mot de passe) ---------- */
  const MAIL_FRAME = (inner) => '<div class="mail-paper">' + inner + '</div>';
  function sendMail(at, to, kind, subject, body, extra) {
    const m = Object.assign({ id: ++seq, at: new Date(at), to, kind, subject, body }, extra || {});
    S.mails.push(m);
    const n = document.getElementById('mock-mail-n'); if (n) n.textContent = S.mails.length; // compteur de la barre de la maquette
    return m;
  }
  const MAIL = {
    mfa: (code) => ['Votre code de connexion', MAIL_FRAME('<p>Voici votre code de connexion à l\'administration Jouons responsable :</p><p class="mail-code">' + code + '</p><p class="mail-small">Il est valable ' + OTP_MINUTES + ' minutes et ne peut servir qu\'une fois.</p><p class="mail-small">Si vous n\'êtes pas à l\'origine de cette demande, ignorez ce message et changez votre mot de passe.</p>')],
    reset: (code) => ['Réinitialisation de votre mot de passe', MAIL_FRAME('<p>Vous avez demandé à réinitialiser le mot de passe de votre compte Jouons responsable. Voici votre code :</p><p class="mail-code">' + code + '</p><p class="mail-small">Il est valable ' + OTP_MINUTES + ' minutes et ne peut servir qu\'une fois.</p><p class="mail-small">Si vous n\'êtes pas à l\'origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.</p>')],
    resetDone: (at) => ['Votre mot de passe a été modifié', MAIL_FRAME('<p>Le mot de passe de votre compte Jouons responsable a été modifié le ' + fmtDT(at) + '. Vous avez été déconnecté(e) de tous vos appareils.</p><p class="mail-small">Si ce n\'est pas vous, prévenez immédiatement l\'équipe YODAN.</p>')],
    invite: (u, link, exp) => ['Invitation : votre compte psychologue Jouons responsable', MAIL_FRAME('<p>Bonjour ' + esc(u.name) + ',</p><p>L\'équipe YODAN vous a créé un compte <b>psychologue</b> sur l\'administration Jouons responsable. Pour l\'activer, choisissez votre mot de passe :</p>' +
      '<p><button type="button" class="mail-btn" data-invite-link="' + esc(link) + '">Activer mon compte</button></p>' +
      '<p class="mail-small">Ce lien est valable jusqu\'au ' + fmtDT(exp) + ' (' + INVITE_HOURS + ' h) et ne sert qu\'une fois. Ensuite, chaque connexion vous demandera un code reçu par e-mail.</p>' +
      '<p class="mail-small">Si vous n\'attendiez pas cette invitation, ignorez ce message.</p>')],
  };

  /* ------------------------------------------------------------------
   * Règles (utilisées par l'écran et par tests.js). Succès : { ok: true, … } ; refus : { err: 'message' }.
   * ------------------------------------------------------------------ */
  const pwdError = (p1, p2, old) => {
    const miss = PWD_RULES.filter((r) => !r[2](String(p1 || '')));
    if (miss.length) return 'Mot de passe trop faible. Il manque : ' + miss.map((r) => r[1].replace(/ \(.*\)/, '').toLowerCase()).join(', ') + '.';
    if (p1 !== p2) return 'Les deux mots de passe ne sont pas identiques.';
    if (old && p1 === old) return 'Le nouveau mot de passe doit être différent de l\'ancien.';
    return '';
  };
  const canLogin = (u) => !!u && u.active && !u.pendingInvite && !!S.pwd[u.id];

  /** Connexion, étape 1 : même message pour une adresse inconnue, un mauvais mot de passe, un compte désactivé ou pas encore activé. */
  function login(email, pwd, at) {
    const u = byEmail(email);
    if (!canLogin(u) || S.pwd[u.id] !== pwd) return fail('Identifiants incorrects.');
    at = t(at);
    const code = digits6();
    S.mfa = { uid: u.id, code, expiresAt: new Date(+at + OTP_MINUTES * MIN), attempts: 0, sentAt: at };
    const m = MAIL.mfa(code); sendMail(at, u.email, 'mfa', m[0], m[1], { code });
    return { ok: true };
  }
  /** Connexion, étape 2 : code reçu par e-mail (double vérification, inchangée). */
  function verifyLoginCode(code, at) {
    const c = S.mfa; at = t(at);
    if (!c) return fail('Session expirée : reconnectez-vous.');
    if (+at > +c.expiresAt || c.attempts >= MAX_ATTEMPTS) return fail('Code invalide ou expiré. Après ' + MAX_ATTEMPTS + ' essais, demandez un nouveau code.');
    if (String(code).trim() !== c.code) { c.attempts++; return fail('Code invalide ou expiré. Après ' + MAX_ATTEMPTS + ' essais, demandez un nouveau code.'); }
    S.mfa = null;
    journal(at, 'auth.login_mfa', c.uid);
    return { ok: true, user: user(c.uid) };
  }
  function resendLoginCode(at) {
    const c = S.mfa; at = t(at);
    if (!c) return fail('Session expirée : reconnectez-vous.');
    const wait = RESEND_SECONDS - Math.floor((at - c.sentAt) / 1000);
    if (wait > 0) return fail('Patientez ' + wait + ' s avant de demander un nouveau code.');
    return login(user(c.uid).email, S.pwd[c.uid], at);
  }

  /** Mot de passe oublié, étape 1. La réponse est TOUJOURS la même (on ne révèle pas si l'adresse a un compte).
   *  Un code ne part que vers un compte actif et déjà activé. */
  function requestReset(email, at) {
    at = t(at);
    const clean = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return fail('Adresse e-mail invalide.');
    const prev = S.reset && S.reset.email === clean ? S.reset : null;
    if (prev) { const wait = RESEND_SECONDS - Math.floor((at - prev.sentAt) / 1000); if (wait > 0) return fail('Patientez ' + wait + ' s avant de demander un nouveau code.'); }
    const u = byEmail(clean);
    S.reset = { email: clean, uid: canLogin(u) ? u.id : null, code: null, expiresAt: new Date(+at + OTP_MINUTES * MIN), attempts: 0, sentAt: at, verifiedUntil: null };
    if (S.reset.uid) {
      S.reset.code = digits6(); // un nouveau code annule le précédent
      const m = MAIL.reset(S.reset.code); sendMail(at, u.email, 'reset', m[0], m[1], { code: S.reset.code });
      journal(at, 'auth.password_reset_request', u.id, { target: u.id });
    }
    return { ok: true, message: 'Si un compte actif correspond à cette adresse, un code à 6 chiffres vient d\'y être envoyé. Il est valable ' + OTP_MINUTES + ' minutes.' };
  }
  /** Mot de passe oublié, étape 2 : vérification du code (5 essais, 10 minutes, usage unique). */
  function verifyResetCode(code, at) {
    const r = S.reset; at = t(at);
    const bad = 'Code invalide ou expiré. Après ' + MAX_ATTEMPTS + ' essais, demandez un nouveau code.';
    if (!r) return fail('Recommencez la demande.');
    if (+at > +r.expiresAt || r.attempts >= MAX_ATTEMPTS || !r.code) { if (!r.code) r.attempts++; return fail(bad); }
    if (String(code).trim() !== r.code) { r.attempts++; return fail(bad); }
    r.code = null; // usage unique
    r.verifiedUntil = new Date(+at + RESET_WINDOW_MINUTES * MIN);
    return { ok: true };
  }
  /** Mot de passe oublié, étape 3 : nouveau mot de passe. Déconnecte tous les appareils et prévient par e-mail. */
  function setNewPassword(p1, p2, at) {
    const r = S.reset; at = t(at);
    if (!r || !r.verifiedUntil || +at > +r.verifiedUntil) return fail('Délai dépassé : recommencez la demande de code.');
    const u = user(r.uid);
    if (!canLogin(u)) return fail('Compte indisponible.');
    const e = pwdError(p1, p2, S.pwd[u.id]); if (e) return fail(e);
    S.pwd[u.id] = p1;
    S.sessions[u.id]++; // sessions ouvertes et « Se souvenir de moi » révoqués
    if (S.mfa && S.mfa.uid === u.id) S.mfa = null;
    S.reset = null;
    const m = MAIL.resetDone(at); sendMail(at, u.email, 'reset_done', m[0], m[1]);
    journal(at, 'auth.password_reset', u.id, { target: u.id });
    return { ok: true, user: u };
  }

  /** Invitation : nouveau lien unique (72 h). Un nouvel envoi remplace le précédent. Appelée par circuit.js (création, renvoi). */
  function sendInvite(u, at) {
    at = t(at);
    const tok = token(32), exp = new Date(+at + INVITE_HOURS * HOUR);
    S.invites[u.id] = { token: tok, expiresAt: exp, usedAt: null };
    u.inviteExpiresAt = exp;
    const link = BASE_URL + '/invitation/' + tok;
    const m = MAIL.invite(u, link, exp);
    return { ok: true, mail: sendMail(at, u.email, 'invite', m[0], m[1], { link }) };
  }
  const inviteOf = (link) => { const tok = String(link || '').split('/').pop(); const uid = Object.keys(S.invites).find((k) => S.invites[k].token === tok); return uid ? { uid: +uid, inv: S.invites[uid] } : null; };
  /** Ouverture du lien de l'invitation : refusé s'il a expiré, déjà servi, été remplacé, ou si le compte est désactivé. */
  function openInvite(link, at) {
    at = t(at);
    const x = inviteOf(link), u = x && user(x.uid);
    if (!x || x.inv.usedAt || +at > +x.inv.expiresAt || !u || !u.active || !u.pendingInvite) return fail('Ce lien d\'invitation n\'est plus valable : il a expiré, a déjà servi ou a été remplacé par un nouvel envoi. Demandez à l\'équipe YODAN de vous renvoyer une invitation.');
    return { ok: true, user: u };
  }
  /** Activation : la personne choisit son mot de passe ; le lien ne sert plus. Elle se connecte ensuite normalement (avec le code e-mail). */
  function activate(link, p1, p2, at) {
    at = t(at);
    const o = openInvite(link, at); if (o.err) return o;
    const e = pwdError(p1, p2); if (e) return fail(e);
    const x = inviteOf(link), u = o.user;
    S.pwd[u.id] = p1; S.sessions[u.id] = S.sessions[u.id] || 0;
    x.inv.usedAt = at; u.pendingInvite = false;
    journal(at, 'account.activate', u.id, { target: u.id });
    return { ok: true, user: u };
  }

  /* ------------------------------------------------------------------
   * Écran ④
   * ------------------------------------------------------------------ */
  const ui = () => S.ui;
  const field = (id, label, type, extra) => '<label class="a-field" for="' + id + '">' + label + '<input id="' + id + '" type="' + type + '" ' + (extra || '') + '></label>';
  const msgs = () => (ui().flash ? '<p class="a-flash" role="status">' + esc(ui().flash) + '</p>' : '') + (ui().err ? '<p class="a-err" role="alert">' + esc(ui().err) + '</p>' : '');
  const codeField = (label) => '<label class="a-field" for="a-code">' + label + '<input id="a-code" class="a-code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" placeholder="••••••"></label>';
  const pwdRules = '<ul class="a-rules" id="a-rules" aria-live="polite">' + PWD_RULES.map((r) => '<li data-rule="' + r[0] + '">' + r[1] + '</li>').join('') + '<li class="a-rule-note">Différent de l\'ancien mot de passe</li></ul>';
  /** Coche les règles au fil de la saisie (aide visuelle ; la vérification reste faite à l'envoi). */
  function liveRules() {
    const i = $('#a-p1'); if (!i) return;
    PWD_RULES.forEach((r) => { const li = $('#a-rules [data-rule="' + r[0] + '"]'); if (li) li.classList.toggle('ok', r[2](i.value)); });
  }
  const VIEWS = {
    login: () => '<h2>Connexion</h2><p class="a-sub">Accédez à toutes les réponses du questionnaire</p>' + msgs() +
      '<form id="a-form" data-act="login" novalidate>' + field('a-email', 'Adresse email', 'email', 'autocomplete="email" placeholder="vous@exemple.com" value="' + esc(ui().email) + '"') +
      '<div class="a-pwd-row">' + field('a-pwd', 'Mot de passe', 'password', 'autocomplete="current-password" placeholder="••••••••"') +
      '<button type="button" class="a-link a-forgot" data-a="forgot">Mot de passe oublié ?</button></div>' +
      '<label class="a-check"><input type="checkbox"> <span>Se souvenir de moi pendant 1 mois<small>Uniquement sur un appareil personnel, jamais sur un poste partagé.</small></span></label>' +
      '<button type="submit" class="a-btn">Se connecter</button></form>',
    mfa: () => '<h2>Code de connexion</h2><p class="a-sub">Un code à 6 chiffres vient d\'être envoyé à votre adresse e-mail. Il est valable ' + OTP_MINUTES + ' minutes.</p>' + msgs() +
      '<form id="a-form" data-act="mfa" novalidate>' + codeField('Code reçu par e-mail') + '<button type="submit" class="a-btn">Valider</button></form>' +
      '<div class="a-foot"><button type="button" class="a-link strong" data-a="mfa-resend">Renvoyer un code</button><button type="button" class="a-link" data-a="back">Retour</button></div>',
    forgot: () => '<h2>Mot de passe oublié</h2><p class="a-sub">Indiquez l\'adresse e-mail de votre compte. Vous recevrez un code à 6 chiffres pour choisir un nouveau mot de passe.</p>' + msgs() +
      '<form id="a-form" data-act="forgot" novalidate>' + field('a-email', 'Adresse email', 'email', 'autocomplete="email" placeholder="vous@exemple.com" value="' + esc(ui().email) + '"') +
      '<button type="submit" class="a-btn">Recevoir un code</button></form><div class="a-foot"><span></span><button type="button" class="a-link" data-a="back">Retour à la connexion</button></div>',
    'reset-code': () => '<h2>Vérification</h2><p class="a-sub">Si un compte actif correspond à <b>' + esc(ui().email) + '</b>, un code à 6 chiffres vient d\'y être envoyé. Il est valable ' + OTP_MINUTES + ' minutes.</p>' + msgs() +
      '<form id="a-form" data-act="reset-code" novalidate>' + codeField('Code reçu par e-mail') + '<button type="submit" class="a-btn">Valider</button></form>' +
      '<div class="a-foot"><button type="button" class="a-link strong" data-a="reset-resend">Renvoyer un code</button><button type="button" class="a-link" data-a="forgot">Changer d\'adresse</button></div>' +
      '<p class="a-hint">Rien reçu ? Vérifiez le courrier indésirable. Si votre compte n\'est pas encore activé, utilisez le lien de votre e-mail d\'invitation.</p>',
    'reset-new': () => '<h2>Nouveau mot de passe</h2><p class="a-sub">Code vérifié. Choisissez votre nouveau mot de passe.</p>' + msgs() +
      '<form id="a-form" data-act="reset-new" novalidate>' + field('a-p1', 'Nouveau mot de passe', 'password', 'autocomplete="new-password"') + field('a-p2', 'Confirmer le mot de passe', 'password', 'autocomplete="new-password"') + pwdRules +
      '<button type="submit" class="a-btn">Enregistrer le mot de passe</button></form><p class="a-hint">Vous serez déconnecté(e) de tous vos appareils, puis vous vous reconnecterez avec le nouveau mot de passe et le code reçu par e-mail.</p>',
    invite: () => { const u = ui().invite && openInvite(ui().invite.link).user; return '<h2>Activer votre compte</h2><p class="a-sub">Bonjour <b>' + esc(u ? u.name : '') + '</b>, choisissez le mot de passe de votre compte psychologue.</p>' + msgs() +
      '<form id="a-form" data-act="invite" novalidate><label class="a-field">Adresse email<input type="email" value="' + esc(u ? u.email : '') + '" readonly autocomplete="username"></label>' +
      field('a-p1', 'Mot de passe', 'password', 'autocomplete="new-password"') + field('a-p2', 'Confirmer le mot de passe', 'password', 'autocomplete="new-password"') + pwdRules.replace('<li class="a-rule-note">Différent de l\'ancien mot de passe</li>', '') +
      '<button type="submit" class="a-btn">Activer mon compte</button></form><p class="a-hint">Ensuite, chaque connexion vous demandera un code reçu par e-mail.</p>'; },
    'invite-bad': () => '<h2>Lien invalide</h2>' + msgs() + '<button type="button" class="a-btn" data-a="back">Aller à la connexion</button>',
  };
  function go(step, o) { o = o || {}; Object.assign(S.ui, { step, err: o.err || '', flash: o.flash || '' }); render(); }
  function renderMailbox() {
    const list = S.mails.slice().reverse();
    const sel = S.mails.find((m) => m.id === ui().mailId) || null;
    return '<div class="mb-head"><h2 id="mb-title">Boîte mail fictive</h2><span class="mb-badge">Outil de la maquette</span></div>' +
      '<p class="mb-sub">Ce que reçoivent les personnes. Dans l\'application, ces e-mails partent par le service d\'envoi déjà utilisé pour les codes de connexion.</p>' +
      (list.length ? '<ul class="mb-list">' + list.slice(0, 10).map((m) => '<li><button type="button" class="mb-item' + (sel && sel.id === m.id ? ' on' : '') + '" data-mail="' + m.id + '" aria-pressed="' + (sel && sel.id === m.id) + '"><b>' + esc(m.subject) + '</b><span>À : ' + esc(m.to) + ' · ' + fmtT(m.at) + '</span></button></li>').join('') + '</ul>'
        : '<p class="mb-empty">Aucun e-mail pour le moment. Essayez « Mot de passe oublié ? », une connexion, ou créez un psychologue (écran ③, onglet Psychologues, profil Admin YODAN).</p>') +
      (sel ? '<article class="mb-read" aria-label="E-mail ouvert"><p class="mb-meta"><b>' + esc(sel.subject) + '</b><br>De : Jouons responsable &lt;ne-pas-repondre@jeu-responsable.exemple.test&gt;<br>À : ' + esc(sel.to) + ' · ' + fmtDT(sel.at) + '</p>' + sel.body +
        (sel.code && $('#a-code') && P.state.screen === 'login' ? '<button type="button" class="mb-use" data-use-code="' + sel.code + '">Saisir ce code dans l\'écran ④</button>' : '') + '</article>' : '');
  }
  function render() {
    $('#auth-card').innerHTML = '<img src="logo.jpg" alt="Jouons responsable" class="a-logo">' + VIEWS[ui().step]();
    renderBox();
    const first = $('#auth-card input:not([readonly])'); if (first && P.state.screen === 'login') first.focus({ preventScroll: true });
  }
  /** Boîte mail : fenêtre de la maquette, ouverte depuis la barre ; le compteur de la barre suit les envois. */
  const mdlg = $('#mail-dlg');
  function renderBox() { $('#mailbox').innerHTML = renderMailbox(); $('#mock-mail-n').textContent = S.mails.length; }
  function openBox(id) { if (id) S.ui.mailId = id; else if (!S.ui.mailId) { const m = S.mails[S.mails.length - 1]; S.ui.mailId = m ? m.id : null; } renderBox(); if (!mdlg.open) mdlg.showModal(); }
  const closeBox = () => { if (mdlg.open) mdlg.close(); };
  function showMail(id) { openBox(id); }

  /** Connexion réussie : la maquette bascule l'écran ③ sur le profil du compte connecté. */
  const ROLE_OF = { admin: 'yodan', psy: 'psy', lonaci: 'lonaci' };
  function enter(u) {
    go('login', { flash: '' }); S.ui.email = '';
    P.setRole(ROLE_OF[u.role], u.role === 'psy' ? u.id : null);
    P.go('dash');
  }

  function onSubmit(e) {
    e.preventDefault();
    const v = (id) => { const el = $('#' + id); return el ? el.value : ''; };
    const act = e.target.dataset.act;
    let res;
    if (act === 'login') { S.ui.email = v('a-email'); res = login(v('a-email'), v('a-pwd')); if (res.ok) go('mfa'); }
    else if (act === 'mfa') { res = verifyLoginCode(v('a-code')); if (res.ok) return enter(res.user); }
    else if (act === 'forgot') { S.ui.email = v('a-email').trim(); res = requestReset(v('a-email')); if (res.ok) { go('reset-code'); selectLast(); } }
    else if (act === 'reset-code') { res = verifyResetCode(v('a-code')); if (res.ok) go('reset-new'); }
    else if (act === 'reset-new') { res = setNewPassword(v('a-p1'), v('a-p2')); if (res.ok) { S.ui.email = res.user.email; go('login', { flash: 'Mot de passe modifié. Connectez-vous avec votre nouveau mot de passe ; un e-mail de confirmation vous a été envoyé.' }); selectLast(); } }
    else if (act === 'invite') { res = activate(S.ui.invite.link, v('a-p1'), v('a-p2')); if (res.ok) { S.ui.email = res.user.email; S.ui.invite = null; go('login', { flash: 'Compte activé. Connectez-vous : un code vous sera envoyé par e-mail.' }); } }
    if (res && res.err) { S.ui.err = res.err; S.ui.flash = ''; render(); }
    else if (act === 'login' || act === 'mfa') selectLast();
    P.refreshNotes();
  }
  /** Ouvre dans la boîte fictive le dernier e-mail reçu (confort de démonstration). */
  function selectLast() { const m = S.mails[S.mails.length - 1]; if (m) S.ui.mailId = m.id; renderBox(); }

  function onClick(e) {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'forgot') go('forgot');
    else if (a === 'back') { S.mfa = null; go('login'); }
    else if (a === 'mfa-resend') { const r = resendLoginCode(); if (r.err) { S.ui.err = r.err; render(); } else { go('mfa', { flash: 'Un nouveau code vient d\'être envoyé.' }); selectLast(); } }
    else if (a === 'reset-resend') { const r = requestReset(S.ui.email); if (r.err) { S.ui.err = r.err; render(); } else { go('reset-code', { flash: 'Si le compte existe, un nouveau code vient d\'être envoyé.' }); selectLast(); } }
  }
  /** Clics dans la boîte mail (fenêtre de la maquette). */
  function onBoxClick(e) {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'mail-dlg-close') closeBox();
    else if (b.dataset.mail) { S.ui.mailId = +b.dataset.mail; renderBox(); }
    else if (b.dataset.useCode) { const i = $('#a-code'); closeBox(); if (i) { i.value = b.dataset.useCode; i.focus(); } }
    else if (b.dataset.inviteLink) {
      // La personne clique sur « Activer mon compte » dans son e-mail : la page d'activation s'ouvre (écran ④).
      const link = b.dataset.inviteLink, o = openInvite(link);
      S.ui.invite = o.ok ? { link } : null;
      closeBox(); P.go('login');
      if (o.ok) go('invite'); else go('invite-bad', { err: o.err });
      P.refreshNotes();
    }
  }

  /* ---------- Notes UX ---------- */
  const testsBox = () => (window.__tests ? '<p class="tests-box ' + (window.__tests.ko ? 'ko' : 'ok') + '">Tests de cohérence : <b>' + window.__tests.ok + ' OK / ' + window.__tests.ko + ' KO</b>' + (window.__tests.ko ? ' (détail dans la console)' : '') + '</p>'
    : '<p class="tests-box">Tests de cohérence : ouvrez <code>index.html?tests=1</code></p>');
  const diffPsy = () => '<span class="tag">Écarts avec l\'application actuelle</span><ul class="out">' +
    '<li>Aujourd\'hui : <b>aucun e-mail</b>, un mot de passe provisoire (72 h) s\'affiche une fois à l\'administrateur, qui le transmet lui-même. v4 : <b>e-mail d\'invitation</b> avec lien unique ; « Nouveau provisoire » devient « Renvoyer l\'invitation ».</li>' +
    '<li>Aujourd\'hui : pas de « Mot de passe oublié » sur l\'écran de connexion. v4 : lien sous le mot de passe, code à 6 chiffres par e-mail, nouveau mot de passe.</li></ul>';
  const questions = () => '<span class="tag">Décisions validées (22/12/2026)</span><ol class="questions">' +
    '<li><b>Lien d\'invitation</b> : valable ' + INVITE_HOURS + ' h.</li>' +
    '<li><b>Mot de passe oublié</b> : ouvert à <b>tous les comptes</b> (Admin YODAN, psychologues, LONACI).</li>' +
    '<li><b>Mot de passe</b> : au moins ' + PWD_MIN + ' caractères, avec une majuscule, une minuscule, un chiffre et un caractère spécial. Elle s\'applique <b>seulement quand on choisit un mot de passe</b> : mot de passe oublié, activation du compte, changement dans « Mon compte ». Les <b>mots de passe déjà en base ne sont pas touchés</b> : ils restent valables, sans changement imposé à la connexion.</li>' +
    '<li>Après un nouveau mot de passe : <b>retour à la connexion</b>, qui se fait normalement (mot de passe puis code e-mail).</li>' +
    '<li>Compte <b>pas encore activé</b> : « Mot de passe oublié » n\'envoie rien (l\'adresse est traitée comme non valide) ; même message à l\'écran que pour les autres adresses.</li>' +
    '<li><b>Mot de passe provisoire supprimé</b>, sans solution de secours : seule la <b>relance</b> (« Renvoyer l\'invitation ») reste possible.</li></ol>';
  const SECU = '<span class="tag">Sécurité (expliquée simplement)</span><ul>' +
    '<li><b>Réponse identique pour toutes les adresses</b> : « si un compte correspond… ». C\'est comme un guichet qui répond pareil à tout le monde : impossible de deviner qui a un compte. Le code ne part que vers un compte actif.</li>' +
    '<li><b>Code à usage unique</b> (OTP, <i>one-time password</i>) : 6 chiffres, valable ' + OTP_MINUTES + ' min, ' + MAX_ATTEMPTS + ' essais, nouvel envoi après ' + RESEND_SECONDS + ' s. Un nouveau code annule l\'ancien. Mêmes réglages que le code de connexion actuel.</li>' +
    '<li><b>Après le changement</b> : toutes les sessions et « Se souvenir de moi » sont coupés, et un e-mail « mot de passe modifié » prévient la personne (si ce n\'est pas elle, elle le voit tout de suite).</li>' +
    '<li><b>Invitation</b> : seule la personne, dans sa boîte mail, peut choisir le mot de passe ; l\'administrateur ne voit ni lien ni mot de passe. Lien aléatoire, usage unique, 72 h ; seule son <b>empreinte</b> est en base. Un renvoi ou une désactivation le rend inutilisable.</li>' +
    '<li><b>Contenu des e-mails</b> : ni donnée de santé, ni mot de passe, ni information sur un dossier (ISO 27799).</li>' +
    '<li><b>Journal</b> (base + fichier du jour) : demande de code, mot de passe réinitialisé, invitation envoyée ou renvoyée, compte activé, avec qui et quand ; jamais le code, le lien, le mot de passe ni l\'adresse e-mail. Une adresse inconnue ne crée pas de ligne nominative.</li>' +
    '<li>Pas de nouveau prestataire : les e-mails passent par le service d\'envoi déjà utilisé. Nouvelles tables (codes de réinitialisation, invitations) à signaler au <b>service central de purge</b>.</li></ul>';
  function notes() {
    return '<h2>④ Connexion (back-office)</h2>' + testsBox() + '<ul>' +
      '<li>Reprend l\'écran de connexion et l\'écran « Code de connexion » de l\'application, à l\'identique. Nouveau : le lien <b>« Mot de passe oublié ? »</b>.</li>' +
      '<li><b>Mot de passe oublié</b> : adresse e-mail → code à 6 chiffres reçu par e-mail → nouveau mot de passe (deux fois) → retour à la connexion, qui demande toujours le code de double vérification.</li>' +
      '<li><b>Invitation</b> : quand l\'Admin YODAN crée un psychologue (écran ③, onglet Psychologues), un e-mail part avec « Activer mon compte ». Le lien ouvre « Activer votre compte » : la personne choisit son mot de passe, puis se connecte.</li>' +
      '<li>Une connexion réussie ouvre l\'écran ③ avec le profil du compte (Admin YODAN, Psychologue ou LONACI).</li>' +
      '<li>L\'écran est <b>identique au produit final</b> : aucun élément de démo. Les outils ci-dessous sont dans la barre de la maquette.</li></ul>' +
      '<span class="tag">Outils de la maquette (barre)</span><ul>' +
      '<li><b>✉ Boîte mail</b> : les e-mails envoyés par l\'application (codes, invitation, confirmation). Dans l\'e-mail d\'invitation, « Activer mon compte » ouvre la page d\'activation ; « Saisir ce code dans l\'écran ④ » remplit le champ du code.</li>' +
      '<li><b>⏱ +11 min</b> : avance l\'horloge pour voir un code expiré.</li>' +
      '<li><b>Comptes fictifs</b> : awa.k@exemple.test (Admin YODAN), mariam.t@exemple.test (Psychologue), pilotage@lonaci.exemple.test (LONACI), mot de passe <code>' + DEMO_PWD + '</code>. Ancien mot de passe hors nouvelle règle, toujours accepté : serge.b@exemple.test / <code>' + LEGACY[4] + '</code>. Invitation en attente : ines.a@exemple.test (e-mail dans la boîte).</li></ul>' + SECU + diffPsy() + questions();
  }

  function boot() {
    init();
    // Données fictives : Inès A. (créée le 11/12) a reçu son invitation, pas encore utilisée.
    D.USERS.filter((u) => u.pendingInvite && u.active).forEach((u) => sendInvite(u, new Date(+u.createdAt)));
    $('#scr-login').addEventListener('submit', onSubmit);
    $('#scr-login').addEventListener('click', onClick);
    mdlg.addEventListener('click', onBoxClick);
    $('#mock-mail').addEventListener('click', () => openBox());
    $('#scr-login').addEventListener('input', (e) => { if (e.target.id === 'a-p1') liveRules(); });
    $('#mock-clock').addEventListener('click', () => { skew += 11 * MIN; P.toast('Horloge de la maquette avancée de 11 minutes : les codes envoyés avant ont expiré.'); });
  }

  P.auth = {
    render, notes, boot, showMail, diffPsy, questions,
    login, verifyLoginCode, resendLoginCode, requestReset, verifyResetCode, setNewPassword, sendInvite, openInvite, activate,
    mails: () => S.mails, sessions: (uid) => S.sessions[uid], password: (uid) => S.pwd[uid], invite: (uid) => S.invites[uid],
    lastMail: (to, kind) => S.mails.filter((m) => m.to === to && (!kind || m.kind === kind)).pop(),
    _snap: () => ({ S: structuredClone(S), skew, seq }), _restore: (x) => { S = x.S; skew = x.skew; seq = x.seq; },
    PWD_RULES, LEGACY, OTP_MINUTES, MAX_ATTEMPTS, RESEND_SECONDS, INVITE_HOURS, PWD_MIN, DEMO_PWD, RESET_WINDOW_MINUTES,
  };
})();
