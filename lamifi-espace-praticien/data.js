/*
 * LAMIFI V2 — Espace praticien (maquette). Données de référence 100 % FICTIVES.
 * Praticiens, patients, honoraires, avis, comptes rendus : inventés. Aucun secret, aucune donnée réelle.
 * Les praticiens reprennent ceux de la maquette patient (lamifi-espace-patient) pour rester cohérents.
 */
window.LAMIFI = window.LAMIFI || {};
(function (L) {
  "use strict";

  /* ---------- Configuration « servie par le serveur » ---------- */
  L.CONFIG = {
    devise: "FCFA",
    fuseau: "Heure d'Abidjan (GMT)",
    partPraticien: 0.8,            // commission : 80 % praticien / 20 % LAMIFI (même hypothèse que la maquette patient)
    accesVisioAvantMin: 10,
    absentApresMin: 15,            // un RDV vidéo peut être marqué « Absent » 15 min après l'heure
    creneau: { min: 5, max: 120, defaut: 30 },
    generation: { defautSemaines: 4, maxSemaines: 12 }, // 4 ou 12 semaines : arbitrage DG Lot 0
    semaineDefaut: { jours: [1, 2, 3, 4, 5], debut: 8, fin: 17, pauseDebut: 12, pauseFin: 13, duree: 30, modalite: "les-deux" },
    rdvPayeConfirmeDoffice: false, // décision du 12/12/2026 : le praticien valide chaque demande, même payée en ligne (rien n'est imposé)
    rappelsH: [48, 24, 1],
    inactiviteMin: 15,
    pieces: { cvMo: 10, docMo: 20, formatsCv: ["pdf", "doc", "docx"], formatsDoc: ["pdf", "png", "jpg", "jpeg"], photoMo: 5, formatsPhoto: ["jpg", "jpeg", "png", "webp"], photoPx: 320 }, // photo : hypothèse 5 Mo
    specialitesOrdonnance: ["Psychiatre", "Médecin du travail", "Médecin généraliste"], // hypothèse : médecins uniquement (arbitrage DG Lot 0)
    seuilAvisMin: 1,
    cgu: { version: "CGU praticien v2.0 du 01/12/2026" },
  };
  L.SPECIALITES = ["Psychologue clinicien", "Psychologue du travail", "Psychothérapeute", "Psychiatre", "Médecin du travail", "Médecin généraliste"];
  L.LANGUES = ["FR", "EN"];
  L.JOURS_LONG = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
  L.MODALITES = { cabinet: "Cabinet", video: "Téléconsultation", "les-deux": "Cabinet et téléconsultation" };

  /* ---------- Machine à états des rendez-vous (UC09) ---------- */
  L.STATUTS = ["En attente", "Confirmé", "En cours", "Terminé", "Absent", "Refusé", "Annulé", "Expiré"];
  L.TRANSITIONS = {
    "En attente": ["Confirmé", "Refusé", "Expiré", "Annulé"],
    "Confirmé": ["En cours", "Terminé", "Absent", "Annulé"],
    "En cours": ["Terminé"],
    "Terminé": [], "Absent": [], "Refusé": [], "Annulé": [], "Expiré": [],
  };
  L.STATUT_COL = { "En attente": "orange", "Confirmé": "blue", "En cours": "violet", "Terminé": "green", "Absent": "red", "Refusé": "grey", "Annulé": "grey", "Expiré": "grey" };

  L.TICKET_CATS = ["Compte et agrément", "Agenda", "Rendez-vous", "Téléconsultation", "Dossiers patients", "Paiements et honoraires", "Autre"];
  L.NOTIF_TYPES = { demandes: "Nouvelles demandes et annulations", rappels: "Rappels de séance", avis: "Nouveaux avis", compte: "Compte et agrément", support: "Support" };
  L.CANAUX = { push: "Push mobile", email: "E-mail", whatsapp: "WhatsApp", sms: "SMS" };

  /* ---------- Praticiens (mêmes personnes que dans la maquette patient) ---------- */
  L.PRATICIENS_REF = [
    { id: "yao", civ: "Dr", prenom: "Marc", nom: "Yao", specialite: "Psychologue clinicien", langues: ["FR"], dateObtention: "2014-06-27", licence: "CI-PSY-04512", cabinet: "Cabinet Les Lauriers (fictif), Cocody — Abidjan", clinique: "",
      bio: "Accompagne l'anxiété, le stress professionnel et les périodes de transition. Approche intégrative.", email: "marc.yao@exemple.test", tel: "+2250700000101" },
    { id: "nguessan", civ: "Dr", prenom: "Jean-Luc", nom: "N'Guessan", specialite: "Psychiatre", langues: ["FR"], dateObtention: "2008-07-10", licence: "CI-MED-11873", cabinet: "Centre médical Horizon (fictif), Plateau — Abidjan", clinique: "Centre médical Horizon (fictif)",
      bio: "Troubles de l'humeur, troubles anxieux sévères, suivi médicamenteux en lien avec le médecin traitant.", email: "jl.nguessan@exemple.test", tel: "+2250700000102" },
    { id: "kouassi", civ: "Mme", prenom: "Inès", nom: "Kouassi", specialite: "Psychothérapeute", langues: ["FR", "EN"], dateObtention: "2021-09-15", licence: "CI-PSY-07730", cabinet: "Téléconsultation uniquement", clinique: "",
      bio: "Thérapies brèves, accompagnement des jeunes actifs, gestion du stress.", email: "ines.kouassi@exemple.test", tel: "+2250700000103" },
  ];

  /* ---------- Patients (fictifs) — identité côté « coffre identité », clinique rattachée par pseudonyme ---------- */
  L.PATIENTS_REF = [
    { id: "pat-aicha", pseudo: "PSN-7F3A", prenom: "Aïcha", nom: "Koffi", naissance: "1991-04-12", sexe: "Femme", tel: "+2250700000001", email: "aicha.koffi@exemple.test", salarie: "Société Alpha (fictive)",
      clinique: { taille: 168, poids: 64, allergies: "Pénicilline (fictif)", antecedents: "Épisode d'anxiété en 2023 (fictif)", traitements: "Aucun" } },
    { id: "pat-serge", pseudo: "PSN-2B91", prenom: "Serge", nom: "Kouadio", naissance: "1985-09-03", sexe: "Homme", tel: "+2250700000011", email: "serge.kouadio@exemple.test", salarie: "",
      clinique: { taille: 178, poids: 82, allergies: "Aucune", antecedents: "Aucun (fictif)", traitements: "Aucun" } },
    { id: "pat-mariam", pseudo: "PSN-C410", prenom: "Mariam", nom: "Touré", naissance: "1996-01-27", sexe: "Femme", tel: "+2250700000012", email: "mariam.toure@exemple.test", salarie: "Société Bêta (fictive)",
      clinique: { taille: 162, poids: 55, allergies: "Aucune", antecedents: "Troubles du sommeil (fictif)", traitements: "Mélatonine (fictif)" } },
    { id: "pat-paul", pseudo: "PSN-91DE", prenom: "Paul", nom: "Ehui", naissance: "1979-06-15", sexe: "Homme", tel: "+2250700000013", email: "paul.ehui@exemple.test", salarie: "",
      clinique: { taille: 174, poids: 90, allergies: "Arachide (fictif)", antecedents: "Hypertension (fictif)", traitements: "Amlodipine (fictif)" } },
    { id: "pat-ibrahim", pseudo: "PSN-5A07", prenom: "Ibrahim", nom: "Koné", naissance: "1993-11-30", sexe: "Homme", tel: "+2250700000014", email: "ibrahim.kone@exemple.test", salarie: "Société Gamma (fictive)",
      clinique: { taille: 181, poids: 76, allergies: "Aucune", antecedents: "Aucun (fictif)", traitements: "Aucun" } },
    { id: "pat-grace", pseudo: "PSN-E62C", prenom: "Grâce", nom: "Aka", naissance: "1988-03-08", sexe: "Femme", tel: "+2250700000015", email: "grace.aka@exemple.test", salarie: "",
      clinique: { taille: 165, poids: 70, allergies: "Aucune", antecedents: "Burn-out en 2025 (fictif)", traitements: "Sertraline 50 mg (fictif)" } },
  ];
  L.MOTIFS = ["Stress professionnel", "Anxiété", "Troubles du sommeil", "Suivi après burn-out", "Difficultés relationnelles", "Baisse de moral"];
})(window.LAMIFI);
