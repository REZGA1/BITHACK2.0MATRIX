# N2 — Faculté (doyen / vice-doyen)

> **Source** : `CDC_Hackathon_R2_Pedagogie_Ver2.0.pdf` (CDC PUI v6.0 §6, 3 décembre 2026).
> Les sections marquées « CDC » reproduisent le texte original. Les sections marquées
> « Traçabilité projet » sont notre analyse du dépôt, hors CDC.
>
> Règles transverses (RBAC complet, RG-01→RG-22, W0→W4, modèle de données, kit, NFR, barème) :
> `00-index.md`.

## 1. Rôle (CDC §3)

| Profil     | Rôle dans R2                                                                                                   |
| ---------- | -------------------------------------------------------------------------------------------------------------- |
| N2 Faculté | Attribue les salles et amphis aux départements ; suit le tableau de bord de la faculté (tous ses départements) |

Compte de démo exigé (CDC §3) : 1 doyen ou vice-doyen (N2).

## 2. Droits (CDC §3)

| Module                                   | N2  |
| ---------------------------------------- | --- |
| Calendrier universitaire                 | ◎   |
| Attribution des salles aux départements  | ✓   |
| Paramétrage du département               | ◎   |
| Fiche de vœux et affectation des charges | ◎   |
| Emploi du temps et EMD                   | ✓   |
| Présences et absences des étudiants      | ◎   |
| Absences des enseignants                 | ◎   |
| Notifications                            | ✓   |
| Éditions                                 | ✓   |
| Tableaux de bord                         | ✓   |

> Le tableau de bord N2 porte sur toute sa faculté. (CDC §3)

## 3. Exigences (CDC §5)

| ID    | Priorité | Exigence                                                                                                                                                                 | Critère d'acceptation                                                                                                                      |
| ----- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| C-01  | MVP      | Saisie du calendrier universitaire par le rectorat : semestres, jours fériés, vacances, période du Ramadan (RG-19)                                                       | Le calendrier est visible dans tous les départements sans ressaisie                                                                        |
| C-02  | MVP      | Attribution des salles et amphis aux départements par la faculté (RG-05)                                                                                                 | Un chef ne voit et ne réserve que les salles attribuées à son département                                                                  |
| V-04  | MVP      | Affectation des charges : tableau besoins × vœux ; proposition automatique qui privilégie les premiers choix et équilibre les charges ; ajustement manuel par le chef    | Chaque besoin est couvert ou signalé « non couvert » ; chaque enseignant affiche son volume (RG-15) et sa sous-charge ou surcharge (RG-18) |
| E-07  | MVP      | Vues personnalisées : étudiant (son groupe, sa section et ses dettes), enseignant (ses séances), département (tout, filtrable par spécialité, enseignant, groupe, salle) | Chaque profil de démo ne voit que ce qui le concerne                                                                                       |
| P-11  | Bonus    | Exclusion de l'examen pour absentéisme : proposition N1, décision N2, notification officielle                                                                            | Voir workflow W4                                                                                                                           |
| AE-08 | Bonus    | Synthèse mensuelle des absences d'enseignants envoyée au doyen (N2)                                                                                                      | Rapport généré automatiquement                                                                                                             |
| D-01  | MVP      | Emploi du temps par spécialité : toutes les sections et groupes de la spécialité, une grille par section ou par groupe                                                   | Un PDF par spécialité, conforme à l'EDT publié                                                                                             |
| D-02  | MVP      | Planning des EMD par spécialité : matière, date, créneau, salle, section ou groupe, surveillants                                                                         | Un PDF par spécialité, conforme aux EMD publiés                                                                                            |
| D-03  | MVP      | Emploi du temps par enseignant : grille de la semaine avec matière, type, groupe, salle                                                                                  | Un PDF par enseignant, conforme à l'EDT publié                                                                                             |
| D-04  | MVP      | Plan d'occupation d'une salle : grille de la semaine, créneaux occupés et libres, taux d'occupation                                                                      | Le taux correspond au nombre de créneaux occupés sur le nombre de créneaux de la grille                                                    |
| D-05  | MVP      | Volume horaire hebdomadaire d'un enseignant (RG-15) : détail CM, TD, TP, pondérations du département, total en heures, écart à la charge de référence (RG-18)            | Le total correspond au calcul manuel de la formule sur le jeu de données                                                                   |
| TB-01 | MVP      | Absentéisme des étudiants : taux par matière et par groupe, liste des étudiants au-delà du seuil                                                                         | Chiffres conformes au jeu de données                                                                                                       |
| TB-02 | MVP      | Absences des enseignants : par enseignant et par matière, séances à remplacer ou rattraper                                                                               | Chiffres conformes au jeu de données                                                                                                       |
| TB-03 | MVP      | Charges et vœux : taux de soumission, couverture des besoins, sous-charges et surcharges                                                                                 | Chiffres identiques à ceux de M0                                                                                                           |
| TB-04 | MVP      | Occupation des salles attribuées au département : taux par salle                                                                                                         | Taux identiques à l'édition D-04                                                                                                           |
| TB-05 | MVP      | Tableau de bord de la faculté (N2) : les indicateurs TB-01 à TB-04 pour chaque département, avec comparaison entre départements                                          | Le doyen voit ses deux départements ; un chef ne voit que le sien                                                                          |
| N-01  | MVP      | Centre de notifications in-app par profil, compteur de non-lus, marquer lu / tout lire                                                                                   | Chaque compte de démo reçoit exactement les événements du tableau ci-dessous                                                               |
| N-02  | MVP      | Notification temps réel (WebSocket, SSE ou sondage court)                                                                                                                | Une alerte apparaît sans recharger la page                                                                                                 |
| N-03  | Bonus    | Envoi par e-mail en plus de l'in-app                                                                                                                                     | E-mail visible dans un serveur SMTP de test                                                                                                |
| N-04  | Bonus    | Préférences : chaque utilisateur choisit ses canaux                                                                                                                      | Les choix sont respectés                                                                                                                   |

## 4. Règles métier (CDC §4)

| Code  | Règle                                         | Valeur par défaut                                                                                                                                                                                                                                                                                                                    |
| ----- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| RG-03 | Organisation                                  | L'université compte 8 facultés, chacune composée de départements ; chaque spécialité est rattachée à un département et compte une ou plusieurs sections, elles-mêmes divisées en groupes ; CM par section, TD et TP par groupe. Le chef de département gère vœux, EDT, EMD et absences des spécialités de son département uniquement |
| RG-05 | Salles attribuées et conflit salle (bloquant) | La faculté (N2) attribue les salles et amphis à ses départements. Un chef ne place une séance que dans une salle attribuée à son département. Une salle ne peut pas accueillir deux séances qui se chevauchent (contrôle sur toute la faculté), ni une séance pendant une indisponibilité signalée par R13                           |
| RG-16 | Traçabilité                                   | Toute modification d'un EDT publié, d'un appel clôturé, d'une affectation, d'une attribution de salle ou d'un paramètre est horodatée avec son auteur et son motif                                                                                                                                                                   |
| RG-19 | Calendrier universitaire                      | Saisi par le rectorat (N3) pour toute l'université : dates des semestres, jours fériés, vacances, période du Ramadan. Facultés et départements en héritent                                                                                                                                                                           |
| RG-20 | Séances datées                                | À la publication, la semaine type de l'EDT génère les séances datées du semestre, hors jours fériés et vacances ; pendant le Ramadan, les séances suivent la grille Ramadan du département                                                                                                                                           |

## 5. Workflows (CDC §6)

### W1 — Construction et publication de l'EDT (MVP), étape 1

1. Le rectorat a publié le calendrier et la faculté a attribué les salles ; N1 définit ses grilles horaires
   (normale et Ramadan) puis saisit les séances de la semaine type ; chaque enregistrement est
   contrôlé (RG-04 à RG-08) et vérifié auprès de R13.

### W4 — Exclusion pour absentéisme (bonus)

1. N1 instruit le cas d'un étudiant de la liste d'alerte et propose l'exclusion avec avis motivé.
2. N2 confirme ou rejette.
3. La décision officielle (PDF avec QR Code de vérification) est notifiée ; les absences finalisées
   partent au mock PROGRES.

## 6. Notifications (CDC M4)

Tableau complet des événements : `00-index.md` §6. Le tableau ci-dessous ne reproduit que la ou les colonnes de ce rôle.

Le tableau M4 ne contient **aucun événement destiné à N2**. La matrice RBAC donne `✓` aux
notifications : le centre in-app et le temps réel (N-01, N-02) doivent fonctionner pour ce profil.
La synthèse mensuelle AE-08 (bonus) est adressée au doyen.

## 7. Modèle de données (CDC §7)

| Entité               | Attributs principaux                                                                                                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Faculté, département | id, intitulé, faculté parente (pour un département), chef de département                                                                                             |
| Utilisateur          | id, nom, profil (A1/A2/A3/N1/N2/N3), statut enseignant (permanent / vacataire), grade, département, faculté                                                          |
| Salle                | code, bâtiment, type (amphi / TD / TP / labo), capacité, équipements, statut (fourni par le mock R13)                                                                |
| Attribution de salle | salle, département, semestre, attribuée par (N2)                                                                                                                     |
| Séance type          | matière, type (CM / TD / TP / EMD), section ou groupe, enseignant (ou surveillants pour un EMD), salle, jour, créneau, semestre, statut (brouillon / publiée)        |
| Séance datée         | séance type, date, horaires réels (grille normale ou Ramadan), enseignant remplaçant, statut (prévue / annulée / enseignant absent présumé / remplacée / rattrapage) |
| Notification         | destinataire, profil, type (voir M4), objet lié, lu / non lu, date                                                                                                   |

## 8. Kit de démo (CDC §7)

- Référentiel complet : 8 facultés et leurs départements
- Données détaillées pour 2 départements d'une même faculté : 2 spécialités par département, 2
  sections de 3 groupes (environ 30 étudiants par groupe), 8 enseignants permanents (dont 1 qui
  enseigne dans les deux départements) et 2 vacataires, 6 matières dont 1 non comptée pour les
  absences
- 12 salles de types variés (amphis, TD, TP) dont 1 en maintenance, avec une attribution aux
  départements à faire par la faculté pendant la démo
- Calendrier universitaire de l'année : semestres, 2 jours fériés dans les 6 premières semaines, une
  période de vacances, la période du Ramadan

## 9. Exigences non fonctionnelles (CDC §8)

| Thème                | Exigence hackathon                                                                                                                                                                                              |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sécurité             | Authentification obligatoire ; contrôle des droits côté serveur (pas seulement masquage dans l'interface) ; journal horodaté (RG-16)                                                                            |
| Données personnelles | Justificatifs (parfois médicaux) visibles uniquement par l'étudiant et N1 ; compteurs d'absences non visibles des autres étudiants ; conformité visée à la loi 18-07 sur la protection des données personnelles |
| Cohérence            | Aucun conflit bloquant enregistrable, même en cas de saisies simultanées par deux utilisateurs                                                                                                                  |

## 10. Scénario de démo (CDC §9), étapes où N2 agit

1. Le doyen attribue les salles aux deux départements ; le calendrier du rectorat est déjà chargé.
2. Le chef montre son tableau de bord ; le doyen montre celui de la faculté, qui compare les deux
   départements.

## 11. Traçabilité projet (hors CDC)

| Élément          | Emplacement                                                                        |
| ---------------- | ---------------------------------------------------------------------------------- |
| Rôle             | `DOYEN` (`backend/src/modules/auth/auth.constants.ts`)                             |
| Départements     | `POST /api/departments` (Doyen), `POST /api/departments/:id/groups`                |
| Salles           | `POST /api/rooms` accepte `departmentId`, mais aucune route d'attribution ni écran |
| Absences         | `GET /api/attendance/stats`, `GET /api/dashboard` (justificatifs : N1 seulement)   |
| Notes (lecture)  | `GET /api/grades`                                                                  |
| Tableaux de bord | `GET /api/dashboard` (global)                                                      |

| ID    | État       | Écart constaté                                               |
| ----- | ---------- | ------------------------------------------------------------ |
| C-01  | `Vérifié`  | Calendrier écrit par le Rectorat.                            |
| C-02  | `Manquant` | Aucune route/écran d'attribution ; `room.departmentId` seul. |
| V-04  | `Manquant` | Aucune vue faculté des besoins/vœux.                         |
| E-07  | `Partiel`  | EDT et tableau de bord globaux ; pas de filtre faculté.      |
| P-11  | `Manquant` | Décisions de démo seedées ; aucun endpoint N2 de décision.   |
| AE-08 | `Manquant` | Pas de synthèse mensuelle.                                   |
| D-01  | `Manquant` | Pas d'édition N1/N2.                                         |
| D-02  | `Manquant` | Pas d'édition N1/N2.                                         |
| D-03  | `Partiel`  | PDF A2 seulement.                                            |
| D-04  | `Manquant` | Pas de plan d'occupation.                                    |
| D-05  | `Partiel`  | PDF A2 seulement.                                            |
| TB-01 | `Vérifié`  | `GET /api/dashboard` : absentéisme par matière/groupe.       |
| TB-02 | `Manquant` | Pas d'indicateur dédié aux absences enseignantes.            |
| TB-03 | `Partiel`  | Compteurs disponibles ; couverture des vœux non agrégée.     |
| TB-04 | `Manquant` | Pas de taux d'occupation des salles.                         |
| TB-05 | `Partiel`  | Tableau de bord global ; pas de scoping par faculté.         |
| N-01  | `Existant` | Centre de notifications.                                     |
| N-02  | `Existant` | WebSocket + repli REST.                                      |

La faculté n'est pas modélisée comme entité : `department.faculty` est un texte libre et `DOYEN`
n'a pas de `facultyId`. Le doyen voit donc tous les départements, pas seulement ceux de sa faculté.
Le Doyen n'accède plus aux justificatifs (visibilité réservée à l'étudiant et au N1) ; il conserve
les indicateurs agrégés du tableau de bord.

Compte de démo du dépôt (hors CDC) : `Doyen@gmail.com` / `Doyen`.
