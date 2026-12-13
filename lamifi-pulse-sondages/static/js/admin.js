(function () {
  "use strict";

  var PIN_KEY = "lamifi_admin_pin";
  var SESSION_KEY = "lamifi_admin_active_session";

  var pinGate = document.getElementById("pin-gate");
  var pinInput = document.getElementById("pin-input");
  var pinError = document.getElementById("pin-error");
  var consoleEl = document.getElementById("console");
  var createSection = document.getElementById("create-session");
  var sessionListSection = document.getElementById("session-list");
  var sessionListItems = document.getElementById("session-list-items");
  var sessionPanel = document.getElementById("session-panel");

  var fieldName = document.getElementById("field-name");
  var sessionCodeEl = document.getElementById("session-code");
  var sessionStatusEl = document.getElementById("session-status");
  var sessionStatusBadge = document.getElementById("session-status-badge");
  var paramsForm = document.getElementById("params-form");
  var fieldSalary = document.getElementById("field-salary");
  var fieldHeadcount = document.getElementById("field-headcount");
  var fieldDaysMonth = document.getElementById("field-days-month");
  var fieldDaysQuarter = document.getElementById("field-days-quarter");
  var fieldCostFactor = document.getElementById("field-cost-factor");
  var qrImg = document.getElementById("qr");
  var participantUrl = document.getElementById("participant-url");
  var screenLink = document.getElementById("screen-link");
  var simStatus = document.getElementById("sim-status");
  var simStartBtn = document.getElementById("btn-sim-start");
  var simStopBtn = document.getElementById("btn-sim-stop");
  var openBtn = document.getElementById("btn-open");
  var closeBtn = document.getElementById("btn-close");

  var pollForm = document.getElementById("poll-form");
  var pollFieldQuestion = document.getElementById("poll-field-question");
  var pollFieldOptions = document.getElementById("poll-field-options");
  var pollFormError = document.getElementById("poll-form-error");
  var pollListEl = document.getElementById("poll-list");
  var pretestListEl = document.getElementById("pretest-list");
  var posttestListEl = document.getElementById("posttest-list");
  var MAX_POLL_OPTIONS = 8;
  // MAJ 13/12/2026 : memes bornes que Polls::validatePoll, verifiees avant l'envoi.
  var MIN_POLL_OPTIONS = 2;
  var MAX_QUESTION_LENGTH = 200;
  var MIN_TEST_NAME_LENGTH = 3;
  var pollTestFields = document.getElementById("poll-test-fields");
  var pollFieldTestName = document.getElementById("poll-field-test-name");
  var pollTestNames = document.getElementById("poll-test-names");
  var pollQuestionCounter = document.getElementById("poll-question-counter");
  var PARAM_FIELDS = [
    { input: "field-salary", key: "salary_monthly", integer: true, nullable: true },
    { input: "field-headcount", key: "headcount_ref", integer: true },
    { input: "field-days-month", key: "days_per_month", integer: true },
    { input: "field-days-quarter", key: "days_per_quarter", integer: true },
    { input: "field-cost-factor", key: "cost_factor", integer: false },
  ];

  var activeSession = null;
  var POLL_INTERVAL_MS = 3000;
  var simCount = document.getElementById("sim-count");
  var stopLiveLoop = null;
  var liveLoopSessionId = null;
  var simulationRunning = false;
  var EMAIL_INTERVAL_MS = 10000;
  var lastEmailRun = 0;
  var abandonedEmails = 0;
  var emailStatus = document.getElementById("email-status");
  var deleteSessionBtn = document.getElementById("btn-delete-session");
  var resetBtn = document.getElementById("btn-reset");
  var toast = document.getElementById("toast");
  var toastTimer = null;

  function pin() {
    return sessionStorage.getItem(PIN_KEY) || "";
  }

  // Confirmation en deux clics dans la page : window.confirm est bloque sans message par
  // certains navigateurs integres (lien ouvert depuis WhatsApp), le clic etait alors perdu.
  // Premier clic : le bouton affiche le libelle de confirmation pendant 4 s. Second clic : true.
  function confirmByClick(btn, label) {
    if (btn.dataset.armed) {
      clearTimeout(btn._disarmTimer);
      disarm(btn);
      return true;
    }
    btn.dataset.armed = "1";
    btn._originalHtml = btn.innerHTML;
    btn.textContent = label;
    btn.classList.add("btn--armed");
    btn._disarmTimer = setTimeout(function () {
      disarm(btn);
    }, 4000);
    return false;
  }

  function disarm(btn) {
    delete btn.dataset.armed;
    btn.innerHTML = btn._originalHtml;
    btn.classList.remove("btn--armed");
  }

  // Message bref dans la page (pas de window.alert, bloque par certains navigateurs integres).
  function showToast(message, isError) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.toggle("toast--error", !!isError);
    toast.hidden = false;
    toastTimer = setTimeout(function () {
      toast.hidden = true;
    }, 4000);
  }

  function authFetch(url, options) {
    options = options || {};
    options.headers = Object.assign({}, options.headers, { "X-Admin-Pin": pin() });
    return fetch(url, options).then(function (response) {
      if (response.status === 401 || response.status === 429) {
        sessionStorage.removeItem(PIN_KEY);
        stopLive();
        setSimulation(false);
        return response.json().then(function (body) {
          showPinGate(body.error || "PIN incorrect.");
          throw new Error("PIN invalide");
        });
      }
      return response;
    });
  }

  function showPinGate(withError) {
    pinGate.hidden = false;
    consoleEl.hidden = true;
    pinError.hidden = !withError;
    if (withError) {
      pinError.textContent = typeof withError === "string" ? withError : "PIN incorrect.";
    }
  }

  function showConsole() {
    pinGate.hidden = true;
    consoleEl.hidden = false;
  }

  function fillPanel(session) {
    activeSession = session;
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));

    createSection.hidden = true;
    sessionListSection.hidden = true;
    sessionPanel.hidden = false;

    sessionCodeEl.textContent = session.code;
    sessionStatusEl.textContent = session.status;
    sessionStatusBadge.className = "status-badge status-" + session.status;
    openBtn.disabled = session.status === "open";
    closeBtn.disabled = session.status !== "open";
    fieldSalary.value = session.salary_monthly || "";
    fieldHeadcount.value = session.headcount_ref;
    fieldDaysMonth.value = session.days_per_month;
    fieldDaysQuarter.value = session.days_per_quarter;
    fieldCostFactor.value = session.cost_factor;

    qrImg.src = "/api/s/" + session.code + "/qr.png";
    participantUrl.textContent = window.location.origin + "/s/" + session.code;
    screenLink.href = "/screen/" + session.code;

    deleteSessionBtn.hidden = session.status !== "closed";
    if (liveLoopSessionId !== session.id) {
      setSimulation(false);
      lastEmailRun = Date.now();
      abandonedEmails = 0;
      showEmailStatus(session.pending_emails || 0, 0);
      startLiveLoop(session.id);
    }
  }

  // Boucle de polling unique de la console : un cycle toutes les 3 s, le suivant n'est
  // programme qu'une fois le precedent termine (jamais deux requetes en parallele).
  function startPolling(task, intervalMs) {
    var stopped = false;
    var timer = null;
    function cycle() {
      if (stopped) {
        return;
      }
      task()
        .catch(function () {
          // Erreur reseau ponctuelle : on reessaie au cycle suivant.
        })
        .then(function () {
          if (!stopped) {
            timer = setTimeout(cycle, intervalMs);
          }
        });
    }
    cycle();
    return function stop() {
      stopped = true;
      clearTimeout(timer);
    };
  }

  function stopLive() {
    if (stopLiveLoop) {
      stopLiveLoop();
      stopLiveLoop = null;
      liveLoopSessionId = null;
    }
  }

  function startLiveLoop(sessionId) {
    stopLive();
    liveLoopSessionId = sessionId;
    stopLiveLoop = startPolling(function () {
      return loadPolls()
        .then(function () {
          if (simulationRunning) {
            return simulationStep(sessionId);
          }
        })
        .then(function () {
          if (Date.now() - lastEmailRun >= EMAIL_INTERVAL_MS) {
            return sendPendingEmails(sessionId);
          }
        });
    }, POLL_INTERVAL_MS);
  }

  function setSimulation(running) {
    simulationRunning = running;
    simStatus.hidden = !running;
    simStartBtn.disabled = running;
    simStopBtn.disabled = !running;
    if (!running) {
      simCount.textContent = "En direct";
    }
  }

  // Simulation pilotee par la console : ajoute un repondant simule, puis relit les 30
  // derniers repondants (reels ou simules) pour mettre a jour le compteur.
  // L'epoch envoye identifie la "generation" de la session : un appel parti avant une
  // reinitialisation et arrive apres est refuse (409) au lieu d'ajouter un repondant.
  function simulationStep(sessionId) {
    return authFetch("/api/admin/sessions/" + sessionId + "/simulated-participants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ epoch: activeSession.epoch }),
    })
      .then(function (response) {
        if (response.status === 423) {
          setSimulation(false);
          window.alert("L'evaluation doit etre ouverte pour simuler des repondants.");
          return null;
        }
        if (response.status === 409) {
          return response.json().then(function (body) {
            setActiveEpoch(body.epoch);
            setSimulation(false);
            showToast("Session reinitialisee entre-temps : simulation arretee.", true);
            return null;
          });
        }
        return authFetch("/api/admin/sessions/" + sessionId + "/participants/recent");
      })
      .then(function (response) {
        return response ? response.json() : null;
      })
      .then(function (body) {
        if (body && simulationRunning) {
          simCount.textContent = "En direct - " + body.n + " reponse(s)";
        }
      });
  }

  function setActiveEpoch(epoch) {
    if (!activeSession || !epoch) {
      return;
    }
    activeSession.epoch = epoch;
    localStorage.setItem(SESSION_KEY, JSON.stringify(activeSession));
  }

  function startNewSession() {
    stopLive();
    setSimulation(false);
    activeSession = null;
    localStorage.removeItem(SESSION_KEY);
    fieldName.value = "";
    sessionPanel.hidden = true;
    createSection.hidden = false;
    sessionListSection.hidden = false;
    loadSessionList();
  }

  function loadCachedSession() {
    var stored = localStorage.getItem(SESSION_KEY);
    if (!stored) {
      sessionListSection.hidden = false;
      loadSessionList();
      return;
    }
    var session = JSON.parse(stored);
    // La session en cache (navigateur) peut ne plus exister cote serveur
    // (base reinitialisee en developpement, session supprimee) : on verifie
    // avant de l'afficher comme active, sinon on revient au formulaire de
    // creation plutot que de proposer des liens morts.
    fetch("/api/s/" + session.code + "/stats")
      .then(function (response) {
        if (response.status === 404) {
          startNewSession();
          return;
        }
        fillPanel(session);
      })
      .catch(function () {
        fillPanel(session);
      });
  }

  function loadSessionList() {
    authFetch("/api/admin/sessions")
      .then(function (response) {
        return response.json();
      })
      .then(renderSessionList);
  }

  function renderSessionList(sessions) {
    if (!sessions.length) {
      sessionListItems.innerHTML = '<li class="muted">Aucune session pour le moment.</li>';
      return;
    }
    sessionListItems.innerHTML = sessions
      .map(function (session) {
        return (
          '<li><button type="button" class="session-list__item" data-session-id="' +
          session.id +
          '"><span><span class="session-list__name">' +
          escapeHtml(session.name) +
          '</span><span class="session-list__code">' +
          session.code +
          '</span></span><span class="status-badge status-' +
          session.status +
          '">' +
          session.status +
          "</span></button></li>"
        );
      })
      .join("");

    sessionListItems.querySelectorAll(".session-list__item").forEach(function (btn, index) {
      btn.addEventListener("click", function () {
        fillPanel(sessions[index]);
      });
    });
  }

  function escapeHtml(text) {
    var div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  function createSession() {
    authFetch("/api/admin/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: fieldName.value || "Session LAMIFI" }),
    })
      .then(function (response) {
        return response.json();
      })
      .then(fillPanel);
  }

  function patchSession(fields) {
    return authFetch("/api/admin/sessions/" + activeSession.id, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    }).then(function (response) {
      return response.json().then(function (body) {
        if (!response.ok) {
          window.alert(body.error || "Action impossible.");
          return;
        }
        fillPanel(body);
      });
    });
  }

  // Emails des participants : envoyes par la console elle-meme, au plus une fois par
  // minute (dans la boucle de polling, donc jamais en parallele d'une autre requete).
  function sendPendingEmails(sessionId) {
    lastEmailRun = Date.now();
    return authFetch("/api/admin/sessions/" + sessionId + "/emails/send", { method: "POST" })
      .then(function (response) {
        return response.json();
      })
      .then(function (body) {
        showEmailStatus(body.pending, body.abandoned);
        return body;
      });
  }

  function showEmailStatus(pending, abandoned) {
    var parts = [];
    if (pending > 0) {
      parts.push(pending + " email(s) en attente d'envoi");
    }
    if (abandoned > 0) {
      abandonedEmails += abandoned;
    }
    if (abandonedEmails > 0) {
      parts.push(abandonedEmails + " email(s) abandonne(s) apres 3 echecs");
    }
    emailStatus.textContent = parts.join(" - ");
    emailStatus.hidden = parts.length === 0;
  }

  // MAJ 13/12/2026 contraintes : chaque champ est verifie (bornes min / max du HTML, entier ou une
  // decimale) avant l'envoi ; une valeur hors limite est signalee sous le champ et n'est pas enregistree.
  // Avant : parseInt / parseFloat envoyaient n'importe quoi (ex. 2.7 jours tronque en 2, champ vide en NaN).
  function paramProblem(field, input) {
    var raw = input.value.trim();
    if (input.validity && input.validity.badInput) {
      return "Nombre invalide.";
    }
    if (raw === "") {
      return field.nullable ? null : "Champ obligatoire.";
    }
    var value = Number(raw);
    var min = Number(input.min);
    var max = Number(input.max);
    if (field.integer && !/^\d+$/.test(raw)) {
      return "Nombre entier attendu.";
    }
    if (!field.integer && !/^\d+([.,]\d)?$/.test(raw)) {
      return "Une decimale au plus (ex. 1.5).";
    }
    if (value < min || value > max) {
      return "Entre " + min.toLocaleString("fr-FR") + " et " + max.toLocaleString("fr-FR") + ".";
    }
    return null;
  }

  function onParamsChange() {
    var payload = {};
    var hasError = false;
    PARAM_FIELDS.forEach(function (field) {
      var input = document.getElementById(field.input);
      var errorEl = document.getElementById(field.input + "-error");
      var message = paramProblem(field, input);
      errorEl.hidden = !message;
      errorEl.textContent = message || "";
      input.setAttribute("aria-invalid", message ? "true" : "false");
      if (message) {
        hasError = true;
        return;
      }
      var raw = input.value.trim().replace(",", ".");
      payload[field.key] = raw === "" ? null : Number(raw);
    });
    if (hasError) {
      return;
    }
    patchSession(payload);
  }

  function exportCsv() {
    authFetch("/api/admin/sessions/" + activeSession.id + "/export.csv")
      .then(function (response) {
        return response.blob();
      })
      .then(function (blob) {
        var url = URL.createObjectURL(blob);
        var link = document.createElement("a");
        link.href = url;
        link.download = "session_" + activeSession.code + ".csv";
        link.click();
        URL.revokeObjectURL(url);
      });
  }

  function addOptionField() {
    var current = pollFieldOptions.querySelectorAll(".poll-option-input").length;
    if (current >= MAX_POLL_OPTIONS) {
      return;
    }
    var row = document.createElement("div");
    row.className = "poll-option-row";
    row.innerHTML =
      '<input type="text" class="poll-option-input" maxlength="80" placeholder="Option ' +
      (current + 1) +
      '">' +
      '<button type="button" class="btn btn--icon poll-option-remove">' +
      "&times;</button>";
    row.querySelector(".poll-option-remove").addEventListener("click", function () {
      row.remove();
    });
    pollFieldOptions.appendChild(row);
  }

  function resetPollForm(keepUsage, keepTestName) {
    pollForm.reset();
    pollFieldOptions.querySelectorAll(".poll-option-row").forEach(function (row) {
      row.remove();
    });
    pollFormError.hidden = true;
    // MAJ 13/12/2026 : on garde le test en cours pour enchainer ses questions.
    if (keepUsage === "test") {
      pollFieldTestName.value = keepTestName;
    }
    updatePollUsage();
    updateQuestionCounter();
  }

  function updatePollUsage() {
    var isTest = pollUsage() === "test";
    pollTestFields.hidden = !isTest;
    pollFieldQuestion.placeholder = isTest ? "Un premier signe d'alerte frequent est..." : "Pause cafe ?";
    document.getElementById("btn-poll-create").textContent = isTest
      ? "Ajouter la question au pre-test (et au post-test)"
      : "Ajouter a la liste";
  }

  function updateQuestionCounter() {
    pollQuestionCounter.textContent = pollFieldQuestion.value.length + "/" + MAX_QUESTION_LENGTH;
  }

  function renderPollOptionRow(option) {
    return (
      '<li class="poll-list__option">' +
      '<span class="poll-list__option-label">' +
      escapeHtml(option.label) +
      "</span>" +
      '<div class="progress-bar"><div class="progress-bar__fill" style="width:' +
      option.pct +
      '%"></div></div>' +
      '<span class="poll-list__option-value">' +
      option.pct +
      "% (" +
      option.votes +
      ")</span>" +
      "</li>"
    );
  }

  function renderPollListItem(poll) {
    var lifecycleAction = "";
    if (poll.status === "draft") {
      lifecycleAction =
        '<button class="btn btn--small btn--primary" data-action="open">Ouvrir</button>';
    } else if (poll.status === "open") {
      lifecycleAction = '<button class="btn btn--small" data-action="close">Cloturer</button>';
    }
    var screenAction = poll.on_screen
      ? '<button class="btn btn--small" data-action="hide">Masquer</button>'
      : '<button class="btn btn--small btn--accent" data-action="show">Afficher</button>';

    return (
      '<li class="poll-list__item" data-poll-id="' +
      poll.id +
      '">' +
      '<div class="poll-list__header">' +
      '<span class="poll-list__question">' +
      escapeHtml(poll.question) +
      "</span>" +
      '<span class="status-badge status-' +
      poll.status +
      '">' +
      poll.status +
      "</span>" +
      (poll.on_screen ? '<span class="status-badge status-open">a l\'ecran</span>' : "") +
      lifecycleAction +
      screenAction +
      (poll.total_votes === 0
        ? '<button class="btn btn--small btn--danger-outline" data-action="delete">Supprimer</button>'
        : "") +
      "</div>" +
      '<ul class="poll-list__options">' +
      poll.options.map(renderPollOptionRow).join("") +
      "</ul>" +
      "</li>"
    );
  }

  // MAJ 13/12/2026 pre/post-test : un test = des questions identiques posees deux fois.
  // L'onglet Pre-test pilote la 1re passation, l'onglet Post-test la 2nde et la comparaison avant / apres.
  var PHASE_LABELS = { pre: "pre-test", post: "post-test" };

  function phaseStatus(list) {
    if (list.some(function (poll) { return poll.status === "open"; })) {
      return "open";
    }
    if (list.length && list.every(function (poll) { return poll.status === "closed"; })) {
      return "closed";
    }
    return "draft";
  }

  function renderPhaseAction(phase, status, blockedBy) {
    var label = PHASE_LABELS[phase];
    if (status === "open") {
      return '<button class="btn btn--small" data-test-action="' + phase + '/close">Cloturer le ' + label + "</button>";
    }
    return (
      '<button class="btn btn--small btn--primary" data-test-action="' + phase + '/open"' +
      (blockedBy ? ' disabled title="Cloturez d\'abord le ' + PHASE_LABELS[blockedBy] + '"' : "") + ">" +
      (status === "closed" ? "Rouvrir" : "Ouvrir") + " le " + label + "</button>"
    );
  }

  function renderComparisonRow(preOption, postOption) {
    return (
      '<li class="poll-list__option poll-list__option--compare">' +
      '<span class="poll-list__option-label">' + escapeHtml(preOption.label) + "</span>" +
      '<div class="compare-bars">' +
      '<div class="progress-bar progress-bar--pre"><div class="progress-bar__fill" style="width:' + preOption.pct + '%"></div></div>' +
      '<div class="progress-bar"><div class="progress-bar__fill" style="width:' + postOption.pct + '%"></div></div>' +
      "</div>" +
      '<span class="poll-list__option-value">avant ' + preOption.pct + "% (" + preOption.votes + ")<br>apres " +
      postOption.pct + "% (" + postOption.votes + ")</span>" +
      "</li>"
    );
  }

  // Onglet Pre-test : statut et resultats de la 1re passation.
  function renderPreTestItem(test) {
    var status = phaseStatus(test.pre);
    var hasVotes = test.pre.concat(test.post).some(function (poll) { return poll.total_votes > 0; });
    var postOpen = phaseStatus(test.post) === "open";
    var questions = test.pre
      .map(function (poll, index) {
        return (
          '<li class="poll-list__test-question">' +
          '<span class="poll-list__test-question-text">' + (index + 1) + ". " + escapeHtml(poll.question) +
          ' <span class="muted">(' + poll.respondents + " participant(s))</span></span>" +
          '<ul class="poll-list__options">' + poll.options.map(renderPollOptionRow).join("") + "</ul></li>"
        );
      })
      .join("");
    return (
      '<li class="poll-list__item poll-list__item--test" data-test-id="' + test.id + '">' +
      '<div class="poll-list__header">' +
      '<span class="poll-list__question">' + escapeHtml(test.name) + "</span>" +
      '<span class="status-badge status-' + status + '">' + status + "</span>" +
      "</div>" +
      '<div class="poll-list__test-actions">' +
      renderPhaseAction("pre", status, postOpen ? "post" : null) +
      (hasVotes ? "" : '<button class="btn btn--small btn--danger-outline" data-test-action="delete">Supprimer le test</button>') +
      "</div>" +
      '<ol class="poll-list__test-questions">' + questions + "</ol>" +
      "</li>"
    );
  }

  // Onglet Post-test : statut de la 2nde passation et comparaison avant / apres.
  function renderPostTestItem(test) {
    var status = phaseStatus(test.post);
    var preOpen = phaseStatus(test.pre) === "open";
    var questions = test.pre
      .map(function (prePoll, index) {
        var postPoll = test.post[index];
        return (
          '<li class="poll-list__test-question">' +
          '<span class="poll-list__test-question-text">' + (index + 1) + ". " + escapeHtml(prePoll.question) +
          ' <span class="muted">(' + prePoll.respondents + " avant / " + postPoll.respondents + " apres)</span></span>" +
          '<ul class="poll-list__options">' +
          prePoll.options.map(function (option, i) { return renderComparisonRow(option, postPoll.options[i]); }).join("") +
          "</ul></li>"
        );
      })
      .join("");
    return (
      '<li class="poll-list__item poll-list__item--test" data-test-id="' + test.id + '">' +
      '<div class="poll-list__header">' +
      '<span class="poll-list__question">' + escapeHtml(test.name) + "</span>" +
      '<span class="status-badge status-' + status + '">' + status + "</span>" +
      (test.onScreen ? '<span class="status-badge status-open">a l\'ecran</span>' : "") +
      "</div>" +
      '<div class="poll-list__test-actions">' +
      renderPhaseAction("post", status, preOpen ? "pre" : null) +
      (test.onScreen
        ? '<button class="btn btn--small" data-test-action="hide">Masquer la comparaison</button>'
        : '<button class="btn btn--small btn--accent" data-test-action="show">Afficher la comparaison a l\'ecran</button>') +
      "</div>" +
      (preOpen ? '<p class="muted poll-form__hint">Le pre-test de ce test est encore ouvert : cloturez-le dans l\'onglet Pre-test avant d\'ouvrir le post-test.</p>' : "") +
      '<p class="legend-compare"><span class="legend-compare__pre"></span> avant (pre-test) <span class="legend-compare__post"></span> apres (post-test)</p>' +
      '<ol class="poll-list__test-questions">' + questions + "</ol>" +
      "</li>"
    );
  }

  function groupTests(polls) {
    var tests = [];
    polls.forEach(function (poll) {
      if (!poll.test_id) {
        return;
      }
      var test = tests.filter(function (t) { return t.id === poll.test_id; })[0];
      if (!test) {
        test = { id: poll.test_id, name: poll.test_name, onScreen: poll.test_on_screen, pre: [], post: [] };
        tests.push(test);
      }
      test[poll.kind].push(poll);
    });
    tests.forEach(function (test) {
      var byPosition = function (a, b) { return a.position - b.position; };
      test.pre.sort(byPosition);
      test.post.sort(byPosition);
    });
    return tests;
  }

  function fillTestNames(tests) {
    // Propose seulement les tests encore en brouillon : on ne peut plus ajouter de question a un test ouvert.
    pollTestNames.innerHTML = tests
      .filter(function (test) { return phaseStatus(test.pre) === "draft" && phaseStatus(test.post) === "draft"; })
      .map(function (test) { return '<option value="' + escapeHtml(test.name) + '"></option>'; })
      .join("");
  }

  // Pastille de chaque onglet : nombre de questions ouvertes aux participants.
  function setTabCount(tab, count) {
    var el = document.getElementById("tab-count-" + tab);
    el.hidden = count === 0;
    el.textContent = count + " ouvert" + (count > 1 ? "s" : "");
  }

  function countOpen(list) {
    return list.filter(function (poll) { return poll.status === "open"; }).length;
  }

  function bindTestActions(listEl) {
    listEl.querySelectorAll("[data-test-action]").forEach(function (btn) {
      var testId = btn.closest(".poll-list__item").dataset.testId;
      btn.addEventListener("click", function () {
        var action = btn.dataset.testAction;
        if (action === "delete" && !confirmByClick(btn, "Confirmer ?")) {
          return;
        }
        var request =
          action === "delete"
            ? { url: "/api/admin/tests/" + testId, method: "DELETE" }
            : { url: "/api/admin/tests/" + testId + "/" + action, method: "POST" };
        authFetch(request.url, { method: request.method })
          .then(function (response) {
            if (!response.ok) {
              return response.json().then(function (body) {
                showToast(body.error || "Action impossible.", true);
              });
            }
          })
          .then(loadPolls);
      });
    });
  }

  function renderPollList(polls) {
    var simplePolls = polls.filter(function (poll) { return !poll.test_id; });
    var tests = groupTests(polls);
    fillTestNames(tests);

    setTabCount("sondages", countOpen(simplePolls));
    setTabCount("pre", countOpen(polls.filter(function (poll) { return poll.kind === "pre"; })));
    setTabCount("post", countOpen(polls.filter(function (poll) { return poll.kind === "post"; })));

    pretestListEl.innerHTML = tests.length
      ? tests.map(renderPreTestItem).join("")
      : '<li class="muted">Aucun pre-test prepare. Ajoutez une premiere question ci-dessus.</li>';
    posttestListEl.innerHTML = tests.length
      ? tests.map(renderPostTestItem).join("")
      : '<li class="muted">Aucun post-test : il est cree automatiquement avec les questions du pre-test.</li>';
    bindTestActions(pretestListEl);
    bindTestActions(posttestListEl);

    if (!simplePolls.length) {
      pollListEl.innerHTML = '<li class="muted">Aucun sondage prepare pour cette session.</li>';
      return;
    }
    pollListEl.innerHTML = simplePolls.map(renderPollListItem).join("");

    pollListEl.querySelectorAll("[data-action]").forEach(function (btn) {
      var pollId = btn.closest(".poll-list__item").dataset.pollId;
      btn.addEventListener("click", function () {
        var action = btn.dataset.action;
        var request =
          action === "delete"
            ? { url: "/api/admin/polls/" + pollId, method: "DELETE" }
            : { url: "/api/admin/polls/" + pollId + "/" + action, method: "POST" };
        if (action === "delete" && !confirmByClick(btn, "Confirmer ?")) {
          return;
        }
        authFetch(request.url, { method: request.method })
          .then(function (response) {
            if (!response.ok) {
              return response.json().then(function (body) {
                window.alert(body.error || "Action impossible.");
              });
            }
          })
          .then(loadPolls);
      });
    });
  }

  function loadPolls() {
    return authFetch("/api/admin/sessions/" + activeSession.id + "/polls")
      .then(function (response) {
        return response.json();
      })
      .then(renderPollList);
  }

  // MAJ 13/12/2026 onglets : le formulaire de sondage est unique ; il est deplace dans l'onglet
  // actif. Dans l'onglet Pre-test, il ajoute une question de test (copiee dans le post-test).
  var TAB_KEY = "lamifi_admin_tab";
  var consoleTabs = document.querySelectorAll(".console-tabs__tab");
  var activeTab = "session";

  function pollUsage() {
    return activeTab === "pre" ? "test" : "sondage";
  }

  function selectTab(name, moveFocus) {
    activeTab = name;
    consoleTabs.forEach(function (tab) {
      var isActive = tab.dataset.tab === name;
      tab.setAttribute("aria-selected", isActive ? "true" : "false");
      tab.tabIndex = isActive ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")).hidden = !isActive;
      if (isActive && moveFocus) {
        tab.focus();
      }
    });
    var slot = document.querySelector('[data-form-slot="' + name + '"]');
    if (slot && pollForm.parentNode !== slot) {
      slot.appendChild(pollForm);
      pollFormError.hidden = true;
    }
    updatePollUsage();
    try {
      localStorage.setItem(TAB_KEY, name);
    } catch (e) {
      // Confort seulement.
    }
  }

  consoleTabs.forEach(function (tab, index) {
    tab.addEventListener("click", function () {
      selectTab(tab.dataset.tab, false);
    });
    // Navigation clavier entre onglets (fleches gauche / droite), selon le modele ARIA des onglets.
    tab.addEventListener("keydown", function (event) {
      var delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (!delta) {
        return;
      }
      event.preventDefault();
      var next = consoleTabs[(index + delta + consoleTabs.length) % consoleTabs.length];
      selectTab(next.dataset.tab, true);
    });
  });

  // MAJ 13/12/2026 contraintes : memes regles que le serveur, message precis avant l'envoi.
  function pollFormProblem(question, options, usage, testName) {
    if (usage === "test" && testName.length < MIN_TEST_NAME_LENGTH) {
      return "Indiquez le nom du test (" + MIN_TEST_NAME_LENGTH + " caracteres minimum).";
    }
    if (question === "") {
      return "La question est requise.";
    }
    if (question.length > MAX_QUESTION_LENGTH) {
      return "La question doit faire au plus " + MAX_QUESTION_LENGTH + " caracteres.";
    }
    if (options.length < MIN_POLL_OPTIONS) {
      return "Il faut au moins " + MIN_POLL_OPTIONS + " options remplies.";
    }
    var lowered = options.map(function (option) { return option.toLowerCase().replace(/\s+/g, " "); });
    var duplicate = lowered.filter(function (option, index) { return lowered.indexOf(option) !== index; })[0];
    if (duplicate) {
      return "L'option « " + duplicate + " » est en double.";
    }
    return null;
  }

  function submitPollForm(event) {
    event.preventDefault();
    pollFormError.hidden = true;

    var options = Array.prototype.slice
      .call(pollFieldOptions.querySelectorAll(".poll-option-input"))
      .map(function (input) {
        return input.value.trim();
      })
      .filter(function (value) {
        return value.length > 0;
      });
    var pollType = pollForm.querySelector('input[name="poll-type"]:checked').value;
    var usage = pollUsage();
    var testName = pollFieldTestName.value.trim();
    var problem = pollFormProblem(pollFieldQuestion.value.trim(), options, usage, testName);
    if (problem) {
      pollFormError.textContent = problem;
      pollFormError.hidden = false;
      return;
    }

    authFetch("/api/admin/sessions/" + activeSession.id + "/polls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: pollFieldQuestion.value,
        options: options,
        poll_type: pollType,
        usage: usage,
        test_name: usage === "test" ? testName : null,
      }),
    }).then(function (response) {
      if (response.status === 201) {
        resetPollForm(usage, testName);
        loadPolls();
        showToast(usage === "test" ? "Question ajoutee au pre-test et au post-test." : "Sondage ajoute.");
        return;
      }
      response.json().then(function (body) {
        pollFormError.textContent = body.error || "Sondage invalide.";
        pollFormError.hidden = false;
      });
    });
  }

  // Le PIN est verifie une seule fois au deverrouillage (route limitee a 3 essais par IP).
  function unlock(pinValue) {
    sessionStorage.setItem(PIN_KEY, pinValue);
    return authFetch("/api/admin/auth", { method: "POST" })
      .then(function () {
        showConsole();
        loadCachedSession();
      })
      .catch(function () {
        // Message deja affiche par authFetch (PIN faux ou trop de tentatives).
      });
  }

  document.getElementById("pin-submit").addEventListener("click", function () {
    if (pinInput.value) {
      unlock(pinInput.value);
    }
  });
  pinInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && pinInput.value) {
      unlock(pinInput.value);
    }
  });

  document.getElementById("btn-create").addEventListener("click", createSession);
  document.getElementById("btn-open").addEventListener("click", function () {
    patchSession({ status: "open" });
  });
  document.getElementById("btn-close").addEventListener("click", function () {
    setSimulation(false);
    sendPendingEmails(activeSession.id)
      .catch(function () {})
      .then(function () {
        return patchSession({ status: "closed" });
      });
  });
  deleteSessionBtn.addEventListener("click", function () {
    if (!confirmByClick(deleteSessionBtn, "Confirmer la suppression definitive")) {
      return;
    }
    authFetch("/api/admin/sessions/" + activeSession.id, { method: "DELETE" }).then(function (response) {
      if (!response.ok) {
        return response.json().then(function (body) {
          window.alert(body.error || "Suppression impossible.");
        });
      }
      startNewSession();
    });
  });
  resetBtn.addEventListener("click", function () {
    if (!confirmByClick(resetBtn, "Confirmer : effacer toutes les reponses")) {
      return;
    }
    setSimulation(false);
    resetBtn.disabled = true;
    authFetch("/api/admin/sessions/" + activeSession.id + "/reset", { method: "POST" })
      .then(function (response) {
        return response.json().then(function (body) {
          if (!response.ok) {
            showToast(body.error || "Reinitialisation impossible.", true);
            return;
          }
          setActiveEpoch(body.epoch);
          showToast("Session reinitialisee : reponses, votes et historique effaces.");
          return loadPolls();
        });
      })
      .catch(function () {
        showToast("Reinitialisation impossible.", true);
      })
      .then(function () {
        resetBtn.disabled = false;
      });
  });
  document.getElementById("btn-export").addEventListener("click", exportCsv);
  document.getElementById("btn-all-sessions").addEventListener("click", startNewSession);
  document.getElementById("btn-copy-url").addEventListener("click", function () {
    navigator.clipboard.writeText(participantUrl.textContent);
  });
  paramsForm.addEventListener("change", onParamsChange);
  document.getElementById("btn-poll-add-option").addEventListener("click", addOptionField);
  pollForm.addEventListener("submit", submitPollForm);
  selectTab(localStorage.getItem(TAB_KEY) || "session", false);
  pollFieldQuestion.addEventListener("input", updateQuestionCounter);

  simStartBtn.addEventListener("click", function () {
    setSimulation(true);
  });
  simStopBtn.addEventListener("click", function () {
    setSimulation(false);
  });

  if (pin()) {
    unlock(pin());
  } else {
    showPinGate(false);
  }
})();
