/* Maquette Lonaci — tableau de bord Jeu responsable (v2, retours du 17/11/2026 ; v3 du circuit : plan d'action du 07/12/2026 ; v3 bis du 12/12/2026).
   Données 100 % FICTIVES, générées dans le navigateur (aucun appel réseau, aucune vraie donnée).
   Un seul tableau de bord ; le profil « LONACI » masque ce qui est individuel ou trop petit (n < 5, zéros compris).
   12/12/2026 : plus d'appel par l'Admin YODAN. Test → Entretien (psychologue) → rapport validé + décision → « À prendre en charge ». */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
   * 1. Générateur de données fictives (déterministe)
   * ------------------------------------------------------------------ */
  function prng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const R = prng(20261117);
  /** Second générateur (heures ouvrées des actions) : n'altère pas les autres données fictives. */
  const R2 = prng(4242);
  /** Ramène un instant en heures ouvrées (9 h – 16 h 59) le même jour. */
  const workTime = (ms) => { const d = new Date(ms); return d.getHours() >= 9 && d.getHours() < 17 ? d : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9 + Math.floor(R2() * 8), Math.floor(R2() * 60)); };
  const pick = (list) => {
    const tot = list.reduce((s, x) => s + x[1], 0);
    let r = R() * tot;
    for (const x of list) { r -= x[1]; if (r <= 0) return x[0]; }
    return list[list.length - 1][0];
  };

  const DAY = 864e5, MIN = 6e4;
  /** « Maintenant » de la maquette (heure figée). */
  const TODAY = new Date(2026, 11, 12, 10, 0);
  const HISTORY_DAYS = 150;
  const M = 5; // seuil de masquage côté LONACI : 0 à 4 masqués

  const CATS = [
    { k: 'no_risk', l: 'Sans risque', c: 'var(--r0)' },
    { k: 'low', l: 'À faible risque', c: 'var(--r1)' },
    { k: 'mid', l: 'À risque modéré', c: 'var(--r2)' },
    { k: 'high', l: 'Jeu excessif', c: 'var(--r3)' },
  ];
  const catOf = (s) => (s === 0 ? 0 : s <= 2 ? 1 : s <= 7 ? 2 : 3);

  // Ville saisie ; à Abidjan, la commune (district autonome d'Abidjan)
  const COMMUNES = [['Yopougon', 14], ['Abobo', 12], ['Cocody', 9], ['Adjamé', 6], ['Koumassi', 6], ['Port-Bouët', 5], ['Marcory', 5],
    ['Treichville', 4], ['Attécoubé', 4], ['Anyama', 3], ['Bingerville', 3], ['Plateau', 1.5], ['Songon', 1.2]];
  const VILLES = [['Bouaké', 9], ['Yamoussoukro', 6], ['San-Pédro', 5], ['Daloa', 5], ['Korhogo', 4], ['Man', 3], ['Gagnoa', 2.2],
    ['Abengourou', 2], ['Divo', 1.6], ['Soubré', 1.4], ['Bondoukou', .8], ['Odienné', .6], ['Séguéla', .5]];
  const COMMUNE_NAMES = COMMUNES.map((c) => c[0]);

  const CANAUX = [['Au point de vente', 45], ['Campagne nationale 2026', 40], ['Autres', 15]];
  const SEXES = [['H', 'Hommes'], ['F', 'Femmes']];
  const PLATS = [['1XBET', 22, .5], ['PREMIER BET', 14, .2], ['SportCash', 10, 0], ['Loto Bonheur', 9, -.6], ['PMU', 8, -.2],
    ['BETCLIC.COM', 5, .1], ['MELBET', 5, .5], ['JEUX VIRTUELS', 4, .8], ['BETWINNER', 3, .3], ['AKWABET', 3, .1],
    ['PARIPESA', 2, .3], ['SCRATCH', 2, -.3], ['BETPAWA', 1.5, .2], ['CHOPLIFE', 1, .2], ['BETMOMO', 1, .2],
    ['CASINOCASH', .5, .7], ['AFRO PARI', .6, 0], ['BETCHOC', .5, 0], ['VIP SLOT', .4, .7], ['WINNABET', .4, 0], ['YBET', .3, 0]];
  const ITEMS = [
    ['Misé plus que ce qu\'on peut perdre', 1.3], ['Miser plus pour la même excitation', .9],
    ['Rejouer pour récupérer ses pertes', 1.4], ['Vendre ou emprunter pour jouer', .6],
    ['Sentir avoir un problème avec le jeu', 1.1], ['Stress, angoisse, santé', .9],
    ['Être critiqué pour ses habitudes de jeu', .8], ['Difficultés financières (soi, foyer)', .9],
    ['Se sentir coupable de sa façon de jouer', 1.2],
  ];
  const AGE_GROUPS = [['12–17', 12, 17], ['18–24', 18, 24], ['25–34', 25, 34], ['35–44', 35, 44], ['45–54', 45, 54], ['55 +', 55, 99]];
  const ageGroup = (a) => (AGE_GROUPS.find((g) => a >= g[1] && a <= g[2]) || AGE_GROUPS[AGE_GROUPS.length - 1])[0];
  // Tranches affichées : seulement celles qui contiennent au moins un test (12–17 n'apparaît que si un mineur a commencé un test)
  const ageGroups = () => AGE_GROUPS.filter((g) => records.some((r) => ageGroup(r.age) === g[0]));
  const expo = (mean) => -Math.log(1 - R()) * mean;
  const d2 = () => String(Math.floor(R() * 100)).padStart(2, '0');

  /* Un enregistrement = un test commencé (étape « Informations » validée).
     completed = false : questions jamais envoyées (abandon) → pas de score, pas de suivi. */
  const records = [];
  for (let i = 0; i < 2000; i++) {
    const daysAgo = HISTORY_DAYS * Math.pow(R(), 0.75);
    const date = new Date(TODAY - daysAgo * DAY - R() * 6 * 36e5);
    const zone = R() < .55 ? 'Abidjan' : 'Intérieur';
    const city = zone === 'Abidjan' ? pick(COMMUNES) : pick(VILLES);
    const age = 18 + Math.floor(Math.pow(R(), 1.5) * 50);
    const sexe = R() < .74 ? 'H' : 'F';
    const platName = pick(PLATS.map((p) => [p[0], p[1]]));
    const platRow = PLATS.find((p) => p[0] === platName);
    const canal = daysAgo > 75 ? pick([['Au point de vente', 70], ['Autres', 30]]) : pick(CANAUX);
    const base = { id: 'D-' + (10241 + i), date, ageDays: Math.floor((TODAY - date) / DAY), city, zone, age, sexe, plat: platName, canal };

    let pDone = .85;
    if (canal === 'Campagne nationale 2026') pDone -= .09;
    if (age > 54) pDone -= .07;
    if (R() > pDone) { records.push(Object.assign(base, { completed: false })); continue; }

    const bias = platRow[2] + (age < 25 ? .5 : age < 35 ? .2 : age > 54 ? -.4 : 0) + (sexe === 'H' ? .1 : -.15);
    const w = [.30, .22, .28, .20].map((b, j) => b * Math.exp(bias * [-.6, -.2, .2, .6][j]));
    const cat = pick(w.map((x, j) => [j, x]));
    const score = cat === 0 ? 0 : cat === 1 ? 1 + Math.floor(R() * 2) : cat === 2 ? 3 + Math.floor(R() * 5) : 8 + Math.floor(Math.pow(R(), 1.8) * 20);
    const answers = ITEMS.map(() => 0);
    for (let s = score; s > 0; s--) {
      const open = ITEMS.map((it, j) => [j, answers[j] < 3 ? it[1] : 0]).filter((x) => x[1] > 0);
      answers[pick(open)]++;
    }

    /* Comme dans l'application (AdminTestController::followupLabel) :
       - demande d'appel proposée aux zones orange et rouge, accompagnement à la zone rouge seulement ;
       - si proposé : Oui (case cochée), Non (formulaire envoyé sans cocher), Sans réponse (page quittée sans envoyer) ;
       - '-' = non proposé pour la zone du test. */
    /* Les deux cases sont dans le MÊME formulaire : s'il n'est pas envoyé, les deux valent « Sans réponse » ;
       s'il est envoyé, chaque case vaut Oui ou Non (jamais « Sans réponse »). */
    let callback = '-', support = '-';
    if (cat >= 2) {
      const sent = R() < (cat === 3 ? .6 : .65);
      callback = !sent ? 'Sans réponse' : R() < .7 ? 'Oui' : 'Non';
      if (cat === 3) support = !sent ? 'Sans réponse' : R() < (callback === 'Oui' ? .55 : .2) ? 'Oui' : 'Non';
    }

    records.push(Object.assign(base, {
      completed: true, score, cat, answers, callback, support,
      phone: '00 00 ' + d2() + ' ' + d2() + ' ' + d2(), // numéro volontairement invalide (fictif)
      email: R() < .35 ? 'joueur' + (10241 + i) + '@exemple.test' : null, // e-mail facultatif, domaine fictif
    }));
  }

  /* ------------------------------------------------------------------
   * 1 bis. Circuit v3 : Test → Entretien → rapport validé et décision → À prendre en charge
   * Plus de phase d'appel par l'Admin YODAN : une demande de contact (case cochée sur la page résultat) met le dossier
   * DIRECTEMENT dans la file des Entretiens ; c'est le psychologue qui appelle la personne pour l'entretien.
   * Un 3e générateur (R3) tire les faits du circuit ; les statuts sont ensuite CALCULÉS par statusOf / interviewState.
   * ------------------------------------------------------------------ */
  const R3 = prng(121226);
  /** Comptes nominatifs (fictifs). Un compte n'est jamais supprimé : il est désactivé. */
  const USERS = [
    { id: 1, name: 'Awa K.', role: 'admin', email: 'awa.k@exemple.test', active: true, createdAt: new Date(2026, 5, 1) },
    { id: 2, name: 'Yao N.', role: 'admin', email: 'yao.n@exemple.test', active: true, createdAt: new Date(2026, 5, 1) },
    { id: 3, name: 'Mariam T.', role: 'psy', email: 'mariam.t@exemple.test', active: true, createdAt: new Date(2026, 5, 15) },
    { id: 4, name: 'Serge B.', role: 'psy', email: 'serge.b@exemple.test', active: true, createdAt: new Date(2026, 5, 15) },
    { id: 5, name: 'Fanta D.', role: 'psy', email: 'fanta.d@exemple.test', active: false, createdAt: new Date(2026, 5, 15), deactivatedAt: new Date(2026, 11, 3, 17, 0) },
    { id: 6, name: 'Inès A.', role: 'psy', email: 'ines.a@exemple.test', active: true, createdAt: new Date(2026, 11, 11, 15, 10), mustChangePassword: true, tempExpiresAt: new Date(2026, 11, 14, 15, 10) },
    { id: 7, name: 'Compte LONACI', role: 'lonaci', email: 'pilotage@lonaci.exemple.test', active: true, createdAt: new Date(2026, 5, 1) },
  ];
  /** Listes fermées (pas de texte libre : on n'écrit pas d'information médicale inutile). */
  const CANCEL_REASONS = ['Ne souhaite plus être accompagné·e', 'Accompagnement non indiqué à ce stade', 'Orienté·e vers une autre structure', 'Déjà suivi·e ailleurs', 'Autre motif'];
  const CLOSE_REASONS = ['Injoignable pour fixer l\'entretien', 'Ne souhaite pas d\'entretien', 'Ne s\'est pas présenté·e', 'Autre motif'];
  const SYNTH_MAX = 2000;
  /** Avis du psychologue (III), comme la fiche psychologue d'Entreprise & Mutuelle, sans « avis orienté décision ». */
  const CONCORDANCE = ['Concordant avec le résultat du test', 'Partiellement concordant', 'Non concordant'];
  const ORIENTATIONS = ['Accompagnement psychologique par YODAN', 'Suivi avec l\'application Lamifi et rappel', 'Orientation vers une structure spécialisée (addictologie)', 'Pas d\'accompagnement nécessaire à ce stade'];
  /** Nouveaux champs de la fiche (v3) : listes fermées, avec « Ne souhaite pas répondre ». */
  const MATRIMONIAL = ['Célibataire', 'En concubinage', 'Marié·e', 'Divorcé·e ou séparé·e', 'Veuf·ve', 'Ne souhaite pas répondre'];
  const ENFANTS = ['0', '1', '2', '3', '4', '5', '6 ou plus', 'Ne souhaite pas répondre'];
  const ANTECEDENTS = ['Alcool', 'Tabac', 'Cannabis', 'Autre drogue', 'Aucun', 'Ne souhaite pas répondre'];
  const NAME_MAX = 60;
  const SYNTHS = ['Synthèse fictive de maquette : entretien de 45 min, attentes de la personne et prochaines étapes discutées.',
    'Synthèse fictive de maquette : premier échange, cadre de l\'accompagnement présenté, la personne souhaite réfléchir.',
    'Synthèse fictive de maquette : échange par téléphone, rendez-vous de suivi proposé.'];
  /** Noms volontairement fictifs (nom de famille « DÉMO », « EXEMPLE »…) : aucune ressemblance avec une vraie personne. */
  const FAKE_FIRST = ['Koffi', 'Awa', 'Yao', 'Adjoua', 'Moussa', 'Fatou', 'Ibrahim', 'Aya'];
  const FAKE_LAST = ['DÉMO', 'EXEMPLE', 'FICTIF', 'MAQUETTE', 'TEST'];
  /** Comment le dossier est arrivé dans la file des Entretiens. */
  const ORIGIN = { test: 'Demande sur la page résultat', phone_9999: 'Appel reçu au 9999', psy_eval: 'Évaluation avec un psychologue' };
  const LINK_HOURS = 24;   // validité d'un lien unique d'évaluation (hypothèse à valider)
  const SHARE_HOURS = 24;  // validité du lien du rapport envoyé au participant
  const pad2 = (n) => String(n).padStart(2, '0');
  const isoDay = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  /** Étape suivante d'un dossier : un peu plus tard, en heures ouvrées ; null si elle tomberait après « maintenant ». */
  function after(from, meanDays) {
    let t = new Date(+from + (-Math.log(1 - R3()) * meanDays + .02) * DAY);
    if (t.getHours() < 9 || t.getHours() >= 17) t = new Date(t.getFullYear(), t.getMonth(), t.getDate(), 9 + Math.floor(R3() * 8), Math.floor(R3() * 60));
    if (+t <= +from) t = new Date(+from + 20 * MIN);
    return +t < +TODAY - 5 * MIN ? t : null;
  }
  const activePsyAt = (at) => USERS.filter((u) => u.role === 'psy' && !u.mustChangePassword && +u.createdAt <= +at && (!u.deactivatedAt || +u.deactivatedAt > +at));
  /** Psychologue qui agit à la date « at » : le préféré (auteur de l'évaluation) s'il est actif, sinon un autre. */
  const psyAt = (at, pref) => { const ok = activePsyAt(at); return pref && ok.some((u) => u.id === pref) ? pref : ok[Math.floor(R3() * ok.length)].id; };
  const adminPick = () => (R3() < .6 ? 1 : 2);
  const emptyPerson = () => ({ nom: '', prenom: '', matrimonial: '', enfants: '', antecedents: [] });
  /** Informations sur la personne, remplies au fil de l'entretien (brouillon : en partie seulement). */
  function fakePerson(k, full) {
    const u = R3();
    const p = { nom: FAKE_LAST[k % FAKE_LAST.length], prenom: FAKE_FIRST[(k * 7) % FAKE_FIRST.length], matrimonial: MATRIMONIAL[Math.floor(R3() * 5)], enfants: ENFANTS[Math.floor(R3() * 5)],
      antecedents: u < .4 ? ['Aucun'] : u < .6 ? ['Alcool'] : u < .75 ? ['Tabac'] : u < .85 ? ['Alcool', 'Tabac'] : u < .93 ? ['Cannabis'] : ['Ne souhaite pas répondre'] };
    if (!full) { p.enfants = ''; p.antecedents = []; if (R3() < .5) p.matrimonial = ''; }
    return p;
  }
  /** Appels sans réponse du psychologue (pour fixer l'entretien), entre « from » et « to », en heures ouvrées. */
  function addAttempts(r, from, to, n) {
    for (let t = 1; t <= n; t++) {
      const at = workTime(+from + (to - from) * t / (n + 1));
      const last = r.attempts[r.attempts.length - 1];
      if (+at > +from && +at < +to && (!last || +at > +last.at)) r.attempts.push({ at, by: psyAt(at) });
    }
  }
  /** Déroulé de l'entretien d'un dossier entré dans la file à « at0 », jusqu'à l'étape « target » (si le temps l'a permis). */
  function runInterview(r, k, at0, target, pref) {
    if (target === 'a_faire') { const age = (TODAY - at0) / DAY; if (age >= 1 && R3() < .45) addAttempts(r, at0, TODAY - 30 * MIN, 1 + Math.floor(R3() * 2)); return; }
    if (target === 'clos') {
      const at = after(at0, 6);
      if (!at) return;
      const reason = CLOSE_REASONS[Math.floor(R3() * 3)];
      if (reason === CLOSE_REASONS[0]) addAttempts(r, at0, at, 2 + Math.floor(R3() * 2));
      r.closed = { at, by: psyAt(at, pref), reason };
      return;
    }
    const t1 = after(at0, 1.2);
    if (!t1) return;
    if (R3() < .2) addAttempts(r, at0, t1, 1);
    const psy = psyAt(t1, pref);
    const full = target !== 'brouillon';
    r.interview = { status: 'brouillon', date: isoDay(t1), concordance: full || R3() < .5 ? CONCORDANCE[R3() < .75 ? 0 : 1] : '', synthesis: SYNTHS[k % SYNTHS.length],
      orientation: full ? ORIENTATIONS[r.cat === 3 ? 0 : Math.floor(R3() * 3)] : '', person: fakePerson(k, full),
      createdBy: psy, createdAt: t1, updatedAt: t1, updatedBy: psy, validatedAt: null, validatedBy: null };
    if (target === 'brouillon') return;
    const t2 = after(t1, .4);
    if (!t2) return;
    const psy2 = psyAt(t2, pref);
    Object.assign(r.interview, { status: 'valide', validatedAt: t2, validatedBy: psy2, updatedAt: t2, updatedBy: psy2 });
    if (R3() < .55) { const t4 = after(t2, .3); if (t4) r.shares.push({ at: t4, by: psyAt(t4, pref), channel: r.email ? 'email' : 'sms', expiresAt: new Date(+t4 + SHARE_HOURS * 36e5), revokedAt: null }); }
    if (target === 'valide') return;
    const t3 = after(t2, .6);
    if (!t3) return;
    const psy3 = psyAt(t3, pref);
    if (target === 'confirme') {
      r.taken = { at: t3, by: psy3 };
      if ((TODAY - t3) / DAY > 30 && R3() < .5) { const t5 = after(t3, 25); if (t5) r.careClosed = { at: t5, by: adminPick() }; }
    } else r.cancelled = { at: t3, by: psy3, reason: CANCEL_REASONS[Math.floor(R3() * CANCEL_REASONS.length)] };
  }
  const circuitTarget = (age) => { const u = R3();
    const t = age < 1 ? (u < .8 ? 'a_faire' : 'brouillon')
      : age < 4 ? (u < .3 ? 'a_faire' : u < .5 ? 'brouillon' : u < .6 ? 'valide' : u < .88 ? 'confirme' : 'annule')
        : (u < .04 ? 'a_faire' : u < .09 ? 'brouillon' : u < .13 ? 'valide' : u < .78 ? 'confirme' : 'annule');
    // Au-delà de 30 jours, plus rien n'est en suspens : la fiche a abouti (confirmée, ou annulée si l'entretien n'avait pas commencé).
    // « Clore sans entretien » est retiré pour l'instant : aucun dossier fictif n'est donc clos sans entretien.
    return age > 30 && t === 'a_faire' ? 'annule' : age > 30 && (t === 'brouillon' || t === 'valide') ? 'confirme' : t; };
  const blank = () => ({ origin: null, itwDue: false, itwAt: null, addedBy: null, evalId: null, attempts: [], interview: null, taken: null, cancelled: null, closed: null, careClosed: null, shares: [] });
  records.forEach((r, k) => {
    Object.assign(r, blank());
    if (!r.completed || r.cat < 2) return;
    let at0;
    if (r.callback === 'Oui' || r.support === 'Oui') { at0 = new Date(+r.date + (3 + Math.floor(R3() * 10)) * MIN); r.origin = 'test'; }
    else if (R3() < .08) { at0 = after(r.date, 4); if (!at0) return; r.origin = 'phone_9999'; r.addedBy = R3() < .5 ? adminPick() : psyAt(at0); }
    else return;
    if (+at0 > +TODAY - 5 * MIN) at0 = new Date(Math.max(+r.date + MIN, +TODAY - 5 * MIN));
    r.itwDue = true; r.itwAt = at0;
    runInterview(r, k, at0, circuitTarget((TODAY - at0) / DAY));
  });

  /* Évaluations faites par un psychologue (lien unique ou test rempli avec la personne), comme pour la CNPS.
     Chaque évaluation terminée crée un dossier (origine « Évaluation avec un psychologue ») qui va directement dans les Entretiens. */
  const R4 = prng(7311);
  const pick4 = (list) => { const tot = list.reduce((s, x) => s + x[1], 0); let v = R4() * tot; for (const x of list) { v -= x[1]; if (v <= 0) return x[0]; } return list[list.length - 1][0]; };
  const EVALS = [];
  /** [psychologue, mode, il y a (heures), issue] ; heures ouvrées. */
  const EVAL_SPECS = [[3, 'assist', 18 * 24 + 1, 'done'], [3, 'link', 15 * 24 + 2, 'done'], [3, 'link', 12 * 24 + 3, 'expired'], [5, 'assist', 11 * 24, 'done'],
    [4, 'link', 9 * 24 + 1, 'done'], [4, 'assist', 7 * 24 - 2, 'done'], [3, 'link', 5 * 24 + 1, 'cancelled'], [3, 'assist', 3 * 24, 'done'],
    [4, 'link', 2 * 24 - 1, 'done'], [3, 'link', 24.5, 'expired'], [3, 'link', 18.5, 'active'], [4, 'link', .7, 'active']];
  function evalRecord(ev, k) {
    const zone = R4() < .55 ? 'Abidjan' : 'Intérieur';
    const cat = pick4([[0, .08], [1, .12], [2, .38], [3, .42]]);
    const score = cat === 0 ? 0 : cat === 1 ? 1 + Math.floor(R4() * 2) : cat === 2 ? 3 + Math.floor(R4() * 5) : 8 + Math.floor(R4() * 12);
    const answers = ITEMS.map(() => 0);
    for (let s = score; s > 0; s--) { const open = ITEMS.map((it, j) => [j, answers[j] < 3 ? it[1] : 0]).filter((x) => x[1] > 0); answers[pick4(open)]++; }
    const r = Object.assign({ id: 'D-' + (10241 + records.length), date: ev.doneAt, ageDays: Math.floor((TODAY - ev.doneAt) / DAY),
      city: zone === 'Abidjan' ? pick4(COMMUNES) : pick4(VILLES), zone, age: 18 + Math.floor(R4() * 45), sexe: R4() < .7 ? 'H' : 'F',
      plat: pick4(PLATS.map((p) => [p[0], p[1]])), canal: pick4(CANAUX), completed: true, score, cat, answers, callback: '-', support: '-',
      phone: '00 00 ' + d2() + ' ' + d2() + ' ' + d2(), email: R4() < .4 ? 'joueur' + (10241 + records.length) + '@exemple.test' : null }, blank(),
      { origin: 'psy_eval', itwDue: true, itwAt: ev.doneAt, evalId: ev.id });
    records.push(r);
    runInterview(r, 3000 + k, ev.doneAt, circuitTarget((TODAY - ev.doneAt) / DAY), ev.by);
    return r;
  }
  EVAL_SPECS.forEach(([by, mode, hoursAgo, issue], k) => {
    let createdAt = new Date(+TODAY - hoursAgo * 36e5);
    if (createdAt.getHours() < 9 || createdAt.getHours() >= 17) createdAt = new Date(createdAt.getFullYear(), createdAt.getMonth(), createdAt.getDate(), 9 + Math.floor(R4() * 7), Math.floor(R4() * 60));
    if (+createdAt > +TODAY - 30 * MIN) createdAt = new Date(+TODAY - 40 * MIN);
    const ev = { id: 'EV-' + String(k + 1).padStart(3, '0'), by, mode, createdAt, expiresAt: mode === 'link' ? new Date(+createdAt + LINK_HOURS * 36e5) : null, doneAt: null, recordId: null, cancelledAt: null, cancelledBy: null };
    if (issue === 'done') { ev.doneAt = new Date(+createdAt + (mode === 'assist' ? 25 : 60 + Math.floor(R4() * 300)) * MIN); ev.recordId = evalRecord(ev, k).id; }
    if (issue === 'cancelled') { ev.cancelledAt = new Date(+createdAt + 3 * 36e5); ev.cancelledBy = by; }
    EVALS.push(ev);
  });

  /** LA règle de statut, utilisée par l'écran, les chiffres, l'export et les tests (une seule fonction).
   *  clos = zone verte sans entretien ; none = à risque sans demande ; itw = entretien en attente (à faire, en cours, décision) ;
   *  pec = prise en charge confirmée après l'entretien (onglet « À prendre en charge ») ; stop = annulée après l'entretien ou close sans entretien. */
  function statusOf(r) {
    if (!r.completed) return null;
    if (r.itwDue) return r.closed || r.cancelled ? 'stop' : r.taken ? 'pec' : 'itw';
    return r.cat < 2 ? 'clos' : 'none';
  }
  /** Étape d'entretien : à faire, en cours (brouillon), rapport validé · décision à prendre, puis confirmée, annulée ou close sans entretien. */
  function interviewState(r) {
    if (!r.completed || !r.itwDue) return null;
    if (r.closed) return 'clos';
    if (r.cancelled) return 'annule';
    if (r.taken) return 'confirme';
    return !r.interview ? 'a_faire' : r.interview.status === 'brouillon' ? 'en_cours' : 'decision';
  }
  /** Prise en charge (onglet « À prendre en charge ») : en cours, puis close (« Passer à clos »). */
  const careState = (r) => (r.taken ? (r.careClosed ? 'close' : 'en_cours') : null);
  const ITW_STEP = { a_faire: 'Entretien à faire', en_cours: 'Entretien en cours', decision: 'Rapport validé · décision à prendre', confirme: 'Prise en charge confirmée', annule: 'Prise en charge annulée', clos: 'Clos sans entretien' };
  const ITW_OPEN = ['a_faire', 'en_cours', 'decision'];
  records.forEach((r) => { if (r.completed) r.status = statusOf(r); });
  /** Horloge de la maquette : chaque action faite à l'écran est datée juste après « maintenant », dans l'ordre. */
  let tick = 0;
  const now = () => new Date(+TODAY + (++tick) * MIN);
  const clock = () => new Date(+TODAY + tick * MIN);
  /** État d'une évaluation : terminée, annulée, expirée (lien), lien actif, ou test assisté commencé. */
  function evalStatus(ev) {
    if (ev.recordId) return 'done';
    if (ev.cancelledAt) return 'cancelled';
    if (ev.mode === 'link') return +clock() >= +ev.expiresAt ? 'expired' : 'active';
    return 'started';
  }

  /* ------------------------------------------------------------------
   * 2. État, filtres, masquage
   * ------------------------------------------------------------------ */
  const state = { role: 'lonaci', period: '90', zone: '', sexe: '', canal: '', plat: '', page: 1, size: 10, search: null };
  const $ = (s) => document.querySelector(s);
  const fmt = (n) => n.toLocaleString('fr-FR');
  const isL = () => window.PJR.state.role === 'lonaci'; // profil choisi dans la barre de maquette
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sum = (a) => a.reduce((s, x) => s + x, 0);
  const shortDate = (d) => d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });

  function started() {
    return records.filter((r) =>
      (state.period === 'all' || r.ageDays < +state.period) &&
      (!state.zone || r.zone === state.zone) &&
      (!state.sexe || r.sexe === state.sexe) &&
      (!state.canal || r.canal === state.canal) &&
      (!state.plat || r.plat === state.plat));
  }

  /** Masquage LONACI : 1 = effectif de 0 à 4 (primaire) ; 2 = secondaire
   *  (si une seule case d'un groupe est masquée, la plus petite suivante l'est aussi,
   *  sinon on la retrouverait par soustraction avec le total). Côté YODAN : rien n'est masqué.
   *  published : cases déjà affichées ailleurs (chiffres clés) ; le masquage secondaire en choisit une autre (comme l'application). */
  function suppress(counts, published) {
    const pub = published || [];
    const mk = counts.map((c) => (isL() && c < M ? 1 : 0));
    if (isL() && mk.filter(Boolean).length === 1) {
      let idx = -1;
      counts.forEach((c, i) => { if (!mk[i] && !pub.includes(i) && (idx < 0 || c < counts[idx])) idx = i; });
      if (idx >= 0) mk[idx] = 2;
    }
    return mk;
  }
  const small = (n) => isL() && n < M;
  const MASK = '<span class="mask">&lt;5</span>';
  const nTxt = (n) => (small(n) ? MASK : fmt(n));
  /** Taux : masqué si le numérateur ou le dénominateur est sous le seuil. */
  const rate = (num, den) => (!den || (isL() && (den < M || num < M)) ? null : num / den);
  const pTxt = (r) => (r == null ? '<span class="mask">masqué</span>' : Math.round(r * 100) + ' %');
  const pPlain = (r) => (r == null ? 'masqué' : Math.round(r * 100) + ' %');
  const HATCH = 'repeating-linear-gradient(45deg,#d6d1cc 0 3px,#eeeae6 3px 6px)';

  /** Barre 100 % empilée. Les cases masquées sont fusionnées en un seul segment hachuré. */
  function stack(counts, colors, labels, lightIdx) {
    const total = sum(counts);
    if (!total && !isL()) return '<div class="stack"><div class="hatch light" style="flex:1;color:#57504c">Aucun test</div></div>';
    if (small(total)) return '<div class="stack"><div class="hatch light" style="flex:1;color:#57504c" data-tip="Moins de 5 tests : groupe masqué côté LONACI">Effectif &lt; 5 — masqué</div></div>';
    const mk = suppress(counts);
    let html = '';
    counts.forEach((c, i) => {
      if (!c || mk[i]) return;
      const w = (c / total) * 100;
      html += '<div class="' + ((lightIdx || []).includes(i) ? 'light' : '') + '" style="flex:0 0 ' + w + '%;background:' + colors[i] + '" data-tip="' + esc(labels[i] + ' : ' + fmt(c) + ' (' + Math.round(w) + ' %)') + '">' + (w >= 7 ? Math.round(w) + ' %' : '') + '</div>';
    });
    if (mk.some(Boolean)) {
      const masked = counts.reduce((s, c, i) => s + (mk[i] ? c : 0), 0);
      const names = labels.filter((_, i) => mk[i]).join(', ');
      html += '<div class="hatch light" style="flex:1 1 ' + Math.max(3, (masked / total) * 100) + '%;color:#57504c" data-tip="' + esc('Masqué (moins de 5) : ' + names) + '">' + (masked / total >= .07 ? 'masqué' : '') + '</div>';
    }
    return '<div class="stack">' + html + '</div>';
  }
  const legend = (labels, colors) => '<div class="legend">' + labels.map((l, i) => '<span><i style="background:' + colors[i] + '"></i>' + esc(l) + '</span>').join('') + '</div>';
  const hatchDefs = (id) => '<defs><pattern id="' + id + '" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#eeeae6"/><rect width="3" height="6" fill="#d6d1cc"/></pattern></defs>';

  /* ------------------------------------------------------------------
   * 3. Rendu des blocs
   * ------------------------------------------------------------------ */
  const CAT_COLORS = CATS.map((c) => c.c);
  const CAT_LABELS = CATS.map((c) => c.l);
  const atRisk = (r) => r.cat >= 2;
  /** Demande de contact = au moins une case cochée (appel ou accompagnement). Elle met le dossier directement dans les Entretiens. */
  const asked = (r) => r.callback === 'Oui' || r.support === 'Oui';

  function render() {
    const st = started();
    const rs = st.filter((r) => r.completed);
    const risk = rs.filter(atRisk);
    renderWho(); renderKpis(st, rs, risk); renderFunnel(st, rs, risk); renderConsent(risk); renderRisk(rs);
    renderPec(rs, risk); renderWeekly(rs); renderHeat(rs); renderProfile(rs); renderCities(rs); renderPlats(rs);
    renderItems(rs); renderCompletion(st); renderEquity(risk);
    $('#unit-note').innerHTML = isL() ? 'Agrégats anonymes · groupes de 0 à 4 tests masqués' : 'Vue clinique · effectifs non masqués';
    $('#exp-list').hidden = isL();
  }

  function renderWho() {
    const w = $('#who');
    const role = window.PJR.state.role;
    w.className = 'who' + (isL() ? '' : ' yodan');
    w.textContent = isL() ? 'LONACI · pilotage' : role === 'psy' ? 'YODAN · psychologue' : 'YODAN · administration';
  }

  function renderKpis(st, rs, risk) {
    const oui = risk.filter(asked);
    const sr = risk.filter((r) => r.callback === 'Sans réponse').length;
    const done = risk.filter((r) => r.status === 'pec').length;
    const ouiDone = oui.filter((r) => r.status === 'pec').length;
    const wait = risk.filter((r) => r.status === 'itw').length;
    const days = state.period === 'all' ? HISTORY_DAYS : +state.period;
    const k = (lbl, val, hint, cls) => '<div class="kpi ' + (cls || '') + '"><div class="lbl">' + lbl + '</div><div class="val">' + val + '</div><div class="hint">' + hint + '</div></div>';
    $('#kpis').innerHTML =
      k('Tests terminés', nTxt(rs.length), '≈ ' + (rs.length / days).toFixed(1).replace('.', ',') + ' par jour') +
      k('Taux de complétion', pTxt(rate(rs.length, st.length)), nTxt(st.length - rs.length) + ' tests commencés non terminés') +
      k('Joueurs à risque', nTxt(risk.length), pTxt(rate(risk.length, rs.length)) + ' des tests (modéré + excessif)') +
      k('Demandes de contact', nTxt(oui.length), pTxt(rate(oui.length, risk.length)) + ' des joueurs à risque · ' + nTxt(sr) + ' sans réponse') +
      k('Pris en charge', nTxt(done), pTxt(rate(ouiDone, oui.length)) + ' des demandes de contact, après entretien') +
      k('Entretiens en attente', nTxt(wait), 'à faire, en cours ou décision à prendre', wait ? 'alert' : '');
  }

  function renderFunnel(st, rs, risk) {
    const oui = risk.filter(asked);
    const steps = [
      ['Tests commencés', 'étape « Informations » validée', st.length],
      ['Tests terminés', 'questions envoyées', rs.length],
      ['Joueurs à risque', 'modéré + excessif', risk.length],
      ['Demandent un contact', 'appel ou accompagnement = Oui', oui.length],
      ['Pris en charge', 'après l\'entretien, parmi ceux qui ont demandé', oui.filter((r) => r.status === 'pec').length],
    ];
    const max = st.length || 1;
    let html = '';
    steps.forEach((s, i) => {
      const masked = small(s[2]);
      const w = masked ? 3 : (s[2] / max) * 100;
      html += '<div class="funnel-row"><div class="name">' + s[0] + '<small>' + s[1] + '</small></div>' +
        '<div class="funnel-track"><div class="funnel-bar' + (masked ? ' hatch' : '') + '" style="width:' + w + '%" data-tip="' + esc(s[0] + ' : ' + (masked ? 'moins de 5' : fmt(s[2]))) + '"></div></div>' +
        '<div class="num">' + nTxt(s[2]) + '</div></div>';
      if (i < steps.length - 1) html += '<div class="funnel-step">↓ ' + pTxt(rate(steps[i + 1][2], s[2])) + ' passent à l\'étape suivante</div>';
    });
    $('#funnel').innerHTML = html;
  }

  function renderConsent(risk) {
    const L3 = ['Oui', 'Non', 'Sans réponse'];
    const C3 = ['#2a78d6', '#8a837d', '#d6d1cc'];
    const block = (title, pop, field, popLabel) => {
      const counts = L3.map((v) => pop.filter((r) => r[field] === v).length);
      return '<div class="consent-block"><div class="consent-title"><span style="color:var(--text);font-weight:700;font-size:.84rem">' + title + ' <span>· ' + popLabel + ' (' + nTxt(pop.length) + ')</span></span><span>acceptation <b>' + pTxt(rate(counts[0], sum(counts))) + '</b></span></div>' +
        stack(counts, C3, L3, [2]) + '</div>';
    };
    $('#consent-chart').innerHTML = legend(L3, C3) +
      block('Demande d\'appel', risk, 'callback', 'proposée aux joueurs à risque') +
      block('Accompagnement', risk.filter((r) => r.cat === 3), 'support', 'proposé au jeu excessif') +
      '<p class="small muted" style="margin:10px 0 0">Acceptation = Oui ÷ (Oui + Non + Sans réponse). <b>Non</b> = formulaire envoyé sans cocher ; <b>Sans réponse</b> = page résultat quittée sans rien envoyer. Zone verte : rien n\'est proposé (tests clos).</p>';
  }

  function renderRisk(rs) {
    const counts = CATS.map((_, j) => rs.filter((r) => r.cat === j).length);
    $('#risk-bar').innerHTML = legend(CATS.map((c, j) => c.l + ' · ' + (small(counts[j]) ? '<5' : fmt(counts[j]))), CAT_COLORS) + stack(counts, CAT_COLORS, CAT_LABELS, [0]);

    // Histogramme : côté LONACI, scores ≥ 20 regroupés ; barres masquées hachurées jusqu'au seuil
    const bins = [];
    for (let s = 0; s <= 27; s++) bins.push({ lab: String(s), from: s, n: rs.filter((r) => r.score === s).length });
    if (isL()) { const tail = bins.splice(20); bins.push({ lab: '20+', from: 20, n: sum(tail.map((b) => b.n)) }); }
    const W = 560, H = 170, pl = 30, pb = 22, pt = 8;
    const max = Math.max(M, ...bins.map((b) => b.n));
    const bw = (W - pl) / bins.length;
    const y = (v) => pt + (H - pb - pt) * (1 - v / max);
    let svg = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Distribution du score ICJE">' + hatchDefs('hp1');
    [0, Math.round(max / 2), max].forEach((t) => { svg += '<line class="gridline" x1="' + pl + '" x2="' + W + '" y1="' + y(t) + '" y2="' + y(t) + '"/><text x="' + (pl - 6) + '" y="' + (y(t) + 4) + '" text-anchor="end">' + t + '</text>'; });
    bins.forEach((b, i) => {
      const x = pl + i * bw + 1;
      const masked = small(b.n);
      const v = masked ? M : b.n;
      if (v) svg += '<rect x="' + x + '" y="' + y(v) + '" width="' + (bw - 2) + '" height="' + (H - pb - y(v)) + '" rx="2" fill="' + (masked ? 'url(#hp1)' : CATS[catOf(b.from)].c) + '"/>';
      svg += '<rect class="hit" x="' + (x - 1) + '" y="' + pt + '" width="' + bw + '" height="' + (H - pb - pt) + '" data-tip="' + esc('Score ' + b.lab + ' · ' + CATS[catOf(b.from)].l + ' : ' + (masked ? 'moins de 5 tests (masqué)' : fmt(b.n) + ' tests')) + '"/>';
      if ([0, 1, 3, 8, 12, 16, 20, 24, 27].includes(b.from)) svg += '<text x="' + (x + (bw - 2) / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + b.lab + '</text>';
    });
    svg += '<line class="axis" x1="' + pl + '" x2="' + W + '" y1="' + (H - pb) + '" y2="' + (H - pb) + '"/></svg>';
    $('#histo').innerHTML = svg + (isL() ? '<p class="small muted" style="margin:4px 0 0">Scores 20 à 27 regroupés ; barres hachurées = moins de 5 tests (hauteur plafonnée au seuil).</p>' : '');
  }

  const PEC_LABELS = ['Pris en charge', 'Entretien en attente', 'Non pris en charge (annulée)', 'Sans demande · Non', 'Sans demande · Sans réponse'];
  const PEC_COLORS = ['#2a78d6', '#eda100', '#c2410c', '#8a837d', '#d6d1cc'];
  /** « Pris en charge » et « Entretiens en attente » sont déjà publiés dans les chiffres clés (même règle que l'application). */
  const PEC_PUBLISHED = [0, 1];
  const pecCounts = (risk) => [
    risk.filter((r) => r.status === 'pec').length,
    risk.filter((r) => r.status === 'itw').length,
    risk.filter((r) => r.status === 'stop').length,
    risk.filter((r) => r.status === 'none' && r.callback === 'Non').length,
    risk.filter((r) => r.status === 'none' && r.callback === 'Sans réponse').length,
  ];
  /** Masques du bloc de suivi : la même fonction sert à l'écran et à l'export. */
  const pecMasks = (counts) => (small(sum(counts)) ? counts.map(() => 1) : suppress(counts, PEC_PUBLISHED));
  function renderPec(rs, risk) {
    const clos = rs.filter((r) => r.status === 'clos').length;
    const labels = PEC_LABELS;
    const cols = PEC_COLORS;
    const counts = pecCounts(risk);
    const mk = pecMasks(counts);
    const total = sum(counts) || 1;
    const oui = risk.filter(asked);
    const real = rate(oui.filter((r) => r.status === 'pec').length, oui.length);
    const Rr = 58, C = 2 * Math.PI * Rr;
    let off = 0, arcs = '';
    const seg = (n, color, tip) => {
      const len = Math.max((n / total) * C, C * .02);
      arcs += '<circle r="' + Rr + '" cx="80" cy="80" fill="none" stroke="' + color + '" stroke-width="22" stroke-dasharray="' + Math.max(len - 2, 0.5) + ' ' + C + '" stroke-dashoffset="' + (-off) + '" transform="rotate(-90 80 80)" data-tip="' + esc(tip) + '"/>';
      off += len;
    };
    counts.forEach((c, i) => { if (c && !mk[i]) seg(c, cols[i], labels[i] + ' : ' + fmt(c)); });
    if (mk.some(Boolean)) seg(counts.reduce((s, c, i) => s + (mk[i] ? c : 0), 0), 'url(#hp3)', 'Masqué (moins de 5) : ' + labels.filter((_, i) => mk[i]).join(', '));
    const svg = '<svg class="chart" viewBox="0 0 160 160" style="max-width:160px" role="img" aria-label="Statut des dossiers à risque">' + hatchDefs('hp3') + arcs +
      '<text x="80" y="78" text-anchor="middle" style="font-size:22px;font-weight:800;fill:#2b2523">' + (real == null ? '—' : Math.round(real * 100) + ' %') + '</text><text x="80" y="95" text-anchor="middle" style="font-size:10px">des demandes</text><text x="80" y="107" text-anchor="middle" style="font-size:10px">prises en charge</text></svg>';
    const fig = (i) => '<div><span><i class="cat-dot" style="background:' + cols[i] + '"></i>' + labels[i] + '</span><b>' + (mk[i] === 2 ? '<span class="mask">masqué</span>' : nTxt(counts[i])) + '</b></div>';
    $('#pec').innerHTML =
      '<div class="closed"><span class="lock" aria-hidden="true">✓</span><div><b>' + nTxt(clos) + '</b> tests <b style="font-size:inherit;font-family:inherit">clos</b> — zone verte (sans risque, faible risque), aucune action. ' + pTxt(rate(clos, rs.length)) + ' des tests terminés.</div></div>' +
      '<p class="sec-title">Dossiers à risque (' + nTxt(risk.length) + ') — nécessitent un suivi</p>' +
      '<div class="pec">' + svg + '<div class="pec-figs">' + labels.map((_, i) => fig(i)).join('') + '</div></div>' +
      '<p class="small muted" style="margin:10px 0 0">Une demande de contact va <b>directement</b> à l\'entretien avec un psychologue YODAN. Pris en charge : rapport d\'entretien validé et prise en charge confirmée. Non pris en charge : annulée après l\'entretien, ou close sans entretien (injoignable, refus…). Sans demande (« Non » ou « Sans réponse ») : personne n\'appelle ; si la personne appelle elle-même le 9999, son dossier est retrouvé par recherche et ajouté aux entretiens.</p>';
  }

  function renderWeekly(rs) {
    const nW = state.period === 'all' ? Math.ceil(HISTORY_DAYS / 7) : Math.ceil(+state.period / 7);
    const weeks = [];
    for (let w = nW - 1; w >= 0; w--) {
      const inW = rs.filter((r) => Math.floor(r.ageDays / 7) === w);
      weeks.push({ start: new Date(TODAY - (w * 7 + 6) * DAY), counts: CATS.map((_, j) => inW.filter((r) => r.cat === j).length) });
    }
    const W = 1000, H = 220, pl = 34, pb = 24, pt = 18;
    const max = Math.max(M, ...weeks.map((w) => sum(w.counts)));
    const bw = (W - pl) / weeks.length;
    const y = (v) => pt + (H - pb - pt) * (1 - v / max);
    let svg = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Tests par semaine et par niveau de risque">' + hatchDefs('hp2');
    [0, Math.round(max / 2), max].forEach((t) => { svg += '<line class="gridline" x1="' + pl + '" x2="' + W + '" y1="' + y(t) + '" y2="' + y(t) + '"/><text x="' + (pl - 6) + '" y="' + (y(t) + 4) + '" text-anchor="end">' + t + '</text>'; });
    const every = Math.ceil(weeks.length / 11);
    weeks.forEach((wk, i) => {
      const x = pl + i * bw + bw * .18, cw = bw * .64;
      const total = sum(wk.counts);
      const mk = suppress(wk.counts);
      const dl = wk.start.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
      let tip = 'Semaine du ' + dl + ' : ' + (small(total) ? 'moins de 5 tests' : fmt(total) + ' tests');
      if (small(total)) {
        svg += '<rect x="' + x + '" y="' + y(M) + '" width="' + cw + '" height="' + (H - pb - y(M)) + '" rx="3" fill="url(#hp2)"/>';
      } else {
        let base = 0;
        wk.counts.forEach((c, j) => {
          if (!c || mk[j]) return;
          const top = y(base + c);
          svg += '<rect x="' + x + '" y="' + top + '" width="' + cw + '" height="' + Math.max(y(base) - top - 2, 1) + '" rx="2" fill="' + CATS[j].c + '"/>';
          base += c; tip += ' · ' + CATS[j].l + ' ' + fmt(c);
        });
        const masked = wk.counts.reduce((s, c, j) => s + (mk[j] ? c : 0), 0);
        if (masked) {
          const top = y(base + masked);
          svg += '<rect x="' + x + '" y="' + top + '" width="' + cw + '" height="' + Math.max(y(base) - top - 2, 1) + '" rx="2" fill="url(#hp2)"/>';
        }
        if (mk.some(Boolean)) tip += ' · masqué : ' + CATS.filter((_, j) => mk[j]).map((c) => c.l).join(', ');
        svg += '<text x="' + (x + cw / 2) + '" y="' + (y(total) - 5) + '" text-anchor="middle" style="font-weight:600">' + total + '</text>';
      }
      svg += '<rect class="hit" x="' + (pl + i * bw) + '" y="' + pt + '" width="' + bw + '" height="' + (H - pb - pt) + '" data-tip="' + esc(tip) + '"/>';
      if (i % every === 0) svg += '<text x="' + (x + cw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + dl + '</text>';
    });
    svg += '<line class="axis" x1="' + pl + '" x2="' + W + '" y1="' + (H - pb) + '" y2="' + (H - pb) + '"/></svg>';
    $('#weekly').innerHTML = legend(CAT_LABELS.concat(isL() ? ['Masqué (moins de 5)'] : []), CAT_COLORS.concat(isL() ? [HATCH] : [])) + svg;
  }

  const SEQ = ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf', '#184f95'];
  function renderHeat(rs) {
    let html = '<div class="heat" style="grid-template-columns:70px repeat(4,minmax(0,1fr)) 56px"><div></div>' +
      CATS.map((c) => '<div class="h">' + c.l + '</div>').join('') + '<div class="h">Tests</div>';
    ageGroups().forEach((g) => {
      const row = rs.filter((r) => ageGroup(r.age) === g[0]);
      const counts = CATS.map((_, j) => row.filter((r) => r.cat === j).length);
      const tot = row.length;
      const mk = small(tot) ? counts.map(() => 1) : suppress(counts);
      html += '<div class="rl">' + g[0] + '</div>';
      counts.forEach((c, j) => {
        if (mk[j]) { html += '<div class="c hatch mask" data-tip="' + esc(g[0] + ' · ' + CATS[j].l + ' : masqué (moins de 5)') + '">' + (mk[j] === 1 ? '&lt;5' : 'masqué') + '</div>'; return; }
        const p = tot ? c / tot : 0;
        const k = Math.min(SEQ.length - 1, Math.floor(p * 10));
        html += '<div class="c" style="background:' + SEQ[k] + ';color:' + (k >= 3 ? '#fff' : '#1b2b44') + '" data-tip="' + esc(g[0] + ' · ' + CATS[j].l + ' : ' + fmt(c) + ' tests sur ' + fmt(tot)) + '">' + Math.round(p * 100) + ' %</div>';
      });
      html += '<div class="c" style="color:#57504c">' + nTxt(tot) + '</div>';
    });
    $('#heat-age').innerHTML = html + '</div>';
  }

  function stackRows(rs, groups, fn) {
    return groups.map((g) => {
      const row = rs.filter((r) => fn(r) === g[0]);
      const counts = CATS.map((_, j) => row.filter((r) => r.cat === j).length);
      return '<div class="stack-row"><span>' + esc(g[1]) + '</span>' + stack(counts, CAT_COLORS, CAT_LABELS, [0]) + '<span class="n">' + nTxt(row.length) + '</span></div>';
    }).join('');
  }
  function renderProfile(rs) {
    $('#profile').innerHTML = legend(CAT_LABELS, CAT_COLORS) +
      '<h3 style="margin-top:4px">Sexe</h3>' + stackRows(rs, SEXES, (r) => r.sexe) +
      '<h3>Zone</h3>' + stackRows(rs, [['Abidjan', 'Abidjan'], ['Intérieur', 'Intérieur']], (r) => r.zone) +
      '<h3>Canal</h3>' + stackRows(rs, CANAUX.map((c) => [c[0], c[0]]), (r) => r.canal);
  }

  /** Liste « nom / nombre de tests / % à risque ». Côté LONACI, les lignes sous le seuil sont regroupées. */
  function riskList(rs, names, keyFn, title) {
    let rows = names.map((name) => {
      const row = rs.filter((r) => keyFn(r) === name);
      return { name, n: row.length, risk: row.filter(atRisk).length };
    }).filter((p) => p.n > 0).sort((a, b) => b.n - a.n);
    if (isL()) {
      const smallRows = rows.filter((p) => p.n < M);
      rows = rows.filter((p) => p.n >= M);
      if (smallRows.length) rows.push({ name: 'Autres (' + smallRows.length + (smallRows.length > 1 ? ' regroupées)' : ' regroupée)'), n: sum(smallRows.map((p) => p.n)), risk: sum(smallRows.map((p) => p.risk)), grouped: smallRows.map((p) => p.name) });
    }
    const maxN = Math.max(1, ...rows.map((p) => p.n));
    const bar = (w, color, masked, tip) => '<span style="height:14px;background:var(--grid);border-radius:4px;display:block"><span class="' + (masked ? 'hatch' : '') + '" style="display:block;height:100%;border-radius:4px;background:' + color + ';width:' + (masked ? 4 : w) + '%" data-tip="' + esc(tip) + '"></span></span>';
    return '<div><div class="plat-head"><span>' + title + '</span><span>Tests</span><span>% à risque</span></div>' + rows.map((p) => {
      const r = rate(p.risk, p.n);
      const m = small(p.n);
      return '<div class="plat-row"><span class="lab"' + (p.grouped ? ' data-tip="' + esc(p.grouped.join(', ')) + '"' : '') + '>' + esc(p.name) + '</span>' +
        '<span class="cell">' + bar((p.n / maxN) * 100, '#2a78d6', m, p.name + ' : ' + (m ? 'moins de 5' : fmt(p.n)) + ' tests') + '<b>' + nTxt(p.n) + '</b></span>' +
        '<span class="cell">' + bar(r == null ? 0 : r * 100, 'var(--r3)', r == null, p.name + ' : ' + pPlain(r) + ' à risque') + '<b>' + pTxt(r) + '</b></span></div>';
    }).join('') + '</div>';
  }
  // Villes de la liste + villes saisies via « Autre ville… »
  const villeNames = () => [...new Set(VILLES.map((v) => v[0]).concat(records.filter((r) => r.zone === 'Intérieur').map((r) => r.city)))];
  function renderCities(rs) {
    $('#cities').innerHTML = '<div class="plats">' +
      riskList(rs, COMMUNE_NAMES, (r) => r.city, 'Abidjan — commune') +
      riskList(rs, villeNames(), (r) => r.city, 'Intérieur — ville') + '</div>';
  }
  function renderPlats(rs) {
    const names = PLATS.map((p) => p[0]);
    const all = riskList(rs, names, (r) => r.plat, 'Plateforme');
    // deux colonnes : on découpe la liste triée en deux moitiés
    const tmp = document.createElement('div'); tmp.innerHTML = all;
    const rows = [...tmp.querySelectorAll('.plat-row')].map((n) => n.outerHTML);
    const head = tmp.querySelector('.plat-head').outerHTML;
    const half = Math.ceil(rows.length / 2);
    $('#plats').innerHTML = '<div class="plats"><div>' + head + rows.slice(0, half).join('') + '</div><div>' + head + rows.slice(half).join('') + '</div></div>';
  }

  function renderItems(rs) {
    $('#items').innerHTML = ITEMS.map((it, j) => {
      const n = rs.filter((r) => r.answers[j] >= 2).length;
      const r = rate(n, rs.length);
      return '<div class="hbar"><span class="lab" title="' + esc(it[0]) + '">' + esc(it[0]) + '</span><span class="track"><span class="fill ' + (r == null ? 'hatch' : '') + '" style="display:block;width:' + (r == null ? 3 : r * 100) + '%" data-tip="' + esc(it[0] + ' : ' + (r == null ? 'masqué' : fmt(n) + ' tests (' + pPlain(r) + ')')) + '"></span></span><span class="v">' + pTxt(r) + '</span></div>';
    }).join('');
  }

  function rateBars(groups, pop, fn, numFn, overall, color) {
    return groups.map((g) => {
      const p = pop.filter((r) => fn(r) === g[0]);
      const num = p.filter(numFn).length;
      const r = rate(num, p.length);
      return '<div class="hbar"><span class="lab">' + esc(g[1]) + '</span><span class="track"><span class="fill ' + (r == null ? 'hatch' : '') + '" style="display:block;background:' + color + ';width:' + (r == null ? 3 : r * 100) + '%" data-tip="' + esc(g[1] + ' : ' + (r == null ? 'masqué (moins de 5)' : fmt(num) + ' sur ' + fmt(p.length))) + '"></span>' +
        (overall == null ? '' : '<span class="ref" style="left:' + overall * 100 + '%" data-tip="' + esc('Moyenne générale : ' + Math.round(overall * 100) + ' %') + '"></span>') + '</span><span class="v">' + pTxt(r) + '</span></div>';
    }).join('');
  }
  function renderCompletion(st) {
    const done = (r) => r.completed;
    const overall = rate(st.filter(done).length, st.length);
    $('#completion').innerHTML =
      '<div class="consent-title"><span style="color:var(--text);font-weight:700;font-size:.84rem">Ensemble <span>· ' + nTxt(st.length) + ' tests commencés</span></span><span>complétion <b>' + pTxt(overall) + '</b></span></div>' +
      '<p class="sec-title">Par canal</p>' + rateBars(CANAUX.map((c) => [c[0], c[0]]), st, (r) => r.canal, done, overall, '#1baf7a') +
      '<p class="sec-title">Par tranche d\'âge</p>' + rateBars(ageGroups().map((g) => [g[0], g[0]]), st, (r) => ageGroup(r.age), done, overall, '#1baf7a');
  }

  function renderEquity(risk) {
    const oui = risk.filter(asked);
    const isDone = (r) => r.status === 'pec';
    const overall = oui.length ? oui.filter(isDone).length / oui.length : null;
    const g = (title, groups, fn) => '<div><h3>' + title + '</h3>' + rateBars(groups, oui, fn, isDone, overall, '#2a78d6') + '</div>';
    $('#equity').innerHTML = '<div class="equity">' +
      g('Zone', [['Abidjan', 'Abidjan'], ['Intérieur', 'Intérieur']], (r) => r.zone) +
      g('Sexe', SEXES, (r) => r.sexe) +
      g('Tranche d\'âge', ageGroups().map((a) => [a[0], a[0]]), (r) => ageGroup(r.age)) +
      g('Canal', CANAUX.map((c) => [c[0], c[0]]), (r) => r.canal) + '</div>';
  }

  /* ------------------------------------------------------------------
   * 4. Recherche par contact (réutilisée par l'onglet Entretiens : appel reçu au 9999).
   *    v3 : la liste « Dossiers à risque » de l'Admin YODAN est supprimée ; ses informations sont dans l'onglet Entretiens.
   * ------------------------------------------------------------------ */
  /** Priorité dans la file des Entretiens : 1 = jeu excessif, 2 = risque modéré, 3 = zone verte (évaluation d'un psychologue). */
  const PRIO = { 1: 'Jeu excessif', 2: 'Risque modéré', 3: 'Faible risque ou sans risque' };
  const prioOf = (r) => (r.cat === 3 ? 1 : r.cat === 2 ? 2 : 3);
  const revealed = new Set();
  /* Recherche par contact : correspondance EXACTE seulement (numéro normalisé ou e-mail complet),
     pour qu'on ne puisse pas parcourir les contacts avec un morceau de numéro. */
  const normPhone = (s) => { let d = String(s || '').replace(/\D/g, ''); if (d.startsWith('225') && d.length > 10) d = d.slice(3); return d; };
  const normEmail = (s) => String(s || '').trim().toLowerCase();
  function parseSearch(term) {
    const t = term.trim();
    if (!t) return { error: 'Saisissez un numéro de téléphone ou une adresse e-mail.' };
    if (t.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) ? { type: 'email', value: normEmail(t) } : { error: 'Adresse e-mail incomplète : saisissez l\'adresse entière.' };
    const d = normPhone(t);
    return d.length >= 8 ? { type: 'phone', value: d } : { error: 'Numéro incomplet : saisissez le numéro entier (8 chiffres ou plus).' };
  }
  // Exemple pour les notes : un dossier à risque « Sans réponse » avec e-mail (montre l'ajout aux entretiens quand la personne appelle le 9999)
  const exampleContact = () => records.find((r) => r.completed && r.cat >= 2 && r.status === 'none' && r.email && r.ageDays > 20);
  const maskEmail = (e) => { const [u, dom] = String(e).split('@'); return u.charAt(0) + '•••@' + dom; };
  const matches = (r, s) => (s.type === 'phone' ? normPhone(r.phone) === s.value : normEmail(r.email) === s.value);

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3800);
  }

  /* ------------------------------------------------------------------
   * 5. Notes UX
   * ------------------------------------------------------------------ */
  function renderNotes() {
    const roleNotes = isL()
      ? '<ul><li>Uniquement des <b>agrégats</b> : totaux, taux, tendances. Aucune ligne individuelle, aucun téléphone, aucun n° de dossier.</li>' +
        '<li>Tout groupe de <b>0 à 4 tests</b> est masqué (« &lt;5 », hachures). Si une seule case d\'un groupe est masquée, la plus petite suivante l\'est aussi (« masqué »), sinon on la retrouverait par soustraction.</li>' +
        '<li>Histogramme : scores 20–27 regroupés ; communes, villes et plateformes de moins de 5 tests regroupées en « Autres ».</li>' +
        '<li>La liste des dossiers n\'existe pas pour ce profil (le cadre hachuré n\'est qu\'un repère de maquette).</li>' +
        '<li>Essayez : <i>Période = 30 jours</i> + <i>Sexe = Femmes</i> + <i>Plateforme = BETWINNER</i> pour voir le masquage.</li></ul>'
      : '<ul><li>Mêmes blocs que LONACI, <b>sans masquage</b> (besoin clinique).</li>' +
        '<li><b>v3 : la liste « Dossiers à risque » est supprimée</b> de cet écran : il n\'y a plus d\'appel par l\'Admin YODAN. Ses informations (contact, date du test, ancienneté, commune, âge, sexe, plateforme, score, canal, demande d\'appel, accompagnement) sont reprises dans l\'onglet <b>Entretiens</b>, avec la recherche par téléphone ou e-mail (appel reçu au 9999).</li>' +
        '<li><b>Pris en charge</b> = rapport d\'entretien validé <b>et</b> prise en charge confirmée (onglet « À prendre en charge »). <b>Entretiens en attente</b> = entretien à faire, en cours, ou rapport validé en attente de décision.</li>' +
        '<li>Les blocs du tableau de bord sont <b>repliables</b> : seuls les deux premiers sont ouverts au départ, pour alléger l\'écran.</li>' +
        '<li>L\'export « dossiers » reste réservé à l\'Admin YODAN, toujours <b>sans téléphone, e-mail, nom ni contenu de l\'entretien</b>.</li>' +
        (exampleContact() ? '<li>Essayez, dans l\'onglet Entretiens : <code>' + esc(exampleContact().phone) + '</code>' + (exampleContact().email ? ' ou <code>' + esc(exampleContact().email) + '</code>' : '') + ' (dossier sans demande, données fictives).</li>' : '') + '</ul>';
    return '<h2>③ Tableau de bord</h2>' +
      (myRec() && !myRec().completed ? '<p class="small"><b>Votre test</b> (dossier ' + myRec().id + ') est <b>commencé, non terminé</b> : il compte dans le taux de complétion, sans score ni téléphone, et n\'apparaît dans aucune liste.</p>' : '') +
      (myRec() && myRec().completed ? '<p class="small"><b>Votre test</b> (dossier ' + myRec().id + ', ' + CATS[myRec().cat].l + ') est compté dans les chiffres' + (myRec().status === 'itw' ? ' ; il est dans l\'onglet <b>Entretiens</b> (entretien à faire)' : myRec().status === 'none' ? ' ; sans demande de contact, il n\'est dans aucune file' : '') + '.</p>' : '') +
      '<p>Un seul écran pour LONACI et YODAN. Les données sont saisies une fois ; ce qui change selon le profil, c\'est <b>ce qui est caché</b>.</p>' +
      '<span class="tag">Profil affiché : ' + (isL() ? 'LONACI (pilotage)' : 'YODAN (clinique)') + '</span>' + roleNotes +
      '<span class="tag">Changements v2 (retours du 17/11)</span>' +
      '<ul><li><b>Ville</b> : à Abidjan, la commune (Abobo, Yopougon, Anyama, Bingerville…). Zone Abidjan = communes du district.</li>' +
      '<li><b>Sexe</b> ajouté : filtre, profil × risque, équité.</li>' +
      '<li><b>Taux de complétion</b> : tests terminés ÷ tests commencés, par canal et par âge.</li>' +
      '<li>Zone verte : statut <b>« Clos »</b>, compté à part ; les dossiers à risque sont seuls suivis.</li>' +
      '<li><b>« Sans réponse »</b> = indicateur de gestion, pas de rappel (le joueur peut appeler le 9999).</li>' +
      '<li>Réponses alignées sur l\'application : <b>Oui / Non / Sans réponse</b> pour les joueurs à qui le choix est proposé (appel : modéré + excessif ; accompagnement : excessif). Acceptation = Oui ÷ (Oui + Non + Sans réponse).</li>' +
      '<li>Les deux cases sont dans le <b>même formulaire</b> : « Sans réponse » vaut pour les deux à la fois ; une fois le formulaire envoyé, chaque case vaut Oui ou Non.</li>' +
      '<li>Plus de délai : seule la <b>date de prise en charge</b> (décision confirmée après l\'entretien) est enregistrée.</li>' +
      '<li>Masquage LONACI : <b>0 à 4</b> (zéros compris).</li>' +
      '<li>Mise à jour et <b>export en temps réel</b> : le CSV reprend les chiffres à l\'instant du clic, avec les filtres en cours et le même masquage que l\'écran. Export YODAN de la liste : <b>jamais de téléphone</b>. Chaque export est journalisé.</li>' +
      '<li>Un test abandonné peut être <b>repris</b> : le joueur refait le test et le même dossier passe de « commencé » à « terminé » (voir la note technique de l\'écran ①).</li></ul>' +
      '<span class="tag">Périmètre : 1 test = 1 enregistrement, ICJE seul</span>' +
      '<ul><li>On compte des <b>tests</b>, pas des personnes.</li>' +
      '<li>Champs déjà en base : date, ville, canal, âge, plateforme, score, catégorie, réponses aux 9 items, demande d\'appel, accompagnement, date de prise en charge, téléphone (YODAN seulement).</li>' +
      '<li>Champs à ajouter : <b>sexe</b>, <b>commune</b> (dans le champ ville), <b>statut « commencé / terminé »</b> du test.</li></ul>' +
      '<span class="tag">Non retenus</span>' +
      '<ul class="out"><li>Plusieurs tests par personne : beneficiary_id, suivi J30/J90/J180, score apparié.</li>' +
      '<li>Autres questionnaires : WHO-5, PREM.</li>' +
      '<li>Délais (réponse, accès au soin), motif d\'appel, orientation, consultation, incidents.</li></ul>' +
      '<span class="tag">Sécurité (pour l\'implémentation)</span>' +
      '<ul><li>Agrégats LONACI <b>calculés et masqués côté serveur</b> : le navigateur LONACI ne reçoit jamais de ligne individuelle.</li>' +
      '<li>Téléphone : rôles YODAN (Admin, psychologue) uniquement, MFA, chaque affichage de numéro journalisé (sans le numéro dans le log).</li>' +
      '<li>Test abandonné : on ne garde que ce qui sert au taux de complétion (date + profil), <b>pas le téléphone</b>.</li>' +
      '<li>Le sexe est un nouveau champ personnel : finalité = équité d\'accès ; à signaler au service central de purge.</li></ul>' +
      '<span class="tag">Questions encore ouvertes</span>' +
      '<ol class="questions">' +
      '<li><b>Sexe</b> : uniquement Homme / Femme, ou ajouter « Ne souhaite pas répondre » ?</li>' +
      '<li><b>Liste des communes</b> à valider (13 communes et sous-préfectures du district d\'Abidjan ici).</li>' +
      '<li>Le masquage secondaire peut cacher une grande case : acceptable pour LONACI ?</li>' +
      '<li>Format d\'export : CSV suffit, ou faut-il aussi un PDF / Excel mis en page ?</li></ol>';
  }

  /* ------------------------------------------------------------------
   * 5 bis. Export en temps réel (données au moment du clic, filtres en cours)
   * ------------------------------------------------------------------ */
  const nPlain = (n) => (small(n) ? '<5' : String(n));
  const mkPlain = (n, m) => (m === 1 ? '<5' : m === 2 ? 'masqué' : String(n));

  /** Lignes de l'export des indicateurs : mêmes fonctions et même masquage que l'écran. */
  function aggregateRows() {
    const st = started();
    const rs = st.filter((r) => r.completed);
    const risk = rs.filter(atRisk);
    const oui = risk.filter(asked);
    const rows = [];
    const add = (bloc, ind, grp, val) => rows.push([bloc, ind, grp, val]);
    const cats = (bloc, grp, pop) => {
      const counts = CATS.map((_, j) => pop.filter((r) => r.cat === j).length);
      const mk = small(pop.length) ? counts.map(() => 1) : suppress(counts);
      counts.forEach((c, j) => add(bloc, 'Tests ' + CATS[j].l, grp, mkPlain(c, mk[j])));
    };
    const groups = (bloc, names, keyFn, pop) => {
      let list = names.map((name) => { const p = pop.filter((r) => keyFn(r) === name); return { name, n: p.length, risk: p.filter(atRisk).length }; }).filter((x) => x.n > 0);
      if (isL()) {
        const sm = list.filter((x) => x.n < M);
        list = list.filter((x) => x.n >= M);
        if (sm.length) list.push({ name: 'Autres (regroupées)', n: sum(sm.map((x) => x.n)), risk: sum(sm.map((x) => x.risk)) });
      }
      list.forEach((x) => { add(bloc, 'Tests', x.name, nPlain(x.n)); add(bloc, '% à risque', x.name, pPlain(rate(x.risk, x.n))); });
    };

    add('Contexte', 'Tests commencés', 'Ensemble', nPlain(st.length));
    add('Contexte', 'Tests terminés', 'Ensemble', nPlain(rs.length));
    add('Contexte', 'Taux de complétion', 'Ensemble', pPlain(rate(rs.length, st.length)));
    add('Contexte', 'Pris en charge', 'Ensemble', nPlain(risk.filter((r) => r.status === 'pec').length));
    add('Contexte', 'Entretiens en attente', 'Ensemble', nPlain(risk.filter((r) => r.status === 'itw').length));
    cats('Risque', 'Ensemble', rs);
    [['callback', 'Demande d\'appel', risk], ['support', 'Accompagnement', risk.filter((r) => r.cat === 3)]].forEach(([f, l, pop]) => {
      const vals = ['Oui', 'Non', 'Sans réponse'];
      const counts = vals.map((v) => pop.filter((r) => r[f] === v).length);
      const mk = suppress(counts);
      vals.forEach((v, i) => add('Consentement', l, v, mkPlain(counts[i], mk[i])));
      add('Consentement', l, 'Taux d\'acceptation = Oui ÷ (Oui + Non + Sans réponse)', pPlain(rate(counts[0], sum(counts))));
    });
    add('Suivi', 'Tests clos (zone verte)', 'Ensemble', nPlain(rs.filter((r) => r.status === 'clos').length));
    const sc = pecCounts(risk);
    const smk = pecMasks(sc);
    PEC_LABELS.forEach((l, i) => add('Suivi', 'Dossiers à risque', l, mkPlain(sc[i], smk[i])));
    add('Suivi', 'Demandes de contact prises en charge', 'Ensemble', pPlain(rate(oui.filter((r) => r.status === 'pec').length, oui.length)));
    SEXES.forEach((s) => cats('Profil', 'Sexe ' + s[1], rs.filter((r) => r.sexe === s[0])));
    ['Abidjan', 'Intérieur'].forEach((z) => cats('Profil', 'Zone ' + z, rs.filter((r) => r.zone === z)));
    ageGroups().forEach((g) => cats('Profil', 'Âge ' + g[0], rs.filter((r) => ageGroup(r.age) === g[0])));
    CANAUX.forEach((c) => cats('Profil', 'Canal ' + c[0], rs.filter((r) => r.canal === c[0])));
    groups('Communes d\'Abidjan', COMMUNE_NAMES, (r) => r.city, rs);
    groups('Villes de l\'intérieur', villeNames(), (r) => r.city, rs);
    groups('Plateformes', PLATS.map((p) => p[0]), (r) => r.plat, rs);
    ITEMS.forEach((it, j) => add('Réponses ICJE', '% « La plupart du temps » ou « Presque toujours »', it[0], pPlain(rate(rs.filter((r) => r.answers[j] >= 2).length, rs.length))));
    CANAUX.forEach((c) => { const p = st.filter((r) => r.canal === c[0]); add('Complétion', 'Taux de complétion', 'Canal ' + c[0], pPlain(rate(p.filter((r) => r.completed).length, p.length))); });
    ageGroups().forEach((g) => { const p = st.filter((r) => ageGroup(r.age) === g[0]); add('Complétion', 'Taux de complétion', 'Âge ' + g[0], pPlain(rate(p.filter((r) => r.completed).length, p.length))); });
    const eq = (label, fn, val) => { const p = oui.filter((r) => fn(r) === val); add('Équité', 'Demandes prises en charge', label, pPlain(rate(p.filter((r) => r.status === 'pec').length, p.length))); };
    ['Abidjan', 'Intérieur'].forEach((z) => eq('Zone ' + z, (r) => r.zone, z));
    SEXES.forEach((s) => eq('Sexe ' + s[1], (r) => r.sexe, s[0]));
    ageGroups().forEach((g) => eq('Âge ' + g[0], (r) => ageGroup(r.age), g[0]));
    CANAUX.forEach((c) => eq('Canal ' + c[0], (r) => r.canal, c[0]));

    return [['Bloc', 'Indicateur', 'Groupe', 'Valeur']].concat(rows);
  }
  function exportAggregates() {
    const rows = aggregateRows();
    window.PJR.log && window.PJR.log('export.aggregates', { details: { periode: state.period === 'all' ? 'depuis le début' : state.period + ' jours' } });
    download('indicateurs', rows);
  }

  /** Lignes de l'export des dossiers (Admin YODAN) : jamais de téléphone, d'e-mail, de nom, d'informations sur la personne, de synthèse ni de motif. */
  const STATUS_LABEL = { pec: 'Pris en charge', itw: 'Entretien en attente', stop: 'Non pris en charge', none: 'Sans demande' };
  function dossierRows() {
    const risk = started().filter((r) => r.completed && atRisk(r));
    const head = ['Dossier', 'Date du test', 'Commune / ville', 'Zone', 'Âge', 'Sexe', 'Plateforme', 'Score', 'Catégorie', 'Canal', 'Demande d\'appel', 'Accompagnement', 'Statut', 'Origine', 'Entré dans les entretiens le', 'Appels sans réponse', 'Étape d\'entretien', 'Rapport validé le', 'Décision le', 'Prise en charge close le'];
    const end = (r) => r.taken || r.cancelled || r.closed;
    const rows = risk.map((r) => [r.id, r.date.toLocaleString('fr-FR'), r.city, r.zone, r.age, r.sexe, r.plat, r.score, CATS[r.cat].l, r.canal,
      r.callback, r.support, STATUS_LABEL[r.status], r.origin ? ORIGIN[r.origin] : '', r.itwAt ? shortDate(r.itwAt) : '', r.attempts.length,
      interviewState(r) ? ITW_STEP[interviewState(r)] : '', r.interview && r.interview.validatedAt ? shortDate(r.interview.validatedAt) : '', end(r) ? shortDate(end(r).at) : '', r.careClosed ? shortDate(r.careClosed.at) : '']);
    return [head].concat(rows);
  }
  function exportDossiers() {
    if (window.PJR.state.role !== 'yodan') return; // n'existe que pour l'Admin YODAN
    const rows = dossierRows();
    window.PJR.log && window.PJR.log('export.list', { details: { lignes: rows.length - 1, telephone: 'non inclus' } });
    download('dossiers-a-risque', rows); // jamais de colonne téléphone
  }

  function download(name, rows) {
    const now = new Date();
    const filters = ['période ' + (state.period === 'all' ? 'depuis le début' : state.period + ' j'), state.zone || 'toutes zones', state.sexe || 'tous sexes', state.canal || 'tous canaux', state.plat || 'toutes plateformes'].join(', ');
    const meta = [['MAQUETTE — DONNÉES FICTIVES'], ['Profil', isL() ? 'LONACI (agrégats, n < 5 masqués)' : 'YODAN (clinique)'], ['Extrait le', now.toLocaleString('fr-FR')], ['Filtres', filters], []];
    const csv = '﻿' + meta.concat(rows).map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'jeu-responsable-' + name + '-' + (isL() ? 'lonaci' : 'yodan') + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Export généré à l\'instant (données en temps réel).' + (isL() ? '' : ' Export journalisé : date, filtres.'));
  }

  /* ------------------------------------------------------------------
   * 6. Interactions
   * ------------------------------------------------------------------ */
  const canalSel = $('#f-canal');
  CANAUX.forEach((c) => canalSel.insertAdjacentHTML('beforeend', '<option>' + esc(c[0]) + '</option>'));
  const platSel = $('#f-plat');
  [...PLATS].sort((a, b) => a[0].localeCompare(b[0])).forEach((p) => platSel.insertAdjacentHTML('beforeend', '<option>' + esc(p[0]) + '</option>'));

  const bind = (sel, key) => $(sel).addEventListener('change', (e) => { state[key] = e.target.value; state.page = 1; render(); });
  bind('#f-period', 'period'); bind('#f-zone', 'zone'); bind('#f-sexe', 'sexe'); bind('#f-canal', 'canal'); bind('#f-plat', 'plat');
  $('#exp-agg').addEventListener('click', exportAggregates);
  $('#exp-list').addEventListener('click', exportDossiers);

  /* ------------------------------------------------------------------
   * 7. Lien avec le formulaire et la page résultat (même base de données)
   * ------------------------------------------------------------------ */
  let myId = null;
  const myRec = () => records.find((r) => r.id === myId);

  /** Étape 1 validée (« Suivant ») : test « commencé », profil seul, SANS téléphone ni e-mail.
   *  Si le joueur revient à l'étape 1 puis repart, c'est le même test (pas de doublon). */
  function start(profile) {
    let rec = records.find((r) => r.id === myId && !r.completed);
    if (!rec) {
      rec = { id: 'D-' + (10241 + records.length), completed: false, mine: true };
      records.unshift(rec);
      myId = rec.id;
    }
    Object.assign(rec, profile, { date: new Date(TODAY), ageDays: 0 });
    return rec;
  }
  /** Questions envoyées : le MÊME dossier passe à « terminé » (score, téléphone, e-mail). */
  function complete(id, t) {
    const rec = records.find((r) => r.id === id);
    Object.assign(rec, t, blank(), { completed: true, status: null });
    rec.status = statusOf(rec);
    return rec;
  }
  /** Choix enregistrés sur la page résultat (écran ②). v3 : une demande de contact met le dossier DIRECTEMENT dans les Entretiens. */
  function update(id, patch) {
    const rec = records.find((r) => r.id === id);
    if (!rec) return;
    Object.assign(rec, patch);
    if (!rec.itwDue && rec.cat >= 2 && asked(rec)) { rec.itwDue = true; rec.origin = 'test'; rec.itwAt = now(); }
    rec.status = statusOf(rec);
  }
  /** Évaluation faite avec un psychologue (lien unique ou test assisté) : le dossier va directement dans les Entretiens. */
  function completeEval(id, t, evId) {
    const rec = complete(id, t);
    Object.assign(rec, { origin: 'psy_eval', itwDue: true, itwAt: now(), evalId: evId });
    rec.status = statusOf(rec);
    return rec;
  }
  /** Nouveau dossier pour une évaluation par lien (simulation : la personne remplit le test seule sur son téléphone). */
  function addRecord(profile) {
    const rec = Object.assign({ id: 'D-' + (10241 + records.length), completed: false }, profile, { date: clock(), ageDays: 0 });
    records.unshift(rec);
    return rec;
  }

  /* ------------------------------------------------------------------
   * 8. Blocs repliables : seuls les deux premiers et la liste des dossiers sont ouverts au départ
   * ------------------------------------------------------------------ */
  const cards = [...document.querySelectorAll('#scr-dash .grid > .card:not(.ghost):not(.queue):not(.history)')];
  function setOpen(card, open) {
    card.classList.toggle('collapsed', !open);
    card.querySelector('.card-toggle').setAttribute('aria-expanded', String(open));
  }
  cards.forEach((card, i) => {
    const h2 = card.querySelector('h2');
    const body = document.createElement('div');
    body.className = 'card-body';
    body.id = 'card-body-' + i;
    while (h2.nextSibling) body.appendChild(h2.nextSibling);
    card.appendChild(body);
    h2.innerHTML = '<button type="button" class="card-toggle" aria-controls="' + body.id + '">' + h2.innerHTML + '</button>';
    h2.querySelector('button').addEventListener('click', () => setOpen(card, card.classList.contains('collapsed')));
    setOpen(card, i < 2);
  });
  $('#scr-dash .grid').insertAdjacentHTML('beforebegin',
    '<div class="fold-all"><button type="button" class="btn-act sec" data-fold="1">Tout déplier</button><button type="button" class="btn-act sec" data-fold="0">Tout replier</button></div>');
  $('#scr-dash .fold-all').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fold]');
    if (b) cards.forEach((c) => setOpen(c, b.dataset.fold === '1'));
  });

  window.PJR.dash = {
    render, notes: renderNotes, start, complete, update, completeEval, addRecord, data: records, // data : lecture pour les contrôles de cohérence
    // circuit v3 (règles partagées avec circuit.js, history.js et tests.js)
    statusOf, interviewState, careState, evalStatus, EVALS, USERS, CANCEL_REASONS, CLOSE_REASONS, SYNTH_MAX, TODAY, now, clock, isoDay, shortDate, esc, toast,
    CONCORDANCE, ORIENTATIONS, MATRIMONIAL, ENFANTS, ANTECEDENTS, NAME_MAX, LINK_HOURS, SHARE_HOURS, ITEMS, emptyPerson,
    CATS, ORIGIN, PRIO, prioOf, ITW_STEP, ITW_OPEN, PEC_LABELS, pecCounts, pecMasks, aggregateRows, dossierRows, started, state, atRisk, asked, revealed,
    parseSearch, matches, maskEmail, exampleContact,
  };
})();
