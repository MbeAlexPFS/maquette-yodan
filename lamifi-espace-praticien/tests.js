/*
 * LAMIFI V2 — Espace praticien (maquette) : TESTS DE COHÉRENCE (règles métier).
 * Lancement : index.html?tests=1 (console + tiroir « Maquette »), ou window.LAMIFI_TESTS.run().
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
  const fresh = () => { const s = L.seed(); return { s, yao: s.accounts[L.DEMO.yao], ngu: s.accounts[L.DEMO.nguessan], kou: s.accounts[L.DEMO.kouassi] }; };
  const freeSlot = (s, prId, minH) => s.slots.filter((x) => x.prId === prId && x.start > s.now + (minH || 0) * H && L.slotState(s, x) === "libre").sort((a, b) => a.start - b.start)[0];
  const at = (iso) => Date.parse(iso + "Z");

  test("compte.changement_mot_de_passe", () => {
    const { s, ngu: a } = fresh(), nb = a.devices.length, out = s.outbox.length;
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
    ok(!L.login(s, a.email, L.DEMO.pwd).ok && L.login(s, a.email, "Nouveau2027").ok, "ancien refusé, nouveau accepté");
  });
  test("compte.biometrie_praticien", () => {
    const { s, yao, ngu } = fresh();
    eq(L.bioAccount(s), ngu, "jeu de démo : biométrie activée pour Dr N'Guessan (iPhone)");
    ok(!yao.biometric && !L.loginBio(s, yao).ok, "non activée ⇒ connexion biométrique refusée");
    L.setBiometric(yao, true, s.now + 1); eq(L.bioAccount(s), yao, "dernier compte activé sur l'appareil");
    s.session = null; ok(L.loginBio(s, yao).ok && s.session.email === yao.email, "connexion biométrique ouvre la session");
    L.setBiometric(yao, false, s.now); ok(!yao.biometric && yao.bioAt === null && !L.loginBio(s, yao).ok, "désactivation immédiate");
    ngu.deleted = true; eq(L.bioAccount(s), null, "compte supprimé ⇒ plus de biométrie");
    const n = L.newPraticien({ prenom: "A", nom: "B", email: "bio@exemple.test", tel: "+2250700000997", specialite: "Psychothérapeute", licence: "CI-PSY-09997", pwd: "Demo2026!" }, s.now);
    ok(n.biometric === false, "désactivée par défaut à l'inscription");
  });

  /* ---------- Invariants des données de démonstration ---------- */
  test("donnees.statuts_atteints_par_la_machine_a_etats", () => {
    const { s } = fresh();
    s.bookings.forEach((b) => {
      ok(L.STATUTS.includes(b.status), "statut connu : " + b.status);
      if (b.status === "Terminé" && b.mode === "video") ok(b.history.some((h) => /démarrée/.test(h.text)), "vidéo terminée ⇒ passée par « En cours »");
      if (["Annulé", "Refusé", "Expiré"].includes(b.status)) ok(b.recredit && (b.status === "Expiré" || b.motifFin), "annulé/refusé ⇒ motif + recrédit");
      if (b.status === "Confirmé") ok(b.start + b.dur * MIN > s.now - 2 * H, "pas de RDV « Confirmé » laissé dans le passé");
    });
  });
  test("donnees.creneaux_sans_chevauchement_ni_doublon", () => {
    const { s } = fresh();
    ["yao", "nguessan"].forEach((pr) => { const l = s.slots.filter((x) => x.prId === pr).sort((a, b) => a.start - b.start); for (let i = 1; i < l.length; i++) ok(l[i].start >= l[i - 1].start + l[i - 1].dur * MIN, "chevauchement " + pr + " " + L.fmtDT(l[i].start)); });
  });
  test("donnees.un_rdv_actif_par_creneau_et_meme_horaire", () => {
    const { s } = fresh(), seen = {};
    s.bookings.filter((b) => L.isActive(b.status)).forEach((b) => { const sl = s.slots.find((x) => x.id === b.slotId); ok(sl && sl.start === b.start && sl.prId === b.prId, "créneau cohérent"); ok(!seen[b.slotId], "un seul RDV actif par créneau"); seen[b.slotId] = 1; });
  });
  test("donnees.kpi_identiques_tableau_de_bord_et_listes", () => {
    const { s, yao } = fresh(), d0 = L.dayStart(s.now);
    const today = L.myBookings(s, "yao").filter((b) => b.start >= d0 && b.start < d0 + D && b.status === "Confirmé");
    eq(today.length, 3, "3 séances aujourd'hui pour Dr Yao");
    eq(L.mesPatients(s, "yao").length, 5, "patients suivis (Paul : seul RDV annulé ⇒ exclu)");
    eq(L.avisStats(s, "yao"), { n: 4, moyenne: 4.5 }, "note = moyenne des seuls avis approuvés");
    ok(L.publication(s, yao, s.now).ok, "Dr Yao publié");
  });

  /* ---------- Compte, agrément, publication ---------- */
  test("compte.non_valide_ni_agenda_ni_dossiers", () => {
    const { s, kou } = fresh();
    ok(!L.canWork(kou), "en attente ⇒ bloqué");
    eq(L.openDossier(s, kou, "pat-aicha", s.now).code, 403);
    ok(!L.publication(s, kou, s.now).ok, "non publié");
    L.validate(s, kou, s.now); ok(L.canWork(kou) && /^PRA-2026-\d{5}$/.test(kou.idMetier), "validé ⇒ identifiant métier");
  });
  test("compte.inscription_unicite_et_formats", () => {
    const { s } = fresh(), base = { prenom: "A", nom: "B", email: "nouveau@exemple.test", tel: "+2250700000999", specialite: "Psychothérapeute", licence: "CI-PSY-09999", dateObtention: "2023-06-30", pwd: "Demo2026!" };
    eq(Object.keys(L.registerCheck(s, base)), [], "valide");
    ok(L.registerCheck(s, Object.assign({}, base, { email: L.DEMO.yao })).email, "e-mail déjà pris");
    ok(L.registerCheck(s, Object.assign({}, base, { licence: "CI-PSY-04512" })).licence, "licence déjà prise");
    ok(L.registerCheck(s, Object.assign({}, base, { licence: "123" })).licence, "format de licence");
    ok(!L.register(s, base, { cv: { status: "ok" } }, s.now).ok, "diplôme manquant ⇒ refus");
    const r = L.register(s, base, { cv: { name: "cv.pdf", status: "ok" }, diplome: { name: "d.pdf", status: "ok" } }, s.now);
    ok(r.ok && r.acc.statut === "en_attente", "inscription ⇒ en attente");
  });
  test("compte.pieces_format_et_taille", () => {
    ok(L.checkPiece("cv.docx", 3, "cv").ok); ok(!L.checkPiece("cv.jpg", 1, "cv").ok, "jpg refusé pour un CV");
    ok(!L.checkPiece("d.pdf", 10.5, "cv").ok, "> 10 Mo"); ok(L.checkPiece("d.pdf", 10, "cv").ok, "10 Mo pile accepté");
  });
  test("compte.modif_licence_ou_specialite_repasse_a_verifier", () => {
    const { s, yao } = fresh();
    L.updateProfile(yao, { bio: "Nouvelle bio" }); eq(yao.statut, "actif", "bio seule : reste actif");
    L.updateProfile(yao, { specialite: "Psychothérapeute" }); eq(yao.statut, "a_verifier");
    ok(!L.publication(s, yao, s.now).ok, "retiré de l'annuaire"); ok(L.canWork(yao), "rendez-vous maintenus (hypothèse)");
  });
  test("compte.publication_exige_honoraires_et_creneau_libre", () => {
    const { s, yao } = fresh();
    yao.honoraires = { cabinet: 0, video: 0 }; ok(L.publication(s, yao, s.now).manque.includes("Honoraires à saisir"));
    ok(!L.setHonoraires(yao, 0, 0).ok, "au moins un honoraire"); L.setHonoraires(yao, 20000, 0);
    L.bulk(s, yao, s.now, s.now + 400 * D, "supprimer"); ok(L.publication(s, yao, s.now).manque.includes("Aucun créneau libre à venir"));
  });

  /* ---------- Agenda ---------- */
  test("agenda.duree_5_a_120_et_fin_apres_debut", () => {
    const b = Object.assign({}, L.CONFIG.semaineDefaut);
    eq(L.checkSemaine(b), []); ok(L.checkSemaine(Object.assign({}, b, { duree: 4 })).length); ok(L.checkSemaine(Object.assign({}, b, { duree: 121 })).length);
    ok(!L.checkSemaine(Object.assign({}, b, { duree: 5 })).length, "5 min accepté"); ok(!L.checkSemaine(Object.assign({}, b, { duree: 120, debut: 8, fin: 17 })).length, "120 min accepté");
    ok(L.checkSemaine(Object.assign({}, b, { debut: 17, fin: 9 })).length, "fin avant début"); ok(L.checkSemaine(Object.assign({}, b, { jours: [] })).length, "aucun jour");
  });
  test("agenda.generation_sans_doublon_ni_chevauchement", () => {
    const { s, ngu } = fresh(), avant = s.slots.length;
    const r1 = L.generate(s, ngu, 12, s.now), r2 = L.generate(s, ngu, 12, s.now);
    ok(r1.created > 0, "nouvelles semaines créées"); eq(r2.created, 0, "2e génération : rien de nouveau");
    ok(s.slots.length === avant + r1.created);
    ngu.semaine.duree = 45; const r3 = L.generate(s, ngu, 12, s.now);
    const l = s.slots.filter((x) => x.prId === "nguessan").sort((a, b) => a.start - b.start); for (let i = 1; i < l.length; i++) ok(l[i].start >= l[i - 1].start + l[i - 1].dur * MIN, "aucun chevauchement après changement de durée");
    void r3;
  });
  test("agenda.generation_respecte_pause_jours_et_passe", () => {
    const { s, yao } = fresh(); s.slots = s.slots.filter((x) => x.prId !== "yao" || L.bookingOfSlot(s, x.id));
    yao.semaine = Object.assign({}, L.CONFIG.semaineDefaut, { duree: 30 }); L.generate(s, yao, 4, s.now);
    const mine = s.slots.filter((x) => x.prId === "yao" && !L.bookingOfSlot(s, x.id));
    ok(mine.every((x) => x.start > s.now), "rien dans le passé"); ok(mine.every((x) => [1, 2, 3, 4, 5].includes(L.dow(x.start))), "jours travaillés seulement");
    ok(mine.every((x) => { const h = L.hourOf(x.start); return h < 12 || h >= 13; }), "pause 12h–13h respectée");
  });
  test("agenda.blocage_en_masse_ne_touche_jamais_un_reserve", () => {
    const { s, yao } = fresh(), b = s.bookings.find((x) => x.prId === "yao" && x.patientId === "pat-ibrahim");
    const r = L.bulk(s, yao, L.dayStart(b.start), L.dayStart(b.start) + D, "supprimer");
    ok(r.proteges >= 1, "réservé protégé"); ok(s.slots.some((x) => x.id === b.slotId), "créneau réservé toujours là");
    eq(L.setSlot(s, yao, b.slotId, "bloquer").code, 409, "blocage unitaire d'un réservé refusé");
  });
  test("agenda.conge_bloque_les_libres_et_previent_les_patients", () => {
    const { s, yao } = fresh(), out = s.outbox.length, avant = s.bookings.map((x) => x.status).join();
    const r = L.conge(s, yao, at("2026-12-14T00:00:00"), at("2026-12-17T00:00:00"), "Formation", s.now);
    eq(r.impactes, 4, "2 RDV confirmés (Ibrahim 14/12, Aïcha 16/12) + 2 demandes en attente"); ok(r.bloques > 0);
    eq(s.bookings.map((x) => x.status).join(), avant, "aucun statut modifié par le congé");
    ok(s.slots.filter((x) => x.prId === "yao" && x.start >= at("2026-12-14T00:00:00") && x.start < at("2026-12-17T00:00:00")).every((x) => L.slotState(s, x) !== "libre"), "plus aucun libre");
    ok(s.outbox.length > out && s.outbox.slice(0, s.outbox.length - out).every((m) => m.who === "patient"), "patients prévenus");
  });
  test("agenda.creneau_d_une_seance_passee_reste_occupe", () => {
    const { s } = fresh();
    s.bookings.filter((b) => ["Terminé", "Absent"].includes(b.status)).forEach((b) => { const sl = s.slots.find((x) => x.id === b.slotId); eq(L.slotState(s, sl), "reserve", "séance du " + L.fmtD(b.start)); eq(L.bookingShownOfSlot(s, sl.id).id, b.id); });
    const ann = s.bookings.find((b) => b.status === "Annulé"); ok(!L.bookingShownOfSlot(s, ann.slotId) || L.bookingShownOfSlot(s, ann.slotId).id !== ann.id, "annulé : créneau rendu");
  });
  test("agenda.alerte_agenda_vide_une_seule_fois", () => {
    const { s, yao } = fresh();
    L.bulk(s, yao, s.now, s.now + 400 * D, "bloquer"); L.tick(s, s.now); L.tick(s, s.now + MIN);
    eq(yao.notifs.filter((n) => n.title === "Agenda vide").length, 1);
  });

  /* ---------- Rendez-vous ---------- */
  test("rdv.transitions_hors_machine_a_etats_409", () => {
    const { s, yao } = fresh(), b = s.bookings.find((x) => x.prId === "yao" && x.status === "Terminé");
    eq(L.transition(s, yao, b, "Confirmé", s.now).code, 409); eq(L.transition(s, yao, b, "Annulé", s.now, { motif: "x" }).code, 409);
    const c = s.bookings.find((x) => x.prId === "yao" && x.patientId === "pat-ibrahim");
    eq(L.transition(s, yao, c, "Terminé", s.now).code, 409, "cabinet : pas « Terminé » avant l'heure");
    const v = s.bookings.find((x) => x.prId === "yao" && x.patientId === "pat-aicha" && x.status === "Confirmé");
    eq(L.transition(s, yao, v, "Terminé", v.start + 5 * MIN).code, 409, "vidéo : « Terminé » seulement depuis la salle");
  });
  test("rdv.praticien_ne_touche_jamais_le_rdv_d_un_autre_403", () => {
    const { s, yao } = fresh(), b = s.bookings.find((x) => x.prId === "nguessan" && x.status === "Confirmé");
    eq(L.transition(s, yao, b, "Annulé", s.now, { motif: "x" }).code, 403); eq(L.report(s, yao, b, "x", "x", s.now).code, 403);
    eq(L.joinCheck(s, yao, b.id, b.start, "pc").code, 403);
  });
  test("rdv.refus_et_annulation_motif_obligatoire_et_recredit", () => {
    const { s, yao } = fresh(); s.doffice = false;
    const sl = freeSlot(s, "yao", 24), r = L.patientBooks(s, sl.id, "pat-serge", "video", "Anxiété", s.now);
    eq(r.booking.status, "En attente");
    eq(L.transition(s, yao, r.booking, "Refusé", s.now, { motif: " " }).code, 422, "motif vide refusé");
    ok(L.transition(s, yao, r.booking, "Refusé", s.now, { motif: "Hors de mon champ" }).ok);
    ok(r.booking.recredit && L.slotState(s, sl) === "libre", "patient recrédité et créneau libéré");
  });
  test("rdv.en_attente_expire_a_l_heure_et_recredite", () => {
    const { s } = fresh(); s.doffice = false;
    const sl = freeSlot(s, "yao", 2), r = L.patientBooks(s, sl.id, "pat-mariam", "cabinet", "Suivi", s.now);
    L.setNow(s, sl.start + MIN);
    eq(r.booking.status, "Expiré"); ok(r.booking.recredit);
  });
  test("rdv.arbitrage_paye_en_ligne_confirme_d_office_ou_en_attente", () => {
    const { s } = fresh();
    s.doffice = true; eq(L.patientBooks(s, freeSlot(s, "yao", 24).id, "pat-serge", "video", "x", s.now).booking.status, "Confirmé");
    s.doffice = false; eq(L.patientBooks(s, freeSlot(s, "yao", 24).id, "pat-serge", "video", "x", s.now).booking.status, "En attente");
  });
  test("rdv.report_motif_obligatoire_et_creneau_libre", () => {
    const { s, yao } = fresh(), b = s.bookings.find((x) => x.prId === "yao" && x.patientId === "pat-ibrahim"), sl = freeSlot(s, "yao", 72), old = b.slotId;
    eq(L.report(s, yao, b, sl.id, "", s.now).code, 422);
    const taken = s.bookings.find((x) => x.prId === "yao" && x.patientId === "pat-aicha" && x.status === "Confirmé").slotId;
    eq(L.report(s, yao, b, taken, "Imprévu", s.now).code, 409, "créneau déjà réservé");
    ok(L.report(s, yao, b, sl.id, "Imprévu", s.now).ok); eq(b.start, sl.start);
    ok(L.slotState(s, s.slots.find((x) => x.id === old)) === "libre", "ancien créneau libéré");
  });

  /* ---------- Téléconsultation ---------- */
  test("visio.acces_10_min_avant_web_uniquement", () => {
    const { s, yao } = fresh(), b = s.bookings.find((x) => x.prId === "yao" && x.patientId === "pat-serge" && x.status === "Confirmé");
    eq(L.joinCheck(s, yao, b.id, b.start - 11 * MIN, "pc").code, 409, "trop tôt");
    ok(L.joinCheck(s, yao, b.id, b.start - 10 * MIN, "pc").ok, "10 min avant");
    eq(L.joinCheck(s, yao, b.id, b.start, "mobile").code, 409, "pas sur mobile");
    const ann = s.bookings.find((x) => x.status === "Annulé"); eq(L.joinCheck(s, yao, ann.id, ann.start, "pc").code, 403, "annulé ⇒ 403");
    const tok = L.videoToken(b, s.now); ok(!JSON.stringify(tok).match(/secret|key|appsign/i), "aucun secret dans le jeton côté navigateur");
  });
  test("visio.seul_terminer_la_consultation_passe_a_termine", () => {
    const { s, yao } = fresh(), b = s.bookings.find((x) => x.prId === "yao" && x.patientId === "pat-serge" && x.status === "Confirmé");
    ok(L.transition(s, yao, b, "En cours", b.start - 2 * MIN).ok, "admission du patient");
    ok(L.transition(s, yao, b, "Terminé", b.start + 40 * MIN).ok); eq(b.status, "Terminé");
  });

  /* ---------- Dossiers patients ---------- */
  test("dossier.consentement_et_rdv_actif_requis_chaque_tentative_journalisee", () => {
    const { s, yao } = fresh(), P = s.patients;
    const n = P["pat-grace"].journal.length; eq(L.openDossier(s, yao, "pat-grace", s.now).code, 403, "sans consentement"); eq(P["pat-grace"].journal.length, n + 1, "refus journalisé");
    eq(L.openDossier(s, yao, "pat-paul", s.now).code, 403, "seul RDV annulé ⇒ 403");
    const m = P["pat-aicha"].journal.length; ok(L.openDossier(s, yao, "pat-aicha", s.now).ok); eq(P["pat-aicha"].journal[0].resultat, "Autorisé"); eq(P["pat-aicha"].journal.length, m + 1);
    P["pat-aicha"].consents.yao.on = false; eq(L.openDossier(s, yao, "pat-aicha", s.now).code, 403, "retrait ⇒ coupure immédiate");
    ok(!JSON.stringify(P["pat-aicha"].journal).match(/Anxiété|symptôme/i), "le journal ne contient aucun contenu clinique");
  });
  test("dossier.visible_par_le_patient_exactement_comme_coche", () => {
    const { s, yao } = fresh(), base = { motif: "M", symptomes: "S", plan: "P" };
    eq(L.saveCr(s, yao, "pat-serge", Object.assign({}, base, { visible: false }), null, s.now).cr.data.visible, false);
    eq(L.saveCr(s, yao, "pat-serge", Object.assign({}, base, { visible: true }), null, s.now).cr.data.visible, true);
    eq(L.saveCr(s, yao, "pat-serge", Object.assign({}, base, { visible: undefined }), null, s.now).cr.data.visible, false, "absence de coche ⇒ non visible");
    ok(L.saveCr(s, yao, "pat-serge", { motif: "", symptomes: "", plan: "" }, null, s.now).errors.motif, "champs requis");
  });
  test("dossier.modifier_son_cr_seulement_versions_conservees_sans_suppression", () => {
    const { s, yao } = fresh(), P = s.patients["pat-aicha"];
    const autre = P.dossier.crs.find((c) => c.auteurId !== "yao"), mien = P.dossier.crs.find((c) => c.auteurId === "yao"), n = P.dossier.crs.length;
    eq(L.saveCr(s, yao, "pat-aicha", { motif: "x", symptomes: "x", plan: "x" }, autre.id, s.now).code, 403);
    ok(L.saveCr(s, yao, "pat-aicha", { motif: "Anxiété", symptomes: "Mise à jour", plan: "Plan", visible: true }, mien.id, s.now).ok);
    eq(mien.versions.length, 1, "version précédente conservée"); eq(P.dossier.crs.length, n, "aucune suppression ni duplication");
    ok(typeof L.deleteCr === "undefined", "aucune fonction de suppression");
  });
  test("dossier.document_20_mo_et_antivirus", () => {
    const { s, yao } = fresh();
    ok(!L.addDoc(s, yao, "pat-serge", "scan.pdf", 25, "ok", s.now).ok, "> 20 Mo"); ok(!L.addDoc(s, yao, "pat-serge", "x.exe", 1, "ok", s.now).ok, "format");
    ok(!L.addDoc(s, yao, "pat-serge", "scan.pdf", 1, "ko", s.now).ok, "infecté refusé"); ok(L.addDoc(s, yao, "pat-serge", "scan.pdf", 20, "ok", s.now).ok, "20 Mo pile accepté");
  });
  test("dossier.ordonnance_reservee_aux_medecins", () => {
    const { s, yao, ngu } = fresh();
    ok(!L.canPrescribe(yao)); eq(L.createOrdo(s, yao, "pat-aicha", ["x"], s.now).code, 403, "psychologue ⇒ 403");
    const r = L.createOrdo(s, ngu, "pat-grace", ["Médicament fictif"], s.now); ok(r.ok && r.ordo.statut === "En attente de signature");
    ok(L.signOrdo(s, ngu, "pat-grace", r.ordo.id, s.now).ok); eq(L.signOrdo(s, ngu, "pat-grace", r.ordo.id, s.now).code, 409, "pas de double signature");
  });

  /* ---------- Avis, support ---------- */
  test("avis.seuls_les_approuves_comptent", () => {
    const { s, yao } = fresh(), avant = L.avisStats(s, "yao");
    const x = s.avis.find((a) => a.prId === "yao" && a.statut === "En modération");
    ok(L.avisPublies(s, "yao").every((a) => a.statut === "Approuvé"));
    L.approveAvis(s, x.id, s.now); const apres = L.avisStats(s, "yao");
    eq(apres.n, avant.n + 1); eq(apres.moyenne, 4.2); ok(yao.notifs[0].type === "avis", "praticien notifié");
  });
  test("support.pas_de_reponse_sur_ticket_ferme", () => {
    const { s, yao } = fresh(), t = L.createTicket(s, yao, "Agenda", "Question", null, s.now).ticket;
    ok(/^TCK-2026-\d{5}$/.test(t.num)); L.closeTicket(s, yao, t, s.now); eq(L.replyTicket(yao, t, "Encore", null, s.now).code, 409);
    L.reopenTicket(t, s.now); ok(L.replyTicket(yao, t, "Encore", null, s.now).ok);
  });

  /* ---------- Notifications ---------- */
  test("notif.rappels_48h_24h_1h_sans_doublon", () => {
    const { s, yao } = fresh(), b = s.bookings.find((x) => x.prId === "yao" && x.patientId === "pat-aicha" && x.status === "Confirmé");
    const count = () => yao.notifs.filter((n) => n.type === "rappels" && n.link && n.link.id === b.id).length;
    L.setNow(s, b.start - 48 * H); eq(count(), 1, "48 h"); L.tick(s, s.now); eq(count(), 1, "idempotent");
    L.setNow(s, b.start - 24 * H); eq(count(), 2, "24 h"); L.setNow(s, b.start - H); eq(count(), 3, "1 h"); L.setNow(s, b.start - 10 * MIN); eq(count(), 3, "pas de 4e");
  });
  test("notif.aucune_donnee_de_sante_dans_push_sms_email", () => {
    const { s, yao } = fresh(); s.doffice = false;
    L.patientBooks(s, freeSlot(s, "yao", 24).id, "pat-grace", "video", "Baisse de moral", s.now);
    L.conge(s, yao, s.now + 3 * D, s.now + 6 * D, "", s.now); L.setNow(s, s.now + 3 * D);
    const noms = Object.values(s.patients).map((p) => p.nom).concat(L.MOTIFS);
    s.outbox.forEach((m) => noms.forEach((x) => ok(!(m.subject || "").includes(x) && (m.channel === "email" || !m.body.includes(x)), `« ${x} » dans un ${m.channel}`)));
  });
  test("notif.heures_de_silence_respectees", () => {
    const { s, yao } = fresh(); s.doffice = true;
    L.setNow(s, L.dayStart(s.now) + 23 * H); const n = s.outbox.filter((m) => m.channel === "push").length;
    L.patientBooks(s, freeSlot(s, "yao", 24).id, "pat-serge", "video", "x", s.now);
    eq(s.outbox.filter((m) => m.channel === "push").length, n, "pas de push à 23 h"); ok(s.queue.length > 0, "mis en attente");
    L.setNow(s, L.dayStart(s.now) + D + 7 * H + MIN); eq(s.queue.length, 0, "envoyé à 7 h"); void yao;
  });

  /* ---------- Parcours de bout en bout ---------- */
  test("parcours.demande_confirmee_puis_seance_video_terminee", () => {
    const { s, yao } = fresh(); s.doffice = false;
    const dem0 = L.demandes(s, "yao").length, sl = freeSlot(s, "yao", 24);
    const b = L.patientBooks(s, sl.id, "pat-ibrahim", "video", "Anxiété", s.now).booking;
    eq(L.demandes(s, "yao").length, dem0 + 1, "file des demandes +1");
    ok(L.transition(s, yao, b, "Confirmé", s.now).ok); eq(L.demandes(s, "yao").length, dem0, "file vidée");
    L.setNow(s, b.start - 5 * MIN); ok(L.joinCheck(s, yao, b.id, s.now, "pc").ok);
    ok(L.transition(s, yao, b, "En cours", s.now).ok); L.setNow(s, b.start + 45 * MIN); ok(L.transition(s, yao, b, "Terminé", s.now).ok);
    ok(L.openDossier(s, yao, "pat-ibrahim", s.now).ok); ok(L.saveCr(s, yao, "pat-ibrahim", { motif: "Anxiété", symptomes: "S", plan: "P", visible: true }, null, s.now).ok);
    eq(b.history.map((h) => h.text).filter((t) => /Confirmé|démarrée|terminée/.test(t)).length, 3, "historique horodaté complet");
  });

  /* ---------- Décisions du 12/12/2026 ---------- */
  test("rdv.par_defaut_le_praticien_valide_chaque_demande", () => {
    const { s } = fresh();
    eq(s.doffice, false, "pas de confirmation d'office");
    eq(L.demandes(s, "yao").length, 2, "2 demandes de démonstration à traiter");
    eq(L.patientBooks(s, freeSlot(s, "yao", 24).id, "pat-serge", "video", "x", s.now).booking.status, "En attente", "même payé en ligne");
    ok(s.bookings.filter((b) => b.prId === "yao" && b.status !== "En attente").every((b) => b.history.some((h) => /Confirmé par le praticien/.test(h.text))), "chaque RDV passé par la validation du praticien");
  });
  test("dossier.demande_en_attente_n_ouvre_pas_le_dossier", () => {
    const { s, yao } = fresh(), d = L.demandes(s, "yao").find((b) => b.patientId === "pat-paul");
    eq(L.openDossier(s, yao, "pat-paul", s.now).code, 403, "demande non validée");
    L.transition(s, yao, d, "Confirmé", s.now); ok(L.openDossier(s, yao, "pat-paul", s.now).ok, "ouvert après validation");
  });
  test("notif.canaux_configurables_comme_le_patient", () => {
    const { s, yao } = fresh(), base = s.outbox.length;
    eq(yao.prefs.canaux, { push: true, email: true, whatsapp: false, sms: true }, "mêmes défauts que l'espace patient");
    const chans = () => s.outbox.slice(0, s.outbox.length - base).filter((m) => m.who !== "patient").map((m) => m.channel).sort();
    yao.prefs.silence.on = false; yao.prefs.canaux.whatsapp = true; yao.prefs.canaux.sms = false;
    L.patientBooks(s, freeSlot(s, "yao", 24).id, "pat-serge", "video", "x", s.now);
    eq(chans(), ["email", "push", "whatsapp"], "la demande suit les canaux choisis");
    const n = s.outbox.length; yao.prefs.canaux = { push: false, email: false, whatsapp: false, sms: false };
    L.createTicket(s, yao, L.TICKET_CATS[0], "Question", null, s.now); eq(s.outbox.length, n, "support : aucun canal coché, rien n'est envoyé");
    L.refuse(s, yao, "Test", s.now); ok(s.outbox[0].channel === "email", "décision sur le compte : toujours au moins par e-mail");
  });
  test("navigation.retour_du_compte_rendu_garde_le_patient", () => {
    if (!window.APP || !window.APP.nav) return; // test d'interface : lancé dans le navigateur
    const u = { route: "patients", params: {} };
    window.APP.nav(u, "patient", { id: "pat-aicha", back: "patients" });
    window.APP.nav(u, "patient", { id: "pat-aicha", tab: "cr", back: "patients" });
    window.APP.nav(u, "cr", { patient: "pat-aicha", back: "patient" });
    const r = window.APP.backOf(u); eq(r.route, "patient"); eq(r.params.id, "pat-aicha", "le retour garde le patient"); eq(r.params.tab, "cr", "et l'onglet");
    window.APP.nav(u, r.route, r.params); eq(window.APP.backOf(u).route, "patients", "puis retour à la liste");
  });

  test("visio.bouton_gris_puis_vert_10_min_avant", () => {
    const { s, yao } = fresh(), b = s.bookings.find((x) => x.prId === "yao" && x.patientId === "pat-serge" && x.status === "Confirmé");
    const open = (t) => L.joinCheck(s, yao, b.id, t, "pc").ok;
    ok(!open(b.start - 11 * MIN) && open(b.start - 10 * MIN), "ouverture à 10 min");
    if (!window.APP || !window.APP.joinBtn) return; // rendu du bouton : vérifié dans le navigateur
    const off = window.APP.joinBtn(b, open(b.start - 11 * MIN)), on = window.APP.joinBtn(b, open(b.start - 10 * MIN));
    ok(/join off/.test(off) && /disabled/.test(off) && /class="ic/.test(off), "gris, inactif, avec caméra");
    ok(/join on/.test(on) && !/disabled/.test(on) && /class="ic/.test(on), "vert, actif, avec caméra");
  });

  /* ---------- Photo de profil (12/12/2026) ---------- */
  test("compte.photo_formats_taille_et_antivirus", () => {
    ok(L.checkPhoto("moi.jpg", 2).ok); ok(L.checkPhoto("moi.webp", 5).ok, "5 Mo pile accepté");
    ok(!L.checkPhoto("moi.png", 5.1).ok, "> 5 Mo"); ok(!L.checkPhoto("anim.gif", 1).ok, "GIF refusé"); ok(!L.checkPhoto("moi.pdf", 1).ok, "PDF refusé");
    const { s, yao } = fresh(), img = "data:image/jpeg;base64,AAAA";
    eq(yao.photo || null, null, "pas de photo par défaut (initiales)");
    eq(L.setPhoto(yao, img, "ko", s.now).code, 422); eq(yao.photo || null, null, "photo infectée non enregistrée");
    eq(L.setPhoto(yao, "javascript:alert(1)", "ok", s.now).code, 422, "seules des images sont acceptées");
    ok(L.setPhoto(yao, img, "ok", s.now).ok && yao.photo.src === img);
    eq(yao.statut, "actif", "ajouter une photo ne repasse pas le compte « À vérifier »");
    ok(L.exportData(s, yao, s.now).photo, "la photo figure dans l'export");
    L.removePhoto(yao); eq(yao.photo, null, "retrait possible"); eq(L.exportData(s, yao, s.now).photo, null);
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

  /* ---------- Date d'obtention → années d'expérience calculées (12/12/2026) ---------- */
  test("compte.experience_calculee_depuis_la_date_d_obtention", () => {
    const now = at("2026-12-11T08:30:00");
    eq(L.experience("2014-06-27", now), 12, "juin 2014 → 12 ans en déc. 2026");
    eq(L.experience("2014-12-11", now), 12, "anniversaire le jour même : année comptée");
    eq(L.experience("2014-12-12", now), 11, "anniversaire demain : pas encore");
    eq(L.experience("2026-03-01", now), 0, "obtenu cette année : moins d'un an");
    eq(L.xpLabel(0), "moins d'un an d'expérience"); eq(L.xpLabel(1), "1 an d'expérience"); eq(L.xpLabel(12), "12 ans d'expérience");
    const { s, yao } = fresh();
    eq(L.experience(yao.dateObtention, s.now), 12, "Dr Yao : 12 ans"); ok(yao.experience === undefined, "l'expérience n'est plus stockée (dérivée)");
    L.setNow(s, at("2027-06-27T09:00:00")); eq(L.experience(yao.dateObtention, s.now), 13, "elle augmente toute seule avec le temps");
  });
  test("compte.date_d_obtention_validee", () => {
    const { s, yao } = fresh(), base = { prenom: "A", nom: "B", email: "x@exemple.test", tel: "+2250700000998", specialite: "Psychothérapeute", licence: "CI-PSY-09998", pwd: "Demo2026!" };
    ok(L.registerCheck(s, Object.assign({}, base, { dateObtention: "" })).dateObtention, "obligatoire");
    ok(L.registerCheck(s, Object.assign({}, base, { dateObtention: "2026-12-12" })).dateObtention, "pas dans le futur");
    ok(L.registerCheck(s, Object.assign({}, base, { dateObtention: "1950-01-01" })).dateObtention, "plus de 60 ans refusé");
    ok(!L.registerCheck(s, Object.assign({}, base, { dateObtention: "2026-12-11" })).dateObtention, "aujourd'hui accepté");
    eq(L.updateProfile(yao, { dateObtention: "2030-01-01" }, s.now).ok, false, "profil : date future refusée");
    const r = L.updateProfile(yao, { dateObtention: "2010-01-15" }, s.now);
    ok(r.ok && r.sensible && yao.statut === "a_verifier", "changer la date d'obtention repasse « À vérifier » (contrôle du diplôme)");
    ok(L.exportData(s, yao, s.now).profil.dateObtention === "2010-01-15", "dans l'export");
  });

  /* ---------- Exécution ---------- */
  const run = () => {
    const out = T.map(([name, fn]) => { try { fn(); return { name, ok: true }; } catch (e) { return { name, ok: false, err: e.message }; } });
    const ko = out.filter((r) => !r.ok);
    console.groupCollapsed(`[LAMIFI praticien] Tests de cohérence : ${out.length - ko.length} OK / ${ko.length} KO`);
    out.forEach((r) => (r.ok ? console.log("✓ " + r.name) : console.error("✕ " + r.name + " — " + r.err)));
    console.groupEnd();
    window.LAMIFI_TESTS.last = { ok: out.length - ko.length, ko: ko.length, details: out };
    if (window.APP && window.APP.renderSim) window.APP.renderSim();
    return window.LAMIFI_TESTS.last;
  };
  window.LAMIFI_TESTS = { run, list: () => T.map((t) => t[0]) };
  if (typeof location !== "undefined" && /[?&]tests=1/.test(location.search)) document.addEventListener("DOMContentLoaded", () => setTimeout(run, 50));
})(window.LAMIFI);
