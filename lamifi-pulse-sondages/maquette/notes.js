/* MAQUETTE — panneau Notes UX : ce qui change par rapport à l'application actuelle, et questions à valider. */
(function () {
  "use strict";

  var COMMON =
    "<h2>Mise à jour de Lamifi Pulse</h2>" +
    "<p>Ce sont les <strong>écrans actuels de l'application</strong> (mêmes vues, CSS et JS, copiés de <code>resources/views</code> et <code>public/static</code>), avec uniquement les changements ci-dessous. Dans le code, chaque changement est repéré par « MAJ 13/12/2026 ».</p>" +
    '<span class="tag">Ce qui change</span><ol>' +
    "<li><strong>Pré-tests et post-tests</strong> : onglet « Pré-test » de la console, on donne un nom de test et on ajoute les questions ; chacune est copiée à l'identique dans le post-test. L'onglet « Post-test » ouvre la 2nde passation et montre la comparaison avant / après.</li>" +
    "<li><strong>Onglets</strong> (v1.2) : la console est découpée en Session · Sondages en direct · Pré-test · Post-test (avant : tout empilé). Côté participant, trois onglets : Évaluation · Sondages · Pré-test (qui devient « Post-test » quand c'est lui qui est ouvert). Chaque onglet a sa pastille.</li>" +
    "<li><strong>Plusieurs sondages ouverts à la fois</strong> : « Ouvrir » ne ferme plus le sondage déjà ouvert. Côté participant, les cartes s'empilent (non répondues d'abord).</li>" +
    "<li><strong>Sondage et évaluation indépendants</strong> : les boutons Ouvrir / Fermer de la session ne pilotent plus que l'évaluation. La page participant reste accessible quand l'évaluation est fermée (avant : page « Collecte fermée » qui bloquait aussi les sondages), et un sondage peut s'ouvrir sans que l'évaluation le soit.</li>" +
    "<li><strong>Aucun pourcentage côté participant</strong> : barres et % retirés, avant comme après le vote. Le serveur ne les envoie plus au téléphone ; l'écran salle a sa propre route.</li>" +
    "<li><strong>Contraintes de saisie</strong> : jours d'absence et de présentéisme (entier, bornes affichées, message, bouton Suivant bloqué), borne tirée du paramètre de session au lieu de 63 en dur, email vérifié avant l'envoi, paramètres de session bornés, formulaire de sondage vérifié avant l'envoi.</li>" +
    "</ol>";

  var BY_VIEW = {
    participant:
      '<span class="tag">Participant : à essayer</span><ul>' +
      "<li>Onglet Sondages : 2 sondages en direct ; onglet Pré-test : 3 questions. Pastilles = nombre de questions sans réponse. Voter : « ✓ Votre réponse est enregistrée », aucun chiffre.</li>" +
      "<li>Évaluation, question des jours d'absence : taper 70, ou 2,5 → message et Suivant bloqué. Revenir augmenter IM1 après IM2 : IM2 est revérifié.</li>" +
      "<li>Dans la console, « Fermer l'évaluation » : l'onglet Évaluation affiche « Évaluation fermée », les sondages restent utilisables.</li>" +
      "<li>« Nouveau participant » (barre du haut) : repartir comme une autre personne.</li></ul>",
    admin:
      '<span class="tag">Console : à essayer</span><ul>' +
      "<li>Onglet Sondages en direct : ouvrir le 3e sondage, les deux autres restent ouverts.</li>" +
      "<li>Onglet Pré-test : nom « Test démo », une question, 2 options → le test apparaît aussi dans l'onglet Post-test. Ouvrir le post-test pendant que le pré-test est ouvert est impossible (bouton grisé, message).</li>" +
      "<li>L'onglet choisi est retenu par le navigateur (confort).</li>" +
      "<li>Paramètres : 0 en effectif, 40 jours/mois, 2,55 en coefficient → message sous le champ, rien n'est enregistré.</li>" +
      "<li>PIN de la maquette : 1234 (saisi d'office).</li></ul>",
    screen:
      '<span class="tag">Écran salle : à essayer</span><ul>' +
      "<li>« Simuler le post-test », puis dans la console « Afficher la comparaison » : carte avant / après dans la pile des sondages.</li>" +
      "<li>Le reste de l'écran (évaluation, impact) est inchangé.</li></ul>",
  };

  var QUESTIONS =
    '<span class="tag">Questions à valider</span><ol>' +
    "<li>Pré/post-test : comparaison <strong>globale seulement</strong> (proposé). Suivre la progression de chaque personne relierait ses deux réponses : nouvelle donnée personnelle, analyse d'impact (AIPD) à faire avant.</li>" +
    "<li>Les boutons Ouvrir / Fermer de la session deviennent « Ouvrir / Fermer l'évaluation » : d'accord, ou faut-il garder un interrupteur général qui ferme tout ?</li>" +
    "<li>L'écran salle affiche les % des sondages projetés pendant le vote (inchangé). Les participants les voient alors au mur : les masquer jusqu'à la clôture ?</li>" +
    "<li>Choix unique : le vote part au premier toucher (inchangé). Avec plusieurs cartes à l'écran, ajouter un bouton « Valider » ?</li>" +
    "<li>Bornes proposées : salaire 0 à 50 000 000 FCFA, effectif 1 à 1 000 000, 1 à 31 jours/mois, 1 à 92 jours sur 3 mois, coefficient 0,1 à 5.</li>" +
    "</ol>" +
    '<span class="tag">Sécurité et données</span><ul>' +
    "<li>Votes toujours anonymes (jeton aléatoire haché, comme aujourd'hui). Aucune nouvelle donnée personnelle.</li>" +
    "<li>Nouvelle table / colonnes côté serveur : <code>poll_tests</code> (nom du test) et <code>polls.kind, test_id, pair_id, position</code>, sans donnée personnelle.</li>" +
    "<li>Les règles de la fausse API (<code>maquette/mock-api.js</code>) servent de spécification aux tests PHPUnit.</li></ul>";

  window.MOCK_NOTES = function (view) {
    return COMMON + (BY_VIEW[view] || "") + QUESTIONS;
  };
})();
