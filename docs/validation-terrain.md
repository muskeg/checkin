# Validation terrain — Phase 7

Relevé du 28 décembre 2026 avec Chromium, une base temporaire isolée, une
connexion ISED locale indisponible et le service lancé sur le port 3115.

## Parcours et conditions validés

| Scénario | Bureau | Téléphone |
| --- | --- | --- |
| Saisie complète au clavier, retour du focus | Passe | Passe |
| Saisie à la souris avec réseau externe ralenti | Passe | — |
| Saisie tactile avec ressources externes indisponibles | — | Passe |
| Formulaire essentiel visible sans défilement à 390 × 844 | — | Passe |
| Panne de la bibliothèque cartographique | Passe | Passe |
| Contrôles nommés et focus visible | Passe | Passe |
| Contraste des tokens en thèmes clair et sombre | Passe | Passe |

Le scénario ISED utilise un service intentionnellement absent. Le QSO est
quand même sauvegardé et un avertissement est annoncé. Pour la carte, le
chargement CDN est interrompu : l'erreur est visible, les entrées restent dans
la liste des contacts non placés et chaque lien d'édition demeure utilisable.

Les attentes de performance, la navigation par rôles accessibles et l'exposition
des états dans l'arbre d'accessibilité de Chromium fournissent une validation
reproductible de l'expérience lecteur d'écran. Une écoute manuelle avec VoiceOver,
NVDA et TalkBack reste recommandée avant une décision de conformité
organisationnelle.

## Métriques comparatives

| Métrique | Phase 0 bureau | Phase 7 bureau | Phase 0 téléphone | Phase 7 téléphone |
| --- | ---: | ---: | ---: | ---: |
| Durée du parcours simple | 509 ms | 266 ms | 468 ms | 303 ms |
| `Tab` avant le callsign | 11 | 0 | 11 | 0 |
| Actions saisie/soumission | 2 | 2 | 2 | 2 |
| Erreurs JavaScript | 0 | 0 | 0 | 0 |
| Réseau optionnel lent — durée | — | 243 ms | — | — |

Les valeurs peuvent varier selon la machine, mais les tests imposent un maximum
de dix secondes. Le focus initial et le retour après sauvegarde font partie des
attentes bloquantes.

## Contraste mesuré

Tous les couples validés dépassent 4,5:1 sur les surfaces principales, en thèmes
clair et sombre : texte principal, texte secondaire, libellés, succès, alerte,
erreur et action principale.

## Corrections d'accessibilité

- focus initial sur le callsign;
- lien d'évitement sur les trois pages;
- indicateur de focus uniforme au clavier;
- état `aria-expanded` sur l'autocomplétion;
- état `aria-pressed` des modes Free/Net;
- cibles tactiles principales d'au moins 44 px;
- formulaire essentiel et action principale visibles dans le premier écran à
  390 × 844;
- chargement non bloquant des icônes externes;
- délai maximal de six secondes pour le chargement de la bibliothèque de carte.

## Dettes restantes

- Faire effectuer une revue manuelle sur appareil réel avec VoiceOver, NVDA et
  TalkBack si une conformité AT formelle est requise.
- Reproduire les mesures sur une connexion mobile réellement bridée afin de
  compléter la simulation navigateur.
- Réduire à terme la dépendance aux CDN d'icônes et de Leaflet en les empaquetant
  localement; les défaillances restent actuellement explicites et non
  bloquantes.

## Commandes

```bash
npm test
npm run test:e2e
```
