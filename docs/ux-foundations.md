# Fondations UX de Checkin

Ce document complète la phase 0 du
[plan d'amélioration UX](./plan-amelioration-ux.md). Il décrit les fondations
réutilisées par les phases suivantes et fournit une référence reproductible
pour les parcours critiques.

## Parcours actuels

### Mode Free

1. Ouvrir le logbook.
2. Choisir **Free mode** si un Net n'est pas ouvert.
3. Entrer un callsign ou seulement conserver l'heure.
4. Accepter les éventuelles données ISED, puis ajuster les RST.
5. Ouvrir les détails facultatifs si nécessaire.
6. Enregistrer, vérifier le résumé et revenir au callsign.

### Mode Net

1. Choisir **Net mode**.
2. Renseigner le nom, la fréquence, la bande et le mode.
3. Démarrer et verrouiller la session.
4. Enregistrer les check-ins successifs.
5. Consulter la durée et le nombre de check-ins.
6. Terminer la session et consulter son bilan.

### Consultation

1. Rechercher un callsign, un lieu ou une note dans le logbook.
2. Combiner au besoin période, bande, mode, Net ou entrée entendue.
3. Ouvrir les détails d'un QSO.
4. Modifier ou supprimer l'entrée après confirmation.

### Répertoire

1. Ouvrir **Directory**.
2. Rechercher ou trier les opérateurs.
3. Consulter les coordonnées, l'historique et les liens vers le logbook ou la
   carte.
4. Modifier une note personnelle ou supprimer un opérateur.

### Carte

1. Ouvrir **Map**.
2. Choisir la vue d'aujourd'hui, d'une session ou de l'historique.
3. Filtrer par callsign, période, session, bande, mode ou type.
4. Ouvrir les détails d'un contact ou corriger une entrée sans position.
5. Définir éventuellement le locator local pour afficher les trajets.

## Tâches à tester

Chaque scénario est exécuté au clavier et avec une souris, sur ordinateur et
sur un téléphone de 390 × 844 px.

1. Logger un contact simple et vérifier le retour du focus au callsign.
2. Démarrer un Net, enregistrer deux check-ins puis terminer la session.
3. Retrouver un QSO par callsign, filtre de période et filtre de bande.
4. Éditer puis supprimer un QSO, en annulant d'abord la confirmation.
5. Chercher un opérateur, enregistrer une note, ouvrir son QSO et sa carte.
6. Appliquer des filtres de carte, puis définir et supprimer le locator local.
7. Changer de thème, recharger la page et vérifier sa persistance.

Le test automatique `e2e/keyboard-qso.spec.js` couvre le parcours 1 à partir
d'une base isolée. Les autres scénarios forment la liste de fumée manuelle
avant une livraison.

## Tokens visuels

Les primitives sont définies en tête de `public/styles.css`.

| Groupe | Tokens | Usage |
| --- | --- | --- |
| Couleurs | `--ink`, `--muted`, `--paper`, `--surface`, `--line` | Structure et contraste |
| Actions | `--primary`, `--primary-hover`, `--success`, `--warning`, `--red` | Actions et états |
| Espacement | `--space-1` à `--space-7` | Rythme de 4 à 48 px |
| Rayons | `--radius-sm`, `--radius-md`, `--radius-pill` | Surfaces et contrôles |
| Ombres | `--shadow-sm`, `--shadow-md`, `--shadow-lg` | Élévation |
| Typographie | `--font-sans`, `--font-mono` | Texte et données techniques |
| Mouvement | `--duration-fast`, `--duration-normal`, `--ease-standard` | Feedback discret |

Le thème sombre surcharge les primitives de couleur dans un seul bloc.
`theme-bootstrap.js` applique le thème avant le rendu initial; `ui.js`
centralise ensuite son changement ainsi que les états loading, succès,
avertissement et erreur.

## Métriques de référence

Le parcours de référence commence au chargement du logbook, atteint le
callsign uniquement avec `Tab`, saisit `VX1E2E`, soumet avec `Enter`, attend la
confirmation puis vérifie le retour du focus. Il utilise une base temporaire et
un service callsign local indisponible afin de mesurer le chemin dégradé sans
dépendance réseau.

```bash
npm run test:e2e
```

Chaque exécution consigne pour les projets `desktop` et `phone` :

- durée totale du parcours;
- nombre d'actions `Tab` avant le callsign;
- deux actions de saisie/soumission;
- nombre d'erreurs JavaScript.

Relevé du 28 décembre 2026, obtenu avec Chromium et le service callsign en
mode dégradé :

| Projet | Durée | `Tab` avant le callsign | Actions saisie/soumission | Erreurs JS |
| --- | ---: | ---: | ---: | ---: |
| Bureau (1280 × 800) | 509 ms | 11 | 2 | 0 |
| Téléphone (390 × 844) | 468 ms | 11 | 2 | 0 |

Ces valeurs servent de baseline et ne doivent pas être remplacées par des
impressions visuelles. Toute régression du focus, des erreurs ou du seuil
attendu échoue le test.
