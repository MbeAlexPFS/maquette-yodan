/*
 * Plateforme Entreprise & Mutuelle (v1.6) — modèle, règles métier et données fictives.
 * v1.9 (14/12/2026) : libellé « Région/entreprise » (Mutuelle / Assurance) ; e-mail pro facultatif par région/entreprise ;
 *   titulaire du compte proposé comme premier participant ; psychologues facultatifs à la création ; onglet Équipe Yodan.
 * v1.11 (19/12/2026) : numéro d'assuré (Mutuelle / Assurance) au questionnaire général, format libre ; recherche par
 *   numéro d'assuré dans les listes Participants, Entretiens et Validation (Admin Yodan, psychologue).
 * v1.5 : entretien psychologue systématique ; avis orienté décision ;
 * aucune décision ni prise en charge avant la validation de l'avis ; le délai Mutuelle démarre à cette validation.
 * v1.6 : avis du psychologue (concordance, synthèse, orientation) et rapport d'entretien GÉNÉRÉ dans l'application
 * (deux versions : complète / salarié), envoi au salarié par lien sécurisé 24 h, export PDF ; campagnes ciblant plusieurs
 * directions ; option client « le superviseur principal crée des campagnes » ; réponses défavorables par question ;
 * effectif daté par direction / région.
 * v1.8 (10/12/2026) : listes saisies dans un tableau (directions : nom + effectif ; participants : nom, prénom, e-mail, téléphone,
 * sans direction : la personne la choisit au questionnaire) ; dimensions du tableau de bord en jauges seules ; répartition
 * des bilans par zone pour chaque partie (E : rouge = signal fort).
 * Toutes les données sont générées à partir des faits (réponses, dates, décisions) ;
 * les statuts (couleur, prise en charge, délai, suivi) sont CALCULÉS par les mêmes fonctions que les écrans.
 * Score BSPA : seuils recopiés de bspa_particuliers/app/bspa_core.py (source auditée : Yodan-Analytics.hybride).
 * Maquette : données 100 % fictives (e-mails @*.exemple.test), aucun secret.
 */
"use strict";

(function () {
  const T = window.EM_TEXTES;
  const D = 86400000;
  const H = 3600000;

  /* ================= Référentiels ================= */
  const SECTEURS = [
    ["A", "Agriculture, sylviculture et pêche"],
    ["B", "Activités extractives"],
    ["C", "Activités de fabrication"],
    ["D", "Production et distribution d'électricité, de gaz, de vapeur et d'air conditionné"],
    ["E", "Production et distribution d'eau, assainissement, traitement des déchets et dépollution"],
    ["F", "Construction"],
    ["G", "Commerce ; réparation d'automobiles et de motocycles"],
    ["H", "Transports et entreposage"],
    ["I", "Activités d'hébergement et de restauration"],
    ["J", "Information et communication"],
    ["K", "Activités financières et d'assurance"],
    ["L", "Activités immobilières"],
    ["M", "Activités spécialisées, scientifiques et techniques"],
    ["N", "Activités de services de soutien et de bureau"],
    ["O", "Activités d'administration publique"],
    ["P", "Enseignement"],
    ["Q", "Activités pour la santé humaine et l'action sociale"],
    ["R", "Activités artistiques, sportives et récréatives"],
    ["S", "Autres activités de services"],
    ["T", "Activités des ménages en tant qu'employeurs ; activités indifférenciées de production des ménages"],
    ["U", "Activités des organisations extraterritoriales"],
  ];

  /* Clés de rôle conservées depuis la v1.4 (VALIDATEUR = médecin-conseil, superviseur niveau 1). */
  const ROLES = {
    ADMIN_YODAN: "Admin Yodan",
    PSYCHOLOGUE: "Psychologue",
    SUP_PRINCIPAL: "Superviseur principal",
    ADMIN_MUTUELLE: "Administrateur",
    ASSISTANTE_SOCIALE: "Assistante sociale",
    SUP_SECONDAIRE: "Superviseur secondaire (niveau 2)",
    VALIDATEUR: "Médecin-conseil (niveau 1)",
  };
  /* Rôles disponibles par type de client (CdC § 3.1 + v1.5). Le psychologue est un compte Yodan (sans client). */
  const ROLES_BY_TYPE = {
    E: ["SUP_PRINCIPAL"],
    M: ["ADMIN_MUTUELLE", "ASSISTANTE_SOCIALE", "SUP_PRINCIPAL", "SUP_SECONDAIRE", "VALIDATEUR"],
  };
  const UNIT_WORD = { E: { one: "direction", many: "directions", One: "Direction", Many: "Directions" }, M: { one: "région/entreprise", many: "régions/entreprises", One: "Région/entreprise", Many: "Régions/entreprises" } };

  const ZONES = ["VERT", "ORANGE", "ROUGE"];
  const ZONE = {
    VERT: { couleur: "Vert", risque: "Risque faible", libelle: "Satisfaisant", statut: "Risque faible" },
    ORANGE: { couleur: "Orange", risque: "Risque modéré", libelle: "Vigilance", statut: "Risque modéré" },
    ROUGE: { couleur: "Rouge", risque: "Risque critique", libelle: "À prendre en charge", statut: "Risque critique" },
  };

  /* ================= BSPA ================= */
  const SCALES = {
    A: ["Jamais", "De temps en temps", "Moins de la moitié du temps", "Plus de la moitié du temps", "La plupart du temps", "Tout le temps"],
    B: ["Jamais", "Presque jamais", "Parfois", "Assez souvent", "Très souvent"],
    C: ["Jamais", "Quelques fois par an", "Une fois par mois", "Quelques fois par mois", "Une fois par semaine", "Quelques fois par semaine", "Chaque jour"],
    D: ["Pas du tout d'accord", "Plutôt pas d'accord", "Neutre", "Plutôt d'accord", "Tout à fait d'accord"],
    E1: ["Oui, presque toujours", "Parfois", "Rarement ou jamais"],
    E2: ["Non, pas de changement", "Légèrement", "Oui, nettement"],
    E3: ["Non", "Oui, mais je le gère bien", "Oui, cela m'affecte fortement"],
  };
  /* value offset : l'échelle D va de 1 à 5, les autres commencent à 0. */
  const SECTIONS = [
    { key: "A", titre: "Bien-être général", consigne: "Au cours des deux dernières semaines…", scale: "A", offset: 0, items: [
      "Je me suis senti(e) de bonne humeur et joyeux(se)",
      "Je me suis senti(e) calme et détendu(e)",
      "Je me suis senti(e) actif(ve) et plein(e) d'énergie",
      "Je me suis réveillé(e) reposé(e) et prêt(e) pour la journée",
      "Ma vie quotidienne a été remplie de choses qui m'intéressent",
    ] },
    { key: "B", titre: "Stress perçu", consigne: "Au cours du dernier mois, à quelle fréquence…", scale: "B", offset: 0, items: [
      "Vous avez été incapable de contrôler les choses importantes dans votre vie",
      "Vous vous êtes senti(e) confiant(e) dans votre capacité à gérer vos problèmes",
      "Vous avez eu l'impression que les choses allaient dans le bon sens pour vous",
      "Les difficultés ont tellement pesé que vous ne pouviez plus y faire face",
    ] },
    { key: "C", titre: "Épuisement", consigne: "À quelle fréquence ressentez-vous ceci ?", scale: "C", offset: 0, items: [
      "Je me sens vidé(e) émotionnellement par mon travail",
      "Je me sens épuisé(e) en fin de journée de travail",
      "Le matin, je me sens fatigué(e) à l'idée d'aller travailler",
      "Mon travail me demande un effort qui me pèse de plus en plus",
      "J'ai l'impression d'être à bout",
    ] },
    { key: "D", titre: "Vécu au travail", consigne: "Êtes-vous d'accord avec ces affirmations ?", scale: "D", offset: 1, items: [
      "Ma charge de travail quotidienne est raisonnable et gérable",
      "Je me sens soutenu(e) par mon responsable quand j'en ai besoin",
      "Mon travail est reconnu à sa juste valeur",
      "Je trouve du sens dans ce que je fais au quotidien",
      "Les relations avec mes collègues sont globalement satisfaisantes",
    ] },
    { key: "E", titre: "Signaux d'alerte", consigne: "Pour finir, trois questions sur votre situation actuelle.", scale: null, offset: 0, items: [
      { text: "Dormez-vous suffisamment et vous sentez-vous reposé(e) au réveil la plupart du temps ?", scale: "E1" },
      { text: "Avez-vous augmenté votre consommation de substances pour tenir (café, alcool, tabac, médicaments) ?", scale: "E2" },
      { text: "Traversez-vous actuellement un évènement de vie difficile (deuil, séparation, maladie, difficultés financières) ?", scale: "E3" },
    ] },
  ];
  const N_ITEMS = 22;
  const DIMS = [
    { key: "A", label: "Bien-être", source: "WHO-5", positive: true },
    { key: "B", label: "Stress perçu", source: "PSS-4", positive: false },
    { key: "C", label: "Épuisement", source: "MBI-EE", positive: false },
    { key: "D", label: "Vécu au travail", source: "QVT-5", positive: true },
    { key: "E", label: "Signaux d'alerte", source: "", positive: false },
  ];

  /*
   * Sens de chaque question : « + » plus la valeur est haute, mieux c'est ; « - » l'inverse.
   * PSS-4 : questions 2 et 3 inversées (comme dans le score). Partie E : 0 = favorable, 2 = défavorable.
   */
  const ITEM_SENS = ["+", "+", "+", "+", "+", "-", "+", "+", "-", "-", "-", "-", "-", "-", "+", "+", "+", "+", "+", "-", "-", "-"];
  /**
   * Nombre de réponses les plus défavorables comptées comme « signal fort » (décision du 05/12/2026) :
   * question à 3 choix ⇒ la dernière seulement ; 4 choix ou plus ⇒ les deux dernières.
   */
  const signalNiveaux = (nbChoix) => (nbChoix <= 3 ? 1 : 2);
  /** Les 22 questions à plat, avec les valeurs (et libellés) défavorables : base de « Ce que disent les réponses ». */
  const QUESTIONS = (() => {
    const out = [];
    SECTIONS.forEach((s) => s.items.forEach((it) => {
      const q = out.length, labels = SCALES[typeof it === "string" ? s.scale : it.scale];
      const values = labels.map((l, i) => i + s.offset);
      const n = signalNiveaux(values.length);
      const defav = ITEM_SENS[q] === "+" ? values.slice(0, n) : values.slice(-n);
      out.push({ q, part: s.key, partTitre: s.titre, text: typeof it === "string" ? it : it.text, defav, defavLabels: defav.map((v) => labels[v - s.offset]) });
    }));
    return out;
  })();

  const norm = (raw, min, max) => Math.max(0, Math.min(100, ((raw - min) / (max - min)) * 100));
  const zA = (s) => (s >= 68 ? "VERT" : s >= 51 ? "ORANGE" : "ROUGE");
  const zB = (t) => (t <= 7 ? "VERT" : t <= 11 ? "ORANGE" : "ROUGE");
  const zC = (t) => (t <= 8 ? "VERT" : t <= 14 ? "ORANGE" : "ROUGE");
  const zD = (t) => (t >= 20 ? "VERT" : t >= 13 ? "ORANGE" : "ROUGE");
  const PTS = { VERT: 0, ORANGE: 1, ROUGE: 2 };

  /*
   * Zones des dimensions pour le tableau de bord (v1.7, décision du 09/12/2026) : on applique les fonctions de zone du moteur
   * BSPA (bspa_core.py / app/Domain/Bspa/BspaScorer.php : zA…zD ci-dessus) au SCORE BRUT MOYEN des bilans, sans conversion.
   * Libellés et lectures recopiés du moteur (Indicator.reading).
   */
  const DIM_ECHELLE = { A: [0, 25], B: [0, 16], C: [0, 30], D: [5, 25], E: [0, 6] };
  const DIM_ZONE_LIB = { VERT: "Bon", ORANGE: "Modéré", ROUGE: "Préoccupant" };
  const DIM_LECTURE = {
    A: "Seuils : ≥68/100 Bon, 51-67 Modéré, <51 Préoccupant.",
    B: "Seuils (score brut sur 16) : ≤7 Bon, 8-11 Modéré, >11 Préoccupant.",
    C: "Seuils (score brut sur 30) : ≤8 Bon, 9-14 Modéré, >14 Préoccupant.",
    D: "Seuils (score brut sur 5-25) : ≥20 Bon, 13-19 Modéré, <13 Préoccupant.",
    E: "Préoccupant si un item est au niveau maximal ou si le total atteint 4/6 ; sinon Bon (≤1) ou Modéré.",
  };
  /** Zone d'un score brut (moyen ou individuel) avec les fonctions du moteur. E : partie numérique seulement (total ≥ 4 ⇒ rouge) ; l'item à 2 n'est visible que bilan par bilan. */
  function dimZone(key, brut) {
    if (key === "A") { return zA(norm(brut, 0, 25)); }
    if (key === "E") { return brut >= 4 ? "ROUGE" : brut <= 1 ? "VERT" : "ORANGE"; }
    return { B: zB, C: zC, D: zD }[key](brut);
  }
  /** Seuils du moteur ramenés sur 100, pour placer les traits de la jauge : { sens, vert, orange }. */
  const DIM_SEUILS = {
    A: { sens: "+", vert: 68, orange: 51 },
    B: { sens: "-", vert: norm(7, 0, 16), orange: norm(11, 0, 16) },
    C: { sens: "-", vert: norm(8, 0, 30), orange: norm(14, 0, 30) },
    D: { sens: "+", vert: norm(20, 5, 25), orange: norm(13, 5, 25) },
    E: { sens: "-", vert: norm(1, 0, 6), orange: norm(4, 0, 6) },
  };
  /** Bandes colorées de la jauge, de 0 à 100 : [{ from, to, zone }]. */
  function dimBands(key) {
    const t = DIM_SEUILS[key], lo = Math.min(t.vert, t.orange), hi = Math.max(t.vert, t.orange);
    const z = t.sens === "+" ? ["ROUGE", "ORANGE", "VERT"] : ["VERT", "ORANGE", "ROUGE"];
    return [{ from: 0, to: lo, zone: z[0] }, { from: lo, to: hi, zone: z[1] }, { from: hi, to: 100, zone: z[2] }];
  }

  /** Score BSPA complet à partir des 22 réponses (bornes : A 0-5, B 0-4, C 0-6, D 1-5, E 0-2). */
  function scoreBspa(r) {
    if (!Array.isArray(r) || r.length !== N_ITEMS) { throw new Error("22 réponses attendues"); }
    const a = r.slice(0, 5), b = r.slice(5, 9), c = r.slice(9, 14), d = r.slice(14, 19), e = r.slice(19, 22);
    const sum = (x) => x.reduce((s, v) => s + v, 0);
    const aBrut = sum(a), a100 = norm(aBrut, 0, 25);
    const bTot = b[0] + (4 - b[1]) + (4 - b[2]) + b[3];
    const cTot = sum(c), dTot = sum(d), eTot = sum(e);
    const signalFort = e.some((v) => v === 2) || eTot >= 4;
    const dims = {
      A: { brut: aBrut, s100: a100, zone: zA(a100), echelle: "0-25" },
      B: { brut: bTot, s100: norm(bTot, 0, 16), zone: zB(bTot), echelle: "0-16" },
      C: { brut: cTot, s100: norm(cTot, 0, 30), zone: zC(cTot), echelle: "0-30" },
      D: { brut: dTot, s100: norm(dTot, 5, 25), zone: zD(dTot), echelle: "5-25" },
      E: { brut: eTot, s100: norm(eTot, 0, 6), zone: signalFort ? "ROUGE" : eTot <= 1 ? "VERT" : "ORANGE", echelle: "0-6" },
    };
    const ptsE = signalFort ? 2 : dims.E.zone === "ORANGE" ? 1 : 0;
    const scoreGlobal = PTS[dims.A.zone] + PTS[dims.B.zone] + PTS[dims.C.zone] + PTS[dims.D.zone] + ptsE;
    const nRouges = ["A", "B", "C", "D"].filter((k) => dims[k].zone === "ROUGE").length;
    let profil;
    if (scoreGlobal >= 6 || nRouges >= 2 || (signalFort && nRouges >= 1)) { profil = "ROUGE"; }
    else if (signalFort || scoreGlobal >= 3 || nRouges === 1) { profil = "ORANGE"; }
    else { profil = "VERT"; }
    return { profil, scoreGlobal, nRouges, signalFort, dims };
  }

  /* ================= IMC ================= */
  function imc(poidsKg, tailleCm) {
    if (!(poidsKg > 0) || !(tailleCm > 0)) { return null; }
    const m = tailleCm / 100;
    return Math.round((poidsKg / (m * m)) * 10) / 10;
  }
  function imcCategorie(v) { return v == null ? null : T.imc.find((c) => v >= c.min && v < c.max); }
  function imcMessage(v) { return v == null ? "" : T.imcMessages.find((m) => v < m.max).message; }
  function imcGroupe(v) {
    if (v == null) { return null; }
    if (v < 18.5) { return "Insuffisance pondérale"; }
    if (v < 25) { return "Corpulence normale"; }
    if (v < 30) { return "Surpoids"; }
    return "Obésité";
  }

  /* ================= Questionnaire général ================= */
  const OPTIONS = {
    genre: ["Femme", "Homme", "Non précisé"],
    age: ["18-25 ans", "26-35 ans", "36-45 ans", "46-55 ans", "56 ans et plus"],
    anciennete: ["Moins d'1 an", "1 à 5 ans", "6 à 10 ans", "Plus de 10 ans"],
    antecedents: ["Maladie chronique", "Trouble psychique", "Handicap physique", "Handicap psychique"],
  };
  /* Groupes du tableau de bord (§ 6.3 « Répartition par groupe » + éléments ajoutés). */
  const GROUPS = [
    { key: "genre", label: "Genre", values: OPTIONS.genre, get: (r) => [r.genre], defaut: true },
    { key: "age", label: "Tranche d'âge", values: OPTIONS.age, get: (r) => [r.age], defaut: true },
    { key: "ancEnt", label: "Ancienneté dans l'entreprise", values: OPTIONS.anciennete, get: (r) => [r.ancEnt], defaut: true },
    { key: "ancPoste", label: "Ancienneté au poste", values: OPTIONS.anciennete, get: (r) => [r.ancPoste] },
    { key: "imc", label: "Corpulence (IMC)", values: ["Insuffisance pondérale", "Corpulence normale", "Surpoids", "Obésité"], get: (r) => [imcGroupe(imc(r.poids, r.taille))] },
    { key: "antecedents", label: "Antécédents médicaux", values: ["Aucun", ...OPTIONS.antecedents], get: (r) => (r.antecedents.length ? r.antecedents : ["Aucun"]), multi: true },
  ];
  const SEUIL_ANONYMAT = 5;

  /* ================= Utilitaires ================= */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const day = (iso) => Date.parse(iso + "T00:00:00Z");
  const days = (ms) => Math.floor(ms / D);
  const pad = (n) => String(n).padStart(2, "0");
  function fmtDate(ts) { if (ts == null) { return "—"; } const d = new Date(ts); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; }
  function fmtDateTime(ts) { if (ts == null) { return "—"; } const d = new Date(ts); return `${fmtDate(ts)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; }
  function isoDate(ts) { const d = new Date(ts); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
  const domainOf = (email) => String(email || "").trim().toLowerCase().split("@")[1] || "";
  const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || "").trim());
  const isPhone = (s) => String(s || "").replace(/[\s.+-]/g, "").replace(/^225/, "").length === 10 && /^[\d\s.+-]+$/.test(String(s));
  /*
   * Numéro d'assuré (v1.11, 19/12/2026) : demandé au questionnaire général des clients Mutuelle / Assurance seulement.
   * Aucun format imposé pour l'instant : lettres et chiffres, séparateurs espace - / . tolérés, 30 caractères au plus.
   * Finalité : permettre à Yodan de retrouver l'adhérent dans les listes du client (entretiens, participants, validation).
   */
  const ASSURE_MAX = 30;
  const isNumeroAssure = (s) => { const v = String(s || "").trim(); return v.length > 0 && v.length <= ASSURE_MAX && /^[A-Za-z0-9 ./-]+$/.test(v) && /[A-Za-z0-9]/.test(v); };
  /** Forme de comparaison : majuscules, sans espace ni séparateur (« mb-482 193 » = « MB482193 »). */
  const normAssure = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  /** Filtre de recherche : « contient », insensible à la casse et aux séparateurs. Filtre vide ⇒ tout passe ; ligne sans numéro ⇒ exclue. */
  const matchAssure = (value, query) => !normAssure(query) || (!!value && normAssure(value).includes(normAssure(query)));

  /* ================= Couleurs du thème client ================= */
  function hexToRgb(hex) { const h = hex.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16)); }
  function rgbToHex(rgb) { return "#" + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join(""); }
  function luminance(hex) { return hexToRgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); }
  function contrast(a, b) { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }
  function darken(hex, f) { return rgbToHex(hexToRgb(hex).map((v) => v * (1 - f))); }
  /** Thème client : texte sur fond couleur (blanc ou bleu nuit) et variante assez foncée pour du texte sur blanc. */
  function theme(hex) {
    const primary = /^#[0-9a-f]{6}$/i.test(hex || "") ? hex : "#296DA8";
    const onPrimary = contrast(primary, "#ffffff") >= 4.5 ? "#ffffff" : "#002C4C";
    let ink = primary, f = 0;
    while (contrast(ink, "#ffffff") < 4.5 && f < 1) { f += 0.05; ink = darken(primary, f); }
    return { primary, onPrimary, ink, soft: rgbToHex(hexToRgb(primary).map((v) => v + (255 - v) * 0.88)) };
  }

  /* ================= Accès aux données ================= */
  const byId = (list, id) => list.find((x) => x.id === id);
  const clientOf = (db, x) => byId(db.clients, x.clientId);
  const campaignOf = (db, x) => byId(db.campaigns, x.campaignId);
  const unitOf = (db, clientId, unitId) => (byId(db.clients, clientId)?.units || []).find((u) => u.id === unitId);

  function campaignStatus(c, now) {
    if (now < day(c.start)) { return "A_VENIR"; }
    if (now >= day(c.end) + D) { return "TERMINEE"; }
    return "EN_COURS";
  }
  const CAMPAIGN_STATUS = { A_VENIR: "À venir", EN_COURS: "En cours", TERMINEE: "Terminée" };

  /** Dernière valeur d'une liste datée [{ date, valeur }] à la date `ts` (null si rien n'est enregistré avant). */
  function latestAt(list, ts) {
    const l = (list || []).filter((e) => day(e.date) <= ts).sort((a, b) => day(a.date) - day(b.date));
    return l.length ? l[l.length - 1].valeur : null;
  }
  /** Effectif global enregistré à la date de lancement de la campagne (décision 11). */
  function effectifAt(client, ts) { return latestAt(client.effectifs, ts); }
  /** Effectif d'une direction / région à une date (saisi à la main, daté comme l'effectif global). */
  function unitEffectifAt(unit, ts) { return unit ? latestAt(unit.effectifs, ts) : null; }
  /** Somme des effectifs de plusieurs directions ; null si l'une n'a pas d'effectif à cette date. */
  function sumUnitsAt(client, unitIds, ts) {
    const v = unitIds.map((id) => unitEffectifAt(client.units.find((u) => u.id === id), ts));
    return !v.length || v.some((x) => x == null) ? null : v.reduce((s, x) => s + x, 0);
  }
  /**
   * Écart entre l'effectif global et la somme des directions à une date. Simple avertissement : la saisie n'est jamais bloquée
   * (décision du 04/12/2026 : les deux valeurs sont saisies séparément).
   */
  function effectifGap(client, ts) {
    const global = effectifAt(client, ts);
    const vals = client.units.map((u) => ({ nom: u.nom, valeur: unitEffectifAt(u, ts) }));
    const missing = vals.filter((x) => x.valeur == null).map((x) => x.nom);
    const somme = vals.reduce((s, x) => s + (x.valeur || 0), 0);
    return { global, somme, missing, ecart: global == null ? null : somme - global, ok: !missing.length && global === somme };
  }
  /** Directions / régions couvertes par une campagne : celles ciblées, sinon toutes celles du client. */
  function campaignUnitIds(db, k) { return k.unitIds && k.unitIds.length ? k.unitIds.slice() : byId(db.clients, k.clientId).units.map((u) => u.id); }
  /**
   * E-mail pro par région/entreprise (v1.9, 14/12/2026, Mutuelle / Assurance) : facultatif, comme celui du client.
   * Domaine retenu pour une région/entreprise : le sien, sinon celui du client, sinon aucun (ouverte à tous).
   * Hypothèse à valider : le domaine de la région/entreprise remplace celui du client (il ne s'y ajoute pas).
   */
  function unitDomain(client, unit) { return domainOf(unit && unit.emailPro) || domainOf(client.emailPro); }
  /** Domaines exigés par une campagne (ses régions/entreprises), sans doublon ; [] si l'une d'elles est ouverte à tous. */
  function campaignDomains(db, k) {
    const c = byId(db.clients, k.clientId), doms = campaignUnitIds(db, k).map((id) => unitDomain(c, c.units.find((u) => u.id === id)));
    return doms.some((d) => !d) ? [] : [...new Set(doms)];
  }
  /** Régions/entreprises de la campagne qui acceptent cet e-mail (domaine identique ou aucun domaine exigé). */
  function unitsForEmail(db, k, email) {
    const c = byId(db.clients, k.clientId), dom = domainOf(email);
    return campaignUnitIds(db, k).filter((id) => { const d = unitDomain(c, c.units.find((u) => u.id === id)); return !d || d === dom; });
  }
  const domainsText = (doms) => doms.map((d) => `@${d}`).join(", ");
  /** Option client réglée par l'Admin Yodan : le superviseur principal peut créer des campagnes. */
  const supCreatesCampaigns = (client) => !!(client && client.options && client.options.supCreeCampagnes);

  /* ================= Entretien psychologue (v1.5 → v1.6) ================= */
  /** Date de validation de l'avis si elle est passée, sinon null : l'avis « n'existe pas » avant (spec § 3.3). */
  function avisValidatedAt(r, now) { const a = r.interview.avis; return a && a.validatedAt != null && a.validatedAt <= now ? a.validatedAt : null; }
  /** Statut de l'entretien : A_FAIRE | BROUILLON (avis commencé) | VALIDE (avis validé et rapport envoyé). */
  function interviewState(r, now) {
    if (avisValidatedAt(r, now) != null) { return "VALIDE"; }
    const a = r.interview.avis;
    return a && a.savedAt <= now ? "BROUILLON" : "A_FAIRE";
  }
  const INTERVIEW = { A_FAIRE: "Entretien à faire", BROUILLON: "Avis en cours", VALIDE: "Avis validé" };

  /* ================= Prise en charge, délai ================= */
  /** Mutuelle : échéance = validation de l'avis + délai de la région (le délai ne court pas avant). */
  function deadlineOf(db, r, now = Infinity) {
    const va = avisValidatedAt(r, now);
    return clientOf(db, r).type === "M" && va != null ? va + r.delayDays * D : null;
  }
  function effectiveDecision(r, now) {
    const list = r.decisions.filter((d) => d.at <= now && !(d.revokedAt != null && d.revokedAt <= now));
    return list.length ? list[list.length - 1] : null;
  }
  /** Décision effective prise par l'Admin Yodan (« validée par YODAN »), sinon null. */
  function yodanDecision(r, now) { const d = effectiveDecision(r, now); return d && d.role === "ADMIN_YODAN" ? d : null; }
  /**
   * État de prise en charge d'un bilan (CdC § 5.3 + v1.5).
   * NONE | INTERVIEW (orange/rouge, avis du psychologue pas encore validé) | PENDING (orange, décision ouverte)
   * | PROVISIONAL (Mutuelle, décision du niveau 1 ou 2 pendant le délai) | SCHEDULED (Mutuelle, rouge pendant le délai)
   * | ACTIVE (en cours) | CLOSED (close).
   * Décision de l'Admin Yodan (Entreprise ou Mutuelle) : immédiate et définitive.
   */
  function careState(db, r, now) {
    const type = clientOf(db, r).type;
    const p = r.result.profil;
    if (p === "VERT") { return { state: "NONE", reason: "VERT" }; }
    const va = avisValidatedAt(r, now);
    if (va == null) { return { state: "INTERVIEW" }; }
    let start;
    if (type === "E") {
      if (p === "ROUGE") { start = va; }
      else {
        const d = effectiveDecision(r, now);
        if (!d) { return { state: "PENDING", waitingDays: days(now - va) }; }
        if (!d.value) { return { state: "NONE", reason: "REFUS", decidedAt: d.at, decision: d }; }
        start = d.at;
      }
    } else {
      const dl = deadlineOf(db, r, now);
      const remainingDays = Math.ceil((dl - now) / D);
      if (p === "ROUGE") {
        if (now < dl) { return { state: "SCHEDULED", deadline: dl, remainingDays }; }
        start = dl;
      } else {
        const d = effectiveDecision(r, now);
        if (d && d.role === "ADMIN_YODAN") {
          if (!d.value) { return { state: "NONE", reason: "REFUS", decidedAt: d.at, decision: d }; }
          start = d.at;
        } else {
          if (now < dl) { return d ? { state: "PROVISIONAL", decision: d, deadline: dl, remainingDays } : { state: "PENDING", deadline: dl, remainingDays }; }
          if (!d) { return { state: "PENDING", deadline: dl, overdueDays: days(now - dl) }; }
          const applied = Math.max(d.at, dl);
          if (!d.value) { return { state: "NONE", reason: "REFUS", decidedAt: applied, decision: d }; }
          start = applied;
        }
      }
    }
    if (r.care.closedAt != null && r.care.closedAt <= now) { return { state: "CLOSED", since: start, closedAt: r.care.closedAt }; }
    return { state: "ACTIVE", since: start };
  }
  function careLabel(db, r, now) {
    const s = careState(db, r, now);
    switch (s.state) {
      case "NONE": return s.reason === "REFUS" ? "Non retenue" : "Sans objet";
      case "INTERVIEW": return "Entretien en attente";
      case "PENDING": return s.overdueDays != null ? `En attente · délai dépassé de ${s.overdueDays} j` : s.deadline ? `En attente · délai : reste ${s.remainingDays} j` : `En attente depuis ${s.waitingDays} j`;
      case "PROVISIONAL": return `Décision ${s.decision.value ? "« Oui »" : "« Non »"} · applicable dans ${s.remainingDays} j`;
      case "SCHEDULED": return `Automatique dans ${s.remainingDays} j`;
      case "ACTIVE": return "En cours";
      case "CLOSED": return "Close";
      default: return "";
    }
  }
  function waitLabel(db, r, now) {
    const s = careState(db, r, now);
    if (s.state === "INTERVIEW") { return "entretien en attente · délai non démarré"; }
    if (s.overdueDays != null) { return `délai dépassé de ${s.overdueDays} jour${s.overdueDays > 1 ? "s" : ""}`; }
    if (s.deadline) { return `délai : reste ${s.remainingDays} jour${s.remainingDays > 1 ? "s" : ""}`; }
    return `en attente depuis ${s.waitingDays} jour${s.waitingDays > 1 ? "s" : ""}`;
  }
  /* ================= Droits par rôle ================= */
  const SCREENS = {
    ADMIN_YODAN: ["clients", "clientForm", "accounts", "campaigns", "campaignForm", "campaign", "participants", "detail", "validation", "care", "history", "psychologues", "interviews", "interview", "team"],
    PSYCHOLOGUE: ["interviews", "interview"],
    SUP_PRINCIPAL: ["dashboard"],
    ADMIN_MUTUELLE: ["accounts", "delais", "history"],
    ASSISTANTE_SOCIALE: ["campaigns", "campaignForm"],
    SUP_SECONDAIRE: ["dashboard", "validation", "detail"],
    VALIDATEUR: ["validation", "detail", "campaigns", "campaignForm"],
  };
  /**
   * Écrans autorisés. Superviseur principal : « Campagnes » seulement si son client a l'option activée par Yodan
   * (il faut alors passer `db` ; sans `db`, refus par défaut).
   */
  function canAccess(account, screen, db) {
    if (!account) { return false; }
    if (account.role === "SUP_PRINCIPAL" && ["campaigns", "campaignForm"].includes(screen)) { return !!db && supCreatesCampaigns(byId(db.clients, account.clientId)); }
    return (SCREENS[account.role] || []).includes(screen);
  }

  /** Le psychologue est attribué à la campagne de ce bilan (et son compte est actif). */
  function isAssignedPsy(db, account, r) {
    return !!account && account.active && account.role === "PSYCHOLOGUE" && campaignOf(db, r).psychologueIds.includes(account.id);
  }

  /**
   * Actions du psychologue (07/12/2026) : psychologue attribué à la campagne OU Admin Yodan actif, qui est aussi psychologue
   * (onglet « Entretiens ») : rédaction, validation, rapport et envoi au salarié.
   * L'auteur réel est enregistré (avis.by, validatedBy) et chaque action est tracée.
   */
  function canWriteInterview(db, account, r) {
    return isAssignedPsy(db, account, r) || (!!account && account.active && account.role === "ADMIN_YODAN");
  }

  /**
   * Accès à un résultat individuel (CdC § 7 + v1.5) : Admin Yodan ; psychologue de la campagne ;
   * cas orange de ses régions, décision ouverte, pour médecin-conseil (niveau 1) / superviseur secondaire (niveau 2).
   */
  function canSeeResponse(db, account, r, now) {
    if (!account || !account.active) { return false; }
    if (account.role === "ADMIN_YODAN") { return true; }
    if (account.role === "PSYCHOLOGUE") { return isAssignedPsy(db, account, r); }
    if (!["VALIDATEUR", "SUP_SECONDAIRE"].includes(account.role)) { return false; }
    if (account.clientId !== r.clientId || !account.units.includes(r.unitId) || r.result.profil !== "ORANGE") { return false; }
    const s = careState(db, r, now).state;
    return account.role === "VALIDATEUR" ? s === "PENDING" : s === "PENDING" || s === "PROVISIONAL";
  }

  /**
   * Ce que le compte voit de l'entretien (matrice de visibilité v1.6).
   * Rapport d'entretien (généré) et avis du psychologue (concordance, synthèse, orientation) : psychologue de la campagne
   * et Admin Yodan, jamais la mutuelle ni l'employeur. Le salarié reçoit sa version par lien sécurisé.
   * Avis orienté décision : psychologue (brouillon compris) ; Admin Yodan et décideurs de la mutuelle seulement une fois validé.
   * Les décideurs ne reçoivent que les champs fermés et le commentaire (`decisionAvis`), jamais la synthèse.
   */
  function interviewView(db, account, r, now) {
    const none = { avis: null, canSeeReport: false, shares: [] };
    if (!account || !account.active) { return none; }
    const va = avisValidatedAt(r, now);
    const draft = r.interview.avis && r.interview.avis.savedAt <= now ? r.interview.avis : null;
    const shares = (r.interview.shares || []).filter((s) => s.at <= now);
    if (account.role === "PSYCHOLOGUE") { return isAssignedPsy(db, account, r) ? { avis: draft, canSeeReport: true, shares } : none; }
    if (account.role === "ADMIN_YODAN") { return { avis: draft, canSeeReport: true, shares }; } // brouillon compris : l'admin peut rédiger (07/12/2026)
    if (["VALIDATEUR", "SUP_SECONDAIRE"].includes(account.role) && account.clientId === r.clientId && account.units.includes(r.unitId) && r.result.profil === "ORANGE") {
      return { avis: va != null ? decisionAvis(draft) : null, canSeeReport: false, shares: [] };
    }
    return none;
  }
  /** Couche qui sort de Yodan vers les décideurs : avis orienté décision seulement (sans concordance, synthèse ni orientation). */
  function decisionAvis(a) {
    if (!a) { return null; }
    const { date, risque, reco, type, urgence, commentaire, by, savedAt, validatedAt } = a;
    return { date, risque, reco, type, urgence, commentaire, by, savedAt, validatedAt };
  }

  /**
   * File de validation (§ 6.4 + v1.5) : cas orange « entretien en attente » (boutons grisés) et « décision ouverte ».
   * Admin Yodan : tous les clients. Médecin-conseil / superviseur secondaire : leurs régions,
   * plus les dossiers récemment décidés par Yodan (affichés sans bouton).
   */
  function validationQueue(db, account, now, f = {}) {
    if (!canAccess(account, "validation")) { return []; }
    return db.responses.filter((r) => {
      if (r.result.profil !== "ORANGE" || r.completedAt > now) { return false; }
      const c = clientOf(db, r);
      if (!c.active) { return false; }
      if (f.clientId && r.clientId !== f.clientId) { return false; }
      if (f.campaignId && r.campaignId !== f.campaignId) { return false; }
      /* v1.11 : recherche par numéro d'assuré réservée à l'Admin Yodan ; ignorée pour les décideurs de la mutuelle (dossiers sous pseudonyme). */
      if (account.role === "ADMIN_YODAN" && !matchAssure(r.numeroAssure, f.assure)) { return false; }
      const s = careState(db, r, now);
      if (f.etat && s.state !== f.etat && !(f.etat === "YODAN" && yodanDecision(r, now))) { return false; }
      if (account.role === "ADMIN_YODAN") { return s.state === "PENDING" || s.state === "INTERVIEW"; }
      if (account.clientId !== r.clientId || !account.units.includes(r.unitId)) { return false; }
      if (s.state === "INTERVIEW") { return true; }
      const d = effectiveDecision(r, now);
      if (d && d.role === "ADMIN_YODAN" && now - d.at <= 30 * D) { return true; }
      return canSeeResponse(db, account, r, now);
    }).sort((a, b) => a.completedAt - b.completedAt);
  }

  /* ================= Journal ================= */
  function addLog(db, entry) {
    db.seq.log += 1;
    const e = { id: "L" + db.seq.log, at: entry.at, actorId: entry.actorId, clientId: entry.clientId || null, onBehalf: !!entry.onBehalf, action: entry.action, target: entry.target || "" };
    db.log.push(e);
    return e;
  }
  /** Historique visible : tout pour l'Admin Yodan ; actions concernant sa mutuelle pour l'Administrateur. */
  function historyFor(db, account, f = {}) {
    let list = db.log.slice();
    if (account.role === "ADMIN_MUTUELLE") { list = list.filter((e) => e.clientId === account.clientId); }
    else if (account.role !== "ADMIN_YODAN") { return []; }
    if (f.actorId) { list = list.filter((e) => e.actorId === f.actorId); }
    if (f.from) { list = list.filter((e) => e.at >= day(f.from)); }
    if (f.to) { list = list.filter((e) => e.at < day(f.to) + D); }
    return list.sort((a, b) => b.at - a.at);
  }

  /* ================= Actions (avec contrôles) ================= */
  function fail(msg) { const e = new Error(msg); e.business = true; throw e; }

  function decide(db, account, responseId, value, now) {
    const r = byId(db.responses, responseId);
    if (!r || r.result.profil !== "ORANGE") { fail("Seuls les cas orange se décident."); }
    const c = clientOf(db, r);
    const s = careState(db, r, now);
    /* Verrou de séquence (v1.5) : contrôlé ici, côté « serveur », pas seulement par un bouton grisé. */
    if (s.state === "INTERVIEW") { fail("Décision impossible : l'avis du psychologue n'est pas encore validé."); }
    if (account.role === "ADMIN_YODAN") {
      if (s.state !== "PENDING") { fail("Ce cas est déjà décidé."); }
    } else if (account.role === "VALIDATEUR") {
      if (!canSeeResponse(db, account, r, now)) { fail("Ce cas n'est pas dans vos régions/entreprises ou n'est plus en attente."); }
    } else if (account.role === "SUP_SECONDAIRE") {
      if (!canSeeResponse(db, account, r, now)) { fail("Ce cas n'est pas dans vos régions/entreprises ou n'est plus modifiable."); }
      if (s.state === "PROVISIONAL") { s.decision.revokedAt = now; s.decision.revokedBy = account.id; }
    } else { fail("Action non autorisée pour ce rôle."); }
    db.seq.dec += 1;
    r.decisions.push({ id: "DEC" + db.seq.dec, by: account.id, role: account.role, value: !!value, at: now, revokedAt: null, revokedBy: null });
    addLog(db, { at: now, actorId: account.id, clientId: r.clientId, onBehalf: account.role === "ADMIN_YODAN" && c.type === "M",
      action: s.state === "PROVISIONAL" ? "Décision prise à la place du médecin-conseil" : "Décision de prise en charge enregistrée", target: r.pseudo });
    return careState(db, r, now);
  }

  function revoke(db, account, responseId, now) {
    const r = byId(db.responses, responseId);
    if (!r) { fail("Cas introuvable."); }
    if (account.role !== "SUP_SECONDAIRE" || !canSeeResponse(db, account, r, now)) { fail("Seul le superviseur secondaire de la région/entreprise peut annuler une décision."); }
    const s = careState(db, r, now);
    if (s.state !== "PROVISIONAL") { fail("Aucune décision annulable : le délai est écoulé ou le cas est en attente."); }
    s.decision.revokedAt = now; s.decision.revokedBy = account.id;
    addLog(db, { at: now, actorId: account.id, clientId: r.clientId, action: "Décision annulée (révocation)", target: r.pseudo });
    return careState(db, r, now);
  }

  function closeCare(db, account, responseId, now) {
    const r = byId(db.responses, responseId);
    if (account.role !== "ADMIN_YODAN") { fail("Réservé à l'Admin Yodan."); }
    if (careState(db, r, now).state !== "ACTIVE") { fail("Seule une prise en charge en cours peut être close."); }
    r.care.closedAt = now; r.care.closedBy = account.id;
    addLog(db, { at: now, actorId: account.id, clientId: r.clientId, action: "Prise en charge passée à clos", target: r.pseudo });
  }

  /* ---------- Entretien : avis du psychologue, rapport généré, envoi au salarié (v1.6) ---------- */
  const RISQUES = ["CONFIRME", "NUANCE", "INFIRME"], TYPES = ["SOUTIEN_COURT", "ORIENTATION", "SUIVI"], URGENCES = ["STANDARD", "PRIORITAIRE"];
  const CONCORDANCES = ["GLOBALE", "PARTIELLE", "ECART"];
  const ORIENTATIONS = ["AUCUN_SUIVI", "PREVENTION", "SUIVI_CONSEILLE", "SUIVI_PRIORITAIRE", "ORIENTATION_SPECIALISEE"];
  const REPORT_VERSIONS = ["COMPLET", "SALARIE"];
  /** Durée de validité du lien envoyé au salarié (décision du 04/12/2026). */
  const SHARE_HOURS = 24;

  function checkPsy(db, account, r) {
    if (!r) { fail("Dossier introuvable."); }
    if (!canWriteInterview(db, account, r)) { fail("Seul un psychologue attribué à la campagne ou l'Admin Yodan peut rédiger cet avis."); }
  }
  /**
   * Erreurs bloquantes pour valider (« Envoyer le rapport ») : III. avis du psychologue (concordance, synthèse, orientation)
   * et 2. avis orienté décision (champs fermés + commentaire au décideur). Le rapport est ensuite généré à partir de ces champs.
   */
  function avisErrors(db, r, a, now) {
    const e = [];
    if (!a) { return ["Avis vide."]; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date || "")) { e.push("Date de l'entretien obligatoire."); }
    else {
      if (day(a.date) < day(isoDate(r.completedAt))) { e.push("La date de l'entretien ne peut pas précéder la fin du test."); }
      if (day(a.date) > now) { e.push("La date de l'entretien ne peut pas être dans le futur."); }
    }
    if (!CONCORDANCES.includes(a.concordance)) { e.push("III.1 : indiquez la concordance avec les résultats du test."); }
    const syn = String(a.synthese || "").trim();
    if (!syn) { e.push("III.2 : la synthèse de l'entretien est obligatoire."); }
    if (syn.length > T.avis.syntheseMax) { e.push(`III.2 : synthèse limitée à ${T.avis.syntheseMax} caractères.`); }
    if (!ORIENTATIONS.includes(a.orientation)) { e.push("III.3 : choisissez l'orientation proposée."); }
    if (!RISQUES.includes(a.risque)) { e.push("Avis orienté décision : indiquez si l'entretien confirme, nuance ou infirme le niveau de risque du test."); }
    if (typeof a.reco !== "boolean") { e.push("Avis orienté décision : indiquez votre recommandation de prise en charge (oui / non)."); }
    if (a.reco === true) {
      if (!TYPES.includes(a.type)) { e.push("Recommandation « oui » : choisissez le type d'accompagnement."); }
      if (!URGENCES.includes(a.urgence)) { e.push("Recommandation « oui » : choisissez le degré d'urgence."); }
    }
    if (a.reco === false && (a.type || a.urgence)) { e.push("Recommandation « non » : ni type ni urgence."); }
    if (String(a.commentaire || "").length > T.avis.commentaireMax) { e.push(`Commentaire au décideur limité à ${T.avis.commentaireMax} caractères.`); }
    return e;
  }
  /** Enregistre l'avis en brouillon (invisible pour les autres rôles). Refusé une fois validé. */
  function saveAvis(db, account, responseId, draft, now) {
    const r = byId(db.responses, responseId);
    checkPsy(db, account, r);
    if (r.interview.avis && r.interview.avis.validatedAt != null) { fail("Avis déjà validé : il est verrouillé."); }
    const reco = draft.reco === true || draft.reco === false ? draft.reco : null;
    r.interview.avis = {
      date: draft.date || "", concordance: draft.concordance || "", synthese: String(draft.synthese || "").trim(), orientation: draft.orientation || "",
      risque: draft.risque || "", reco, type: reco ? draft.type || "" : "", urgence: reco ? draft.urgence || "" : "",
      commentaire: String(draft.commentaire || "").trim(), by: account.id, savedAt: now, validatedAt: null,
    };
    addLog(db, { at: now, actorId: account.id, clientId: r.clientId, action: "Avis d'entretien enregistré (brouillon)", target: r.pseudo });
    return r.interview.avis;
  }
  /** « Envoyer le rapport » : l'avis est verrouillé, visible des décideurs (couche décision), la décision s'ouvre et le délai Mutuelle démarre. */
  function validateAvis(db, account, responseId, now) {
    const r = byId(db.responses, responseId);
    checkPsy(db, account, r);
    const a = r.interview.avis;
    if (a && a.validatedAt != null) { fail("Avis déjà validé."); }
    const errs = avisErrors(db, r, a, now);
    if (errs.length) { const e = new Error(errs.join(" ")); e.business = true; e.list = errs; throw e; }
    a.validatedAt = now; a.validatedBy = account.id;
    addLog(db, { at: now, actorId: account.id, clientId: r.clientId, action: "Avis du psychologue validé (rapport d'entretien généré)", target: r.pseudo });
    return careState(db, r, now);
  }

  /**
   * Rapport d'entretien généré (note jointe à la demande du 04/12/2026) :
   * I. résultats du test, II. interprétation, III. avis du psychologue, 4. commentaire adressé au décideur.
   * Version « COMPLET » : les 4 points (psychologue, Admin Yodan). Version « SALARIE » : points I à III, JAMAIS le commentaire au décideur.
   * Une seule fonction pour l'aperçu, l'export PDF et la page du salarié : le contenu est identique pour une même version.
   * `avis` permet l'aperçu d'un brouillon (non validé) dans la fiche du psychologue.
   */
  function buildReport(db, r, version = "COMPLET", avis = r.interview.avis) {
    if (!REPORT_VERSIONS.includes(version)) { fail("Version de rapport inconnue."); }
    const k = campaignOf(db, r), c = clientOf(db, r), A = avis || {}, z = r.result.profil;
    const rep = {
      version, pseudo: r.pseudo, campagne: k.nom, client: c.nom, unite: unitOf(db, c.id, r.unitId)?.nom || "",
      dateEntretien: A.date || "", psychologue: byId(db.accounts, A.by)?.nom || "", validatedAt: A.validatedAt ?? null,
      resultat: { zone: z, libelle: ZONE[z].libelle, risque: ZONE[z].risque, scoreGlobal: r.result.scoreGlobal, signalFort: r.result.signalFort,
        dims: DIMS.map((d) => ({ label: d.label, source: d.source, s100: Math.round(r.result.dims[d.key].s100), zone: r.result.dims[d.key].zone })) },
      interpretation: T.interpretation[z].paragraphes.slice(),
      avis: { concordance: A.concordance || "", synthese: A.synthese || "", orientation: A.orientation || "" },
    };
    if (version === "COMPLET") { rep.commentaire = A.commentaire || ""; }
    return rep;
  }
  /** « Extraire » : export PDF d'une version du rapport, après validation, par le psychologue de la campagne ou l'Admin Yodan (tracé). */
  function exportReport(db, account, responseId, version, now, batch = false) {
    const r = byId(db.responses, responseId);
    if (!r || !interviewView(db, account, r, now).canSeeReport) { fail("Accès refusé."); }
    if (avisValidatedAt(r, now) == null) { fail("Le rapport s'exporte une fois l'avis validé (« Envoyer le rapport »)."); }
    const rep = buildReport(db, r, version);
    addLog(db, { at: now, actorId: account.id, clientId: r.clientId, action: `Export PDF du rapport d'entretien (version ${version === "SALARIE" ? "salarié" : "complète"}${batch ? ", en lot" : ""})`, target: r.pseudo });
    return rep;
  }
  /**
   * Téléchargement en lot (17/12/2026), mode hybride (décision du 17/12/2026) : le serveur génère chaque PDF (même gabarit
   * que « Extraire »), le navigateur les demande un par un, affiche la progression et assemble le ZIP en mémoire.
   * Plus de longue requête (pas de délai dépassé) ni de ZIP temporaire sur le serveur.
   *
   * 1. batchPlan : contrôle les droits (campagne attribuée au psychologue, ou Admin Yodan), la version, et liste les rapports
   *    envoyés de la campagne (filtre région/direction facultatif) = tuile « Rapports envoyés ». Une ligne de journal
   *    « lancé » (campagne, nombre, version ; sans pseudonyme).
   */
  const BATCH_SECONDS_PER_REPORT = 0.7; // mesuré dans l'application : ~0,7 s par PDF (35 rapports en 23,6 s)
  const BATCH_MAX = 300; // décision du 17/12/2026 : 300 rapports au plus par lot (~25 Mo en mémoire du navigateur)
  /**
   * Rapports envoyés de la sélection, dans un ordre stable : date d'envoi du rapport (validation de l'avis), puis identifiant.
   * Un rapport envoyé entre deux lots arrive toujours à la fin : les lots déjà téléchargés ne bougent pas.
   */
  function batchIds(db, account, k, now, f = {}) {
    return psyRows(db, account, now, { campaignId: k.id, unitId: f.unitId || "", state: "VALIDE" })
      .map((row) => byId(db.responses, row.responseId))
      .sort((a, b) => avisValidatedAt(a, now) - avisValidatedAt(b, now) || Number(a.id.replace(/\D/g, "")) - Number(b.id.replace(/\D/g, "")) || a.id.localeCompare(b.id))
      .map((r) => r.id);
  }
  /** Nombre de lots pour n rapports (17/12/2026 : au-delà de 300, découpage au lieu d'un refus). */
  function batchParts(n) { return Math.max(1, Math.ceil(n / BATCH_MAX)); }
  function batchPlan(db, account, campaignId, version, now, f = {}) {
    const k = byId(db.campaigns, campaignId);
    if (!k || !interviewCampaigns(db, account).some((x) => x.id === k.id)) { fail("Accès refusé."); }
    if (!REPORT_VERSIONS.includes(version)) { fail("Version de rapport inconnue."); }
    const all = batchIds(db, account, k, now, f);
    if (!all.length) { fail("Aucun rapport envoyé à télécharger pour cette sélection."); }
    const parts = batchParts(all.length), part = f.part === undefined ? 1 : f.part;
    if (!Number.isInteger(part) || part < 1 || part > parts) { fail(`Lot inconnu : la sélection compte ${parts} lot${parts > 1 ? "s" : ""}.`); }
    const ids = all.slice((part - 1) * BATCH_MAX, part * BATCH_MAX);
    addLog(db, { at: now, actorId: account.id, clientId: k.clientId, action: `Téléchargement en lot des rapports d'entretien lancé (ZIP, ${ids.length} rapport${ids.length > 1 ? "s" : ""}${parts > 1 ? `, lot ${part}/${parts}` : ""}, version ${version === "SALARIE" ? "salarié" : "complète"})`, target: k.nom });
    return { campaignId: k.id, version, unitId: f.unitId || "", ids, part, parts, total: all.length, from: (part - 1) * BATCH_MAX + 1, to: (part - 1) * BATCH_MAX + ids.length, estimate: batchEstimate(ids.length) };
  }
  /**
   * 2. batchReport : un rapport du lot, demandé par le navigateur. La liste vient du navigateur (non fiable) : on revérifie
   *    à chaque fois que le dossier appartient bien à la campagne, que le rapport est envoyé et que le compte y a droit.
   *    Tracé « en lot » au moment où il est servi (un lot annulé garde la trace des rapports déjà reçus).
   */
  function batchReport(db, account, campaignId, version, responseId, now) {
    const k = byId(db.campaigns, campaignId), r = byId(db.responses, responseId);
    if (!k || !interviewCampaigns(db, account).some((x) => x.id === k.id)) { fail("Accès refusé."); }
    if (!r || r.campaignId !== k.id) { fail("Ce dossier ne fait pas partie de la campagne."); }
    return exportReport(db, account, r.id, version, now, true);
  }
  /** Durée estimée (secondes) pour n rapports. */
  function batchEstimate(n) { return Math.ceil(n * BATCH_SECONDS_PER_REPORT); }
  /** Temps restant (secondes) : estimation de départ, puis rythme réellement observé. */
  function batchRemaining(done, total, elapsedMs) {
    if (done >= total) { return 0; }
    return done ? Math.ceil((elapsedMs / 1000 / done) * (total - done)) : batchEstimate(total - done);
  }
  /** Durée lisible : « moins de 5 s », « environ 25 s », « environ 3 min ». */
  function fmtDuration(sec) {
    if (sec < 5) { return "moins de 5 s"; }
    if (sec < 55) { return `environ ${Math.max(5, Math.round(sec / 5) * 5)} s`; }
    return `environ ${Math.ceil(sec / 60)} min`;
  }
  /** Nom d'un fichier du ZIP : pseudonyme et version seulement (jamais le nom de la personne). */
  function reportFileName(rep) { return `rapport-${rep.pseudo}-${rep.version === "SALARIE" ? "salarie" : "complet"}.html`; }
  /**
   * Archive ZIP sans compression (méthode « stockée »), sans bibliothèque externe : [{ name, text }] → Uint8Array.
   * Maquette uniquement ; dans l'application, le ZIP de PDF est produit côté serveur.
   */
  function zipFiles(files, date = new Date()) {
    const enc = new TextEncoder(), crcTable = [];
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) { c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; } crcTable[n] = c >>> 0; }
    const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) { c = crcTable[(c ^ b[i]) & 0xFF] ^ (c >>> 8); } return (c ^ 0xFFFFFFFF) >>> 0; };
    const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
    const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
    const chunks = [], central = []; let offset = 0;
    const header = (sig, size) => { const b = new DataView(new ArrayBuffer(size)); b.setUint32(0, sig, true); return b; };
    files.forEach((f) => {
      const name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
      const h = header(0x04034b50, 30);
      [[4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, dosTime, 2], [12, dosDate, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, name.length, 2], [28, 0, 2]]
        .forEach(([o, v, n]) => (n === 2 ? h.setUint16(o, v, true) : h.setUint32(o, v, true)));
      const c = header(0x02014b50, 46);
      [[4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, dosTime, 2], [14, dosDate, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, name.length, 2], [42, offset, 4]]
        .forEach(([o, v, n]) => (n === 2 ? c.setUint16(o, v, true) : c.setUint32(o, v, true)));
      chunks.push(new Uint8Array(h.buffer), name, data); central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + data.length;
    });
    const size = central.reduce((t, b) => t + b.length, 0), end = header(0x06054b50, 22);
    end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, offset, true);
    const all = [...chunks, ...central, new Uint8Array(end.buffer)], out = new Uint8Array(all.reduce((t, b) => t + b.length, 0));
    let p = 0; all.forEach((b) => { out.set(b, p); p += b.length; });
    return out;
  }
  /** Actions du journal qui forment l'« Historique d'envoi » d'un entretien (décision du 17/12/2026 : envois et exports seulement). */
  const SEND_HISTORY_ACTIONS = /^(Export PDF du rapport d'entretien|Rapport d'entretien envoyé au salarié)/;
  /**
   * Historique d'envoi d'un entretien (17/12/2026), extrait du journal, le plus concis possible : envois au salarié
   * et exports PDF (unitaires ou en lot). Pas de génération, d'avis ni d'ouverture (ils restent dans l'Historique général).
   * Même périmètre que le rapport (canSeeReport) ; aucune donnée de santé. Plus récent d'abord.
   */
  function interviewHistory(db, account, r, now) {
    if (!r || !interviewView(db, account, r, now).canSeeReport) { return []; }
    return db.log.filter((e) => e.target === r.pseudo && e.clientId === r.clientId && e.at <= now && SEND_HISTORY_ACTIONS.test(e.action))
      .sort((a, b) => b.at - a.at || Number(b.id.slice(1)) - Number(a.id.slice(1)));
  }
  /** État d'un lien envoyé au salarié : ACTIF | EXPIRE (24 h passées) | REMPLACE (un nouvel envoi l'a annulé). */
  function shareState(s, now) {
    if (s.revokedAt != null && s.revokedAt <= now) { return "REMPLACE"; }
    return now >= s.expiresAt ? "EXPIRE" : "ACTIF";
  }
  const SHARE_STATE = { ACTIF: "Lien actif", EXPIRE: "Lien expiré", REMPLACE: "Remplacé par un nouvel envoi" };
  /**
   * « Envoyer au participant » = au salarié concerné (décision du 04/12/2026), à l'adresse de son bilan, jamais à une autre.
   * E-mail neutre (aucune donnée de santé) avec un lien valable 24 h ; le salarié confirme son identité par un code envoyé
   * à la même adresse à l'ouverture. Un nouvel envoi annule le lien précédent. Toujours la version « SALARIE ».
   */
  function shareReport(db, account, responseId, now) {
    const r = byId(db.responses, responseId);
    if (!r) { fail("Dossier introuvable."); }
    // 07/12/2026 : l'Admin Yodan est aussi psychologue ; il a les mêmes actions que le psychologue de la campagne, envoi au salarié compris.
    if (!canWriteInterview(db, account, r)) { fail("Seul un psychologue attribué à la campagne ou l'Admin Yodan envoie le rapport au salarié."); }
    if (avisValidatedAt(r, now) == null) { fail("Validez d'abord l'avis (« Envoyer le rapport ») : le rapport n'existe pas encore."); }
    r.interview.shares = r.interview.shares || [];
    r.interview.shares.forEach((s) => { if (shareState(s, now) === "ACTIF") { s.revokedAt = now; } });
    db.seq.share = (db.seq.share || 0) + 1;
    const s = { id: "S" + db.seq.share, by: account.id, at: now, expiresAt: now + SHARE_HOURS * H, revokedAt: null, to: r.email, opens: [] };
    r.interview.shares.push(s);
    addLog(db, { at: now, actorId: account.id, clientId: r.clientId, action: "Rapport d'entretien envoyé au salarié (lien sécurisé 24 h)", target: r.pseudo });
    return { share: s, mail: T.emails.rapportSalarie() };
  }
  /** Ouverture du lien par le salarié, après le code : refus si expiré ou remplacé ; chaque ouverture est journalisée. */
  function openShare(db, responseId, shareId, now) {
    const r = byId(db.responses, responseId);
    const s = r && (r.interview.shares || []).find((x) => x.id === shareId);
    if (!s || s.at > now) { fail("Lien inconnu."); }
    const st = shareState(s, now);
    if (st === "EXPIRE") { fail("Ce lien a expiré (validité 24 h). Demandez un nouvel envoi au psychologue."); }
    if (st === "REMPLACE") { fail("Ce lien n'est plus valable : un lien plus récent vous a été envoyé."); }
    s.opens.push(now);
    addLog(db, { at: now, actorId: null, clientId: r.clientId, action: "Rapport d'entretien consulté par le salarié (lien sécurisé)", target: r.pseudo });
    return buildReport(db, r, "SALARIE");
  }

  /**
   * Liste du psychologue, toutes campagnes attribuées confondues (décision du 30/11/2026) : mêmes lignes que l'Admin Yodan
   * (participantRows : nom, e-mail, téléphone…), sans les « Sans réponse ». Dossiers à traiter en premier.
   */
  function psyRows(db, account, now, f = {}) {
    return interviewCampaigns(db, account, f.clientId).filter((k) => !f.campaignId || k.id === f.campaignId)
      .flatMap((k) => participantRows(db, account, k.id, now).filter((row) => row.responseId).map((row) => {
        const r = byId(db.responses, row.responseId);
        return { ...row, clientId: k.clientId, campaignId: k.id, completedAt: r.completedAt, state: row.entretien };
      }))
      .filter((x) => (!f.state || x.state === f.state) && (!f.unitId || x.unitId === f.unitId))
      .sort((a, b) => (a.state === "VALIDE") - (b.state === "VALIDE") || a.completedAt - b.completedAt);
  }

  /**
   * Campagnes de l'écran « Entretiens » : celles attribuées au psychologue ; toutes pour l'Admin Yodan (07/12/2026),
   * filtrées par client. Plus récentes d'abord. Tout autre compte : aucune.
   */
  function interviewCampaigns(db, account, clientId = "") {
    if (!account || !account.active) { return []; }
    const keep = account.role === "PSYCHOLOGUE" ? (k) => k.psychologueIds.includes(account.id)
      : account.role === "ADMIN_YODAN" ? (k) => !clientId || k.clientId === clientId : null;
    return keep ? db.campaigns.filter(keep).sort((a, b) => day(b.start) - day(a.start)) : [];
  }

  /* ================= Réouverture / prolongation de campagne (07/12/2026) ================= */
  /** Peut changer la date de fin : comptes qui ont l'onglet Campagnes, sur leur organisation (Admin Yodan : tous les clients). */
  function canChangeCampaignEnd(db, account, k) {
    return !!account && account.active && canAccess(account, "campaigns", db) && (account.role === "ADMIN_YODAN" || account.clientId === k.clientId);
  }
  /** Bouton proposé : « Rouvrir » (terminée), « Prolonger » (en cours), rien sinon (à venir, client désactivé, pas le droit). */
  function campaignEndAction(db, account, k, now) {
    if (!clientOf(db, k).active || !canChangeCampaignEnd(db, account, k)) { return null; }
    const s = campaignStatus(k, now);
    return s === "TERMINEE" ? "Rouvrir" : s === "EN_COURS" ? "Prolonger" : null;
  }
  /** Date minimale du champ : aujourd'hui (réouverture) ou le lendemain de la fin actuelle (prolongation). */
  function minCampaignEnd(k, now) { return campaignStatus(k, now) === "EN_COURS" ? isoDate(day(k.end) + D) : isoDate(now); }
  /**
   * Nouvelle date de fin. Seul `end` change : statut, lien / QR code et relance suivent d'eux-mêmes. Aucun e-mail envoyé.
   * Journal : nom de la campagne et dates (avant → après), jamais de donnée de santé.
   */
  function changeCampaignEnd(db, account, campaignId, newEnd, now) {
    const k = byId(db.campaigns, campaignId);
    if (!k) { fail("Campagne introuvable."); }
    if (!canChangeCampaignEnd(db, account, k)) {
      fail(account && account.role === "SUP_PRINCIPAL" && account.clientId === k.clientId
        ? "La gestion des campagnes n'est pas activée pour votre organisation (option réglée par Yodan)."
        : "Vous gérez les campagnes de votre organisation uniquement.");
    }
    if (!clientOf(db, k).active) { fail("Client désactivé : activez-le avant de rouvrir une campagne."); }
    const status = campaignStatus(k, now);
    if (status === "A_VENIR") { fail("Cette campagne n'a pas encore commencé : sa date de fin ne se modifie pas ici."); }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newEnd || "") || Number.isNaN(day(newEnd))) { fail("Choisissez une nouvelle date de fin valide."); }
    if (newEnd < isoDate(now)) { fail("La nouvelle date de fin ne peut pas être dans le passé."); }
    if (status === "EN_COURS" && newEnd <= k.end) { fail(`Pour prolonger, choisissez une date après la fin actuelle (${fmtDate(day(k.end))}).`); }
    const from = k.end;
    k.end = newEnd;
    const action = status === "TERMINEE" ? "Réouverture de campagne" : "Prolongation de campagne";
    addLog(db, { at: now, actorId: account.id, clientId: k.clientId, onBehalf: account.role === "ADMIN_YODAN", action, target: `${k.nom} (fin : ${fmtDate(day(from))} → ${fmtDate(day(newEnd))})` });
    return { action, from, to: newEnd };
  }

  /* ---------- Psychologues (comptes Yodan, onglet Admin) ---------- */
  function psychologueErrors(db, actor, draft) {
    const e = [];
    if (actor.role !== "ADMIN_YODAN") { e.push("Seul l'Admin Yodan gère les psychologues."); }
    if (!String(draft.nom || "").trim()) { e.push("Le nom est obligatoire."); }
    if (!isEmail(draft.email)) { e.push("E-mail invalide."); }
    else if (db.accounts.some((a) => a.id !== draft.id && a.email === String(draft.email).trim().toLowerCase())) { e.push("Cet e-mail est déjà utilisé par un autre compte."); }
    return e;
  }
  function createPsychologue(db, actor, draft, now) {
    const errs = psychologueErrors(db, actor, draft);
    if (errs.length) { const e = new Error(errs.join(" ")); e.business = true; e.list = errs; throw e; }
    db.seq.acc += 1;
    const a = { id: "U" + db.seq.acc, clientId: null, nom: draft.nom.trim(), email: draft.email.trim().toLowerCase(), role: "PSYCHOLOGUE", units: [], active: true, mustChange: true, lastLogin: null, createdAt: now };
    db.accounts.push(a);
    addLog(db, { at: now, actorId: actor.id, clientId: null, action: "Création de compte (Psychologue) et invitation", target: a.email });
    return a;
  }
  /* ---------- Équipe Yodan (comme l'application) : comptes Admin Yodan nominatifs, toujours au moins un actif ---------- */
  function yodanAdminErrors(db, actor, draft) {
    const e = [];
    if (actor.role !== "ADMIN_YODAN") { e.push("Seul un Admin Yodan gère l'équipe Yodan."); }
    if (!String(draft.nom || "").trim()) { e.push("Le nom est obligatoire."); }
    if (!isEmail(draft.email)) { e.push("E-mail invalide."); }
    else if (db.accounts.some((a) => a.email === String(draft.email).trim().toLowerCase())) { e.push("Cet e-mail est déjà utilisé par un autre compte."); }
    return e;
  }
  function createYodanAdmin(db, actor, draft, now) {
    const errs = yodanAdminErrors(db, actor, draft);
    if (errs.length) { const e = new Error(errs.join(" ")); e.business = true; e.list = errs; throw e; }
    db.seq.acc += 1;
    const a = { id: "U" + db.seq.acc, clientId: null, nom: draft.nom.trim(), email: draft.email.trim().toLowerCase(), role: "ADMIN_YODAN", units: [], active: true, mustChange: true, lastLogin: null, createdAt: now };
    db.accounts.push(a);
    addLog(db, { at: now, actorId: actor.id, clientId: null, action: "Création de compte (Admin Yodan)", target: a.email });
    return a;
  }
  /** Désactivation / réactivation d'un Admin Yodan : jamais son propre compte, jamais le dernier compte actif. */
  function setYodanAdminActive(db, actor, accountId, active, now) {
    const a = byId(db.accounts, accountId);
    if (actor.role !== "ADMIN_YODAN" || !actor.active || !a || a.role !== "ADMIN_YODAN") { fail("Action non autorisée."); }
    if (a.id === actor.id) { fail("Vous ne pouvez pas modifier votre propre compte."); }
    if (!active && db.accounts.filter((x) => x.role === "ADMIN_YODAN" && x.active && x.id !== a.id).length === 0) { fail("Il doit rester au moins un compte Admin Yodan actif."); }
    a.active = active;
    addLog(db, { at: now, actorId: actor.id, clientId: null, action: active ? "Réactivation de compte (Admin Yodan)" : "Désactivation de compte (Admin Yodan)", target: a.email });
  }
  /** Campagnes et avis (en cours / validés) d'un psychologue (pour l'onglet Psychologue). */
  function psychologueStats(db, psyId, now) {
    const camps = db.campaigns.filter((k) => k.psychologueIds.includes(psyId));
    const mine = db.responses.filter((r) => r.interview.avis && r.interview.avis.by === psyId && r.interview.avis.savedAt <= now);
    return { campagnes: camps.length, enCours: mine.filter((r) => interviewState(r, now) === "BROUILLON").length, valides: mine.filter((r) => interviewState(r, now) === "VALIDE").length };
  }
  /** Attribution des psychologues à une campagne : réservée à l'Admin Yodan, au moins un psychologue actif. */
  function setCampaignPsychologues(db, actor, campaignId, ids, now) {
    const k = byId(db.campaigns, campaignId);
    if (actor.role !== "ADMIN_YODAN") { fail("L'attribution des psychologues est réservée à l'Admin Yodan."); }
    const list = [...new Set(ids || [])];
    if (!list.length) { fail("Attribuez au moins un psychologue."); }
    if (list.some((id) => { const p = byId(db.accounts, id); return !p || p.role !== "PSYCHOLOGUE" || !p.active; })) { fail("Seuls des psychologues actifs peuvent être attribués."); }
    k.psychologueIds = list;
    addLog(db, { at: now, actorId: actor.id, clientId: k.clientId, action: `Attribution des psychologues (${list.length})`, target: k.nom });
  }

  function remind(db, account, inviteeId, now) {
    const i = byId(db.invitees, inviteeId);
    if (account.role !== "ADMIN_YODAN") { fail("Réservé à l'Admin Yodan."); }
    if (db.responses.some((r) => r.inviteeId === i.id && r.completedAt <= now)) { fail("Cette personne a déjà répondu."); }
    i.reminders.push(now);
    const k = campaignOf(db, i);
    addLog(db, { at: now, actorId: account.id, clientId: k.clientId, action: "Relance par e-mail", target: i.pseudo });
    return T.emails.relance(k.nom);
  }

  /* ---------- Comptes et règles d'affectation (§ 3.2) ---------- */
  function coverage(db, clientId) {
    const c = byId(db.clients, clientId);
    const act = db.accounts.filter((a) => a.clientId === clientId && a.active);
    return c.units.map((u) => ({
      unit: u,
      validateurs: act.filter((a) => a.role === "VALIDATEUR" && a.units.includes(u.id)),
      secondaires: act.filter((a) => a.role === "SUP_SECONDAIRE" && a.units.includes(u.id)),
    }));
  }

  /** Erreurs bloquantes pour créer/modifier un compte (draft.id absent = création). */
  function accountErrors(db, actor, draft) {
    if (draft.role === "PSYCHOLOGUE") { return psychologueErrors(db, actor, draft); }
    const errors = [];
    const c = byId(db.clients, draft.clientId);
    if (!c) { return ["Client introuvable."]; }
    if (actor.role === "ADMIN_MUTUELLE" && (actor.clientId !== c.id || draft.role === "ADMIN_MUTUELLE")) { errors.push("L'Administrateur crée les comptes de sa mutuelle uniquement (superviseurs, médecins-conseils, assistante sociale)."); }
    if (!["ADMIN_YODAN", "ADMIN_MUTUELLE"].includes(actor.role)) { errors.push("Action non autorisée pour ce rôle."); }
    if (!String(draft.nom || "").trim()) { errors.push("Le nom est obligatoire."); }
    if (!isEmail(draft.email)) { errors.push("E-mail invalide."); }
    if (db.accounts.some((a) => a.id !== draft.id && a.email.toLowerCase() === String(draft.email).trim().toLowerCase())) { errors.push("Cet e-mail est déjà utilisé par un autre compte."); }
    if (!ROLES_BY_TYPE[c.type].includes(draft.role)) { errors.push(`Rôle « ${ROLES[draft.role] || draft.role} » indisponible pour ce type de client.`); }
    const others = db.accounts.filter((a) => a.clientId === c.id && a.active && a.id !== draft.id);
    if (draft.active !== false) {
      if (draft.role === "SUP_PRINCIPAL" && others.some((a) => a.role === "SUP_PRINCIPAL")) { errors.push("Un seul superviseur principal par client : désactivez d'abord l'actuel."); }
      if (draft.role === "ADMIN_MUTUELLE" && others.some((a) => a.role === "ADMIN_MUTUELLE")) { errors.push("Un seul Administrateur actif par mutuelle."); }
      if (["VALIDATEUR", "SUP_SECONDAIRE"].includes(draft.role)) {
        if (!draft.units || !draft.units.length) { errors.push("Attribuez au moins une région/entreprise."); }
        (draft.units || []).forEach((uid) => {
          const taken = others.find((a) => a.role === draft.role && a.units.includes(uid));
          if (taken) { errors.push(`${unitOf(db, c.id, uid).nom} a déjà un ${ROLES[draft.role].toLowerCase()} (${taken.nom}).`); }
        });
      }
    }
    return errors;
  }

  function saveAccount(db, actor, draft, now) {
    const errors = accountErrors(db, actor, draft);
    if (errors.length) { const e = new Error(errors.join(" ")); e.business = true; e.list = errors; throw e; }
    const onBehalf = actor.role === "ADMIN_YODAN";
    const units = ["VALIDATEUR", "SUP_SECONDAIRE"].includes(draft.role) ? draft.units.slice() : [];
    let a;
    if (draft.id) {
      a = byId(db.accounts, draft.id);
      Object.assign(a, { nom: draft.nom.trim(), email: draft.email.trim().toLowerCase(), role: draft.role, units });
      addLog(db, { at: now, actorId: actor.id, clientId: a.clientId, onBehalf, action: "Modification de compte (rôle / régions/entreprises)", target: a.email });
    } else {
      db.seq.acc += 1;
      a = { id: "U" + db.seq.acc, clientId: draft.clientId, nom: draft.nom.trim(), email: draft.email.trim().toLowerCase(), role: draft.role, units, active: true, mustChange: true, lastLogin: null, createdAt: now };
      db.accounts.push(a);
      addLog(db, { at: now, actorId: actor.id, clientId: a.clientId, onBehalf, action: `Création de compte (${ROLES[a.role]})`, target: a.email });
    }
    return a;
  }

  function setAccountActive(db, actor, accountId, active, now) {
    const a = byId(db.accounts, accountId);
    if (active) {
      const errors = accountErrors(db, actor, { ...a, active: true });
      if (errors.length) { fail(errors.join(" ")); }
    } else if (actor.role === "ADMIN_MUTUELLE" && (a.clientId !== actor.clientId || a.role === "ADMIN_MUTUELLE")) { fail("Action non autorisée."); }
    else if (a.role === "PSYCHOLOGUE" && actor.role !== "ADMIN_YODAN") { fail("Seul l'Admin Yodan gère les psychologues."); }
    a.active = active;
    /* Désactivation : les sessions ouvertes sont fermées (dans la maquette : la connexion est refusée) ; rapports et avis conservés. */
    addLog(db, { at: now, actorId: actor.id, clientId: a.clientId, onBehalf: actor.role === "ADMIN_YODAN" && !!a.clientId, action: active ? "Réactivation de compte" : "Désactivation de compte", target: a.email });
  }

  function resendPassword(db, actor, accountId, now) {
    const a = byId(db.accounts, accountId);
    a.mustChange = true;
    addLog(db, { at: now, actorId: actor.id, clientId: a.clientId, onBehalf: actor.role === "ADMIN_YODAN" && !!a.clientId, action: a.role === "PSYCHOLOGUE" ? "Renvoi de l'invitation" : "Renvoi du mot de passe temporaire", target: a.email });
    if (a.role === "PSYCHOLOGUE") { return T.emails.invitationPsychologue(); }
    return T.emails.motDePasseTemporaire();
  }

  function setDelay(db, actor, clientId, unitId, value, now) {
    const c = byId(db.clients, clientId);
    if (c.type !== "M") { fail("Le délai ne concerne que les Mutuelles."); }
    if (!(actor.role === "ADMIN_YODAN" || (actor.role === "ADMIN_MUTUELLE" && actor.clientId === clientId))) { fail("Action non autorisée."); }
    const v = Number(value);
    if (!Number.isInteger(v) || v < 1 || v > 60) { fail("Le délai doit être un nombre entier de jours entre 1 et 60."); }
    const u = unitOf(db, clientId, unitId);
    u.delayDays = v;
    addLog(db, { at: now, actorId: actor.id, clientId, onBehalf: actor.role === "ADMIN_YODAN", action: `Réglage du délai de prise en charge (${v} j)`, target: u.nom });
  }

  /* ---------- Clients ---------- */
  function clientErrors(db, draft) {
    const e = [];
    if (!String(draft.nom || "").trim()) { e.push("Le nom est obligatoire."); }
    if (draft.emailPro && !isEmail(draft.emailPro)) { e.push("E-mail professionnel invalide."); }
    if (!(Number(draft.effectif) > 0)) { e.push("L'effectif doit être un nombre positif."); }
    /* Effectifs par direction / région (v1.6) : facultatifs, entiers ≥ 0. Un écart avec l'effectif global n'est qu'un avertissement. */
    const badUnit = Object.values(draft.unitEffectifs || {}).some((v) => v !== "" && v != null && !(Number.isInteger(Number(v)) && Number(v) >= 0));
    if (badUnit) { e.push(`Effectif par ${UNIT_WORD[draft.type === "M" ? "M" : "E"].one} : nombre entier positif ou nul, ou case vide.`); }
    /* E-mail pro par région/entreprise (v1.9, Mutuelle / Assurance) : facultatif ; s'il est saisi, il doit être valide. */
    const badMail = Object.values(draft.unitEmails || {}).filter((v) => String(v || "").trim() && !isEmail(v));
    if (draft.type === "M" && badMail.length) { e.push(`E-mail professionnel de région/entreprise invalide (${badMail.map((v) => String(v).trim()).join(", ")}).`); }
    if (!SECTEURS.some(([k]) => k === draft.secteur)) { e.push("Choisissez un secteur d'activité."); }
    if (!["E", "M"].includes(draft.type)) { e.push("Choisissez le type de client."); }
    if (!draft.tests || !draft.tests.length) { e.push("Cochez au moins un test."); }
    const units = (draft.units || []).map((u) => u.trim()).filter(Boolean);
    if (!units.length) { e.push(`Saisissez au moins une ${UNIT_WORD[draft.type === "M" ? "M" : "E"].one}.`); }
    if (new Set(units.map((u) => u.toLowerCase())).size !== units.length) { e.push(`Une ${UNIT_WORD[draft.type === "M" ? "M" : "E"].one} est en double.`); }
    if (!draft.id) {
      if (!String(draft.compteNom || "").trim()) { e.push("Le nom du compte principal est obligatoire."); }
      if (!isEmail(draft.compteEmail)) { e.push("E-mail du compte principal invalide."); }
      else if (db.accounts.some((a) => a.email === draft.compteEmail.trim().toLowerCase())) { e.push("L'e-mail du compte principal est déjà utilisé."); }
    }
    if (draft.logo && draft.logoSize > 2 * 1024 * 1024) { e.push("Le logo dépasse 2 Mo."); }
    return e;
  }

  /* ---------- Parcours participant ---------- */
  function checkParticipantAccess(db, campaign, email, now) {
    const c = byId(db.clients, campaign.clientId);
    if (!c.active) { return { ok: false, reason: "Cette campagne n'est plus disponible." }; }
    const st = campaignStatus(campaign, now);
    if (st === "A_VENIR") { return { ok: false, reason: `Cette campagne ouvrira le ${fmtDate(day(campaign.start))}.` }; }
    if (st === "TERMINEE") { return { ok: false, reason: "Cette campagne est terminée." }; }
    if (!isEmail(email)) { return { ok: false, reason: "Saisissez une adresse e-mail valide." }; }
    if (!unitsForEmail(db, campaign, email).length) { return { ok: false, reason: `Utilisez votre adresse professionnelle (${domainsText(campaignDomains(db, campaign))}).` }; }
    const e = email.trim().toLowerCase();
    if (db.responses.some((r) => r.campaignId === campaign.id && r.email === e)) { return { ok: false, reason: "Cette adresse a déjà répondu à cette campagne. Une seule réponse est possible." }; }
    return { ok: true };
  }

  /** `email` (facultatif) : la région/entreprise choisie doit accepter son domaine (v1.9). */
  function profileErrors(db, campaign, p, email = p.email) {
    const e = [];
    const c = byId(db.clients, campaign.clientId);
    if (!p.consentDonnees || !p.consentContact) { e.push("Les consentements sont nécessaires pour commencer."); }
    if (c.type === "M" && !p.consentAvis) { e.push("Le consentement à la transmission de l'avis est nécessaire pour le parcours de prise en charge."); }
    if (!String(p.nom || "").trim() || !String(p.prenom || "").trim()) { e.push("Nom et prénom obligatoires."); }
    if (!isPhone(p.tel)) { e.push("Téléphone obligatoire (10 chiffres)."); }
    if (c.type === "M" && !isNumeroAssure(p.numeroAssure)) { e.push(`Numéro d'assuré obligatoire : lettres et chiffres, ${ASSURE_MAX} caractères au plus (espace, tiret, point ou barre oblique acceptés).`); }
    if (!campaignUnitIds(db, campaign).includes(p.unitId)) { e.push(`Choisissez votre ${UNIT_WORD[c.type].one}${campaign.unitIds && campaign.unitIds.length ? " parmi celles de la campagne" : ""}.`); }
    else if (email && !unitsForEmail(db, campaign, email).includes(p.unitId)) { e.push(`Votre adresse e-mail ne correspond pas à cette ${UNIT_WORD[c.type].one} (@${unitDomain(c, unitOf(db, c.id, p.unitId))}).`); }
    if (!OPTIONS.genre.includes(p.genre)) { e.push("Genre obligatoire."); }
    if (!OPTIONS.age.includes(p.age)) { e.push("Tranche d'âge obligatoire."); }
    if (!OPTIONS.anciennete.includes(p.ancEnt)) { e.push("Ancienneté dans l'entreprise obligatoire."); }
    if (!OPTIONS.anciennete.includes(p.ancPoste)) { e.push("Ancienneté au poste obligatoire."); }
    if (!(p.poids >= 30 && p.poids <= 250)) { e.push("Poids entre 30 et 250 kg."); }
    if (!(p.taille >= 120 && p.taille <= 230)) { e.push("Taille entre 120 et 230 cm."); }
    if (!Array.isArray(p.antecedents) || (p.aucunAntecedent && p.antecedents.length) || (!p.aucunAntecedent && !p.antecedents.length)) { e.push("Antécédents médicaux : cochez « Aucun » ou au moins un élément."); }
    return e;
  }

  function submitResponse(db, campaignId, data, now) {
    const k = byId(db.campaigns, campaignId);
    const access = checkParticipantAccess(db, k, data.email, now);
    if (!access.ok) { fail(access.reason); }
    const errs = profileErrors(db, k, data);
    if (errs.length) { fail(errs.join(" ")); }
    const answers = data.answers;
    if (!Array.isArray(answers) || answers.length !== N_ITEMS || answers.some((v) => !Number.isInteger(v))) { fail("Le test est incomplet."); }
    const email = data.email.trim().toLowerCase();
    const inv = db.invitees.find((i) => i.campaignId === k.id && i.email === email);
    db.seq.resp += 1;
    const c = byId(db.clients, k.clientId);
    const r = {
      id: "R" + db.seq.resp, pseudo: inv ? inv.pseudo : newPseudo(db, Math.random), campaignId: k.id, clientId: k.clientId, inviteeId: inv ? inv.id : null,
      email, nom: data.nom.trim(), prenom: data.prenom.trim(), tel: data.tel.trim(), unitId: data.unitId,
      numeroAssure: c.type === "M" ? String(data.numeroAssure).trim() : null,
      genre: data.genre, age: data.age, ancEnt: data.ancEnt, ancPoste: data.ancPoste, poids: Number(data.poids), taille: Number(data.taille), antecedents: data.antecedents.slice(),
      consentAt: data.consentAt || now, consentVersion: T.consentement.version, consentAvis: c.type === "M" ? !!data.consentAvis : null,
      completedAt: now, answers: answers.slice(), result: scoreBspa(answers),
      delayDays: c.type === "M" ? unitOf(db, c.id, data.unitId).delayDays : null,
      decisions: [], interview: { avis: null, shares: [] }, care: { closedAt: null, closedBy: null }, resultSentAt: null,
    };
    db.responses.push(r);
    addLog(db, { at: now, actorId: null, clientId: k.clientId, action: "Bilan terminé (participant)", target: r.pseudo });
    return r;
  }

  const PSEUDO_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  function newPseudo(db, rnd) {
    for (;;) {
      let s = "P-";
      for (let i = 0; i < 5; i++) { s += PSEUDO_CHARS[Math.floor(rnd() * PSEUDO_CHARS.length)]; }
      if (!db.invitees.some((x) => x.pseudo === s) && !db.responses.some((x) => x.pseudo === s)) { return s; }
    }
  }

  /* ---------- Listes de configuration : directions / régions et participants (v1.7) ---------- */
  /** Colonnes d'une ligne de fichier importé (séparateurs donnés), espaces et guillemets retirés. */
  const csvCols = (line, sep) => line.split(sep).map((s) => s.trim().replace(/^"|"$/g, ""));
  /**
   * Directions / régions (v1.8) : lignes { nom, effectif } du tableau de saisie (ou d'un import). Ligne entièrement vide ignorée.
   * Effectif facultatif : entier ≥ 0, ou vide (non saisi). Il est daté comme l'effectif global à l'enregistrement.
   * Erreurs (numéro = ligne du tableau) : nom manquant, doublon dans la liste, valeur déjà enregistrée, effectif invalide.
   * @returns {{ units: {nom: string, effectif: number|null}[], errors: string[] }}
   */
  function checkUnitRows(rows, type, existing = []) {
    const units = [], errors = [], seen = new Set(existing.map((n) => n.toLowerCase()));
    (rows || []).forEach((row, i) => {
      /* v1.9 : Mutuelle / Assurance ⇒ troisième colonne facultative, l'e-mail pro de la région/entreprise (ignorée pour une Entreprise). */
      const nom = String(row.nom ?? "").trim(), raw = String(row.effectif ?? "").trim(), mail = type === "M" ? String(row.emailPro ?? "").trim().toLowerCase() : "", n = i + 1;
      if (!nom && !raw && !mail) { return; }
      if (!nom) { errors.push(`Ligne ${n} : nom de la ${UNIT_WORD[type].one} obligatoire.`); return; }
      if (seen.has(nom.toLowerCase())) { errors.push(`Ligne ${n} : « ${nom} » ${existing.some((x) => x.toLowerCase() === nom.toLowerCase()) ? "existe déjà" : "est en double"}.`); return; }
      if (raw && !/^\d+$/.test(raw)) { errors.push(`Ligne ${n} : effectif de « ${nom} » : nombre entier positif ou nul, ou case vide.`); return; }
      if (mail && !isEmail(mail)) { errors.push(`Ligne ${n} : e-mail professionnel de « ${nom} » invalide (ou case vide).`); return; }
      seen.add(nom.toLowerCase()); units.push({ nom, effectif: raw === "" ? null : Number(raw), ...(type === "M" ? { emailPro: mail } : {}) });
    });
    return { units, errors };
  }
  /** Fichier importé (modèle « direction;effectif » ou « région/entreprise;effectif;e-mail pro ») → lignes du tableau. Lignes vides et en-têtes ignorées, où qu'elles soient (imports successifs). */
  function unitRowsFromText(text, type) {
    const heads = [UNIT_WORD[type].one, UNIT_WORD[type].One, "nom", "région", "Région", "direction", "Direction"];
    return String(text || "").split(/\r?\n/).map((line) => csvCols(line, /[;\t]/))
      .filter((c) => c.some(Boolean) && !heads.includes(c[0]))
      .map((c) => ({ nom: c[0] || "", effectif: c[1] || "", emailPro: type === "M" ? c[2] || "" : "" }));
  }
  /** Raccourci : fichier → contrôle. */
  function parseUnitList(text, type, existing = []) { return checkUnitRows(unitRowsFromText(text, type), type, existing); }
  /** Modèle CSV téléchargeable (données fictives). `kind` : "units" ou "invitees" (dans ce cas `c` = client, pour le domaine et les directions). */
  function listTemplate(kind, type, c = null) {
    const W = UNIT_WORD[type];
    if (kind === "units" && type === "M") { return toCsv([[W.one, "effectif", "e-mail pro"], ["Région exemple 1", 10, ""], ["Entreprise exemple 2", 20, "rh@entreprise2.exemple.test"], ["Région exemple 3", 30, ""]]); }
    if (kind === "units") { return toCsv([[W.one, "effectif"], ...[1, 2, 3].map((n) => [`${W.One} exemple ${n}`, 10 * n])]); }
    /* v1.8 : plus de colonne direction / région (la personne la choisit au questionnaire). */
    const dom = c && c.emailPro ? domainOf(c.emailPro) : "exemple.test";
    return toCsv([["nom", "prénom", "e-mail", "téléphone"],
      ["Exemple", "Camille", `camille.exemple@${dom}`, "07 00 00 00 01"],
      ["Modèle", "Dominique", `dominique.modele@${dom}`, "07 00 00 00 02"]]);
  }

  /* ---------- Import de la liste d'une campagne ---------- */
  /**
   * Personnes à évaluer (v1.8) : lignes { nom, prenom, email, tel } du tableau de saisie (ou d'un import). Ligne entièrement vide ignorée.
   * Plus de direction / région : la personne la choisit au questionnaire (parmi celles de la campagne si elle est ciblée).
   * @returns {{ rows: {nom: string, prenom: string, email: string, tel: string}[], errors: string[] }}
   */
  function checkInviteeRows(db, clientId, list, unitIds = []) {
    const c = byId(db.clients, clientId);
    /* v1.9 : domaines acceptés = ceux des régions/entreprises ciblées (ou de toutes) ; [] = ouverte à tous. */
    const k0 = { clientId, unitIds: (unitIds || []).filter((id) => c.units.some((u) => u.id === id)) };
    const doms = campaignDomains(db, k0);
    const rows = [], errors = [], seen = new Set();
    (list || []).forEach((row, i) => {
      const [nom, prenom, email, tel] = ["nom", "prenom", "email", "tel"].map((k) => String(row[k] ?? "").trim());
      if (!nom && !prenom && !email && !tel) { return; }
      const n = i + 1;
      if (!nom || !prenom) { errors.push(`Ligne ${n} : nom et prénom obligatoires.`); return; }
      if (!isEmail(email)) { errors.push(`Ligne ${n} : e-mail invalide.`); return; }
      if (doms.length && !doms.includes(domainOf(email))) { errors.push(`Ligne ${n} : l'e-mail n'est pas en ${domainsText(doms)}.`); return; }
      if (!isPhone(tel)) { errors.push(`Ligne ${n} : téléphone obligatoire (10 chiffres).`); return; }
      const e = email.toLowerCase();
      if (seen.has(e)) { errors.push(`Ligne ${n} : e-mail en double.`); return; }
      seen.add(e);
      rows.push({ nom, prenom, email: e, tel });
    });
    return { rows, errors };
  }
  /** Fichier importé « nom;prénom;e-mail;téléphone » (séparateur ; ou , ou tabulation ; colonnes en plus ignorées) → lignes du tableau. En-têtes ignorées. */
  function inviteeRowsFromText(text) {
    return String(text || "").split(/\r?\n/).map((line) => csvCols(line, /[;\t,]/))
      .filter((c) => c.some(Boolean) && !(/^nom$/i.test(c[0]) && c.some((x) => /mail/i.test(x))))
      .map(([nom = "", prenom = "", email = "", tel = ""]) => ({ nom, prenom, email, tel }));
  }
  /** Raccourci : fichier → contrôle. */
  function parseInviteeList(db, clientId, text, unitIds = []) { return checkInviteeRows(db, clientId, inviteeRowsFromText(text), unitIds); }

  /**
   * Compte titulaire du client (comme l'application) : superviseur principal (Entreprise) ou Administrateur (Mutuelle / Assurance), actif.
   * Proposé par défaut comme premier participant de chaque nouvelle campagne.
   */
  function holderOf(db, clientId) {
    const c = byId(db.clients, clientId);
    return db.accounts.find((a) => a.clientId === clientId && a.active && a.role === (c.type === "M" ? "ADMIN_MUTUELLE" : "SUP_PRINCIPAL")) || null;
  }
  /**
   * Personnes à inviter (comme l'application) : le titulaire en premier si coché (seul l'e-mail de son compte ; il complète nom,
   * téléphone et région/entreprise au questionnaire), puis la liste. S'il figure déjà dans la liste, la ligne de la liste est gardée.
   */
  function inviteesWithHolder(db, c, parsed, draft) {
    const h = draft.holder ? holderOf(db, c.id) : null;
    if (!h) { return parsed; }
    const doms = campaignDomains(db, { clientId: c.id, unitIds: draft.unitIds || [] });
    if (doms.length && !doms.includes(domainOf(h.email))) { return { rows: parsed.rows, errors: [`Titulaire : son e-mail n'est pas en ${domainsText(doms)}.`, ...parsed.errors] }; }
    if (parsed.rows.some((r) => r.email === h.email)) { return parsed; }
    return { rows: [{ nom: "", prenom: "", email: h.email, tel: "", titulaire: true }, ...parsed.rows], errors: parsed.errors };
  }

  /**
   * Création de campagne : Admin Yodan (avec au moins un psychologue actif) ; assistante sociale / médecin-conseil (niveau 1) de la mutuelle ;
   * superviseur principal si son client a l'option activée par Yodan (v1.6). Hors Admin Yodan : sans psychologue (attribution par Yodan).
   * Cible (v1.6) : une ou plusieurs directions / régions (`unitIds`), ou toutes (liste vide = campagne générale).
   */
  function createCampaign(db, actor, draft, now) {
    const errs = [];
    const c = byId(db.clients, draft.clientId);
    if (!c) { fail("Client introuvable."); }
    const psyIds = [...new Set(draft.psychologueIds || [])];
    if (["ASSISTANTE_SOCIALE", "VALIDATEUR"].includes(actor.role)) {
      if (actor.clientId !== c.id) { errs.push("Vous créez les campagnes de votre mutuelle uniquement."); }
      if (psyIds.length) { errs.push("L'attribution des psychologues est réservée à l'Admin Yodan."); }
    } else if (actor.role === "SUP_PRINCIPAL") {
      if (actor.clientId !== c.id) { errs.push("Vous créez les campagnes de votre organisation uniquement."); }
      else if (!supCreatesCampaigns(c)) { errs.push("La création de campagnes n'est pas activée pour votre organisation (option réglée par Yodan)."); }
      if (psyIds.length) { errs.push("L'attribution des psychologues est réservée à l'Admin Yodan."); }
    } else if (actor.role === "ADMIN_YODAN") {
      /* Comme l'application : psychologues facultatifs à la création (attribuables ensuite) ; s'il en choisit, ils doivent être actifs. */
      if (psyIds.some((id) => { const p = byId(db.accounts, id); return !p || p.role !== "PSYCHOLOGUE" || !p.active; })) { errs.push("Seuls des psychologues actifs peuvent être attribués."); }
    } else { errs.push("Action non autorisée pour ce rôle."); }
    if (!c.active) { errs.push("Client désactivé."); }
    if (!String(draft.nom || "").trim()) { errs.push("Le nom est obligatoire."); }
    if (!c.tests.includes(draft.test)) { errs.push("Choisissez un test activé pour ce client."); }
    if (!draft.start || !draft.end || day(draft.end) < day(draft.start)) { errs.push("La date de fin doit suivre la date de début."); }
    const unitIds = [...new Set(draft.unitIds || [])];
    if (unitIds.some((id) => !c.units.some((u) => u.id === id))) { errs.push(`${UNIT_WORD[c.type].One} ciblée inconnue pour ce client.`); }
    const listed = draft.invitees ? checkInviteeRows(db, c.id, draft.invitees, unitIds) : parseInviteeList(db, c.id, draft.liste, unitIds);
    const parsed = inviteesWithHolder(db, c, listed, { ...draft, unitIds });
    if (!parsed.rows.length) { errs.push("La liste des personnes à évaluer est vide."); }
    if (parsed.errors.length) { errs.push(...parsed.errors); }
    if (errs.length) { const e = new Error(errs.join(" ")); e.business = true; e.list = errs; throw e; }
    db.seq.camp += 1;
    const k = { id: "K" + db.seq.camp, clientId: c.id, nom: draft.nom.trim(), test: draft.test, start: draft.start, end: draft.end, token: token(Math.random), createdAt: now, createdBy: actor.id, psychologueIds: psyIds, unitIds };
    db.campaigns.push(k);
    parsed.rows.forEach((row) => {
      db.seq.inv += 1;
      db.invitees.push({ id: "I" + db.seq.inv, pseudo: newPseudo(db, Math.random), campaignId: k.id, ...row, reminders: [] });
    });
    addLog(db, { at: now, actorId: actor.id, clientId: c.id, action: `Création de campagne (${parsed.rows.length} personnes importées${unitIds.length ? `, ${unitIds.length} ${unitIds.length > 1 ? UNIT_WORD[c.type].many : UNIT_WORD[c.type].one} ciblée${unitIds.length > 1 ? "s" : ""}` : ""})`, target: k.nom });
    return k;
  }
  function token(rnd) { const a = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; for (let i = 0; i < 12; i++) { s += a[Math.floor(rnd() * a.length)]; } return s; }
  const campaignLink = (k) => `https://evaluation.exemple.test/c/${k.token}`;

  /* ================= Tableau de bord (agrégats) ================= */
  /** Périmètre de régions d'un compte pour un client. */
  function allowedUnits(db, account, clientId) {
    const c = byId(db.clients, clientId);
    if (account.role === "SUP_SECONDAIRE") { return c.units.filter((u) => account.units.includes(u.id)).map((u) => u.id); }
    return c.units.map((u) => u.id);
  }
  function dashboardClientId(account, f) { return account.role === "ADMIN_YODAN" ? f.clientId : account.clientId; }
  function canSeeDashboard(account) { return ["ADMIN_YODAN", "SUP_PRINCIPAL", "SUP_SECONDAIRE"].includes(account?.role); }

  function scopedResponses(db, account, f, now) {
    const clientId = dashboardClientId(account, f);
    const units = allowedUnits(db, account, clientId);
    return db.responses.filter((r) => r.clientId === clientId && r.completedAt <= now && units.includes(r.unitId)
      && (!f.unitId || r.unitId === f.unitId) && (!f.campaignId || r.campaignId === f.campaignId)
      && (!f.popKey || GROUPS.find((g) => g.key === f.popKey).get(r).includes(f.popValue)));
  }

  function countZones(list) {
    const o = { total: list.length, VERT: 0, ORANGE: 0, ROUGE: 0 };
    list.forEach((r) => { o[r.result.profil] += 1; });
    return o;
  }

  /**
   * Agrégats du tableau de bord pour un compte. Ne renvoie AUCUNE donnée individuelle.
   * Seuil d'anonymat (< 5) appliqué à tous les rôles client, pas à l'Admin Yodan (CdC § 7).
   */
  function dashboard(db, account, f, now) {
    if (!canSeeDashboard(account)) { return null; }
    const clientId = dashboardClientId(account, f);
    const client = byId(db.clients, clientId);
    const threshold = account.role !== "ADMIN_YODAN";
    if (f.unitId && !allowedUnits(db, account, clientId).includes(f.unitId)) { return null; }
    const list = scopedResponses(db, account, f, now);
    const z = countZones(list);
    const masked = threshold && z.total < SEUIL_ANONYMAT;
    const units = allowedUnits(db, account, clientId);
    const camp = f.campaignId ? byId(db.campaigns, f.campaignId) : null;
    /* v1.8 : la liste des personnes sélectionnées n'a plus de direction / région ⇒ pas de décompte par direction (filtre ou superviseur secondaire). */
    const unitScoped = !!f.unitId || account.role === "SUP_SECONDAIRE";
    const invited = unitScoped ? null : db.invitees.filter((i) => campaignOf(db, i).clientId === clientId && (!f.campaignId || i.campaignId === f.campaignId));
    /*
     * Effectif à la date de la campagne (v1.6) : direction filtrée ⇒ son effectif ; campagne ciblée ⇒ somme des directions ciblées ;
     * superviseur secondaire ⇒ somme de ses régions ; sinon effectif global. Toujours saisi à la main, jamais déduit des réponses.
     */
    let effectif = null;
    if (camp) {
      const ts = day(camp.start);
      if (!f.unitId && !(camp.unitIds && camp.unitIds.length) && account.role !== "SUP_SECONDAIRE") { effectif = effectifAt(client, ts); }
      else { effectif = sumUnitsAt(client, f.unitId ? [f.unitId] : campaignUnitIds(db, camp).filter((u) => units.includes(u)), ts); }
    }
    const participation = {
      effectif,
      selectionnes: invited ? invited.length : null,
      repondu: z.total,
      horsListe: list.filter((r) => !r.inviteeId).length,
    };
    participation.taux = participation.effectif ? Math.round((participation.repondu / participation.effectif) * 1000) / 10 : null;
    const out = { clientId, masked, threshold, participation, generatedAt: now };
    if (masked) { return out; }
    out.kpis = { bilans: z.total, VERT: z.VERT, ORANGE: z.ORANGE, ROUGE: z.ROUGE };
    /*
     * « Ce que disent les réponses » (v1.6, remplace la tuile « Signaux d'alerte forts ») : pour chaque question, part des bilans
     * dont la réponse est l'une des plus défavorables (1 sur 3 choix, 2 à partir de 4 choix). Mêmes bilans que les chiffres clés ; masqué avec eux sous le seuil de 5.
     */
    out.items = QUESTIONS.map((Q) => {
      const n = list.filter((r) => Q.defav.includes(r.answers[Q.q])).length;
      return { q: Q.q, part: Q.part, text: Q.text, defavLabels: Q.defavLabels.slice(), n, taux: list.length ? Math.round((n / list.length) * 100) : 0 };
    });
    out.dims = DIMS.map((d) => {
      const exact = list.length ? list.reduce((s, r) => s + r.result.dims[d.key].s100, 0) / list.length : 0;
      /* Zone : fonctions du moteur BSPA appliquées au score brut moyen (v1.7). La moyenne affichée reste sur 100, arrondie. */
      const brutMoyen = list.length ? list.reduce((s, r) => s + r.result.dims[d.key].brut, 0) / list.length : null;
      /* v1.7 : nombre et part des bilans dans chaque zone de la dimension (zone individuelle du bilan, signal fort compris). */
      const n = Object.fromEntries(ZONES.map((z) => [z, list.filter((r) => r.result.dims[d.key].zone === z).length]));
      /* Même arrondi que l'anneau des profils : chaque pourcentage arrondi séparément (total à 100 ± 1). */
      const repartition = Object.fromEntries(ZONES.map((z) => [z, { n: n[z], pct: list.length ? Math.round((n[z] / list.length) * 100) : 0 }]));
      /*
       * v1.8 (10/12/2026) : toutes les parties, E compris, ont une jauge de la moyenne (zone = moteur appliqué au score brut moyen).
       * Le signal fort individuel reste visible dans la répartition par zone (bloc « Signaux d'alerte ») : pour E, rouge = signal fort.
       */
      const zone = !list.length ? null : dimZone(d.key, brutMoyen);
      return { key: d.key, label: d.label, source: d.source, positive: d.positive, moyenne: list.length ? Math.round(exact) : null, brutMoyen, zone, repartition };
    });
    out.groups = GROUPS.map((g) => {
      const rows = g.values.map((v) => ({ label: v, ...countZones(list.filter((r) => g.get(r).includes(v))), masked: false }));
      if (threshold) {
        rows.forEach((row) => { row.masked = row.total > 0 && row.total < SEUIL_ANONYMAT; });
        /* Masquage complémentaire : une seule case masquée se retrouverait par soustraction du total. */
        if (!g.multi && rows.filter((x) => x.masked).length === 1) {
          const next = rows.filter((x) => !x.masked && x.total > 0).sort((a, b) => a.total - b.total)[0];
          if (next) { next.masked = true; }
        }
        rows.forEach((row) => { if (row.masked) { Object.assign(row, { total: null, VERT: null, ORANGE: null, ROUGE: null }); } });
      }
      return { key: g.key, label: g.label, multi: !!g.multi, rows };
    });
    out.comparison = db.campaigns.filter((k) => k.clientId === clientId).sort((a, b) => day(b.start) - day(a.start)).map((k) => {
      const l = scopedResponses(db, account, { ...f, campaignId: k.id }, now);
      const zz = countZones(l);
      const m = threshold && zz.total < SEUIL_ANONYMAT;
      return { campaignId: k.id, nom: k.nom, masked: m, bilans: m ? null : zz.total, VERT: m ? null : zz.VERT, ORANGE: m ? null : zz.ORANGE, ROUGE: m ? null : zz.ROUGE,
        bienEtre: m || !l.length ? null : Math.round(l.reduce((s, r) => s + r.result.dims.A.s100, 0) / l.length) };
    });
    return out;
  }

  function dashboardCsv(dash) {
    const L = [["Indicateur", "Valeur"]];
    const p = dash.participation;
    L.push(["Effectif à la date de la campagne", p.effectif ?? ""], ["Personnes sélectionnées", p.selectionnes ?? ""], ["Personnes ayant répondu", p.repondu]);
    if (dash.masked) { L.push(["Statistiques", "Masquées (moins de 5 réponses)"]); return toCsv(L); }
    L.push(["Bilans terminés", dash.kpis.bilans], ["Satisfaisant", dash.kpis.VERT], ["Vigilance", dash.kpis.ORANGE], ["À prendre en charge", dash.kpis.ROUGE]);
    /* v1.8.1 : pas de moyenne pour les signaux d'alerte (E), seulement leur répartition par zone (lignes suivantes). */
    dash.dims.filter((d) => d.key !== "E").forEach((d) => L.push([`${d.label} (moyenne sur 100)`, d.moyenne ?? "", d.zone ? DIM_ZONE_LIB[d.zone] : "aucun bilan"]));
    L.push([]); L.push(["Dimension", ...ZONES.flatMap((z) => [`${DIM_ZONE_LIB[z]} (bilans)`, `${DIM_ZONE_LIB[z]} (%)`])]);
    dash.dims.forEach((d) => L.push([d.label, ...ZONES.flatMap((z) => [d.repartition[z].n, d.repartition[z].pct])]));
    L.push([]); L.push(["Groupe", "Valeur", "Réponses", "Satisfaisant", "Vigilance", "À prendre en charge"]);
    dash.groups.forEach((g) => g.rows.forEach((r) => L.push(r.masked ? [g.label, r.label, "moins de 5", "", "", ""] : [g.label, r.label, r.total, r.VERT, r.ORANGE, r.ROUGE])));
    L.push([]); L.push(["Partie", "Question", "Réponses comptées", "Bilans concernés", "Part des bilans (%)"]);
    dash.items.forEach((it) => L.push([DIMS.find((d) => d.key === it.part).label, it.text, it.defavLabels.join(" / "), it.n, it.taux]));
    L.push([]); L.push(["Campagne", "Bilans", "Satisfaisant", "Vigilance", "À prendre en charge", "Bien-être moyen"]);
    dash.comparison.forEach((c) => L.push(c.masked ? [c.nom, "moins de 5", "", "", "", ""] : [c.nom, c.bilans, c.VERT, c.ORANGE, c.ROUGE, c.bienEtre ?? ""]));
    return toCsv(L);
  }
  function toCsv(rows) { return rows.map((r) => r.map((v) => { const s = String(v ?? ""); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(";")).join("\r\n"); }

  /* ================= Participants (Admin Yodan ; psychologue de la campagne) ================= */
  /**
   * Lignes nominatives d'une campagne. Admin Yodan : toutes. Psychologue actif attribué à la campagne : les mêmes lignes,
   * sans les « Sans réponse » (décision du 30/11/2026). Tout autre compte : aucune.
   */
  function participantRows(db, account, campaignId, now) {
    const k = byId(db.campaigns, campaignId);
    if (!account || !k) { return []; }
    if (account.role === "PSYCHOLOGUE") {
      return account.active && k.psychologueIds.includes(account.id) ? participantRows(db, { role: "ADMIN_YODAN" }, campaignId, now).filter((row) => row.responseId) : [];
    }
    if (account.role !== "ADMIN_YODAN") { return []; }
    const resp = db.responses.filter((r) => r.campaignId === campaignId && r.completedAt <= now);
    const rows = db.invitees.filter((i) => i.campaignId === campaignId).map((i) => {
      const r = resp.find((x) => x.inviteeId === i.id);
      return rowOf(db, k, i, r, now);
    });
    resp.filter((r) => !r.inviteeId).forEach((r) => rows.push(rowOf(db, k, null, r, now)));
    return rows;
  }
  function rowOf(db, k, i, r, now) {
    const src = r || i;
    const last = i && i.reminders.length ? Math.max(...i.reminders.filter((t) => t <= now), -Infinity) : null;
    return {
      key: (r ? r.id : i.id), inviteeId: i ? i.id : null, responseId: r ? r.id : null, pseudo: src.pseudo,
      nom: `${src.prenom} ${src.nom}`.trim() || "Titulaire du compte (à compléter au questionnaire)", email: src.email, tel: src.tel, unitId: r ? r.unitId : null, horsListe: !i,
      numeroAssure: r ? r.numeroAssure || null : null,
      statut: r ? ZONE[r.result.profil].statut : "Sans réponse", zone: r ? r.result.profil : null, scoreGlobal: r ? r.result.scoreGlobal : null,
      entretien: r ? interviewState(r, now) : null, lastReminder: Number.isFinite(last) ? last : null,
      care: r ? careState(db, r, now).state : null,
    };
  }
  /** Liste « À prendre en charge » : prise en charge confirmée (ACTIVE ou CLOSED). */
  function careRows(db, account, now, f = {}) {
    if (account.role !== "ADMIN_YODAN") { return []; }
    return db.responses.filter((r) => r.completedAt <= now && (!f.clientId || r.clientId === f.clientId) && (!f.campaignId || r.campaignId === f.campaignId))
      .map((r) => ({ r, s: careState(db, r, now) }))
      .filter(({ s }) => s.state === "ACTIVE" || s.state === "CLOSED")
      .map(({ r, s }) => ({ responseId: r.id, pseudo: r.pseudo, nom: `${r.prenom} ${r.nom}`, email: r.email, tel: r.tel, zone: r.result.profil, state: s.state, since: s.since, closedAt: s.closedAt || null, campaignId: r.campaignId, clientId: r.clientId }))
      .sort((a, b) => b.since - a.since);
  }

  /* ================= Données fictives ================= */
  const PRENOMS_F = ["Awa", "Aya", "Mariam", "Fatou", "Adjoua", "Akissi", "Bintou", "Nadia", "Esther", "Grâce", "Affoué", "Salimata", "Christelle", "Aminata", "Ruth"];
  const PRENOMS_H = ["Koffi", "Yao", "Kouamé", "Ibrahim", "Moussa", "Serge", "Didier", "Hervé", "Jean", "Paul", "Salif", "Amadou", "Fabrice", "Arsène", "Joël"];
  const NOMS = ["Kouassi", "Konan", "Traoré", "Koné", "Bamba", "Diallo", "N'Guessan", "Ouattara", "Coulibaly", "Touré", "Doumbia", "Aka", "Kra", "Yapi", "Brou", "Tano", "Assi", "Dosso", "Gnaoré", "Loukou"];
  const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z]/g, "").toLowerCase();

  const LOGO_ALPHA = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 48"><rect width="48" height="48" rx="10" fill="#0F766E"/><path d="M12 36 24 10l12 26h-7l-5-12-5 12z" fill="#fff"/><text x="58" y="32" font-family="Arial" font-weight="700" font-size="20" fill="#0F766E">ALPHA</text></svg>');
  const LOGO_BETA = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 48"><circle cx="24" cy="24" r="22" fill="#6D28D9"/><path d="M15 25c5 7 13 7 18 0" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="18" cy="17" r="3" fill="#fff"/><circle cx="30" cy="17" r="3" fill="#fff"/><text x="56" y="31" font-family="Arial" font-weight="700" font-size="18" fill="#6D28D9">Mutuelle Beta</text></svg>');

  /* Textes fictifs neutres (maquette) : aucun contenu réaliste de vie privée. */
  const SYNTHESES = [
    "Échange fluide. Fatigue rapportée en fin de semaine, liée à la charge de travail du moment. Bon soutien de l'entourage ; la personne identifie elle-même des pistes d'organisation.",
    "Entretien court. Situation décrite comme stable. Ressources mobilisables : équipe, activités personnelles régulières.",
    "Tension exprimée autour de l'organisation du travail. Sommeil irrégulier depuis quelques semaines. Ressources : soutien du responsable, motivation pour un accompagnement.",
    "Difficultés rapportées sur plusieurs plans, avec un retentissement sur le quotidien. Ressources présentes mais fragilisées ; accord pour un suivi rapproché.",
  ];
  const COMMENTAIRES = [
    "Personne disponible et coopérante ; accompagnement accepté sur le principe.",
    "Préférence pour des séances à distance, en fin de journée.",
    "Accord de principe pour un suivi ; premier rendez-vous à proposer rapidement.",
    "Pas de besoin d'accompagnement exprimé à ce stade.",
    "",
  ];

  function generate(seed = 2026, now = Date.UTC(2026, 10, 24, 9, 0)) {
    const rnd = mulberry32(seed);
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const between = (a, b) => a + rnd() * (b - a);
    const db = { clients: [], accounts: [], campaigns: [], invitees: [], responses: [], log: [], seq: { log: 0, dec: 0, acc: 0, camp: 0, inv: 0, resp: 0, client: 0, share: 0 } };
    /* Effectif daté par direction / région (v1.6) : [id, nom, délai, [[date, valeur]…]]. Gamma : somme ≠ global, pour montrer l'avertissement. */
    const units = (list) => list.map(([id, nom, delayDays, eff, emailPro]) => ({ id, nom, delayDays, effectifs: eff.map(([date, valeur]) => ({ date, valeur })), ...(emailPro ? { emailPro } : {}) }));

    db.clients = [
      { id: "C1", nom: "Alpha Industries (fictif)", type: "E", emailPro: "rh@alpha.exemple.test", secteur: "C", tests: ["BSPA"], effectifs: [{ date: "2025-01-01", valeur: 420 }, { date: "2026-06-01", valeur: 450 }],
        units: units([["D1", "Direction générale", null, [["2025-01-01", 38], ["2026-06-01", 40]]], ["D2", "Production", null, [["2025-01-01", 170], ["2026-06-01", 180]]], ["D3", "Logistique", null, [["2025-01-01", 100], ["2026-06-01", 110]]], ["D4", "Commerciale", null, [["2025-01-01", 65], ["2026-06-01", 70]]], ["D5", "Finances", null, [["2025-01-01", 47], ["2026-06-01", 50]]]]),
        options: { supCreeCampagnes: true }, theme: "#0F766E", logo: LOGO_ALPHA, active: true, createdAt: day("2025-09-01") },
      { id: "C2", nom: "Mutuelle Beta (fictive)", type: "M", emailPro: "", secteur: "K", tests: ["BSPA"], effectifs: [{ date: "2025-01-01", valeur: 1150 }, { date: "2026-09-01", valeur: 1240 }],
        units: units([["R1", "Abidjan Nord", 7, [["2025-01-01", 280], ["2026-09-01", 300]]], ["R2", "Abidjan Sud", 5, [["2025-01-01", 240], ["2026-09-01", 260]]], ["R3", "Centre", 7, [["2025-01-01", 185], ["2026-09-01", 200]]], ["R4", "Nord", 7, [["2025-01-01", 160], ["2026-09-01", 170]]], ["R5", "Ouest", 10, [["2025-01-01", 150], ["2026-09-01", 160]]], ["R6", "Est", 7, [["2025-01-01", 135], ["2026-09-01", 150]]]]),
        options: { supCreeCampagnes: false }, theme: "#6D28D9", logo: LOGO_BETA, active: true, createdAt: day("2025-08-15") },
      { id: "C3", nom: "Gamma Services (fictif)", type: "E", emailPro: "contact@gamma.exemple.test", secteur: "N", tests: ["BSPA"], effectifs: [{ date: "2026-10-01", valeur: 60 }],
        units: units([["G1", "Siège", null, [["2026-10-01", 20]]], ["G2", "Agences", null, [["2026-10-01", 35]]]]), options: { supCreeCampagnes: false }, theme: "", logo: "", active: true, createdAt: day("2026-11-10") },
      { id: "C4", nom: "Delta Transport (fictif)", type: "E", emailPro: "info@delta.exemple.test", secteur: "H", tests: ["BSPA"], effectifs: [{ date: "2026-01-01", valeur: 35 }],
        units: units([["T1", "Exploitation", null, [["2026-01-01", 25]]], ["T2", "Administration", null, [["2026-01-01", 10]]]]), options: { supCreeCampagnes: false }, theme: "#B45309", logo: "", active: false, createdAt: day("2026-01-15") },
      /* v1.9.1 : client Mutuelle / Assurance dont les régions/entreprises sont des entreprises, chacune avec son e-mail pro (facultatif). */
      { id: "C5", nom: "Assurance Omega (fictive)", type: "M", emailPro: "", secteur: "K", tests: ["BSPA"], effectifs: [{ date: "2026-09-01", valeur: 210 }],
        units: units([["O1", "Sigma BTP (fictive)", 7, [["2026-09-01", 90]], "rh@sigma.exemple.test"], ["O2", "Tau Distribution (fictive)", 7, [["2026-09-01", 70]], "contact@tau.exemple.test"], ["O3", "Upsilon Conseil (fictif)", 7, [["2026-09-01", 50]]]]),
        options: { supCreeCampagnes: false }, theme: "#0E7490", logo: "", active: true, createdAt: day("2026-09-01") },
    ];
    db.seq.client = 5;

    const acc = (clientId, nom, email, role, units = [], extra = {}) => {
      db.seq.acc += 1;
      const a = { id: "U" + db.seq.acc, clientId, nom, email, role, units, active: true, mustChange: false, lastLogin: now - between(1, 20) * D, createdAt: day("2025-09-01"), ...extra };
      db.accounts.push(a);
      return a;
    };
    const admin = acc(null, "Équipe Yodan", "admin@yodan.exemple.test", "ADMIN_YODAN", [], { lastLogin: now - 2 * H });
    const psy1 = acc(null, "Aya N'Dri", "psy.ndri@yodan.exemple.test", "PSYCHOLOGUE", [], { lastLogin: now - 5 * H });
    const psy2 = acc(null, "Hervé Gbané", "psy.gbane@yodan.exemple.test", "PSYCHOLOGUE", [], { lastLogin: now - 20 * H });
    const psy3 = acc(null, "Salimata Fofana", "psy.fofana@yodan.exemple.test", "PSYCHOLOGUE", [], { lastLogin: day("2026-04-10"), active: false });
    acc(null, "Arsène Yao", "psy.yao@yodan.exemple.test", "PSYCHOLOGUE", [], { mustChange: true, lastLogin: null, createdAt: now - 2 * D });
    const supAlpha = acc("C1", "Mariam Koné", "mariam.kone@alpha.exemple.test", "SUP_PRINCIPAL");
    acc("C2", "Serge Aka", "admin.mutuelle@beta.exemple.test", "ADMIN_MUTUELLE");
    const as = acc("C2", "Christelle Kouamé", "assistante.sociale@beta.exemple.test", "ASSISTANTE_SOCIALE", [], { lastLogin: now - 3 * D });
    acc("C2", "Esther Brou", "direction@beta.exemple.test", "SUP_PRINCIPAL");
    acc("C2", "Didier Yapi", "superviseur.abidjan@beta.exemple.test", "SUP_SECONDAIRE", ["R1", "R2", "R3"]);
    acc("C2", "Nadia Tano", "superviseur.interieur@beta.exemple.test", "SUP_SECONDAIRE", ["R4", "R5", "R6"]);
    acc("C2", "Koffi Assi", "medecin.abidjan@beta.exemple.test", "VALIDATEUR", ["R1", "R2"]);
    acc("C2", "Aminata Dosso", "medecin.centre-nord@beta.exemple.test", "VALIDATEUR", ["R3", "R4"]);
    acc("C2", "Fabrice Loukou", "medecin.ouest-est@beta.exemple.test", "VALIDATEUR", ["R5", "R6"]);
    acc("C3", "Ruth Gnaoré", "ruth.gnaore@gamma.exemple.test", "SUP_PRINCIPAL", [], { mustChange: true, lastLogin: null, createdAt: day("2026-11-10") });
    acc("C4", "Joël Kra", "joel.kra@delta.exemple.test", "SUP_PRINCIPAL", [], { lastLogin: day("2026-04-02") });
    /* Équipe Yodan : un second compte Admin Yodan nominatif (sans tirage aléatoire, pour ne pas décaler le reste du jeu). */
    db.seq.acc += 1;
    db.accounts.push({ id: "U" + db.seq.acc, clientId: null, nom: "Paul Ehui", email: "paul.ehui@yodan.exemple.test", role: "ADMIN_YODAN", units: [], active: true, mustChange: false, lastLogin: now - 26 * H, createdAt: day("2026-02-01") });
    /* Assurance Omega : comptes sans tirage aléatoire (couverture complète : un médecin-conseil et un superviseur secondaire par entreprise). */
    [["Yves Oulaï", "admin@omega.exemple.test", "ADMIN_MUTUELLE", []], ["Grâce Amon", "direction@omega.exemple.test", "SUP_PRINCIPAL", []],
      ["Luc Djè", "medecin@omega.exemple.test", "VALIDATEUR", ["O1", "O2", "O3"]], ["Inès Kacou", "superviseur@omega.exemple.test", "SUP_SECONDAIRE", ["O1", "O2", "O3"]]]
      .forEach(([nom, email, role, us]) => { db.seq.acc += 1; db.accounts.push({ id: "U" + db.seq.acc, clientId: "C5", nom, email, role, units: us, active: true, mustChange: false, lastLogin: now - 30 * H, createdAt: day("2026-09-01") }); });

    const plans = [
      { clientId: "C1", nom: "Bilan annuel 2025", start: "2025-10-06", end: "2025-11-14", invited: 70, rate: 0.82, spont: 4, w: [0.08, 0.4, 0.27, 0.2, 0.05], psy: [psy3, psy1] },
      { clientId: "C1", nom: "Bilan semestriel 2026", start: "2026-04-06", end: "2026-05-15", invited: 62, rate: 0.76, spont: 3, w: [0.08, 0.4, 0.27, 0.2, 0.05], psy: [psy1] },
      { clientId: "C1", nom: "Bilan annuel 2026", start: "2026-11-02", end: "2026-12-11", invited: 84, rate: 0.55, spont: 3, w: [0.08, 0.4, 0.27, 0.2, 0.05], psy: [psy1, psy2] },
      { clientId: "C2", nom: "Bilan 2025", start: "2025-09-15", end: "2025-10-31", invited: 96, rate: 0.7, spont: 5, w: [0.24, 0.2, 0.16, 0.14, 0.14, 0.12], psy: [psy2, psy3] },
      { clientId: "C2", nom: "Bien-être des adhérents 2026", start: "2026-10-26", end: "2026-12-18", invited: 150, rate: 0.62, spont: 6, w: [0.24, 0.2, 0.16, 0.14, 0.14, 0.12], psy: [psy2, psy1] },
      /* Campagne ciblée sur plusieurs directions, créée par le superviseur principal (option activée pour Alpha), psychologue attribué ensuite par Yodan. */
      { clientId: "C1", nom: "Production & Logistique", start: "2026-11-16", end: "2026-12-18", invited: 36, rate: 0.55, spont: 1, w: [0, 0.6, 0.4, 0, 0], unitIds: ["D2", "D3"], psy: [psy1], by: supAlpha },
      { clientId: "C2", nom: "Adhérents région Ouest", start: "2026-12-07", end: "2027-01-15", invited: 18, rate: 0, spont: 0, w: [0, 0, 0, 0, 1, 0], unitIds: ["R5"], psy: [], by: as },
      { clientId: "C3", nom: "Premier bilan", start: "2026-12-01", end: "2026-12-19", invited: 26, rate: 0, spont: 0, w: [0.4, 0.6], psy: [psy2] },
      { clientId: "C4", nom: "Bilan pilote 2026", start: "2026-03-02", end: "2026-03-27", invited: 14, rate: 0.64, spont: 0, w: [0.7, 0.3], psy: [psy3] },
      /* Ajoutée en dernier pour ne pas renuméroter les campagnes existantes (K1…K9). */
      { clientId: "C5", nom: "Bilan des assurés 2026", start: "2026-11-09", end: "2026-12-18", invited: 40, rate: 0.5, spont: 2, w: [0.45, 0.35, 0.2], psy: [psy1] },
    ];
    const wpick = (w) => { let x = rnd(), i = 0; for (; i < w.length - 1; i++) { if ((x -= w[i]) < 0) { break; } } return i; };
    const phone = () => `07 00 ${pad(Math.floor(rnd() * 100))} ${pad(Math.floor(rnd() * 100))} ${pad(Math.floor(rnd() * 100))}`;
    /* Numéro d'assuré fictif (v1.11), déduit du numéro de bilan sans tirage aléatoire : les autres données générées ne changent pas.
       Deux formes différentes pour montrer qu'aucun format n'est imposé. */
    const fakeAssure = (client, n) => (client.id === "C2" ? `MB-${100000 + ((n * 7919) % 900000)}` : `AO ${2020 + (n % 7)} ${String((n * 104729) % 10000).padStart(4, "0")}`);
    const person = (client) => {
      const f = rnd() < 0.47;
      const prenom = pick(f ? PRENOMS_F : PRENOMS_H), nom = pick(NOMS);
      const dom = client.emailPro ? domainOf(client.emailPro) : "mail.exemple.test";
      return { prenom, nom, genreHint: f ? "Femme" : "Homme", email: `${slug(prenom)}.${slug(nom)}${Math.floor(rnd() * 900 + 100)}@${dom}` };
    };
    /* v1.9 : une région/entreprise avec son propre e-mail pro ⇒ l'adresse fictive prend son domaine (dérivé, jamais tiré à part). */
    const withUnitDomain = (client, unitId, email) => { const dom = unitDomain(client, client.units.find((u) => u.id === unitId)); return dom ? email.replace(/@.*$/, "@" + dom) : email; };
    const answersFor = (L) => {
      const n = () => (rnd() - 0.5) * 2.2;
      const cl = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));
      const a = [0, 1, 2, 3, 4].map(() => cl(5 * (1 - L) + n(), 0, 5));
      const b = [cl(4 * L + n(), 0, 4), cl(4 * (1 - L) + n(), 0, 4), cl(4 * (1 - L) + n(), 0, 4), cl(4 * L + n(), 0, 4)];
      const c = [0, 1, 2, 3, 4].map(() => cl(6 * L + n(), 0, 6));
      const d = [0, 1, 2, 3, 4].map(() => cl(1 + 4 * (1 - L) + n(), 1, 5));
      const e = [0, 1, 2].map(() => cl(2.4 * L - 0.75 + (rnd() - 0.5) * 1.0, 0, 2));
      return [...a, ...b, ...c, ...d, ...e];
    };
    const latent = () => { const x = rnd(); return x < 0.66 ? between(0, 0.3) : x < 0.88 ? between(0.32, 0.5) : between(0.55, 0.9); };

    plans.forEach((p) => {
      db.seq.camp += 1;
      const client = byId(db.clients, p.clientId);
      const author = p.by || admin;
      const k = { id: "K" + db.seq.camp, clientId: p.clientId, nom: p.nom, test: "BSPA", start: p.start, end: p.end, token: token(rnd), createdAt: Math.min(day(p.start) - 5 * D, now - D), createdBy: author.id, psychologueIds: p.psy.map((x) => x.id), unitIds: p.unitIds || [] };
      db.campaigns.push(k);
      addLog(db, { at: k.createdAt, actorId: author.id, clientId: k.clientId, action: `Création de campagne (${p.invited} personnes importées${k.unitIds.length ? `, ${k.unitIds.length} ${UNIT_WORD[client.type][k.unitIds.length > 1 ? "many" : "one"]} ciblée${k.unitIds.length > 1 ? "s" : ""}` : ""})`, target: k.nom });
      if (p.psy.length) { addLog(db, { at: k.createdAt, actorId: admin.id, clientId: k.clientId, action: `Attribution des psychologues (${p.psy.length})`, target: k.nom }); }
      const from = day(p.start), to = Math.min(day(p.end) + D - H, now - H);
      const people = [];
      for (let i = 0; i < p.invited; i++) {
        const pr = person(client);
        db.seq.inv += 1;
        /* Direction / région que la personne choisira au questionnaire (pas portée par la liste depuis la v1.8). */
        const inv = { id: "I" + db.seq.inv, pseudo: newPseudo(db, rnd), campaignId: k.id, nom: pr.nom, prenom: pr.prenom, email: pr.email, tel: phone(), reminders: [] };
        const chosenUnit = client.units[wpick(p.w)].id;
        inv.email = withUnitDomain(client, chosenUnit, inv.email);
        db.invitees.push(inv);
        people.push({ inv, pr, chosenUnit, responds: to > from && rnd() < p.rate });
      }
      for (let i = 0; i < p.spont; i++) { people.push({ inv: null, pr: person(client), responds: to > from }); }
      people.forEach(({ inv, pr, chosenUnit, responds }) => {
        if (!responds) {
          if (inv && to > from && rnd() < 0.5) { const t = between(from + 3 * D, Math.max(from + 3 * D, to)); if (t <= now) { inv.reminders.push(t); if (rnd() < 0.4 && t + 4 * D <= now) { inv.reminders.push(t + 4 * D); } } }
          return;
        }
        const completedAt = Math.round(between(from + 8 * H, to));
        const answers = answersFor(latent());
        const poidsTaille = (() => { const t = Math.round(between(152, 190)); const bmi = between(18, 35) + (rnd() < 0.05 ? 6 : 0); return { taille: t, poids: Math.round(bmi * (t / 100) ** 2) }; })();
        const ante = []; if (rnd() < 0.12) { ante.push("Maladie chronique"); } if (rnd() < 0.05) { ante.push("Trouble psychique"); } if (rnd() < 0.03) { ante.push(pick(["Handicap physique", "Handicap psychique"])); }
        const unitId = inv ? chosenUnit : client.units[wpick(p.w)].id;
        if (!inv) { pr.email = withUnitDomain(client, unitId, pr.email); }
        db.seq.resp += 1;
        const r = {
          id: "R" + db.seq.resp, pseudo: inv ? inv.pseudo : newPseudo(db, rnd), campaignId: k.id, clientId: client.id, inviteeId: inv ? inv.id : null,
          email: inv ? inv.email : pr.email, nom: inv ? inv.nom : pr.nom, prenom: inv ? inv.prenom : pr.prenom, tel: inv ? inv.tel : phone(), unitId,
          numeroAssure: client.type === "M" ? fakeAssure(client, db.seq.resp) : null,
          genre: rnd() < 0.06 ? "Non précisé" : pr.genreHint, age: pick(OPTIONS.age), ancEnt: pick(OPTIONS.anciennete), ancPoste: pick(OPTIONS.anciennete),
          poids: poidsTaille.poids, taille: poidsTaille.taille, antecedents: ante,
          consentAt: completedAt - Math.round(between(6, 18) * 60000), consentVersion: T.consentement.version, consentAvis: client.type === "M" ? true : null,
          completedAt, answers, result: scoreBspa(answers),
          delayDays: client.type === "M" ? unitOf(db, client.id, unitId).delayDays : null,
          decisions: [], interview: { avis: null, shares: [] }, care: { closedAt: null, closedBy: null }, resultSentAt: null,
        };
        db.responses.push(r);
      });
    });

    /* Entretiens : simulés à partir de la fin du test ; l'avis dépend du profil (dérivé des faits, jamais tiré seul). */
    const wch = (pairs) => { let x = rnd(); for (const [v, p] of pairs) { if ((x -= p) < 0) { return v; } } return pairs[pairs.length - 1][0]; };
    db.responses.forEach((r) => {
      const k = campaignOf(db, r);
      if (!k.psychologueIds.length) { return; }
      const age = now - r.completedAt;
      const psy = byId(db.accounts, k.psychologueIds[Math.floor(rnd() * k.psychologueIds.length)]);
      const z = r.result.profil;
      const doneProb = age > 30 * D ? 1 : age > 10 * D ? 0.95 : age > 3 * D ? 0.75 : age > D ? 0.4 : age > 0.5 * D ? 0.08 : 0;
      const draftProb = age > 0.5 * D ? 0.5 : 0;
      const risque = z === "ROUGE" ? wch([["CONFIRME", 0.75], ["NUANCE", 0.25]]) : z === "ORANGE" ? wch([["CONFIRME", 0.45], ["NUANCE", 0.4], ["INFIRME", 0.15]]) : wch([["CONFIRME", 0.8], ["NUANCE", 0.15], ["INFIRME", 0.05]]);
      const reco = z === "ROUGE" ? rnd() < 0.95 : z === "ORANGE" ? rnd() < { CONFIRME: 0.8, NUANCE: 0.5, INFIRME: 0.1 }[risque] : rnd() < 0.05;
      const type = reco ? pick(["SOUTIEN_COURT", "ORIENTATION", "SUIVI"]) : "";
      const urgence = reco ? (rnd() < (z === "ROUGE" ? 0.6 : 0.15) ? "PRIORITAIRE" : "STANDARD") : "";
      /* Avis du psychologue DÉRIVÉ de l'avis orienté décision (jamais tiré seul) : concordance ↔ risque, orientation ↔ recommandation. */
      const concordance = { CONFIRME: "GLOBALE", NUANCE: "PARTIELLE", INFIRME: "ECART" }[risque];
      const orientation = !reco ? (z === "VERT" ? "AUCUN_SUIVI" : "PREVENTION") : urgence === "PRIORITAIRE" ? "SUIVI_PRIORITAIRE" : type === "ORIENTATION" ? "ORIENTATION_SPECIALISEE" : "SUIVI_CONSEILLE";
      const synthese = SYNTHESES[!reco ? (z === "VERT" ? 1 : 0) : urgence === "PRIORITAIRE" ? 3 : 2];
      const avisOf = (at) => ({ date: isoDate(at), concordance, synthese, orientation, risque, reco, type, urgence,
        commentaire: reco ? pick(COMMENTAIRES.slice(0, 3).concat([""])) : pick(COMMENTAIRES.slice(3)), by: psy.id, savedAt: null, validatedAt: null });
      if (rnd() < doneProb) {
        const itw = Math.round(r.completedAt + between(0.3 * D, Math.max(0.35 * D, Math.min(age * 0.8, 5 * D))));
        const va = Math.round(Math.min(itw + between(H, 20 * H), now - 0.1 * H));
        r.interview.avis = { ...avisOf(itw), savedAt: Math.min(itw + H / 2, va), validatedAt: va, validatedBy: psy.id };
        addLog(db, { at: va, actorId: psy.id, clientId: r.clientId, action: "Avis du psychologue validé (rapport d'entretien généré)", target: r.pseudo });
        /* Extraction PDF pour un dossier sur quatre (déterministe : ne consomme pas le tirage, le jeu de données reste identique). */
        if (Number(r.id.slice(1)) % 4 === 0 && va + H / 4 <= now) { addLog(db, { at: va + H / 4, actorId: psy.id, clientId: r.clientId, action: "Export PDF du rapport d'entretien (version complète)", target: r.pseudo }); }
        /* Envoi au salarié pour une partie des rapports : lien 24 h, ouvert ou non. */
        if (rnd() < 0.35 && now - va > 2 * H) {
          db.seq.share += 1;
          const at = Math.round(between(va + 0.5 * H, Math.min(now - H, va + 3 * D)));
          const sh = { id: "S" + db.seq.share, by: psy.id, at, expiresAt: at + SHARE_HOURS * H, revokedAt: null, to: r.email, opens: [] };
          r.interview.shares.push(sh);
          addLog(db, { at, actorId: psy.id, clientId: r.clientId, action: "Rapport d'entretien envoyé au salarié (lien sécurisé 24 h)", target: r.pseudo });
          const op = at + between(0.2 * H, 30 * H);
          if (rnd() < 0.7 && op < sh.expiresAt && op <= now) { sh.opens.push(Math.round(op)); addLog(db, { at: Math.round(op), actorId: null, clientId: r.clientId, action: "Rapport d'entretien consulté par le salarié (lien sécurisé)", target: r.pseudo }); }
        }
      } else if (rnd() < draftProb) {
        const itw = Math.round(between(r.completedAt + 0.2 * D, now - H));
        /* Brouillon : avis du psychologue commencé, avis orienté décision pas encore rempli. */
        r.interview.avis = { ...avisOf(itw), orientation: rnd() < 0.5 ? orientation : "", reco: null, type: "", urgence: "", commentaire: "", savedAt: itw, validatedAt: null };
        addLog(db, { at: itw, actorId: psy.id, clientId: r.clientId, action: "Avis d'entretien enregistré (brouillon)", target: r.pseudo });
      }
    });

    /* Décisions et clôtures : toujours après la validation de l'avis, et ≤ maintenant. */
    const dec = (r, by, value, at) => { db.seq.dec += 1; const d = { id: "DEC" + db.seq.dec, by: by.id, role: by.role, value, at: Math.round(at), revokedAt: null, revokedBy: null }; r.decisions.push(d); addLog(db, { at: d.at, actorId: by.id, clientId: r.clientId, onBehalf: by.role === "ADMIN_YODAN" && clientOf(db, r).type === "M", action: "Décision de prise en charge enregistrée", target: r.pseudo }); return d; };
    db.responses.forEach((r) => {
      const client = clientOf(db, r);
      const va = avisValidatedAt(r, now);
      if (r.result.profil === "ORANGE" && client.active && va != null) {
        const ageV = now - va;
        const recoBias = r.interview.avis.reco ? 0.8 : 0.25; /* la décision suit souvent la recommandation, sans y être liée */
        if (client.type === "E") {
          if (ageV > 2 * D && (ageV > 30 * D || rnd() < 0.85)) { dec(r, admin, rnd() < recoBias, va + between(0.2 * D, Math.min(ageV, 6 * D))); }
        } else {
          const val = db.accounts.find((a) => a.role === "VALIDATEUR" && a.units.includes(r.unitId));
          const sec = db.accounts.find((a) => a.role === "SUP_SECONDAIRE" && a.units.includes(r.unitId));
          const dl = va + r.delayDays * D;
          const x = ageV > 30 * D ? rnd() * 0.74 : rnd();
          if (x < 0.55 && ageV > 0.5 * D) {
            const d = dec(r, val, rnd() < recoBias, va + between(0.2 * D, Math.min(ageV, r.delayDays * D) * 0.7));
            const lim = Math.min(dl, now);
            if (rnd() < 0.2 && lim - d.at > 2 * H) {
              d.revokedAt = Math.round(between(d.at + H, lim - H)); d.revokedBy = sec.id;
              addLog(db, { at: d.revokedAt, actorId: sec.id, clientId: r.clientId, action: "Décision annulée (révocation)", target: r.pseudo });
              if (rnd() < 0.6 && lim - d.revokedAt > 2 * H) { dec(r, sec, !d.value, between(d.revokedAt + H, lim - H)); }
            }
          } else if (x < 0.66 && ageV > D) {
            dec(r, sec, rnd() < recoBias, va + between(0.3 * D, Math.min(ageV, r.delayDays * D) * 0.8));
          } else if (x < 0.74 && ageV > 0.5 * D) {
            dec(r, admin, rnd() < recoBias, va + between(0.2 * D, Math.min(ageV, r.delayDays * D) * 0.6)); /* décision prise par Yodan */
          } else if (x < 0.84 && now > dl + D) {
            dec(r, val, rnd() < recoBias, between(dl + 0.5 * D, now - 0.2 * D));
          }
        }
      }
      const s = careState(db, r, now);
      if (s.state === "ACTIVE" && now - s.since > 10 * D && rnd() < 0.45) {
        r.care.closedAt = Math.round(between(s.since + 5 * D, now - D)); r.care.closedBy = admin.id;
        addLog(db, { at: r.care.closedAt, actorId: admin.id, clientId: r.clientId, action: "Prise en charge passée à clos", target: r.pseudo });
      }
    });
    db.invitees.forEach((i) => i.reminders.forEach((t) => addLog(db, { at: t, actorId: admin.id, clientId: campaignOf(db, i).clientId, action: "Relance par e-mail", target: i.pseudo })));
    db.accounts.filter((a) => a.lastLogin).forEach((a) => addLog(db, { at: a.lastLogin, actorId: a.id, clientId: a.clientId, action: "Connexion", target: "" }));
    addLog(db, { at: now - 3 * D, actorId: admin.id, clientId: "C2", onBehalf: true, action: "Renvoi du mot de passe temporaire", target: "medecin.ouest-est@beta.exemple.test" });
    addLog(db, { at: day("2026-04-12"), actorId: admin.id, clientId: null, action: "Désactivation de compte", target: psy3.email });
    addLog(db, { at: now - 2 * D, actorId: admin.id, clientId: null, action: "Création de compte (Psychologue) et invitation", target: "psy.yao@yodan.exemple.test" });
    addLog(db, { at: now - 11 * D, actorId: admin.id, clientId: "C3", action: "Création de client", target: "Gamma Services (fictif)" });
    addLog(db, { at: now - 11 * D, actorId: admin.id, clientId: "C3", onBehalf: true, action: "Création de compte (Superviseur principal)", target: "ruth.gnaore@gamma.exemple.test" });
    return db;
  }

  window.EM = {
    D, H, SECTEURS, ROLES, ROLES_BY_TYPE, UNIT_WORD, ZONES, ZONE, SCALES, SECTIONS, N_ITEMS, DIMS, OPTIONS, GROUPS, SEUIL_ANONYMAT, CAMPAIGN_STATUS, INTERVIEW, SCREENS,
    RISQUES, TYPES, URGENCES, CONCORDANCES, ORIENTATIONS, REPORT_VERSIONS, SHARE_HOURS, SHARE_STATE, QUESTIONS, ITEM_SENS, signalNiveaux,
    buildReport, exportReport, batchPlan, batchReport, batchEstimate, batchRemaining, fmtDuration, BATCH_SECONDS_PER_REPORT, BATCH_MAX, batchParts, interviewHistory, reportFileName, zipFiles, shareReport, shareState, openShare, decisionAvis,
    latestAt, unitEffectifAt, sumUnitsAt, effectifGap, campaignUnitIds, supCreatesCampaigns,
    scoreBspa, imc, imcCategorie, imcMessage, imcGroupe, theme, contrast,
    day, days, fmtDate, fmtDateTime, isoDate, domainOf, isEmail, isPhone, ASSURE_MAX, isNumeroAssure, normAssure, matchAssure, byId, clientOf, campaignOf, unitOf,
    campaignStatus, effectifAt, deadlineOf, effectiveDecision, yodanDecision, careState, careLabel, waitLabel, avisValidatedAt, interviewState,
    canAccess, canSeeResponse, isAssignedPsy, canWriteInterview, interviewCampaigns, interviewView,
    canChangeCampaignEnd, campaignEndAction, minCampaignEnd, changeCampaignEnd, validationQueue, addLog, historyFor,
    decide, revoke, closeCare, remind, coverage, accountErrors, saveAccount, setAccountActive, resendPassword, setDelay,
    saveAvis, validateAvis, avisErrors, psyRows, psychologueErrors, createPsychologue, psychologueStats, setCampaignPsychologues,
    unitDomain, campaignDomains, unitsForEmail, holderOf, inviteesWithHolder, createYodanAdmin, setYodanAdminActive, yodanAdminErrors,
    clientErrors, checkUnitRows, unitRowsFromText, parseUnitList, listTemplate, checkInviteeRows, inviteeRowsFromText, DIM_SEUILS, DIM_ECHELLE, DIM_ZONE_LIB, DIM_LECTURE, dimZone, dimBands, checkParticipantAccess, profileErrors, submitResponse, parseInviteeList, createCampaign, campaignLink, newPseudo,
    allowedUnits, dashboard, dashboardCsv, toCsv, participantRows, careRows, generate,
    NOW0: Date.UTC(2026, 10, 24, 9, 0),
  };
})();
