/*
 * LAMIFI V2 — Espace praticien (maquette) : écrans 2/2.
 * Mes patients et dossiers (consentement, journal), comptes rendus, documents, ordonnances (DocuSign simulé),
 * avis, support, notifications, compte (profil public, honoraires, pièces, sécurité, confidentialité), inscription.
 */
(function (L, A) {
  "use strict";
  const C = L.CONFIG, { MIN, D } = L, ui = A.ui, esc = A.esc;
  const S = () => A.S, now = () => A.S.now;
  const head = A.head, tabs = A.tabs, relDay = A.relDay, patAv = A.patAv;

  /* ============================== MES PATIENTS (M5) ============================== */
  A.titles.patients = "Mes patients";
  ui.patQ = ui.patQ || "";
  A.pages.patients = (a) => {
    const q = ui.patQ.toLowerCase().trim(), n = now();
    const list = L.mesPatients(S(), a.prId).filter((p) => !q || (p.prenom + " " + p.nom + " " + p.pseudo).toLowerCase().includes(q))
      .map((p) => { const bs = L.myBookings(S(), a.prId).filter((b) => b.patientId === p.id); return { p, last: bs.filter((b) => b.status === "Terminé").pop(), next: bs.find((b) => L.isActive(b.status) && b.start > n) }; });
    return `${head("Mes patients", "Patients que vous suivez réellement. Chaque ouverture de dossier est visible par le patient.")}
      <div class="searchbar"><span>${A.svg("search")}</span><label class="sr-only" for="pat-q">Rechercher un patient</label><input id="pat-q" placeholder="Nom ou pseudonyme…" value="${esc(ui.patQ)}" data-c="pat-q" autocomplete="off"></div>
      ${list.length ? `<div class="list-card">${list.map(({ p, last, next }) => `<a href="#" class="li-row" data-a="pat-open" data-id="${p.id}">${patAv(p)}<span class="grow"><strong>${esc(L.patName(p))}</strong><small class="muted">${L.age(p.naissance, n)} ans · ${esc(p.pseudo)}${p.salarie ? " · salarié(e)" : ""}</small><small class="muted">${next ? `Prochain RDV ${relDay(next.start)} ${L.fmtT(next.start)}` : last ? `Dernière séance ${L.fmtD(last.start)}` : "—"}</small></span>${L.consentActif(p, a.prId) ? A.chip("green", "Accès autorisé") : A.chip("grey", "Sans consentement")}<span class="chev">${A.svg("chevron")}</span></a>`).join("")}</div>`
        : `<div class="empty-state">${A.svg("users")}<strong>${q ? "Aucun patient pour cette recherche" : "Aucun patient suivi"}</strong></div>`}
      ${A.sim("pat-open", "Tenter d'ouvrir un dossier sans RDV actif (Paul Ehui chez Dr Yao)", { id: "pat-paul" })}`;
  };
  A.change["pat-q"] = (el) => { ui.patQ = el.value; A.render(); };
  // Ouverture contrôlée et journalisée : on ne navigue vers le dossier qu'après autorisation.
  A.act["pat-open"] = (d) => { const r = L.openDossier(S(), A.acc(), d.id, now()); A.save(); if (!r.ok) { A.fail(r); return A.render(); } A.go("patient", { id: d.id, back: ui.route === "patient" ? "patients" : ui.route }); };

  A.titles.patient = "Dossier patient";
  A.pages.patient = (a) => {
    const p = L.patient(S(), ui.params.id);
    if (!p) return `<div class="empty-state">${A.svg("users")}<strong>Choisissez un patient</strong><button class="btn soft" data-a="go" data-r="patients">Mes patients</button></div>`;
    if (!L.consentActif(p, a.prId)) return `<div class="empty-state">${A.svg("lock")}<strong>Accès refusé (HTTP 403)</strong><small class="muted">Le patient n'a pas donné (ou a retiré) son consentement.</small></div>`;
    if (!L.suivi(S(), a.prId, p.id)) return `<div class="empty-state">${A.svg("lock")}<strong>Accès refusé (HTTP 403)</strong><small class="muted">Aucun rendez-vous validé avec ce patient.</small></div>`;
    if (!ui.params.back) ui.params.back = "patients";
    const tab = ui.params.tab || "clinique", c = p.clinique, imc = L.imc(c), n = now(), presc = L.canPrescribe(a);
    const crs = p.dossier.crs, docs = p.dossier.docs, ordos = p.dossier.ordos;
    const T = [["clinique", "Clinique"], ["cr", `Comptes rendus (${crs.length})`], ["docs", `Documents (${docs.length})`]].concat(presc ? [["ordos", `Ordonnances (${ordos.length})`]] : []);
    let body = "";
    if (tab === "clinique") {
      const hist = L.myBookings(S(), a.prId).filter((b) => b.patientId === p.id).reverse();
      body = `<div class="clin-facts">${[["IMC", imc ? imc.toFixed(1) : "—"], ["Allergies", c.allergies], ["Antécédents", c.antecedents], ["Traitements", c.traitements]].map(([l, v]) => `<div><small class="muted">${l}</small><strong>${esc(String(v))}</strong></div>`).join("")}</div>
        <h4 class="sec-label">Historique avec vous</h4><div class="list-card">${hist.map((b) => A.rdvRow(b, { date: 1 })).join("")}</div>`;
    }
    if (tab === "cr") body = `<div class="row between"><span class="small muted">Vous ne modifiez que vos propres comptes rendus ; aucune suppression.</span><button class="btn primary" data-a="go" data-r="cr" data-patient="${p.id}" data-back="patient">${A.svg("pen")} Nouveau compte rendu</button></div>
      ${crs.length ? crs.map((cr) => crCard(a, p, cr)).join("") : `<div class="empty-state">${A.svg("clipboard")}<strong>Aucun compte rendu</strong></div>`}`;
    if (tab === "docs") body = `<div class="row between"><span class="small muted">PDF ou image, ${C.pieces.docMo} Mo max, analysés par antivirus.</span><button class="btn primary" data-a="doc-new" data-id="${p.id}">${A.svg("upload")} Joindre un document</button></div>
      ${docs.length ? `<div class="list-card">${docs.map((x) => `<div class="li-row"><span class="dot-ic blue">${A.svg("folder")}</span><span class="grow"><strong>${esc(x.titre)}</strong><small class="muted">${esc(x.auteur)} · ${L.fmtD(x.at)}</small></span></div>`).join("")}</div>` : `<div class="empty-state">${A.svg("folder")}<strong>Aucun document</strong></div>`}`;
    if (tab === "ordos" && presc) body = `<div class="row between"><span class="small muted">Signature électronique DocuSign (simulée), puis mise à disposition du patient.</span><button class="btn primary" data-a="ordo-new" data-id="${p.id}">${A.svg("pill")} Nouvelle ordonnance</button></div>
      ${ordos.length ? ordos.map((o) => `<div class="card ordo"><div class="between"><strong>Ordonnance du ${L.fmtD(o.at)}</strong>${A.chip(o.statut === "Signée et transmise" ? "green" : "orange", o.statut)}</div><ul>${o.lignes.map((l) => `<li>${esc(l)}</li>`).join("")}</ul><small class="muted">${esc(o.auteur)} · enveloppe ${esc(o.enveloppe)}${o.signedAt ? ` · signée le ${L.fmtDT(o.signedAt)}` : ""}</small>${o.statut !== "Signée et transmise" && o.auteurId === a.prId ? `<div class="mt"><button class="btn primary small" data-a="ordo-sign" data-p="${p.id}" data-id="${o.id}">Signer avec DocuSign</button></div>` : ""}</div>`).join("") : `<div class="empty-state">${A.svg("pill")}<strong>Aucune ordonnance</strong></div>`}`;
    return `<div class="rdv-head"><div class="row">${patAv(p, "xl")}<div class="grow"><h1>${esc(L.patName(p))}</h1><p class="muted">${L.age(p.naissance, n)} ans · ${esc(p.sexe)} · ${esc(p.pseudo)}${p.salarie ? ` · salarié(e)` : ""}</p></div>${A.chip("green", "Consentement actif")}</div>
      <p class="secure-line">${A.svg("shield")} Ouverture inscrite au journal visible par le patient · dossier chiffré${presc ? "" : " · ordonnances réservées aux médecins"}</p></div>
      ${tabs("patient", tab, T, `data-id="${p.id}" data-back="${esc(ui.params.back)}"`)}${body}
      ${A.sim("consent-off", "Le patient retire son consentement", { id: p.id })}`;
  };
  const crCard = (a, p, cr) => { const d = cr.data, mine = cr.auteurId === a.prId; return `<details class="cr-card"><summary><span class="dot-ic ${mine ? "violet" : "blue"}">${A.svg("clipboard")}</span><span class="grow"><strong>${esc(d.motif)}</strong><small class="muted">${esc(cr.auteur)} · ${L.fmtD(cr.at)}${cr.updatedAt ? ` · modifié le ${L.fmtD(cr.updatedAt)}` : ""}</small></span>${d.visible ? A.chip("green", "Visible patient") : A.chip("grey", "Non visible")}<span class="chev">${A.svg("chevron")}</span></summary>
    <dl class="cr-dl"><dt>Symptômes</dt><dd>${esc(d.symptomes)}</dd>${d.diagnostic ? `<dt>Diagnostic</dt><dd>${esc(d.diagnostic)}</dd>` : ""}<dt>Plan de traitement</dt><dd>${esc(d.plan)}</dd>${d.ta || d.fc || d.poids ? `<dt>Signes vitaux</dt><dd>${[d.ta ? "TA " + esc(d.ta) : "", d.fc ? "FC " + d.fc + " bpm" : "", d.poids ? d.poids + " kg" : ""].filter(Boolean).join(" · ")}</dd>` : ""}</dl>
    <div class="row">${mine ? `<button class="btn small soft" data-a="go" data-r="cr" data-patient="${p.id}" data-cr="${cr.id}" data-back="patient">${A.svg("pen")} Modifier</button>` : `<span class="small muted">${A.svg("lock")} Rédigé par un confrère : lecture seule</span>`}<button class="btn small ghost" data-a="cr-pdf" data-p="${p.id}" data-id="${cr.id}">Exporter en PDF</button>${cr.versions.length ? `<small class="muted">${cr.versions.length} version(s) précédente(s) conservée(s)</small>` : ""}</div></details>`; };
  A.act["consent-off"] = (d) => { const p = L.patient(S(), d.id); p.consents[A.acc().prId] = { on: false, at: now() }; A.toast("Consentement retiré par le patient : accès coupé immédiatement.", "warn"); A.commit(); };
  A.act["cr-pdf"] = (d) => { const p = L.patient(S(), d.p), cr = p.dossier.crs.find((x) => x.id === d.id), x = cr.data; A.printHtml(`<div class="receipt"><div class="brand"><img src="logo-yodan.png?v=1" alt="YODAN" style="height:40px"><span><strong>LAMIFI</strong><small>Compte rendu (fictif)</small></span></div><hr><p><strong>Patient :</strong> ${esc(L.patName(p))} (${esc(p.pseudo)})<br><strong>Praticien :</strong> ${esc(cr.auteur)} — ${esc(cr.role)}<br><strong>Date :</strong> ${L.fmtDT(cr.at)}</p><h3>${esc(x.motif)}</h3><p><strong>Symptômes :</strong> ${esc(x.symptomes)}</p>${x.diagnostic ? `<p><strong>Diagnostic :</strong> ${esc(x.diagnostic)}</p>` : ""}<p><strong>Plan :</strong> ${esc(x.plan)}</p><p class="small">Document fictif généré par la maquette.</p></div>`); };
  A.act["cr-new-from"] = (d) => { const r = L.openDossier(S(), A.acc(), d.id, now()); A.save(); if (!r.ok) return A.fail(r); A.go("cr", { patient: d.id, back: "accueil" }); };

  /* ---------- Éditeur de compte rendu ---------- */
  A.titles.cr = "Compte rendu";
  A.pages.cr = (a) => {
    const p = L.patient(S(), ui.params.patient), cr = ui.params.cr && p && p.dossier.crs.find((x) => x.id === ui.params.cr);
    if (!p || !L.consentActif(p, a.prId)) return `<div class="empty-state">${A.svg("lock")}<strong>Accès refusé (HTTP 403)</strong></div>`;
    if (cr && cr.auteurId !== a.prId) return `<div class="empty-state">${A.svg("lock")}<strong>Vous ne pouvez modifier que vos propres comptes rendus (HTTP 403)</strong></div>`;
    if (ui.params.back === "patient") ui.params.back = "patient";
    const d = ui.crDraft && ui.crDraft.key === (ui.params.cr || "new") + p.id ? ui.crDraft : (ui.crDraft = Object.assign({ key: (ui.params.cr || "new") + p.id, visible: cr ? (cr.data.visible ? "1" : "0") : "" }, cr ? cr.data : {}, cr ? { visible: cr.data.visible ? "1" : "0" } : {}));
    const e = ui.crErr || {}, f = (k, label, ta, ph) => `<label class="field"><span>${label}</span>${ta ? `<textarea name="${k}" rows="3" data-c="cr-f" placeholder="${ph || ""}">${esc(d[k] || "")}</textarea>` : `<input name="${k}" value="${esc(d[k] == null ? "" : d[k])}" data-c="cr-f" placeholder="${ph || ""}">`}${A.fieldErr(e, k)}</label>`;
    return `${head(cr ? "Modifier le compte rendu" : "Nouveau compte rendu", `${esc(L.patName(p))} · ${esc(p.pseudo)}`)}
      <form data-f="cr" class="card stack cr-form">
        ${f("motif", "Motif de consultation *")}${f("symptomes", "Symptômes *", true)}${f("diagnostic", "Diagnostic (facultatif)", false, "Ex. code CIM-10 et libellé")}${f("plan", "Plan de traitement *", true)}
        <fieldset class="field"><legend>Signes vitaux (facultatif)</legend><div class="grid3">${f("ta", "Tension (mmHg)", false, "120/80")}${f("fc", "Fréquence cardiaque (bpm)")}${f("poids", "Poids (kg)")}</div></fieldset>
        <fieldset class="field vis-choice ${e.visible ? "has-err" : ""}"><legend>Visible par le patient ? *</legend>
          <div class="seg-toggle"><label class="seg-opt"><input type="radio" name="visible" value="1" data-c="cr-vis" ${d.visible === "1" ? "checked" : ""}><span>Oui, le patient peut le lire</span></label><label class="seg-opt"><input type="radio" name="visible" value="0" data-c="cr-vis" ${d.visible === "0" ? "checked" : ""}><span>Non, usage professionnel</span></label></div>
          ${A.fieldErr(e, "visible")}<small class="hint">Choix explicite, enregistré tel quel. Modifiable ensuite.</small></fieldset>
        <div class="row"><button type="button" class="btn ghost" data-a="go" data-r="patient" data-id="${p.id}" data-tab="cr">Annuler</button><button class="btn primary grow">Enregistrer</button></div></form>`;
  };
  A.change["cr-f"] = (el) => { ui.crDraft[el.name] = el.value; };
  A.change["cr-vis"] = (el) => { ui.crDraft.visible = el.value; A.render(); };
  A.forms.cr = (d) => {
    const errs = L.checkCr(d);
    if (d.visible !== "1" && d.visible !== "0") errs.visible = "Indiquez si le patient peut lire ce compte rendu.";
    if (Object.keys(errs).length) { ui.crErr = errs; return A.render(); }
    const pid = ui.params.patient, r = L.saveCr(S(), A.acc(), pid, Object.assign({}, d, { visible: d.visible === "1" }), ui.params.cr, now());
    if (!r.ok) { if (r.errors) { ui.crErr = r.errors; return A.render(); } return A.fail(r); }
    ui.crErr = null; ui.crDraft = null; A.toast(r.cr.data.visible ? "Compte rendu enregistré et visible par le patient." : "Compte rendu enregistré (non visible par le patient).");
    A.save(); A.go("patient", { id: pid, tab: "cr", back: "patients" });
  };

  /* ---------- Documents (antivirus) ---------- */
  A.act["doc-new"] = (d) => { ui.docUp = { pid: d.id }; A.modal(docSheet, { cls: "sheet" }); };
  const docSheet = () => { const u = ui.docUp; return `<div class="sheet-head"><h2>Joindre un document</h2><button type="button" class="icon-btn" data-a="close" aria-label="Fermer">${A.svg("x")}</button></div>
    <label class="drop"><input type="file" accept=".pdf,.png,.jpg,.jpeg" data-c="doc-file" data-live="change" hidden>${A.svg("upload")}<strong>Choisir un fichier</strong><small>PDF, PNG ou JPG · ${C.pieces.docMo} Mo maximum</small></label>
    ${u.name ? `<p class="small ${u.status === "ko" || u.err ? "err" : ""}">${u.err ? "✕ " + esc(u.err) : u.status === "scan" ? "⏳ Analyse antivirus de " + esc(u.name) + "…" : u.status === "ko" ? "✕ Menace détectée : fichier refusé, non enregistré." : "✓ " + esc(u.name) + " — aucun virus"}</p>` : ""}
    <button class="btn primary block" data-a="doc-save" ${u.status === "ok" ? "" : "disabled"}>Ajouter au dossier</button>
    ${A.sim("doc-sim", "Fichier de 25 Mo (trop lourd)", { k: "lourd" })}${A.sim("doc-sim", "Fichier infecté", { k: "virus" })}${A.sim("doc-sim", "Fichier .exe", { k: "exe" })}`; };
  const docPick = (name, sizeMo, virus) => {
    const u = ui.docUp; Object.assign(u, { name, sizeMo, status: null, err: null });
    const c = L.checkPiece(name, sizeMo, "doc"); if (!c.ok) { u.err = c.err; return A.render(); }
    u.status = "scan"; A.render();
    setTimeout(() => { if (ui.docUp === u) { u.status = virus ? "ko" : "ok"; A.render(); } }, 1200);
  };
  A.change["doc-file"] = (el) => { const f = el.files && el.files[0]; if (f) docPick(f.name, Math.max(0.01, f.size / 1048576)); };
  A.act["doc-sim"] = (d) => docPick(d.k === "lourd" ? "Bilan_sanguin.pdf" : d.k === "exe" ? "outil.exe" : "Scan_ordonnance.pdf", d.k === "lourd" ? 25 : 1.1, d.k === "virus");
  A.act["doc-save"] = () => { const u = ui.docUp, r = L.addDoc(S(), A.acc(), u.pid, u.name, u.sizeMo, u.status, now()); if (!r.ok) return A.fail(r); ui.modal = null; A.toast("Document ajouté au dossier."); A.commit(); };

  /* ---------- Ordonnances (DocuSign simulé) ---------- */
  A.act["ordo-new"] = (d) => A.modal(() => `<div class="sheet-head"><h2>Nouvelle ordonnance</h2><button type="button" class="icon-btn" data-a="close" aria-label="Fermer">${A.svg("x")}</button></div>
    <form data-f="ordo" class="stack"><input type="hidden" name="pid" value="${d.id}"><label class="field"><span>Prescription (une ligne par médicament)</span><textarea name="lignes" rows="4" required placeholder="Médicament — posologie — durée"></textarea></label>
    <p class="small muted">${A.svg("shield")} Après validation, vous signez électroniquement via DocuSign (simulé). L'ordonnance signée est mise à disposition du patient.</p><button class="btn primary block">Préparer et signer</button></form>`, { cls: "sheet" });
  A.forms.ordo = (d) => { const r = L.createOrdo(S(), A.acc(), d.pid, (d.lignes || "").split("\n"), now()); if (!r.ok) return A.fail(r); A.save(); A.act["ordo-sign"]({ p: d.pid, id: r.ordo.id }); };
  A.act["ordo-sign"] = (d) => A.modal(() => `<div class="docusign"><div class="ds-bar"><strong>DocuSign</strong><small>Simulation · aucune donnée envoyée</small></div>
    <p>Vous êtes invité(e) à signer : <strong>Ordonnance — ${esc(L.patient(S(), d.p).pseudo)}</strong></p><div class="ds-sign">${esc(L.prName(A.acc()))}</div>
    <div class="modal-actions"><button class="btn ghost" data-a="close">Plus tard</button><button class="btn primary" data-a="ordo-signed" data-p="${d.p}" data-id="${d.id}">Signer</button></div></div>`, { sticky: true });
  A.act["ordo-signed"] = (d) => { const r = L.signOrdo(S(), A.acc(), d.p, d.id, now()); if (!r.ok) return A.fail(r); ui.modal = null; A.toast("Ordonnance signée et mise à disposition du patient."); A.save(); A.go("patient", { id: d.p, tab: "ordos", back: "patients" }); };

  /* ============================== AVIS (M6) ============================== */
  A.titles.avis = "Mes avis";
  const stars = (n) => `<span class="stars" aria-label="${n} sur 5">${[1, 2, 3, 4, 5].map((i) => `<span class="${i <= Math.round(n) ? "on" : ""}">★</span>`).join("")}</span>`;
  A.pages.avis = (a) => {
    const l = L.avisPublies(S(), a.prId), st = L.avisStats(S(), a.prId), att = S().avis.filter((x) => x.prId === a.prId && x.statut === "En modération").length;
    return `${head("Mes avis", "Modérés par YODAN avant publication : vous les recevez, vous ne les modérez pas.")}
      <div class="rating-card"><div class="rating-big"><strong>${st.moyenne == null ? "—" : st.moyenne}</strong>${stars(st.moyenne || 0)}<small>${st.n} avis publiés</small></div>
        <div class="rating-bars">${[5, 4, 3, 2, 1].map((k) => { const c = l.filter((x) => x.note === k).length; return `<div class="rb"><span>${k}★</span><span class="gauge"><span class="blue" style="width:${st.n ? (c / st.n) * 100 : 0}%"></span></span><small>${c}</small></div>`; }).join("")}</div></div>
      ${att ? `<p class="count-line">${A.svg("clock")} ${att} avis en cours de modération (non compté).</p>` : ""}
      ${l.length ? `<div class="list-card">${l.map((x) => `<div class="li-row review-row"><span class="grow"><span class="between">${stars(x.note)}<small class="muted">${L.fmtD(x.at)}</small></span><p>${esc(x.texte)}</p><small class="muted">${x.anonyme ? "Anonyme" : esc(x.auteur)}</small></span></div>`).join("")}</div>` : `<div class="empty-state">${A.svg("star")}<strong>Pas encore d'avis</strong></div>`}
      ${att ? A.sim("sim-avis", "Back-office : approuver l'avis en attente") : ""}`;
  };

  /* ============================== SUPPORT (M7) ============================== */
  A.titles.support = "Support";
  const TK_COL = (s) => (s === "Fermé" ? "grey" : s === "Répondu" ? "green" : "blue");
  ui.tkDraft = ui.tkDraft || { cat: "", text: "", reply: {} };
  A.pages.support = (a) => {
    const t = ui.params.ticket && a.tickets.find((x) => x.id === ui.params.ticket);
    if (t) {
      if (!ui.params.back) ui.params.back = "support";
      return `<div class="tk-head"><span class="dot-ic teal">${A.svg("help")}</span><div class="grow"><strong>${esc(t.cat)}</strong><small class="muted">Ticket ${esc(t.num)} · ${L.fmtD(t.createdAt)}</small></div>${A.chip(TK_COL(t.status), t.status)}</div>
        <div class="thread-bubbles">${t.msgs.map((m) => m.system ? `<div class="bub-sys">${esc(m.text)} · ${L.fmtT(m.at)}</div>` : `<div class="bub ${m.from === "praticien" ? "me" : "them"}">${m.from === "praticien" ? "" : `<small class="bub-from">Support LAMIFI</small>`}<p>${esc(m.text)}</p>${m.pj ? `<span class="bub-pj">${A.svg("folder")} ${esc(m.pj)} · analysé ✓</span>` : ""}<small class="bub-t">${L.fmtD(m.at)} · ${L.fmtT(m.at)}</small></div>`).join("")}</div>
        ${t.status === "Fermé" ? `<div class="closed-bar"><span class="muted small">Ticket fermé : réponse impossible</span><button class="btn small ghost" data-a="tk-reopen" data-id="${t.id}">Rouvrir</button><button class="btn small primary" data-a="tk-new">Nouveau</button></div>`
          : `<form data-f="tk-reply" class="composer"><input type="hidden" name="id" value="${t.id}"><label class="sr-only" for="tk-reply-text">Votre réponse</label><textarea id="tk-reply-text" name="text" rows="1" required placeholder="Écrire un message…" data-c="tk-draft" data-k="reply">${esc(ui.tkDraft.reply[t.id] || "")}</textarea><button class="icon-btn send" aria-label="Envoyer">${A.svg("chevron")}</button></form>`}
        ${t.status !== "Fermé" ? A.sim("tk-agent", "Le support répond", { id: t.id }) + A.sim("tk-close", "Le support clôture le ticket", { id: t.id }) : ""}`;
    }
    return `${head("Support", "", `<button class="btn primary small" data-a="tk-new">${A.svg("plus")} Nouveau</button>`)}
      <p class="count-line">Réponse sous 24 h ouvrées. Inutile d'indiquer des informations sur vos patients.</p>
      ${a.tickets.length ? `<div class="list-card">${a.tickets.map((x) => { const last = x.msgs[x.msgs.length - 1]; return `<a href="#" class="li-row" data-a="go" data-r="support" data-ticket="${x.id}"><span class="dot-ic teal">${A.svg("help")}</span><span class="grow"><span class="between"><strong>${esc(x.cat)}</strong><small class="muted">${relDay(last.at)}</small></span><small class="muted clamp1">${last.from === "praticien" ? "Vous : " : ""}${esc(last.text)}</small></span>${A.chip(TK_COL(x.status), x.status)}</a>`; }).join("")}</div>` : `<div class="empty-state">${A.svg("help")}<strong>Aucune demande</strong></div>`}`;
  };
  A.act["tk-new"] = (d) => { if (d && d.cat) ui.tkDraft.cat = d.cat; ui.pj = null; A.modal(() => { const dr = ui.tkDraft; return `<div class="sheet-head"><h2>Nouvelle demande</h2><button type="button" class="icon-btn" data-a="close" aria-label="Fermer">${A.svg("x")}</button></div>
    <form data-f="tk-new" class="stack"><div class="sheet-group"><span class="small muted">Sujet</span><div class="chips-wrap">${L.TICKET_CATS.map((c) => `<button type="button" class="fchip ${dr.cat === c ? "on" : ""}" data-a="tk-cat" data-v="${esc(c)}">${esc(c)}</button>`).join("")}</div></div>
      <label class="field"><span>Message</span><textarea name="text" rows="4" required data-c="tk-draft" data-k="text" placeholder="Décrivez votre demande, sans données de patients.">${esc(dr.text)}</textarea></label>
      <div class="field"><label class="btn ghost small attach-btn">${A.svg("plus")} Joindre un fichier<input type="file" data-c="tk-pj" data-live="change" accept=".pdf,.png,.jpg,.jpeg" hidden></label>${ui.pj ? `<small class="${ui.pj.status === "ko" ? "err" : "hint"}">${ui.pj.status === "scan" ? "⏳ Analyse antivirus…" : ui.pj.status === "ko" ? "✕ Menace détectée : non enregistré." : "✓ " + esc(ui.pj.name) + " — aucun virus"}</small>` : '<small class="hint">Analysé par un antivirus avant enregistrement.</small>'}</div>
      <button class="btn primary block" ${!dr.cat || (ui.pj && ui.pj.status === "scan") ? "disabled" : ""}>Envoyer</button></form>${A.sim("tk-virus", "Joindre un fichier infecté")}`; }, { cls: "sheet" }); };
  A.act["tk-cat"] = (d) => { ui.tkDraft.cat = d.v; A.render(); };
  A.change["tk-draft"] = (el) => { if (el.dataset.k === "reply") ui.tkDraft.reply[el.form.id.value] = el.value; else ui.tkDraft.text = el.value; };
  A.change["tk-pj"] = (el) => { const f = el.files && el.files[0]; if (!f) return; ui.pj = { name: f.name, status: "scan" }; A.render(); setTimeout(() => { if (ui.pj && ui.pj.status === "scan") { ui.pj.status = "ok"; A.render(); } }, 1200); };
  A.act["tk-virus"] = () => { ui.pj = { name: "facture.pdf.exe", status: "scan" }; A.render(); setTimeout(() => { ui.pj.status = "ko"; A.render(); }, 1200); };
  A.forms["tk-new"] = (d) => { const pj = ui.pj && ui.pj.status === "ok" ? ui.pj.name : null; const r = L.createTicket(S(), A.acc(), ui.tkDraft.cat, d.text, pj, now()); if (!r.ok) return A.fail(r); ui.pj = null; ui.tkDraft.cat = ""; ui.tkDraft.text = ""; ui.modal = null; A.toast(`Demande ${r.ticket.num} envoyée.`); A.save(); A.go("support", { ticket: r.ticket.id, back: "support" }); };
  A.forms["tk-reply"] = (d) => { const a = A.acc(), t = a.tickets.find((x) => x.id === d.id), r = L.replyTicket(a, t, d.text, null, now()); if (!r.ok) return A.fail(r); delete ui.tkDraft.reply[d.id]; A.commit(); };
  A.act["tk-agent"] = (d) => { const a = A.acc(); L.agentReply(S(), a, a.tickets.find((x) => x.id === d.id), now()); A.commit(); };
  A.act["tk-close"] = (d) => { const a = A.acc(); L.closeTicket(S(), a, a.tickets.find((x) => x.id === d.id), now()); A.commit(); };
  A.act["tk-reopen"] = (d) => { L.reopenTicket(A.acc().tickets.find((x) => x.id === d.id), now()); A.commit(); };

  /* ============================== NOTIFICATIONS (M8) ============================== */
  A.titles.notifications = "Notifications";
  const NIC = { demandes: ["inbox", "orange"], rappels: ["clock", "blue"], avis: ["star", "violet"], compte: ["shield", "teal"], support: ["help", "teal"] };
  A.pages.notifications = (a) => {
    const p = a.prefs;
    if (ui.params.tab === "prefs") {
      if (!ui.params.back) ui.params.back = "notifications";
      const sw = (name, on, ic, col, title, sub, dis) => `<label class="li-row switch"><span class="dot-ic ${col}">${A.svg(ic)}</span><span class="grow"><strong>${title}</strong>${sub ? `<small class="muted">${sub}</small>` : ""}</span><input type="checkbox" ${name ? `name="${name}"` : ""} ${on ? "checked" : ""} ${dis ? "disabled" : ""}></label>`;
      const hs = (n, v) => `<select name="${n}">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${v === h ? "selected" : ""}>${String(h).padStart(2, "0")}:00</option>`).join("")}</select>`;
      return `${head("Préférences de notification")}<form data-f="prefs" class="stack prefs-form">
        <div><h4 class="sec-label">Je veux être prévenu(e) pour</h4><div class="list-card">${Object.entries(L.NOTIF_TYPES).map(([k, l]) => sw("type_" + k, p.types[k], NIC[k][0], NIC[k][1], l)).join("")}</div><p class="small muted">Rappels de séance : 48 h, 24 h et 1 h avant, sans doublon. Décisions sur votre compte : toujours envoyées, au moins par e-mail.</p></div>
        <div><h4 class="sec-label">Canaux</h4><div class="list-card">${sw("", true, "bell", "blue", "Dans l'application", "Temps réel, toujours actif", true)}${Object.entries(L.CANAUX).map(([k, l]) => sw("canal_" + k, p.canaux[k], k === "email" ? "chat" : "phone", "teal", l, k === "push" ? "Sur tous vos appareils connectés" : "")).join("")}</div></div>
        <div><h4 class="sec-label">Heures de silence</h4><div class="list-card">${sw("silence", p.silence.on, "clock", "indigo", "Ne pas me déranger", "Push, SMS et WhatsApp envoyés à la fin")}<div class="li-row"><label class="field grow"><span>De</span>${hs("debut", p.silence.debut)}</label><label class="field grow"><span>À</span>${hs("fin", p.silence.fin)}</label></div></div></div>
        <div><h4 class="sec-label">Langue</h4><div class="seg-toggle"><label class="seg-opt"><input type="radio" name="langue" value="fr" ${p.langue === "fr" ? "checked" : ""}><span>Français</span></label><label class="seg-opt"><input type="radio" name="langue" value="en" ${p.langue === "en" ? "checked" : ""}><span>English</span></label></div></div>
        <div><h4 class="sec-label">Aperçu écran verrouillé</h4><div class="lock-preview"><span>LAMIFI · maintenant</span><strong>LAMIFI : rappel, séance à 14:00.</strong></div><p class="small muted">${A.svg("shield")} Jamais de nom de patient ni de motif dans un push, un SMS ou un e-mail.</p></div>
        <div class="sticky-cta"><button class="btn primary grow">Enregistrer</button></div></form>`;
    }
    const d0 = L.dayStart(now()), groups = [["Aujourd'hui", (x) => x.at >= d0], ["Hier", (x) => x.at >= d0 - D && x.at < d0], ["Plus tôt", (x) => x.at < d0 - D]], unread = A.unreadNotifs();
    return `${head("Notifications", "", `<button class="icon-btn boxed" data-a="go" data-r="notifications" data-tab="prefs" data-back="notifications" aria-label="Préférences">${A.svg("filter")}</button>`)}
      ${a.notifs.length ? `<div class="between count-line"><span>${unread ? `${unread} non lue(s)` : "Tout est lu"}</span>${unread ? `<button class="link small" data-a="notif-allread">Tout marquer comme lu</button>` : ""}</div>` : ""}
      ${a.notifs.length ? groups.map(([label, f]) => { const l = a.notifs.filter(f); return l.length ? `<h4 class="sec-label">${label}</h4><div class="list-card">${l.map((x) => { const [ic, col] = NIC[x.type] || ["bell", "blue"]; return `<div class="li-row notif ${x.read ? "" : "unread"}"><a href="#" class="row-link" data-a="notif-open" data-id="${x.id}"><span class="dot-ic ${col}">${A.svg(ic)}</span><span class="grow"><strong>${esc(x.title)}</strong><small class="muted clamp2">${esc(x.body)}</small><small class="muted">${L.fmtT(x.at)}${label === "Plus tôt" ? " · " + L.fmtD(x.at) : ""}</small></span></a>${x.read ? "" : `<button class="icon-btn sm" data-a="notif-read" data-id="${x.id}" aria-label="Marquer comme lu">${A.svg("check")}</button>`}<button class="icon-btn sm" data-a="notif-del" data-id="${x.id}" aria-label="Supprimer">${A.svg("x")}</button></div>`; }).join("")}</div>` : ""; }).join("") : `<div class="empty-state">${A.svg("bell")}<strong>Aucune notification</strong></div>`}`;
  };
  A.act["notif-open"] = (d) => { const a = A.acc(), x = a.notifs.find((n) => n.id === d.id); if (!x) return; x.read = true; A.save(); if (x.link) A.go(x.link.route, Object.assign({ back: "notifications" }, x.link.id ? { id: x.link.id } : {}, x.link.tab ? { tab: x.link.tab } : {}, x.link.ticket ? { ticket: x.link.ticket } : {})); else A.render(); };
  A.act["notif-read"] = (d) => { A.acc().notifs.find((n) => n.id === d.id).read = true; A.commit(); };
  A.act["notif-del"] = (d) => { const a = A.acc(); a.notifs = a.notifs.filter((n) => n.id !== d.id); A.commit(); };
  A.act["notif-allread"] = () => { A.acc().notifs.forEach((n) => { n.read = true; }); A.commit(); };
  A.forms.prefs = (d) => { const p = A.acc().prefs; Object.keys(L.NOTIF_TYPES).forEach((k) => { p.types[k] = !!d["type_" + k]; }); Object.keys(L.CANAUX).forEach((k) => { p.canaux[k] = !!d["canal_" + k]; }); p.silence = { on: !!d.silence, debut: Number(d.debut), fin: Number(d.fin) }; p.langue = d.langue; A.toast("Préférences enregistrées."); A.commit(); };

  /* ============================== MON COMPTE (M1) ============================== */
  A.titles.compte = "Mon compte";
  const CP = { profil: "Mon profil public", honoraires: "Honoraires", pieces: "Pièces justificatives", securite: "Sécurité", confidentialite: "Confidentialité" };
  A.pages.compte = (a) => {
    const tab = ui.params.tab || "";
    if (!tab) return `${head("Mon compte")}${A.profileCard(a)}
      <h4 class="sec-label">Profil</h4><div class="list-card">${A.setRow("compte", "profil", "user", "blue", "Mon profil public", "Ce qui apparaît dans l'annuaire")}${A.setRow("compte", "honoraires", "card", "orange", "Honoraires", [a.honoraires.cabinet ? "Cabinet " + L.money(a.honoraires.cabinet) : "", a.honoraires.video ? "Vidéo " + L.money(a.honoraires.video) : ""].filter(Boolean).join(" · ") || "À saisir")}${A.setRow("compte", "pieces", "folder", "violet", "Pièces justificatives", "CV, diplôme")}</div>
      <h4 class="sec-label">Compte</h4><div class="list-card">${A.setRow("notifications", "prefs", "bell", "blue", "Notifications", "Canaux, heures de silence")}${A.setRow("compte", "securite", "shield", "teal", "Sécurité", `${a.devices.length} appareil(s) · mot de passe${a.biometric ? " · biométrie" : ""}${a.twoFA ? " · 2FA activée" : ""}`)}${A.setRow("compte", "confidentialite", "lock", "indigo", "Confidentialité", "Export, suppression du compte")}</div>
      <div class="list-card mt"><button type="button" class="li-row set-row logout" data-a="logout"><span class="dot-ic red">${A.svg("x")}</span><span class="grow"><strong>Se déconnecter</strong></span></button></div>`;
    if (!ui.params.back) ui.params.back = "compte";
    let body = "";
    if (tab === "profil") {
      const st = L.avisStats(S(), a.prId), pub = L.publication(S(), a, now());
      const ph = ui.photoUp;
      body = `<div class="grid2 sem"><form data-f="profil" class="card stack"><h3>Modifier</h3>
        <div class="photo-edit"><span class="pr-av xl av-${L.hash(a.prId) % 6}">${A.prAvInner(a)}</span><div class="grow"><strong>Photo de profil</strong><small class="muted">Facultative · visible par les patients dans l'annuaire. Photo professionnelle, visage bien visible.</small>
          <div class="row wrap mt"><label class="btn small soft">${A.svg("upload")} ${a.photo ? "Changer" : "Ajouter une photo"}<input type="file" accept=".jpg,.jpeg,.png,.webp" data-c="photo-file" data-live="change" hidden></label>${a.photo ? `<button type="button" class="btn small ghost danger-txt" data-a="photo-del">Retirer</button>` : ""}</div>
          ${ph ? `<small class="${ph.err || ph.status === "ko" ? "err" : "hint"}" role="status">${ph.err ? "✕ " + esc(ph.err) : ph.status === "scan" ? "⏳ Analyse antivirus…" : ph.status === "ko" ? "✕ Menace détectée : photo refusée, non enregistrée." : "✓ Photo enregistrée"}</small>` : `<small class="hint">JPG, PNG ou WebP · ${C.pieces.photoMo} Mo max · recadrée en carré.</small>`}</div></div>
        <div class="grid2"><label class="field"><span>Spécialité</span><select name="specialite">${L.SPECIALITES.map((s) => `<option ${a.specialite === s ? "selected" : ""}>${s}</option>`).join("")}</select></label><label class="field"><span>N° de licence</span><input name="licence" value="${esc(a.licence)}" required></label></div>
        <p class="small muted">${A.svg("shield")} Changer de spécialité, de licence ou de date d'obtention repasse le compte « À vérifier » : vous êtes retiré(e) de l'annuaire le temps du contrôle.</p>
        <label class="field"><span>Bio</span><textarea name="bio" rows="3" maxlength="400">${esc(a.bio)}</textarea></label>
        <div class="grid2">${A.obtField(a.dateObtention)}<label class="field"><span>Cabinet</span><input name="cabinet" value="${esc(a.cabinet)}"></label></div>
        <div class="field"><span>Langues</span><div class="chips-wrap">${L.LANGUES.map((l) => `<label class="fchip check-chip"><input type="checkbox" name="langues" value="${l}" ${a.langues.includes(l) ? "checked" : ""}> ${l === "FR" ? "Français" : "English"}</label>`).join("")}</div></div>
        <button class="btn primary">Enregistrer</button></form>
        <div><h4 class="sec-label">Aperçu dans l'annuaire</h4><div class="card pub-preview"><div class="row">${`<span class="pr-av lg av-${L.hash(a.prId) % 6}">${A.prAvInner(a)}</span>`}<div class="grow"><strong>${esc(L.prName(a))}</strong><small class="muted">${esc(a.specialite)} · ${L.xpLabel(L.experience(a.dateObtention, now()))}</small>${st.n ? `<small>★ ${st.moyenne} (${st.n} avis)</small>` : ""}</div></div><p class="small">${esc(a.bio)}</p><div class="chips-wrap">${a.langues.map((l) => A.chip("blue", l)).join("")}${a.honoraires.cabinet ? A.chip("grey", "Cabinet " + L.money(a.honoraires.cabinet)) : ""}${a.honoraires.video ? A.chip("grey", "Vidéo " + L.money(a.honoraires.video)) : ""}</div></div>
          ${A.sim("photo-sim", "Photo fictive (illustration)", { k: "ok" })}${A.sim("photo-sim", "Photo de 8 Mo (trop lourde)", { k: "lourd" })}${A.sim("photo-sim", "Fichier GIF (format refusé)", { k: "gif" })}${A.sim("photo-sim", "Photo infectée", { k: "virus" })}
          <div class="pub-state ${pub.ok ? "ok" : "ko"}">${A.svg(pub.ok ? "check" : "x")}<div><strong>${pub.ok ? "Publié" : "Non publié"}</strong><small>${pub.ok ? "Honoraires saisis et créneaux disponibles." : pub.manque.map(esc).join(" · ")}</small></div></div></div></div>`;
    }
    if (tab === "honoraires") body = `<form data-f="hono" class="card stack narrow-card"><p class="small muted">Prérequis à la publication dans l'annuaire. Montants TTC payés par le patient.</p>
      <div class="grid2"><label class="field"><span>Consultation au cabinet (FCFA)</span><input type="number" name="cabinet" min="0" max="500000" step="500" value="${a.honoraires.cabinet || ""}" data-c="hono-live" data-live="change"></label><label class="field"><span>Téléconsultation (FCFA)</span><input type="number" name="video" min="0" max="500000" step="500" value="${a.honoraires.video || ""}" data-c="hono-live" data-live="change"></label></div>
      <div class="net-box">${["cabinet", "video"].map((k) => a.honoraires[k] ? `<div><small>${k === "cabinet" ? "Cabinet" : "Vidéo"} · vous percevez</small><strong>${L.money(L.netPraticien(a.honoraires[k]))}</strong></div>` : "").join("")}</div>
      <p class="small muted">Commission LAMIFI ${Math.round((1 - C.partPraticien) * 100)} % (hypothèse maquette). Laissez vide la modalité que vous ne proposez pas.</p><button class="btn primary">Enregistrer</button></form>`;
    if (tab === "pieces") body = `<div class="list-card">${["cv", "diplome"].map((k) => { const p = a.pieces[k]; return `<div class="li-row"><span class="dot-ic violet">${A.svg("folder")}</span><span class="grow"><strong>${k === "cv" ? "CV" : "Diplôme"}</strong><small class="muted">${p ? esc(p.name) + " · " + p.tailleMo + " Mo · analysé ✓" : "Manquant"}</small></span>${p ? `<button class="btn small ghost" data-a="piece-link" data-k="${k}">Voir</button>` : ""}</div>`; }).join("")}</div><p class="small muted">${A.svg("lock")} Aucune adresse publique : consultation par lien signé temporaire uniquement.</p>`;
    if (tab === "securite") body = `<h4 class="sec-label">Appareils connectés</h4><div class="list-card">${a.devices.map((d) => `<div class="li-row"><span class="dot-ic blue">${A.svg(/mobile/i.test(d.nom) ? "phone" : "grid")}</span><span class="grow"><strong>${esc(d.nom)}</strong><small class="muted">Actif le ${L.fmtDT(d.lastAt)}</small></span>${d.current ? A.chip("green", "Cet appareil") : `<button class="btn small ghost" data-a="dev-revoke" data-id="${d.id}">Déconnecter</button>`}</div>`).join("")}</div>
      <h4 class="sec-label">Connexion</h4><div class="list-card"><button type="button" class="li-row set-row" data-a="pwd-change"><span class="dot-ic violet">${A.svg("lock")}</span><span class="grow"><strong>Mot de passe</strong><small class="muted">${a.pwdChangedAt ? "Modifié le " + L.fmtD(a.pwdChangedAt) : "Changer votre mot de passe"}</small></span><span class="chev">${A.svg("chevron")}</span></button>
        <label class="li-row switch"><span class="dot-ic blue">${A.svg("user")}</span><span class="grow"><strong>Empreinte / visage</strong><small class="muted">Application mobile · reste sur votre téléphone</small></span><input type="checkbox" data-c="bio" ${a.biometric ? "checked" : ""}></label>
        <div class="li-row"><span class="dot-ic teal">${A.svg("shield")}</span><span class="grow"><strong>Vérification en deux étapes</strong><small class="muted">${a.twoFA ? "Activée (rôle superviseur)" : "Requise pour les rôles étendus (superviseur)"}</small></span>${a.twoFA ? A.chip("green", "Activée") : ""}</div><div class="li-row"><span class="dot-ic indigo">${A.svg("clock")}</span><span class="grow"><strong>Verrouillage automatique</strong><small class="muted">Après ${C.inactiviteMin} min d'inactivité</small></span></div></div>`;
    if (tab === "confidentialite") body = `<div class="list-card"><button type="button" class="li-row set-row" data-a="export"><span class="dot-ic blue">${A.svg("upload")}</span><span class="grow"><strong>Exporter mes données personnelles</strong><small class="muted">${a.exportAt ? "Dernier export le " + L.fmtDT(a.exportAt) : "Fichier JSON (fictif)"}</small></span><span class="chev">${A.svg("chevron")}</span></button></div>
      <div class="card danger-zone mt"><h3>Supprimer mon compte</h3><p class="small">Possible une fois vos rendez-vous à venir annulés ou reportés. Les comptes rendus rédigés restent dans les dossiers des patients.</p><button class="btn danger small" data-a="del-account">Demander la suppression…</button></div>`;
    return `${head(CP[tab] || "Mon compte")}${body}`;
  };
  // Photo : contrôle format/taille → miniature carrée (canvas) → antivirus simulé → enregistrement.
  const photoPick = (name, sizeMo, getSrc, virus) => {
    const c = L.checkPhoto(name, sizeMo), u = ui.photoUp = { status: null, err: null };
    if (!c.ok) { u.err = c.err; return A.render(); }
    u.status = "scan"; A.render();
    getSrc((src) => setTimeout(() => {
      if (ui.photoUp !== u) return;
      const r = L.setPhoto(A.acc(), src, virus ? "ko" : "ok", now());
      if (!r.ok) { u.status = virus ? "ko" : null; u.err = virus ? null : r.err; return A.render(); }
      u.status = "ok"; A.toast("Photo de profil enregistrée."); A.commit();
    }, 1200));
  };
  const toThumb = (file) => (done) => {
    const fr = new FileReader();
    fr.onload = () => { const img = new Image(); img.onload = () => { const px = C.pieces.photoPx, cv = document.createElement("canvas"), side = Math.min(img.width, img.height); cv.width = cv.height = px; cv.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, px, px); done(cv.toDataURL("image/jpeg", 0.85)); }; img.onerror = () => done(""); img.src = fr.result; };
    fr.readAsDataURL(file);
  };
  // Illustration fictive (aucun vrai visage dans la maquette, dépôt public).
  const demoPhoto = () => "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#CFE3F5"/><stop offset="1" stop-color="#8DB8DF"/></linearGradient></defs><rect width="120" height="120" fill="url(#g)"/><circle cx="60" cy="48" r="22" fill="#2F5F8F"/><path d="M18 120c4-26 22-40 42-40s38 14 42 40z" fill="#2F5F8F"/><path d="M46 92l14 14 14-14" fill="none" stroke="#fff" stroke-width="5"/></svg>');
  A.change["photo-file"] = (el) => { const f = el.files && el.files[0]; if (f) photoPick(f.name, Math.max(0.01, f.size / 1048576), toThumb(f)); };
  A.act["photo-sim"] = (d) => d.k === "ok" ? photoPick("photo.png", 0.4, (done) => done(demoPhoto())) : d.k === "lourd" ? photoPick("photo.jpg", 8, null) : d.k === "gif" ? photoPick("animation.gif", 1, null) : photoPick("photo.jpg", 1, (done) => done(demoPhoto()), true);
  A.act["photo-del"] = () => { L.removePhoto(A.acc()); ui.photoUp = null; A.toast("Photo retirée : vos initiales s'affichent à la place."); A.commit(); };
  A.forms.profil = (d) => { const r = L.updateProfile(A.acc(), Object.assign({ langues: [] }, d), now()); if (!r.ok) return A.fail(r); A.toast(r.sensible ? "Enregistré : votre compte repasse « À vérifier » (retrait temporaire de l'annuaire)." : "Profil enregistré.", r.sensible ? "warn" : "ok"); A.commit(); };
  A.change["hono-live"] = () => {};
  A.forms.hono = (d) => { const r = L.setHonoraires(A.acc(), d.cabinet, d.video); if (!r.ok) return A.fail(r); A.toast("Honoraires enregistrés."); A.commit(); };
  A.change.bio = (el) => { L.setBiometric(A.acc(), el.checked, now()); A.toast(el.checked ? "Empreinte / visage activé pour l'application mobile." : "Empreinte / visage désactivé."); A.commit(); };
  const pwdRulesHtml = (v) => { const r = L.pwdRules(v); return [["longueur", "8 caractères minimum"], ["lettre", "au moins une lettre"], ["chiffre", "au moins un chiffre"]].map(([k, l]) => `<li class="${r[k] ? "ok" : ""}">${r[k] ? "✓" : "○"} ${l}</li>`).join(""); };
  A.change["pwd-live"] = (el) => { const u = document.getElementById("pwd-rules"); if (u) u.innerHTML = pwdRulesHtml(el.value); };
  A.act["pwd-change"] = () => A.modal(() => `<div class="sheet-head"><h2>Changer mon mot de passe</h2><button type="button" class="icon-btn" data-a="close" aria-label="Fermer">${A.svg("x")}</button></div>
    <form data-f="pwd-change" class="stack" novalidate>
      <label class="field"><span>Mot de passe actuel</span><input type="password" name="cur" autocomplete="current-password" required autofocus></label>
      <label class="field"><span>Nouveau mot de passe</span><input type="password" name="pwd" autocomplete="new-password" data-c="pwd-live" required></label>
      <ul class="rules" id="pwd-rules">${pwdRulesHtml("")}</ul>
      <label class="field"><span>Confirmer le nouveau mot de passe</span><input type="password" name="pwd2" autocomplete="new-password" required></label>
      <p class="small muted">Vous restez connecté(e) sur cet appareil ; vos autres appareils (web et mobile) seront déconnectés. Un e-mail de confirmation vous est envoyé.</p>
      <button class="btn primary block">Changer mon mot de passe</button></form>`, { cls: "sheet" });
  A.forms["pwd-change"] = (d) => { const r = L.changePassword(S(), A.acc(), d.cur, d.pwd, d.pwd2, now()); if (!r.ok) return A.fail(r); ui.modal = null; A.toast(r.revoked ? `Mot de passe modifié : ${r.revoked} autre(s) appareil(s) déconnecté(s).` : "Mot de passe modifié."); A.commit(); };
  A.act["dev-revoke"] = (d) => { const a = A.acc(); a.devices = a.devices.filter((x) => x.id !== d.id); A.toast("Appareil déconnecté : sa session est révoquée."); A.commit(); };
  A.act.export = () => { const data = L.exportData(S(), A.acc(), now()); A.save(); A.modal(() => `<div class="sheet-head"><h2>Export de mes données</h2><button type="button" class="icon-btn" data-a="close" aria-label="Fermer">${A.svg("x")}</button></div><pre class="json">${esc(JSON.stringify(data, null, 2))}</pre><button class="btn primary block" data-a="close">Télécharger (simulé)</button>`, { cls: "sheet" }); };
  A.act["del-account"] = () => { const r = L.requestDeletion(S(), A.acc(), now()); if (!r.ok) return A.fail(r); const a = A.acc(); a.deleted = true; S().session = null; ui.pub = { route: "deleted" }; A.commit(); };

  /* ============================== INSCRIPTION (M1) : profil → pièces → honoraires ============================== */
  A.signup = () => {
    const p = ui.pub, d = p.data || (p.data = {}), e = p.errors || {}, step = p.step || 1, pc = p.pieces || (p.pieces = {});
    const steps = ["Profil", "Pièces", "Honoraires"];
    const top = `<ol class="stepper">${steps.map((s, i) => `<li class="${i + 1 === step ? "on" : i + 1 < step ? "done" : ""}"><span>${i + 1 < step ? "✓" : i + 1}</span>${s}</li>`).join("")}</ol>`;
    const inp = (k, label, type, extra) => `<label class="field"><span>${label}</span><input name="${k}" type="${type || "text"}" value="${esc(d[k] || "")}" ${extra || ""}>${A.fieldErr(e, k)}</label>`;
    let body = "";
    if (step === 1) body = `<form data-f="ps1" class="stack" novalidate>
      <div class="grid2">${inp("prenom", "Prénom", "text", 'autocomplete="given-name"')}${inp("nom", "Nom", "text", 'autocomplete="family-name"')}</div>
      <div class="grid2">${inp("email", "E-mail professionnel", "email", 'autocomplete="email"')}${inp("tel", "Téléphone", "tel", 'placeholder="+225 07 00 00 00 00"')}</div>
      <div class="grid2"><label class="field"><span>Spécialité</span><select name="specialite"><option value="">— Choisir —</option>${L.SPECIALITES.map((s) => `<option ${d.specialite === s ? "selected" : ""}>${s}</option>`).join("")}</select>${A.fieldErr(e, "specialite")}</label>${inp("licence", "N° de licence (unique)", "text", 'placeholder="CI-PSY-01234"')}</div>
      <div class="grid2">${A.obtField(d.dateObtention, e)}${inp("cabinet", "Cabinet / lieu d'exercice")}</div>
      <label class="field"><span>Bio (facultatif)</span><textarea name="bio" rows="2" maxlength="400">${esc(d.bio || "")}</textarea></label>
      ${inp("pwd", "Mot de passe", "password", 'autocomplete="new-password"')}
      <button class="btn primary block">Continuer</button>${A.sim("ps-fill", "Remplir avec un profil fictif")}</form>`;
    if (step === 2) body = `<div class="stack">${["cv", "diplome"].map((k) => { const x = pc[k]; return `<div class="field"><span>${k === "cv" ? "CV" : "Diplôme"} (PDF, DOC ou DOCX · ${C.pieces.cvMo} Mo max)</span><label class="drop small"><input type="file" accept=".pdf,.doc,.docx" data-c="ps-file" data-k="${k}" data-live="change" hidden>${A.svg("upload")}<strong>${x ? esc(x.name) : "Choisir un fichier"}</strong></label>${x ? `<small class="${x.err || x.status === "ko" ? "err" : "hint"}">${x.err ? "✕ " + esc(x.err) : x.status === "scan" ? "⏳ Analyse antivirus…" : x.status === "ko" ? "✕ Menace détectée : non enregistré." : "✓ Analysé, aucun virus"}</small>` : ""}</div>`; }).join("")}
      <label class="check"><input type="checkbox" ${d.invite ? "checked" : ""} data-c="ps-invite"> <span>J'ai reçu une invitation d'une clinique agréée</span></label>${d.invite ? `<p class="small muted">Votre dossier sera tout de même vérifié par YODAN (hypothèse en attente d'arbitrage).</p>` : ""}
      <div class="row"><button type="button" class="btn ghost" data-a="pub" data-r="signup" data-step="1">Retour</button><button class="btn primary grow" data-a="ps-next2" ${pc.cv && pc.cv.status === "ok" && pc.diplome && pc.diplome.status === "ok" ? "" : "disabled"}>Continuer</button></div>
      ${A.sim("ps-sim", "Déposer CV et diplôme fictifs", { k: "ok" })}${A.sim("ps-sim", "Diplôme de 14 Mo (trop lourd)", { k: "lourd" })}${A.sim("ps-sim", "CV au format .jpg (refusé)", { k: "jpg" })}</div>`;
    if (step === 3) body = `<form data-f="ps3" class="stack"><p class="small muted">Prérequis à la publication dans l'annuaire (avec au moins un créneau libre). Modifiables à tout moment.</p>
      <div class="grid2">${inp("honoCabinet", "Cabinet (FCFA)", "number", 'min="0" step="500"')}${inp("honoVideo", "Téléconsultation (FCFA)", "number", 'min="0" step="500"')}</div>
      <label class="check"><input type="checkbox" name="cgu" required> <span>J'accepte les conditions d'utilisation praticien (${esc(C.cgu.version)}) et je m'engage au secret professionnel.</span></label>
      <div class="row"><button type="button" class="btn ghost" data-a="pub" data-r="signup" data-step="2">Retour</button><button class="btn primary grow">Envoyer mon dossier</button></div></form>`;
    return `<div class="auth-card wide-card"><div class="auth-logo"><img class="brand-mark" src="logo-yodan-icone.png?v=1" alt=""><strong>LAMIFI</strong><span class="chip blue">Praticien</span></div><h1>Rejoindre LAMIFI</h1>${top}${body}<p class="center"><button type="button" class="link" data-a="pub" data-r="login">J'ai déjà un compte</button></p></div>`;
  };
  A.act["ps-fill"] = () => { ui.pub.data = Object.assign(ui.pub.data, { prenom: "Koffi", nom: "Démo", email: "koffi.demo" + (Object.keys(S().accounts).length + 1) + "@exemple.test", tel: "+2250700000199", specialite: "Psychologue clinicien", licence: "CI-PSY-0" + (1000 + Object.keys(S().accounts).length), dateObtention: "2020-10-01", cabinet: "Cabinet fictif, Marcory — Abidjan", pwd: "Demo2026!" }); A.render(); };
  // Champ « date d'obtention » + années d'expérience calculées à côté, mises à jour pendant la saisie.
  A.obtField = (val, e) => { const xp = L.experience(val, now()); return `<label class="field obt-field"><span>Date d'obtention du diplôme</span><span class="obt-row"><input type="date" name="dateObtention" value="${esc(val || "")}" max="${new Date(L.dayStart(now())).toISOString().slice(0, 10)}" data-c="obt-live" required aria-describedby="obt-xp"><output id="obt-xp" class="obt-xp" aria-live="polite">${xp == null ? "—" : L.xpLabel(xp)}</output></span>${A.fieldErr(e, "dateObtention")}</label>`; };
  A.change["obt-live"] = (el) => { const o = el.closest(".obt-field").querySelector(".obt-xp"), xp = L.experience(el.value, now()); o.textContent = xp == null ? "—" : L.checkObtention(el.value, now()) ? "date à vérifier" : L.xpLabel(xp); };
  A.forms.ps1 = (d) => { Object.assign(ui.pub.data, d); const e = L.registerCheck(S(), d); ui.pub.errors = e; if (!Object.keys(e).length) { ui.pub.pwd = d.pwd; ui.pub.step = 2; } A.render(); };
  const pickPiece = (k, name, sizeMo, virus) => { const pc = ui.pub.pieces, c = L.checkPiece(name, sizeMo, "cv"); pc[k] = { name, tailleMo: Math.round(sizeMo * 10) / 10, status: c.ok ? "scan" : "err", err: c.ok ? null : c.err }; A.render(); if (c.ok) setTimeout(() => { if (pc[k] && pc[k].status === "scan") { pc[k].status = virus ? "ko" : "ok"; A.render(); } }, 1000); };
  A.change["ps-file"] = (el) => { const f = el.files && el.files[0]; if (f) pickPiece(el.dataset.k, f.name, Math.max(0.01, f.size / 1048576)); };
  A.change["ps-invite"] = (el) => { ui.pub.data.invite = el.checked; A.render(); };
  A.act["ps-sim"] = (d) => { if (d.k === "ok") { pickPiece("cv", "CV_Demo.pdf", 0.8); pickPiece("diplome", "Diplome_Master_Psychologie.pdf", 2.1); } else if (d.k === "lourd") pickPiece("diplome", "Diplome_scan.pdf", 14); else pickPiece("cv", "CV_photo.jpg", 1.5); };
  A.act["ps-next2"] = () => { ui.pub.step = 3; ui.pub.errors = {}; A.render(); };
  A.forms.ps3 = (d) => {
    if (!d.cgu) return A.toast("Acceptez les conditions d'utilisation.", "err");
    const data = Object.assign({}, ui.pub.data, { honoCabinet: d.honoCabinet, honoVideo: d.honoVideo, pwd: ui.pub.pwd });
    const r = L.register(S(), data, ui.pub.pieces, now());
    if (!r.ok) { if (r.errors) { ui.pub.errors = r.errors; ui.pub.step = 1; return A.render(); } return A.fail(r); }
    S().session = { email: r.acc.email, since: now() }; ui.pub = { route: "login" }; ui.route = "accueil"; ui.params = {};
    A.commit(); A.toast("Dossier envoyé : YODAN vérifie votre licence et vos pièces.");
  };
})(window.LAMIFI, window.APP);
