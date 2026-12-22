/* Maquette Lonaci — Historique et journaux internes (Admin YODAN), comme l'application (AccessLog, onglet Historique).
   Données 100 % FICTIVES. v3 : comptes nominatifs (Admin YODAN, psychologues, compte LONACI) et colonne « Auteur », comme l'application ;
   nouvelles actions du circuit entretien ; PLUS D'ADRESSE IP (seulement les identifiants : compte, dossier).
   Le journal est reconstruit à partir des faits des dossiers (mêmes faits que le tableau de bord), puis alimenté en direct
   par les actions faites dans la maquette. v4 : invitation par e-mail, activation du compte, mot de passe oublié. Jamais de contenu de santé, de motif, de synthèse, de téléphone ni d'e-mail (règle 4.1.4). */
(function () {
  'use strict';
  const D = window.PJR.dash;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const DAY = 864e5, MIN = 6e4;
  const TODAY = D.TODAY;
  const pad = (n) => String(n).padStart(2, '0');
  const isoDay = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const fmtDT = (d) => pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  function prng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const R = prng(9999);

  /* ---------- Vocabulaire du journal (codes de l'application, complétés pour l'entretien) ---------- */
  const LABEL = {
    'auth.login_mfa': 'Connexion (code e-mail)',
    'contact.view': 'Affichage du contact d\'un dossier',
    'contact.search': 'Recherche par contact',
    'case.add_9999': 'Ajout aux entretiens (appel reçu au 9999)',
    'interview.attempt': 'Appel sans réponse (pour fixer l\'entretien)',
    'interview.open': 'Ouverture de la fiche du dossier',
    'interview.view_synthesis': 'Lecture de l\'avis du psychologue',
    'interview.save': 'Fiche : brouillon enregistré',
    'report.validate': 'Rapport d\'entretien validé',
    'report.preview': 'Aperçu du rapport d\'entretien',
    'report.share': 'Rapport envoyé à la personne',
    'report.export': 'Extraction du rapport (PDF)',
    'care.decided': 'Après entretien : prise en charge confirmée',
    'care.cancelled': 'Après entretien : prise en charge annulée',
    'care.closed_manual': 'Dossier clos sans entretien',
    'care.close': 'Prise en charge passée à clos',
    'case.timeline': 'Consultation de l\'historique d\'un dossier',
    'eval.link_create': 'Évaluation : lien unique créé',
    'eval.link_cancel': 'Évaluation : lien unique annulé',
    'eval.assisted_start': 'Évaluation assistée commencée',
    'eval.completed': 'Évaluation terminée : dossier ajouté aux entretiens',
    'auth.password_reset_request': 'Mot de passe oublié : code envoyé par e-mail',
    'auth.password_reset': 'Mot de passe réinitialisé (après code e-mail)',
    'account.create': 'Compte psychologue créé · invitation envoyée par e-mail',
    'account.invite_resend': 'Invitation renvoyée (l\'ancien lien ne fonctionne plus)',
    'account.activate': 'Compte activé : mot de passe choisi via l\'invitation',
    'account.deactivate': 'Compte désactivé',
    'account.reactivate': 'Compte réactivé',
    'export.aggregates': 'Export des indicateurs (CSV)',
    'export.list': 'Export de la liste des dossiers (CSV)',
    'export.page': 'Export d\'une page (CSV)',
    'logs.view': 'Consultation d\'un journal interne',
    'logs.download': 'Téléchargement d\'un journal interne',
  };
  const user = (id) => D.USERS.find((u) => u.id === id);
  const SIDE = { admin: 'YODAN', psy: 'YODAN', lonaci: 'LONACI' };

  const entries = [];
  let seq = 0;
  /** Entrée figée : écriture seule, ni modification ni suppression possible depuis l'application. Aucune adresse IP. */
  function push(at, action, o) {
    const who = o.who;
    entries.push(Object.freeze({ id: ++seq, at: new Date(at), who, side: SIDE[user(who).role], action, dossier: o.dossier || null, target: o.target || null, details: Object.freeze(o.details || {}) }));
  }

  /* ---------- Reconstruction à partir des faits des dossiers ---------- */
  function seed() {
    const specs = [];
    const add = (at, action, o) => { if (+at <= +TODAY) specs.push([+at, action, o]); };
    /* Heure de l'issue ramenée en heures ouvrées (8 h 30 – 17 h), même jour que la date du dossier. */
    const work = (d, k) => { const p = new Date(d); return p.getHours() >= 8 && p.getHours() < 17 ? +p : +new Date(p.getFullYear(), p.getMonth(), p.getDate(), 8 + (k % 8), 30 + (k % 25)); };
    D.data.filter((r) => r.completed && !r.mine && r.itwDue).forEach((r, k) => {
      if (r.origin === 'phone_9999') {
        add(+r.itwAt - 9 * MIN, 'contact.search', { who: r.addedBy, details: { type: k % 3 ? 'téléphone' : 'e-mail', resultats: 1 } });
        add(+r.itwAt - 6 * MIN, 'contact.view', { who: r.addedBy, dossier: r.id });
        add(r.itwAt, 'case.add_9999', { who: r.addedBy, dossier: r.id });
      }
      if (r.origin === 'psy_eval') { const ev = D.EVALS.find((x) => x.id === r.evalId); add(r.itwAt, 'eval.completed', { who: ev.by, dossier: r.id, details: { evaluation: ev.id, mode: ev.mode === 'link' ? 'lien' : 'assistée' } }); }
      r.attempts.forEach((t, i) => {
        add(+t.at - 4 * MIN, 'contact.view', { who: t.by, dossier: r.id });
        add(t.at, 'interview.attempt', { who: t.by, dossier: r.id, details: { tentative: i + 1 } });
      });
      const itw = r.interview;
      if (itw) {
        add(+itw.createdAt - 3 * MIN, 'interview.open', { who: itw.createdBy, dossier: r.id });
        add(+itw.createdAt - 2 * MIN, 'contact.view', { who: itw.createdBy, dossier: r.id });
        add(itw.createdAt, 'interview.save', { who: itw.createdBy, dossier: r.id });
        if (itw.validatedAt) {
          add(+itw.validatedAt - 2 * MIN, 'interview.open', { who: itw.validatedBy, dossier: r.id });
          add(+itw.validatedAt - 2 * MIN + 1000, 'interview.view_synthesis', { who: itw.validatedBy, dossier: r.id });
          add(itw.validatedAt, 'report.validate', { who: itw.validatedBy, dossier: r.id });
        }
      }
      r.shares.forEach((sh) => add(sh.at, 'report.share', { who: sh.by, dossier: r.id, details: { canal: sh.channel === 'email' ? 'e-mail' : 'SMS' } }));
      const end = r.taken ? ['care.decided', r.taken] : r.cancelled ? ['care.cancelled', r.cancelled] : r.closed ? ['care.closed_manual', r.closed] : null;
      if (end) {
        add(+end[1].at - 2 * MIN, 'interview.open', { who: end[1].by, dossier: r.id });
        if (itw) add(+end[1].at - 2 * MIN + 1000, 'interview.view_synthesis', { who: end[1].by, dossier: r.id });
        add(end[1].at, end[0], { who: end[1].by, dossier: r.id });
      }
      if (r.careClosed) add(r.careClosed.at, 'care.close', { who: r.careClosed.by, dossier: r.id });
    });
    // Évaluations : création des liens, tests assistés, annulations
    D.EVALS.forEach((ev) => {
      add(ev.createdAt, ev.mode === 'link' ? 'eval.link_create' : 'eval.assisted_start', { who: ev.by, details: { evaluation: ev.id } });
      if (ev.cancelledAt) add(ev.cancelledAt, 'eval.link_cancel', { who: ev.cancelledBy, details: { evaluation: ev.id } });
    });
    // Comptes psychologue : création (et désactivation) par l'Admin YODAN
    D.USERS.filter((u) => u.role === 'psy').forEach((u) => {
      add(u.createdAt, 'account.create', { who: 1, target: u.id });
      // v4 : le compte s'active quand la personne choisit son mot de passe via le lien de l'invitation (le lendemain dans les données fictives).
      if (!u.pendingInvite) add(+u.createdAt + DAY + 135 * MIN, 'account.activate', { who: u.id, target: u.id });
      if (u.deactivatedAt) add(u.deactivatedAt, 'account.deactivate', { who: 1, target: u.id });
    });
    // Connexions (chaque jour d'activité de chaque compte) et exports réguliers
    const days = {};
    specs.forEach(([at, , o]) => { const d = isoDay(new Date(at)); (days[d] = days[d] || new Set()).add(o.who); });
    for (let d = 45; d >= 0; d--) {
      const day = new Date(TODAY - d * DAY); const wd = day.getDay();
      const at = (h, m) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
      if (wd === 1) { add(at(10, 15), 'export.aggregates', { who: 1, details: { periode: '90 jours' } }); add(at(11, 5), 'export.aggregates', { who: 7, details: { periode: '30 jours' } }); }
      if (wd === 5) add(at(16, 40), 'export.list', { who: 2, details: { lignes: 40 + Math.floor(R() * 30), telephone: 'non inclus' } });
      const who = days[isoDay(day)] || new Set();
      if (wd === 1) who.add(1).add(7); if (wd === 5) who.add(2);
      [...who].sort().forEach((u, i) => add(at(7, 40 + i * 2), 'auth.login_mfa', { who: u }));
    }
    specs.sort((a, b) => a[0] - b[0]).forEach(([at, action, o]) => push(at, action, o));
  }
  /** Action faite dans la maquette : auteur = compte connecté (barre de maquette) ; datée par l'horloge de la maquette. */
  function log(action, o) {
    o = o || {};
    const me = window.PJR.circuit && window.PJR.circuit.me();
    if (!me) return;
    push(o.at || D.now(), action, Object.assign({}, o, { who: me.id }));
    if (!$('#pg-history').hidden) render();
  }

  /* ---------- Écran : Historique / Journaux internes ---------- */
  const st = { tab: 'hist', q: '', from: '', to: '', page: 1, size: 25 };
  const fileName = (iso) => 'access_log_' + iso.slice(8, 10) + '_' + iso.slice(5, 7) + '_' + iso.slice(0, 4) + '.log';
  /** Ligne du fichier quotidien : identifiants seulement (compte, dossier, compte visé), jamais d'adresse IP. */
  const line = (e) => JSON.stringify({ created_at: e.at.toISOString(), user_id: e.who, side: e.side, action: e.action, test_record_id: e.dossier, target_user_id: e.target, details: e.details });
  function files() {
    const by = {};
    entries.forEach((e) => { const d = isoDay(e.at); (by[d] = by[d] || []).push(e); });
    return Object.keys(by).sort().reverse().map((d) => { const content = by[d].map(line).join('\n') + '\n'; return { day: d, name: fileName(d), lines: by[d].length, size: new Blob([content]).size, content }; });
  }
  const td = (l, html) => '<td data-l="' + l + '"><span>' + html + '</span></td>';
  const author = (id) => { const u = user(id); return '<span class="who small' + (u.role === 'lonaci' ? '' : ' yodan') + '">' + esc(u.name) + (u.active ? '' : ' (désactivé)') + '</span>'; };
  function pager(total) {
    const pages = Math.max(1, Math.ceil(total / st.size));
    st.page = Math.min(st.page, pages);
    return pages > 1 ? '<div class="pager-row"><p class="small muted">Page ' + st.page + ' / ' + pages + '</p><nav class="pager" aria-label="Pagination de l\'historique">' +
      '<button type="button" data-hpage="' + (st.page - 1) + '"' + (st.page === 1 ? ' disabled' : '') + '>‹ Préc.</button><button type="button" data-hpage="' + (st.page + 1) + '"' + (st.page === pages ? ' disabled' : '') + '>Suiv. ›</button></nav></div>' : '';
  }
  /** Entrées correspondant aux filtres de l'écran (plus récentes d'abord) : affichées et exportées à l'identique. */
  function filtered() {
    const q = st.q.toLowerCase();
    return entries.filter((e) => (!st.from || isoDay(e.at) >= st.from) && (!st.to || isoDay(e.at) <= st.to)
      && (!q || (e.action + ' ' + (LABEL[e.action] || '') + ' ' + (e.dossier || '') + ' ' + user(e.who).name + ' ' + (e.target ? user(e.target).name : '')).toLowerCase().includes(q))).reverse();
  }
  const filterLabel = () => [st.q ? 'Recherche : « ' + st.q + ' »' : '', st.from ? 'Du ' + st.from : '', st.to ? 'Au ' + st.to : ''].filter(Boolean).join(' · ') || 'Aucun';
  function render() {
    const box = $('#hist-body');
    if (!box) return;
    document.querySelectorAll('[data-htab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.htab === st.tab)));
    if (st.tab === 'logs') {
      const fs = files();
      box.innerHTML = '<p class="sub">Copie quotidienne du journal : un fichier par jour (<code>storage/app/private/access_logs/</code>), une ligne JSON par accès, écrite <b>avant</b> la base de données pour que la trace subsiste même si la base est inaccessible. Lecture seule ; chaque consultation et chaque téléchargement sont journalisés.</p>' +
        '<div class="table-wrap"><table class="qtable"><thead><tr><th>Fichier</th><th>Lignes</th><th>Taille</th><th></th></tr></thead><tbody>' +
        fs.slice(0, 30).map((f) => '<tr>' + td('Fichier', '<code>' + f.name + '</code>') + td('Lignes', f.lines) + td('Taille', (f.size / 1024).toFixed(1) + ' Ko') +
          td('Actions', '<button type="button" class="btn-act sec" data-fview="' + f.day + '">Voir</button> <button type="button" class="btn-act sec" data-fdl="' + f.day + '">Télécharger</button>') + '</tr>').join('') +
        '</tbody></table></div><p class="small muted">30 derniers jours affichés.</p><pre class="log-view" id="log-view" hidden></pre>';
      return;
    }
    const rows = filtered();
    const shown = rows.slice((st.page - 1) * st.size, st.page * st.size);
    box.innerHTML = '<div class="hist-filters">' +
      '<label class="mini">Recherche<input class="q-input" id="h-q" type="search" placeholder="Action, n° de dossier, auteur…" value="' + esc(st.q) + '"></label>' +
      '<label class="mini">Du<input class="q-input" id="h-from" type="date" value="' + st.from + '"></label><label class="mini">Au<input class="q-input" id="h-to" type="date" value="' + st.to + '"></label>' +
      '<p class="small muted hist-count">' + rows.length.toLocaleString('fr-FR') + ' entrée(s)</p></div>' +
      '<div class="table-wrap"><table class="qtable"><thead><tr><th>Date</th><th>Action</th><th>Dossier / compte</th><th>Détails</th><th>Auteur</th></tr></thead><tbody>' +
      (shown.map((e) => '<tr>' + td('Date', fmtDT(e.at)) +
        td('Action', '<b>' + esc(LABEL[e.action] || e.action) + '</b> <code class="muted">' + e.action + '</code>') +
        td('Dossier / compte', e.dossier || (e.target ? 'Compte ' + esc(user(e.target).name) : '—')) +
        td('Détails', esc(Object.entries(e.details).map(([k, v]) => k.replace(/_/g, ' ') + ' : ' + v).join(' · '))) +
        td('Auteur', author(e.who)) + '</tr>').join('') || '<tr><td colspan="5" class="muted">Aucune entrée pour ces filtres.</td></tr>') +
      '</tbody></table></div>' + pager(rows.length);
    const on = (id, k) => $('#' + id).addEventListener(id === 'h-q' ? 'input' : 'change', (ev) => { st[k] = ev.target.value; st.page = 1; render(); if (id === 'h-q') { const x = $('#h-q'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); } });
    on('h-q', 'q'); on('h-from', 'from'); on('h-to', 'to');
  }
  function bindSection() {
    $('#history').addEventListener('click', (ev) => {
      const t = ev.target.closest('[data-htab],[data-hpage],[data-fview],[data-fdl]');
      if (!t || t.disabled) return;
      if (t.dataset.htab) { st.tab = t.dataset.htab; render(); return; }
      if (t.dataset.hpage) { st.page = +t.dataset.hpage; render(); return; }
      const f = files().find((x) => x.day === (t.dataset.fview || t.dataset.fdl));
      if (t.dataset.fview) { log('logs.view', { details: { fichier: f.name } }); const v = $('#log-view'); v.textContent = f.content; v.hidden = false; v.scrollIntoView({ block: 'nearest' }); return; }
      log('logs.download', { details: { fichier: f.name } });
      const url = URL.createObjectURL(new Blob([f.content], { type: 'application/x-ndjson' }));
      const a = document.createElement('a'); a.href = url; a.download = f.name; document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    });
  }

  /* ---------- Notes UX de l'onglet Historique ---------- */
  function notes() {
    return '<ul><li>Écran de l\'application (journal des accès) : date, action (libellé + code), dossier ou compte visé, détails non sensibles, <b>auteur</b>. Filtres : recherche (action, dossier, auteur), Du → Au. Réservé à l\'Admin YODAN.</li>' +
      '<li><b>Comptes nominatifs</b> : l\'historique dit quelle personne a agi (Admin YODAN, psychologue, compte LONACI). Un compte désactivé reste nommé : « Fanta D. (désactivé) ».</li>' +
      '<li>Le psychologue ne voit pas ce journal global : seulement l\'<b>historique d\'un dossier</b>, dans la fiche ou par le lien « Historique ».</li>' +
      '<li>Actions v3 : ajout aux entretiens après un appel au 9999, appel sans réponse, fiche (ouverture, lecture de l\'avis, brouillon), rapport (validation, aperçu, envoi, extraction), décision, prise en charge passée à clos, export d\'une page (CSV), évaluations (lien créé ou annulé, test assisté, test terminé). Les actions d\'appel de la v2 disparaissent.</li>' +
      '<li>Jamais de contenu : ni synthèse, ni motif (annulation, clôture), ni nom, statut matrimonial, enfants ou antécédents, ni téléphone, ni e-mail de joueur, ni score, ni lien d\'évaluation, ni mot de passe, <b>ni adresse IP</b>.</li>' +
      '<li><b>Journaux internes</b> : copie quotidienne <code>access_logs/access_log_jj_mm_aaaa.log</code>, une ligne JSON par accès, écrite avant la base. « Voir » et « Télécharger » sont eux-mêmes tracés.</li>' +
      '<li>Écriture seule : aucune entrée ne peut être modifiée (en production, retirer aussi les droits UPDATE / DELETE au compte SQL).</li></ul>';
  }

  /* ---------- Démarrage (après dash.js et circuit.js) ---------- */
  seed();
  bindSection();
  window.PJR.log = log;
  window.PJR.journal = { entries, render, files, log, notes, LABEL, line, push, filtered, filterLabel };
})();
