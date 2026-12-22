/*
 * Tests de cohérence (règles métier) — CLAUDE.md § 9. Maquette v1.6.
 * Lancement : ouvrir index.html?tests=1 (console + encadré du panneau Notes UX),
 * ou `agent-browser eval "JSON.stringify(runTests())"`.
 * Chaque test travaille sur un jeu de données neuf (E.generate()) : l'interface n'est pas modifiée.
 * Une fois la maquette validée, ces noms de règles deviennent les tests PHPUnit du projet.
 */
"use strict";

function runTests() {
  const E = window.EM, D = E.D, H = E.H, NOW = E.NOW0;
  const results = [];
  const test = (name, fn) => { try { fn(E.generate()); results.push({ name, ok: true }); } catch (err) { results.push({ name, ok: false, err: err.message }); } };
  const assert = (cond, msg) => { if (!cond) { throw new Error(msg); } };
  const eq = (a, b, msg) => assert(JSON.stringify(a) === JSON.stringify(b), `${msg} (attendu ${JSON.stringify(b)}, reçu ${JSON.stringify(a)})`);
  const throws = (fn, msg) => { let ok = false; try { fn(); } catch (e) { ok = !!e.business; } assert(ok, msg); };
  const acc = (db, role, clientId) => db.accounts.find((a) => a.role === role && (clientId === undefined || a.clientId === clientId));
  const P = window.APP.PRESETS;
  const profile = (unitId, extra = {}) => ({ consentDonnees: true, consentContact: true, consentAvis: true, nom: "Exemple", prenom: "Camille", tel: "07 00 99 88 77", unitId, genre: "Femme", age: "26-35 ans", ancEnt: "1 à 5 ans", ancPoste: "Moins d'1 an", poids: 70, taille: 170, antecedents: [], aucunAntecedent: true, numeroAssure: "TEST-0001", ...extra });
  /** Campagne en cours d'un client, non ciblée (toutes les directions / régions). */
  const enCours = (db, clientId) => db.campaigns.find((k) => k.clientId === clientId && E.campaignStatus(k, NOW) === "EN_COURS" && !(k.unitIds || []).length);
  const psyOf = (db, r) => E.campaignOf(db, r).psychologueIds.map((id) => E.byId(db.accounts, id)).find((p) => p.active);
  const AVIS_OUI = { concordance: "GLOBALE", synthese: "Synthèse fictive de l'entretien.", orientation: "SUIVI_CONSEILLE", risque: "CONFIRME", reco: true, type: "SUIVI", urgence: "STANDARD", commentaire: "Accord de principe." };
  /** Entretien complet par le psychologue de la campagne : avis (III + avis orienté décision) validé à la date `at` = rapport généré. */
  const interview = (db, r, at, avis = AVIS_OUI) => {
    const psy = psyOf(db, r);
    E.saveAvis(db, psy, r.id, { date: E.isoDate(at), ...avis }, at);
    return E.validateAvis(db, psy, r.id, at);
  };

  /* ---------- Score BSPA et IMC ---------- */
  test("Score · seuils du BSPA : tout au minimum / maximum, profils types vert, orange, rouge", () => {
    eq(E.scoreBspa(P.VERT).profil, "VERT", "profil type vert");
    eq(E.scoreBspa(P.ORANGE).profil, "ORANGE", "profil type orange");
    eq(E.scoreBspa(P.ROUGE).profil, "ROUGE", "profil type rouge");
    const best = [5, 5, 5, 5, 5, 0, 4, 4, 0, 0, 0, 0, 0, 0, 5, 5, 5, 5, 5, 0, 0, 0];
    const worst = [0, 0, 0, 0, 0, 4, 0, 0, 4, 6, 6, 6, 6, 6, 1, 1, 1, 1, 1, 2, 2, 2];
    const b = E.scoreBspa(best), w = E.scoreBspa(worst);
    eq([b.profil, b.scoreGlobal, b.signalFort], ["VERT", 0, false], "meilleures réponses");
    eq([w.profil, w.scoreGlobal, w.signalFort], ["ROUGE", 10, true], "pires réponses");
    ["A", "B", "C", "D", "E"].forEach((k) => { eq(Math.round(b.dims[k].s100), ["A", "D"].includes(k) ? 100 : 0, `dimension ${k} au mieux`); });
    const sig = best.slice(); sig[21] = 2;
    eq(E.scoreBspa(sig).profil, "ORANGE", "un seul signal fort sans dimension rouge ⇒ orange");
    throws(() => { try { E.scoreBspa([1, 2]); } catch (e) { e.business = true; throw e; } }, "22 réponses exigées");
  });
  test("Score · chaque bilan généré a le résultat recalculé à partir de ses réponses, scores entre 0 et 100", (db) => {
    db.responses.forEach((r) => {
      eq(r.result, E.scoreBspa(r.answers), `${r.pseudo} : résultat stocké ≠ calcul`);
      Object.values(r.result.dims).forEach((d) => assert(d.s100 >= 0 && d.s100 <= 100, `${r.pseudo} : score hors bornes`));
      assert(r.result.scoreGlobal >= 0 && r.result.scoreGlobal <= 10, `${r.pseudo} : score global hors bornes`);
    });
  });
  test("IMC · formule et bornes du référentiel (exemple 92 kg / 1,78 m = 29,0 Surpoids)", () => {
    eq(E.imc(92, 178), 29, "exemple de l'annexe");
    eq(E.imcCategorie(29).categorie, "Surpoids", "catégorie de l'exemple");
    const cases = [[15.9, "IMC-01"], [16, "IMC-02"], [16.9, "IMC-02"], [17, "IMC-03"], [18.4, "IMC-03"], [18.5, "IMC-04"], [24.9, "IMC-04"], [25, "IMC-05"], [29.9, "IMC-05"], [30, "IMC-06"], [34.9, "IMC-06"], [35, "IMC-07"], [39.9, "IMC-07"], [40, "IMC-08"], [60, "IMC-08"]];
    cases.forEach(([v, code]) => eq(E.imcCategorie(v).code, code, `IMC ${v}`));
    eq(E.imc(0, 170), null, "poids manquant");
    assert(E.imcMessage(18.4).includes("inférieur") && E.imcMessage(18.5).includes("zone de référence"), "messages");
  });

  /* ---------- Invariants des données ---------- */
  test("Invariant · bilan : consentement avant la fin, dans la période de campagne, téléphone, région du client, domaine e-mail", (db) => {
    db.responses.forEach((r) => {
      const k = E.campaignOf(db, r), c = E.clientOf(db, r);
      assert(r.consentAt <= r.completedAt && r.consentVersion, `${r.pseudo} : consentement`);
      eq(r.consentAvis, c.type === "M" ? true : null, `${r.pseudo} : consentement à la transmission de l'avis (Mutuelle)`);
      assert(r.completedAt >= E.day(k.start) && r.completedAt < E.day(k.end) + D && r.completedAt <= NOW, `${r.pseudo} : hors période`);
      assert(E.isPhone(r.tel), `${r.pseudo} : téléphone`);
      assert(c.units.some((u) => u.id === r.unitId), `${r.pseudo} : région inconnue`);
      /* v1.9 : domaine de la région/entreprise choisie (e-mail pro propre, sinon celui du client), s'il y en a un. */
      const dom = E.unitDomain(c, E.unitOf(db, c.id, r.unitId));
      if (dom) { eq(E.domainOf(r.email), dom, `${r.pseudo} : domaine`); }
      if (r.inviteeId) { const i = E.byId(db.invitees, r.inviteeId); assert(i.email === r.email && i.pseudo === r.pseudo && i.campaignId === r.campaignId, `${r.pseudo} : invité incohérent`); }
    });
  });
  test("Invariant · une seule réponse par adresse et par campagne", (db) => {
    const seen = new Set();
    db.responses.forEach((r) => { const k = r.campaignId + "|" + r.email; assert(!seen.has(k), `doublon ${r.pseudo}`); seen.add(k); });
  });
  test("Invariant · entretien : avis validé ⇒ champs III et avis orienté décision valides, auteur = psychologue de la campagne, dates cohérentes ; envois au salarié après validation, 24 h, un seul lien actif", (db) => {
    db.responses.forEach((r) => {
      const a = r.interview.avis, k = E.campaignOf(db, r), shares = r.interview.shares || [];
      if (shares.length) { assert(a && a.validatedAt != null, `${r.pseudo} : envoi sans avis validé`); }
      shares.forEach((s) => {
        assert(k.psychologueIds.includes(s.by) && s.at >= a.validatedAt && s.at <= NOW && s.to === r.email, `${r.pseudo} : envoi ${s.id}`);
        eq(s.expiresAt - s.at, E.SHARE_HOURS * H, `${r.pseudo} : durée du lien`);
        const end = Math.min(s.expiresAt, s.revokedAt ?? Infinity);
        s.opens.forEach((t) => assert(t >= s.at && t < end && t <= NOW, `${r.pseudo} : ouverture hors validité`));
      });
      assert(shares.filter((s) => E.shareState(s, NOW) === "ACTIF").length <= 1, `${r.pseudo} : plusieurs liens actifs`);
      if (!a) { return; }
      assert(k.psychologueIds.includes(a.by), `${r.pseudo} : auteur de l'avis hors campagne`);
      if (a.validatedAt != null) {
        assert(a.validatedAt >= r.completedAt && a.validatedAt <= NOW && a.savedAt <= a.validatedAt, `${r.pseudo} : dates de validation`);
        eq(E.avisErrors(db, r, a, a.validatedAt), [], `${r.pseudo} : avis validé invalide`);
        assert(E.day(a.date) <= a.validatedAt, `${r.pseudo} : entretien après la validation`);
      }
    });
  });
  test("Invariant · aucune décision ni prise en charge sans avis validé ; décisions datées entre la validation de l'avis et maintenant", (db) => {
    db.responses.forEach((r) => {
      const z = r.result.profil, s = E.careState(db, r, NOW), va = E.avisValidatedAt(r, NOW);
      if (z === "VERT") { assert(!r.decisions.length && s.state === "NONE" && r.care.closedAt == null, `${r.pseudo} vert`); }
      if (z === "ROUGE") { assert(!r.decisions.length, `${r.pseudo} rouge décidé`); }
      if (va == null) { assert(!r.decisions.length && ["NONE", "INTERVIEW"].includes(s.state), `${r.pseudo} : décision ou prise en charge sans avis`); }
      if (["ACTIVE", "CLOSED"].includes(s.state)) { assert(s.since >= va, `${r.pseudo} : prise en charge avant l'avis`); }
      r.decisions.forEach((d) => {
        assert(d.at >= va && d.at <= NOW, `${r.pseudo} : date de décision`);
        if (d.revokedAt != null) { assert(d.revokedAt > d.at && d.revokedAt < E.deadlineOf(db, r) && E.byId(db.accounts, d.revokedBy).role === "SUP_SECONDAIRE", `${r.pseudo} : révocation invalide`); }
      });
    });
  });
  test("Invariant · Entreprise : rouge pris en charge dès l'avis ; orange « oui » dès la décision ; jamais de délai", (db) => {
    db.responses.filter((r) => E.clientOf(db, r).type === "E").forEach((r) => {
      const s = E.careState(db, r, NOW);
      assert(!["PROVISIONAL", "SCHEDULED"].includes(s.state), `${r.pseudo} : délai sur une Entreprise`);
      eq(E.deadlineOf(db, r, NOW), null, `${r.pseudo} : échéance sur une Entreprise`);
      if (r.result.profil === "ROUGE" && s.state !== "INTERVIEW") { eq(s.since, E.avisValidatedAt(r, NOW), `${r.pseudo} : début de prise en charge`); }
      if (r.result.profil === "ORANGE" && ["ACTIVE", "CLOSED"].includes(s.state)) { eq(s.since, E.effectiveDecision(r, NOW).at, `${r.pseudo} : début = décision`); }
    });
  });
  test("Invariant · Mutuelle : délai démarré à la validation de l'avis ; décision du niveau 1/2 appliquée à l'échéance ; décision Yodan immédiate", (db) => {
    db.responses.filter((r) => E.clientOf(db, r).type === "M").forEach((r) => {
      eq(r.delayDays, E.unitOf(db, r.clientId, r.unitId).delayDays, `${r.pseudo} : délai`);
      const s = E.careState(db, r, NOW), va = E.avisValidatedAt(r, NOW), dl = E.deadlineOf(db, r, NOW);
      eq(dl, va == null ? null : va + r.delayDays * D, `${r.pseudo} : échéance = avis + délai`);
      if (["ACTIVE", "CLOSED"].includes(s.state)) {
        const d = E.effectiveDecision(r, NOW);
        const expected = r.result.profil === "ROUGE" ? dl : d.role === "ADMIN_YODAN" ? d.at : Math.max(d.at, dl);
        eq(s.since, expected, `${r.pseudo} : début de prise en charge`);
      }
      if (va != null && NOW < dl && !E.yodanDecision(r, NOW)) { assert(!["ACTIVE", "CLOSED"].includes(s.state), `${r.pseudo} : pris en charge avant l'échéance`); }
    });
  });
  test("Invariant · clôtures : prise en charge close après son début, jamais dans le futur", (db) => {
    db.responses.forEach((r) => {
      const s = E.careState(db, r, NOW);
      if (r.care.closedAt != null) { assert(s.state === "CLOSED" && r.care.closedAt >= s.since && r.care.closedAt <= NOW, `${r.pseudo} : clôture de prise en charge`); }
    });
  });
  test("Invariant · « Sans réponse » ⇒ ni score, ni entretien, ni prise en charge ; relances avant maintenant", (db) => {
    const admin = acc(db, "ADMIN_YODAN");
    db.campaigns.forEach((k) => E.participantRows(db, admin, k.id, NOW).forEach((row) => {
      if (!row.responseId) { assert(row.statut === "Sans réponse" && row.zone === null && row.scoreGlobal === null && row.entretien === null && row.care === null, `${row.pseudo}`); }
      else { assert(Object.keys(E.INTERVIEW).includes(row.entretien), `${row.pseudo} : statut d'entretien manquant`); }
    }));
    db.invitees.forEach((i) => i.reminders.forEach((t) => assert(t <= NOW && !db.responses.some((r) => r.inviteeId === i.id && r.completedAt <= t), `${i.pseudo} : relance après réponse`)));
  });
  test("Invariant · affectation : chaque région a exactement un médecin-conseil et un superviseur secondaire ; un superviseur principal par client", (db) => {
    db.clients.forEach((c) => {
      eq(db.accounts.filter((a) => a.clientId === c.id && a.active && a.role === "SUP_PRINCIPAL").length, 1, `${c.nom} : superviseur principal`);
      if (c.type === "M") { E.coverage(db, c.id).forEach((x) => assert(x.validateurs.length === 1 && x.secondaires.length === 1, `${x.unit.nom} : couverture`)); }
      else { assert(!db.accounts.some((a) => a.clientId === c.id && !E.ROLES_BY_TYPE.E.includes(a.role)), `${c.nom} : rôle Mutuelle sur une Entreprise`); }
    });
    db.accounts.filter((a) => a.role === "PSYCHOLOGUE").forEach((p) => assert(p.clientId === null, `${p.email} : psychologue rattaché à un client`));
  });
  test("Invariant · campagnes : psychologues attribués = comptes psychologues ; campagne sans psychologue ⇒ aucun entretien commencé", (db) => {
    db.campaigns.forEach((k) => {
      k.psychologueIds.forEach((id) => eq(E.byId(db.accounts, id).role, "PSYCHOLOGUE", `${k.nom} : attribution`));
      if (!k.psychologueIds.length) { db.responses.filter((r) => r.campaignId === k.id).forEach((r) => eq(E.interviewState(r, NOW), "A_FAIRE", `${r.pseudo}`)); }
    });
    assert(db.campaigns.some((k) => !k.psychologueIds.length && E.byId(db.accounts, k.createdBy).role === "ASSISTANTE_SOCIALE"), "le jeu fictif contient une campagne de l'assistante sociale à attribuer");
  });
  test("Invariant · effectif daté : la campagne prend l'effectif enregistré à sa date de lancement", (db) => {
    const c = E.byId(db.clients, "C1");
    eq(E.effectifAt(c, E.day("2025-10-06")), 420, "campagne 2025");
    eq(E.effectifAt(c, E.day("2026-11-02")), 450, "campagne 2026");
    eq(E.effectifAt(c, E.day("2024-12-31")), null, "avant tout enregistrement");
  });
  test("Invariant · statut de campagne calculé par les dates (bornes incluses)", () => {
    const k = { start: "2026-11-02", end: "2026-12-11" };
    eq(E.campaignStatus(k, E.day("2026-11-01") + 23 * H), "A_VENIR", "veille");
    eq(E.campaignStatus(k, E.day("2026-11-02")), "EN_COURS", "premier jour");
    eq(E.campaignStatus(k, E.day("2026-12-11") + 23 * H), "EN_COURS", "dernier jour");
    eq(E.campaignStatus(k, E.day("2026-12-12")), "TERMINEE", "lendemain");
  });

  /* ---------- Circuit entretien → avis → décision ---------- */
  test("Verrou · avant l'avis validé : « entretien en attente », décision refusée à tous (Admin Yodan, médecin-conseil), délai non démarré", (db) => {
    const k = enCours(db, "C2");
    const r = E.submitResponse(db, k.id, { ...profile("R1"), email: "verrou@mail.exemple.test", answers: P.ORANGE }, NOW);
    const val = db.accounts.find((a) => a.role === "VALIDATEUR" && a.units.includes("R1"));
    eq(E.careState(db, r, NOW + 20 * D).state, "INTERVIEW", "en attente d'entretien, même 20 jours après");
    eq(E.deadlineOf(db, r, NOW + 20 * D), null, "le délai ne court pas");
    throws(() => E.decide(db, val, r.id, true, NOW + D), "médecin-conseil refusé");
    throws(() => E.decide(db, acc(db, "ADMIN_YODAN"), r.id, true, NOW + D), "Admin Yodan refusé");
    assert(!E.canSeeResponse(db, val, r, NOW + D), "dossier non ouvert au médecin-conseil");
    assert(E.validationQueue(db, val, NOW + D).includes(r), "mais visible dans sa file (boutons grisés)");
    const psy = psyOf(db, r);
    E.saveAvis(db, psy, r.id, { date: E.isoDate(NOW + 2 * D), ...AVIS_OUI }, NOW + 2 * D);
    eq(E.careState(db, r, NOW + 2 * D).state, "INTERVIEW", "un brouillon n'ouvre pas la décision");
    eq(E.interviewView(db, val, r, NOW + 2 * D).avis, null, "brouillon invisible du médecin-conseil");
    eq(E.validateAvis(db, psy, r.id, NOW + 3 * D).state, "PENDING", "avis validé ⇒ décision ouverte");
    eq(E.deadlineOf(db, r, NOW + 3 * D), NOW + 3 * D + 7 * D, "délai démarré à la validation");
  });
  test("Scénario · Entreprise : l'Admin Yodan décide un orange ⇒ application immédiate, dans « À prendre en charge », décision non modifiable", (db) => {
    const admin = acc(db, "ADMIN_YODAN");
    const r = E.validationQueue(db, admin, NOW).find((x) => E.clientOf(db, x).type === "E" && E.careState(db, x, NOW).state === "PENDING");
    assert(r, "au moins un cas orange Entreprise en décision ouverte");
    const before = E.careRows(db, admin, NOW).length;
    eq(E.decide(db, admin, r.id, true, NOW).state, "ACTIVE", "état après décision");
    eq(E.careRows(db, admin, NOW).length, before + 1, "liste À prendre en charge");
    assert(!E.validationQueue(db, admin, NOW).includes(r), "sort de la file");
    throws(() => E.decide(db, admin, r.id, false, NOW + H), "seconde décision refusée");
  });
  test("Scénario · Entreprise : orange « non » ⇒ pas de prise en charge ; rouge ⇒ pris en charge à la validation de l'avis, sans décision", (db) => {
    const admin = acc(db, "ADMIN_YODAN");
    const r = E.validationQueue(db, admin, NOW).find((x) => E.careState(db, x, NOW).state === "PENDING" && E.clientOf(db, x).type === "E");
    eq(E.decide(db, admin, r.id, false, NOW).state, "NONE", "orange non");
    const k = enCours(db, "C1");
    const red = E.submitResponse(db, k.id, { ...profile("D2"), email: "nouveau.rouge@alpha.exemple.test", answers: P.ROUGE }, NOW);
    eq(E.careState(db, red, NOW).state, "INTERVIEW", "rouge : pas de prise en charge avant l'avis");
    interview(db, red, NOW + D);
    eq(E.careState(db, red, NOW + D), { state: "ACTIVE", since: NOW + D }, "rouge à la validation de l'avis");
  });
  test("Scénario · Mutuelle : médecin-conseil (niveau 1) provisoire, annulation par le superviseur secondaire (niveau 2), application à l'échéance", (db) => {
    const k = enCours(db, "C2");
    const r = E.submitResponse(db, k.id, { ...profile("R1"), email: "cas.orange@mail.exemple.test", answers: P.ORANGE }, NOW);
    const val = db.accounts.find((a) => a.role === "VALIDATEUR" && a.units.includes("R1"));
    const sec = db.accounts.find((a) => a.role === "SUP_SECONDAIRE" && a.units.includes("R1"));
    const T0 = NOW + D;
    interview(db, r, T0);
    const dl = E.deadlineOf(db, r, T0);
    eq(dl, T0 + 7 * D, "délai de 7 jours (Abidjan Nord) à partir de l'avis");
    eq(E.careState(db, r, T0).state, "PENDING", "décision ouverte");
    eq(E.decide(db, val, r.id, true, T0 + D).state, "PROVISIONAL", "décision provisoire");
    assert(!E.careRows(db, acc(db, "ADMIN_YODAN"), T0 + D).some((x) => x.responseId === r.id), "pas encore dans À prendre en charge");
    throws(() => E.revoke(db, val, r.id, T0 + D), "le médecin-conseil ne peut pas révoquer");
    eq(E.revoke(db, sec, r.id, T0 + 2 * D).state, "PENDING", "annulation ⇒ décision ouverte");
    eq(E.decide(db, sec, r.id, true, T0 + 3 * D).state, "PROVISIONAL", "le niveau 2 décide à la place");
    eq(E.careState(db, r, dl - 1).state, "PROVISIONAL", "juste avant l'échéance");
    eq(E.careState(db, r, dl), { state: "ACTIVE", since: dl }, "à l'échéance");
    throws(() => E.revoke(db, sec, r.id, dl + D), "annulation impossible après le délai");
  });
  test("Scénario · Mutuelle : sans décision ⇒ « délai dépassé de X jours » ; décision tardive immédiate ; rouge automatique à l'échéance", (db) => {
    const k = enCours(db, "C2");
    const r = E.submitResponse(db, k.id, { ...profile("R5"), email: "cas.tardif@mail.exemple.test", answers: P.ORANGE }, NOW);
    interview(db, r, NOW + 2 * D);
    const dl = E.deadlineOf(db, r, NOW + 2 * D);
    eq(dl, NOW + 12 * D, "délai de 10 jours (Ouest) après l'avis");
    eq(E.careState(db, r, dl + 3 * D + H).overdueDays, 3, "délai dépassé de 3 jours");
    assert(E.waitLabel(db, r, dl + 3 * D + H) === "délai dépassé de 3 jours", "libellé");
    const val = db.accounts.find((a) => a.role === "VALIDATEUR" && a.units.includes("R5"));
    eq(E.decide(db, val, r.id, true, dl + 4 * D), { state: "ACTIVE", since: dl + 4 * D }, "décision tardive immédiate");
    const red = E.submitResponse(db, k.id, { ...profile("R5"), email: "cas.rouge@mail.exemple.test", answers: P.ROUGE }, NOW);
    interview(db, red, NOW + D);
    eq(E.careState(db, red, NOW + 2 * D).state, "SCHEDULED", "rouge pendant le délai");
    eq(E.careState(db, red, E.deadlineOf(db, red, NOW + D)).state, "ACTIVE", "rouge à l'échéance");
  });
  test("Scénario · Mutuelle : l'Admin Yodan décide à la place de la mutuelle ⇒ immédiat, définitif, « validée par YODAN », niveaux 1 et 2 bloqués", (db) => {
    const k = enCours(db, "C2"), admin = acc(db, "ADMIN_YODAN");
    const r = E.submitResponse(db, k.id, { ...profile("R2"), email: "yodan.decide@mail.exemple.test", answers: P.ORANGE }, NOW);
    interview(db, r, NOW + H);
    const val = db.accounts.find((a) => a.role === "VALIDATEUR" && a.units.includes("R2"));
    const sec = db.accounts.find((a) => a.role === "SUP_SECONDAIRE" && a.units.includes("R2"));
    assert(E.validationQueue(db, admin, NOW + H).includes(r), "dans la file de l'Admin Yodan");
    eq(E.decide(db, admin, r.id, true, NOW + 2 * H), { state: "ACTIVE", since: NOW + 2 * H }, "pris en charge immédiatement, sans attendre le délai");
    throws(() => E.decide(db, val, r.id, false, NOW + 3 * H), "médecin-conseil bloqué");
    throws(() => E.decide(db, sec, r.id, false, NOW + 3 * H), "superviseur secondaire bloqué");
    throws(() => E.revoke(db, sec, r.id, NOW + 3 * H), "pas d'annulation");
    assert(E.validationQueue(db, val, NOW + 3 * H).includes(r), "affiché au médecin-conseil comme décidé par Yodan");
    assert(E.yodanDecision(r, NOW + 3 * H), "décision marquée Yodan");
    assert(db.log.slice(-1)[0].onBehalf, "journal : pour le compte du client");
  });
  test("Scénario · un changement de délai ne modifie pas les cas déjà terminés", (db) => {
    const k = enCours(db, "C2"), adminM = acc(db, "ADMIN_MUTUELLE", "C2");
    const r = E.submitResponse(db, k.id, { ...profile("R3"), email: "avant.changement@mail.exemple.test", answers: P.ORANGE }, NOW);
    E.setDelay(db, adminM, "C2", "R3", 3, NOW + H);
    interview(db, r, NOW + D);
    eq(E.deadlineOf(db, r, NOW + D), NOW + D + 7 * D, "ancienne durée conservée");
    const r2 = E.submitResponse(db, k.id, { ...profile("R3"), email: "apres.changement@mail.exemple.test", answers: P.ORANGE }, NOW + 2 * H);
    interview(db, r2, NOW + D);
    eq(E.deadlineOf(db, r2, NOW + D), NOW + D + 3 * D, "nouvelle durée");
    throws(() => E.setDelay(db, adminM, "C2", "R3", 0, NOW), "délai de 0 jour refusé");
    throws(() => E.setDelay(db, acc(db, "SUP_PRINCIPAL", "C2"), "C2", "R3", 5, NOW), "superviseur principal non autorisé");
  });
  test("Scénario · clôture de la prise en charge par l'Admin Yodan ; double clôture refusée", (db) => {
    const admin = acc(db, "ADMIN_YODAN");
    const row = E.careRows(db, admin, NOW).find((x) => x.state === "ACTIVE");
    E.closeCare(db, admin, row.responseId, NOW);
    eq(E.careState(db, E.byId(db.responses, row.responseId), NOW).state, "CLOSED", "close");
    throws(() => E.closeCare(db, admin, row.responseId, NOW + H), "double clôture refusée");
  });

  /* ---------- Avis du psychologue ---------- */
  test("Avis · validation refusée : concordance, synthèse ou orientation manquantes, synthèse trop longue, « oui » sans type ni urgence, « non » avec type, date hors bornes, commentaire trop long", (db) => {
    const k = enCours(db, "C1");
    const r = E.submitResponse(db, k.id, { ...profile("D1"), email: "avis.erreurs@alpha.exemple.test", answers: P.ORANGE }, NOW);
    const psy = psyOf(db, r), today = E.isoDate(NOW);
    const err = (a) => E.avisErrors(db, r, a, NOW);
    eq(err({ date: today, ...AVIS_OUI }), [], "avis complet accepté");
    assert(err({ date: today, ...AVIS_OUI, concordance: "" }).some((x) => x.startsWith("III.1")), "concordance exigée");
    assert(err({ date: today, ...AVIS_OUI, synthese: "   " }).some((x) => x.startsWith("III.2")), "synthèse exigée");
    assert(err({ date: today, ...AVIS_OUI, orientation: "AUTRE" }).some((x) => x.startsWith("III.3")), "orientation hors liste refusée");
    assert(err({ date: today, ...AVIS_OUI, synthese: "x".repeat(2001) }).length, "synthèse > 2000");
    eq(err({ date: today, ...AVIS_OUI, synthese: "x".repeat(2000) }), [], "synthèse de 2000 acceptée");
    assert(err({ ...AVIS_OUI, date: today, risque: "", reco: true, type: "SUIVI", urgence: "STANDARD" }).length, "risque manquant");
    assert(err({ ...AVIS_OUI, date: today, risque: "CONFIRME", reco: null }).length, "recommandation manquante");
    assert(err({ ...AVIS_OUI, date: today, risque: "CONFIRME", reco: true, type: "", urgence: "" }).length === 2, "oui sans type ni urgence");
    assert(err({ ...AVIS_OUI, date: today, risque: "INFIRME", reco: false, type: "SUIVI", urgence: "" }).length, "non avec type");
    eq(err({ ...AVIS_OUI, date: today, risque: "INFIRME", reco: false, type: "", urgence: "" }), [], "non sans type accepté");
    assert(err({ date: "2026-01-01", ...AVIS_OUI }).length, "entretien avant le test");
    assert(err({ date: E.isoDate(NOW + 3 * D), ...AVIS_OUI }).length, "entretien dans le futur");
    assert(err({ date: today, ...AVIS_OUI, commentaire: "x".repeat(301) }).length, "commentaire > 300");
    eq(err({ date: today, ...AVIS_OUI, commentaire: "x".repeat(300) }), [], "commentaire de 300 accepté");
    throws(() => E.validateAvis(db, psy, r.id, NOW), "validation sans avis enregistré refusée");
  });
  test("Avis · une fois validé il est verrouillé ; le rapport reste chez Yodan ; le journal n'en contient pas le contenu", (db) => {
    const k = enCours(db, "C2");
    const r = E.submitResponse(db, k.id, { ...profile("R1"), email: "avis.verrou@mail.exemple.test", answers: P.ORANGE }, NOW);
    interview(db, r, NOW + H, { ...AVIS_OUI, commentaire: "Commentaire témoin unique", synthese: "Synthèse témoin unique" });
    E.shareReport(db, psyOf(db, r), r.id, NOW + H);
    const psy = psyOf(db, r);
    throws(() => E.saveAvis(db, psy, r.id, { date: E.isoDate(NOW), ...AVIS_OUI, reco: false }, NOW + 2 * H), "modification refusée");
    throws(() => E.validateAvis(db, psy, r.id, NOW + 2 * H), "double validation refusée");
    const log = JSON.stringify(db.log);
    assert(!log.includes("Commentaire témoin unique") && !log.includes("Synthèse témoin unique"), "contenu de l'avis ou du rapport dans le journal");
  });

  /* ---------- Parcours participant ---------- */
  test("Parcours · un bilan terminé met à jour tableau de bord, participants et entretien ; prise en charge seulement après l'avis ; sans doublon", (db) => {
    const k = enCours(db, "C1"), admin = acc(db, "ADMIN_YODAN"), sp = acc(db, "SUP_PRINCIPAL", "C1");
    const f = { campaignId: k.id, clientId: "C1" };
    const d0 = E.dashboard(db, admin, f, NOW), rows0 = E.participantRows(db, admin, k.id, NOW).length;
    const inv = db.invitees.find((i) => i.campaignId === k.id && !db.responses.some((r) => r.inviteeId === i.id));
    const r = E.submitResponse(db, k.id, { ...profile(E.campaignUnitIds(db, k)[0]), email: inv.email.toUpperCase(), answers: P.ROUGE }, NOW + H);
    const T = NOW + 2 * H;
    const d1 = E.dashboard(db, admin, f, T);
    eq([d1.kpis.bilans, d1.kpis.ROUGE, d1.participation.repondu], [d0.kpis.bilans + 1, d0.kpis.ROUGE + 1, d0.participation.repondu + 1], "tableau de bord");
    eq(E.participantRows(db, admin, k.id, T).length, rows0, "même nombre de lignes : l'invité passe de « Sans réponse » à répondu");
    eq(r.inviteeId, inv.id, "rattaché à la liste");
    eq(E.interviewState(r, T), "A_FAIRE", "entretien à faire");
    assert(E.psyRows(db, psyOf(db, r), T).some((x) => x.responseId === r.id), "dans la liste du psychologue");
    assert(!E.careRows(db, admin, T).some((x) => x.responseId === r.id), "pas encore à prendre en charge");
    interview(db, r, T + H);
    eq(E.careRows(db, admin, T + H).filter((x) => x.responseId === r.id).length, 1, "À prendre en charge après l'avis, une seule fois");
    throws(() => E.submitResponse(db, k.id, { ...profile(E.campaignUnitIds(db, k)[0]), email: inv.email, answers: P.VERT }, T), "seconde réponse refusée");
    eq(E.dashboard(db, sp, f, T).kpis.bilans, d1.kpis.bilans, "même total pour le superviseur principal");
  });
  test("Parcours · consentements : transmission de l'avis obligatoire pour une Mutuelle, pas demandée pour une Entreprise", (db) => {
    const kM = enCours(db, "C2"), kE = enCours(db, "C1");
    throws(() => E.submitResponse(db, kM.id, { ...profile("R1", { consentAvis: false }), email: "sans.transmission@mail.exemple.test", answers: P.VERT }, NOW), "Mutuelle sans 3e consentement refusée");
    const rE = E.submitResponse(db, kE.id, { ...profile("D1", { consentAvis: false }), email: "entreprise@alpha.exemple.test", answers: P.VERT }, NOW);
    eq(rE.consentAvis, null, "Entreprise : sans objet");
    const rM = E.submitResponse(db, kM.id, { ...profile("R1"), email: "avec.transmission@mail.exemple.test", answers: P.VERT }, NOW);
    eq([rM.consentAvis, rM.consentVersion], [true, window.EM_TEXTES.consentement.version], "Mutuelle : accord et version enregistrés");
  });
  test("Parcours · hors liste accepté si bon domaine ; refus : mauvais domaine, campagne à venir ou terminée, client désactivé, consentement manquant", (db) => {
    const k = enCours(db, "C1");
    assert(E.checkParticipantAccess(db, k, "inconnu@alpha.exemple.test", NOW).ok, "hors liste, bon domaine");
    assert(!E.checkParticipantAccess(db, k, "x@autre.exemple.test", NOW).ok, "mauvais domaine");
    assert(E.checkParticipantAccess(db, enCours(db, "C2"), "x@nimportequoi.test", NOW).ok, "mutuelle sans e-mail pro : ouvert");
    assert(!E.checkParticipantAccess(db, db.campaigns.find((x) => x.clientId === "C3"), "a@gamma.exemple.test", NOW).ok, "à venir");
    assert(!E.checkParticipantAccess(db, db.campaigns.find((x) => x.nom === "Bilan annuel 2025"), "a@alpha.exemple.test", NOW).ok, "terminée");
    const kd = db.campaigns.find((x) => x.clientId === "C4"); kd.end = "2027-01-01";
    assert(!E.checkParticipantAccess(db, kd, "a@delta.exemple.test", NOW).ok, "client désactivé");
    throws(() => E.submitResponse(db, k.id, { ...profile("D1", { consentContact: false }), email: "sans.accord@alpha.exemple.test", answers: P.VERT }, NOW), "sans accord pour l'entretien");
    throws(() => E.submitResponse(db, k.id, { ...profile("D1", { tel: "" }), email: "sans.tel@alpha.exemple.test", answers: P.VERT }, NOW), "sans téléphone");
    throws(() => E.submitResponse(db, k.id, { ...profile("D1", { poids: 10 }), email: "poids@alpha.exemple.test", answers: P.VERT }, NOW), "poids hors bornes");
    throws(() => E.submitResponse(db, k.id, { ...profile("D1"), email: "incomplet@alpha.exemple.test", answers: P.VERT.slice(0, 21) }, NOW), "test incomplet");
  });
  test("Parcours · questionnaire général : cas limites (Aucun + antécédent, région d'un autre client)", (db) => {
    const k = enCours(db, "C1");
    assert(E.profileErrors(db, k, profile("D1", { antecedents: ["Maladie chronique"], aucunAntecedent: true })).length, "Aucun + antécédent refusé");
    assert(E.profileErrors(db, k, profile("D1", { antecedents: [], aucunAntecedent: false })).length, "rien coché refusé");
    assert(E.profileErrors(db, k, profile("R1")).length, "région d'une autre organisation refusée");
    eq(E.profileErrors(db, k, profile("D1", { poids: 30, taille: 230 })), [], "valeurs aux bornes acceptées");
  });

  /* ---------- Tableaux de bord ---------- */
  test("Cohérence · chiffres clés = anneau = groupes = comparaison = participation", (db) => {
    const admin = acc(db, "ADMIN_YODAN");
    db.campaigns.filter((k) => db.responses.some((r) => r.campaignId === k.id)).forEach((k) => {
      const d = E.dashboard(db, admin, { clientId: k.clientId, campaignId: k.id }, NOW), K = d.kpis;
      eq(K.VERT + K.ORANGE + K.ROUGE, K.bilans, `${k.nom} : parties du total`);
      eq(d.participation.repondu, K.bilans, `${k.nom} : participation`);
      d.groups.filter((g) => !g.multi).forEach((g) => eq(g.rows.reduce((s, r) => s + r.total, 0), K.bilans, `${k.nom} : groupe ${g.label}`));
      const cmp = d.comparison.find((x) => x.campaignId === k.id);
      eq([cmp.bilans, cmp.VERT, cmp.ORANGE, cmp.ROUGE], [K.bilans, K.VERT, K.ORANGE, K.ROUGE], `${k.nom} : comparaison`);
      eq(cmp.bienEtre, d.dims.find((x) => x.key === "A").moyenne, `${k.nom} : bien-être moyen`);
    });
  });
  test("Cohérence · filtre par direction/région : la somme des régions = le total", (db) => {
    const sp = acc(db, "SUP_PRINCIPAL", "C2"), admin = acc(db, "ADMIN_YODAN");
    const k = enCours(db, "C2"), all = E.dashboard(db, admin, { clientId: "C2", campaignId: k.id }, NOW).kpis.bilans;
    const sum = E.byId(db.clients, "C2").units.reduce((s, u) => s + E.dashboard(db, admin, { clientId: "C2", campaignId: k.id, unitId: u.id }, NOW).kpis.bilans, 0);
    eq(sum, all, "somme des régions");
    assert(E.dashboard(db, sp, { campaignId: k.id }, NOW).kpis.bilans === all, "superviseur principal : même total");
  });
  test("Cohérence · psychologue : les compteurs « à faire / en cours / validés » = la liste filtrée = l'onglet Admin", (db) => {
    db.accounts.filter((a) => a.role === "PSYCHOLOGUE" && a.active).forEach((p) => {
      const all = E.psyRows(db, p, NOW);
      eq(Object.keys(E.INTERVIEW).reduce((s, st) => s + E.psyRows(db, p, NOW, { state: st }).length, 0), all.length, `${p.nom} : somme des statuts`);
      eq(all.length, db.responses.filter((r) => r.completedAt <= NOW && E.isAssignedPsy(db, p, r)).length, `${p.nom} : tuiles = bilans terminés de ses campagnes`);
      eq(E.psychologueStats(db, p.id, NOW).campagnes, db.campaigns.filter((k) => k.psychologueIds.includes(p.id)).length, `${p.nom} : campagnes`);
    });
  });
  test("Anonymat · côté client, groupe de 1 à 4 réponses masqué, jamais une seule ligne masquée seule ; pas de seuil pour l'Admin Yodan", (db) => {
    const sp = acc(db, "SUP_PRINCIPAL", "C1"), admin = acc(db, "ADMIN_YODAN");
    let sawMask = false;
    db.campaigns.filter((k) => k.clientId === "C1").forEach((k) => ["", ...E.byId(db.clients, "C1").units.map((u) => u.id)].forEach((unitId) => {
      const d = E.dashboard(db, sp, { campaignId: k.id, unitId }, NOW);
      if (d.masked) { assert(d.kpis === undefined && d.groups === undefined, "sélection masquée sans chiffres"); return; }
      d.groups.forEach((g) => {
        g.rows.forEach((r) => { if (r.masked) { sawMask = true; assert(r.total === null && r.ROUGE === null, `${g.label} : valeur exposée`); } else { assert(r.total === 0 || r.total >= 5, `${g.label} ${r.label} : ${r.total} réponses affichées`); } });
        if (!g.multi) { assert(g.rows.filter((r) => r.masked).length !== 1, `${g.label} : une seule ligne masquée, retrouvable par soustraction`); }
      });
      d.comparison.forEach((c) => assert(c.masked || c.bilans >= 5, `${c.nom} : comparaison sous le seuil`));
      const da = E.dashboard(db, admin, { clientId: "C1", campaignId: k.id, unitId }, NOW);
      da.groups.forEach((g) => g.rows.forEach((r) => assert(!r.masked, "masquage appliqué à l'Admin Yodan")));
    }));
    assert(sawMask, "le jeu fictif doit contenir au moins un groupe masqué (sinon la règle n'est pas testée)");
  });
  test("Anonymat · une sélection de moins de 5 réponses masque tout le tableau de bord (ex. filtre Population)", (db) => {
    const sp = acc(db, "SUP_PRINCIPAL", "C1");
    const k = enCours(db, "C1");
    const d = E.dashboard(db, sp, { campaignId: k.id, unitId: "D5" }, NOW);
    const n = db.responses.filter((r) => r.campaignId === k.id && r.unitId === "D5").length;
    eq(d.masked, n < 5, `Finances : ${n} réponses`);
    const d2 = E.dashboard(db, sp, { campaignId: k.id, popKey: "antecedents", popValue: "Handicap psychique" }, NOW);
    const n2 = db.responses.filter((r) => r.campaignId === k.id && r.antecedents.includes("Handicap psychique")).length;
    eq(d2.masked, n2 < 5, `population : ${n2} réponses`);
  });

  /* ---------- Visibilité par rôle ---------- */
  test("Visibilité · le tableau de bord d'un superviseur ne contient aucune donnée individuelle", (db) => {
    ["C1", "C2"].forEach((cid) => {
      const sp = acc(db, "SUP_PRINCIPAL", cid);
      const json = JSON.stringify(E.dashboard(db, sp, {}, NOW)) + JSON.stringify(E.dashboard(db, sp, { campaignId: enCours(db, cid).id }, NOW));
      db.responses.filter((r) => r.clientId === cid).forEach((r) => assert(!json.includes(r.email) && !json.includes(r.pseudo) && !json.includes(r.tel), `fuite de ${r.pseudo}`));
    });
  });
  test("Visibilité · superviseur secondaire : uniquement ses régions, refus d'une autre région, effectif = somme de ses régions", (db) => {
    const sec = acc(db, "SUP_SECONDAIRE", "C2"), admin = acc(db, "ADMIN_YODAN");
    eq(E.allowedUnits(db, sec, "C2"), sec.units, "régions autorisées");
    const other = E.byId(db.clients, "C2").units.find((u) => !sec.units.includes(u.id));
    eq(E.dashboard(db, sec, { unitId: other.id }, NOW), null, "autre région refusée");
    const k = enCours(db, "C2"), mine = E.dashboard(db, sec, { campaignId: k.id }, NOW);
    const expected = sec.units.reduce((s, u) => s + E.dashboard(db, admin, { clientId: "C2", campaignId: k.id, unitId: u }, NOW).kpis.bilans, 0);
    eq(mine.kpis.bilans, expected, "total = ses régions");
    eq(mine.participation.effectif, E.sumUnitsAt(E.byId(db.clients, "C2"), sec.units, E.day(k.start)), "effectif = ses régions, jamais l'effectif global");
  });
  test("Visibilité · écrans par rôle (psychologue, assistante sociale inclus)", (db) => {
    const roles = ["ADMIN_YODAN", "PSYCHOLOGUE", "SUP_PRINCIPAL", "ADMIN_MUTUELLE", "ASSISTANTE_SOCIALE", "SUP_SECONDAIRE", "VALIDATEUR"];
    const m = (screen) => roles.filter((r) => E.canAccess({ role: r }, screen));
    eq(m("participants"), ["ADMIN_YODAN"], "participants");
    eq(m("care"), ["ADMIN_YODAN"], "à prendre en charge");
    eq(m("clients"), ["ADMIN_YODAN"], "clients");
    eq(m("psychologues"), ["ADMIN_YODAN"], "onglet Psychologues");
    eq(m("interviews"), ["ADMIN_YODAN", "PSYCHOLOGUE"], "entretiens (Admin Yodan depuis le 07/12/2026)");
    eq(m("interview"), ["ADMIN_YODAN", "PSYCHOLOGUE"], "fiche d'entretien");
    eq(m("campaignForm"), ["ADMIN_YODAN", "ASSISTANTE_SOCIALE", "VALIDATEUR"], "création de campagne");
    eq(m("campaigns"), ["ADMIN_YODAN", "ASSISTANTE_SOCIALE", "VALIDATEUR"], "liste des campagnes");
    eq(m("campaign"), ["ADMIN_YODAN"], "détail de campagne (participants nominatifs)");
    eq(m("dashboard"), ["SUP_PRINCIPAL", "SUP_SECONDAIRE"], "tableau de bord client");
    eq(m("validation"), ["ADMIN_YODAN", "SUP_SECONDAIRE", "VALIDATEUR"], "validation");
    eq(m("detail"), ["ADMIN_YODAN", "SUP_SECONDAIRE", "VALIDATEUR"], "dossier individuel");
    eq(m("history"), ["ADMIN_YODAN", "ADMIN_MUTUELLE"], "historique");
    const sp = acc(db, "SUP_PRINCIPAL", "C2");
    eq(E.participantRows(db, sp, enCours(db, "C2").id, NOW), [], "aucune ligne nominative pour le superviseur principal");
    eq(E.careRows(db, sp, NOW), [], "aucune prise en charge pour le superviseur principal");
  });
  test("Visibilité · résultats individuels : médecin-conseil = oranges en décision ouverte de ses régions ; superviseur principal, administrateur, assistante sociale = jamais", (db) => {
    const val = acc(db, "VALIDATEUR", "C2"), sec = acc(db, "SUP_SECONDAIRE", "C2");
    db.responses.forEach((r) => {
      ["SUP_PRINCIPAL", "ADMIN_MUTUELLE", "ASSISTANTE_SOCIALE"].forEach((role) => db.accounts.filter((a) => a.role === role).forEach((a) => {
        assert(!E.canSeeResponse(db, a, r, NOW), `${role} voit ${r.pseudo}`);
        eq(E.interviewView(db, a, r, NOW).avis, null, `${role} voit l'avis de ${r.pseudo}`);
      }));
      const s = E.careState(db, r, NOW).state;
      eq(E.canSeeResponse(db, val, r, NOW), r.clientId === "C2" && val.units.includes(r.unitId) && r.result.profil === "ORANGE" && s === "PENDING", `médecin-conseil / ${r.pseudo}`);
      if (E.canSeeResponse(db, sec, r, NOW)) { assert(sec.units.includes(r.unitId) && r.result.profil === "ORANGE" && ["PENDING", "PROVISIONAL"].includes(s), `secondaire / ${r.pseudo}`); }
    });
    E.validationQueue(db, acc(db, "ADMIN_YODAN"), NOW).forEach((r) => assert(["PENDING", "INTERVIEW"].includes(E.careState(db, r, NOW).state), "file Admin : à traiter seulement"));
    assert(E.validationQueue(db, acc(db, "ADMIN_YODAN"), NOW).some((r) => E.clientOf(db, r).type === "M"), "l'Admin Yodan voit aussi les Mutuelles");
  });
  test("Visibilité · rapport d'entretien : psychologue de la campagne et Admin Yodan seulement ; médecin-conseil et superviseur secondaire = avis seul", (db) => {
    const r = db.responses.find((x) => x.clientId === "C2" && x.result.profil === "ORANGE" && E.interviewState(x, NOW) === "VALIDE");
    const val = db.accounts.find((a) => a.role === "VALIDATEUR" && a.units.includes(r.unitId));
    const sec = db.accounts.find((a) => a.role === "SUP_SECONDAIRE" && a.units.includes(r.unitId));
    const psy = psyOf(db, r), other = db.accounts.find((a) => a.role === "PSYCHOLOGUE" && a.active && !E.campaignOf(db, r).psychologueIds.includes(a.id));
    [val, sec].forEach((a) => { const V = E.interviewView(db, a, r, NOW); assert(V.avis && !("synthese" in V.avis) && !V.canSeeReport, `${a.role} : avis seul`); });
    const VA = E.interviewView(db, acc(db, "ADMIN_YODAN"), r, NOW);
    assert(VA.avis && VA.avis.synthese && VA.canSeeReport, "Admin Yodan : rapport + avis");
    const VP = E.interviewView(db, psy, r, NOW);
    assert(VP.avis && VP.avis.synthese && VP.canSeeReport, "psychologue de la campagne : rapport + avis");
    if (other) { const VO = E.interviewView(db, other, r, NOW); assert(!VO.avis && !VO.canSeeReport, "psychologue d'une autre campagne : rien"); assert(!E.canSeeResponse(db, other, r, NOW), "dossier refusé"); }
  });
  test("Visibilité · psychologue : même liste que l'Admin Yodan (nom, e-mail, téléphone) pour ses campagnes, sans les « Sans réponse », rien ailleurs", (db) => {
    const admin = acc(db, "ADMIN_YODAN");
    let sawRows = false;
    db.accounts.filter((a) => a.role === "PSYCHOLOGUE" && a.active).forEach((p) => {
      db.campaigns.forEach((k) => {
        const mine = E.participantRows(db, p, k.id, NOW);
        if (!k.psychologueIds.includes(p.id)) { eq(mine, [], `${p.nom} : ${k.nom} hors de ses campagnes`); return; }
        eq(mine, E.participantRows(db, admin, k.id, NOW).filter((row) => row.responseId), `${p.nom} / ${k.nom} : mêmes lignes que l'Admin (répondants)`);
        mine.forEach((row) => {
          assert(row.statut !== "Sans réponse" && row.zone, `${p.nom} : ${row.pseudo} sans réponse dans la liste`);
          const r = E.byId(db.responses, row.responseId);
          assert(row.email === r.email && row.tel === r.tel && row.nom === `${r.prenom} ${r.nom}`, `${p.nom} : coordonnées de ${row.pseudo}`);
          sawRows = true;
        });
      });
      const viaList = E.psyRows(db, p, NOW);
      eq(viaList.length, db.campaigns.reduce((s, k) => s + E.participantRows(db, p, k.id, NOW).length, 0), `${p.nom} : « Mes entretiens » = somme de ses campagnes`);
    });
    assert(sawRows, "le jeu fictif contient des lignes pour un psychologue");
    const off = { ...db.accounts.find((a) => a.role === "PSYCHOLOGUE" && a.active), active: false };
    db.campaigns.forEach((k) => eq(E.participantRows(db, off, k.id, NOW), [], `psychologue désactivé : ${k.nom}`));
    const silent = db.invitees.find((i) => !db.responses.some((r) => r.inviteeId === i.id && r.completedAt <= NOW) && E.campaignOf(db, i).psychologueIds.length);
    const psyOfSilent = E.byId(db.accounts, E.campaignOf(db, silent).psychologueIds[0]);
    throws(() => E.remind(db, psyOfSilent, silent.id, NOW), "relance réservée à l'Admin Yodan");
    assert(!E.canAccess(psyOfSilent, "campaign") && !E.canAccess(psyOfSilent, "participants"), "pas d'écran campagne (tableau de bord, export) pour le psychologue");
  });
  test("Droits · décisions : médecin-conseil refusé hors de ses régions ; superviseur principal, assistante sociale et psychologue refusés ; vert refusé", (db) => {
    const k = enCours(db, "C2");
    const r = E.submitResponse(db, k.id, { ...profile("R6"), email: "droits@mail.exemple.test", answers: P.ORANGE }, NOW);
    interview(db, r, NOW + H);
    throws(() => E.decide(db, db.accounts.find((a) => a.role === "VALIDATEUR" && !a.units.includes("R6")), r.id, true, NOW + H), "médecin-conseil d'une autre région");
    ["SUP_PRINCIPAL", "ASSISTANTE_SOCIALE", "ADMIN_MUTUELLE"].forEach((role) => throws(() => E.decide(db, acc(db, role, "C2"), r.id, true, NOW + H), role));
    throws(() => E.decide(db, psyOf(db, r), r.id, true, NOW + H), "le psychologue ne décide pas");
    const vert = db.responses.find((x) => x.result.profil === "VERT");
    throws(() => E.decide(db, acc(db, "ADMIN_YODAN"), vert.id, true, NOW), "décision sur un vert");
  });
  test("Droits · rédigent l'avis : le psychologue attribué et actif, et l'Admin Yodan (07/12/2026) ; médecin-conseil et autre psychologue refusés", (db) => {
    const r = db.responses.find((x) => x.clientId === "C1" && E.interviewState(x, NOW) === "A_FAIRE" && E.campaignOf(db, x).psychologueIds.length);
    assert(r, "un entretien à faire");
    const draft = { date: E.isoDate(NOW), ...AVIS_OUI };
    const other = db.accounts.find((a) => a.role === "PSYCHOLOGUE" && a.active && !E.campaignOf(db, r).psychologueIds.includes(a.id));
    if (other) { throws(() => E.saveAvis(db, other, r.id, draft, NOW), "psychologue non attribué"); }
    assert(E.canWriteInterview(db, acc(db, "ADMIN_YODAN"), r), "l'Admin Yodan rédige (onglet Entretiens, 07/12/2026)");
    throws(() => E.saveAvis(db, acc(db, "VALIDATEUR", "C2"), r.id, draft, NOW), "le médecin-conseil ne rédige pas");
    const psy = psyOf(db, r);
    throws(() => E.saveAvis(db, { ...psy, active: false }, r.id, draft, NOW), "psychologue désactivé");
    E.saveAvis(db, psy, r.id, draft, NOW);
    eq(E.interviewState(r, NOW), "BROUILLON", "avis enregistré ⇒ avis en cours");
    throws(() => E.validateAvis(db, acc(db, "VALIDATEUR", "C2"), r.id, NOW), "le médecin-conseil ne valide pas");
  });

  /* ---------- Psychologues et campagnes ---------- */
  test("Psychologues · création (nom + e-mail, invitation), e-mail unique, désactivation : plus d'accès, rapports conservés, plus proposé ; réactivation", (db) => {
    const admin = acc(db, "ADMIN_YODAN");
    const p = E.createPsychologue(db, admin, { nom: "Nouvelle Psychologue", email: "Nouvelle.Psy@yodan.exemple.test" }, NOW);
    assert(p.role === "PSYCHOLOGUE" && p.clientId === null && p.mustChange && p.email === "nouvelle.psy@yodan.exemple.test", "compte créé avec invitation");
    throws(() => E.createPsychologue(db, admin, { nom: "Doublon", email: "psy.ndri@yodan.exemple.test" }, NOW), "e-mail déjà utilisé");
    throws(() => E.createPsychologue(db, admin, { nom: "", email: "x@yodan.exemple.test" }, NOW), "nom obligatoire");
    throws(() => E.createPsychologue(db, acc(db, "ADMIN_MUTUELLE", "C2"), { nom: "X", email: "y@yodan.exemple.test" }, NOW), "réservé à l'Admin Yodan");
    const psy = db.accounts.find((a) => a.email === "psy.ndri@yodan.exemple.test");
    const kept = db.responses.filter((r) => r.interview.avis && r.interview.avis.by === psy.id).length;
    assert(kept > 0 && E.psyRows(db, psy, NOW).length > 0, "le psychologue a des dossiers");
    throws(() => E.setAccountActive(db, acc(db, "ADMIN_MUTUELLE", "C2"), psy.id, false, NOW), "désactivation réservée à l'Admin Yodan");
    E.setAccountActive(db, admin, psy.id, false, NOW);
    eq(E.psyRows(db, psy, NOW), [], "plus d'accès aux dossiers");
    eq(db.responses.filter((r) => r.interview.avis && r.interview.avis.by === psy.id).length, kept, "avis et rapports conservés");
    throws(() => E.setCampaignPsychologues(db, admin, enCours(db, "C1").id, [psy.id], NOW), "plus proposé à l'attribution");
    E.setAccountActive(db, admin, psy.id, true, NOW + H);
    assert(E.psyRows(db, psy, NOW + H).length > 0, "réactivé");
  });
  test("Campagnes · Admin Yodan : psychologues facultatifs (actifs s'il en choisit) ; assistante sociale et médecin-conseil : leur mutuelle, sans psychologue ; attribution réservée à Yodan", (db) => {
    const admin = acc(db, "ADMIN_YODAN"), as = acc(db, "ASSISTANTE_SOCIALE", "C2");
    const psy = db.accounts.find((a) => a.role === "PSYCHOLOGUE" && a.active);
    const base = { nom: "Campagne test", test: "BSPA", start: "2026-12-01", end: "2026-12-20", liste: "nom;prénom;e-mail;téléphone;région\nKouassi;Awa;awa.k@mail.exemple.test;07 00 11 22 33;Centre" };
    const k0 = E.createCampaign(db, admin, { ...base, nom: "Sans psychologue", clientId: "C2", psychologueIds: [] }, NOW);
    eq(k0.psychologueIds, [], "Admin sans psychologue : campagne créée, à attribuer (comme l'application)");
    const inactive = db.accounts.find((a) => a.role === "PSYCHOLOGUE" && !a.active);
    throws(() => E.createCampaign(db, admin, { ...base, clientId: "C2", psychologueIds: [inactive.id] }, NOW), "psychologue désactivé");
    const k1 = E.createCampaign(db, admin, { ...base, clientId: "C2", psychologueIds: [psy.id, psy.id] }, NOW);
    eq(k1.psychologueIds, [psy.id], "doublon ignoré");
    const k2 = E.createCampaign(db, as, { ...base, nom: "Campagne AS", clientId: "C2" }, NOW);
    eq([k2.psychologueIds, k2.createdBy], [[], as.id], "assistante sociale : à attribuer");
    throws(() => E.createCampaign(db, as, { ...base, clientId: "C2", psychologueIds: [psy.id] }, NOW), "l'assistante sociale n'attribue pas");
    throws(() => E.createCampaign(db, as, { ...base, clientId: "C1", liste: "Kouassi;Awa;awa@alpha.exemple.test;07 00 11 22 33;Production" }, NOW), "autre client refusé");
    const med = acc(db, "VALIDATEUR", "C2");
    const k3 = E.createCampaign(db, med, { ...base, nom: "Campagne médecin-conseil", clientId: "C2" }, NOW);
    eq([k3.psychologueIds, k3.createdBy], [[], med.id], "médecin-conseil (niveau 1) : campagne de sa mutuelle, à attribuer");
    throws(() => E.createCampaign(db, med, { ...base, clientId: "C2", psychologueIds: [psy.id] }, NOW), "le médecin-conseil n'attribue pas");
    throws(() => E.createCampaign(db, med, { ...base, clientId: "C1", liste: "Kouassi;Awa;awa@alpha.exemple.test;07 00 11 22 33;Production" }, NOW), "médecin-conseil : autre client refusé");
    throws(() => E.createCampaign(db, acc(db, "SUP_SECONDAIRE", "C2"), { ...base, clientId: "C2" }, NOW), "le superviseur secondaire ne crée pas de campagne");
    throws(() => E.setCampaignPsychologues(db, as, k2.id, [psy.id], NOW), "attribution par l'assistante sociale refusée");
    throws(() => E.setCampaignPsychologues(db, admin, k2.id, [], NOW), "attribution vide refusée");
    E.setCampaignPsychologues(db, admin, k2.id, [psy.id], NOW);
    eq(k2.psychologueIds, [psy.id], "attribution par Yodan");
  });

  /* ---------- Comptes ---------- */
  test("Comptes · règles d'affectation : région déjà couverte, second superviseur principal, rôle indisponible, Administrateur limité", (db) => {
    const admin = acc(db, "ADMIN_YODAN"), adminM = acc(db, "ADMIN_MUTUELLE", "C2");
    const base = { clientId: "C2", nom: "Nouveau compte", email: "nouveau@beta.exemple.test" };
    assert(E.accountErrors(db, adminM, { ...base, role: "VALIDATEUR", units: ["R1"] }).some((e) => e.includes("Abidjan Nord")), "région déjà couverte");
    assert(E.accountErrors(db, adminM, { ...base, role: "VALIDATEUR", units: [] }).length, "médecin-conseil sans région");
    assert(E.accountErrors(db, admin, { ...base, role: "SUP_PRINCIPAL" }).length, "second superviseur principal");
    assert(E.accountErrors(db, admin, { ...base, clientId: "C1", role: "VALIDATEUR", units: ["D1"] }).length, "médecin-conseil sur une Entreprise");
    assert(E.accountErrors(db, admin, { ...base, clientId: "C1", role: "ASSISTANTE_SOCIALE" }).length, "assistante sociale sur une Entreprise");
    eq(E.accountErrors(db, adminM, { ...base, role: "ASSISTANTE_SOCIALE" }), [], "l'Administrateur crée une assistante sociale");
    assert(E.accountErrors(db, adminM, { ...base, role: "ADMIN_MUTUELLE" }).length, "l'Administrateur ne crée pas d'Administrateur");
    assert(E.accountErrors(db, adminM, { ...base, clientId: "C1", role: "SUP_PRINCIPAL" }).length, "l'Administrateur ne gère pas un autre client");
    assert(E.accountErrors(db, admin, { ...base, email: "admin@yodan.exemple.test", role: "SUP_SECONDAIRE", units: ["R1"] }).length, "e-mail déjà utilisé");
    const v = db.accounts.find((a) => a.role === "VALIDATEUR" && a.units.includes("R1"));
    E.setAccountActive(db, adminM, v.id, false, NOW);
    eq(E.accountErrors(db, adminM, { ...base, role: "VALIDATEUR", units: ["R1"] }), [], "région libérée après désactivation");
    const created = E.saveAccount(db, adminM, { ...base, role: "VALIDATEUR", units: ["R1", "R2"] }, NOW);
    assert(created.mustChange && created.active, "mot de passe temporaire à changer");
    throws(() => E.setAccountActive(db, adminM, v.id, true, NOW), "réactivation refusée : région reprise");
  });
  test("Comptes · actions de Yodan pour un client marquées « pour le compte du client » ; celles de l'Administrateur non", (db) => {
    const admin = acc(db, "ADMIN_YODAN"), adminM = acc(db, "ADMIN_MUTUELLE", "C2");
    const sec = acc(db, "SUP_SECONDAIRE", "C2");
    E.resendPassword(db, admin, sec.id, NOW);
    E.resendPassword(db, adminM, sec.id, NOW);
    eq(db.log.slice(-2).map((e) => e.onBehalf), [true, false], "mention");
  });

  /* ---------- Journal ---------- */
  test("Historique · aucune donnée de santé : champs fixes, pas de score, de couleur, de niveau, d'IMC, de recommandation ni de valeur de décision", (db) => {
    const k = enCours(db, "C2");
    const r = E.submitResponse(db, k.id, { ...profile("R1"), email: "journal@mail.exemple.test", answers: P.ROUGE }, NOW);
    interview(db, r, NOW + H);
    const sh = E.shareReport(db, psyOf(db, r), r.id, NOW + H);
    E.openShare(db, r.id, sh.share.id, NOW + 2 * H);
    E.exportReport(db, psyOf(db, r), r.id, "COMPLET", NOW + 2 * H);
    const forbidden = /score|risque|vigilance|satisfaisant|rouge|orange|vert|imc|antéc|poids|taille|\boui\b|\bnon\b|stress|épuis|bien-être|signal|recommand|urgen|prioritaire|confirm|nuanc|infirm|soutien|orientation|suivi/i;
    db.log.forEach((e) => {
      eq(Object.keys(e).sort(), ["action", "actorId", "at", "clientId", "id", "onBehalf", "target"], `${e.id} : champs`);
      const target = db.campaigns.some((x) => x.nom === e.target) ? "" : e.target; /* nom de campagne choisi par Yodan, pas une donnée de santé */
      assert(!forbidden.test(e.action + " " + target), `${e.id} : « ${e.action} ${e.target} »`);
    });
    assert(db.log.some((e) => e.target === r.pseudo && e.action.startsWith("Avis du psychologue validé")), "la validation de l'avis est tracée par pseudonyme");
    ["envoyé au salarié", "consulté par le salarié", "Export PDF du rapport"].forEach((x) => assert(db.log.some((e) => e.target === r.pseudo && e.action.includes(x)), `tracé : ${x}`));
  });
  test("Historique · l'Administrateur d'une mutuelle ne voit que sa mutuelle ; les autres rôles ne voient rien", (db) => {
    const adminM = acc(db, "ADMIN_MUTUELLE", "C2");
    const h = E.historyFor(db, adminM);
    assert(h.length > 0 && h.every((e) => e.clientId === "C2"), "périmètre");
    ["SUP_PRINCIPAL", "ASSISTANTE_SOCIALE"].forEach((role) => eq(E.historyFor(db, acc(db, role, "C2")), [], role));
    eq(E.historyFor(db, acc(db, "PSYCHOLOGUE")), [], "psychologue");
    eq(E.historyFor(db, acc(db, "ADMIN_YODAN")).length, db.log.length, "Admin Yodan voit tout");
  });

  /* ---------- Saisie ---------- */
  test("Import · liste de campagne : téléphone obligatoire, domaine, doublons ; en-tête ignoré ; colonne direction d'un ancien fichier ignorée (v1.8)", (db) => {
    const txt = ["nom;prénom;e-mail;téléphone;direction", "Kouassi;Awa;awa.k@alpha.exemple.test;07 00 11 22 33;Production", "Traoré;Yao;yao@autre.exemple.test;07 00 11 22 34;Production",
      "Bamba;Mariam;mariam@alpha.exemple.test;;Production", "Diallo;Serge;serge@alpha.exemple.test;07 00 11 22 35;Marketing", "Aka;Esther;awa.k@alpha.exemple.test;07 00 11 22 36;Finances"].join("\n");
    const p = E.parseInviteeList(db, "C1", txt);
    eq(p.rows.map((r) => r.nom), ["Kouassi", "Diallo"], "deux lignes valides (direction inconnue ignorée : elle n'est plus lue)");
    eq(p.errors.length, 3, "trois erreurs : domaine, téléphone, doublon");
    assert(p.rows.every((r) => !("unitId" in r)), "aucune direction portée par la liste");
    assert(p.errors[0].startsWith("Ligne 2") && /domaine|alpha/.test(p.errors[0]), "erreur de domaine numérotée (ligne du tableau, en-tête non comptée)");
    throws(() => E.createCampaign(db, acc(db, "ADMIN_YODAN"), { clientId: "C1", nom: "Test", test: "BSPA", start: "2026-12-01", end: "2026-11-01", liste: txt, psychologueIds: [acc(db, "PSYCHOLOGUE").id] }, NOW), "dates inversées et liste invalide refusées");
  });
  test("Fiche client · champs obligatoires, doublon de direction, e-mail du compte principal unique", (db) => {
    const ok = { nom: "Epsilon (fictif)", type: "E", effectif: 10, secteur: "J", tests: ["BSPA"], units: ["A", "B"], compteNom: "Test", compteEmail: "test@epsilon.exemple.test" };
    eq(E.clientErrors(db, ok), [], "fiche valide");
    assert(E.clientErrors(db, { ...ok, units: ["A", "a"] }).length, "doublon");
    assert(E.clientErrors(db, { ...ok, secteur: "Z" }).length, "secteur hors liste");
    assert(E.clientErrors(db, { ...ok, effectif: 0 }).length, "effectif nul");
    assert(E.clientErrors(db, { ...ok, compteEmail: "admin@yodan.exemple.test" }).length, "e-mail déjà pris");
    assert(E.clientErrors(db, { ...ok, logo: "x", logoSize: 3e6 }).length, "logo > 2 Mo");
    eq(E.SECTEURS.length, 21, "21 secteurs CIAP");
  });
  test("Thème · texte lisible sur la couleur choisie et liens lisibles sur blanc (contraste ≥ 4,5)", () => {
    ["#296DA8", "#ffff00", "#ffffff", "#000000", "#0F766E", "#6D28D9", "#f2a541", "#88ccff", "nimportequoi"].forEach((c) => {
      const t = E.theme(c);
      assert(E.contrast(t.primary, t.onPrimary) >= 4.5, `${c} : texte sur fond ${E.contrast(t.primary, t.onPrimary).toFixed(2)}`);
      assert(E.contrast(t.ink, "#ffffff") >= 4.5, `${c} : lien sur blanc`);
    });
  });

  /* ---------- v1.6 : rapport généré, envoi au salarié ---------- */
  test("Rapport · version complète = points I à IV ; version salarié = I à III, jamais le commentaire au décideur ; contenu identique sinon", (db) => {
    const k = enCours(db, "C1");
    const r = E.submitResponse(db, k.id, { ...profile("D2"), email: "rapport.versions@alpha.exemple.test", answers: P.ORANGE }, NOW);
    interview(db, r, NOW + H, { ...AVIS_OUI, commentaire: "Commentaire réservé au décideur" });
    const full = E.buildReport(db, r, "COMPLET"), emp = E.buildReport(db, r, "SALARIE");
    eq(full.commentaire, "Commentaire réservé au décideur", "complète : point 4");
    assert(!("commentaire" in emp) && !JSON.stringify(emp).includes("Commentaire réservé au décideur"), "salarié : pas de point 4");
    const { commentaire, version, ...rest } = full;
    eq({ ...emp, version: undefined }, { ...rest, version: undefined }, "même contenu pour I à III");
    eq([emp.avis.concordance, emp.avis.orientation, emp.avis.synthese], [AVIS_OUI.concordance, AVIS_OUI.orientation, AVIS_OUI.synthese], "III repris de l'avis");
    eq(emp.resultat.scoreGlobal, r.result.scoreGlobal, "I repris du résultat");
    eq(emp.interpretation, window.EM_TEXTES.interpretation[r.result.profil].paragraphes, "II = interprétation du profil");
    throws(() => E.buildReport(db, r, "AUTRE"), "version inconnue refusée");
  });
  test("Rapport · extraction et envoi seulement après « Envoyer le rapport », par le psychologue de la campagne (extraction aussi par l'Admin Yodan), tracés", (db) => {
    const k = enCours(db, "C2");
    const r = E.submitResponse(db, k.id, { ...profile("R1"), email: "rapport.droits@mail.exemple.test", answers: P.ORANGE }, NOW);
    const psy = psyOf(db, r), admin = acc(db, "ADMIN_YODAN"), val = db.accounts.find((a) => a.role === "VALIDATEUR" && a.units.includes("R1"));
    E.saveAvis(db, psy, r.id, { date: E.isoDate(NOW), ...AVIS_OUI }, NOW);
    throws(() => E.exportReport(db, psy, r.id, "COMPLET", NOW), "extraction d'un brouillon refusée");
    throws(() => E.shareReport(db, psy, r.id, NOW), "envoi d'un brouillon refusé");
    E.validateAvis(db, psy, r.id, NOW + H);
    const n = db.log.length;
    eq(E.exportReport(db, psy, r.id, "SALARIE", NOW + H).version, "SALARIE", "psychologue : extraction");
    eq(E.exportReport(db, admin, r.id, "COMPLET", NOW + H).version, "COMPLET", "Admin Yodan : extraction");
    eq(db.log.length, n + 2, "chaque extraction est tracée");
    throws(() => E.exportReport(db, val, r.id, "COMPLET", NOW + H), "médecin-conseil : pas de rapport");
    assert(E.shareReport(db, admin, r.id, NOW + H).share, "l'Admin Yodan (aussi psychologue) envoie au salarié");
    throws(() => E.shareReport(db, val, r.id, NOW + H), "le médecin-conseil n'envoie pas");
  });
  /* ---------- Historique d'envoi et téléchargement en lot (17/12/2026) ---------- */
  test("Historique d'envoi · envois au salarié et exports seulement (ni brouillon, ni validation, ni ouverture), plus récent d'abord, rien d'un autre dossier", (db) => {
    const k = enCours(db, "C2");
    const r = E.submitResponse(db, k.id, { ...profile("R1"), email: "histo.envoi@mail.exemple.test", answers: P.ORANGE }, NOW);
    const r2 = E.submitResponse(db, k.id, { ...profile("R1"), email: "histo.autre@mail.exemple.test", answers: P.ORANGE }, NOW);
    const psy = psyOf(db, r);
    E.saveAvis(db, psy, r.id, { date: E.isoDate(NOW), ...AVIS_OUI }, NOW);
    eq(E.interviewHistory(db, psy, r, NOW), [], "brouillon : historique vide (le brouillon n'est pas un envoi)");
    E.validateAvis(db, psy, r.id, NOW + H);
    eq(E.interviewHistory(db, psy, r, NOW + H), [], "validation de l'avis : pas dans l'historique d'envoi");
    E.exportReport(db, psy, r.id, "COMPLET", NOW + 2 * H);
    const sh = E.shareReport(db, psy, r.id, NOW + 3 * H);
    E.openShare(db, r.id, sh.share.id, NOW + 4 * H);
    interview(db, r2, NOW + H); E.exportReport(db, psy, r2.id, "COMPLET", NOW + 2 * H);
    const h = E.interviewHistory(db, psy, r, NOW + 5 * H);
    eq(h.map((e) => e.action.split(" (")[0]), ["Rapport d'entretien envoyé au salarié", "Export PDF du rapport d'entretien"], "2 événements (envoi, export), plus récent d'abord");
    assert(h.every((e) => e.target === r.pseudo), "uniquement ce dossier");
    eq(E.interviewHistory(db, psy, r, NOW + 2.5 * H).length, 1, "pas d'événement futur");
    assert(h.every((e) => e.actorId), "aucune ligne sans auteur (les ouvertures du salarié sont exclues)");
  });
  test("Historique d'envoi · visible seulement de qui voit le rapport (psychologue de la campagne, Admin Yodan)", (db) => {
    const k = enCours(db, "C2");
    const r = E.submitResponse(db, k.id, { ...profile("R1"), email: "histo.droits@mail.exemple.test", answers: P.ORANGE }, NOW);
    interview(db, r, NOW + H);
    E.exportReport(db, psyOf(db, r), r.id, "SALARIE", NOW + H);
    assert(E.interviewHistory(db, psyOf(db, r), r, NOW + 2 * H).length === 1, "psychologue de la campagne");
    assert(E.interviewHistory(db, acc(db, "ADMIN_YODAN"), r, NOW + 2 * H).length === 1, "Admin Yodan");
    const other = db.accounts.find((a) => a.role === "PSYCHOLOGUE" && a.active && !k.psychologueIds.includes(a.id));
    if (other) { eq(E.interviewHistory(db, other, r, NOW + 2 * H), [], "psychologue d'une autre campagne"); }
    ["VALIDATEUR", "SUP_SECONDAIRE", "SUP_PRINCIPAL", "ADMIN_MUTUELLE"].forEach((role) => { const x = acc(db, role, "C2"); if (x) { eq(E.interviewHistory(db, x, r, NOW + 2 * H), [], role); } });
  });
  /** Lot hybride : plan, puis chaque rapport demandé un par un (comme le navigateur). */
  const runBatch = (db, account, k, version, at, f = {}) => { const plan = E.batchPlan(db, account, k.id, version, at, f); return plan.ids.map((id) => E.batchReport(db, account, k.id, version, id, at)); };
  test("Lot · seulement les rapports envoyés d'une campagne (et du filtre région), les deux versions pour psychologue et Admin Yodan, une ligne « lancé » puis un log par rapport servi", (db) => {
    const k = enCours(db, "C2"), psy = E.byId(db.accounts, k.psychologueIds[0]), admin = acc(db, "ADMIN_YODAN");
    const at = NOW + 2 * H;
    const expected = E.psyRows(db, psy, at, { campaignId: k.id, state: "VALIDE" });
    assert(expected.length > 0, "jeu de données : au moins un rapport envoyé");
    const n = db.log.length;
    const reps = runBatch(db, psy, k, "SALARIE", at);
    eq(reps.map((x) => x.pseudo).sort(), expected.map((x) => E.byId(db.responses, x.responseId).pseudo).sort(), "mêmes dossiers que la tuile « Rapports envoyés »");
    assert(reps.every((x) => x.version === "SALARIE" && !("commentaire" in x)), "version salarié : jamais le point 4");
    eq(db.log.length, n + 1 + reps.length, "une ligne « lancé » + un log par rapport");
    assert(db.log[n].target === k.nom && db.log[n].action.includes("lancé") && !/P-/.test(db.log[n].action), "ligne « lancé » : campagne et nombre, sans pseudonyme");
    assert(db.log.slice(n + 1).every((e) => e.action.endsWith(", en lot)")), "mention « en lot »");
    reps.forEach((x) => { const r = db.responses.find((y) => y.pseudo === x.pseudo); assert(E.interviewHistory(db, psy, r, at).some((e) => e.action.includes("en lot")), `${x.pseudo} : visible dans son historique d'envoi`); });
    const unit = expected[0].unitId;
    eq(runBatch(db, admin, k, "COMPLET", at, { unitId: unit }).length, expected.filter((x) => x.unitId === unit).length, "filtre région/direction (Admin Yodan)");
    assert(runBatch(db, psy, k, "COMPLET", at).every((x) => "commentaire" in x), "version complète aussi pour le psychologue");
    eq(runBatch(db, admin, k, "SALARIE", at).length, expected.length, "version salarié aussi pour l'Admin Yodan");
  });
  test("Lot · chaque rapport est revérifié : dossier d'une autre campagne, brouillon ou campagne non attribuée refusés", (db) => {
    const k = enCours(db, "C2"), psy = E.byId(db.accounts, k.psychologueIds[0]);
    const other = db.responses.find((r) => r.campaignId !== k.id && E.avisValidatedAt(r, NOW) != null);
    if (other) { throws(() => E.batchReport(db, psy, k.id, "COMPLET", other.id, NOW), "dossier d'une autre campagne"); }
    const draft = E.submitResponse(db, k.id, { ...profile("R1"), email: "lot.brouillon@mail.exemple.test", answers: P.ORANGE }, NOW);
    E.saveAvis(db, psy, draft.id, { date: E.isoDate(NOW), ...AVIS_OUI }, NOW);
    throws(() => E.batchReport(db, psy, k.id, "COMPLET", draft.id, NOW), "brouillon (rapport non envoyé)");
    const foreign = db.campaigns.find((x) => !x.psychologueIds.includes(psy.id));
    const inForeign = foreign && db.responses.find((r) => r.campaignId === foreign.id);
    if (inForeign) { throws(() => E.batchReport(db, psy, foreign.id, "COMPLET", inForeign.id, NOW), "campagne non attribuée"); }
  });
  test("Lot · annulation à mi-chemin : seuls les rapports déjà servis sont tracés", (db) => {
    const k = enCours(db, "C2"), psy = E.byId(db.accounts, k.psychologueIds[0]), at = NOW + 2 * H;
    const plan = E.batchPlan(db, psy, k.id, "COMPLET", at);
    const n = db.log.length, half = Math.ceil(plan.ids.length / 2);
    plan.ids.slice(0, half).forEach((id) => E.batchReport(db, psy, k.id, "COMPLET", id, at));
    eq(db.log.length, n + half, "un log par rapport servi, rien pour les autres");
  });
  /** Ajoute des rapports envoyés fictifs (copies d'un dossier validé) pour dépasser 300 ; validés dans l'ordre. */
  const fillSent = (db, psy, k, count) => {
    const sent = E.psyRows(db, psy, NOW, { campaignId: k.id, state: "VALIDE" });
    const r0 = E.byId(db.responses, sent[0].responseId), base = NOW - 10 * D;
    for (let i = 0; i < count - sent.length; i++) {
      db.responses.push({ ...r0, id: `RX${i}`, pseudo: `P-LOT${i}`, inviteeId: null, interview: { ...r0.interview, avis: { ...r0.interview.avis, validatedAt: base + i * 60000 } } });
    }
  };
  test("Lot · au-delà de 300 : découpage en lots de 300 au plus, sans recouvrement ni oubli, une ligne « lancé » par lot", (db) => {
    const k = enCours(db, "C2"), psy = E.byId(db.accounts, k.psychologueIds[0]);
    eq(E.BATCH_MAX, 300, "300 par lot (décision du 17/12/2026)");
    eq([E.batchParts(1), E.batchParts(300), E.batchParts(301), E.batchParts(650)], [1, 1, 2, 3], "nombre de lots");
    fillSent(db, psy, k, 650);
    const expected = E.psyRows(db, psy, NOW, { campaignId: k.id, state: "VALIDE" }).map((x) => x.responseId).sort();
    eq(expected.length, 650, "650 rapports envoyés");
    const n = db.log.length;
    const plans = [1, 2, 3].map((part) => E.batchPlan(db, psy, k.id, "COMPLET", NOW, { part }));
    eq(plans.map((p) => p.ids.length), [300, 300, 50], "tailles des lots");
    eq(plans.map((p) => [p.from, p.to, p.parts, p.total]), [[1, 300, 3, 650], [301, 600, 3, 650], [601, 650, 3, 650]], "bornes affichées");
    eq(plans.flatMap((p) => p.ids).sort(), expected, "chaque rapport une fois, aucun oubli");
    eq(db.log.slice(n).map((e) => e.action.match(/lot \d\/\d/)[0]), ["lot 1/3", "lot 2/3", "lot 3/3"], "une ligne « lancé » par lot");
    throws(() => E.batchPlan(db, psy, k.id, "COMPLET", NOW, { part: 4 }), "lot 4/3 refusé");
    throws(() => E.batchPlan(db, psy, k.id, "COMPLET", NOW, { part: 0 }), "lot 0 refusé");
    eq(E.batchPlan(db, psy, k.id, "COMPLET", NOW).part, 1, "sans précision : lot 1");
  });
  test("Lot · ordre stable : un rapport envoyé entre deux lots rejoint le dernier ; les lots déjà téléchargés ne changent pas", (db) => {
    const k = enCours(db, "C2"), psy = E.byId(db.accounts, k.psychologueIds[0]);
    fillSent(db, psy, k, 600);
    const lot1 = E.batchPlan(db, psy, k.id, "COMPLET", NOW, { part: 1 }).ids;
    const r = E.submitResponse(db, k.id, { ...profile("R1"), email: "lot.ordre@mail.exemple.test", answers: P.ORANGE }, NOW - 20 * D);
    interview(db, r, NOW);
    eq(E.batchPlan(db, psy, k.id, "COMPLET", NOW, { part: 1 }).ids, lot1, "lot 1 inchangé");
    const last = E.batchPlan(db, psy, k.id, "COMPLET", NOW, { part: 3 });
    eq([last.parts, last.ids], [3, [r.id]], "le nouveau rapport forme la fin (lot 3/3)");
  });
  test("Lot · durée estimée et temps restant : 0,7 s par rapport, puis rythme observé ; affichage en s puis en min", () => {
    eq(E.BATCH_SECONDS_PER_REPORT, 0.7, "rythme mesuré dans l'application");
    eq([E.batchEstimate(1), E.batchEstimate(35), E.batchEstimate(200)], [1, 25, 140], "estimations");
    eq([E.fmtDuration(1), E.fmtDuration(25), E.fmtDuration(54), E.fmtDuration(58), E.fmtDuration(140)], ["moins de 5 s", "environ 25 s", "environ 55 s", "environ 1 min", "environ 3 min"], "affichage (minutes dès 55 s)");
    eq(E.batchRemaining(0, 35, 0), 25, "au départ : estimation");
    eq(E.batchRemaining(10, 35, 10000), 25, "puis rythme réel (1 s par rapport)");
    eq(E.batchRemaining(35, 35, 30000), 0, "terminé");
  });
  test("Lot · ZIP valide : un fichier par participant, nommé par pseudonyme et version, jamais par nom", (db) => {
    const k = enCours(db, "C2"), psy = E.byId(db.accounts, k.psychologueIds[0]);
    const reps = runBatch(db, psy, k, "SALARIE", NOW + 2 * H);
    const names = reps.map(E.reportFileName);
    eq(new Set(names).size, reps.length, "noms uniques");
    assert(names.every((n) => /^rapport-P-[A-Z0-9]+-salarie\.html$/.test(n)), `format des noms : ${names[0]}`);
    const persons = reps.map((x) => db.responses.find((y) => y.pseudo === x.pseudo));
    assert(names.every((n, i) => !n.toLowerCase().includes(persons[i].nom.toLowerCase())), "aucun nom de personne dans les fichiers");
    const zip = E.zipFiles(reps.map((x) => ({ name: E.reportFileName(x), text: "<p>fictif</p>" })));
    const v = new DataView(zip.buffer), end = zip.length - 22;
    eq(v.getUint32(0, true), 0x04034b50, "signature d'en-tête ZIP");
    eq(v.getUint32(end, true), 0x06054b50, "fin de répertoire central");
    eq(v.getUint16(end + 10, true), reps.length, "un fichier par rapport");
  });
  test("Lot · refusé hors périmètre (autre campagne, rôle décideur), sans rapport envoyé ou version inconnue", (db) => {
    const k = enCours(db, "C2"), psy = E.byId(db.accounts, k.psychologueIds[0]);
    const foreign = db.campaigns.find((x) => !x.psychologueIds.includes(psy.id));
    if (foreign) { throws(() => E.batchPlan(db, psy, foreign.id, "COMPLET", NOW), "campagne non attribuée"); }
    ["VALIDATEUR", "SUP_PRINCIPAL", "ADMIN_MUTUELLE"].forEach((role) => { const x = acc(db, role, "C2"); if (x) { throws(() => E.batchPlan(db, x, k.id, "COMPLET", NOW), role); } });
    throws(() => E.batchPlan(db, psy, k.id, "AUTRE", NOW), "version inconnue");
    const n = db.log.length;
    throws(() => E.batchPlan(db, psy, k.id, "COMPLET", NOW, { unitId: "INEXISTANTE" }), "zéro rapport : refus explicite");
    eq(db.log.length, n, "un refus ne laisse aucune trace d'export");
  });
  test("Partage · lien 24 h à l'adresse du bilan, e-mail neutre ; nouvel envoi = ancien lien remplacé ; expiré refusé ; chaque ouverture tracée", (db) => {
    const k = enCours(db, "C1");
    const r = E.submitResponse(db, k.id, { ...profile("D1"), email: "partage@alpha.exemple.test", answers: P.ROUGE }, NOW);
    const psy = psyOf(db, r);
    interview(db, r, NOW + H);
    const s1 = E.shareReport(db, psy, r.id, NOW + 2 * H);
    eq([s1.share.to, s1.share.expiresAt - s1.share.at], [r.email, 24 * H], "adresse du bilan, 24 h");
    const mail = JSON.stringify(s1.mail);
    assert(!/score|risque|rouge|orange|vert|stress|épuis|synth|orientation|concordance/i.test(mail) && !mail.includes(r.nom) && !mail.includes(r.pseudo), "e-mail sans donnée de santé ni identité");
    const rep = E.openShare(db, r.id, s1.share.id, NOW + 3 * H);
    eq(rep.version, "SALARIE", "le salarié reçoit la version salarié");
    assert(!("commentaire" in rep), "jamais le point 4");
    E.openShare(db, r.id, s1.share.id, NOW + 4 * H);
    eq(s1.share.opens.length, 2, "ouvertures enregistrées");
    eq(db.log.filter((e) => e.target === r.pseudo && e.action.includes("consulté par le salarié")).length, 2, "ouvertures tracées");
    const s2 = E.shareReport(db, psy, r.id, NOW + 5 * H);
    eq(E.shareState(s1.share, NOW + 5 * H), "REMPLACE", "ancien lien remplacé");
    throws(() => E.openShare(db, r.id, s1.share.id, NOW + 6 * H), "ancien lien refusé");
    E.openShare(db, r.id, s2.share.id, NOW + 5 * H + 23 * H);
    throws(() => E.openShare(db, r.id, s2.share.id, NOW + 5 * H + 24 * H), "lien expiré après 24 h");
    eq(E.shareState(s2.share, NOW + 5 * H + 24 * H), "EXPIRE", "état expiré");
    throws(() => E.openShare(db, r.id, "S999", NOW + 6 * H), "lien inconnu");
  });
  test("Visibilité · décideurs : avis orienté décision seulement, jamais concordance, synthèse, orientation ni envois au salarié", (db) => {
    const r = db.responses.find((x) => x.clientId === "C2" && x.result.profil === "ORANGE" && E.interviewState(x, NOW) === "VALIDE");
    ["VALIDATEUR", "SUP_SECONDAIRE"].forEach((role) => {
      const a = db.accounts.find((x) => x.role === role && x.units.includes(r.unitId)), V = E.interviewView(db, a, r, NOW);
      assert(V.avis, `${role} : avis présent`);
      ["concordance", "synthese", "orientation"].forEach((f) => assert(!(f in V.avis), `${role} : ${f} exposé`));
      eq(V.shares, [], `${role} : pas d'envois`);
      assert(!JSON.stringify(V).includes(r.interview.avis.synthese), `${role} : synthèse exposée`);
    });
  });

  /* ---------- v1.6 : filtre direction, campagnes ciblées, option du superviseur principal ---------- */
  test("Psychologue · filtre direction : lignes de cette direction seulement ; somme des directions = total ; compteurs cohérents", (db) => {
    const p = db.accounts.find((a) => a.role === "PSYCHOLOGUE" && a.active && E.psyRows(db, a, NOW).length);
    db.campaigns.filter((k) => k.psychologueIds.includes(p.id)).forEach((k) => {
      const all = E.psyRows(db, p, NOW, { campaignId: k.id });
      const units = E.campaignUnitIds(db, k);
      eq(units.reduce((s, u) => s + E.psyRows(db, p, NOW, { campaignId: k.id, unitId: u }).length, 0), all.length, `${k.nom} : somme des directions`);
      units.forEach((u) => {
        const rows = E.psyRows(db, p, NOW, { campaignId: k.id, unitId: u });
        assert(rows.every((x) => x.unitId === u), `${k.nom} : ligne hors direction`);
        eq(Object.keys(E.INTERVIEW).reduce((s, st) => s + E.psyRows(db, p, NOW, { campaignId: k.id, unitId: u, state: st }).length, 0), rows.length, `${k.nom} / ${u} : compteurs`);
      });
    });
  });
  test("Ciblage · campagne ciblée : directions connues, liste sans direction (v1.8), questionnaire limité à la cible ; aucune case = toutes", (db) => {
    const admin = acc(db, "ADMIN_YODAN"), psy = db.accounts.find((a) => a.role === "PSYCHOLOGUE" && a.active);
    const head = "nom;prénom;e-mail;téléphone\n";
    const base = { clientId: "C1", nom: "Ciblée", test: "BSPA", start: "2026-12-01", end: "2026-12-20", psychologueIds: [psy.id] };
    const ok = head + "Kouassi;Awa;awa.cible@alpha.exemple.test;07 00 11 22 33\nBamba;Yao;yao.cible@alpha.exemple.test;07 00 11 22 34";
    const k = E.createCampaign(db, admin, { ...base, liste: ok, unitIds: ["D2", "D3", "D2"] }, NOW);
    eq(k.unitIds, ["D2", "D3"], "cible enregistrée sans doublon");
    eq(E.campaignUnitIds(db, k), ["D2", "D3"], "directions de la campagne");
    eq(db.invitees.filter((i) => i.campaignId === k.id).length, 2, "liste enregistrée sans direction");
    throws(() => E.createCampaign(db, admin, { ...base, liste: ok, unitIds: ["R1"] }, NOW), "direction d'un autre client refusée");
    assert(E.profileErrors(db, k, profile("D5")).length, "questionnaire : direction hors cible refusée");
    eq(E.profileErrors(db, k, profile("D3")), [], "questionnaire : direction ciblée acceptée");
    const g = E.createCampaign(db, admin, { ...base, nom: "Générale", liste: ok.replace(/cible/g, "gen") }, NOW);
    eq([g.unitIds, E.campaignUnitIds(db, g).length], [[], E.byId(db.clients, "C1").units.length], "aucune case = toutes les directions");
    assert(db.campaigns.every((x) => Array.isArray(x.unitIds)), "chaque campagne a une cible (éventuellement vide)");
    db.invitees.forEach((i) => assert(!("unitId" in i), `${i.pseudo} : la liste ne porte plus de direction (v1.8)`));
    db.responses.forEach((r) => assert(E.campaignUnitIds(db, E.campaignOf(db, r)).includes(r.unitId), `${r.pseudo} : réponse hors cible`));
  });
  test("Option · superviseur principal : campagnes seulement si l'option est activée, pour son client, jamais de psychologue ; sans option, refus et pas d'écran", (db) => {
    const spA = acc(db, "SUP_PRINCIPAL", "C1"), spB = acc(db, "SUP_PRINCIPAL", "C2"), psy = db.accounts.find((a) => a.role === "PSYCHOLOGUE" && a.active);
    const liste = "Kouassi;Awa;awa.sp@alpha.exemple.test;07 00 11 22 33;Production";
    const base = { clientId: "C1", nom: "Campagne superviseur", test: "BSPA", start: "2026-12-01", end: "2026-12-20", liste, unitIds: ["D2"] };
    assert(E.canAccess(spA, "campaigns", db) && E.canAccess(spA, "campaignForm", db), "Alpha (option activée) : écrans ouverts");
    assert(!E.canAccess(spB, "campaigns", db) && !E.canAccess(spB, "campaignForm", db), "Beta (option désactivée) : écrans fermés");
    assert(!E.canAccess(spA, "campaigns"), "sans données : refus par défaut");
    const k = E.createCampaign(db, spA, base, NOW);
    eq([k.psychologueIds, k.createdBy, k.unitIds], [[], spA.id, ["D2"]], "campagne créée, psychologues à attribuer par Yodan");
    throws(() => E.createCampaign(db, spA, { ...base, psychologueIds: [psy.id] }, NOW), "le superviseur principal n'attribue pas");
    throws(() => E.createCampaign(db, spA, { ...base, clientId: "C3", liste: "Kouassi;Awa;awa@gamma.exemple.test;07 00 11 22 33;Siège", unitIds: [] }, NOW), "autre client refusé");
    throws(() => E.createCampaign(db, spB, { ...base, clientId: "C2", liste: "Kouassi;Awa;awa@mail.exemple.test;07 00 11 22 33;Centre", unitIds: [] }, NOW), "option désactivée : refus");
    E.byId(db.clients, "C1").options.supCreeCampagnes = false;
    throws(() => E.createCampaign(db, spA, { ...base, nom: "Après désactivation" }, NOW), "option retirée : refus");
    eq(E.participantRows(db, spA, k.id, NOW), [], "toujours aucune liste nominative");
    eq(db.campaigns.filter((x) => { const a = E.byId(db.accounts, x.createdBy); return a && a.role === "SUP_PRINCIPAL" && !E.supCreatesCampaigns(E.byId(E.generate().clients, a.clientId)); }), [], "jeu fictif : campagne de superviseur seulement chez un client avec l'option");
  });

  /* ---------- v1.6 : ce que disent les réponses, effectifs ---------- */
  test("Signaux · par question : n = bilans ayant choisi une réponse défavorable (la dernière sur 3 choix, les 2 dernières dès 4 choix) ; taux = n / bilans ; 22 questions, 5 parties ; export = écran", (db) => {
    const admin = acc(db, "ADMIN_YODAN");
    eq(E.QUESTIONS.length, E.N_ITEMS, "22 questions");
    E.QUESTIONS.forEach((Q) => { const nb = window.EM.SCALES[E.SECTIONS.find((x) => x.key === Q.part).scale || "E1"].length; eq(Q.defav.length, nb <= 3 ? 1 : 2, `question ${Q.q + 1} : ${nb} choix`); });
    E.QUESTIONS.filter((Q) => Q.part === "E").forEach((Q) => eq(Q.defav, [2], `question ${Q.q + 1} (3 choix) : seule la dernière réponse compte`));
    eq(E.signalNiveaux(3), 1, "3 choix ⇒ 1"); eq(E.signalNiveaux(4), 2, "4 choix ⇒ 2"); eq(E.signalNiveaux(7), 2, "7 choix ⇒ 2");
    eq([...new Set(E.QUESTIONS.map((Q) => Q.part))], ["A", "B", "C", "D", "E"], "parties");
    const k = enCours(db, "C1"), d = E.dashboard(db, admin, { clientId: "C1", campaignId: k.id }, NOW);
    const list = db.responses.filter((r) => r.campaignId === k.id && r.completedAt <= NOW);
    eq(d.kpis.bilans, list.length, "mêmes bilans");
    d.items.forEach((it) => {
      const Q = E.QUESTIONS[it.q];
      eq(it.n, list.filter((r) => Q.defav.includes(r.answers[it.q])).length, `question ${it.q + 1} : n`);
      eq(it.taux, Math.round((it.n / d.kpis.bilans) * 100), `question ${it.q + 1} : taux`);
      assert(it.n <= d.kpis.bilans, "n ≤ bilans");
    });
    eq(d.items.filter((x) => x.part === "B").length, 4, "filtre partie B (PSS-4) : 4 questions");
    assert(!("signauxForts" in d.kpis), "l'ancienne tuile a disparu");
    const best = [5, 5, 5, 5, 5, 0, 4, 4, 0, 0, 0, 0, 0, 0, 5, 5, 5, 5, 5, 0, 0, 0], worst = [0, 0, 0, 0, 0, 4, 0, 0, 4, 6, 6, 6, 6, 6, 1, 1, 1, 1, 1, 2, 2, 2];
    E.QUESTIONS.forEach((Q) => { assert(!Q.defav.includes(best[Q.q]), `question ${Q.q + 1} : la meilleure réponse n'est pas un signal`); assert(Q.defav.includes(worst[Q.q]), `question ${Q.q + 1} : la pire réponse est un signal`); });
  });
  test("Signaux · masqués avec le reste sous 5 bilans ; jamais de donnée individuelle", (db) => {
    const sp = acc(db, "SUP_PRINCIPAL", "C1");
    const k = enCours(db, "C1");
    const d = E.dashboard(db, sp, { campaignId: k.id, popKey: "antecedents", popValue: "Handicap psychique" }, NOW);
    if (d.masked) { eq(d.items, undefined, "sélection masquée : pas de signaux"); }
    const full = E.dashboard(db, sp, { campaignId: k.id }, NOW);
    assert(!full.masked && full.items.every((x) => Object.keys(x).sort().join() === "defavLabels,n,part,q,taux,text"), "seulement des totaux par question");
  });
  test("Effectifs · direction filtrée = son effectif ; campagne ciblée = somme des directions ciblées ; sinon global ; écart signalé sans bloquer", (db) => {
    const admin = acc(db, "ADMIN_YODAN"), c1 = E.byId(db.clients, "C1");
    const kT = db.campaigns.find((x) => x.nom === "Production & Logistique"), ts = E.day(kT.start);
    eq(E.dashboard(db, admin, { clientId: "C1", campaignId: kT.id }, NOW).participation.effectif, E.sumUnitsAt(c1, ["D2", "D3"], ts), "campagne ciblée");
    eq(E.sumUnitsAt(c1, ["D2", "D3"], ts), 290, "180 + 110");
    const kG = enCours(db, "C2"), c2 = E.byId(db.clients, "C2");
    eq(E.dashboard(db, admin, { clientId: "C2", campaignId: kG.id }, NOW).participation.effectif, E.effectifAt(c2, E.day(kG.start)), "campagne générale : effectif global");
    eq(E.dashboard(db, admin, { clientId: "C2", campaignId: kG.id, unitId: "R1" }, NOW).participation.effectif, E.unitEffectifAt(E.unitOf(db, "C2", "R1"), E.day(kG.start)), "direction filtrée");
    eq(E.effectifGap(c1, NOW).ok, true, "Alpha : somme = global");
    const g = E.effectifGap(E.byId(db.clients, "C3"), NOW);
    eq([g.global, g.somme, g.ok], [60, 55, false], "Gamma : écart signalé");
    const draft = { nom: "Gamma", type: "E", effectif: 60, secteur: "N", tests: ["BSPA"], units: ["Siège", "Agences"], id: "C3", unitEffectifs: { G1: "20", G2: "35" } };
    eq(E.clientErrors(db, draft), [], "écart non bloquant");
    assert(E.clientErrors(db, { ...draft, unitEffectifs: { G1: "-3", G2: "" } }).length, "effectif négatif refusé");
    assert(E.clientErrors(db, { ...draft, unitEffectifs: { G1: "2,5" } }).length, "effectif non entier refusé");
    eq(E.clientErrors(db, { ...draft, unitEffectifs: { G1: "", G2: "0" } }), [], "case vide ou zéro acceptés");
  });

  /* ---------- 07/12/2026 : onglet « Entretiens » de l'Admin Yodan ---------- */
  const answered = (db, kId, state) => db.responses.find((r) => r.campaignId === kId && r.completedAt <= NOW && (!state || E.interviewState(r, NOW) === state));
  test("Entretiens Admin · campagnes : toutes pour l'Admin Yodan (filtre client), les siennes pour le psychologue, aucune pour les autres", (db) => {
    const admin = acc(db, "ADMIN_YODAN"), psy = acc(db, "PSYCHOLOGUE");
    eq(E.interviewCampaigns(db, admin).length, db.campaigns.length, "Tous = toutes les campagnes");
    assert(E.interviewCampaigns(db, admin, "C1").every((k) => k.clientId === "C1") && E.interviewCampaigns(db, admin, "C1").length > 0, "filtre client");
    eq(E.interviewCampaigns(db, psy).map((k) => k.id).sort(), db.campaigns.filter((k) => k.psychologueIds.includes(psy.id)).map((k) => k.id).sort(), "psychologue : campagnes attribuées");
    ["ASSISTANTE_SOCIALE", "VALIDATEUR", "SUP_PRINCIPAL", "SUP_SECONDAIRE", "ADMIN_MUTUELLE"].forEach((role) => db.accounts.filter((a) => a.role === role).forEach((a) => {
      eq(E.interviewCampaigns(db, a), [], `${role} : aucune campagne`);
      eq(E.psyRows(db, a, NOW), [], `${role} : aucune ligne`);
    }));
  });
  test("Entretiens Admin · lignes = répondants seulement ; compteurs = lignes, pour chaque campagne", (db) => {
    const admin = acc(db, "ADMIN_YODAN");
    db.campaigns.forEach((k) => {
      const rows = E.psyRows(db, admin, NOW, { campaignId: k.id });
      eq(rows.length, db.responses.filter((r) => r.campaignId === k.id && r.completedAt <= NOW).length, `${k.nom} : répondants`);
      assert(rows.every((x) => x.responseId), `${k.nom} : ligne « Sans réponse »`);
      eq(Object.keys(E.INTERVIEW).reduce((n, st) => n + E.psyRows(db, admin, NOW, { campaignId: k.id, state: st }).length, 0), rows.length, `${k.nom} : somme des statuts`);
    });
    eq(E.psyRows(db, admin, NOW, { clientId: "C3" }).every((x) => x.clientId === "C3"), true, "filtre client sur les lignes");
  });
  test("Entretiens Admin · parcours : l'Admin Yodan rédige puis valide ; auteur et validateur = admin ; compteurs et journal suivent", (db) => {
    const admin = acc(db, "ADMIN_YODAN"), r = answered(db, "K3", "A_FAIRE");
    assert(r, "jeu de données : un entretien à faire");
    const before = { todo: E.psyRows(db, admin, NOW, { campaignId: "K3", state: "A_FAIRE" }).length, ok: E.psyRows(db, admin, NOW, { campaignId: "K3", state: "VALIDE" }).length };
    E.saveAvis(db, admin, r.id, { date: E.isoDate(NOW), ...AVIS_OUI }, NOW);
    eq([E.interviewState(r, NOW), r.interview.avis.by], ["BROUILLON", admin.id], "brouillon de l'admin");
    E.validateAvis(db, admin, r.id, NOW + H);
    eq([E.interviewState(r, NOW + H), r.interview.avis.validatedBy], ["VALIDE", admin.id], "validé par l'admin");
    eq([E.psyRows(db, admin, NOW + H, { campaignId: "K3", state: "A_FAIRE" }).length, E.psyRows(db, admin, NOW + H, { campaignId: "K3", state: "VALIDE" }).length], [before.todo - 1, before.ok + 1], "compteurs");
    eq(db.log.slice(-2).map((e) => [e.action, e.target, e.actorId]), [["Avis d'entretien enregistré (brouillon)", r.pseudo, admin.id], ["Avis du psychologue validé (rapport d'entretien généré)", r.pseudo, admin.id]], "journal sans contenu");
    eq(E.buildReport(db, r).psychologue, admin.nom, "le rapport porte le nom de l'auteur réel");
  });
  test("Entretiens Admin · l'admin voit le brouillon du psychologue et en devient l'auteur s'il l'enregistre ; avis validé verrouillé pour lui aussi", (db) => {
    const admin = acc(db, "ADMIN_YODAN"), r = answered(db, "K3", "A_FAIRE"), psy = psyOf(db, r);
    E.saveAvis(db, psy, r.id, { date: E.isoDate(NOW), ...AVIS_OUI }, NOW);
    assert(E.interviewView(db, admin, r, NOW).avis, "brouillon visible par l'admin");
    eq(E.interviewView(db, acc(db, "VALIDATEUR", "C2"), r, NOW).avis, null, "brouillon invisible des décideurs");
    E.saveAvis(db, admin, r.id, { ...r.interview.avis }, NOW + H);
    eq(r.interview.avis.by, admin.id, "nouvel auteur");
    E.validateAvis(db, admin, r.id, NOW + 2 * H);
    throws(() => E.saveAvis(db, admin, r.id, { date: E.isoDate(NOW), ...AVIS_OUI }, NOW + 3 * H), "correction après validation");
    throws(() => E.validateAvis(db, admin, r.id, NOW + 3 * H), "double validation");
  });
  test("Entretiens Admin · l'Admin Yodan envoie aussi le rapport au salarié (mêmes actions que le psychologue) ; les autres rôles ne rédigent jamais", (db) => {
    const admin = acc(db, "ADMIN_YODAN"), r = answered(db, "K3", "A_FAIRE");
    E.saveAvis(db, admin, r.id, { date: E.isoDate(NOW), ...AVIS_OUI }, NOW);
    E.validateAvis(db, admin, r.id, NOW + H);
    throws(() => E.shareReport(db, admin, r.id, NOW + H / 2), "envoi avant validation refusé, aussi pour l'admin");
    const s1 = E.shareReport(db, admin, r.id, NOW + 2 * H).share;
    eq([s1.by, s1.to], [admin.id, r.email], "envoyé par l'admin, à l'adresse du bilan");
    E.shareReport(db, psyOf(db, r), r.id, NOW + 3 * H);
    eq(E.shareState(s1, NOW + 3 * H), "REMPLACE", "un nouvel envoi du psychologue annule le lien de l'admin");
    throws(() => E.shareReport(db, acc(db, "VALIDATEUR", "C2"), r.id, NOW + 4 * H), "le médecin-conseil n'envoie pas");
    const other = answered(db, "K5");
    db.accounts.filter((a) => !["ADMIN_YODAN", "PSYCHOLOGUE"].includes(a.role)).forEach((a) => {
      assert(!E.canWriteInterview(db, a, other), `${a.role} rédige`);
      throws(() => E.saveAvis(db, a, other.id, { date: E.isoDate(NOW), ...AVIS_OUI }, NOW), `${a.role} : brouillon refusé`);
    });
    const outsider = db.accounts.find((a) => a.role === "PSYCHOLOGUE" && a.active && !E.campaignOf(db, other).psychologueIds.includes(a.id));
    if (outsider) { throws(() => E.saveAvis(db, outsider, other.id, { date: E.isoDate(NOW), ...AVIS_OUI }, NOW), "psychologue d'une autre campagne"); }
    const inactive = { ...acc(db, "ADMIN_YODAN"), active: false };
    assert(!E.canWriteInterview(db, inactive, other), "admin désactivé");
  });

  /* ---------- 07/12/2026 : rouvrir / prolonger une campagne ---------- */
  const TODAY = E.isoDate(NOW);
  test("Réouverture · l'Admin Yodan rouvre une campagne terminée : En cours, lien de participation rouvert, journal", (db) => {
    const k = E.byId(db.campaigns, "K4");
    assert(!E.checkParticipantAccess(db, k, "x@nimportequoi.test", NOW).ok, "fermée avant");
    const res = E.changeCampaignEnd(db, acc(db, "ADMIN_YODAN"), "K4", "2026-12-31", NOW);
    eq([res.action, E.campaignStatus(k, NOW)], ["Réouverture de campagne", "EN_COURS"], "rouverte");
    assert(E.checkParticipantAccess(db, k, "x@nimportequoi.test", NOW).ok, "lien rouvert");
    const e = db.log[db.log.length - 1];
    eq([e.action, e.target, e.clientId, e.onBehalf], ["Réouverture de campagne", "Bilan 2025 (fin : 31/10/2025 → 31/12/2026)", "C2", true], "journal");
  });
  test("Réouverture · bornes : aujourd'hui accepté (réouverture) ; prolongation = après la fin actuelle", (db) => {
    E.changeCampaignEnd(db, acc(db, "ADMIN_YODAN"), "K2", TODAY, NOW);
    eq(E.campaignStatus(E.byId(db.campaigns, "K2"), NOW), "EN_COURS", "rouverte pour la journée");
    eq(E.minCampaignEnd(E.byId(db.campaigns, "K5"), NOW), "2026-12-19", "prolongation : lendemain de la fin");
    eq(E.minCampaignEnd(E.byId(db.campaigns, "K1"), NOW), TODAY, "réouverture : aujourd'hui");
    E.changeCampaignEnd(db, acc(db, "ADMIN_YODAN"), "K5", "2026-12-19", NOW);
    eq(E.byId(db.campaigns, "K5").end, "2026-12-19", "prolongée d'un jour");
  });
  test("Réouverture · assistante sociale, médecin-conseil et superviseur principal avec option : autorisés sur leur organisation", (db) => {
    eq(E.changeCampaignEnd(db, acc(db, "ASSISTANTE_SOCIALE", "C2"), "K5", "2027-01-10", NOW).action, "Prolongation de campagne", "assistante sociale");
    E.changeCampaignEnd(db, acc(db, "VALIDATEUR", "C2"), "K4", "2026-12-15", NOW);
    E.changeCampaignEnd(db, acc(db, "SUP_PRINCIPAL", "C1"), "K2", "2026-12-15", NOW);
    eq(["K4", "K2"].map((id) => E.byId(db.campaigns, id).end), ["2026-12-15", "2026-12-15"], "fins modifiées");
    assert(!db.log.slice(-2).some((e) => e.onBehalf), "comptes client : pas « pour le compte du client »");
  });
  test("Réouverture · refus : date passée, non valide, vide, ou ≤ fin actuelle d'une campagne en cours", (db) => {
    const admin = acc(db, "ADMIN_YODAN");
    throws(() => E.changeCampaignEnd(db, admin, "K4", E.isoDate(NOW - D), NOW), "date passée");
    throws(() => E.changeCampaignEnd(db, admin, "K4", "31/12/2026", NOW), "format");
    throws(() => E.changeCampaignEnd(db, admin, "K4", "", NOW), "vide");
    throws(() => E.changeCampaignEnd(db, admin, "K5", "2026-12-18", NOW), "égale à la fin");
    throws(() => E.changeCampaignEnd(db, admin, "K5", "2026-12-01", NOW), "raccourcissement");
  });
  test("Réouverture · refus : campagne à venir, client désactivé, autre organisation, rôle sans onglet Campagnes", (db) => {
    throws(() => E.changeCampaignEnd(db, acc(db, "ADMIN_YODAN"), "K7", "2027-03-01", NOW), "à venir");
    throws(() => E.changeCampaignEnd(db, acc(db, "ADMIN_YODAN"), "K9", "2026-12-31", NOW), "client désactivé");
    throws(() => E.changeCampaignEnd(db, acc(db, "ASSISTANTE_SOCIALE", "C2"), "K1", "2026-12-31", NOW), "autre organisation");
    throws(() => E.changeCampaignEnd(db, acc(db, "SUP_PRINCIPAL", "C1"), "K4", "2026-12-31", NOW), "superviseur, autre organisation");
    ["SUP_PRINCIPAL", "ADMIN_MUTUELLE", "SUP_SECONDAIRE"].forEach((role) => throws(() => E.changeCampaignEnd(db, acc(db, role, "C2"), "K4", "2026-12-31", NOW), `${role} (C2)`));
    throws(() => E.changeCampaignEnd(db, acc(db, "PSYCHOLOGUE"), "K4", "2026-12-31", NOW), "psychologue");
  });
  test("Réouverture · un refus ne change ni la date ni le journal ; bouton affiché selon statut, client et compte", (db) => {
    const before = [E.byId(db.campaigns, "K4").end, db.log.length];
    try { E.changeCampaignEnd(db, acc(db, "ASSISTANTE_SOCIALE", "C2"), "K1", "2026-12-31", NOW); } catch (e) { /* attendu */ }
    try { E.changeCampaignEnd(db, acc(db, "ADMIN_YODAN"), "K4", "2020-01-01", NOW); } catch (e) { /* attendu */ }
    eq([E.byId(db.campaigns, "K4").end, db.log.length], before, "état inchangé");
    const admin = acc(db, "ADMIN_YODAN"), k = (id) => E.byId(db.campaigns, id);
    eq(["K1", "K3", "K7", "K9"].map((id) => E.campaignEndAction(db, admin, k(id), NOW)), ["Rouvrir", "Prolonger", null, null], "admin");
    eq(E.campaignEndAction(db, acc(db, "ASSISTANTE_SOCIALE", "C2"), k("K4"), NOW), "Rouvrir", "assistante sociale, sa mutuelle");
    eq(E.campaignEndAction(db, acc(db, "ASSISTANTE_SOCIALE", "C2"), k("K1"), NOW), null, "assistante sociale, autre client");
    eq(E.campaignEndAction(db, acc(db, "SUP_PRINCIPAL", "C2"), k("K4"), NOW), null, "superviseur sans option");
    eq(E.campaignEndAction(db, admin, k("K3"), E.day("2026-12-12")), "Rouvrir", "K3 le lendemain de sa fin");
  });

  /* ---------- v1.7 : jauges des dimensions graduées par seuils ---------- */
  test("Jauges · zones = moteur BSPA (bspa_core.py / BspaScorer.php) : pour chaque bilan, la zone de son score brut redonne la zone de la dimension (E hors item à 2)", (db) => {
    db.responses.forEach((r) => ["A", "B", "C", "D", "E"].forEach((k) => {
      if (k === "E" && r.result.signalFort && r.result.dims.E.brut < 4) { return; }
      eq(E.dimZone(k, r.result.dims[k].brut), r.result.dims[k].zone, `${r.pseudo} / ${k}`);
    }));
  });
  test("Jauges · cas limites du moteur (lectures « Bon / Modéré / Préoccupant ») et moyennes non entières", () => {
    const cases = [
      ["A", 17, "VERT"], ["A", 16.9, "ORANGE"], ["A", 12.75, "ORANGE"], ["A", 12.7, "ROUGE"], ["A", 0, "ROUGE"], ["A", 25, "VERT"],
      ["B", 7, "VERT"], ["B", 7.5, "ORANGE"], ["B", 11, "ORANGE"], ["B", 11.2, "ROUGE"],
      ["C", 8, "VERT"], ["C", 8.1, "ORANGE"], ["C", 14, "ORANGE"], ["C", 14.1, "ROUGE"],
      ["D", 20, "VERT"], ["D", 19.9, "ORANGE"], ["D", 13, "ORANGE"], ["D", 12.9, "ROUGE"],
      ["E", 1, "VERT"], ["E", 1.5, "ORANGE"], ["E", 3.9, "ORANGE"], ["E", 4, "ROUGE"]];
    cases.forEach(([k, v, z]) => eq(E.dimZone(k, v), z, `${k} brut ${v}`));
    eq([E.DIM_ZONE_LIB.VERT, E.DIM_ZONE_LIB.ORANGE, E.DIM_ZONE_LIB.ROUGE], ["Bon", "Modéré", "Préoccupant"], "libellés du moteur");
    E.DIMS.forEach((d) => {
      const b = E.dimBands(d.key), [mn, mx] = E.DIM_ECHELLE[d.key], brut = (s100) => mn + (s100 / 100) * (mx - mn);
      eq([b[0].from, b[2].to, b[0].to === b[1].from && b[1].to === b[2].from], [0, 100, true], `${d.key} : bandes contiguës`);
      b.forEach((x) => eq(E.dimZone(d.key, brut((x.from + x.to) / 2)), x.zone, `${d.key} : couleur de la bande ${x.zone}`));
      eq(b[0].zone, d.positive ? "ROUGE" : "VERT", `${d.key} : sens de lecture`);
      assert(E.DIM_LECTURE[d.key], `${d.key} : lecture du moteur`);
    });
  });
  test("Jauges · tableau de bord : zone = moteur appliqué au score brut moyen ; moyenne sur 100 cohérente ; même zone dans l'export", (db) => {
    const admin = acc(db, "ADMIN_YODAN");
    db.clients.forEach((c) => {
      const d = E.dashboard(db, admin, { clientId: c.id }, NOW);
      if (d.masked) { return; }
      d.dims.forEach((x) => {
        if (!d.kpis.bilans) { eq([x.zone, x.brutMoyen, x.moyenne], [null, null, null], `${c.nom} / ${x.label} : aucun bilan ⇒ ni zone ni moyenne`); return; }
        const [mn, mx] = E.DIM_ECHELLE[x.key];
        assert(Math.abs(x.moyenne - ((x.brutMoyen - mn) / (mx - mn)) * 100) <= 0.5 + 1e-9, `${c.nom} / ${x.label} : moyenne sur 100 ≠ score brut moyen`);
        /* v1.8 : toutes les parties, E compris, en jauge de la moyenne ; le signal fort se lit dans la répartition par zone. */
        eq(x.zone, E.dimZone(x.key, x.brutMoyen), `${c.nom} / ${x.label} (brut moyen ${x.brutMoyen.toFixed(2)})`);
      });
    });
  });
  test("Jauges · répartition par zone : nombres = bilans des chiffres clés, pourcentages arrondis comme l'anneau (total 100 ± 1), cohérents avec les profils des bilans", (db) => {
    const admin = acc(db, "ADMIN_YODAN");
    db.clients.forEach((c) => db.campaigns.filter((k) => k.clientId === c.id).forEach((k) => {
      const d = E.dashboard(db, admin, { clientId: c.id, campaignId: k.id }, NOW);
      if (d.masked) { return; }
      const list = db.responses.filter((r) => r.campaignId === k.id && r.completedAt <= NOW);
      d.dims.forEach((x) => {
        const R = x.repartition, tot = E.ZONES.reduce((s2, z) => s2 + R[z].n, 0);
        eq(tot, d.kpis.bilans, `${k.nom} / ${x.label} : total = bilans`);
        E.ZONES.forEach((z) => eq(R[z].pct, tot ? Math.round((R[z].n / tot) * 100) : 0, `${k.nom} / ${x.label} / ${z} : pourcentage (0 bilan ⇒ 0 %)`));
        if (tot) { assert(Math.abs(E.ZONES.reduce((s2, z) => s2 + R[z].pct, 0) - 100) <= 1, `${k.nom} / ${x.label} : total des pourcentages`); }
        if (list.length === tot) { E.ZONES.forEach((z) => eq(R[z].n, list.filter((r) => r.result.dims[x.key].zone === z).length, `${k.nom} / ${x.label} / ${z}`)); }
        if (x.key === "E" && list.length === tot) { eq(R.ROUGE.n, list.filter((r) => r.result.signalFort).length, `${k.nom} / E : rouge = signal fort`); }
        E.ZONES.forEach((z) => assert(R[z].pct >= 0 && R[z].pct <= 100, `${k.nom} / ${x.label} / ${z} : pourcentage entre 0 et 100`));
      });
    }));
  });
  test("Jauges · répartition masquée avec le reste sous le seuil d'anonymat (moins de 5 bilans)", (db) => {
    let vus = 0;
    db.clients.forEach((c) => {
      const sp = acc(db, "SUP_PRINCIPAL", c.id) || acc(db, "ASSISTANTE_SOCIALE", c.id);
      if (!sp) { return; }
      db.campaigns.filter((k) => k.clientId === c.id).forEach((k) => [null, ...c.units.map((u) => u.id)].forEach((unitId) => {
        const d = E.dashboard(db, sp, { campaignId: k.id, ...(unitId ? { unitId } : {}) }, NOW);
        if (!d.masked) { return; }
        vus += 1;
        assert(!d.dims, `${k.nom} / ${unitId || "tout"} : répartition exposée sous le seuil`);
      }));
    });
    assert(vus > 0, "aucune sélection de moins de 5 bilans dans les données fictives : cas non testé");
  });

  /* ---------- v1.7 : listes de configuration ; v1.8 : tableau CRUD, directions (nom, effectif), participants sans direction ---------- */
  test("Listes · directions / régions (nom, effectif) : modèle relu, en-têtes ignorées, doublons, valeurs existantes et effectif invalide refusés, liste vide", () => {
    /* v1.9 : le modèle Mutuelle / Assurance a une 3e colonne (e-mail pro), testée dans « E-mail pro par région/entreprise · tableau de saisie et modèle ». */
    ["E"].forEach((type) => {
      const W = E.UNIT_WORD[type], tpl = E.listTemplate("units", type);
      eq(tpl.split(/\r?\n/)[0], `${W.one};effectif`, `${type} : en-tête du modèle`);
      eq(E.parseUnitList(tpl, type), { units: [1, 2, 3].map((n) => ({ nom: `${W.One} exemple ${n}`, effectif: 10 * n })), errors: [] }, `${type} : modèle relu`);
      eq(E.parseUnitList(`${W.One} saisie;5\n${tpl}`, type).units.map((u) => u.nom), [`${W.One} saisie`, ...[1, 2, 3].map((n) => `${W.One} exemple ${n}`)], `${type} : import ajouté après une saisie (en-tête au milieu ignorée)`);
    });
    eq(E.checkUnitRows([{ nom: "Finance", effectif: "" }, { nom: "", effectif: "" }, { nom: "  RH  ", effectif: " 12 " }], "E").units, [{ nom: "Finance", effectif: null }, { nom: "RH", effectif: 12 }], "ligne vide ignorée, espaces retirés, effectif facultatif");
    eq(E.checkUnitRows([{ nom: "Finance", effectif: "" }, { nom: "finance", effectif: "" }], "E").errors, ["Ligne 2 : « finance » est en double."], "doublon dans le tableau (numéro de ligne du tableau)");
    eq(E.checkUnitRows([{ nom: "Achats", effectif: "" }, { nom: "RH", effectif: "" }], "E", ["rh"]), { units: [{ nom: "Achats", effectif: null }], errors: ["Ligne 2 : « RH » existe déjà."] }, "valeur déjà enregistrée");
    ["-3", "2,5", "dix"].forEach((v) => eq(E.checkUnitRows([{ nom: "Achats", effectif: v }], "E").errors.length, 1, `effectif « ${v} » refusé`));
    eq(E.checkUnitRows([{ nom: "", effectif: "8" }], "E").errors, ["Ligne 1 : nom de la direction obligatoire."], "effectif sans nom");
    eq(E.checkUnitRows([{ nom: "Achats", effectif: "0" }], "E").units, [{ nom: "Achats", effectif: 0 }], "effectif nul accepté");
    eq(E.parseUnitList("   \n", "E"), { units: [], errors: [] }, "liste vide");
  });
  test("Listes · participants : modèle sans direction (nom, prénom, e-mail, téléphone), relu sans erreur pour chaque client ; import en double signalé", (db) => {
    db.clients.forEach((c) => {
      const tpl = E.listTemplate("invitees", c.type, c), p = E.parseInviteeList(db, c.id, tpl);
      eq(tpl.split(/\r?\n/)[0], "nom;prénom;e-mail;téléphone", `${c.nom} : en-tête sans direction`);
      eq([p.rows.length, p.errors], [2, []], `${c.nom} : modèle`);
      const q = E.parseInviteeList(db, c.id, `${tpl}\n${tpl}`);
      eq([q.rows.length, q.errors.length], [2, 2], `${c.nom} : modèle importé deux fois ⇒ 2e en-tête ignorée, doublons signalés`);
      assert(p.rows.every((r) => /@/.test(r.email) && !/@(gmail|yahoo|outlook)\./.test(r.email)), `${c.nom} : e-mails fictifs`);
    });
    const r = E.checkInviteeRows(db, "C1", [{ nom: "", prenom: "", email: "", tel: "" }, { nom: "Kouassi", prenom: "Awa", email: "awa.t@alpha.exemple.test", tel: "07 00 11 22 33" }, { nom: "Bamba", prenom: "", email: "x@alpha.exemple.test", tel: "07 00 11 22 34" }]);
    eq([r.rows.length, r.errors], [1, ["Ligne 3 : nom et prénom obligatoires."]], "tableau : ligne vide ignorée, erreur numérotée sur la ligne du tableau");
  });
  test("Participation · personnes sélectionnées : liste sans direction ⇒ décompte seulement sans filtre de direction", (db) => {
    const admin = acc(db, "ADMIN_YODAN"), k = enCours(db, "C1");
    const d = E.dashboard(db, admin, { clientId: "C1", campaignId: k.id }, NOW);
    eq(d.participation.selectionnes, db.invitees.filter((i) => i.campaignId === k.id).length, "campagne : toute la liste");
    eq(E.dashboard(db, admin, { clientId: "C1", campaignId: k.id, unitId: "D2" }, NOW).participation.selectionnes, null, "direction filtrée : pas de décompte");
    const sec = acc(db, "SUP_SECONDAIRE", "C2");
    if (sec) { const dd = E.dashboard(db, sec, {}, NOW); if (dd) { eq(dd.participation.selectionnes, null, "superviseur secondaire : pas de décompte"); } }
  });
  test("Interface · listes en tableau CRUD : ajouter / modifier / supprimer une ligne, boutons Enregistrer (gauche), Importer et Modèle (droite) ; enregistrer ajoute les directions avec leur effectif", () => {
    const A = window.APP, S = A.S, c = E.byId(S.db.clients, "C1");
    const saved = { accountId: S.accountId, mode: S.mode, screen: S.screen, params: S.params, logLen: S.db.log.length, units: c.units.map((u) => ({ ...u })), ui: { ...S.ui } };
    const app = document.getElementById("app");
    const box = (kind) => app.querySelector(`.list-box[data-list="${kind}"]`);
    try {
      A.loginAs(acc(S.db, "ADMIN_YODAN").id);
      A.go("clientForm", { clientId: c.id });
      assert(!app.querySelector(".list-box textarea"), "plus de zone de texte");
      let b = box("units");
      eq([...b.querySelectorAll("thead th")].map((th) => th.textContent.trim()).slice(1, 3), ["Direction", "Effectif"], "colonnes : direction, effectif");
      const save = b.querySelector('[data-act="list-save"]'), right = b.querySelector(".list-tools-right");
      assert(save && right && save.getBoundingClientRect().left < right.getBoundingClientRect().left, "Enregistrer à gauche des autres boutons");
      assert(right.querySelector("[data-import-units]") && right.querySelector('[data-act="list-template"]'), "Importer et Télécharger le modèle à droite");
      A.ACT["crud-add"](b.querySelector('[data-act="crud-add"]'));
      b = box("units"); eq(b.querySelectorAll("tbody tr").length, 2, "ligne ajoutée");
      const set = (i, k, v) => { box("units").querySelector(`[name="units-${i}-${k}"]`).value = v; };
      set(0, "nom", "Direction test A"); set(0, "effectif", "12"); set(1, "nom", "Direction test B");
      A.ACT["crud-add"](box("units").querySelector('[data-act="crud-add"]'));
      eq(box("units").querySelectorAll("tbody tr").length, 3, "saisie conservée après un ajout");
      eq(box("units").querySelector('[name="units-1-nom"]').value, "Direction test B", "valeur relue avant le rendu");
      A.ACT["crud-del"](box("units").querySelector('[data-act="crud-del"][data-i="2"]'));
      eq(box("units").querySelectorAll("tbody tr").length, 2, "ligne supprimée");
      A.ACT["list-save"](box("units").querySelector('[data-act="list-save"]'));
      eq(c.units.length, saved.units.length + 2, "deux directions ajoutées");
      const ua = c.units.find((u) => u.nom === "Direction test A"), ub = c.units.find((u) => u.nom === "Direction test B");
      eq([E.unitEffectifAt(ua, S.now), ub.effectifs.length], [12, 0], "effectif saisi enregistré et daté ; effectif vide = non saisi");
      assert(box("units").querySelector(".banner.ok") && box("units").querySelectorAll("tbody tr").length === 1, "confirmation affichée, tableau remis à une ligne vide");
      box("units").querySelector('[name="units-0-nom"]').value = "Direction test A";
      A.ACT["list-save"](box("units").querySelector('[data-act="list-save"]'));
      assert(box("units").querySelector(".banner.warn"), "doublon : erreur affichée");
      eq(c.units.length, saved.units.length + 2, "pas de doublon enregistré");
      A.go("campaignForm", { clientId: c.id });
      const bi = box("invitees");
      eq([...bi.querySelectorAll("thead th")].map((th) => th.textContent.trim()).slice(1, 5), ["Nom", "Prénom", "E-mail professionnel", "Téléphone"], "participants : colonnes sans direction");
      assert(bi.querySelector('[data-act="list-template"][data-kind="invitees"]') && bi.querySelector("[data-import-list]"), "participants : mêmes boutons");
      A.ACT["list-sample"]({ dataset: { client: c.id } });
      eq(box("invitees").querySelectorAll("tbody tr").length, 6, "exemple : 6 lignes dans le tableau");
      assert(box("invitees").querySelector(".banner.ok"), "exemple : liste valide");
    } finally {
      c.units.length = 0; c.units.push(...saved.units);
      S.db.log.length = saved.logLen;
      Object.assign(S, { accountId: saved.accountId, mode: saved.mode, ui: saved.ui });
      if (saved.mode === "app") { S.screen = saved.screen; S.params = saved.params; }
      A.render();
    }
  });
  test("Export PDF · une section par bloc de stats, dans l'ordre de l'écran, sans filtres ni commandes ; en-tête = client, campagne, filtres, date ; superviseur : même seuil d'anonymat", () => {
    const A = window.APP, S = A.S;
    const saved = { accountId: S.accountId, mode: S.mode, screen: S.screen, params: S.params, ui: { ...S.ui, dash: { ...S.ui.dash } }, logLen: S.db.log.length };
    const app = document.getElementById("app");
    try {
      const admin = acc(S.db, "ADMIN_YODAN"); A.loginAs(admin.id);
      const k = S.db.campaigns.find((x) => S.db.responses.filter((r) => r.campaignId === x.id && r.completedAt <= S.now).length >= 10);
      S.ui.dash = { campaignId: k.id };
      A.go("campaign", { campaignId: k.id });
      const zone = app.querySelector("#dash-capture"), btn = app.querySelector('[data-act="dash-export"]');
      assert(zone, "zone d'export présente");
      eq(btn.textContent.trim(), "Exporter en PDF", "bouton renommé (v1.13)");
      assert(!app.querySelector('[data-act="dash-export"]').textContent.includes("tableur"), "plus d'export tableur");
      assert(!zone.contains(btn) && !zone.querySelector("select, input, .filters"), "filtres et bouton hors de l'image");
      [".tiles", ".particip", ".donut-wrap", ".dims", ".hbars", ".group-grid", "table.rt"].forEach((sel) => assert(zone.querySelector(sel), `stat ${sel} dans l'image`));
      zone.querySelectorAll("button").forEach((b) => assert(b.closest(".no-export"), `commande exclue de l'image : « ${b.textContent.trim()} »`));
      /* v1.13 : sections du PDF. */
      const secs = [...zone.querySelectorAll("[data-pdf]")], names = secs.map((x) => x.dataset.pdf);
      eq(names, ["avertissement", "chiffres-cles", "participation", "profils-dimensions", "reponses-intro", ...E.SECTIONS.map((x) => `reponses-${x.key}`), "groupes", "comparaison"], "sections dans l'ordre de l'écran (vue Admin)");
      secs.forEach((x) => assert(!x.parentElement.closest("[data-pdf]"), `section ${x.dataset.pdf} : pas imbriquée dans une autre (sinon capturée deux fois)`));
      [".tiles", ".particip", ".donut-wrap", ".dims", ".hbars", ".group-grid", "table.rt"].forEach((sel) => zone.querySelectorAll(sel).forEach((e) => assert(e.closest("[data-pdf]"), `${sel} dans une section du PDF`)));
      assert(!zone.querySelector(".export-head").closest("[data-pdf]"), "en-tête à part (répété sur chaque page)");
      assert(/style:\s*\{\s*margin:\s*"0"\s*\}/.test(String(A.exportDashboardPdf)), "capture : marge de la section annulée (bug du 22/12/2026 : bas des parties B à E coupé)");
      const head = zone.querySelector(".export-head");
      assert(head && getComputedStyle(head).display === "none", "en-tête caché à l'écran");
      const c = E.byId(S.db.clients, k.clientId), ctx = A.dashExportContext(admin, { ...S.ui.dash, clientId: c.id });
      assert(head.textContent.includes(c.nom) && head.textContent.includes(k.nom) && head.textContent.includes("Tout le monde") && head.textContent.includes(E.fmtDate(S.now)), "en-tête : client, campagne, population, date");
      assert(/^tableau-de-bord-[a-z0-9-]+-\d{4}-\d{2}-\d{2}\.pdf$/.test(ctx.fichier), `nom de fichier : ${ctx.fichier}`);
      eq(A.dashExportContext(admin, { clientId: c.id }).titre, "Toutes les campagnes", "sans campagne choisie");
      /* v1.12 : les 5 parties de « Ce que disent les réponses » dans l'image, une seule à l'écran. */
      const parts = zone.querySelectorAll(".sig-part");
      eq([...parts].map((x) => x.dataset.part), E.SECTIONS.map((x) => x.key), "5 parties rendues");
      eq([...parts].filter((x) => getComputedStyle(x).display !== "none").length, 1, "écran : une seule partie visible");
      eq(zone.querySelectorAll(".hbar").length, E.QUESTIONS.length, "toutes les questions présentes");
      zone.classList.add("exporting");
      assert(getComputedStyle(head).display !== "none", "en-tête visible pendant la capture");
      eq([...parts].filter((x) => getComputedStyle(x).display !== "none").length, E.SECTIONS.length, "image : les 5 parties visibles");
      zone.querySelectorAll(".table-wrap").forEach((tw) => eq(getComputedStyle(tw).overflowX, "visible", "image : tableau sans barre de défilement (bug du 21/12/2026)"));
      parts.forEach((x) => assert(getComputedStyle(x.querySelector("h4")).display !== "none", `image : titre de la partie ${x.dataset.part}`));
      /* v1.13 : mise en page A4 réelle des sections mesurées pendant la capture. */
      const box = zone.getBoundingClientRect(), padL = parseFloat(getComputedStyle(zone).paddingLeft), cw = zone.clientWidth - 2 * padL;
      const L = A.pdfLayout(secs.map((e) => { const r = e.getBoundingClientRect(); return { x: r.left - box.left - padL, w: r.width, h: r.height }; }), cw, head.getBoundingClientRect().height);
      eq(L.pages.flat().map((x) => x.index), secs.map((_, i) => i), "PDF : chaque section placée une fois, dans l'ordre");
      assert(L.pages.length >= 2, `PDF : plusieurs pages (${L.pages.length})`);
      zone.classList.remove("exporting");
      assert(Math.abs(A.exportPixelRatio(1200, 5000) * A.exportPixelRatio(1200, 5000) * 1200 * 5000 - 16e6) < 1, "écran très long : résolution réduite à 16 Mpx");
      eq(A.exportPixelRatio(800, 600), 3, "haute résolution : 3×");
      assert(A.exportPixelRatio(1200, 20000) >= 1, "jamais sous 1×");
      /* Superviseur : l'image est l'écran ; sélection masquée ⇒ aucune stat dans l'image. */
      const sp = acc(S.db, "SUP_PRINCIPAL", "C1"); A.loginAs(sp.id);
      const k1 = enCours(S.db, "C1");
      S.ui.dash = { campaignId: k1.id, popKey: "antecedents", popValue: "Handicap psychique" };
      A.go("dashboard", {});
      const d = E.dashboard(S.db, sp, { ...S.ui.dash, clientId: "C1" }, S.now), z2 = app.querySelector("#dash-capture");
      if (d && d.masked) { assert(z2 && z2.querySelector(".masked-card") && !z2.querySelector(".tiles, .group-grid, .hbars"), "sélection masquée : pas de stats dans l'image"); }
      if (z2) { assert(!z2.textContent.includes("seuil d'anonymat (moins de 5) ne s'applique pas"), "superviseur : pas de vue sans seuil"); }
    } finally {
      S.db.log.length = saved.logLen;
      Object.assign(S, { accountId: saved.accountId, mode: saved.mode, ui: saved.ui });
      if (saved.mode === "app") { S.screen = saved.screen; S.params = saved.params; }
      A.render();
    }
  });
  test("Export PDF · mise en page A4 : sections jamais coupées ni superposées, dans les marges, même échelle ; section plus haute qu'une page réduite pour tenir", () => {
    const A = window.APP, P = A.PDF_PAGE;
    const secs = [{ x: 0, w: 1000, h: 120 }, { x: 0, w: 1000, h: 400 }, { x: 0, w: 1000, h: 900 }, { x: 20, w: 960, h: 3000 }, { x: 0, w: 1000, h: 60 }, { x: 0, w: 480, h: 50 }];
    const L = A.pdfLayout(secs, 1000, 80);
    const top = P.margin + L.headH + P.gap, bottom = P.h - P.margin - P.foot;
    eq(L.pages.flat().map((x) => x.index), secs.map((_, i) => i), "chaque section une fois, dans l'ordre");
    L.pages.forEach((items, pi) => items.forEach((it, j) => {
      assert(it.y >= top - 1e-6 && it.y + it.h <= bottom + 1e-6, `page ${pi + 1} / section ${it.index} : dans la page (pas coupée)`);
      assert(it.x >= P.margin - 1e-6 && it.x + it.w <= P.w - P.margin + 1e-6, `section ${it.index} : dans les marges`);
      if (j) { const prev = items[j - 1]; assert(it.y >= prev.y + prev.h - 1e-6, `page ${pi + 1} : sections ${prev.index} et ${it.index} sans chevauchement`); }
    }));
    const it0 = L.pages[0][0];
    assert(Math.abs(it0.w / secs[0].w - L.scale) < 1e-9 && Math.abs(L.pages.flat()[5].w / secs[5].w - L.scale) < 1e-9, "même échelle pour les sections normales");
    const big = L.pages.flat().find((x) => x.index === 3);
    assert(Math.abs(big.h - (bottom - top)) < 1e-6 && big.w < secs[3].w * L.scale, "section trop haute : réduite à la hauteur d'une page");
    assert(Math.abs(big.x + big.w / 2 - P.w / 2) < 1e-6, "section réduite : centrée");
    eq(L.pages.find((p) => p.some((x) => x.index === 3)).length, 1, "section réduite : seule sur sa page");
  });
  test("Export PDF · alerte de seuil : cas de 1 à 4 bilans listés pour l'Admin Yodan, aucun pour un superviseur ; non bloquante, l'export confirmé est tracé", (db) => {
    const admin = acc(db, "ADMIN_YODAN"), sp = acc(db, "SUP_PRINCIPAL", "C1");
    let vus = 0;
    db.campaigns.forEach((k) => {
      const d = E.dashboard(db, admin, { clientId: k.clientId, campaignId: k.id }, NOW), low = E.thresholdBreaches(d);
      if (d.masked) { return; }
      low.forEach((x) => assert(x.total >= 1 && x.total < E.SEUIL_ANONYMAT, `${k.nom} / ${x.bloc} / ${x.label} : ${x.total} hors 1 à 4`));
      const rows = d.groups.flatMap((g) => g.rows).filter((r) => r.total > 0 && r.total < E.SEUIL_ANONYMAT).length
        + d.comparison.filter((c) => c.bilans > 0 && c.bilans < E.SEUIL_ANONYMAT).length + (d.kpis.bilans > 0 && d.kpis.bilans < E.SEUIL_ANONYMAT ? 1 : 0);
      eq(low.length, rows, `${k.nom} : tous les cas sous le seuil sont listés`);
      vus += low.length ? 1 : 0;
    });
    assert(vus > 0, "aucune vue Admin sous le seuil dans les données fictives : alerte non testée");
    db.campaigns.filter((k) => k.clientId === "C1").forEach((k) => [{}, { popKey: "antecedents", popValue: "Handicap psychique" }].forEach((f) =>
      eq(E.thresholdBreaches(E.dashboard(db, sp, { campaignId: k.id, ...f }, NOW)), [], `${k.nom} : superviseur, déjà masqué ⇒ pas d'alerte`)));
    eq(E.thresholdBreaches(null), [], "accès refusé : pas d'alerte");
    db.campaigns.forEach((k) => {
      const d = E.dashboard(db, admin, { clientId: k.clientId, campaignId: k.id }, NOW), keys = E.GROUPS.filter((g) => g.defaut).map((g) => g.key);
      const labels = E.GROUPS.filter((g) => !g.defaut).map((g) => g.label);
      E.thresholdBreaches(d, keys).forEach((x) => assert(!labels.includes(x.bloc), `${k.nom} : groupe non affiché « ${x.bloc} » cité dans l'alerte`));
    });
  });
  test("Export PDF · interface : la fenêtre d'alerte s'ouvre avant l'export Admin sous le seuil ; « Annuler » n'exporte rien", () => {
    const A = window.APP, S = A.S;
    const saved = { accountId: S.accountId, mode: S.mode, screen: S.screen, params: S.params, ui: { ...S.ui, dash: { ...S.ui.dash } }, logLen: S.db.log.length };
    try {
      const admin = acc(S.db, "ADMIN_YODAN"); A.loginAs(admin.id);
      S.ui.extraGroups = E.GROUPS.map((g) => g.key); /* tous les groupes affichés, donc dans l'image */
      const k = S.db.campaigns.find((x) => { const d = E.dashboard(S.db, admin, { clientId: x.clientId, campaignId: x.id }, S.now); return d && E.thresholdBreaches(d, S.ui.extraGroups).length; });
      assert(k, "campagne avec un cas sous le seuil");
      S.ui.dash = { campaignId: k.id }; A.go("campaign", { campaignId: k.id });
      const n = S.db.log.length;
      A.ACT["dash-export"](document.querySelector('[data-act="dash-export"]'));
      const m = document.getElementById("modal-root");
      assert(m && m.textContent.includes("Seuil d'anonymat non respecté") && m.querySelector('[data-act="dash-export-ok"]') && m.querySelector('[data-act="modal-close"]'), "fenêtre d'alerte avec « Exporter quand même » et « Annuler »");
      A.ACT["modal-close"]();
      eq(S.db.log.length, n, "annulé : rien exporté ni tracé");
    } finally {
      S.modal = null; S.db.log.length = saved.logLen;
      Object.assign(S, { accountId: saved.accountId, mode: saved.mode, ui: saved.ui });
      if (saved.mode === "app") { S.screen = saved.screen; S.params = saved.params; }
      A.render();
    }
  });
  test("Interface · tableau de bord : A à D = jauge + chiffres des seuils + score moyen ; signaux d'alerte = carte à part (pas une moyenne), jauge de répartition en nombres de bilans (vert, orange, rouge = signal fort)", () => {
    const A = window.APP, S = A.S;
    const saved = { accountId: S.accountId, mode: S.mode, screen: S.screen, params: S.params, ui: { ...S.ui } };
    const app = document.getElementById("app");
    try {
      const admin = acc(S.db, "ADMIN_YODAN"); A.loginAs(admin.id);
      const k = S.db.campaigns.find((x) => S.db.responses.filter((r) => r.campaignId === x.id && r.completedAt <= S.now).length >= 10);
      A.go("campaign", { campaignId: k.id });
      const d = E.dashboard(S.db, admin, { ...S.ui.dash, clientId: k.clientId }, S.now);
      const gauges = app.querySelectorAll(".dims .dim");
      eq([...gauges].map((el) => el.dataset.dim), ["A", "B", "C", "D"], "4 jauges de moyenne, sans la partie E");
      gauges.forEach((el) => {
        const x = d.dims.find((y) => y.key === el.dataset.dim), t = E.DIM_SEUILS[x.key];
        assert(el.querySelector(".dgauge .dg-track"), "jauge présente");
        eq(el.querySelector(".val").textContent.trim(), String(x.moyenne), `${x.key} : score moyen affiché = moyenne des données`);
        eq([...el.querySelectorAll(".dg-scale span")].map((s) => s.textContent), [t.orange, t.vert].sort((a, b) => a - b).map((v) => String(Math.round(v))), `${x.key} : chiffres des seuils`);
        assert(!el.querySelector(".dg-dist, .dg-caption, .zsplit"), `${x.key} : pas de répartition par zone sous la jauge`);
      });
      const alert = app.querySelectorAll(".alert-card");
      eq(alert.length, 1, "une seule carte signaux d'alerte");
      const blk = alert[0];
      eq(blk.dataset.dim, "E", "carte de la partie E");
      assert(!blk.closest(".dims") && !app.querySelector(".dims [data-dim=\"E\"]"), "hors du bloc « moyenne sur 100 »");
      assert(blk.parentElement.classList.contains("dash-col") && blk.previousElementSibling.classList.contains("dims-card") && !blk.querySelector(".dgauge, .val"), "à droite, sous « Dimensions », sans jauge ni score de moyenne");
      const prof = app.querySelector(".dash-row > .card"), rb = (el) => el.getBoundingClientRect();
      if (!app.classList.contains("compact")) { assert(rb(prof).right <= rb(blk).left && Math.abs(rb(prof).bottom - rb(blk).bottom) <= 2, "PC : « Profils » à gauche, sur toute la hauteur de la colonne de droite"); }
      const x = d.dims.find((y) => y.key === "E"), segs = [...blk.querySelectorAll(".zsplit > span")];
      segs.forEach((s) => {
        eq(Number(s.dataset.n), x.repartition[s.dataset.zone].n, `E / ${s.dataset.zone} : même nombre que les données`);
        assert(!s.textContent.includes("%") && (s.textContent === "" || s.textContent === s.dataset.n), `E / ${s.dataset.zone} : nombre affiché, pas de pourcentage`);
      });
      eq(blk.querySelector(".alert-total").textContent.trim(), String(d.kpis.bilans), "E : total = bilans des chiffres clés");
      eq(segs.map((s) => s.dataset.zone), E.ZONES.filter((z) => x.repartition[z].n), "ordre vert → orange → rouge, zones vides absentes");
      assert(!app.querySelector(".zsplit-row"), "plus de bloc de répartition pour chaque partie");
      const list = S.db.responses.filter((r) => r.campaignId === k.id && r.completedAt <= S.now);
      if (list.length === d.kpis.bilans) { eq(x.repartition.ROUGE.n, list.filter((r) => r.result.signalFort).length, "E : rouge = signal fort"); }
    } finally {
      Object.assign(S, { accountId: saved.accountId, mode: saved.mode, ui: saved.ui });
      if (saved.mode === "app") { S.screen = saved.screen; S.params = saved.params; }
      A.render();
    }
  });

  /* ---------- Interface ---------- */
  /* ---------- v1.9 (14/12/2026) : Région/entreprise, e-mail pro par région/entreprise, titulaire, Équipe Yodan ---------- */
  test("Libellés · Mutuelle / Assurance : « Région/entreprise » (jamais « Région » seul) ; Entreprise : « Direction »", () => {
    eq(E.UNIT_WORD.M, { one: "région/entreprise", many: "régions/entreprises", One: "Région/entreprise", Many: "Régions/entreprises" }, "libellés Mutuelle");
    eq(E.UNIT_WORD.E.One, "Direction", "libellé Entreprise inchangé");
    const A = window.APP, S = A.S, saved = { accountId: S.accountId, mode: S.mode, screen: S.screen, params: S.params, ui: { ...S.ui }, logLen: S.db.log.length };
    const app = document.getElementById("app");
    try {
      const seen = [];
      /* « Région » ou « Régions » non suivi de « /entreprise » (on ignore les noms fictifs « région Ouest »). */
      const look = (label) => { const t = app.innerText.replace(/région Ouest/gi, ""); if (/R[ée]gions?(?![s\/])/i.test(t)) { seen.push(label); } };
      A.loginAs(acc(S.db, "ADMIN_YODAN").id);
      A.go("clientForm", { clientId: "C2" }); look("fiche Mutuelle");
      A.go("accounts", { clientId: "C2" }); look("comptes Mutuelle");
      A.loginAs(acc(S.db, "ADMIN_MUTUELLE", "C2").id); A.go("delais"); look("délais");
      A.loginAs(acc(S.db, "SUP_SECONDAIRE", "C2").id); A.go("dashboard"); look("tableau de bord superviseur secondaire");
      eq(seen, [], "écrans avec « Région » seul");
    } finally { Object.assign(S, { accountId: saved.accountId, mode: saved.mode, ui: saved.ui }); S.db.log.length = saved.logLen; if (saved.mode === "app") { S.screen = saved.screen; S.params = saved.params; } A.render(); }
  });
  test("E-mail pro par région/entreprise · domaine retenu : le sien, sinon celui du client, sinon aucun ; campagne ouverte si une entreprise est sans domaine", (db) => {
    const c = E.byId(db.clients, "C5"), sigma = E.unitOf(db, "C5", "O1");
    eq(E.unitDomain(c, sigma), "sigma.exemple.test", "domaine propre");
    eq(E.unitDomain(c, E.unitOf(db, "C5", "O3")), "", "ni propre ni client : ouverte");
    c.emailPro = "rh@omega.exemple.test";
    eq(E.unitDomain(c, E.unitOf(db, "C5", "O3")), "omega.exemple.test", "repli sur le domaine du client");
    eq(E.unitDomain(c, sigma), "sigma.exemple.test", "le domaine propre remplace celui du client");
    const k = enCours(db, "C5");
    eq(E.campaignDomains(db, k).sort(), ["omega.exemple.test", "sigma.exemple.test", "tau.exemple.test"], "domaines de la campagne générale");
    eq(E.campaignDomains(db, { clientId: "C5", unitIds: ["O1"] }), ["sigma.exemple.test"], "campagne ciblée Sigma");
    c.emailPro = "";
    eq(E.campaignDomains(db, k), [], "une entreprise sans domaine ⇒ campagne ouverte");
    eq(E.campaignDomains(db, enCours(db, "C1")), ["alpha.exemple.test"], "Entreprise : domaine du client pour toutes les directions");
    eq(E.campaignDomains(db, enCours(db, "C2")), [], "Mutuelle par région, sans e-mail pro : ouverte");
  });
  test("E-mail pro par région/entreprise · parcours Assurance : accès, entreprises proposées, refus d'une entreprise qui n'accepte pas l'adresse", (db) => {
    const k = enCours(db, "C5"), all = E.campaignUnitIds(db, k);
    eq(E.unitsForEmail(db, k, "x@sigma.exemple.test"), ["O1", "O3"], "adresse Sigma : Sigma + l'entreprise ouverte");
    eq(E.unitsForEmail(db, k, "x@mail.exemple.test"), ["O3"], "autre adresse : seulement l'entreprise ouverte");
    eq(all, ["O1", "O2", "O3"], "campagne générale");
    assert(E.checkParticipantAccess(db, k, "x@mail.exemple.test", NOW).ok, "campagne générale ouverte (Upsilon sans domaine)");
    assert(E.profileErrors(db, k, profile("O1"), "x@mail.exemple.test").some((e) => e.includes("@sigma.exemple.test") && e.includes("région/entreprise")), "Sigma refusée hors domaine");
    eq(E.profileErrors(db, k, profile("O1"), "x@sigma.exemple.test"), [], "Sigma acceptée avec son domaine");
    const kc = { ...k, id: "KC", unitIds: ["O1", "O2"] };
    const acc1 = E.checkParticipantAccess(db, kc, "x@mail.exemple.test", NOW);
    assert(!acc1.ok && acc1.reason.includes("@sigma.exemple.test") && acc1.reason.includes("@tau.exemple.test"), "campagne ciblée Sigma + Tau : autre domaine refusé, domaines indiqués");
    assert(E.checkParticipantAccess(db, kc, "y@tau.exemple.test", NOW).ok, "campagne ciblée : bon domaine accepté");
    const r = E.submitResponse(db, k.id, { ...profile("O1"), email: "nouveau@sigma.exemple.test", answers: P.VERT }, NOW);
    eq(r.unitId, "O1", "bilan enregistré dans Sigma");
    throws(() => E.submitResponse(db, k.id, { ...profile("O1"), email: "autre@mail.exemple.test", answers: P.VERT }, NOW), "bilan refusé : Sigma hors domaine");
  });
  /* ---------- Notes de version (19/12/2026) ---------- */
  test("Notes de version · barre de maquette courte ; la fenêtre liste les versions, la plus récente en tête et reprise dans la barre", () => {
    const V = window.EM_VERSIONS, label = document.getElementById("version-label"), dlg = document.querySelector(".versions-dialog");
    assert(V && V.length && dlg, "notes de version chargées");
    assert(label.textContent.includes(V[0].version) && label.textContent.includes(V[0].date), "sous-titre = dernière version");
    assert(document.querySelector(".mock-title").textContent.length < 80, "titre de la barre court");
    const toD = (s) => s.split("/").reverse().join("");
    V.forEach((x, i) => { assert(x.items.length, `${x.version} : aucune note`); if (i) { assert(toD(V[i - 1].date) >= toD(x.date), `${x.version} : ordre chronologique inversé attendu`); } });
    eq(new Set(V.map((x) => x.version)).size, V.length, "versions uniques");
    eq(dlg.querySelectorAll(".versions-list > li").length, V.length, "une entrée par version dans la fenêtre");
    document.getElementById("versions-toggle").click(); assert(dlg.open, "le bouton ouvre la fenêtre");
    dlg.querySelector(".versions-close").click(); assert(!dlg.open, "« × » ferme la fenêtre");
  });
  /* ---------- Numéro d'assuré (v1.11, 19/12/2026) ---------- */
  test("Numéro d'assuré · Mutuelle / Assurance : obligatoire, format libre (lettres, chiffres, espace - / .), 30 caractères au plus", (db) => {
    const k = enCours(db, "C2"), email = "assure@mail.exemple.test";
    const errs = (n) => E.profileErrors(db, k, profile("R1", { numeroAssure: n }), email).filter((x) => x.includes("Numéro d'assuré"));
    eq(errs("").length, 1, "vide refusé");
    eq(errs("   ").length, 1, "espaces seuls refusés");
    eq(errs("---").length, 1, "séparateurs seuls refusés");
    eq(errs("<b>12</b>").length, 1, "balises refusées");
    eq(errs("MB'12").length, 1, "apostrophe refusée");
    eq(errs("X".repeat(31)).length, 1, "31 caractères refusés");
    ["7", "X".repeat(30), "MB-482193", "ao 2026 0457", "12/345.678", "ABC123"].forEach((n) => eq(errs(n).length, 0, `« ${n} » accepté`));
    const r = E.submitResponse(db, k.id, { ...profile("R1", { numeroAssure: "  mb-2026 77  " }), email, answers: P.VERT }, NOW);
    eq(r.numeroAssure, "mb-2026 77", "enregistré tel que saisi, sans espaces autour");
  });
  test("Numéro d'assuré · Entreprise : jamais demandé ni enregistré (minimisation)", (db) => {
    const k = enCours(db, "C1");
    eq(E.profileErrors(db, k, profile("D1", { numeroAssure: "" }), "x@alpha.exemple.test").filter((x) => x.includes("assuré")), [], "pas d'erreur sans numéro");
    const r = E.submitResponse(db, k.id, { ...profile("D1", { numeroAssure: "MB-1" }), email: "nouveau@alpha.exemple.test", answers: P.VERT }, NOW);
    eq(r.numeroAssure, null, "valeur ignorée pour une Entreprise");
  });
  test("Numéro d'assuré · données générées : chaque bilan Mutuelle / Assurance en a un valide et unique par client ; aucun bilan Entreprise", (db) => {
    const seen = {};
    db.responses.forEach((r) => {
      if (E.clientOf(db, r).type === "M") {
        assert(E.isNumeroAssure(r.numeroAssure), `${r.pseudo} : numéro d'assuré manquant ou invalide`);
        const key = `${r.clientId}|${E.normAssure(r.numeroAssure)}`;
        assert(!seen[key], `${r.pseudo} : numéro d'assuré en double`); seen[key] = true;
      } else { eq(r.numeroAssure, null, `${r.pseudo} : numéro d'assuré sur un bilan Entreprise`); }
    });
  });
  test("Numéro d'assuré · recherche « contient », insensible à la casse, aux espaces et aux séparateurs ; filtre vide = tout", () => {
    assert(E.matchAssure("MB-482193", "") && E.matchAssure(null, "  ") && E.matchAssure(null, "--"), "filtre vide ou sans lettre/chiffre : tout passe");
    assert(E.matchAssure("MB-482193", "mb 4821"), "casse et séparateurs ignorés");
    assert(E.matchAssure("AO 2026 0457", "20260457"), "espaces ignorés");
    assert(E.matchAssure("AO 2026 0457", "0457"), "fin du numéro");
    assert(!E.matchAssure("MB-482193", "MB-9"), "autre numéro exclu");
    assert(!E.matchAssure(null, "MB"), "ligne sans numéro (sans réponse) exclue quand on filtre");
  });
  test("Numéro d'assuré · listes Participants et Entretiens : même numéro que le bilan, aucun pour les « Sans réponse », filtre exact sur une personne", (db) => {
    const admin = acc(db, "ADMIN_YODAN"), k = enCours(db, "C2");
    const rows = E.participantRows(db, admin, k.id, NOW);
    rows.forEach((row) => eq(row.numeroAssure, row.responseId ? E.byId(db.responses, row.responseId).numeroAssure : null, `${row.pseudo} : numéro de la ligne`));
    const psy = E.byId(db.accounts, k.psychologueIds[0]);
    E.psyRows(db, psy, NOW, { campaignId: k.id }).forEach((row) => eq(row.numeroAssure, E.byId(db.responses, row.responseId).numeroAssure, `${row.pseudo} : numéro côté psychologue`));
    const target = rows.find((row) => row.responseId);
    eq(rows.filter((row) => E.matchAssure(row.numeroAssure, target.numeroAssure.toLowerCase())).map((row) => row.key), [target.key], "le numéro complet retrouve une seule personne");
    /* Parcours : un adhérent répond, le numéro saisi le retrouve dans la liste de l'Admin Yodan, sans doublon. */
    const r = E.submitResponse(db, k.id, { ...profile("R1", { numeroAssure: "ZZ-TEST 001" }), email: "adherent.nouveau@mail.exemple.test", answers: P.ORANGE }, NOW);
    eq(E.participantRows(db, admin, k.id, NOW).filter((row) => E.matchAssure(row.numeroAssure, "zztest001")).map((row) => row.responseId), [r.id], "nouvel adhérent retrouvé par son numéro");
  });
  test("Numéro d'assuré · filtre de la validation : Admin Yodan seulement ; ignoré pour le médecin-conseil et le superviseur secondaire (pas de réidentification)", (db) => {
    const admin = acc(db, "ADMIN_YODAN");
    const all = E.validationQueue(db, admin, NOW);
    const r = all.find((x) => E.clientOf(db, x).type === "M");
    assert(r, "un cas orange Mutuelle dans la file");
    eq(E.validationQueue(db, admin, NOW, { assure: r.numeroAssure.toLowerCase().replace(/[^a-z0-9]/g, "") }).map((x) => x.id), [r.id], "Admin Yodan : le numéro retrouve le dossier");
    eq(E.validationQueue(db, admin, NOW, { assure: "INCONNU999" }).length, 0, "numéro inconnu : zéro résultat");
    assert(E.validationQueue(db, admin, NOW, { assure: r.numeroAssure }).every((x) => E.clientOf(db, x).type === "M"), "jamais de dossier Entreprise");
    ["VALIDATEUR", "SUP_SECONDAIRE"].forEach((role) => {
      db.accounts.filter((a) => a.role === role && a.active && E.byId(db.clients, a.clientId).type === "M").forEach((a) => {
        const own = E.validationQueue(db, a, NOW);
        if (!own.length) { return; }
        eq(E.validationQueue(db, a, NOW, { assure: own[0].numeroAssure }).map((x) => x.id), own.map((x) => x.id), `${role} : filtre sans effet`);
      });
    });
  });
  test("Numéro d'assuré · écrans : champ au questionnaire Mutuelle / Assurance seulement ; colonne et filtre dans Participants, Entretiens, Validation (Admin Yodan)", (db) => {
    const A = window.APP, S = A.S, saved = { accountId: S.accountId, mode: S.mode, screen: S.screen, params: S.params, part: S.part, ui: { ...S.ui }, logLen: S.db.log.length };
    const app = document.getElementById("app"), sel = document.getElementById("role-select");
    const openPart = (clientId, email) => { sel.value = `participant:${clientId}`; sel.dispatchEvent(new Event("change")); Object.assign(S.part, { step: "profile", email, profile: { ...S.part.profile, consentDonnees: true, consentContact: true, consentAvis: true } }); A.render(); return app.querySelector('input[name="numeroAssure"]'); };
    const has = (sel2) => !!app.querySelector(sel2);
    try {
      assert(openPart("C2", "x@mail.exemple.test"), "Mutuelle Beta : champ présent");
      assert(openPart("C5", "x@sigma.exemple.test"), "Assurance Omega : champ présent");
      assert(!openPart("C1", "x@alpha.exemple.test"), "Alpha (Entreprise) : pas de champ");
      const admin = S.db.accounts.find((a) => a.role === "ADMIN_YODAN" && a.active && !a.mustChange);
      A.loginAs(admin.id);
      const kM = S.db.campaigns.find((k) => k.clientId === "C2" && E.campaignStatus(k, S.now) === "EN_COURS" && !(k.unitIds || []).length);
      const kE = S.db.campaigns.find((k) => k.clientId === "C1" && E.campaignStatus(k, S.now) === "EN_COURS");
      A.go("campaign", { campaignId: kM.id, tab: "parts" });
      assert(has('[data-filter="pf.assure"]') && app.innerText.includes("N° d'assuré"), "Participants Mutuelle : filtre et colonne");
      A.go("campaign", { campaignId: kE.id, tab: "parts" });
      assert(!has('[data-filter="pf.assure"]') && !app.innerText.includes("N° d'assuré"), "Participants Entreprise : ni filtre ni colonne");
      S.ui.psy = { clientId: "C2", campaignId: kM.id }; A.go("interviews");
      assert(has('[data-filter="pf.assure"]'), "Entretiens Mutuelle : filtre");
      S.ui.val = {}; A.go("validation");
      assert(has('[data-filter="val.assure"]'), "Validation Admin Yodan, tous clients : filtre");
      S.ui.val = { clientId: "C1" }; A.render();
      assert(!has('[data-filter="val.assure"]'), "Validation, client Entreprise choisi : pas de filtre");
      const val = S.db.accounts.find((a) => a.role === "VALIDATEUR" && a.active && !a.mustChange && E.byId(S.db.clients, a.clientId).type === "M");
      S.ui.val = {}; A.loginAs(val.id);
      assert(!has('[data-filter="val.assure"]') && !app.innerText.includes("N° d'assuré"), "Médecin-conseil : ni filtre ni numéro");
    } finally { S.db.log.length = saved.logLen; Object.assign(S, { accountId: saved.accountId, mode: saved.mode, part: saved.part, ui: saved.ui }); if (saved.mode === "app") { S.screen = saved.screen; S.params = saved.params; } A.render(); }
  });
  test("Page participant · Mutuelle / Assurance : champ « Région/entreprise », une page par client, choix filtré par l'adresse", (db) => {
    assert(E.profileErrors(db, enCours(db, "C5"), profile(""), "x@mail.exemple.test").some((e) => e.includes("Choisissez votre région/entreprise")), "message « votre région/entreprise »");
    const A = window.APP, S = A.S, saved = { accountId: S.accountId, mode: S.mode, screen: S.screen, params: S.params, part: S.part, ui: { ...S.ui } };
    const app = document.getElementById("app"), sel = document.getElementById("role-select");
    const open = (clientId, email, step = "profile") => {
      sel.value = `participant:${clientId}`; sel.dispatchEvent(new Event("change"));
      Object.assign(S.part, { step, email, profile: { ...S.part.profile, consentDonnees: true, consentContact: true, consentAvis: true } }); A.render();
      return app.innerText;
    };
    try {
      assert(["C1", "C2", "C5"].every((id) => sel.querySelector(`option[value="participant:${id}"]`)), "une entrée participant par client avec une campagne en cours");
      assert(open("C2", "x@mail.exemple.test").includes("Région/entreprise"), "Mutuelle Beta : « Région/entreprise »");
      assert(open("C5", "x@sigma.exemple.test").includes("Région/entreprise"), "Assurance Omega : « Région/entreprise »");
      eq([...app.querySelectorAll('select[name="unitId"] option')].map((o) => o.value).filter(Boolean), ["O1", "O3"], "seules les régions/entreprises qui acceptent l'adresse");
      open("C5", "x@mail.exemple.test");
      assert(app.querySelector('input[readonly][value="Upsilon Conseil (fictif)"]') && app.innerText.includes("Déduite de votre adresse"), "une seule possible : déduite de l'adresse");
      assert(open("C1", "x@alpha.exemple.test").includes("Direction"), "Entreprise : « Direction »");
    } finally { Object.assign(S, { accountId: saved.accountId, mode: saved.mode, part: saved.part, ui: saved.ui }); if (saved.mode === "app") { S.screen = saved.screen; S.params = saved.params; } A.render(); }
  });
  test("E-mail pro par région/entreprise · tableau de saisie et modèle : 3e colonne facultative (Mutuelle seulement), e-mail invalide refusé", () => {
    const ok = E.checkUnitRows([{ nom: "Entreprise Lambda", effectif: "12", emailPro: "RH@Lambda.exemple.test" }, { nom: "Région Sud-Ouest", effectif: "", emailPro: "" }], "M");
    eq(ok, { units: [{ nom: "Entreprise Lambda", effectif: 12, emailPro: "rh@lambda.exemple.test" }, { nom: "Région Sud-Ouest", effectif: null, emailPro: "" }], errors: [] }, "lignes valides");
    eq(E.checkUnitRows([{ nom: "Lambda", effectif: "", emailPro: "pas-un-email" }], "M").errors.length, 1, "e-mail invalide refusé");
    eq(E.checkUnitRows([{ nom: "Production", effectif: "3", emailPro: "rh@x.exemple.test" }], "E").units, [{ nom: "Production", effectif: 3 }], "Entreprise : colonne ignorée");
    const tpl = E.listTemplate("units", "M");
    assert(tpl.split(/\r?\n/)[0].includes("e-mail pro"), "en-tête du modèle Mutuelle");
    const back = E.parseUnitList(tpl, "M");
    eq([back.errors, back.units.length, back.units[1].emailPro], [[], 3, "rh@entreprise2.exemple.test"], "modèle relu sans erreur");
    assert(E.clientErrors({ accounts: [] }, { nom: "X", type: "M", effectif: 10, secteur: "K", tests: ["BSPA"], units: ["A"], id: "C9", unitEmails: { u1: "faux" } }).some((e) => e.includes("invalide")), "e-mail d'une région/entreprise existante vérifié");
  });
  test("E-mail pro par région/entreprise · liste d'une campagne : domaines de la cible", (db) => {
    const row = (email) => [{ nom: "Exemple", prenom: "Camille", email, tel: "07 00 11 22 33" }];
    eq(E.checkInviteeRows(db, "C5", row("a@mail.exemple.test"), ["O1"]).errors.length, 1, "cible Sigma : autre domaine refusé");
    eq(E.checkInviteeRows(db, "C5", row("a@sigma.exemple.test"), ["O1"]).errors, [], "cible Sigma : bon domaine");
    eq(E.checkInviteeRows(db, "C5", row("a@mail.exemple.test"), []).errors, [], "campagne générale ouverte (Upsilon sans domaine)");
    eq(E.checkInviteeRows(db, "C2", row("a@mail.exemple.test"), []).errors, [], "Mutuelle par région : ouverte");
    eq(E.checkInviteeRows(db, "C1", row("a@mail.exemple.test")).errors.length, 1, "Entreprise : domaine du client inchangé");
  });
  test("Campagnes · titulaire du compte : premier participant si coché, e-mail du compte seul, pas de doublon, domaine contrôlé", (db) => {
    const admin = acc(db, "ADMIN_YODAN");
    const base = { nom: "Avec titulaire", test: "BSPA", start: "2026-12-01", end: "2026-12-20", invitees: [{ nom: "Kouassi", prenom: "Awa", email: "awa.k@mail.exemple.test", tel: "07 00 11 22 33" }] };
    const h = E.holderOf(db, "C2");
    eq([h.role, h.email], ["ADMIN_MUTUELLE", "admin.mutuelle@beta.exemple.test"], "Mutuelle : l'Administrateur");
    eq(E.holderOf(db, "C1").role, "SUP_PRINCIPAL", "Entreprise : le superviseur principal");
    const k = E.createCampaign(db, admin, { ...base, clientId: "C2", holder: true }, NOW);
    const inv = db.invitees.filter((i) => i.campaignId === k.id);
    eq(inv.map((i) => [i.email, i.nom, i.tel]), [[h.email, "", ""], ["awa.k@mail.exemple.test", "Kouassi", "07 00 11 22 33"]], "titulaire en premier, sans nom ni téléphone");
    const row = E.participantRows(db, admin, k.id, NOW).find((r) => r.email === h.email);
    assert(row.nom.includes("Titulaire"), "affiché « Titulaire du compte » tant qu'il n'a pas répondu");
    const k2 = E.createCampaign(db, admin, { ...base, nom: "Sans titulaire", clientId: "C2", holder: false }, NOW);
    eq(db.invitees.filter((i) => i.campaignId === k2.id).length, 1, "case décochée : pas de titulaire");
    const k3 = E.createCampaign(db, admin, { ...base, nom: "Titulaire déjà listé", clientId: "C2", holder: true, invitees: [{ nom: "Aka", prenom: "Serge", email: h.email, tel: "07 00 11 22 34" }] }, NOW);
    eq(db.invitees.filter((i) => i.campaignId === k3.id).map((i) => i.nom), ["Aka"], "déjà dans la liste : la ligne de la liste est gardée");
    throws(() => E.createCampaign(db, admin, { ...base, nom: "Cible Sigma", clientId: "C5", holder: true, unitIds: ["O1"], invitees: [{ nom: "Exemple", prenom: "Camille", email: "c@sigma.exemple.test", tel: "07 00 11 22 35" }] }, NOW), "titulaire (admin@omega) hors du domaine de la cible refusé");
  });
  test("Équipe Yodan · création, refus sur soi-même, au moins un compte actif, accès réservé à l'Admin Yodan", (db) => {
    const admins = db.accounts.filter((a) => a.role === "ADMIN_YODAN");
    eq(admins.length, 2, "jeu fictif : deux Admin Yodan nominatifs");
    const [me1, other] = admins;
    throws(() => E.createYodanAdmin(db, acc(db, "PSYCHOLOGUE"), { nom: "X", email: "x@yodan.exemple.test" }, NOW), "un psychologue ne crée pas d'Admin Yodan");
    throws(() => E.createYodanAdmin(db, me1, { nom: "Doublon", email: other.email }, NOW), "e-mail déjà utilisé");
    const n = E.createYodanAdmin(db, me1, { nom: "Nouvelle Personne", email: "Nouvelle.Personne@yodan.exemple.test" }, NOW);
    eq([n.role, n.clientId, n.mustChange, n.email], ["ADMIN_YODAN", null, true, "nouvelle.personne@yodan.exemple.test"], "compte créé, mot de passe temporaire");
    throws(() => E.setYodanAdminActive(db, me1, me1.id, false, NOW), "pas sur son propre compte");
    E.setYodanAdminActive(db, me1, other.id, false, NOW);
    E.setYodanAdminActive(db, me1, n.id, false, NOW);
    eq(db.accounts.filter((a) => a.role === "ADMIN_YODAN" && a.active).map((a) => a.id), [me1.id], "un seul actif restant");
    throws(() => E.setYodanAdminActive(db, n, me1.id, false, NOW), "un compte désactivé n'agit pas");
    E.setYodanAdminActive(db, me1, other.id, true, NOW);
    assert(other.active && db.log.some((l) => l.action.includes("Réactivation de compte (Admin Yodan)")), "réactivation tracée");
    assert(E.canAccess(me1, "team", db) && !E.canAccess(acc(db, "PSYCHOLOGUE"), "team", db) && !E.canAccess(acc(db, "ADMIN_MUTUELLE"), "team", db), "onglet réservé à l'Admin Yodan");
  });
  test("Interface · chaque compte actif ouvre son espace sans erreur et sans débordement horizontal en mobile ; fiche d'entretien et validation aussi", () => {
    const A = window.APP, S = A.S;
    const saved = { accountId: S.accountId, mode: S.mode, screen: S.screen, params: S.params, device: S.device, logLen: S.db.log.length, ui: { ...S.ui } };
    const stage = document.getElementById("stage");
    const wasMobile = stage.classList.contains("is-mobile");
    const app = document.getElementById("app");
    const check = (label) => {
      assert(app.querySelector("h1"), `${label} : pas de titre`);
      assert(app.scrollWidth <= app.clientWidth + 2, `${label} : débordement de ${app.scrollWidth - app.clientWidth} px`);
    };
    try {
      stage.classList.add("is-mobile"); S.device = "mobile";
      S.db.accounts.filter((a) => a.active && !a.mustChange && (!a.clientId || E.byId(S.db.clients, a.clientId).active)).forEach((a) => {
        A.loginAs(a.id); check(a.email);
        if (a.role === "PSYCHOLOGUE") { const row = E.psyRows(S.db, a, S.now)[0]; if (row) { A.go("interview", { responseId: row.responseId }); check(`${a.email} / fiche d'entretien`); } }
        if (a.role === "ADMIN_YODAN") {
          A.go("psychologues"); check("onglet Psychologues");
          A.go("interviews"); check("onglet Entretiens (Admin Yodan)");
          const row = E.psyRows(S.db, a, S.now)[0]; if (row) { A.go("interview", { responseId: row.responseId }); check("fiche d'entretien (Admin Yodan)"); }
          A.go("campaigns", { clientId: "C2" }); check("campagnes avec « Rouvrir » / « Prolonger »");
          A.go("team"); check("onglet Équipe Yodan");
          A.go("clientForm", { clientId: "C2" }); check("fiche Mutuelle (e-mail pro par région/entreprise)");
          A.go("campaignForm", { clientId: "C2" }); check("création de campagne (titulaire)");
        }
        if (a.role === "ASSISTANTE_SOCIALE") { A.go("campaigns"); check(`${a.email} / campagnes`); }
      });
    } finally {
      stage.classList.toggle("is-mobile", wasMobile);
      Object.assign(S, { accountId: saved.accountId, mode: saved.mode, device: saved.device, ui: saved.ui });
      S.db.log.length = saved.logLen;
      if (saved.mode === "app") { S.screen = saved.screen; S.params = saved.params; }
      A.render();
    }
  });

  const ok = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).map((r) => `${r.name} — ${r.err}`);
  console.groupCollapsed(`Tests de cohérence : ${ok} OK / ${failed.length} KO`);
  results.forEach((r) => (r.ok ? console.log("✅", r.name) : console.error("❌", r.name, "—", r.err)));
  console.groupEnd();
  return { ok, ko: failed.length, failed };
}
window.runTests = runTests;
