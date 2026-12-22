/* Maquette Lonaci v3 — circuit Test → Entretien → rapport validé et décision → À prendre en charge (demande du 12/12/2026).
   Ce fichier ajoute à l'écran ③ :
   - les RÈGLES du circuit (chaque action vérifie le rôle et l'état du dossier, puis écrit dans le journal) ;
   - les onglets du back-office : Tableau de bord · Entretiens · À prendre en charge · Évaluations · Psychologues · … · Historique (isolé à droite) ;
   - la fiche du dossier, ouverte en FENÊTRE (popup), sur le modèle de la fiche psychologue d'Entreprise & Mutuelle :
     résultat en couleur, réponses, interprétation, informations sur la personne, avis du psychologue, rapport, envoi, décision ;
   - les évaluations faites par un psychologue (lien unique ou test rempli avec la personne), comme pour la CNPS.
   Données 100 % FICTIVES. Le statut d'un dossier est toujours CALCULÉ par PJR.dash.statusOf / interviewState (une seule fonction). */
(function () {
  'use strict';
  const D = window.PJR.dash;
  const $ = (s) => document.querySelector(s);
  const esc = D.esc;
  const recs = D.data;
  const DAY = 864e5;
  const pad = (n) => String(n).padStart(2, '0');
  const fmtD = (d) => pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
  const fmtDT = (d) => fmtD(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  const log = (action, o) => window.PJR.log && window.PJR.log(action, o);
  const role = () => window.PJR.state.role;
  const user = (id) => D.USERS.find((u) => u.id === id);
  /** Compte connecté dans la maquette : Admin YODAN = Awa K. ; Psychologue = celui choisi dans la barre ; LONACI = compte LONACI. */
  const me = () => (role() === 'lonaci' ? user(7) : role() === 'psy' ? user(window.PJR.state.psyId) : user(1));
  const find = (id) => recs.find((r) => r.id === id);
  const evOf = (id) => D.EVALS.find((e) => e.id === id);
  const refresh = (r) => { r.status = D.statusOf(r); };
  const fail = (err) => ({ err });
  const uname = (id) => { const u = user(id); return u ? u.name + (u.active ? '' : ' (désactivé)') : 'Système'; };
  const step = (r) => D.interviewState(r);
  const personName = (r) => { const p = r.interview && r.interview.person; return p && (p.prenom || p.nom) ? (p.prenom + ' ' + p.nom).trim() : ''; };
  /** Couleurs de la page résultat du joueur (verte, orange, rouge), pour le résultat « en couleur » de la fiche. */
  const ZONE = [
    { k: 'green', l: 'Zone verte', c: '#16a34a', soft: '#ecfdf3', emoji: '✅' },
    { k: 'green', l: 'Zone verte', c: '#16a34a', soft: '#ecfdf3', emoji: '🙂' },
    { k: 'orange', l: 'Zone orange', c: '#ea580c', soft: '#fff7ed', emoji: '⚠️' },
    { k: 'red', l: 'Zone rouge', c: '#dc2626', soft: '#fef2f2', emoji: '🛑' },
  ];
  const ANSWERS = ['Jamais', 'Parfois', 'La plupart du temps', 'Presque toujours'];

  /* ------------------------------------------------------------------
   * 1. Droits : refus par défaut
   * ------------------------------------------------------------------ */
  const PERMS = {
    dashboard: ['yodan', 'lonaci'], exportList: ['yodan'], exportPage: ['yodan', 'psy'], exportContacts: ['yodan'], history: ['yodan'], accounts: ['yodan'], care: ['yodan'],
    interview: ['yodan', 'psy'], timeline: ['yodan', 'psy'], contact: ['yodan', 'psy'], search: ['yodan', 'psy'], evals: ['yodan', 'psy'],
  };
  const can = (perm) => (PERMS[perm] || []).includes(role()) && !!me() && me().active;
  const denied = (perm) => (can(perm) ? null : (me() && !me().active ? 'Compte désactivé : aucune action possible.' : 'Action non autorisée pour ce profil.'));

  /* ------------------------------------------------------------------
   * 2. Actions (règles métier). Succès : { ok: true, … } ; refus : { err: 'message' }.
   *    Le journal ne reçoit jamais de contenu : ni synthèse, ni motif, ni nom, ni téléphone, ni e-mail (règle 4.1.4).
   * ------------------------------------------------------------------ */
  const editable = (r) => !!r && ['a_faire', 'en_cours'].includes(step(r));
  const reportValidated = (r) => !!(r && r.interview && r.interview.status === 'valide');
  /** Appel reçu au 9999 : un dossier à risque SANS demande, retrouvé par recherche, est ajouté à la file des Entretiens. */
  function addFrom9999(id) {
    const e = denied('search'); if (e) return fail(e);
    const r = find(id);
    if (!r || r.status !== 'none') return fail('Seul un dossier à risque sans demande de contact peut être ajouté aux entretiens.');
    const at = D.now();
    Object.assign(r, { itwDue: true, origin: 'phone_9999', itwAt: at, addedBy: me().id });
    log('case.add_9999', { at, dossier: id });
    refresh(r);
    return { ok: true };
  }
  /** Le psychologue a appelé sans réponse pour fixer l'entretien : la tentative est datée, le dossier reste « à faire ». */
  function recordAttempt(id) {
    const e = denied('interview'); if (e) return fail(e);
    const r = find(id);
    if (!editable(r)) return fail('Tentative possible seulement tant que l\'entretien n\'est pas fait.');
    const at = D.now();
    r.attempts.push({ at, by: me().id });
    log('interview.attempt', { at, dossier: id, details: { tentative: r.attempts.length } });
    return { ok: true };
  }
  /** Coordonnées : à la demande, pour contacter la personne ; chaque affichage est journalisé. */
  function revealContact(id, viaSearch) {
    const e = denied('contact'); if (e) return fail(e);
    const r = find(id);
    const okState = r && (D.ITW_OPEN.includes(step(r)) || D.careState(r) === 'en_cours' || (viaSearch && r.status === 'none'));
    if (!okState) return fail('Coordonnées non disponibles pour ce dossier.');
    log('contact.view', { dossier: id });
    return { ok: true, phone: r.phone, email: r.email };
  }
  /** Ouverture de la fiche (journalisée) ; lecture de l'avis du psychologue journalisée à part. */
  function openInterview(id) {
    const e = denied('interview'); if (e) return fail(e);
    const r = find(id);
    if (!r || !step(r)) return fail('Aucun entretien n\'est prévu pour ce dossier.');
    log('interview.open', { dossier: id });
    if (r.interview && r.interview.synthesis) log('interview.view_synthesis', { dossier: id });
    return { ok: true };
  }
  /** Champs de la fiche : avis du psychologue + informations sur la personne (listes fermées). strict = validation du rapport. */
  function checkFields(r, f, strict) {
    const synth = String(f.synthesis || ''), p = f.person || D.emptyPerson();
    if (synth.length > D.SYNTH_MAX) return 'Synthèse trop longue : ' + D.SYNTH_MAX + ' caractères au plus.';
    if (f.date) {
      if (f.date < D.isoDay(r.date)) return 'La date de l\'entretien ne peut pas précéder le test (' + fmtD(r.date) + ').';
      if (f.date > D.isoDay(D.clock())) return 'La date de l\'entretien ne peut pas être dans le futur.';
    }
    if (f.concordance && !D.CONCORDANCE.includes(f.concordance)) return 'Concordance : choisissez une valeur de la liste.';
    if (f.orientation && !D.ORIENTATIONS.includes(f.orientation)) return 'Orientation : choisissez une valeur de la liste.';
    for (const k of ['nom', 'prenom']) {
      const v = String(p[k] || ''), lbl = k === 'nom' ? 'Nom' : 'Prénom';
      if (v.length > D.NAME_MAX) return lbl + ' trop long : ' + D.NAME_MAX + ' caractères au plus.';
      if (v && !/^[A-Za-zÀ-ÖØ-öø-ÿ' -]+$/.test(v)) return lbl + ' : lettres, espaces, apostrophes et tirets seulement.';
    }
    if (p.matrimonial && !D.MATRIMONIAL.includes(p.matrimonial)) return 'Statut matrimonial : choisissez une valeur de la liste.';
    if (p.enfants && !D.ENFANTS.includes(p.enfants)) return 'Nombre d\'enfants : choisissez une valeur de la liste.';
    const ant = p.antecedents || [];
    if (ant.some((a) => !D.ANTECEDENTS.includes(a))) return 'Antécédents : choisissez dans la liste.';
    if (ant.length > 1 && ant.some((a) => a === 'Aucun' || a === 'Ne souhaite pas répondre')) return 'Antécédents : « Aucun » et « Ne souhaite pas répondre » ne se cumulent pas avec d\'autres choix.';
    if (strict) {
      if (!f.date) return 'Indiquez la date de l\'entretien.';
      if (!f.concordance) return 'Indiquez la concordance avec les résultats du test.';
      if (!synth.trim()) return 'Rédigez la synthèse de l\'entretien.';
      if (!f.orientation) return 'Choisissez l\'orientation proposée.';
      if (!p.matrimonial) return 'Indiquez le statut matrimonial (ou « Ne souhaite pas répondre »).';
      if (!p.enfants) return 'Indiquez le nombre d\'enfants (ou « Ne souhaite pas répondre »).';
      if (!ant.length) return 'Indiquez les antécédents (ou « Aucun », « Ne souhaite pas répondre »).';
    }
    return null;
  }
  const cleanPerson = (p) => ({ nom: String(p.nom || '').trim().toUpperCase(), prenom: String(p.prenom || '').trim(), matrimonial: p.matrimonial || '', enfants: p.enfants || '', antecedents: (p.antecedents || []).slice() });
  function saveDraft(id, f) {
    const e = denied('interview'); if (e) return fail(e);
    const r = find(id);
    if (!editable(r)) return fail('Cette fiche ne se modifie plus : le rapport est validé.');
    const bad = checkFields(r, f, false); if (bad) return fail(bad);
    const at = D.now(), by = me().id;
    r.interview = Object.assign(r.interview || { createdBy: by, createdAt: at, validatedAt: null, validatedBy: null },
      { status: 'brouillon', date: f.date || '', concordance: f.concordance || '', synthesis: String(f.synthesis || ''), orientation: f.orientation || '', person: cleanPerson(f.person || {}), updatedAt: at, updatedBy: by });
    log('interview.save', { at, dossier: id });
    refresh(r);
    return { ok: true };
  }
  /** Valider le rapport : génère le rapport d'entretien et VERROUILLE la fiche (comme « Envoyer le rapport » d'Entreprise & Mutuelle). */
  function validateReport(id, f) {
    const e = denied('interview'); if (e) return fail(e);
    const r = find(id);
    if (!editable(r)) return fail('Ce rapport est déjà validé.');
    const bad = checkFields(r, f, true); if (bad) return fail(bad);
    const at = D.now(), by = me().id;
    r.interview = Object.assign(r.interview || { createdBy: by, createdAt: at },
      { status: 'valide', date: f.date, concordance: f.concordance, synthesis: String(f.synthesis), orientation: f.orientation, person: cleanPerson(f.person), updatedAt: at, updatedBy: by, validatedAt: at, validatedBy: by });
    log('report.validate', { at, dossier: id });
    refresh(r);
    return { ok: true };
  }
  /** Aperçu du rapport : enregistre d'abord le brouillon si la fiche est modifiable. */
  function previewReport(id, f) {
    const e = denied('interview'); if (e) return fail(e);
    const r = find(id);
    if (!r || !r.itwDue) return fail('Dossier introuvable.');
    if (editable(r)) { const s = saveDraft(id, f || {}); if (s.err) return s; }
    if (!r.interview) return fail('Aucune fiche à afficher.');
    log('report.preview', { dossier: id });
    return { ok: true };
  }
  /** Décision unique et définitive, possible seulement une fois le rapport validé. Annulation : motif de la liste fermée.
   *  Pas d'« avis orienté décision » : il n'y a pas de rôle décideur ; le psychologue (ou l'Admin YODAN) décide. */
  function decide(id, decision, reason) {
    const e = denied('interview'); if (e) return fail(e);
    const r = find(id);
    if (!r || step(r) !== 'decision') return fail('Décision possible seulement après la validation du rapport, et une seule fois.');
    if (!['validated', 'cancelled'].includes(decision)) return fail('Choisissez une décision.');
    if (decision === 'cancelled' && !D.CANCEL_REASONS.includes(reason)) return fail('Choisissez le motif de l\'annulation.');
    const at = D.now(), by = me().id;
    if (decision === 'validated') { r.taken = { at, by }; log('care.decided', { at, dossier: id }); }
    else { r.cancelled = { at, by, reason }; log('care.cancelled', { at, dossier: id }); }
    refresh(r);
    return { ok: true };
  }
  /** Clôture sans entretien : motif obligatoire ; possible tant que le rapport n'est pas validé. */
  const CLOSE_WITHOUT_ITW = false; // retiré pour l'instant (demande du 12/12/2026) : la règle reste écrite pour pouvoir la réactiver
  function closeManually(id, reason) {
    if (!CLOSE_WITHOUT_ITW) return fail('La clôture sans entretien n\'est pas disponible pour l\'instant.');
    const e = denied('interview'); if (e) return fail(e);
    const r = find(id);
    if (!editable(r)) return fail('Clôture impossible : le rapport est déjà validé, ou le dossier n\'attend pas d\'entretien.');
    if (!D.CLOSE_REASONS.includes(reason)) return fail('Choisissez le motif de clôture.');
    const at = D.now();
    r.closed = { at, by: me().id, reason };
    log('care.closed_manual', { at, dossier: id });
    refresh(r);
    return { ok: true };
  }
  /** Envoi du rapport à la personne : e-mail si elle en a donné un, sinon SMS ; message sans donnée de santé, lien 24 h + code. */
  function shareReport(id) {
    const e = denied('interview'); if (e) return fail(e);
    const r = find(id);
    if (!reportValidated(r)) return fail('Le rapport s\'envoie une fois validé.');
    const at = D.now();
    r.shares.forEach((s) => { if (!s.revokedAt && +s.expiresAt > +at) s.revokedAt = at; });
    const channel = r.email ? 'email' : 'sms';
    r.shares.push({ at, by: me().id, channel, expiresAt: new Date(+at + D.SHARE_HOURS * 36e5), revokedAt: null });
    log('report.share', { at, dossier: id, details: { canal: channel === 'email' ? 'e-mail' : 'SMS' } });
    return { ok: true, channel };
  }
  function exportReport(id) {
    const e = denied('interview'); if (e) return fail(e);
    const r = find(id);
    if (!reportValidated(r)) return fail('L\'extraction se fait une fois le rapport validé.');
    log('report.export', { dossier: id });
    return { ok: true };
  }
  /** « Passer à clos » (onglet À prendre en charge) : ne concerne que la prise en charge, pas l'entretien. */
  function closeCare(id) {
    const e = denied('care'); if (e) return fail(e);
    const r = find(id);
    if (!r || D.careState(r) !== 'en_cours') return fail('Seule une prise en charge en cours peut passer à clos.');
    const at = D.now();
    r.careClosed = { at, by: me().id };
    log('care.close', { at, dossier: id });
    return { ok: true };
  }
  /** Chronologie d'un dossier : test terminé + entrées du journal (qui, quand, quoi), jamais de contenu. */
  function timelineItems(id) {
    const r = find(id), J = window.PJR.journal;
    const ev = r.evalId && evOf(r.evalId);
    const items = [{ at: r.date, what: ev ? 'Test terminé (évaluation avec un psychologue)' : 'Test terminé', who: ev ? uname(ev.by) : 'Participant (sans compte)' }];
    if (r.origin === 'test') items.push({ at: r.itwAt, what: 'Demande de contact : dossier ajouté aux entretiens', who: 'Système' });
    J.entries.filter((x) => x.dossier === id).forEach((x) => items.push({ at: x.at, what: J.LABEL[x.action] || x.action, who: uname(x.who), role: ROLE_LABELS[(user(x.who) || {}).role] || '' }));
    return items.sort((a, b) => a.at - b.at);
  }
  function viewTimeline(id) {
    const e = denied('timeline'); if (e) return fail(e);
    if (!find(id)) return fail('Dossier introuvable.');
    log('case.timeline', { dossier: id });
    return { ok: true, items: timelineItems(id) };
  }

  /* ---------- Évaluations faites par un psychologue (comme la CNPS : lien unique ou test rempli avec la personne) ---------- */
  const randomToken = (n) => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; const v = new Uint32Array(n); (window.crypto || window.msCrypto).getRandomValues(v); return Array.from(v, (x) => A[x % A.length]).join(''); };
  const nextEvalId = () => 'EV-' + String(D.EVALS.length + 1).padStart(3, '0');
  /** Lien unique : valable 24 h, utilisable une seule fois, sur un seul appareil. Affiché UNE fois ; seule une empreinte serait gardée en base. */
  function createEvalLink() {
    const e = denied('evals'); if (e) return fail(e);
    const at = D.now(), token = randomToken(32);
    const ev = { id: nextEvalId(), by: me().id, mode: 'link', createdAt: at, expiresAt: new Date(+at + D.LINK_HOURS * 36e5), doneAt: null, recordId: null, cancelledAt: null, cancelledBy: null };
    D.EVALS.push(ev);
    log('eval.link_create', { at, details: { evaluation: ev.id } });
    return { ok: true, ev, token, url: 'https://jeu-responsable.exemple.test/e/' + token };
  }
  const ownsEval = (ev) => !!ev && (role() === 'yodan' || ev.by === me().id);
  function cancelEvalLink(evId) {
    const e = denied('evals'); if (e) return fail(e);
    const ev = evOf(evId);
    if (!ownsEval(ev)) return fail('Évaluation introuvable.');
    if (D.evalStatus(ev) !== 'active') return fail('Seul un lien encore actif peut être annulé.');
    const at = D.now();
    ev.cancelledAt = at; ev.cancelledBy = me().id;
    log('eval.link_cancel', { at, details: { evaluation: ev.id } });
    return { ok: true };
  }
  /** Évaluation assistée : le psychologue remplit le test avec la personne (écran ① en mode assisté). */
  function startAssisted() {
    const e = denied('evals'); if (e) return fail(e);
    const at = D.now();
    const ev = { id: nextEvalId(), by: me().id, mode: 'assist', createdAt: at, expiresAt: null, doneAt: null, recordId: null, cancelledAt: null, cancelledBy: null };
    D.EVALS.push(ev);
    log('eval.assisted_start', { at, details: { evaluation: ev.id } });
    return { ok: true, ev };
  }
  /** Fin d'une évaluation (assistée, ou lien rempli par la personne) : le dossier va DIRECTEMENT dans la file des Entretiens. */
  function finishEval(evId, testId, t) {
    const ev = evOf(evId);
    if (!ev) return fail('Évaluation introuvable.');
    const st = D.evalStatus(ev);
    if (ev.mode === 'link' && st !== 'active') return fail(st === 'done' ? 'Ce lien a déjà été utilisé.' : st === 'expired' ? 'Ce lien a expiré.' : 'Ce lien a été annulé.');
    if (ev.mode === 'assist' && st !== 'started') return fail('Cette évaluation est déjà terminée.');
    const rec = D.completeEval(testId, t, ev.id);
    ev.doneAt = rec.itwAt; ev.recordId = rec.id;
    window.PJR.journal.push(rec.itwAt, 'eval.completed', { who: ev.by, dossier: rec.id, details: { evaluation: ev.id, mode: ev.mode === 'link' ? 'lien' : 'assistée' } });
    return { ok: true, rec };
  }
  /** La personne ouvre le lien et remplit le test seule (réponses fictives). Pas de bouton dans l'interface : utilisé par tests.js. */
  function simulateLinkFill(evId) {
    const e = denied('evals'); if (e) return fail(e);
    const ev = evOf(evId);
    if (!ownsEval(ev) || ev.mode !== 'link') return fail('Évaluation introuvable.');
    if (D.evalStatus(ev) !== 'active') return finishEval(evId, null, null);
    let seed = [...ev.id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
    const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
    const answers = D.ITEMS.map(() => Math.min(3, Math.floor(rnd() * 3.4)));
    const score = answers.reduce((s, x) => s + x, 0);
    const cat = score === 0 ? 0 : score <= 2 ? 1 : score <= 7 ? 2 : 3;
    const zone = rnd() < .6 ? 'Abidjan' : 'Intérieur';
    const rec = D.addRecord({ city: zone === 'Abidjan' ? ['Yopougon', 'Abobo', 'Cocody', 'Koumassi'][Math.floor(rnd() * 4)] : 'Bouaké', zone, age: 20 + Math.floor(rnd() * 30), sexe: rnd() < .7 ? 'H' : 'F', plat: '1XBET', canal: 'Autres' });
    return finishEval(evId, rec.id, { score, cat, answers, phone: '00 00 ' + pad(Math.floor(rnd() * 100)) + ' ' + pad(Math.floor(rnd() * 100)) + ' ' + pad(Math.floor(rnd() * 100)), email: null, callback: '-', support: '-' });
  }
  /** Liste des évaluations : la sienne pour un psychologue ; toutes pour l'Admin YODAN. Plus récentes d'abord. */
  function evalList(psyFilter) {
    if (!can('evals')) return [];
    return D.EVALS.filter((ev) => (role() === 'psy' ? ev.by === me().id : !psyFilter || ev.by === +psyFilter)).slice().sort((a, b) => b.createdAt - a.createdAt);
  }

  /* ---------- Comptes psychologue (Admin YODAN) ---------- */
  const ROLE_LABELS = { admin: 'Admin YODAN', psy: 'Psychologue', lonaci: 'LONACI' };
  function createPsychologist(f) {
    const e = denied('accounts'); if (e) return fail(e);
    const name = String(f.name || '').trim(), email = String(f.email || '').trim().toLowerCase();
    if (!name) return fail('Indiquez le nom.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Adresse e-mail invalide.');
    if (D.USERS.some((u) => u.email.toLowerCase() === email)) return fail('Un compte existe déjà avec cette adresse e-mail.');
    const at = D.now();
    // v4 : plus de mot de passe provisoire affiché à l'écran. Un e-mail d'invitation part tout de suite, avec un lien unique (72 h)
    // pour choisir son mot de passe. Le compte reste « invitation envoyée » tant que le lien n'a pas servi.
    const u = { id: Math.max(...D.USERS.map((x) => x.id)) + 1, name, role: 'psy', email, active: true, createdAt: at, pendingInvite: true, inviteExpiresAt: null };
    D.USERS.push(u);
    const inv = window.PJR.auth.sendInvite(u, at);
    log('account.create', { at, target: u.id });
    return { ok: true, user: u, mail: inv.mail };
  }
  function resendInvite(uid) {
    const e = denied('accounts'); if (e) return fail(e);
    const u = user(uid);
    if (!u || u.role !== 'psy' || !u.active || !u.pendingInvite) return fail('Possible seulement pour un compte actif qui n\'a pas encore été activé.');
    const at = D.now();
    const inv = window.PJR.auth.sendInvite(u, at);
    log('account.invite_resend', { at, target: u.id });
    return { ok: true, mail: inv.mail };
  }
  function setPsychologistActive(uid, active) {
    const e = denied('accounts'); if (e) return fail(e);
    const u = user(uid);
    if (!u || u.role !== 'psy' || u.active === active) return fail('Rien à changer.');
    const at = D.now();
    u.active = active; u.deactivatedAt = active ? null : at;
    log(active ? 'account.reactivate' : 'account.deactivate', { at, target: u.id });
    return { ok: true };
  }
  function loginState(u, at) {
    if (!u.active) return 'refusée (compte désactivé)';
    if (u.pendingInvite) return 'refusée (compte pas encore activé : lien de l\'invitation ' + (+at > +u.inviteExpiresAt ? 'expiré, à renvoyer' : 'à utiliser') + ')';
    return 'code de double vérification';
  }

  /* ------------------------------------------------------------------
   * 3. Files : Entretiens et À prendre en charge
   * ------------------------------------------------------------------ */
  const ITW_FILTERS = [['todo', 'À traiter (à faire, en cours, décision)'], ['a_faire', 'Entretien à faire'], ['en_cours', 'Entretien en cours'], ['decision', 'Rapport validé · décision à prendre'],
    ['decides', 'Décidés (confirmés, annulés)'], ['all', 'Tous']]; // « Clos sans entretien » : retiré pour l'instant (avec le bloc de la fiche)
  const ORIGIN_FILTERS = [['', 'Toutes'], ['test', D.ORIGIN.test], ['phone_9999', D.ORIGIN.phone_9999], ['psy_eval', D.ORIGIN.psy_eval], ['mine', 'Mes évaluations']];
  /** File des Entretiens : à traiter d'abord (jeu excessif, puis du plus ancien au plus récent) ; dossiers terminés ensuite, plus récents d'abord. */
  function interviewQueue(filter, origin) {
    const mineId = me() && me().id;
    return recs.filter((r) => {
      const i = step(r); if (!i) return false;
      const okF = !filter || filter === 'all' ? true : filter === 'todo' ? D.ITW_OPEN.includes(i) : filter === 'decides' ? i === 'confirme' || i === 'annule' : i === filter;
      const okO = !origin ? true : origin === 'mine' ? r.origin === 'psy_eval' && (evOf(r.evalId) || {}).by === mineId : r.origin === origin;
      return okF && okO;
    }).sort((a, b) => {
      const oa = D.ITW_OPEN.includes(step(a)) ? 0 : 1, ob = D.ITW_OPEN.includes(step(b)) ? 0 : 1;
      return oa - ob || (oa === 0 ? D.prioOf(a) - D.prioOf(b) || a.itwAt - b.itwAt : b.itwAt - a.itwAt);
    });
  }
  const interviewTiles = () => ({ a_faire: interviewQueue('a_faire').length, en_cours: interviewQueue('en_cours').length, decision: interviewQueue('decision').length });
  /** À prendre en charge : exactement les dossiers dont la prise en charge est confirmée après l'entretien. */
  function careList(f) {
    f = f || {};
    const q = String(f.name || '').trim().toLowerCase();
    return recs.filter((r) => D.careState(r) && (!f.state || D.careState(r) === f.state) && (!f.cat || String(r.cat) === f.cat) && (!q || personName(r).toLowerCase().includes(q) || r.id.toLowerCase().includes(q)))
      .sort((a, b) => b.taken.at - a.taken.at);
  }

  /* ------------------------------------------------------------------
   * 3 bis. Export CSV de chaque page : TOUT ce que la liste affiche à la personne connectée (mêmes colonnes, même contenu),
   *  avec les filtres en cours, toutes pages de pagination. Coordonnées : mêmes règles qu'à l'écran (en clair pour un dossier
   *  ouvert, « Masqué (terminé) » sinon). Rien de plus que l'écran : ni avis du psychologue, ni antécédents, ni motif, ni jeton de lien.
   *  Chaque export est journalisé (page, lignes, nombre de dossiers avec coordonnées), jamais son contenu. LONACI : exports agrégés seulement.
   * ------------------------------------------------------------------ */
  const EXPORT_PAGES = { interviews: 'Entretiens', care: 'À prendre en charge', evals: 'Évaluations', psy: 'Psychologues', history: 'Historique' };
  const MASKED = 'Masqué (terminé)';
  /** Coordonnées telles que la personne connectée peut les afficher : [téléphone, e-mail]. */
  const contactCols = (r) => (contactOpen(r, false) ? [r.phone, r.email || 'Pas d\'e-mail'] : [MASKED, MASKED]);
  function exportRows(page) {
    if (page === 'interviews') {
      const last = lastActions();
      return [['Priorité', 'Dossier', 'Nom et prénom', 'Téléphone', 'E-mail', 'Date du test', 'Ancienneté (jours)', 'Commune / ville', 'Zone', 'Âge', 'Sexe', 'Plateforme', 'Canal', 'Score', 'Catégorie',
        'Origine', 'Demande d\'appel', 'Accompagnement', 'Évaluation (psychologue · mode)', 'État de l\'entretien', 'Appels sans réponse', 'Dernier appel sans réponse', 'Dernière action par', 'Dernière action le']]
        .concat(interviewQueue(ui.iFilter, ui.iOrigin).map((r) => { const l = last[r.id], ev = r.origin === 'psy_eval' && evOf(r.evalId), p = D.prioOf(r), at = r.attempts[r.attempts.length - 1];
          return [p < 3 ? p + ' · ' + D.PRIO[p] : D.PRIO[3], r.id, personName(r)].concat(contactCols(r), [fmtDT(r.date), r.ageDays, r.city, r.zone, r.age, r.sexe, r.plat, r.canal, r.score, D.CATS[r.cat].l,
            D.ORIGIN[r.origin], r.origin === 'test' ? r.callback : '', r.origin === 'test' && r.cat === 3 ? r.support : '', ev ? uname(ev.by) + ' · ' + (ev.mode === 'link' ? 'Lien unique' : 'Remplie avec la personne') : '',
            D.ITW_STEP[step(r)], r.attempts.length, at ? fmtDT(at.at) : '', l ? uname(l.who) : '', l ? fmtDT(l.at) : '']); }));
    }
    if (page === 'care') {
      return [['Nom et prénom', 'Dossier', 'Téléphone', 'E-mail', 'Niveau de risque', 'État', 'Close le', 'Depuis', 'Psychologue']]
        .concat(careList(ui.care).map((r) => [personName(r) || 'Non communiqué', r.id].concat(contactCols(r), [D.CATS[r.cat].l, D.careState(r) === 'close' ? 'Close' : 'En cours',
          r.careClosed ? fmtDT(r.careClosed.at) : '', fmtD(r.taken.at), uname(r.interview.validatedBy)])));
    }
    if (page === 'evals') {
      const isAdmin = role() === 'yodan';
      return [['Créée le'].concat(isAdmin ? ['Psychologue'] : [], ['Mode', 'Statut', 'Fin ou échéance', 'Dossier', 'Score', 'Catégorie', 'Entretien'])]
        .concat(evalList(ui.evPsy).map((ev) => { const st = D.evalStatus(ev), r = ev.recordId && find(ev.recordId);
          const when = st === 'active' || st === 'expired' ? ev.expiresAt : st === 'done' ? ev.doneAt : st === 'cancelled' ? ev.cancelledAt : null;
          return [fmtDT(ev.createdAt)].concat(isAdmin ? [uname(ev.by)] : [], [ev.mode === 'link' ? 'Lien unique' : 'Remplie avec la personne', EV_STATUS[st][0], when ? fmtDT(when) : '',
            r ? r.id : '', r ? r.score : '', r ? D.CATS[r.cat].l : '', r ? D.ITW_STEP[step(r)] : '']); }));
    }
    if (page === 'psy') {
      return [['Nom', 'E-mail', 'Statut', 'Invitation valable jusqu\'au', 'Rapports validés', 'Évaluations']]
        .concat(D.USERS.filter((u) => u.role === 'psy').map((u) => [u.name, u.email, psyStatus(u)[0],
          u.active && u.pendingInvite ? fmtDT(u.inviteExpiresAt) : '', recs.filter((r) => r.interview && r.interview.validatedBy === u.id).length, D.EVALS.filter((ev) => ev.by === u.id).length]));
    }
    if (page === 'history') {
      const J = window.PJR.journal;
      return [['Date', 'Action', 'Code', 'Dossier / compte', 'Détails', 'Auteur']]
        .concat(J.filtered().map((e) => [fmtDT(e.at), J.LABEL[e.action] || e.action, e.action, e.dossier || (e.target ? 'Compte ' + uname(e.target) : ''), Object.entries(e.details).map(([k, v]) => k.replace(/_/g, ' ') + ' : ' + v).join(' · '), uname(e.who)]));
    }
    return null;
  }
  /** Coordonnées dans l'export : réservées à l'Admin YODAN (décision du 12/12/2026). Le psychologue exporte sans les colonnes Téléphone et E-mail. */
  function exportRowsFor(page) {
    const rows = exportRows(page);
    if (!rows || can('exportContacts')) return rows;
    const drop = ['Téléphone', 'E-mail'].map((k) => rows[0].indexOf(k)).filter((i) => i >= 0);
    return rows.map((x) => x.filter((_, i) => !drop.includes(i)));
  }
  function exportFilters(page) {
    const opt = (list, k) => (list.find((x) => x[0] === k) || ['', ''])[1];
    if (page === 'interviews') return 'Afficher : ' + opt(ITW_FILTERS, ui.iFilter) + ' · Origine : ' + (opt(ORIGIN_FILTERS, ui.iOrigin) || 'Toutes');
    if (page === 'care') return 'État : ' + ({ en_cours: 'En cours', close: 'Close' }[ui.care.state] || 'Tous') + ' · Niveau : ' + (ui.care.cat ? D.CATS[+ui.care.cat].l : 'Tous') + (ui.care.name ? ' · Recherche par nom ou dossier' : '');
    if (page === 'evals') return role() === 'psy' ? 'Mes évaluations' : 'Psychologue : ' + (ui.evPsy ? uname(+ui.evPsy) : 'Tous');
    if (page === 'history') return window.PJR.journal.filterLabel();
    return 'Aucun';
  }
  /** Export de la page : contrôle de droit, journalisation (page, lignes), fichier CSV. noFile : pour les tests. */
  function exportPage(page, noFile) {
    const e = denied('exportPage'); if (e) return fail(e);
    if (!EXPORT_PAGES[page] || !allowed(page)) return fail('Export non disponible sur cette page pour ce profil.');
    const rows = exportRowsFor(page);
    const ci = rows[0].indexOf('Téléphone'), nContact = ci < 0 ? 0 : rows.slice(1).filter((x) => x[ci] !== MASKED).length;
    log('export.page', { details: { page: EXPORT_PAGES[page], lignes: rows.length - 1, coordonnees: nContact } });
    if (!noFile) {
      const meta = [['MAQUETTE — DONNÉES FICTIVES'], ['Page', EXPORT_PAGES[page]], ['Extrait par', me().name + ' (' + ROLE_LABELS[me().role] + ')'], ['Extrait le', fmtDT(new Date())], ['Filtres', exportFilters(page)],
        ['Contenu', 'Identique à la liste affichée' + (nContact ? ', coordonnées comprises : document confidentiel, ne pas transférer' : can('exportContacts') ? '' : ', sans coordonnées (réservées à l\'Admin YODAN)')], []];
      const csv = '﻿' + meta.concat(rows).map((x) => x.map((c) => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      a.download = 'jeu-responsable-' + page + '-' + D.isoDay(D.clock()) + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    return { ok: true, rows, nContact };
  }

  /* ------------------------------------------------------------------
   * 4. Navigation : onglets du back-office. Historique isolé tout à droite.
   * ------------------------------------------------------------------ */
  const ui = { page: 'dashboard', caseId: null, iFilter: 'todo', iOrigin: '', iPage: 1, iSize: 10, search: null, searchErr: '', formErr: '', ficheErr: '', contacts: {}, drafts: {},
    care: { name: '', cat: '', state: 'en_cours' }, evPsy: '' };
  const TABS = {
    yodan: [['dashboard', 'Tableau de bord'], ['interviews', 'Entretiens'], ['care', 'À prendre en charge'], ['evals', 'Évaluations'], ['psy', 'Psychologues'], ['history', 'Historique']],
    psy: [['interviews', 'Entretiens'], ['evals', 'Mes évaluations']], lonaci: [],
  };
  const HOME = { yodan: 'dashboard', psy: 'interviews', lonaci: 'dashboard' };
  const allowed = (page) => (role() === 'lonaci' ? page === 'dashboard' : TABS[role()].some((t) => t[0] === page));
  const TITLES = {
    dashboard: ['Tableau de bord', 'Jeu responsable · test ICJE'],
    interviews: ['Entretiens', 'Demandes de contact, appels au 9999 et évaluations : entretien avec un psychologue'],
    care: ['À prendre en charge', 'Prises en charge confirmées après l\'entretien'],
    evals: ['Évaluations', 'Liens uniques et tests remplis avec un psychologue'],
    history: ['Historique et journaux internes', 'Journal en écriture seule'],
    psy: ['Psychologues', 'Comptes des psychologues YODAN'],
  };

  function go(page) {
    ui.page = allowed(page) ? page : HOME[role()];
    ui.formErr = '';
    render(); window.PJR.refreshNotes();
    $('#frame').scrollTop = 0;
  }
  function render() {
    if (!allowed(ui.page)) ui.page = HOME[role()];
    const p = ui.page, todo = can('interview') ? interviewTiles().a_faire : 0;
    $('#page-tabs').hidden = role() === 'lonaci';
    $('#page-tabs').innerHTML = (TABS[role()] || []).map(([k, l]) => '<a href="#" data-go="' + k + '"' + (k === 'history' ? ' class="tab-end"' : '') + (p === k ? ' aria-current="page"' : '') + '>' + l +
      (k === 'history' ? ' <span class="badge-yodan">YODAN</span>' : k === 'interviews' && todo ? ' <span class="tab-count" aria-label="' + todo + ' entretiens à faire">' + todo + '</span>' : '') + '</a>').join('');
    const t = TITLES[p];
    $('#page-title').textContent = p === 'evals' && role() === 'psy' ? 'Mes évaluations' : t[0];
    $('#page-sub').textContent = t[1];
    $('#live').hidden = p !== 'dashboard';
    const xb = $('#page-export'); xb.hidden = !EXPORT_PAGES[p] || !can('exportPage');
    xb.title = EXPORT_PAGES[p] ? 'Exporter la liste « ' + EXPORT_PAGES[p] + ' » telle qu\'elle est affichée, avec ses filtres (toutes les pages). Export journalisé.' : '';
    $('#pg-dash').hidden = p !== 'dashboard';
    $('#pg-history').hidden = p !== 'history';
    $('#pg-app').hidden = !['interviews', 'care', 'evals', 'psy'].includes(p);
    D.render(); // bandeau « qui » et données à jour
    if (p === 'history') window.PJR.journal.render();
    else if (p !== 'dashboard') $('#pg-app').innerHTML = p === 'interviews' ? viewInterviews() : p === 'care' ? viewCare() : p === 'evals' ? viewEvals() : viewPsychologists();
  }
  function onRole() {
    ui.contacts = {}; ui.search = null; ui.searchErr = '';
    $('#psy-pick-wrap').hidden = role() !== 'psy';
    syncPsyPick();
    closeFiche(true);
    if (!allowed(ui.page)) ui.page = HOME[role()];
    render();
  }
  function syncPsyPick() {
    const list = D.USERS.filter((u) => u.role === 'psy' && u.active && !u.pendingInvite);
    if (!list.some((u) => u.id === window.PJR.state.psyId) && list.length) window.PJR.state.psyId = list[0].id;
    $('#psy-pick').innerHTML = list.map((u) => '<option value="' + u.id + '"' + (u.id === window.PJR.state.psyId ? ' selected' : '') + '>' + esc(u.name) + '</option>').join('');
  }

  /* ------------------------------------------------------------------
   * 5. Vues des onglets
   * ------------------------------------------------------------------ */
  function stateBadge(r) {
    const i = step(r);
    const cls = { a_faire: 'b-afaire', en_cours: 'b-encours', decision: 'b-decision', confirme: 'b-done', annule: 'b-annule', clos: 'b-clos' }[i];
    return '<span class="badge ' + cls + '">' + D.ITW_STEP[i] + '</span>';
  }
  const td = (l, html) => '<td data-l="' + l + '"><span>' + html + '</span></td>';
  const chip = (v) => (v === 'Oui' ? '<span class="chip oui">Oui</span>' : v === 'Non' ? '<span class="chip">Non</span>' : v === 'Sans réponse' ? '<span class="chip sr">Sans réponse</span>' : '<span class="muted" title="Non proposé">—</span>');
  const catCell = (r) => '<span class="cat-dot" style="background:' + ZONE[r.cat].c + '"></span><b>' + r.score + '</b> <span class="muted">· ' + D.CATS[r.cat].l + '</span>';
  const prioCell = (r) => { const p = D.prioOf(r); return p < 3 ? '<span class="prio p' + (p === 1 ? 1 : 3) + '" data-tip="' + esc(D.PRIO[p]) + '">' + p + '</span>' : '<span class="muted" data-tip="' + esc(D.PRIO[3]) + '">—</span>'; };
  const contactOpen = (r, viaSearch) => D.ITW_OPEN.includes(step(r)) || D.careState(r) === 'en_cours' || (viaSearch && r.status === 'none');
  function contactCell(r, viaSearch) {
    const ct = ui.contacts[r.id];
    if (!contactOpen(r, viaSearch)) return '<span class="muted" data-tip="Dossier terminé : coordonnées plus nécessaires">Masqué (terminé)</span>';
    if (ct) return '<span class="phone-num">' + esc(ct.phone) + '</span><span class="tries">' + (ct.email ? esc(ct.email) : 'Pas d\'e-mail') + '</span>';
    return '<button type="button" class="btn-phone" data-contact="' + r.id + '"' + (viaSearch ? ' data-via="1"' : '') + '>Afficher le contact</button><span class="tries">' + (r.email ? esc(D.maskEmail(r.email)) : 'Pas d\'e-mail') + '</span>';
  }
  function lastActions() { const last = {}; window.PJR.journal.entries.forEach((x) => { if (x.dossier) last[x.dossier] = x; }); return last; }
  function originCell(r) {
    if (r.origin === 'test') return 'Appel ' + chip(r.callback) + (r.cat === 3 ? '<span class="tries">Accomp. ' + chip(r.support) + '</span>' : '');
    if (r.origin === 'phone_9999') return '<span class="chip">Appel reçu au 9999</span>';
    const ev = evOf(r.evalId);
    return '<span class="chip eval">Évaluation · ' + esc(ev ? uname(ev.by) : '') + '</span><span class="tries">' + (ev && ev.mode === 'link' ? 'Lien unique' : 'Remplie avec la personne') + '</span>';
  }
  function interviewRow(r, last, viaSearch) {
    const i = step(r), l = last[r.id];
    const btn = !D.ITW_OPEN.includes(i) ? 'Consulter' : i === 'a_faire' ? 'Ouvrir' : i === 'en_cours' ? 'Reprendre' : 'Décider';
    const name = personName(r);
    const dt = r.date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) + ' ' + r.date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const tries = r.attempts.length ? '<span class="tries" data-tip="' + esc('Appels sans réponse : ' + r.attempts.map((a) => D.shortDate(a.at)).join(', ')) + '">Injoignable ×' + r.attempts.length + ' · ' + D.shortDate(r.attempts[r.attempts.length - 1].at) + '</span>' : '';
    return '<tr data-case="' + r.id + '"' + '' + '>' +
      td('Priorité', prioCell(r)) +
      td('Dossier', '<b>' + r.id + '</b>' + '' + (name ? '<span class="tries person">' + esc(name) + '</span>' : '') +
        '<button type="button" class="link-act" data-tl="' + r.id + '" data-tip="Chronologie du dossier : qui, quand, quoi (sans contenu). Consultation journalisée.">Historique</button>') +
      td('Contact', contactCell(r, viaSearch)) +
      td('Test', dt + '<span class="tries">il y a ' + r.ageDays + ' j</span>') +
      td('Profil', esc(r.city) + ' <span class="muted">· ' + r.zone + '</span><span class="tries">' + r.age + ' ans · ' + r.sexe + ' · ' + esc(r.plat) + '</span><span class="tries">' + esc(r.canal) + '</span>') +
      td('Score', catCell(r)) +
      td('Demande', originCell(r)) +
      td('État', stateBadge(r) + tries) +
      td('Dernière action', l ? esc(uname(l.who)) + '<span class="tries">' + fmtDT(l.at) + '</span>' : '—') +
      td('Action', '<button type="button" class="btn-act' + (btn === 'Consulter' ? ' sec' : '') + '" data-open="' + r.id + '">' + btn + '</button>') + '</tr>';
  }
  const ITW_HEAD = '<thead><tr><th scope="col">Priorité</th><th scope="col">Dossier</th><th scope="col">Contact</th><th scope="col">Test</th><th scope="col">Profil</th><th scope="col">Score</th><th scope="col">Demande</th><th scope="col">État</th><th scope="col">Dernière action</th><th scope="col">Action</th></tr></thead>';
  function pagerHtml(page, pages, attr) {
    if (pages <= 1) return '';
    const btn = (label, p, opts) => '<button type="button" ' + attr + '="' + p + '"' + (opts || '') + '>' + label + '</button>';
    const nums = []; for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i);
    let h = btn('‹ Préc.', page - 1, page === 1 ? ' disabled' : '');
    nums.forEach((n, k) => { if (k && n - nums[k - 1] > 1) h += '<span class="gap" aria-hidden="true">…</span>'; h += btn(n, n, n === page ? ' aria-current="page"' : ''); });
    return h + btn('Suiv. ›', page + 1, page === pages ? ' disabled' : '');
  }
  /** Recherche : tous les dossiers à risque (ou déjà en entretien), toutes périodes, correspondance exacte. */
  const searchResults = () => recs.filter((r) => r.completed && (D.atRisk(r) || r.itwDue) && D.matches(r, ui.search));
  function viewInterviews() {
    const t = interviewTiles(), last = lastActions();
    let h = '<div class="tiles">' + [['a_faire', 'Entretiens à faire'], ['en_cours', 'Entretiens en cours'], ['decision', 'Rapports validés · décision à prendre']].map(([k, l]) =>
      '<button type="button" class="tile" data-tile="' + k + '" aria-pressed="' + (ui.iFilter === k) + '"><b>' + t[k] + '</b><span>' + l + '</span></button>').join('') + '</div>';
    // Une personne appelle le 9999 → on retrouve son dossier (correspondance exacte, journalisée sans le terme saisi)
    h += '<section class="card search-card"><div class="queue-head"><div><h2>Une personne appelle le 9999 ?</h2><p class="sub">Retrouvez son dossier par son numéro ou son e-mail <b>complet</b>. Un dossier à risque sans demande de contact peut être ajouté aux entretiens.</p></div>' +
      '<form class="q-search" id="i-search" role="search" novalidate><label class="mini" for="i-term">Téléphone ou e-mail<input class="q-input" id="i-term" type="search" autocomplete="off" placeholder="Numéro ou e-mail complet"' + (ui.searchErr ? ' aria-invalid="true"' : '') + ' aria-describedby="i-err"></label>' +
      '<button type="submit" class="btn-act">Rechercher</button>' + (ui.search ? '<button type="button" class="btn-act sec" id="i-clear">Effacer</button>' : '') + '</form></div>' +
      '<p class="q-err" id="i-err" role="alert"' + (ui.searchErr ? '' : ' hidden') + '>' + esc(ui.searchErr) + '</p>';
    if (ui.search) {
      const found = searchResults();
      h += '<p class="q-banner">' + (found.length ? found.length + ' dossier(s) trouvé(s)' : 'Aucun dossier à risque trouvé') + ' pour ' + (ui.search.type === 'phone' ? 'ce numéro' : 'cet e-mail') + ' (toutes périodes).</p>';
      if (found.length) h += '<div class="table-wrap"><table class="qtable" id="stable">' + ITW_HEAD + '<tbody>' + found.map((r) => (r.itwDue ? interviewRow(r, last, true)
        : '<tr>' + td('Priorité', prioCell(r)) + td('Dossier', '<b>' + r.id + '</b>') + td('Contact', contactCell(r, true)) + td('Test', fmtD(r.date) + '<span class="tries">il y a ' + r.ageDays + ' j</span>') +
          td('Profil', esc(r.city) + '<span class="tries">' + r.age + ' ans · ' + r.sexe + '</span>') + td('Score', catCell(r)) + td('Demande', 'Appel ' + chip(r.callback)) + td('État', '<span class="badge b-clos">Sans demande</span>') + td('Dernière action', '—') +
          td('Action', '<button type="button" class="btn-act sec" data-add9999="' + r.id + '">Ajouter aux entretiens</button>') + '</tr>')).join('') + '</tbody></table></div>';
    }
    h += '</section>';
    const list = interviewQueue(ui.iFilter, ui.iOrigin);
    const pages = Math.max(1, Math.ceil(list.length / ui.iSize));
    ui.iPage = Math.min(ui.iPage, pages);
    const from = (ui.iPage - 1) * ui.iSize, shown = list.slice(from, from + ui.iSize);
    h += '<section class="card"><div class="queue-head"><div><h2>File des entretiens</h2><p class="sub">Commune à tous les psychologues : jeu excessif d\'abord, puis du plus ancien au plus récent. Les coordonnées s\'affichent à la demande, chaque affichage est journalisé. « Ouvrir » affiche la fiche du dossier dans une fenêtre.</p></div>' +
      '<div class="queue-tools"><label class="mini">Afficher<select id="i-filter">' + ITW_FILTERS.map(([k, l]) => '<option value="' + k + '"' + (ui.iFilter === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
      '<label class="mini">Origine<select id="i-origin">' + ORIGIN_FILTERS.map(([k, l]) => '<option value="' + k + '"' + (ui.iOrigin === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label></div></div>';
    h += '<div class="table-wrap"><table class="qtable" id="itable">' + ITW_HEAD + '<tbody>' + (shown.map((r) => interviewRow(r, last, false)).join('') || '<tr><td colspan="10" class="muted">Aucun dossier pour ces filtres.</td></tr>') + '</tbody></table></div>';
    h += '<div class="pager-row"><p class="small muted">' + (list.length ? (from + 1) + '–' + (from + shown.length) : '0') + ' sur ' + list.length + ' dossier(s)</p><nav class="pager" aria-label="Pagination des entretiens">' + pagerHtml(ui.iPage, pages, 'data-ipage') + '</nav>' +
      '<label class="mini pager-size">Par page<select id="i-size">' + [10, 25, 50].map((n) => '<option' + (ui.iSize === n ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label></div></section>';
    return h;
  }
  function viewCare() {
    const f = ui.care, list = careList(f);
    let h = '<p class="small muted">Prises en charge <b>confirmées après l\'entretien</b> (rapport validé, puis décision). « Passer à clos » ne concerne que la prise en charge, pas l\'entretien.</p>';
    h += '<form class="filters" id="care-filters" onsubmit="return false"><label>Nom ou dossier<input class="q-input" id="c-name" value="' + esc(f.name) + '" placeholder="Ex. AKOBÉ ou D-10250" autocomplete="off"></label>' +
      '<label>Niveau de risque<select id="c-cat"><option value="">Tous</option>' + [3, 2, 1, 0].map((c) => '<option value="' + c + '"' + (f.cat === String(c) ? ' selected' : '') + '>' + D.CATS[c].l + '</option>').join('') + '</select></label>' +
      '<label>État<select id="c-state"><option value="">Tous</option><option value="en_cours"' + (f.state === 'en_cours' ? ' selected' : '') + '>En cours</option><option value="close"' + (f.state === 'close' ? ' selected' : '') + '>Close</option></select></label></form>';
    h += '<p class="small"><b>' + list.length + '</b> personne' + (list.length > 1 ? 's' : '') + '</p>';
    h += '<div class="table-wrap"><table class="qtable" id="ctable"><thead><tr><th scope="col">Nom</th><th scope="col">Dossier</th><th scope="col">Téléphone</th><th scope="col">Statut</th><th scope="col">Depuis</th><th scope="col">Psychologue</th><th scope="col">Action</th></tr></thead><tbody>' +
      (list.map((r) => {
        const cs = D.careState(r), name = personName(r);
        return '<tr data-case="' + r.id + '">' + td('Nom', '<button type="button" class="link-act strong" data-open="' + r.id + '">' + esc(name || 'Non communiqué') + '</button>') + td('Dossier', '<b>' + r.id + '</b>') + td('Téléphone', contactCell(r, false)) +
          td('Statut', '<span class="badge zb ' + ZONE[r.cat].k + '">' + D.CATS[r.cat].l + '</span> ' + (cs === 'close' ? '<span class="badge b-clos">Close le ' + D.shortDate(r.careClosed.at) + '</span>' : '<span class="badge b-encours">En cours</span>')) +
          td('Depuis', fmtD(r.taken.at)) + td('Psychologue', esc(uname(r.interview.validatedBy))) +
          td('Action', cs === 'en_cours' ? '<button type="button" class="btn-act sec" data-careclose="' + r.id + '">Passer à clos</button>' : '—') + '</tr>';
      }).join('') || '<tr><td colspan="7" class="muted">Aucune prise en charge ne correspond aux filtres.</td></tr>') + '</tbody></table></div>';
    return h;
  }
  const EV_STATUS = { done: ['Terminée', 'b-done'], active: ['Lien actif', 'b-encours'], expired: ['Expirée', 'b-clos'], cancelled: ['Annulée', 'b-annule'], started: ['Test commencé', 'b-afaire'] };
  function viewEvals() {
    const isAdmin = role() === 'yodan', list = evalList(ui.evPsy);
    let h = '<section class="card"><h2>Nouvelle évaluation</h2><p class="sub">Comme pour la CNPS : vous faites passer le test ICJE à une personne, <b>avec elle</b> ou en lui donnant un <b>lien unique</b>. Le test terminé va directement dans l\'onglet Entretiens (origine « Évaluation avec un psychologue ») et reste dans votre liste.</p>' +
      '<div class="eval-modes"><div class="action-block"><span class="eyebrow2">Par assistance</span><p>Vous remplissez le test avec la personne (en face à face ou au téléphone). À la fin, sa fiche s\'ouvre.</p><button type="button" class="btn-main" id="ev-assist">Remplir avec la personne</button></div>' +
      '<div class="action-block"><span class="eyebrow2">Par lien unique</span><p>La personne remplit seule sur son téléphone. Lien valable ' + D.LINK_HOURS + ' h, une seule fois, sur un seul appareil.</p><button type="button" class="btn-sec2" id="ev-link">Générer un lien unique</button></div></div></section>';
    h += '<section class="card" style="margin-top:14px"><div class="queue-head"><div><h2>' + (isAdmin ? 'Toutes les évaluations' : 'Mes évaluations') + '</h2><p class="sub">' + (isAdmin ? 'Évaluations de tous les psychologues.' : 'Seulement les vôtres.') + ' Le lien ne s\'affiche qu\'une fois, à sa création : en cas de perte, annulez-le et créez-en un autre.</p></div>' +
      (isAdmin ? '<label class="mini">Psychologue<select id="ev-psy"><option value="">Tous</option>' + D.USERS.filter((u) => u.role === 'psy').map((u) => '<option value="' + u.id + '"' + (ui.evPsy === String(u.id) ? ' selected' : '') + '>' + esc(uname(u.id)) + '</option>').join('') + '</select></label>' : '') + '</div>';
    h += '<div class="table-wrap"><table class="qtable" id="etable"><thead><tr><th scope="col">Créée le</th>' + (isAdmin ? '<th scope="col">Psychologue</th>' : '') + '<th scope="col">Mode</th><th scope="col">Statut</th><th scope="col">Dossier · résultat</th><th scope="col">Entretien</th><th scope="col">Action</th></tr></thead><tbody>' +
      (list.map((ev) => {
        const st = D.evalStatus(ev), r = ev.recordId && find(ev.recordId);
        const when = st === 'active' ? 'jusqu\'au ' + fmtDT(ev.expiresAt) : st === 'done' ? 'le ' + fmtDT(ev.doneAt) : st === 'expired' ? 'le ' + fmtDT(ev.expiresAt) : st === 'cancelled' ? 'le ' + fmtDT(ev.cancelledAt) : '';
        return '<tr data-ev="' + ev.id + '">' + td('Créée le', fmtDT(ev.createdAt)) + (isAdmin ? td('Psychologue', esc(uname(ev.by))) : '') + td('Mode', ev.mode === 'link' ? 'Lien unique' : 'Remplie avec la personne') +
          td('Statut', '<span class="badge ' + EV_STATUS[st][1] + '">' + EV_STATUS[st][0] + '</span>' + (when ? '<span class="tries">' + when + '</span>' : '')) +
          td('Dossier · résultat', r ? '<b>' + r.id + '</b> · ' + catCell(r) : '—') + td('Entretien', r ? stateBadge(r) : '—') +
          td('Action', st === 'active' ? '<button type="button" class="btn-act sec" data-evcancel="' + ev.id + '">Annuler le lien</button>'
            : st === 'started' && ev.by === me().id ? '<button type="button" class="btn-act sec" data-evresume="' + ev.id + '">Reprendre le test</button>'
              : r ? '<button type="button" class="btn-act sec" data-open="' + r.id + '">Ouvrir la fiche</button>' : '—') + '</tr>';
      }).join('') || '<tr><td colspan="' + (isAdmin ? 7 : 6) + '" class="muted">Aucune évaluation pour le moment.</td></tr>') + '</tbody></table></div><p class="small muted">' + list.length + ' évaluation(s)</p></section>';
    return h;
  }
  /** Statut d'un compte psychologue (une seule fonction pour l'écran, l'export et les tests). */
  function psyStatus(u, at) {
    if (!u.active) return ['Désactivé le ' + fmtD(u.deactivatedAt), 'b-clos'];
    if (u.pendingInvite) return +(at || D.clock()) > +u.inviteExpiresAt ? ['Invitation expirée', 'b-annule'] : ['Invitation envoyée', 'b-afaire'];
    return ['Actif', 'b-done'];
  }
  function viewPsychologists() {
    const psys = D.USERS.filter((u) => u.role === 'psy');
    const count = (id) => recs.filter((r) => r.interview && r.interview.validatedBy === id).length;
    const evs = (id) => D.EVALS.filter((ev) => ev.by === id).length;
    let h = '<section class="card"><h2>Ajouter un psychologue</h2><p class="sub">Un <b>e-mail d\'invitation</b> part aussitôt à l\'adresse indiquée. Il contient un lien unique, valable 72 h, pour <b>choisir son mot de passe</b> ; personne d\'autre ne le connaît. Ensuite, chaque connexion demande le code reçu par e-mail. La personne voit les onglets Entretiens et Mes évaluations.</p>' +
      '<div class="form-inline"><label class="field">Nom<input id="p-name" autocomplete="off"></label><label class="field">E-mail<input id="p-email" type="email" autocomplete="off" placeholder="prenom.n@exemple.test"></label>' +
      '<button type="button" class="btn-main" id="p-add">Créer le compte</button></div>' + (ui.formErr ? '<p class="err" role="alert">' + esc(ui.formErr) + '</p>' : '') + '</section>';
    h += '<section class="card" style="margin-top:14px"><h2>Comptes</h2><p class="sub">Un compte n\'est jamais supprimé : il est désactivé. L\'historique garde le nom de l\'auteur des actions passées.</p><div class="table-wrap"><table class="qtable"><thead><tr><th scope="col">Nom</th><th scope="col">E-mail</th><th scope="col">Statut</th><th scope="col">Rapports validés</th><th scope="col">Évaluations</th><th scope="col">Action</th></tr></thead><tbody>' +
      psys.map((u) => { const st = psyStatus(u); return '<tr>' + td('Nom', '<b>' + esc(u.name) + '</b>') + td('E-mail', esc(u.email)) + td('Statut',
        '<span class="badge ' + st[1] + '">' + st[0] + '</span>' + (u.active && u.pendingInvite ? '<span class="tries">' + (st[0] === 'Invitation expirée' ? 'Lien expiré le ' : 'Lien valable jusqu\'au ') + fmtDT(u.inviteExpiresAt) + '</span>' : '')) +
        td('Rapports validés', count(u.id)) + td('Évaluations', evs(u.id)) +
        td('Action', (u.active && u.pendingInvite ? '<button type="button" class="btn-act sec" data-psy-invite="' + u.id + '">Renvoyer l\'invitation</button> ' : '') +
          '<button type="button" class="btn-act' + (u.active ? ' sec' : '') + '" data-psy-toggle="' + u.id + '">' + (u.active ? 'Désactiver' : 'Réactiver') + '</button>') + '</tr>'; }).join('') + '</tbody></table></div></section>';
    return h;
  }

  /* ------------------------------------------------------------------
   * 6. Fiche du dossier, en FENÊTRE (modèle : fiche psychologue d'Entreprise & Mutuelle)
   * ------------------------------------------------------------------ */
  const fdlg = $('#fiche-dlg');
  const INTERP = [
    ['Score de 0 : aucune conséquence négative liée au jeu n\'est rapportée sur les douze derniers mois.', 'Pas d\'action particulière ; message de prévention et rappel des ressources (9999, application Lamifi).'],
    ['Score de 1 à 2 : peu de conséquences négatives ; le jeu semble maîtrisé.', 'Prévention : se fixer des limites de temps et d\'argent ; rester attentif à l\'évolution.'],
    ['Score de 3 à 7 : certaines conséquences négatives (argent, émotions, entourage). Le risque d\'évolution vers un jeu excessif existe.', 'L\'entretien vérifie le contexte et la motivation ; un accompagnement ou un suivi avec l\'application Lamifi peut être proposé.'],
    ['Score de 8 ou plus : jeu excessif, avec des conséquences négatives et une perte de contrôle possible.', 'Un accompagnement est recommandé ; l\'entretien évalue l\'urgence et, si besoin, l\'orientation vers une structure spécialisée.'],
  ];
  const QUESTIONS = () => (window.PJR.form && window.PJR.form.QUESTIONS) || D.ITEMS.map((x) => x[0]);
  /** Lit le formulaire de la fiche (brouillon en cours de saisie). */
  function readFiche() {
    const v = (id) => { const el = fdlg.querySelector('#' + id); return el ? el.value : ''; };
    const conc = fdlg.querySelector('input[name="f-conc"]:checked');
    return { date: v('f-date'), concordance: conc ? conc.value : '', synthesis: v('f-synth'), orientation: v('f-orient'),
      person: { nom: v('f-nom'), prenom: v('f-prenom'), matrimonial: v('f-matri'), enfants: v('f-enf'), antecedents: [...fdlg.querySelectorAll('input[name="f-ant"]:checked')].map((x) => x.value) } };
  }
  const draftOf = (r) => ui.drafts[r.id] || (r.interview ? { date: r.interview.date, concordance: r.interview.concordance, synthesis: r.interview.synthesis, orientation: r.interview.orientation, person: r.interview.person }
    : { date: '', concordance: '', synthesis: '', orientation: '', person: D.emptyPerson() });
  const optList = (list, sel, empty) => '<option value="">' + (empty || 'Choisir…') + '</option>' + list.map((m) => '<option' + (sel === m ? ' selected' : '') + '>' + esc(m) + '</option>').join('');
  function resultBlock(r) {
    const z = ZONE[r.cat], qs = QUESTIONS();
    const watch = r.answers.map((a, j) => [a, j]).filter((x) => x[0] >= 2);
    return '<section class="card f-card"><h3>I. Résultats du test</h3><div class="result-head" style="--z:' + z.c + ';--zs:' + z.soft + '"><span class="big-badge"><span aria-hidden="true">' + z.emoji + '</span> ' + z.l + '</span>' +
      '<div><b>' + D.CATS[r.cat].l + '</b><br>Score ICJE : <b>' + r.score + ' / 27</b></div></div>' +
      '<div class="table-wrap spaced"><table class="rt"><thead><tr><th scope="col">Question (12 derniers mois)</th><th scope="col">Réponse</th><th scope="col" class="num">Points</th></tr></thead><tbody>' +
      r.answers.map((a, j) => '<tr><td data-l="Question">' + esc(qs[j]) + '</td><td data-l="Réponse"><span class="ans a' + a + '">' + ANSWERS[a] + '</span></td><td data-l="Points" class="num">' + a + '</td></tr>').join('') +
      '</tbody></table></div>' +
      '<h3 class="spaced">II. Interprétation</h3><p class="small">' + INTERP[r.cat][0] + '</p><p class="small">' + INTERP[r.cat][1] + '</p>' +
      (watch.length ? '<p class="small"><b>Points d\'attention</b> (« La plupart du temps » ou « Presque toujours ») : ' + watch.map((x) => esc(D.ITEMS[x[1]][0].toLowerCase())).join(' ; ') + '.</p>' : '') + '</section>';
  }
  function personBlock(r, canEdit, d) {
    if (!canEdit) {
      if (!r.interview) return '';
      const q = r.interview.person;
      return '<section class="card f-card"><h3>Informations sur la personne</h3><dl class="kv"><dt>Nom</dt><dd>' + esc(q.nom || '—') + '</dd><dt>Prénom</dt><dd>' + esc(q.prenom || '—') + '</dd><dt>Statut matrimonial</dt><dd>' + esc(q.matrimonial || '—') +
        '</dd><dt>Nombre d\'enfants</dt><dd>' + esc(q.enfants || '—') + '</dd><dt>Antécédents</dt><dd>' + esc(q.antecedents.join(', ') || '—') + '</dd></dl></section>';
    }
    const p = d.person || D.emptyPerson();
    return '<section class="card f-card"><h3>Informations sur la personne <span class="new-tag">nouveau</span></h3><p class="small muted flush">À compléter au fil de l\'entretien, comme le reste du rapport. Le brouillon garde ce qui est déjà saisi.</p>' +
      '<div class="form-grid"><label class="field">Nom<input id="f-nom" maxlength="' + D.NAME_MAX + '" autocomplete="off" value="' + esc(p.nom) + '"></label><label class="field">Prénom<input id="f-prenom" maxlength="' + D.NAME_MAX + '" autocomplete="off" value="' + esc(p.prenom) + '"></label>' +
      '<label class="field">Statut matrimonial *<select id="f-matri">' + optList(D.MATRIMONIAL, p.matrimonial) + '</select></label><label class="field">Nombre d\'enfants *<select id="f-enf">' + optList(D.ENFANTS, p.enfants) + '</select></label></div>' +
      '<fieldset class="field full"><legend>Antécédents (consommations) *</legend><div class="checks">' + D.ANTECEDENTS.map((a) => '<label><input type="checkbox" name="f-ant" value="' + esc(a) + '"' + (p.antecedents.includes(a) ? ' checked' : '') + '> ' + esc(a) + '</label>').join('') + '</div></fieldset></section>';
  }
  function avisBlock(r, canEdit, d) {
    const itw = r.interview;
    let h = '<section class="card f-card"><h3>III. Avis du psychologue</h3>';
    if (!canEdit) {
      if (!itw) return h + '<p class="small muted">Aucune fiche : dossier clos sans entretien.</p></section>';
      return h + '<dl class="kv"><dt>Entretien réalisé le</dt><dd>' + (itw.date ? fmtD(new Date(itw.date + 'T12:00:00')) : '—') + '</dd><dt>1. Concordance avec les résultats du test</dt><dd>' + esc(itw.concordance || '—') +
        '</dd><dt>2. Synthèse de l\'entretien</dt><dd class="prewrap">' + esc(itw.synthesis || '—') + '</dd><dt>3. Orientation proposée</dt><dd>' + esc(itw.orientation || '—') + '</dd></dl>' +
        (itw.status === 'valide' ? '<p class="lock-note">🔒 Rapport validé le ' + fmtDT(itw.validatedAt) + ' par ' + esc(uname(itw.validatedBy)) + ' : la fiche ne se modifie plus.</p>' : '<p class="small muted">Brouillon non validé (dossier clos).</p>') + '</section>';
    }
    h += '<div class="form-grid"><label class="field">Entretien réalisé le *<input type="date" id="f-date" value="' + esc(d.date || '') + '" min="' + D.isoDay(r.date) + '" max="' + D.isoDay(D.clock()) + '"></label></div>' +
      '<fieldset class="field full"><legend>1. Concordance avec les résultats du test *</legend><div class="checks">' + D.CONCORDANCE.map((c) => '<label><input type="radio" name="f-conc" value="' + esc(c) + '"' + (d.concordance === c ? ' checked' : '') + '> ' + esc(c) + '</label>').join('') + '</div></fieldset>' +
      '<label class="field">2. Synthèse de l\'entretien *<textarea id="f-synth" maxlength="' + D.SYNTH_MAX + '" aria-describedby="f-count f-priv">' + esc(d.synthesis || '') + '</textarea><span class="counter" id="f-count">' + (d.synthesis || '').length + ' / ' + D.SYNTH_MAX + '</span></label>' +
      '<label class="field">3. Orientation proposée *<select id="f-orient">' + optList(D.ORIENTATIONS, d.orientation) + '</select></label>' +
      '<p class="privacy" id="f-priv">🔒 Visible des seuls psychologues et de l\'Admin YODAN. Chiffré dans l\'application ; chaque lecture est inscrite dans l\'historique. Jamais transmis à LONACI.</p>' +
      (ui.ficheErr ? '<p class="err" role="alert">' + esc(ui.ficheErr) + '</p>' : '') +
      '<div class="actions"><button type="button" class="btn-sec2" id="f-save">Enregistrer le brouillon</button><button type="button" class="btn-main" id="f-validate">Valider le rapport…</button></div>' +
      '<p class="small muted">« Valider le rapport » génère le rapport d\'entretien et <b>verrouille</b> la fiche. Rien n\'est envoyé à la personne à cette étape.</p>' +
      (itw ? '<p class="small muted">Brouillon enregistré le ' + fmtDT(itw.updatedAt) + ' par ' + esc(uname(itw.updatedBy)) + '.</p>' : '') + '</section>';
    return h;
  }
  function testInfoBlock(r) {
    const ev = r.evalId && evOf(r.evalId);
    return '<section class="card f-card"><h3>Informations du test</h3><dl class="kv"><dt>Test du</dt><dd>' + fmtDT(r.date) + '</dd><dt>Commune / ville</dt><dd>' + esc(r.city) + ' · ' + r.zone + '</dd><dt>Âge · sexe</dt><dd>' + r.age + ' ans · ' + (r.sexe === 'H' ? 'Homme' : 'Femme') +
      '</dd><dt>Plateforme</dt><dd>' + esc(r.plat) + '</dd><dt>Canal</dt><dd>' + esc(r.canal) + '</dd><dt>Origine</dt><dd>' + esc(D.ORIGIN[r.origin]) + (ev ? ' · ' + esc(uname(ev.by)) + ' (' + (ev.mode === 'link' ? 'lien unique' : 'avec la personne') + ')' : r.addedBy ? ' · ajouté par ' + esc(uname(r.addedBy)) : '') + '</dd>' +
      (r.origin === 'test' ? '<dt>Demande d\'appel</dt><dd>' + r.callback + '</dd><dt>Accompagnement</dt><dd>' + (r.support === '-' ? 'Non proposé' : r.support) + '</dd>' : '') +
      '<dt>Entré dans les entretiens</dt><dd>' + fmtDT(r.itwAt) + '</dd></dl></section>';
  }
  function contactBlock(r) {
    const ct = ui.contacts[r.id];
    let h = '<section class="card f-card"><h3>Coordonnées pour l\'entretien</h3>';
    if (!contactOpen(r, false)) h += '<p class="privacy">Dossier terminé : coordonnées plus nécessaires.</p>';
    else if (ct) h += '<div class="contact-box">📞 <span class="phone-num">' + esc(ct.phone) + '</span>' + (ct.email ? '<br>✉ ' + esc(ct.email) : '<br><span class="muted">Pas d\'e-mail</span>') + '</div>';
    else h += '<div class="actions"><button type="button" class="btn-sec2" data-contact="' + r.id + '">Afficher les coordonnées</button></div><p class="privacy">Pour appeler la personne et fixer l\'entretien. Chaque affichage est inscrit dans l\'historique.</p>';
    if (editable(r)) h += '<div class="attempt-row"><span class="small">' + (r.attempts.length ? 'Appels sans réponse : <b>' + r.attempts.length + '</b> (dernier le ' + fmtDT(r.attempts[r.attempts.length - 1].at) + ')' : 'Aucun appel sans réponse.') + '</span><button type="button" class="btn-act sec" id="f-attempt">Appel sans réponse</button></div>';
    else if (r.attempts.length) h += '<p class="small muted">Appels sans réponse : ' + r.attempts.length + '.</p>';
    return h + '</section>';
  }
  function reportBlock(r) {
    let h = '<section class="card f-card"><h3>1- Rapport d\'entretien</h3>';
    if (reportValidated(r)) {
      h += '<div class="actions"><button type="button" class="btn-sec2" id="f-preview">Générer le rapport</button><button type="button" class="btn-sec2" id="f-share">Envoyer à la personne</button><button type="button" class="btn-sec2" id="f-export">Extraire (PDF)</button></div>' +
        '<p class="small muted">« Envoyer à la personne » : ' + (r.email ? 'par <b>e-mail</b>, à l\'adresse donnée lors du test' : 'par <b>SMS</b> au numéro du test (aucune adresse e-mail)') + ', un message <b>sans aucune donnée de santé</b> avec un lien valable ' + D.SHARE_HOURS + ' h, protégé par un code.</p>';
      if (r.shares.length) h += '<ul class="timeline">' + r.shares.map((s) => '<li>' + fmtDT(s.at) + ' · ' + (s.channel === 'email' ? 'e-mail' : 'SMS') + ' · ' + esc(uname(s.by)) + ' — ' + (s.revokedAt ? 'lien annulé le ' + fmtDT(s.revokedAt) : +s.expiresAt > +D.clock() ? 'lien actif jusqu\'au ' + fmtDT(s.expiresAt) : 'lien expiré') + '</li>').join('') + '</ul>';
    } else if (r.closed) h += '<p class="small muted">Pas de rapport : dossier clos sans entretien.</p>';
    else h += '<div class="actions"><button type="button" class="btn-sec2" id="f-preview">Générer le rapport (aperçu)</button></div><p class="small muted">L\'aperçu enregistre d\'abord le brouillon. Envoi et extraction après « Valider le rapport ».</p>';
    return h + '</section>';
  }
  function decisionBlock(r) {
    const i = step(r);
    let h = '<section class="card f-card"><h3>2- Décision de prise en charge</h3><p class="small muted flush">Pas d\'avis orienté décision : il n\'y a pas de rôle décideur. Le psychologue (ou l\'Admin YODAN) décide après avoir validé le rapport.</p>';
    if (i === 'confirme') {
      h += '<p class="stat-done">Prise en charge confirmée le ' + fmtDT(r.taken.at) + ' par ' + esc(uname(r.taken.by)) + '.</p>' +
        (r.careClosed ? '<p class="small">Prise en charge close le ' + fmtDT(r.careClosed.at) + ' par ' + esc(uname(r.careClosed.by)) + '.</p>'
          : '<p class="small">Le dossier est dans l\'onglet <b>À prendre en charge</b> (Admin YODAN).</p>' + (can('care') ? '<div class="actions"><button type="button" class="btn-sec2" data-careclose="' + r.id + '">Passer à clos</button></div>' : ''));
    } else if (i === 'annule') h += '<p class="stat-refus">Prise en charge annulée le ' + fmtDT(r.cancelled.at) + ' par ' + esc(uname(r.cancelled.by)) + '.</p><p class="small">Motif : ' + esc(r.cancelled.reason) + '</p>';
    else if (i === 'clos') h += '<p class="stat-muted">Pas de décision : dossier clos sans entretien le ' + fmtDT(r.closed.at) + ' par ' + esc(uname(r.closed.by)) + '.</p><p class="small">Motif : ' + esc(r.closed.reason) + '</p>';
    else {
      const ok = i === 'decision';
      h += '<div class="choice" role="radiogroup" aria-label="Décision"><label class="' + (ok ? '' : 'off') + '"><input type="radio" name="dec" value="validated"' + (ok ? '' : ' disabled') + '><span><b>Prise en charge confirmée</b><small>Le dossier entre dans « À prendre en charge ».</small></span></label>' +
        '<label class="' + (ok ? '' : 'off') + '"><input type="radio" name="dec" value="cancelled"' + (ok ? '' : ' disabled') + '><span><b>Prise en charge annulée</b><small>L\'accompagnement s\'arrête, avec un motif obligatoire.</small></span></label></div>' +
        '<label class="field" id="dec-motif-wrap" hidden>Motif d\'annulation *<select id="dec-motif">' + optList(D.CANCEL_REASONS, '', 'Choisir un motif…') + '</select><small>Liste fermée : pas de texte libre.</small></label>' +
        (ok ? '<div class="actions"><button type="button" class="btn-main" id="dec-save">Enregistrer la décision…</button></div>' : '<p class="disabled-why">Disponible après la validation du rapport.</p>');
    }
    return h + '</section>';
  }
  function closeBlock(r) {
    if (!editable(r)) return '';
    return '<section class="card f-card"><h3>Clore sans entretien</h3><p class="small muted flush">Injoignable, refus, rendez-vous manqué… Le dossier sort de la file ; la clôture est inscrite dans l\'historique (sans le motif).</p>' +
      '<label class="field">Motif de clôture *<select id="close-motif">' + optList(D.CLOSE_REASONS, '', 'Choisir un motif…') + '</select></label><div class="actions"><button type="button" class="btn-sec2" id="close-save">Clore le dossier…</button></div></section>';
  }
  function renderFiche() {
    const r = find(ui.caseId);
    if (!r) return;
    const canEdit = editable(r);
    if (canEdit && fdlg.querySelector('#f-synth') && !ui.drafts[r.id]) ui.drafts[r.id] = readFiche(); // garde la saisie en cours lors d'un rafraîchissement
    const d = draftOf(r), name = personName(r), cs = D.careState(r);
    const keepScroll = fdlg.scrollTop;
    fdlg.classList.toggle('mobile', $('#frame').classList.contains('mobile'));
    let h = '<div class="scr-dash fiche-body"><header class="fiche-head"><div><p class="eyebrow2">Dossier ' + r.id + ' · test terminé le ' + fmtDT(r.date) + ' · ' + esc(D.ORIGIN[r.origin]) + '</p><h2 id="fiche-title">' + esc(name || 'Dossier ' + r.id) + '</h2>' +
      '<div class="small">' + stateBadge(r) + (cs ? ' <span class="badge ' + (cs === 'close' ? 'b-clos">Prise en charge close' : 'b-encours">Prise en charge en cours') + '</span>' : '') + '</div></div>' +
      '<button type="button" class="fiche-x" id="fiche-close" aria-label="Fermer la fiche">✕</button></header>';
    if (role() === 'yodan' && canEdit) h += '<p class="banner">Vous rédigez en tant qu\'<b>Admin YODAN</b> : votre nom est enregistré comme auteur et chaque action est tracée dans l\'Historique.</p>';
    if (canEdit && r.interview && r.interview.updatedBy !== me().id) h += '<p class="banner warn">Brouillon de <b>' + esc(uname(r.interview.updatedBy)) + '</b>, enregistré le ' + fmtDT(r.interview.updatedAt) + '. Si vous l\'enregistrez, vous en devenez l\'auteur.</p>';
    h += contactBlock(r);
    h += '<div class="two-col"><div>' + resultBlock(r) + avisBlock(r, canEdit, d) + '</div><div>' + personBlock(r, canEdit, d) + testInfoBlock(r) + reportBlock(r) + decisionBlock(r) + (CLOSE_WITHOUT_ITW ? closeBlock(r) : '') + '</div></div>';
    h += '<section class="card f-card"><h3>Historique du dossier</h3><p class="small muted flush">Qui, quand, quoi. Jamais de contenu : ni synthèse, ni motif, ni coordonnées, ni informations sur la personne.</p>' + timelineHtml(timelineItems(r.id)) + '</section></div>';
    fdlg.innerHTML = h;
    fdlg.scrollTop = keepScroll;
    bindFiche(r);
  }
  function openFiche(id) {
    const res = openInterview(id);
    if (res.err) { D.toast(res.err); return; }
    ui.caseId = id; ui.ficheErr = ''; delete ui.drafts[id];
    fdlg.innerHTML = '';
    renderFiche();
    if (!fdlg.open) { if (fdlg.showModal) fdlg.showModal(); else fdlg.setAttribute('open', ''); }
    fdlg.scrollTop = 0;
    window.PJR.refreshNotes();
  }
  function closeFiche(silent) {
    if (ui.caseId) delete ui.drafts[ui.caseId];
    ui.caseId = null; ui.ficheErr = '';
    if (fdlg.open) { if (fdlg.close) fdlg.close(); else fdlg.removeAttribute('open'); }
    if (!silent) { render(); window.PJR.refreshNotes(); }
  }
  fdlg.addEventListener('cancel', (e) => { e.preventDefault(); if (!mdlg.open) closeFiche(); });
  function timelineHtml(items) {
    return '<ol class="tl">' + items.map((t) => '<li><time>' + fmtDT(t.at) + '</time>' + esc(t.what) + ' · <span class="who2">' + esc(t.who) + (t.role ? ' (' + esc(t.role) + ')' : '') + '</span></li>').join('') + '</ol>';
  }
  /** Rapport d'entretien : rendu UNIQUE pour l'aperçu, l'envoi et le PDF (comme report-body.blade.php d'Entreprise & Mutuelle).
   *  En-tête (dossier, date, psychologue) · Informations sur la personne · I. Résultats · II. Interprétation · III. Avis du psychologue. */
  function reportHtml(r) {
    const itw = r.interview, p = itw.person, z = ZONE[r.cat], draft = itw.status !== 'valide', qs = QUESTIONS();
    const kv = (rows) => '<dl class="report-kv">' + rows.map(([k, v, cls]) => '<dt>' + k + '</dt><dd' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</dd>').join('') + '</dl>';
    const psy = itw.validatedBy || itw.updatedBy, pname = (id) => (user(id) || {}).name || 'YODAN'; // document du participant : nom seul, sans « (désactivé) »
    return '<article class="report' + (draft ? ' draft' : '') + '">' +
      '<div class="report-head"><div><strong>Rapport d\'entretien</strong> <span class="report-tag">' + (draft ? 'aperçu · brouillon' : 'version validée') + '</span><br>' +
        '<span class="small muted">YODAN · Jeu responsable · test ICJE</span></div>' +
        '<div class="small">Dossier ' + r.id + '<br>Entretien du ' + (itw.date ? fmtD(new Date(itw.date + 'T12:00:00')) : '—') + '<br>' + esc(pname(psy)) + ', psychologue</div></div>' +
      (draft ? '<p class="banner warn">Aperçu d\'un brouillon : le rapport ne pourra être extrait ou envoyé qu\'après « Valider le rapport ».</p>' : '') +
      '<h3>Informations sur la personne</h3>' + kv([['Nom et prénom', esc((p.prenom + ' ' + p.nom).trim() || 'Non communiqué')], ['Statut matrimonial', esc(p.matrimonial || '—')],
        ['Nombre d\'enfants', esc(p.enfants || '—')], ['Antécédents', esc(p.antecedents.join(', ') || '—')], ['Test du', fmtDT(r.date)]]) +
      '<h3>I. Résultats du test</h3><p><strong class="lv-' + z.k + '">' + z.l + '</strong> · ' + D.CATS[r.cat].l + ' · score ICJE ' + r.score + '/27</p>' +
      '<table class="report-table"><thead><tr><th>Question (12 derniers mois)</th><th>Réponse</th><th class="num">Points</th></tr></thead><tbody>' +
        r.answers.map((a, j) => '<tr><td data-label="Question">' + esc(qs[j]) + '</td><td data-label="Réponse"><span class="lv-a' + a + '">' + ANSWERS[a] + '</span></td><td data-label="Points" class="num">' + a + '</td></tr>').join('') + '</tbody></table>' +
      '<h3>II. Interprétation</h3><p>' + INTERP[r.cat][0] + '</p><p>' + INTERP[r.cat][1] + '</p>' +
      '<h3>III. Avis du psychologue</h3>' + kv([['1. Concordance avec les résultats du test', esc(itw.concordance || '—')], ['2. Synthèse de l\'entretien', esc(itw.synthesis || '—'), 'prewrap'], ['3. Orientation proposée', esc(itw.orientation || '—')]]) +
      '<p class="small muted report-foot">Document confidentiel destiné à la personne concernée · jamais transmis à LONACI.' + (draft ? ' Brouillon du ' + fmtDT(itw.updatedAt) + '.' : ' Rapport validé le ' + fmtDT(itw.validatedAt) + ' par ' + esc(pname(itw.validatedBy)) + '.') + '</p></article>';
  }
  /** Feuille de style du PDF (reprise de pdf/rapport.blade.php d'Entreprise & Mutuelle, couleurs Lonaci). */
  const REPORT_PDF_CSS = '@page{size:A4;margin:16mm 14mm}body{font-family:Montserrat,Arial,sans-serif;font-size:11px;color:#2b211b;margin:0}' +
    '.logo{height:44px;margin-bottom:8px}.report-head{display:flex;justify-content:space-between;gap:16px;border-bottom:3px solid #3c210e;padding-bottom:8px;margin-bottom:8px}.report-head>div+div{text-align:right}' +
    '.report-tag{font-size:9px;border:1px solid #d6cfc8;border-radius:8px;padding:0 5px;color:#6b5d52}h3{font-size:12px;font-weight:700;color:#3c210e;border-bottom:1px solid #d6cfc8;margin:14px 0 6px;padding-bottom:2px;break-after:avoid}' +
    'table{width:100%;border-collapse:collapse}td,th{padding:4px 6px;text-align:left;border-bottom:1px solid #ece6e0;vertical-align:top}th{font-size:9.5px;color:#6b5d52;text-transform:uppercase}.num{text-align:right}tr{break-inside:avoid}' +
    '.report-kv{display:grid;grid-template-columns:34% 1fr;gap:3px 12px;margin:0}dt{color:#6b5d52}dd{margin:0}.prewrap{white-space:pre-wrap}.small{font-size:10px}.muted{color:#6b5d52}.banner{display:none}.report-foot{margin-top:14px}' +
    '.lv-green{color:#136237}.lv-orange{color:#9a4a05}.lv-red{color:#9e1c1c}.lv-a0{color:#136237}.lv-a1{color:#854d0e}.lv-a2{color:#9a3412}.lv-a3{color:#9e1c1c;font-weight:700}';
  /** Document autonome du PDF. Titre sans donnée de santé (il devient le nom du fichier proposé). */
  function reportDocument(r) {
    const logo = new URL('logo.jpg', location.href).href;
    return '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Rapport d\'entretien - dossier ' + r.id + '</title><style>' + REPORT_PDF_CSS + '</style></head><body>' +
      '<img class="logo" src="' + logo + '" alt="">' + reportHtml(r) + '</body></html>';
  }
  /** Extraction : impression du rapport seul (cadre caché) → « Enregistrer au format PDF ». En production : PDF généré côté serveur (DomPDF), comme Entreprise & Mutuelle. */
  function printReport(r) {
    const old = document.getElementById('report-print'); if (old) old.remove();
    const f = document.createElement('iframe');
    f.id = 'report-print'; f.title = 'Rapport à imprimer'; f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    f.addEventListener('load', () => { const img = f.contentDocument.querySelector('img'); const go = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { D.toast('Impression impossible dans ce navigateur.'); } };
      if (img && !img.complete) { img.addEventListener('load', go); img.addEventListener('error', go); } else go(); });
    f.srcdoc = reportDocument(r);
    document.body.appendChild(f);
  }
  /** QR code FICTIF (motif dérivé du lien, avec les 3 repères) : en production, généré côté serveur, sans service externe. */
  function fakeQr(text) {
    const N = 25; let seed = [...text].reduce((s, c) => (s * 33 + c.charCodeAt(0)) >>> 0, 5381);
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const finder = (x, y) => (x < 7 && y < 7) || (x >= N - 7 && y < 7) || (x < 7 && y >= N - 7);
    let cells = '';
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let on;
      if (finder(x, y)) { const fx = x < 7 ? x : x - (N - 7), fy = y < 7 ? y : y - (N - 7); on = fx === 0 || fx === 6 || fy === 0 || fy === 6 || (fx >= 2 && fx <= 4 && fy >= 2 && fy <= 4); }
      else on = rnd() < .48;
      if (on) cells += '<rect x="' + x + '" y="' + y + '" width="1" height="1"/>';
    }
    return '<svg class="qr" viewBox="-2 -2 ' + (N + 4) + ' ' + (N + 4) + '" role="img" aria-label="QR code du lien"><rect x="-2" y="-2" width="' + (N + 4) + '" height="' + (N + 4) + '" fill="#fff"/><g fill="#1d1a18">' + cells + '</g></svg>';
  }

  /* ------------------------------------------------------------------
   * 7. Fenêtre générique et événements
   * ------------------------------------------------------------------ */
  const mdlg = $('#mdlg');
  let onOk = null;
  function modal(title, html, ok, okLabel, wide, cancelLabel) {
    $('#mdlg-title').textContent = title;
    $('#mdlg-body').innerHTML = html;
    onOk = ok || null;
    mdlg.classList.toggle('wide', !!wide);
    $('#mdlg-ok').hidden = !ok; $('#mdlg-ok').textContent = okLabel || 'OK';
    $('#mdlg-cancel').textContent = cancelLabel || (ok ? 'Annuler' : 'Fermer');
    if (mdlg.open) mdlg.close();
    if (mdlg.showModal) mdlg.showModal(); else mdlg.setAttribute('open', '');
  }
  const closeModal = () => { if (mdlg.close) mdlg.close(); else mdlg.removeAttribute('open'); };
  $('#mdlg-cancel').addEventListener('click', closeModal);
  $('#mdlg-ok').addEventListener('click', () => { const f = onOk; closeModal(); if (f) f(); });

  /** Exécute une action : erreur → message + toast ; succès → toast, rafraîchissement (onglet + fiche ouverte). */
  function run(res, okMsg, inFiche) {
    if (inFiche) ui.ficheErr = res.err || ''; else ui.formErr = res.err || '';
    if (!res.err && okMsg) D.toast(okMsg);
    if (res.err) D.toast(res.err);
    render(); if (ui.caseId && fdlg.open) renderFiche();
    window.PJR.refreshNotes();
    return !res.err;
  }
  function showTimeline(id) {
    const res = viewTimeline(id);
    if (res.err) { D.toast(res.err); return; }
    modal('Historique du dossier ' + id, '<div class="scr-dash tl-wrap">' + timelineHtml(res.items) + '</div><p class="small" style="color:#6b7280">Qui, quand, quoi : jamais de contenu. Cette consultation est elle-même inscrite dans le journal.</p>');
  }
  function confirm9999(id) {
    modal('Appel reçu au 9999', '<p>La personne a appelé le 9999 et accepte un entretien ? Le dossier <b>' + esc(id) + '</b> sera ajouté à la file des Entretiens (entretien à faire).</p>',
      () => run(addFrom9999(id), 'Dossier ' + id + ' ajouté aux entretiens.'), 'Ajouter aux entretiens');
  }
  function confirmCareClose(id) {
    const r = find(id);
    modal('Clore la prise en charge', '<p>Clore la prise en charge de <b>' + esc(personName(r) || id) + '</b> ? Le statut de l\'entretien n\'est pas modifié.</p>', () => run(closeCare(id), 'Prise en charge close.', true), 'Passer à clos');
  }
  /** v4 : confirmation de l'envoi de l'invitation ; le lien n'est jamais affiché à l'administrateur. */
  function showInvite(u, mail, again) {
    modal(again ? 'Invitation renvoyée' : 'Compte créé · invitation envoyée', '<p>Un e-mail d\'invitation vient d\'être envoyé à <b>' + esc(u.email) + '</b>. Le lien est valable jusqu\'au <b>' + fmtDT(u.inviteExpiresAt) + '</b> et ne sert qu\'une fois' + (again ? ' ; l\'ancien lien ne fonctionne plus' : '') + '.</p>' +
      '<p class="small">Vous ne voyez ni le lien ni le mot de passe : seule la personne, dans sa boîte mail, peut activer le compte. Si elle ne reçoit rien (courrier indésirable, adresse erronée), « Renvoyer l\'invitation » depuis la liste.</p>' +
      '');
  }
  function showLink(res) {
    modal('Lien unique d\'évaluation', '<p>Transmettez ce lien à la personne (SMS, WhatsApp) ou faites-lui scanner le QR code. Valable jusqu\'au <b>' + fmtDT(res.ev.expiresAt) + '</b>, une seule fois, sur un seul appareil.</p>' +
      '<div class="link-box">' + fakeQr(res.url) + '<div><p class="secret small-secret">' + esc(res.url) + '</p><button type="button" class="btn-sec" id="copy-link">Copier le lien</button>' +
      '<p class="small">Le lien <b>ne sera plus affiché</b> : seule une empreinte est gardée en base. En cas de perte, annulez-le et créez-en un autre. Rien n\'est envoyé automatiquement.</p></div></div>');
    const b = $('#copy-link');
    if (b) b.addEventListener('click', () => { if (navigator.clipboard) navigator.clipboard.writeText(res.url).catch(() => {}); D.toast('Lien copié.'); });
  }

  $('#page-export').addEventListener('click', () => { const res = exportPage(ui.page); if (res.err) D.toast(res.err); else { D.toast('Export généré : ' + (res.rows.length - 1) + ' ligne(s)' + (res.nContact ? ', dont ' + res.nContact + ' avec coordonnées' : '') + '. Export journalisé.'); if (ui.page === 'history') window.PJR.journal.render(); } });
  $('#page-tabs').addEventListener('click', (e) => { const a = e.target.closest('[data-go]'); if (!a) return; e.preventDefault(); go(a.dataset.go); });
  $('#psy-pick').addEventListener('change', (e) => { window.PJR.state.psyId = +e.target.value; ui.contacts = {}; closeFiche(true); render(); window.PJR.refreshNotes(); });

  /** Délégation d'événements sur les onglets (rendus par innerHTML). */
  const app = $('#pg-app');
  app.addEventListener('click', (e) => {
    const t = e.target.closest('button, a');
    if (!t || t.disabled) return;
    const ds = t.dataset;
    if (ds.go) { e.preventDefault(); go(ds.go); }
    else if (ds.tile) { ui.iFilter = ds.tile; ui.iPage = 1; render(); }
    else if (ds.open) openFiche(ds.open);
    else if (ds.tl) showTimeline(ds.tl);
    else if (ds.contact) { const res = revealContact(ds.contact, !!ds.via); if (!res.err) ui.contacts[ds.contact] = { phone: res.phone, email: res.email }; run(res, 'Affichage des coordonnées journalisé (date, compte, dossier).'); }
    else if (ds.add9999) confirm9999(ds.add9999);
    else if (ds.ipage) { ui.iPage = +ds.ipage; render(); }
    else if (ds.careclose) confirmCareClose(ds.careclose);
    else if (ds.evcancel) modal('Annuler le lien ?', '<p>Le lien ne fonctionnera plus. Vous pourrez en créer un autre.</p>', () => run(cancelEvalLink(ds.evcancel), 'Lien annulé.'), 'Annuler le lien');
    else if (ds.evresume) window.PJR.startAssist(ds.evresume);
    else if (ds.psyInvite) { const u = user(+ds.psyInvite); modal('Renvoyer l\'invitation à ' + u.name + ' ?', '<p>Un nouvel e-mail part à <b>' + esc(u.email) + '</b>, avec un nouveau lien valable 72 h. L\'ancien lien ne fonctionnera plus.</p>', () => { const res = resendInvite(u.id); if (run(res, 'Invitation renvoyée.')) setTimeout(() => showInvite(u, res.mail, true), 0); }, 'Renvoyer'); }
    else if (ds.psyToggle) {
      const u = user(+ds.psyToggle);
      const doIt = () => { if (run(setPsychologistActive(u.id, !u.active), u.active ? 'Compte réactivé.' : 'Compte désactivé.')) syncPsyPick(); };
      if (u.active) modal('Désactiver ' + u.name + ' ?', '<p>La personne ne pourra plus se connecter. Ses actions passées restent dans l\'historique, à son nom.</p>', doIt, 'Désactiver'); else doIt();
    } else if (t.id === 'i-clear') { ui.search = null; ui.searchErr = ''; render(); }
    else if (t.id === 'p-add') { const res = createPsychologist({ name: $('#p-name').value, email: $('#p-email').value }); if (run(res, 'Compte créé, invitation envoyée.')) { syncPsyPick(); showInvite(res.user, res.mail, false); } }
    else if (t.id === 'ev-link') { const res = createEvalLink(); if (run(res, 'Lien créé.')) showLink(res); }
    else if (t.id === 'ev-assist') {
      modal('Remplir le test avec la personne', '<p>Le test s\'ouvre en <b>mode assisté</b> (écran ①) : vous lisez les questions et saisissez ses réponses. Vérifiez qu\'elle accepte le traitement de ses données. À la fin, sa fiche s\'ouvre directement ; le dossier est dans les Entretiens et dans votre liste.</p>',
        () => { const res = startAssisted(); if (run(res)) window.PJR.startAssist(res.ev.id); }, 'Commencer');
    }
  });
  app.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'i-filter') { ui.iFilter = t.value; ui.iPage = 1; render(); }
    else if (t.id === 'i-origin') { ui.iOrigin = t.value; ui.iPage = 1; render(); }
    else if (t.id === 'i-size') { ui.iSize = +t.value; ui.iPage = 1; render(); }
    else if (t.id === 'c-cat') { ui.care.cat = t.value; render(); }
    else if (t.id === 'c-state') { ui.care.state = t.value; render(); }
    else if (t.id === 'ev-psy') { ui.evPsy = t.value; render(); }
  });
  app.addEventListener('input', (e) => {
    if (e.target.id !== 'c-name') return;
    ui.care.name = e.target.value; render();
    const x = $('#c-name'); x.focus(); x.setSelectionRange(x.value.length, x.value.length);
  });
  app.addEventListener('submit', (e) => {
    if (e.target.id !== 'i-search') return;
    e.preventDefault();
    const parsed = D.parseSearch($('#i-term').value);
    if (parsed.error) { ui.searchErr = parsed.error; render(); const x = $('#i-term'); if (x) x.focus(); return; }
    const e2 = denied('search'); if (e2) { D.toast(e2); return; }
    ui.searchErr = ''; ui.search = parsed;
    log('contact.search', { details: { type: parsed.type === 'phone' ? 'téléphone' : 'e-mail', resultats: searchResults().length } });
    render();
    D.toast('Recherche journalisée : compte, date, type, nombre de résultats. Le numéro ou l\'e-mail saisi n\'est pas écrit dans le journal.');
  });

  function bindFiche(r) {
    const q = (s) => fdlg.querySelector(s);
    const on = (id, fn) => { const b = q(id); if (b) b.addEventListener('click', fn); };
    on('#fiche-close', () => closeFiche());
    fdlg.querySelectorAll('[data-contact]').forEach((b) => b.addEventListener('click', () => {
      const res = revealContact(b.dataset.contact);
      if (!res.err) ui.contacts[b.dataset.contact] = { phone: res.phone, email: res.email };
      run(res, 'Affichage des coordonnées journalisé (date, compte, dossier).', true);
    }));
    fdlg.querySelectorAll('[data-careclose]').forEach((b) => b.addEventListener('click', () => confirmCareClose(b.dataset.careclose)));
    const synth = q('#f-synth');
    if (synth) synth.addEventListener('input', () => { const n = synth.value.length; const k = q('#f-count'); k.textContent = n + ' / ' + D.SYNTH_MAX; k.classList.toggle('over', n > D.SYNTH_MAX); });
    // « Aucun » / « Ne souhaite pas répondre » décochent les autres antécédents (et inversement)
    fdlg.querySelectorAll('input[name="f-ant"]').forEach((x) => x.addEventListener('change', () => {
      if (!x.checked) return;
      const solo = x.value === 'Aucun' || x.value === 'Ne souhaite pas répondre';
      fdlg.querySelectorAll('input[name="f-ant"]').forEach((y) => { if (y !== x && (solo || y.value === 'Aucun' || y.value === 'Ne souhaite pas répondre')) y.checked = false; });
    }));
    // Toute saisie est gardée en mémoire (brouillon local), pour ne rien perdre lors d'un rafraîchissement de la fiche
    fdlg.querySelectorAll('.fiche-body input, .fiche-body select, .fiche-body textarea').forEach((x) => x.addEventListener(x.tagName === 'TEXTAREA' || x.type === 'text' ? 'input' : 'change', () => { if (editable(r) && x.closest('.f-card')) ui.drafts[r.id] = readFiche(); }));
    on('#f-attempt', () => run(recordAttempt(r.id), 'Appel sans réponse enregistré : le dossier reste « à faire ».', true));
    on('#f-save', () => { const f = readFiche(); const res = saveDraft(r.id, f); if (!res.err) delete ui.drafts[r.id]; run(res, 'Brouillon enregistré. Vous pourrez le reprendre plus tard.', true); });
    on('#f-validate', () => {
      const f = readFiche(); ui.drafts[r.id] = f;
      const bad = checkFields(r, f, true);
      if (bad) { run(fail(bad), '', true); return; }
      modal('Valider le rapport ?', '<p><b>Validation définitive : aucune correction ne sera possible.</b> Relisez chaque champ avant de confirmer.</p><p>Le rapport d\'entretien est généré. Vous pourrez ensuite l\'envoyer à la personne et enregistrer la décision de prise en charge.</p>',
        () => { const res = validateReport(r.id, f); if (!res.err) delete ui.drafts[r.id]; run(res, 'Rapport validé et verrouillé. Enregistrez maintenant la décision.', true); }, 'Valider le rapport');
    });
    on('#f-preview', () => {
      const f = editable(r) ? readFiche() : null;
      const res = previewReport(r.id, f);
      if (!res.err && f) delete ui.drafts[r.id];
      run(res, '', true);
      if (!res.err) modal(reportValidated(r) ? 'Rapport d\'entretien' : 'Aperçu du rapport (brouillon)', reportHtml(r),
        reportValidated(r) ? () => { const x = exportReport(r.id); run(x, x.err ? '' : 'Rapport prêt : choisissez « Enregistrer au format PDF ». Extraction journalisée.', true); if (!x.err) printReport(r); } : null,
        reportValidated(r) ? 'Extraire (PDF)' : null, true, 'Fermer');
    });
    on('#f-share', () => {
      const via = r.email ? 'par e-mail à <b>' + esc(D.maskEmail(r.email)) + '</b> (adresse du test)' : 'par SMS au numéro du test';
      const active = r.shares.some((s) => !s.revokedAt && +s.expiresAt > +D.clock());
      modal('Envoyer le rapport à la personne', '<p>Un message <b>sans aucune donnée de santé</b> sera envoyé ' + via + ' : « Un document de YODAN vous attend ». Il contient un lien valable ' + D.SHARE_HOURS + ' h ; la personne confirme son identité par un code reçu au même endroit.' + (active ? ' Le lien envoyé précédemment sera annulé.' : '') + '</p>',
        () => { const res = shareReport(r.id); run(res, res.err ? '' : 'Rapport envoyé (' + (res.channel === 'email' ? 'e-mail' : 'SMS') + ').', true); }, 'Envoyer');
    });
    on('#f-export', () => { const res = exportReport(r.id); run(res, res.err ? '' : 'Rapport prêt : choisissez « Enregistrer au format PDF ». Extraction journalisée.', true); if (!res.err) printReport(r); });
    fdlg.querySelectorAll('input[name="dec"]').forEach((x) => x.addEventListener('change', () => { q('#dec-motif-wrap').hidden = x.value !== 'cancelled'; }));
    on('#dec-save', () => {
      const x = fdlg.querySelector('input[name="dec"]:checked');
      if (!x) { run(fail('Choisissez une décision.'), '', true); return; }
      const reason = q('#dec-motif').value;
      if (x.value === 'cancelled' && !reason) { run(fail('Choisissez le motif de l\'annulation.'), '', true); return; }
      const label = x.value === 'validated' ? 'Prise en charge confirmée' : 'Prise en charge annulée';
      modal('Enregistrer la décision ?', '<p><b>' + label + '</b> pour le dossier ' + esc(r.id) + '. La décision est définitive et inscrite dans l\'historique (sans le motif).' + (x.value === 'validated' ? ' Le dossier entre dans « À prendre en charge ».' : '') + '</p>',
        () => run(decide(r.id, x.value, reason), 'Décision enregistrée : ' + label.toLowerCase() + '.', true), 'Enregistrer');
    });
    on('#close-save', () => {
      const reason = q('#close-motif').value;
      if (!reason) { run(fail('Choisissez le motif de clôture.'), '', true); return; }
      modal('Clore le dossier sans entretien ?', '<p>Le dossier ' + esc(r.id) + ' sera clos et sortira de la file. Cette clôture est définitive.</p>', () => run(closeManually(r.id, reason), 'Dossier clos sans entretien.', true), 'Clore');
    });
  }

  /* ------------------------------------------------------------------
   * 8. Notes UX (par onglet)
   * ------------------------------------------------------------------ */
  const testsBox = () => (window.__tests ? '<p class="tests-box ' + (window.__tests.ko ? 'ko' : 'ok') + '">Tests de cohérence : <b>' + window.__tests.ok + ' OK / ' + window.__tests.ko + ' KO</b>' + (window.__tests.ko ? ' (détail dans la console)' : '') + '</p>'
    : '<p class="small">Tests de cohérence : ouvrir <code>index.html?tests=1</code>.</p>');
  const WHO = '<span class="tag">Qui voit quoi</span><ul><li><b>Admin YODAN</b> : tout, y compris les Entretiens avec toutes les fonctions du psychologue, <b>À prendre en charge</b> et toutes les évaluations. Historique isolé tout à droite.</li>' +
    '<li><b>Psychologue</b> : <b>Entretiens</b> et <b>Mes évaluations</b> (les siennes seulement). Pas de tableau de bord, pas d\'À prendre en charge, pas d\'administration.</li>' +
    '<li><b>LONACI</b> : seulement les chiffres globaux, effectifs de 0 à 4 masqués (inchangé). Ne voit jamais un nom, une fiche ni un rapport.</li></ul>';
  const DIFF = '<span class="tag">Changements v3 (demande du 12/12/2026)</span><ul>' +
    '<li>Mise à jour de la v2 : écrans, blocs, graphiques et textes déjà validés <b>repris à l\'identique</b> ; seuls les points ci-dessous changent.</li>' +
    '<li><b>Nouveau circuit</b> : Test → <b>Entretien</b> → rapport validé et décision → <b>À prendre en charge</b>. Plus de phase d\'appel par l\'Admin YODAN : la liste « Dossiers à risque » du tableau de bord est <b>supprimée</b>, ses informations sont reportées dans l\'onglet <b>Entretiens</b> (contact, test, profil, score, demande d\'appel et d\'accompagnement, recherche 9999).</li>' +
    '<li>Nouvel onglet <b>À prendre en charge</b> (comme Entreprise & Mutuelle) : nom, dossier, téléphone, niveau, en cours / close, depuis, psychologue, « Passer à clos ».</li>' +
    '<li><b>Fiche du dossier en fenêtre</b>, sur le modèle de la fiche psychologue d\'Entreprise & Mutuelle : résultat en couleur, réponses, interprétation, avis du psychologue, informations sur la personne, générer le rapport, envoi. <b>Pas d\'avis orienté décision</b> (pas de rôle décideur).</li>' +
    '<li><b>Nouveaux champs</b> dans la fiche : nom, prénom, statut matrimonial, nombre d\'enfants, antécédents (alcool, tabac, cannabis, autre drogue…), remplis au fil de l\'entretien.</li>' +
    '<li><b>Évaluations par le psychologue</b> (comme la CNPS) : lien unique ou test rempli avec la personne ; liste personnelle, et dossier reporté dans les Entretiens.</li>' +
    '<li>Onglet <b>Historique</b> isolé tout au fond à droite.</li></ul>' +
    '<span class="tag">Ajustements (2e retour du 12/12/2026)</span><ul>' +
    '<li><b>Boutons de démo retirés</b> de l\'interface (ex. « Simuler le remplissage » d\'un lien). Seul l\'outil « Remplir (fictif) » de la barre de la maquette reste (il ne fait pas partie de l\'écran).</li>' +
    '<li><b>Export CSV sur chaque page</b> (bouton « Exporter la liste » en haut) : Entretiens, À prendre en charge, Évaluations, Psychologues, Historique. Il contient <b>tout ce que la liste affiche</b> à la personne connectée (mêmes colonnes, nom et coordonnées compris), avec les filtres en cours, toutes les pages. Coordonnées <b>réservées à l\'Admin YODAN</b> (comme à l\'écran : en clair pour un dossier ouvert, masquées pour un dossier terminé) ; le psychologue exporte sans téléphone ni e-mail. Rien de plus que l\'écran (ni avis, ni antécédents, ni motif). Chaque export est journalisé (page, lignes, nombre de dossiers avec coordonnées). Le tableau de bord garde ses deux exports.</li>' +
    '<li><b>Rapport d\'entretien</b> mis en page comme Entreprise & Mutuelle : en-tête (dossier, date, psychologue), informations sur la personne, I. Résultats (9 réponses), II. Interprétation, III. Avis. <b>« Extraire (PDF) »</b> ouvre l\'impression du rapport seul (« Enregistrer au format PDF ») ; en production, PDF généré côté serveur.</li>' +
    '<li>Bloc <b>« Clore sans entretien » retiré pour l\'instant</b> (fiche et filtre) ; aucune donnée fictive n\'est donc close sans entretien. La règle reste écrite pour la réactiver.</li></ul>' +
    '<span class="tag">Écarts volontaires</span><ul>' +
    '<li>Statistiques : <b>mêmes blocs</b>. « Pris en charge » = prise en charge <b>confirmée après l\'entretien</b> (avant : accepté au téléphone). « À appeler » devient « <b>Entretiens en attente</b> » ; « Prise en charge refusée » devient « Non pris en charge (annulée) ».</li>' +
    '<li>Fiche d\'appel (« Appeler » : validée / injoignable / refusée) supprimée : le psychologue note un <b>appel sans réponse</b> dans la fiche. La clôture sans entretien est retirée pour l\'instant.</li>' +
    '<li>Données fictives régénérées comme si le nouveau circuit avait toujours existé (comptes psychologue créés en juin) ; « maintenant » = 12/12/2026.</li>' +
    '<li>Le résultat de la fiche reprend les <b>couleurs de la page résultat du joueur</b> (vert, orange, rouge), pas les bruns des graphiques.</li></ul>';
  const QUESTIONS_V3 = '<span class="tag">Questions à valider</span><ol class="questions">' +
    '<li><b>Nouveaux champs</b> (nom, prénom, statut matrimonial, enfants, antécédents) : à quoi sert chacun ? En particulier le <b>nombre d\'enfants</b> et le <b>nom</b> (la personne était jusqu\'ici identifiée par son seul numéro). Obligatoires à la validation (avec « Ne souhaite pas répondre »), sauf nom et prénom : OK ?</li>' +
    '<li>Liste des <b>antécédents</b> : Alcool, Tabac, Cannabis, Autre drogue, Aucun, Ne souhaite pas répondre. À compléter (médicaments détournés, jeux vidéo…) ?</li>' +
    '<li><b>Qui décide</b> après l\'entretien : le psychologue qui valide le rapport (et l\'Admin YODAN) ? Le psychologue voit-il aussi l\'onglet « À prendre en charge » ?</li>' +
    '<li><b>Envoi du rapport</b> : à la personne elle-même, par e-mail sinon SMS, lien 24 h + code. Faut-il une version allégée (sans antécédents) ?</li>' +
    '<li><b>Lien unique d\'évaluation</b> : durée de validité (24 h ici ; 60 min à la CNPS) ?</li>' +
    '<li><b>Évaluations en zone verte</b> faites par un psychologue : vont-elles aussi dans les Entretiens (choix de la maquette) ?</li>' +
    '<li><b>Dossiers déjà pris en charge par appel</b> dans l\'application : on les considère « pris en charge » sans entretien, ou on les remet dans la file ?</li>' +
    '<li><b>Sans « Clore sans entretien »</b>, une personne injoignable reste « à faire » (avec ses appels sans réponse). Faut-il un délai ou une autre issue en attendant ?</li>' +
    '<li><b>Rapport envoyé à la personne</b> : il contient ses antécédents et son statut familial. On garde, ou version sans ces champs ?</li></ol>';
  const SECU = '<span class="tag">Sécurité et conformité (pour l\'implémentation)</span><ul>' +
    '<li><b>Analyse d\'impact (AIPD) à mettre à jour</b> : les antécédents (alcool, drogues) sont des <b>données de santé</b>, et le nom rend le dossier directement identifiant.</li>' +
    '<li><b>Séparation identité / clinique</b> : nom et prénom rangés avec le téléphone (coffre identité), avis et antécédents chiffrés (AES-256) côté clinique, reliés par le numéro de dossier.</li>' +
    '<li>Chaque ouverture de fiche, lecture de l\'avis, affichage de coordonnées, aperçu, envoi et extraction du rapport est <b>journalisé</b> (qui, quand, quel dossier), jamais le contenu.</li>' +
    '<li>Lien d\'évaluation : jeton aléatoire, seule son <b>empreinte</b> est en base, usage unique lié au premier appareil, expiration (comme <code>SelfEvaluationLink</code> de la CNPS). QR code généré côté serveur, sans service externe.</li>' +
    '<li>Nouvelles tables (fiche enrichie, envois du rapport, évaluations) à signaler au <b>service central de purge</b>.</li></ul>';
  const NOTES = {
    interviews: () => '<h2>Onglet Entretiens</h2>' + testsBox() + '<ul><li>Arrivent ici directement : les <b>demandes de contact</b> de la page résultat, les dossiers ajoutés après un <b>appel au 9999</b>, et les <b>évaluations</b> faites par un psychologue.</li>' +
      '<li>Reprend les colonnes de l\'ancienne liste « Dossiers à risque » (priorité, contact à la demande, date et ancienneté du test, commune, âge, sexe, plateforme, canal, score, appel, accompagnement) et ajoute l\'état de l\'entretien.</li>' +
      '<li>Tri : à traiter d\'abord, jeu excessif en tête, puis du plus ancien au plus récent. Tuiles et filtres (état, origine, « Mes évaluations »), pagination.</li>' +
      '<li>« Appel sans réponse » (dans la fiche) : la tentative est datée, le dossier reste « à faire ». <b>« Clore sans entretien » est retiré pour l\'instant</b> (demande du 12/12).</li>' +
      '<li>« Ouvrir » affiche la <b>fiche en fenêtre</b> : la liste reste en place derrière.</li>' +
      (role() === 'psy' ? '<li>Profil Psychologue : changez de psychologue dans la barre pour voir l\'historique nommer la bonne personne.</li>' : '') + '</ul>' + DIFF + WHO + QUESTIONS_V3,
    care: () => '<h2>À prendre en charge</h2>' + testsBox() + '<ul><li>Exactement les dossiers dont la <b>prise en charge est confirmée</b> après l\'entretien (rapport validé, puis décision).</li>' +
      '<li>Nom (renseigné dans la fiche) ou « Non communiqué » ; clic sur le nom : la fiche s\'ouvre en fenêtre. Téléphone à la demande (journalisé).</li>' +
      '<li>« Passer à clos » : fin de la prise en charge, sans toucher à l\'entretien. Filtres : nom ou dossier, niveau, état.</li></ul>' + WHO + QUESTIONS_V3,
    evals: () => '<h2>' + (role() === 'psy' ? 'Mes évaluations' : 'Évaluations') + '</h2>' + testsBox() + '<ul><li>Comme pour la CNPS : <b>par assistance</b> (le psychologue remplit le test avec la personne, écran ① en mode assisté) ou <b>par lien unique</b> (la personne remplit seule).</li>' +
      '<li>Lien : valable ' + D.LINK_HOURS + ' h, une seule fois, un seul appareil ; affiché <b>une seule fois</b> avec son QR code ; annulable tant qu\'il n\'a pas servi.</li>' +
      '<li>Test terminé : le dossier va <b>directement dans les Entretiens</b> (origine « Évaluation avec un psychologue », filtre « Mes évaluations ») et reste dans cette liste. Il compte dans les statistiques comme tout test.</li>' +
      '<li>Psychologue : ses évaluations seulement. Admin YODAN : toutes, filtre par psychologue.</li>' +
      '<li>Essayez : « Générer un lien unique » ou « Remplir avec la personne ». Les liens déjà remplis par des personnes sont dans la liste (données fictives).</li></ul>' + SECU + QUESTIONS_V3,
    psy: () => '<h2>Comptes psychologue</h2>' + testsBox() + '<ul><li>Réservé à l\'Admin YODAN : créer, désactiver, réactiver. <b>Jamais de suppression</b>.</li>' +
      '<li><b>v4 · e-mail d\'invitation</b> à la création : lien unique valable 72 h pour choisir son mot de passe (écran ④). <b>Plus de mot de passe provisoire</b> affiché à l\'administrateur.</li>' +
      '<li>Statuts : <b>Invitation envoyée</b> (lien valable jusqu\'au…), <b>Invitation expirée</b>, Actif, Désactivé. « Renvoyer l\'invitation » tant que le compte n\'est pas activé : l\'ancien lien ne marche plus.</li>' +
      '<li>Connexion avec double vérification (code par e-mail), comme aujourd\'hui. Un compte désactivé rend son lien d\'invitation inutilisable.</li>' +
      '<li>Essayez : créez un compte (adresse en <code>@exemple.test</code>), puis ouvrez « ✉ Boîte mail » dans la barre de la maquette et cliquez sur « Activer mon compte ».</li>' +
      '<li>Colonnes : rapports validés, évaluations.</li></ul>' + window.PJR.auth.diffPsy() + window.PJR.auth.questions(),
  };
  const FICHE_NOTES = () => '<h2>Fiche du dossier (fenêtre)</h2>' + testsBox() + '<ul><li>Modèle : fiche psychologue d\'Entreprise & Mutuelle. En haut, les <b>coordonnées</b> (à la demande) et les appels sans réponse.</li>' +
    '<li>À gauche : <b>I. Résultats</b> en couleur (zone, catégorie, score, les 9 réponses), <b>II. Interprétation</b>, <b>III. Avis du psychologue</b> (date, concordance, synthèse, orientation).</li>' +
    '<li>À droite : <b>informations sur la personne</b> (nouveau), informations du test, <b>1- Rapport</b> (aperçu, puis générer, envoyer à la personne, extraire), <b>2- Décision</b>. Le bloc « Clore sans entretien » est retiré pour l\'instant.</li>' +
    '<li>Brouillon qu\'on reprend ; « Valider le rapport » <b>verrouille</b> la fiche. La décision s\'ouvre ensuite ; « confirmée » met le dossier dans « À prendre en charge ».</li>' +
    '<li>Pas d\'avis orienté décision ni de commentaire au décideur : pas de rôle décideur.</li></ul>' + SECU + QUESTIONS_V3;
  function notes() {
    if (ui.caseId && fdlg.open) return FICHE_NOTES();
    const p = ui.page;
    if (p === 'dashboard') return D.notes().replace('<h2>③ Tableau de bord</h2>', '<h2>③ Tableau de bord</h2>' + testsBox()) + DIFF + WHO;
    if (p === 'history') return '<h2>Historique</h2>' + testsBox() + window.PJR.journal.notes() + DIFF;
    return NOTES[p]();
  }

  window.PJR.circuit = {
    render, notes, go, onRole, ui, openFiche, closeFiche, showTimeline, confirm9999, modal, closeModal, renderFiche, reportHtml,
    // règles (utilisées par l'écran et par tests.js)
    addFrom9999, recordAttempt, revealContact, openInterview, saveDraft, validateReport, previewReport, decide, closeManually, shareReport, exportReport, closeCare,
    viewTimeline, timelineItems, createEvalLink, cancelEvalLink, startAssisted, finishEval, simulateLinkFill, evalList,
    createPsychologist, resendInvite, psyStatus, setPsychologistActive, loginState, interviewQueue, interviewTiles, careList, checkFields, exportRows, exportRowsFor, exportPage, reportDocument, printReport, EXPORT_PAGES,
    can, me, allowed, PERMS, ROLE_LABELS, TABS, editable, personName,
  };
})();
