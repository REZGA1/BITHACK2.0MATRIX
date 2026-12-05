# A1 — Étudiant

> **Source** : `CDC_Hackathon_R2_Pedagogie_Ver2.0.pdf` (CDC PUI v6.0 §6, 3 décembre 2026).
> Les sections marquées « CDC » reproduisent le texte original. Les sections marquées
> « Traçabilité projet » sont notre analyse du dépôt, hors CDC.
>
> Règles transverses (RBAC complet, RG-01→RG-22, W0→W4, modèle de données, kit, NFR, barème) :
> `00-index.md`.

## 1. Rôle (CDC §3)

| Profil      | Rôle dans R2                                                                                                                                                                                                         |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1 Étudiant | Consulte son emploi du temps et ses EMD, scanne le QR Code de présence, voit son compteur d'absences par matière, dépose ses justificatifs ; l'étudiant endetté choisit la séance qu'il suit en cas de chevauchement |

Compte de démo exigé (CDC §3) : 2 étudiants, dont 1 endetté.

## 2. Droits (CDC §3)

| Module                                   | A1  |
| ---------------------------------------- | --- |
| Calendrier universitaire                 | ◎   |
| Attribution des salles aux départements  | ✗   |
| Paramétrage du département               | ✗   |
| Fiche de vœux et affectation des charges | ✗   |
| Emploi du temps et EMD                   | ◎   |
| Présences et absences des étudiants      | ◎   |
| Absences des enseignants                 | ◎   |
| Notifications                            | ✓   |
| Éditions                                 | ◎   |
| Tableaux de bord                         | ✗   |

> Pour A1 et A2, ◎ signifie « ses propres données » : l'étudiant voit son EDT, ses absences et ses
> justificatifs. (CDC §3)

## 3. Exigences (CDC §5)

| ID    | Priorité | Exigence                                                                                                                                                                 | Critère d'acceptation                                                                                                                           |
| ----- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| C-01  | MVP      | Saisie du calendrier universitaire par le rectorat : semestres, jours fériés, vacances, période du Ramadan (RG-19)                                                       | Le calendrier est visible dans tous les départements sans ressaisie                                                                             |
| E-07  | MVP      | Vues personnalisées : étudiant (son groupe, sa section et ses dettes), enseignant (ses séances), département (tout, filtrable par spécialité, enseignant, groupe, salle) | Chaque profil de démo ne voit que ce qui le concerne                                                                                            |
| E-10  | MVP      | Choix de séance par l'étudiant endetté en cas de chevauchement (RG-21)                                                                                                   | Sa vue EDT et sa liste d'appel reflètent son choix                                                                                              |
| E-15  | Bonus    | Export iCal                                                                                                                                                              | Le fichier .ics s'importe dans Google Agenda ou Outlook                                                                                         |
| P-02  | MVP      | Appel par QR Code renouvelé (RG-09, RG-10) : l'enseignant l'affiche, l'étudiant le scanne depuis son téléphone (web responsive)                                          | Un code expiré, un second scan ou un étudiant non inscrit à la séance est refusé                                                                |
| P-04  | MVP      | Compteur d'absences par étudiant et par matière (justifiées / non justifiées / comptées), visible par l'étudiant et par N1                                               | Le compteur correspond au calcul manuel sur le jeu de données                                                                                   |
| P-05  | MVP      | Préavis à l'étudiant quand il atteint le seuil dans une matière comptée (RG-12)                                                                                          | Notification envoyée une seule fois par matière                                                                                                 |
| P-06  | MVP      | Alerte au chef de département et à l'étudiant dès que le seuil est dépassé dans une matière comptée (RG-12)                                                              | L'alerte part à la clôture de l'appel qui fait dépasser le seuil ; l'étudiant apparaît dans la liste « au-delà du seuil » du tableau de bord N1 |
| P-07  | MVP      | Dépôt d'un justificatif par l'étudiant et décision de N1 dans le délai (RG-13)                                                                                           | Un justificatif accepté fait baisser le compteur ; si l'étudiant repasse sous le seuil, il sort de la liste                                     |
| AE-04 | MVP      | Information des étudiants : la séance annulée apparaît comme telle dans leur EDT                                                                                         | Statut visible dans la vue étudiant                                                                                                             |
| N-01  | MVP      | Centre de notifications in-app par profil, compteur de non-lus, marquer lu / tout lire                                                                                   | Chaque compte de démo reçoit exactement les événements du tableau ci-dessous                                                                    |
| N-02  | MVP      | Notification temps réel (WebSocket, SSE ou sondage court)                                                                                                                | Une alerte apparaît sans recharger la page                                                                                                      |
| N-03  | Bonus    | Envoi par e-mail en plus de l'in-app                                                                                                                                     | E-mail visible dans un serveur SMTP de test                                                                                                     |
| N-04  | Bonus    | Préférences : chaque utilisateur choisit ses canaux                                                                                                                      | Les choix sont respectés                                                                                                                        |

## 4. Règles métier (CDC §4)

| Code  | Règle                                                                                                                                                                  | Valeur par défaut                                                                                                                                                                                                                                                                                                                    |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| RG-02 | Grille horaire, définie par le chef de département : heure de début et de fin de chaque créneau, heure et durée de la pause ; une grille normale et une grille Ramadan | Grille normale : 6 créneaux de 1 h 30 : 08:00–09:30, 09:40–11:10, 11:20–12:50, pause 12:50–13:00, 13:00–14:30, 14:40–16:10, 16:20–17:50. Grille Ramadan : à saisir par le chef                                                                                                                                                       |
| RG-03 | Organisation                                                                                                                                                           | L'université compte 8 facultés, chacune composée de départements ; chaque spécialité est rattachée à un département et compte une ou plusieurs sections, elles-mêmes divisées en groupes ; CM par section, TD et TP par groupe. Le chef de département gère vœux, EDT, EMD et absences des spécialités de son département uniquement |
| RG-06 | Conflit groupe (bloquant)                                                                                                                                              | Un groupe ne peut pas avoir deux séances qui se chevauchent ; un CM ou un EMD de section bloque tous les groupes de cette section                                                                                                                                                                                                    |
| RG-08 | Avertissements (non bloquants)                                                                                                                                         | Plus de 4 séances le même jour pour un enseignant, ou plus de 5 pour un groupe ; séance placée sur un créneau que l'enseignant a déclaré indisponible dans ses vœux ; chevauchement pour un étudiant endetté (RG-21)                                                                                                                 |
| RG-09 | Fenêtre d'appel                                                                                                                                                        | L'appel s'ouvre au début de la séance et se scanne jusqu'à +15 min ; l'enseignant le clôture avant la fin de la séance                                                                                                                                                                                                               |
| RG-10 | Validité du QR Code                                                                                                                                                    | Code renouvelé toutes les 20 s ; un scan n'est accepté que pour un étudiant inscrit à la séance (groupe ou inscription individuelle), une seule fois                                                                                                                                                                                 |
| RG-11 | Comptage des absences                                                                                                                                                  | Le chef de département coche, matière par matière, si les absences y sont comptées (toutes cochées par défaut), et coche une case « compter les absences en CM » (non cochée par défaut). Seules les absences non justifiées d'une matière et d'un type comptés entrent dans le seuil                                                |
| RG-12 | Seuil d'absences                                                                                                                                                       | Nombre saisi par le chef de département, 5 par défaut. À la dernière absence autorisée (5e), préavis à l'étudiant ; au-delà (6e), alerte au chef de département et à l'étudiant                                                                                                                                                      |
| RG-13 | Délai de justification                                                                                                                                                 | 3 jours ouvrés après la séance ; un justificatif accepté retire l'absence du compteur et recalcule l'alerte                                                                                                                                                                                                                          |
| RG-19 | Calendrier universitaire                                                                                                                                               | Saisi par le rectorat (N3) pour toute l'université : dates des semestres, jours fériés, vacances, période du Ramadan. Facultés et départements en héritent                                                                                                                                                                           |
| RG-20 | Séances datées                                                                                                                                                         | À la publication, la semaine type de l'EDT génère les séances datées du semestre, hors jours fériés et vacances ; pendant le Ramadan, les séances suivent la grille Ramadan du département                                                                                                                                           |
| RG-21 | Étudiants endettés                                                                                                                                                     | L'étudiant reste rattaché à son groupe et est inscrit individuellement aux matières en dette d'un autre groupe. Un chevauchement déclenche un avertissement au chef ; l'étudiant choisit la séance qu'il suit. L'appel et les absences de la dette sont suivis dans le groupe de la dette                                            |

## 5. Workflows (CDC §6)

### W1 — Construction et publication de l'EDT (MVP), étape 4

4. L'EDT publié est verrouillé et les séances datées du semestre sont générées, hors jours fériés et
   vacances ; étudiants et enseignants sont notifiés ; les étudiants endettés en chevauchement
   choisissent leur séance.

### W2 — Appel et suivi des absences d'un étudiant (MVP)

1. L'enseignant ouvre l'appel ; le QR Code tourne toutes les 20 s ; les étudiants scannent jusqu'à
   +15 min.
2. L'enseignant corrige si besoin et clôture ; les non-scannés sont absents « non justifié ».
3. Le compteur de l'étudiant est recalculé : si la matière est comptée, il reçoit un préavis quand il
   atteint le seuil ; dès qu'il le dépasse, le chef de département et l'étudiant sont alertés.
4. L'étudiant dépose un justificatif sous 3 jours ouvrés ; N1 accepte ou refuse avec motif.
5. Un justificatif accepté retire l'absence du compteur et l'étudiant sort de la liste d'alerte s'il
   repasse sous le seuil.

### W3 — Absence d'un enseignant (MVP), étape 1

1. Cas prévu : l'enseignant déclare son absence ; le chef de département et les groupes concernés
   sont notifiés ; la séance apparaît annulée.

### W4 — Exclusion pour absentéisme (bonus)

1. N1 instruit le cas d'un étudiant de la liste d'alerte et propose l'exclusion avec avis motivé.
2. N2 confirme ou rejette.
3. La décision officielle (PDF avec QR Code de vérification) est notifiée ; les absences finalisées
   partent au mock PROGRES.

## 6. Notifications reçues (CDC M4)

Tableau complet des événements : `00-index.md` §6. Le tableau ci-dessous ne reproduit que la ou les colonnes de ce rôle.

| Événement                                 | Étudiant          |
| ----------------------------------------- | ----------------- |
| EDT ou planning des EMD publié            | ✓                 |
| Séance déplacée ou annulée                | ✓(si concerné)    |
| Préavis : seuil d'absences atteint        | ✓                 |
| Seuil d'absences dépassé                  | ✓                 |
| Justificatif accepté ou refusé            | ✓                 |
| Absence d'enseignant déclarée ou présumée | ✓(séance annulée) |
| Remplaçant désigné (bonus)                | ✓                 |

## 7. Modèle de données (CDC §7)

| Entité                      | Attributs principaux                                                                                                                                                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Utilisateur                 | id, nom, profil (A1/A2/A3/N1/N2/N3), statut enseignant (permanent / vacataire), grade, département, faculté                                                                                          |
| Spécialité, section, groupe | id, intitulé, niveau, département de rattachement, parent (spécialité → section → groupe), liste d'étudiants                                                                                         |
| Inscription en dette        | étudiant, matière, groupe de la dette, séance choisie en cas de chevauchement                                                                                                                        |
| Matière                     | id, intitulé, spécialité, niveau, volumes CM/TD/TP, absences comptées (oui / non)                                                                                                                    |
| Séance datée                | séance type, date, horaires réels (grille normale ou Ramadan), enseignant remplaçant, statut (prévue / annulée / enseignant absent présumé / remplacée / rattrapage)                                 |
| Appel                       | séance datée, ouverture, clôture, code QR courant, enseignant                                                                                                                                        |
| Présence                    | appel, étudiant, statut (présent / absent), mode (web / QR / correction), horodatage                                                                                                                 |
| Justificatif                | absence, fichier, statut (en attente / accepté / refusé), motif, validateur, date                                                                                                                    |
| Notification                | destinataire, profil, type (voir M4), objet lié, lu / non lu, date                                                                                                                                   |
| Paramètre du département    | seuil d'absences (5), absences en CM comptées (non), pondération TD, pondération TP, charge de référence par grade, délai de justification, fenêtre d'appel, délai de détection d'absence enseignant |

## 8. Kit de démo (CDC §7)

- Données détaillées pour 2 départements d'une même faculté : 2 spécialités par département, 2
  sections de 3 groupes (environ 30 étudiants par groupe), 8 enseignants permanents (dont 1 qui
  enseigne dans les deux départements) et 2 vacataires, 6 matières dont 1 non comptée pour les
  absences
- 3 étudiants endettés, dont 1 dont la dette chevauche une séance de son groupe
- Un historique d'appels sur 6 semaines : 1 étudiant à 4 absences, 1 à 5 et 1 à 6 en TD dans une
  même matière comptée, 1 à 7 absences dans la matière non comptée, et 1 dont 3 des 6
  absences sont en CM
- Calendrier universitaire de l'année : semestres, 2 jours fériés dans les 6 premières semaines, une
  période de vacances, la période du Ramadan

## 9. Exigences non fonctionnelles (CDC §8)

| Thème                | Exigence hackathon                                                                                                                                                                                              |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Données personnelles | Justificatifs (parfois médicaux) visibles uniquement par l'étudiant et N1 ; compteurs d'absences non visibles des autres étudiants ; conformité visée à la loi 18-07 sur la protection des données personnelles |
| Anti-fraude          | QR Code renouvelé et lié à la séance (RG-10) ; pas de scan après clôture                                                                                                                                        |
| Responsive           | Utilisable dès 360 px de large, indispensable pour le scan QR côté étudiant                                                                                                                                     |
| Multilingue          | Français obligatoire ; arabe (RTL) et anglais en bonus                                                                                                                                                          |
| Accessibilité        | Navigation clavier et contrastes suffisants (objectif WCAG 2.1 AA)                                                                                                                                              |

## 10. Scénario de démo (CDC §9), étapes où A1 agit

5. On montre qu'aucune séance datée n'existe les jours fériés et que les séances du Ramadan
   suivent la grille Ramadan ; l'étudiant endetté choisit sa séance.
6. Le chef déplace une séance publiée ; seuls les étudiants et l'enseignant concernés sont notifiés.
7. Un enseignant ouvre l'appel par QR Code ; un étudiant scanne, un second scan et un scan d'un
   étudiant non inscrit sont refusés. À la clôture, l'étudiant à 4 absences reçoit le préavis, celui à 5
   déclenche l'alerte au chef ; ceux de la matière décochée et des absences en CM ne déclenchent
   rien.
8. L'étudiant alerté dépose un justificatif ; le chef l'accepte et l'étudiant sort de la liste d'alerte.

## 11. Traçabilité projet (hors CDC)

| Élément    | Emplacement                                                                                                                                                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pages      | `frontend/src/pages/StudentDashboardPage.tsx`, `TimetablePage.tsx`, `ExamsPage.tsx`, `DebtsPage.tsx`, `AttendancePage.tsx`, `StudentScanPage.tsx`, `JustificationsPage.tsx`, `MaterialsPage.tsx`, `GradesPage.tsx`, `NotificationsPage.tsx` |
| Navigation | `frontend/src/components/AppLayout.tsx` (branche `STUDENT`)                                                                                                                                                                                 |
| Backend    | `attendance/`, `justifications/`, `debts/`, `decisions/`, `student/`, `grades/`, `notifications/`, `timetable/`, `exams/`                                                                                                                   |

| ID    | État                  | Écart constaté                                                 |
| ----- | --------------------- | -------------------------------------------------------------- |
| C-01  | `Vérifié`             | Calendrier écrit par le Rectorat et visible par l'étudiant.    |
| E-07  | `Vérifié`             | Vues filtrées côté serveur ; le `groupId` client est ignoré.   |
| E-10  | `Vérifié`             | Choix de séance de dette implémenté.                           |
| E-15  | `Vérifié`             | `GET /api/timetable/ical`.                                     |
| P-02  | `Vérifié`             | QR 20 s, fenêtre +15 min, anti-doublon.                        |
| P-04  | `Vérifié`             | Compteur étudiant + compteur N1 dans `GET /api/dashboard`.     |
| P-05  | `Vérifié`             | Préavis unique par matière.                                    |
| P-06  | `Vérifié`             | Alerte + liste « au-delà du seuil » du tableau de bord N1.     |
| P-07  | `Vérifié`             | Dépôt, décision N1 et sortie de la liste d'alerte.             |
| AE-04 | `Vérifié`             | Séance annulée visible.                                        |
| N-01  | `Vérifié`             | Centre, compteur, lu / tout lu.                                |
| N-02  | `Vérifié`             | WebSocket avec repli REST.                                     |
| N-03  | `Vérifié` (optionnel) | Adresse déclarée ; payload Resend capturé sur serveur de test. |
| N-04  | `Vérifié`             | Opt-in explicite ; l'in-app reste toujours actif.              |

Limitation : la génération automatique des séances datées (E-08 / RG-20) n'existe pas ; les séances
sont des lignes datées créées à l'unité. L'adresse e-mail de notification est déclarée par l'étudiant
et n'est pas vérifiée ; la livraison Resend exige `RESEND_API_KEY`, `EMAIL_FROM` et un expéditeur
vérifié.

Kit de démonstration : le seed génère 24 groupes (2 spécialités par département, 2 sections de
3 groupes), 8 enseignants permanents + 2 vacataires, 6 matières dont 1 non comptée, 30 étudiants par
groupe, les grilles Ramadan et 3 séances datées de février 2027.

Comptes de démo du dépôt (hors CDC) : `12345` / `Lina` (standard), `12346` / `Yasmine` (endettée),
`12349` / `Anis` (décision d'exclusion).
