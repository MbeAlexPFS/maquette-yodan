/* Maquette Lonaci v3 — tests de cohérence (règles métier), lancés avec index.html?tests=1 (ou PJR.tests.run()).
   Résultat dans la console et dans les Notes UX (« Tests : N OK / N KO »).
   Ces noms de règles serviront de spécification aux tests automatisés de l'application (PHPUnit), avec les mêmes noms.
   Chaque test qui modifie des données travaille dans un « bac à sable » : tout est remis en l'état après le test. */
(function () {
  'use strict';
  const P = window.PJR, D = P.dash, C = P.circuit, J = P.journal;
  const recs = D.data, $ = (s) => document.querySelector(s);
  const real = () => recs.filter((r) => r.completed && !r.mine);
  const ent = (id, action) => J.entries.filter((e) => e.dossier === id && (!action || e.action === action));
  const day = (d) => D.isoDay(new Date(d));
  const digits = (s) => String(s).replace(/\D/g, '');
  const step = (r) => D.interviewState(r);
  const FULL = () => ({ date: day(D.clock()), concordance: D.CONCORDANCE[0], synthesis: 'Synthèse fictive de test.', orientation: D.ORIENTATIONS[0],
    person: { nom: 'Démo', prenom: 'Koffi', matrimonial: D.MATRIMONIAL[0], enfants: D.ENFANTS[2], antecedents: ['Tabac'] } });

  /* ---------- Bac à sable : copie des dossiers, des comptes, des évaluations, du journal et de l'état de l'écran ---------- */
  function sandbox(fn) {
    const snapR = recs.map((r) => structuredClone(r));
    const snapU = D.USERS.map((u) => structuredClone(u)), nU = D.USERS.length;
    const snapE = D.EVALS.map((e) => structuredClone(e));
    const nE = J.entries.length;
    const keep = { role: P.state.role, psyId: P.state.psyId, assist: P.state.assist, screen: P.state.screen, dash: Object.assign({}, D.state), ui: structuredClone(C.ui), revealed: [...D.revealed] };
    try { return fn(); } finally {
      recs.length = 0; snapR.forEach((s) => recs.push(s));
      D.USERS.length = nU; snapU.forEach((s, i) => { Object.keys(D.USERS[i]).forEach((k) => delete D.USERS[i][k]); Object.assign(D.USERS[i], s); });
      D.EVALS.length = 0; snapE.forEach((s) => D.EVALS.push(s));
      J.entries.length = nE;
      Object.assign(D.state, keep.dash); Object.keys(C.ui).forEach((k) => delete C.ui[k]); Object.assign(C.ui, keep.ui);
      D.revealed.clear(); keep.revealed.forEach((x) => D.revealed.add(x));
      P.state.role = keep.role; P.state.psyId = keep.psyId; P.state.assist = keep.assist;
      const m = $('#mdlg'); if (m.open) m.close();
      const f = $('#fiche-dlg'); if (f.open) f.close();
    }
  }
  const as = (role, psyId) => { P.state.role = role; if (psyId) P.state.psyId = psyId; };
  const pick = (pred, msg) => { const r = real().find(pred); if (!r) throw new Error('jeu de données : aucun dossier ' + msg); return r; };
  const ok = (res, m) => { if (res.err) throw new Error(m + ' : ' + res.err); return res; };
  const ko = (res, m) => { if (!res.err) throw new Error(m + ' : accepté à tort'); };
  /** Rapport validé en attente de décision : pris dans les données, ou fabriqué à partir d'un entretien à faire. */
  function pendingDecision(exclude) {
    const r = real().find((x) => step(x) === 'decision' && x !== exclude);
    if (r) return r;
    const a = pick((x) => step(x) === 'a_faire' && x !== exclude, 'à faire');
    ok(C.validateReport(a.id, FULL()), 'validation préalable');
    return a;
  }

  function run() {
    const res = [];
    const test = (name, fn) => { try { fn(); res.push({ name, ok: true }); } catch (e) { res.push({ name, ok: false, err: e.message }); } };
    const assert = (c, m) => { if (!c) throw new Error(m); };

    /* ================= Invariants des données ================= */
    test('Invariant · zone verte d\'un test public : close, sans entretien ni demande', () => {
      real().filter((r) => r.cat < 2 && r.origin !== 'psy_eval').forEach((r) => assert(r.status === 'clos' && !r.itwDue && !r.interview && !r.attempts.length && r.callback === '-' && r.support === '-', r.id));
    });
    test('Invariant · plus de phase d\'appel : aucun ancien statut ni ancien champ d\'appel', () => {
      real().forEach((r) => assert(['clos', 'none', 'itw', 'pec', 'stop'].includes(r.status), r.id + ' : ' + r.status));
      real().forEach((r) => assert(!('pecAt' in r) && !('refusAt' in r) && !('accept' in r), r.id + ' : ancien champ d\'appel'));
    });
    test('Invariant · une demande de contact met le dossier DIRECTEMENT dans les entretiens (origine « page résultat »)', () => {
      real().filter((r) => r.cat >= 2 && D.asked(r)).forEach((r) => assert(r.itwDue && r.origin === 'test' && +r.itwAt >= +r.date, r.id));
    });
    test('Invariant · à risque sans demande : hors entretiens, sauf ajout après un appel au 9999', () => {
      real().filter((r) => r.cat >= 2 && !D.asked(r) && r.origin !== 'psy_eval').forEach((r) => assert(r.itwDue ? r.origin === 'phone_9999' && !!r.addedBy : r.status === 'none', r.id));
      assert(real().some((r) => r.origin === 'phone_9999'), 'cas 9999 non illustré');
    });
    test('Invariant · le statut est toujours celui calculé par statusOf (une seule règle)', () => {
      real().forEach((r) => assert(r.status === D.statusOf(r), r.id));
    });
    test('Invariant · une seule issue d\'entretien par dossier ; issue ⇒ entretien prévu', () => {
      real().forEach((r) => {
        assert([r.taken, r.cancelled, r.closed].filter(Boolean).length <= 1, r.id + ' : plusieurs issues');
        if (r.taken || r.cancelled || r.closed || r.interview) assert(r.itwDue, r.id + ' : issue hors entretien');
      });
    });
    test('Invariant · confirmée ou annulée ⇒ rapport validé avant la décision ; annulation ⇒ motif de la liste', () => {
      real().filter((r) => r.taken || r.cancelled).forEach((r) => {
        const d = r.taken || r.cancelled;
        assert(r.interview && r.interview.status === 'valide' && +r.interview.validatedAt <= +d.at, r.id);
        if (r.cancelled) assert(D.CANCEL_REASONS.includes(r.cancelled.reason), r.id + ' : motif');
      });
    });
    test('Invariant · « Clore sans entretien » retiré pour l\'instant : aucun dossier clos sans entretien', () => {
      assert(!real().some((r) => r.closed || step(r) === 'clos'), 'dossier clos sans entretien dans les données');
    });
    test('Invariant · rapport validé ⇒ tous les champs obligatoires remplis, valeurs des listes fermées', () => {
      real().filter((r) => r.interview && r.interview.status === 'valide').forEach((r) => {
        const bad = C.checkFields(r, r.interview, true);
        assert(!bad, r.id + ' : ' + bad);
      });
    });
    test('Invariant · brouillon : champs remplis en partie, toujours dans les listes fermées', () => {
      real().filter((r) => r.interview && r.interview.status === 'brouillon').forEach((r) => { const bad = C.checkFields(r, r.interview, false); assert(!bad, r.id + ' : ' + bad); });
    });
    test('Invariant · dates dans l\'ordre : test ≤ entrée ≤ appels ≤ fiche ≤ validation ≤ décision ≤ clôture ≤ maintenant', () => {
      real().filter((r) => r.itwDue).forEach((r) => {
        let t = +r.date;
        const chk = (d, lbl) => { assert(+d >= t, r.id + ' : ' + lbl + ' avant l\'étape précédente'); t = +d; };
        chk(r.itwAt, 'entrée');
        r.attempts.forEach((a) => chk(a.at, 'appel'));
        if (r.interview) {
          chk(r.interview.createdAt, 'fiche');
          if (r.interview.validatedAt) { chk(r.interview.validatedAt, 'validation'); r.shares.forEach((s) => assert(+s.at >= +r.interview.validatedAt, r.id + ' : envoi avant validation')); }
        }
        const end = r.taken || r.cancelled || r.closed; if (end) chk(end.at, 'issue');
        if (r.careClosed) chk(r.careClosed.at, 'clôture de la prise en charge');
        assert(t <= +D.clock(), r.id + ' : dans le futur');
        if (r.interview && r.interview.date) assert(r.interview.date >= day(r.date) && r.interview.date <= day(D.clock()), r.id + ' : date d\'entretien');
      });
    });
    test('Invariant · prise en charge close ⇒ confirmée avant ; « À prendre en charge » = exactement les confirmées', () => {
      real().filter((r) => r.careClosed).forEach((r) => assert(r.taken, r.id));
      const all = C.careList({}).map((r) => r.id).sort().join(), conf = recs.filter((r) => r.completed && step(r) === 'confirme').map((r) => r.id).sort().join();
      assert(all === conf, 'liste ≠ confirmées');
      assert(real().some((r) => r.careClosed) && real().some((r) => D.careState(r) === 'en_cours'), 'cas non illustrés');
    });
    test('Invariant · évaluations : terminée ⇔ dossier lié ; lien actif non expiré ; lien jamais utilisé après expiration', () => {
      D.EVALS.forEach((ev) => {
        const st = D.evalStatus(ev), r = ev.recordId && recs.find((x) => x.id === ev.recordId);
        if (st === 'done') assert(r && r.origin === 'psy_eval' && r.evalId === ev.id && r.itwDue && +ev.doneAt >= +ev.createdAt, ev.id);
        else assert(!ev.recordId, ev.id + ' : dossier sans statut terminé');
        if (st === 'active') assert(ev.mode === 'link' && +ev.expiresAt > +D.clock(), ev.id);
        if (st === 'expired') assert(ev.mode === 'link' && +ev.expiresAt <= +D.clock(), ev.id);
        if (ev.mode === 'link' && ev.doneAt) assert(+ev.doneAt < +ev.expiresAt, ev.id + ' : utilisé après expiration');
      });
      real().filter((r) => r.origin === 'psy_eval').forEach((r) => assert(D.EVALS.some((ev) => ev.recordId === r.id), r.id + ' : sans évaluation'));
      ['done', 'active', 'expired', 'cancelled'].forEach((s) => assert(D.EVALS.some((ev) => D.evalStatus(ev) === s), 'cas « ' + s + ' » non illustré'));
    });
    test('Invariant · données fictives réalistes : aucun entretien encore ouvert après 30 jours', () => {
      real().filter((r) => D.ITW_OPEN.includes(step(r))).forEach((r) => assert((+D.TODAY - +r.itwAt) / 864e5 <= 30, r.id + ' : ouvert depuis le ' + D.shortDate(r.itwAt)));
    });
    test('Invariant · un psychologue désactivé n\'a rien fait après sa désactivation', () => {
      D.USERS.filter((u) => u.deactivatedAt).forEach((u) => J.entries.filter((e) => e.who === u.id).forEach((e) => assert(+e.at <= +u.deactivatedAt, u.name + ' : ' + e.action)));
    });

    /* ================= Cohérence entre blocs ================= */
    test('Cohérence · KPI, export des indicateurs et bloc « Suivi » : mêmes chiffres', () => sandbox(() => {
      as('yodan'); C.onRole(); Object.assign(D.state, { period: 'all', zone: '', sexe: '', canal: '', plat: '' });
      C.go('dashboard');
      const risk = D.started().filter((r) => r.completed && D.atRisk(r)), pc = D.pecCounts(risk);
      const kpi = (lbl) => { const k = [...document.querySelectorAll('#kpis .kpi')].find((x) => x.querySelector('.lbl').textContent === lbl); return k && digits(k.querySelector('.val').textContent); };
      const row = (ind) => digits((D.aggregateRows().find((x) => x[0] === 'Contexte' && x[1] === ind) || [])[3]);
      assert(kpi('Pris en charge') === String(pc[0]) && row('Pris en charge') === String(pc[0]), 'pris en charge ' + kpi('Pris en charge') + ' / ' + pc[0]);
      assert(kpi('Entretiens en attente') === String(pc[1]) && row('Entretiens en attente') === String(pc[1]), 'en attente');
      assert(pc.reduce((s, x) => s + x, 0) === risk.length, 'les parties du suivi ne font pas le total des dossiers à risque');
    }));
    test('Cohérence · clos + à risque + évaluations vertes = tests terminés', () => {
      const rs = recs.filter((r) => r.completed);
      assert(rs.filter((r) => r.status === 'clos').length + rs.filter((r) => r.cat >= 2).length + rs.filter((r) => r.cat < 2 && r.itwDue).length === rs.length, 'total');
    });
    test('Cohérence · Entretiens (Tous) = dossiers avec un entretien prévu ; tuiles = lignes de chaque filtre', () => sandbox(() => {
      as('yodan'); C.onRole();
      assert(C.interviewQueue('all').length === recs.filter((r) => r.completed && r.itwDue).length, 'Tous');
      const t = C.interviewTiles();
      assert(t.a_faire + t.en_cours + t.decision === C.interviewQueue('todo').length, 'tuiles ≠ à traiter');
      C.ui.iSize = 10000;
      ['a_faire', 'en_cours', 'decision'].forEach((k) => {
        C.ui.iFilter = k; C.ui.iOrigin = ''; C.ui.iPage = 1; C.go('interviews');
        const rows = document.querySelectorAll('#itable tbody tr[data-case]').length;
        const tile = +document.querySelector('[data-tile="' + k + '"] b').textContent;
        assert(rows === t[k] && tile === t[k], k + ' : ' + rows + ' lignes, tuile ' + tile);
      });
    }));
    test('Cohérence · export des dossiers : jamais de téléphone, e-mail, nom, antécédents ni synthèse', () => sandbox(() => {
      as('yodan'); Object.assign(D.state, { period: 'all', zone: '', sexe: '', canal: '', plat: '' });
      const rows = D.dossierRows(), txt = JSON.stringify(rows);
      assert(!rows[0].some((h) => /téléphone|e-mail|^nom|prénom|antécédent|synthèse|matrimonial|enfant/i.test(h)), 'colonne interdite : ' + rows[0].join('|'));
      assert(!/@exemple\.test|00 00 \d\d|Synthèse fictive|DÉMO|EXEMPLE|FICTIF|MAQUETTE|Alcool|Tabac|Cannabis/.test(txt), 'contenu interdit dans l\'export');
      D.CANCEL_REASONS.concat(D.CLOSE_REASONS).forEach((m) => assert(!txt.includes(m), 'motif ' + m));
      assert(rows.length - 1 === recs.filter((r) => r.completed && D.atRisk(r)).length, 'lignes');
    }));

    /* ================= Parcours de bout en bout ================= */
    test('Parcours · test public orange + demande d\'appel → entretien à faire, sans doublon ; KPI à jour', () => sandbox(() => {
      as('yodan'); Object.assign(D.state, { period: 'all', zone: '', sexe: '', canal: '', plat: '' });
      const risk = () => D.started().filter((r) => r.completed && D.atRisk(r));
      const n = recs.length, before = D.pecCounts(risk())[1];
      const id = P.onTestStarted({ ville: 'Abidjan', commune: 'Abobo', age: 30, sexe: 'H', plat: 'PMU', canal: 'Autres' });
      const rec = recs.find((r) => r.id === id);
      D.complete(id, { city: 'Abobo', zone: 'Abidjan', age: 30, sexe: 'H', plat: 'PMU', canal: 'Autres', score: 5, cat: 2, answers: [1, 1, 1, 1, 1, 0, 0, 0, 0], phone: '00 00 11 22 33', email: null, callback: 'Sans réponse', support: '-' });
      assert(rec.status === 'none' && !rec.itwDue, 'avant le choix');
      D.update(id, { callback: 'Oui' }); D.update(id, { callback: 'Oui' });
      assert(recs.length === n + 1 && rec.status === 'itw' && step(rec) === 'a_faire' && rec.origin === 'test', 'après le choix');
      assert(C.interviewQueue('a_faire').filter((r) => r.id === id).length === 1, 'doublon ou absent');
      assert(D.pecCounts(risk())[1] === before + 1, 'KPI entretiens en attente');
    }));
    test('Parcours · brouillon (infos personne) → rapport validé → décision → À prendre en charge → passer à clos', () => sandbox(() => {
      as('psy', 3);
      const r = pick((x) => step(x) === 'a_faire', 'à faire'), f = FULL();
      ok(C.saveDraft(r.id, { date: f.date, synthesis: 'Début', person: { nom: 'Démo', prenom: '', matrimonial: '', enfants: '', antecedents: [] } }), 'brouillon partiel');
      assert(step(r) === 'en_cours' && r.interview.person.nom === 'DÉMO', 'brouillon');
      ok(C.validateReport(r.id, f), 'validation');
      assert(step(r) === 'decision' && r.interview.validatedBy === 3, 'validé');
      ok(C.decide(r.id, 'validated'), 'décision');
      assert(r.status === 'pec' && C.careList({ state: 'en_cours' }).some((x) => x.id === r.id), 'absent d\'À prendre en charge');
      ko(C.closeCare(r.id), 'psychologue : passer à clos');
      as('yodan');
      ok(C.closeCare(r.id), 'passer à clos');
      assert(D.careState(r) === 'close' && step(r) === 'confirme' && r.status === 'pec', 'clos');
      ko(C.closeCare(r.id), 'clôture en double');
      const acts = J.entries.filter((e) => e.dossier === r.id).map((e) => e.action);
      ['interview.save', 'report.validate', 'care.decided', 'care.close'].forEach((a) => assert(acts.includes(a), 'journal : ' + a));
    }));
    test('Parcours · décision impossible avant la validation du rapport ; annulation avec motif de la liste ; une seule fois', () => sandbox(() => {
      as('psy', 3);
      const r = pick((x) => step(x) === 'a_faire' || step(x) === 'en_cours', 'ouvert');
      ko(C.decide(r.id, 'validated'), 'avant validation');
      const d = pendingDecision();
      ko(C.decide(d.id, 'cancelled', ''), 'sans motif'); ko(C.decide(d.id, 'cancelled', 'Texte libre'), 'hors liste');
      ok(C.decide(d.id, 'cancelled', D.CANCEL_REASONS[0]), 'annulation');
      assert(step(d) === 'annule' && d.status === 'stop' && !C.careList({}).some((x) => x.id === d.id), 'annulée dans À prendre en charge');
      ko(C.decide(d.id, 'validated'), 'seconde décision');
    }));
    test('Parcours · rapport validé verrouillé : brouillon, nouvelle validation, tentative et clôture refusés', () => sandbox(() => {
      as('psy', 3);
      const r = pendingDecision();
      ko(C.saveDraft(r.id, FULL()), 'brouillon'); ko(C.validateReport(r.id, FULL()), 'revalidation');
      ko(C.closeManually(r.id, D.CLOSE_REASONS[0]), 'clôture'); ko(C.recordAttempt(r.id), 'tentative');
    }));
    test('Parcours · clôture sans entretien retirée : action refusée, ni bloc dans la fiche, ni filtre', () => sandbox(() => {
      as('psy', 3);
      const a = pick((x) => step(x) === 'a_faire', 'à faire');
      ko(C.closeManually(a.id, D.CLOSE_REASONS[0]), 'clôture');
      assert(step(a) === 'a_faire', 'étape modifiée');
      C.go('interviews'); C.openFiche(a.id);
      assert(!$('#close-save') && !$('#close-motif') && !/Clore sans entretien/.test($('#fiche-dlg').textContent), 'bloc encore dans la fiche');
      C.closeFiche(true);
      assert(![...$('#i-filter').options].some((o) => o.value === 'clos'), 'filtre « Clos sans entretien »');
    }));
    test('Parcours · envoi du rapport : après validation ; e-mail si connu, sinon SMS ; un nouvel envoi annule le lien précédent', () => sandbox(() => {
      as('psy', 3);
      ko(C.shareReport(pick((x) => step(x) === 'a_faire', 'à faire').id), 'avant validation');
      const r = pendingDecision();
      const a = ok(C.shareReport(r.id), 'envoi 1');
      assert(a.channel === (r.email ? 'email' : 'sms'), 'canal');
      ok(C.shareReport(r.id), 'envoi 2');
      const s = r.shares;
      assert(s.length >= 2 && s[s.length - 2].revokedAt && !s[s.length - 1].revokedAt, 'ancien lien non annulé');
      assert(s.filter((x) => !x.revokedAt && +x.expiresAt > +D.clock()).length === 1, 'plusieurs liens actifs');
      assert(ent(r.id, 'report.share').length === s.length, 'journal');
    }));
    test('Parcours · appel reçu au 9999 : un dossier à risque sans demande est ajouté aux entretiens, une seule fois', () => sandbox(() => {
      as('psy', 4);
      const r = pick((x) => x.status === 'none', 'sans demande');
      ok(C.addFrom9999(r.id), 'ajout');
      assert(r.status === 'itw' && step(r) === 'a_faire' && r.origin === 'phone_9999' && r.addedBy === 4, 'état');
      ko(C.addFrom9999(r.id), 'second ajout');
      ko(C.addFrom9999(pick((x) => x.status === 'clos', 'vert').id), 'zone verte');
      assert(ent(r.id, 'case.add_9999').length === 1, 'journal');
    }));
    test('Parcours · appel sans réponse : tentative datée, le dossier reste à faire', () => sandbox(() => {
      as('psy', 3);
      const r = pick((x) => step(x) === 'a_faire', 'à faire'), n = r.attempts.length;
      ok(C.recordAttempt(r.id), 'tentative 1'); ok(C.recordAttempt(r.id), 'tentative 2');
      assert(r.attempts.length === n + 2 && step(r) === 'a_faire' && +r.attempts[n + 1].at > +r.attempts[n].at, 'état');
      assert(ent(r.id, 'interview.attempt').length === r.attempts.length, 'journal');
    }));
    test('Parcours · lien d\'évaluation : actif → rempli → dossier dans les Entretiens et la liste perso ; réutilisation refusée', () => sandbox(() => {
      as('psy', 4);
      const link = ok(C.createEvalLink(), 'création');
      assert(D.evalStatus(link.ev) === 'active' && link.url.includes(link.token) && link.token.length >= 32, 'actif');
      assert(+link.ev.expiresAt - +link.ev.createdAt === D.LINK_HOURS * 36e5, 'validité');
      const done = ok(C.simulateLinkFill(link.ev.id), 'remplissage');
      assert(D.evalStatus(link.ev) === 'done' && done.rec.origin === 'psy_eval' && done.rec.completed && step(done.rec) === 'a_faire', 'dossier');
      assert(C.interviewQueue('', 'mine').some((r) => r.id === done.rec.id), 'absent du filtre « Mes évaluations » des Entretiens');
      assert(C.evalList().some((ev) => ev.id === link.ev.id), 'absent de la liste perso');
      ko(C.simulateLinkFill(link.ev.id), 'réutilisation'); ko(C.cancelEvalLink(link.ev.id), 'annulation d\'un lien utilisé');
      assert(!JSON.stringify(J.entries).includes(link.token), 'jeton dans le journal');
    }));
    test('Parcours · lien annulé ou expiré : inutilisable', () => sandbox(() => {
      as('psy', 3);
      const l = ok(C.createEvalLink(), 'création');
      ok(C.cancelEvalLink(l.ev.id), 'annulation');
      assert(D.evalStatus(l.ev) === 'cancelled', 'annulé'); ko(C.simulateLinkFill(l.ev.id), 'lien annulé utilisé');
      const exp = D.EVALS.find((ev) => D.evalStatus(ev) === 'expired');
      assert(exp, 'jeu de données : aucun lien expiré');
      ko(C.finishEval(exp.id, null, null), 'lien expiré utilisé'); ko(C.cancelEvalLink(exp.id), 'annuler un lien expiré');
    }));
    test('Parcours · évaluation assistée : le formulaire ① termine dans les Entretiens et ouvre la fiche', () => sandbox(() => {
      as('psy', 3);
      const s = ok(C.startAssisted(), 'début');
      assert(D.evalStatus(s.ev) === 'started', 'commencée');
      P.state.assist = s.ev.id;
      const profile = { ville: 'Bouaké', commune: null, age: 41, sexe: 'F', plat: 'PMU', canal: 'Autres' };
      const id = P.onTestStarted(profile);
      P.onTestDone({ id, profile, phone: '00 00 44 55 66', email: null, answers: [2, 2, 1, 1, 1, 1, 0, 0, 0], score: 8 });
      const r = recs.find((x) => x.id === id);
      assert(r.origin === 'psy_eval' && r.evalId === s.ev.id && D.evalStatus(s.ev) === 'done' && step(r) === 'a_faire' && r.cat === 3, 'dossier');
      assert(r.callback === '-' && r.support === '-', 'cases de la page résultat remplies pour une évaluation assistée');
      assert(P.state.assist === null && $('#fiche-dlg').open && C.ui.caseId === id, 'fiche non ouverte');
      ko(C.finishEval(s.ev.id, id, {}), 'seconde fin');
      P.go('dash');
    }));

    /* ================= Interface sans boutons de démo ================= */
    test('Interface · aucun bouton de démo (ex. « Simuler le remplissage ») sur aucune page, pour aucun rôle', () => sandbox(() => {
      const bad = /simul|\(fictif\)/i; // les noms fictifs (« Koffi DÉMO ») sont des données, pas des boutons de démo
      [['yodan', ['dashboard', 'interviews', 'care', 'evals', 'psy', 'history']], ['psy', ['interviews', 'evals']]].forEach(([r, pages]) => {
        as(r, 3); C.onRole();
        pages.forEach((p) => { C.go(p); document.querySelectorAll('#scr-dash button').forEach((b) => assert(!bad.test(b.textContent) && !b.dataset.evsim, r + ' / ' + p + ' : « ' + b.textContent.trim() + ' »')); });
      });
      as('psy', 3); C.go('interviews'); C.openFiche(pick((x) => step(x) === 'decision', 'décision').id);
      document.querySelectorAll('#fiche-dlg button').forEach((b) => assert(!bad.test(b.textContent), 'fiche : « ' + b.textContent.trim() + ' »'));
    }));

    /* ================= Export de chaque page ================= */
    test('Export · bouton sur chaque page de liste (tableau de bord : ses exports existants) ; rien pour LONACI', () => sandbox(() => {
      const vis = (r, p) => { as(r, 3); C.onRole(); C.go(p); return !$('#page-export').hidden; };
      ['interviews', 'care', 'evals', 'psy', 'history'].forEach((p) => assert(vis('yodan', p), 'Admin YODAN / ' + p));
      ['interviews', 'evals'].forEach((p) => assert(vis('psy', p), 'Psychologue / ' + p));
      assert(!vis('yodan', 'dashboard') && !$('#exp-agg').hidden && !$('#exp-list').hidden, 'tableau de bord');
      assert(!vis('lonaci', 'dashboard'), 'LONACI');
      as('lonaci'); ['interviews', 'care', 'evals', 'psy', 'history'].forEach((p) => ko(C.exportPage(p, true), 'LONACI / ' + p));
      as('psy', 3); ['care', 'psy', 'history'].forEach((p) => ko(C.exportPage(p, true), 'Psychologue / ' + p));
    }));
    test('Export · même lignes que la liste affichée avec ses filtres (toutes les pages de pagination)', () => sandbox(() => {
      as('yodan'); C.onRole();
      C.ui.iFilter = 'decides'; C.ui.iOrigin = 'psy_eval';
      assert(C.exportPage('interviews', true).rows.length - 1 === C.interviewQueue('decides', 'psy_eval').length, 'Entretiens');
      C.ui.iFilter = 'all'; C.ui.iOrigin = '';
      assert(C.exportPage('interviews', true).rows.length - 1 === recs.filter((r) => r.completed && r.itwDue).length, 'Entretiens (tous)');
      C.ui.care = { name: '', cat: '3', state: 'close' };
      assert(C.exportPage('care', true).rows.length - 1 === C.careList(C.ui.care).length, 'À prendre en charge');
      C.ui.evPsy = '4';
      assert(C.exportPage('evals', true).rows.length - 1 === C.evalList('4').length && C.exportPage('evals', true).rows.slice(1).every((x) => x[1] === 'Serge B.'), 'Évaluations');
      assert(C.exportPage('psy', true).rows.length - 1 === D.USERS.filter((u) => u.role === 'psy').length, 'Psychologues');
      const nh = J.filtered().length; // l'export reflète l'historique au moment du clic (sa propre ligne de journal vient après)
      assert(C.exportPage('history', true).rows.length - 1 === nh, 'Historique');
      as('psy', 3);
      const mine = C.exportPage('evals', true).rows.slice(1).map((x) => x[0]).join(), exp = C.evalList().map((ev) => C.ui && ev).map((ev) => ev.createdAt).length;
      assert(C.exportPage('evals', true).rows.length - 1 === exp && C.evalList().every((ev) => ev.by === 3) && mine.length > 0, 'le psychologue exporte les évaluations d\'un autre');
    }));
    test('Export · reprend tout ce que la liste affiche (colonnes de l\'écran, nom, coordonnées selon les règles de l\'écran)', () => sandbox(() => {
      as('yodan'); C.onRole(); C.ui.iFilter = 'all'; C.ui.iOrigin = ''; C.ui.care.state = ''; C.ui.evPsy = '';
      const it = C.exportPage('interviews', true).rows, H = it[0], col = (k) => H.indexOf(k);
      ['Priorité', 'Dossier', 'Nom et prénom', 'Téléphone', 'E-mail', 'Date du test', 'Commune / ville', 'Âge', 'Sexe', 'Plateforme', 'Canal', 'Score', 'Catégorie', 'Demande d\'appel', 'Accompagnement', 'État de l\'entretien', 'Appels sans réponse', 'Dernière action par']
        .forEach((k) => assert(col(k) >= 0, 'Entretiens : colonne « ' + k + ' » manquante'));
      it.slice(1).forEach((x) => { const r = recs.find((y) => y.id === x[col('Dossier')]);
        const open = D.ITW_OPEN.includes(step(r)) || D.careState(r) === 'en_cours';
        assert(open ? x[col('Téléphone')] === r.phone : x[col('Téléphone')] === 'Masqué (terminé)', r.id + ' : téléphone');
        assert(x[col('Nom et prénom')] === C.personName(r) && +x[col('Score')] === r.score, r.id + ' : nom ou score'); });
      const care = C.exportPage('care', true).rows;
      assert(care[0].slice(0, 4).join('|') === 'Nom et prénom|Dossier|Téléphone|E-mail', 'À prendre en charge : ' + care[0].join('|'));
      care.slice(1).forEach((x) => { const r = recs.find((y) => y.id === x[1]); assert(x[0] === (C.personName(r) || 'Non communiqué') && (D.careState(r) === 'en_cours' ? x[2] === r.phone : x[2] === 'Masqué (terminé)'), r.id); });
      assert(C.exportPage('evals', true).rows[0].includes('Psychologue'), 'Évaluations (Admin) : colonne Psychologue');
      as('psy', 3); assert(!C.exportPage('evals', true).rows[0].includes('Psychologue'), 'Évaluations (psychologue) : la colonne n\'est pas affichée');
    }));
    test('Export · coordonnées réservées à l\'Admin YODAN : le psychologue exporte sans téléphone ni e-mail', () => sandbox(() => {
      as('psy', 3); C.onRole(); C.ui.iFilter = 'all'; C.ui.iOrigin = '';
      const res = ok(C.exportPage('interviews', true), 'export psychologue'), txt = JSON.stringify(res.rows);
      assert(!res.rows[0].includes('Téléphone') && !res.rows[0].includes('E-mail') && res.nContact === 0, 'colonnes de coordonnées : ' + res.rows[0].join('|'));
      assert(!/00 00 \d\d|@exemple\.test/.test(txt), 'coordonnées dans l\'export du psychologue');
      assert(res.rows[0].includes('Nom et prénom') && res.rows[0].length === C.exportRows('interviews')[0].length - 2, 'autres colonnes perdues');
      assert(J.entries[J.entries.length - 1].details.coordonnees === 0, 'journal');
      as('yodan'); C.onRole();
      const adm = C.exportPage('interviews', true);
      assert(adm.rows[0].includes('Téléphone') && adm.nContact > 0, 'Admin YODAN : coordonnées absentes');
    }));
    test('Export · rien de plus que l\'écran : ni avis, ni antécédents, ni statut familial, ni motif, ni jeton', () => sandbox(() => {
      as('yodan'); C.onRole(); C.ui.iFilter = 'all'; C.ui.care.state = ''; C.ui.evPsy = '';
      const link = ok(C.createEvalLink(), 'lien');
      ['interviews', 'care', 'evals', 'history'].forEach((p) => {
        const rows = C.exportPage(p, true).rows, txt = JSON.stringify(rows);
        assert(!rows[0].some((h) => /antécédent|synthèse|avis|concordance|orientation|matrimonial|enfant|motif/i.test(h)), p + ' : colonne en trop');
        assert(!/Alcool|Tabac|Cannabis|Synthèse fictive|Marié|Célibataire|Concubinage/.test(txt) && !txt.includes(link.token), p + ' : contenu en trop');
        D.CANCEL_REASONS.forEach((m) => assert(!txt.includes(m), p + ' : motif'));
      });
    }));
    test('Export · chaque export est journalisé (page, nombre de lignes), sans contenu', () => sandbox(() => {
      as('psy', 4); C.onRole();
      const n = J.entries.length, res = ok(C.exportPage('interviews', true), 'export');
      const e = J.entries[n];
      assert(J.entries.length === n + 1 && e.action === 'export.page' && e.who === 4 && e.details.page === 'Entretiens' && e.details.lignes === res.rows.length - 1 && e.details.coordonnees === res.nContact && Object.keys(e.details).length === 3, JSON.stringify(e));
      assert(!/00 00 \d\d|@exemple\.test|DÉMO|EXEMPLE|FICTIF|MAQUETTE|TEST\b/.test(JSON.stringify(e)), 'contenu de l\'export dans le journal');
      assert(J.LABEL['export.page'], 'libellé');
    }));

    /* ================= Rapport d'entretien ================= */
    test('Rapport · mise en page Entreprise & Mutuelle : en-tête, personne, I. Résultats (9 réponses), II. Interprétation, III. Avis', () => sandbox(() => {
      as('psy', 3);
      const r = pendingDecision(), box = document.createElement('div');
      box.innerHTML = C.reportHtml(r);
      const h3 = [...box.querySelectorAll('h3')].map((x) => x.textContent);
      assert(h3.join('|') === 'Informations sur la personne|I. Résultats du test|II. Interprétation|III. Avis du psychologue', h3.join('|'));
      assert(box.querySelector('.report-head').textContent.includes('Dossier ' + r.id) && box.querySelectorAll('.report-table tbody tr').length === 9, 'en-tête ou réponses');
      assert(box.textContent.includes(r.interview.synthesis) && box.textContent.includes(r.interview.orientation) && !box.querySelector('.banner'), 'avis ou bandeau brouillon');
      assert(!/décideur|commentaire adressé/i.test(box.textContent), 'avis orienté décision');
      const old = real().find((x) => x.interview && x.interview.status === 'valide' && x.interview.validatedBy === 5);
      if (old) { box.innerHTML = C.reportHtml(old); assert(!/désactivé/.test(box.textContent), 'mention « (désactivé) » dans un document destiné au participant'); }
    }));
    test('Rapport · extraction (PDF) : seulement une fois validé ; document autonome au titre sans donnée de santé ; tracée', () => sandbox(() => {
      as('psy', 3);
      const a = pick((x) => step(x) === 'en_cours', 'en cours');
      ko(C.exportReport(a.id), 'brouillon extrait');
      const box = document.createElement('div'); box.innerHTML = C.reportHtml(a);
      assert(box.querySelector('.banner.warn') && /brouillon/.test(box.querySelector('.report-tag').textContent), 'aperçu de brouillon non signalé');
      const r = pendingDecision(), n = J.entries.length;
      ok(C.exportReport(r.id), 'extraction');
      assert(J.entries.slice(n).some((e) => e.action === 'report.export' && e.dossier === r.id), 'journal');
      const doc = C.reportDocument(r), title = doc.match(/<title>([^<]*)<\/title>/)[1];
      assert(/^<!DOCTYPE html>/.test(doc) && /@page/.test(doc) && doc.includes('logo.jpg') && doc.includes('III. Avis du psychologue'), 'document');
      assert(title === 'Rapport d\'entretien - dossier ' + r.id, 'titre : ' + title);
    }));

    /* ================= Visibilité par rôle ================= */
    test('Rôles · onglets : Admin YODAN (Historique en dernier, isolé), psychologue (Entretiens, Mes évaluations), LONACI (aucun)', () => sandbox(() => {
      const tabs = {};
      ['yodan', 'psy', 'lonaci'].forEach((r) => { as(r, 3); C.onRole(); tabs[r] = [...document.querySelectorAll('#page-tabs a')].map((a) => a.dataset.go); });
      assert(tabs.yodan.join() === 'dashboard,interviews,care,evals,psy,history', tabs.yodan.join());
      assert(tabs.psy.join() === 'interviews,evals' && tabs.lonaci.length === 0, JSON.stringify(tabs));
      as('yodan'); C.onRole();
      assert($('#page-tabs a[data-go="history"]').classList.contains('tab-end'), 'Historique non isolé à droite');
    }));
    test('Rôles · plus de liste « Dossiers à risque » ni de fiche d\'appel sur le tableau de bord', () => sandbox(() => {
      ['yodan', 'lonaci'].forEach((r) => { as(r); C.onRole(); C.go('dashboard'); assert(!$('#queue') && !$('#qtable') && !$('#call-dlg'), r); });
    }));
    test('Rôles · LONACI : aucune action individuelle, aucune page clinique', () => sandbox(() => {
      as('lonaci');
      ['interview', 'contact', 'care', 'evals', 'search', 'history', 'accounts'].forEach((p) => assert(!C.can(p), p));
      ko(C.openInterview(pick((x) => x.itwDue, 'entretien').id), 'fiche'); ko(C.createEvalLink(), 'lien');
      ['interviews', 'care', 'evals', 'history', 'psy'].forEach((p) => assert(!C.allowed(p), p));
    }));
    test('Rôles · psychologue : pas d\'À prendre en charge ni d\'administration ; ne voit que SES évaluations', () => sandbox(() => {
      as('psy', 3);
      assert(!C.can('care') && !C.can('accounts') && !C.can('history') && !C.allowed('care') && !C.allowed('dashboard'), 'droits');
      assert(C.evalList().length && C.evalList().every((ev) => ev.by === 3), 'évaluations d\'un autre');
      const other = D.EVALS.find((ev) => ev.by === 4 && D.evalStatus(ev) === 'active');
      assert(other, 'jeu de données : aucun lien actif d\'un autre psychologue');
      ko(C.cancelEvalLink(other.id), 'annuler le lien d\'un autre');
      as('yodan');
      assert(C.evalList().length === D.EVALS.length, 'Admin : toutes');
    }));
    test('Rôles · compte désactivé : aucune action', () => sandbox(() => {
      as('psy', 3); D.USERS.find((u) => u.id === 3).active = false;
      ko(C.saveDraft(pick((x) => step(x) === 'a_faire', 'à faire').id, {}), 'brouillon'); ko(C.createEvalLink(), 'lien'); ko(C.startAssisted(), 'assistée');
    }));
    test('Rôles · LONACI : effectifs de 0 à 4 masqués (inchangé)', () => sandbox(() => {
      as('lonaci'); C.onRole(); Object.assign(D.state, { period: '30', zone: '', sexe: 'F', canal: '', plat: 'BETWINNER' }); C.go('dashboard');
      assert(document.querySelectorAll('#scr-dash .mask, #scr-dash .hatch').length > 0, 'rien de masqué');
      document.querySelectorAll('#kpis .val').forEach((v) => { const t = digits(v.textContent); assert(!/^[1-4]$/.test(t), 'chiffre clé < 5 affiché : ' + t); });
    }));

    /* ================= Cas limites ================= */
    test('Limites · synthèse > 2 000 caractères, date future ou avant le test : refusées', () => sandbox(() => {
      as('psy', 3);
      const r = pick((x) => step(x) === 'a_faire', 'à faire'), f = FULL();
      ko(C.saveDraft(r.id, Object.assign({}, f, { synthesis: 'x'.repeat(D.SYNTH_MAX + 1) })), 'synthèse longue');
      ok(C.saveDraft(r.id, Object.assign({}, f, { synthesis: 'x'.repeat(D.SYNTH_MAX) })), 'synthèse au maximum');
      ko(C.saveDraft(r.id, Object.assign({}, f, { date: day(+D.clock() + 2 * 864e5) })), 'futur');
      ko(C.saveDraft(r.id, Object.assign({}, f, { date: day(+r.date - 864e5) })), 'avant le test');
    }));
    test('Limites · nouveaux champs : hors liste, nom trop long ou avec chiffres, « Aucun » + autre : refusés ; nom et prénom facultatifs', () => sandbox(() => {
      as('psy', 3);
      const r = pick((x) => step(x) === 'a_faire', 'à faire'), f = FULL();
      const p = (o) => Object.assign({}, f, { person: Object.assign({}, f.person, o) });
      ko(C.saveDraft(r.id, p({ enfants: '12' })), 'enfants'); ko(C.saveDraft(r.id, p({ matrimonial: 'Pacsé' })), 'statut');
      ko(C.saveDraft(r.id, p({ antecedents: ['Héroïne'] })), 'antécédent hors liste'); ko(C.saveDraft(r.id, p({ antecedents: ['Aucun', 'Tabac'] })), 'Aucun + Tabac');
      ko(C.saveDraft(r.id, p({ nom: 'x'.repeat(D.NAME_MAX + 1) })), 'nom long'); ko(C.saveDraft(r.id, p({ nom: 'Démo3' })), 'chiffres');
      ok(C.saveDraft(r.id, p({ nom: 'x'.repeat(D.NAME_MAX) })), 'nom au maximum');
      ok(C.saveDraft(r.id, p({ nom: "N'Guessan-Démo", antecedents: ['Ne souhaite pas répondre'] })), 'nom composé');
      ko(C.validateReport(r.id, p({ matrimonial: '' })), 'validation sans statut'); ko(C.validateReport(r.id, p({ enfants: '' })), 'validation sans enfants');
      ko(C.validateReport(r.id, p({ antecedents: [] })), 'validation sans antécédents');
      ko(C.validateReport(r.id, Object.assign({}, f, { concordance: '' })), 'validation sans concordance');
      ok(C.validateReport(r.id, p({ nom: '', prenom: '' })), 'nom et prénom facultatifs');
    }));
    test('Limites · recherche : morceau de numéro ou e-mail incomplet refusés ; filtre sans résultat affiché', () => sandbox(() => {
      assert(D.parseSearch('0000').error && D.parseSearch('joueur@').error && D.parseSearch('  ').error, 'recherche partielle acceptée');
      as('yodan'); C.onRole(); C.ui.iFilter = 'all'; C.ui.iOrigin = 'mine'; C.go('interviews');
      assert(C.interviewQueue('all', 'mine').length === 0 && /Aucun dossier pour ces filtres/.test($('#itable').textContent), 'message vide');
    }));

    /* ================= Journal ================= */
    test('Journal · jamais de téléphone, d\'e-mail, de nom, d\'antécédent, de synthèse, de motif ni de score (règle 4.1.4)', () => {
      const txt = JSON.stringify(J.entries) + J.files().map((f) => f.content).join('');
      assert(!/00 00 \d\d|@exemple\.test"|DÉMO|EXEMPLE|FICTIF|Alcool|Tabac|Cannabis|Synthèse|score|risque|excessif|modéré/i.test(txt.replace(/"(action|test_record_id)":"[^"]*"/g, '')), 'contenu dans le journal');
      D.CANCEL_REASONS.concat(D.CLOSE_REASONS).forEach((m) => assert(!txt.includes(m), 'motif ' + m));
      assert(!/"ip"|\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/.test(txt), 'adresse IP');
    });
    test('Journal · chaque fait daté a son entrée (9999, appel, validation, envoi, décision, clôture, évaluation)', () => {
      real().filter((r) => r.itwDue).forEach((r) => {
        if (r.origin === 'phone_9999') assert(ent(r.id, 'case.add_9999').length === 1, r.id + ' : 9999');
        assert(ent(r.id, 'interview.attempt').length === r.attempts.length, r.id + ' : appels');
        if (r.interview && r.interview.validatedAt) assert(ent(r.id, 'report.validate').length === 1, r.id + ' : validation');
        assert(ent(r.id, 'report.share').length === r.shares.length, r.id + ' : envois');
        if (r.taken) assert(ent(r.id, 'care.decided').length === 1, r.id + ' : décision');
        if (r.cancelled) assert(ent(r.id, 'care.cancelled').length === 1, r.id + ' : annulation');
        if (r.closed) assert(ent(r.id, 'care.closed_manual').length === 1, r.id + ' : clôture sans entretien');
        if (r.careClosed) assert(ent(r.id, 'care.close').length === 1, r.id + ' : passer à clos');
        if (r.origin === 'psy_eval') assert(ent(r.id, 'eval.completed').length === 1, r.id + ' : évaluation');
      });
    });
    test('Journal · chaque entrée a un auteur nominatif ; écriture seule', () => {
      J.entries.forEach((e) => assert(D.USERS.some((u) => u.id === e.who), e.id + ' : ' + e.who));
      const e = J.entries[0]; let n = 0;
      try { e.action = 'x'; } catch (x) { n++; } try { e.details.canal = 'x'; } catch (x) { n++; }
      assert(n === 2 && e.action !== 'x', 'modification acceptée');
    });
    test('Journal · fichiers access_log_jj_mm_aaaa.log : une ligne JSON par entrée, sans IP', () => {
      const fs = J.files(); assert(fs.reduce((s, f) => s + f.lines, 0) === J.entries.length, 'lignes perdues');
      fs.forEach((f) => { assert(/^access_log_\d{2}_\d{2}_\d{4}\.log$/.test(f.name), f.name); f.content.trim().split('\n').forEach((l) => assert(!('ip' in JSON.parse(l)), 'ip')); });
    });
    test('Journal · ouverture de la fiche, lecture de l\'avis, contact, aperçu et extraction du rapport sont tracés', () => sandbox(() => {
      as('psy', 3);
      const r = pendingDecision(), n = J.entries.length;
      ok(C.openInterview(r.id), 'ouverture'); ok(C.previewReport(r.id), 'aperçu'); ok(C.exportReport(r.id), 'extraction'); ok(C.revealContact(r.id), 'contact');
      const acts = J.entries.slice(n).map((e) => e.action + ':' + e.who);
      ['interview.open', 'interview.view_synthesis', 'report.preview', 'report.export', 'contact.view'].forEach((a) => assert(acts.includes(a + ':3'), a));
    }));
    test('Journal · l\'historique global n\'est visible que pour l\'Admin YODAN', () => sandbox(() => {
      const seen = {};
      ['lonaci', 'psy', 'yodan'].forEach((r) => { as(r, 3); C.onRole(); C.go('history'); seen[r] = !$('#pg-history').hidden; });
      assert(!seen.lonaci && !seen.psy && seen.yodan, JSON.stringify(seen));
    }));

    const nko = res.filter((r) => !r.ok);
    console.log('%cTests de cohérence : ' + (res.length - nko.length) + ' OK / ' + nko.length + ' KO', 'font-weight:bold;color:' + (nko.length ? '#c93a3a' : '#1f8a4c'));
    nko.forEach((r) => console.warn('❌ ' + r.name + ' — ' + r.err));
    window.__tests = { ok: res.length - nko.length, ko: nko.length, results: res };
    return res;
  }

  window.PJR.tests = { run };
  if (/[?&]tests=1/.test(location.search)) {
    const boot = window.PJR.boot;
    window.PJR.boot = function () { boot(); run(); window.PJR.go('dash'); window.PJR.circuit.onRole(); window.PJR.circuit.go(window.PJR.circuit.ui.page); };
  }
})();
