/*
 * Notes de version de la maquette (19/12/2026) : remplacent le long sous-titre de la barre de maquette.
 * Le bouton « Notes de version » (#versions-toggle) ouvre une fenêtre (<dialog> natif) avec l'historique, la plus récente en tête.
 * Pour une nouvelle version : ajouter une entrée EN TÊTE de VERSIONS ; le sous-titre de la barre (version + date) suit seul.
 * Autonome : aucune donnée envoyée.
 */
"use strict";

window.EM_VERSIONS = [
  { version: "v1.13", date: "22/12/2026", items: [
    "Tableau de bord : l'export devient un PDF A4, une capture par section, en-tête et numéro de page sur chaque page.",
  ] },
  { version: "v1.12", date: "21/12/2026", items: [
    "Tableau de bord : export en image PNG haute résolution de l'écran des statistiques (sans filtres ni commandes) ; l'export tableur est supprimé.",
    "L'image montre les 5 parties de « Ce que disent les réponses ».",
    "Alerte non bloquante avant l'export quand le seuil d'anonymat n'est pas respecté (Admin Yodan).",
  ] },
  { version: "v1.11", date: "19/12/2026", items: [
    "Numéro d'assuré au questionnaire général, pour les clients Mutuelle / Assurance seulement (format libre).",
    "Filtre « N° d'assuré » dans les listes Participants, Entretiens et Validation (Admin Yodan, psychologue).",
  ] },
  { version: "v1.10", date: "17/12/2026", items: [
    "Historique d'envoi déroulable sur chaque entretien.",
    "Téléchargement des rapports en lot (ZIP), avec barre de progression et durée estimée.",
  ] },
  { version: "v1.9.1", date: "14/12/2026", items: [
    "Une page participant par client (« Région/entreprise » pour les Mutuelles / Assurances).",
  ] },
  { version: "v1.9", date: "14/12/2026", items: [
    "Libellé « Région/entreprise » pour les clients Mutuelle / Assurance.",
    "E-mail professionnel facultatif par région/entreprise.",
    "Titulaire du compte proposé comme premier participant.",
    "Psychologues facultatifs à la création d'une campagne.",
    "Onglet Équipe Yodan : alignement sur l'application.",
  ] },
  { version: "v1.8", date: "10/12/2026", items: [
    "Listes saisies en tableau (directions : nom + effectif ; participants sans direction).",
    "Jauges A à D avec seuils et score moyen.",
    "Signaux d'alerte dans une carte à part, en nombre de bilans.",
  ] },
  { version: "v1.7", date: "09/12/2026", items: [
    "Jauges graduées par seuils.",
  ] },
  { version: "v1.6.1", date: "07/12/2026", items: [
    "Onglet Entretiens pour l'Admin Yodan.",
    "Réouverture et prolongation de campagne.",
  ] },
  { version: "v1.6", date: "05/12/2026", items: [
    "Rapport du psychologue généré dans l'application.",
    "Campagnes ciblées sur plusieurs directions.",
    "Signaux par question.",
  ] },
];

(function () {
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function setup() {
    const list = window.EM_VERSIONS, last = list[0];
    const sub = document.getElementById("version-label");
    if (sub) { sub.textContent = `maquette ${last.version} · ${last.date}`; }
    const btn = document.getElementById("versions-toggle");
    if (!btn) { return; }

    const dlg = document.createElement("dialog");
    dlg.className = "versions-dialog";
    dlg.setAttribute("aria-labelledby", "versions-title");
    dlg.innerHTML = `<div class="versions-head"><h2 id="versions-title">Notes de version</h2><button type="button" class="versions-close" aria-label="Fermer">×</button></div>
      <ol class="versions-list">${list.map((x) => `<li><h3>${esc(x.version)} <span>${esc(x.date)}</span></h3><ul>${x.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></li>`).join("")}</ol>`;
    document.body.appendChild(dlg);

    /* Repli pour un navigateur sans <dialog>.showModal : la fenêtre s'affiche quand même (attribut open). */
    const open = () => { if (typeof dlg.showModal === "function") { dlg.showModal(); } else { dlg.setAttribute("open", ""); } };
    const close = () => { if (typeof dlg.close === "function") { dlg.close(); } else { dlg.removeAttribute("open"); } };
    btn.addEventListener("click", open);
    dlg.querySelector(".versions-close").addEventListener("click", close);
    /* Clic sur le fond (hors de la fenêtre) : fermeture. Échap ferme nativement. */
    dlg.addEventListener("click", (e) => { if (e.target === dlg) { close(); } });
  }

  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", setup); } else { setup(); }
})();
