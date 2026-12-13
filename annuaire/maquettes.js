/*
 * Registre des maquettes affichées par l'annuaire (index.html à la racine).
 *
 * Pour ajouter une maquette :
 *   1. créer le dossier à la racine : <projet>-<nom-maquette>/ (minuscules, tirets) ;
 *   2. ajouter une entrée dans MAQUETTES ci-dessous (et le projet dans PROJETS s'il est nouveau) ;
 *   3. incrémenter ?v= de maquettes.js dans index.html.
 *
 * Données descriptives uniquement : jamais de donnée réelle ni de secret ici.
 * (fichier .js plutôt que .json : l'annuaire doit s'ouvrir par double-clic, où fetch() est bloqué.)
 */
window.PROJETS = {
  "yodan-business": { nom: "YODAN Business / LAMIFI", couleur: "#0A4875" },
  "yodan-atmp-cnps": { nom: "YODAN ATMP — CNPS", couleur: "#1566AA" },
  "bspa-particuliers": { nom: "BSPA Particuliers", couleur: "#0b6e6e" },
  "lonaci": { nom: "Lonaci", couleur: "#3c210e" },
  "entreprise-mutuelle": { nom: "Entreprise & Mutuelle", couleur: "#296DA8" },
  "lamifi": { nom: "LAMIFI V2", couleur: "#002C4C" },
};

window.MAQUETTES = [
  {
    dossier: "lamifi-espace-praticien",
    projet: "lamifi",
    titre: "Espace praticien LAMIFI V2 (v1.5)",
    description: "Les 8 modules praticien : agenda, rendez-vous, téléconsultation web, dossiers et comptes rendus.",
    tests: true,
    ecrans: ["Connexion (+ 2FA, biométrie mobile)", "Inscription (profil, pièces, honoraires)", "Suivi d'agrément", "Tableau de bord", "Agenda (jour, semaine, mois)", "Semaine type et génération", "Congés", "Demandes", "Rendez-vous et détail", "Téléconsultation (pré-vérification, attente, salle, fin)", "Mes patients", "Dossier patient (clinique, comptes rendus, documents, ordonnances)", "Éditeur de compte rendu", "Signature DocuSign (simulée)", "Mes avis", "Support", "Notifications et préférences", "Mon compte (profil public avec photo, honoraires, pièces, sécurité, confidentialité)", "Mobile réduit (agenda, demandes)", "Tiroir Maquette"],
    roles: ["Praticien", "Visiteur"],
    maj: "2026-12-13",
  },
  {
    dossier: "lamifi-espace-patient",
    projet: "lamifi",
    titre: "Espace patient LAMIFI V2 (v1.6)",
    description: "Les 11 modules patient en style application mobile ; simulations dans un tiroir « Maquette ».",
    tests: true,
    ecrans: ["Connexion", "Inscription (4 étapes)", "Mot de passe oublié", "Accueil", "Praticiens", "Fiche praticien", "Réservation", "Mes rendez-vous", "Téléconsultation (pré-vérification, attente, appel)", "Tests (catalogue, passation, résultat, débriefing)", "Centre d'écoute", "Mon dossier (tuiles, journal en frise, partage par interrupteur)", "Offres & paiements (abonnements, pass, cadeaux)", "Support", "Notifications (groupées) et réglages", "Mon compte et menu Plus", "Urgences", "Tiroir Maquette (simulations, e-mails / SMS / push)"],
    roles: ["Patient", "Visiteur"],
    maj: "2026-12-13",
  },
  {
    dossier: "entreprise-mutuelle-emails",
    projet: "entreprise-mutuelle",
    titre: "E-mails de la plateforme",
    description: "Les 6 e-mails envoyés, aux couleurs du client ou de YODAN, sans donnée de santé.",
    tests: true,
    ecrans: ["Invitation", "Relance", "Code de vérification", "Résultat disponible", "Accès à la plateforme", "Invitation psychologue"],
    roles: ["Participant", "Comptes client", "Équipe YODAN", "Psychologue"],
    maj: "2026-12-10",
  },
  {
    dossier: "entreprise-mutuelle-email-invitation",
    projet: "entreprise-mutuelle",
    remplacePar: "entreprise-mutuelle-emails",
    titre: "E-mail d'invitation participant",
    description: "Invitation au bilan aux couleurs du client : logo, campagne et période.",
    tests: true,
    ecrans: ["E-mail"],
    roles: ["Participant"],
    maj: "2026-11-29",
  },
  {
    dossier: "entreprise-mutuelle-plateforme-v3",
    projet: "entreprise-mutuelle",
    titre: "Plateforme Entreprise & Mutuelle (v1.8 : listes en tableau, jauges seules, bloc signaux d'alerte)",
    description: "Rapport d'entretien généré, envoi au salarié, campagnes ciblées et rouvrables, onglet Entretiens de l'Admin Yodan. v1.7 : listes avec import, modèle CSV et enregistrement ; jauges graduées par seuils. v1.8 : listes en tableau CRUD (directions : nom + effectif ; participants sans direction), jauges A à D avec seuils et score moyen, carte signaux d'alerte à part, en nombres de bilans vert / orange / rouge (rouge = signal fort).",
    tests: true,
    ecrans: ["Connexion", "Parcours participant", "Clients", "Fiche client (effectifs par direction, options, liste des directions)", "Comptes", "Délais", "Campagnes (cible, rouvrir / prolonger)", "Tableau de bord (jauges, répartition par zone, signaux par question)", "Psychologues", "Entretiens (psychologue, Admin Yodan)", "Fiche d'entretien (rapport)", "Lien sécurisé du rapport (salarié)", "Participants", "Détail", "Validation / décisions", "À prendre en charge", "Historique"],
    roles: ["Participant", "Salarié (lien du rapport)", "Admin Yodan", "Psychologue", "Assistante sociale", "Médecin-conseil (niveau 1)", "Superviseur secondaire (niveau 2)", "Superviseur principal", "Administrateur"],
    maj: "2026-12-10",
  },
  {
    dossier: "entreprise-mutuelle-plateforme-v2",
    projet: "entreprise-mutuelle",
    titre: "Plateforme Entreprise & Mutuelle (v1.5 : entretien psychologue)",
    remplacePar: "entreprise-mutuelle-plateforme-v3",
    description: "Entretien psychologue, rapport et avis, puis décision : aucune prise en charge sans avis validé.",
    tests: true,
    ecrans: ["Connexion", "Parcours participant (3 consentements)", "Clients", "Comptes", "Délais", "Campagnes", "Psychologues", "Mes entretiens", "Fiche d'entretien", "Participants", "Détail", "Validation / décisions", "À prendre en charge", "Historique"],
    roles: ["Participant", "Admin Yodan", "Psychologue", "Assistante sociale", "Médecin-conseil (niveau 1)", "Superviseur secondaire (niveau 2)", "Superviseur principal", "Administrateur"],
    maj: "2026-11-30",
  },
  {
    dossier: "entreprise-mutuelle-plateforme",
    projet: "entreprise-mutuelle",
    titre: "Plateforme Entreprise & Mutuelle (complète)",
    description: "Tous les écrans du cahier des charges v1.4 : clients, campagnes, test BSPA, validation, prise en charge.",
    remplacePar: "entreprise-mutuelle-plateforme-v2",
    tests: true,
    ecrans: ["Connexion", "Parcours participant", "Clients", "Fiche client", "Comptes", "Délais", "Campagnes", "Tableau de bord", "Participants", "Détail", "Validation", "À prendre en charge", "Historique"],
    roles: ["Participant", "Admin Yodan", "Superviseur principal", "Administrateur", "Superviseur secondaire", "Validateur"],
    maj: "2026-11-21",
  },
  {
    dossier: "lonaci-parcours-jeu-responsable",
    projet: "lonaci",
    titre: "Parcours Jeu responsable",
    description: "Test ICJE du joueur, résultat, puis suivi des dossiers et des appels.",
    remplacePar: "lonaci-parcours-jeu-responsable-v2",
    ecrans: ["Formulaire", "Résultat", "Tableau de bord", "Historique et journaux internes"],
    roles: ["Joueur", "Lonaci", "YODAN"],
    maj: "2026-11-19",
  },
  {
    dossier: "lonaci-parcours-jeu-responsable-v2",
    projet: "lonaci",
    titre: "Parcours Jeu responsable (v2) : circuit Appel → Entretien → Prise en charge",
    description: "Mise à jour de la v1 : accepter au téléphone = pris en charge ; la prise en charge commence par un entretien avec un psychologue, qui la confirme ou l'annule. Lonaci ne voit que des chiffres.",
    tests: true,
    ecrans: ["Formulaire", "Résultat", "Tableau de bord", "Entretiens", "Fiche d'entretien", "Historique et journaux internes", "Psychologues"],
    remplacePar: "lonaci-parcours-jeu-responsable-v3",
    roles: ["Joueur", "Lonaci", "Admin YODAN", "Psychologue"],
    maj: "2026-12-10",
  },
  {
    dossier: "lonaci-parcours-jeu-responsable-v3",
    projet: "lonaci",
    titre: "Parcours Jeu responsable (v3) : Test → Entretien → À prendre en charge",
    description: "Demande de contact directement en entretien, fiche psychologue en fenêtre, rapport PDF, À prendre en charge, évaluations, export CSV par page.",
    tests: true,
    ecrans: ["Formulaire", "Résultat", "Tableau de bord", "Entretiens", "Fiche du dossier (fenêtre)", "À prendre en charge", "Évaluations", "Psychologues", "Historique et journaux internes"],
    roles: ["Joueur", "Lonaci", "Admin YODAN", "Psychologue"],
    maj: "2026-12-12",
  },
  {
    dossier: "yodan-atmp-cnps-graphes-admin-v2",
    projet: "yodan-atmp-cnps",
    titre: "Graphes admin ATMP (v2)",
    description: "Demandes, délais, évolution PCL-5 et comparaison des agences ; effectifs < 5 masqués.",
    tests: true,
    ecrans: ["Tableau de bord"],
    roles: ["Admin"],
    maj: "2026-12-10",
  },
];
