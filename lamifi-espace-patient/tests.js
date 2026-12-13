/*
 * LAMIFI V2 — Espace patient (maquette) : TESTS DE COHÉRENCE (règles métier).
 * Lancement : index.html?tests=1 (console + encadré du panneau Notes UX), ou window.LAMIFI_TESTS.run().
 * Chaque test part d'un jeu de démonstration neuf (L.seed()) : l'état affiché n'est pas modifié.
 * Une fois la maquette validée, ces règles deviennent les tests automatisés du projet (mêmes noms).
 */
(function (L) {
  "use strict";
  const { H, D, MIN } = L;
  const T = [];
  const test = (name, fn) => T.push([name, fn]);
  const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg || "attendu"} : ${JSON.stringify(b)} ≠ obtenu ${JSON.stringify(a)}`); };
  const ok = (c, msg) => { if (!c) throw new Error(msg || "condition fausse"); };
  const fresh = () => { const s = L.seed(); return { s, a: s.accounts[L.DEMO.email], p: s.accounts[L.DEMO.proche] }; };
  const fill = (n, v) => Array(n).fill(v);
  const futureFree = (s, prId, email, minH) => L.slots(prId, s.now + minH * H, s.now + 21 * D).find((t) => L.slotState(s, prId, t, email, s.now) === "libre");

  /* ---------- Invariants des données de démonstration ---------- */
  test("donnees.quotas_derives_de_l_usage", () => {
    const { s, a } = fresh();
    eq(L.quota(a, "ecoute", s.now), { abonnement: 5, pass: 1, total: 6 }, "écoute");
    eq(L.quota(a, "consultation", s.now).total, 0, "consultation");
    eq(L.quota(a, "test", s.now).total, 2, "tests");
    eq(L.quota(a, "debriefing", s.now).total, 0, "débriefing");
  });
  test("donnees.appels_du_mois_egaux_a_l_usage_abonnement", () => {
    const { s, a } = fresh(), sub = L.subActive(a, s.now), c = L.cycleOf(sub, s.now);
    eq(a.ecoute.appels.filter((x) => x.at >= c.start && x.at < c.end).length, L.subUsed(sub, "ecoute", s.now));
    ok(a.ecoute.appels.length > L.CONFIG.ecoute.parPage, "assez d'appels pour la pagination");
  });
  test("donnees.statuts_rdv_coherents", () => {
    const { s } = fresh();
    s.bookings.forEach((b) => {
      if (b.status === "Terminé") ok(b.endedAt >= b.start && b.history.some((h) => /clôturée/.test(h.text)), "Terminé ⇒ date de fin + clôture praticien");
      if (b.status !== "Terminé") ok(!b.review, "avis uniquement sur une séance terminée");
      if (b.status === "Programmé") ok(b.start > s.now, "Programmé ⇒ dans le futur");
      ok(L.praticien(b.prId).modes.includes(b.mode), "mode proposé par le praticien");
      ok(L.slots(b.prId, b.start, b.start + 1).length === 1, "RDV sur un créneau de l'agenda");
    });
  });
  test("donnees.scores_recalcules_par_les_moteurs", () => {
    const { a } = fresh();
    a.results.forEach((r) => eq(L.test(r.testId).score(r.responses), r.result, r.testId));
  });
  test("donnees.debriefing_cloture_complet", () => {
    const { a } = fresh();
    a.results.filter((r) => r.debrief).forEach((r) => { const d = r.debrief; ok(d.status !== "Clôturé" || (d.cr && d.takenAt >= d.requestedAt && d.closedAt >= d.takenAt), "Clôturé ⇒ prise en charge, clôture, compte rendu"); });
  });

  /* ---------- Moteurs de tests (exactitude et cas limites) ---------- */
  test("moteur.phq9_seuils_et_alerte_item9", () => {
    const P = L.test("phq9");
    eq(P.score(fill(9, 0)).couleur, "green"); eq(P.score([2, 2, 0, 0, 0, 0, 0, 0, 0]).couleur, "green");
    eq(P.score([2, 2, 1, 0, 0, 0, 0, 0, 0]).couleur, "orange"); eq(P.score([3, 3, 3, 1, 0, 0, 0, 0, 0]).couleur, "red");
    eq(P.score(fill(9, 3)).indicateurs[0].niveau, "Symptômes sévères"); eq(P.score(fill(9, 3)).indicateurs[0].brut, 27);
    ok(P.score([0, 0, 0, 0, 0, 0, 0, 0, 1]).alerte, "item 9 > 0 ⇒ alerte"); ok(!P.score([3, 3, 3, 3, 3, 3, 3, 3, 0]).alerte, "item 9 = 0 ⇒ pas d'alerte");
    ok(P.alerteItem(8, 1) && !P.alerteItem(7, 3), "alerte détectée à la réponse de l'item 9 seulement");
  });
  test("moteur.who5_seuils", () => { const W = L.test("who5"); eq([6, 7, 13, 14].map((x) => W.score([Math.min(4, x), Math.min(4, Math.max(0, x - 4)), Math.min(4, Math.max(0, x - 8)), Math.min(4, Math.max(0, x - 12)), Math.max(0, x - 16)]).couleur), ["red", "orange", "orange", "green"]); });
  test("moteur.pss10_items_inverses", () => {
    const P = L.test("pss10");
    eq(P.score(fill(10, 0)).indicateurs[0].brut, 16, "items 4, 6, 7, 9 inversés");
    eq(P.score([4, 4, 4, 0, 4, 0, 0, 4, 0, 4]).indicateurs[0].brut, 40); eq(P.score([0, 0, 0, 4, 0, 4, 4, 0, 4, 0]).couleur, "green");
  });
  test("moteur.had_deux_dimensions", () => {
    const Hd = L.test("had"), r = Hd.score([3, 3, 3, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
    eq([r.indicateurs[0].brut, r.indicateurs[1].brut], [15, 1]); eq([r.indicateurs[0].couleur, r.indicateurs[1].couleur, r.couleur], ["red", "green", "red"]);
    eq(Hd.score([1, 1, 1, 1, 1, 1, 2, 0, 0, 0, 0, 0, 0, 0]).indicateurs[0].couleur, "orange", "8 = quelques signes");
  });
  test("moteur.audit_saut_conditionnel_et_seuil", () => {
    const Au = L.test("audit");
    eq(L.visibleIdx(Au, { 0: 0 }), [0, 8, 9], "« Jamais » ⇒ questions 9 et 10 seulement");
    eq(L.visibleIdx(Au, { 0: 2 }).length, 10);
    ok(Au.score([4, 4, 4, 4, 4, 0, 0, 0, 0, 0]).alerte, "20 ⇒ alerte"); ok(!Au.score([4, 4, 4, 4, 3, 0, 0, 0, 0, 0]).alerte, "19 ⇒ pas d'alerte");
  });
  test("moteur.bspa_profil_et_radar", () => {
    const B = L.test("bspa"), best = fill(5, 5).concat([0, 4, 4, 0], fill(5, 0), fill(5, 5), [0, 0, 0]);
    const rb = B.score(best); eq(rb.couleur, "green"); eq(rb.radar.length, 5); ok(rb.radar.every((x) => x.valeur === 100), "profil idéal = radar plein");
    const worst = fill(5, 0).concat([4, 0, 0, 4], fill(5, 6), fill(5, 1), [2, 2, 2]);
    const rw = B.score(worst); eq(rw.couleur, "red"); ok(rw.alerte, "profil rouge ⇒ fenêtre d'aide");
    eq(B.score([0, 0, 0, 0, 0, 0, 4, 4, 0, 0, 0, 0, 0, 0, 5, 5, 5, 5, 5, 0, 0, 2]).indicateurs[0].niveau, "À prendre en charge", "signal fort + 1 dimension rouge ⇒ rouge");
  });

  /* ---------- Rendez-vous ---------- */
  test("rdv.reservation_abonnement_puis_annulation_48h_restitue", () => {
    const { s, a } = fresh();
    L.advance(s, 9 * D + 2 * H); // nouveau cycle (20/12) : 2 consultations disponibles
    eq(L.quota(a, "consultation", s.now).abonnement, 2);
    const t = futureFree(s, "yao", a.email, 72); ok(L.lockSlot(s, "yao", t, a.email, s.now).ok);
    const r = L.book(s, a, { prId: "yao", start: t, mode: "cabinet", pay: "abonnement" }, s.now); ok(r.ok, r.err);
    eq(r.booking.status, "Programmé", "statut initial"); eq(L.quota(a, "consultation", s.now).abonnement, 1);
    const c = L.cancel(s, a, r.booking, s.now); eq(c.restitution, "abonnement"); eq(L.quota(a, "consultation", s.now).abonnement, 2);
  });
  test("rdv.zero_double_reservation_et_verrou_15min", () => {
    const { s, a, p } = fresh();
    const t = futureFree(s, "diallo", a.email, 30);
    ok(L.lockSlot(s, "diallo", t, a.email, s.now).ok);
    ok(!L.lockSlot(s, "diallo", t, p.email, s.now).ok, "autre patient refusé pendant le verrou");
    L.pay(s, p, { kind: "pass", id: "pass-consultation", qty: 1 }, "momo", s.now);
    ok(!L.book(s, p, { prId: "diallo", start: t, mode: "video", pay: "pass" }, s.now).ok, "réservation concurrente refusée");
    ok(L.book(s, a, { prId: "diallo", start: t, mode: "video", pay: "paiement" }, s.now).ok, "le détenteur du verrou réserve");
    ok(!L.book(s, p, { prId: "diallo", start: t, mode: "video", pay: "pass" }, s.now).ok, "créneau pris ⇒ refus");
    eq(s.bookings.filter((b) => b.start === t && b.prId === "diallo" && L.activeStatus(b.status)).length, 1, "un seul RDV sur le créneau");
  });
  test("rdv.verrou_expire_libere_le_creneau", () => {
    const { s, a } = fresh();
    const t = futureFree(s, "diallo", a.email, 30);
    L.lockSlot(s, "diallo", t, a.email, s.now); L.advance(s, 15 * MIN + 1000);
    ok(!S_has(s, "diallo", t), "verrou purgé");
    const n = a.purchases.length;
    ok(!L.book(s, a, { prId: "diallo", start: t, mode: "video", pay: "paiement" }, s.now).ok, "réservation refusée après expiration du verrou");
    eq(a.purchases.length, n, "aucun paiement débité");
    eq(L.slotState(s, "diallo", t, "autre@exemple.test", s.now), "libre", "créneau à nouveau libre pour les autres");
  });
  function S_has(s, pr, t) { return !!s.locks[L.slotKey(pr, t)]; }
  test("rdv.fenetres_annulation_24_48", () => {
    const { s, a } = fresh();
    const b12 = s.bookings.find((b) => b.prId === "diallo" && L.fmtD(b.start) === "12/12/2026"); // 23 h 30 avant
    const pol = L.cancelPolicy(b12, s.now); eq([pol.zone, pol.restitution, pol.report], ["tardive", false, false]);
    ok(!L.report(s, a, b12, b12.start + D, s.now).ok, "< 24 h : pas de report");
    const b14 = s.bookings.find((b) => L.fmtD(b.start) === "14/12/2026");
    eq(L.cancelPolicy(b14, b14.start - 30 * H).zone, "intermediaire");
    eq(L.cancelPolicy(b14, b14.start - 48 * H).zone, "libre");
  });
  test("rdv.report_dans_les_2_semaines", () => {
    const { s, a } = fresh(), b = s.bookings.find((x) => L.fmtD(x.start) === "14/12/2026");
    const tg = L.reportTargets(s, b, s.now);
    ok(tg.length > 0 && tg.every((t) => t <= b.start + 14 * D && t > s.now), "cibles dans la fenêtre");
    ok(!L.report(s, a, b, b.start + 21 * D, s.now).ok, "au-delà de 2 semaines refusé");
    ok(L.report(s, a, b, tg[0], s.now).ok); eq(b.start, tg[0]);
  });
  test("rdv.rappels_48_24_1_jamais_en_double", () => {
    const { s, a } = fresh(), b = s.bookings.find((x) => L.fmtD(x.start) === "14/12/2026");
    L.advance(s, b.start - s.now - 30 * MIN);
    const n = a.notifs.filter((x) => /Rappel/.test(x.title) && /14 déc/.test(x.body));
    eq(n.length, 3, "48 h, 24 h, 1 h"); eq(b.reminders, { 1: "envoyé", 24: "envoyé", 48: "envoyé" });
  });
  test("rdv.saut_d_horloge_un_seul_rappel", () => {
    const { s, a } = fresh(), b = s.bookings.find((x) => L.fmtD(x.start) === "14/12/2026");
    s.now = b.start - 2 * H; L.tick(s, s.now); // saute 48 h et 24 h d'un coup
    eq(a.notifs.filter((x) => /Rappel/.test(x.title) && /14 déc/.test(x.body)).length, 1);
  });

  /* ---------- Téléconsultation ---------- */
  test("visio.acces_403_tiers_et_ouverture_10min", () => {
    const { s, a, p } = fresh(), b = s.bookings.find((x) => x.mode === "video" && x.status === "Programmé" && L.fmtD(x.start) === "11/12/2026");
    eq(L.joinCheck(s, p.email, b.id, s.now).code, 403, "tiers ⇒ 403");
    eq(L.joinCheck(s, a.email, b.id, b.start - 11 * MIN).code, 425, "trop tôt");
    ok(L.joinCheck(s, a.email, b.id, b.start - 10 * MIN).ok, "ouvert à H-10");
    b.status = "Annulé"; eq(L.joinCheck(s, a.email, b.id, b.start).code, 403, "annulé ⇒ 403");
  });
  test("visio.seul_le_praticien_cloture_puis_un_avis", () => {
    const { s, a } = fresh(), b = s.bookings.find((x) => L.fmtD(x.start) === "11/12/2026");
    L.praticienStart(b, b.start); eq(b.status, "En cours");
    ok(!L.canReview(b), "pas d'avis avant la fin");
    L.praticienEnd(s, b, b.start + 45 * MIN); eq(b.status, "Terminé");
    ok(a.dossier.comptesRendus[0].titre.includes("11/12/2026"), "compte rendu ajouté au dossier");
    ok(L.submitReview(s, b, 5, "", true, s.now).ok); ok(!L.submitReview(s, b, 4, "", true, s.now).ok, "un seul avis par séance");
    const before = L.rating(s, b.prId).n; L.moderate(b, true); eq(L.rating(s, b.prId).n, before + 1, "publié après modération");
  });

  /* ---------- Paiements, abonnements, cadeaux ---------- */
  test("paiement.montant_calcule_par_le_catalogue", () => {
    eq(L.prixOffre({ kind: "pass", id: "pass-ecoute", qty: 999 }), 2000 * 20, "quantité bornée");
    eq(L.prixOffre({ kind: "formule", id: "serenite", periode: "an" }), 306000, "annuel -15 %");
    const { s, a } = fresh(), n = a.purchases.length;
    ok(!L.pay(s, a, { kind: "pass", id: "pass-test", qty: 1 }, "momo", s.now, { issue: "refus" }).ok); eq(a.purchases.length, n, "refus ⇒ aucun achat");
    const r = L.pay(s, a, { kind: "pass", id: "pass-test", qty: 3 }, "momo", s.now); eq(r.purchase.montant, 9000); eq(L.quota(a, "test", s.now).pass, 3);
  });
  test("cadeau.code_8_caracteres_usage_unique", () => {
    const { s, a, p } = fresh();
    const r = L.pay(s, a, { kind: "formule", id: "essentiel", periode: "mois" }, "momo", s.now, { gift: true });
    ok(/^[A-Z2-9]{8}$/.test(r.gift), "8 caractères"); ok(!L.subActive(a, s.now) || L.subActive(a, s.now).formule === "serenite", "l'acheteur ne reçoit pas l'offre");
    ok(L.activateGift(s, p, L.fmtGift(r.gift), s.now).ok); eq(L.subActive(p, s.now).formule, "essentiel");
    ok(!L.activateGift(s, a, r.gift, s.now).ok, "déjà utilisé");
    ok(!JSON.stringify(p).includes(a.email), "aucun lien vers le compte de l'acheteur chez le bénéficiaire");
  });
  test("cadeau.acheteur_peut_activer_son_propre_code", () => {
    const { s, a, p } = fresh(), n = L.quota(a, "test", s.now).pass;
    const r = L.pay(s, a, { kind: "pass", id: "pass-test", qty: 2 }, "momo", s.now, { gift: true });
    eq(L.quota(a, "test", s.now).pass, n, "rien n'est crédité à l'achat");
    ok(L.activateGift(s, a, L.fmtGift(r.gift), s.now).ok, "l'acheteur active son propre code");
    eq(L.quota(a, "test", s.now).pass, n + 2, "crédité une seule fois, à l'activation");
    ok(!L.activateGift(s, p, r.gift, s.now).ok, "le code n'est plus utilisable par un proche");
  });
  test("abonnement.renouvellement_auto_et_rappel_J7_unique", () => {
    const { s, a } = fresh(), sub = L.subActive(a, s.now), end = sub.periodEnd, n = a.purchases.length;
    L.advance(s, end - s.now + H);
    eq(sub.periodEnd, L.addMonths(end, 1), "nouvelle période"); eq(a.purchases.length, n + 1, "un paiement de renouvellement");
    eq(a.notifs.filter((x) => x.title === "Abonnement : J-7").length, 1); eq(a.notifs.filter((x) => x.title === "Abonnement : J-1").length, 1);
  });
  test("abonnement.resilie_droits_jusqu_a_echeance", () => {
    const { s, a } = fresh(), sub = L.subActive(a, s.now);
    L.resilier(s, a, sub, "", s.now); ok(L.subActive(a, s.now) === sub, "droits conservés");
    L.advance(s, sub.periodEnd - s.now + H); eq(sub.status, "expiree"); ok(!L.subActive(a, s.now), "plus d'abonnement après l'échéance");
  });

  /* ---------- Tests psychométriques ---------- */
  test("passation.profil_requis_credit_reserve_et_restitue", () => {
    const { s, a, p } = fresh();
    ok(!L.startPassation(s, p, "had", "pass", s.now).ok, "profil incomplet ⇒ refus");
    ok(L.startPassation(s, a, "had", "abonnement", s.now).ok); eq(L.quota(a, "test", s.now).abonnement, 1, "crédit réservé");
    ok(L.startPassation(s, a, "had", "abonnement", s.now).resumed, "une seule passation en cours par test");
    L.abandon(s, a, "had", s.now); eq(L.quota(a, "test", s.now).abonnement, 2, "abandon ⇒ restitution");
  });
  test("passation.expiration_24h_restitue", () => {
    const { s, a } = fresh();
    L.startPassation(s, a, "phq9", "abonnement", s.now); L.answer(a, "phq9", 0, 1, s.now);
    L.advance(s, 24 * H + 30 * MIN); ok(!a.passations.phq9, "expirée"); eq(L.quota(a, "test", s.now).abonnement, 2);
  });
  test("passation.derniere_reponse_horodatee_fait_foi", () => {
    const { s, a } = fresh();
    L.startPassation(s, a, "who5", "abonnement", s.now);
    L.answer(a, "who5", 0, 4, s.now + 2000, "mobile"); L.answer(a, "who5", 0, 1, s.now + 1000, "web"); // réponse plus ancienne synchronisée en retard
    eq(a.passations.who5.responses[0].v, 4);
  });
  test("passation.hors_ligne_puis_synchronisation", () => {
    const { s, a } = fresh(); s.online = false;
    L.startPassation(s, a, "who5", "abonnement", s.now); [3, 3, 3, 3, 3].forEach((v, i) => L.answer(a, "who5", i, v, s.now));
    const r = L.finish(s, a, "who5", s.now); ok(r.res.pendingSync, "en attente"); eq(L.history(a, "who5").length, 2, "non compté avant synchro");
    s.online = true; eq(L.sync(s, a, s.now), 1); eq(L.history(a, "who5").length, 3);
  });
  test("passation.campagne_sans_decompte", () => {
    const { s, a } = fresh();
    ok(L.startPassation(s, a, "pss10", "campagne", s.now).ok); eq(L.quota(a, "test", s.now).total, 2, "aucun crédit utilisé");
    fill(10, 2).forEach((v, i) => L.answer(a, "pss10", i, v, s.now)); L.finish(s, a, "pss10", s.now);
    ok(a.campagnes[0].done, "invitation consommée"); ok(!L.startPassation(s, a, "pss10", "campagne", s.now).ok, "invitation non réutilisable");
  });
  test("debriefing.paiement_delai_24h_et_trace", () => {
    const { s, a } = fresh(), res = a.results.find((r) => r.testId === "phq9" && !r.debrief);
    const r = L.requestDebrief(s, a, res.id, "paiement", s.now, { moyen: "momo" }); ok(r.ok);
    eq(r.debrief.dueAt - r.debrief.requestedAt, 24 * H); eq(a.purchases[0].montant, 10000);
    ok(!L.requestDebrief(s, a, res.id, "paiement", s.now).ok, "un seul débriefing par résultat");
    L.debriefTake(s, a, res, s.now); ok(a.dossier.acces[0].qui === L.CONSULTANTE, "lecture tracée");
  });

  /* ---------- Dossier, centre d'écoute, support, compte ---------- */
  test("dossier.consentement_et_acces_admin_traces", () => {
    const { s, a } = fresh(), n = a.dossier.acces.length;
    ok(!L.praticienOpens(s, a, "bamba", s.now), "consentement retiré ⇒ refus"); ok(L.praticienOpens(s, a, "yao", s.now));
    L.setConsent(s, a, "yao", "revoque", s.now); ok(!L.praticienOpens(s, a, "yao", s.now), "révocation immédiate");
    L.adminOpens(s, a, "Contrôle", s.now); eq(a.dossier.acces.length, n + 4, "chaque tentative est tracée"); ok(a.dossier.acces[0].motif, "motif admin");
  });
  test("ecoute.deux_numeros_max_format_et_horaires", () => {
    const { s, a } = fresh();
    ok(!L.addNumero(a, "0700000000", "", s.now).ok, "format E.164 exigé");
    ok(L.addNumero(a, "+225 05 00 00 00 07", "Bureau", s.now).ok); ok(!L.addNumero(a, "+2250100000008", "", s.now).ok, "3e numéro refusé");
    ok(!L.simulateCall(s, a, "+2250100000099", 5, s.now).ok, "numéro non autorisé");
    ok(!L.simulateCall(s, a, "+2250700000001", 5, L.dayStart(s.now) + 19 * H).ok, "hors horaires");
    const q = L.quota(a, "ecoute", s.now).total; ok(L.simulateCall(s, a, "+2250700000001", 5, L.dayStart(s.now) + 10 * H).ok); eq(L.quota(a, "ecoute", L.dayStart(s.now) + 10 * H).total, q - 1);
  });
  test("support.pas_de_reponse_sur_ticket_ferme", () => {
    const { a } = fresh(), t = a.tickets.find((x) => x.status === "Fermé");
    ok(!L.replyTicket(a, t, "Bonjour", null, Date.now()).ok); L.reopenTicket(t, Date.now()); ok(L.replyTicket(a, t, "Bonjour", null, Date.now()).ok);
  });
  test("compte.blocage_5_echecs_et_reset_revoque_sessions", () => {
    const { s, a } = fresh(), t0 = Date.now();
    for (let i = 0; i < 5; i++) L.login(s, a.email, "mauvais", t0);
    ok(!L.login(s, a.email, L.DEMO.pwd, t0 + 60e3).ok, "bloqué même avec le bon mot de passe");
    ok(L.login(s, a.email, L.DEMO.pwd, t0 + 16 * 60e3).ok, "débloqué après 15 min");
    L.resetPassword(s, a, "Nouveau2027", s.now); eq(a.devices.length, 1, "autres sessions révoquées"); ok(a.pwd !== "Nouveau2027", "jamais en clair");
  });
  test("compte.changement_mot_de_passe", () => {
    const { s, a: a } = fresh(), nb = a.devices.length, out = s.outbox.length;
    ok(nb > 1, "jeu de démo : plusieurs appareils connectés");
    ok(!L.changePassword(s, a, "faux", "Nouveau2027", "Nouveau2027", s.now).ok, "mot de passe actuel exigé");
    ok(!L.changePassword(s, a, L.DEMO.pwd, "court1", "court1", s.now).ok, "règles appliquées (8 caractères)");
    ok(!L.changePassword(s, a, L.DEMO.pwd, "sanschiffre", "sanschiffre", s.now).ok, "règles appliquées (chiffre)");
    ok(!L.changePassword(s, a, L.DEMO.pwd, "Nouveau2027", "Nouveau2028", s.now).ok, "confirmation identique exigée");
    ok(!L.changePassword(s, a, L.DEMO.pwd, L.DEMO.pwd, L.DEMO.pwd, s.now).ok, "nouveau ≠ actuel");
    eq(a.devices.length, nb, "un échec ne révoque rien");
    const bio = a.biometric, r = L.changePassword(s, a, L.DEMO.pwd, "Nouveau2027", "Nouveau2027", s.now);
    ok(r.ok, "changement accepté"); eq(r.revoked, nb - 1, "nombre d'appareils révoqués");
    ok(a.devices.length === 1 && a.devices[0].current, "seul cet appareil reste connecté");
    ok(a.pwd !== "Nouveau2027" && !JSON.stringify(s).includes("Nouveau2027"), "jamais stocké en clair");
    eq(a.biometric, bio, "biométrie de cet appareil conservée");
    ok(a.pwdChangedAt === s.now, "date de changement enregistrée");
    const msgs = s.outbox.slice(0, s.outbox.length - out);
    ok(msgs.some((m) => m.channel === "email" && /mot de passe a été modifié/.test(m.subject)), "e-mail de confirmation envoyé");
    ok(!msgs.some((m) => /Nouveau2027|Demo2026/.test(m.subject + m.body)), "aucun mot de passe dans les messages");
    ok(!L.login(s, a.email, L.DEMO.pwd, Date.now()).ok && L.login(s, a.email, "Nouveau2027", Date.now()).ok, "ancien refusé, nouveau accepté");
  });
  test("compte.suppression_anonymise", () => {
    const { s, a } = fresh();
    ok(!L.deleteAccount(s, a, "faux", s.now).ok, "mot de passe exigé");
    ok(L.deleteAccount(s, a, L.DEMO.pwd, s.now).ok);
    ok(!s.accounts[L.DEMO.email] && !JSON.stringify(s.bookings).includes(L.DEMO.email), "plus aucune trace de l'identité");
    ok(!s.bookings.some((b) => b.patient.startsWith("anonyme-") && b.status === "Programmé"), "RDV futurs annulés");
  });

  /* ---------- Visibilité / confidentialité ---------- */
  test("confidentialite.aucune_donnee_de_sante_hors_application", () => {
    const { s, a } = fresh();
    L.advance(s, 4 * D); // rappels, renouvellement, avis…
    const res = a.results.find((r) => r.testId === "phq9" && !r.debrief); L.requestDebrief(s, a, res.id, "paiement", s.now, { moyen: "momo" }); L.debriefTake(s, a, res, s.now); L.debriefClose(s, a, res, s.now);
    const banned = /PHQ|WHO-?5|PSS|HAD|AUDIT|BSPA|dépress|anxi|alcool|score|psych|Yao|Diallo|Bamba|N'Guessan|Touré|Mensah/i;
    const leaks = s.outbox.filter((m) => m.channel !== "email" || !/code de vérification/.test(m.body)).filter((m) => banned.test((m.subject || "") + " " + (m.channel === "email" ? m.subject : m.body)));
    eq(leaks.map((m) => m.channel + ": " + (m.subject || m.body)), [], "push / SMS / WhatsApp / objets d'e-mail neutres");
  });
  test("confidentialite.heures_de_silence_respectees", () => {
    const { s, a } = fresh(), at = L.dayStart(s.now) + 23 * H, n = s.outbox.length;
    L.notify(s, a, { type: "rdv", title: "x", body: "x", lock: "LAMIFI : test." }, at);
    ok(s.outbox.slice(0, s.outbox.length - n).every((m) => m.channel === "email"), "seul l'e-mail part pendant le silence");
    ok(s.queue.length >= 2, "push + SMS en file"); L.flushQueue(s, L.dayStart(s.now) + D + 7 * H); eq(s.queue.length, 0); ok(s.outbox.some((m) => m.deferred), "envoyés à la fin du silence");
  });
  test("horsligne.paiement_refuse_sans_debit", () => {
    const { s, a } = fresh(); s.online = false;
    const avant = a.purchases.length;
    ok(!L.pay(s, a, { kind: "pass", id: "pass-test", qty: 1 }, "momo", s.now, { issue: "ok" }).ok, "achat refusé");
    ok(!L.pay(s, a, { kind: "formule", id: "serenite", periode: "mois" }, "momo", s.now, { issue: "ok", gift: true }).ok, "cadeau refusé");
    eq(a.purchases.length, avant, "aucun achat enregistré");
  });
  test("horsligne.reservation_debriefing_cadeau_refuses", () => {
    const { s, a } = fresh(); s.online = false;
    const p = L.PRATICIENS[0], t = L.nextFree(s, p.id, a.email, s.now);
    ok(!L.lockSlot(s, p.id, t, a.email, s.now).ok, "verrou de créneau refusé");
    ok(!L.book(s, a, { prId: p.id, start: t, mode: p.modes[0], pay: "paiement" }, s.now, { issue: "ok" }).ok, "réservation refusée");
    const res = a.results.find((r) => !r.debrief && !r.pendingSync);
    ok(!L.requestDebrief(s, a, res.id, "paiement", s.now, { issue: "ok" }).ok, "débriefing refusé");
    ok(!L.activateGift(s, a, L.DEMO.giftCode, s.now).ok, "code cadeau refusé");
  });
  test("horsligne.tests_et_appels_restent_possibles", () => {
    const { s, a } = fresh(); s.online = false;
    const id = L.CONFIG.testsGratuits[0];
    ok(L.startPassation(s, a, id, null, s.now).ok, "test démarré hors ligne");
    remplir(a, id, s);
    const r = L.finish(s, a, id, s.now); ok(r.ok && r.res.pendingSync, "résultat à synchroniser");
    const num = a.ecoute.numeros[0];
    s.now = L.dayStart(s.now) + 10 * L.H;
    ok(L.simulateCall(s, a, num.e164, 10, s.now).ok, "appel au centre d'écoute possible");
    ok(L.URGENCES.some((u) => u.national), "numéros d'urgence disponibles localement");
  });
  test("coherence.tuiles_credits_egales_aux_parties", () => {
    const { s, a } = fresh();
    L.SERVICE_ORDER.forEach((k) => { const q = L.quota(a, k, s.now); eq(q.total, q.abonnement + q.pass, k); });
  });
  const remplir = (a, id, s) => { const t = L.test(id), p = a.passations[id]; while (!L.passComplete(t, p)) { const i = L.visibleIdx(t, L.respMap(p)).find((k) => p.responses[k] === undefined); L.answer(a, id, i, 0, s.now, "pc"); } };
  test("tests.gratuits_sans_credit_ni_paiement", () => {
    const { s, a } = fresh();
    a.subs = []; a.passes = []; // plus aucun crédit test
    eq(L.quota(a, "test", s.now).total, 0, "aucun crédit");
    L.CONFIG.testsGratuits.forEach((id) => {
      const r = L.startPassation(s, a, id, null, s.now); ok(r.ok, "démarrage gratuit " + id);
      eq(r.pass.ref.source, "gratuit", "source gratuit"); remplir(a, id, s);
      ok(L.finish(s, a, id, s.now).ok, "résultat " + id);
    });
    eq(a.purchases.filter((x) => x.at === s.now).length, 0, "aucun achat créé");
  });
  test("tests.payant_refuse_sans_credit", () => {
    const { s, a } = fresh();
    a.subs = []; a.passes = [];
    const payant = L.TESTS.find((t) => !L.estGratuit(t.id));
    ok(!L.startPassation(s, a, payant.id, null, s.now).ok, "test payant refusé sans crédit");
  });
  test("tests.abandon_gratuit_ne_cree_pas_de_credit", () => {
    const { s, a } = fresh();
    const avant = L.quota(a, "test", s.now).total;
    L.startPassation(s, a, L.CONFIG.testsGratuits[0], null, s.now);
    eq(L.quota(a, "test", s.now).total, avant, "aucun crédit consommé");
    L.abandon(s, a, L.CONFIG.testsGratuits[0], s.now);
    eq(L.quota(a, "test", s.now).total, avant, "aucun crédit ajouté");
  });

  /* ---------- Bouton « rejoindre » et rappel de confidentialité (12/12/2026) ---------- */
  test("visio.bouton_gris_puis_vert_10_min_avant", () => {
    const { s } = fresh(), b = s.bookings.find((x) => x.mode === "video" && x.status === "Programmé" && x.start > s.now + 15 * MIN);
    ok(!L.canJoin(b, b.start - 11 * MIN), "11 min avant : fermé"); ok(L.canJoin(b, b.start - 10 * MIN), "10 min avant : ouvert");
    if (!window.APP || !window.APP.joinBtn) return; // rendu du bouton : vérifié dans le navigateur
    const off = window.APP.joinBtn(b, L.canJoin(b, b.start - 11 * MIN)), on = window.APP.joinBtn(b, L.canJoin(b, b.start - 10 * MIN));
    ok(/join off/.test(off) && /disabled/.test(off) && /class="ic/.test(off), "gris, inactif, avec caméra");
    ok(/join on/.test(on) && !/disabled/.test(on) && /class="ic/.test(on) && /join-ask/.test(on), "vert, actif, avec caméra, passe par le rappel");
  });
  test("visio.rappel_de_confidentialite_avant_d_entrer", () => {
    if (!window.APP || !window.APP.act["join-ask"]) return;
    ok(/confidentielle/.test(window.APP.CONFIDENTIALITE) && /informations personnelles/.test(window.APP.CONFIDENTIALITE), "texte du rappel");
  });

  /* ---------- Date et heure personnalisées (tiroir « Maquette ») ---------- */
  test("temps.saut_date_bornes", () => {
    const { s } = fresh();
    ok(!L.planSaut(s.now, L.START - MIN).ok, "pas avant le début de la démo");
    ok(L.planSaut(s.now, L.START + L.SAUT_MAX_JOURS * D).ok, "borne haute incluse");
    ok(!L.planSaut(s.now, L.START + L.SAUT_MAX_JOURS * D + MIN).ok, "au-delà refusé");
    ok(!L.planSaut(s.now, NaN).ok, "saisie invalide");
  });
  test("temps.saut_avant_fait_passer_le_temps", () => {
    const { s } = fresh(), t = s.now + 3 * D + 17 * MIN;
    const r = L.sauterA(s, t, L.seed);
    eq(r.mode, "avance"); ok(r.state === s, "même jeu de données"); eq(s.now, t, "heure exacte, à la minute");
  });
  test("temps.saut_arriere_regenere_sans_incoherence", () => {
    const { s } = fresh(), email = s.session && s.session.email;
    L.setNow(s, s.now + 10 * D); const t = L.START + 2 * D + 30 * MIN;
    const r = L.sauterA(s, t, L.seed);
    eq(r.mode, "retour"); ok(r.state !== s, "données régénérées"); eq(r.state.now, t);
    eq(r.state.session ? r.state.session.email : undefined, email || undefined, "même compte connecté");
    const witness = L.seed(); L.setNow(witness, t);
    eq(r.state.bookings.map((b) => b.status), witness.bookings.map((b) => b.status), "identique à une démo qui aurait avancé jusqu'à cette date");
  });

  /* ---------- Exécution ---------- */
  const run = () => {
    const out = T.map(([name, fn]) => { try { fn(); return { name, ok: true }; } catch (e) { return { name, ok: false, err: e.message }; } });
    const ko = out.filter((r) => !r.ok);
    console.groupCollapsed(`[LAMIFI] Tests de cohérence : ${out.length - ko.length} OK / ${ko.length} KO`);
    out.forEach((r) => (r.ok ? console.log("✓ " + r.name) : console.error("✕ " + r.name + " — " + r.err)));
    console.groupEnd();
    window.LAMIFI_TESTS.last = { ok: out.length - ko.length, ko: ko.length, details: out };
    if (window.APP && window.APP.renderSim) window.APP.renderSim();
    return { ok: out.length - ko.length, ko: ko.length, details: out };
  };
  window.LAMIFI_TESTS = { run, list: () => T.map((t) => t[0]) };
  if (/[?&]tests=1/.test(location.search)) document.addEventListener("DOMContentLoaded", () => setTimeout(run, 50));
})(window.LAMIFI);
