(function () {
  "use strict";

  var LEVEL_COLORS = { faible: "#1e8e5a", modere: "#b9770e", eleve: "#c0392b" };
  var LEVEL_LABELS = { faible: "Faible", modere: "Modere", eleve: "Eleve" };
  var STRESS_INTERPRETATIONS = {
    faible: "Climat de travail percu comme plutot serein par le groupe.",
    modere: "Le groupe signale une charge et des tensions moderees, a surveiller.",
    eleve: "Le groupe signale une charge et des tensions importantes, un signal a prendre au serieux.",
  };

  var root = document.getElementById("app");
  var code = root.dataset.sessionCode;
  // Seuil d'anonymat fixe cote serveur (Aggregation::MASK_THRESHOLD).
  var maskThreshold = parseInt(root.dataset.maskThreshold, 10) || 0;

  var counter = document.getElementById("counter");
  var waiting = document.getElementById("waiting");
  var pollStack = document.getElementById("poll-stack");
  var columns = document.getElementById("columns");
  var eeMean = document.getElementById("ee-mean");
  var stressMean = document.getElementById("stress-mean");
  var subCharge = document.getElementById("sub-charge");
  var subSupport = document.getElementById("sub-support");
  var subCollab = document.getElementById("sub-collab");
  var barCharge = document.getElementById("bar-charge");
  var barSupport = document.getElementById("bar-support");
  var barCollab = document.getElementById("bar-collab");
  var absRate = document.getElementById("abs-rate");
  var presRate = document.getElementById("pres-rate");
  var lossAnnual = document.getElementById("loss-annual");
  var eeLevelPill = document.getElementById("ee-level-pill");
  var stressLevelPill = document.getElementById("stress-level-pill");
  var stressInterpretation = document.getElementById("stress-interpretation");
  var impactSalary = document.getElementById("impact-salary");
  var impactHeadcount = document.getElementById("impact-headcount");

  var donutChart = null;
  var sparkCharts = {};
  var pollViewState = {};

  function levelOf(scale, value) {
    if (scale === "ee") {
      if (value <= 8) return "faible";
      if (value <= 14) return "modere";
      return "eleve";
    }
    if (value < 34) return "faible";
    if (value < 67) return "modere";
    return "eleve";
  }

  function setLevelClass(el, scale, value) {
    el.classList.remove("level-faible", "level-modere", "level-eleve");
    el.classList.add("level-" + levelOf(scale, value));
  }

  function formatFcfa(value) {
    if (value == null) {
      return "en attente du salaire de reference";
    }
    return Math.round(value).toLocaleString("fr-FR") + " FCFA";
  }

  function formatPct(ratio) {
    return (ratio * 100).toFixed(1) + " %";
  }

  function formatSalaryMonthly(value) {
    if (value == null) {
      return "non renseigne";
    }
    return Math.round(value).toLocaleString("fr-FR") + " FCFA";
  }

  function setLevelPill(el, level) {
    el.textContent = LEVEL_LABELS[level];
    el.classList.remove("level-faible", "level-modere", "level-eleve");
    el.classList.add("level-" + level);
  }

  function setProgressBar(el, value) {
    el.style.width = Math.max(0, Math.min(100, value)) + "%";
    el.classList.remove("level-faible", "level-modere", "level-eleve");
    el.classList.add("level-" + levelOf("stress", value));
  }

  var donutLabelsPlugin = {
    id: "donutLabels",
    afterDraw: function (chart) {
      var data = chart.data.datasets[0].data;
      var total = data.reduce(function (a, b) {
        return a + b;
      }, 0);
      if (total === 0) return;

      var ctx = chart.ctx;
      var meta = chart.getDatasetMeta(0);
      var fontSize = Math.max(14, Math.round(chart.chartArea.height / 11));
      ctx.save();
      ctx.font = "bold " + fontSize + "px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      meta.data.forEach(function (arc, i) {
        var value = data[i];
        if (!value) return;
        var pct = Math.round((value / total) * 100);
        var pos = arc.tooltipPosition();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
        ctx.strokeText(pct + "%", pos.x, pos.y);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(pct + "%", pos.x, pos.y);
      });
      ctx.restore();
    },
  };

  function ensureChart(dist) {
    var ctx = document.getElementById("ee-chart").getContext("2d");
    var data = [dist.low, dist.mid, dist.high];
    if (!donutChart) {
      donutChart = new Chart(ctx, {
        type: "doughnut",
        data: {
          labels: ["Faible", "Modere", "Eleve"],
          datasets: [
            {
              data: data,
              backgroundColor: ["#35ab79", "#d89a35", "#d66a5c"],
              borderWidth: 2,
              borderColor: "#ffffff",
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
          },
        },
        plugins: [donutLabelsPlugin],
      });
    } else {
      donutChart.data.datasets[0].data = data;
      donutChart.update();
    }
  }

  function ensureSparkline(canvasId, values, level) {
    var ctx = document.getElementById(canvasId).getContext("2d");
    var color = LEVEL_COLORS[level];
    var chart = sparkCharts[canvasId];
    if (!chart) {
      chart = new Chart(ctx, {
        type: "line",
        data: {
          labels: values.map(function (_, i) {
            return i;
          }),
          datasets: [
            {
              data: values,
              borderColor: color,
              borderWidth: 2,
              pointRadius: 0,
              fill: false,
              tension: 0.3,
            },
          ],
        },
        options: {
          responsive: false,
          animation: false,
          scales: { x: { display: false }, y: { display: false, min: 0, max: 100 } },
          plugins: { legend: { display: false }, tooltip: { enabled: false } },
        },
      });
      sparkCharts[canvasId] = chart;
    } else {
      chart.data.labels = values.map(function (_, i) {
        return i;
      });
      chart.data.datasets[0].data = values;
      chart.data.datasets[0].borderColor = color;
      chart.update();
    }
  }

  function renderHistory(history) {
    if (!history || history.masked) {
      return;
    }
    ensureSparkline(
      "spark-charge",
      history.sub_charge,
      levelOf("stress", Number(subCharge.dataset.value))
    );
    ensureSparkline(
      "spark-support",
      history.sub_support,
      levelOf("stress", Number(subSupport.dataset.value))
    );
    ensureSparkline(
      "spark-collab",
      history.sub_collab,
      levelOf("stress", Number(subCollab.dataset.value))
    );
  }

  // Une reponse en erreur (500, 404...) n'a pas la forme attendue : on la rejette pour
  // garder l'affichage precedent plutot que d'afficher des "undefined".
  function fetchJson(url) {
    return fetch(url).then(function (response) {
      if (!response.ok) {
        throw new Error("HTTP " + response.status);
      }
      return response.json();
    });
  }

  function loadHistory() {
    return fetchJson("/api/s/" + code + "/history").then(renderHistory);
  }

  function render(stats) {
    counter.textContent = stats.n + " reponse(s)";

    if (stats.masked) {
      waiting.hidden = false;
      columns.hidden = true;
      // Sous un seuil de 0 ou 1, seul le premier repondant est attendu : pas de compteur.
      waiting.textContent =
        maskThreshold > 1
          ? "En attente de repondants... (" + stats.n + "/" + maskThreshold + ")"
          : "En attente de repondants...";
      return;
    }

    waiting.hidden = true;
    columns.hidden = false;

    eeMean.textContent = stats.ee.mean;
    setLevelClass(eeMean, "ee", stats.ee.mean);
    setLevelPill(eeLevelPill, stats.ee.level);
    ensureChart(stats.ee.dist);

    stressMean.textContent = stats.stress.mean;
    setLevelClass(stressMean, "stress", stats.stress.mean);
    setLevelPill(stressLevelPill, stats.stress.level);
    stressInterpretation.textContent = STRESS_INTERPRETATIONS[stats.stress.level];

    subCharge.textContent = stats.stress.sub.charge + "/100";
    subCharge.dataset.value = stats.stress.sub.charge;
    setLevelClass(subCharge, "stress", stats.stress.sub.charge);
    setProgressBar(barCharge, stats.stress.sub.charge);

    subSupport.textContent = stats.stress.sub.support + "/100";
    subSupport.dataset.value = stats.stress.sub.support;
    setLevelClass(subSupport, "stress", stats.stress.sub.support);
    setProgressBar(barSupport, stats.stress.sub.support);

    subCollab.textContent = stats.stress.sub.collab + "/100";
    subCollab.dataset.value = stats.stress.sub.collab;
    setLevelClass(subCollab, "stress", stats.stress.sub.collab);
    setProgressBar(barCollab, stats.stress.sub.collab);

    absRate.textContent = formatPct(stats.impact.abs_rate);
    presRate.textContent = formatPct(stats.impact.pres_rate);
    lossAnnual.textContent = formatFcfa(stats.impact.loss_annual_fcfa);
    impactSalary.textContent = formatSalaryMonthly(stats.impact.salary_monthly);
    impactHeadcount.textContent = stats.impact.headcount_ref;

    return loadHistory();
  }

  function loadStats() {
    return fetchJson("/api/s/" + code + "/stats").then(render);
  }

  function escapeHtml(text) {
    var div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  var POLL_STATUS_LABELS = { open: "En direct", closed: "Cloture" };

  function renderPollOption(option) {
    return (
      '<li class="poll-card__option">' +
      '<span class="poll-card__option-label">' +
      escapeHtml(option.label) +
      "</span>" +
      '<div class="progress-bar"><div class="progress-bar__fill poll-card__fill" style="width:' +
      option.pct +
      '%"></div></div>' +
      '<span class="poll-card__option-value">' +
      option.pct +
      "% (" +
      option.votes +
      ")</span>" +
      "</li>"
    );
  }

  function renderPollCard(poll) {
    var state = pollViewState[poll.id];
    var body =
      '<ul class="poll-card__options">' + poll.options.map(renderPollOption).join("") + "</ul>";

    return (
      '<div class="poll-card poll-card--' +
      state +
      '" data-poll-id="' +
      poll.id +
      '">' +
      '<div class="poll-card__header">' +
      '<h3 class="poll-card__question">' +
      escapeHtml(poll.question) +
      "</h3>" +
      '<span class="poll-card__meta">' +
      (POLL_STATUS_LABELS[poll.status] || poll.status) +
      "</span>" +
      '<button type="button" class="poll-card__expand" aria-label="Plein ecran">' +
      '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/>' +
      '<line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>' +
      "</button>" +
      "</div>" +
      body +
      "</div>"
    );
  }

  // MAJ 13/12/2026 pre/post-test : carte de comparaison avant / apres, dans la meme pile que les sondages.
  function renderTestCard(test) {
    var key = "test-" + test.id;
    if (!pollViewState[key]) {
      pollViewState[key] = "normal";
    }
    var body = test.questions
      .map(function (question, index) {
        return (
          '<li class="poll-card__test-question"><span class="poll-card__test-question-text">' +
          (index + 1) + ". " + escapeHtml(question.question) +
          ' <span class="poll-card__test-count">(' + question.pre_respondents + " avant, " + question.post_respondents + " apres)</span></span>" +
          question.options
            .map(function (option) {
              return (
                '<div class="poll-card__option poll-card__option--compare">' +
                '<span class="poll-card__option-label">' + escapeHtml(option.label) + "</span>" +
                '<div class="poll-card__compare">' +
                '<div class="progress-bar"><div class="progress-bar__fill poll-card__fill poll-card__fill--pre" style="width:' + option.pre + '%"></div></div>' +
                '<div class="progress-bar"><div class="progress-bar__fill poll-card__fill" style="width:' + option.post + '%"></div></div>' +
                "</div>" +
                '<span class="poll-card__option-value">' + option.pre + "% &rarr; " + option.post + "%</span>" +
                "</div>"
              );
            })
            .join("") +
          "</li>"
        );
      })
      .join("");
    return (
      '<div class="poll-card poll-card--' + pollViewState[key] + ' poll-card--test" data-poll-id="' + key + '">' +
      '<div class="poll-card__header">' +
      '<h3 class="poll-card__question">Avant / apres : ' + escapeHtml(test.name) + "</h3>" +
      '<span class="poll-card__meta"><span class="poll-card__legend poll-card__legend--pre"></span>pre-test ' +
      '<span class="poll-card__legend"></span>post-test</span>' +
      "</div>" +
      '<ol class="poll-card__options poll-card__test-questions">' + body + "</ol>" +
      "</div>"
    );
  }

  var lastVisiblePolls = [];
  var lastTests = [];

  function collapseExpandedPoll() {
    var changed = false;
    Object.keys(pollViewState).forEach(function (pollId) {
      if (pollViewState[pollId] === "expanded") {
        pollViewState[pollId] = "normal";
        changed = true;
      }
    });
    if (changed) {
      renderPolls(lastVisiblePolls);
    }
  }

  function renderPolls(polls, tests) {
    // Le presentateur choisit lui-meme, sondage par sondage, ce qui est
    // projete (Afficher/Retirer dans la console) : independant du statut
    // ouvert/cloture. Plusieurs resultats peuvent donc s'empiler ici.
    tests = tests || lastTests;
    lastTests = tests;
    var visible = polls.filter(function (poll) {
      return poll.on_screen;
    });
    lastVisiblePolls = visible;

    visible.forEach(function (poll) {
      if (!pollViewState[poll.id]) {
        pollViewState[poll.id] = "normal";
      }
    });

    pollStack.innerHTML = visible.map(renderPollCard).join("") + tests.map(renderTestCard).join("");
    pollStack.classList.toggle(
      "poll-stack--focused",
      Object.keys(pollViewState).some(function (key) {
        return pollViewState[key] === "expanded";
      })
    );

    pollStack.querySelectorAll(".poll-card__header").forEach(function (header) {
      header.addEventListener("click", function (event) {
        if (event.target.closest(".poll-card__expand")) {
          return;
        }
        var pollId = header.closest(".poll-card").dataset.pollId;
        if (pollViewState[pollId] === "expanded") {
          return;
        }
        pollViewState[pollId] = pollViewState[pollId] === "collapsed" ? "normal" : "collapsed";
        renderPolls(visible);
      });
    });

    pollStack.querySelectorAll(".poll-card__expand").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var pollId = btn.closest(".poll-card").dataset.pollId;
        var enteringFullscreen = pollViewState[pollId] !== "expanded";
        visible.forEach(function (poll) {
          if (pollViewState[poll.id] === "expanded") {
            pollViewState[poll.id] = "normal";
          }
        });
        pollViewState[pollId] = enteringFullscreen ? "expanded" : "normal";
        renderPolls(visible);
      });
    });
  }

  // MAJ 13/12/2026 : route dediee a l'ecran salle (la route /polls du participant ne contient plus
  // aucun resultat). Elle renvoie les sondages projetes et les comparaisons pre/post projetees.
  function loadPolls() {
    return fetchJson("/api/s/" + code + "/screen-polls").then(function (body) {
      renderPolls(body.polls, body.tests || []);
    });
  }

  // Polling toutes les 3 s : stats (et historique si non masque), puis sondages. Le
  // cycle suivant n'est programme qu'une fois le precedent termine.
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

  function collapseColumns() {
    document.querySelectorAll(".column").forEach(function (c) {
      c.classList.remove("column--expanded");
    });
    columns.classList.remove("columns--focused");
  }

  function toggleColumn(column) {
    var wasExpanded = column.classList.contains("column--expanded");
    collapseColumns();
    if (!wasExpanded) {
      column.classList.add("column--expanded");
      columns.classList.add("columns--focused");
    }
    if (donutChart) {
      requestAnimationFrame(function () {
        donutChart.resize();
      });
    }
  }

  document.querySelectorAll(".column__expand").forEach(function (btn) {
    btn.addEventListener("click", function () {
      toggleColumn(btn.closest(".column"));
    });
  });

  var qrChip = document.getElementById("qr-chip");
  qrChip.addEventListener("click", function () {
    qrChip.classList.toggle("qr-chip--expanded");
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      collapseColumns();
      collapseExpandedPoll();
      qrChip.classList.remove("qr-chip--expanded");
    }
  });

  startPolling(function () {
    return loadStats().then(loadPolls);
  }, 3000);
})();
