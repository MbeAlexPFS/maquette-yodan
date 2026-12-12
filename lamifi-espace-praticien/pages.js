/*
 * LAMIFI V2 — Espace praticien (maquette) : écrans 1/2.
 * Tableau de bord, agenda (vues jour / semaine / mois, semaine type, congés), demandes, rendez-vous, téléconsultation.
 */
(function (L, A) {
  "use strict";
  const C = L.CONFIG, { MIN, H, D } = L, ui = A.ui, esc = A.esc;
  const S = () => A.S, now = () => A.S.now;
  const head = (t, lead, right) => `<div class="page-head"><div><h1>${t}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}</div>${right || ""}</div>`;
  const tabs = (route, cur, list, extra) => `<div class="tabs" role="tablist">${list.map(([k, l]) => `<button type="button" role="tab" aria-selected="${cur === k}" class="${cur === k ? "on" : ""}" data-a="go" data-r="${route}" data-tab="${k}" ${extra || ""}>${l}</button>`).join("")}</div>`;
  const relDay = (t) => { const d0 = L.dayStart(now()), d = L.dayStart(t); return d === d0 ? "Aujourd'hui" : d === d0 + D ? "Demain" : d === d0 - D ? "Hier" : L.fmtJour(t); };
  const AVC = ["av-0", "av-1", "av-2", "av-3", "av-4", "av-5"];
  const patAv = (p, cls) => `<span class="pr-av ${cls || ""} ${AVC[L.hash(p.id) % 6]}" aria-hidden="true">${esc(p.prenom[0] + p.nom[0])}</span>`;
  const modeTxt = (m) => (m === "video" ? "Téléconsultation" : "Cabinet");
  const modeIc = (m) => A.svg(m === "video" ? "video" : "pin");
  A.head = head; A.tabs = tabs; A.relDay = relDay; A.patAv = patAv; A.modeTxt = modeTxt;
  A.profileCard = (a) => { const st = L.avisStats(S(), a.prId); return `<section class="profile-card"><span class="pc-av">${A.prAvInner(a)}</span><div class="grow"><strong>${esc(L.prName(a))}</strong><small>${esc(a.specialite)}${a.idMetier ? " · " + esc(a.idMetier) : ""}</small><span class="pc-chip">${A.svg(a.statut === "actif" ? "shield" : "clock")} ${esc(L.STATUT_COMPTE[a.statut])}${st.n ? ` · ★ ${st.moyenne}` : ""}</span></div></section>`; };
  A.setRow = (route, tab, ic, col, title, sub, extra, back) => `<a href="#" class="li-row set-row" data-a="go" data-r="${route}" ${tab ? `data-tab="${tab}"` : ""} data-back="${back || ui.route}"><span class="dot-ic ${col}">${A.svg(ic)}</span><span class="grow"><strong>${title}</strong>${sub ? `<small class="muted">${sub}</small>` : ""}</span>${extra || ""}<span class="chev">${A.svg("chevron")}</span></a>`;
  const rdvRow = (b, opts) => { const p = L.patient(S(), b.patientId); return `<a href="#" class="li-row" data-a="go" data-r="rdv" data-id="${b.id}" data-back="${ui.route}"><span class="time-col"><strong>${L.fmtT(b.start)}</strong><small>${b.dur} min</small></span>${patAv(p)}<span class="grow"><strong>${esc(L.patName(p))}</strong><small class="muted"><span class="nw">${modeIc(b.mode)} ${A.mobile() && b.mode === "video" ? "Vidéo" : modeTxt(b.mode)}</span> · ${esc(b.motif)}${opts && opts.date ? " · " + relDay(b.start) : ""}</small></span>${A.statusChip(b.status)}</a>`; };
  A.rdvRow = rdvRow;
  // Bouton « ouvrir la salle » : gris tant que la salle est fermée, vert dès qu'elle ouvre (10 min avant) — même règle que L.joinCheck.
  A.joinBtn = (b, open, cls, back) => open
    ? `<button type="button" class="btn join on ${cls || ""}" data-a="go" data-r="visio" data-id="${b.id}" data-back="${back || ""}">${A.svg("video")} ${b.status === "En cours" ? "Revenir dans la salle" : "Ouvrir la salle"}</button>`
    : `<button type="button" class="btn join off ${cls || ""}" disabled>${A.svg("video")} Salle ouverte à ${L.fmtT(b.start - C.accesVisioAvantMin * MIN)}</button>`;

  /* ============================== TABLEAU DE BORD ============================== */
  A.titles.accueil = "Tableau de bord";
  A.pages.accueil = (a) => {
    if (!L.canWork(a)) return onboarding(a);
    const n = now(), d0 = L.dayStart(n), mine = L.myBookings(S(), a.prId);
    const today = mine.filter((b) => b.start >= d0 && b.start < d0 + D && !["Refusé", "Expiré"].includes(b.status));
    const next = mine.find((b) => ["Confirmé", "En cours"].includes(b.status) && b.start + b.dur * MIN > n);
    const dem = L.demandes(S(), a.prId), pub = L.publication(S(), a, n), st = L.avisStats(S(), a.prId);
    const join = next && next.mode === "video" && L.joinCheck(S(), a, next.id, n, "pc").ok;
    const h = L.hourOf(n);
    if (A.mobile()) return `${head(`${h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir"}, ${esc(a.civ)} ${esc(a.nom)}`, L.fmtJour(n))}
      ${dem.length ? `<a href="#" class="banner info" data-a="go" data-r="demandes"><span class="dot-ic orange">${A.svg("inbox")}</span><span class="grow"><strong>${dem.length} demande(s) à traiter</strong></span>${A.svg("chevron")}</a>` : ""}
      <h4 class="sec-label">Aujourd'hui · ${today.length} séance(s)</h4>
      ${today.length ? `<div class="list-card">${today.map((b) => rdvRow(b)).join("")}</div>` : `<div class="empty-state">${A.svg("sun")}<strong>Aucune séance aujourd'hui</strong></div>`}
      ${next && next.mode === "video" ? `<p class="small muted mt">${A.svg("video")} La téléconsultation se lance depuis un ordinateur.</p>` : ""}`;
    return `${head(`${h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir"}, ${esc(a.civ)} ${esc(a.nom)}`, `${L.fmtJour(n)} · ${today.length} séance(s) aujourd'hui`, `<button class="btn primary" data-a="go" data-r="agenda">${A.svg("calendar")} Mon agenda</button>`)}
      ${!pub.ok ? `<div class="banner warn"><span class="dot-ic orange">${A.svg("search")}</span><div class="grow"><strong>Vous n'apparaissez pas dans l'annuaire</strong><small>${pub.manque.map(esc).join(" · ")}</small></div>${pub.manque.includes("Aucun créneau libre à venir") ? `<button class="btn small white" data-a="go" data-r="agenda" data-tab="semaine">Générer des créneaux</button>` : pub.manque.includes("Honoraires à saisir") ? `<button class="btn small white" data-a="go" data-r="compte" data-tab="honoraires" data-back="accueil">Saisir</button>` : ""}</div>` : ""}
      <div class="kpis">
        <a href="#" class="kpi c-blue" data-a="go" data-r="agenda"><span>${A.svg("calendar")}</span><strong>${today.filter((b) => b.status !== "Annulé").length}</strong><small>Séances aujourd'hui</small></a>
        <a href="#" class="kpi c-orange" data-a="go" data-r="demandes"><span>${A.svg("inbox")}</span><strong>${dem.length}</strong><small>Demandes à traiter</small></a>
        <a href="#" class="kpi c-teal" data-a="go" data-r="patients"><span>${A.svg("users")}</span><strong>${L.mesPatients(S(), a.prId).length}</strong><small>Patients suivis</small></a>
        <a href="#" class="kpi c-violet" data-a="go" data-r="avis"><span>${A.svg("star")}</span><strong>${st.moyenne == null ? "—" : st.moyenne}</strong><small>${st.n} avis publiés</small></a>
      </div>
      <div class="dash-grid">
        <section>
          ${next ? `<div class="next-card pro"><div class="between"><span class="chip ${next.status === "En cours" ? "violet" : "blue"}">${next.status === "En cours" ? "En cours" : "Prochaine séance"}</span><small class="muted">${relDay(next.start)} · ${L.fmtT(next.start)}</small></div>
            <div class="row mt">${patAv(L.patient(S(), next.patientId), "lg")}<div class="grow"><strong class="big-name">${esc(L.patName(L.patient(S(), next.patientId)))}</strong><small class="muted">${modeIc(next.mode)} ${modeTxt(next.mode)} · ${esc(next.motif)}</small></div></div>
            <div class="row mt">${next.mode === "video" ? A.joinBtn(next, join, "grow", "accueil") : `<button class="btn soft grow" data-a="go" data-r="rdv" data-id="${next.id}" data-back="accueil">Voir le rendez-vous</button>`}
              <button class="btn ghost" data-a="pat-open" data-id="${next.patientId}">${A.svg("folder")} Dossier</button></div>
            ${next.mode === "video" && !join ? A.sim("time-to", `Aller à ${L.fmtT(next.start - C.accesVisioAvantMin * MIN)} (ouverture de la salle)`, { t: next.start - C.accesVisioAvantMin * MIN }) : ""}</div>` : `<div class="empty-state">${A.svg("sun")}<strong>Aucune séance à venir</strong></div>`}
          <div class="sec-head"><h2>Aujourd'hui</h2><button class="link small" data-a="go" data-r="agenda">Agenda complet</button></div>
          ${today.length ? `<div class="list-card">${today.map((b) => rdvRow(b)).join("")}</div>` : `<p class="muted small">Aucune séance aujourd'hui.</p>`}
        </section>
        <section>
          <div class="sec-head"><h2>Demandes</h2>${dem.length ? `<button class="link small" data-a="go" data-r="demandes">Tout voir</button>` : ""}</div>
          ${dem.length ? `<div class="list-card">${dem.slice(0, 3).map((b) => rdvRow(b, { date: 1 })).join("")}</div>` : `<div class="mini-empty">${A.svg("check")}<span>${S().doffice ? "Les rendez-vous payés en ligne sont confirmés d'office." : "Aucune demande en attente."}</span></div>`}
          <div class="sec-head"><h2>Mon profil public</h2><button class="link small" data-a="go" data-r="compte" data-tab="profil" data-back="accueil">Modifier</button></div>
          <div class="pub-state ${pub.ok ? "ok" : "ko"}">${A.svg(pub.ok ? "check" : "x")}<div><strong>${pub.ok ? "Visible dans l'annuaire" : "Non publié"}</strong><small>${L.futureFree(S(), a.prId, now())} créneau(x) libre(s) à venir · ${a.honoraires.cabinet ? "Cabinet " + L.money(a.honoraires.cabinet) : ""}${a.honoraires.cabinet && a.honoraires.video ? " · " : ""}${a.honoraires.video ? "Vidéo " + L.money(a.honoraires.video) : ""}</small></div></div>
        </section>
      </div>`;
  };
  function onboarding(a) {
    const steps = [["Dossier envoyé", L.fmtD(a.createdAt), true], ["Vérification par YODAN", a.statut === "refuse" ? "Refusé" : "En cours (sous 72 h ouvrées)", a.statut === "refuse" ? "ko" : false], ["Compte actif", "Identifiant praticien attribué", false]];
    return `${head("Mon dossier d'inscription", "Merci ! Voici où en est votre agrément.")}
      <ol class="onb-steps">${steps.map(([t, s, done], i) => `<li class="${done === true ? "done" : done === "ko" ? "ko" : i === 1 ? "cur" : ""}"><span>${done === true ? A.svg("check") : done === "ko" ? A.svg("x") : i + 1}</span><div><strong>${t}</strong><small>${esc(s)}</small></div></li>`).join("")}</ol>
      <div class="grid2 mt"><div class="card"><h3>Pièces déposées</h3><div class="list-card flat">${["cv", "diplome"].map((k) => { const p = a.pieces[k]; return `<div class="li-row"><span class="dot-ic blue">${A.svg("folder")}</span><span class="grow"><strong>${k === "cv" ? "CV" : "Diplôme"}</strong><small class="muted">${p ? esc(p.name) + " · analysé ✓" : "Manquant"}</small></span>${p ? `<button class="btn small ghost" data-a="piece-link" data-k="${k}">Voir</button>` : ""}</div>`; }).join("")}</div></div>
        <div class="card"><h3>En attendant</h3><ul class="facts"><li>${A.svg("user")}Complétez votre <a href="#" data-a="go" data-r="compte" data-tab="profil" data-back="accueil">profil public</a></li><li>${A.svg("card")}Vérifiez vos <a href="#" data-a="go" data-r="compte" data-tab="honoraires" data-back="accueil">honoraires</a></li><li>${A.svg("lock")}Agenda et dossiers s'ouvriront après validation</li></ul></div></div>
      ${A.sim("bo-valider", "Back-office : valider le dossier")}${A.sim("bo-refuser", "Back-office : refuser (motif)")}`;
  }
  // Pièces : jamais d'URL publique, seulement un lien signé temporaire.
  A.act["piece-link"] = (d) => { const a = A.acc(), p = a.pieces[d.k], exp = now() + 5 * MIN; A.modal(() => `<div class="sheet-head"><h2>${esc(p.name)}</h2><button type="button" class="icon-btn" data-a="close" aria-label="Fermer">${A.svg("x")}</button></div><p class="small">${A.svg("shield")} Lien personnel signé, valable <strong data-until="${exp}">5:00</strong>. Le fichier n'a pas d'adresse publique.</p><div class="signed"><code>https://pro.lamifi.exemple/f/${L.hash(p.name).toString(36)}?exp=${exp}&amp;sig=••••••</code></div><button class="btn primary block" data-a="close">Fermer</button>`, { cls: "sheet" }); };

  /* ============================== AGENDA (M2) ============================== */
  A.titles.agenda = "Agenda";
  ui.agView = ui.agView || "semaine";
  const slotLabel = { libre: "Libre", bloque: "Bloqué", reserve: "Réservé" };
  const slotBlock = (s, compact) => {
    const st = L.slotState(S(), s), b = st === "reserve" ? L.bookingShownOfSlot(S(), s.id) : null, p = b && L.patient(S(), b.patientId), past = s.start + s.dur * MIN <= now();
    return `<button type="button" class="slot-b ${st} ${b ? "st-" + L.STATUT_COL[b.status] : ""} ${past ? "past" : ""}" data-a="slot-open" data-id="${s.id}" title="${slotLabel[st]}"><strong>${L.fmtT(s.start)}</strong>${b ? `<span>${esc(compact ? p.prenom : L.patName(p))}</span><small>${modeIc(b.mode)}${b.status !== "Confirmé" ? " " + esc(b.status) : ""}</small>` : `<small>${slotLabel[st]}${st === "libre" && s.mode !== "les-deux" ? " · " + (s.mode === "video" ? "vidéo" : "cabinet") : ""}</small>`}</button>`;
  };
  A.pages.agenda = (a) => {
    const tab = ui.params.tab || "agenda";
    const tb = A.mobile() ? "" : tabs("agenda", tab, [["agenda", "Agenda"], ["semaine", "Semaine type & génération"], ["conges", "Congés"]]);
    if (tab === "semaine") return `${head("Agenda")}${tb}${semaineType(a)}`;
    if (tab === "conges") return `${head("Agenda")}${tb}${conges(a)}`;
    const n = now(), cur = ui.agDate || L.dayStart(n), view = A.mobile() ? "jour" : ui.agView;
    const free = L.futureFree(S(), a.prId, n);
    let body = "", title = "";
    if (view === "jour") {
      title = L.fmtJour(cur) + (L.dayStart(cur) === L.dayStart(n) ? " · aujourd'hui" : "");
      const sl = L.slotsOf(S(), a.prId, cur, cur + D);
      body = `${A.mobile() ? `<div class="day-strip">${Array.from({ length: 14 }, (_, i) => { const d = L.dayStart(n) + i * D, k = L.slotsOf(S(), a.prId, d, d + D).filter((s) => L.slotState(S(), s) === "reserve").length; return `<button type="button" class="day-pill ${d === L.dayStart(cur) ? "on" : ""}" data-a="ag-date" data-t="${d}"><small>${L.fmtJour(d).split(" ")[0]}</small><strong>${new Date(d).getUTCDate()}</strong>${k ? `<i>${k}</i>` : ""}</button>`; }).join("")}</div>` : ""}
        ${sl.length ? `<div class="day-list">${sl.map((s) => { const st = L.slotState(S(), s), b = st === "reserve" && L.bookingShownOfSlot(S(), s.id); return b ? rdvRow(b) : `<button type="button" class="li-row slot-row ${st}" data-a="slot-open" data-id="${s.id}"><span class="time-col"><strong>${L.fmtT(s.start)}</strong><small>${s.dur} min</small></span><span class="grow"><strong>${slotLabel[st]}</strong><small class="muted">${s.mode === "les-deux" ? "Cabinet ou vidéo" : modeTxt(s.mode)}</small></span><span class="chev">${A.svg("chevron")}</span></button>`; }).join("")}</div>` : `<div class="empty-state">${A.svg("calendar")}<strong>Aucun créneau ce jour</strong></div>`}`;
    } else if (view === "semaine") {
      const w0 = L.weekStart(cur);
      title = `Semaine du ${L.fmtJour(w0).toLowerCase()}`;
      body = `<div class="week-scroll"><div class="week">${Array.from({ length: 7 }, (_, i) => { const d = w0 + i * D, sl = L.slotsOf(S(), a.prId, d, d + D); return `<div class="wk-col ${d === L.dayStart(n) ? "today" : ""}"><button type="button" class="wk-head" data-a="ag-day" data-t="${d}"><small>${L.fmtJour(d).split(" ")[0]}</small><strong>${new Date(d).getUTCDate()}</strong></button>${sl.map((s) => slotBlock(s, true)).join("") || `<p class="wk-none">—</p>`}</div>`; }).join("")}</div></div>
        <div class="legend"><span class="lg libre"></span>Libre<span class="lg reserve"></span>Réservé<span class="lg bloque"></span>Bloqué<span class="lg attente"></span>En attente</div>`;
    } else {
      const m0 = Date.UTC(new Date(cur).getUTCFullYear(), new Date(cur).getUTCMonth(), 1), g0 = L.weekStart(m0);
      title = L.fmtMois(m0);
      body = `<div class="month"><div class="mo-h">${["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."].map((x) => `<span>${x}</span>`).join("")}</div><div class="mo-g">${Array.from({ length: 42 }, (_, i) => { const d = g0 + i * D, sl = L.slotsOf(S(), a.prId, d, d + D), r = sl.filter((s) => L.slotState(S(), s) === "reserve").length, f = sl.filter((s) => s.start > n && L.slotState(S(), s) === "libre").length, out = new Date(d).getUTCMonth() !== new Date(m0).getUTCMonth(); return `<button type="button" class="mo-d ${out ? "out" : ""} ${d === L.dayStart(n) ? "today" : ""}" data-a="ag-day" data-t="${d}"><strong>${new Date(d).getUTCDate()}</strong>${r ? `<span class="mo-r">${r} RDV</span>` : ""}${f ? `<span class="mo-f">${f} libre${f > 1 ? "s" : ""}</span>` : ""}</button>`; }).join("")}</div></div>`;
    }
    return `${head("Agenda", `${free} créneau(x) libre(s) à venir · ${C.fuseau}`, A.mobile() ? "" : `<div class="row"><button class="btn ghost" data-a="slot-new">${A.svg("plus")} Créneau</button><button class="btn ghost" data-a="bulk-open">${A.svg("lock")} Bloquer une plage</button></div>`)}${tb}
${!free ? `<div class="banner warn"><span class="dot-ic orange">${A.svg("calendar")}</span><div class="grow"><strong>Plus aucun créneau libre à venir</strong><small>Vous n'apparaissez plus dans l'annuaire.</small></div><button class="btn small white" data-a="go" data-r="agenda" data-tab="semaine">Générer</button></div>` : ""}
      <div class="ag-bar"><div class="row"><button class="icon-btn boxed" data-a="ag-nav" data-d="-1" aria-label="Précédent">${A.svg("back")}</button><button class="btn small ghost" data-a="ag-today">Aujourd'hui</button><button class="icon-btn boxed" data-a="ag-nav" data-d="1" aria-label="Suivant">${A.svg("chevron")}</button><strong class="ag-title">${title}</strong></div>
        ${A.mobile() ? "" : `<div class="seg-toggle small">${[["jour", "Jour"], ["semaine", "Semaine"], ["mois", "Mois"]].map(([k, l]) => `<button type="button" class="${view === k ? "on" : ""}" data-a="ag-view" data-v="${k}">${l}</button>`).join("")}</div>`}</div>
      ${body}${A.sim("time-to", "Aller au lundi 11/01/2027 (fin des créneaux générés)", { t: Date.UTC(2027, 0, 11, 18) })}`;
  };
  A.act["ag-view"] = (d) => { ui.agView = d.v; A.render(); };
  A.act["ag-today"] = () => { ui.agDate = null; A.render(); };
  A.act["ag-date"] = (d) => { ui.agDate = Number(d.t); A.render(); };
  A.act["ag-day"] = (d) => { ui.agDate = Number(d.t); ui.agView = "jour"; A.render(); };
  A.act["ag-nav"] = (d) => {
    const cur = ui.agDate || L.dayStart(now()), k = Number(d.d), v = A.mobile() ? "jour" : ui.agView;
    if (v === "mois") { const x = new Date(cur); ui.agDate = Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + k, 1); } else ui.agDate = cur + k * (v === "semaine" ? 7 : 1) * D;
    A.render();
  };
  A.act["slot-open"] = (d) => {
    const s = S().slots.find((x) => x.id === d.id); if (!s) return;
    const b = L.bookingShownOfSlot(S(), s.id);
    if (b) return A.go("rdv", { id: b.id, back: "agenda" });
    const st = L.slotState(S(), s);
    A.modal(() => `<div class="sheet-head"><h2>${L.fmtJour(s.start)} · ${L.fmtT(s.start)}</h2><button type="button" class="icon-btn" data-a="close" aria-label="Fermer">${A.svg("x")}</button></div>
      <p class="muted">${s.dur} min · ${s.mode === "les-deux" ? "Cabinet ou téléconsultation" : modeTxt(s.mode)} · ${slotLabel[st]}</p>
      ${s.start <= now() ? `<p class="small muted">Créneau passé.</p>` : `<div class="stack">${st === "libre" ? `<button class="btn soft block" data-a="slot-set" data-id="${s.id}" data-v="bloquer">${A.svg("lock")} Bloquer</button>` : `<button class="btn soft block" data-a="slot-set" data-id="${s.id}" data-v="debloquer">Rendre libre</button>`}<button class="btn ghost block danger-txt" data-a="slot-set" data-id="${s.id}" data-v="supprimer">Supprimer le créneau</button></div>`}`, { cls: "sheet" });
  };
  A.act["slot-set"] = (d) => { const r = L.setSlot(S(), A.acc(), d.id, d.v); if (!r.ok) return A.fail(r); ui.modal = null; A.toast(d.v === "supprimer" ? "Créneau supprimé." : d.v === "bloquer" ? "Créneau bloqué." : "Créneau libéré."); A.commit(); };
  const dtInput = (name, t, label, type) => `<label class="field"><span>${label}</span><input type="${type || "datetime-local"}" name="${name}" value="${type === "date" ? new Date(t).toISOString().slice(0, 10) : new Date(t).toISOString().slice(0, 16)}" required></label>`;
  const parseDT = (v) => Date.parse(v + (v.length === 10 ? "T00:00:00Z" : ":00Z"));
  A.act["slot-new"] = () => { const t = L.dayStart(now()) + D + 18 * H; A.modal(() => `<div class="sheet-head"><h2>Ajouter un créneau</h2><button type="button" class="icon-btn" data-a="close" aria-label="Fermer">${A.svg("x")}</button></div>
    <form data-f="slot-new" class="stack">${dtInput("start", t, "Début")}<div class="grid2"><label class="field"><span>Durée (min)</span><input type="number" name="dur" min="${C.creneau.min}" max="${C.creneau.max}" value="${A.acc().semaine.duree}" required></label>
    <label class="field"><span>Modalité</span><select name="mode">${Object.entries({ "les-deux": "Les deux", cabinet: "Cabinet", video: "Téléconsultation" }).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label></div><button class="btn primary block">Ajouter</button></form>`, { cls: "sheet" }); };
  A.forms["slot-new"] = (d) => { const r = L.addSlot(S(), A.acc(), parseDT(d.start), d.dur, d.mode, now()); if (!r.ok) return A.fail(r); ui.modal = null; ui.agDate = L.dayStart(r.slot.start); A.toast("Créneau ajouté."); A.commit(); };
  ui.bulk = ui.bulk || {};
  A.act["bulk-open"] = () => { const f = ui.agDate && ui.agDate > now() ? ui.agDate : L.dayStart(now()) + D; ui.bulk = { from: f + 8 * H, to: f + 18 * H, action: "bloquer" }; A.modal(bulkSheet, { cls: "sheet" }); };
  const bulkSheet = () => { const b = ui.bulk, a = A.acc(), sl = L.slotsOf(S(), a.prId, b.from, b.to), res = sl.filter((s) => L.slotState(S(), s) === "reserve").length; return `<div class="sheet-head"><h2>Action sur une plage</h2><button type="button" class="icon-btn" data-a="close" aria-label="Fermer">${A.svg("x")}</button></div>
    <form data-f="bulk" class="stack"><div class="grid2"><label class="field"><span>Du</span><input type="datetime-local" name="from" value="${new Date(b.from).toISOString().slice(0, 16)}" data-c="bulk-f" data-k="from" data-live="change" required></label><label class="field"><span>Au</span><input type="datetime-local" name="to" value="${new Date(b.to).toISOString().slice(0, 16)}" data-c="bulk-f" data-k="to" data-live="change" required></label></div>
    <div class="chips-wrap">${[["bloquer", "Bloquer"], ["debloquer", "Débloquer"], ["supprimer", "Supprimer"]].map(([k, l]) => `<button type="button" class="fchip ${b.action === k ? "on" : ""}" data-a="bulk-act" data-v="${k}">${l}</button>`).join("")}</div>
    <p class="small">${sl.length} créneau(x) dans la plage${res ? ` · <strong>${res} réservé(s) ne seront pas touchés</strong>` : ""}.</p>
    <button class="btn primary block">Appliquer</button></form>`; };
  A.change["bulk-f"] = (el) => { ui.bulk[el.dataset.k] = parseDT(el.value); A.render(); };
  A.act["bulk-act"] = (d) => { ui.bulk.action = d.v; A.render(); };
  A.forms.bulk = (d) => { const r = L.bulk(S(), A.acc(), parseDT(d.from), parseDT(d.to), ui.bulk.action); if (!r.ok) return A.fail(r); ui.modal = null; A.toast(`${r.n} créneau(x) traité(s)${r.proteges ? `, ${r.proteges} réservé(s) protégé(s)` : ""}.`); A.commit(); };

  function semaineType(a) {
    const s = ui.semDraft || (ui.semDraft = JSON.parse(JSON.stringify(a.semaine))), e = L.checkSemaine(s), hours = Array.from({ length: 24 }, (_, h) => h);
    const opt = (v, cur) => `<option value="${v}" ${cur === v ? "selected" : ""}>${String(v).padStart(2, "0")}:00</option>`;
    const parJour = s.jours.length ? Math.floor(((s.fin - s.debut) * 60 - (s.pauseDebut !== "" && s.pauseDebut != null ? (s.pauseFin - s.pauseDebut) * 60 : 0)) / s.duree) : 0;
    return `<div class="grid2 sem">
      <form data-f="semaine" class="card stack"><div class="between"><h3>Semaine type</h3><button type="button" class="btn small soft" data-a="sem-defaut">Raccourci : lun–ven 8h–17h</button></div>
        <div class="field"><span>Jours travaillés</span><div class="chips-wrap">${[1, 2, 3, 4, 5, 6, 0].map((j) => `<button type="button" class="fchip ${s.jours.includes(j) ? "on" : ""}" data-a="sem-jour" data-j="${j}" aria-pressed="${s.jours.includes(j)}">${L.JOURS_LONG[j].slice(0, 3)}</button>`).join("")}</div></div>
        <div class="grid2"><label class="field"><span>Début</span><select data-c="sem-f" data-k="debut">${hours.map((h) => opt(h, s.debut)).join("")}</select></label><label class="field"><span>Fin</span><select data-c="sem-f" data-k="fin">${hours.map((h) => opt(h, s.fin)).join("")}</select></label>
        <label class="field"><span>Pause de</span><select data-c="sem-f" data-k="pauseDebut"><option value="">Sans pause</option>${hours.map((h) => opt(h, s.pauseDebut)).join("")}</select></label><label class="field"><span>à</span><select data-c="sem-f" data-k="pauseFin" ${s.pauseDebut === "" ? "disabled" : ""}><option value="">—</option>${hours.map((h) => opt(h, s.pauseFin)).join("")}</select></label></div>
        <label class="field"><span>Durée d'un créneau (min)</span><input type="number" min="${C.creneau.min}" max="${C.creneau.max}" step="5" value="${s.duree}" data-c="sem-f" data-k="duree" data-live="change"><small class="hint">Entre ${C.creneau.min} et ${C.creneau.max} min (${C.creneau.defaut} par défaut).</small></label>
        <div class="field"><span>Modalité</span><div class="chips-wrap">${Object.entries(L.MODALITES).map(([k, l]) => `<button type="button" class="fchip ${s.modalite === k ? "on" : ""}" data-a="sem-mod" data-v="${k}">${l}</button>`).join("")}</div></div>
        ${e.length ? `<div class="notice danger" role="alert">${e.map(esc).join("<br>")}</div>` : `<p class="small muted">${parJour} créneau(x) par jour · ${parJour * s.jours.length} par semaine.</p>`}
        <button class="btn primary" ${e.length ? "disabled" : ""}>Enregistrer la semaine type</button></form>
      <form data-f="generer" class="card stack"><h3>Générer mes créneaux</h3><p class="small muted">À partir de la semaine type enregistrée. Les créneaux déjà existants ne sont ni dupliqués ni chevauchés ; les créneaux réservés ne bougent pas.</p>
        <label class="field"><span>Sur combien de semaines ?</span><select name="semaines">${[1, 2, 4, 8, 12].map((w) => `<option value="${w}" ${w === C.generation.defautSemaines ? "selected" : ""}>${w} semaine${w > 1 ? "s" : ""}${w === 12 ? " (3 mois, maximum)" : w === C.generation.defautSemaines ? " (par défaut)" : ""}</option>`).join("")}</select></label>
        <button class="btn primary">${A.svg("sparkle")} Générer</button>
        <p class="small muted">Créneaux libres à venir : <strong>${L.futureFree(S(), a.prId, now())}</strong></p></form></div>`;
  }
  A.change["sem-f"] = (el) => { const v = el.value === "" ? "" : Number(el.value); ui.semDraft[el.dataset.k] = v; if (el.dataset.k === "pauseDebut" && v === "") ui.semDraft.pauseFin = ""; if (el.dataset.k === "pauseDebut" && v !== "" && (ui.semDraft.pauseFin === "" || ui.semDraft.pauseFin <= v)) ui.semDraft.pauseFin = v + 1; A.render(); };
  A.act["sem-jour"] = (d) => { const j = Number(d.j), s = ui.semDraft; s.jours = s.jours.includes(j) ? s.jours.filter((x) => x !== j) : s.jours.concat(j).sort(); A.render(); };
  A.act["sem-mod"] = (d) => { ui.semDraft.modalite = d.v; A.render(); };
  A.act["sem-defaut"] = () => { ui.semDraft = JSON.parse(JSON.stringify(C.semaineDefaut)); A.render(); };
  A.forms.semaine = () => { const e = L.checkSemaine(ui.semDraft); if (e.length) return A.toast(e[0], "err"); A.acc().semaine = JSON.parse(JSON.stringify(ui.semDraft)); A.toast("Semaine type enregistrée. Générez vos créneaux pour l'appliquer."); A.commit(); };
  A.forms.generer = (d) => { const a = A.acc(); if (JSON.stringify(a.semaine) !== JSON.stringify(ui.semDraft || a.semaine)) return A.toast("Enregistrez d'abord la semaine type modifiée.", "warn"); const r = L.generate(S(), a, d.semaines, now()); if (!r.ok) return A.fail(r); A.toast(`${r.created} créneau(x) créé(s) sur ${r.semaines} semaine(s)${r.skipped ? ` · ${r.skipped} ignoré(s) (déjà existants)` : ""}.`); A.commit(); };

  ui.cg = ui.cg || {};
  function conges(a) {
    const c = ui.cg; if (!c.from) { c.from = L.dayStart(now()) + 7 * D; c.to = c.from + 5 * D; c.motif = ""; }
    const imp = c.to > c.from ? L.impactsConge(S(), a, c.from, c.to) : [];
    return `<div class="grid2 sem"><form data-f="conge" class="card stack"><h3>Déclarer un congé</h3>
      <div class="grid2">${dtInput("from", c.from, "Du", "date").replace("required", 'data-c="cg-f" data-k="from" data-live="change" required')}${dtInput("to", c.to - D, "Au (inclus)", "date").replace("required", 'data-c="cg-f" data-k="to" data-live="change" required')}</div>
      <label class="field"><span>Motif (facultatif, non visible des patients)</span><input name="motif" value="${esc(c.motif)}" maxlength="120"></label>
      ${imp.length ? `<div class="notice warn"><strong>${imp.length} rendez-vous déjà réservé(s) sur la période</strong><ul class="small">${imp.map((b) => `<li>${L.fmtJour(b.start)} ${L.fmtT(b.start)} — ${esc(L.patName(L.patient(S(), b.patientId)))}</li>`).join("")}</ul><small>Ils restent en place : les patients seront prévenus pour reporter ou annuler. Vous pouvez aussi les reporter vous-même.</small></div>` : `<p class="small muted">Aucun rendez-vous réservé sur la période. Les créneaux libres seront bloqués.</p>`}
      <button class="btn primary">${imp.length ? "Déclarer et prévenir les patients" : "Déclarer le congé"}</button></form>
      <div class="card"><h3>Mes congés</h3>${(a.conges || []).length ? `<div class="list-card flat">${a.conges.map((g) => `<div class="li-row"><span class="dot-ic teal">${A.svg("sun")}</span><span class="grow"><strong>${L.fmtD(g.from)} → ${L.fmtD(g.to - 1)}</strong><small class="muted">${esc(g.motif || "Sans motif")}</small></span></div>`).join("")}</div>` : `<p class="muted small">Aucun congé déclaré.</p>`}</div></div>`;
  }
  A.change["cg-f"] = (el) => { const t = parseDT(el.value); if (el.dataset.k === "from") ui.cg.from = t; else ui.cg.to = t + D; A.render(); };
  A.forms.conge = (d) => { const r = L.conge(S(), A.acc(), ui.cg.from, ui.cg.to, d.motif, now()); if (!r.ok) return A.fail(r); A.toast(`Congé enregistré : ${r.bloques} créneau(x) bloqué(s)${r.impactes ? `, ${r.impactes} patient(s) prévenu(s)` : ""}.`); ui.cg = {}; A.commit(); };

  /* ============================== DEMANDES (M3) ============================== */
  A.titles.demandes = "Demandes";
  A.pages.demandes = (a) => {
    const list = L.demandes(S(), a.prId);
    return `${head("Demandes", list.length ? `${list.length} à traiter · sans réponse avant l'heure, la demande expire et le patient est recrédité` : "")}
      ${list.length ? `<div class="req-list">${list.map((b) => { const p = L.patient(S(), b.patientId); return `<article class="req-card"><div class="row">${patAv(p, "lg")}<div class="grow"><strong>${esc(L.patName(p))}</strong><small class="muted">${L.age(p.naissance, now())} ans${p.salarie ? " · salarié(e)" : ""}</small></div>${A.chip("green", b.paiement)}</div>
        <div class="next-meta"><span>${A.svg("calendar")}${relDay(b.start)}</span><span>${A.svg("clock")}${L.fmtT(b.start)} · ${b.dur} min</span><span>${modeIc(b.mode)}${modeTxt(b.mode)}</span></div>
        <p class="small"><strong>Motif :</strong> ${esc(b.motif)}</p>
        <div class="row"><button class="btn ghost grow" data-a="rdv-refuse" data-id="${b.id}">Refuser</button><button class="btn primary grow" data-a="rdv-confirm" data-id="${b.id}">${A.svg("check")} Confirmer</button></div></article>`; }).join("")}</div>`
        : `<div class="empty-state">${A.svg("inbox")}<strong>Aucune demande en attente</strong><small class="muted">${S().doffice ? "Règle actuelle : les rendez-vous payés en ligne sont confirmés d'office. Ils apparaissent directement dans votre agenda." : "Les nouvelles demandes de vos patients s'afficheront ici."}</small></div>`}`;
  };
  A.act["rdv-confirm"] = (d) => { const b = S().bookings.find((x) => x.id === d.id), r = L.transition(S(), A.acc(), b, "Confirmé", now()); if (!r.ok) return A.fail(r); A.toast("Rendez-vous confirmé : le patient est prévenu."); A.commit(); };
  const motifSheet = (titre, info, form, id, extra) => A.modal(() => `<div class="sheet-head"><h2>${titre}</h2><button type="button" class="icon-btn" data-a="close" aria-label="Fermer">${A.svg("x")}</button></div><p class="small muted">${info}</p>
    <form data-f="${form}" class="stack"><input type="hidden" name="id" value="${id}">${extra || ""}<label class="field"><span>Motif (obligatoire, transmis de façon neutre au patient)</span><textarea name="motif" rows="2" required autofocus></textarea></label><button class="btn danger block">Valider</button></form>`, { cls: "sheet" });
  A.act["rdv-refuse"] = (d) => motifSheet("Refuser la demande", "Le créneau est libéré et le patient est recrédité.", "rdv-refuse", d.id);
  A.forms["rdv-refuse"] = (d) => { const r = L.transition(S(), A.acc(), S().bookings.find((x) => x.id === d.id), "Refusé", now(), { motif: d.motif }); if (!r.ok) return A.fail(r); ui.modal = null; A.toast("Demande refusée : patient recrédité."); A.commit(); };

  /* ============================== RENDEZ-VOUS (M3) ============================== */
  A.titles.rdv = "Rendez-vous";
  ui.rdvF = ui.rdvF || { periode: "avenir", mode: "" };
  A.pages.rdv = (a) => {
    if (ui.params.id) return rdvDetail(a, S().bookings.find((x) => x.id === ui.params.id));
    const n = now(), f = ui.rdvF, d0 = L.dayStart(n);
    const list = L.myBookings(S(), a.prId).filter((b) => (!f.mode || b.mode === f.mode) && (f.periode === "avenir" ? b.start + b.dur * MIN > n && L.isActive(b.status) : f.periode === "jour" ? b.start >= d0 && b.start < d0 + D : f.periode === "passes" ? ["Terminé", "Absent"].includes(b.status) : f.periode === "annules" ? ["Annulé", "Refusé", "Expiré"].includes(b.status) : true));
    if (f.periode !== "avenir" && f.periode !== "jour") list.reverse();
    return `${head("Rendez-vous")}
      <div class="between filters"><div class="chips-scroll">${[["avenir", "À venir"], ["jour", "Aujourd'hui"], ["passes", "Passés"], ["annules", "Annulés / refusés"], ["tous", "Tous"]].map(([k, l]) => `<button type="button" class="fchip ${f.periode === k ? "on" : ""}" data-a="rdv-f" data-k="periode" data-v="${k}">${l}</button>`).join("")}</div>
        <div class="seg-toggle small">${[["", "Tout"], ["cabinet", "Cabinet"], ["video", "Vidéo"]].map(([k, l]) => `<button type="button" class="${f.mode === k ? "on" : ""}" data-a="rdv-f" data-k="mode" data-v="${k}">${l}</button>`).join("")}</div></div>
      <p class="count-line">${list.length} rendez-vous</p>
      ${list.length ? `<div class="list-card">${list.map((b) => rdvRow(b, { date: 1 })).join("")}</div>` : `<div class="empty-state">${A.svg("calendar")}<strong>Aucun rendez-vous pour ce filtre</strong></div>`}`;
  };
  A.act["rdv-f"] = (d) => { ui.rdvF[d.k] = d.v; A.render(); };
  function rdvDetail(a, b) {
    if (!b) return `<div class="empty-state">${A.svg("x")}<strong>Rendez-vous introuvable</strong></div>`;
    if (b.prId !== a.prId) return `<div class="empty-state">${A.svg("lock")}<strong>Accès refusé (HTTP 403)</strong><small class="muted">Ce rendez-vous n'est pas rattaché à votre compte.</small></div>`;
    if (!ui.params.back) ui.params.back = "rdv";
    const p = L.patient(S(), b.patientId), n = now(), join = b.mode === "video" && L.joinCheck(S(), a, b.id, n, A.mobile() ? "mobile" : "pc");
    const can = (to) => (L.TRANSITIONS[b.status] || []).includes(to);
    const acts = [];
    if (b.status === "En attente") acts.push(`<button class="btn primary" data-a="rdv-confirm" data-id="${b.id}">${A.svg("check")} Confirmer</button>`, `<button class="btn ghost" data-a="rdv-refuse" data-id="${b.id}">Refuser</button>`);
    if (b.mode === "video" && ["Confirmé", "En cours"].includes(b.status)) acts.push(A.mobile() ? `<span class="small muted">${A.svg("video")} Téléconsultation sur le web uniquement</span>` : A.joinBtn(b, join.ok, "", "rdv"));
    if (b.status === "Confirmé" && b.mode === "cabinet" && n >= b.start) acts.push(`<button class="btn primary" data-a="rdv-close" data-id="${b.id}" data-v="Terminé">${A.svg("check")} Séance terminée</button>`);
    if (can("Absent") && b.status === "Confirmé" && n >= b.start + (b.mode === "video" ? C.absentApresMin * MIN : 0)) acts.push(`<button class="btn ghost" data-a="rdv-close" data-id="${b.id}" data-v="Absent">Patient absent</button>`);
    if (["En attente", "Confirmé"].includes(b.status) && b.start > n) acts.push(`<button class="btn ghost" data-a="rdv-report" data-id="${b.id}">Reporter</button>`, `<button class="btn ghost danger-txt" data-a="rdv-cancel" data-id="${b.id}">Annuler</button>`);
    return `<div class="rdv-head"><div class="row">${patAv(p, "xl")}<div class="grow"><h1>${esc(L.patName(p))}</h1><p class="muted">${L.age(p.naissance, n)} ans · ${esc(p.pseudo)}${p.salarie ? ` · salarié(e) ${esc(p.salarie)}` : ""}</p></div>${A.statusChip(b.status)}</div>
        <div class="next-meta"><span>${A.svg("calendar")}${L.fmtJour(b.start)}</span><span>${A.svg("clock")}${L.fmtT(b.start)} · ${b.dur} min</span><span>${modeIc(b.mode)}${modeTxt(b.mode)}</span><span>${A.svg("card")}${esc(b.paiement)} · ${L.money(b.montant)}</span></div>
        <p><strong>Motif :</strong> ${esc(b.motif)}${b.motifFin ? `<br><strong>Motif d'annulation :</strong> ${esc(b.motifFin)}` : ""}</p>
        ${acts.length ? `<div class="row wrap">${acts.join("")}</div>` : ""}
        ${!A.mobile() ? `<button class="link small mt" data-a="pat-open" data-id="${p.id}">${A.svg("folder")} Ouvrir le dossier du patient</button>` : ""}</div>
      <h4 class="sec-label">Historique</h4>
      <ol class="timeline">${b.history.slice().reverse().map((h) => `<li><span class="tl-dot"></span><div><p>${esc(h.text)}</p><small class="muted">${L.fmtDT(h.at)}</small></div></li>`).join("")}</ol>
      ${b.mode === "cabinet" && b.status === "Confirmé" && n < b.start ? A.sim("time-to", `Aller à ${L.fmtT(b.start)} le ${L.fmtD(b.start)} (début de séance)`, { t: b.start }) : ""}
      ${A.sim("rdv-409", "Tenter une transition interdite (HTTP 409)", { id: b.id })}${A.sim("rdv-403", "Tenter d'agir sur le RDV d'un confrère (HTTP 403)")}`;
  }
  A.act["rdv-close"] = (d) => { const r = L.transition(S(), A.acc(), S().bookings.find((x) => x.id === d.id), d.v, now()); if (!r.ok) return A.fail(r); A.toast(d.v === "Terminé" ? "Séance terminée." : "Patient marqué absent."); A.commit(); };
  A.act["rdv-cancel"] = (d) => motifSheet("Annuler le rendez-vous", "Le patient est prévenu et intégralement recrédité (remboursement ou quota restitué).", "rdv-cancel", d.id);
  A.forms["rdv-cancel"] = (d) => { const r = L.transition(S(), A.acc(), S().bookings.find((x) => x.id === d.id), "Annulé", now(), { motif: d.motif }); if (!r.ok) return A.fail(r); ui.modal = null; A.toast("Rendez-vous annulé : patient recrédité."); A.commit(); };
  A.act["rdv-report"] = (d) => {
    const a = A.acc(), b = S().bookings.find((x) => x.id === d.id);
    const free = S().slots.filter((s) => s.prId === a.prId && s.start > now() && s.start < now() + 21 * D && L.slotState(S(), s) === "libre" && (s.mode === "les-deux" || s.mode === b.mode)).sort((x, y) => x.start - y.start).slice(0, 18);
    motifSheet("Reporter le rendez-vous", "Choisissez un nouveau créneau libre. Le patient est prévenu.", "rdv-report", d.id,
      free.length ? `<div class="field"><span>Nouveau créneau</span><div class="slot-grid">${free.map((s, i) => `<label class="slot-pick"><input type="radio" name="slot" value="${s.id}" ${i === 0 ? "checked" : ""}><span>${L.fmtJour(s.start)}<strong>${L.fmtT(s.start)}</strong></span></label>`).join("")}</div></div>` : `<p class="notice warn">Aucun créneau libre dans les 3 semaines.</p>`);
  };
  A.forms["rdv-report"] = (d) => { const r = L.report(S(), A.acc(), S().bookings.find((x) => x.id === d.id), d.slot, d.motif, now()); if (!r.ok) return A.fail(r); ui.modal = null; A.toast("Rendez-vous reporté : patient prévenu."); A.commit(); };
  A.act["rdv-409"] = (d) => { const b = S().bookings.find((x) => x.id === d.id), to = b.status === "En attente" ? "Terminé" : "En attente"; A.fail(L.transition(S(), A.acc(), b, to, now())); };
  A.act["rdv-403"] = () => { const a = A.acc(), b = S().bookings.find((x) => x.prId !== a.prId); if (b) A.fail(L.transition(S(), a, b, "Annulé", now(), { motif: "test" })); };

  /* ============================== TÉLÉCONSULTATION (M4) ============================== */
  A.titles.visio = "Téléconsultation";
  const V = () => { if (!ui.visio || ui.visio.id !== ui.params.id) ui.visio = { id: ui.params.id, phase: "precheck", mic: true, cam: true, audioOnly: false, perm: "ok", chat: [], chatOpen: false, quality: "bonne", seen: 0 }; return ui.visio; };
  const vBtn = (k, on, ic, label, extra) => `<button type="button" class="vbtn ${on ? "" : "off"} ${extra || ""}" data-a="v-toggle" data-k="${k}" aria-pressed="${!on}" aria-label="${label}">${A.svg(ic)}</button>`;
  A.pages.visio = (a) => {
    const v = V(), b = S().bookings.find((x) => x.id === ui.params.id);
    if (b && b.status === "Terminé" && v.phase !== "fin") v.phase = "fin";
    const chk = L.joinCheck(S(), a, ui.params.id, now(), "pc");
    if (!chk.ok && v.phase !== "fin") return `${head("Salle indisponible")}<div class="empty-state">${A.svg(chk.code === 403 ? "lock" : "clock")}<strong>${esc(chk.err)}${chk.code === 403 ? " (HTTP 403)" : ""}</strong><button class="btn primary" data-a="go" data-r="rdv">Mes rendez-vous</button></div>`;
    const p = L.patient(S(), b.patientId), unread = v.chat.filter((m) => m.from === "pat").length - v.seen;
    if (v.phase === "precheck") return `<div class="pre-card web">
        <div class="preview ${v.cam && v.perm === "ok" ? "" : "off"}">${v.perm !== "ok" ? `${A.svg("x")}<small>Caméra non autorisée</small>` : v.cam ? `<span class="self-av">${esc(a.prenom[0])}</span><small>Aperçu (simulé)</small>` : `<small>Caméra coupée</small>`}
          <div class="pre-ctrl">${vBtn("mic", v.mic && v.perm === "ok", v.mic ? "mic" : "micoff", "Micro")}${vBtn("cam", v.cam && v.perm === "ok", v.cam ? "cam" : "camoff", "Caméra")}</div></div>
        <div class="pre-side"><div class="pre-who">${patAv(p, "lg")}<div><strong>${esc(L.patName(p))}</strong><small class="muted">${relDay(b.start)} · ${L.fmtT(b.start)} · ${esc(b.motif)}</small></div></div>
          <ul class="check-pills"><li class="${v.perm === "ok" ? "ok" : "ko"}">${v.perm === "ok" ? "✓" : "✕"} Caméra</li><li class="${v.perm === "ok" ? "ok" : "ko"}">${v.perm === "ok" ? "✓" : "✕"} Micro</li><li class="${S().online ? "ok" : "ko"}">${S().online ? "✓ Connexion" : "✕ Pas de connexion"}</li></ul>
          ${v.perm !== "ok" ? `<div class="banner warn"><span class="dot-ic orange">${A.svg("shield")}</span><div class="grow small"><strong>Autorisez caméra et micro</strong><br>Icône 🔒 de la barre d'adresse, puis « Réessayer ».</div></div><div class="row"><button class="btn soft grow" data-a="v-perm" data-v="ok">Réessayer</button><button class="btn ghost grow" data-a="v-audio-only">Audio seul</button></div>` : ""}
          <button class="btn primary block big" data-a="v-enter" ${!S().online ? "disabled" : ""}>${A.svg("video")} Entrer dans la salle</button>
          <details class="info"><summary>${A.svg("shield")} Séance chiffrée</summary><p class="small">Un jeton vidéo temporaire est demandé au serveur LAMIFI pour cette séance uniquement : aucune clé du service vidéo n'est présente dans votre navigateur.</p></details></div></div>
      ${A.sim("v-perm", "Autorisation caméra / micro refusée", { v: "refusee" })}`;
    if (v.phase === "reconnexion") return `<div class="visio full"><div class="v-overlay"><div class="spinner" aria-hidden="true"></div><p>Connexion perdue. Reconnexion à la même salle…</p><small>Le rendez-vous reste « En cours ».</small></div></div>`;
    if (v.phase === "fin") return `<div class="success-card"><div class="big-check" aria-hidden="true">${A.svg("check")}</div><h1>Consultation terminée</h1><p class="muted">Le rendez-vous est passé à « Terminé ». Elle figure dans l'historique du patient.</p>
      <button class="btn primary block" data-a="cr-new-from" data-id="${b.patientId}">${A.svg("pen")} Rédiger le compte rendu</button><button class="btn ghost block" data-a="go" data-r="accueil">Tableau de bord</button></div>`;
    const waiting = b.patientWaiting && b.status === "Confirmé";
    const el = b.status === "En cours" ? Math.max(0, now() - (b.history.find((h) => /démarrée/.test(h.text)) || { at: now() }).at) : 0;
    return `<div class="visio full pro">
      <div class="v-stage"><div class="v-remote ${v.audioOnly ? "audio" : ""}">${b.status === "En cours" ? `${patAv(p, "xl")}<span class="v-name">${esc(L.patName(p))}</span>${v.audioOnly ? '<span class="v-badge">Audio seul</span>' : ""}` : `<div class="v-wait-in">${waiting ? `${patAv(p, "xl")}<strong>${esc(L.patName(p))} est en salle d'attente</strong><button class="btn primary" data-a="v-admit">${A.svg("check")} Admettre le patient</button>` : `<div class="spinner slow" aria-hidden="true"></div><strong>En attente du patient…</strong><small>Il entrera en salle d'attente ; vous l'admettrez.</small>`}</div>`}</div>
        <div class="v-self ${v.cam && !v.audioOnly ? "" : "off"}">${v.cam && !v.audioOnly ? esc(a.prenom[0]) : A.svg("camoff")}</div>
        <div class="v-top"><span class="v-pill ${v.quality === "bonne" ? "" : "warn"}">● ${v.quality === "bonne" ? "Bonne connexion" : "Connexion faible"}</span>${b.status === "En cours" ? `<span class="v-pill">${Math.floor(el / 60000)} min</span>` : ""}</div>
        <div class="v-controls">${vBtn("mic", v.mic, v.mic ? "mic" : "micoff", "Micro")}${vBtn("cam", v.cam && !v.audioOnly, v.cam ? "cam" : "camoff", "Caméra", v.audioOnly ? "dis" : "")}
          <button type="button" class="vbtn ${v.audioOnly ? "on" : ""}" data-a="v-toggle" data-k="audioOnly" aria-pressed="${v.audioOnly}" aria-label="Audio seul">${A.svg("phone")}</button>
          <button type="button" class="vbtn ${v.chatOpen ? "on" : ""}" data-a="v-chat-open" aria-label="Messages">${A.svg("chat")}${unread > 0 ? `<span class="badge-n">${unread}</span>` : ""}</button>
          <button type="button" class="vbtn hang" data-a="v-leave" aria-label="Quitter la salle">${A.svg("hangup")}</button></div>
        ${v.chatOpen ? chatSheet(v) : ""}</div>
      <div class="v-foot"><button class="link small" data-a="pat-open" data-id="${p.id}">${A.svg("folder")} Dossier du patient</button>${b.status === "En cours" ? `<button class="btn danger" data-a="v-end">Terminer la consultation</button>` : ""}</div></div>
      ${!b.patientWaiting && b.status === "Confirmé" ? A.sim("v-pat-arrive", "Le patient entre en salle d'attente") : ""}${A.sim("v-pat-msg", "Le patient envoie un message")}${A.sim("v-lowband", "Débit faible (bascule en audio seul)")}${A.sim("v-drop", "Coupure réseau passagère")}`;
  };
  const chatSheet = (v) => `<div class="v-sheet" role="dialog" aria-label="Messages"><div class="sheet-head"><strong>Messages</strong><button type="button" class="icon-btn sm" data-a="v-chat-open" aria-label="Fermer">${A.svg("x")}</button></div>
    <div class="chat-list">${v.chat.length ? v.chat.map((m) => `<div class="msg ${m.from === "me" ? "me" : ""}"><span>${esc(m.text)}</span><small>${L.fmtT(m.at)}</small></div>`).join("") : '<p class="muted small">Messages texte, non conservés après la séance.</p>'}</div>
    <form data-f="v-chat" class="composer"><label class="sr-only" for="vchat">Message</label><input id="vchat" name="text" class="grow" maxlength="300" placeholder="Écrire un message…" autocomplete="off"><button class="icon-btn send" aria-label="Envoyer">${A.svg("chevron")}</button></form></div>`;
  A.act["v-toggle"] = (d) => { const v = V(); v[d.k] = !v[d.k]; A.render(); };
  A.act["v-perm"] = (d) => { V().perm = d.v; A.render(); };
  A.act["v-audio-only"] = () => { const v = V(); v.audioOnly = true; v.cam = false; v.perm = "ok"; A.render(); };
  A.act["v-enter"] = () => { const v = V(), b = S().bookings.find((x) => x.id === v.id); v.token = L.videoToken(b, now()); v.phase = "salle"; A.render();
    // Simulation : le patient arrive seul en salle d'attente après quelques secondes.
    setTimeout(() => { if (ui.visio === v && v.phase === "salle" && b.status === "Confirmé" && !b.patientWaiting) A.act["v-pat-arrive"](); }, 5000); };
  A.act["v-pat-arrive"] = () => { const b = S().bookings.find((x) => x.id === V().id); b.patientWaiting = true; A.toast("Le patient est en salle d'attente.", "info"); A.commit(); };
  A.act["v-admit"] = () => { const v = V(), b = S().bookings.find((x) => x.id === v.id), r = L.transition(S(), A.acc(), b, "En cours", now()); if (!r.ok) return A.fail(r); b.patientWaiting = false; v.chat.push({ from: "pat", text: "Bonjour Docteur, je vous entends bien.", at: now() }); A.commit(); };
  A.act["v-chat-open"] = () => { const v = V(); v.chatOpen = !v.chatOpen; v.seen = v.chat.filter((m) => m.from === "pat").length; A.render(); };
  A.act["v-pat-msg"] = () => { const v = V(); v.chat.push({ from: "pat", text: "Je vais chercher mes notes, une seconde.", at: now() }); A.render(); };
  A.forms["v-chat"] = (d) => { if (!(d.text || "").trim()) return; V().chat.push({ from: "me", text: d.text.trim(), at: now() }); A.render(); const i = document.getElementById("vchat"); if (i) i.focus(); };
  A.act["v-lowband"] = () => { const v = V(); v.quality = "faible"; v.audioOnly = true; A.toast("Connexion faible : passage en audio seul.", "warn"); A.render(); };
  A.act["v-drop"] = () => { const v = V(); v.phase = "reconnexion"; A.render(); setTimeout(() => { if (ui.visio === v && v.phase === "reconnexion") { v.phase = "salle"; v.quality = "bonne"; A.toast("Reconnecté à la même salle : le rendez-vous est toujours en cours."); A.render(); } }, 2500); };
  A.act["v-leave"] = () => A.modal(() => `<h2>Quitter la salle ?</h2><p>La séance n'est pas clôturée : vous pourrez revenir. Seul « Terminer la consultation » passe le rendez-vous à « Terminé ».</p><div class="modal-actions"><button class="btn ghost" data-a="close">Rester</button><button class="btn primary" data-a="v-leave-ok">Quitter</button></div>`);
  A.act["v-leave-ok"] = () => { V().phase = "precheck"; A.go("rdv", { id: V().id }); };
  A.act["v-end"] = () => A.modal(() => `<h2>Terminer la consultation ?</h2><p>Le rendez-vous passera à « Terminé » et la salle sera fermée pour le patient.</p><div class="modal-actions"><button class="btn ghost" data-a="close">Annuler</button><button class="btn danger" data-a="v-end-ok">Terminer</button></div>`);
  A.act["v-end-ok"] = () => { const v = V(), r = L.transition(S(), A.acc(), S().bookings.find((x) => x.id === v.id), "Terminé", now()); if (!r.ok) return A.fail(r); v.phase = "fin"; ui.modal = null; A.commit(); };
})(window.LAMIFI, window.APP);
