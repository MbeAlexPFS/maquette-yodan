/*
 * LAMIFI V2 — Espace patient (maquette). Données de référence 100 % FICTIVES.
 * Tarifs, numéros, praticiens, avis : inventés pour la maquette. Aucun secret, aucune donnée réelle.
 * Les questionnaires et leurs moteurs de calcul sont repris de YODAN-STREAM (yodanAnalytics, core/questionnaires).
 */
window.LAMIFI = window.LAMIFI || {};
(function (L) {
  "use strict";

  /* ---------- Configuration « servie par le serveur » (jamais codée en dur dans les écrans) ---------- */
  L.CONFIG = {
    devise: "FCFA",
    fuseau: "Heure d'Abidjan (GMT)",
    testsGratuits: ["phq9", "who5"], // dépistage de base toujours accessible sans payer (hypothèse maquette, à valider)
    partPraticien: 0.8,              // commission : 80 % praticien / 20 % LAMIFI (hypothèse maquette)
    reductionAnnuelle: 0.15,         // abonnement annuel : -15 %
    verrouCreneauMin: 15,
    accesVisioAvantMin: 10,
    dureeSeanceMin: 45,
    reportMaxJours: 14,
    otp: { validiteMin: 10, essais: 5, renvoiSec: 60 },
    connexion: { maxEchecs: 5, blocageMin: 15 },
    inactiviteMin: 15,
    passationExpirationH: 24,
    debriefing: { delaiH: 24 },
    cadeauValiditeMois: 12,
    ecoute: { numero: "+225 27 00 00 00 00", ouverture: 8, fermeture: 18, maxNumeros: 2, parPage: 20 },
    cgu: { version: "CGU v2.0 du 01/12/2026", confidentialite: "Politique de confidentialité v2.0" },
    conservationAns: 5,
  };

  /* ---------- Services et offres ---------- */
  L.SERVICES = {
    ecoute: { label: "Appels au centre d'écoute", court: "Écoute", unite: "appel", unites: "appels", icone: "☎" },
    consultation: { label: "Consultations", court: "Consultation", unite: "consultation", unites: "consultations", icone: "🩺" },
    debriefing: { label: "Débriefings de test", court: "Débriefing", unite: "débriefing", unites: "débriefings", icone: "💬" },
    test: { label: "Tests débloqués", court: "Test", unite: "test", unites: "tests", icone: "📝" },
  };
  L.SERVICE_ORDER = ["ecoute", "consultation", "debriefing", "test"];

  // Quotas MENSUELS (renouvelés chaque mois, y compris pour l'abonnement annuel).
  L.FORMULES = [
    { id: "essentiel", nom: "Essentiel", mensuel: 15000, quotas: { ecoute: 4, consultation: 1, debriefing: 0, test: 2 }, accroche: "Pour garder le contact" },
    { id: "serenite", nom: "Sérénité", mensuel: 30000, quotas: { ecoute: 8, consultation: 2, debriefing: 1, test: 5 }, accroche: "Le suivi régulier", conseille: true },
    { id: "integral", nom: "Intégral", mensuel: 55000, quotas: { ecoute: 15, consultation: 4, debriefing: 2, test: 10 }, accroche: "L'accompagnement complet" },
  ];

  // Pass à l'unité : tarif fixe par unité de service, quantité au choix.
  L.PASS = [
    { id: "pass-ecoute", service: "ecoute", nom: "Pass écoute", prix: 2000, validiteJ: 7 },
    { id: "pass-consultation", service: "consultation", nom: "Pass consultation", prix: 20000, validiteJ: 30 },
    { id: "pass-debriefing", service: "debriefing", nom: "Pass débriefing", prix: 10000, validiteJ: 30 },
    { id: "pass-test", service: "test", nom: "Pass test", prix: 3000, validiteJ: 90 },
  ];

  L.MOYENS = [
    { id: "momo", label: "Mobile Money", detail: "Paiement depuis votre compte Mobile Money (simulé)" },
    { id: "carte", label: "Carte bancaire", detail: "Visa / Mastercard (simulé)" },
  ];

  /* ---------- Praticiens fictifs et agendas (gabarit hebdomadaire : jour 0 = dimanche → heures de début) ---------- */
  L.PRATICIENS = [
    { id: "yao", civ: "Dr", prenom: "Marc", nom: "Yao", specialite: "Psychologue clinicien", langues: ["FR"], modes: ["cabinet", "video"],
      lieu: "Cabinet Les Lauriers (fictif), Cocody — Abidjan", ville: "Abidjan", experience: 12,
      bio: "Accompagne l'anxiété, le stress professionnel et les périodes de transition. Approche intégrative.",
      agenda: { 1: [9, 10, 11, 14, 15, 16], 3: [9, 10, 11, 14, 15, 16], 5: [9, 10, 11, 14, 15, 16] } },
    { id: "diallo", civ: "Mme", prenom: "Fatou", nom: "Diallo", specialite: "Psychothérapeute", langues: ["FR", "EN"], modes: ["video"],
      lieu: "Téléconsultation uniquement", ville: "—", experience: 9,
      bio: "Thérapies brèves (TCC), gestion des émotions, burn-out. Consultations en français et en anglais.",
      agenda: { 2: [8, 9, 10, 11, 17, 18], 4: [8, 9, 10, 11, 17, 18], 5: [8, 9, 10, 11, 17, 18], 6: [8, 9, 10, 11] } },
    { id: "nguessan", civ: "Dr", prenom: "Jean-Luc", nom: "N'Guessan", specialite: "Psychiatre", langues: ["FR"], modes: ["cabinet", "video"],
      lieu: "Centre médical Horizon (fictif), Plateau — Abidjan", ville: "Abidjan", experience: 18,
      bio: "Troubles de l'humeur, troubles anxieux sévères, suivi médicamenteux en lien avec le médecin traitant.",
      agenda: { 1: [14, 15, 16, 17], 4: [14, 15, 16, 17] } },
    { id: "bamba", civ: "Mme", prenom: "Clarisse", nom: "Bamba", specialite: "Psychologue du travail", langues: ["FR"], modes: ["video"],
      lieu: "Téléconsultation uniquement", ville: "—", experience: 7,
      bio: "Souffrance au travail, conflits, reconversion, retour après un arrêt. Créneaux à l'heure du déjeuner.",
      agenda: { 1: [12, 13], 2: [12, 13], 3: [12, 13], 4: [12, 13], 5: [12, 13] } },
    { id: "toure", civ: "M.", prenom: "Ibrahim", nom: "Touré", specialite: "Addictologue", langues: ["FR"], modes: ["cabinet", "video"],
      lieu: "Espace Santé Plus (fictif), Bouaké", ville: "Bouaké", experience: 10,
      bio: "Alcool, tabac, jeux, écrans : accompagnement sans jugement vers la réduction ou l'arrêt.",
      agenda: { 3: [9, 10, 11], 6: [9, 10, 11] } },
    { id: "mensah", civ: "Dr", prenom: "Sarah", nom: "Mensah", specialite: "Psychologue clinicienne", langues: ["EN", "FR"], modes: ["video"],
      lieu: "Téléconsultation uniquement", ville: "—", experience: 6,
      bio: "Expatriation, isolement, deuil, estime de soi. Créneaux en soirée.",
      agenda: { 2: [18, 19, 20], 3: [18, 19, 20], 4: [18, 19, 20] } },
  ];
  L.SPECIALITES = Array.from(new Set(L.PRATICIENS.map((p) => p.specialite)));

  // Avis déjà publiés (après modération), anonymes ou signés d'un prénom fictif.
  L.AVIS_INITIAUX = {
    yao: [[5, "Très à l'écoute, je me suis senti compris.", "Anonyme"], [4, "Ponctuel et rassurant.", "Koffi"], [5, "", "Anonyme"], [4, "Bons conseils concrets.", "Anonyme"]],
    diallo: [[5, "Séance en anglais parfaite, merci.", "Anonyme"], [5, "Des outils simples qui m'aident au quotidien.", "Mariam"], [4, "", "Anonyme"]],
    nguessan: [[4, "Explications claires.", "Anonyme"], [5, "", "Anonyme"]],
    bamba: [[5, "M'a aidée à préparer mon retour au travail.", "Anonyme"], [4, "Bien pour une pause déjeuner.", "Anonyme"], [5, "", "Serge"]],
    toure: [[5, "Aucun jugement, enfin.", "Anonyme"]],
    mensah: [],
  };

  /* ---------- Urgences (données embarquées : disponibles hors ligne) ---------- */
  // Numéros nationaux publics de Côte d'Ivoire (à revalider avant mise en production) + structures FICTIVES.
  L.URGENCES = [
    { cat: "medical", label: "SAMU — urgence médicale", numero: "185", ville: "Toutes", national: true },
    { cat: "pompiers", label: "Sapeurs-pompiers", numero: "180", ville: "Toutes", national: true },
    { cat: "police", label: "Police secours", numero: "170", ville: "Toutes", national: true },
    { cat: "psy", label: "Centre d'écoute LAMIFI (8h–18h)", numero: L.CONFIG.ecoute.numero, ville: "Toutes", national: true },
    { cat: "psy", label: "Service de psychiatrie — Hôpital Lagune (fictif)", numero: "+225 27 00 00 01 01", ville: "Abidjan" },
    { cat: "medical", label: "Urgences — Clinique du Parc (fictive)", numero: "+225 27 00 00 02 02", ville: "Abidjan" },
    { cat: "psy", label: "Unité d'écoute — CHR Centre (fictif)", numero: "+225 27 00 00 03 03", ville: "Bouaké" },
    { cat: "medical", label: "Urgences — Polyclinique des Lacs (fictive)", numero: "+225 27 00 00 04 04", ville: "Yamoussoukro" },
    { cat: "medical", label: "Urgences — Hôpital Côtier (fictif)", numero: "+225 27 00 00 05 05", ville: "San-Pédro" },
  ];
  L.URGENCE_CATS = { medical: "Médical", psy: "Psychologique", police: "Police", pompiers: "Pompiers" };
  L.CONSEILS = {
    fr: ["Vous n'êtes pas seul(e) : parlez à une personne de confiance, maintenant.", "Si vous êtes en danger immédiat, appelez le 185 (SAMU) ou le 170 (Police).",
      "Éloignez-vous de tout objet ou produit qui pourrait vous blesser.", "Respirez lentement : inspirez 4 secondes, soufflez 6 secondes, plusieurs fois.",
      "Restez dans un lieu où d'autres personnes sont présentes."],
    en: ["You are not alone: talk to someone you trust, right now.", "If you are in immediate danger, call 185 (ambulance) or 170 (police).",
      "Move away from anything you could use to hurt yourself.", "Breathe slowly: in for 4 seconds, out for 6 seconds, several times.",
      "Stay somewhere other people are around."],
  };

  /* ---------- Questionnaires (repris de yodanAnalytics) ---------- */
  const opts = (o) => Object.keys(o).map((k) => [Number(k), o[k]]).sort((a, b) => a[0] - b[0]);
  const items = (texts, o) => texts.map((t) => ({ t, opts: opts(o) }));
  const sum = (a) => a.reduce((s, v) => s + (v || 0), 0);
  const ind = (label, brut, echelle, couleur, niveau, interpretation, recommandation) => ({ label, brut, echelle, couleur, niveau, interpretation, recommandation });

  // PHQ-9 (core/questionnaires/phq9.py)
  const PHQ9 = {
    id: "phq9", nom: "Humeur et moral (PHQ-9)", court: "PHQ-9", minutes: 3, theme: "Humeur",
    description: "9 questions sur votre humeur des 2 dernières semaines.",
    consigne: "Au cours des 2 dernières semaines, à quelle fréquence avez-vous été gêné(e) par les problèmes suivants ?",
    items: items(["Peu d'intérêt ou de plaisir à faire les choses", "Sentiment de tristesse, de dépression ou de désespoir", "Difficultés à dormir (ou sommeil excessif)",
      "Sensation de fatigue ou de manque d'énergie", "Perte d'appétit ou excès alimentaire", "Sentiment d'échec ou dévalorisation",
      "Difficultés de concentration (ex. lire, travailler)", "Ralentissement physique/agitation observable par les autres",
      "Pensées que vous seriez mieux mort(e) ou de vous faire du mal"], { 0: "Jamais", 1: "Plusieurs jours", 2: "Plus de la moitié des jours", 3: "Presque tous les jours" }),
    // Signal critique : item 9 > 0, détecté dès la réponse (localement, même hors ligne).
    alerteItem: (idx, v) => idx === 8 && v > 0,
    score(r) {
      const raw = sum(r);
      let b;
      if (raw <= 4) b = ["green", "Peu ou pas de symptômes", "Votre score indique peu ou pas de symptômes dépressifs actuellement.", "Maintenez vos habitudes favorables au bien-être. Surveillez tout changement durable d'humeur. Demandez conseil si une souffrance existe malgré ce score."];
      else if (raw <= 9) b = ["orange", "Symptômes légers", "Votre score suggère des symptômes dépressifs légers. Ils peuvent être temporaires, mais doivent être surveillés s'ils persistent.", "Maintenez une routine de sommeil, d'activité et de contacts sociaux. Notez l'évolution de votre humeur. Parlez-en au centre d'écoute si la gêne dure ou augmente."];
      else if (raw <= 19) b = ["red", "Symptômes modérés", "Votre score indique des symptômes dépressifs modérés pouvant avoir un impact sur votre énergie, votre motivation ou votre quotidien.", "Prenez rendez-vous avec un professionnel du centre d'écoute. Informez une personne de confiance. Consultez rapidement si votre fonctionnement se dégrade."];
      else b = ["red", "Symptômes sévères", "Votre score indique des symptômes dépressifs sévères et une souffrance importante qui nécessite une évaluation professionnelle rapide.", "Contactez rapidement le centre d'écoute ou un professionnel de santé. Ne restez pas seul face à cette souffrance. En cas d'idées suicidaires ou de danger immédiat, contactez sans délai les services d'urgence locaux."];
      return { indicateurs: [ind("Symptômes dépressifs", raw, "0-27", b[0], b[1], b[2], b[3])], couleur: b[0], principal: raw, principalMax: 27, sensFavorable: "bas", alerte: r[8] > 0 };
    },
  };

  // WHO-5 (core/questionnaires/who5.py)
  const WHO5 = {
    id: "who5", nom: "Bien-être au travail (WHO-5)", court: "WHO-5", minutes: 2, theme: "Bien-être",
    description: "5 questions sur votre bien-être professionnel récent.",
    consigne: "Au cours des 2 dernières semaines :",
    items: items(["Au travail, je me suis senti(e) plein(e) d'énergie et motivé(e).", "J'ai ressenti du bien-être et de la satisfaction en accomplissant mes tâches professionnelles.",
      "J'ai eu le sentiment de bien gérer mon équilibre entre travail et vie personnelle.", "J'ai ressenti un climat de travail positif et des relations professionnelles harmonieuses.",
      "J'ai eu une attitude positive et optimiste face aux défis professionnels."], { 0: "Jamais", 1: "Rarement", 2: "Parfois", 3: "Souvent", 4: "Tout le temps" }),
    score(r) {
      const raw = sum(r);
      let b;
      if (raw <= 6) b = ["red", "Bien-être très faible", "Votre score indique un niveau de bien-être très faible qui mérite une attention rapide et une évaluation plus approfondie.", "Contactez rapidement le centre d'écoute ou un professionnel de santé. Ne restez pas isolé et sollicitez une personne de confiance. En cas d'idées suicidaires ou de danger immédiat, contactez sans délai les services d'urgence locaux."];
      else if (raw <= 13) b = ["orange", "Bien-être en baisse", "Votre score suggère une baisse de bien-être qui peut s'accompagner de fatigue, de stress ou d'une perte de motivation.", "Identifiez ce qui pèse actuellement sur votre bien-être. Renforcez sommeil, activité et soutien social. Parlez-en au centre d'écoute si cette baisse persiste."];
      else b = ["green", "Bien-être satisfaisant", "Votre score suggère un niveau de bien-être globalement satisfaisant au cours de la période évaluée.", "Continuez les activités qui soutiennent votre équilibre. Préservez vos temps de repos et vos relations positives. Surveillez toute baisse durable de votre bien-être."];
      return { indicateurs: [ind("Bien-être professionnel", raw, "0-20", b[0], b[1], b[2], b[3])], couleur: b[0], principal: raw, principalMax: 20, sensFavorable: "haut", alerte: false };
    },
  };

  // PSS-10 (core/questionnaires/pss10.py) : items 4, 6, 7, 9 inversés.
  const PSS_INV = [4, 6, 7, 9];
  const PSS10 = {
    id: "pss10", nom: "Stress perçu (PSS-10)", court: "PSS-10", minutes: 3, theme: "Stress",
    description: "10 questions sur votre stress du dernier mois.",
    consigne: "Au cours du dernier mois, à quelle fréquence…",
    items: items(["avez-vous été contrarié(e) par un événement inattendu ?", "vous êtes-vous senti(e) incapable de contrôler les choses importantes dans votre vie ?",
      "vous êtes-vous senti(e) nerveux(se) ou stressé(e) ?", "avez-vous eu le sentiment de bien maîtriser les choses ?",
      "avez-vous senti que les difficultés s'accumulaient au point de ne plus pouvoir les surmonter ?", "avez-vous eu confiance en votre capacité à résoudre vos problèmes personnels ?",
      "avez-vous estimé que les choses allaient comme vous le vouliez ?", "avez-vous eu le sentiment que vous ne pouviez pas maîtriser toutes les choses que vous aviez à faire ?",
      "avez-vous pu contrôler vos difficultés ?", "vous êtes-vous senti(e) dépassé(e) par les événements ?"], { 0: "Jamais", 1: "Presque jamais", 2: "Parfois", 3: "Assez souvent", 4: "Très souvent" }),
    score(r) {
      const raw = r.reduce((s, v, i) => s + (PSS_INV.includes(i + 1) ? 4 - v : v), 0);
      let b;
      if (raw <= 13) b = ["green", "Stress faible", "Votre score indique que vous percevez actuellement les situations de votre vie comme globalement gérables.", "Continuez les habitudes qui vous aident à récupérer. Préservez un bon équilibre entre effort et repos. Restez attentif à une hausse durable du stress."];
      else if (raw <= 26) b = ["orange", "Stress modéré", "Votre score montre un niveau de stress notable. Vous parvenez peut-être encore à faire face, mais certaines situations sollicitent fortement vos ressources.", "Identifiez vos principales sources de stress. Priorisez, déléguez et planifiez des pauses. Parlez-en au centre d'écoute si le stress persiste."];
      else b = ["red", "Stress élevé", "Votre score indique que vous vous sentez fortement dépassé ou sous pression. Ce niveau peut affecter votre sommeil, votre santé et votre efficacité.", "Contactez rapidement le centre d'écoute. Réduisez les sollicitations non essentielles et recherchez du soutien. Consultez un professionnel de santé si des symptômes physiques ou psychiques importants apparaissent."];
      return { indicateurs: [ind("Stress perçu", raw, "0-40", b[0], b[1], b[2], b[3])], couleur: b[0], principal: raw, principalMax: 40, sensFavorable: "bas", alerte: false };
    },
  };

  // HAD (core/questionnaires/had.py) : chaque item a ses propres réponses.
  const hadBand = (raw, kind) => {
    const anx = kind === "anx";
    if (raw <= 7) return ["green", "Pas de signe significatif", anx ? "Votre score ne montre pas de signes d'anxiété significatifs actuellement." : "Votre score ne montre pas de signes dépressifs significatifs actuellement.", anx ? "Continuez vos habitudes favorables au bien-être. Restez attentif à tout changement durable." : "Maintenez vos activités et liens sociaux protecteurs. Surveillez tout changement durable d'humeur."];
    if (raw <= 10) return ["orange", "Quelques signes", anx ? "Votre score révèle quelques signes d'anxiété. Ils peuvent être passagers, mais méritent d'être surveillés s'ils persistent." : "Votre score révèle quelques signes de baisse de l'humeur ou de motivation. Une surveillance est utile.", anx ? "Pratiquez une respiration lente ou une activité relaxante. Repérez les situations déclenchantes." : "Maintenez une routine de sommeil et d'activité. Parlez à une personne de confiance."];
    if (raw <= 14) return ["red", "Signes notables", anx ? "Votre score suggère une anxiété notable pouvant affecter votre concentration, votre sommeil ou votre bien-être." : "Votre score suggère des symptômes dépressifs notables pouvant affecter votre fonctionnement quotidien.", "Prenez rendez-vous au centre d'écoute. Consultez si les symptômes s'aggravent."];
    return ["red", "Signes importants", anx ? "Votre score indique des symptômes anxieux importants qui nécessitent une évaluation professionnelle rapide." : "Votre score indique une souffrance dépressive importante nécessitant une évaluation professionnelle rapide.", "Contactez rapidement le centre d'écoute ou un professionnel de santé. En cas de danger immédiat, contactez les services d'urgence locaux."];
  };
  const HAD = {
    id: "had", nom: "Anxiété et dépression (HAD)", court: "HAD", minutes: 4, theme: "Anxiété",
    description: "14 questions, 2 dimensions : anxiété et humeur.",
    consigne: "Choisissez la réponse qui correspond le mieux à ce que vous avez ressenti la semaine dernière.",
    items: [
      ["Je me sens tendu(e) ou énervé(e).", { 0: "Jamais", 1: "De temps en temps", 2: "Souvent", 3: "La plupart du temps" }],
      ["J'ai une sensation de peur, comme si quelque chose d'horrible allait m'arriver.", { 0: "Pas du tout", 1: "Un peu, mais cela ne m'inquiète pas", 2: "Oui, mais ce n'est pas trop grave", 3: "Oui, très nettement" }],
      ["Je me fais du souci.", { 0: "Très occasionnellement", 1: "Occasionnellement", 2: "Assez souvent", 3: "Très souvent" }],
      ["Je peux rester tranquillement assis(e) à ne rien faire et me sentir décontracté(e).", { 0: "Oui, quoi qu'il arrive", 1: "Oui, en général", 2: "Rarement", 3: "Jamais" }],
      ["J'éprouve des sensations de peur et j'ai l'estomac noué.", { 0: "Jamais", 1: "Parfois", 2: "Assez souvent", 3: "Très souvent" }],
      ["J'ai la bougeotte et n'arrive pas à tenir en place.", { 0: "Pas du tout", 1: "Pas tellement", 2: "Un peu", 3: "Oui, c'est tout à fait le cas" }],
      ["J'éprouve des sensations soudaines de panique.", { 0: "Jamais", 1: "Pas très souvent", 2: "Souvent", 3: "Vraiment très souvent" }],
      ["Je prends plaisir aux mêmes choses qu'autrefois.", { 0: "Oui, tout autant", 1: "Souvent", 2: "Un peu", 3: "Presque plus" }],
      ["Je ris facilement et je vois le bon côté des choses.", { 0: "Autant que par le passé", 1: "Plus autant qu'avant", 2: "Vraiment moins qu'avant", 3: "Plus du tout" }],
      ["Je suis de bonne humeur.", { 0: "La plupart du temps", 1: "Assez souvent", 2: "Rarement", 3: "Jamais" }],
      ["J'ai l'impression de fonctionner au ralenti.", { 0: "Jamais", 1: "Parfois", 2: "Très souvent", 3: "Presque toujours" }],
      ["Je ne m'intéresse plus à mon apparence.", { 0: "J'y prête autant attention que par le passé", 1: "Il se peut que je n'y fasse plus autant attention", 2: "Je n'y accorde pas autant d'attention que je devrais", 3: "Plus du tout" }],
      ["Je me réjouis d'avance à l'idée de faire certaines choses.", { 0: "Autant qu'avant", 1: "Un peu moins qu'avant", 2: "Bien moins qu'avant", 3: "Presque jamais" }],
      ["Je peux prendre plaisir à un bon livre, ou à une bonne émission de radio.", { 0: "Souvent", 1: "Parfois", 2: "Rarement", 3: "Très rarement" }],
    ].map(([t, o]) => ({ t, opts: opts(o) })),
    score(r) {
      const a = sum(r.slice(0, 7)), d = sum(r.slice(7));
      const ba = hadBand(a, "anx"), bd = hadBand(d, "dep");
      const rank = { green: 0, orange: 1, red: 2 };
      const worst = rank[ba[0]] >= rank[bd[0]] ? ba[0] : bd[0];
      return { indicateurs: [ind("Anxiété", a, "0-21", ...ba), ind("Humeur (dépression)", d, "0-21", ...bd)], couleur: worst, principal: a + d, principalMax: 42, sensFavorable: "bas", alerte: false };
    },
  };

  // AUDIT (partie alcool de core/questionnaires/addictions.py), avec saut conditionnel standard OMS :
  // « Jamais » à la question 1 → on passe directement aux questions 9 et 10 (questions sautées = 0 point).
  const AUDIT_FREQ = { 0: "Jamais", 1: "Moins d'1 fois par mois", 2: "1 fois par mois", 3: "1 fois par semaine", 4: "Chaque jour ou presque" };
  const AUDIT_HARM = { 0: "Non", 2: "Oui, mais pas dans les 12 derniers mois", 4: "Oui, dans les 12 derniers mois" };
  const AUDIT_SEUIL_CRITIQUE = 20; // zone IV (hypothèse à valider : « seuil AUDIT » de la fiche UC16)
  const AUDIT = {
    id: "audit", nom: "Consommation d'alcool (AUDIT)", court: "AUDIT", minutes: 3, theme: "Addictions",
    description: "10 questions sur votre consommation des 12 derniers mois.",
    consigne: "Ces questions portent sur votre consommation d'alcool au cours des 12 derniers mois. Vos réponses restent confidentielles.",
    items: [
      ["À quelle fréquence avez-vous consommé une boisson contenant de l'alcool ?", { 0: "Jamais", 1: "1 fois par mois ou moins", 2: "2 à 4 fois par mois", 3: "2 à 3 fois par semaine", 4: "4 fois par semaine ou plus" }],
      ["Combien de verres standards buvez-vous lors d'une journée ordinaire où vous consommez de l'alcool ?", { 0: "1 à 2", 1: "3 à 4", 2: "5 à 6", 3: "7 à 9", 4: "10 ou plus" }],
      ["À quelle fréquence avez-vous bu 6 verres standards ou plus en une seule occasion ?", AUDIT_FREQ],
      ["Combien de fois avez-vous constaté que vous n'étiez plus capable de vous arrêter de boire après avoir commencé ?", AUDIT_FREQ],
      ["Combien de fois votre consommation d'alcool vous a-t-elle empêché de faire ce qui était normalement attendu de vous ?", AUDIT_FREQ],
      ["Combien de fois avez-vous eu besoin de boire dès le matin pour vous remettre en forme après avoir beaucoup bu la veille ?", AUDIT_FREQ],
      ["Combien de fois avez-vous éprouvé un sentiment de culpabilité ou des remords après avoir bu ?", AUDIT_FREQ],
      ["Combien de fois avez-vous été incapable de vous souvenir de ce qui s'était passé la veille parce que vous aviez bu ?", AUDIT_FREQ],
      ["Vous êtes-vous blessé(e), ou avez-vous blessé quelqu'un, du fait de votre consommation d'alcool ?", AUDIT_HARM],
      ["Un proche ou un professionnel de santé s'est-il inquiété de votre consommation ou vous a-t-il conseillé de la diminuer ?", AUDIT_HARM],
    ].map(([t, o]) => ({ t, opts: opts(o) })),
    // Items 2 à 8 (index 1 à 7) sautés si la question 1 vaut « Jamais ».
    skip: (idx, resp) => idx >= 1 && idx <= 7 && resp[0] === 0,
    score(r) {
      const raw = sum(r);
      let b;
      if (raw <= 7) b = ["green", "Risque faible", "Zone I — Risque faible.", "Information et prévention ; réévaluation périodique."];
      else if (raw <= 15) b = ["orange", "Consommation à risque", "Zone II — Consommation à risque.", "Conseil bref centré sur la réduction du risque, objectifs partagés et suivi."];
      else if (raw <= 19) b = ["red", "Risque élevé", "Zone III — Risque élevé / usage nocif probable.", "Intervention brève renforcée, évaluation clinique et suivi rapproché."];
      else b = ["red", "Dépendance possible", "Zone IV — Trouble de l'usage ou dépendance possible.", "Évaluation diagnostique approfondie et orientation vers une prise en charge spécialisée."];
      return { indicateurs: [ind("Usage d'alcool", raw, "0-40", b[0], b[1], b[2], b[3])], couleur: b[0], principal: raw, principalMax: 40, sensFavorable: "bas", alerte: raw >= AUDIT_SEUIL_CRITIQUE };
    },
  };
  L.AUDIT_SEUIL_CRITIQUE = AUDIT_SEUIL_CRITIQUE;

  // BSPA-Y (core/questionnaires/bspa.py) : 22 items, 5 dimensions → radar, profil global.
  const SA = { 0: "Jamais", 1: "De temps en temps", 2: "Moins de la moitié du temps", 3: "Plus de la moitié du temps", 4: "La plupart du temps", 5: "Tout le temps" };
  const SB = { 0: "Jamais", 1: "Presque jamais", 2: "Parfois", 3: "Assez souvent", 4: "Très souvent" };
  const SC = { 0: "Jamais", 1: "Quelques fois par an", 2: "Une fois par mois", 3: "Quelques fois par mois", 4: "Une fois par semaine", 5: "Quelques fois par semaine", 6: "Chaque jour" };
  const SD = { 1: "Pas du tout d'accord", 2: "Plutôt pas d'accord", 3: "Neutre", 4: "Plutôt d'accord", 5: "Tout à fait d'accord" };
  const BSPA_ITEMS = []
    .concat(items(["Je me suis senti(e) de bonne humeur et joyeux(se)", "Je me suis senti(e) calme et détendu(e)", "Je me suis senti(e) actif(ve) et plein(e) d'énergie", "Je me suis réveillé(e) reposé(e) et prêt(e) pour la journée", "Ma vie quotidienne a été remplie de choses qui m'intéressent"], SA))
    .concat(items(["Vous avez été incapable de contrôler les choses importantes dans votre vie", "Vous vous êtes senti(e) confiant(e) dans votre capacité à gérer vos problèmes", "Vous avez eu l'impression que les choses allaient dans le bon sens pour vous", "Les difficultés ont tellement pesé que vous ne pouviez plus y faire face"], SB))
    .concat(items(["Je me sens vidé(e) émotionnellement par mon travail", "Je me sens épuisé(e) en fin de journée de travail", "Le matin, je me sens fatigué(e) à l'idée d'aller travailler", "Mon travail me demande un effort qui me pèse de plus en plus", "J'ai l'impression d'être à bout"], SC))
    .concat(items(["Ma charge de travail quotidienne est raisonnable et gérable", "Je me sens soutenu(e) par mon responsable quand j'en ai besoin", "Mon travail est reconnu à sa juste valeur", "Je trouve du sens dans ce que je fais au quotidien", "Les relations avec mes collègues sont globalement satisfaisantes"], SD))
    .concat([
      { t: "Dormez-vous suffisamment et vous sentez-vous reposé(e) au réveil la plupart du temps ?", opts: opts({ 0: "Oui, presque toujours", 1: "Parfois", 2: "Rarement ou jamais" }) },
      { t: "Avez-vous augmenté votre consommation de substances pour tenir (café, alcool, tabac, médicaments) ?", opts: opts({ 0: "Non, pas de changement", 1: "Légèrement", 2: "Oui, nettement" }) },
      { t: "Traversez-vous actuellement un évènement de vie difficile (deuil, séparation, maladie, difficultés financières) ?", opts: opts({ 0: "Non", 1: "Oui, mais je le gère bien", 2: "Oui, cela m'affecte fortement" }) },
    ]);
  const norm = (v, lo, hi) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
  const ZONE = { VERT: "green", ORANGE: "orange", ROUGE: "red" };
  const ZLAB = { VERT: "Satisfaisant", ORANGE: "Vigilance", ROUGE: "À prendre en charge" };
  L.bspaDimensions = function (r) {
    const a = r.slice(0, 5), b = r.slice(5, 9), c = r.slice(9, 14), d = r.slice(14, 19), e = r.slice(19, 22);
    const aBrut = sum(a), a100 = norm(aBrut, 0, 25);
    const zA = a100 >= 68 ? "VERT" : a100 >= 51 ? "ORANGE" : "ROUGE";
    const bT = b[0] + (4 - b[1]) + (4 - b[2]) + b[3];
    const zB = bT <= 7 ? "VERT" : bT <= 11 ? "ORANGE" : "ROUGE";
    const cT = sum(c), zC = cT <= 8 ? "VERT" : cT <= 14 ? "ORANGE" : "ROUGE";
    const dT = sum(d), zD = dT >= 20 ? "VERT" : dT >= 13 ? "ORANGE" : "ROUGE";
    const eT = sum(e), fort = e.some((v) => v === 2) || eT >= 4;
    const zE = fort ? "ROUGE" : eT <= 1 ? "VERT" : "ORANGE";
    return {
      A: { label: "Bien-être général", brut: aBrut, echelle: "0-25", zone: zA, sante: a100 },
      B: { label: "Stress perçu", brut: bT, echelle: "0-16", zone: zB, sante: 100 - norm(bT, 0, 16) },
      C: { label: "Épuisement émotionnel", brut: cT, echelle: "0-30", zone: zC, sante: 100 - norm(cT, 0, 30) },
      D: { label: "Vécu au travail", brut: dT, echelle: "5-25", zone: zD, sante: norm(dT, 5, 25) },
      E: { label: "Signaux d'alerte", brut: eT, echelle: "0-6", zone: zE, sante: 100 - norm(eT, 0, 6) },
      signalFort: fort,
    };
  };
  L.bspaProfil = function (r) {
    const dims = L.bspaDimensions(r), P = { VERT: 0, ORANGE: 1, ROUGE: 2 };
    const pE = dims.signalFort ? 2 : dims.E.zone === "ORANGE" ? 1 : 0;
    const score = P[dims.A.zone] + P[dims.B.zone] + P[dims.C.zone] + P[dims.D.zone] + pE;
    const nR = ["A", "B", "C", "D"].filter((k) => dims[k].zone === "ROUGE").length;
    let profil;
    if (score >= 6 || nR >= 2 || (dims.signalFort && nR >= 1)) profil = "ROUGE";
    else if (dims.signalFort) profil = "ORANGE";
    else if (score >= 3 || nR === 1) profil = "ORANGE";
    else profil = "VERT";
    return { profil, score, nR, dims };
  };
  const BSPA_TXT = {
    VERT: "Votre bilan ne met pas en évidence de signal significatif de détresse psychologique. Cela ne signifie pas qu'il n'existe aucune difficulté, mais plutôt qu'aucun élément important n'a été identifié à travers vos réponses.",
    ORANGE: "Votre bilan fait apparaître certaines tensions ou difficultés sur au moins une dimension, sans indiquer une situation de crise. Ces éléments méritent une attention particulière afin d'éviter qu'ils ne s'installent.",
    ROUGE: "Votre bilan met en évidence plusieurs éléments nécessitant une attention particulière et pouvant traduire un niveau élevé de difficulté psychologique. Si vous ressentez une détresse importante, parlez-en à un professionnel de santé.",
  };
  const BSPA_REC = { VERT: "Entretien de bilan conseillé : 15 à 20 minutes.", ORANGE: "Entretien de bilan conseillé : 30 à 45 minutes ; centre d'écoute disponible.", ROUGE: "Rendez-vous avec un psychologue recommandé sans délai (45 à 60 minutes)." };
  const BSPA = {
    id: "bspa", nom: "Bilan de santé psychologique (BSPA-Y)", court: "BSPA-Y", minutes: 7, theme: "Bilan complet",
    description: "22 questions, 5 dimensions : le bilan annuel complet.",
    consigne: "Répondez en pensant aux 2 dernières semaines (stress : au dernier mois).",
    items: BSPA_ITEMS,
    score(r) {
      const p = L.bspaProfil(r);
      const indic = ["A", "B", "C", "D", "E"].map((k) => ind(p.dims[k].label, p.dims[k].brut, p.dims[k].echelle, ZONE[p.dims[k].zone], ZLAB[p.dims[k].zone], "", ""));
      return {
        indicateurs: [ind("Profil global", p.score, "0-10", ZONE[p.profil], ZLAB[p.profil], BSPA_TXT[p.profil], BSPA_REC[p.profil])].concat(indic),
        couleur: ZONE[p.profil], principal: p.score, principalMax: 10, sensFavorable: "bas",
        radar: ["A", "B", "C", "D", "E"].map((k) => ({ label: p.dims[k].label, valeur: Math.round(p.dims[k].sante), couleur: ZONE[p.dims[k].zone] })),
        alerte: p.profil === "ROUGE",
      };
    },
  };

  L.TESTS = [PHQ9, WHO5, PSS10, HAD, AUDIT, BSPA];
  L.test = (id) => L.TESTS.find((t) => t.id === id);
  L.NIVEAU_COULEUR = { green: "Favorable", orange: "Vigilance", red: "Attention" };
})(window.LAMIFI);
