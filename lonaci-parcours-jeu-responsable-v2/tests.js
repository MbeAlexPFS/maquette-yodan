/* Maquette Lonaci v2 — tests de cohérence (règles métier), lancés avec index.html?tests=1 (ou PJR.tests.run()).
   Résultat dans la console et dans les Notes UX (« Tests : N OK / N KO »).
   Ces noms de règles serviront de spécification aux tests automatisés de l'application (PHPUnit), avec les mêmes noms.
   Chaque test qui modifie des données travaille dans un « bac à sable » : tout est remis en l'état après le test. */
(function () {
  'use strict';
  const P = window.PJR, D = P.dash, C = P.circuit, J = P.journal;
  const recs = D.data, $ = (s) => document.querySelector(s);
  const DAY = 864e5;
  const asked = (r) => r.callback === 'Oui' || r.support === 'Oui';
  const real = () => recs.filter((r) => r.completed && !r.mine);
  const ent = (id, action) => J.entries.filter((e) => e.dossier === id && (!action || e.action === action));
  const day = (d) => D.isoDay(new Date(d));
  const digits = (s) => String(s).replace(/\s| | /g, '');
  const step = (r) => D.interviewState(r);

  /* ---------- Bac à sable : copie des dossiers, des comptes, du journal et de l'état de l'écran ---------- */
  function sandbox(fn) {
    const snapR = recs.map((r) => structuredClone(r)), nR = recs.length;
    const snapU = D.USERS.map((u) => structuredClone(u)), nU = D.USERS.length;
    const nE = J.entries.length;
    const keep = { role: P.state.role, psyId: P.state.psyId, dash: Object.assign({}, D.state), ui: Object.assign({}, C.ui), revealed: [...D.revealed] };
    try { return fn(); } finally {
      recs.length = nR; snapR.forEach((s, i) => { Object.keys(recs[i]).forEach((k) => delete recs[i][k]); Object.assign(recs[i], s); });
      D.USERS.length = nU; snapU.forEach((s, i) => { Object.keys(D.USERS[i]).forEach((k) => delete D.USERS[i][k]); Object.assign(D.USERS[i], s); });
      J.entries.length = nE;
      Object.assign(D.state, keep.dash); Object.assign(C.ui, keep.ui);
      D.revealed.clear(); keep.revealed.forEach((x) => D.revealed.add(x));
      P.state.role = keep.role; P.state.psyId = keep.psyId;
      const dlg = $('#call-dlg'); if (dlg.open) dlg.close();
      const m = $('#mdlg'); if (m.open) m.close();
    }
  }
  const as = (role, psyId) => { P.state.role = role; if (psyId) P.state.psyId = psyId; };
  const pick = (pred, msg) => { const r = real().find(pred); if (!r) throw new Error('jeu de données : aucun dossier ' + msg); return r; };
  const ok = (res, m) => { if (res.err) throw new Error(m + ' : ' + res.err); };
  const ko = (res, m) => { if (!res.err) throw new Error(m + ' : accepté à tort'); };
  /** Fiche validée en attente de décision : prise dans les données, ou fabriquée à partir d'une fiche à faire. */
  function pendingDecision(exclude) {
    const r = real().find((x) => step(x) === 'decision' && x !== exclude);
    if (r) return r;
    const a = pick((x) => step(x) === 'a_faire' && x !== exclude, 'à faire');
    ok(C.validateInterview(a.id, { date: day(D.TODAY), synthesis: 'Fictif.' }), 'validation préalable');
    return a;
  }

  function run() {
    const res = [];
    const test = (name, fn) => { try { fn(); res.push({ name, ok: true }); } catch (e) { res.push({ name, ok: false, err: e.message }); } };
    const assert = (c, m) => { if (!c) throw new Error(m); };

    /* ================= Invariants des données ================= */
    test('Invariant · zone verte : close, sans aucune étape de suivi', () => {
      real().filter((r) => r.cat < 2).forEach((r) => assert(r.status === 'clos' && !r.accept && !r.interview && !r.pecAt && !r.refusAt && !(r.attempts || []).length && r.callback === '-', r.id));
    });
    test('Invariant · une seule issue d\'appel par dossier (pris en charge ou refus) ; une seule issue d\'entretien', () => {
      real().forEach((r) => {
        assert(!(r.refusAt && r.pecAt), r.id + ' : refus et prise en charge');
        assert([r.taken, r.cancelled, r.closed].filter(Boolean).length <= 1, r.id + ' : plusieurs issues d\'entretien');
        if (r.taken || r.cancelled || r.closed || r.interview) assert(r.status === 'done' && r.itwDue, r.id + ' : entretien hors prise en charge');
      });
    });
    test('Invariant · « À appeler » ⇒ demande de contact, pas encore pris en charge', () => {
      real().filter((r) => r.status === 'wait').forEach((r) => assert(asked(r) && !r.pecAt && !r.refusAt && !r.accept, r.id));
    });
    test('Invariant · pris en charge ⇒ date, auteur et origine de l\'appel (sortant ou 9999)', () => {
      real().filter((r) => r.status === 'done').forEach((r) => assert(r.accept && +r.accept.at === +r.pecAt && D.USERS.some((u) => u.id === r.accept.by) && D.ORIGIN[r.accept.origin] && (r.accept.origin === 'call') === asked(r), r.id));
    });
    test('Invariant · refus ⇒ motif de la liste fermée, jamais d\'entretien', () => {
      real().filter((r) => r.refusAt).forEach((r) => assert(r.status === 'refus' && D.REFUS_MOTIFS.includes(r.refusMotif) && !r.accept && !r.interview && !r.pecAt, r.id));
    });
    test('Invariant · prise en charge confirmée après entretien ⇒ fiche validée, décision datée après la validation', () => {
      const list = real().filter((r) => r.taken);
      assert(list.length > 0, 'aucune prise en charge confirmée');
      list.forEach((r) => assert(step(r) === 'confirme' && r.interview.status === 'valide' && +r.taken.at >= +r.interview.validatedAt, r.id));
    });
    test('Invariant · annulée après entretien ⇒ fiche validée + motif d\'annulation de la liste', () => {
      real().filter((r) => r.cancelled).forEach((r) => assert(step(r) === 'annule' && r.interview && r.interview.status === 'valide' && D.CANCEL_REASONS.includes(r.cancelled.reason), r.id));
    });
    test('Invariant · close sans entretien ⇒ motif de la liste, aucune fiche validée', () => {
      real().filter((r) => r.closed).forEach((r) => assert(step(r) === 'clos' && D.CLOSE_REASONS.includes(r.closed.reason) && (!r.interview || r.interview.status === 'brouillon'), r.id));
    });
    test('Invariant · entretien attendu pour toute prise en charge depuis la mise en service, pas avant', () => {
      real().filter((r) => r.status === 'done').forEach((r) => assert(r.itwDue === (+r.pecAt >= +D.CUTOVER), r.id));
      assert(real().some((r) => r.itwDue) && real().some((r) => r.status === 'done' && !r.itwDue), 'cas non illustrés');
    });
    test('Invariant · dates dans l\'ordre : test ≤ appels ≤ prise en charge ≤ entretien ≤ validation ≤ décision ≤ maintenant', () => {
      real().forEach((r) => {
        const seq = [r.date].concat(r.attempts || []);
        if (r.pecAt) seq.push(r.pecAt);
        if (r.refusAt) seq.push(r.refusAt);
        if (r.interview) seq.push(r.interview.createdAt);
        if (r.interview && r.interview.validatedAt) seq.push(r.interview.validatedAt);
        const end = r.taken || r.cancelled || r.closed; if (end) seq.push(end.at);
        seq.push(D.TODAY);
        for (let i = 1; i < seq.length; i++) assert(+seq[i] >= +seq[i - 1], r.id + ' : ordre des dates (' + i + ')');
        if (r.interview && r.interview.date) assert(r.interview.date >= day(r.pecAt) && r.interview.date <= day(r.interview.validatedAt || D.TODAY), r.id + ' : date d\'entretien');
      });
    });
    test('Invariant · chaque fait daté a son entrée dans le journal (colonnes ↔ journal)', () => {
      const at = (id, action, t) => ent(id, action).some((e) => +e.at === +t);
      real().forEach((r) => {
        assert(ent(r.id, 'care.unreachable').length === (r.attempts || []).length, r.id + ' : tentatives');
        if (r.accept) assert(ent(r.id, r.accept.origin === 'call' ? 'care.call' : 'care.take').some((e) => day(e.at) === day(r.pecAt) && (!r.itwDue || +e.at === +r.pecAt)), r.id + ' : prise en charge');
        if (r.interview) assert(at(r.id, 'interview.save', r.interview.createdAt), r.id + ' : brouillon');
        if (r.interview && r.interview.validatedAt) assert(at(r.id, 'interview.validate', r.interview.validatedAt), r.id + ' : validation');
        if (r.taken) assert(at(r.id, 'care.decided', r.taken.at), r.id + ' : décision');
        if (r.cancelled) assert(at(r.id, 'care.cancelled', r.cancelled.at), r.id + ' : annulation');
        if (r.closed) assert(at(r.id, 'care.closed_manual', r.closed.at), r.id + ' : clôture');
        if (r.refusAt) assert(ent(r.id, 'care.refused').length === 1, r.id + ' : refus');
      });
      const count = (a) => J.entries.filter((e) => e.action === a).length;
      assert(count('care.decided') === real().filter((r) => r.taken).length, 'décisions en trop dans le journal');
      assert(count('care.call') + count('care.take') === real().filter((r) => r.accept).length, 'prises en charge en trop dans le journal');
    });
    test('Invariant · un psychologue désactivé n\'a rien fait après sa désactivation', () => {
      D.USERS.filter((u) => u.deactivatedAt).forEach((u) => {
        J.entries.filter((e) => e.who === u.id).forEach((e) => assert(+e.at <= +u.deactivatedAt, u.name + ' : ' + e.action));
        assert(J.entries.some((e) => e.who === u.id), u.name + ' : aucune action avant désactivation (cas non illustré)');
      });
    });

    /* ================= Appel ================= */
    test('Appel · « Prise en charge validée » ⇒ pris en charge, entretien à faire, journal care.call', () => sandbox(() => {
      as('yodan');
      const r = pick((x) => x.status === 'wait', 'à appeler'), f = $('#call-form');
      D.openCall(r.id); f.elements.issue.value = 'done'; f.dispatchEvent(new Event('change')); f.dispatchEvent(new Event('submit', { cancelable: true }));
      assert(r.status === 'done' && r.pecAt && step(r) === 'a_faire' && r.accept.origin === 'call' && r.accept.by === 1, 'statut ' + r.status);
      assert(ent(r.id, 'care.call').some((e) => e.who === 1), 'journal');
    }));
    test('Appel · « Injoignable » ⇒ reste à appeler, une tentative datée de plus, sans limite', () => sandbox(() => {
      as('yodan');
      const r = pick((x) => x.status === 'wait', 'à appeler'), n = (r.attempts || []).length;
      for (let i = 1; i <= 8; i++) { ok(C.recordCall(r.id, 'injoignable'), 'tentative ' + i); assert(r.status === 'wait' && r.attempts.length === n + i, 'tentative ' + i); }
      assert(+r.attempts[r.attempts.length - 1] > +r.attempts[r.attempts.length - 2], 'tentatives datées dans l\'ordre');
      assert(ent(r.id, 'care.unreachable').length === r.attempts.length, 'tentatives non tracées');
    }));
    test('Appel · refus sans motif ou hors liste : refusé', () => sandbox(() => {
      as('yodan');
      const r = pick((x) => x.status === 'wait', 'à appeler');
      ko(C.recordCall(r.id, 'refus', ''), 'sans motif'); ko(C.recordCall(r.id, 'refus', 'Texte libre'), 'hors liste');
      const f = $('#call-form'); D.openCall(r.id); f.elements.issue.value = 'refus'; f.dispatchEvent(new Event('change')); f.dispatchEvent(new Event('submit', { cancelable: true }));
      assert(r.status === 'wait' && !$('#call-err').hidden && $('#call-dlg').open, 'fiche d\'appel : refus sans motif accepté');
      ok(C.recordCall(r.id, 'refus', D.REFUS_MOTIFS[0]), 'refus avec motif');
      assert(r.status === 'refus', 'statut');
    }));
    test('Appel · refus définitif : ni nouvel appel, ni prise en charge par le 9999', () => sandbox(() => {
      as('yodan');
      const r = pick((x) => x.status === 'refus', 'refusé');
      ko(C.recordCall(r.id, 'done'), 'nouvel appel'); ko(C.take9999(r.id), '9999');
      assert(r.status === 'refus', 'statut');
    }));
    test('Appel · trois issues possibles : prise en charge validée, injoignable, refus', () => sandbox(() => {
      as('yodan');
      const vals = [...document.querySelectorAll('#call-form input[name="issue"]')].map((x) => x.value).sort().join(',');
      assert(vals === 'done,injoignable,refus', vals);
      ko(C.recordCall(pick((x) => x.status === 'wait', 'à appeler').id, 'fit'), 'issue inconnue');
    }));
    test('Appel · un dossier qui a déjà une issue ne peut plus être appelé', () => sandbox(() => {
      as('yodan');
      ['done', 'refus', 'none'].forEach((s) => ko(C.recordCall(pick((x) => x.status === s, s).id, 'injoignable'), s));
    }));
    test('Appel 9999 · « Prendre en charge » : pris en charge, entretien à faire', () => sandbox(() => {
      as('yodan');
      const r = pick((x) => x.status === 'none', 'sans demande');
      ok(C.take9999(r.id), 'prise en charge 9999');
      assert(r.status === 'done' && r.pecAt && r.accept.origin === 'phone_9999' && step(r) === 'a_faire', 'statut ' + r.status);
      assert(ent(r.id, 'care.take').length === 1, 'journal');
      ko(C.take9999(pick((x) => x.status === 'wait', 'à appeler').id), 'sur un dossier à appeler');
      ko(C.take9999(r.id), 'deux fois');
    }));

    /* ================= Entretien ================= */
    test('Entretien · décision impossible tant que la fiche n\'est pas validée', () => sandbox(() => {
      as('psy', 3);
      ['a_faire', 'en_cours'].forEach((s) => { const r = pick((x) => step(x) === s, s); ko(C.decide(r.id, 'validated'), s); assert(step(r) === s, s); });
    }));
    test('Entretien · brouillon repris puis validé ; une fois validée, la fiche ne se modifie plus', () => sandbox(() => {
      as('psy', 3);
      const r = pick((x) => step(x) === 'a_faire', 'à faire'), d = day(r.pecAt);
      ok(C.saveDraft(r.id, { date: '', synthesis: 'Premier jet fictif.' }), 'brouillon 1');
      const created = r.interview.createdAt;
      as('psy', 4);
      ok(C.saveDraft(r.id, { date: d, synthesis: 'Premier jet fictif, complété.' }), 'brouillon repris');
      assert(+r.interview.createdAt === +created && r.interview.createdBy === 3 && r.interview.updatedBy === 4 && step(r) === 'en_cours', 'reprise');
      ok(C.validateInterview(r.id, { date: d, synthesis: 'Synthèse fictive finale.' }), 'validation');
      assert(r.interview.status === 'valide' && step(r) === 'decision' && r.status === 'done', 'validée, décision à enregistrer');
      ko(C.saveDraft(r.id, { date: d, synthesis: 'x' }), 'modification après validation'); ko(C.validateInterview(r.id, { date: d, synthesis: 'x' }), 'double validation');
      assert(r.interview.synthesis === 'Synthèse fictive finale.', 'contenu modifié');
    }));
    test('Entretien · validation refusée sans date ou sans synthèse', () => sandbox(() => {
      as('psy', 3);
      const r = pick((x) => step(x) === 'a_faire', 'à faire'), d = day(r.pecAt);
      ko(C.validateInterview(r.id, { date: '', synthesis: 'ok' }), 'sans date'); ko(C.validateInterview(r.id, { date: d, synthesis: '   ' }), 'sans synthèse');
      assert(!r.interview || r.interview.status !== 'valide', 'validée');
    }));
    test('Entretien · date d\'entretien ni avant la prise en charge, ni dans le futur', () => sandbox(() => {
      as('psy', 3);
      const r = pick((x) => step(x) === 'a_faire' && +D.TODAY - +x.pecAt > DAY, 'à faire');
      ko(C.validateInterview(r.id, { date: day(+r.pecAt - DAY), synthesis: 'ok' }), 'avant'); ko(C.validateInterview(r.id, { date: day(+D.TODAY + DAY), synthesis: 'ok' }), 'futur');
      ok(C.validateInterview(r.id, { date: day(D.TODAY), synthesis: 'ok' }), 'aujourd\'hui');
    }));
    test('Entretien · aucun entretien pour un dossier non pris en charge', () => sandbox(() => {
      as('psy', 3);
      ['wait', 'refus', 'none', 'clos'].forEach((s) => { const r = pick((x) => x.status === s, s); ko(C.openInterview(r.id), s); ko(C.saveDraft(r.id, { synthesis: 'x' }), s); });
    }));
    test('Cas limite · synthèse de 2 000 caractères acceptée, 2 001 refusée', () => sandbox(() => {
      as('psy', 3);
      const r = pick((x) => step(x) === 'a_faire', 'à faire'), d = day(r.pecAt);
      ko(C.saveDraft(r.id, { date: d, synthesis: 'a'.repeat(D.SYNTH_MAX + 1) }), '2 001');
      ok(C.validateInterview(r.id, { date: d, synthesis: 'a'.repeat(D.SYNTH_MAX) }), '2 000');
    }));
    test('Décision · annulation : motif obligatoire, de la liste ; décision unique et définitive', () => sandbox(() => {
      as('psy', 3);
      const r = pendingDecision();
      ko(C.decide(r.id, 'cancelled', ''), 'sans motif'); ko(C.decide(r.id, 'cancelled', 'Texte libre'), 'hors liste'); ko(C.decide(r.id, 'peut-être'), 'décision inconnue');
      ok(C.decide(r.id, 'cancelled', D.CANCEL_REASONS[0]), 'annulation');
      assert(step(r) === 'annule' && r.status === 'done', 'étape');
      ko(C.decide(r.id, 'validated'), 'seconde décision');
      const r2 = pendingDecision(r);
      ok(C.decide(r2.id, 'validated'), 'confirmation'); assert(step(r2) === 'confirme' && r2.status === 'done', 'confirmée');
      ko(C.decide(r2.id, 'cancelled', D.CANCEL_REASONS[0]), 'annuler après confirmation');
    }));
    test('Clôture · motif obligatoire ; possible sur fiche à faire ou en cours ; impossible une fois validée', () => sandbox(() => {
      as('psy', 3);
      const a = pick((x) => step(x) === 'a_faire', 'à faire'), b = pick((x) => step(x) === 'en_cours', 'en cours'), c = pendingDecision(a);
      ko(C.closeManually(a.id, ''), 'sans motif'); ko(C.closeManually(a.id, 'Texte libre'), 'hors liste');
      ok(C.closeManually(a.id, D.CLOSE_REASONS[0]), 'à faire'); ok(C.closeManually(b.id, D.CLOSE_REASONS[2]), 'en cours');
      assert(step(a) === 'clos' && step(b) === 'clos', 'étape');
      ko(C.closeManually(c.id, D.CLOSE_REASONS[0]), 'fiche validée'); ko(C.closeManually(a.id, D.CLOSE_REASONS[0]), 'deux fois');
    }));

    /* ================= Parcours de bout en bout ================= */
    test('Parcours · appel → prise en charge → brouillon → validation → décision : chiffres à jour, sans doublon', () => sandbox(() => {
      as('yodan'); Object.assign(D.state, { period: 'all', zone: '', sexe: '', canal: '', plat: '' });
      const risk = () => D.started().filter((x) => x.completed && D.atRisk(x));
      const c0 = D.pecCounts(risk()), r = pick((x) => x.status === 'wait', 'à appeler');
      ok(C.recordCall(r.id, 'done'), 'prise en charge');
      let c = D.pecCounts(risk()); assert(c[0] === c0[0] + 1 && c[1] === c0[1] - 1, 'après l\'appel : ' + c);
      ok(C.openInterview(r.id), 'ouverture'); ok(C.saveDraft(r.id, { date: day(D.TODAY), synthesis: 'Fictif.' }), 'brouillon');
      ok(C.validateInterview(r.id, { date: day(D.TODAY), synthesis: 'Fictif.' }), 'validation');
      ok(C.decide(r.id, 'validated'), 'décision');
      c = D.pecCounts(risk()); assert(c[0] === c0[0] + 1 && c[1] === c0[1] - 1, 'l\'entretien a changé les chiffres : ' + c);
      assert(c.reduce((s, x) => s + x, 0) === risk().length, 'total');
      D.render();
      const kpi = [...document.querySelectorAll('#kpis .kpi')].find((k) => k.querySelector('.lbl').textContent === 'Pris en charge');
      assert(digits(kpi.querySelector('.val').textContent) === String(c[0]), 'chiffre clé ' + kpi.querySelector('.val').textContent);
      assert(C.interviewQueue('all').filter((x) => x.id === r.id).length === 1, 'doublon dans la file');
      assert(J.entries.filter((e) => e.dossier === r.id && e.action === 'care.decided').length === 1, 'doublon dans le journal');
    }));
    test('Parcours · une annulation ou une clôture après la prise en charge ne change pas les chiffres « Pris en charge »', () => sandbox(() => {
      as('psy', 3); Object.assign(D.state, { period: 'all', zone: '', sexe: '', canal: '', plat: '' });
      const risk = () => D.started().filter((x) => x.completed && D.atRisk(x));
      const c0 = D.pecCounts(risk()).join();
      ok(C.closeManually(pick((x) => step(x) === 'a_faire', 'à faire').id, D.CLOSE_REASONS[0]), 'clôture');
      ok(C.decide(pendingDecision().id, 'cancelled', D.CANCEL_REASONS[1]), 'annulation');
      assert(D.pecCounts(risk()).join() === c0, 'chiffres modifiés');
    }));
    test('Parcours · la file des entretiens est triée du plus ancien au plus récent', () => {
      ['todo', 'all', 'a_faire', 'decides'].forEach((f) => { const q = C.interviewQueue(f); for (let i = 1; i < q.length; i++) assert(+q[i].pecAt >= +q[i - 1].pecAt, f + ' : ordre'); });
    });
    test('Parcours · tuiles de l\'onglet Entretien = nombre de lignes de chaque filtre', () => sandbox(() => {
      as('yodan'); C.ui.page = 'interviews';
      const t = C.interviewTiles();
      ['a_faire', 'en_cours', 'decision'].forEach((k) => {
        C.ui.iFilter = k; C.render();
        const rows = document.querySelectorAll('#itable tbody tr[data-case]').length;
        const tile = +document.querySelector('[data-tile="' + k + '"] b').textContent;
        assert(rows === t[k] && tile === t[k], k + ' : ' + rows + ' lignes, tuile ' + tile);
      });
      assert(t.a_faire + t.en_cours + t.decision === C.interviewQueue('todo').length, 'tuiles ≠ « à traiter »');
    }));

    /* ================= Cohérence entre blocs ================= */
    const FILTERS = [{ period: '90' }, { period: '30' }, { period: 'all' }, { period: '90', zone: 'Intérieur' }, { period: '30', sexe: 'F' }, { period: 'all', plat: 'BETWINNER' }, { period: '30', canal: 'Autres', sexe: 'F' }];
    const setF = (f) => Object.assign(D.state, { period: '90', zone: '', sexe: '', canal: '', plat: '' }, f);
    test('Cohérence · les étapes du suivi s\'additionnent au total des dossiers à risque', () => sandbox(() => {
      FILTERS.forEach((f) => { setF(f); const risk = D.started().filter((x) => x.completed && D.atRisk(x)); assert(D.pecCounts(risk).reduce((s, x) => s + x, 0) === risk.length, JSON.stringify(f)); });
      real().forEach((r) => assert(['clos', 'wait', 'none', 'refus', 'done'].includes(r.status) && r.status === D.statusOf(r), r.id + ' : statut'));
    }));
    test('Cohérence · KPI = bloc de suivi = export CSV (YODAN et Lonaci, avec filtres)', () => sandbox(() => {
      ['yodan', 'lonaci'].forEach((role) => FILTERS.forEach((f) => {
        as(role); setF(f); C.ui.page = 'dashboard'; C.render();
        const k = {};
        document.querySelectorAll('#kpis .kpi').forEach((x) => { k[x.querySelector('.lbl').textContent] = digits(x.querySelector('.val').textContent); });
        const figs = [...document.querySelectorAll('#pec .pec-figs b')].map((b) => digits(b.textContent));
        const rows = D.aggregateRows();
        const exp = (bloc, ind, grp) => { const x = rows.find((r) => r[0] === bloc && r[1] === ind && r[2] === grp); return x && digits(x[3]); };
        const tag = role + ' ' + JSON.stringify(f);
        assert(k['Pris en charge'] === exp('Contexte', 'Pris en charge', 'Ensemble') && k['Pris en charge'] === figs[0], tag + ' : pris en charge ' + k['Pris en charge'] + '/' + figs[0]);
        assert(k['À appeler'] === exp('Contexte', 'À appeler', 'Ensemble') && k['À appeler'] === figs[1], tag + ' : à appeler');
        D.PEC_LABELS.forEach((l, i) => assert(exp('Suivi', 'Dossiers à risque', l) === figs[i], tag + ' : ' + l));
      }));
    }));
    test('Cohérence · l\'export des dossiers ne contient ni téléphone ni e-mail', () => sandbox(() => {
      as('yodan'); setF({ period: 'all' });
      const rows = D.dossierRows(), text = JSON.stringify(rows);
      assert(!rows[0].some((h) => /téléphone|e-mail|synthèse/i.test(h)), 'colonne interdite');
      real().forEach((r) => { assert(!text.includes(r.phone), r.id + ' téléphone'); if (r.email) assert(!text.includes(r.email), r.id + ' e-mail'); if (r.interview) assert(!text.includes(r.interview.synthesis), r.id + ' synthèse'); });
      D.CANCEL_REASONS.concat(D.CLOSE_REASONS).forEach((m) => assert(!text.includes(m), 'motif ' + m));
      assert(rows.length - 1 === D.started().filter((x) => x.completed && D.atRisk(x)).length, 'nombre de lignes');
    }));
    test('Interface · aucune mention d\'un ancien système (écrans, export, journal)', () => sandbox(() => {
      const bad = /ancien (circuit|système)|avant la mise en service|\bapte\b/i;
      as('yodan'); setF({ period: 'all' }); D.state.qfilter = 'all';
      const seen = [];
      ['dashboard', 'interviews', 'history', 'psy'].forEach((p) => { C.go(p); seen.push($('#scr-dash').innerText); });
      C.ui.iFilter = 'all'; C.go('interviews'); seen.push($('#scr-dash').innerText);
      C.go('fiche', pick((x) => step(x) === 'confirme', 'confirmé').id); seen.push($('#scr-dash').innerText);
      seen.push($('#call-dlg').innerText, JSON.stringify(D.dossierRows()), JSON.stringify(D.aggregateRows()), Object.values(J.LABEL).join(' '));
      seen.forEach((t, i) => { const m = t.match(bad); assert(!m, 'texte ' + i + ' : « ' + (m && m[0]) + ' »'); });
    }));

    /* ================= Droits (visibilité par rôle) ================= */
    test('Droits · psychologue : entretiens, fiche, historique du dossier, coordonnées ; rien d\'autre', () => sandbox(() => {
      as('psy', 3); C.onRole();
      assert(C.allowed('interviews') && C.allowed('fiche') && !C.allowed('dashboard') && !C.allowed('history') && !C.allowed('psy'), 'onglets');
      assert([...document.querySelectorAll('#page-tabs a')].map((a) => a.textContent).join('|') === 'Entretiens', 'onglets affichés');
      assert($('#pg-dash').hidden && $('#pg-history').hidden, 'tableau de bord ou historique visible');
      const r = pick((x) => step(x) === 'a_faire', 'à faire');
      ok(C.revealContact(r.id), 'coordonnées'); ok(C.viewTimeline(r.id), 'historique du dossier'); ok(C.openInterview(r.id), 'fiche');
      ko(C.recordCall(pick((x) => x.status === 'wait', 'à appeler').id, 'done'), 'appel'); ko(C.take9999(pick((x) => x.status === 'none', 'sans demande').id), '9999');
      ko(C.createPsychologist({ name: 'X', email: 'x@exemple.test' }), 'comptes');
      assert(!C.can('exportList') && !C.can('dashboard') && !C.can('history'), 'export, tableau de bord ou journal global');
      ko(C.revealContact(pick((x) => x.status === 'none', 'sans demande').id), 'coordonnées sans demande');
      ko(C.revealContact(pick((x) => step(x) === 'annule' || step(x) === 'clos', 'terminé').id), 'coordonnées après une prise en charge terminée');
    }));
    test('Droits · Admin Lonaci : chiffres globaux seulement', () => sandbox(() => {
      as('lonaci'); C.onRole();
      assert(C.allowed('dashboard') && !C.allowed('interviews') && !C.allowed('fiche') && !C.allowed('history') && !C.allowed('psy'), 'pages');
      assert($('#page-tabs').hidden && $('#queue').hidden && $('#exp-list').hidden && !$('#ghost').hidden, 'liste ou onglets visibles');
      const r = pick((x) => step(x) === 'a_faire', 'à faire');
      [C.revealContact(r.id), C.viewTimeline(r.id), C.openInterview(r.id), C.saveDraft(r.id, { synthesis: 'x' }), C.recordCall(pick((x) => x.status === 'wait', 'à appeler').id, 'done'), C.createPsychologist({ name: 'X', email: 'y@exemple.test' })]
        .forEach((x, i) => ko(x, 'action ' + i));
    }));
    test('Droits · Admin YODAN : toutes les fonctions du psychologue, et l\'historique dit qui a agi', () => sandbox(() => {
      as('yodan');
      const r = pick((x) => step(x) === 'a_faire', 'à faire');
      ok(C.openInterview(r.id), 'fiche'); ok(C.saveDraft(r.id, { date: day(D.TODAY), synthesis: 'Fictif.' }), 'brouillon');
      assert(ent(r.id, 'interview.save').pop().who === 1, 'auteur admin');
      as('psy', 4);
      ok(C.validateInterview(r.id, { date: day(D.TODAY), synthesis: 'Fictif.' }), 'validation');
      assert(ent(r.id, 'interview.validate').pop().who === 4, 'auteur psychologue');
      assert(C.timelineItems(r.id).some((t) => t.who === 'Serge B.' && t.role === 'Psychologue'), 'historique du dossier');
    }));
    test('Droits · compte désactivé : plus aucune action, mais reste nommé dans l\'historique', () => sandbox(() => {
      as('psy', 5);
      const r = pick((x) => step(x) === 'a_faire', 'à faire');
      ko(C.openInterview(r.id), 'ouverture'); ko(C.saveDraft(r.id, { synthesis: 'x' }), 'brouillon');
      const done = real().find((x) => ent(x.id).some((e) => e.who === 5));
      assert(done && C.timelineItems(done.id).some((t) => t.who === 'Fanta D. (désactivé)'), 'nom absent de l\'historique');
      as('yodan'); C.onRole();
      assert(![...$('#psy-pick').options].some((o) => +o.value === 5), 'compte désactivé proposé à la connexion');
    }));
    test('Droits · lecture de la synthèse et affichage des coordonnées sont journalisés', () => sandbox(() => {
      as('psy', 3);
      const r = pick((x) => step(x) === 'en_cours', 'en cours'), n = J.entries.length;
      ok(C.openInterview(r.id), 'fiche'); ok(C.revealContact(r.id), 'coordonnées');
      const acts = J.entries.slice(n).map((e) => e.action + ':' + e.who + ':' + e.dossier);
      ['interview.open', 'interview.view_synthesis', 'contact.view'].forEach((a) => assert(acts.includes(a + ':3:' + r.id), a));
    }));
    test('Droits · le journal ne contient ni contenu, ni motif, ni contact, ni IP', () => {
      const text = JSON.stringify(J.entries) + J.files().map((f) => f.content).join('');
      real().filter((r) => r.interview).forEach((r) => assert(!text.includes(r.interview.synthesis), r.id + ' synthèse'));
      D.CANCEL_REASONS.concat(D.CLOSE_REASONS, D.REFUS_MOTIFS).forEach((m) => assert(!text.includes(m), 'motif ' + m));
      real().slice(0, 500).forEach((r) => { assert(!text.includes(r.phone), r.id + ' téléphone'); if (r.email) assert(!text.includes(r.email), r.id + ' e-mail'); });
      assert(!/"ip"|\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/.test(text), 'adresse IP');
    });

    /* ================= LONACI : masquage ================= */
    test('Lonaci · effectifs de 0 à 4 masqués partout (KPI, bloc, export), ≥ 5 affichés', () => sandbox(() => {
      as('lonaci');
      FILTERS.forEach((f) => {
        setF(f); C.render();
        const risk = D.started().filter((x) => x.completed && D.atRisk(x)), counts = D.pecCounts(risk), mk = D.pecMasks(counts);
        const figs = [...document.querySelectorAll('#pec .pec-figs b')].map((b) => b.textContent.trim());
        counts.forEach((n, i) => {
          if (n < 5) assert(mk[i] && /<5|masqué/.test(figs[i]), JSON.stringify(f) + ' : ' + D.PEC_LABELS[i] + ' = ' + n + ' affiché « ' + figs[i] + ' »');
          if (!mk[i]) assert(digits(figs[i]) === String(n), JSON.stringify(f) + ' : ' + D.PEC_LABELS[i]);
        });
        document.querySelectorAll('#kpis .val').forEach((v) => { const t = digits(v.textContent); assert(!/^[0-4]$/.test(t), 'chiffre clé < 5 affiché : ' + t); });
        D.aggregateRows().slice(1).forEach((r) => assert(!/^[0-4]$/.test(digits(r[3])), 'export : ' + r.join(' / ')));
      });
    }));
    test('Lonaci · masquage secondaire : jamais une seule case masquée dans le bloc de suivi', () => sandbox(() => {
      as('lonaci');
      FILTERS.concat([{ period: '30', zone: 'Abidjan', sexe: 'F' }, { period: '30', plat: 'PMU' }, { period: '90', plat: 'MELBET' }]).forEach((f) => {
        setF(f);
        const mk = D.pecMasks(D.pecCounts(D.started().filter((x) => x.completed && D.atRisk(x))));
        assert(mk.filter(Boolean).length !== 1, JSON.stringify(f) + ' : une seule case masquée');
      });
    }));
    test('YODAN · aucun masquage', () => sandbox(() => {
      as('yodan'); setF({ period: '30', plat: 'BETWINNER' }); C.ui.page = 'dashboard'; C.render();
      assert(!document.querySelector('#kpis .mask, #pec .mask'), 'case masquée côté YODAN');
      assert(D.pecMasks(D.pecCounts(D.started().filter((x) => x.completed && D.atRisk(x)))).every((m) => !m), 'masques');
    }));

    /* ================= Cas limites ================= */
    test('Cas limite · filtre sans résultat : zéros partout, pas d\'erreur', () => sandbox(() => {
      as('yodan'); setF({ period: '30', plat: 'Plateforme inexistante' }); C.ui.page = 'dashboard'; C.render();
      assert(D.started().length === 0, 'filtre non vide');
      document.querySelectorAll('#kpis .val').forEach((v) => assert(/^(0|—|<5|masqué)$/.test(digits(v.textContent)), 'chiffre clé ' + v.textContent));
      as('lonaci'); C.render(); D.aggregateRows();
    }));
    test('Cas limite · comptes : e-mail en double ou invalide refusé', () => sandbox(() => {
      as('yodan');
      ko(C.createPsychologist({ name: 'Doublon', email: 'MARIAM.T@exemple.test' }), 'doublon'); ko(C.createPsychologist({ name: 'X', email: 'pas-un-email' }), 'invalide');
      ko(C.createPsychologist({ name: '  ', email: 'z@exemple.test' }), 'sans nom');
    }));
    test('Comptes · création sans e-mail : mot de passe provisoire 72 h, changement obligatoire à la 1re connexion', () => sandbox(() => {
      as('yodan');
      const res = C.createPsychologist({ name: 'Test Fictif', email: 'test.fictif@exemple.test' });
      ok(res, 'création');
      const u = res.user;
      assert(res.tempPassword.length === 16 && u.mustChangePassword && +u.tempExpiresAt - +u.createdAt === 3 * DAY, 'provisoire 72 h');
      assert(/nouveau mot de passe obligatoire/.test(C.loginState(u, +u.createdAt + DAY)), 'première connexion');
      assert(/expiré/.test(C.loginState(u, +u.tempExpiresAt + 60e3)), 'provisoire expiré accepté');
      assert(!JSON.stringify(J.entries).includes(res.tempPassword), 'mot de passe dans le journal');
      assert(J.entries.some((e) => e.action === 'account.create' && e.target === u.id && e.who === 1), 'journal');
      ok(C.setPsychologistActive(u.id, false), 'désactivation'); assert(/désactivé/.test(C.loginState(u, +u.createdAt + DAY)), 'compte désactivé accepté');
      assert(D.USERS.includes(u), 'compte supprimé');
      ok(C.setPsychologistActive(u.id, true), 'réactivation');
      ok(C.resetTempPassword(u.id), 'nouveau provisoire');
    }));

    /* ================= Journal (repris de la maquette du 17/11) ================= */
    test('Chaque prise en charge a son entrée datée du même jour', () => {
      real().filter((r) => r.status === 'done').forEach((r) => assert(J.entries.some((e) => ['care.call', 'care.take'].includes(e.action) && e.dossier === r.id && day(e.at) === day(r.pecAt)), r.id));
    });
    test('Le contact est toujours affiché (et tracé) avant une prise en charge', () => {
      J.entries.filter((e) => ['care.call', 'care.take', 'care.unreachable', 'care.refused'].includes(e.action)).forEach((e) => assert(J.entries.some((v) => v.action === 'contact.view' && v.dossier === e.dossier && +v.at <= +e.at), e.dossier));
    });
    test('Issues d\'appel : refus ⇒ date + motif de la liste, sans date de prise en charge ; injoignable ⇒ reste « À appeler » ; tentatives avant l\'issue ; tout est tracé', () => {
      real().forEach((r) => {
        if (!r.refusAt) assert(!r.refusMotif, r.id + ' : motif sans refus');
        const end = r.pecAt || r.refusAt || D.TODAY;
        (r.attempts || []).forEach((t) => assert(+t > +r.date && +t <= +end, r.id + ' : tentative hors période'));
        if ((r.attempts || []).length) assert(asked(r), r.id + ' : tentative sans demande de contact');
      });
    });
    test('Fiche d\'appel de bout en bout : injoignable puis refus (motif obligatoire), chiffres et journal à jour', () => sandbox(() => {
      as('yodan');
      const r = pick((x) => x.status === 'wait', 'à appeler'), n = J.entries.length, before = real().filter((x) => x.status === 'refus').length, t0 = (r.attempts || []).length;
      const f = $('#call-form'), choose = (v) => { f.elements.issue.value = v; f.dispatchEvent(new Event('change')); }, submit = () => f.dispatchEvent(new Event('submit', { cancelable: true }));
      D.openCall(r.id); choose('injoignable'); submit();
      assert(r.status === 'wait' && r.attempts.length === t0 + 1, 'injoignable');
      D.openCall(r.id); choose('refus'); submit();
      assert(r.status === 'wait' && !$('#call-err').hidden, 'refus sans motif');
      $('#call-motif').value = D.REFUS_MOTIFS[1]; submit();
      assert(r.status === 'refus' && real().filter((x) => x.status === 'refus').length === before + 1, 'refus');
      const acts = J.entries.slice(n).map((e) => e.action);
      assert(acts.includes('contact.view') && acts.includes('care.unreachable') && acts.includes('care.refused'), 'journal : ' + acts.join(','));
    }));
    test('Jamais de téléphone, d\'e-mail de joueur, de score ni de niveau de risque dans le journal (règle 4.1.4)', () => {
      assert(!/score|risque|excessif|modéré/i.test(J.entries.map((e) => JSON.stringify(e.details)).join(' ')), 'résultat dans les détails');
    });
    test('Chaque entrée a un auteur nominatif (compte existant) ; rien n\'est enregistré pour le joueur', () => {
      J.entries.forEach((e) => assert(D.USERS.some((u) => u.id === e.who) && ['YODAN', 'LONACI'].includes(e.side), e.id + ' : ' + e.who));
      assert(J.entries.some((e) => e.side === 'LONACI'), 'actions LONACI non journalisées');
    });
    test('Écriture seule : une entrée ne peut pas être modifiée', () => {
      const e = J.entries[0]; let n = 0;
      try { e.action = 'x'; } catch (x) { n++; } try { e.details.canal = 'x'; } catch (x) { n++; }
      assert(n === 2 && e.action !== 'x', 'modification acceptée');
    });
    test('Journaux internes : une ligne JSON par entrée, un fichier access_log_jj_mm_aaaa.log par jour, sans IP', () => {
      const fs = J.files(); assert(fs.reduce((s, f) => s + f.lines, 0) === J.entries.length, 'lignes perdues');
      fs.forEach((f) => {
        assert(/^access_log_\d{2}_\d{2}_\d{4}\.log$/.test(f.name), f.name);
        f.content.trim().split('\n').forEach((l) => { const o = JSON.parse(l); ['created_at', 'user_id', 'action', 'test_record_id', 'details'].forEach((k) => assert(k in o, k)); assert(!('ip' in o), 'ip'); });
      });
    });
    test('L\'historique global n\'est visible que pour l\'Admin YODAN', () => sandbox(() => {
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
    window.PJR.boot = function () { boot(); run(); window.PJR.go('dash'); window.PJR.circuit.go(window.PJR.circuit.ui.page); };
  }
})();
