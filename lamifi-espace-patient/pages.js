/*
 * LAMIFI V2 — Espace patient (maquette) : écrans de l'espace connecté (M1 à M11).
 * Les appels A.sim(...) déclarent des SIMULATIONS d'actions extérieures (praticien, support, opérateur, temps) :
 * elles n'apparaissent que dans le tiroir « Maquette », jamais dans l'écran patient.
 */
(function (L, A) {
  "use strict";
  const esc = A.esc, C = L.CONFIG, MIN = L.MIN, H = L.H, D = L.D;
  const S = () => A.S;
  const now = () => A.S.now;
  const ui = A.ui;
  // Bouton « rejoindre » : gris tant que la salle est fermée, vert dès qu'elle ouvre (10 min avant) — même règle que L.canJoin.
  A.joinBtn = (b, open, cls, back) => open
    ? `<button type="button" class="btn join on ${cls || ""}" data-a="join-ask" data-id="${b.id}" data-back="${back || ""}">${A.svg("video")} Rejoindre la séance</button>`
    : `<button type="button" class="btn join off ${cls || ""}" disabled>${A.svg("video")} Salle ouverte à ${L.fmtT(b.start - C.accesVisioAvantMin * MIN)}</button>`;
  // Rappel de confidentialité avant d'entrer dans la salle (une fois par séance et par visite).
  ui.joinOk = ui.joinOk || {};
  A.CONFIDENTIALITE = "Votre consultation est confidentielle : installez-vous dans un espace à l'abri pour ne pas exposer vos informations personnelles.";
  A.act["join-ask"] = (d) => A.modal(() => `<div class="confid">${A.svg("shield")}</div><h2>Avant d'entrer</h2><p>${A.CONFIDENTIALITE}</p>
    <div class="modal-actions"><button class="btn ghost" data-a="close">Plus tard</button><button class="btn join on" data-a="join-ok" data-id="${d.id}" data-back="${d.back || ""}" ${d.enter ? 'data-enter="1"' : ""}>${A.svg("video")} J'ai compris, rejoindre</button></div>`, { cls: "confirm-join" });
  A.act["join-ok"] = (d) => { ui.joinOk[d.id] = true; ui.modal = null; if (d.enter) A.act["v-enter"](); else A.go("visio", { id: d.id, back: d.back || "rdv" }); };
  const tabs = (route, cur, list, extra) => `<div class="tabs" role="tablist">${list.map(([k, l]) => `<button type="button" role="tab" aria-selected="${cur === k}" class="${cur === k ? "on" : ""}" data-a="go" data-r="${route}" data-tab="${k}" ${extra || ""}>${l}</button>`).join("")}</div>`;
  const head = (t, lead, right) => `<div class="page-head"><div><h1>${t}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}</div>${right || ""}</div>`;
  const AV_COLORS = 6;
  const TEST_COL = { phq9: "blue", who5: "teal", pss10: "orange", had: "violet", audit: "red", bspa: "indigo" };
  const TEST_IC = { phq9: "heart", who5: "sparkle", pss10: "clock", had: "chat", audit: "shield", bspa: "grid" };
  const SERVICE_COL = { ecoute: "teal", consultation: "blue", debriefing: "violet", test: "orange" };
  const empty = (t) => `<p class="empty">${t}</p>`;
  const gauge = (v, max, couleur) => `<div class="gauge" role="img" aria-label="${v} sur ${max}"><span class="${couleur}" style="width:${Math.max(3, Math.min(100, (v / max) * 100))}%"></span></div>`;
  const prAvatar = (p, cls) => `<span class="pr-av av-${(L.PRATICIENS.indexOf(p) % AV_COLORS + AV_COLORS) % AV_COLORS} ${cls || ""}" aria-hidden="true">${esc(p.prenom[0] + p.nom.replace(/[^A-Z]/g, "")[0])}</span>`;
  const stars = (n) => "★★★★★".slice(0, Math.round(n)) + "☆☆☆☆☆".slice(0, 5 - Math.round(n));
  const myBookings = (a) => S().bookings.filter((b) => b.patient === a.email);
  const upcoming = (a) => myBookings(a).filter((b) => L.activeStatus(b.status) && b.start + 60 * MIN > now()).sort((x, y) => x.start - y.start);
  const payLabel = (b) => ({ abonnement: "Abonnement (1 unité)", pass: "Pass consultation", paiement: "Paiement en ligne" }[b.pay.source] || b.pay.source);
  A.act["time-to"] = (d) => { L.setNow(S(), Number(d.t)); A.commit(); A.toast("Horloge avancée au " + L.fmtDT(now()) + "."); };

  /* ============================== ACCUEIL ============================== */
  A.titles.accueil = "Accueil";
  const quotaTiles = (a) => `<div class="credits">${L.SERVICE_ORDER.map((k) => { const q = L.quota(a, k, now()), s = L.SERVICES[k]; return `<div class="credit c-${SERVICE_COL[k]} ${q.total ? "" : "zero"}" title="Abonnement ${q.abonnement} · pass ${q.pass}"><span class="credit-ic">${A.svg(A.SERVICE_ICON[k])}</span><strong>${q.total}</strong><small>${q.total > 1 ? s.unites : s.unite}</small></div>`; }).join("")}</div>`;
  A.quotaTiles = quotaTiles;
  const relDay = (t) => { const d0 = L.dayStart(now()), d = L.dayStart(t); return d === d0 ? "Aujourd'hui" : d === d0 + D ? "Demain" : L.fmtJour(t); };
  A.relDay = relDay;
  const banner = (kind, icon, txt, btn) => `<div class="banner ${kind}"><span class="banner-ic">${A.svg(icon)}</span><span class="grow">${txt}</span>${btn || ""}</div>`;
  A.banner = banner;
  A.pages.accueil = (a) => {
    const n = now(), next = upcoming(a)[0], sub = L.subActive(a, n);
    const anyCredit = L.SERVICE_ORDER.some((k) => L.quota(a, k, n).total > 0);
    const camp = (a.campagnes || []).filter((c) => !c.done && c.until > n);
    const pend = a.results.filter((r) => r.pendingSync).length;
    const lastRes = L.TESTS.map((t) => L.history(a, t.id).slice(-1)[0]).filter(Boolean).sort((x, y) => y.at - x.at).slice(0, 3);
    const h = L.hourOf(n), salut = h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir";
    let nextHtml = `<div class="next-card empty-next"><div><strong>Aucun rendez-vous prévu</strong><small>Un psychologue peut vous recevoir dès cette semaine.</small></div><button class="btn primary small" data-a="go" data-r="praticiens">Réserver</button></div>`;
    if (next) {
      const p = L.praticien(next.prId), join = L.canJoin(next, n);
      nextHtml = `<div class="next-card">
        <div class="row">${prAvatar(p)}<div class="grow"><small class="eyebrow">Prochain rendez-vous</small><strong>${esc(L.prName(p))}</strong><small class="muted">${esc(p.specialite)}</small></div></div>
        <div class="next-meta"><span>${A.svg("calendar")}${relDay(next.start)}</span><span>${A.svg("clock")}${L.fmtT(next.start)}</span><span>${A.svg(next.mode === "video" ? "video" : "pin")}${next.mode === "video" ? "Vidéo" : "Cabinet"}</span></div>
        ${next.mode === "video" ? A.joinBtn(next, join, "block", "accueil") : `<button class="btn soft block" data-a="go" data-r="rdv">Voir le rendez-vous</button>`}
        ${next.mode === "video" && !join ? A.sim("time-to", `Aller à ${L.fmtT(next.start - C.accesVisioAvantMin * MIN)} (ouverture de la salle)`, { t: next.start - C.accesVisioAvantMin * MIN }) : ""}</div>`;
    }
    const shortcuts = [["praticiens", "search", "Consulter", "c-blue"], ["tests", "clipboard", "Faire un test", "c-orange"], ["ecoute", "phone", "Écoute", "c-teal"], ["urgences", "sos", "Urgence", "c-red"]];
    return `<section class="hero">
        <div class="hero-top"><div><p class="hero-hi">${salut},</p><h1>${esc(a.prenom)} 👋</h1></div><button class="hero-av" data-a="go" data-r="compte" aria-label="Mon compte">${esc(a.prenom[0] + a.nom[0])}</button></div>
        <p class="hero-sub">Comment vous sentez-vous aujourd'hui ?</p>
        ${nextHtml}
      </section>
      <div class="banners">
        ${!S().online ? banner("warn", "shield", "Hors ligne : tests, centre d'écoute et urgences restent disponibles.") : ""}
        ${pend ? banner("warn", "clock", `${pend} résultat(s) à synchroniser`) : ""}
        ${camp.map((c) => banner("invite", "gift", `<strong>Test offert</strong> · ${esc(L.test(c.testId).court)} jusqu'au ${L.fmtD(c.until).slice(0, 5)}`, `<button class="btn small primary" data-a="test-start" data-id="${c.testId}" data-src="campagne">Go</button>`)).join("")}
        ${!anyCredit && !sub ? banner("info", "sparkle", "Choisissez une offre pour commencer.", `<button class="btn small primary" data-a="go" data-r="offres">Offres</button>`) : ""}
        ${!L.profilComplet(a) ? banner("info", "user", "Complétez votre profil de santé", `<button class="btn small soft" data-a="go" data-r="compte" data-tab="sante">${A.svg("chevron")}</button>`) : ""}
      </div>
      <div class="shortcuts">${shortcuts.map(([r, ic, l, c]) => `<button class="sc" data-a="go" data-r="${r}"><span class="sc-ic ${c}">${A.svg(ic)}</span>${l}</button>`).join("")}</div>
      <div class="sec-head"><h2>Mes crédits</h2><button class="link" data-a="go" data-r="offres">Recharger</button></div>
      ${quotaTiles(a)}
      ${sub ? `<p class="small muted sub-line">${A.svg("sparkle")} ${esc(L.formule(sub.formule).nom)} · ${sub.autoRenew ? "renouvelé le" : "fin le"} ${L.fmtD(sub.periodEnd)}</p>` : ""}
      <div class="sec-head"><h2>Derniers résultats</h2><button class="link" data-a="go" data-r="tests" data-tab="resultats">Tout voir</button></div>
      ${lastRes.length ? `<div class="list-card">${lastRes.map((r) => `<a href="#" class="li-row" data-a="go" data-r="resultat" data-id="${r.id}" data-back="accueil"><span class="dot-ic ${r.result.couleur}"></span><span class="grow"><strong>${esc(L.test(r.testId).court)}</strong><small class="muted">${L.fmtD(r.at)}</small></span>${A.chip(r.result.couleur, r.result.indicateurs[0].niveau)}</a>`).join("")}</div>` : `<div class="list-card">${empty("Aucun test passé pour l'instant.")}</div>`}`;
  };

  /* ============================== PRATICIENS (M3) ============================== */
  A.titles.praticiens = "Praticiens";
  ui.filters = ui.filters || { q: "", spec: "", langue: "", mode: "", dispo: "" };
  const prFiltered = () => {
    const f = ui.filters, a = A.acc(), n = now();
    return L.PRATICIENS.filter((p) => {
      if (f.q && !(L.prName(p) + " " + p.specialite).toLowerCase().includes(f.q.toLowerCase())) return false;
      if (f.spec && p.specialite !== f.spec) return false;
      if (f.langue && !p.langues.includes(f.langue)) return false;
      if (f.mode && !p.modes.includes(f.mode)) return false;
      if (f.dispo) { const nx = L.nextFree(S(), p.id, a.email, n); if (!nx || nx > n + Number(f.dispo) * D) return false; }
      return true;
    });
  };
  const prList = () => {
    const a = A.acc(), n = now(), list = prFiltered();
    if (!list.length) return `<div class="empty-state">${A.svg("search")}<strong>Aucun praticien trouvé</strong><button class="btn soft small" data-a="pr-reset">Effacer les filtres</button></div>`;
    return `<p class="count-line">${list.length} praticien${list.length > 1 ? "s" : ""} · ${L.money(L.pass("pass-consultation").prix)} la séance</p>` + list.map((p) => {
      const r = L.rating(S(), p.id), nx = L.nextFree(S(), p.id, a.email, n);
      return `<a href="#" class="pr-row" data-a="go" data-r="praticien" data-id="${p.id}" data-back="praticiens">
        ${prAvatar(p, "lg")}
        <span class="grow"><strong>${esc(L.prName(p))}</strong><small class="muted">${esc(p.specialite)}</small>
          <span class="pr-meta">${r.n ? `<span class="rate">${A.svg("star")}${r.avg.toFixed(1)}</span>` : ""}${p.modes.includes("video") ? `<span>${A.svg("video")}Vidéo</span>` : ""}${p.modes.includes("cabinet") ? `<span>${A.svg("pin")}${esc(p.ville !== "—" ? p.ville : "Cabinet")}</span>` : ""}</span>
          ${nx ? `<span class="next-slot">${relDay(nx)} · ${L.fmtT(nx)}</span>` : `<span class="next-slot off">Complet</span>`}</span>
        <span class="chev">${A.svg("chevron")}</span></a>`;
    }).join("");
  };
  const activeFilters = () => ["langue", "mode", "dispo"].filter((k) => ui.filters[k]).length;
  A.pages.praticiens = () => {
    const f = ui.filters, nf = activeFilters();
    return `${head("Trouver un praticien")}
      <div class="searchbar">${A.svg("search")}<input type="search" value="${esc(f.q)}" data-c="pr-filter" data-k="q" placeholder="Nom, spécialité…" aria-label="Rechercher un praticien">
        <button type="button" class="filter-btn ${nf ? "on" : ""}" data-a="pr-filters" aria-label="Filtres${nf ? ` (${nf} actifs)` : ""}">${A.svg("filter")}${nf ? `<span class="badge-count">${nf}</span>` : ""}</button></div>
      <div class="chips-scroll" role="group" aria-label="Spécialité">${[["", "Tous"]].concat(L.SPECIALITES.map((s) => [s, s])).map(([v, l]) => `<button type="button" class="fchip ${f.spec === v ? "on" : ""}" data-a="pr-chip" data-v="${esc(v)}">${esc(l)}</button>`).join("")}</div>
      <div class="pr-list" id="pr-list">${prList()}</div>`;
  };
  A.change["pr-filter"] = (el) => { ui.filters[el.dataset.k] = el.value; document.getElementById("pr-list").innerHTML = prList(); };
  A.act["pr-chip"] = (d) => { ui.filters.spec = d.v; A.render(); };
  A.act["pr-reset"] = () => { ui.filters = { q: "", spec: "", langue: "", mode: "", dispo: "" }; ui.modal = null; A.render(); };
  const segGroup = (k, label, opts) => `<div class="sheet-group"><h4>${label}</h4><div class="chips-wrap">${opts.map(([v, l]) => `<button type="button" class="fchip ${ui.filters[k] === v ? "on" : ""}" data-a="pr-set" data-k="${k}" data-v="${v}">${l}</button>`).join("")}</div></div>`;
  A.act["pr-filters"] = () => A.modal(() => `<div class="sheet-head"><h2>Filtres</h2><button class="link" data-a="pr-reset">Réinitialiser</button></div>
      ${segGroup("mode", "Format", [["", "Tous"], ["video", "Vidéo"], ["cabinet", "Cabinet"]])}
      ${segGroup("dispo", "Disponibilité", [["", "Indifférent"], ["2", "Sous 48 h"], ["7", "Cette semaine"]])}
      ${segGroup("langue", "Langue", [["", "Toutes"], ["FR", "Français"], ["EN", "Anglais"]])}
      <button class="btn primary block mt" data-a="close">Voir ${prFiltered().length} praticien(s)</button>`, { cls: "sheet" });
  A.act["pr-set"] = (d) => { ui.filters[d.k] = d.v; A.render(); };

  A.titles.praticien = "Praticien";
  A.pages.praticien = (a) => {
    const p = L.praticien(ui.params.id), n = now();
    const r = L.rating(S(), p.id), avis = L.reviewsOf(S(), p.id).slice().reverse();
    const days = [];
    for (let i = 0; i < 21; i++) { const d = L.dayStart(n) + i * D; const free = L.slots(p.id, d, d + D).filter((t) => L.slotState(S(), p.id, t, a.email, n) === "libre"); days.push({ d, free }); }
    const firstFree = days.find((x) => x.free.length);
    const day = Number(ui.params.day) || (firstFree ? firstFree.d : days[0].d);
    const sel = days.find((x) => x.d === day) || days[0];
    const all = L.slots(p.id, sel.d, sel.d + D);
    return `<section class="profile">
        ${prAvatar(p, "xl")}<h1>${esc(L.prName(p))}</h1><p class="muted">${esc(p.specialite)}</p>
        <div class="stats"><div><strong>${p.experience} ans</strong><small>d'expérience</small></div><div><strong>${r.n ? `${A.svg("star")}${r.avg.toFixed(1)}` : "—"}</strong><small>${r.n} avis</small></div><div><strong>${p.langues.join(" · ")}</strong><small>langues</small></div></div>
      </section>
      <p class="bio">${esc(p.bio)}</p>
      <div class="pr-tags">${p.modes.map((m) => `<span class="tag">${A.svg(m === "video" ? "video" : "pin")}${m === "video" ? "Vidéo" : esc(p.lieu)}</span>`).join("")}<span class="tag">${A.svg("clock")}${C.dureeSeanceMin} min · ${L.money(L.pass("pass-consultation").prix)}</span></div>
      <div class="sec-head"><h2>Choisir un créneau</h2><small class="muted">${C.fuseau}</small></div>
      <div class="day-strip" role="tablist" aria-label="Jour">${days.map((x) => { const dt = new Date(x.d); return `<button type="button" role="tab" aria-selected="${x.d === sel.d}" class="day-pill ${x.d === sel.d ? "on" : ""} ${x.free.length ? "" : "none"}" data-a="go" data-r="praticien" data-id="${p.id}" data-day="${x.d}" data-back="praticiens"><small>${["dim", "lun", "mar", "mer", "jeu", "ven", "sam"][dt.getUTCDay()]}</small><strong>${dt.getUTCDate()}</strong><i>${x.free.length || ""}</i></button>`; }).join("")}</div>
      <div class="slot-grid">${all.length ? all.map((t) => { const st = L.slotState(S(), p.id, t, a.email, n); return st === "libre" ? `<button class="slot" data-a="pick-slot" data-pr="${p.id}" data-t="${t}">${L.fmtT(t)}</button>` : `<span class="slot off" title="${st === "passé" ? "Passé" : st === "verrouillé" ? "En cours de réservation" : "Déjà réservé"}">${L.fmtT(t)}</span>`; }).join("") : `<p class="muted small">Pas de consultation ce jour-là.</p>`}</div>
      <div class="sec-head"><h2>Avis</h2>${r.n ? `<small class="muted">${A.svg("shield")} vérifiés</small>` : ""}</div>
      ${avis.length ? `<div class="h-scroll">${avis.slice(0, 6).map((v) => `<div class="review"><span class="stars">${stars(v.note)}</span><p>${v.commentaire ? esc(v.commentaire) : "<em>Sans commentaire</em>"}</p><small class="muted">${esc(v.auteur)}</small></div>`).join("")}</div>` : `<p class="muted small">Aucun avis pour l'instant.</p>`}`;
  };
  A.act["pick-slot"] = (d) => {
    if (!S().online) return A.offline("La réservation nécessite une connexion.");
    const a = A.acc(), t = Number(d.t);
    const r = L.lockSlot(S(), d.pr, t, a.email, now());
    if (!r.ok) { A.toast(r.err, "err"); return A.render(); }
    A.save(); A.go("reserver", { id: d.pr, t, back: "praticiens" });
  };

  /* ---------- Réservation ---------- */
  A.titles.reserver = "Réserver";
  A.pages.reserver = (a) => {
    const p = L.praticien(ui.params.id), t = Number(ui.params.t), n = now();
    const lk = S().locks[L.slotKey(p.id, t)];
    if (!lk || lk.email !== a.email || lk.until <= n) return `<div class="empty-state">${A.svg("clock")}<strong>Créneau libéré</strong><p class="muted small">Le délai de ${C.verrouCreneauMin} min est dépassé. Aucun montant n'a été débité.</p>
      <button class="btn primary" data-a="go" data-r="praticien" data-id="${p.id}" data-back="praticiens">Choisir un autre créneau</button></div>`;
    const q = L.quota(a, "consultation", n), prix = L.pass("pass-consultation").prix;
    const def = q.abonnement ? "abonnement" : q.pass ? "pass" : "paiement";
    const opt = (name, v, on, dis, title, sub, ic) => `<label class="option ${dis ? "disabled" : ""}"><input type="radio" name="${name}" value="${v}" ${dis ? "disabled" : ""} ${on ? "checked" : ""}><span class="opt-ic">${A.svg(ic)}</span><span class="grow"><strong>${title}</strong><small>${sub}</small></span></label>`;
    return `${head("Confirmer")}
      <div class="timer-pill">${A.svg("clock")} Réservé pour vous <strong data-until="${lk.until}">${Math.floor((lk.until - n) / 60000)}:00</strong></div>
      <form data-f="book" class="stack">
        <div class="summary-card">${prAvatar(p, "lg")}<div><strong>${esc(L.prName(p))}</strong><small class="muted">${esc(p.specialite)}</small><span class="next-meta"><span>${A.svg("calendar")}${relDay(t)}</span><span>${A.svg("clock")}${L.fmtT(t)}</span></span></div></div>
        <div><h4 class="lbl-sec">Format</h4>${p.modes.map((m, i) => opt("mode", m, i === 0, false, m === "video" ? "Vidéo" : "Au cabinet", m === "video" ? "Depuis votre téléphone" : esc(p.lieu), m === "video" ? "video" : "pin")).join("")}</div>
        <div><h4 class="lbl-sec">Règlement</h4>
          ${opt("pay", "abonnement", def === "abonnement", !q.abonnement, "Mon abonnement", q.abonnement ? `Reste ${q.abonnement} ce mois-ci` : "Épuisé ce mois-ci", "sparkle")}
          ${opt("pay", "pass", def === "pass", !q.pass, "Mon pass", q.pass ? `${q.pass} disponible(s)` : "Aucun pass", "card")}
          ${opt("pay", "paiement", def === "paiement", false, `Payer ${L.money(prix)}`, "Mobile Money ou carte", "phone")}</div>
        <label class="switch"><input type="checkbox" name="share"><span><strong>Partager mon dossier</strong><br><small class="muted">Facultatif · retirable à tout moment</small></span></label>
        <details class="info"><summary>Conditions d'annulation</summary><p class="small">Gratuite jusqu'à 48 h avant · 24–48 h : report possible · moins de 24 h : ni remboursement ni report.</p></details>
        <div class="sticky-cta"><button type="button" class="btn ghost" data-a="book-cancel" data-pr="${p.id}" data-t="${t}">Annuler</button><button class="btn primary grow">Confirmer</button></div>
      </form>
      ${A.sim("sim-other-patient", "Un autre patient tente de réserver ce créneau", { pr: p.id, t })}${A.sim("time-to", "Avancer de 15 min (verrou expiré)", { t: n + C.verrouCreneauMin * MIN + 1000 })}`;
  };
  A.act["book-cancel"] = (d) => { L.releaseLock(S(), d.pr, Number(d.t), A.acc().email); A.save(); A.go("praticien", { id: d.pr, back: "praticiens" }); };
  A.act["sim-other-patient"] = (d) => {
    const r = L.lockSlot(S(), d.pr, Number(d.t), "autre.patient@exemple.test", now());
    A.toast(r.ok ? "Anomalie : l'autre patient a obtenu le créneau !" : "Autre patient : « " + r.err + " » → zéro double réservation.", r.ok ? "err" : "info");
  };
  A.forms.book = (d) => {
    if (!S().online) return A.offline("La réservation nécessite une connexion.");
    const a = A.acc(), req = { prId: ui.params.id, start: Number(ui.params.t), mode: d.mode, pay: d.pay, share: !!d.share };
    const after = (r) => { if (r && r.booking) A.go("rdv-ok", { id: r.booking.id, back: "rdv" }); };
    if (d.pay === "paiement") {
      const p = L.praticien(req.prId);
      return A.payment({ titre: `Consultation — ${L.prName(p)}`, lignes: [L.fmtLong(req.start)], montant: L.pass("pass-consultation").prix,
        onPay: (moyen, issue) => L.book(S(), a, Object.assign({ moyen }, req), now(), { issue }), done: () => `<div class="notice ok">Paiement confirmé, rendez-vous enregistré. Reçu envoyé par e-mail.</div>`, after });
    }
    const r = L.book(S(), a, req, now());
    if (!r.ok) { A.toast(r.err, "err"); return A.commit(); }
    A.save(); after(r);
  };
  A.titles["rdv-ok"] = "Rendez-vous confirmé";
  A.pages["rdv-ok"] = (a) => {
    const b = S().bookings.find((x) => x.id === ui.params.id); if (!b) return "";
    const p = L.praticien(b.prId), pur = b.pay.purchaseId && a.purchases.find((x) => x.id === b.pay.purchaseId);
    return `<div class="card success-card"><div class="big-check" aria-hidden="true">✓</div><h1>Rendez-vous confirmé</h1>
      <p><strong>${esc(L.prName(p))}</strong> — ${L.fmtLong(b.start)} (${C.fuseau})<br>${b.mode === "video" ? "🎥 Téléconsultation : la salle ouvrira 10 minutes avant." : "🏢 " + esc(p.lieu)}</p>
      <p>${A.statusChip(b.status)} · Règlement : ${payLabel(b)}</p>
      <p class="small muted">Rappels automatiques 48 h, 24 h et 1 h avant la séance, selon vos préférences de notification.</p>
      <div class="row wrap center-row">${pur ? `<button class="btn ghost" data-a="receipt" data-id="${pur.id}">Voir le reçu</button>` : ""}<button class="btn primary" data-a="go" data-r="rdv">Mes rendez-vous</button></div></div>`;
  };

  /* ============================== MES RENDEZ-VOUS (M3, M5) ============================== */
  A.titles.rdv = "Mes rendez-vous";
  A.pages.rdv = (a) => {
    const tab = ui.params.tab || "avenir", n = now(), all = myBookings(a);
    const lists = { avenir: upcoming(a), passes: all.filter((b) => b.status === "Terminé").sort((x, y) => y.start - x.start), annules: all.filter((b) => b.status === "Annulé").sort((x, y) => y.start - x.start) };
    const list = lists[tab];
    return `${head("Mes rendez-vous", "", `<button class="btn primary small" data-a="go" data-r="praticiens">${A.svg("plus")} Nouveau</button>`)}
      ${tabs("rdv", tab, [["avenir", `À venir (${lists.avenir.length})`], ["passes", `Passés (${lists.passes.length})`], ["annules", `Annulés (${lists.annules.length})`]])}
      <div class="stack">${list.length ? list.map((b) => rdvCard(a, b, n)).join("") : empty(tab === "avenir" ? "Aucun rendez-vous à venir." : "Rien ici pour l'instant.")}</div>
      ${tab === "avenir" ? `<div class="sim-box">${A.sim("sim-403", "Tenter d'ouvrir la salle vidéo d'un autre patient")}</div>` : ""}`;
  };
  function rdvCard(a, b, n) {
    const p = L.praticien(b.prId), pol = L.cancelPolicy(b, n), join = L.canJoin(b, n);
    const pur = b.pay.purchaseId && a.purchases.find((x) => x.id === b.pay.purchaseId);
    const rv = b.review;
    return `<article class="rdv-card">
      <div class="row">${prAvatar(p, "lg")}<div class="grow"><div class="between"><strong>${esc(L.prName(p))}</strong>${A.statusChip(b.status)}</div>
      <small class="muted">${esc(p.specialite)}${b.reports ? ` · reporté ${b.reports}×` : ""}</small>
      <span class="next-meta mt-xs"><span>${A.svg("calendar")}${relDay(b.start)}</span><span>${A.svg("clock")}${L.fmtT(b.start)}</span><span>${A.svg(b.mode === "video" ? "video" : "pin")}${b.mode === "video" ? "Vidéo" : "Cabinet"}</span></span></div></div>
      <div class="row wrap mt">
        ${b.mode === "video" && L.activeStatus(b.status) && b.start + 60 * MIN > n ? A.joinBtn(b, join, "small", "rdv") : ""}
        ${b.status === "Programmé" && b.start > n ? `${pol.report ? `<button class="btn soft small" data-a="rdv-report" data-id="${b.id}">Reporter</button>` : ""}<button class="btn ghost small" data-a="rdv-cancel" data-id="${b.id}">Annuler</button>` : ""}
        ${L.canReview(b) ? `<button class="btn primary small" data-a="review" data-id="${b.id}">${A.svg("star")} Évaluer</button>` : ""}
        ${rv ? A.chip(rv.statut === "Publié" ? "green" : rv.statut === "Refusé" ? "grey" : "orange", `Avis ${rv.note}★ · ${rv.statut}`) : ""}
        ${pur ? `<button class="btn ghost small" data-a="receipt" data-id="${pur.id}">Reçu</button>` : ""}
      </div>
      <details class="mt"><summary>Historique · ${payLabel(b)}</summary><ul class="timeline">${b.history.map((h) => `<li><small>${L.fmtDT(h.at)}</small> ${esc(h.text)}</li>`).join("")}</ul>
        ${b.status === "Programmé" ? `<p class="small muted">Rappels : ${[48, 24, 1].map((h) => `${h} h → ${b.reminders[h] || "prévu le " + L.fmtDT(b.start - h * H)}`).join(" · ")}</p>` : ""}</details>
      <div class="sim-row">
        ${b.mode === "video" && L.activeStatus(b.status) && !join && b.start > n ? A.sim("time-to", `Aller à ${L.fmtT(b.start - C.accesVisioAvantMin * MIN)} le ${L.fmtD(b.start)}`, { t: b.start - C.accesVisioAvantMin * MIN }) : ""}
        ${L.activeStatus(b.status) ? A.sim("sim-pr-open", "Le praticien ouvre votre dossier", { pr: b.prId }) : ""}
        ${rv && rv.statut === "En modération" ? A.sim("sim-moderate", "Modération : publier l'avis", { id: b.id, ok: 1 }) + A.sim("sim-moderate", "Modération : refuser", { id: b.id, ok: 0 }) : ""}
      </div></article>`;
  }
  A.act["sim-403"] = () => { const other = S().bookings.find((b) => b.patient !== A.acc().email) || { id: "rdv-inconnu" }; const r = L.joinCheck(S(), A.acc().email, other.id, now()); A.modal(() => `<h2>Accès refusé</h2><div class="notice danger">${esc(r.err || "Accès refusé (403).")}</div><p class="small muted">Le contrôle est fait par le serveur : l'identifiant de salle seul ne suffit pas, et aucun secret du moteur vidéo n'est présent dans le navigateur.</p><div class="modal-actions"><button class="btn primary" data-a="close">Fermer</button></div>`); };
  A.act["sim-pr-open"] = (d) => { const ok = L.praticienOpens(S(), A.acc(), d.pr, now()); A.commit(); A.toast(ok ? "Accès autorisé et tracé : visible dans Mon dossier › Journal des accès." : "Accès refusé (consentement absent) — tentative tracée dans votre journal.", ok ? "info" : "warn"); };
  A.act["sim-moderate"] = (d) => { const b = S().bookings.find((x) => x.id === d.id); L.moderate(b, d.ok === "1"); A.commit(); };
  A.act["rdv-cancel"] = (d) => {
    const a = A.acc(), b = S().bookings.find((x) => x.id === d.id), pol = L.cancelPolicy(b, now());
    const impact = pol.restitution ? (b.pay.source === "abonnement" ? "L'unité de consultation revient à votre abonnement (si le mois en cours n'est pas terminé, sinon un crédit vous est ajouté)." : b.pay.source === "pass" ? "L'unité revient sur votre pass consultation." : `Un crédit consultation valable ${L.pass("pass-consultation").validiteJ} jours vous est ajouté.`) : "Aucune restitution.";
    A.modal(() => `<h2>Annuler ce rendez-vous ?</h2><p><strong>${esc(L.prName(L.praticien(b.prId)))}</strong> — ${L.fmtLong(b.start)}</p>
      <div class="notice ${pol.zone === "libre" ? "ok" : pol.zone === "intermediaire" ? "warn" : "danger"}"><strong>${pol.texte}</strong><br>${impact}</div>
      ${pol.report ? `<p>Vous préférez déplacer la séance ? <button class="link" data-a="rdv-report" data-id="${b.id}">Reporter plutôt</button></p>` : ""}
      <div class="modal-actions"><button class="btn ghost" data-a="close">Garder le rendez-vous</button><button class="btn danger" data-a="rdv-cancel-ok" data-id="${b.id}">Confirmer l'annulation</button></div>`);
  };
  A.act["rdv-cancel-ok"] = (d) => { const r = L.cancel(S(), A.acc(), S().bookings.find((x) => x.id === d.id), now()); ui.modal = null; if (!r.ok) A.toast(r.err, "err"); else A.toast(r.restitution ? "Rendez-vous annulé, unité restituée." : "Rendez-vous annulé."); A.commit(); };
  A.act["rdv-report"] = (d) => {
    const b = S().bookings.find((x) => x.id === d.id);
    const render = () => {
      const tg = L.reportTargets(S(), b, now()), byDay = {};
      tg.forEach((t) => { const k = L.dayStart(t); (byDay[k] = byDay[k] || []).push(t); });
      return `<h2>Reporter la séance</h2><p class="small muted">Créneaux libres du même praticien, jusqu'au ${L.fmtD(b.start + C.reportMaxJours * D)} (2 semaines après la date initiale).</p>
        ${Object.keys(byDay).length ? `<div class="report-days">${Object.keys(byDay).map((k) => `<div><div class="cal-h">${L.fmtJour(Number(k))}</div><div class="row wrap">${byDay[k].map((t) => `<button class="slot" data-a="rdv-report-ok" data-id="${b.id}" data-t="${t}">${L.fmtT(t)}</button>`).join("")}</div></div>`).join("")}</div>` : empty("Aucun créneau libre dans les 2 semaines. Vous pouvez annuler (si plus de 48 h) ou contacter le support.")}
        <div class="modal-actions"><button class="btn ghost" data-a="close">Fermer</button></div>`;
    };
    A.modal(render);
  };
  A.act["rdv-report-ok"] = (d) => { const r = L.report(S(), A.acc(), S().bookings.find((x) => x.id === d.id), Number(d.t), now()); ui.modal = null; A.toast(r.ok ? "Rendez-vous reporté." : r.err, r.ok ? "ok" : "err"); A.commit(); };
  A.act.review = (d) => {
    const b = S().bookings.find((x) => x.id === d.id);
    if (!L.canReview(b)) return A.toast(b.review ? "Vous avez déjà donné votre avis pour cette séance." : "Séance non terminée.", "warn");
    A.modal(() => `<h2>Votre avis sur ${esc(L.prName(L.praticien(b.prId)))}</h2><p class="small muted">Séance du ${L.fmtD(b.start)} · un seul avis par séance · publié après modération.</p>
      <form data-f="review" class="stack"><input type="hidden" name="id" value="${b.id}">
        <fieldset class="stars-input"><legend>Note</legend>${[5, 4, 3, 2, 1].map((n) => `<input type="radio" id="st${n}" name="note" value="${n}"><label for="st${n}" title="${n} étoile${n > 1 ? "s" : ""}">★</label>`).join("")}</fieldset>
        <label class="field"><span>Commentaire (facultatif)</span><textarea name="commentaire" maxlength="500" rows="3" placeholder="Ce qui vous a aidé… (évitez les informations personnelles ou médicales)"></textarea></label>
        <label class="check"><input type="checkbox" name="anonyme" checked> <span>Publier de façon anonyme (sinon, seul votre prénom apparaît)</span></label>
        <div class="modal-actions"><button type="button" class="btn ghost" data-a="close">Plus tard</button><button class="btn primary">Envoyer mon avis</button></div></form>`);
  };
  A.forms.review = (d) => { const b = S().bookings.find((x) => x.id === d.id); const r = L.submitReview(S(), b, Number(d.note), d.commentaire, !!d.anonyme, now()); if (!r.ok) return A.toast(r.err, "err"); ui.modal = null; A.toast("Merci ! Votre avis sera publié après modération."); A.commit(); };

  /* ============================== TÉLÉCONSULTATION (M4) ============================== */
  A.titles.visio = "Téléconsultation";
  const V = () => { if (!ui.visio || ui.visio.id !== ui.params.id) ui.visio = { id: ui.params.id, phase: "precheck", mic: true, cam: true, audioOnly: false, perm: "ok", chat: [], chatOpen: false, quality: "bonne", seen: 0 }; return ui.visio; };
  const prInit = (p) => esc(p.prenom[0] + p.nom.replace(/[^A-Z]/g, "")[0]);
  const vBtn = (k, on, ic, label, extra) => `<button type="button" class="vbtn ${on ? "" : "off"} ${extra || ""}" data-a="v-toggle" data-k="${k}" aria-pressed="${!on}" aria-label="${label}">${A.svg(ic)}</button>`;
  A.pages.visio = (a) => {
    const chk = L.joinCheck(S(), a.email, ui.params.id, now()), v = V();
    const b = S().bookings.find((x) => x.id === ui.params.id);
    if (b && b.status === "Terminé") v.phase = "fin";
    if (!chk.ok && v.phase !== "fin") return `${head("Salle indisponible")}<div class="empty-state">${A.svg(chk.code === 403 ? "shield" : "clock")}<strong>${esc(chk.err)}</strong><button class="btn primary" data-a="go" data-r="rdv">Mes rendez-vous</button></div>`;
    const p = L.praticien(b.prId), online = S().online, permOk = v.perm === "ok";
    const unread = v.chat.filter((m) => m.from === "pr").length - v.seen;
    if (v.phase === "precheck") return `
      <div class="pre-card"><div class="preview ${v.cam && permOk ? "" : "off"}">${!permOk ? `${A.svg("x")}<small>Caméra non autorisée</small>` : v.cam ? `<span class="self-av">${esc(a.prenom[0])}</span><small>Aperçu (simulé)</small>` : `<small>Caméra coupée</small>`}
        <div class="pre-ctrl">${vBtn("mic", v.mic && permOk, v.mic ? "mic" : "micoff", v.mic ? "Couper le micro" : "Activer le micro")}${vBtn("cam", v.cam && permOk, v.cam ? "cam" : "camoff", v.cam ? "Couper la caméra" : "Activer la caméra")}</div></div>
        <div class="pre-who">${prAvatar(p)}<div><strong>${esc(L.prName(p))}</strong><small class="muted">${relDay(b.start)} · ${L.fmtT(b.start)}</small></div></div>
        <ul class="check-pills"><li class="${permOk ? "ok" : "ko"}">${permOk ? "✓" : "✕"} Caméra</li><li class="${permOk ? "ok" : "ko"}">${permOk ? "✓" : "✕"} Micro${permOk && v.mic ? ` <span class="meter on" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>` : ""}</li><li class="${online ? "ok" : "ko"}">${online ? "✓ Connexion" : "✕ Pas de connexion"}</li></ul>
        ${!permOk ? `<div class="banner warn"><span class="dot-ic orange">${A.svg("shield")}</span><div class="grow small"><strong>Autorisez caméra et micro</strong><br>Icône 🔒 de la barre d'adresse (ou Réglages › LAMIFI), puis « Réessayer ».</div></div>
          <div class="row"><button class="btn soft grow" data-a="v-perm" data-v="ok">Réessayer</button><button class="btn ghost grow" data-a="v-audio-only">Audio seul</button></div>` : ""}
        ${!online ? `<p class="small err center">Reconnectez-vous pour entrer dans la salle.</p>` : ""}
        <button class="btn primary block big" data-a="v-enter" ${!online ? "disabled" : ""}>${A.svg("video")} Entrer dans la salle</button>
        <details class="info"><summary>${A.svg("shield")} Séance chiffrée</summary><p class="small">La connexion vidéo est chiffrée. Aucune clé du service vidéo n'est stockée dans votre navigateur : LAMIFI délivre un jeton temporaire valable pour cette séance uniquement.</p></details></div>
      ${A.sim("v-perm", "Autorisation caméra / micro refusée", { v: "refusee" })}`;
    if (v.phase === "attente") return `<div class="v-wait">
        <div class="breath">${prAvatar(p, "xl")}</div>
        <h2>${esc(L.prName(p))} va vous rejoindre</h2>
        <p class="muted">${b.start > now() ? `Début dans <strong data-until="${b.start}">…</strong>` : "D'un instant à l'autre"} · la séance démarre automatiquement.</p>
        <div class="v-wait-ctrl">${vBtn("mic", v.mic, v.mic ? "mic" : "micoff", "Micro")}${vBtn("cam", v.cam && !v.audioOnly, v.cam ? "cam" : "camoff", "Caméra")}
          <button type="button" class="vbtn ${v.chatOpen ? "on" : ""}" data-a="v-chat-open" aria-label="Messages">${A.svg("chat")}${unread > 0 ? `<span class="badge-n">${unread}</span>` : ""}</button></div>
        <button class="btn ghost" data-a="v-leave">Quitter la salle d'attente</button>
        ${v.chatOpen ? chatSheet(v) : ""}</div>
      ${A.sim("v-pr-join", "Le praticien rejoint la séance")}${A.sim("v-pr-msg", "Le praticien envoie un message")}`;
    if (v.phase === "reconnexion") return `<div class="visio full"><div class="v-overlay"><div class="spinner" aria-hidden="true"></div><p>Connexion perdue. Reconnexion à la même salle…</p><small>La séance reste « En cours » côté praticien.</small></div></div>`;
    if (v.phase === "fin") return `<div class="success-card"><div class="big-check" aria-hidden="true">${A.svg("check")}</div><h1>Séance terminée</h1><p class="muted">Retrouvez-la dans vos rendez-vous passés.</p>
      ${L.canReview(b) ? `<button class="btn primary block" data-a="review" data-id="${b.id}">${A.svg("star")} Évaluer la séance</button>` : ""}<button class="btn ghost block" data-a="go" data-r="rdv" data-tab="passes">Mes rendez-vous</button></div>`;
    const started = (b.history.find((h) => /démarrée/.test(h.text)) || { at: now() }).at;
    const el = Math.max(0, now() - started);
    return `<div class="visio full">
      <div class="v-stage"><div class="v-remote ${v.audioOnly ? "audio" : ""}"><span class="pr-av xl">${prInit(p)}</span><span class="v-name">${esc(L.prName(p))}</span>${v.audioOnly ? '<span class="v-badge">Audio seul</span>' : ""}</div>
        <div class="v-self ${v.cam && !v.audioOnly ? "" : "off"}">${v.cam && !v.audioOnly ? esc(a.prenom[0]) : A.svg("camoff")}</div>
        <div class="v-top"><span class="v-pill ${v.quality === "bonne" ? "" : "warn"}">● ${v.quality === "bonne" ? "Bonne connexion" : "Connexion faible"}</span><span class="v-pill">${Math.floor(el / 60000)} min</span></div>
        <div class="v-controls">
          ${vBtn("mic", v.mic, v.mic ? "mic" : "micoff", "Micro")}${vBtn("cam", v.cam && !v.audioOnly, v.cam ? "cam" : "camoff", "Caméra", v.audioOnly ? "dis" : "")}
          <button type="button" class="vbtn ${v.audioOnly ? "on" : ""}" data-a="v-toggle" data-k="audioOnly" aria-pressed="${v.audioOnly}" aria-label="Audio seul">${A.svg("phone")}</button>
          <button type="button" class="vbtn ${v.chatOpen ? "on" : ""}" data-a="v-chat-open" aria-label="Messages">${A.svg("chat")}${unread > 0 ? `<span class="badge-n">${unread}</span>` : ""}</button>
          <button type="button" class="vbtn hang" data-a="v-leave" aria-label="Quitter">${A.svg("hangup")}</button></div>
        ${v.chatOpen ? chatSheet(v) : ""}</div>
      <p class="small muted center">Seul votre praticien termine la séance : vous pouvez revenir si vous quittez.</p></div>
      ${A.sim("v-lowband", "Débit faible (bascule en audio seul)")}${A.sim("v-drop", "Coupure réseau passagère")}${A.sim("v-pr-msg", "Le praticien envoie un message")}${A.sim("v-pr-end", "Le praticien termine la séance")}`;
  };
  const chatSheet = (v) => `<div class="v-sheet" role="dialog" aria-label="Messages"><div class="sheet-head"><strong>Messages</strong><button type="button" class="icon-btn sm" data-a="v-chat-open" aria-label="Fermer">${A.svg("x")}</button></div>
    <div class="chat-list">${v.chat.length ? v.chat.map((m) => `<div class="msg ${m.from}"><span>${esc(m.text)}</span><small>${L.fmtT(m.at)}</small></div>`).join("") : '<p class="muted small">Écrivez au praticien (texte uniquement).</p>'}</div>
    <form data-f="v-chat" class="composer"><label class="sr-only" for="vchat">Message</label><input id="vchat" name="text" class="grow" maxlength="300" placeholder="Écrire un message…" autocomplete="off"><button class="icon-btn send" aria-label="Envoyer">${A.svg("chevron")}</button></form></div>`;
  A.act["v-chat-open"] = () => { const v = V(); v.chatOpen = !v.chatOpen; v.seen = v.chat.filter((m) => m.from === "pr").length; A.render(); };
  A.act["v-toggle"] = (d) => { const v = V(); v[d.k] = !v[d.k]; A.render(); };
  A.act["v-perm"] = (d) => { V().perm = d.v; A.render(); };
  A.act["v-audio-only"] = () => { const v = V(); v.audioOnly = true; v.cam = false; v.perm = "ok"; A.toast("Audio seul activé."); A.render(); };
  A.act["v-enter"] = () => {
    if (!ui.joinOk[V().id]) return A.act["join-ask"]({ id: V().id, enter: 1 }); // arrivée directe (lien, notification) : le rappel s'affiche quand même
    const v = V(), b = S().bookings.find((x) => x.id === v.id); v.phase = b.status === "En cours" ? "appel" : "attente"; A.render();
    // Simulation : le praticien rejoint seul après quelques secondes (forçable depuis le tiroir « Maquette »).
    if (v.phase === "attente") setTimeout(() => { if (ui.visio === v && v.phase === "attente" && ui.route === "visio") A.act["v-pr-join"](); }, 6000);
  };
  A.act["v-leave"] = () => A.modal(() => `<h2>Quitter la salle ?</h2><p>La séance reste en cours : vous pourrez revenir tant que votre praticien ne l'a pas terminée.</p><div class="modal-actions"><button class="btn ghost" data-a="close">Rester</button><button class="btn danger" data-a="v-leave-ok">Quitter</button></div>`);
  A.act["v-leave-ok"] = () => { const v = V(); v.phase = "precheck"; A.go("rdv"); };
  A.act["v-pr-join"] = () => { const v = V(), b = S().bookings.find((x) => x.id === v.id); L.praticienStart(b, now()); v.phase = "appel"; v.chat.push({ from: "pr", text: "Bonjour, je suis là. Vous m'entendez bien ?", at: now() }); A.commit(); };
  A.act["v-pr-msg"] = () => { const v = V(); v.chat.push({ from: "pr", text: "Prenez votre temps, je vous écoute.", at: now() }); v.chatOpen = true; v.seen = v.chat.filter((m) => m.from === "pr").length; A.render(); };
  A.forms["v-chat"] = (d) => { if (!d.text || !d.text.trim()) return; V().chat.push({ from: "me", text: d.text.trim(), at: now() }); A.render(); const i = document.getElementById("vchat"); if (i) i.focus(); };
  A.act["v-lowband"] = () => { const v = V(); v.quality = "faible"; v.audioOnly = true; A.toast("Connexion faible : passage automatique en audio seul.", "warn"); A.render(); };
  A.act["v-drop"] = () => { const v = V(); v.phase = "reconnexion"; A.render(); setTimeout(() => { if (ui.visio === v && v.phase === "reconnexion") { v.phase = "appel"; v.quality = "bonne"; A.toast("Reconnecté à la même salle : la séance est toujours « En cours »."); A.render(); } }, 2500); };
  A.act["v-pr-end"] = () => { const v = V(), b = S().bookings.find((x) => x.id === v.id); L.praticienEnd(S(), b, now()); v.phase = "fin"; A.commit(); };

  /* ============================== TESTS (M7) ============================== */
  A.titles.tests = "Tests";
  A.pages.tests = (a) => {
    const tab = ui.params.tab || "catalogue", n = now(), q = L.quota(a, "test", n);
    const camp = (a.campagnes || []).filter((c) => !c.done && c.until > n);
    const top = `${head("Tests")}
      ${tabs("tests", tab, [["catalogue", "Catalogue"], ["resultats", `Mes résultats (${a.results.length})`]])}`;
    if (tab === "resultats") {
      const done = L.TESTS.filter((t) => a.results.some((r) => r.testId === t.id));
      return top + (done.length ? done.map((t) => {
        const hist = L.history(a, t.id), all = a.results.filter((r) => r.testId === t.id);
        return `<div class="card"><div class="between"><h3>${esc(t.nom)}</h3><span class="small muted">${all.length} passation(s)</span></div>
          ${hist.length >= 2 ? A.lineChart(hist, t) : ""}
          <ul class="list">${(ui.histOpen[t.id] ? all : all.slice(0, 1)).map((r) => `<li><a href="#" class="between" data-a="go" data-r="resultat" data-id="${r.id}" data-back="tests"><span>${L.fmtDT(r.at)}${r.debrief ? ` · débriefing : ${esc(r.debrief.status)}` : ""}</span>${r.pendingSync ? A.chip("orange", "À synchroniser") : A.chip(r.result.couleur, r.result.indicateurs[0].niveau)}</a></li>`).join("")}</ul>
          ${all.length > 1 ? `<button type="button" class="btn soft small block mt" data-a="hist-toggle" data-id="${t.id}" aria-expanded="${!!ui.histOpen[t.id]}">${ui.histOpen[t.id] ? "Masquer l'historique" : `Voir l'historique (${all.length - 1} de plus)`}</button>` : ""}</ul></div>`;
      }).join("") : empty("Vous n'avez pas encore passé de test."));
    }
    return top + `
      <div class="credit-strip"><span>${A.svg("clipboard")} <strong>${q.total}</strong> test(s) disponible(s)</span><button class="link" data-a="go" data-r="offres">Obtenir</button></div>
      ${!L.profilComplet(a) ? A.banner("info", "user", "Complétez votre profil de santé avant le premier test.", `<button class="btn small primary" data-a="go" data-r="compte" data-tab="sante">Compléter</button>`) : ""}
      ${camp.map((c) => A.banner("invite", "gift", `<strong>Offert par votre entreprise</strong> · ${esc(L.test(c.testId).court)}<br><small>Résultats strictement personnels</small>`, `<button class="btn small primary" data-a="test-start" data-id="${c.testId}" data-src="campagne">Go</button>`)).join("")}
      <div class="test-list">${L.TESTS.map((t) => {
        const last = L.history(a, t.id).slice(-1)[0], pass = a.passations[t.id];
        const answered = pass ? Object.keys(pass.responses).length : 0, total = pass ? L.visibleIdx(t, L.respMap(pass)).length : 0;
        return `<article class="test-item">
          <span class="test-ic c-${TEST_COL[t.id] || "blue"}">${A.svg(TEST_IC[t.id] || "clipboard")}</span>
          <div class="grow"><small class="eyebrow">${esc(t.theme)}${L.estGratuit(t.id) ? ' · <span class="free">Gratuit</span>' : ""}</small><h3>${esc(t.nom.replace(/\s*\(.*\)$/, ""))}</h3>
            <small class="muted">${t.minutes} min · ${t.items.length} questions</small>
            ${last ? `<div class="mt-xs">${A.chip(last.result.couleur, last.result.indicateurs[0].niveau)} <small class="muted">${L.fmtD(last.at).slice(0, 5)}</small></div>` : ""}
            ${pass ? `<div class="progress" aria-label="Progression"><span style="width:${(answered / total) * 100}%"></span></div>` : ""}</div>
          ${pass ? `<button class="btn primary small" data-a="go" data-r="passation" data-id="${t.id}" data-back="tests">Reprendre</button>` : `<button class="btn ${q.total || L.estGratuit(t.id) ? "soft" : "ghost"} small" data-a="test-start" data-id="${t.id}">${q.total || L.estGratuit(t.id) ? "Démarrer" : L.money(L.pass("pass-test").prix)}</button>`}</article>`;
      }).join("")}</div>
      <p class="small muted center">Outil d'orientation, pas un diagnostic médical.</p>`;
  };
  ui.histOpen = ui.histOpen || {};
  A.act["hist-toggle"] = (d) => { ui.histOpen[d.id] = !ui.histOpen[d.id]; A.render(); };
  A.act["test-start"] = (d) => {
    const a = A.acc(), t = L.test(d.id), n = now();
    if (a.passations[t.id]) return A.go("passation", { id: t.id, back: "tests" });
    if (!L.profilComplet(a)) return A.modal(() => `<h2>Profil de santé requis</h2><p>Pour interpréter vos réponses (et préparer un éventuel débriefing), nous avons besoin de quelques informations générales : âge, situation familiale, antécédents, traitements…</p><div class="modal-actions"><button class="btn ghost" data-a="close">Plus tard</button><button class="btn primary" data-a="go" data-r="compte" data-tab="sante">Compléter mon profil</button></div>`);
    const q = L.quota(a, "test", n);
    const src = d.src === "campagne" ? "campagne" : L.estGratuit(t.id) ? "gratuit" : q.abonnement ? "abonnement" : q.pass ? "pass" : null;
    if (!src) {
      return A.payment({ titre: `${L.pass("pass-test").nom} × 1 — ${t.nom}`, montant: L.pass("pass-test").prix, lignes: [`Valable ${L.pass("pass-test").validiteJ} jours`],
        onPay: (moyen, issue) => L.pay(S(), a, { kind: "pass", id: "pass-test", qty: 1 }, moyen, now(), { issue }),
        done: () => `<div class="notice ok">Pass test activé. Vous pouvez commencer.</div>`, after: () => A.act["test-start"]({ id: t.id }) });
    }
    A.modal(() => `<div class="sheet-head"><h2>${esc(t.nom)}</h2></div>
      <ul class="facts"><li>${A.svg("clock")}${t.minutes} min · ${t.items.length} questions</li>
      <li>${A.svg("check")}Réponses enregistrées à chaque question</li>
      <li>${A.svg("card")}${src === "campagne" ? "Offert par votre entreprise" : src === "gratuit" ? "Gratuit, sans crédit" : `1 crédit ${src === "abonnement" ? "abonnement" : "pass"}, restitué si vous abandonnez`}</li>
      <li>${A.svg("shield")}Outil d'orientation, pas un diagnostic</li></ul>
      <div class="modal-actions"><button class="btn ghost" data-a="close">Plus tard</button><button class="btn primary" data-a="test-go" data-id="${t.id}" data-src="${src}">Commencer</button></div>`, { cls: "sheet" });
  };
  A.act["test-go"] = (d) => { const r = L.startPassation(S(), A.acc(), d.id, d.src, now()); if (!r.ok) return A.toast(r.err, "err"); r.pass.cur = L.visibleIdx(L.test(d.id), {})[0]; A.save(); A.go("passation", { id: d.id, back: "tests" }); };

  A.titles.passation = "Passation";
  A.pages.passation = (a) => {
    const t = L.test(ui.params.id), p = a.passations[t.id];
    if (!p) return `${head("Aucune passation en cours")}<button class="btn primary" data-a="go" data-r="tests">Catalogue des tests</button>`;
    const m = L.respMap(p), vis = L.visibleIdx(t, m);
    if (p.cur == null || !vis.includes(p.cur)) p.cur = vis.find((i) => m[i] === undefined) ?? vis[vis.length - 1];
    const pos = vis.indexOf(p.cur), item = t.items[p.cur], val = m[p.cur], complete = L.passComplete(t, p);
    const last = Object.values(p.responses).sort((x, y) => y.at - x.at)[0];
    return `<div class="passation">
      <div class="between"><strong>${esc(t.nom)}</strong><span class="small muted">Question ${pos + 1} / ${vis.length}</span></div>
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${vis.length}" aria-valuenow="${Object.keys(p.responses).filter((k) => vis.includes(Number(k))).length}"><span style="width:${(Object.keys(p.responses).filter((k) => vis.includes(Number(k))).length / vis.length) * 100}%"></span></div>
      <p class="small save-state">${last ? `✓ Enregistré à ${L.fmtT(last.at)} ${S().online ? "— synchronisé" : "— sur cet appareil (synchronisation au retour du réseau)"} · dernière réponse depuis : ${last.appareil === "mobile" ? "mobile" : "PC"}` : "Vos réponses sont enregistrées à chaque question."}</p>
      <div class="card q-card"><p class="muted small">${esc(t.consigne)}</p><h2 class="q-text">${esc(item.t)}</h2>
        <div class="answers" role="radiogroup" aria-label="Réponses">${item.opts.map(([v, l]) => `<button type="button" role="radio" aria-checked="${val === v}" class="answer ${val === v ? "on" : ""}" data-a="answer" data-v="${v}">${esc(l)}</button>`).join("")}</div>
        ${t.skip && p.cur === 0 ? '<p class="small muted">Si vous répondez « Jamais », les questions sur les quantités seront passées automatiquement.</p>' : ""}</div>
      <div class="between"><button class="btn ghost" data-a="q-prev" ${pos <= 0 ? "disabled" : ""}>← Précédent</button>
        ${complete ? `<button class="btn primary" data-a="test-finish">Voir mes résultats</button>` : `<button class="btn ghost" data-a="q-next" ${val === undefined || pos >= vis.length - 1 ? "disabled" : ""}>Suivant →</button>`}</div>
      <div class="row wrap mt"><button class="link" data-a="go" data-r="tests">Quitter et reprendre plus tard</button><button class="link danger" data-a="test-abandon">${p.ref.source === "gratuit" || p.ref.source === "campagne" ? "Abandonner" : "Abandonner (crédit restitué)"}</button></div>
      <div class="sim-box"><strong>Simulations</strong><div class="row wrap">${A.sim("net-flip", S().online ? "Passer hors ligne (mode avion)" : "Revenir en ligne")}${A.sim("q-device", ui.device === "mobile" ? "Continuer sur PC" : "Continuer sur mobile")}${A.sim("time-to", "24 h d'inactivité (expiration)", { t: p.lastAt + 24 * H + 16 * MIN })}${A.sim("q-autofill", "Répondre au hasard jusqu'à la fin")}</div></div></div>`;
  };
  const nextVis = (t, p, dir) => { const vis = L.visibleIdx(t, L.respMap(p)); const i = vis.indexOf(p.cur) + dir; return vis[Math.max(0, Math.min(vis.length - 1, i))]; };
  A.act.answer = (d) => {
    const a = A.acc(), t = L.test(ui.params.id), p = a.passations[t.id], v = Number(d.v);
    L.answer(a, t.id, p.cur, v, now(), ui.device);
    A.save();
    if (t.alerteItem && t.alerteItem(p.cur, v)) { A.urgence("passation"); return; } // < 1 s, local, même hors ligne
    const vis = L.visibleIdx(t, L.respMap(p)), pos = vis.indexOf(p.cur);
    if (pos < vis.length - 1) { A.render(); setTimeout(() => { if (ui.route === "passation" && p.cur === vis[pos]) { p.cur = vis[pos + 1]; A.render(); } }, 220); } else A.render();
  };
  A.act["q-prev"] = () => { const a = A.acc(), t = L.test(ui.params.id), p = a.passations[t.id]; p.cur = nextVis(t, p, -1); A.render(); };
  A.act["q-next"] = () => { const a = A.acc(), t = L.test(ui.params.id), p = a.passations[t.id]; p.cur = nextVis(t, p, 1); A.render(); };
  A.act["q-device"] = () => { A.act["sim-device"]({ device: ui.device === "mobile" ? "pc" : "mobile" }); A.toast("Même passation, autre appareil : aucune réponse perdue."); };
  A.act["net-flip"] = () => A.act["sim-net"]();
  A.act["q-autofill"] = () => {
    const a = A.acc(), t = L.test(ui.params.id), p = a.passations[t.id];
    let guard = 0;
    while (!L.passComplete(t, p) && guard++ < 60) {
      const vis = L.visibleIdx(t, L.respMap(p)), i = vis.find((k) => p.responses[k] === undefined);
      const item = t.items[i], o = item.opts[Math.floor(Math.random() * item.opts.length)][0];
      L.answer(a, t.id, i, (t.alerteItem && t.alerteItem(i, o)) ? 0 : o, now(), ui.device);
      p.cur = i;
    }
    A.commit();
  };
  A.act["test-abandon"] = () => A.modal(() => `<h2>Abandonner ce test ?</h2><p>Vos réponses seront effacées et votre crédit test vous sera restitué.</p><div class="modal-actions"><button class="btn ghost" data-a="close">Continuer le test</button><button class="btn danger" data-a="test-abandon-ok">Abandonner</button></div>`);
  A.act["test-abandon-ok"] = () => { L.abandon(S(), A.acc(), ui.params.id, now()); ui.modal = null; A.toast("Passation abandonnée."); A.save(); A.go("tests"); };
  A.act["test-finish"] = () => {
    const r = L.finish(S(), A.acc(), ui.params.id, now());
    if (!r.ok) return A.toast(r.err, "err");
    A.save(); A.go("resultat", { id: r.res.id, back: "tests" });
    if (r.res.result.alerte) A.urgence("resultat"); // calcul local du signal : affiché même hors ligne
  };

  A.titles.resultat = "Résultat";
  const ech = (i) => i.echelle.split("-").map(Number);
  A.ring = (i, size) => { const [mn, mx] = ech(i), pct = Math.max(0, Math.min(1, (i.brut - mn) / ((mx - mn) || 1))), r = 42, c = 2 * Math.PI * r;
    return `<svg class="ring ${i.couleur}" viewBox="0 0 100 100" width="${size || 112}" height="${size || 112}" role="img" aria-label="Score ${i.brut} sur ${mx}"><circle cx="50" cy="50" r="${r}" class="ring-bg"/><circle cx="50" cy="50" r="${r}" class="ring-fg" stroke-dasharray="${(pct * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 50 50)"/><text x="50" y="45" class="ring-v">${i.brut}</text><text x="50" y="69" class="ring-s">/ ${mx}</text></svg>`; };
  const firstSentence = (s) => { const m = String(s || "").match(/^.*?[.!?](\s|$)/); return m ? m[0].trim() : String(s || ""); };
  A.pages.resultat = (a) => {
    const res = a.results.find((r) => r.id === ui.params.id); if (!res) return "";
    if (!ui.params.back) ui.params.back = "tests";
    const t = L.test(res.testId), R = res.result;
    if (res.pendingSync) return `<div class="empty-state">${A.svg("clock")}<strong>${esc(t.nom)}</strong><small class="muted">Réponses enregistrées sur cet appareil. Le résultat s'affichera au retour du réseau.</small></div>${A.sim("net-flip", "Revenir en ligne")}`;
    const hist = L.history(a, t.id), main = R.indicateurs[0], others = t.id === "bspa" ? [] : R.indicateurs.slice(1);
    const more = [main.interpretation && main.interpretation !== firstSentence(main.interpretation) ? `<p>${esc(main.interpretation)}</p>` : "", main.recommandation ? `<p class="reco"><strong>Ce que vous pouvez faire :</strong> ${esc(main.recommandation)}</p>` : ""].join("");
    return `<section class="res-hero ${main.couleur}">
        <div class="res-hero-top"><span class="test-ic c-${TEST_COL[t.id] || "blue"}">${A.svg(TEST_IC[t.id] || "clipboard")}</span><div class="grow"><strong>${esc(t.nom)}</strong><small>${relDay(res.at)} · ${L.fmtT(res.at)}</small></div><button class="icon-btn boxed" data-a="res-pdf" data-id="${res.id}" aria-label="Exporter en PDF">${A.svg("folder")}</button></div>
        <div class="res-hero-main">${A.ring(main)}<div><small class="muted">${esc(main.label)}</small><span class="res-level">${esc(main.niveau)}</span><p>${esc(firstSentence(main.interpretation))}</p></div></div>
        ${more ? `<details class="res-more"><summary>En savoir plus</summary>${more}</details>` : ""}</section>
      <p class="secure-line">${A.svg("shield")} Orientation, pas un diagnostic · jamais transmis à votre employeur</p>
      ${R.couleur === "red" ? `<div class="shortcuts three"><button class="sc" data-a="go" data-r="praticiens"><span class="c-blue">${A.svg("calendar")}</span>Rendez-vous</button><button class="sc" data-a="go" data-r="ecoute"><span class="c-teal">${A.svg("phone")}</span>Écoute</button><button class="sc" data-a="go" data-r="urgences"><span class="c-red">${A.svg("sos")}</span>Urgences</button></div>` : ""}
      ${others.length ? `<h4 class="sec-label">Détail</h4><div class="list-card">${others.map((i) => { const [mn, mx] = ech(i); return `<div class="li-row"><span class="grow"><span class="between"><strong>${esc(i.label)}</strong>${A.chip(i.couleur, i.niveau)}</span>${gauge(i.brut - mn, mx - mn, i.couleur)}<small class="muted">${i.brut} / ${mx}</small></span></div>`; }).join("")}</div>` : ""}
      ${R.radar ? `<h4 class="sec-label">Vos 5 dimensions</h4><div class="card compact">${A.radar(R.radar)}<div class="chips-wrap">${R.indicateurs.slice(1).map((i) => A.chip(i.couleur, `${esc(i.label)} · ${esc(i.niveau)}`)).join("")}</div></div>` : ""}
      <h4 class="sec-label">Évolution</h4>${hist.length >= 2 ? `<div class="card compact">${A.lineChart(hist, t)}</div>` : `<p class="small muted">Repassez ce test dans quelques semaines pour suivre votre évolution.</p>`}
      ${debriefBlock(a, res)}`;
  };
  function resultBody(t, res, hist) {
    const R = res.result;
    const cards = R.indicateurs.map((i, k) => (t.id === "bspa" && k > 0) ? "" : `<div class="card res-card ${i.couleur}"><div class="between"><h3>${esc(i.label)}</h3>${A.chip(i.couleur, i.niveau)}</div>
      <div class="score"><strong>${i.brut}</strong><span>/ ${esc(i.echelle.split("-")[1])}</span></div>${gauge(i.brut - Number(i.echelle.split("-")[0]), Number(i.echelle.split("-")[1]) - Number(i.echelle.split("-")[0]), i.couleur)}
      ${i.interpretation ? `<p>${esc(i.interpretation)}</p>` : ""}${i.recommandation ? `<p class="reco"><strong>Ce que vous pouvez faire :</strong> ${esc(i.recommandation)}</p>` : ""}</div>`).join("");
    const radar = R.radar ? `<div class="card"><h3>Vos 5 dimensions</h3><p class="small muted">Plus la forme est grande, plus la dimension est favorable.</p><div class="grid2 radar-wrap">${A.radar(R.radar)}
      <ul class="dims">${R.indicateurs.slice(1).map((i) => `<li class="between"><span>${esc(i.label)} <small class="muted">${i.brut} / ${esc(i.echelle)}</small></span>${A.chip(i.couleur, i.niveau)}</li>`).join("")}</ul></div></div>` : "";
    const evo = hist.length >= 2 ? `<div class="card"><h3>Évolution</h3>${A.lineChart(hist, t)}</div>` : `<div class="card"><h3>Évolution</h3><p class="muted small">Repassez ce test dans quelques semaines pour suivre votre évolution.</p></div>`;
    return `<div class="res-grid">${cards}</div>${radar}${evo}`;
  }
  A.act["res-pdf"] = (d) => { const a = A.acc(), res = a.results.find((r) => r.id === d.id), t = L.test(res.testId); A.printHtml(`<h1>${esc(t.nom)}</h1><p>${esc(a.prenom)} ${esc(a.nom)} — ${L.fmtDT(res.at)}</p><p><strong>Outil d'orientation, pas un diagnostic médical.</strong></p>${resultBody(t, res, L.history(a, t.id))}<p class="small">Document fictif — maquette LAMIFI.</p>`); };
  function debriefBlock(a, res) {
    const d = res.debrief, n = now();
    if (!d) {
      const q = L.quota(a, "debriefing", n);
      return `<div class="card debrief"><h3>Besoin d'en parler ?</h3><p>Un consultant vous rédige un compte rendu personnalisé <strong>sous ${C.debriefing.delaiH} h</strong>.</p>
        <p>${q.total ? `Inclus : ${q.total} débriefing(s) disponible(s) (${q.abonnement ? "abonnement" : "pass"}).` : `Honoraire : <strong>${L.money(L.pass("pass-debriefing").prix)}</strong>.`}</p>
        <button class="btn primary" data-a="debrief-ask" data-id="${res.id}">Demander un débriefing</button></div>`;
    }
    const steps = L.DEBRIEF_STATUTS.map((s, i) => { const reached = L.DEBRIEF_STATUTS.indexOf(d.status) >= i; const at = [d.requestedAt, d.takenAt, d.closedAt][i]; return `<li class="${reached ? "done" : ""}"><span>${reached ? "✓" : i + 1}</span><strong>${s}</strong>${at ? `<small>${L.fmtDT(at)}</small>` : ""}</li>`; }).join("");
    return `<div class="card debrief"><h3>Débriefing</h3><ol class="tracker">${steps}</ol>
      ${d.status !== "Clôturé" ? `<p class="small">Réponse attendue avant le <strong>${L.fmtDT(d.dueAt)}</strong>${n > d.dueAt ? ' — <span class="chip red">délai dépassé</span>' : ""}.</p>` : ""}
      ${d.cr ? `<div class="cr"><h4>Compte rendu — ${esc(d.consultant || "")}</h4><p>${esc(d.cr)}</p></div>` : ""}
      <div class="sim-row">${d.status === "En attente" ? A.sim("debrief-sim", "Le consultant prend en charge", { id: res.id, s: "take" }) : ""}${d.status === "Pris en charge" ? A.sim("debrief-sim", "Le consultant rédige le compte rendu", { id: res.id, s: "close" }) : ""}</div></div>`;
  }
  A.act["debrief-sim"] = (d) => { const a = A.acc(), res = a.results.find((r) => r.id === d.id); if (d.s === "take") L.debriefTake(S(), a, res, now()); else L.debriefClose(S(), a, res, now()); A.commit(); };
  A.act["debrief-ask"] = (d) => {
    if (!S().online) return A.offline("La demande de débriefing nécessite une connexion.");
    const a = A.acc(), q = L.quota(a, "debriefing", now()), res = a.results.find((r) => r.id === d.id);
    A.modal(() => `<h2>Demander un débriefing</h2><p>Résultat : ${esc(L.test(res.testId).nom)} du ${L.fmtD(res.at)}. Délai de réponse : <strong>${C.debriefing.delaiH} h</strong>.</p>
      <form data-f="debrief" class="stack"><input type="hidden" name="id" value="${res.id}">
        <fieldset class="field"><legend>Règlement</legend>
        ${q.abonnement ? `<label class="option"><input type="radio" name="pay" value="abonnement" checked><span><strong>Mon abonnement</strong><small>${q.abonnement} restant(s) ce mois-ci</small></span></label>` : ""}
        ${q.pass ? `<label class="option"><input type="radio" name="pay" value="pass" ${q.abonnement ? "" : "checked"}><span><strong>Mon pass débriefing</strong><small>${q.pass} disponible(s)</small></span></label>` : ""}
        <label class="option"><input type="radio" name="pay" value="paiement" ${q.total ? "" : "checked"}><span><strong>Payer l'honoraire — ${L.money(L.pass("pass-debriefing").prix)}</strong><small>Mobile Money ou carte (simulé)</small></span></label></fieldset>
        <label class="check"><input type="checkbox" name="ok" required> <span>J'accepte qu'un consultant interne YODAN lise ce résultat et mon profil de santé pour rédiger le compte rendu. Cette lecture apparaîtra dans mon journal des accès.</span></label>
        <div class="modal-actions"><button type="button" class="btn ghost" data-a="close">Annuler</button><button class="btn primary">Demander</button></div></form>`);
  };
  A.forms.debrief = (d) => {
    const a = A.acc();
    if (!d.ok) return A.toast("Votre accord est nécessaire pour la lecture de vos résultats.", "err");
    if (d.pay === "paiement") return A.payment({ titre: "Débriefing psychologique", lignes: [`Réponse sous ${C.debriefing.delaiH} h`], montant: L.pass("pass-debriefing").prix, onPay: (moyen, issue) => L.requestDebrief(S(), a, d.id, "paiement", now(), { moyen, issue }), done: () => `<div class="notice ok">Demande enregistrée. Vous serez notifié(e) à chaque étape.</div>` });
    const r = L.requestDebrief(S(), a, d.id, d.pay, now());
    ui.modal = null; A.toast(r.ok ? "Débriefing demandé." : r.err, r.ok ? "ok" : "err"); A.commit();
  };

  /* ---------- Graphiques SVG (sans bibliothèque) ---------- */
  A.radar = (pts) => {
    const cx = 130, cy = 120, R = 90, n = pts.length, ang = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const xy = (i, r) => [cx + Math.cos(ang(i)) * r, cy + Math.sin(ang(i)) * r];
    const grid = [25, 50, 75, 100].map((g) => `<polygon points="${pts.map((_, i) => xy(i, (R * g) / 100).join(",")).join(" ")}" class="r-grid"/>`).join("");
    const axes = pts.map((p, i) => { const [x, y] = xy(i, R), [lx, ly] = xy(i, R + 18); return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" class="r-axis"/><text x="${lx}" y="${ly}" text-anchor="${Math.abs(lx - cx) < 5 ? "middle" : lx > cx ? "start" : "end"}" class="r-lab">${esc(p.label)}</text>`; }).join("");
    const poly = pts.map((p, i) => xy(i, (R * p.valeur) / 100).join(",")).join(" ");
    const dots = pts.map((p, i) => { const [x, y] = xy(i, (R * p.valeur) / 100); return `<circle cx="${x}" cy="${y}" r="5" class="dot ${p.couleur}"><title>${esc(p.label)} : ${p.valeur} / 100</title></circle>`; }).join("");
    return `<svg viewBox="-60 0 380 250" class="radar" role="img" aria-label="Radar des 5 dimensions">${grid}${axes}<polygon points="${poly}" class="r-data"/>${dots}</svg>`;
  };
  A.lineChart = (hist, t) => {
    const W = 520, Hh = 170, pl = 34, pr = 16, pt = 14, pb = 30, max = hist[0].result.principalMax;
    const x = (i) => pl + (hist.length === 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (hist.length - 1));
    const y = (v) => pt + (1 - v / max) * (Hh - pt - pb);
    const line = hist.map((r, i) => `${x(i)},${y(r.result.principal)}`).join(" ");
    const ticks = [0, max / 2, max].map((v) => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" class="l-grid"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end" class="l-lab">${Math.round(v)}</text>`).join("");
    const pts = hist.map((r, i) => `<circle cx="${x(i)}" cy="${y(r.result.principal)}" r="5" class="dot ${r.result.couleur}"/><text x="${x(i)}" y="${y(r.result.principal) - 10}" text-anchor="middle" class="l-val">${r.result.principal}</text><text x="${x(i)}" y="${Hh - 8}" text-anchor="middle" class="l-lab">${L.fmtD(r.at).slice(0, 5)}</text>`).join("");
    return `<svg viewBox="0 0 ${W} ${Hh}" class="linechart" role="img" aria-label="Évolution du score">${ticks}<polyline points="${line}" class="l-line"/>${pts}</svg><p class="small muted">Score ${esc(hist[0].result.indicateurs[0].label.toLowerCase())} (sur ${max}) : ${hist[0].result.sensFavorable === "bas" ? "plus il est bas, mieux c'est" : "plus il est haut, mieux c'est"}.</p>`;
  };

  /* ============================== CENTRE D'ÉCOUTE (M9) ============================== */
  A.titles.ecoute = "Centre d'écoute";
  A.pages.ecoute = (a) => {
    const n = now(), q = L.quota(a, "ecoute", n), open = L.ecouteOuvert(n), page = Number(ui.params.page || 1), per = C.ecoute.parPage;
    const calls = a.ecoute.appels, pages = Math.max(1, Math.ceil(calls.length / per)), slice = calls.slice((page - 1) * per, page * per);
    const full = a.ecoute.numeros.length >= C.ecoute.maxNumeros;
    return `${head("Centre d'écoute")}
      <section class="call-hero">
        <span class="status ${open ? "on" : ""}">${open ? "Ouvert" : `Fermé · rouvre à ${C.ecoute.ouverture}h`}</span>
        <div class="call-num">${esc(C.ecoute.numero)}</div>
        <small>${C.ecoute.ouverture}h – ${C.ecoute.fermeture}h · écoutants formés, confidentiel</small>
        <button class="btn white block" data-a="call" data-num="${esc(C.ecoute.numero)}" data-label="Centre d'écoute" ${q.total && open ? "" : "disabled"}>${A.svg("phone")} Appeler</button>
        <div class="call-credits"><strong>${q.total}</strong> appel(s) disponible(s)${!q.total ? ` · <button class="link white" data-a="go" data-r="offres">Recharger</button>` : ""}</div>
      </section>
      ${!open ? A.banner("warn", "sos", `Besoin d'aide maintenant ? <a href="#" data-a="go" data-r="urgences">Urgences</a>`) : ""}
      <div class="sec-head"><h2>Mes numéros autorisés</h2><small class="muted">${a.ecoute.numeros.length}/${C.ecoute.maxNumeros}</small></div>
      <div class="list-card">${a.ecoute.numeros.map((x) => `<div class="li-row"><span class="dot-ic blue">${A.svg("phone")}</span><span class="grow"><strong>${esc(L.maskNum(x.e164))}</strong>${x.libelle ? `<small class="muted">${esc(x.libelle)}</small>` : ""}</span><button class="icon-btn" data-a="num-del" data-id="${x.id}" aria-label="Supprimer ce numéro">${A.svg("x")}</button></div>`).join("") || `<p class="muted small pad">Ajoutez un numéro pour pouvoir appeler.</p>`}
        ${full ? "" : `<form data-f="num-add" class="add-row"><input name="num" type="tel" placeholder="+225 05 00 00 00 07" required aria-label="Numéro (format international)"><input name="libelle" maxlength="30" placeholder="Libellé" aria-label="Libellé (facultatif)"><button class="btn primary small" aria-label="Ajouter">${A.svg("plus")}</button></form>`}</div>
      <p class="small muted">La ligne reconnaît vos numéros : pas besoin de donner votre nom.</p>
      <div class="sec-head"><h2>Historique</h2><small class="muted">${calls.length} appel(s)</small></div>
      <div class="list-card">${slice.length ? slice.map((c) => `<div class="li-row"><span class="dot-ic teal">${A.svg("phone")}</span><span class="grow"><strong>${L.fmtDT(c.at)}</strong><small class="muted">${esc(c.masque)} · ${c.source === "abonnement" ? "abonnement" : "pass"}</small></span><span class="chip grey">${c.minutes} min</span></div>`).join("") : empty("Aucun appel.")}</div>
      ${pages > 1 ? `<div class="pager">${Array.from({ length: pages }, (_, i) => `<button class="btn small ${i + 1 === page ? "primary" : "ghost"}" data-a="go" data-r="ecoute" data-page="${i + 1}">${i + 1}</button>`).join("")}</div>` : ""}
      ${a.ecoute.numeros.map((x) => A.sim("call-sim", `Appel de 12 min depuis ${L.maskNum(x.e164)}`, { from: x.e164 })).join("")}${A.sim("call-sim", "Appel depuis un numéro non autorisé", { from: "+2250100000099" })}${A.sim("time-to", "Aller à 18h05 (fermeture)", { t: L.dayStart(n) + 18 * H + 5 * MIN + (L.hourOf(n) >= 18 ? D : 0) })}`;
  };
  A.forms["num-add"] = (d) => { const r = L.addNumero(A.acc(), d.num, d.libelle, now()); A.toast(r.ok ? "Numéro ajouté : il est autorisé immédiatement auprès du centre d'écoute." : r.err, r.ok ? "ok" : "err"); A.commit(); };
  A.act["num-del"] = (d) => { L.removeNumero(A.acc(), d.id); A.toast("Numéro retiré : il ne peut plus appeler la ligne."); A.commit(); };
  A.act["call-sim"] = (d) => { const r = L.simulateCall(S(), A.acc(), d.from, 12, now()); A.toast(r.ok ? "Appel pris en charge et décompté." : r.err, r.ok ? "ok" : "err"); A.commit(); };

  /* ============================== MON DOSSIER (M6) ============================== */
  A.titles.dossier = "Mon dossier";
  const DOSSIER_PAGES = { cr: "Comptes rendus", docs: "Documents", acces: "Journal des accès", partage: "Partage" };
  const accesPhrase = (e) => `<strong>${esc(e.qui)}</strong> ${/refusé/.test(e.resultat) ? "a tenté d'ouvrir" : /admin/i.test(e.role) ? "a consulté (contrôle)" : "a consulté"} votre dossier`;
  A.pages.dossier = (a) => {
    const tab = ui.params.tab || "", pr = a.profile, imc = L.imc(pr), d = a.dossier;
    const shared = Object.keys(a.dossierConsents).filter((id) => L.hasConsent(a, id)).length;
    if (!tab) {
      const last = d.acces[0];
      return `${head("Mon dossier")}
        <p class="secure-line">${A.svg("shield")} Chiffré · hébergé en Côte d'Ivoire${ui.device === "mobile" ? " · captures bloquées" : ""}</p>
        <div class="tiles">${[["cr", "clipboard", "violet", d.comptesRendus.filter((c) => c.visible).length], ["docs", "folder", "blue", d.documents.length], ["partage", "user", "teal", shared], ["acces", "clock", "indigo", d.acces.length]].map(([k, ic, col, nb]) => `<a href="#" class="tile c-${col}" data-a="go" data-r="dossier" data-tab="${k}" data-back="dossier"><span class="tile-ic">${A.svg(ic)}</span><strong>${nb}</strong><span>${DOSSIER_PAGES[k]}</span></a>`).join("")}</div>
        ${last ? `<div class="last-access"><span class="dot-ic ${/refusé/.test(last.resultat) ? "red" : "indigo"}">${A.svg("clock")}</span><span class="grow small">${accesPhrase(last)}<small class="muted">${relDay(last.at)} · ${L.fmtT(last.at)}</small></span></div>` : ""}
        <div class="sec-head"><h2>Données cliniques</h2><button class="link small" data-a="go" data-r="compte" data-tab="sante" data-back="dossier">Modifier</button></div>
        <div class="clin-facts">${[["IMC", imc ? imc.toFixed(1) : "—"], ["Allergies", pr.allergies || "—"], ["Antécédents", pr.antecedents || "—"], ["Traitements", pr.traitements || "—"]].map(([l, v]) => `<div><small class="muted">${l}</small><strong>${esc(String(v))}</strong></div>`).join("")}</div>
        ${A.sim("sim-pr-open", "Dr Yao ouvre votre dossier", { pr: "yao" })}${A.sim("sim-pr-open", "Mme Bamba tente d'ouvrir votre dossier", { pr: "bamba" })}${A.sim("sim-admin", "L'administrateur médical YODAN consulte")}`;
    }
    if (!ui.params.back) ui.params.back = "dossier";
    let body = "";
    if (tab === "cr") body = d.comptesRendus.filter((c) => c.visible).map((c) => `<details class="cr-card"><summary><span class="dot-ic violet">${A.svg("clipboard")}</span><span class="grow"><strong>${esc(c.titre)}</strong><small class="muted">${esc(c.auteur)} · ${L.fmtD(c.at)}</small></span><span class="chev">${A.svg("chevron")}</span></summary><p>${esc(c.texte)}</p></details>`).join("") || `<div class="empty-state">${A.svg("clipboard")}<strong>Aucun compte rendu</strong></div>`;
    if (tab === "docs") body = d.documents.length ? `<div class="list-card">${d.documents.map((x) => `<div class="li-row"><span class="dot-ic blue">${A.svg("folder")}</span><span class="grow"><strong>${esc(x.titre)}</strong><small class="muted">${esc(x.auteur)} · ${L.fmtD(x.at)}</small></span><button class="btn small soft" data-a="doc-dl" data-id="${x.id}">Ouvrir</button></div>`).join("")}</div>` : `<div class="empty-state">${A.svg("folder")}<strong>Aucun document</strong></div>`;
    if (tab === "acces") body = `<p class="count-line">Chaque ouverture, y compris celles de l'administrateur médical YODAN et les refus.</p>
      <ol class="timeline">${d.acces.map((e, i) => { const ko = /refusé/.test(e.resultat); return `<li class="${ko ? "ko" : ""} ${i === 0 && now() - e.at < 5 * MIN ? "fresh" : ""}"><span class="tl-dot"></span><div><p>${accesPhrase(e)}</p><small class="muted">${relDay(e.at)} · ${L.fmtT(e.at)} · ${esc(e.role)}${e.motif ? ` · Motif : ${esc(e.motif)}` : ""}</small>${ko ? `<span class="chip red">Refusé</span>` : ""}</div></li>`; }).join("")}</ol>`;
    if (tab === "partage") {
      const ids = Array.from(new Set(myBookings(a).map((b) => b.prId).concat(Object.keys(a.dossierConsents))));
      body = `<p class="count-line">Qui peut lire votre dossier. Un retrait bloque immédiatement tout nouvel accès.</p>
        ${ids.length ? `<div class="list-card">${ids.map((id) => { const p = L.praticien(id), c = a.dossierConsents[id], on = L.hasConsent(a, id); return `<label class="li-row switch">${prAvatar(p)}<span class="grow"><strong>${esc(L.prName(p))}</strong><small class="muted">${esc(p.specialite)}${c ? ` · ${on ? "autorisé" : "retiré"} le ${L.fmtD(c.at)}` : ""}</small></span><input type="checkbox" role="switch" data-c="consent-toggle" data-pr="${id}" ${on ? "checked" : ""} aria-label="Accès de ${esc(L.prName(p))}"></label>`; }).join("")}</div>` : `<div class="empty-state">${A.svg("user")}<strong>Aucun praticien</strong></div>`}
        <details class="info"><summary>Et l'administrateur médical YODAN ?</summary><p class="small">Un médecin psychologue YODAN peut accéder aux dossiers pour la sécurité des soins et le contrôle qualité. Chaque accès est tracé, avec un motif, dans votre journal.</p></details>`;
    }
    return `${head(DOSSIER_PAGES[tab] || "Mon dossier")}${body}
      ${tab === "acces" ? A.sim("sim-pr-open", "Dr Yao ouvre votre dossier", { pr: "yao" }) + A.sim("sim-pr-open", "Mme Bamba tente d'ouvrir votre dossier", { pr: "bamba" }) + A.sim("sim-admin", "L'administrateur médical YODAN consulte") : ""}`;
  };
  A.act["sim-admin"] = () => { L.adminOpens(S(), A.acc(), "Vérification d'un signalement (simulé)", now()); A.toast("Accès administrateur tracé dans votre journal.", "info"); A.go("dossier", { tab: "acces", back: "dossier" }); };
  A.act.consent = (d) => { L.setConsent(S(), A.acc(), d.pr, d.v, now(), "par le patient"); A.toast(d.v === "accorde" ? "Accès autorisé." : "Accès retiré : le praticien ne peut plus ouvrir votre dossier."); A.commit(); };
  A.change["consent-toggle"] = (el) => A.act.consent({ pr: el.dataset.pr, v: el.checked ? "accorde" : "revoque" });
  A.act["doc-dl"] = (d) => {
    const doc = A.acc().dossier.documents.find((x) => x.id === d.id), exp = now() + 5 * MIN;
    A.modal(() => `<div class="sheet-head"><h2>${esc(doc.titre)}</h2><button type="button" class="icon-btn" data-a="close" aria-label="Fermer">${A.svg("x")}</button></div>
      <p class="small">${A.svg("shield")} Lien personnel, valable <strong data-until="${exp}">5:00</strong>, qui ne fonctionne que pour vous.</p>
      <button class="btn primary block" data-a="close" onclick="window.APP.toast('Téléchargement simulé (document fictif).')">Télécharger</button>`, { cls: "sheet" });
  };
  /* ============================== OFFRES & PAIEMENTS (M2) ============================== */
  A.titles.offres = "Offres & paiements";
  ui.periode = ui.periode || "mois";
  ui.qty = ui.qty || {};
  A.pages.offres = (a) => {
    const tab = ui.params.tab || "offres", n = now(), sub = L.subActive(a, n);
    let body = "";
    if (tab === "offres") body = `
      <div class="between"><h2>Abonnements</h2><div class="seg-toggle" role="group" aria-label="Période"><button class="${ui.periode === "mois" ? "on" : ""}" data-a="periode" data-v="mois">Mensuel</button><button class="${ui.periode === "an" ? "on" : ""}" data-a="periode" data-v="an">Annuel <span class="chip green">-${Math.round(C.reductionAnnuelle * 100)} %</span></button></div></div>
      <div class="offer-grid">${L.FORMULES.map((f) => { const prix = L.prixFormule(f, ui.periode), cur = sub && sub.formule === f.id; return `<article class="card offer ${f.conseille ? "best" : ""}">${f.conseille ? '<span class="ribbon">Conseillé</span>' : ""}<h3>${f.nom}</h3><p class="muted small">${esc(f.accroche)}</p>
        <div class="price">${L.money(prix)}<small>/${ui.periode === "an" ? "an" : "mois"}</small></div>${ui.periode === "an" ? `<p class="small muted">soit ${L.money(prix / 12)} / mois au lieu de ${L.money(f.mensuel)}</p>` : ""}
        <ul class="incl">${L.SERVICE_ORDER.map((k) => `<li class="${f.quotas[k] ? "" : "no"}"><span class="incl-ic c-${SERVICE_COL[k]}">${A.svg(A.SERVICE_ICON[k])}</span> ${f.quotas[k] ? `<strong>${f.quotas[k]}</strong> ${f.quotas[k] > 1 ? L.SERVICES[k].unites : L.SERVICES[k].unite}` : `Pas de ${L.SERVICES[k].unite}`} <small class="muted">/ mois</small></li>`).join("")}</ul>
        ${cur ? `<button class="btn ghost block" disabled>Votre formule actuelle</button>` : `<button class="btn primary block" data-a="buy" data-kind="formule" data-id="${f.id}">Choisir</button>`}
        <button class="btn ghost block small" data-a="buy" data-kind="formule" data-id="${f.id}" data-gift="1">🎁 Offrir</button></article>`; }).join("")}</div>
      <details class="info"><summary>Comment ça marche ?</summary><p class="small">Quotas renouvelés chaque mois (y compris en annuel), sans report. Renouvellement automatique, résiliable avant l'échéance. Prix fictifs en FCFA TTC.</p></details>
      <h2>Pass à l'unité</h2>
      <div class="offer-grid four">${L.PASS.map((p) => { const q = ui.qty[p.id] || 1; return `<article class="card offer pass"><span class="test-ic sm c-${SERVICE_COL[p.service]}">${A.svg(A.SERVICE_ICON[p.service])}</span><h3>${p.nom}</h3><div class="price">${L.money(p.prix)}<small>/${L.SERVICES[p.service].unite}</small></div><p class="small muted">Valable ${p.validiteJ >= 90 ? "3 mois" : p.validiteJ + " jours"}</p>
        <div class="stepper-q"><button data-a="qty" data-id="${p.id}" data-d="-1" aria-label="Moins">−</button><span>${q}</span><button data-a="qty" data-id="${p.id}" data-d="1" aria-label="Plus">+</button></div>
        <button class="btn primary block" data-a="buy" data-kind="pass" data-id="${p.id}">Acheter — ${L.money(p.prix * q)}</button><button class="btn ghost block small" data-a="buy" data-kind="pass" data-id="${p.id}" data-gift="1">🎁 Offrir</button></article>`; }).join("")}</div>`;
    if (tab === "abonnement") {
      const passes = a.passes.filter((p) => p.restant > 0 && p.expiresAt > n).sort((x, y) => x.expiresAt - y.expiresAt);
      body = sub ? (() => { const f = L.formule(sub.formule), c = L.cycleOf(sub, n); return `<div class="card"><div class="between"><h3>Abonnement ${f.nom} — ${sub.periode === "an" ? "annuel" : "mensuel"}</h3>${sub.autoRenew ? A.chip("green", "Renouvellement automatique") : A.chip("orange", "Résilié")}</div>
        <p>${sub.autoRenew ? `Prochain renouvellement le <strong>${L.fmtD(sub.periodEnd)}</strong> (${L.money(L.prixFormule(f, sub.periode))}).` : `Vos droits restent actifs jusqu'au <strong>${L.fmtD(sub.periodEnd)}</strong>, puis l'abonnement prendra fin.`}</p>
        <h4>Ce mois-ci (${L.fmtD(c.start)} → ${L.fmtD(c.end)})</h4>
        <div class="usage">${L.SERVICE_ORDER.map((k) => { const tot = f.quotas[k], used = L.subUsed(sub, k, n); return tot ? `<div><div class="between small"><span>${L.SERVICES[k].label}</span><span>${used} / ${tot} utilisé(s)</span></div>${gauge(used, tot, used >= tot ? "orange" : "blue")}</div>` : ""; }).join("")}</div>
        <div class="row wrap mt">${sub.autoRenew ? `<button class="btn ghost" data-a="sub-cancel">Résilier</button>` : `<button class="btn primary" data-a="sub-reactivate">Réactiver le renouvellement</button>`}<button class="btn ghost" data-a="go" data-r="offres" data-tab="offres">Changer de formule</button></div>
        <div class="sim-box">${A.sim("time-to", `Aller au ${L.fmtD(sub.periodEnd - 7 * D)} (rappel J-7)`, { t: sub.periodEnd - 7 * D })}${A.sim("time-to", `Aller au lendemain de l'échéance`, { t: sub.periodEnd + D })}</div></div>`; })()
        : `<div class="card">${empty("Aucun abonnement actif.")}<button class="btn primary" data-a="go" data-r="offres" data-tab="offres">Voir les formules</button></div>`;
      body += `<div class="card"><h3>Mes pass</h3>${passes.length ? `<table class="table"><thead><tr><th>Pass</th><th>Restant</th><th>Valable jusqu'au</th></tr></thead><tbody>${passes.map((p) => `<tr><td>${esc(p.nom)}${p.source === "cadeau" ? " 🎁" : ""}</td><td>${p.restant} / ${p.unites}</td><td>${L.fmtD(p.expiresAt)}${p.expiresAt - n < 3 * D ? " " + A.chip("orange", "bientôt") : ""}</td></tr>`).join("")}</tbody></table>` : empty("Aucun pass en cours de validité.")}</div>`;
    }
    if (tab === "achats") body = `<div class="card">${a.purchases.length ? `<table class="table"><thead><tr><th>Date</th><th>Achat</th><th class="right">Montant</th><th>Reçu</th></tr></thead><tbody>${a.purchases.map((p) => `<tr><td>${L.fmtD(p.at)}</td><td>${esc(p.libelle)}${p.gift ? `<br><small>Code : <code>${L.fmtGift(p.gift)}</code> — ${L.giftStatus(S().giftCodes[p.gift], n)}</small>` : ""}</td><td class="right">${p.montant ? L.money(p.montant) : "—"}</td><td>${p.recu ? `<button class="btn small ghost" data-a="receipt" data-id="${p.id}">${esc(p.recu)}</button>` : "—"}</td></tr>`).join("")}</tbody></table>` : empty("Aucun achat.")}</div>`;
    if (tab === "cadeaux") {
      const mine = (a.gifts || []).map((c) => [c, S().giftCodes[c]]);
      body = `<div class="grid2"><div class="card"><h3>Activer un code cadeau</h3><p class="small">Un proche vous a offert un abonnement ou un pass ? Saisissez le code à 8 caractères qu'il vous a transmis.</p>
        <form data-f="gift-activate" class="row"><label class="sr-only" for="gcode">Code cadeau</label><input id="gcode" name="code" class="grow otp" maxlength="9" placeholder="XXXX-XXXX" autocomplete="off" value="${esc(ui.giftDraft || "")}" required><button class="btn primary">Activer</button></form>
        ${a.email !== L.DEMO.proche ? `<div class="sim-box"><small>Code de démo offert par Awa (fictif) : <code>${L.fmtGift(L.DEMO.giftCode)}</code></small></div>` : ""}</div>
        <div class="card"><h3>Codes que j'ai offerts</h3>${mine.length ? `<ul class="list">${mine.map(([c, g]) => `<li class="between"><span><code class="gift">${L.fmtGift(c)}</code><br><small class="muted">${esc(L.offreLabel(g.offer))} · valable jusqu'au ${L.fmtD(g.expiresAt)}</small></span>${A.chip(L.giftStatus(g, n) === "Valide" ? "green" : "grey", L.giftStatus(g, n))}</li>`).join("")}</ul>` : empty("Vous n'avez pas encore offert de code.")}
        <p class="small muted">Comme une carte prépayée : vous transmettez le code vous-même (SMS, WhatsApp…). LAMIFI ne relie jamais votre compte à celui du bénéficiaire.</p></div></div>`;
    }
    return `${head("Offres")}
      ${!S().online ? A.banner("warn", "shield", "Hors ligne : les achats et l'activation de code reprendront au retour du réseau.") : ""}
      ${quotaTiles(a)}
      ${tabs("offres", tab, [["offres", "Offres"], ["abonnement", "Abonnement"], ["achats", "Achats"], ["cadeaux", "Cadeaux"]])}${body}`;
  };
  A.act.periode = (d) => { ui.periode = d.v; A.render(); };
  A.act.qty = (d) => { ui.qty[d.id] = Math.max(1, Math.min(20, (ui.qty[d.id] || 1) + Number(d.d))); A.render(); };
  A.act.buy = (d) => {
    const a = A.acc(), offer = d.kind === "formule" ? { kind: "formule", id: d.id, periode: ui.periode } : { kind: "pass", id: d.id, qty: ui.qty[d.id] || 1 };
    const gift = !!d.gift, sub = L.subActive(a, now());
    const lignes = [];
    if (offer.kind === "formule" && !gift) lignes.push("Renouvellement automatique, résiliable à tout moment.");
    if (offer.kind === "formule" && !gift && sub) lignes.push(`Remplace votre abonnement ${L.formule(sub.formule).nom} dès aujourd'hui.`);
    if (gift) lignes.push("Vous recevrez un code à 8 caractères à transmettre à votre proche.");
    A.payment({ titre: (gift ? "🎁 Cadeau — " : "") + L.offreLabel(offer), lignes, montant: L.prixOffre(offer),
      onPay: (moyen, issue) => L.pay(S(), a, offer, moyen, now(), { gift, issue }),
      done: (r) => gift ? `<div class="gift-box"><p>Votre code cadeau</p><code class="gift big">${L.fmtGift(r.gift)}</code><p class="small">Transmettez-le à votre proche, ou activez-le vous-même, dans <strong>Offres › Cadeaux</strong>. Valable jusqu'au ${L.fmtD(S().giftCodes[r.gift].expiresAt)}. Une copie vous a été envoyée par e-mail.</p></div>`
        : `<div class="notice ok">${esc(L.offreLabel(offer))} activé. Reçu ${esc(r.purchase.recu)} envoyé par e-mail.</div>` });
  };
  A.forms["gift-activate"] = (d) => {
    if (!S().online) return A.offline("L'activation d'un code nécessite une connexion."); const r = L.activateGift(S(), A.acc(), d.code, now()); ui.giftDraft = r.ok ? "" : d.code; A.toast(r.ok ? `Cadeau activé : ${L.offreLabel(r.offer)}.` : r.err, r.ok ? "ok" : "err"); A.commit(); };
  A.act["sub-cancel"] = () => A.modal(() => { const s = L.subActive(A.acc(), now()); return `<h2>Résilier l'abonnement ?</h2><p>Votre abonnement ne sera pas renouvelé. <strong>Vos droits restent actifs jusqu'au ${L.fmtD(s.periodEnd)}</strong> (période déjà payée).</p>
    <form data-f="sub-cancel" class="stack"><label class="field"><span>Motif (facultatif)</span><select name="motif"><option value="">— Je préfère ne pas répondre —</option><option>Trop cher</option><option>Je n'en ai plus besoin</option><option>Je préfère les pass à l'unité</option><option>Autre</option></select></label>
    <div class="modal-actions"><button type="button" class="btn ghost" data-a="close">Garder mon abonnement</button><button class="btn danger">Résilier</button></div></form>`; });
  A.forms["sub-cancel"] = (d) => { const a = A.acc(); L.resilier(S(), a, L.subActive(a, now()), d.motif, now()); ui.modal = null; A.toast("Résiliation enregistrée."); A.commit(); };
  A.act["sub-reactivate"] = () => { const a = A.acc(); L.reactiver(a, L.subActive(a, now())); A.toast("Renouvellement automatique réactivé."); A.commit(); };

  /* ============================== SUPPORT (M10) ============================== */
  A.titles.support = "Support";
  const TK_COL = (s) => s === "Fermé" ? "grey" : s === "Répondu" ? "green" : "blue";
  const TK_IC = { "Compte et connexion": ["user", "blue"], "Paiement et abonnement": ["card", "orange"], "Rendez-vous": ["calendar", "teal"], "Téléconsultation": ["video", "violet"], "Tests et résultats": ["clipboard", "indigo"], "Autre": ["help", "teal"] };
  ui.tkDraft = ui.tkDraft || { cat: "", text: "", reply: {} };
  A.pages.support = (a) => {
    const tid = ui.params.ticket, t = tid && a.tickets.find((x) => x.id === tid);
    if (t) {
      if (!ui.params.back) ui.params.back = "support";
      const [ic, col] = TK_IC[t.cat] || TK_IC.Autre;
      return `<div class="tk-head"><span class="dot-ic ${col}">${A.svg(ic)}</span><div class="grow"><strong>${esc(t.cat)}</strong><small class="muted">Ticket ${esc(t.num)} · ${L.fmtD(t.createdAt)}</small></div>${A.chip(TK_COL(t.status), t.status)}</div>
      <div class="thread-bubbles">${t.msgs.map((m) => m.system ? `<div class="bub-sys">${esc(m.text)} · ${L.fmtT(m.at)}</div>` : `<div class="bub ${m.from === "patient" ? "me" : "them"}">${m.from === "patient" ? "" : `<small class="bub-from">Support LAMIFI</small>`}<p>${esc(m.text)}</p>${m.pj ? `<span class="bub-pj">${A.svg("folder")} ${esc(m.pj)} · analysé ✓</span>` : ""}<small class="bub-t">${L.fmtD(m.at)} · ${L.fmtT(m.at)}</small></div>`).join("")}</div>
      ${t.status === "Fermé" ? `<div class="closed-bar"><span class="muted small">Ticket fermé</span><button class="btn small ghost" data-a="tk-reopen" data-id="${t.id}">Rouvrir</button><button class="btn small primary" data-a="tk-new">Nouveau</button></div>`
        : `<form data-f="tk-reply" class="composer"><input type="hidden" name="id" value="${t.id}">${ui.pj ? `<div class="composer-pj">${pjStatus()}</div>` : ""}
          <label class="icon-btn attach" aria-label="Joindre un fichier">${A.svg("plus")}<input type="file" data-c="pj" data-live="change" accept=".pdf,.png,.jpg,.jpeg" hidden></label>
          <label class="sr-only" for="tk-reply-text">Votre réponse</label><textarea id="tk-reply-text" name="text" rows="1" required placeholder="Écrire un message…" data-c="tk-draft" data-k="reply">${esc(ui.tkDraft.reply[t.id] || "")}</textarea>
          <button class="icon-btn send" aria-label="Envoyer" ${ui.pj && ui.pj.status === "scan" ? "disabled" : ""}>${A.svg("chevron")}</button></form>`}
      ${t.status !== "Fermé" ? A.sim("tk-agent", "Le support répond", { id: t.id }) + A.sim("tk-close", "Le support clôture le ticket", { id: t.id }) : ""}${A.sim("pj-virus", "Joindre un fichier infecté (test)")}`;
    }
    const open = a.tickets.filter((x) => x.status !== "Fermé").length;
    return `${head("Support", "", `<button class="btn primary small" data-a="tk-new">${A.svg("plus")} Nouveau</button>`)}
      ${A.banner("info", "sos", "Urgence ? Ne passez pas par le support.", `<button class="btn small white" data-a="go" data-r="urgences">Urgences</button>`)}
      <p class="count-line">Réponse sous 24 h ouvrées${open ? ` · ${open} en cours` : ""}</p>
      ${a.tickets.length ? `<div class="list-card">${a.tickets.map((x) => { const [ic, col] = TK_IC[x.cat] || TK_IC.Autre, last = x.msgs[x.msgs.length - 1]; return `<a href="#" class="li-row" data-a="go" data-r="support" data-ticket="${x.id}"><span class="dot-ic ${col}">${A.svg(ic)}</span><span class="grow"><span class="between"><strong>${esc(x.cat)}</strong><small class="muted">${relDay(last.at)}</small></span><small class="muted clamp1">${last.from === "patient" ? "Vous : " : ""}${esc(last.text)}</small></span>${A.chip(TK_COL(x.status), x.status)}</a>`; }).join("")}</div>`
        : `<div class="empty-state">${A.svg("help")}<strong>Aucune demande</strong><small class="muted">Une question sur un paiement, un rendez-vous ? Écrivez-nous.</small></div>`}`;
  };
  const pjStatus = () => ui.pj ? `<small class="${ui.pj.status === "virus" ? "err" : "hint"}">${ui.pj.status === "scan" ? "⏳ Analyse antivirus…" : ui.pj.status === "virus" ? "✕ Fichier refusé : menace détectée, non enregistré." : `✓ ${esc(ui.pj.name)} — aucun virus`}</small>` : "";
  A.act["tk-new"] = () => { ui.pj = null; A.modal(() => { const dr = ui.tkDraft; return `<div class="sheet-head"><h2>Nouvelle demande</h2><button type="button" class="icon-btn" data-a="close" aria-label="Fermer">${A.svg("x")}</button></div>
    <form data-f="tk-new" class="stack"><div class="sheet-group"><span class="small muted">Sujet</span><div class="chips-wrap">${L.TICKET_CATS.map((c) => `<button type="button" class="fchip ${dr.cat === c ? "on" : ""}" data-a="tk-cat" data-v="${esc(c)}">${A.svg((TK_IC[c] || TK_IC.Autre)[0])} ${esc(c)}</button>`).join("")}</div></div>
      <input type="hidden" name="cat" value="${esc(dr.cat)}">
      <label class="field"><span>Message</span><textarea name="text" rows="4" required placeholder="Décrivez votre demande. Inutile d'indiquer des informations médicales." data-c="tk-draft" data-k="text">${esc(dr.text)}</textarea></label>
      <div class="field"><label class="btn ghost small attach-btn">${A.svg("plus")} Joindre un fichier<input type="file" data-c="pj" data-live="change" accept=".pdf,.png,.jpg,.jpeg" hidden></label>${pjStatus() || '<small class="hint">Analysé par un antivirus avant enregistrement.</small>'}</div>
      <button class="btn primary block" ${!dr.cat || (ui.pj && ui.pj.status === "scan") ? "disabled" : ""}>Envoyer</button></form>`; }, { cls: "sheet" }); };
  A.act["tk-cat"] = (d) => { ui.tkDraft.cat = d.v; A.render(); };
  A.change["tk-draft"] = (el) => { if (el.dataset.k === "reply") ui.tkDraft.reply[el.form.id.value] = el.value; else ui.tkDraft.text = el.value; };
  A.change.pj = (el) => { const f = el.files && el.files[0]; if (!f) return; ui.pj = { name: f.name, status: "scan" }; A.render(); setTimeout(() => { if (ui.pj && ui.pj.status === "scan") { ui.pj.status = "ok"; A.render(); } }, 1200); };
  A.act["pj-virus"] = () => { ui.pj = { name: "facture.pdf.exe", status: "scan" }; A.render(); setTimeout(() => { ui.pj.status = "virus"; A.render(); }, 1200); };
  const takePj = () => { const p = ui.pj && ui.pj.status === "ok" ? ui.pj.name : null; ui.pj = null; return p; };
  A.forms["tk-new"] = (d) => { if (!d.cat) return A.toast("Choisissez un sujet.", "err"); const r = L.createTicket(S(), A.acc(), d.cat, d.text, takePj(), now()); if (!r.ok) return A.toast(r.err, "err"); ui.tkDraft.cat = ""; ui.tkDraft.text = ""; ui.modal = null; A.toast(`Demande ${r.ticket.num} envoyée.`); A.save(); A.go("support", { ticket: r.ticket.id, back: "support" }); };
  A.forms["tk-reply"] = (d) => { const a = A.acc(), t = a.tickets.find((x) => x.id === d.id); const r = L.replyTicket(a, t, d.text, takePj(), now()); if (!r.ok) return A.toast(r.err, "err"); delete ui.tkDraft.reply[d.id]; A.commit(); };
  A.act["tk-agent"] = (d) => { const a = A.acc(); L.agentReply(S(), a, a.tickets.find((x) => x.id === d.id), now()); A.commit(); };
  A.act["tk-close"] = (d) => { const a = A.acc(); L.closeTicket(S(), a, a.tickets.find((x) => x.id === d.id), now()); A.commit(); };
  A.act["tk-reopen"] = (d) => { L.reopenTicket(A.acc().tickets.find((x) => x.id === d.id), now()); A.commit(); };

  /* ============================== NOTIFICATIONS (M11) ============================== */
  A.titles.notifications = "Notifications";
  const NOTIF_IC = { rdv: ["calendar", "blue"], paiement: ["card", "orange"], resultats: ["clipboard", "violet"], support: ["help", "teal"], conseils: ["sparkle", "indigo"] };
  A.pages.notifications = (a) => {
    const tab = ui.params.tab || "liste", p = a.prefs;
    if (tab === "prefs") {
      if (!ui.params.back) ui.params.back = "notifications";
      const sw = (name, on, ic, col, title, sub, dis) => `<label class="li-row switch"><span class="dot-ic ${col}">${A.svg(ic)}</span><span class="grow"><strong>${title}</strong>${sub ? `<small class="muted">${sub}</small>` : ""}</span><input type="checkbox" ${name ? `name="${name}"` : ""} ${on ? "checked" : ""} ${dis ? "disabled" : ""}></label>`;
      return `${head("Réglages")}
      <form data-f="prefs" class="stack">
        <div><h4 class="sec-label">Je veux être prévenu(e) pour</h4><div class="list-card">${Object.entries(L.NOTIF_TYPES).map(([k, l]) => sw("type_" + k, p.types[k], (NOTIF_IC[k] || [])[0], (NOTIF_IC[k] || [])[1], l)).join("")}</div>
          <p class="small muted">Codes de sécurité et reçus : toujours envoyés.</p></div>
        <div><h4 class="sec-label">Canaux</h4><div class="list-card">${sw("", true, "bell", "blue", "Dans l'application", "Toujours actif", true)}${Object.entries(L.CANAUX).map(([k, l]) => sw("canal_" + k, p.canaux[k], { push: "phone", email: "chat", whatsapp: "chat", sms: "chat" }[k], "teal", l)).join("")}</div></div>
        <div><h4 class="sec-label">Heures de silence</h4><div class="list-card">${sw("silence", p.silence.on, "clock", "indigo", "Ne pas me déranger", "Push, SMS et WhatsApp envoyés à la fin")}
          <div class="li-row"><label class="field grow"><span>De</span><select name="debut">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${p.silence.debut === h ? "selected" : ""}>${String(h).padStart(2, "0")}:00</option>`).join("")}</select></label>
          <label class="field grow"><span>À</span><select name="fin">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${p.silence.fin === h ? "selected" : ""}>${String(h).padStart(2, "0")}:00</option>`).join("")}</select></label></div></div></div>
        <div><h4 class="sec-label">Langue des messages</h4><div class="seg-toggle"><label class="seg-opt"><input type="radio" name="langue" value="fr" ${p.langue === "fr" ? "checked" : ""}><span>Français</span></label><label class="seg-opt"><input type="radio" name="langue" value="en" ${p.langue === "en" ? "checked" : ""}><span>English</span></label></div></div>
        <div><h4 class="sec-label">Aperçu écran verrouillé</h4><div class="lock-preview"><span>LAMIFI · maintenant</span><strong>Rappel, rendez-vous demain à 10:00.</strong></div><p class="small muted">${A.svg("shield")} Jamais d'information de santé dans un message.</p></div>
        <div class="sticky-cta"><button class="btn primary grow">Enregistrer</button></div></form>
      ${A.sim("notif-test", "Envoyer une notification test maintenant")}${A.sim("time-to", "Aller à 23h00 (heures de silence)", { t: L.dayStart(now()) + 23 * H + (L.hourOf(now()) >= 23 ? D : 0) })}`;
    }
    const d0 = L.dayStart(now()), groups = [["Aujourd'hui", (x) => x.at >= d0], ["Hier", (x) => x.at >= d0 - D && x.at < d0], ["Plus tôt", (x) => x.at < d0 - D]];
    const unread = A.unreadNotifs();
    return `${head("Notifications", "", `<button class="icon-btn boxed" data-a="go" data-r="notifications" data-tab="prefs" data-back="notifications" aria-label="Réglages des notifications">${A.svg("filter")}</button>`)}
      ${a.notifs.length ? `<div class="between count-line"><span>${unread ? `${unread} non lue(s)` : "Tout est lu"}</span>${unread ? `<button class="link small" data-a="notif-allread">Tout marquer comme lu</button>` : ""}</div>` : ""}
      ${a.notifs.length ? groups.map(([label, f]) => { const l = a.notifs.filter(f); return l.length ? `<h4 class="sec-label">${label}</h4><div class="list-card">${l.map((x) => { const [ic, col] = NOTIF_IC[x.type] || ["bell", "blue"]; return `<div class="li-row notif ${x.read ? "" : "unread"}"><a href="#" class="row-link" data-a="notif-open" data-id="${x.id}"><span class="dot-ic ${col}">${A.svg(ic)}</span><span class="grow"><strong>${esc(x.title)}</strong><small class="muted clamp2">${esc(x.body)}</small><small class="muted">${L.fmtT(x.at)}${label === "Plus tôt" ? " · " + L.fmtD(x.at) : ""}</small></span></a><button class="icon-btn sm" data-a="notif-del" data-id="${x.id}" aria-label="Supprimer">${A.svg("x")}</button></div>`; }).join("")}</div>` : ""; }).join("") : `<div class="empty-state">${A.svg("bell")}<strong>Aucune notification</strong></div>`}`;
  };
  A.act["notif-open"] = (d) => { const a = A.acc(), x = a.notifs.find((n) => n.id === d.id); if (!x) return; x.read = true; A.save(); if (x.link) { const l = x.link; if (l.route === "tests" && l.res) A.go("resultat", { id: l.res, back: "tests" }); else A.go(l.route, Object.assign({}, l.tab ? { tab: l.tab } : {}, l.ticket ? { ticket: l.ticket } : {})); if (l.review) A.act.review({ id: l.review }); } else A.render(); };
  A.act["notif-read"] = (d) => { const x = A.acc().notifs.find((n) => n.id === d.id); x.read = true; A.commit(); };
  A.act["notif-del"] = (d) => { const a = A.acc(); a.notifs = a.notifs.filter((n) => n.id !== d.id); A.commit(); };
  A.act["notif-allread"] = () => { A.acc().notifs.forEach((n) => { n.read = true; }); A.commit(); };
  A.forms.prefs = (d) => {
    const p = A.acc().prefs;
    Object.keys(L.NOTIF_TYPES).forEach((k) => { p.types[k] = !!d["type_" + k]; });
    Object.keys(L.CANAUX).forEach((k) => { p.canaux[k] = !!d["canal_" + k]; });
    p.silence = { on: !!d.silence, debut: Number(d.debut), fin: Number(d.fin) }; p.langue = d.langue;
    A.toast("Préférences enregistrées."); A.commit();
  };
  A.act["notif-test"] = () => { L.notify(S(), A.acc(), { type: "rdv", title: "Notification test", body: "Ceci est une notification de test.", lock: "LAMIFI : notification de test." }, now()); A.commit(); A.toast(L.inQuiet(A.acc().prefs, now()) ? "Heures de silence : push/SMS/WhatsApp mis en attente (voir Maquette › Messages)." : "Envoyée : voir Maquette › Messages.", "info"); };

  /* ============================== MON COMPTE (M1) ============================== */
  A.titles.compte = "Mon compte";
  const COMPTE_PAGES = { profil: "Mon profil", sante: "Profil de santé", securite: "Sécurité", confidentialite: "Confidentialité" };
  // Ligne de réglage façon application : icône colorée, titre, sous-titre, chevron.
  A.setRow = (route, tab, ic, col, title, sub, extra, back) => `<a href="#" class="li-row set-row" data-a="go" data-r="${route}" ${tab ? `data-tab="${tab}"` : ""} data-back="${back || ui.route}"><span class="dot-ic ${col}">${A.svg(ic)}</span><span class="grow"><strong>${title}</strong>${sub ? `<small class="muted">${sub}</small>` : ""}</span>${extra || ""}<span class="chev">${A.svg("chevron")}</span></a>`;
  A.profileCard = (a, action) => { const sub = L.subActive(a, now()); return `<section class="profile-card ${action ? "with-action" : ""}"><div class="pc-main"><span class="pc-av">${esc(a.prenom[0] + a.nom[0])}</span><div class="grow"><strong>${esc(a.prenom)} ${esc(a.nom)}</strong><small>${esc(a.email)}</small>${sub ? `<span class="pc-chip">${A.svg("sparkle")} ${esc(L.formule(sub.formule).nom)}</span>` : `<span class="pc-chip off">Aucun abonnement</span>`}</div></div>${action || ""}</section>`; };
  A.pages.compte = (a) => {
    const tab = ui.params.tab || "", n = now(), sante = a.consents.find((c) => c.type === "sante"), pr = a.profile;
    if (!tab) {
      const complet = L.profilComplet(a);
      return `${head("Mon compte")}${A.profileCard(a)}
        <h4 class="sec-label">Compte</h4>
        <div class="list-card">${A.setRow("compte", "profil", "user", "blue", "Mon profil", "Nom, téléphone, langue")}
          ${A.setRow("compte", "sante", "heart", "violet", "Profil de santé", complet ? "Complet" : "Nécessaire pour les tests", complet ? "" : A.chip("orange", "À compléter"))}
          ${A.setRow("compte", "securite", "shield", "teal", "Sécurité", `${a.devices.length} appareil(s) · mot de passe · biométrie`)}
          ${A.setRow("compte", "confidentialite", "folder", "indigo", "Confidentialité", "Consentements, suppression du compte")}</div>
        <h4 class="sec-label">Préférences</h4>
        <div class="list-card">${A.setRow("notifications", "prefs", "bell", "orange", "Notifications", "Canaux, heures de silence")}
          ${A.setRow("offres", "abonnement", "card", "blue", "Abonnement & achats", "Formule, pass, reçus")}
          ${A.setRow("support", "", "help", "teal", "Aide & support", "Une question ? Écrivez-nous")}</div>
        <div class="list-card mt"><button type="button" class="li-row set-row logout" data-a="logout"><span class="dot-ic red">${A.svg("x")}</span><span class="grow"><strong>Se déconnecter</strong></span></button></div>`;
    }
    if (!ui.params.back) ui.params.back = "compte";
    let body = "";
    if (tab === "profil") body = `<form data-f="profil" class="card stack"><div class="grid2"><label class="field"><span>Prénom</span><input name="prenom" value="${esc(a.prenom)}" required></label><label class="field"><span>Nom</span><input name="nom" value="${esc(a.nom)}" required></label></div>
      <label class="field"><span>E-mail</span><input value="${esc(a.email)}" readonly><small class="hint">Pour le changer, contactez le support.</small></label>
      <label class="field"><span>Téléphone</span><input name="tel" value="${esc(a.tel)}" required></label>
      <label class="field"><span>Langue</span><select name="langue"><option value="fr">Français</option><option value="en" ${a.langue === "en" ? "selected" : ""}>English</option></select></label>
      <button class="btn primary">Enregistrer</button></form>`;
    if (tab === "sante") body = !sante ? `<div class="card"><p>Âge, situation familiale, antécédents… Ces informations servent à interpréter vos tests et à préparer un débriefing. <strong>Jamais transmises à votre employeur.</strong></p>
        <form data-f="sante-consent" class="stack"><label class="check"><input type="checkbox" name="ok" required> <span>J'accepte que LAMIFI traite mes données de santé pour mon accompagnement. Je peux retirer cet accord à tout moment.</span></label><button class="btn primary">Donner mon accord</button></form></div>`
      : `<form data-f="sante" class="card stack"><p class="small muted">${A.svg("shield")} Accord donné le ${L.fmtD(sante.at)}</p>
        <div class="grid2"><label class="field"><span>Date de naissance</span><input type="date" name="naissance" value="${esc(pr.naissance || "")}" max="2010-12-31" required>${pr.naissance ? `<small class="hint">${L.age(pr.naissance, n)} ans</small>` : ""}</label>
        <label class="field"><span>Sexe</span><select name="sexe" required><option value="">—</option>${["Femme", "Homme", "Je préfère ne pas répondre"].map((x) => `<option ${pr.sexe === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
        <label class="field"><span>Situation matrimoniale</span><select name="situation" required><option value="">—</option>${["Célibataire", "En couple", "Mariée", "Marié", "Divorcé(e)", "Veuf / veuve"].map((x) => `<option ${pr.situation === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
        <label class="field"><span>Nombre d'enfants</span><input type="number" name="enfants" min="0" max="20" value="${pr.enfants ?? ""}" required></label>
        <label class="field"><span>Profession / secteur</span><input name="profession" value="${esc(pr.profession || "")}" required></label>
        <label class="field"><span>Taille (cm)</span><input type="number" name="taille" min="100" max="230" value="${pr.taille ?? ""}" required></label>
        <label class="field"><span>Poids (kg)</span><input type="number" name="poids" min="25" max="300" value="${pr.poids ?? ""}" required></label>
        <label class="field"><span>Allergies</span><input name="allergies" value="${esc(pr.allergies || "")}" placeholder="Aucune" required></label></div>
        <label class="field"><span>Antécédents (physiques ou psychologiques)</span><textarea name="antecedents" rows="2" required placeholder="Aucun">${esc(pr.antecedents || "")}</textarea></label>
        <label class="field"><span>Traitements en cours</span><input name="traitements" value="${esc(pr.traitements || "")}" placeholder="Aucun" required></label>
        <button class="btn primary">Enregistrer</button></form>`;
    if (tab === "securite") body = `<h4 class="sec-label">Appareils connectés</h4><div class="list-card">${a.devices.map((d) => `<div class="li-row"><span class="dot-ic blue">${A.svg(/mobile|android|iphone/i.test(d.nom) ? "phone" : "card")}</span><span class="grow"><strong>${esc(d.nom)}</strong><small class="muted">Actif le ${L.fmtDT(d.lastAt)}</small></span>${d.current ? A.chip("green", "Cet appareil") : `<button class="btn small ghost" data-a="dev-revoke" data-id="${d.id}">Déconnecter</button>`}</div>`).join("")}</div>
      <h4 class="sec-label">Connexion</h4><div class="list-card"><button type="button" class="li-row set-row" data-a="pwd-change"><span class="dot-ic violet">${A.svg("lock")}</span><span class="grow"><strong>Mot de passe</strong><small class="muted">${a.pwdChangedAt ? "Modifié le " + L.fmtD(a.pwdChangedAt) : "Changer votre mot de passe"}</small></span><span class="chev">${A.svg("chevron")}</span></button>
        <label class="li-row switch"><span class="dot-ic teal">${A.svg("user")}</span><span class="grow"><strong>Empreinte / visage</strong><small class="muted">Reste sur votre téléphone</small></span><input type="checkbox" data-c="bio" ${a.biometric ? "checked" : ""}></label>
        <div class="li-row"><span class="dot-ic indigo">${A.svg("clock")}</span><span class="grow"><strong>Verrouillage automatique</strong><small class="muted">Après ${C.inactiviteMin} min d'inactivité</small></span></div></div>
      <button class="btn danger block mt" data-a="logout">Se déconnecter</button>`;
    if (tab === "confidentialite") body = `<h4 class="sec-label">Mes consentements</h4><div class="list-card">${a.consents.map((c) => `<div class="li-row"><span class="dot-ic ${c.type === "sante" ? "violet" : "blue"}">${A.svg(c.type === "sante" ? "heart" : "check")}</span><span class="grow"><strong>${c.type === "cgu" ? "CGU et confidentialité" : "Données de santé"}</strong><small class="muted">${esc(c.version)} · ${L.fmtD(c.at)}</small></span>${c.type === "sante" ? `<button class="btn small ghost" data-a="sante-withdraw">Retirer</button>` : ""}</div>`).join("")}
        ${A.setRow("dossier", "partage", "folder", "teal", "Partage de mon dossier", "Choisir les praticiens autorisés")}</div>
      <div class="card danger-zone mt"><h3>Supprimer mon compte</h3><p class="small">Désactivation immédiate et anonymisation de vos données.</p><button class="btn danger small" data-a="del-account">Supprimer mon compte…</button></div>`;
    return `${head(COMPTE_PAGES[tab] || "Mon compte")}${body}`;
  };
  A.forms.profil = (d) => { const a = A.acc(), tel = L.normPhone(d.tel); if (!L.validE164(tel)) return A.toast("Téléphone au format international attendu.", "err"); Object.assign(a, { prenom: d.prenom, nom: d.nom, tel, langue: d.langue }); A.toast("Profil enregistré."); A.commit(); };
  A.forms["sante-consent"] = (d) => { if (!d.ok) return; A.acc().consents.push({ type: "sante", version: "Consentement santé v1.0", at: now() }); A.toast("Accord enregistré (horodaté)."); A.commit(); };
  A.forms.sante = (d) => { const a = A.acc(); a.profile = { naissance: d.naissance, sexe: d.sexe, situation: d.situation, enfants: Number(d.enfants), profession: d.profession.trim(), antecedents: d.antecedents.trim(), traitements: d.traitements.trim(), taille: Number(d.taille), poids: Number(d.poids), allergies: d.allergies.trim() }; A.toast("Profil de santé enregistré."); A.commit(); };
  A.act["sante-withdraw"] = () => A.modal(() => `<h2>Retirer votre accord ?</h2><p>Votre profil de santé ne sera plus utilisé : vous ne pourrez plus passer de test ni demander de débriefing tant que vous n'aurez pas redonné votre accord. Vos rendez-vous restent possibles.</p><div class="modal-actions"><button class="btn ghost" data-a="close">Annuler</button><button class="btn danger" data-a="sante-withdraw-ok">Retirer</button></div>`);
  A.act["sante-withdraw-ok"] = () => { const a = A.acc(); a.consents = a.consents.filter((c) => c.type !== "sante"); ui.modal = null; A.toast("Accord retiré."); A.commit(); };
  A.act["dev-revoke"] = (d) => { const a = A.acc(); a.devices = a.devices.filter((x) => x.id !== d.id); A.toast("Appareil déconnecté : sa session est révoquée."); A.commit(); };
  A.change.bio = (el) => { A.acc().biometric = el.checked; A.commit(); };
  A.act["pwd-change"] = () => A.modal(() => `<h2>Changer mon mot de passe</h2>
    <form data-f="pwd-change" class="stack" novalidate>
      <label class="field"><span>Mot de passe actuel</span><input type="password" name="cur" autocomplete="current-password" required autofocus></label>
      <label class="field"><span>Nouveau mot de passe</span><input type="password" name="pwd" autocomplete="new-password" data-c="pwd-live" required></label>
      <ul class="rules" id="pwd-rules">${A.pwdRulesHtml("")}</ul>
      <label class="field"><span>Confirmer le nouveau mot de passe</span><input type="password" name="pwd2" autocomplete="new-password" required></label>
      <p class="hint">Vous restez connecté(e) sur cet appareil ; vos autres appareils (web et mobile) seront déconnectés. Un e-mail de confirmation vous est envoyé.</p>
      <div class="modal-actions"><button type="button" class="btn ghost" data-a="close">Annuler</button><button class="btn primary">Changer</button></div></form>`);
  A.forms["pwd-change"] = (d) => { const r = L.changePassword(S(), A.acc(), d.cur, d.pwd, d.pwd2, now()); if (!r.ok) return A.toast(r.err, "err"); ui.modal = null; A.toast(r.revoked ? `Mot de passe modifié : ${r.revoked} autre(s) appareil(s) déconnecté(s).` : "Mot de passe modifié."); A.commit(); };
  A.act["del-account"] = () => A.modal(() => `<h2>Supprimer votre compte</h2>
    <div class="notice danger"><strong>Ce qui va se passer :</strong><ul><li>Votre compte est <strong>désactivé immédiatement</strong> ; vos rendez-vous à venir sont annulés.</li><li>Vos données (identité, dossier, résultats) sont <strong>anonymisées dès maintenant</strong> dans la plateforme.</li><li>Les copies de sauvegarde déjà réalisées sont conservées de façon sécurisée jusqu'à ${C.conservationAns} ans, puis détruites ; elles ne sont jamais réutilisées.</li><li>Vos crédits (abonnement, pass) non utilisés sont perdus.</li></ul></div>
    <form data-f="del-account" class="stack"><label class="field"><span>Confirmez avec votre mot de passe</span><input type="password" name="pwd" autocomplete="current-password" required></label>
    <div class="modal-actions"><button type="button" class="btn ghost" data-a="close">Annuler</button><button class="btn danger">Supprimer définitivement</button></div></form>`);
  A.forms["del-account"] = (d) => { const r = L.deleteAccount(S(), A.acc(), d.pwd, now()); if (!r.ok) return A.toast(r.err, "err"); ui.modal = null; ui.pub = { route: "deleted" }; A.commit(); };

  /* ============================== URGENCES (M8) ============================== */
  A.titles.urgences = "Urgences";
  ui.urg = ui.urg || { cat: "", ville: "", lang: "fr" };
  A.pages.urgences = () => {
    const f = ui.urg, list = L.URGENCES.filter((u) => (!f.cat || u.cat === f.cat) && (!f.ville || u.ville === f.ville || u.ville === "Toutes"));
    const villes = Array.from(new Set(L.URGENCES.map((u) => u.ville).filter((v) => v !== "Toutes")));
    return `<div class="urg-page">${head("Urgences", "Si vous êtes en danger ou pensez à vous faire du mal, appelez maintenant.", A.chip("green", "✓ Disponible hors ligne"))}
      <div class="urg-nums big">${L.URGENCES.filter((u) => u.national).map((u) => `<button type="button" class="urg-call" data-a="call" data-num="${esc(u.numero)}" data-label="${esc(u.label)}"><strong class="${u.numero.length > 6 ? "long" : ""}">${esc(u.numero)}</strong><span>${esc(u.label)}</span></button>`).join("")}</div>
      <div class="card"><div class="between"><h3>${f.lang === "en" ? "Immediate help" : "Que faire maintenant ?"}</h3><div class="seg-toggle small"><button class="${f.lang === "fr" ? "on" : ""}" data-a="urg-lang" data-v="fr">FR</button><button class="${f.lang === "en" ? "on" : ""}" data-a="urg-lang" data-v="en">EN</button></div></div>
        <ol class="conseils">${L.CONSEILS[f.lang].map((c) => `<li>${esc(c)}</li>`).join("")}</ol></div>
      <div class="card"><h3>Annuaire</h3><div class="row wrap"><label class="field"><span>Type de service</span><select data-c="urg-f" data-k="cat"><option value="">Tous</option>${Object.entries(L.URGENCE_CATS).map(([k, l]) => `<option value="${k}" ${f.cat === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <label class="field"><span>Ville</span><select data-c="urg-f" data-k="ville"><option value="">Toutes</option>${villes.map((v) => `<option ${f.ville === v ? "selected" : ""}>${v}</option>`).join("")}</select></label></div>
        <ul class="list">${list.map((u) => `<li class="between"><span><strong>${esc(u.label)}</strong><br><small class="muted">${L.URGENCE_CATS[u.cat]} · ${esc(u.ville)}</small></span><button class="btn small primary" data-a="call" data-num="${esc(u.numero)}" data-label="${esc(u.label)}">📞 ${esc(u.numero)}</button></li>`).join("") || "<li class='muted'>Aucun service pour ces critères.</li>"}</ul>
        <p class="small muted">Numéros nationaux à revalider avant mise en production ; structures locales fictives.</p></div>
      ${A.acc() ? `<div class="sim-box">${A.sim("urg-test", "Afficher la fenêtre d'aide (signal critique)")}</div>` : ""}</div>`;
  };
  A.act["urg-lang"] = (d) => { ui.urg.lang = d.v; A.render(); };
  A.change["urg-f"] = (el) => { ui.urg[el.dataset.k] = el.value; A.render(); };
  A.act["urg-test"] = () => A.urgence();
})(window.LAMIFI, window.APP);
