# N3 — Rectorat

> **Source** : `CDC_Hackathon_R2_Pedagogie_Ver2.0.pdf` (CDC PUI v6.0 §6, 3 décembre 2026).
> Les sections marquées « CDC » reproduisent le texte original. Les sections marquées
> « Traçabilité projet » sont notre analyse du dépôt, hors CDC.
>
> Règles transverses (RBAC complet, RG-01→RG-22, W0→W4, modèle de données, kit, NFR, barème) :
> `00-index.md`.

## 1. Rôle (CDC §3)

| Profil      | Rôle dans R2                                                                            |
| ----------- | --------------------------------------------------------------------------------------- |
| N3 Rectorat | Saisit le calendrier universitaire ; consultation globale et indicateurs des 8 facultés |

Compte de démo exigé (CDC §3) : 1 compte rectorat (N3).

## 2. Droits (CDC §3)

| Module                                   | N3  |
| ---------------------------------------- | --- |
| Calendrier universitaire                 | ✓   |
| Attribution des salles aux départements  | ◎   |
| Paramétrage du département               | ◎   |
| Fiche de vœux et affectation des charges | ◎   |
| Emploi du temps et EMD                   | ✓   |
| Présences et absences des étudiants      | ◎   |
| Absences des enseignants                 | ◎   |
| Notifications                            | ✓   |
| Éditions                                 | ✓   |
| Tableaux de bord                         | ✓   |

## 3. Exigences (CDC §5)

| ID    | Priorité | Exigence                                                                                                                                                                 | Critère d'acceptation                                                                                                                      |
| ----- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| C-01  | MVP      | Saisie du calendrier universitaire par le rectorat : semestres, jours fériés, vacances, période du Ramadan (RG-19)                                                       | Le calendrier est visible dans tous les départements sans ressaisie                                                                        |
| V-04  | MVP      | Affectation des charges : tableau besoins × vœux ; proposition automatique qui privilégie les premiers choix et équilibre les charges ; ajustement manuel par le chef    | Chaque besoin est couvert ou signalé « non couvert » ; chaque enseignant affiche son volume (RG-15) et sa sous-charge ou surcharge (RG-18) |
| E-07  | MVP      | Vues personnalisées : étudiant (son groupe, sa section et ses dettes), enseignant (ses séances), département (tout, filtrable par spécialité, enseignant, groupe, salle) | Chaque profil de démo ne voit que ce qui le concerne                                                                                       |
| D-01  | MVP      | Emploi du temps par spécialité : toutes les sections et groupes de la spécialité, une grille par section ou par groupe                                                   | Un PDF par spécialité, conforme à l'EDT publié                                                                                             |
| D-02  | MVP      | Planning des EMD par spécialité : matière, date, créneau, salle, section ou groupe, surveillants                                                                         | Un PDF par spécialité, conforme aux EMD publiés                                                                                            |
| D-03  | MVP      | Emploi du temps par enseignant : grille de la semaine avec matière, type, groupe, salle                                                                                  | Un PDF par enseignant, conforme à l'EDT publié                                                                                             |
| D-04  | MVP      | Plan d'occupation d'une salle : grille de la semaine, créneaux occupés et libres, taux d'occupation                                                                      | Le taux correspond au nombre de créneaux occupés sur le nombre de créneaux de la grille                                                    |
| D-05  | MVP      | Volume horaire hebdomadaire d'un enseignant (RG-15) : détail CM, TD, TP, pondérations du département, total en heures, écart à la charge de référence (RG-18)            | Le total correspond au calcul manuel de la formule sur le jeu de données                                                                   |
| TB-06 | Bonus    | Vue rectorat (N3) agrégeant les 8 facultés                                                                                                                               | Totaux cohérents avec les tableaux de bord des facultés                                                                                    |
| N-01  | MVP      | Centre de notifications in-app par profil, compteur de non-lus, marquer lu / tout lire                                                                                   | Chaque compte de démo reçoit exactement les événements du tableau ci-dessus                                                                |
| N-02  | MVP      | Notification temps réel (WebSocket, SSE ou sondage court)                                                                                                                | Une alerte apparaît sans recharger la page                                                                                                 |
| N-03  | Bonus    | Envoi par e-mail en plus de l'in-app                                                                                                                                     | E-mail visible dans un serveur SMTP de test                                                                                                |
| N-04  | Bonus    | Préférences : chaque utilisateur choisit ses canaux                                                                                                                      | Les choix sont respectés                                                                                                                   |

## 4. Règles métier (CDC §4)

| Code  | Règle                    | Valeur par défaut                                                                                                                                                                                                                                                                                                                    |
| ----- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| RG-03 | Organisation             | L'université compte 8 facultés, chacune composée de départements ; chaque spécialité est rattachée à un département et compte une ou plusieurs sections, elles-mêmes divisées en groupes ; CM par section, TD et TP par groupe. Le chef de département gère vœux, EDT, EMD et absences des spécialités de son département uniquement |
| RG-16 | Traçabilité              | Toute modification d'un EDT publié, d'un appel clôturé, d'une affectation, d'une attribution de salle ou d'un paramètre est horodatée avec son auteur et son motif                                                                                                                                                                   |
| RG-19 | Calendrier universitaire | Saisi par le rectorat (N3) pour toute l'université : dates des semestres, jours fériés, vacances, période du Ramadan. Facultés et départements en héritent                                                                                                                                                                           |
| RG-20 | Séances datées           | À la publication, la semaine type de l'EDT génère les séances datées du semestre, hors jours fériés et vacances ; pendant le Ramadan, les séances suivent la grille Ramadan du département                                                                                                                                           |

## 5. Workflows (CDC §6)

### W1 — Construction et publication de l'EDT (MVP), étape 1

1. Le rectorat a publié le calendrier et la faculté a attribué les salles ; N1 définit ses grilles horaires
   (normale et Ramadan) puis saisit les séances de la semaine type ; chaque enregistrement est
   contrôlé (RG-04 à RG-08) et vérifié auprès de R13.

Aucune autre étape W0–W4 ne lui appartient.

## 6. Notifications (CDC M4)

Tableau complet des événements : `00-index.md` §6. Le tableau ci-dessous ne reproduit que la ou les colonnes de ce rôle.

Le tableau M4 ne contient **aucun événement destiné à N3**. La matrice RBAC donne `✓` aux
notifications : le centre in-app et le temps réel (N-01, N-02) doivent fonctionner pour ce profil.

## 7. Modèle de données (CDC §7)

| Entité                   | Attributs principaux                                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Faculté, département     | id, intitulé, faculté parente (pour un département), chef de département                                    |
| Calendrier universitaire | année, semestres (début, fin), jours fériés, vacances, période du Ramadan                                   |
| Utilisateur              | id, nom, profil (A1/A2/A3/N1/N2/N3), statut enseignant (permanent / vacataire), grade, département, faculté |
| Notification             | destinataire, profil, type (voir M4), objet lié, lu / non lu, date                                          |

## 8. Kit de démo (CDC §7)

- Référentiel complet : 8 facultés et leurs départements
- Calendrier universitaire de l'année : semestres, 2 jours fériés dans les 6 premières semaines, une
  période de vacances, la période du Ramadan

## 9. Exigences non fonctionnelles (CDC §8)

| Thème      | Exigence hackathon                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Sécurité   | Authentification obligatoire ; contrôle des droits côté serveur (pas seulement masquage dans l'interface) ; journal horodaté (RG-16) |
| Résilience | Si un mock externe ne répond pas, le module reste utilisable en mode dégradé avec un message clair                                   |

## 10. Scénario de démo (CDC §9), étape où N3 agit

1. Le doyen attribue les salles aux deux départements ; le calendrier du rectorat est déjà chargé.

## 11. Traçabilité projet (hors CDC)

| Élément             | Emplacement                                                                                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Rôle                | `RECTORAT` dans `ROLES` (`backend/src/modules/auth/auth.constants.ts`)                                            |
| Compte de démo      | `rectorat@demo.test` / `Rectorat`                                                                                 |
| Modèle calendrier   | `backend/src/modules/calendar/calendar.schema.ts` (`academicCalendarEntry`, `departmentId` nullable = université) |
| Écriture calendrier | `POST/PUT/DELETE /api/calendar/entries` (`calendar.routes.ts`)                                                    |
| Lecture calendrier  | `GET /api/calendar/entries` (N3), `GET /api/calendar/me`, `GET /api/timetable`                                    |
| Emploi du temps     | `GET /api/timetable` (lecture globale, sans écriture)                                                             |
| Tableau de bord     | `GET /api/dashboard` (`scope = UNIVERSITY`)                                                                       |

| ID        | État       | Écart constaté                                                      |
| --------- | ---------- | ------------------------------------------------------------------- |
| C-01      | `Vérifié`  | Rôle N3, CRUD du calendrier et journal d'audit.                     |
| V-04      | `Manquant` | Aucune vue globale des vœux/charges.                                |
| E-07      | `Partiel`  | EDT et tableau de bord globaux ; pas de vue « tout, filtrable » N3. |
| D-01…D-05 | `Manquant` | Aucune édition N1/N2/N3.                                            |
| TB-06     | `Vérifié`  | Agrégation des départements via `GET /api/dashboard`.               |
| N-01      | `Vérifié`  | Compte N3 et centre de notifications.                               |
| N-02      | `Vérifié`  | WebSocket + repli REST.                                             |

Les autres rôles ne peuvent pas écrire le calendrier (test API `403`).
