/*
 * LAMIFI V2 — Espace patient (maquette) : RÈGLES MÉTIER.
 * Fonctions pures sur l'état (aucun accès au DOM) : l'écran ET les tests de cohérence (tests.js) utilisent les mêmes.
 * Toutes les heures sont en GMT (heure d'Abidjan) : on utilise les getters UTC.
 * Dans l'application réelle, ces règles sont appliquées CÔTÉ SERVEUR (montants, quotas, verrous, droits).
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
  L.fmtLong = (t) => `${L.fmtJour(t)} ${new Date(t).getUTCFullYear()} à ${L.fmtT(t)}`;
  L.money = (n) => `${Math.round(n).toLocaleString("fr-FR").replace(/ | /g, " ")} ${C.devise}`;
  L.dayStart = (t) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
  L.addMonths = (t, n) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()); };
  L.hourOf = (t) => new Date(t).getUTCHours();
  L.hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h; };
  L.pwdHash = (p) => "h$" + L.hash("sel-maquette:" + p).toString(36); // jamais stocké en clair (simulation)
  let seq = 0;
  L.uid = (p) => `${p}-${(Date.now() % 1e6).toString(36)}${(++seq).toString(36)}`;
  const err = (message) => ({ ok: false, err: message });

  /* ======================= Notifications & canaux ======================= */
  L.NOTIF_TYPES = {
    rdv: "Rendez-vous et rappels", paiement: "Paiements et abonnements", resultats: "Tests, débriefings et dossier",
    support: "Support", conseils: "Conseils et actualités",
  };
  L.CANAUX = { push: "Push mobile", email: "E-mail", whatsapp: "WhatsApp", sms: "SMS" };
  L.inQuiet = (prefs, t) => {
    if (!prefs.silence.on) return false;
    const h = L.hourOf(t), a = prefs.silence.debut, b = prefs.silence.fin;
    return a > b ? (h >= a || h < b) : (h >= a && h < b);
  };
  L.quietEnd = (prefs, t) => { // prochaine fin de silence
    let x = L.dayStart(t) + prefs.silence.fin * H;
    if (x <= t) x += D;
    return x;
  };
  L.send = (state, m) => { // dépôt dans la boîte simulée (e-mail / SMS / WhatsApp / push)
    state.outbox.unshift(Object.assign({ id: L.uid("msg"), read: false }, m));
  };
  /*
   * notify : in-app toujours ; push / SMS / WhatsApp selon préférences et heures de silence (mis en file) ; e-mail selon préférences.
   * `lock` = texte générique SANS donnée de santé (push écran verrouillé, SMS, WhatsApp, objet d'e-mail).
   * `transactional` (codes, reçus) : envoyé quoi qu'il arrive sur le canal demandé.
   */
  L.notify = (state, acc, n, at) => {
    at = at == null ? state.now : at;
    acc.notifs.unshift({ id: L.uid("n"), at, type: n.type, title: n.title, body: n.body, link: n.link || null, read: false });
    const p = acc.prefs;
    if (!p.types[n.type] && !n.transactional) return;
    const channels = n.channels || ["push", "email", "whatsapp", "sms"];
    channels.forEach((ch) => {
      if (!n.transactional && !p.canaux[ch]) return;
      const msg = { channel: ch, to: ch === "email" ? acc.email : acc.tel, subject: n.lock, body: ch === "email" ? (n.emailBody || L.genericEmail(acc, n.lock)) : n.lock, at };
      if (ch !== "email" && !n.transactional && L.inQuiet(p, at)) {
        state.queue.push(Object.assign(msg, { releaseAt: L.quietEnd(p, at), email: acc.email }));
      } else L.send(state, msg);
    });
  };
  L.genericEmail = (acc, lock) => `Bonjour ${acc.prenom},\n\n${lock}\nConnectez-vous à votre espace LAMIFI pour en savoir plus.\n\nL'équipe LAMIFI\n(Message automatique — aucune information de santé n'est transmise par e-mail.)`;
  L.flushQueue = (state, t) => {
    state.queue = state.queue.filter((m) => {
      if (m.releaseAt <= t) { const x = Object.assign({}, m, { at: m.releaseAt, deferred: true }); delete x.releaseAt; delete x.email; L.send(state, x); return false; }
      return true;
    });
  };

  /* ======================= Comptes & authentification ======================= */
  L.newAccount = (d, now) => ({
    email: d.email.toLowerCase(), prenom: d.prenom, nom: d.nom, tel: d.tel, langue: d.langue || "fr",
    pwd: L.pwdHash(d.pwd), verified: false, createdAt: now, deleted: false,
    consents: [], profile: {}, subs: [], passes: [], purchases: [], results: [], passations: {},
    dossier: { comptesRendus: [], documents: [], acces: [] }, dossierConsents: {},
    ecoute: { numeros: [], appels: [] }, tickets: [], notifs: [],
    prefs: { types: { rdv: true, paiement: true, resultats: true, support: true, conseils: false }, canaux: { push: true, email: true, whatsapp: false, sms: true }, silence: { on: true, debut: 22, fin: 7 }, langue: d.langue || "fr" },
    devices: [{ id: L.uid("dev"), nom: "Navigateur web (cet appareil)", lastAt: now, current: true }], biometric: false, sentKeys: {}, gifts: [], campagnes: [],
  });
  L.acc = (state) => (state.session ? state.accounts[state.session.email] : null);
  L.validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e || "");
  L.validE164 = (n) => /^\+[1-9]\d{7,14}$/.test(n || "");
  L.normPhone = (n) => (n || "").replace(/[\s.\-()]/g, "");
  L.pwdRules = (p) => ({ longueur: (p || "").length >= 8, chiffre: /\d/.test(p || ""), lettre: /[A-Za-zÀ-ÿ]/.test(p || "") });
  L.pwdOk = (p) => { const r = L.pwdRules(p); return r.longueur && r.chiffre && r.lettre; };

  L.registerStart = (state, d, now) => {
    const e = {};
    if (!d.prenom) e.prenom = "Indiquez votre prénom.";
    if (!d.nom) e.nom = "Indiquez votre nom.";
    if (!L.validEmail(d.email)) e.email = "Adresse e-mail invalide (exemple : prenom@exemple.test).";
    else if (state.accounts[d.email.toLowerCase()] && !state.accounts[d.email.toLowerCase()].deleted) e.email = "Un compte existe déjà avec cet e-mail. Connectez-vous ou utilisez « Mot de passe oublié ».";
    if (!L.validE164(L.normPhone(d.tel))) e.tel = "Numéro au format international, ex. +225 07 00 00 00 01.";
    return e;
  };
  L.sendOtp = (state, email, tel, channel, purpose, now) => {
    const code = String(100000 + (L.hash(email + now + purpose) % 900000));
    state.otp = { email: email.toLowerCase(), code, sentAt: now, realSentAt: Date.now(), tries: 0, channel, purpose };
    L.send(state, { channel, to: channel === "email" ? email : tel, subject: "Votre code LAMIFI", at: now,
      body: channel === "email" ? `Bonjour,\n\nVotre code de vérification LAMIFI est : ${code}\nIl est valable ${C.otp.validiteMin} minutes. Ne le communiquez à personne.\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message.` : `LAMIFI : votre code est ${code} (valable ${C.otp.validiteMin} min). Ne le partagez pas.` });
    return code;
  };
  // realNow : horloge réelle (les délais courts — code 10 min, renvoi 1 min — suivent le temps réel).
  L.checkOtp = (state, code, realNow) => {
    const o = state.otp;
    if (!o) return err("Aucun code en cours. Demandez un nouveau code.");
    if (o.tries >= C.otp.essais) return err("Trop de tentatives. Demandez un nouveau code.");
    if (realNow - o.realSentAt > C.otp.validiteMin * MIN || o.expired) return err("Ce code a expiré. Demandez un nouveau code.");
    if (String(code).trim() !== o.code) { o.tries++; const rest = C.otp.essais - o.tries; return err(rest > 0 ? `Code incorrect. Il vous reste ${rest} essai${rest > 1 ? "s" : ""}.` : "Trop de tentatives. Demandez un nouveau code."); }
    return { ok: true };
  };
  L.canResend = (state, realNow) => !state.otp || realNow - state.otp.realSentAt >= C.otp.renvoiSec * 1000;

  L.login = (state, email, pwd, realNow) => {
    email = (email || "").toLowerCase().trim();
    const f = state.authFails[email] || { count: 0, until: 0 };
    if (f.until > realNow) return err(`Trop de tentatives : connexion bloquée encore ${Math.ceil((f.until - realNow) / MIN)} min.`);
    const acc = state.accounts[email];
    if (!acc || acc.deleted || acc.pwd !== L.pwdHash(pwd)) {
      f.count++;
      if (f.count >= C.connexion.maxEchecs) { f.until = realNow + C.connexion.blocageMin * MIN; f.count = 0; state.authFails[email] = f; return err(`Trop de tentatives : connexion bloquée ${C.connexion.blocageMin} min.`); }
      state.authFails[email] = f;
      return err(`E-mail ou mot de passe incorrect (${C.connexion.maxEchecs - f.count} essai${C.connexion.maxEchecs - f.count > 1 ? "s" : ""} restant${C.connexion.maxEchecs - f.count > 1 ? "s" : ""}).`); // message neutre : ne révèle pas si le compte existe
    }
    if (!acc.verified) return { ok: true, needVerify: true, acc };
    delete state.authFails[email];
    state.session = { email, since: state.now };
    return { ok: true, acc };
  };
  L.resetPassword = (state, acc, pwd, now) => {
    acc.pwd = L.pwdHash(pwd);
    acc.devices = [{ id: L.uid("dev"), nom: "Navigateur web (cet appareil)", lastAt: now, current: true }]; // révocation de toutes les sessions
    acc.biometric = false;
    L.notify(state, acc, { type: "support", title: "Mot de passe modifié", body: "Votre mot de passe a été modifié et toutes vos sessions ont été déconnectées.", lock: "LAMIFI : votre mot de passe a été modifié. Si ce n'est pas vous, contactez le support.", transactional: true, channels: ["email"] }, now);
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
    L.notify(state, acc, { type: "support", title: "Mot de passe modifié", body: "Votre mot de passe a été modifié. Vos autres appareils ont été déconnectés.", lock: "LAMIFI : votre mot de passe a été modifié. Si ce n'est pas vous, contactez le support.", transactional: true, channels: ["email"] }, now);
    return { ok: true, revoked: avant - acc.devices.length };
  };
  L.deleteAccount = (state, acc, pwd, now) => {
    if (acc.pwd !== L.pwdHash(pwd)) return err("Mot de passe incorrect : suppression annulée.");
    // Anonymisation immédiate dans la plateforme ; les sauvegardes existantes suivent leur cycle de conservation (5 ans) — service central.
    const pseudo = "anonyme-" + L.hash(acc.email + now).toString(36);
    state.bookings.forEach((b) => { if (b.patient === acc.email) { b.patient = pseudo; if (b.status === "Programmé") b.status = "Annulé"; } });
    delete state.accounts[acc.email];
    state.anonymises.push({ pseudo, at: now });
    state.session = null;
    return { ok: true, pseudo };
  };

  /* ======================= Offres, quotas, paiements ======================= */
  L.formule = (id) => L.FORMULES.find((f) => f.id === id);
  L.pass = (id) => L.PASS.find((p) => p.id === id);
  L.prixFormule = (f, periode) => (periode === "an" ? Math.round((f.mensuel * 12 * (1 - C.reductionAnnuelle)) / 100) * 100 : f.mensuel);
  // Le montant est TOUJOURS recalculé à partir du catalogue (côté serveur) : aucun montant venant de l'écran n'est accepté.
  L.prixOffre = (o) => (o.kind === "formule" ? L.prixFormule(L.formule(o.id), o.periode) : L.pass(o.id).prix * Math.max(1, Math.min(20, o.qty | 0)));
  L.offreLabel = (o) => (o.kind === "formule" ? `Abonnement ${L.formule(o.id).nom} — ${o.periode === "an" ? "annuel" : "mensuel"}` : `${L.pass(o.id).nom} × ${o.qty}`);

  L.subActive = (acc, now) => acc.subs.find((s) => s.status !== "expiree" && s.start <= now && now < s.periodEnd) || null;
  L.cycleOf = (sub, now) => { // cycles mensuels depuis le début de l'abonnement
    let k = 0;
    while (L.addMonths(sub.start, k + 1) <= now) k++;
    return { start: L.addMonths(sub.start, k), end: L.addMonths(sub.start, k + 1) };
  };
  L.subUsed = (sub, service, now) => { const c = L.cycleOf(sub, now); return sub.usage.filter((u) => u.service === service && u.at >= c.start && u.at < c.end).length; };
  L.subRemaining = (acc, service, now) => { const s = L.subActive(acc, now); if (!s) return 0; return Math.max(0, L.formule(s.formule).quotas[service] - L.subUsed(s, service, now)); };
  L.passesValid = (acc, service, now) => acc.passes.filter((p) => p.service === service && p.restant > 0 && p.expiresAt > now).sort((a, b) => a.expiresAt - b.expiresAt);
  L.passRemaining = (acc, service, now) => L.passesValid(acc, service, now).reduce((s, p) => s + p.restant, 0);
  L.quota = (acc, service, now) => { const a = L.subRemaining(acc, service, now), p = L.passRemaining(acc, service, now); return { abonnement: a, pass: p, total: a + p }; };

  // Décompte d'une unité : source choisie ("abonnement" | "pass") ; pass = celui qui expire le plus tôt.
  L.consume = (acc, service, source, now, what) => {
    if (source === "abonnement") {
      const s = L.subActive(acc, now);
      if (!s || L.subRemaining(acc, service, now) <= 0) return err("Plus d'unité disponible dans votre abonnement ce mois-ci.");
      const u = { id: L.uid("u"), service, at: now, what: what || "" };
      s.usage.push(u);
      return { ok: true, ref: { source, subId: s.id, usageId: u.id, at: now, service } };
    }
    const p = L.passesValid(acc, service, now)[0];
    if (!p) return err("Aucun pass valide pour ce service.");
    p.restant--;
    return { ok: true, ref: { source: "pass", passId: p.id, at: now, service } };
  };
  // Restitution : dans le cycle en cours → l'unité revient à l'abonnement ; sinon (ou paiement direct) → crédit sous forme de pass.
  L.restore = (acc, ref, now) => {
    if (ref.source === "campagne") return "campagne"; // test offert par une campagne : rien à restituer
    if (ref.source === "gratuit") return "gratuit"; // test gratuit : rien à restituer
    if (ref.source === "abonnement") {
      const s = acc.subs.find((x) => x.id === ref.subId);
      if (s && L.subActive(acc, now) === s && L.cycleOf(s, now).start <= ref.at) { s.usage = s.usage.filter((u) => u.id !== ref.usageId); return "abonnement"; }
    } else if (ref.source === "pass") {
      const p = acc.passes.find((x) => x.id === ref.passId);
      if (p && p.expiresAt > now) { p.restant++; return "pass"; }
    }
    const def = L.PASS.find((x) => x.service === ref.service);
    acc.passes.push({ id: L.uid("pass"), service: ref.service, nom: def.nom + " (restitution)", unites: 1, restant: 1, achatAt: now, expiresAt: now + def.validiteJ * D, source: "restitution" });
    return "credit";
  };

  L.genGiftCode = (state) => {
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O/1/I ambigus
    let code;
    do { let h = L.hash(L.uid("g") + Math.random()); code = ""; for (let i = 0; i < 8; i++) { code += A[h % A.length]; h = Math.floor(h / A.length) || L.hash(code + i); } } while (state.giftCodes[code]);
    return code;
  };
  L.fmtGift = (c) => c.slice(0, 4) + "-" + c.slice(4);

  const activateOffer = (state, acc, o, now, source) => {
    if (o.kind === "formule") {
      const cur = L.subActive(acc, now);
      if (cur) { cur.status = "expiree"; cur.periodEnd = now; cur.remplacee = true; } // changement de formule : prise d'effet immédiate (hypothèse)
      const months = o.periode === "an" ? 12 : 1;
      const s = { id: L.uid("sub"), formule: o.id, periode: o.periode, start: now, periodEnd: L.addMonths(now, months), autoRenew: true, status: "active", usage: [], source };
      acc.subs.push(s);
      return s;
    }
    const def = L.pass(o.id);
    const p = { id: L.uid("pass"), service: def.service, nom: def.nom, unites: o.qty, restant: o.qty, achatAt: now, expiresAt: now + def.validiteJ * D, source };
    acc.passes.push(p);
    return p;
  };
  L.recuNum = (state) => `REC-2026-${String(++state.seqRecu).padStart(5, "0")}`;
  /*
   * Paiement (simulé). opts.gift → génère un code cadeau au lieu d'activer l'offre.
   * opts.issue : "ok" | "refus" | "timeout" — simulateur d'opérateur.
   */
  // Hors ligne : seuls les tests (synchronisés au retour du réseau) et les appels (centre d'écoute, urgences) restent possibles.
  L.HORS_LIGNE = "Vous êtes hors ligne : cette action nécessite une connexion. Aucun montant n'a été débité.";
  L.pay = (state, acc, offer, moyen, now, opts) => {
    opts = opts || {};
    if (!state.online) return err("Paiement impossible hors ligne : reconnectez-vous pour payer. Aucun montant n'a été débité.");
    if (opts.issue === "refus") return err("Paiement refusé par l'opérateur (solde insuffisant ou opération annulée). Aucun montant n'a été débité.");
    if (opts.issue === "timeout") return err("L'opérateur n'a pas répondu à temps. Aucun montant n'a été débité ; vous pouvez réessayer.");
    const montant = L.prixOffre(offer);
    const p = { id: L.uid("ach"), at: now, libelle: (opts.gift ? "Cadeau — " : "") + (opts.libelle || L.offreLabel(offer)), montant, moyen, recu: L.recuNum(state), offer, type: opts.gift ? "cadeau" : (opts.type || "achat") };
    let gift = null, activated = null;
    if (opts.gift) {
      const code = L.genGiftCode(state);
      state.giftCodes[code] = { offer, buyer: acc.email, createdAt: now, expiresAt: L.addMonths(now, C.cadeauValiditeMois), usedBy: null, usedAt: null };
      acc.gifts.push(code);
      p.gift = code; gift = code;
    } else if (!opts.noActivate) activated = activateOffer(state, acc, offer, now, "achat");
    acc.purchases.unshift(p);
    L.notify(state, acc, { type: "paiement", title: "Paiement confirmé", body: `${p.libelle} — ${L.money(montant)}. Reçu ${p.recu} disponible dans « Mes achats ».`, lock: "LAMIFI : votre paiement est confirmé. Votre reçu est disponible dans l'application.", transactional: true, channels: ["email"], link: { route: "offres", tab: "achats" },
      emailBody: `Bonjour ${acc.prenom},\n\nMerci pour votre paiement.\nReçu : ${p.recu}\nMontant : ${L.money(montant)}\nMoyen : ${moyen === "carte" ? "Carte bancaire" : "Mobile Money"}\n${gift ? `\nCode cadeau à transmettre : ${L.fmtGift(gift)} (valable jusqu'au ${L.fmtD(state.giftCodes[gift].expiresAt)})\n` : ""}\nLe reçu PDF est disponible dans votre espace (Offres › Mes achats).\n\nL'équipe LAMIFI` }, now);
    return { ok: true, purchase: p, gift, activated };
  };
  L.giftStatus = (g, now) => (g.usedBy ? "Utilisé" : g.expiresAt <= now ? "Expiré" : "Valide");
  L.activateGift = (state, acc, raw, now) => {
    if (!state.online) return err(L.HORS_LIGNE);
    const code = (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const g = state.giftCodes[code];
    if (code.length !== 8 || !g) return err("Code inconnu. Vérifiez les 8 caractères (ex. K7Q2-XM4P).");
    if (g.usedBy) return err("Ce code a déjà été utilisé.");
    if (g.expiresAt <= now) return err("Ce code a expiré.");
    // L'acheteur peut utiliser lui-même son code (ex. cadeau finalement non offert) : comme une carte prépayée, le code vaut pour qui le saisit en premier.
    g.usedBy = acc.email; g.usedAt = now;
    const act = activateOffer(state, acc, g.offer, now, "cadeau");
    acc.purchases.unshift({ id: L.uid("ach"), at: now, libelle: "Code cadeau activé — " + L.offreLabel(g.offer), montant: 0, moyen: "cadeau", recu: null, offer: g.offer, type: "cadeau-recu" });
    L.notify(state, acc, { type: "paiement", title: "Cadeau activé", body: `${L.offreLabel(g.offer)} a été ajouté à votre compte.`, lock: "LAMIFI : un cadeau a été ajouté à votre compte.", channels: ["push"] }, now);
    return { ok: true, offer: g.offer, activated: act };
  };
  L.resilier = (state, acc, sub, motif, now) => {
    sub.autoRenew = false; sub.status = "resiliee"; sub.cancelAt = now; sub.cancelReason = motif || "";
    L.notify(state, acc, { type: "paiement", title: "Résiliation enregistrée", body: `Votre abonnement ${L.formule(sub.formule).nom} ne sera pas renouvelé. Vos droits restent actifs jusqu'au ${L.fmtD(sub.periodEnd)}.`, lock: "LAMIFI : votre résiliation est enregistrée.", channels: ["email"] }, now);
  };
  L.reactiver = (acc, sub) => { sub.autoRenew = true; sub.status = "active"; delete sub.cancelAt; };

  /* ======================= Praticiens, créneaux, réservations ======================= */
  L.praticien = (id) => L.PRATICIENS.find((p) => p.id === id);
  L.prName = (p) => `${p.civ} ${p.prenom} ${p.nom}`;
  L.slotKey = (prId, start) => `${prId}@${start}`;
  // Créneaux déjà pris par d'AUTRES patients fictifs (déterministe pour la démo).
  L.seededBusy = (prId, start) => L.hash(prId + ":" + start) % 10 < 3;
  L.activeStatus = (s) => s === "Programmé" || s === "En cours";
  L.slotTaken = (state, prId, start) => state.bookings.some((b) => b.prId === prId && b.start === start && L.activeStatus(b.status));
  L.slotState = (state, prId, start, email, now) => {
    if (start <= now) return "passé";
    if (L.slotTaken(state, prId, start) || L.seededBusy(prId, start)) return "pris";
    const lk = state.locks[L.slotKey(prId, start)];
    if (lk && lk.until > now && lk.email !== email) return "verrouillé";
    return "libre";
  };
  L.slots = (prId, from, to) => {
    const p = L.praticien(prId), out = [];
    for (let d = L.dayStart(from); d < to; d += D) {
      const hours = p.agenda[new Date(d).getUTCDay()] || [];
      hours.forEach((h) => { const t = d + h * H; if (t >= from && t < to) out.push(t); });
    }
    return out;
  };
  L.nextFree = (state, prId, email, now) => L.slots(prId, now, now + 21 * D).find((t) => L.slotState(state, prId, t, email, now) === "libre") || null;
  L.lockSlot = (state, prId, start, email, now) => {
    if (!state.online) return err(L.HORS_LIGNE);
    const st = L.slotState(state, prId, start, email, now);
    if (st !== "libre") return err(st === "verrouillé" ? "Ce créneau est en cours de réservation par un autre patient. Choisissez-en un autre ou réessayez dans quelques minutes." : "Ce créneau n'est plus disponible.");
    state.locks[L.slotKey(prId, start)] = { email, until: now + C.verrouCreneauMin * MIN };
    return { ok: true, until: state.locks[L.slotKey(prId, start)].until };
  };
  L.releaseLock = (state, prId, start, email) => { const k = L.slotKey(prId, start); if (state.locks[k] && state.locks[k].email === email) delete state.locks[k]; };
  L.purgeLocks = (state, now) => { Object.keys(state.locks).forEach((k) => { if (state.locks[k].until <= now) delete state.locks[k]; }); };

  /*
   * Réservation. pay = "abonnement" | "pass" | "paiement" (paiement en ligne direct, simulé).
   * Statut initial : « Programmé ». Zéro double réservation : refus si le créneau n'est plus libre pour ce patient.
   */
  L.book = (state, acc, req, now, payOpts) => {
    if (!state.online) return err(L.HORS_LIGNE);
    const k = L.slotKey(req.prId, req.start);
    const lk = state.locks[k];
    // Le verrou de 15 min (posé au choix du créneau) est obligatoire : sans lui, ou s'il a expiré, la réservation est refusée.
    if (lk && lk.email !== acc.email && lk.until > now) return err("Ce créneau est en cours de réservation par un autre patient. Aucun montant n'a été débité.");
    if (!lk || lk.email !== acc.email || lk.until <= now) { if (lk && lk.email === acc.email) delete state.locks[k]; return err("Le délai de 15 minutes est dépassé : le créneau a été libéré. Choisissez à nouveau un créneau. Aucun montant n'a été débité."); }
    if (L.slotState(state, req.prId, req.start, acc.email, now) !== "libre") return err("Ce créneau vient d'être réservé par quelqu'un d'autre. Aucun montant n'a été débité.");
    const p = L.praticien(req.prId);
    if (!p.modes.includes(req.mode)) return err("Ce mode de consultation n'est pas proposé par ce praticien.");
    let ref, purchase = null;
    if (req.pay === "paiement") {
      const r = L.pay(state, acc, { kind: "pass", id: "pass-consultation", qty: 1 }, req.moyen || "momo", now, Object.assign({ noActivate: true, type: "consultation", libelle: `Consultation — ${L.prName(p)} — ${L.fmtDT(req.start)}` }, payOpts));
      if (!r.ok) return r;
      purchase = r.purchase;
      ref = { source: "paiement", purchaseId: purchase.id, at: now, service: "consultation" };
    } else {
      const r = L.consume(acc, "consultation", req.pay, now, "rdv");
      if (!r.ok) return r;
      ref = r.ref;
    }
    delete state.locks[k];
    const b = { id: L.uid("rdv"), prId: req.prId, start: req.start, mode: req.mode, patient: acc.email, status: "Programmé", pay: ref, createdAt: now,
      history: [{ at: now, text: "Réservé — statut « Programmé »" }], reminders: {}, review: null, visio: null };
    [48, 24, 1].forEach((h) => { if (req.start - h * H <= now) b.reminders[h] = "sans objet"; });
    state.bookings.push(b);
    if (req.share) L.setConsent(state, acc, req.prId, "accorde", now, "lors de la réservation");
    L.notify(state, acc, { type: "rdv", title: "Rendez-vous confirmé", body: `${L.prName(p)} — ${L.fmtLong(req.start)} (${req.mode === "video" ? "téléconsultation" : "au cabinet"}).`, lock: `LAMIFI : votre rendez-vous du ${L.fmtD(req.start)} à ${L.fmtT(req.start)} est enregistré.`, link: { route: "rdv" } }, now);
    return { ok: true, booking: b, purchase };
  };

  // Politique d'annulation : ≥ 48 h → restitution ou report ; 24–48 h → report seulement (hypothèse) ; < 24 h → ni restitution ni report.
  L.cancelPolicy = (b, now) => {
    const h = (b.start - now) / H;
    if (h >= 48) return { zone: "libre", restitution: true, report: true, texte: "Plus de 48 h avant la séance : annulation sans pénalité, l'unité vous est restituée. Vous pouvez aussi reporter." };
    if (h >= 24) return { zone: "intermediaire", restitution: false, report: true, texte: "Entre 24 h et 48 h avant la séance : l'annulation n'est pas remboursée, mais vous pouvez reporter gratuitement." };
    return { zone: "tardive", restitution: false, report: false, texte: "Moins de 24 h avant la séance : la séance ne peut être ni remboursée ni reportée." };
  };
  L.cancel = (state, acc, b, now) => {
    if (b.status !== "Programmé" || b.start <= now) return err("Ce rendez-vous ne peut plus être annulé.");
    const pol = L.cancelPolicy(b, now);
    let rest = null;
    if (pol.restitution) rest = L.restore(acc, b.pay, now);
    b.status = "Annulé"; b.cancelledAt = now;
    b.history.push({ at: now, text: "Annulé par le patient" + (rest ? (rest === "abonnement" ? " — unité restituée à l'abonnement" : " — crédit consultation ajouté") : " — sans restitution") });
    L.notify(state, acc, { type: "rdv", title: "Rendez-vous annulé", body: `Séance du ${L.fmtDT(b.start)} annulée. ${rest ? "Votre unité de consultation vous a été restituée." : "Aucune restitution (politique d'annulation)."}`, lock: "LAMIFI : votre rendez-vous a été annulé.", link: { route: "rdv" } }, now);
    return { ok: true, restitution: rest, policy: pol };
  };
  L.reportTargets = (state, b, now) => L.slots(b.prId, now, b.start + C.reportMaxJours * D + 1).filter((t) => t !== b.start && L.slotState(state, b.prId, t, b.patient, now) === "libre");
  L.report = (state, acc, b, newStart, now) => {
    if (b.status !== "Programmé" || !L.cancelPolicy(b, now).report) return err("Ce rendez-vous ne peut plus être reporté (moins de 24 h avant la séance).");
    if (newStart > b.start + C.reportMaxJours * D) return err("Le report doit se faire dans les 2 semaines suivant la date initiale.");
    if (L.slotState(state, b.prId, newStart, acc.email, now) !== "libre") return err("Ce créneau n'est plus disponible.");
    const old = b.start;
    b.start = newStart; b.reports = (b.reports || 0) + 1; b.reminders = {};
    [48, 24, 1].forEach((h) => { if (newStart - h * H <= now) b.reminders[h] = "sans objet"; });
    b.history.push({ at: now, text: `Reporté du ${L.fmtDT(old)} au ${L.fmtDT(newStart)}` });
    L.notify(state, acc, { type: "rdv", title: "Rendez-vous reporté", body: `Nouvelle date : ${L.fmtLong(newStart)}.`, lock: `LAMIFI : votre rendez-vous est déplacé au ${L.fmtD(newStart)} à ${L.fmtT(newStart)}.`, link: { route: "rdv" } }, now);
    return { ok: true };
  };

  /* ---------- Téléconsultation ---------- */
  L.canJoin = (b, now) => b.mode === "video" && L.activeStatus(b.status) && now >= b.start - C.accesVisioAvantMin * MIN && now < b.start + 60 * MIN;
  L.joinCheck = (state, email, bId, now) => { // contrôle d'accès à la salle (HTTP 403 sinon)
    const b = state.bookings.find((x) => x.id === bId);
    if (!b || b.patient !== email || b.status === "Annulé") return { ok: false, code: 403, err: "Accès refusé (403) : cette salle ne vous est pas destinée ou le rendez-vous est annulé." };
    if (!L.canJoin(b, now)) return { ok: false, code: 425, err: `La salle ouvre ${C.accesVisioAvantMin} minutes avant l'heure du rendez-vous.` };
    return { ok: true, booking: b };
  };
  L.praticienStart = (b, now) => { if (b.status === "Programmé") { b.status = "En cours"; b.history.push({ at: now, text: "Séance démarrée par le praticien — statut « En cours »" }); } };
  // Seul le praticien clôture la séance.
  L.praticienEnd = (state, b, now, auto) => {
    if (!L.activeStatus(b.status)) return;
    b.status = "Terminé"; b.endedAt = now;
    b.history.push({ at: now, text: auto ? "Séance clôturée par le praticien (simulation automatique) — statut « Terminé »" : "Séance clôturée par le praticien — statut « Terminé »" });
    const acc = state.accounts[b.patient];
    if (!acc) return;
    const p = L.praticien(b.prId);
    acc.dossier.comptesRendus.unshift({ id: L.uid("cr"), at: now, auteur: L.prName(p), role: p.specialite, titre: `Compte rendu — séance du ${L.fmtD(b.start)}`, texte: "Synthèse de séance (texte fictif) : points abordés, ressources identifiées et pistes de travail convenues ensemble. Prochaine étape proposée : séance de suivi sous 2 à 3 semaines.", visible: true });
    acc.dossier.documents.unshift({ id: L.uid("doc"), at: now, titre: `Compte rendu de séance — ${L.fmtD(b.start)}.pdf`, auteur: L.prName(p) });
    L.logAccess(acc, { at: now, qui: L.prName(p), role: p.specialite, action: "Ajout d'un compte rendu", resultat: "autorisé" });
    L.notify(state, acc, { type: "rdv", title: "Votre avis compte", body: `Comment s'est passée votre séance avec ${L.prName(p)} ? Donnez votre avis en 30 secondes.`, lock: "LAMIFI : votre séance est terminée. Donnez votre avis dans l'application.", link: { route: "rdv", review: b.id }, channels: ["push"] }, now);
  };

  /* ---------- Avis ---------- */
  L.canReview = (b) => b.status === "Terminé" && !b.review;
  L.submitReview = (state, b, note, commentaire, anonyme, now) => {
    if (!L.canReview(b)) return err(b.review ? "Vous avez déjà donné votre avis pour cette séance." : "Vous pourrez donner votre avis une fois la séance terminée.");
    if (!(note >= 1 && note <= 5)) return err("Choisissez une note de 1 à 5 étoiles.");
    const acc = state.accounts[b.patient];
    b.review = { note, commentaire: (commentaire || "").trim().slice(0, 500), anonyme: !!anonyme, auteur: anonyme ? "Anonyme" : acc.prenom, at: now, statut: "En modération" };
    return { ok: true };
  };
  L.moderate = (b, ok) => { if (b.review && b.review.statut === "En modération") b.review.statut = ok ? "Publié" : "Refusé"; };
  L.reviewsOf = (state, prId) => {
    const list = (L.AVIS_INITIAUX[prId] || []).map(([note, commentaire, auteur]) => ({ note, commentaire, auteur }));
    state.bookings.forEach((b) => { if (b.prId === prId && b.review && b.review.statut === "Publié") list.push(b.review); });
    return list;
  };
  L.rating = (state, prId) => { const l = L.reviewsOf(state, prId); return { n: l.length, avg: l.length ? l.reduce((s, r) => s + r.note, 0) / l.length : 0 }; };

  /* ======================= Dossier & consentements ======================= */
  L.logAccess = (acc, e) => { acc.dossier.acces.unshift(Object.assign({ id: L.uid("acc") }, e)); };
  L.setConsent = (state, acc, prId, status, now, contexte) => {
    const c = acc.dossierConsents[prId] || { history: [] };
    c.status = status; c.at = now; c.history.push({ at: now, status, contexte: contexte || "" });
    acc.dossierConsents[prId] = c;
  };
  L.hasConsent = (acc, prId) => !!(acc.dossierConsents[prId] && acc.dossierConsents[prId].status === "accorde");
  L.praticienOpens = (state, acc, prId, now) => {
    const p = L.praticien(prId), ok = L.hasConsent(acc, prId);
    L.logAccess(acc, { at: now, qui: L.prName(p), role: p.specialite, action: "Ouverture du dossier", resultat: ok ? "autorisé" : "refusé — pas de consentement" });
    return ok;
  };
  L.ADMIN = { qui: "Dr A. Kouamé (fictif)", role: "Administrateur YODAN — médecin psychologue" };
  L.adminOpens = (state, acc, motif, now) => { L.logAccess(acc, { at: now, qui: L.ADMIN.qui, role: L.ADMIN.role, action: "Ouverture du dossier", motif: motif || "Contrôle qualité", resultat: "autorisé — tracé" }); };
  L.imc = (pr) => (pr && pr.taille && pr.poids ? pr.poids / Math.pow(pr.taille / 100, 2) : null);
  L.PROFIL_CHAMPS = [ // profil préalable (débriefing / tests) — consentement santé distinct
    ["naissance", "Date de naissance"], ["sexe", "Sexe"], ["situation", "Situation matrimoniale"], ["enfants", "Nombre d'enfants"],
    ["profession", "Profession / secteur"], ["antecedents", "Antécédents de santé"], ["traitements", "Traitements en cours"],
    ["taille", "Taille (cm)"], ["poids", "Poids (kg)"], ["allergies", "Allergies"],
  ];
  L.profilComplet = (acc) => acc.consents.some((c) => c.type === "sante") && L.PROFIL_CHAMPS.every(([k]) => acc.profile[k] !== undefined && acc.profile[k] !== "");
  L.age = (naiss, now) => { if (!naiss) return null; const b = new Date(naiss + "T00:00:00Z"), n = new Date(now); let a = n.getUTCFullYear() - b.getUTCFullYear(); if (n.getUTCMonth() < b.getUTCMonth() || (n.getUTCMonth() === b.getUTCMonth() && n.getUTCDate() < b.getUTCDate())) a--; return a; };

  /* ======================= Tests psychométriques ======================= */
  L.visibleIdx = (test, resp) => test.items.map((_, i) => i).filter((i) => !(test.skip && test.skip(i, resp)));
  L.respArray = (test, pass) => test.items.map((_, i) => (test.skip && test.skip(i, L.respMap(pass)) ? 0 : (pass.responses[i] ? pass.responses[i].v : null)));
  L.respMap = (pass) => { const m = {}; Object.keys(pass.responses).forEach((k) => { m[k] = pass.responses[k].v; }); return m; };
  // Démarrage : une seule passation en cours par test ; une unité « test » est réservée (restituée si abandon / expiration sans score).
  L.estGratuit = (testId) => (L.CONFIG.testsGratuits || []).includes(testId);
  L.startPassation = (state, acc, testId, source, now) => {
    if (acc.passations[testId]) return { ok: true, pass: acc.passations[testId], resumed: true };
    if (!L.profilComplet(acc)) return err("Complétez d'abord votre profil (Mon compte › Profil de santé).");
    const camp = source === "campagne" ? (acc.campagnes || []).find((c) => c.testId === testId && !c.done && c.until > now) : null;
    if (source === "campagne" && !camp) return err("Cette invitation n'est plus valable.");
    const r = camp ? { ok: true, ref: { source: "campagne", campagneId: camp.id, service: "test", at: now } }
      : L.estGratuit(testId) ? { ok: true, ref: { source: "gratuit", service: "test", at: now } } // test gratuit : aucun crédit consommé
      : L.consume(acc, "test", source, now, testId);
    if (!r.ok) return err("Aucun test disponible : choisissez un abonnement ou un pass test.");
    acc.passations[testId] = { testId, startedAt: now, lastAt: now, responses: {}, idx: 0, ref: r.ref, offline: !state.online };
    return { ok: true, pass: acc.passations[testId] };
  };
  // La dernière réponse horodatée par question fait foi.
  L.answer = (acc, testId, idx, v, now, appareil) => {
    const p = acc.passations[testId];
    if (!p) return err("Aucune passation en cours.");
    const cur = p.responses[idx];
    if (!cur || cur.at <= now) p.responses[idx] = { v, at: now, appareil: appareil || "web" };
    p.lastAt = now;
    return { ok: true };
  };
  L.passComplete = (test, pass) => { const m = L.respMap(pass); return L.visibleIdx(test, m).every((i) => m[i] !== undefined); };
  L.abandon = (state, acc, testId, now) => { const p = acc.passations[testId]; if (!p) return; L.restore(acc, p.ref, now); delete acc.passations[testId]; };
  // Fin : le score est calculé par le moteur (côté serveur). Hors ligne : enregistré « à synchroniser » ; l'alerte d'urgence, elle, est locale.
  L.finish = (state, acc, testId, now) => {
    const test = L.test(testId), p = acc.passations[testId];
    if (!p || !L.passComplete(test, p)) return err("Répondez à toutes les questions avant de valider.");
    const responses = L.respArray(test, p);
    const result = test.score(responses);
    const res = { id: L.uid("res"), testId, at: now, responses, result, moteur: `${test.court} v1.0`, pendingSync: !state.online, debrief: null };
    acc.results.unshift(res);
    if (p.ref.source === "campagne") { const c = (acc.campagnes || []).find((x) => x.id === p.ref.campagneId); if (c) c.done = true; }
    delete acc.passations[testId];
    if (state.online) L.addResultDoc(acc, res);
    return { ok: true, res };
  };
  L.addResultDoc = (acc, res) => { acc.dossier.documents.unshift({ id: L.uid("doc"), at: res.at, titre: `Résultats ${L.test(res.testId).court} — ${L.fmtD(res.at)}.pdf`, auteur: "LAMIFI (calcul automatique)" }); };
  L.sync = (state, acc, now) => { let n = 0; acc.results.forEach((r) => { if (r.pendingSync) { r.pendingSync = false; r.syncAt = now; L.addResultDoc(acc, r); n++; } }); return n; };
  L.expirePassations = (state, acc, now) => {
    Object.keys(acc.passations).forEach((id) => {
      const p = acc.passations[id];
      if (now - p.lastAt > C.passationExpirationH * H) {
        L.restore(acc, p.ref, now); delete acc.passations[id];
        L.notify(state, acc, { type: "resultats", title: "Passation expirée", body: `Votre passation « ${L.test(id).nom} » est restée inactive plus de 24 h : elle a expiré et votre unité test vous a été restituée.`, lock: "LAMIFI : une passation inactive a expiré ; votre crédit vous a été rendu.", channels: ["push"] }, now);
      }
    });
  };
  L.history = (acc, testId) => acc.results.filter((r) => r.testId === testId && !r.pendingSync).sort((a, b) => a.at - b.at);

  /* ---------- Débriefing ---------- */
  L.DEBRIEF_STATUTS = ["En attente", "Pris en charge", "Clôturé"];
  L.CONSULTANTE = "Mme E. Kra (fictive), consultante interne YODAN";
  L.requestDebrief = (state, acc, resId, pay, now, payOpts) => {
    if (!state.online) return err(L.HORS_LIGNE);
    const res = acc.results.find((r) => r.id === resId);
    if (!res) return err("Résultat introuvable.");
    if (res.pendingSync) return err("Ce résultat sera disponible après synchronisation.");
    if (res.debrief) return err("Un débriefing a déjà été demandé pour ce résultat.");
    let ref;
    if (pay === "paiement") {
      const r = L.pay(state, acc, { kind: "pass", id: "pass-debriefing", qty: 1 }, (payOpts && payOpts.moyen) || "momo", now, Object.assign({ noActivate: true, type: "debriefing", libelle: `Débriefing ${L.test(res.testId).court} du ${L.fmtD(res.at)}` }, payOpts));
      if (!r.ok) return r;
      ref = { source: "paiement", purchaseId: r.purchase.id, at: now, service: "debriefing" };
    } else {
      const r = L.consume(acc, "debriefing", pay, now, resId);
      if (!r.ok) return r;
      ref = r.ref;
    }
    res.debrief = { status: "En attente", requestedAt: now, dueAt: now + C.debriefing.delaiH * H, ref, cr: null };
    L.notify(state, acc, { type: "resultats", title: "Débriefing demandé", body: `Un consultant prendra en charge votre demande sous ${C.debriefing.delaiH} h (avant le ${L.fmtDT(res.debrief.dueAt)}).`, lock: "LAMIFI : votre demande a bien été enregistrée.", link: { route: "tests", res: res.id }, channels: ["push", "email"] }, now);
    return { ok: true, debrief: res.debrief };
  };
  L.debriefTake = (state, acc, res, now) => {
    if (!res.debrief || res.debrief.status !== "En attente") return;
    res.debrief.status = "Pris en charge"; res.debrief.takenAt = now; res.debrief.consultant = L.CONSULTANTE;
    L.logAccess(acc, { at: now, qui: L.CONSULTANTE, role: "Consultante interne (débriefing)", action: `Lecture des résultats ${L.test(res.testId).court}`, resultat: "autorisé — demande de débriefing" });
    L.notify(state, acc, { type: "resultats", title: "Débriefing pris en charge", body: "Votre consultant a pris en charge votre demande. Vous serez prévenu(e) dès que le compte rendu sera disponible.", lock: "LAMIFI : du nouveau sur votre demande. Ouvrez l'application.", link: { route: "tests", res: res.id }, channels: ["push"] }, now);
  };
  L.debriefClose = (state, acc, res, now) => {
    if (!res.debrief || res.debrief.status !== "Pris en charge") return;
    res.debrief.status = "Clôturé"; res.debrief.closedAt = now;
    res.debrief.cr = "Compte rendu de débriefing (texte fictif) : lecture commentée de vos résultats, points de vigilance, ressources proposées (centre d'écoute, exercices de respiration, consultation si besoin). Ce compte rendu ne constitue pas un diagnostic médical.";
    acc.dossier.documents.unshift({ id: L.uid("doc"), at: now, titre: `Compte rendu de débriefing ${L.test(res.testId).court} — ${L.fmtD(now)}.pdf`, auteur: L.CONSULTANTE });
    L.notify(state, acc, { type: "resultats", title: "Compte rendu disponible", body: "Le compte rendu de votre débriefing est disponible.", lock: "LAMIFI : un nouveau document vous attend dans l'application.", link: { route: "tests", res: res.id }, channels: ["push", "email"] }, now);
  };

  /* ======================= Centre d'écoute ======================= */
  L.ecouteOuvert = (now) => { const h = L.hourOf(now); return h >= C.ecoute.ouverture && h < C.ecoute.fermeture; };
  L.maskNum = (e164) => { const n = e164.replace(/\D/g, ""); return "+" + n.slice(0, 3) + " " + n.slice(3, 5) + " •• •• •• " + n.slice(-2); };
  L.addNumero = (acc, raw, libelle, now) => {
    const n = L.normPhone(raw);
    if (!L.validE164(n)) return err("Format international attendu (E.164), ex. +2250700000001.");
    if (acc.ecoute.numeros.some((x) => x.e164 === n)) return err("Ce numéro est déjà enregistré.");
    if (acc.ecoute.numeros.length >= C.ecoute.maxNumeros) return err(`Maximum ${C.ecoute.maxNumeros} numéros autorisés. Supprimez-en un pour en ajouter un autre.`);
    acc.ecoute.numeros.push({ id: L.uid("num"), e164: n, libelle: (libelle || "").trim().slice(0, 30), at: now });
    return { ok: true };
  };
  L.removeNumero = (acc, id) => { acc.ecoute.numeros = acc.ecoute.numeros.filter((x) => x.id !== id); };
  L.simulateCall = (state, acc, fromE164, minutes, now) => {
    const num = acc.ecoute.numeros.find((x) => x.e164 === fromE164);
    if (!num) return err("Appel refusé : ce numéro n'est pas autorisé sur votre compte.");
    if (!L.ecouteOuvert(now)) return err(`Appel non pris : le centre d'écoute est ouvert de ${C.ecoute.ouverture}h à ${C.ecoute.fermeture}h.`);
    const q = L.quota(acc, "ecoute", now);
    if (q.total <= 0) return err("Appel refusé : solde d'appels épuisé.");
    const r = L.consume(acc, "ecoute", q.abonnement > 0 ? "abonnement" : "pass", now, "appel");
    acc.ecoute.appels.unshift({ id: L.uid("call"), at: now, minutes, numeroId: num.id, masque: L.maskNum(num.e164), source: r.ref.source, ref: r.ref });
    return { ok: true };
  };

  /* ======================= Support ======================= */
  L.TICKET_CATS = ["Compte et connexion", "Paiement et abonnement", "Rendez-vous", "Téléconsultation", "Tests et résultats", "Autre"];
  L.createTicket = (state, acc, cat, texte, pj, now) => {
    if (!cat) return err("Choisissez une catégorie.");
    if (!texte || texte.trim().length < 10) return err("Décrivez votre demande (10 caractères minimum).");
    const t = { id: L.uid("tck"), num: `TCK-2026-${String(++state.seqTicket).padStart(5, "0")}`, cat, status: "Ouvert", createdAt: now, msgs: [{ from: "patient", at: now, text: texte.trim(), pj: pj || null }] };
    acc.tickets.unshift(t);
    L.notify(state, acc, { type: "support", title: `Ticket ${t.num} reçu`, body: "Votre demande a bien été reçue. Notre équipe vous répond sous 24 h ouvrées.", lock: `LAMIFI : votre demande ${t.num} a bien été reçue.`, channels: ["email"], link: { route: "support", ticket: t.id } }, now);
    return { ok: true, ticket: t };
  };
  L.replyTicket = (acc, t, texte, pj, now) => {
    if (t.status === "Fermé") return err("Ce ticket est fermé : rouvrez-le ou créez un nouveau ticket.");
    if (!texte || !texte.trim()) return err("Écrivez votre message.");
    t.msgs.push({ from: "patient", at: now, text: texte.trim(), pj: pj || null }); t.status = "Ouvert";
    return { ok: true };
  };
  L.agentReply = (state, acc, t, now) => {
    if (t.status === "Fermé") return;
    t.msgs.push({ from: "support", at: now, text: "Bonjour, merci pour votre message. Nous avons vérifié votre compte : tout est en ordre de notre côté. Pouvez-vous nous confirmer si le problème persiste ? (réponse fictive)" });
    t.status = "Répondu";
    L.notify(state, acc, { type: "support", title: `Nouvelle réponse — ${t.num}`, body: "Le support vous a répondu.", lock: `LAMIFI : nouvelle réponse sur votre demande ${t.num}.`, channels: ["push", "email"], link: { route: "support", ticket: t.id } }, now);
  };
  L.closeTicket = (state, acc, t, now) => {
    t.status = "Fermé"; t.closedAt = now;
    t.msgs.push({ from: "support", at: now, text: "Nous clôturons ce ticket. N'hésitez pas à le rouvrir si besoin.", system: true });
    L.notify(state, acc, { type: "support", title: `Ticket ${t.num} clôturé`, body: "Votre demande a été clôturée.", lock: `LAMIFI : votre demande ${t.num} est clôturée.`, channels: ["push", "email"], link: { route: "support", ticket: t.id } }, now);
  };
  L.reopenTicket = (t, now) => { t.status = "Ouvert"; t.msgs.push({ from: "patient", at: now, text: "Ticket rouvert.", system: true }); };

  /* ======================= Horloge : événements planifiés ======================= */
  L.tick = (state, t) => {
    L.flushQueue(state, t);
    L.purgeLocks(state, t);
    Object.values(state.accounts).forEach((acc) => {
      if (!acc.verified) return;
      // Abonnements : rappels J-30 / J-7 / J-1, renouvellement automatique ou expiration.
      acc.subs.forEach((s) => {
        if (s.status === "expiree") return;
        const f = L.formule(s.formule), periodDays = s.periode === "an" ? 365 : 30;
        [30, 7, 1].forEach((j) => {
          const key = `sub:${s.id}:${s.periodEnd}:J-${j}`;
          if (j < periodDays && !acc.sentKeys[key] && t >= s.periodEnd - j * D && t < s.periodEnd) {
            acc.sentKeys[key] = true;
            L.notify(state, acc, { type: "paiement", title: `Abonnement : J-${j}`, body: s.autoRenew ? `Votre abonnement ${f.nom} sera renouvelé automatiquement le ${L.fmtD(s.periodEnd)} (${L.money(L.prixFormule(f, s.periode))}). Vous pouvez le résilier avant cette date.` : `Votre abonnement ${f.nom} prend fin le ${L.fmtD(s.periodEnd)}.`, lock: `LAMIFI : votre abonnement arrive à échéance le ${L.fmtD(s.periodEnd)}.`, link: { route: "offres" } }, t);
          }
        });
        if (t >= s.periodEnd) {
          if (s.autoRenew) {
            const offer = { kind: "formule", id: s.formule, periode: s.periode };
            L.pay(state, acc, offer, "momo", s.periodEnd, { noActivate: true, type: "renouvellement", libelle: "Renouvellement — " + L.offreLabel(offer) });
            s.periodEnd = L.addMonths(s.periodEnd, s.periode === "an" ? 12 : 1);
          } else {
            s.status = "expiree";
            L.notify(state, acc, { type: "paiement", title: "Abonnement terminé", body: `Votre abonnement ${f.nom} est arrivé à échéance. Vos pass restent utilisables jusqu'à leur date de validité.`, lock: "LAMIFI : votre abonnement est arrivé à échéance.", link: { route: "offres" } }, s.periodEnd);
          }
        }
      });
      // Rendez-vous : rappels 48 h / 24 h / 1 h (jamais en double), clôture simulée par le praticien.
      state.bookings.filter((b) => b.patient === acc.email).forEach((b) => {
        if (b.status === "Programmé") {
          const due = [48, 24, 1].filter((h) => !b.reminders[h] && t >= b.start - h * H && t < b.start);
          if (due.length) {
            const h = Math.min(...due);
            due.forEach((x) => { b.reminders[x] = x === h ? "envoyé" : "ignoré (rappel plus récent envoyé)"; });
            const quand = h === 1 ? "dans 1 heure" : h === 24 ? "demain" : "dans 2 jours";
            L.notify(state, acc, { type: "rdv", title: `Rappel : rendez-vous ${quand}`, body: `${L.prName(L.praticien(b.prId))} — ${L.fmtLong(b.start)}${b.mode === "video" ? ". La salle ouvre 10 min avant." : "."}`, lock: `LAMIFI : rappel, rendez-vous ${quand} à ${L.fmtT(b.start)}.`, link: { route: "rdv" } }, b.start - h * H);
          }
        }
        if (L.activeStatus(b.status) && t >= b.start + 60 * MIN) L.praticienEnd(state, b, b.start + C.dureeSeanceMin * MIN, true);
      });
      L.expirePassations(state, acc, t);
    });
  };
  L.advance = (state, ms) => {
    const target = state.now + ms, step = 15 * MIN;
    while (state.now < target) { state.now = Math.min(target, state.now + step); L.tick(state, state.now); }
  };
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
