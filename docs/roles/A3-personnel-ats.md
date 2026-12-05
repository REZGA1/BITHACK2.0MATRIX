# A3 — Personnel ATS

> **Source** : `CDC_Hackathon_R2_Pedagogie_Ver2.0.pdf` (CDC PUI v6.0 §6, 3 décembre 2026).
> Les sections marquées « CDC » reproduisent le texte original. Les sections marquées
> « Traçabilité projet » sont notre analyse du dépôt, hors CDC.
>
> Règles transverses (RBAC complet, RG-01→RG-22, W0→W4, modèle de données, kit, NFR, barème) :
> `00-index.md`.

## 1. Rôle (CDC §3)

| Profil           | Rôle dans R2                                    |
| ---------------- | ----------------------------------------------- |
| A3 Personnel ATS | Consulte l'emploi du temps (support logistique) |

## 2. Droits (CDC §3)

| Module                                   | A3  |
| ---------------------------------------- | --- |
| Calendrier universitaire                 | ◎   |
| Attribution des salles aux départements  | ◎   |
| Paramétrage du département               | ✗   |
| Fiche de vœux et affectation des charges | ✗   |
| Emploi du temps et EMD                   | ◎   |
| Présences et absences des étudiants      | ✗   |
| Absences des enseignants                 | ✗   |
| Notifications                            | ✓   |
| Éditions                                 | ◎   |
| Tableaux de bord                         | ✗   |

## 3. Exigences dont A3 a la lecture (CDC §5)

| ID   | Priorité | Exigence                                                                                                                                                                 | Critère d'acceptation                                                                   |
| ---- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| C-01 | MVP      | Saisie du calendrier universitaire par le rectorat : semestres, jours fériés, vacances, période du Ramadan (RG-19)                                                       | Le calendrier est visible dans tous les départements sans ressaisie                     |
| C-02 | MVP      | Attribution des salles et amphis aux départements par la faculté (RG-05)                                                                                                 | Un chef ne voit et ne réserve que les salles attribuées à son département               |
| E-07 | MVP      | Vues personnalisées : étudiant (son groupe, sa section et ses dettes), enseignant (ses séances), département (tout, filtrable par spécialité, enseignant, groupe, salle) | Chaque profil de démo ne voit que ce qui le concerne                                    |
| D-01 | MVP      | Emploi du temps par spécialité : toutes les sections et groupes de la spécialité, une grille par section ou par groupe                                                   | Un PDF par spécialité, conforme à l'EDT publié                                          |
| D-02 | MVP      | Planning des EMD par spécialité : matière, date, créneau, salle, section ou groupe, surveillants                                                                         | Un PDF par spécialité, conforme aux EMD publiés                                         |
| D-04 | MVP      | Plan d'occupation d'une salle : grille de la semaine, créneaux occupés et libres, taux d'occupation                                                                      | Le taux correspond au nombre de créneaux occupés sur le nombre de créneaux de la grille |
| N-01 | MVP      | Centre de notifications in-app par profil, compteur de non-lus, marquer lu / tout lire                                                                                   | Chaque compte de démo reçoit exactement les événements du tableau ci-dessous            |
| N-02 | MVP      | Notification temps réel (WebSocket, SSE ou sondage court)                                                                                                                | Une alerte apparaît sans recharger la page                                              |
| N-03 | Bonus    | Envoi par e-mail en plus de l'in-app                                                                                                                                     | E-mail visible dans un serveur SMTP de test                                             |
| N-04 | Bonus    | Préférences : chaque utilisateur choisit ses canaux                                                                                                                      | Les choix sont respectés                                                                |

A3 ne figure comme auteur d'aucune exigence d'écriture : le rôle est « support logistique ». La
matrice RBAC lui donne ◎ (partiel ou lecture seule) sur le calendrier, l'attribution des salles,
l'emploi du temps et les éditions.

## 4. Règles métier (CDC §4)

| Code  | Règle                                                                                                                                                                  | Valeur par défaut                                                                                                                                                                                                                                                                                          |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RG-02 | Grille horaire, définie par le chef de département : heure de début et de fin de chaque créneau, heure et durée de la pause ; une grille normale et une grille Ramadan | Grille normale : 6 créneaux de 1 h 30 : 08:00–09:30, 09:40–11:10, 11:20–12:50, pause 12:50–13:00, 13:00–14:30, 14:40–16:10, 16:20–17:50. Grille Ramadan : à saisir par le chef                                                                                                                             |
| RG-05 | Salles attribuées et conflit salle (bloquant)                                                                                                                          | La faculté (N2) attribue les salles et amphis à ses départements. Un chef ne place une séance que dans une salle attribuée à son département. Une salle ne peut pas accueillir deux séances qui se chevauchent (contrôle sur toute la faculté), ni une séance pendant une indisponibilité signalée par R13 |
| RG-16 | Traçabilité                                                                                                                                                            | Toute modification d'un EDT publié, d'un appel clôturé, d'une affectation, d'une attribution de salle ou d'un paramètre est horodatée avec son auteur et son motif                                                                                                                                         |
| RG-19 | Calendrier universitaire                                                                                                                                               | Saisi par le rectorat (N3) pour toute l'université : dates des semestres, jours fériés, vacances, période du Ramadan. Facultés et départements en héritent                                                                                                                                                 |
| RG-20 | Séances datées                                                                                                                                                         | À la publication, la semaine type de l'EDT génère les séances datées du semestre, hors jours fériés et vacances ; pendant le Ramadan, les séances suivent la grille Ramadan du département                                                                                                                 |

## 5. Workflows (CDC §6)

A3 n'est acteur d'aucun workflow W0–W4. Il consulte l'emploi du temps publié pour le support
logistique. Le workflow W1 (construction et publication de l'EDT) produit les informations qu'il
consulte :

1. Le rectorat a publié le calendrier et la faculté a attribué les salles ; N1 définit ses grilles horaires
   (normale et Ramadan) puis saisit les séances de la semaine type ; chaque enregistrement est
   contrôlé (RG-04 à RG-08) et vérifié auprès de R13.
2. En cas de conflit, le système refuse et propose des résolutions ; N1 en applique une.
3. N1 consulte le rapport de conflits ; la publication n'est possible qu'à zéro conflit bloquant.
4. L'EDT publié est verrouillé et les séances datées du semestre sont générées, hors jours fériés et
   vacances ; étudiants et enseignants sont notifiés ; les étudiants endettés en chevauchement
   choisissent leur séance.
5. Une modification ultérieure repasse par les contrôles, est tracée et notifiée aux seules
   personnes touchées.

## 6. Notifications (CDC M4)

Tableau complet des événements : `00-index.md` §6. Le tableau ci-dessous ne reproduit que la ou les colonnes de ce rôle.

Le tableau M4 ne contient **aucun événement destiné à A3**. La matrice RBAC donne néanmoins
`✓` aux notifications : le centre in-app et le temps réel (N-01, N-02) doivent fonctionner pour ce
profil, sans événement obligatoire listé.

## 7. Modèle de données (CDC §7)

| Entité               | Attributs principaux                                                                                                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Utilisateur          | id, nom, profil (A1/A2/A3/N1/N2/N3), statut enseignant (permanent / vacataire), grade, département, faculté                                                          |
| Grille horaire       | département, type (normale / Ramadan), créneaux (numéro, début, fin), pause (début, durée)                                                                           |
| Salle                | code, bâtiment, type (amphi / TD / TP / labo), capacité, équipements, statut (fourni par le mock R13)                                                                |
| Attribution de salle | salle, département, semestre, attribuée par (N2)                                                                                                                     |
| Séance type          | matière, type (CM / TD / TP / EMD), section ou groupe, enseignant (ou surveillants pour un EMD), salle, jour, créneau, semestre, statut (brouillon / publiée)        |
| Séance datée         | séance type, date, horaires réels (grille normale ou Ramadan), enseignant remplaçant, statut (prévue / annulée / enseignant absent présumé / remplacée / rattrapage) |
| Notification         | destinataire, profil, type (voir M4), objet lié, lu / non lu, date                                                                                                   |

## 8. Kit de démo (CDC §7)

- 12 salles de types variés (amphis, TD, TP) dont 1 en maintenance, avec une attribution aux
  départements à faire par la faculté pendant la démo
- Calendrier universitaire de l'année : semestres, 2 jours fériés dans les 6 premières semaines, une
  période de vacances, la période du Ramadan
- Une période d'EMD de 2 semaines à programmer

## 9. Exigences non fonctionnelles (CDC §8)

| Thème      | Exigence hackathon                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Sécurité   | Authentification obligatoire ; contrôle des droits côté serveur (pas seulement masquage dans l'interface) ; journal horodaté (RG-16) |
| Résilience | Si un mock externe ne répond pas, le module reste utilisable en mode dégradé avec un message clair                                   |

## 10. Scénario de démo (CDC §9)

A3 n'apparaît nommément dans aucune des 11 étapes. Les étapes qui produisent ce qu'il consulte sont
l'étape 1 (attribution des salles) et l'étape 4 (publication de l'EDT).

## 11. Traçabilité projet (hors CDC)

| Élément       | Emplacement                                                                     |
| ------------- | ------------------------------------------------------------------------------- |
| Page EDT      | `frontend/src/pages/TimetablePage.tsx`                                          |
| Pages A3      | `RoomsPage.tsx` (D-04), `AtsExamsPage.tsx` (D-02), `CalendarPage.tsx` (lecture) |
| Page annexe   | `NotificationsPage.tsx`                                                         |
| Navigation    | `frontend/src/components/AppLayout.tsx` (branche `STAFF`)                       |
| Backend       | `timetable/`, `editions/`, `exams/`, `calendar/`, `notifications/`              |
| Garde d'accès | `requirePermission` dans `backend/src/modules/auth/auth.middleware.ts`          |

| ID   | État       | Écart constaté                                                                                                      |
| ---- | ---------- | ------------------------------------------------------------------------------------------------------------------- |
| C-01 | `Existant` | `GET /api/calendar/entries` lisible par tout profil ; écriture réservée au rectorat.                                |
| C-02 | `Partiel`  | Attribution Doyen (avec motif et audit) et lecture A3 ; pas d'historique semestriel dédié.                          |
| E-07 | `Existant` | Filtres spécialité/groupe/enseignant/salle et vue « Salles et occupation » côté A3.                                 |
| D-01 | `Existant` | `GET /api/editions/timetable.pdf` (publié, par spécialité) ; pas d'écran N1 dédié.                                  |
| D-02 | `Existant` | `GET /api/editions/emd.pdf` et `GET /api/exams/department` (publié, salles et surveillants) ; pas d'écran N1 dédié. |
| D-04 | `Existant` | `GET /api/rooms/:id/occupancy` + page « Salles » (grille, cours/EMD publiés, taux).                                 |
| N-01 | `Existant` | Centre de notifications.                                                                                            |
| N-02 | `Existant` | WebSocket + repli REST.                                                                                             |
| N-03 | `Existant` | E-mail opt-in via Resend (bonus global).                                                                            |
| N-04 | `Existant` | Préférences de canaux par utilisateur (bonus global).                                                               |

Compte de démo du dépôt (hors CDC) : `staff.info@demo.test` / `Sara`, permissions
`timetable.read` et `room_availability.read`. Le kit de démo contient 12 salles typées (dont une en
maintenance) et laisse plusieurs salles non attribuées pour l'action du Doyen.
