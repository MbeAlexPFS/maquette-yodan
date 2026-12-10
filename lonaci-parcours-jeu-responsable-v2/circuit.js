/* Maquette Lonaci v2 — circuit Appel → Entretien → Prise en charge (plan d'action v3 du 07/12/2026).
   Ce fichier ajoute à l'écran ③ existant :
   - les RÈGLES du circuit (chaque action vérifie le rôle et l'état du dossier, puis écrit dans le journal) ;
   - les onglets du back-office, comme l'application : Tableau de bord · Entretiens · Historique · Psychologues ;
   - la file et la fiche d'entretien, les comptes psychologue et l'historique d'un dossier.
   Données 100 % FICTIVES. Le statut d'un dossier est toujours CALCULÉ par PJR.dash.statusOf (une seule fonction). */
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
  const refresh = (r) => { r.status = D.statusOf(r); };
  const fail = (err) => ({ err });
  const uname = (id) => { const u = user(id); return u ? u.name + (u.active ? '' : ' (désactivé)') : 'Système'; };

  /* ------------------------------------------------------------------
   * 1. Droits : refus par défaut (plan d'action §5 « Qui voit quoi »)
   * ------------------------------------------------------------------ */
  const PERMS = {
    dashboard: ['yodan', 'lonaci'], call: ['yodan'], exportList: ['yodan'], history: ['yodan'], accounts: ['yodan'],
    interview: ['yodan', 'psy'], timeline: ['yodan', 'psy'], contact: ['yodan', 'psy'],
  };
  const can = (perm) => (PERMS[perm] || []).includes(role()) && !!me() && me().active;
  const denied = (perm) => (can(perm) ? null : (me() && !me().active ? 'Compte désactivé : aucune action possible.' : 'Action non autorisée pour ce profil.'));

  /* ------------------------------------------------------------------
   * 2. Actions (règles métier). Succès : { ok: true, … } ; refus : { err: 'message' }.
   *    Le journal ne reçoit jamais de contenu : ni synthèse, ni motif, ni téléphone, ni e-mail (règle 4.1.4).
   * ------------------------------------------------------------------ */
  /** Résultat d'un appel sortant : prise en charge validée / injoignable / refus. La prise en charge commence par un entretien. */
  function recordCall(id, issue, motif) {
    const e = denied('call'); if (e) return fail(e);
    const r = find(id);
    if (!r || r.status !== 'wait') return fail('Ce dossier n\'est plus « À appeler ».');
    if (!['done', 'injoignable', 'refus'].includes(issue)) return fail('Choisissez le résultat de l\'appel.');
    if (issue === 'refus' && !D.REFUS_MOTIFS.includes(motif)) return fail('Choisissez le motif du refus.');
    const at = D.now(), by = me().id;
    if (issue === 'done') { r.pecAt = at; r.accept = { at, by, origin: 'call' }; r.itwDue = true; log('care.call', { at, dossier: id, details: { issue: 'Prise en charge validée' } }); }
    else if (issue === 'injoignable') { r.attempts = (r.attempts || []).concat(at); log('care.unreachable', { at, dossier: id, details: { tentative: r.attempts.length } }); }
    else { r.refusAt = at; r.refusMotif = motif; log('care.refused', { at, dossier: id }); }
    refresh(r);
    return { ok: true };
  }
  /** Appel reçu au 9999 (dossier retrouvé par recherche, sans demande d'appel) : prise en charge, entretien à faire. */
  function take9999(id) {
    const e = denied('call'); if (e) return fail(e);
    const r = find(id);
    if (!r || r.status !== 'none') return fail('Seul un dossier à risque sans demande d\'appel peut être pris en charge depuis la recherche.');
    const at = D.now();
    r.pecAt = at; r.accept = { at, by: me().id, origin: 'phone_9999' }; r.itwDue = true;
    log('care.take', { at, dossier: id, details: { origine: 'Appel reçu (9999)' } });
    refresh(r);
    return { ok: true };
  }
  /** Coordonnées : à la demande, pour contacter la personne ; chaque affichage est journalisé. */
  function revealContact(id) {
    const e = denied('contact'); if (e) return fail(e);
    const r = find(id);
    if (!r || !(r.status === 'wait' || (r.status === 'done' && !r.cancelled && !r.closed))) return fail('Coordonnées non disponibles pour ce dossier.');
    log('contact.view', { dossier: id });
    return { ok: true, phone: r.phone, email: r.email };
  }
  /** Ouverture d'une fiche d'entretien (journalisée) ; lecture de la synthèse journalisée à part. */
  function openInterview(id) {
    const e = denied('interview'); if (e) return fail(e);
    const r = find(id);
    if (!r || !D.interviewState(r)) return fail('Aucun entretien n\'est prévu pour ce dossier.');
    log('interview.open', { dossier: id });
    if (r.interview && r.interview.synthesis) log('interview.view_synthesis', { dossier: id });
    return { ok: true };
  }
  function checkFields(r, f, strict) {
    const synth = String(f.synthesis || '');
    if (synth.length > D.SYNTH_MAX) return 'Synthèse trop longue : ' + D.SYNTH_MAX + ' caractères au plus.';
    if (f.date) {
      if (f.date < D.isoDay(r.pecAt)) return 'La date de l\'entretien ne peut pas précéder la prise en charge (' + fmtD(r.pecAt) + ').';
      if (f.date > D.isoDay(D.TODAY)) return 'La date de l\'entretien ne peut pas être dans le futur.';
    }
    if (strict && !f.date) return 'Indiquez la date de l\'entretien.';
    if (strict && !synth.trim()) return 'Rédigez la synthèse de l\'entretien.';
    return null;
  }
  const editable = (r) => !!r && ['a_faire', 'en_cours'].includes(D.interviewState(r));
  function saveDraft(id, f) {
    const e = denied('interview'); if (e) return fail(e);
    const r = find(id);
    if (!editable(r)) return fail('Cette fiche ne se modifie plus.');
    const bad = checkFields(r, f, false); if (bad) return fail(bad);
    const at = D.now(), by = me().id;
    r.interview = Object.assign(r.interview || { createdBy: by, createdAt: at, validatedAt: null, validatedBy: null },
      { status: 'brouillon', date: f.date || '', synthesis: String(f.synthesis || ''), updatedAt: at, updatedBy: by });
    log('interview.save', { at, dossier: id });
    return { ok: true };
  }
  function validateInterview(id, f) {
    const e = denied('interview'); if (e) return fail(e);
    const r = find(id);
    if (!editable(r)) return fail('Cette fiche est déjà validée.');
    const bad = checkFields(r, f, true); if (bad) return fail(bad);
    const at = D.now(), by = me().id;
    r.interview = Object.assign(r.interview || { createdBy: by, createdAt: at },
      { status: 'valide', date: f.date, synthesis: String(f.synthesis), updatedAt: at, updatedBy: by, validatedAt: at, validatedBy: by });
    log('interview.validate', { at, dossier: id });
    return { ok: true };
  }
  /** Décision unique et définitive, possible seulement une fois la fiche validée. Annulation : motif de la liste fermée. */
  function decide(id, decision, reason) {
    const e = denied('interview'); if (e) return fail(e);
    const r = find(id);
    if (!r || D.interviewState(r) !== 'decision') return fail('Décision possible seulement après la validation de la fiche, et une seule fois.');
    if (!['validated', 'cancelled'].includes(decision)) return fail('Choisissez une décision.');
    if (decision === 'cancelled' && !D.CANCEL_REASONS.includes(reason)) return fail('Choisissez le motif de l\'annulation.');
    const at = D.now(), by = me().id;
    if (decision === 'validated') { r.taken = { at, by }; log('care.decided', { at, dossier: id }); }
    else { r.cancelled = { at, by, reason }; log('care.cancelled', { at, dossier: id }); }
    refresh(r);
    return { ok: true };
  }
  /** Clôture sans entretien : motif obligatoire ; possible sur une fiche à faire ou en cours, jamais une fois validée. */
  function closeManually(id, reason) {
    const e = denied('interview'); if (e) return fail(e);
    const r = find(id);
    if (!editable(r)) return fail('Clôture impossible : la fiche est déjà validée, ou le dossier n\'attend pas d\'entretien.');
    if (!D.CLOSE_REASONS.includes(reason)) return fail('Choisissez le motif de clôture.');
    const at = D.now();
    r.closed = { at, by: me().id, reason };
    log('care.closed_manual', { at, dossier: id });
    refresh(r);
    return { ok: true };
  }
  /** Chronologie d'un dossier : test terminé + entrées du journal (qui, quand, quoi), jamais de contenu. */
  function timelineItems(id) {
    const r = find(id), J = window.PJR.journal;
    const items = [{ at: r.date, what: 'Test terminé', who: 'Participant (sans compte)' }];
    J.entries.filter((x) => x.dossier === id).forEach((x) => items.push({ at: x.at, what: J.LABEL[x.action] || x.action, who: uname(x.who), role: ROLE_LABELS[(user(x.who) || {}).role] || '' }));
    return items.sort((a, b) => a.at - b.at);
  }
  function viewTimeline(id) {
    const e = denied('timeline'); if (e) return fail(e);
    if (!find(id)) return fail('Dossier introuvable.');
    log('case.timeline', { dossier: id });
    return { ok: true, items: timelineItems(id) };
  }

  /* ---------- Comptes psychologue (Admin YODAN) ---------- */
  const ROLE_LABELS = { admin: 'Admin YODAN', psy: 'Psychologue', lonaci: 'LONACI' };
  /** Mot de passe provisoire fictif : affiché une seule fois, jamais stocké en clair ni journalisé. */
  function tempPassword() {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const v = new Uint32Array(16); (window.crypto || window.msCrypto).getRandomValues(v);
    return Array.from(v, (x) => A[x % A.length]).join('');
  }
  function createPsychologist(f) {
    const e = denied('accounts'); if (e) return fail(e);
    const name = String(f.name || '').trim(), email = String(f.email || '').trim().toLowerCase();
    if (!name) return fail('Indiquez le nom.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Adresse e-mail invalide.');
    if (D.USERS.some((u) => u.email.toLowerCase() === email)) return fail('Un compte existe déjà avec cette adresse e-mail.');
    const at = D.now();
    const u = { id: Math.max(...D.USERS.map((x) => x.id)) + 1, name, role: 'psy', email, active: true, createdAt: at, mustChangePassword: true, tempExpiresAt: new Date(+at + 3 * DAY) };
    D.USERS.push(u);
    log('account.create', { at, target: u.id });
    return { ok: true, user: u, tempPassword: tempPassword() };
  }
  function resetTempPassword(uid) {
    const e = denied('accounts'); if (e) return fail(e);
    const u = user(uid);
    if (!u || u.role !== 'psy' || !u.active || !u.mustChangePassword) return fail('Possible seulement tant que la première connexion n\'a pas eu lieu.');
    const at = D.now(); u.tempExpiresAt = new Date(+at + 3 * DAY);
    log('account.temp_password', { at, target: u.id });
    return { ok: true, tempPassword: tempPassword() };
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
  /** Connexion (tous rôles) : compte désactivé refusé ; provisoire expiré refusé ; sinon, changement obligatoire à la 1re connexion. */
  function loginState(u, at) {
    if (!u.active) return 'refusée (compte désactivé)';
    if (u.mustChangePassword) return +at > +u.tempExpiresAt ? 'refusée (mot de passe provisoire expiré)' : 'code de double vérification, puis nouveau mot de passe obligatoire';
    return 'code de double vérification';
  }

  /* ------------------------------------------------------------------
   * 3. File des entretiens
   * ------------------------------------------------------------------ */
  const ITW_FILTERS = [['todo', 'À traiter (à faire, en cours, décision)'], ['a_faire', 'À faire'], ['en_cours', 'En cours'], ['decision', 'Validés · décision à enregistrer'],
    ['decides', 'Décidés (confirmés, annulés)'], ['clos', 'Clos sans entretien'], ['all', 'Tous']];
  /** Dossiers pris en charge avec un entretien prévu, du plus ancien au plus récent (file commune à tous les psychologues). */
  function interviewQueue(filter) {
    return recs.filter((r) => { const i = D.interviewState(r); return i && (
      filter === 'all' ? true
        : filter === 'todo' ? D.ITW_OPEN.includes(i)
          : filter === 'decides' ? i === 'confirme' || i === 'annule'
            : i === filter); }).sort((a, b) => a.pecAt - b.pecAt);
  }
  const interviewTiles = () => ({ a_faire: interviewQueue('a_faire').length, en_cours: interviewQueue('en_cours').length, decision: interviewQueue('decision').length });

  /* ------------------------------------------------------------------
   * 4. Navigation : onglets du back-office (comme l'application)
   * ------------------------------------------------------------------ */
  const ui = { page: 'dashboard', caseId: null, iFilter: 'todo', formErr: '', contacts: {} };
  const TABS = { yodan: [['dashboard', 'Tableau de bord'], ['interviews', 'Entretiens'], ['history', 'Historique'], ['psy', 'Psychologues']], psy: [['interviews', 'Entretiens']], lonaci: [] };
  const HOME = { yodan: 'dashboard', psy: 'interviews', lonaci: 'dashboard' };
  const tabOf = (page) => (page === 'fiche' ? 'interviews' : page);
  const allowed = (page) => (role() === 'lonaci' ? page === 'dashboard' : TABS[role()].some((t) => t[0] === tabOf(page)));
  const TITLES = {
    dashboard: ['Tableau de bord', 'Jeu responsable · test ICJE'],
    interviews: ['Entretiens', 'Dossiers pris en charge : entretien avec un psychologue · du plus ancien au plus récent'],
    fiche: ['Fiche d\'entretien', 'Entretien avec un psychologue YODAN'],
    history: ['Historique et journaux internes', 'Journal en écriture seule'],
    psy: ['Psychologues', 'Comptes des psychologues YODAN'],
  };

  function go(page, caseId) {
    ui.page = allowed(page) ? page : HOME[role()];
    if (caseId) ui.caseId = caseId;
    ui.formErr = '';
    render(); window.PJR.refreshNotes();
    $('#frame').scrollTop = 0;
  }
  function render() {
    if (!allowed(ui.page)) ui.page = HOME[role()];
    const p = ui.page;
    $('#page-tabs').hidden = role() === 'lonaci';
    $('#page-tabs').innerHTML = (TABS[role()] || []).map(([k, l]) => '<a href="#" data-go="' + k + '"' + (tabOf(p) === k ? ' aria-current="page"' : '') + '>' + l + (k === 'history' ? ' <span class="badge-yodan">YODAN</span>' : '') + '</a>').join('');
    const t = TITLES[p];
    $('#page-title').textContent = p === 'interviews' && role() === 'psy' ? 'Mes entretiens' : t[0];
    $('#page-sub').textContent = t[1];
    $('#live').hidden = p !== 'dashboard';
    $('#pg-dash').hidden = p !== 'dashboard';
    $('#pg-history').hidden = p !== 'history';
    $('#pg-app').hidden = !['interviews', 'fiche', 'psy'].includes(p);
    if (p === 'dashboard') { D.render(); return; }
    D.render(); // bandeau « qui » et données à jour
    if (p === 'history') { window.PJR.journal.render(); return; }
    $('#pg-app').innerHTML = p === 'interviews' ? viewInterviews() : p === 'fiche' ? viewFiche() : viewPsychologists();
    bindApp();
  }
  function onRole() {
    ui.contacts = {};
    $('#psy-pick-wrap').hidden = role() !== 'psy';
    syncPsyPick();
    if (ui.page === 'fiche') ui.page = 'interviews';
    if (!allowed(ui.page)) ui.page = HOME[role()];
    render();
  }
  function syncPsyPick() {
    const list = D.USERS.filter((u) => u.role === 'psy' && u.active && !u.mustChangePassword);
    if (!list.some((u) => u.id === window.PJR.state.psyId) && list.length) window.PJR.state.psyId = list[0].id;
    $('#psy-pick').innerHTML = list.map((u) => '<option value="' + u.id + '"' + (u.id === window.PJR.state.psyId ? ' selected' : '') + '>' + esc(u.name) + '</option>').join('');
  }

  /* ------------------------------------------------------------------
   * 5. Vues : Entretiens, fiche, Psychologues
   * ------------------------------------------------------------------ */
  function stateBadge(r) {
    const i = D.interviewState(r);
    const cls = { a_faire: 'b-afaire', en_cours: 'b-encours', decision: 'b-decision', confirme: 'b-done', annule: 'b-annule', clos: 'b-clos' }[i];
    return '<span class="badge ' + cls + '">' + D.ITW_STEP[i] + '</span>';
  }
  const td = (l, html) => '<td data-l="' + l + '"><span>' + html + '</span></td>';
  function viewInterviews() {
    const t = interviewTiles(), list = interviewQueue(ui.iFilter);
    const last = {};
    window.PJR.journal.entries.forEach((x) => { if (x.dossier) last[x.dossier] = x; });
    let h = '<div class="tiles">' + [['a_faire', 'Entretiens à faire'], ['en_cours', 'Fiches en cours'], ['decision', 'Validés · décision à enregistrer']].map(([k, l]) =>
      '<button type="button" class="tile" data-tile="' + k + '" aria-pressed="' + (ui.iFilter === k) + '"><b>' + t[k] + '</b><span>' + l + '</span></button>').join('') + '</div>';
    h += '<section class="card"><div class="queue-head"><div><h2>File des entretiens</h2><p class="sub">File commune à tous les psychologues, du plus ancien au plus récent. Pas de coordonnées dans la liste : elles s\'affichent dans la fiche, et chaque affichage est journalisé.</p></div>' +
      '<label class="mini">Afficher<select id="i-filter">' + ITW_FILTERS.map(([k, l]) => '<option value="' + k + '"' + (ui.iFilter === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label></div>';
    h += '<div class="table-wrap"><table class="qtable" id="itable"><thead><tr><th scope="col">Dossier</th><th scope="col">Pris en charge le</th><th scope="col">Origine</th><th scope="col">Niveau · score</th><th scope="col">État</th><th scope="col">Dernière action</th><th scope="col">Action</th></tr></thead><tbody>';
    if (!list.length) h += '<tr><td colspan="7" class="muted">Aucun dossier pour ce filtre.</td></tr>';
    list.forEach((r) => {
      const i = D.interviewState(r), l = last[r.id];
      const btn = !D.ITW_OPEN.includes(i) ? 'Consulter' : i === 'a_faire' ? 'Ouvrir' : i === 'en_cours' ? 'Reprendre' : 'Décider';
      const age = Math.floor((D.TODAY - r.pecAt) / DAY);
      h += '<tr data-case="' + r.id + '">' + td('Dossier', '<b>' + r.id + '</b>') + td('Pris en charge le', fmtD(r.pecAt) + '<span class="tries">il y a ' + age + ' j</span>') +
        td('Origine', esc(D.ORIGIN[r.accept.origin])) + td('Niveau · score', '<span class="cat-dot" style="background:' + D.CATS[r.cat].c + '"></span>' + D.CATS[r.cat].l + ' · ' + r.score) +
        td('État', stateBadge(r)) + td('Dernière action', l ? esc(uname(l.who)) + '<span class="tries">' + fmtDT(l.at) + '</span>' : '—') +
        td('Action', '<button type="button" class="btn-act' + (btn === 'Consulter' ? ' sec' : '') + '" data-open="' + r.id + '">' + btn + '</button>') + '</tr>';
    });
    return h + '</tbody></table></div><p class="small muted">' + list.length + ' dossier(s)</p></section>';
  }
  const opt = (list, sel) => '<option value="">Choisir un motif…</option>' + list.map((m) => '<option' + (sel === m ? ' selected' : '') + '>' + esc(m) + '</option>').join('');
  function viewFiche() {
    const r = find(ui.caseId), itw = r.interview, i = D.interviewState(r);
    const canEdit = editable(r), ct = ui.contacts[r.id];
    let h = '<button type="button" class="back" data-go="interviews">← Retour à la file</button>';
    h += '<div class="itw-head"><h2>Dossier ' + r.id + '</h2>' + stateBadge(r) + '</div><div class="itw-grid">';
    h += '<section class="card"><h2>Le dossier</h2><dl class="facts"><dt>Test du</dt><dd>' + fmtD(r.date) + '</dd><dt>Niveau · score</dt><dd>' + D.CATS[r.cat].l + ' · ' + r.score + ' / 27</dd>' +
      '<dt>Pris en charge le</dt><dd>' + fmtDT(r.pecAt) + ' · ' + esc(uname(r.accept.by)) + '</dd><dt>Origine</dt><dd>' + esc(D.ORIGIN[r.accept.origin]) + '</dd><dt>Appels sans réponse</dt><dd>' + (r.attempts || []).length + '</dd></dl>' +
      (r.cancelled || r.closed ? '<p class="privacy">Prise en charge terminée : coordonnées plus nécessaires.</p>'
        : ct ? '<div class="contact-box">📞 <span class="phone-num">' + esc(ct.phone) + '</span>' + (ct.email ? '<br>✉ ' + esc(ct.email) : '<br><span class="muted">Pas d\'e-mail</span>') + '</div>'
          : '<div class="actions"><button type="button" class="btn-sec2" data-contact="' + r.id + '">Afficher les coordonnées</button></div><p class="privacy">Pour contacter la personne. Chaque affichage est inscrit dans l\'historique.</p>') + '</section>';
    h += '<section class="card"><h2>Fiche d\'entretien ' + (i === 'decision' || (itw && itw.status === 'valide') ? '<span class="badge b-done">Validée</span>' : itw ? '<span class="badge b-encours">En cours</span>' : '<span class="badge b-afaire">À faire</span>') + '</h2>';
    if (canEdit) {
      h += '<label class="field">Date de l\'entretien *<input type="date" id="f-date" value="' + esc(itw && itw.date || '') + '" min="' + D.isoDay(r.pecAt) + '" max="' + D.isoDay(D.TODAY) + '"></label>' +
        '<label class="field">Synthèse de l\'entretien *<textarea id="f-synth" maxlength="' + D.SYNTH_MAX + '" aria-describedby="f-count f-priv">' + esc(itw && itw.synthesis || '') + '</textarea>' +
        '<span class="counter" id="f-count">' + ((itw && itw.synthesis || '').length) + ' / ' + D.SYNTH_MAX + '</span></label>' +
        '<p class="privacy" id="f-priv">🔒 Visible des seuls psychologues et de l\'Admin YODAN. Chiffrée dans l\'application ; chaque lecture est inscrite dans l\'historique. Jamais transmise à LONACI.</p>' +
        (ui.formErr ? '<p class="err" role="alert">' + esc(ui.formErr) + '</p>' : '') +
        '<div class="actions"><button type="button" class="btn-sec2" id="f-save">Enregistrer le brouillon</button><button type="button" class="btn-main" id="f-validate">Valider la fiche…</button></div>' +
        (itw ? '<p class="small muted">Brouillon enregistré le ' + fmtDT(itw.updatedAt) + ' par ' + esc(uname(itw.updatedBy)) + '.</p>' : '');
    } else if (itw) {
      h += '<dl class="facts"><dt>Date de l\'entretien</dt><dd>' + (itw.date ? fmtD(new Date(itw.date + 'T12:00:00')) : '—') + '</dd></dl><div class="lockbox">' + esc(itw.synthesis || '') + '</div>' +
        (itw.status === 'valide' ? '<p class="lock-note">🔒 Validée le ' + fmtDT(itw.validatedAt) + ' par ' + esc(uname(itw.validatedBy)) + ' : la fiche ne se modifie plus.</p>' : '<p class="small muted">Brouillon non validé (prise en charge close).</p>');
    } else h += '<p class="small muted">Aucune fiche : dossier clos sans entretien.</p>';
    h += '</section>';
    const canDecide = i === 'decision';
    h += '<section class="card"><h2>Décision après l\'entretien</h2>';
    if (i === 'confirme') h += '<p class="stat-done">Prise en charge confirmée le ' + fmtDT(r.taken.at) + ' par ' + esc(uname(r.taken.by)) + '.</p>';
    else if (i === 'annule') h += '<p class="stat-refus">Prise en charge annulée le ' + fmtDT(r.cancelled.at) + ' par ' + esc(uname(r.cancelled.by)) + '.</p><p class="small">Motif : ' + esc(r.cancelled.reason) + '</p>';
    else if (i === 'clos') h += '<p class="stat-muted">Pas de décision : prise en charge close sans entretien le ' + fmtDT(r.closed.at) + ' par ' + esc(uname(r.closed.by)) + '.</p><p class="small">Motif : ' + esc(r.closed.reason) + '</p>';
    else {
      h += '<div class="choice" role="radiogroup" aria-label="Décision"><label class="' + (canDecide ? '' : 'off') + '"><input type="radio" name="dec" value="validated"' + (canDecide ? '' : ' disabled') + '><span><b>Prise en charge confirmée</b><small>L\'accompagnement par YODAN se poursuit.</small></span></label>' +
        '<label class="' + (canDecide ? '' : 'off') + '"><input type="radio" name="dec" value="cancelled"' + (canDecide ? '' : ' disabled') + '><span><b>Prise en charge annulée</b><small>L\'accompagnement s\'arrête, avec un motif obligatoire.</small></span></label></div>' +
        '<label class="field" id="dec-motif-wrap" hidden>Motif d\'annulation *<select id="dec-motif">' + opt(D.CANCEL_REASONS) + '</select><small>Liste fermée : pas de texte libre, pour ne pas écrire d\'information médicale inutile.</small></label>' +
        (canDecide ? '<div class="actions"><button type="button" class="btn-main" id="dec-save">Enregistrer la décision…</button></div>' : '<p class="disabled-why">Disponible après la validation de la fiche d\'entretien.</p>');
    }
    h += '</section>';
    if (canEdit) {
      h += '<section class="card"><h2>Clore sans entretien</h2><p class="sub">Par exemple, la personne ne s\'est jamais présentée. Le dossier sort de la file ; la clôture est inscrite dans l\'historique (sans le motif).</p>' +
        '<label class="field">Motif de clôture *<select id="close-motif">' + opt(D.CLOSE_REASONS) + '</select></label><div class="actions"><button type="button" class="btn-sec2" id="close-save">Clore le dossier…</button></div></section>';
    }
    h += '<section class="card wide"><h2>Historique du dossier</h2><p class="sub">Qui, quand, quoi. Jamais de contenu : ni synthèse, ni motif, ni coordonnées.</p>' + timelineHtml(timelineItems(r.id)) + '</section>';
    return h + '</div>';
  }
  function timelineHtml(items) {
    return '<ol class="tl">' + items.map((t) => '<li><time>' + fmtDT(t.at) + '</time>' + esc(t.what) + ' · <span class="who2">' + esc(t.who) + (t.role ? ' (' + esc(t.role) + ')' : '') + '</span></li>').join('') + '</ol>';
  }
  function viewPsychologists() {
    const psys = D.USERS.filter((u) => u.role === 'psy');
    const count = (id) => recs.filter((r) => r.interview && r.interview.validatedBy === id).length;
    let h = '<section class="card"><h2>Ajouter un psychologue</h2><p class="sub">Aucun e-mail n\'est envoyé : un <b>mot de passe provisoire</b> (valable 72 h) s\'affiche une seule fois, à transmettre vous-même. À la première connexion, après le code de double vérification, la personne choisit son mot de passe. Elle ne voit que l\'onglet Entretiens.</p>' +
      '<div class="form-inline"><label class="field">Nom<input id="p-name" autocomplete="off"></label><label class="field">E-mail<input id="p-email" type="email" autocomplete="off" placeholder="prenom.n@exemple.test"></label>' +
      '<button type="button" class="btn-main" id="p-add">Créer le compte</button></div>' + (ui.formErr ? '<p class="err" role="alert">' + esc(ui.formErr) + '</p>' : '') + '</section>';
    h += '<section class="card" style="margin-top:14px"><h2>Comptes</h2><p class="sub">Un compte n\'est jamais supprimé : il est désactivé. L\'historique garde le nom de l\'auteur des actions passées.</p><div class="table-wrap"><table class="qtable"><thead><tr><th scope="col">Nom</th><th scope="col">E-mail</th><th scope="col">Statut</th><th scope="col">Fiches validées</th><th scope="col">Action</th></tr></thead><tbody>' +
      psys.map((u) => '<tr>' + td('Nom', '<b>' + esc(u.name) + '</b>') + td('E-mail', esc(u.email)) + td('Statut',
        !u.active ? '<span class="badge b-clos">Désactivé le ' + fmtD(u.deactivatedAt) + '</span>'
          : u.mustChangePassword ? '<span class="badge b-afaire">Première connexion en attente</span><span class="tries">Provisoire valable jusqu\'au ' + fmtDT(u.tempExpiresAt) + '</span>'
            : '<span class="badge b-done">Actif</span>') + td('Fiches validées', count(u.id)) +
        td('Action', (u.active && u.mustChangePassword ? '<button type="button" class="btn-act sec" data-psy-temp="' + u.id + '">Nouveau provisoire</button> ' : '') +
          '<button type="button" class="btn-act' + (u.active ? ' sec' : '') + '" data-psy-toggle="' + u.id + '">' + (u.active ? 'Désactiver' : 'Réactiver') + '</button>') + '</tr>').join('') + '</tbody></table></div></section>';
    return h;
  }

  /* ------------------------------------------------------------------
   * 6. Fenêtre générique et événements
   * ------------------------------------------------------------------ */
  const mdlg = $('#mdlg');
  let onOk = null;
  function modal(title, html, ok, okLabel) {
    $('#mdlg-title').textContent = title;
    $('#mdlg-body').innerHTML = html;
    onOk = ok || null;
    $('#mdlg-ok').hidden = !ok; $('#mdlg-ok').textContent = okLabel || 'OK';
    $('#mdlg-cancel').textContent = ok ? 'Annuler' : 'Fermer';
    if (mdlg.showModal) mdlg.showModal(); else mdlg.setAttribute('open', '');
  }
  const closeModal = () => { if (mdlg.close) mdlg.close(); else mdlg.removeAttribute('open'); };
  $('#mdlg-cancel').addEventListener('click', closeModal);
  $('#mdlg-ok').addEventListener('click', () => { const f = onOk; closeModal(); if (f) f(); });

  /** Exécute une action : erreur → message dans la fiche + toast ; succès → toast, rafraîchissement. */
  function run(res, okMsg) {
    ui.formErr = res.err || '';
    if (!res.err && okMsg) D.toast(okMsg);
    if (res.err) D.toast(res.err);
    render(); window.PJR.refreshNotes();
    return !res.err;
  }
  function openFiche(id) {
    const res = openInterview(id);
    if (res.err) { D.toast(res.err); return; }
    go('fiche', id);
  }
  function showTimeline(id) {
    const res = viewTimeline(id);
    if (res.err) { D.toast(res.err); return; }
    modal('Historique du dossier ' + id, '<div class="scr-dash tl-wrap">' + timelineHtml(res.items) + '</div><p class="small" style="color:#6b7280">Qui, quand, quoi : jamais de contenu (ni synthèse, ni motif, ni coordonnées). Cette consultation est elle-même inscrite dans le journal.</p>');
  }
  function confirm9999(id) {
    modal('Appel reçu au 9999', '<p>La personne a appelé le 9999 et accepte l\'accompagnement ? Le dossier <b>' + esc(id) + '</b> sera pris en charge ; l\'entretien avec un psychologue sera à faire.</p>',
      () => run(take9999(id), 'Dossier ' + id + ' pris en charge, date enregistrée. Prochaine étape : l\'entretien.'), 'Prendre en charge');
  }
  const showTemp = (u, pwd) => modal('Mot de passe provisoire de ' + u.name, '<p>À transmettre vous-même à la personne, par un canal sûr (en main propre ou par téléphone, jamais dans le même message que l\'adresse de connexion).</p>' +
    '<p style="font-size:1.3rem;font-family:monospace;background:#f7f5f3;padding:.6rem;border-radius:8px;text-align:center">' + esc(pwd) + '</p>' +
    '<p class="small">Il ne sera <b>plus jamais affiché</b>. Valable 72 h. Il n\'est ni enregistré en clair, ni écrit dans le journal. (Maquette : mot de passe fictif.)</p>');

  $('#page-tabs').addEventListener('click', (e) => { const a = e.target.closest('[data-go]'); if (!a) return; e.preventDefault(); go(a.dataset.go); });
  $('#psy-pick').addEventListener('change', (e) => { window.PJR.state.psyId = +e.target.value; ui.contacts = {}; render(); window.PJR.refreshNotes(); });

  function bindApp() {
    const app = $('#pg-app');
    app.querySelectorAll('[data-go]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(a.dataset.go); }));
    const iff = $('#i-filter'); if (iff) iff.addEventListener('change', () => { ui.iFilter = iff.value; render(); });
    app.querySelectorAll('[data-tile]').forEach((b) => b.addEventListener('click', () => { ui.iFilter = b.dataset.tile; render(); }));
    app.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => openFiche(b.dataset.open)));
    app.querySelectorAll('[data-contact]').forEach((b) => b.addEventListener('click', () => {
      const res = revealContact(b.dataset.contact);
      if (!res.err) ui.contacts[b.dataset.contact] = { phone: res.phone, email: res.email };
      run(res, 'Affichage des coordonnées journalisé (date, compte, dossier).');
    }));
    const synth = $('#f-synth');
    if (synth) synth.addEventListener('input', () => { const n = synth.value.length; const k = $('#f-count'); k.textContent = n + ' / ' + D.SYNTH_MAX; k.classList.toggle('over', n > D.SYNTH_MAX); });
    const fields = () => ({ date: $('#f-date').value, synthesis: $('#f-synth').value });
    const save = $('#f-save');
    if (save) save.addEventListener('click', () => run(saveDraft(ui.caseId, fields()), 'Brouillon enregistré. Vous pourrez le reprendre plus tard.'));
    const val = $('#f-validate');
    if (val) val.addEventListener('click', () => {
      const f = fields();
      modal('Valider la fiche d\'entretien ?', '<p>Une fois validée, la fiche <b>ne se modifie plus</b>. Vous pourrez ensuite enregistrer la décision de prise en charge.</p>',
        () => run(validateInterview(ui.caseId, f), 'Fiche validée et verrouillée. Enregistrez maintenant la décision.'), 'Valider');
    });
    app.querySelectorAll('input[name="dec"]').forEach((x) => x.addEventListener('change', () => { $('#dec-motif-wrap').hidden = x.value !== 'cancelled'; }));
    const ds = $('#dec-save');
    if (ds) ds.addEventListener('click', () => {
      const x = app.querySelector('input[name="dec"]:checked');
      if (!x) { run(fail('Choisissez une décision.')); return; }
      const reason = $('#dec-motif').value;
      if (x.value === 'cancelled' && !reason) { run(fail('Choisissez le motif de l\'annulation.')); return; }
      const label = x.value === 'validated' ? 'Prise en charge confirmée' : 'Prise en charge annulée';
      modal('Enregistrer la décision ?', '<p><b>' + label + '</b> pour le dossier ' + esc(ui.caseId) + '. La décision est définitive et inscrite dans l\'historique (sans le motif).</p>',
        () => run(decide(ui.caseId, x.value, reason), 'Décision enregistrée : ' + label.toLowerCase() + '.'), 'Enregistrer');
    });
    const cs = $('#close-save');
    if (cs) cs.addEventListener('click', () => {
      const reason = $('#close-motif').value;
      if (!reason) { run(fail('Choisissez le motif de clôture.')); return; }
      modal('Clore le dossier sans entretien ?', '<p>Le dossier ' + esc(ui.caseId) + ' sera clos et sortira de la file. Cette clôture est définitive.</p>',
        () => run(closeManually(ui.caseId, reason), 'Dossier clos sans entretien.'), 'Clore');
    });
    const pa = $('#p-add');
    if (pa) pa.addEventListener('click', () => {
      const res = createPsychologist({ name: $('#p-name').value, email: $('#p-email').value });
      if (run(res, 'Compte créé.')) { syncPsyPick(); showTemp(res.user, res.tempPassword); }
    });
    app.querySelectorAll('[data-psy-temp]').forEach((b) => b.addEventListener('click', () => {
      const u = user(+b.dataset.psyTemp);
      modal('Générer un nouveau mot de passe provisoire ?', '<p>L\'ancien ne fonctionnera plus.</p>', () => { const res = resetTempPassword(u.id); if (run(res)) showTemp(u, res.tempPassword); }, 'Générer');
    }));
    app.querySelectorAll('[data-psy-toggle]').forEach((b) => b.addEventListener('click', () => {
      const u = user(+b.dataset.psyToggle);
      const doIt = () => { if (run(setPsychologistActive(u.id, !u.active), u.active ? 'Compte réactivé.' : 'Compte désactivé.')) syncPsyPick(); };
      if (u.active) modal('Désactiver ' + u.name + ' ?', '<p>La personne ne pourra plus se connecter. Ses actions passées restent dans l\'historique, à son nom.</p>', doIt, 'Désactiver');
      else doIt();
    }));
  }

  /* ------------------------------------------------------------------
   * 7. Notes UX (par onglet)
   * ------------------------------------------------------------------ */
  const testsBox = () => (window.__tests ? '<p class="tests-box ' + (window.__tests.ko ? 'ko' : 'ok') + '">Tests de cohérence : <b>' + window.__tests.ok + ' OK / ' + window.__tests.ko + ' KO</b>' + (window.__tests.ko ? ' (détail dans la console)' : '') + '</p>'
    : '<p class="small">Tests de cohérence : ouvrir <code>index.html?tests=1</code>.</p>');
  const WHO = '<span class="tag">Qui voit quoi (plan d\'action §5)</span><ul><li><b>Admin YODAN</b> : tout, y compris l\'onglet Entretiens avec toutes les fonctions du psychologue.</li>' +
    '<li><b>Psychologue</b> : seulement l\'onglet Entretiens (file, fiche, décision, clôture, historique du dossier, coordonnées). Pas de tableau de bord, pas d\'administration.</li>' +
    '<li><b>LONACI</b> : seulement les chiffres globaux, effectifs de 0 à 4 masqués (inchangé).</li></ul>';
  const DIFF = '<span class="tag">Changements v3 : l\'entretien dans la prise en charge (plan d\'action du 07/12/2026)</span><ul>' +
    '<li>Mise à jour de la maquette existante : les écrans, blocs, graphiques et textes déjà validés sont <b>repris à l\'identique</b>.</li>' +
    '<li><b>Accepter au téléphone = pris en charge</b> (appel sortant ou appel reçu au 9999). La prise en charge commence par un <b>entretien</b> avec un psychologue, qui la confirme ou l\'annule.</li>' +
    '<li>Statistiques et export : <b>mêmes catégories qu\'avant</b>. « Pris en charge » compte toutes les personnes qui ont accepté, quelle que soit l\'étape de l\'entretien. Les dossiers existants sont simplement convertis.</li>' +
    '<li>File d\'appels : sous la date de prise en charge, l\'<b>étape de l\'entretien</b> et un lien vers la fiche ; filtre « Entretien à faire ou en cours » ; lien <b>Historique</b> sur chaque dossier (chronologie sans contenu, consultation journalisée).</li></ul>' +
    '<span class="tag">Écarts volontaires avec la maquette du 17/11</span><ul>' +
    '<li><b>Onglets en haut de page</b> (Tableau de bord · Entretiens · Historique · Psychologues) : l\'application a évolué depuis la maquette ; c\'est elle qui fait foi. L\'historique, qui était en bas du tableau de bord, est donc dans son onglet.</li>' +
    '<li><b>Comptes nominatifs</b> (2 admins YODAN, psychologues, compte LONACI) au lieu du compte unique : l\'historique dit <i>qui</i> a agi. Les actions LONACI (export) sont journalisées, comme dans l\'application.</li>' +
    '<li><b>Plus d\'adresse IP</b> dans le journal ; nouveau fichier <code>access_logs/access_log_jj_mm_aaaa.log</code>.</li>' +
    '<li>« Maintenant » de la maquette : 09/12/2026 (au lieu du 17/11). Mêmes tirages : seules les dates suivent.</li>' +
    '<li>Données fictives : les dossiers pris en charge avant le 20/11/2026 n\'ont pas d\'entretien (la fonction n\'existait pas) ; ils n\'apparaissent pas dans l\'onglet Entretiens.</li></ul>';
  const DECIDED = '<span class="tag">Décidé le 09/12/2026</span><ul>' +
    '<li>Accepter au téléphone = pris en charge ; l\'entretien fait partie de la prise en charge.</li>' +
    '<li>Valider la fiche, puis <b>décider plus tard</b> (deux étapes) : prise en charge confirmée ou annulée (motif d\'une liste fermée).</li>' +
    '<li>Clôture sans entretien avec motif : possible sur un brouillon, impossible une fois la fiche validée.</li>' +
    '<li><b>Pas d\'affectation</b> : tous les psychologues voient la même file, du plus ancien au plus récent ; ils voient le niveau et le score.</li>' +
    '<li>Appels « injoignable » : <b>pas de limite</b>, le dossier reste « À appeler » et chaque tentative reste en base. Refus : <b>définitif</b> pour l\'instant.</li>' +
    '<li>Comptes créés côté serveur, sans e-mail : mot de passe provisoire (72 h) affiché une fois ; changement obligatoire à la 1<sup>re</sup> connexion, <b>pour tous les rôles</b>. Désactiver, jamais supprimer.</li>' +
    '<li>Synthèse chiffrée, chaque lecture journalisée. « Se souvenir de moi » conservé ; déconnexion après 15 min d\'inactivité pour les sessions ouvertes sans cette option.</li></ul>';
  const NOTES = {
    interviews: () => '<h2>Onglet Entretiens</h2>' + testsBox() + '<ul><li>File des dossiers <b>pris en charge</b>, <b>du plus ancien au plus récent</b>, commune à tous les psychologues.</li>' +
      '<li>Étapes : <b>à faire</b>, <b>en cours</b> (brouillon), <b>validé · décision à enregistrer</b>, puis confirmée, annulée ou close sans entretien. Les tuiles filtrent la file.</li>' +
      '<li>Pas de coordonnées dans la liste : elles s\'affichent dans la fiche, à la demande (journalisé).</li>' +
      '<li>Un psychologue désactivé reste affiché comme auteur des actions passées (« Fanta D. (désactivé) »).</li>' +
      (role() === 'psy' ? '<li>Profil Psychologue : seul cet onglet existe. Changez de psychologue dans la barre pour voir l\'historique nommer la bonne personne.</li>' : '') + '</ul>' + WHO + DECIDED,
    fiche: () => '<h2>Fiche d\'entretien</h2>' + testsBox() + '<ul><li><b>Brouillon</b> qu\'on peut reprendre, puis <b>validation qui verrouille</b> la fiche.</li>' +
      '<li>Fiche réduite à <b>date + synthèse</b> (2 000 caractères au plus) : minimisation des données.</li>' +
      '<li><b>Décision grisée</b> tant que la fiche n\'est pas validée. Décision unique et définitive.</li>' +
      '<li><b>Clore sans entretien</b> (rendez-vous manqué…) : motif obligatoire, tant que la fiche n\'est pas validée.</li>' +
      '<li>Ouverture de la fiche, lecture de la synthèse et affichage des coordonnées sont inscrits dans l\'historique. Ni la synthèse ni les motifs n\'y apparaissent.</li></ul>' + DECIDED +
      '<span class="tag">Dans l\'application</span><ul><li>Synthèse chiffrée (AES-256) ; table <code>interviews</code> signalée au service central de purge.</li></ul>',
    psy: () => '<h2>Comptes psychologue</h2>' + testsBox() + '<ul><li>Réservé à l\'Admin YODAN : créer, désactiver, réactiver. <b>Jamais de suppression</b>.</li>' +
      '<li>Connexion avec double vérification (code par e-mail). Mot de passe provisoire régénérable tant que la première connexion n\'a pas eu lieu.</li>' +
      '<li>Chaque action sur un compte est inscrite dans le journal (jamais le mot de passe).</li></ul>' + DECIDED,
  };
  function notes() {
    const p = ui.page;
    if (p === 'dashboard') return D.notes().replace('<h2>③ Tableau de bord</h2>', '<h2>③ Tableau de bord</h2>' + testsBox()) + DIFF + WHO;
    if (p === 'history') return '<h2>Historique</h2>' + testsBox() + window.PJR.journal.notes() + DIFF;
    return NOTES[p]();
  }

  window.PJR.circuit = {
    render, notes, go, onRole, ui, openFiche, showTimeline, confirm9999, modal, closeModal,
    // règles (utilisées par l'écran et par tests.js)
    recordCall, take9999, revealContact, openInterview, saveDraft, validateInterview, decide, closeManually, viewTimeline, timelineItems,
    createPsychologist, resetTempPassword, setPsychologistActive, loginState, interviewQueue, interviewTiles, can, me, allowed, PERMS, ROLE_LABELS,
  };
})();
