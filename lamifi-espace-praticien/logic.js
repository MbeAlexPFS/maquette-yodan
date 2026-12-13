/*
 * LAMIFI V2 — Espace praticien (maquette) : RÈGLES MÉTIER, sans interface.
 * Les écrans (pages.js) et les tests de cohérence (tests.js) appellent les mêmes fonctions :
 * ce que l'écran affiche est ce que les règles calculent. Chaque refus renvoie un code (403, 409, 422) comme le ferait le serveur.
 */
(function (L) {
  "use strict";
  const C = L.CONFIG;
  const MIN = 60e3, H = 60 * MIN, D = 24 * H;
  L.MIN = MIN; L.H = H; L.D = D;

  /* ======================= Outils ======================= */
  const pad = (n) => String(n).padStart(2, "0");
  const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
  const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  L.fmtD = (t) => { const d = new Date(t); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
  L.fmtT = (t) => { const d = new Date(t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
  L.fmtDT = (t) => `${L.fmtD(t)} à ${L.fmtT(t)}`;
  L.fmtJour = (t) => { const d = new Date(t); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`; };
  L.fmtMois = (t) => { const d = new Date(t); return `${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  L.money = (n) => `${Math.round(n).toLocaleString("fr-FR").replace(/[  ]/g, " ")} ${C.devise}`;
  L.dayStart = (t) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
  L.weekStart = (t) => { const d0 = L.dayStart(t), wd = (new Date(d0).getUTCDay() + 6) % 7; return d0 - wd * D; }; // lundi
  L.hourOf = (t) => new Date(t).getUTCHours();
  L.dow = (t) => new Date(t).getUTCDay();
  L.hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h; };
  L.pwdHash = (p) => "h$" + L.hash("sel-maquette:" + p).toString(36);
  let seq = 0;
  L.uid = (p) => `${p}-${(Date.now() % 1e6).toString(36)}${(++seq).toString(36)}`;
  const err = (message, code) => ({ ok: false, err: message, code: code || 422 });
  L.HORS_LIGNE = "Action impossible hors ligne : réessayez au retour du réseau.";
  L.prName = (p) => `${p.civ} ${p.prenom} ${p.nom}`;
  L.patient = (state, id) => state.patients[id];
  L.patName = (p) => `${p.prenom} ${p.nom}`;
  L.age = (naissance, now) => { const n = new Date(naissance + "T00:00:00Z"), d = new Date(now); let a = d.getUTCFullYear() - n.getUTCFullYear(); if (d.getUTCMonth() < n.getUTCMonth() || (d.getUTCMonth() === n.getUTCMonth() && d.getUTCDate() < n.getUTCDate())) a--; return a; };
  L.imc = (c) => (c && c.taille && c.poids ? c.poids / Math.pow(c.taille / 100, 2) : null);

  /* ======================= Notifications (in-app + canaux simulés) ======================= */
  L.inQuiet = (prefs, t) => { if (!prefs.silence.on) return false; const h = L.hourOf(t), a = prefs.silence.debut, b = prefs.silence.fin; return a > b ? (h >= a || h < b) : (h >= a && h < b); };
  L.quietEnd = (prefs, t) => { let x = L.dayStart(t) + prefs.silence.fin * H; if (x <= t) x += D; return x; };
  L.send = (state, m) => { state.outbox.unshift(Object.assign({ id: L.uid("msg"), read: false }, m)); };
  /* `lock` = texte générique SANS donnée de santé (push écran verrouillé, SMS, WhatsApp, objet d'e-mail). */
  L.notify = (state, acc, n, at) => {
    at = at == null ? state.now : at;
    acc.notifs.unshift({ id: L.uid("n"), at, type: n.type, title: n.title, body: n.body, link: n.link || null, read: false });
    const p = acc.prefs;
    if (!p.types[n.type] && !n.transactional) return;
    (n.channels || ["push", "email", "whatsapp", "sms"]).forEach((ch) => {
      // Canaux choisis par le praticien, comme pour le patient ; une décision sur le compte part toujours au moins par e-mail.
      if (!p.canaux[ch] && !(n.transactional && ch === "email")) return;
      const msg = { channel: ch, to: ch === "email" ? acc.email : acc.tel, subject: n.lock, body: ch === "email" ? `Bonjour ${acc.prenom},\n\n${n.lock}\nConnectez-vous à votre espace praticien LAMIFI pour en savoir plus.\n\nL'équipe LAMIFI\n(Message automatique : aucune donnée de santé n'est transmise par e-mail.)` : n.lock, at, who: "praticien" };
      if (ch !== "email" && !n.transactional && L.inQuiet(p, at)) state.queue.push(Object.assign(msg, { releaseAt: L.quietEnd(p, at) }));
      else L.send(state, msg);
    });
  };
  // Message au patient (simulé) : toujours générique, sans nom de praticien ni motif.
  L.notifyPatient = (state, pat, lock, at) => {
    L.send(state, { channel: "push", to: pat.tel, subject: "LAMIFI", body: lock, at: at == null ? state.now : at, who: "patient" });
    L.send(state, { channel: "email", to: pat.email, subject: lock, body: `Bonjour ${pat.prenom},\n\n${lock}\nConnectez-vous à votre espace LAMIFI pour le détail.\n\nL'équipe LAMIFI`, at: at == null ? state.now : at, who: "patient" });
  };
  L.flushQueue = (state, t) => {
    state.queue = state.queue.filter((m) => { if (m.releaseAt <= t) { const x = Object.assign({}, m, { at: m.releaseAt, deferred: true }); delete x.releaseAt; L.send(state, x); return false; } return true; });
  };

  /* ======================= Compte praticien (UC02 · UC03 · UC27) ======================= */
  L.newPraticien = (d, now) => ({
    email: d.email.toLowerCase().trim(), pwd: L.pwdHash(d.pwd), prId: d.prId || L.uid("pr"), civ: d.civ || "Dr", prenom: d.prenom, nom: d.nom, tel: d.tel,
    licence: (d.licence || "").toUpperCase().trim(), specialite: d.specialite, dateObtention: d.dateObtention || "", bio: d.bio || "", cabinet: d.cabinet || "", clinique: d.clinique || "", langues: d.langues || ["FR"],
    statut: "en_attente", motifRefus: "", idMetier: null, createdAt: now, deleted: false, deletionRequestedAt: null,
    pieces: { cv: null, diplome: null }, honoraires: { cabinet: 0, video: 0 }, semaine: JSON.parse(JSON.stringify(C.semaineDefaut)),
    notifs: [], tickets: [], sentKeys: {}, consents: [{ type: "cgu", version: C.cgu.version, at: now }],
    prefs: { types: { demandes: true, rappels: true, avis: true, compte: true, support: true }, canaux: { push: true, email: true, whatsapp: false, sms: true }, silence: { on: true, debut: 22, fin: 7 }, langue: "fr" },
    devices: [{ id: L.uid("dev"), nom: "Navigateur web — PC (cet appareil)", lastAt: now, current: true }], twoFA: false, biometric: false, bioAt: null, pwdChangedAt: null,
  });
  L.acc = (state) => (state.session ? state.accounts[state.session.email] : null);
  L.byPrId = (state, prId) => Object.values(state.accounts).find((a) => a.prId === prId);
  L.validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e || "");
  L.validE164 = (n) => /^\+[1-9]\d{7,14}$/.test((n || "").replace(/[\s.\-()]/g, ""));
  L.validLicence = (l) => /^[A-Z]{2}-[A-Z]{3}-\d{5}$/.test((l || "").toUpperCase().trim());
  L.pwdRules = (p) => ({ longueur: (p || "").length >= 8, chiffre: /\d/.test(p || ""), lettre: /[A-Za-zÀ-ÿ]/.test(p || "") });
  L.pwdOk = (p) => { const r = L.pwdRules(p); return r.longueur && r.chiffre && r.lettre; };
  // Années d'expérience : jamais saisies ni stockées, toujours calculées depuis la date d'obtention du diplôme
  // (années révolues à la date du jour : on gagne une année à chaque anniversaire de l'obtention).
  L.experience = (iso, now) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return null;
    const [y, m, d] = iso.split("-").map(Number), n = new Date(now);
    let xp = n.getUTCFullYear() - y;
    if (n.getUTCMonth() + 1 < m || (n.getUTCMonth() + 1 === m && n.getUTCDate() < d)) xp--;
    return Math.max(0, xp);
  };
  L.xpLabel = (xp) => (xp == null ? "" : xp < 1 ? "moins d'un an d'expérience" : xp === 1 ? "1 an d'expérience" : `${xp} ans d'expérience`);
  L.checkObtention = (iso, now) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "") || isNaN(Date.parse(iso + "T00:00:00Z"))) return "Date d'obtention requise.";
    if (Date.parse(iso + "T00:00:00Z") > L.dayStart(now)) return "La date ne peut pas être dans le futur.";
    if (L.experience(iso, now) > 60) return "Date trop ancienne (plus de 60 ans).";
    return "";
  };
  L.STATUT_COMPTE = { en_attente: "En attente de validation", actif: "Vérifié et actif", refuse: "Refusé", a_verifier: "À vérifier" };
  // Tant que YODAN n'a pas validé : ni agenda, ni rendez-vous, ni dossiers. « À vérifier » (après modification) : retiré de l'annuaire seulement (hypothèse).
  L.canWork = (acc) => acc.statut === "actif" || acc.statut === "a_verifier";

  L.registerCheck = (state, d) => {
    const e = {};
    if (!(d.prenom || "").trim()) e.prenom = "Prénom requis.";
    if (!(d.nom || "").trim()) e.nom = "Nom requis.";
    if (!L.validEmail(d.email)) e.email = "E-mail invalide.";
    else if (state.accounts[d.email.toLowerCase().trim()]) e.email = "Un compte existe déjà avec cet e-mail.";
    if (!L.validE164(d.tel)) e.tel = "Téléphone au format international (+225…).";
    if (!L.validLicence(d.licence)) e.licence = "Format attendu : CI-PSY-01234.";
    else if (Object.values(state.accounts).some((a) => a.licence === d.licence.toUpperCase().trim())) e.licence = "Ce numéro de licence est déjà enregistré.";
    if (!L.SPECIALITES.includes(d.specialite)) e.specialite = "Choisissez une spécialité.";
    const eo = L.checkObtention(d.dateObtention, state.now); if (eo) e.dateObtention = eo;
    if (d.pwd !== undefined && !L.pwdOk(d.pwd)) e.pwd = "8 caractères minimum, avec une lettre et un chiffre.";
    return e;
  };
  // Pièce justificative : format et taille contrôlés avant envoi ; l'antivirus passe ensuite (simulé dans l'écran).
  L.checkPiece = (name, sizeMo, kind) => {
    const ext = ((name || "").split(".").pop() || "").toLowerCase();
    const formats = kind === "doc" ? C.pieces.formatsDoc : C.pieces.formatsCv, max = kind === "doc" ? C.pieces.docMo : C.pieces.cvMo;
    if (!formats.includes(ext)) return err(`Format refusé : ${formats.map((f) => f.toUpperCase()).join(", ")} uniquement.`);
    if (!(sizeMo > 0) || sizeMo > max) return err(`Fichier trop lourd : ${max} Mo maximum.`);
    return { ok: true };
  };
  // Photo de profil (facultative, publique dans l'annuaire) : format + taille, puis antivirus ; on ne garde qu'une miniature recadrée.
  L.checkPhoto = (name, sizeMo) => {
    const ext = ((name || "").split(".").pop() || "").toLowerCase();
    if (!C.pieces.formatsPhoto.includes(ext)) return err("Format refusé : JPG, PNG ou WebP uniquement.");
    if (!(sizeMo > 0) || sizeMo > C.pieces.photoMo) return err(`Photo trop lourde : ${C.pieces.photoMo} Mo maximum.`);
    return { ok: true };
  };
  L.setPhoto = (acc, src, scan, now) => {
    if (scan !== "ok") return err("Menace détectée : photo refusée, non enregistrée.", 422);
    if (!/^data:image\/(jpeg|png|webp|svg\+xml);/.test(src || "")) return err("Image illisible.", 422);
    acc.photo = { src, at: now };
    return { ok: true };
  };
  L.removePhoto = (acc) => { acc.photo = null; return { ok: true }; };
  L.register = (state, d, pieces, now) => {
    const e = L.registerCheck(state, d);
    if (Object.keys(e).length) return { ok: false, errors: e };
    if (!pieces || !pieces.cv || !pieces.diplome || pieces.cv.status !== "ok" || pieces.diplome.status !== "ok") return err("CV et diplôme requis (analysés sans menace).");
    const acc = L.newPraticien(d, now);
    acc.pieces = { cv: Object.assign({}, pieces.cv), diplome: Object.assign({}, pieces.diplome) };
    acc.honoraires = { cabinet: Number(d.honoCabinet) || 0, video: Number(d.honoVideo) || 0 };
    state.accounts[acc.email] = acc;
    L.notify(state, acc, { type: "compte", title: "Dossier reçu", body: "Votre dossier est en attente de validation par YODAN.", lock: "LAMIFI : votre dossier praticien a bien été reçu.", transactional: true }, now);
    return { ok: true, acc };
  };
  L.login = (state, email, pwd) => {
    const acc = state.accounts[(email || "").toLowerCase().trim()];
    if (!acc || acc.deleted || acc.pwd !== L.pwdHash(pwd || "")) return err("E-mail ou mot de passe incorrect.", 401);
    state.session = { email: acc.email, since: state.now };
    return { ok: true, acc };
  };
  // Changement depuis « Mon compte › Sécurité » (utilisateur connecté) : le mot de passe actuel est exigé.
  // Cet appareil reste connecté ; les autres sessions (web et mobile) sont révoquées. Le mot de passe n'est jamais stocké en clair.
  L.changePassword = (state, acc, cur, pwd, pwd2, now) => {
    if (acc.pwd !== L.pwdHash(cur || "")) return err("Mot de passe actuel incorrect.");
    if (!L.pwdOk(pwd)) return err("Le nouveau mot de passe ne respecte pas les règles.");
    if (pwd !== pwd2) return err("La confirmation ne correspond pas au nouveau mot de passe.");
    if (L.pwdHash(pwd) === acc.pwd) return err("Choisissez un mot de passe différent de l'actuel.");
    const avant = acc.devices.length;
    acc.pwd = L.pwdHash(pwd); acc.pwdChangedAt = now;
    acc.devices = acc.devices.filter((d) => d.current);
    L.notify(state, acc, { type: "compte", title: "Mot de passe modifié", body: "Votre mot de passe a été modifié. Vos autres appareils ont été déconnectés.", lock: "LAMIFI : votre mot de passe a été modifié. Si ce n'est pas vous, contactez le support.", transactional: true, channels: ["email"] }, now);
    return { ok: true, revoked: avant - acc.devices.length };
  };
  // Biométrie (application mobile) : l'empreinte / le visage ne quitte jamais le téléphone ; le serveur ne reçoit qu'une preuve signée par l'appareil.
  // Appareil enregistré + biométrie = deux facteurs : la vérification en deux étapes (superviseur) est donc satisfaite sans code SMS.
  L.setBiometric = (acc, on, now) => { acc.biometric = !!on; acc.bioAt = on ? now : null; };
  L.bioAccount = (state) => Object.values(state.accounts).filter((a) => a.biometric && !a.deleted).sort((a, b) => b.bioAt - a.bioAt)[0] || null;
  L.loginBio = (state, acc) => {
    if (!acc || acc.deleted || !acc.biometric) return err("Connexion biométrique non activée sur cet appareil : utilisez votre mot de passe.", 401);
    state.session = { email: acc.email, since: state.now };
    return { ok: true, acc };
  };
  // Back-office YODAN (simulé depuis le tiroir « Maquette ») : validation / refus.
  L.validate = (state, acc, now) => {
    acc.statut = "actif"; acc.motifRefus = "";
    if (!acc.idMetier) acc.idMetier = `PRA-2026-${String(++state.seqPra).padStart(5, "0")}`;
    L.notify(state, acc, { type: "compte", title: "Compte validé", body: `Votre agrément est vérifié. Identifiant praticien : ${acc.idMetier}.`, lock: "LAMIFI : votre compte praticien est validé.", transactional: true, link: { route: "accueil" } }, now);
  };
  L.refuse = (state, acc, motif, now) => {
    if (!(motif || "").trim()) return err("Motif de refus obligatoire.");
    acc.statut = "refuse"; acc.motifRefus = motif.trim();
    L.notify(state, acc, { type: "compte", title: "Dossier refusé", body: `Motif : ${acc.motifRefus}`, lock: "LAMIFI : une décision concerne votre dossier praticien.", transactional: true }, now);
    return { ok: true };
  };
  // Modifier licence, spécialité ou date d'obtention du diplôme repasse le compte « À vérifier » (YODAN contrôle à nouveau).
  L.updateProfile = (acc, d, now) => {
    const sensible = (d.licence !== undefined && d.licence.toUpperCase().trim() !== acc.licence) || (d.specialite !== undefined && d.specialite !== acc.specialite) || (d.dateObtention !== undefined && d.dateObtention !== acc.dateObtention);
    if (d.dateObtention !== undefined) { const eo = L.checkObtention(d.dateObtention, now); if (eo) return err(eo); }
    if (d.licence !== undefined && !L.validLicence(d.licence)) return err("Format de licence attendu : CI-PSY-01234.");
    ["bio", "cabinet", "clinique", "tel"].forEach((k) => { if (d[k] !== undefined) acc[k] = String(d[k]).trim(); });
    if (d.langues !== undefined) acc.langues = [].concat(d.langues).filter(Boolean);
    if (d.dateObtention !== undefined) acc.dateObtention = d.dateObtention;
    if (d.licence !== undefined) acc.licence = d.licence.toUpperCase().trim();
    if (d.specialite !== undefined) acc.specialite = d.specialite;
    if (sensible && acc.statut === "actif") acc.statut = "a_verifier";
    return { ok: true, sensible };
  };
  L.setHonoraires = (acc, cabinet, video) => {
    const c = Number(cabinet) || 0, v = Number(video) || 0;
    if (c < 0 || v < 0 || c > 500000 || v > 500000) return err("Honoraires entre 0 et 500 000 FCFA.");
    if (!c && !v) return err("Saisissez au moins un honoraire (cabinet ou téléconsultation).");
    acc.honoraires = { cabinet: c, video: v };
    return { ok: true };
  };
  L.netPraticien = (montant) => Math.round(montant * C.partPraticien);
  // Publication dans l'annuaire : compte actif + honoraires + au moins un créneau libre à venir.
  L.publication = (state, acc, now) => {
    const manque = [];
    if (acc.statut !== "actif") manque.push(acc.statut === "a_verifier" ? "Modification en cours de vérification" : "Agrément non validé");
    if (!acc.honoraires.cabinet && !acc.honoraires.video) manque.push("Honoraires à saisir");
    if (!L.futureFree(state, acc.prId, now)) manque.push("Aucun créneau libre à venir");
    return { ok: !manque.length, manque };
  };
  L.exportData = (state, acc, now) => {
    acc.exportAt = now;
    return { identite: { prenom: acc.prenom, nom: acc.nom, email: acc.email, tel: acc.tel }, profil: { licence: acc.licence, specialite: acc.specialite, dateObtention: acc.dateObtention, experience_calculee: L.xpLabel(L.experience(acc.dateObtention, now)), bio: acc.bio, langues: acc.langues }, honoraires: acc.honoraires, photo: acc.photo ? { ajoutee_le: L.fmtDT(acc.photo.at), image: "miniature 320×320 px (jointe au fichier d'export)" } : null, consentements: acc.consents, genereLe: L.fmtDT(now), note: "Export fictif (maquette). Les dossiers patients n'en font pas partie : ils appartiennent aux patients." };
  };
  L.requestDeletion = (state, acc, now) => {
    const futurs = state.bookings.filter((b) => b.prId === acc.prId && ["En attente", "Confirmé"].includes(b.status) && b.start > now).length;
    if (futurs) return err(`Vous avez encore ${futurs} rendez-vous à venir : annulez-les ou reportez-les d'abord.`, 409);
    acc.deletionRequestedAt = now;
    return { ok: true };
  };

  /* ======================= Agenda & disponibilités (UC06) ======================= */
  L.checkSemaine = (s) => {
    const e = [];
    if (!s.jours || !s.jours.length) e.push("Choisissez au moins un jour travaillé.");
    if (!(s.duree >= C.creneau.min && s.duree <= C.creneau.max)) e.push(`Durée de créneau entre ${C.creneau.min} et ${C.creneau.max} min.`);
    if (!(s.fin > s.debut)) e.push("L'heure de fin doit être après l'heure de début.");
    if (s.pauseDebut != null && s.pauseFin != null && s.pauseDebut !== "" && (s.pauseFin <= s.pauseDebut || s.pauseDebut < s.debut || s.pauseFin > s.fin)) e.push("La pause doit être comprise dans la journée, fin après début.");
    if (!C.semaineDefaut || !L.MODALITES[s.modalite]) e.push("Modalité inconnue.");
    return e;
  };
  const ACTIVE = ["En attente", "Confirmé", "En cours"];
  L.isActive = (s) => ACTIVE.includes(s);
  L.bookingOfSlot = (state, slotId) => state.bookings.find((b) => b.slotId === slotId && L.isActive(b.status));
  // Une séance qui a eu lieu (Terminé / Absent) garde son créneau occupé dans l'historique ; annulé, refusé ou expiré le rendent.
  L.bookingShownOfSlot = (state, slotId) => L.bookingOfSlot(state, slotId) || state.bookings.find((b) => b.slotId === slotId && ["Terminé", "Absent"].includes(b.status));
  L.slotState = (state, slot) => (L.bookingShownOfSlot(state, slot.id) ? "reserve" : slot.etat);
  const overlaps = (a0, a1, b0, b1) => a0 < b1 && b0 < a1;
  L.slotsOf = (state, prId, from, to) => state.slots.filter((s) => s.prId === prId && s.start >= from && s.start < to).sort((a, b) => a.start - b.start);
  L.futureFree = (state, prId, now) => state.slots.filter((s) => s.prId === prId && s.start > now && L.slotState(state, s) === "libre").length;
  const conflict = (state, prId, start, dur, ignoreId) => state.slots.some((s) => s.prId === prId && s.id !== ignoreId && overlaps(start, start + dur * MIN, s.start, s.start + s.dur * MIN));
  // Génération automatique : aucune duplication, aucun chevauchement, rien dans le passé ni pendant la pause.
  L.generate = (state, acc, semaines, now) => {
    const s = acc.semaine, e = L.checkSemaine(s);
    if (e.length) return err(e[0]);
    const w = Math.max(1, Math.min(C.generation.maxSemaines, Number(semaines) || C.generation.defautSemaines));
    const mode = s.modalite === "les-deux" ? "les-deux" : s.modalite;
    let created = 0, skipped = 0;
    for (let d = L.dayStart(now); d < L.dayStart(now) + w * 7 * D; d += D) {
      if (!s.jours.includes(L.dow(d))) continue;
      for (let t = d + s.debut * H; t + s.duree * MIN <= d + s.fin * H; t += s.duree * MIN) {
        if (t <= now) continue;
        if (s.pauseDebut !== "" && s.pauseDebut != null && overlaps(t, t + s.duree * MIN, d + s.pauseDebut * H, d + s.pauseFin * H)) continue;
        if (conflict(state, acc.prId, t, s.duree)) { skipped++; continue; }
        state.slots.push({ id: L.uid("sl"), prId: acc.prId, start: t, dur: s.duree, mode, etat: "libre" });
        created++;
      }
    }
    acc.sentKeys["agenda-vide"] = false;
    return { ok: true, created, skipped, semaines: w };
  };
  L.addSlot = (state, acc, start, dur, mode, now) => {
    dur = Number(dur);
    if (!(dur >= C.creneau.min && dur <= C.creneau.max)) return err(`Durée entre ${C.creneau.min} et ${C.creneau.max} min.`);
    if (!(start > now)) return err("Le créneau doit être dans le futur.");
    if (conflict(state, acc.prId, start, dur)) return err("Ce créneau chevauche un créneau existant.", 409);
    const s = { id: L.uid("sl"), prId: acc.prId, start, dur, mode: mode || "les-deux", etat: "libre" };
    state.slots.push(s); acc.sentKeys["agenda-vide"] = false;
    return { ok: true, slot: s };
  };
  L.setSlot = (state, acc, slotId, action) => {
    const s = state.slots.find((x) => x.id === slotId);
    if (!s) return err("Créneau introuvable.", 404);
    if (s.prId !== acc.prId) return err("Ce créneau n'est pas le vôtre.", 403);
    if (L.slotState(state, s) === "reserve") return err("Créneau réservé : il ne peut être ni bloqué ni supprimé. Annulez ou reportez d'abord le rendez-vous.", 409);
    if (action === "supprimer") state.slots = state.slots.filter((x) => x.id !== slotId);
    else s.etat = action === "bloquer" ? "bloque" : "libre";
    return { ok: true };
  };
  // Action en masse sur une plage : les créneaux réservés ne sont JAMAIS touchés.
  L.bulk = (state, acc, from, to, action) => {
    if (!(to > from)) return err("La fin de la plage doit être après le début.");
    let n = 0, proteges = 0;
    L.slotsOf(state, acc.prId, from, to).forEach((s) => {
      if (L.slotState(state, s) === "reserve") { proteges++; return; }
      if (action === "supprimer") { state.slots = state.slots.filter((x) => x.id !== s.id); n++; }
      else if (action === "bloquer" && s.etat === "libre") { s.etat = "bloque"; n++; }
      else if (action === "debloquer" && s.etat === "bloque") { s.etat = "libre"; n++; }
    });
    return { ok: true, n, proteges };
  };
  L.impactsConge = (state, acc, from, to) => state.bookings.filter((b) => b.prId === acc.prId && ["En attente", "Confirmé"].includes(b.status) && b.start >= from && b.start < to);
  L.conge = (state, acc, from, to, motif, now) => {
    if (!(to > from)) return err("La date de fin doit être après la date de début.");
    if (to <= now) return err("La période doit être à venir.");
    const r = L.bulk(state, acc, from, to, "bloquer"), imp = L.impactsConge(state, acc, from, to);
    imp.forEach((b) => { const p = L.patient(state, b.patientId); b.history.push({ at: now, text: "Patient prévenu : congé du praticien sur cette période" }); L.notifyPatient(state, p, "LAMIFI : un de vos rendez-vous est concerné par une indisponibilité. Ouvrez l'application pour le reporter ou l'annuler.", now); });
    acc.conges = (acc.conges || []).concat([{ id: L.uid("cg"), from, to, motif: (motif || "").trim(), at: now }]);
    return { ok: true, bloques: r.n, impactes: imp.length };
  };

  /* ======================= Rendez-vous : machine à états (UC09 · UC08) ======================= */
  L.newBooking = (state, d, now) => {
    const slot = state.slots.find((s) => s.id === d.slotId);
    const b = { id: d.id || L.uid("rdv"), prId: slot.prId, patientId: d.patientId, slotId: slot.id, start: slot.start, dur: slot.dur, mode: d.mode || (slot.mode === "les-deux" ? "video" : slot.mode),
      motif: d.motif || "", paiement: d.paiement || "Payé en ligne", montant: d.montant || 0, status: d.status, createdAt: d.createdAt || now, history: [{ at: d.createdAt || now, text: "Demande du patient" }], patientWaiting: false };
    state.bookings.push(b);
    return b;
  };
  // Réservation côté patient (simulée) : statut initial selon l'arbitrage « payé en ligne → confirmé d'office ? ».
  L.patientBooks = (state, slotId, patientId, mode, motif, now) => {
    const slot = state.slots.find((s) => s.id === slotId);
    if (!slot || L.slotState(state, slot) !== "libre" || slot.start <= now) return err("Créneau indisponible.", 409);
    const acc = L.byPrId(state, slot.prId), m = mode || (slot.mode === "les-deux" ? "video" : slot.mode);
    const montant = m === "video" ? acc.honoraires.video : acc.honoraires.cabinet;
    const status = state.doffice ? "Confirmé" : "En attente";
    const b = L.newBooking(state, { slotId, patientId, mode: m, motif, status, montant, paiement: "Payé en ligne" }, now);
    if (status === "Confirmé") b.history.push({ at: now, text: "Confirmé d'office (payé en ligne)" });
    L.notify(state, acc, { type: "demandes", title: status === "Confirmé" ? "Nouveau rendez-vous" : "Nouvelle demande de rendez-vous", body: `${L.fmtJour(b.start)} à ${L.fmtT(b.start)} · ${m === "video" ? "Téléconsultation" : "Cabinet"}`, lock: status === "Confirmé" ? "LAMIFI : un nouveau rendez-vous a été réservé." : "LAMIFI : vous avez une nouvelle demande de rendez-vous.", link: { route: status === "Confirmé" ? "rdv" : "demandes", id: b.id } }, now);
    return { ok: true, booking: b };
  };
  const RECREDIT = "Patient recrédité (remboursement intégral ou quota restitué)";
  // Transition unique et contrôlée : 403 hors périmètre, 409 hors machine à états, 422 si le motif manque ou si l'heure ne le permet pas.
  L.transition = (state, acc, b, to, now, opts) => {
    opts = opts || {};
    if (!b) return err("Rendez-vous introuvable.", 404);
    if (b.prId !== acc.prId) return err("Ce rendez-vous n'est pas le vôtre.", 403);
    if (!L.canWork(acc)) return err("Compte non validé.", 403);
    if (!(L.TRANSITIONS[b.status] || []).includes(to)) return err(`Transition impossible : « ${b.status} » → « ${to} ».`, 409);
    const motif = (opts.motif || "").trim();
    if ((to === "Refusé" || to === "Annulé") && !motif) return err("Motif obligatoire.");
    if (to === "En cours" && (b.mode !== "video" || now < b.start - C.accesVisioAvantMin * MIN)) return err("La séance vidéo ne peut pas encore démarrer.", 409);
    if (to === "Terminé" && b.status === "Confirmé" && (b.mode !== "cabinet" || now < b.start)) return err(b.mode === "video" ? "Une téléconsultation se termine depuis la salle vidéo (« Terminer la consultation »)." : "La séance n'a pas encore commencé.", 409);
    if (to === "Absent" && now < b.start + (b.mode === "video" ? C.absentApresMin * MIN : 0)) return err(b.mode === "video" ? `« Absent » possible ${C.absentApresMin} min après l'heure prévue.` : "La séance n'a pas encore commencé.", 409);
    const from = b.status;
    b.status = to;
    const pat = L.patient(state, b.patientId);
    const libelle = { "Confirmé": "Confirmé par le praticien", "Refusé": "Refusé", "Annulé": "Annulé par le praticien", "En cours": "Séance démarrée", "Terminé": "Séance terminée", "Absent": "Patient absent", "Expiré": "Expiré sans réponse" }[to];
    b.history.push({ at: now, text: libelle + (motif ? ` — motif : ${motif}` : "") });
    if (to === "Refusé" || to === "Annulé" || to === "Expiré") { b.motifFin = motif; b.history.push({ at: now, text: RECREDIT }); b.recredit = true; }
    if (to === "Confirmé") L.notifyPatient(state, pat, "LAMIFI : votre rendez-vous est confirmé.", now);
    if (to === "Refusé" || to === "Annulé" || to === "Expiré") L.notifyPatient(state, pat, "LAMIFI : un de vos rendez-vous a été annulé. Vous avez été recrédité(e).", now);
    return { ok: true, from, to };
  };
  L.report = (state, acc, b, slotId, motif, now) => {
    if (!b) return err("Rendez-vous introuvable.", 404);
    if (b.prId !== acc.prId) return err("Ce rendez-vous n'est pas le vôtre.", 403);
    if (!["En attente", "Confirmé"].includes(b.status)) return err(`Report impossible depuis « ${b.status} ».`, 409);
    if (!(motif || "").trim()) return err("Motif obligatoire.");
    const s = state.slots.find((x) => x.id === slotId);
    if (!s || s.prId !== acc.prId || L.slotState(state, s) !== "libre" || s.start <= now) return err("Choisissez un créneau libre à venir.", 409);
    const old = b.start;
    b.slotId = s.id; b.start = s.start; b.dur = s.dur;
    b.history.push({ at: now, text: `Reporté du ${L.fmtDT(old)} au ${L.fmtDT(s.start)} — motif : ${motif.trim()}` });
    L.notifyPatient(state, L.patient(state, b.patientId), "LAMIFI : un de vos rendez-vous a été déplacé. Ouvrez l'application pour voir le nouvel horaire.", now);
    return { ok: true };
  };
  L.myBookings = (state, prId) => state.bookings.filter((b) => b.prId === prId).sort((a, b) => a.start - b.start);
  L.demandes = (state, prId) => L.myBookings(state, prId).filter((b) => b.status === "En attente");

  /* ======================= Téléconsultation (UC10) ======================= */
  L.joinCheck = (state, acc, bId, now, device) => {
    const b = state.bookings.find((x) => x.id === bId);
    if (!b || b.prId !== acc.prId) return err("Accès refusé : ce rendez-vous n'est pas rattaché à votre compte.", 403);
    if (["Annulé", "Refusé", "Expiré"].includes(b.status)) return err("Accès refusé : rendez-vous annulé.", 403);
    if (b.mode !== "video") return err("Ce rendez-vous a lieu au cabinet.", 409);
    if (device === "mobile") return err("La téléconsultation praticien se fait sur le web, depuis un ordinateur.", 409);
    if (!["Confirmé", "En cours"].includes(b.status)) return err(b.status === "Terminé" ? "Séance terminée." : "Rendez-vous non confirmé.", 409);
    if (now < b.start - C.accesVisioAvantMin * MIN) return err(`La salle ouvre ${C.accesVisioAvantMin} min avant l'heure (${L.fmtT(b.start - C.accesVisioAvantMin * MIN)}).`, 409);
    if (now > b.start + b.dur * MIN + H && b.status !== "En cours") return err("Le créneau est dépassé.", 409);
    return { ok: true, booking: b };
  };
  // Jeton vidéo : demandé au serveur pour CETTE séance, éphémère ; jamais de clé du fournisseur dans le navigateur.
  L.videoToken = (b, now) => ({ room: "salle-" + L.hash(b.id).toString(36), expiresAt: now + 2 * H });

  /* ======================= Dossiers patients (UC12 · UC13) ======================= */
  L.journal = (state, pat, e) => { pat.journal.unshift(Object.assign({ id: L.uid("acc") }, e)); };
  // Suivi = au moins un RDV validé par le praticien (une demande encore « En attente » n'ouvre pas le dossier).
  L.suivi = (state, prId, patientId) => state.bookings.some((b) => b.prId === prId && b.patientId === patientId && !["En attente", "Refusé", "Annulé", "Expiré"].includes(b.status));
  L.mesPatients = (state, prId) => Object.values(state.patients).filter((p) => L.suivi(state, prId, p.id));
  L.consentActif = (pat, prId) => !!(pat.consents[prId] && pat.consents[prId].on);
  // Ouverture d'un dossier : patient réellement suivi + consentement actif. Chaque tentative (réussie ou non) est inscrite au journal visible par le patient.
  L.openDossier = (state, acc, patientId, now) => {
    const pat = L.patient(state, patientId);
    if (!pat) return err("Patient introuvable.", 404);
    const who = { qui: L.prName(acc), role: acc.specialite, at: now };
    if (!L.canWork(acc)) return err("Compte non validé.", 403);
    if (!L.suivi(state, acc.prId, patientId)) { L.journal(state, pat, Object.assign(who, { action: "Ouverture du dossier", resultat: "Accès refusé (aucun rendez-vous actif)" })); return err("Accès refusé : aucun rendez-vous actif avec ce patient.", 403); }
    if (!L.consentActif(pat, acc.prId)) { L.journal(state, pat, Object.assign(who, { action: "Ouverture du dossier", resultat: "Accès refusé (consentement absent)" })); return err("Accès refusé : le patient n'a pas autorisé (ou a retiré) l'accès à son dossier.", 403); }
    L.journal(state, pat, Object.assign(who, { action: "Ouverture du dossier", resultat: "Autorisé" }));
    return { ok: true, patient: pat };
  };
  const num = (v) => (v === "" || v == null ? null : Number(v));
  L.checkCr = (d) => {
    const e = {};
    ["motif", "symptomes", "plan"].forEach((k) => { if (!(d[k] || "").trim()) e[k] = "Champ requis."; });
    if (d.ta && !/^\d{2,3}\/\d{2,3}$/.test(d.ta.trim())) e.ta = "Format 120/80.";
    const fc = num(d.fc), poids = num(d.poids);
    if (fc !== null && !(fc >= 30 && fc <= 220)) e.fc = "Entre 30 et 220.";
    if (poids !== null && !(poids >= 20 && poids <= 300)) e.poids = "Entre 20 et 300 kg.";
    return e;
  };
  // Compte rendu : visibilité patient enregistrée EXACTEMENT comme cochée ; modification par l'auteur seulement, versions conservées, aucune suppression.
  L.saveCr = (state, acc, patientId, d, crId, now) => {
    const pat = L.patient(state, patientId);
    if (!L.consentActif(pat, acc.prId) || !L.suivi(state, acc.prId, patientId)) return err("Accès refusé.", 403);
    const e = L.checkCr(d);
    if (Object.keys(e).length) return { ok: false, errors: e, code: 422 };
    const data = { motif: d.motif.trim(), symptomes: d.symptomes.trim(), diagnostic: (d.diagnostic || "").trim(), plan: d.plan.trim(), ta: (d.ta || "").trim(), fc: num(d.fc), poids: num(d.poids), visible: d.visible === true || d.visible === "on" || d.visible === "1" };
    if (crId) {
      const cr = pat.dossier.crs.find((c) => c.id === crId);
      if (!cr) return err("Compte rendu introuvable.", 404);
      if (cr.auteurId !== acc.prId) return err("Vous ne pouvez modifier que vos propres comptes rendus.", 403);
      cr.versions.push({ at: now, data: Object.assign({}, cr.data) });
      cr.data = data; cr.updatedAt = now;
      return { ok: true, cr };
    }
    const cr = { id: L.uid("cr"), auteurId: acc.prId, auteur: L.prName(acc), role: acc.specialite, at: now, updatedAt: null, data, versions: [] };
    pat.dossier.crs.unshift(cr);
    if (data.visible) L.notifyPatient(state, pat, "LAMIFI : un nouveau document est disponible dans votre dossier.", now);
    return { ok: true, cr };
  };
  L.addDoc = (state, acc, patientId, name, sizeMo, scan, now) => {
    const pat = L.patient(state, patientId);
    if (!L.consentActif(pat, acc.prId) || !L.suivi(state, acc.prId, patientId)) return err("Accès refusé.", 403);
    const c = L.checkPiece(name, sizeMo, "doc");
    if (!c.ok) return c;
    if (scan !== "ok") return err("Fichier refusé par l'antivirus : il n'a pas été enregistré.");
    const doc = { id: L.uid("doc"), titre: name, auteurId: acc.prId, auteur: L.prName(acc), at: now, tailleMo: sizeMo };
    pat.dossier.docs.unshift(doc);
    return { ok: true, doc };
  };
  L.canPrescribe = (acc) => C.specialitesOrdonnance.includes(acc.specialite);
  L.createOrdo = (state, acc, patientId, lignes, now) => {
    if (!L.canPrescribe(acc)) return err("Ordonnances réservées aux médecins et psychiatres.", 403);
    const pat = L.patient(state, patientId);
    if (!L.consentActif(pat, acc.prId) || !L.suivi(state, acc.prId, patientId)) return err("Accès refusé.", 403);
    const l = (lignes || []).map((x) => x.trim()).filter(Boolean);
    if (!l.length) return err("Ajoutez au moins une ligne de prescription.");
    const o = { id: L.uid("ord"), auteurId: acc.prId, auteur: L.prName(acc), at: now, lignes: l, statut: "En attente de signature", enveloppe: "ENV-" + L.hash(now + patientId).toString(36).toUpperCase(), signedAt: null };
    pat.dossier.ordos.unshift(o);
    return { ok: true, ordo: o };
  };
  L.signOrdo = (state, acc, patientId, ordoId, now) => {
    if (!L.canPrescribe(acc)) return err("Ordonnances réservées aux médecins et psychiatres.", 403);
    const pat = L.patient(state, patientId), o = pat.dossier.ordos.find((x) => x.id === ordoId);
    if (!o || o.auteurId !== acc.prId) return err("Ordonnance introuvable.", 404);
    if (o.statut !== "En attente de signature") return err("Déjà signée.", 409);
    o.statut = "Signée et transmise"; o.signedAt = now;
    L.notifyPatient(state, pat, "LAMIFI : un nouveau document est disponible dans votre dossier.", now);
    return { ok: true };
  };

  /* ======================= Avis (UC11, part praticien) ======================= */
  L.avisPublies = (state, prId) => state.avis.filter((a) => a.prId === prId && a.statut === "Approuvé").sort((a, b) => b.at - a.at);
  L.avisStats = (state, prId) => { const l = L.avisPublies(state, prId); return { n: l.length, moyenne: l.length ? Math.round((l.reduce((s, a) => s + a.note, 0) / l.length) * 10) / 10 : null }; };
  L.approveAvis = (state, avisId, now) => {
    const a = state.avis.find((x) => x.id === avisId);
    if (!a || a.statut !== "En modération") return err("Avis introuvable ou déjà modéré.", 409);
    a.statut = "Approuvé"; a.at = now;
    const acc = L.byPrId(state, a.prId);
    if (acc) L.notify(state, acc, { type: "avis", title: "Nouvel avis publié", body: `${a.note}/5 — ${a.anonyme ? "anonyme" : a.auteur}`, lock: "LAMIFI : un nouvel avis a été publié sur votre profil.", link: { route: "avis" } }, now);
    return { ok: true };
  };

  /* ======================= Support (UC24) ======================= */
  L.createTicket = (state, acc, cat, texte, pj, now) => {
    if (!L.TICKET_CATS.includes(cat)) return err("Choisissez une catégorie.");
    if (!(texte || "").trim()) return err("Décrivez votre demande.");
    const t = { id: L.uid("tck"), num: `TCK-2026-${String(++state.seqTicket).padStart(5, "0")}`, cat, status: "Ouvert", createdAt: now, msgs: [{ from: "praticien", at: now, text: texte.trim(), pj: pj || null }] };
    acc.tickets.unshift(t);
    L.notify(state, acc, { type: "support", title: `Ticket ${t.num} reçu`, body: "Réponse sous 24 h ouvrées.", lock: `LAMIFI : votre demande ${t.num} a bien été reçue.`, link: { route: "support", ticket: t.id } }, now);
    return { ok: true, ticket: t };
  };
  L.replyTicket = (acc, t, texte, pj, now) => {
    if (t.status === "Fermé") return err("Ce ticket est fermé : rouvrez-le ou créez un nouveau ticket.", 409);
    if (!(texte || "").trim()) return err("Message vide.");
    t.msgs.push({ from: "praticien", at: now, text: texte.trim(), pj: pj || null }); t.status = "Ouvert";
    return { ok: true };
  };
  L.agentReply = (state, acc, t, now) => {
    t.msgs.push({ from: "support", at: now, text: "Bonjour, merci pour votre message. Nous avons vérifié votre agenda : tout est en ordre de notre côté. (réponse fictive)" }); t.status = "Répondu";
    L.notify(state, acc, { type: "support", title: `Nouvelle réponse — ${t.num}`, body: "Le support vous a répondu.", lock: `LAMIFI : nouvelle réponse sur votre demande ${t.num}.`, link: { route: "support", ticket: t.id } }, now);
  };
  L.closeTicket = (state, acc, t, now) => {
    t.status = "Fermé"; t.msgs.push({ from: "support", at: now, text: "Ticket clôturé.", system: true });
    L.notify(state, acc, { type: "support", title: `Ticket ${t.num} clôturé`, body: "Votre demande a été clôturée.", lock: `LAMIFI : votre demande ${t.num} est clôturée.`, link: { route: "support", ticket: t.id } }, now);
  };
  L.reopenTicket = (t, now) => { t.status = "Ouvert"; t.msgs.push({ from: "praticien", at: now, text: "Ticket rouvert.", system: true }); };

  /* ======================= Horloge : expirations, rappels idempotents, alerte agenda vide ======================= */
  L.reminders = (state, now) => {
    state.bookings.filter((b) => b.status === "Confirmé" && b.start > now).forEach((b) => {
      const acc = L.byPrId(state, b.prId); if (!acc) return;
      // Le rappel le plus proche qui est dû ; les rappels plus anciens non envoyés sont marqués « dépassés » (pas de rafale, pas de doublon).
      const due = C.rappelsH.filter((h) => now >= b.start - h * H);
      if (!due.length) return;
      const h = Math.min(...due), key = `rappel:${b.id}:${h}`;
      if (acc.sentKeys[key]) return;
      due.forEach((x) => { acc.sentKeys[`rappel:${b.id}:${x}`] = true; });
      L.notify(state, acc, { type: "rappels", title: `Rappel : séance ${h === 1 ? "dans 1 h" : h === 24 ? "demain" : "dans 2 jours"}`, body: `${L.fmtJour(b.start)} à ${L.fmtT(b.start)} · ${b.mode === "video" ? "Téléconsultation" : "Cabinet"}`, lock: `LAMIFI : rappel, séance à ${L.fmtT(b.start)}.`, link: { route: "rdv", id: b.id } }, now);
    });
  };
  L.tick = (state, now) => {
    L.flushQueue(state, now);
    state.bookings.filter((b) => b.status === "En attente" && b.start <= now).forEach((b) => { const acc = L.byPrId(state, b.prId); if (acc) L.transition(state, acc, b, "Expiré", now, {}); });
    L.reminders(state, now);
    Object.values(state.accounts).forEach((acc) => {
      if (acc.statut !== "actif" || acc.deleted) return;
      const vide = !L.futureFree(state, acc.prId, now);
      if (vide && !acc.sentKeys["agenda-vide"]) { acc.sentKeys["agenda-vide"] = true; L.notify(state, acc, { type: "compte", title: "Agenda vide", body: "Vous n'avez plus de créneau libre à venir : vous n'apparaissez plus dans l'annuaire.", lock: "LAMIFI : votre agenda n'a plus de créneau disponible.", link: { route: "agenda", tab: "semaine" } }, now); }
    });
  };
  L.advance = (state, ms) => { const target = state.now + ms; while (state.now < target) { state.now = Math.min(target, state.now + 15 * MIN); L.tick(state, state.now); } };
  L.setNow = (state, t) => { if (t > state.now) L.advance(state, t - state.now); };
  // Saut à une date/heure choisie dans le tiroir « Maquette ».
  // Avancer : le temps s'écoule normalement (rappels, expirations…). Reculer : impossible sans incohérence
  // (séances « terminées » redevenues futures, rappels déjà partis) → on régénère la démo puis on avance jusqu'à la date.
  L.SAUT_MAX_JOURS = 120;
  L.planSaut = (now, t) => {
    if (!Number.isFinite(t)) return { ok: false, err: "Date ou heure invalide." };
    if (t < L.START) return { ok: false, err: "La démo commence le " + L.fmtDT(L.START) + " : choisissez une date ultérieure." };
    if (t > L.START + L.SAUT_MAX_JOURS * D) return { ok: false, err: "Au plus " + L.SAUT_MAX_JOURS + " jours après le début de la démo (" + L.fmtDT(L.START + L.SAUT_MAX_JOURS * D) + ")." };
    return { ok: true, mode: t > now ? "avance" : t < now ? "retour" : "identique" };
  };
  L.sauterA = (state, t, seed) => {
    const p = L.planSaut(state.now, t);
    if (!p.ok) return p;
    let s = state;
    if (p.mode === "retour") { s = seed(); if (state.session && s.accounts[state.session.email]) s.session = { email: state.session.email, since: s.now }; s.online = state.online; }
    L.setNow(s, t);
    return { ok: true, mode: p.mode, state: s };
  };
})(window.LAMIFI);
