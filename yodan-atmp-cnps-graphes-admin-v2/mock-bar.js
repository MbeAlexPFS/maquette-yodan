/*
 * Barre d'outils de maquette déroulable (règle commune des maquettes YODAN, 10/12/2026).
 * Ajoute un bouton « Outils » à `.mock-bar` : repliée, la barre ne montre que le titre (sans sous-titre) et ce bouton.
 * Repliée par défaut sur petit écran (≤ 760 px), dépliée sur PC ; le choix est retenu par le navigateur (confort seulement).
 * Autonome : aucun autre fichier requis, aucune donnée envoyée. Fichier identique dans chaque maquette.
 */
(function () {
  "use strict";
  const CSS = `
.mock-bar-toggle { flex: none; display: inline-flex; align-items: center; gap: .35rem; font: inherit; font-size: .8rem; font-weight: 600; color: inherit;
  background: none; border: 1px solid currentColor; border-radius: 4px; padding: .25rem .6rem; cursor: pointer; opacity: .9; }
.mock-bar-toggle:hover { opacity: 1; }
.mock-bar-toggle:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.mock-bar-toggle .mbt-arrow { display: inline-block; transition: transform .15s; }
.mock-bar.is-collapsed .mock-bar-toggle .mbt-arrow { transform: rotate(-90deg); }
.mock-bar.is-collapsed { flex-wrap: nowrap; align-items: center; row-gap: 0; }
.mock-bar.is-collapsed > :not(.mock-title):not(.mock-bar-toggle) { display: none !important; }
.mock-bar.is-collapsed .mock-title { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.mock-bar.is-collapsed .mock-title span { display: none; }
/* Déplié sur petit écran : la barre ne reste pas collée en haut (elle masquerait la moitié de l'écran au défilement). */
@media (max-width: 760px) { .mock-bar:not(.is-collapsed) { position: static !important; } }
@media print { .mock-bar-toggle { display: none !important; } }`;

  function setup() {
    const bar = document.querySelector(".mock-bar");
    if (!bar || bar.querySelector(".mock-bar-toggle")) { return; }
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);

    const key = "mockBarCollapsed:" + location.pathname;
    let saved = null;
    try { saved = localStorage.getItem(key); } catch (e) { saved = null; }
    const small = window.matchMedia ? window.matchMedia("(max-width: 760px)").matches : window.innerWidth <= 760;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mock-bar-toggle";
    btn.innerHTML = '<span class="mbt-arrow" aria-hidden="true">▾</span><span>Outils</span>';
    btn.title = "Afficher / masquer les outils de la maquette";
    const title = bar.querySelector(".mock-title");
    if (title && title.nextSibling) { bar.insertBefore(btn, title.nextSibling); } else { bar.appendChild(btn); }

    const apply = (collapsed) => {
      bar.classList.toggle("is-collapsed", collapsed);
      btn.setAttribute("aria-expanded", String(!collapsed));
    };
    apply(saved === null ? small : saved === "1");
    btn.addEventListener("click", () => {
      const collapsed = !bar.classList.contains("is-collapsed");
      apply(collapsed);
      try { localStorage.setItem(key, collapsed ? "1" : "0"); } catch (e) { /* stockage indisponible : choix non retenu */ }
    });
  }

  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", setup); } else { setup(); }
})();
