/*
 * MAQUETTE — faux serveur Lamifi Pulse (remplace Laravel). Intercepte fetch("/api/...").
 * Reproduit les contrôleurs actuels (AdminController, ParticipantController, PollController, ScreenController)
 * et applique les changements demandés le 13/12/2026, repérés par « MAJ ».
 * Base fictive stockée dans le navigateur (localStorage) : partagée entre les onglets participant / console / écran.
 * Données 100 % fictives. Rien n'est envoyé hors du navigateur.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "lamifiPulseMaquette:db:v2";
  var ADMIN_PIN = "1234";

  var EE_CODES = ["EE1", "EE2", "EE3", "EE4", "EE5"];
  var EE_VALUES = [0, 2, 5, 6];
  var ST_CODES = ["ST1", "ST2", "ST3", "ST4", "ST5", "ST6"];
  var ST_VALUES = [1, 3, 5];
  var ST_DOMAIN = { ST1: "charge", ST2: "charge", ST3: "soutien", ST4: "soutien", ST5: "collab", ST6: "collab" };
  var ST_INVERSE = { ST3: true, ST4: true, ST5: true, ST6: true };
  var EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  /* MAJ contraintes : bornes des paramètres de session (avant : seulement min:0 / min:1 côté serveur). */
  var PARAM_RULES = {
    salary_monthly: { min: 0, max: 50000000, integer: true, nullable: true },
    headcount_ref: { min: 1, max: 1000000, integer: true },
    days_per_month: { min: 1, max: 31, integer: true },
    days_per_quarter: { min: 1, max: 92, integer: true },
    cost_factor: { min: 0.1, max: 5, decimals: 1 },
  };

  var POLL = { minOptions: 2, maxOptions: 8, maxQuestion: 200, maxOption: 80, minTestName: 3, maxTestName: 60 };

  /* ---------------------------------------------------------------- utilitaires */

  function round1(x) {
    return Math.round(x * 10) / 10;
  }

  function distributePercentages(counts) {
    var keys = Object.keys(counts);
    var total = keys.reduce(function (s, k) { return s + counts[k]; }, 0);
    var out = {};
    if (total === 0) {
      keys.forEach(function (k) { out[k] = 0; });
      return out;
    }
    var exact = {};
    keys.forEach(function (k) {
      exact[k] = (counts[k] / total) * 100;
      out[k] = Math.floor(exact[k]);
    });
    var remainder = 100 - keys.reduce(function (s, k) { return s + out[k]; }, 0);
    keys.slice().sort(function (a, b) { return exact[b] - out[b] - (exact[a] - out[a]); })
      .slice(0, remainder).forEach(function (k) { out[k] += 1; });
    return out;
  }

  /** Équivalent de Questionnaire::toInt (entier, chaîne d'entier). */
  function toInt(v) {
    if (typeof v === "number" && isFinite(v)) {
      return Math.trunc(v);
    }
    if (typeof v === "string" && /^\s*[+-]?\d+\s*$/.test(v)) {
      return parseInt(v, 10);
    }
    return null;
  }

  function nextId(db) {
    db.seq += 1;
    return db.seq;
  }

  /** Générateur pseudo-aléatoire déterministe (maquette reproductible). */
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function pick(list, r) {
    return list[Math.floor(r() * list.length)];
  }

  /* ---------------------------------------------------------------- règles métier */

  function validateCodes(responses, codes, allowed) {
    var missing = codes.filter(function (c) { return responses[c] == null; });
    if (missing.length) {
      throw new Error("Reponses manquantes : " + missing.join(", "));
    }
    codes.forEach(function (c) {
      var v = toInt(responses[c]);
      if (v === null) {
        throw new Error(c + " doit etre un entier");
      }
      if (allowed.indexOf(v) === -1) {
        throw new Error(c + " doit valoir l'une de ces valeurs : " + allowed.join(", "));
      }
    });
  }

  function validateIm(im1, im2, im3, days) {
    if (!(im1 >= 0 && im1 <= days)) {
      throw new Error("IM1 doit etre entre 0 et " + days);
    }
    var maxIm2 = days - im1;
    if (!(im2 >= 0 && im2 <= maxIm2)) {
      throw new Error("IM2 doit etre entre 0 et " + maxIm2);
    }
    if (im2 === 0) {
      if (im3 !== 100) {
        throw new Error("IM3 doit valoir 100 quand IM2 est 0");
      }
    } else if (!(im3 >= 0 && im3 <= 100 && im3 % 10 === 0)) {
      throw new Error("IM3 doit etre un multiple de 10 entre 0 et 100");
    }
  }

  function validateParams(data) {
    var keys = Object.keys(PARAM_RULES);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (!(k in data)) {
        continue;
      }
      var rule = PARAM_RULES[k];
      var v = data[k];
      if (v === null && rule.nullable) {
        continue;
      }
      if (typeof v !== "number" || !isFinite(v)) {
        return k + " doit etre un nombre";
      }
      if (rule.integer && !Number.isInteger(v)) {
        return k + " doit etre un entier";
      }
      if (rule.decimals === 1 && Math.round(v * 10) !== v * 10) {
        return k + " : une decimale au plus";
      }
      if (v < rule.min || v > rule.max) {
        return k + " doit etre entre " + rule.min + " et " + rule.max;
      }
    }
    if ("status" in data && ["draft", "open", "closed"].indexOf(data.status) === -1) {
      return "status invalide";
    }
    return null;
  }

  /** Polls::validatePoll (inchangé) : renvoie [question, options] nettoyés ou lève une erreur. */
  function validatePoll(question, options, pollType) {
    if (typeof question !== "string" || question.trim() === "") {
      throw new Error("La question est requise");
    }
    question = question.trim();
    if (question.length > POLL.maxQuestion) {
      throw new Error("La question doit faire moins de " + POLL.maxQuestion + " caracteres");
    }
    if (pollType !== "unique" && pollType !== "multiple") {
      throw new Error("Type de sondage invalide : " + pollType);
    }
    if (!Array.isArray(options) || options.length < POLL.minOptions || options.length > POLL.maxOptions) {
      throw new Error("Il faut entre " + POLL.minOptions + " et " + POLL.maxOptions + " options");
    }
    var cleaned = options.map(function (o) { return typeof o === "string" ? o.trim() : ""; });
    if (cleaned.some(function (o) { return o === ""; })) {
      throw new Error("Toutes les options doivent avoir un texte");
    }
    if (cleaned.some(function (o) { return o.length > POLL.maxOption; })) {
      throw new Error("Une option doit faire moins de " + POLL.maxOption + " caracteres");
    }
    var lowered = cleaned.map(function (o) { return o.toLowerCase(); });
    if (new Set(lowered).size !== lowered.length) {
      throw new Error("Les options doivent etre uniques");
    }
    return [question, cleaned];
  }

  function validateVote(pollType, optionIds, validIds) {
    if (!optionIds.length) {
      throw new Error("Au moins une option est requise");
    }
    if (new Set(optionIds).size !== optionIds.length) {
      throw new Error("Options en double");
    }
    if (pollType === "unique" && optionIds.length !== 1) {
      throw new Error("Un sondage a choix unique attend une seule option");
    }
    if (optionIds.some(function (id) { return validIds.indexOf(id) === -1; })) {
      throw new Error("Option inconnue pour ce sondage");
    }
  }

  function scoreOf(ee, st) {
    var eeScore = EE_CODES.reduce(function (s, c) { return s + ee[c]; }, 0);
    var totals = { charge: 0, soutien: 0, collab: 0 };
    var raw = 0;
    ST_CODES.forEach(function (c) {
      var v = ST_INVERSE[c] ? 6 - st[c] : st[c];
      raw += v;
      totals[ST_DOMAIN[c]] += v;
    });
    var stress = ((raw - 6) / 24) * 100;
    return {
      ee_score: eeScore,
      ee_level: eeScore <= 8 ? "faible" : eeScore <= 14 ? "modere" : "eleve",
      stress_index: stress,
      stress_level: stress < 34 ? "faible" : stress < 67 ? "modere" : "eleve",
      sub_charge: ((totals.charge - 2) / 8) * 100,
      sub_support: ((totals.soutien - 2) / 8) * 100,
      sub_collab: ((totals.collab - 2) / 8) * 100,
    };
  }

  /* ---------------------------------------------------------------- présentation */

  function epoch(session) {
    return session.id + "." + session.reset_count;
  }

  function sessionToArray(s) {
    return {
      id: s.id, code: s.code, name: s.name, status: s.status,
      salary_monthly: s.salary_monthly, headcount_ref: s.headcount_ref,
      days_per_month: s.days_per_month, days_per_quarter: s.days_per_quarter,
      cost_factor: s.cost_factor, epoch: epoch(s), pending_emails: 0,
    };
  }

  function testOf(db, poll) {
    return poll.test_id ? db.tests.find(function (t) { return t.id === poll.test_id; }) : null;
  }

  function results(db, poll) {
    var counts = {};
    poll.options.forEach(function (o) { counts[o.id] = 0; });
    var voters = {};
    db.votes.forEach(function (v) {
      if (v.poll_id === poll.id) {
        counts[v.option_id] += 1;
        voters[v.voter] = true;
      }
    });
    var pct = distributePercentages(counts);
    return {
      total_votes: Object.keys(counts).reduce(function (s, k) { return s + counts[k]; }, 0),
      respondents: Object.keys(voters).length,
      options: poll.options.map(function (o) { return { id: o.id, label: o.label, votes: counts[o.id], pct: pct[o.id] }; }),
    };
  }

  /** PollPresenter::toArray (console) + champs MAJ pré/post-test. */
  function presentPoll(db, poll) {
    var r = results(db, poll);
    var test = testOf(db, poll);
    return {
      id: poll.id, question: poll.question, poll_type: poll.poll_type, status: poll.status,
      on_screen: poll.on_screen, opened_at: poll.opened_at,
      kind: poll.kind, test_id: poll.test_id, test_name: test ? test.name : null,
      test_on_screen: test ? test.on_screen : false, pair_id: poll.pair_id, position: poll.position,
      total_votes: r.total_votes, respondents: r.respondents, options: r.options,
    };
  }

  function sessionPolls(db, session) {
    return db.polls.filter(function (p) { return p.session_id === session.id; })
      .sort(function (a, b) { return a.id - b.id; });
  }

  function phasePolls(db, testId, phase) {
    return db.polls.filter(function (p) { return p.test_id === testId && p.kind === phase; })
      .sort(function (a, b) { return a.position - b.position; });
  }

  function phaseStatus(db, testId, phase) {
    var list = phasePolls(db, testId, phase);
    if (list.some(function (p) { return p.status === "open"; })) {
      return "open";
    }
    if (list.length && list.every(function (p) { return p.status === "closed"; })) {
      return "closed";
    }
    return "draft";
  }

  /**
   * MAJ : ce que reçoit le téléphone du participant. Uniquement les sondages ouverts,
   * SANS aucun résultat (ni pct, ni votes, ni total) pour ne pas influencer les réponses.
   */
  function participantPoll(db, poll) {
    var test = testOf(db, poll);
    return {
      id: poll.id, question: poll.question, poll_type: poll.poll_type, status: poll.status,
      kind: poll.kind, test_name: test ? test.name : null, position: poll.position,
      test_size: test ? phasePolls(db, test.id, poll.kind).length : null,
      options: poll.options.map(function (o) { return { id: o.id, label: o.label }; }),
    };
  }

  /* ---------------------------------------------------------------- statistiques (SessionStats) */

  function submitted(db, session) {
    return db.participants.filter(function (p) { return p.session_id === session.id; });
  }

  function computeStats(db, session) {
    var rows = submitted(db, session);
    var n = rows.length;
    if (n === 0) {
      return { n: 0, masked: true };
    }
    var sum = function (k) { return rows.reduce(function (s, r) { return s + r[k]; }, 0); };
    var eeMean = round1(sum("ee_score") / n);
    var counts = { low: 0, mid: 0, high: 0 };
    var keyOf = { faible: "low", modere: "mid", eleve: "high" };
    rows.forEach(function (r) { counts[keyOf[r.ee_level]] += 1; });
    var stressMean = round1(sum("stress_index") / n);
    var loss = null;
    if (session.salary_monthly) {
      var sj = (session.salary_monthly / session.days_per_month) * session.cost_factor;
      var mean = rows.reduce(function (s, r) { return s + sj * (r.abs_days + r.pres_days * (1 - r.efficiency_pct / 100)); }, 0) / n;
      loss = Math.round(session.headcount_ref * 4 * mean);
    }
    return {
      n: n, masked: false,
      ee: { mean: eeMean, level: eeMean <= 8 ? "faible" : eeMean <= 14 ? "modere" : "eleve", dist: distributePercentages(counts) },
      stress: {
        mean: stressMean, level: stressMean < 34 ? "faible" : stressMean < 67 ? "modere" : "eleve",
        sub: { charge: round1(sum("sub_charge") / n), support: round1(sum("sub_support") / n), collab: round1(sum("sub_collab") / n) },
      },
      impact: {
        model: "simple",
        abs_rate: Math.round((sum("abs_days") / n / session.days_per_quarter) * 1000) / 1000,
        pres_rate: Math.round((sum("pres_days") / n / session.days_per_quarter) * 1000) / 1000,
        loss_annual_fcfa: loss, salary_monthly: session.salary_monthly, headcount_ref: session.headcount_ref,
      },
    };
  }

  function snapshot(db, session) {
    var st = computeStats(db, session);
    if (st.masked) {
      return;
    }
    db.snapshots.push({ session_id: session.id, ee_mean: st.ee.mean, stress_mean: st.stress.mean,
      sub_charge: st.stress.sub.charge, sub_support: st.stress.sub.support, sub_collab: st.stress.sub.collab });
  }

  function record(db, session, token, ee, st, im1, im2, im3, simulated) {
    if (db.participants.some(function (p) { return p.session_id === session.id && p.token === token; })) {
      return null;
    }
    var row = Object.assign({ id: nextId(db), session_id: session.id, token: token, is_simulated: !!simulated,
      abs_days: im1, pres_days: im2, efficiency_pct: im3 }, scoreOf(ee, st));
    db.participants.push(row);
    snapshot(db, session);
    return row;
  }

  function simulateOne(db, session, r) {
    var ee = {};
    var st = {};
    EE_CODES.forEach(function (c) { ee[c] = pick(EE_VALUES, r); });
    ST_CODES.forEach(function (c) { st[c] = pick(ST_VALUES, r); });
    var im1 = Math.floor(r() * (Math.min(10, session.days_per_quarter) + 1));
    var im2 = Math.floor(r() * (Math.min(10, session.days_per_quarter - im1) + 1));
    var im3 = im2 === 0 ? 100 : Math.floor(r() * 11) * 10;
    return record(db, session, "sim-" + db.seq + "-" + Math.floor(r() * 1e9), ee, st, im1, im2, im3, true);
  }

  /* ---------------------------------------------------------------- données de départ */

  function createPollRow(db, session, question, options, type, extra) {
    var poll = Object.assign({
      id: nextId(db), session_id: session.id, question: question, poll_type: type, status: "draft",
      on_screen: false, opened_at: null, kind: "sondage", test_id: null, pair_id: null, position: 0,
      options: options.map(function (label) { return { id: nextId(db), label: label }; }),
    }, extra || {});
    db.polls.push(poll);
    return poll;
  }

  /** MAJ : une question de pré/post-test = deux sondages identiques (pré + post) liés par pair_id. */
  function addTestQuestion(db, session, test, question, options, type) {
    var pairId = nextId(db);
    var position = phasePolls(db, test.id, "pre").length;
    createPollRow(db, session, question, options, type, { kind: "pre", test_id: test.id, pair_id: pairId, position: position });
    createPollRow(db, session, question, options, type, { kind: "post", test_id: test.id, pair_id: pairId, position: position });
  }

  function vote(db, voter, poll, ids) {
    ids.forEach(function (id) { db.votes.push({ poll_id: poll.id, option_id: id, voter: voter }); });
  }

  function seed() {
    var db = { seq: 100, sessions: [], polls: [], votes: [], tests: [], participants: [], snapshots: [] };
    var s = {
      id: nextId(db), code: "DEMO42", name: "Conference QVT - demo", status: "open", salary_monthly: 350000,
      headcount_ref: 250, days_per_month: 22, days_per_quarter: 63, cost_factor: 1.5, reset_count: 0,
    };
    db.sessions.push(s);
    db.sessions.push({ id: nextId(db), code: "ATEL07", name: "Atelier managers - demo", status: "draft", salary_monthly: null,
      headcount_ref: 100, days_per_month: 22, days_per_quarter: 63, cost_factor: 1.0, reset_count: 0 });

    var r = rng(42);
    for (var i = 0; i < 14; i++) {
      simulateOne(db, s, r);
    }

    var p1 = createPollRow(db, s, "Avez-vous déjà participé à un atelier sur le stress au travail ?", ["Oui", "Non", "Je ne sais plus"], "unique");
    var p2 = createPollRow(db, s, "Quels formats préférez-vous pour la suite ?", ["Atelier en groupe", "Webinaire", "Fiches pratiques", "Échange individuel"], "multiple");
    createPollRow(db, s, "Pause café maintenant ou dans 30 minutes ?", ["Maintenant", "Dans 30 minutes"], "unique");
    p1.status = "open";
    p1.on_screen = true;
    p2.status = "open";

    var test = { id: nextId(db), session_id: s.id, name: "Connaissances sur l'épuisement", on_screen: false };
    db.tests.push(test);
    addTestQuestion(db, s, test, "L'épuisement professionnel concerne surtout...", ["Les cadres uniquement", "Tous les métiers", "Les personnes fragiles"], "unique");
    addTestQuestion(db, s, test, "Un premier signe d'alerte fréquent est...", ["La fatigue persistante", "Une augmentation de salaire", "Aucun signe"], "unique");
    addTestQuestion(db, s, test, "Vers qui pouvez-vous vous tourner ?", ["Médecin du travail", "Responsable", "Psychologue", "Personne"], "multiple");
    var pre = phasePolls(db, test.id, "pre");
    pre.forEach(function (p) { p.status = "open"; });

    for (var v = 1; v <= 14; v++) {
      var voter = "fictif-" + v;
      vote(db, voter, p1, [p1.options[v % 3].id]);
      if (v % 2 === 0) {
        vote(db, voter, p2, [p2.options[v % 4].id, p2.options[(v + 1) % 4].id]);
      }
      vote(db, voter, pre[0], [pre[0].options[v % 3 === 0 ? 1 : v % 3 === 1 ? 0 : 2].id]);
      vote(db, voter, pre[1], [pre[1].options[v % 4 === 0 ? 2 : 0].id]);
      vote(db, voter, pre[2], v % 3 === 0 ? [pre[2].options[3].id] : [pre[2].options[1].id]);
    }
    return db;
  }

  /** Simulation maquette : fin de conférence, le pré-test est clôturé, le post-test passé par 12 personnes puis clôturé. */
  function simulatePostTest(db) {
    var test = db.tests[0];
    if (!test) {
      return;
    }
    phasePolls(db, test.id, "pre").forEach(function (p) { p.status = "closed"; });
    var post = phasePolls(db, test.id, "post");
    post.forEach(function (p) { p.status = "open"; });
    for (var v = 1; v <= 12; v++) {
      var voter = "fictif-post-" + v;
      if (!db.votes.some(function (x) { return x.poll_id === post[0].id && x.voter === voter; })) {
        vote(db, voter, post[0], [post[0].options[v % 6 === 0 ? 2 : 1].id]);
        vote(db, voter, post[1], [post[1].options[v % 6 === 0 ? 2 : 0].id]);
        vote(db, voter, post[2], v % 4 === 0 ? [post[2].options[0].id] : [post[2].options[0].id, post[2].options[2].id]);
      }
    }
    post.forEach(function (p) { p.status = "closed"; });
  }

  /* ---------------------------------------------------------------- routeur */

  function json(status, body) {
    return { status: status, body: body };
  }

  function err(status, message) {
    return json(status, { error: message });
  }

  function findSession(db, code) {
    return db.sessions.find(function (s) { return s.code === code; }) || null;
  }

  function sessionById(db, id) {
    return db.sessions.find(function (s) { return s.id === id; }) || null;
  }

  function pollById(db, id) {
    return db.polls.find(function (p) { return p.id === id; }) || null;
  }

  function handlePublic(db, method, parts, body) {
    // parts : ["s", code, action, ...]
    var session = findSession(db, parts[1]);
    if (!session) {
      return err(404, "Session introuvable");
    }
    var action = parts[2];

    if (action === "submit" && method === "POST") {
      // MAJ indépendance : la page participant reste accessible ; seule la soumission dépend du statut de l'évaluation.
      if (session.status !== "open") {
        return err(423, "Session non ouverte");
      }
      try {
        if (body.consent !== true) {
          throw new Error("Consentement requis");
        }
        if (typeof body.token !== "string" || !body.token) {
          throw new Error("Jeton manquant");
        }
        var responses = body.responses || {};
        var ee = {};
        var st = {};
        EE_CODES.forEach(function (c) { ee[c] = responses[c]; });
        ST_CODES.forEach(function (c) { st[c] = responses[c]; });
        validateCodes(ee, EE_CODES, EE_VALUES);
        validateCodes(st, ST_CODES, ST_VALUES);
        var im = body.impact || {};
        var im1 = toInt(im.im1);
        var im2 = toInt(im.im2);
        var im3 = toInt(im.im3);
        if (im1 === null || im2 === null || im3 === null) {
          throw new Error("Impact invalide");
        }
        validateIm(im1, im2, im3, session.days_per_quarter);
        if (body.email && (typeof body.email !== "string" || body.email.length > 254 || !EMAIL_PATTERN.test(body.email))) {
          throw new Error("Email invalide");
        }
        EE_CODES.forEach(function (c) { ee[c] = toInt(ee[c]); });
        ST_CODES.forEach(function (c) { st[c] = toInt(st[c]); });
        var row = record(db, session, "h:" + body.token, ee, st, im1, im2, im3, false);
        if (!row) {
          return err(409, "Jeton deja utilise");
        }
        return json(201, { ee_score: row.ee_score, ee_level: row.ee_level, stress_index: round1(row.stress_index), stress_level: row.stress_level });
      } catch (e) {
        return err(422, e.message);
      }
    }

    if (action === "polls" && method === "GET") {
      // MAJ : plusieurs sondages ouverts, sans résultat ; on indique aussi l'état de l'évaluation et la borne des jours.
      return json(200, {
        epoch: epoch(session),
        evaluation_open: session.status === "open",
        days_per_quarter: session.days_per_quarter,
        polls: sessionPolls(db, session).filter(function (p) { return p.status === "open"; }).map(function (p) { return participantPoll(db, p); }),
      });
    }

    if (action === "screen-polls" && method === "GET") {
      // MAJ : route dédiée à l'écran salle (résultats des sondages projetés + comparaisons pré/post projetées).
      var tests = db.tests.filter(function (t) { return t.session_id === session.id && t.on_screen; }).map(function (t) {
        var pre = phasePolls(db, t.id, "pre");
        var post = phasePolls(db, t.id, "post");
        return {
          id: t.id, name: t.name, pre_status: phaseStatus(db, t.id, "pre"), post_status: phaseStatus(db, t.id, "post"),
          questions: pre.map(function (p, i) {
            var a = results(db, p);
            var b = results(db, post[i]);
            return { question: p.question, pre_respondents: a.respondents, post_respondents: b.respondents,
              options: a.options.map(function (o, j) { return { label: o.label, pre: o.pct, post: b.options[j].pct }; }) };
          }),
        };
      });
      return json(200, {
        polls: sessionPolls(db, session).filter(function (p) { return p.on_screen && p.kind === "sondage"; }).map(function (p) { return presentPoll(db, p); }),
        tests: tests,
      });
    }

    if (action === "poll" && parts[4] === "vote" && method === "POST") {
      var poll = pollById(db, parseInt(parts[3], 10));
      if (!poll || poll.session_id !== session.id) {
        return err(404, "Sondage inconnu");
      }
      // MAJ indépendance : le vote ne dépend que du statut du sondage, pas de celui de l'évaluation.
      if (poll.status !== "open") {
        return err(423, "Sondage ferme");
      }
      if (typeof body.voter_token !== "string" || !body.voter_token) {
        return err(422, "Jeton manquant");
      }
      var voter = "h:" + body.voter_token;
      if (db.votes.some(function (v) { return v.poll_id === poll.id && v.voter === voter; })) {
        return err(409, "Vous avez deja vote pour ce sondage");
      }
      var ids = body.option_ids;
      if (!Array.isArray(ids) || ids.some(function (id) { return !Number.isInteger(id); })) {
        return err(422, "Options invalides");
      }
      try {
        validateVote(poll.poll_type, ids, poll.options.map(function (o) { return o.id; }));
      } catch (e) {
        return err(422, e.message);
      }
      vote(db, voter, poll, ids);
      // MAJ : plus de résultats dans la réponse au vote.
      return json(200, { status: "ok" });
    }

    if (action === "stats" && method === "GET") {
      return json(200, computeStats(db, session));
    }

    if (action === "history" && method === "GET") {
      var snaps = db.snapshots.filter(function (x) { return x.session_id === session.id; }).slice(-30);
      if (!snaps.length) {
        return json(200, { masked: true });
      }
      var col = function (k) { return snaps.map(function (x) { return x[k]; }); };
      return json(200, { masked: false, ee_mean: col("ee_mean"), stress_mean: col("stress_mean"), sub_charge: col("sub_charge"), sub_support: col("sub_support"), sub_collab: col("sub_collab") });
    }
    return err(404, "Route inconnue");
  }

  function handleAdmin(db, method, parts, body, headers) {
    if ((headers["X-Admin-Pin"] || "") !== ADMIN_PIN) {
      return err(401, "PIN incorrect.");
    }
    var a = parts[1];
    var id = parseInt(parts[2], 10);

    if (a === "auth") {
      return json(200, { status: "ok" });
    }

    if (a === "sessions" && parts.length === 2) {
      if (method === "GET") {
        return json(200, db.sessions.slice().reverse().map(sessionToArray));
      }
      if (!body.name) {
        return err(422, "name requis");
      }
      var s = { id: nextId(db), code: "S" + (db.seq % 100000), name: body.name, status: "draft", salary_monthly: null,
        headcount_ref: 100, days_per_month: 22, days_per_quarter: 63, cost_factor: 1.0, reset_count: 0 };
      db.sessions.push(s);
      return json(201, sessionToArray(s));
    }

    if (a === "sessions") {
      var session = sessionById(db, id);
      if (!session) {
        return err(404, "Session inconnue");
      }
      var sub = parts[3];
      if (!sub && method === "PATCH") {
        var e = validateParams(body);
        if (e) {
          return err(422, e);
        }
        ["status", "salary_monthly", "headcount_ref", "days_per_month", "days_per_quarter", "cost_factor"].forEach(function (k) {
          if (k in body) {
            session[k] = body[k];
          }
        });
        return json(200, sessionToArray(session));
      }
      if (!sub && method === "DELETE") {
        if (session.status !== "closed") {
          return err(409, "Seule une session fermee peut etre supprimee");
        }
        db.sessions = db.sessions.filter(function (x) { return x.id !== session.id; });
        return json(200, { status: "supprime" });
      }
      if (sub === "reset") {
        db.participants = db.participants.filter(function (p) { return p.session_id !== session.id; });
        db.snapshots = db.snapshots.filter(function (p) { return p.session_id !== session.id; });
        var pollIds = sessionPolls(db, session).map(function (p) { return p.id; });
        db.votes = db.votes.filter(function (v) { return pollIds.indexOf(v.poll_id) === -1; });
        sessionPolls(db, session).forEach(function (p) { p.status = "draft"; p.on_screen = false; p.opened_at = null; });
        db.tests.forEach(function (t) { if (t.session_id === session.id) { t.on_screen = false; } });
        session.reset_count += 1;
        return json(200, { status: "reinitialise", epoch: epoch(session) });
      }
      if (sub === "emails") {
        return json(200, { pending: 0, abandoned: 0 });
      }
      if (sub === "simulated-participants") {
        if (session.status !== "open") {
          return err(423, "Session non ouverte");
        }
        if (body.epoch && body.epoch !== epoch(session)) {
          return json(409, { error: "Session reinitialisee entre-temps, repondant simule ignore", epoch: epoch(session) });
        }
        var row = simulateOne(db, session, rng(db.seq * 7919));
        return json(201, { id: row.id, ee_score: row.ee_score, stress_index: round1(row.stress_index) });
      }
      if (sub === "participants") {
        var list = submitted(db, session);
        return json(200, { n: list.length, participants: [] });
      }
      if (sub === "export.csv") {
        var lines = ["participant_id,ee_score,ee_level,stress_index,stress_level,abs_days,pres_days,efficiency_pct"];
        submitted(db, session).filter(function (p) { return !p.is_simulated; }).forEach(function (p) {
          lines.push([p.id, p.ee_score, p.ee_level, round1(p.stress_index), p.stress_level, p.abs_days, p.pres_days, p.efficiency_pct].join(","));
        });
        return { status: 200, body: lines.join("\n"), text: true };
      }
      if (sub === "polls" && method === "GET") {
        return json(200, sessionPolls(db, session).map(function (p) { return presentPoll(db, p); }));
      }
      if (sub === "polls" && method === "POST") {
        var cleaned;
        try {
          cleaned = validatePoll(body.question, body.options, body.poll_type || "unique");
        } catch (ex) {
          return err(422, ex.message);
        }
        // MAJ pré/post-test : usage « test » = la question est créée deux fois, à l'identique (pré + post).
        if (body.usage === "test") {
          var name = typeof body.test_name === "string" ? body.test_name.trim() : "";
          if (name.length < POLL.minTestName || name.length > POLL.maxTestName) {
            return err(422, "Le nom du test doit faire entre " + POLL.minTestName + " et " + POLL.maxTestName + " caracteres");
          }
          var test = db.tests.find(function (t) { return t.session_id === session.id && t.name.toLowerCase() === name.toLowerCase(); });
          if (test && (phaseStatus(db, test.id, "pre") !== "draft" || phaseStatus(db, test.id, "post") !== "draft")) {
            return err(409, "Ce test a deja ete ouvert : on ne peut plus lui ajouter de question (le pre-test et le post-test doivent rester identiques)");
          }
          if (!test) {
            test = { id: nextId(db), session_id: session.id, name: name, on_screen: false };
            db.tests.push(test);
          }
          addTestQuestion(db, session, test, cleaned[0], cleaned[1], body.poll_type || "unique");
          return json(201, { status: "ok", test_id: test.id });
        }
        var poll = createPollRow(db, session, cleaned[0], cleaned[1], body.poll_type || "unique");
        return json(201, presentPoll(db, poll));
      }
    }

    if (a === "polls") {
      var p = pollById(db, id);
      if (!p) {
        return err(404, "Sondage inconnu");
      }
      var act = parts[3];
      if (method === "DELETE") {
        var twins = p.pair_id ? db.polls.filter(function (x) { return x.pair_id === p.pair_id; }) : [p];
        if (db.votes.some(function (v) { return twins.some(function (t) { return t.id === v.poll_id; }); })) {
          return err(409, "Ce sondage a deja recu des votes, il ne peut plus etre supprime");
        }
        db.polls = db.polls.filter(function (x) { return twins.indexOf(x) === -1; });
        return json(200, { status: "supprime" });
      }
      if (act === "open") {
        // MAJ : plusieurs sondages ouverts à la fois (on ne ferme plus les autres),
        // et l'ouverture ne dépend plus du statut de l'évaluation.
        p.status = "open";
        p.opened_at = new Date().toISOString().slice(0, 19);
      } else if (act === "close") {
        p.status = "closed";
      } else if (act === "show" || act === "hide") {
        p.on_screen = act === "show";
      }
      return json(200, presentPoll(db, p));
    }

    if (a === "tests") {
      // MAJ : pilotage d'un pré/post-test entier.
      var t = db.tests.find(function (x) { return x.id === id; });
      if (!t) {
        return err(404, "Test inconnu");
      }
      if (method === "DELETE") {
        var all = db.polls.filter(function (x) { return x.test_id === t.id; });
        if (db.votes.some(function (v) { return all.some(function (x) { return x.id === v.poll_id; }); })) {
          return err(409, "Ce test a deja recu des reponses, il ne peut plus etre supprime");
        }
        db.polls = db.polls.filter(function (x) { return x.test_id !== t.id; });
        db.tests = db.tests.filter(function (x) { return x.id !== t.id; });
        return json(200, { status: "supprime" });
      }
      var phase = parts[3];
      if (phase === "show" || phase === "hide") {
        t.on_screen = phase === "show";
        return json(200, { status: "ok" });
      }
      if (phase !== "pre" && phase !== "post") {
        return err(404, "Route inconnue");
      }
      var other = phase === "pre" ? "post" : "pre";
      if (parts[4] === "open") {
        // Règle : pré-test et post-test d'un même test jamais ouverts ensemble (questions identiques).
        if (phaseStatus(db, t.id, other) === "open") {
          return err(422, "Cloturez d'abord le " + (other === "pre" ? "pre-test" : "post-test") + " de ce test");
        }
        phasePolls(db, t.id, phase).forEach(function (x) { x.status = "open"; });
      } else if (parts[4] === "close") {
        phasePolls(db, t.id, phase).forEach(function (x) { x.status = "closed"; });
      }
      return json(200, { status: "ok" });
    }
    return err(404, "Route inconnue");
  }

  /** Point d'entrée pur : utilisé par fetch ET par les tests (sur une base à part). */
  function handle(db, method, url, body, headers) {
    var path = url.replace(/^\/api\//, "").split("?")[0];
    var parts = path.split("/");
    body = body || {};
    headers = headers || {};
    if (parts[0] === "s") {
      return handlePublic(db, method, parts, body);
    }
    if (parts[0] === "admin") {
      return handleAdmin(db, method, parts, body, headers);
    }
    return err(404, "Route inconnue");
  }

  /* ---------------------------------------------------------------- stockage + fetch */

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch (e) {
      /* stockage indisponible : base neuve */
    }
    var db = seed();
    save(db);
    return db;
  }

  function save(db) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (e) {
      /* stockage indisponible : la maquette marche sans persistance */
    }
  }

  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function (input, options) {
    var url = typeof input === "string" ? input : input.url;
    if (url.indexOf("/api/") !== 0) {
      return realFetch(input, options);
    }
    options = options || {};
    var body = {};
    if (options.body) {
      try {
        body = JSON.parse(options.body);
      } catch (e) {
        return Promise.resolve(new Response(JSON.stringify({ error: "JSON invalide" }), { status: 422 }));
      }
    }
    var db = load();
    var out = handle(db, (options.method || "GET").toUpperCase(), url, body, options.headers || {});
    save(db);
    var payload = out.text ? out.body : JSON.stringify(out.body);
    return new Promise(function (resolve) {
      setTimeout(function () {
        resolve(new Response(payload, { status: out.status, headers: { "Content-Type": out.text ? "text/csv" : "application/json" } }));
      }, 60);
    });
  };

  window.MOCK_API = {
    handle: handle,
    seed: seed,
    load: load,
    save: save,
    reset: function () { save(seed()); },
    simulatePostTest: function () { var db = load(); simulatePostTest(db); save(db); },
    simulatePostTestOn: simulatePostTest,
    phasePolls: phasePolls,
    ADMIN_PIN: ADMIN_PIN,
    PARAM_RULES: PARAM_RULES,
  };
})();
