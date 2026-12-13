(function () {
  "use strict";

  var ICON_BACK =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M19 12H5M12 19l-7-7 7-7"/></svg>';

  var EE_SCALE = [
    [0, "Jamais"],
    [2, "Rarement (quelques fois par an ou par mois)"],
    [5, "Souvent (quelques fois par semaine)"],
    [6, "Très souvent (chaque jour ou presque)"],
  ];

  var ST_SCALE = [
    [1, "Pas d'accord"],
    [3, "Ni l'un ni l'autre"],
    [5, "D'accord"],
  ];

  // MAJ 13/12/2026 contraintes : la borne des jours vient du parametre de session
  // (days_per_quarter), comme cote serveur (Questionnaire::validateIm). Avant : 63 ecrit en dur.
  var rootEl = document.getElementById("app");
  var daysPerQuarter = parseInt(rootEl.dataset.daysPerQuarter, 10) || 63;
  var EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  var EMAIL_MAX_LENGTH = 254;

  var QUESTIONS = [
    { code: "EE1", text: "Je me sens vidé(e) émotionnellement par mon travail", type: "scale", scale: EE_SCALE },
    { code: "EE2", text: "Je me sens épuisé(e) en fin de journée de travail", type: "scale", scale: EE_SCALE },
    { code: "EE3", text: "Le matin, je me sens fatigué(e) à l'idée d'aller travailler", type: "scale", scale: EE_SCALE },
    { code: "EE4", text: "Mon travail me demande un effort qui me pèse de plus en plus", type: "scale", scale: EE_SCALE },
    { code: "EE5", text: "J'ai l'impression d'être à bout", type: "scale", scale: EE_SCALE },
    { code: "ST1", text: "Je prends régulièrement du retard dans mon travail", type: "scale", scale: ST_SCALE },
    { code: "ST2", text: "Je travaille à une cadence élevée tout au long de la journée", type: "scale", scale: ST_SCALE },
    { code: "ST3", text: "Je reçois l'aide et le soutien de mon responsable quand j'en ai besoin", type: "scale", scale: ST_SCALE },
    { code: "ST4", text: "Mon travail est reconnu à sa juste valeur", type: "scale", scale: ST_SCALE },
    { code: "ST5", text: "La coopération entre collègues est bonne dans mon équipe", type: "scale", scale: ST_SCALE },
    { code: "ST6", text: "Je peux compter sur l'aide et l'écoute de mes collègues", type: "scale", scale: ST_SCALE },
    {
      code: "IM1",
      text: function () {
        return "Sur les 3 derniers mois (" + daysPerQuarter + " jours ouvrés), combien de jours avez-vous été absent(e) du travail pour cause de fatigue, de stress ou de santé ?";
      },
      type: "number",
      min: 0,
      max: function () {
        return daysPerQuarter;
      },
    },
    {
      code: "IM2",
      text: "Combien de jours êtes-vous venu(e) travailler alors que vous vous sentiez trop fatigué(e) ou mal pour être efficace ?",
      type: "number",
      min: 0,
      max: function (answers) {
        return daysPerQuarter - (answers.IM1 || 0);
      },
    },
    {
      code: "IM3",
      text: "Ces jours-là, à combien estimez-vous votre efficacité par rapport à un jour normal ?",
      type: "slider",
      min: 0,
      max: 100,
      step: 10,
      skipWhen: function (answers) {
        return !answers.IM2;
      },
      skipValue: 100,
    },
  ];

  var LEVEL_LABELS = { faible: "Faible", modere: "Modéré", eleve: "Élevé" };

  var root = document.getElementById("app");
  var code = root.dataset.sessionCode;
  var honeypotField = root.dataset.honeypotField;
  var storageKey = "lamifi_submitted_" + code;

  var pollPanel = document.getElementById("poll-panel");
  var pollView = document.getElementById("poll-view");
  var pollEmpty = document.getElementById("poll-empty");
  var pollLiveDot = document.getElementById("poll-live-dot");
  var testLiveDot = document.getElementById("test-live-dot");
  var testTabLabel = document.getElementById("test-tab-label");
  var viewTabs = document.querySelectorAll(".view-tabs__tab");
  var voterTokenKey = "lamifi_poll_voter_" + code;
  var myVotesKey = "lamifi_poll_votes_" + code;
  var myVotes = JSON.parse(localStorage.getItem(myVotesKey) || "{}");
  var epochKey = "lamifi_epoch_" + code;

  // MAJ 13/12/2026 independance : l'evaluation a son propre statut ; fermee, elle ne bloque plus les sondages.
  var evaluationOpen = root.dataset.evaluationOpen !== "0";

  var answers = {};
  var steps = ["consent"].concat(
    QUESTIONS.filter(function (q) {
      return !q.skipWhen;
    }).map(function (q) {
      return q.code;
    })
  );
  // IM3 est insere conditionnellement juste apres IM2, au moment du rendu.
  steps.push("email", "confirm");
  var stepIndex = 0;

  function visibleQuestionCodes() {
    return QUESTIONS.filter(function (q) {
      return !q.skipWhen || !q.skipWhen(answers);
    }).map(function (q) {
      return q.code;
    });
  }

  function currentFlow() {
    return ["consent"].concat(visibleQuestionCodes(), ["email", "confirm"]);
  }

  function applySkipDefaults() {
    QUESTIONS.forEach(function (q) {
      if (q.skipWhen && q.skipValue != null && q.skipWhen(answers)) {
        answers[q.code] = q.skipValue;
      }
    });
  }

  function render() {
    if (!evaluationOpen && !localStorage.getItem(storageKey)) {
      renderEvaluationClosed();
      return;
    }
    applySkipDefaults();
    var flow = currentFlow();
    if (stepIndex >= flow.length) {
      stepIndex = flow.length - 1;
    }
    var step = flow[stepIndex];
    var progressPct = Math.round((stepIndex / (flow.length - 1)) * 100);

    var html = '<div class="progress"><div class="progress__bar" style="width:' + progressPct + '%"></div></div>';

    if (step === "consent") {
      html += renderConsent();
    } else if (step === "email") {
      html += renderEmail();
    } else if (step === "confirm") {
      html += renderConfirmPlaceholder();
    } else {
      html += renderQuestion(step);
    }

    root.innerHTML = html;
    attachHandlers(step, flow);
  }

  // MAJ 13/12/2026 independance : message dans l'onglet Evaluation, les sondages restent accessibles.
  function renderEvaluationClosed() {
    root.innerHTML =
      '<div class="closed-message">' +
      "<h1>Évaluation fermée</h1>" +
      "<p>Le mini-bilan n'est pas ouvert pour le moment. Merci de réessayer plus tard.</p>" +
      '<p><a href="#sondage">Les sondages restent accessibles dans l\'onglet Sondages.</a></p>' +
      "</div>";
  }

  function renderConsent() {
    return (
      "<h1>Mini-bilan LAMIFI</h1>" +
      "<p>14 questions rapides sur votre ressenti au travail. Vos réponses sont anonymes : " +
      "aucun nom, aucun identifiant d'entreprise n'est collecté. L'email est facultatif.</p>" +
      '<p class="disclaimer">Outil de sensibilisation, jamais un diagnostic.</p>' +
      '<div class="actions"><button class="primary" id="btn-consent">Je commence</button></div>'
    );
  }

  function renderQuestion(code_) {
    var question = QUESTIONS.filter(function (q) {
      return q.code === code_;
    })[0];
    var body = "";

    if (question.type === "scale") {
      body =
        '<div class="options">' +
        question.scale
          .map(function (pair) {
            var checked = answers[code_] === pair[0] ? "checked" : "";
            return (
              '<label><input type="radio" name="q" value="' +
              pair[0] +
              '" ' +
              checked +
              '><span class="option-text">' +
              pair[1] +
              "</span></label>"
            );
          })
          .join("") +
        "</div>";
    } else if (question.type === "number") {
      var max = typeof question.max === "function" ? question.max(answers) : question.max;
      // MAJ 13/12/2026 contraintes : entier seulement, bornes affichees, message d'erreur precis.
      body =
        '<input type="number" id="q-input" inputmode="numeric" step="1" min="' +
        question.min +
        '" max="' +
        max +
        '" value="' +
        (answers[code_] != null ? answers[code_] : "") +
        '" aria-describedby="q-hint q-error">' +
        '<p class="field-hint" id="q-hint">Nombre entier de ' + question.min + " à " + max + " jours" +
        (code_ === "IM2" ? " (" + daysPerQuarter + " jours ouvrés moins vos " + (answers.IM1 || 0) + " jours d'absence)" : "") +
        ".</p>" +
        '<p class="field-error" id="q-error" role="alert" hidden></p>';
    } else if (question.type === "slider") {
      var value = answers[code_] != null ? answers[code_] : 50;
      body =
        '<input type="range" id="q-input" min="' +
        question.min +
        '" max="' +
        question.max +
        '" step="' +
        question.step +
        '" value="' +
        value +
        '">' +
        '<div class="slider-value" id="slider-value">' +
        value +
        " %</div>";
    }

    return (
      '<div class="question"><h2>' +
      (typeof question.text === "function" ? question.text() : question.text) +
      "</h2>" +
      body +
      "</div>" +
      '<div class="actions">' +
      '<button class="secondary" id="btn-back">' +
      ICON_BACK +
      "Retour</button>" +
      '<button class="primary" id="btn-next" disabled>Suivant</button>' +
      "</div>"
    );
  }

  function renderEmail() {
    return (
      "<h2>Recevoir mon résultat par email (facultatif)</h2>" +
      '<input type="email" id="q-input" maxlength="' + EMAIL_MAX_LENGTH + '" autocomplete="email" placeholder="vous@exemple.com" value="' +
      (answers.email || "") +
      '" aria-describedby="q-error">' +
      '<p class="field-error" id="q-error" role="alert" hidden></p>' +
      '<div class="actions">' +
      '<button class="secondary" id="btn-back">' +
      ICON_BACK +
      "Retour</button>" +
      '<button class="primary" id="btn-submit">Valider</button>' +
      "</div>"
    );
  }

  function renderConfirmPlaceholder() {
    return "<h1>Envoi en cours...</h1>";
  }

  function renderResult(result) {
    var emailNote = answers.email
      ? "<p>Un email avec votre résultat vous sera envoyé.</p>"
      : "";
    root.innerHTML =
      "<h1>Merci pour votre participation</h1>" +
      '<dl class="summary">' +
      "<dt>Épuisement émotionnel</dt><dd>" +
      LEVEL_LABELS[result.ee_level] +
      "</dd>" +
      "<dt>Stress institutionnel</dt><dd>" +
      LEVEL_LABELS[result.stress_level] +
      "</dd>" +
      "</dl>" +
      emailNote +
      '<p class="disclaimer">Outil de sensibilisation, jamais un diagnostic.</p>';
  }

  function renderAlreadySubmitted(stored) {
    renderResult(stored);
  }

  function renderError(message) {
    root.innerHTML =
      '<div class="error-banner">' +
      message +
      "</div>" +
      '<div class="actions"><button class="primary" id="btn-retry">Réessayer</button></div>';
    var retry = document.getElementById("btn-retry");
    if (retry) {
      retry.addEventListener("click", function () {
        stepIndex = currentFlow().length - 2;
        render();
      });
    }
  }

  function attachHandlers(step, flow) {
    var backBtn = document.getElementById("btn-back");
    if (backBtn) {
      backBtn.addEventListener("click", function () {
        stepIndex -= 1;
        render();
      });
    }

    if (step === "consent") {
      document.getElementById("btn-consent").addEventListener("click", function () {
        stepIndex += 1;
        render();
      });
      return;
    }

    if (step === "email") {
      // MAJ 13/12/2026 contraintes : format verifie (meme regle que le serveur), envoi bloque si invalide.
      var emailInput = document.getElementById("q-input");
      var emailError = document.getElementById("q-error");
      var submitBtn = document.getElementById("btn-submit");
      var checkEmail = function (showMessage) {
        var message = emailProblem(answers.email || "");
        submitBtn.disabled = message !== null;
        emailError.hidden = !(message && showMessage);
        emailError.textContent = message || "";
        emailInput.setAttribute("aria-invalid", message && showMessage ? "true" : "false");
      };
      emailInput.addEventListener("input", function () {
        answers.email = emailInput.value.trim();
        checkEmail(!emailError.hidden);
      });
      emailInput.addEventListener("blur", function () {
        checkEmail(true);
      });
      checkEmail(answers.email ? true : false);
      submitBtn.addEventListener("click", submit);
      return;
    }

    if (step === "confirm") {
      return;
    }

    var question = QUESTIONS.filter(function (q) {
      return q.code === step;
    })[0];
    var nextBtn = document.getElementById("btn-next");

    function setAnswer(value) {
      answers[step] = value;
      nextBtn.disabled = false;
    }

    if (question.type === "scale") {
      if (answers[step] != null) {
        nextBtn.disabled = false;
      }
      var radios = root.querySelectorAll('input[name="q"]');
      radios.forEach(function (radio) {
        radio.addEventListener("change", function () {
          setAnswer(parseInt(radio.value, 10));
        });
      });
    } else if (question.type === "number") {
      var numberInput = document.getElementById("q-input");
      var numberError = document.getElementById("q-error");
      var numberMax = typeof question.max === "function" ? question.max(answers) : question.max;
      var checkNumber = function () {
        // input type=number renvoie "" pour une saisie non numerique : on le signale aussi.
        var raw = numberInput.validity && numberInput.validity.badInput ? "x" : numberInput.value.trim();
        var message = numberProblem(raw, question.min, numberMax);
        numberError.hidden = !message;
        numberError.textContent = message || "";
        numberInput.setAttribute("aria-invalid", message ? "true" : "false");
        if (message === null) {
          setAnswer(parseInt(raw, 10));
        } else {
          delete answers[step];
          nextBtn.disabled = true;
        }
      };
      numberInput.addEventListener("input", checkNumber);
      // Valeur deja saisie (retour arriere) : revalidee, ex. IM2 devenu trop grand apres une hausse d'IM1.
      if (numberInput.value !== "") {
        checkNumber();
      }
    } else if (question.type === "slider") {
      var sliderInput = document.getElementById("q-input");
      var display = document.getElementById("slider-value");
      setAnswer(parseInt(sliderInput.value, 10));
      sliderInput.addEventListener("input", function () {
        display.textContent = sliderInput.value + " %";
        setAnswer(parseInt(sliderInput.value, 10));
      });
    }

    nextBtn.addEventListener("click", function () {
      if (question.skipValue != null) {
        answers[step] = question.skipValue;
      }
      stepIndex += 1;
      render();
    });
  }

  function emailProblem(value) {
    if (value === "") {
      return null;
    }
    if (value.length > EMAIL_MAX_LENGTH) {
      return "Adresse trop longue (" + EMAIL_MAX_LENGTH + " caractères maximum).";
    }
    if (!EMAIL_PATTERN.test(value)) {
      return "Adresse invalide (exemple : prenom@exemple.com). Laissez vide pour ne rien recevoir.";
    }
    return null;
  }

  // MAJ 13/12/2026 contraintes : entier strict entre min et max (pas de virgule, de signe ni de lettre).
  function numberProblem(raw, min, max) {
    if (raw === "") {
      return "";
    }
    if (!/^\d+$/.test(raw)) {
      return "Indiquez un nombre entier de jours (sans virgule ni signe).";
    }
    var value = parseInt(raw, 10);
    if (value < min || value > max) {
      return "Indiquez un nombre entre " + min + " et " + max + ".";
    }
    return null;
  }

  function buildToken() {
    if (window.crypto && window.crypto.randomUUID) {
      return window.crypto.randomUUID();
    }
    return "tok-" + Date.now() + "-" + Math.random().toString(16).slice(2);
  }

  function getVoterToken() {
    var token = localStorage.getItem(voterTokenKey);
    if (!token) {
      token = buildToken();
      localStorage.setItem(voterTokenKey, token);
    }
    return token;
  }

  function escapeHtml(text) {
    var div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  var pendingSelections = {};

  // Meme lien pour les deux espaces : #sondage affiche le sondage, sinon l'evaluation.
  function currentView() {
    if (window.location.hash === "#sondage") {
      return "sondage";
    }
    if (window.location.hash === "#test") {
      return "test";
    }
    if (window.location.hash === "#evaluation") {
      return "evaluation";
    }
    // MAJ 13/12/2026 : sans choix explicite, evaluation fermee => on ouvre directement les sondages.
    return evaluationOpen || localStorage.getItem(storageKey) ? "evaluation" : "sondage";
  }

  function showView() {
    var view = currentView();
    root.hidden = view !== "evaluation";
    // MAJ 13/12/2026 : la meme zone affiche soit les sondages en direct, soit le pre/post-test.
    pollView.hidden = view === "evaluation";
    viewTabs.forEach(function (tab) {
      var isActive = tab.dataset.view === view;
      tab.classList.toggle("is-active", isActive);
      tab.setAttribute("aria-current", isActive ? "page" : "false");
    });
    if (view !== "evaluation") {
      renderPolls(currentPolls);
    }
  }

  function isTestPoll(poll) {
    return poll.kind === "pre" || poll.kind === "post";
  }

  var POLL_EMPTY_MESSAGES = {
    sondage: "Aucun sondage en cours. Le prochain apparaîtra ici automatiquement dès que l'animateur le lancera.",
    test: "Aucun pré-test ou post-test en cours. Il apparaîtra ici automatiquement dès que l'animateur l'ouvrira.",
  };

  window.addEventListener("hashchange", showView);

  // MAJ 13/12/2026 : plusieurs sondages ouverts empiles (avant : un seul), et AUCUN resultat
  // affiche (ni pourcentage, ni barre) : le serveur ne les envoie d'ailleurs plus au participant.
  var POLL_KIND_LABELS = { sondage: "Sondage en direct", pre: "Pré-test", post: "Post-test" };

  function renderPollCard(poll) {
    var mySelection = myVotes[poll.id] || [];
    var hasVoted = mySelection.length > 0;
    var isMultiple = poll.poll_type === "multiple";
    var pending = pendingSelections[poll.id] || [];
    var inputType = isMultiple ? "checkbox" : "radio";

    var optionsHtml = poll.options
      .map(function (option) {
        var checked = hasVoted
          ? mySelection.indexOf(option.id) !== -1
          : pending.indexOf(option.id) !== -1;
        return (
          '<label class="' +
          (checked ? "is-selected " : "") +
          (hasVoted ? "is-locked" : "") +
          '"><input type="' +
          inputType +
          '" name="poll-' +
          poll.id +
          '-option" value="' +
          option.id +
          '"' +
          (checked ? " checked" : "") +
          (hasVoted ? " disabled" : "") +
          "><span>" +
          escapeHtml(option.label) +
          "</span></label>"
        );
      })
      .join("");

    var actionHtml = "";
    if (hasVoted) {
      actionHtml = '<p class="poll-panel__locked">✓ Votre réponse est enregistrée, elle ne peut plus être modifiée.</p>';
    } else if (isMultiple) {
      actionHtml =
        '<button type="button" class="primary poll-panel__submit" data-submit="' +
        poll.id +
        '"' +
        (pending.length === 0 ? " disabled" : "") +
        ">Valider mes choix</button>";
    }

    var badge = POLL_KIND_LABELS[poll.kind] || POLL_KIND_LABELS.sondage;
    if (poll.kind === "pre" || poll.kind === "post") {
      badge += " · " + escapeHtml(poll.test_name) + " · question " + (poll.position + 1) + "/" + poll.test_size;
    }

    return (
      '<article class="poll-panel' +
      (hasVoted ? " poll-panel--done" : "") +
      '" data-poll-id="' +
      poll.id +
      '">' +
      '<p class="poll-panel__badge">' +
      badge +
      "</p>" +
      '<h2 class="poll-panel__question">' +
      escapeHtml(poll.question) +
      "</h2>" +
      '<div class="options">' +
      optionsHtml +
      "</div>" +
      actionHtml +
      "</article>"
    );
  }

  function renderPolls(allPolls) {
    // MAJ 13/12/2026 : onglet Sondages = sondages en direct ; onglet Pre/Post-test = questions de test.
    var view = currentView();
    var polls = allPolls.filter(function (poll) {
      return view === "test" ? isTestPoll(poll) : !isTestPoll(poll);
    });
    updatePollBadge();
    if (!polls.length) {
      pollPanel.hidden = true;
      pollPanel.innerHTML = "";
      pollEmpty.hidden = false;
      pollEmpty.textContent = POLL_EMPTY_MESSAGES[view === "test" ? "test" : "sondage"];
      return;
    }
    // Non repondus d'abord, puis deja repondus (dans l'ordre de creation).
    var ordered = polls
      .filter(function (poll) {
        return !(myVotes[poll.id] || []).length;
      })
      .concat(
        polls.filter(function (poll) {
          return (myVotes[poll.id] || []).length > 0;
        })
      );
    pollPanel.hidden = false;
    pollEmpty.hidden = true;
    pollPanel.innerHTML = ordered.map(renderPollCard).join("");

    ordered.forEach(function (poll) {
      if ((myVotes[poll.id] || []).length) {
        return;
      }
      var card = pollPanel.querySelector('[data-poll-id="' + poll.id + '"]');
      card.querySelectorAll("input").forEach(function (input) {
        input.addEventListener("change", function () {
          var optionId = parseInt(input.value, 10);
          if (poll.poll_type === "multiple") {
            togglePending(poll.id, optionId);
            renderPolls(currentPolls);
            var again = pollPanel.querySelector('input[name="poll-' + poll.id + '-option"][value="' + optionId + '"]');
            if (again) {
              again.focus();
            }
          } else {
            castVote(poll, [optionId]);
          }
        });
      });
      var submitBtn = card.querySelector("[data-submit]");
      if (submitBtn) {
        submitBtn.addEventListener("click", function () {
          castVote(poll, pendingSelections[poll.id] || []);
        });
      }
    });
    updatePollBadge();
  }

  // Pastille de l'onglet : nombre de questions ouvertes sans reponse (avant : simple point rouge).
  function updatePollBadge() {
    var unanswered = currentPolls.filter(function (poll) {
      return !(myVotes[poll.id] || []).length;
    });
    setDot(pollLiveDot, unanswered.filter(function (poll) { return !isTestPoll(poll); }).length);
    setDot(testLiveDot, unanswered.filter(isTestPoll).length);
    // Pre-test et post-test ne sont jamais ouverts ensemble : l'onglet prend le nom de la phase ouverte.
    var postOpen = currentPolls.some(function (poll) { return poll.kind === "post"; });
    testTabLabel.textContent = postOpen ? "Post-test" : "Pré-test";
  }

  function setDot(dot, todo) {
    dot.hidden = todo === 0;
    dot.textContent = todo > 0 ? String(todo) : "";
    dot.setAttribute("aria-label", todo + " question(s) sans réponse");
  }

  function togglePending(pollId, optionId) {
    var current = pendingSelections[pollId] || [];
    var index = current.indexOf(optionId);
    pendingSelections[pollId] =
      index === -1
        ? current.concat([optionId])
        : current.filter(function (id) {
            return id !== optionId;
          });
  }

  function castVote(poll, optionIds) {
    myVotes[poll.id] = optionIds;
    localStorage.setItem(myVotesKey, JSON.stringify(myVotes));
    renderPolls(currentPolls);

    fetch("/api/s/" + code + "/poll/" + poll.id + "/vote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voter_token: getVoterToken(), option_ids: optionIds }),
    }).then(function (response) {
      // MAJ 13/12/2026 : la reponse au vote ne contient plus de resultat. En cas de refus
      // (sondage ferme entre-temps), on retire le vote memorise pour ne pas afficher « enregistre ».
      if (!response.ok && response.status !== 409) {
        delete myVotes[poll.id];
        localStorage.setItem(myVotesKey, JSON.stringify(myVotes));
        lastPollSnapshot = null;
        renderPolls(currentPolls);
      }
    });
  }

  function applyPolls(polls) {
    var open = polls.filter(function (poll) {
      return poll.status === "open";
    });
    var snapshot = JSON.stringify(open);
    if (snapshot === lastPollSnapshot) {
      return;
    }
    lastPollSnapshot = snapshot;
    currentPolls = open;
    renderPolls(open);
  }

  var lastPollSnapshot = null;
  var currentPolls = [];

  // L'epoch change a chaque reinitialisation de la session par l'animateur : la reponse
  // et les votes memorises dans ce navigateur n'existent alors plus cote serveur, on les
  // oublie pour permettre de repasser le questionnaire et de revoter.
  function syncEpoch(currentEpoch) {
    if (!currentEpoch) {
      return;
    }
    var knownEpoch = localStorage.getItem(epochKey);
    localStorage.setItem(epochKey, currentEpoch);
    if (!knownEpoch || knownEpoch === currentEpoch) {
      return;
    }

    var hadSubmitted = localStorage.getItem(storageKey) !== null;
    localStorage.removeItem(storageKey);
    localStorage.removeItem(myVotesKey);
    myVotes = {};
    pendingSelections = {};
    lastPollSnapshot = null;

    if (hadSubmitted) {
      answers = {};
      stepIndex = 0;
      render();
    }
  }

  // MAJ 13/12/2026 : statut de l'evaluation et borne des jours relus a chaque cycle (l'animateur
  // peut ouvrir / fermer l'evaluation sans toucher aux sondages).
  function syncEvaluation(body) {
    if (typeof body.days_per_quarter === "number") {
      daysPerQuarter = body.days_per_quarter;
    }
    if (typeof body.evaluation_open !== "boolean" || body.evaluation_open === evaluationOpen) {
      return;
    }
    var wasClosed = !evaluationOpen;
    evaluationOpen = body.evaluation_open;
    // On ne coupe pas un questionnaire en cours : seul l'ecran d'accueil (ou le message ferme) est redessine.
    if (wasClosed || stepIndex === 0) {
      stepIndex = 0;
      if (localStorage.getItem(storageKey)) {
        return;
      }
      render();
    }
  }

  function loadPolls() {
    return fetch("/api/s/" + code + "/polls")
      .then(function (response) {
        return response.json();
      })
      .then(function (body) {
        syncEpoch(body.epoch);
        syncEvaluation(body);
        applyPolls(body.polls);
      });
  }

  // Sondage ouvert interroge toutes les 3 s ; le cycle suivant n'est programme qu'une
  // fois le precedent termine (jamais deux requetes en parallele).
  function startPolling(task, intervalMs) {
    function cycle() {
      task()
        .catch(function () {
          // Erreur reseau ponctuelle : on reessaie au cycle suivant.
        })
        .then(function () {
          setTimeout(cycle, intervalMs);
        });
    }
    cycle();
  }

  function submit() {
    render();
    root.innerHTML = "<h1>Envoi en cours...</h1>";

    var responses = {};
    QUESTIONS.forEach(function (q) {
      if (q.code.indexOf("IM") !== 0) {
        responses[q.code] = answers[q.code];
      }
    });

    var payload = {
      consent: true,
      token: buildToken(),
      responses: responses,
      impact: { im1: answers.IM1, im2: answers.IM2, im3: answers.IM3 },
      email: answers.email || null,
    };
    payload[honeypotField] = "";

    fetch("/api/s/" + code + "/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
      .then(function (response) {
        if (response.status === 201) {
          return response.json().then(function (result) {
            localStorage.setItem(storageKey, JSON.stringify(result));
            renderResult(result);
          });
        }
        if (response.status === 409) {
          renderError("Ce navigateur a déjà envoyé une réponse pour cette session.");
          return;
        }
        if (response.status === 423) {
          renderError("La collecte n'est plus ouverte pour cette session.");
          return;
        }
        if (response.status === 429) {
          renderError("Trop de tentatives, merci de réessayer dans une minute.");
          return;
        }
        renderError("Une erreur est survenue, merci de réessayer.");
      })
      .catch(function () {
        renderError("Connexion impossible, merci de réessayer.");
      });
  }

  showView();

  syncEpoch(root.dataset.sessionEpoch);
  var stored = localStorage.getItem(storageKey);
  if (stored) {
    renderAlreadySubmitted(JSON.parse(stored));
  } else {
    render();
  }

  startPolling(loadPolls, 3000);
})();
