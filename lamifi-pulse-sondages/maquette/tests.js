/*
 * MAQUETTE — tests de cohérence des règles métier, sur une base fictive à part (la maquette n'est pas modifiée).
 * Lancement : <page>.html?tests=1 (console + encadré des Notes UX), ou agent-browser eval "JSON.stringify(PULSE_TESTS.run())".
 * Les noms de règles servent de spécification aux tests PHPUnit de l'application.
 */
(function () {
  "use strict";

  var API = window.MOCK_API;
  var T = [];
  function test(name, fn) { T.push({ name: name, fn: fn }); }
  function assert(cond, msg) { if (!cond) { throw new Error(msg || "assertion"); } }

  function ctx() {
    var db = API.seed();
    var session = db.sessions[0];
    return {
      db: db,
      session: session,
      pub: function (method, action, body) { return API.handle(db, method, "/api/s/" + session.code + "/" + action, body); },
      admin: function (method, path, body) { return API.handle(db, method, "/api/admin/" + path, body, { "X-Admin-Pin": API.ADMIN_PIN }); },
    };
  }
  function adminPolls(c) { return c.admin("GET", "sessions/" + c.session.id + "/polls").body; }
  function goodAnswers(extra) {
    return Object.assign({
      consent: true, token: "tok-test",
      responses: { EE1: 0, EE2: 2, EE3: 5, EE4: 6, EE5: 0, ST1: 1, ST2: 3, ST3: 5, ST4: 1, ST5: 3, ST6: 5 },
      impact: { im1: 3, im2: 0, im3: 100 }, email: null,
    }, extra || {});
  }

  /* ---- Pré-test / post-test ---- */

  test("pre_post_question_creee_a_l_identique", function () {
    var c = ctx();
    var r = c.admin("POST", "sessions/" + c.session.id + "/polls", { usage: "test", test_name: "Test demo", question: "Question une ?", options: ["A", "B", "C"], poll_type: "multiple" });
    assert(r.status === 201, JSON.stringify(r.body));
    var polls = adminPolls(c).filter(function (p) { return p.test_name === "Test demo"; });
    var pre = polls.filter(function (p) { return p.kind === "pre"; });
    var post = polls.filter(function (p) { return p.kind === "post"; });
    assert(pre.length === 1 && post.length === 1, "une question pre + une post");
    assert(pre[0].question === post[0].question && pre[0].poll_type === post[0].poll_type && pre[0].pair_id === post[0].pair_id, "identiques");
    assert(JSON.stringify(pre[0].options.map(function (o) { return o.label; })) === JSON.stringify(post[0].options.map(function (o) { return o.label; })), "memes options");
    assert(pre[0].id !== post[0].id, "votes separes");
  });

  test("pre_post_meme_nom_regroupe_les_questions", function () {
    var c = ctx();
    ["Q1 ?", "Q2 ?"].forEach(function (q) {
      c.admin("POST", "sessions/" + c.session.id + "/polls", { usage: "test", test_name: "Test demo", question: q, options: ["A", "B"], poll_type: "unique" });
    });
    c.admin("POST", "sessions/" + c.session.id + "/polls", { usage: "test", test_name: " test DEMO ", question: "Q3 ?", options: ["A", "B"], poll_type: "unique" });
    var testIds = adminPolls(c).filter(function (p) { return p.test_name === "Test demo"; }).map(function (p) { return p.test_id; });
    assert(testIds.length === 6 && new Set(testIds).size === 1, "un seul test (nom insensible a la casse et aux espaces)");
  });

  test("pre_post_pas_de_question_ajoutee_a_un_test_deja_ouvert", function () {
    var c = ctx();
    var r = c.admin("POST", "sessions/" + c.session.id + "/polls", { usage: "test", test_name: "Connaissances sur l'épuisement", question: "Nouvelle ?", options: ["A", "B"], poll_type: "unique" });
    assert(r.status === 409, "refus : pre et post doivent rester identiques");
  });

  test("pre_et_post_jamais_ouverts_ensemble", function () {
    var c = ctx();
    var testId = c.db.tests[0].id;
    assert(c.admin("POST", "tests/" + testId + "/post/open").status === 422, "post refuse tant que le pre est ouvert");
    c.admin("POST", "tests/" + testId + "/pre/close");
    assert(c.admin("POST", "tests/" + testId + "/post/open").status === 200, "post ouvert apres cloture du pre");
    assert(c.admin("POST", "tests/" + testId + "/pre/open").status === 422, "pre refuse tant que le post est ouvert");
  });

  test("comparaison_ecran_coherente_avec_les_resultats_console", function () {
    var c = ctx();
    API.simulatePostTestOn(c.db);
    c.admin("POST", "tests/" + c.db.tests[0].id + "/show");
    var screen = c.pub("GET", "screen-polls").body.tests[0];
    var polls = adminPolls(c);
    screen.questions.forEach(function (q, i) {
      var pre = polls.filter(function (p) { return p.kind === "pre"; })[i];
      var post = polls.filter(function (p) { return p.kind === "post"; })[i];
      assert(q.pre_respondents === pre.respondents && q.post_respondents === post.respondents, "effectifs");
      q.options.forEach(function (o, j) { assert(o.pre === pre.options[j].pct && o.post === post.options[j].pct, "option " + j); });
    });
    assert(screen.questions[0].pre_respondents === 14 && screen.questions[0].post_respondents === 12, "14 avant, 12 apres");
  });

  /* ---- Plusieurs sondages ouverts ---- */

  test("ouvrir_un_sondage_ne_ferme_pas_les_autres", function () {
    var c = ctx();
    var draft = adminPolls(c).filter(function (p) { return p.status === "draft" && p.kind === "sondage"; })[0];
    var openBefore = adminPolls(c).filter(function (p) { return p.status === "open"; }).length;
    c.admin("POST", "polls/" + draft.id + "/open");
    assert(adminPolls(c).filter(function (p) { return p.status === "open"; }).length === openBefore + 1);
    assert(c.pub("GET", "polls").body.polls.length === openBefore + 1, "le participant les voit tous");
  });

  /* ---- Indépendance évaluation / sondages ---- */

  test("evaluation_fermee_les_sondages_restent_utilisables", function () {
    var c = ctx();
    c.admin("PATCH", "sessions/" + c.session.id, { status: "closed" });
    var body = c.pub("GET", "polls").body;
    assert(body.evaluation_open === false && body.polls.length > 0, "sondages toujours listes");
    var p = body.polls[0];
    assert(c.pub("POST", "poll/" + p.id + "/vote", { voter_token: "x", option_ids: [p.options[0].id] }).status === 200, "vote accepte");
    assert(c.pub("POST", "submit", goodAnswers()).status === 423, "evaluation refusee");
  });

  test("sondage_ouvrable_evaluation_fermee", function () {
    var c = ctx();
    c.admin("PATCH", "sessions/" + c.session.id, { status: "closed" });
    var draft = adminPolls(c).filter(function (p) { return p.status === "draft" && p.kind === "sondage"; })[0];
    assert(c.admin("POST", "polls/" + draft.id + "/open").status === 200);
  });

  test("evaluation_sans_aucun_sondage", function () {
    var c = ctx();
    adminPolls(c).forEach(function (p) { c.admin("POST", "polls/" + p.id + "/close"); });
    var before = c.db.votes.length;
    assert(c.pub("POST", "submit", goodAnswers()).status === 201, "evaluation acceptee");
    assert(c.db.votes.length === before, "aucun vote cree");
  });

  /* ---- Aucun résultat côté participant ---- */

  test("participant_ne_recoit_aucun_resultat", function () {
    var c = ctx();
    var forbidden = /"(pct|votes|total_votes|respondents|on_screen)"/;
    var before = JSON.stringify(c.pub("GET", "polls").body);
    var p = c.pub("GET", "polls").body.polls[0];
    var voteBody = JSON.stringify(c.pub("POST", "poll/" + p.id + "/vote", { voter_token: "y", option_ids: [p.options[0].id] }).body);
    var after = JSON.stringify(c.pub("GET", "polls").body);
    assert(!forbidden.test(before) && !forbidden.test(after) && !forbidden.test(voteBody), "aucun champ de resultat");
  });

  test("participant_onglets_separes_sondages_et_tests", function () {
    var c = ctx();
    var polls = c.pub("GET", "polls").body.polls;
    assert(polls.every(function (p) { return ["sondage", "pre", "post"].indexOf(p.kind) !== -1; }), "type toujours fourni");
    var tests = polls.filter(function (p) { return p.kind !== "sondage"; });
    assert(tests.length === 3 && polls.length - tests.length === 2, "2 sondages / 3 questions de pre-test");
    assert(!(polls.some(function (p) { return p.kind === "pre"; }) && polls.some(function (p) { return p.kind === "post"; })), "jamais pre et post a la fois");
  });

  test("participant_ne_voit_que_les_sondages_ouverts", function () {
    var c = ctx();
    var visible = c.pub("GET", "polls").body.polls.map(function (p) { return p.id; });
    adminPolls(c).forEach(function (p) { assert((visible.indexOf(p.id) !== -1) === (p.status === "open"), "sondage " + p.id); });
  });

  test("ecran_salle_ne_montre_que_les_sondages_projetes", function () {
    var c = ctx();
    var shown = c.pub("GET", "screen-polls").body.polls.map(function (p) { return p.id; });
    adminPolls(c).filter(function (p) { return p.kind === "sondage"; }).forEach(function (p) {
      assert((shown.indexOf(p.id) !== -1) === p.on_screen, "sondage " + p.id);
    });
  });

  /* ---- Votes ---- */

  test("un_vote_par_participant_et_par_sondage", function () {
    var c = ctx();
    var p = c.pub("GET", "polls").body.polls[0];
    assert(c.pub("POST", "poll/" + p.id + "/vote", { voter_token: "z", option_ids: [p.options[0].id] }).status === 200);
    assert(c.pub("POST", "poll/" + p.id + "/vote", { voter_token: "z", option_ids: [p.options[1].id] }).status === 409);
  });

  test("vote_refuse_sur_sondage_brouillon_ou_cloture", function () {
    var c = ctx();
    var draft = adminPolls(c).filter(function (p) { return p.status === "draft"; })[0];
    assert(c.pub("POST", "poll/" + draft.id + "/vote", { voter_token: "a", option_ids: [draft.options[0].id] }).status === 423);
  });

  test("pourcentages_somment_a_100", function () {
    var c = ctx();
    adminPolls(c).forEach(function (p) {
      var sum = p.options.reduce(function (s, o) { return s + o.pct; }, 0);
      assert(p.total_votes === 0 ? sum === 0 : sum === 100, "sondage " + p.id);
    });
  });

  /* ---- Contraintes ---- */

  test("IM_bornes_par_le_parametre_de_session", function () {
    var c = ctx();
    c.admin("PATCH", "sessions/" + c.session.id, { days_per_quarter: 60 });
    assert(c.pub("POST", "submit", goodAnswers({ impact: { im1: 61, im2: 0, im3: 100 } })).status === 422, "61 > 60");
    assert(c.pub("POST", "submit", goodAnswers({ impact: { im1: 60, im2: 1, im3: 50 } })).status === 422, "IM1 + IM2 > 60");
    assert(c.pub("POST", "submit", goodAnswers({ impact: { im1: 50, im2: 10, im3: 50 } })).status === 201, "valide");
    assert(c.pub("GET", "polls").body.days_per_quarter === 60, "borne transmise au participant");
  });

  test("email_verifie", function () {
    var c = ctx();
    assert(c.pub("POST", "submit", goodAnswers({ email: "prenom@" })).status === 422);
    assert(c.pub("POST", "submit", goodAnswers({ email: "a".repeat(250) + "@exemple.test" })).status === 422, "trop long");
    assert(c.pub("POST", "submit", goodAnswers({ email: "prenom@exemple.test" })).status === 201);
  });

  test("parametres_de_session_bornes", function () {
    var c = ctx();
    var id = c.session.id;
    [{ headcount_ref: 0 }, { days_per_month: 40 }, { days_per_quarter: 93 }, { cost_factor: 2.55 }, { salary_monthly: -1 }, { headcount_ref: 2.5 }]
      .forEach(function (bad) { assert(c.admin("PATCH", "sessions/" + id, bad).status === 422, JSON.stringify(bad)); });
    assert(c.admin("PATCH", "sessions/" + id, { salary_monthly: null, cost_factor: 1.5 }).status === 200, "valide");
  });

  test("creation_sondage_contraintes", function () {
    var c = ctx();
    var url = "sessions/" + c.session.id + "/polls";
    assert(c.admin("POST", url, { question: "", options: ["A", "B"], poll_type: "unique" }).status === 422, "question vide");
    assert(c.admin("POST", url, { question: "Q ?", options: ["A"], poll_type: "unique" }).status === 422, "1 option");
    assert(c.admin("POST", url, { question: "Q ?", options: ["Oui", "oui"], poll_type: "unique" }).status === 422, "doublon");
    assert(c.admin("POST", url, { usage: "test", test_name: "ab", question: "Q ?", options: ["A", "B"], poll_type: "unique" }).status === 422, "nom de test trop court");
  });

  test("suppression_impossible_apres_reponses", function () {
    var c = ctx();
    var voted = adminPolls(c).filter(function (p) { return p.total_votes > 0; })[0];
    assert(c.admin("DELETE", "polls/" + voted.id).status === 409);
    assert(c.admin("DELETE", "tests/" + c.db.tests[0].id).status === 409, "test avec reponses");
  });

  test("donnees_fictives_reproductibles", function () {
    assert(JSON.stringify(API.seed()) === JSON.stringify(API.seed()));
  });

  function run() {
    var results = T.map(function (t) {
      try { t.fn(); return { name: t.name, ok: true }; } catch (e) { return { name: t.name, ok: false, error: e.message }; }
    });
    var ko = results.filter(function (r) { return !r.ok; });
    results.forEach(function (r) { if (r.ok) { console.log("OK  " + r.name); } else { console.error("KO  " + r.name + " — " + r.error); } });
    console.log("Tests : " + (results.length - ko.length) + " OK / " + ko.length + " KO");
    var box = document.getElementById("tests-box");
    if (box) {
      box.innerHTML = '<div class="tests-result ' + (ko.length ? "ko" : "ok") + '">Tests : ' + (results.length - ko.length) + " OK / " + ko.length + " KO" +
        "<details><summary>Détail</summary><ul>" + results.map(function (r) { return "<li>" + (r.ok ? "✓ " : "✗ ") + r.name + (r.ok ? "" : " — " + r.error) + "</li>"; }).join("") + "</ul></details></div>";
    }
    return { ok: results.length - ko.length, ko: ko.length, failures: ko };
  }

  window.PULSE_TESTS = { run: run };
  if (/[?&]tests=1/.test(location.search)) {
    run();
  }
})();
