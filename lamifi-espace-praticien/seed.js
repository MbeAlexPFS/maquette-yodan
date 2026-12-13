/*
 * LAMIFI V2 — Espace praticien (maquette) : jeu de démonstration 100 % FICTIF.
 * Les créneaux sont produits par la génération automatique (logic.js) ; les statuts des rendez-vous respectent la machine à états.
 * Date simulée de départ : vendredi 11/12/2026, 08:30 (heure d'Abidjan) — la même que la maquette patient.
 */
(function (L) {
  "use strict";
  const { H, D, MIN } = L;
  const T = (s) => Date.parse(s + "Z");
  L.START = T("2026-12-11T08:30:00");
  L.DEMO = { pwd: "Demo2026!", yao: "marc.yao@exemple.test", nguessan: "jl.nguessan@exemple.test", kouassi: "ines.kouassi@exemple.test" };

  L.seed = function () {
    const now = L.START;
    const state = { v: 1, now, online: true, doffice: L.CONFIG.rdvPayeConfirmeDoffice, accounts: {}, session: null, patients: {}, bookings: [], slots: [], avis: [], outbox: [], queue: [], seqTicket: 51, seqPra: 20 };

    /* ---------- Praticiens ---------- */
    const mk = (ref, statut, idMetier, hono, semaine, createdAt) => {
      const a = L.newPraticien(Object.assign({}, ref, { prId: ref.id, pwd: L.DEMO.pwd }), T(createdAt));
      a.statut = statut; a.idMetier = idMetier; a.honoraires = hono;
      a.pieces = { cv: { name: "CV_" + ref.nom.replace(/\W/g, "") + ".pdf", status: "ok", tailleMo: 1.2 }, diplome: { name: "Diplome_" + ref.nom.replace(/\W/g, "") + ".pdf", status: "ok", tailleMo: 2.4 } };
      if (semaine) a.semaine = Object.assign({}, a.semaine, semaine);
      state.accounts[a.email] = a;
      return a;
    };
    const R = (id) => L.PRATICIENS_REF.find((p) => p.id === id);
    const yao = mk(R("yao"), "actif", "PRA-2026-00012", { cabinet: 20000, video: 18000 }, { jours: [1, 3, 5], debut: 9, fin: 17, pauseDebut: 12, pauseFin: 13, duree: 60, modalite: "les-deux" }, "2026-03-02T09:00:00");
    const ngu = mk(R("nguessan"), "actif", "PRA-2026-00007", { cabinet: 30000, video: 25000 }, { jours: [1, 4], debut: 14, fin: 18, pauseDebut: "", pauseFin: "", duree: 60, modalite: "les-deux" }, "2026-02-10T09:00:00");
    const kou = mk(R("kouassi"), "en_attente", null, { cabinet: 0, video: 15000 }, null, "2026-12-09T16:20:00");
    yao.twoFA = true; L.setBiometric(ngu, true, T("2026-12-10T19:40:00")); ngu.devices.push({ id: "dev-m", nom: "Application mobile — iPhone", lastAt: T("2026-12-10T19:40:00"), current: false });
    yao.devices.push({ id: "dev-m", nom: "Application mobile — Android", lastAt: T("2026-12-10T21:02:00"), current: false });

    // Créneaux : génération automatique depuis le 02/11 (historique + 4 semaines à venir), avec les mêmes règles que l'écran.
    L.generate(state, yao, 10, T("2026-11-02T00:00:00"));
    L.generate(state, ngu, 10, T("2026-11-02T00:00:00"));
    // Vendredi 18/12 après-midi bloqué (formation fictive).
    L.bulk(state, yao, T("2026-12-18T13:00:00"), T("2026-12-18T17:00:00"), "bloquer");

    /* ---------- Patients (fictifs) ---------- */
    L.PATIENTS_REF.forEach((p) => { state.patients[p.id] = Object.assign(JSON.parse(JSON.stringify(p)), { consents: {}, journal: [], dossier: { crs: [], docs: [], ordos: [] } }); });
    const P = state.patients;
    const consent = (pid, prId, at, on) => { P[pid].consents[prId] = { on: on !== false, at: T(at) }; };
    consent("pat-aicha", "yao", "2026-11-22T10:00:00"); consent("pat-serge", "yao", "2026-11-10T08:00:00"); consent("pat-mariam", "yao", "2026-11-28T18:00:00");
    consent("pat-paul", "yao", "2026-12-01T09:00:00"); consent("pat-ibrahim", "yao", "2026-12-08T12:00:00");
    consent("pat-grace", "nguessan", "2026-11-25T09:00:00"); consent("pat-paul", "nguessan", "2026-12-01T09:00:00");

    /* ---------- Rendez-vous (statuts atteints par transitions autorisées) ---------- */
    const slotAt = (prId, iso) => state.slots.find((s) => s.prId === prId && s.start === T(iso));
    const book = (prId, pid, iso, mode, motif, path, createdIso) => {
      const s = slotAt(prId, iso), acc = L.byPrId(state, prId);
      const b = L.newBooking(state, { slotId: s.id, patientId: pid, mode, motif, status: "En attente", montant: mode === "video" ? acc.honoraires.video : acc.honoraires.cabinet, createdAt: T(createdIso) }, T(createdIso));
      L.transition(state, acc, b, "Confirmé", T(createdIso) + 40 * MIN); // validé par le praticien
      state.outbox = []; // la démo démarre boîte d'envoi vide
      (path || []).forEach(([to, atIso, motifFin]) => { const r = L.transition(state, acc, b, to, T(atIso), { motif: motifFin }); if (!r.ok) throw new Error("Seed : " + r.err); });
      return b;
    };
    // Dr Yao
    book("yao", "pat-serge", "2026-11-18T10:00:00", "cabinet", "Stress professionnel", [["Terminé", "2026-11-18T11:00:00"]], "2026-11-10T08:05:00");
    book("yao", "pat-aicha", "2026-11-27T10:00:00", "video", "Anxiété", [["En cours", "2026-11-27T09:58:00"], ["Terminé", "2026-11-27T10:47:00"]], "2026-11-22T10:02:00");
    book("yao", "pat-serge", "2026-12-02T10:00:00", "cabinet", "Stress professionnel", [["Absent", "2026-12-02T10:20:00"]], "2026-11-25T09:00:00");
    book("yao", "pat-mariam", "2026-12-04T14:00:00", "video", "Troubles du sommeil", [["En cours", "2026-12-04T13:55:00"], ["Terminé", "2026-12-04T14:44:00"]], "2026-11-28T18:02:00");
    book("yao", "pat-paul", "2026-12-09T15:00:00", "cabinet", "Difficultés relationnelles", [["Annulé", "2026-12-07T09:00:00", "Indisponibilité du praticien (déplacement)"]], "2026-12-01T09:05:00");
    book("yao", "pat-serge", "2026-12-11T09:00:00", "video", "Stress professionnel", [], "2026-12-03T17:30:00");
    book("yao", "pat-mariam", "2026-12-11T11:00:00", "cabinet", "Troubles du sommeil", [], "2026-12-05T12:00:00");
    book("yao", "pat-grace", "2026-12-11T14:00:00", "video", "Baisse de moral", [], "2026-12-08T20:00:00");
    book("yao", "pat-ibrahim", "2026-12-14T10:00:00", "cabinet", "Anxiété", [], "2026-12-08T12:05:00");
    book("yao", "pat-aicha", "2026-12-16T11:00:00", "video", "Anxiété", [], "2026-12-09T08:00:00");
    // Dr N'Guessan (psychiatre)
    book("nguessan", "pat-grace", "2026-12-03T14:00:00", "cabinet", "Suivi après burn-out", [["Terminé", "2026-12-03T15:00:00"]], "2026-11-25T09:05:00");
    book("nguessan", "pat-paul", "2026-12-07T15:00:00", "cabinet", "Baisse de moral", [["Terminé", "2026-12-07T16:00:00"]], "2026-12-01T09:10:00");
    book("nguessan", "pat-grace", "2026-12-17T15:00:00", "video", "Suivi après burn-out", [], "2026-12-03T15:10:00");

    /* ---------- Dossiers : comptes rendus, documents, ordonnances, journal ---------- */
    const cr = (pid, prId, auteur, role, iso, data) => P[pid].dossier.crs.push({ id: L.uid("cr"), auteurId: prId, auteur, role, at: T(iso), updatedAt: null, versions: [], data: Object.assign({ diagnostic: "", ta: "", fc: null, poids: null }, data) });
    cr("pat-aicha", "diallo", "Mme Fatou Diallo", "Psychothérapeute", "2026-12-05T21:00:00", { motif: "Gestion du stress", symptomes: "Tensions liées à la charge de travail (fictif).", plan: "Exercices de respiration, revoir dans 3 semaines (fictif).", visible: true });
    cr("pat-aicha", "yao", "Dr Marc Yao", "Psychologue clinicien", "2026-11-27T11:00:00", { motif: "Anxiété", symptomes: "Ruminations le soir, sommeil fragmenté (fictif).", diagnostic: "Anxiété réactionnelle (fictif)", plan: "Restructuration cognitive, journal des pensées ; séance de suivi le 16/12 (fictif).", fc: 78, visible: true });
    cr("pat-mariam", "yao", "Dr Marc Yao", "Psychologue clinicien", "2026-12-04T15:00:00", { motif: "Troubles du sommeil", symptomes: "Endormissement tardif, réveils nocturnes (fictif).", plan: "Hygiène du sommeil, agenda du sommeil sur 2 semaines (fictif).", visible: false });
    cr("pat-serge", "yao", "Dr Marc Yao", "Psychologue clinicien", "2026-11-18T11:10:00", { motif: "Stress professionnel", symptomes: "Irritabilité, fatigue en fin de semaine (fictif).", plan: "Priorisation des tâches, techniques de récupération (fictif).", ta: "128/82", fc: 84, poids: 82, visible: true });
    cr("pat-grace", "nguessan", "Dr Jean-Luc N'Guessan", "Psychiatre", "2026-12-03T15:05:00", { motif: "Suivi après burn-out", symptomes: "Amélioration de l'humeur, fatigue persistante (fictif).", diagnostic: "Épisode dépressif léger en rémission partielle (fictif)", plan: "Poursuite du traitement, revoir dans 2 semaines (fictif).", ta: "118/76", fc: 72, poids: 70, visible: true });
    P["pat-aicha"].dossier.docs.push({ id: "doc-1", titre: "Questionnaire anxiété (fictif).pdf", auteurId: "yao", auteur: "Dr Marc Yao", at: T("2026-11-27T11:05:00"), tailleMo: 0.4 });
    P["pat-serge"].dossier.docs.push({ id: "doc-2", titre: "Fiche exercices respiration (fictif).pdf", auteurId: "yao", auteur: "Dr Marc Yao", at: T("2026-11-18T11:15:00"), tailleMo: 0.3 });
    P["pat-grace"].dossier.ordos.push({ id: "ord-1", auteurId: "nguessan", auteur: "Dr Jean-Luc N'Guessan", at: T("2026-12-03T15:10:00"), lignes: ["Sertraline 50 mg — 1 cp le matin — 28 jours (fictif)"], statut: "Signée et transmise", enveloppe: "ENV-DEMO01", signedAt: T("2026-12-03T15:12:00") });
    [["pat-aicha", "yao", "2026-12-09T08:05:00"], ["pat-serge", "yao", "2026-12-03T17:35:00"], ["pat-grace", "nguessan", "2026-12-03T14:02:00"]].forEach(([pid, prId, iso]) => { const a = L.byPrId(state, prId); L.journal(state, P[pid], { qui: L.prName(a), role: a.specialite, at: T(iso), action: "Ouverture du dossier", resultat: "Autorisé" }); });

    /* ---------- Avis (seuls les « Approuvé » comptent) ---------- */
    const av = (prId, note, texte, anonyme, auteur, iso, statut) => state.avis.push({ id: L.uid("av"), prId, note, texte, anonyme, auteur, at: T(iso), statut: statut || "Approuvé" });
    av("yao", 5, "Très à l'écoute, des conseils concrets dès la première séance.", true, "", "2026-11-28T09:00:00");
    av("yao", 4, "Séance utile, la vidéo a bien fonctionné.", false, "Serge K.", "2026-11-19T18:00:00");
    av("yao", 5, "Bienveillant et ponctuel.", true, "", "2026-10-30T20:00:00");
    av("yao", 4, "Je recommande.", false, "Mariam T.", "2026-12-05T08:00:00");
    av("yao", 3, "Bien, mais un peu court.", true, "", "2026-12-10T22:00:00", "En modération");
    av("nguessan", 5, "Explications claires sur le traitement.", false, "Grâce A.", "2026-12-04T09:00:00");
    av("nguessan", 4, "Professionnel.", true, "", "2026-12-08T10:00:00");

    /* ---------- Support, notifications ---------- */
    yao.tickets.push({ id: "tck-50", num: "TCK-2026-00050", cat: "Agenda", status: "Répondu", createdAt: T("2026-12-08T10:00:00"), msgs: [
      { from: "praticien", at: T("2026-12-08T10:00:00"), text: "Bonjour, mes créneaux du samedi n'apparaissent pas dans l'annuaire. Est-ce normal ?" },
      { from: "support", at: T("2026-12-08T15:20:00"), text: "Bonjour Docteur, le samedi n'est pas coché dans votre semaine type : ajoutez-le puis générez vos créneaux. (réponse fictive)" }] });
    const n = (acc, iso, type, title, body, link, read) => acc.notifs.push({ id: L.uid("n"), at: T(iso), type, title, body, link: link || null, read: !!read });
    n(yao, "2026-12-10T22:00:00", "avis", "Avis en cours de modération", "Il sera visible après validation par YODAN.", { route: "avis" }, false);
    n(yao, "2026-12-10T08:00:00", "rappels", "Rappel : séance demain", "ven. 11 déc. à 09:00 · Téléconsultation", { route: "rdv" }, false);
    n(yao, "2026-12-09T08:00:00", "demandes", "Rendez-vous confirmé", "mer. 16 déc. à 11:00 · Téléconsultation", { route: "rdv" }, true);
    n(yao, "2026-12-08T15:20:00", "support", "Nouvelle réponse — TCK-2026-00050", "Le support vous a répondu.", { route: "support", ticket: "tck-50" }, true);
    n(kou, "2026-12-09T16:20:00", "compte", "Dossier reçu", "Votre dossier est en attente de validation par YODAN.", null, false);
    // Rappels déjà envoyés (ne doivent pas repartir) : 24 h avant les séances du jour.
    state.bookings.filter((b) => b.status === "Confirmé" && b.start - 48 * H <= now).forEach((b) => { const a = L.byPrId(state, b.prId); L.CONFIG.rappelsH.filter((h) => now >= b.start - h * H).forEach((h) => { a.sentKeys[`rappel:${b.id}:${h}`] = true; }); });
    L.demoDemandes(state, now); // 2 demandes à valider au démarrage
    void D;
    return state;
  };

  // Arbitrage M3 basculé en « acceptation praticien » : deux demandes de patients arrivent (pour voir la file).
  L.demoDemandes = (state, now) => {
    const yao = L.byPrId(state, "yao"), out = [];
    [["pat-ibrahim", 14, 15, "video", "Anxiété"], ["pat-paul", 16, 9, "cabinet", "Difficultés relationnelles"]].forEach(([pid, day, h, mode, motif]) => {
      const s = state.slots.find((x) => x.prId === "yao" && x.start === Date.UTC(2026, 11, day, h) && L.slotState(state, x) === "libre");
      if (s && s.start > now) { const r = L.patientBooks(state, s.id, pid, mode, motif, now); if (r.ok) out.push(r.booking); }
    });
    void yao;
    return out;
  };
})(window.LAMIFI);
