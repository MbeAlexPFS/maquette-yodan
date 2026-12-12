/*
 * LAMIFI V2 — Espace patient (maquette) : jeu de démonstration 100 % FICTIF.
 * Les statuts et quotas ne sont pas tirés au hasard : ils sont produits par les mêmes règles que l'écran (logic.js).
 * Date simulée de départ : vendredi 11/12/2026, 08:30 (heure d'Abidjan).
 */
(function (L) {
  "use strict";
  const { H, D, MIN } = L;
  const T = (s) => Date.parse(s + "Z");
  L.START = T("2026-12-11T08:30:00");
  L.DEMO = { email: "aicha.koffi@exemple.test", pwd: "Demo2026!", proche: "awa.traore@exemple.test", giftCode: "K7Q2XM4P" };

  L.seed = function () {
    const now = L.START;
    const state = { v: 1, now, online: true, accounts: {}, session: null, authFails: {}, otp: null, bookings: [], locks: {}, outbox: [], queue: [], giftCodes: {}, anonymises: [], seqRecu: 120, seqTicket: 46 };

    /* ---------- Patient démo ---------- */
    const a = L.newAccount({ email: L.DEMO.email, prenom: "Aïcha", nom: "Koffi", tel: "+2250700000001", pwd: L.DEMO.pwd, langue: "fr" }, T("2026-06-18T19:00:00"));
    a.verified = true;
    a.consents.push({ type: "cgu", version: L.CONFIG.cgu.version, at: T("2026-06-18T19:02:00") }, { type: "sante", version: "Consentement santé v1.0", at: T("2026-06-20T10:00:00") });
    a.profile = { naissance: "1991-04-12", sexe: "Femme", situation: "Mariée", enfants: 2, profession: "Comptable — secteur bancaire", antecedents: "Épisode d'anxiété en 2023 (fictif)", traitements: "Aucun", taille: 168, poids: 64, allergies: "Pénicilline (fictif)" };
    a.devices = [{ id: "dev-1", nom: "Navigateur web — PC (cet appareil)", lastAt: now, current: true }, { id: "dev-2", nom: "Application mobile — Android", lastAt: T("2026-12-10T21:14:00"), current: false }];
    a.biometric = true;
    state.accounts[a.email] = a;

    // Abonnement Sérénité mensuel depuis le 20/06, renouvelé chaque mois (période en cours : 20/11 → 20/12).
    const sub = { id: "sub-1", formule: "serenite", periode: "mois", start: T("2026-06-20T10:00:00"), periodEnd: T("2026-12-20T10:00:00"), autoRenew: true, status: "active", usage: [], source: "achat" };
    a.subs.push(sub);
    const use = (service, at, what) => { const u = { id: L.uid("u"), service, at, what }; sub.usage.push(u); return { source: "abonnement", subId: sub.id, usageId: u.id, at, service }; };
    for (let k = 0; k < 6; k++) {
      const at = L.addMonths(sub.start, k);
      a.purchases.unshift({ id: L.uid("ach"), at, libelle: k === 0 ? "Abonnement Sérénité — mensuel" : "Renouvellement — Abonnement Sérénité — mensuel", montant: 30000, moyen: "momo", recu: `REC-2026-${String(60 + k * 9).padStart(5, "0")}`, offer: { kind: "formule", id: "serenite", periode: "mois" }, type: k === 0 ? "achat" : "renouvellement" });
    }

    // Centre d'écoute : 1 numéro autorisé, historique d'appels (≥ 21 pour montrer la pagination).
    a.ecoute.numeros.push({ id: "num-1", e164: "+2250700000001", libelle: "Mon portable", at: T("2026-06-20T10:05:00") });
    const callDays = [[0, [3, 9, 16, 24]], [1, [2, 8, 15, 22, 27]], [2, [4, 11, 19, 25]], [3, [1, 6, 13, 21]], [4, [5, 12, 18, 26]], [5, [3, 10, 18]]];
    callDays.forEach(([k, days]) => {
      const c = L.addMonths(sub.start, k);
      days.forEach((d, i) => {
        const at = L.dayStart(c) + d * D + (9 + ((d + i) % 8)) * H + 15 * MIN;
        if (at >= now) return;
        const ref = use("ecoute", at, "appel");
        a.ecoute.appels.unshift({ id: L.uid("call"), at, minutes: 8 + ((d * 7) % 25), numeroId: "num-1", masque: L.maskNum("+2250700000001"), source: "abonnement", ref });
      });
    });
    a.ecoute.appels.sort((x, y) => y.at - x.at);

    // Pass : écoute (1 restant, expire le 15/12) ; consultation (utilisé pour le RDV du 14/12).
    a.passes.push({ id: "pass-1", service: "ecoute", nom: "Pass écoute", unites: 1, restant: 1, achatAt: T("2026-12-08T18:00:00"), expiresAt: T("2026-12-15T18:00:00"), source: "achat" });
    a.passes.push({ id: "pass-2", service: "consultation", nom: "Pass consultation", unites: 1, restant: 0, achatAt: T("2026-12-01T12:00:00"), expiresAt: T("2026-12-31T12:00:00"), source: "achat" });
    a.purchases.push(
      { id: L.uid("ach"), at: T("2026-12-01T12:00:00"), libelle: "Pass consultation × 1", montant: 20000, moyen: "carte", recu: "REC-2026-00109", offer: { kind: "pass", id: "pass-consultation", qty: 1 }, type: "achat" },
      { id: L.uid("ach"), at: T("2026-12-08T18:00:00"), libelle: "Pass écoute × 1", montant: 2000, moyen: "momo", recu: "REC-2026-00114", offer: { kind: "pass", id: "pass-ecoute", qty: 1 }, type: "achat" },
      { id: L.uid("ach"), at: T("2026-12-10T10:12:00"), libelle: "Consultation — Mme Fatou Diallo — 12/12/2026 à 08:00", montant: 20000, moyen: "momo", recu: "REC-2026-00118", offer: { kind: "pass", id: "pass-consultation", qty: 1 }, type: "consultation" },
    );
    a.purchases.sort((x, y) => y.at - x.at);

    /* ---------- Rendez-vous ---------- */
    const bk = (o) => { const b = Object.assign({ id: L.uid("rdv"), patient: a.email, history: [], reminders: {}, review: null, visio: null }, o); state.bookings.push(b); return b; };
    const b1 = bk({ prId: "bamba", start: T("2026-10-30T12:00:00"), mode: "video", status: "Terminé", createdAt: T("2026-10-26T09:00:00"), pay: use("consultation", T("2026-10-26T09:00:00"), "rdv"), endedAt: T("2026-10-30T12:45:00") });
    b1.reminders = { 48: "envoyé", 24: "envoyé", 1: "envoyé" };
    b1.history = [{ at: b1.createdAt, text: "Réservé — statut « Programmé »" }, { at: b1.start, text: "Séance démarrée par le praticien — statut « En cours »" }, { at: b1.endedAt, text: "Séance clôturée par le praticien — statut « Terminé »" }];
    b1.review = { note: 5, commentaire: "M'a aidée à y voir plus clair.", anonyme: true, auteur: "Anonyme", at: T("2026-10-30T18:00:00"), statut: "Publié" };
    const b2 = bk({ prId: "yao", start: T("2026-11-27T10:00:00"), mode: "video", status: "Terminé", createdAt: T("2026-11-22T11:00:00"), pay: use("consultation", T("2026-11-22T11:00:00"), "rdv"), endedAt: T("2026-11-27T10:45:00") });
    b2.reminders = { 48: "envoyé", 24: "envoyé", 1: "envoyé" };
    b2.history = [{ at: b2.createdAt, text: "Réservé — statut « Programmé »" }, { at: b2.start, text: "Séance démarrée par le praticien — statut « En cours »" }, { at: b2.endedAt, text: "Séance clôturée par le praticien — statut « Terminé »" }];
    const b3 = bk({ prId: "diallo", start: T("2026-12-11T10:00:00"), mode: "video", status: "Programmé", createdAt: T("2026-12-05T20:00:00"), pay: use("consultation", T("2026-12-05T20:00:00"), "rdv") });
    b3.reminders = { 48: "envoyé", 24: "envoyé" };
    b3.history = [{ at: b3.createdAt, text: "Réservé — statut « Programmé »" }];
    const b4 = bk({ prId: "diallo", start: T("2026-12-12T08:00:00"), mode: "video", status: "Programmé", createdAt: T("2026-12-10T10:12:00"), pay: { source: "paiement", purchaseId: "seed", at: T("2026-12-10T10:12:00"), service: "consultation" } });
    b4.reminders = { 48: "sans objet", 24: "envoyé" };
    b4.history = [{ at: b4.createdAt, text: "Réservé — statut « Programmé »" }];
    const b5 = bk({ prId: "yao", start: T("2026-12-14T15:00:00"), mode: "cabinet", status: "Programmé", createdAt: T("2026-12-01T12:00:00"), pay: { source: "pass", passId: "pass-2", at: T("2026-12-01T12:00:00"), service: "consultation" } });
    b5.history = [{ at: b5.createdAt, text: "Réservé — statut « Programmé »" }];
    L.setConsent(state, a, "bamba", "accorde", T("2026-10-26T09:00:00"), "lors de la réservation");
    L.setConsent(state, a, "bamba", "revoque", T("2026-11-05T08:00:00"), "par le patient");
    L.setConsent(state, a, "yao", "accorde", T("2026-11-22T11:00:00"), "lors de la réservation");
    L.setConsent(state, a, "diallo", "accorde", T("2026-12-05T20:00:00"), "lors de la réservation");

    /* ---------- Tests (calculés par les moteurs) ---------- */
    const res = (testId, at, r) => { const t = L.test(testId); const x = { id: L.uid("res"), testId, at, responses: r, result: t.score(r), moteur: `${t.court} v1.0`, pendingSync: false, debrief: null }; a.results.push(x); use("test", at, testId); L.addResultDoc(a, x); return x; };
    res("phq9", T("2026-10-15T20:10:00"), [2, 2, 1, 2, 1, 2, 1, 1, 0]);
    res("who5", T("2026-10-15T20:20:00"), [2, 2, 2, 1, 2]);
    res("phq9", T("2026-11-25T19:00:00"), [1, 1, 1, 2, 1, 1, 1, 0, 0]);
    res("who5", T("2026-11-25T19:08:00"), [3, 2, 2, 3, 2]);
    const bspa = res("bspa", T("2026-11-25T19:20:00"), [3, 3, 3, 2, 3, 1, 3, 3, 1, 3, 3, 2, 2, 2, 4, 3, 3, 4, 4, 1, 0, 1]);
    a.results.sort((x, y) => y.at - x.at);
    bspa.debrief = { status: "Clôturé", requestedAt: T("2026-11-25T19:30:00"), dueAt: T("2026-11-26T19:30:00"), takenAt: T("2026-11-26T09:00:00"), closedAt: T("2026-11-26T15:00:00"), consultant: L.CONSULTANTE, ref: use("debriefing", T("2026-11-25T19:30:00"), bspa.id),
      cr: "Compte rendu de débriefing (texte fictif) : votre bilan montre une vigilance sur la fatigue professionnelle et le vécu au travail. Pistes évoquées : rituels de récupération, échange avec votre responsable sur la charge, recours au centre d'écoute. Ce compte rendu ne constitue pas un diagnostic médical." };

    // Invitation de campagne (entreprise fictive) : test offert ; l'employeur ne reçoit jamais de résultat individuel.
    a.campagnes = [{ id: "camp-1", nom: "Campagne bien-être de décembre — Banque Exemple (fictive)", testId: "pss10", until: T("2026-12-31T23:59:00"), done: false }];

    /* ---------- Dossier ---------- */
    a.dossier.comptesRendus = [
      { id: "cr-2", at: T("2026-11-27T11:00:00"), auteur: "Dr Marc Yao", role: "Psychologue clinicien", titre: "Compte rendu — séance du 27/11/2026", texte: "Synthèse (texte fictif) : fatigue liée à une période de clôture comptable ; travail sur la priorisation et la récupération. Exercices de respiration proposés. Suivi conseillé sous 3 semaines.", visible: true },
      { id: "cr-1", at: T("2026-10-30T13:00:00"), auteur: "Mme Clarisse Bamba", role: "Psychologue du travail", titre: "Compte rendu — séance du 30/10/2026", texte: "Synthèse (texte fictif) : questionnement sur l'organisation du travail ; plan d'action en 3 points défini ensemble.", visible: true },
    ];
    a.dossier.documents.push({ id: "doc-cr2", at: T("2026-11-27T11:00:00"), titre: "Compte rendu de séance — 27/11/2026.pdf", auteur: "Dr Marc Yao" }, { id: "doc-deb", at: T("2026-11-26T15:00:00"), titre: "Compte rendu de débriefing BSPA-Y — 26/11/2026.pdf", auteur: L.CONSULTANTE });
    a.dossier.documents.sort((x, y) => y.at - x.at);
    a.dossier.acces = [
      { at: T("2026-12-05T20:30:00"), qui: "Mme Fatou Diallo", role: "Psychothérapeute", action: "Ouverture du dossier", resultat: "autorisé" },
      { at: T("2026-12-02T09:12:00"), qui: L.ADMIN.qui, role: L.ADMIN.role, action: "Ouverture du dossier", motif: "Contrôle qualité mensuel", resultat: "autorisé — tracé" },
      { at: T("2026-11-27T11:00:00"), qui: "Dr Marc Yao", role: "Psychologue clinicien", action: "Ajout d'un compte rendu", resultat: "autorisé" },
      { at: T("2026-11-27T09:55:00"), qui: "Dr Marc Yao", role: "Psychologue clinicien", action: "Ouverture du dossier", resultat: "autorisé" },
      { at: T("2026-11-26T09:00:00"), qui: L.CONSULTANTE, role: "Consultante interne (débriefing)", action: "Lecture des résultats BSPA-Y", resultat: "autorisé — demande de débriefing" },
      { at: T("2026-11-12T14:20:00"), qui: "Mme Clarisse Bamba", role: "Psychologue du travail", action: "Ouverture du dossier", resultat: "refusé — pas de consentement" },
      { at: T("2026-10-30T13:00:00"), qui: "Mme Clarisse Bamba", role: "Psychologue du travail", action: "Ajout d'un compte rendu", resultat: "autorisé" },
    ].map((e) => Object.assign({ id: L.uid("acc") }, e));

    /* ---------- Support ---------- */
    a.tickets = [
      { id: "tck-47", num: "TCK-2026-00046", cat: "Téléconsultation", status: "Répondu", createdAt: T("2026-12-09T18:00:00"), msgs: [
        { from: "patient", at: T("2026-12-09T18:00:00"), text: "Bonjour, ma caméra n'était pas détectée lors de ma dernière séance. Comment faire ?" },
        { from: "support", at: T("2026-12-10T09:30:00"), text: "Bonjour, lors de la pré-vérification, autorisez la caméra dans la barre d'adresse de votre navigateur (icône cadenas). Vous pouvez aussi passer en audio seul. (réponse fictive)" }] },
      { id: "tck-31", num: "TCK-2026-00031", cat: "Paiement et abonnement", status: "Fermé", createdAt: T("2026-10-02T10:00:00"), closedAt: T("2026-10-03T11:00:00"), msgs: [
        { from: "patient", at: T("2026-10-02T10:00:00"), text: "Je ne retrouve pas le reçu de mon renouvellement de septembre." },
        { from: "support", at: T("2026-10-02T15:00:00"), text: "Votre reçu est disponible dans Offres › Mes achats. (réponse fictive)" },
        { from: "support", at: T("2026-10-03T11:00:00"), text: "Nous clôturons ce ticket. N'hésitez pas à le rouvrir si besoin.", system: true }] },
    ];

    /* ---------- Notifications & messages déjà reçus ---------- */
    a.notifs = [
      { id: L.uid("n"), at: T("2026-12-10T09:30:00"), type: "support", title: "Nouvelle réponse — TCK-2026-00046", body: "Le support vous a répondu.", link: { route: "support", ticket: "tck-47" }, read: false },
      { id: L.uid("n"), at: T("2026-12-10T08:00:00"), type: "rdv", title: "Rappel : rendez-vous demain", body: "Mme Fatou Diallo — ven. 11 déc. 2026 à 10:00. La salle ouvre 10 min avant.", link: { route: "rdv" }, read: false },
      { id: L.uid("n"), at: T("2026-12-10T10:12:00"), type: "paiement", title: "Paiement confirmé", body: "Consultation — Mme Fatou Diallo — 12/12/2026 à 08:00 — 20 000 FCFA. Reçu REC-2026-00118.", link: { route: "offres", tab: "achats" }, read: true },
      { id: L.uid("n"), at: T("2026-11-26T15:00:00"), type: "resultats", title: "Compte rendu disponible", body: "Le compte rendu de votre débriefing est disponible.", link: { route: "tests" }, read: true },
    ].sort((x, y) => y.at - x.at);
    L.send(state, { channel: "email", to: a.email, subject: "LAMIFI : votre paiement est confirmé. Votre reçu est disponible dans l'application.", body: "Bonjour Aïcha,\n\nMerci pour votre paiement.\nReçu : REC-2026-00118\nMontant : 20 000 FCFA\n\nLe reçu PDF est disponible dans votre espace (Offres › Mes achats).\n\nL'équipe LAMIFI", at: T("2026-12-10T10:12:00"), read: true });
    L.send(state, { channel: "push", to: a.tel, subject: "", body: "LAMIFI : rappel, rendez-vous demain à 10:00.", at: T("2026-12-10T08:00:00"), read: true });
    L.send(state, { channel: "sms", to: a.tel, subject: "", body: "LAMIFI : rappel, rendez-vous demain à 10:00.", at: T("2026-12-10T08:00:00"), read: true });
    L.send(state, { channel: "push", to: a.tel, subject: "", body: "LAMIFI : rappel, rendez-vous demain à 08:00.", at: T("2026-12-11T08:00:00"), read: false });
    state.outbox.sort((x, y) => y.at - x.at);

    /* ---------- Proche (autre compte fictif) : a acheté un code cadeau à transmettre ---------- */
    const p = L.newAccount({ email: L.DEMO.proche, prenom: "Awa", nom: "Traoré", tel: "+2250500000002", pwd: L.DEMO.pwd, langue: "fr" }, T("2026-12-01T10:00:00"));
    p.verified = true;
    p.consents.push({ type: "cgu", version: L.CONFIG.cgu.version, at: T("2026-12-01T10:01:00") });
    state.accounts[p.email] = p;
    const gOffer = { kind: "pass", id: "pass-test", qty: 2 };
    state.giftCodes[L.DEMO.giftCode] = { offer: gOffer, buyer: p.email, createdAt: T("2026-12-09T12:00:00"), expiresAt: L.addMonths(T("2026-12-09T12:00:00"), 12), usedBy: null, usedAt: null };
    p.gifts.push(L.DEMO.giftCode);
    p.purchases.push({ id: L.uid("ach"), at: T("2026-12-09T12:00:00"), libelle: "Cadeau — Pass test × 2", montant: 6000, moyen: "momo", recu: "REC-2026-00116", offer: gOffer, type: "cadeau", gift: L.DEMO.giftCode });

    return state;
  };
})(window.LAMIFI);
