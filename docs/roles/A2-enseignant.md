# A2 — Enseignant

> **Source** : `CDC_Hackathon_R2_Pedagogie_Ver2.0.pdf` (CDC PUI v6.0 §6, 3 décembre 2026).
> Les sections marquées « CDC » reproduisent le texte original. Les sections marquées
> « Traçabilité projet » sont notre analyse du dépôt, hors CDC.
>
> Règles transverses (RBAC complet, RG-01→RG-22, W0→W4, modèle de données, kit, NFR, barème) :
> `00-index.md`. Ce fichier remplace les anciens
> `docs/teacher-a2-requirements-traceability.md` et `docs/teacher-a2-implementation-report.md`.

## 1. Rôle (CDC §3)

| Profil        | Rôle dans R2                                                                                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A2 Enseignant | Permanent : remplit sa fiche de vœux. Tous : consultent leur charge et leurs séances, ouvrent et clôturent l'appel, déclarent à l'avance une absence, régularisent une absence détectée automatiquement |

Compte de démo exigé (CDC §3) : 1 enseignant permanent qui intervient dans les deux départements.
Les vacataires n'ont pas besoin de compte pour la démo.

## 2. Droits (CDC §3)

| Module                                   | A2  |
| ---------------------------------------- | --- |
| Calendrier universitaire                 | ◎   |
| Attribution des salles aux départements  | ✗   |
| Paramétrage du département               | ✗   |
| Fiche de vœux et affectation des charges | ✓   |
| Emploi du temps et EMD                   | ✓   |
| Présences et absences des étudiants      | ✓   |
| Absences des enseignants                 | ✓   |
| Notifications                            | ✓   |
| Éditions                                 | ◎   |
| Tableaux de bord                         | ✗   |

> Pour A1 et A2, ◎ signifie « ses propres données » : l'enseignant voit ses séances, sa charge et ses
> absences. (CDC §3)

## 3. Exigences (CDC §5)

| ID    | Priorité | Exigence                                                                                                                                                                                                                                         | Critère d'acceptation                                                                                                          |
| ----- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| V-01  | MVP      | Ouverture de la campagne de vœux par le chef de département : semestre, dates d'ouverture et de clôture, besoins à couvrir (pour chaque matière : nombre de sections en CM, de groupes en TD et en TP)                                           | Les enseignants permanents du département sont notifiés à l'ouverture                                                          |
| V-02  | MVP      | Fiche de vœux de l'enseignant permanent : choix classés (matière, spécialité, niveau, type CM/TD/TP), créneaux préférés et indisponibles, remarques (RG-17)                                                                                      | Moins de 3 choix est refusé ; la fiche est modifiable jusqu'à la clôture, puis verrouillée                                     |
| V-03  | MVP      | Tableau de suivi du chef : taux de soumission en temps réel, liste des retardataires, relance automatique (RG-17)                                                                                                                                | La relance part 2 jours avant la clôture aux seuls retardataires                                                               |
| V-06  | MVP      | Validation de l'affectation et notification individuelle de la charge définitive à chaque enseignant                                                                                                                                             | Après validation, toute modification est tracée (RG-16) et notifiée à l'enseignant concerné                                    |
| V-07  | MVP      | L'affectation alimente l'EDT : à la saisie d'une séance, seuls les enseignants affectés à cette matière, ce type et ce groupe sont proposés ; les créneaux préférés sont prioritaires dans les propositions (E-04)                               | Placer un enseignant non affecté est refusé ; un créneau déclaré indisponible déclenche l'avertissement RG-08                  |
| C-01  | MVP      | Saisie du calendrier universitaire par le rectorat : semestres, jours fériés, vacances, période du Ramadan (RG-19)                                                                                                                               | Le calendrier est visible dans tous les départements sans ressaisie                                                            |
| E-07  | MVP      | Vues personnalisées : étudiant (son groupe, sa section et ses dettes), enseignant (ses séances), département (tout, filtrable par spécialité, enseignant, groupe, salle)                                                                         | Chaque profil de démo ne voit que ce qui le concerne                                                                           |
| E-09  | MVP      | Programmation des EMD sur le même principe que l'EDT : période d'examens, séances d'examen par matière et spécialité, mêmes contrôles de conflits (enseignant surveillant, salle, section, capacité), propositions, publication et notifications | Deux EMD d'une même section sur le même créneau sont refusés                                                                   |
| E-15  | Bonus    | Export iCal                                                                                                                                                                                                                                      | Le fichier .ics s'importe dans Google Agenda ou Outlook                                                                        |
| P-01  | MVP      | Appel depuis l'interface web : liste pré-remplie avec les étudiants du groupe et les endettés inscrits à cette séance, présent ou absent                                                                                                         | La liste correspond aux inscrits de la séance datée                                                                            |
| P-02  | MVP      | Appel par QR Code renouvelé (RG-09, RG-10) : l'enseignant l'affiche, l'étudiant le scanne depuis son téléphone (web responsive)                                                                                                                  | Un code expiré, un second scan ou un étudiant non inscrit à la séance est refusé                                               |
| P-03  | MVP      | Clôture de l'appel par l'enseignant, avec correction manuelle possible et tracée                                                                                                                                                                 | Après clôture, les non-scannés sont enregistrés absents                                                                        |
| P-08  | Bonus    | Appel hors connexion sur le poste ou le téléphone de l'enseignant, synchronisé au retour du réseau                                                                                                                                               | Aucun doublon après synchronisation                                                                                            |
| P-09  | Bonus    | Liste d'appel imprimable par séance, en secours                                                                                                                                                                                                  | PDF avec les inscrits de la séance                                                                                             |
| AE-01 | MVP      | Déclaration préalable par l'enseignant : séances concernées, motif, pièce jointe facultative                                                                                                                                                     | Le chef de département et les étudiants des groupes concernés sont notifiés immédiatement                                      |
| AE-02 | MVP      | Détection automatique : appel non ouvert 15 min après le début (RG-14)                                                                                                                                                                           | La séance passe « enseignant absent présumé » et le chef de département est notifié sans action humaine                        |
| AE-03 | MVP      | Régularisation par l'enseignant (retard, oubli d'appel, motif) puis décision du chef : absence confirmée ou levée                                                                                                                                | Le statut final et son auteur sont tracés                                                                                      |
| AE-06 | Bonus    | Remplacement de la séance : le système propose les enseignants de la même matière libres sur ce créneau (contrôles M1) ; le chef de département désigne le remplaçant                                                                            | Le remplaçant et les étudiants sont notifiés ; la séance s'affiche avec le nouvel enseignant et compte dans son volume horaire |
| AE-07 | Bonus    | À défaut de remplaçant, rattrapage sur un créneau sans conflit, validé par N1                                                                                                                                                                    | La séance de rattrapage apparaît dans l'EDT sans conflit                                                                       |
| N-01  | MVP      | Centre de notifications in-app par profil, compteur de non-lus, marquer lu / tout lire                                                                                                                                                           | Chaque compte de démo reçoit exactement les événements du tableau ci-dessous                                                   |
| N-02  | MVP      | Notification temps réel (WebSocket, SSE ou sondage court)                                                                                                                                                                                        | Une alerte apparaît sans recharger la page                                                                                     |
| N-03  | Bonus    | Envoi par e-mail en plus de l'in-app                                                                                                                                                                                                             | E-mail visible dans un serveur SMTP de test                                                                                    |
| N-04  | Bonus    | Préférences : chaque utilisateur choisit ses canaux                                                                                                                                                                                              | Les choix sont respectés                                                                                                       |

### 3.1 Exigences transverses qui concernent A2 (CDC §5)

Ces exigences sont portées par N1, mais elles produisent pour A2 un résultat visible ou une
notification. Elles complètent le tableau ci-dessus, qui ne liste que les exigences où A2 agit.

| ID   | Priorité | Ce que A2 en reçoit                                                                                    | Critère d'acceptation                            |
| ---- | -------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| V-01 | MVP      | Notification d'ouverture de la campagne de vœux (enseignants permanents)                               | reçue à l'ouverture                              |
| V-03 | MVP      | Relance automatique si la fiche n'est pas soumise, 2 jours avant la clôture                            | seuls les retardataires sont relancés            |
| V-04 | MVP      | Charge définitive affichée avec volume (RG-15) et sous-charge/surcharge (RG-18)                        | volume et écart conformes au calcul manuel       |
| V-05 | MVP      | Affectation directe des vacataires ; leur volume suit RG-15                                            | visible dans la charge du vacataire              |
| E-08 | MVP      | EDT publié verrouillé ; modifications ultérieures tracées et notifiées aux seules personnes concernées | A2 ne reçoit que les changements qui le touchent |
| E-10 | MVP      | La liste d'appel reflète la séance choisie par l'étudiant endetté                                      | liste = inscrits de la séance datée              |
| D-03 | MVP (M5) | PDF « emploi du temps par enseignant » limité à ses propres séances                                    | conforme à l'EDT publié                          |
| D-05 | MVP (M5) | PDF « volume horaire hebdomadaire » (CM/TD/TP, pondérations, écart à la référence)                     | total = calcul manuel                            |

## 4. Règles métier (CDC §4)

| Code  | Règle                                                                                                                                                                  | Valeur par défaut                                                                                                                                                                                                                                                                                                                    |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| RG-02 | Grille horaire, définie par le chef de département : heure de début et de fin de chaque créneau, heure et durée de la pause ; une grille normale et une grille Ramadan | Grille normale : 6 créneaux de 1 h 30 : 08:00–09:30, 09:40–11:10, 11:20–12:50, pause 12:50–13:00, 13:00–14:30, 14:40–16:10, 16:20–17:50. Grille Ramadan : à saisir par le chef                                                                                                                                                       |
| RG-03 | Organisation                                                                                                                                                           | L'université compte 8 facultés, chacune composée de départements ; chaque spécialité est rattachée à un département et compte une ou plusieurs sections, elles-mêmes divisées en groupes ; CM par section, TD et TP par groupe. Le chef de département gère vœux, EDT, EMD et absences des spécialités de son département uniquement |
| RG-04 | Conflit enseignant (bloquant)                                                                                                                                          | Un enseignant ne peut pas avoir deux séances qui se chevauchent, y compris dans deux départements différents                                                                                                                                                                                                                         |
| RG-08 | Avertissements (non bloquants)                                                                                                                                         | Plus de 4 séances le même jour pour un enseignant, ou plus de 5 pour un groupe ; séance placée sur un créneau que l'enseignant a déclaré indisponible dans ses vœux ; chevauchement pour un étudiant endetté (RG-21)                                                                                                                 |
| RG-09 | Fenêtre d'appel                                                                                                                                                        | L'appel s'ouvre au début de la séance et se scanne jusqu'à +15 min ; l'enseignant le clôture avant la fin de la séance                                                                                                                                                                                                               |
| RG-10 | Validité du QR Code                                                                                                                                                    | Code renouvelé toutes les 20 s ; un scan n'est accepté que pour un étudiant inscrit à la séance (groupe ou inscription individuelle), une seule fois                                                                                                                                                                                 |
| RG-14 | Détection d'absence enseignant                                                                                                                                         | Si l'appel n'est pas ouvert 15 min après le début de la séance, la séance passe « enseignant absent présumé » et le chef de département est notifié immédiatement                                                                                                                                                                    |
| RG-15 | Volume horaire hebdomadaire d'un enseignant                                                                                                                            | (Nb CM + Nb TD × pondération TD + Nb TP × pondération TP) × 1,5 h. Les pondérations sont fixées par le chef de département ; aucune valeur n'est imposée                                                                                                                                                                             |
| RG-16 | Traçabilité                                                                                                                                                            | Toute modification d'un EDT publié, d'un appel clôturé, d'une affectation, d'une attribution de salle ou d'un paramètre est horodatée avec son auteur et son motif                                                                                                                                                                   |
| RG-17 | Fiche de vœux                                                                                                                                                          | Au moins 3 choix classés par enseignant permanent, modifiables jusqu'à la clôture de la campagne ; relance automatique 2 jours avant la clôture                                                                                                                                                                                      |
| RG-18 | Charge de référence                                                                                                                                                    | Volume hebdomadaire de référence par grade, saisi par le chef de département ; l'affectation signale sous-charge et surcharge par rapport à cette valeur                                                                                                                                                                             |
| RG-22 | Enseignants vacataires                                                                                                                                                 | Pas de fiche de vœux : le chef les affecte directement sur les besoins non couverts. Leur volume horaire suit RG-15                                                                                                                                                                                                                  |

## 5. Workflows (CDC §6)

### W0 — Vœux et affectation des charges (MVP)

1. Le chef de département saisit les besoins du semestre et ouvre la campagne ; les enseignants
   sont notifiés.
2. Chaque enseignant remplit sa fiche de vœux (au moins 3 choix classés, créneaux préférés et
   indisponibles) ; le chef suit le taux de soumission.
3. Deux jours avant la clôture, les retardataires sont relancés ; à la clôture, les fiches sont
   verrouillées.
4. Le système propose une affectation ; le chef l'ajuste en voyant besoins non couverts, sous-
   charges et surcharges, et affecte des vacataires sur les besoins restants.
5. Le chef valide ; chaque enseignant reçoit sa charge définitive, qui alimente la construction de
   l'EDT (W1).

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

### W3 — Absence d'un enseignant (MVP)

1. Cas prévu : l'enseignant déclare son absence ; le chef de département et les groupes concernés
   sont notifiés ; la séance apparaît annulée.
2. Cas non prévu : 15 min après le début, aucun appel ouvert ; la séance passe « enseignant absent
   présumé » et le chef de département est notifié.
3. L'enseignant peut régulariser (retard, oubli d'appel) avec un motif.
4. Le chef de département confirme ou lève l'absence ; une absence confirmée crée une séance «
   à rattraper » dans son tableau de bord.
5. Bonus : le système propose les enseignants de la matière libres sur ce créneau ; le chef désigne
   un remplaçant, ou à défaut valide un rattrapage sans conflit ; les étudiants sont notifiés.

## 6. Notifications reçues (CDC M4)

Tableau complet des événements : `00-index.md` §6. Le tableau ci-dessous ne reproduit que la ou les colonnes de ce rôle.

| Événement                              | Enseignant       |
| -------------------------------------- | ---------------- |
| Campagne de vœux ouverte               | ✓                |
| Relance : fiche de vœux non soumise    | ✓(retardataires) |
| Charge définitive affectée ou modifiée | ✓                |
| EDT ou planning des EMD publié         | ✓                |
| Séance déplacée ou annulée             | ✓(si concerné)   |
| Absence d'enseignant à régulariser     | ✓                |
| Remplaçant désigné (bonus)             | ✓(remplaçant)    |

## 7. Modèle de données (CDC §7)

| Entité                   | Attributs principaux                                                                                                                                                                                 |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Utilisateur              | id, nom, profil (A1/A2/A3/N1/N2/N3), statut enseignant (permanent / vacataire), grade, département, faculté                                                                                          |
| Campagne de vœux         | département, semestre, ouverture, clôture, statut, besoins (matière, type, nombre de sections ou groupes)                                                                                            |
| Vœu                      | campagne, enseignant, rang, matière, type, créneaux préférés, créneaux indisponibles, remarque, date de soumission                                                                                   |
| Affectation              | campagne, enseignant, matière, type, section ou groupe, origine (vœu / directe vacataire), statut (proposée / validée)                                                                               |
| Séance type              | matière, type (CM / TD / TP / EMD), section ou groupe, enseignant (ou surveillants pour un EMD), salle, jour, créneau, semestre, statut (brouillon / publiée)                                        |
| Séance datée             | séance type, date, horaires réels (grille normale ou Ramadan), enseignant remplaçant, statut (prévue / annulée / enseignant absent présumé / remplacée / rattrapage)                                 |
| Appel                    | séance datée, ouverture, clôture, code QR courant, enseignant                                                                                                                                        |
| Présence                 | appel, étudiant, statut (présent / absent), mode (web / QR / correction), horodatage                                                                                                                 |
| Absence enseignant       | séance datée, origine (déclarée / détectée), motif, statut (présumée / confirmée / levée), décideur                                                                                                  |
| Notification             | destinataire, profil, type (voir M4), objet lié, lu / non lu, date                                                                                                                                   |
| Paramètre du département | seuil d'absences (5), absences en CM comptées (non), pondération TD, pondération TP, charge de référence par grade, délai de justification, fenêtre d'appel, délai de détection d'absence enseignant |
| Journal                  | action, auteur, objet, avant / après, motif, horodatage                                                                                                                                              |

## 8. Kit de démo (CDC §7)

- Données détaillées pour 2 départements d'une même faculté : 2 spécialités par département, 2
  sections de 3 groupes (environ 30 étudiants par groupe), 8 enseignants permanents (dont 1 qui
  enseigne dans les deux départements) et 2 vacataires, 6 matières dont 1 non comptée pour les
  absences
- Les besoins du semestre et les fiches de vœux de 7 enseignants sur 8 (un retardataire), avec au
  moins un besoin qu'aucun vœu ne couvre
- La grille horaire normale par défaut (RG-02) ; aucune grille Ramadan, pondération ni charge de
  référence : le chef les saisit pendant la démo
- Une période d'EMD de 2 semaines à programmer
- Un historique d'appels sur 6 semaines : 1 étudiant à 4 absences, 1 à 5 et 1 à 6 en TD dans une
  même matière comptée, 1 à 7 absences dans la matière non comptée, et 1 dont 3 des 6
  absences sont en CM

## 9. Scénario de démo (CDC §9), étapes où A2 agit

3. Il clôture la campagne de vœux (un retardataire a été relancé), lance la proposition
   d'affectation, affecte un vacataire sur le besoin non couvert, traite une surcharge, puis valide.
4. Le chef déplace une séance publiée ; seuls les étudiants et l'enseignant concernés sont notifiés.
5. Un enseignant ouvre l'appel par QR Code ; un étudiant scanne, un second scan et un scan d'un
   étudiant non inscrit sont refusés. À la clôture, l'étudiant à 4 absences reçoit le préavis, celui à 5
   déclenche l'alerte au chef ; ceux de la matière décochée et des absences en CM ne déclenchent
   rien.
6. Sur une autre séance, personne n'ouvre l'appel ; à +15 min le chef reçoit l'alerte « enseignant
   absent présumé » et confirme l'absence (bonus : il désigne un remplaçant).

## 10. Traçabilité projet (hors CDC)

| Élément         | Emplacement                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pages           | `frontend/src/pages/TeachingPage.tsx`, `TeacherAbsencesPage.tsx`, `TeacherExamsPage.tsx`, `AttendancePage.tsx`, `TimetablePage.tsx`                                                                                                                                                                                                                                                                      |
| Navigation      | `frontend/src/components/AppLayout.tsx` (branche `TEACHER`)                                                                                                                                                                                                                                                                                                                                              |
| Modules backend | `teaching/`, `teacher-absences/`, `teacher-documents/`, `attendance/`, `exams/`, `calendar/`, `timetable/`                                                                                                                                                                                                                                                                                               |
| Routes A2       | `GET /api/teaching/overview/me`, `GET /api/teaching/assignments/me`, `GET /api/teaching/campaigns/:id`, `PUT /api/teaching/campaigns/:id/preference`, `POST/GET /api/teacher-absences*`, `GET /api/teacher-documents/*.pdf`, `GET /api/exams/teacher/me`, `GET /api/calendar/me`, `GET /api/timetable/ical`, `POST /api/sessions/:id/attendance/{qr,close,sync}`, `GET /api/sessions/:id/attendance/pdf` |

| ID    | État                        | Écart constaté                                                                                                                                      |
| ----- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| V-01  | `Vérifié`                   | Notification d'ouverture aux permanents.                                                                                                            |
| V-02  | `Vérifié`                   | ≥ 3 choix, verrouillage à la clôture.                                                                                                               |
| V-03  | `Vérifié`                   | Relance unique des retardataires.                                                                                                                   |
| V-06  | `Vérifié`                   | Charge validée, notification + audit.                                                                                                               |
| V-07  | `Vérifié` (critère : refus) | Refus `TEACHER_NOT_ASSIGNED` ; avertissements RG-08 renvoyés à la création. Le sélecteur propose encore tous les enseignants actifs du département. |
| E-07  | `Vérifié`                   | Vue « mes séances ».                                                                                                                                |
| E-09  | `Partiel`                   | Lecture des surveillances ; aucune route d'écriture EMD.                                                                                            |
| E-15  | `Vérifié`                   | iCal `text/calendar`.                                                                                                                               |
| P-01  | `Vérifié`                   | Liste pré-remplie groupe + dettes.                                                                                                                  |
| P-02  | `Vérifié`                   | QR 20 s, code expiré/doublon/non-inscrit refusés.                                                                                                   |
| P-03  | `Vérifié`                   | Clôture + correction motivée auditée.                                                                                                               |
| P-08  | `Vérifié`                   | Synchronisation idempotente.                                                                                                                        |
| P-09  | `Vérifié`                   | PDF d'appel.                                                                                                                                        |
| AE-01 | `Vérifié`                   | Déclaration + notification N1/groupes.                                                                                                              |
| AE-02 | `Vérifié`                   | Détection présumée à +15 min.                                                                                                                       |
| AE-03 | `Vérifié`                   | Régularisation + décision N1.                                                                                                                       |
| AE-06 | `Vérifié`                   | Les séances de remplacement datées comptent dans la charge du remplaçant.                                                                           |
| AE-07 | `Vérifié`                   | Rattrapage sans conflit.                                                                                                                            |
| N-01  | `Vérifié`                   | Centre, compteur, lu / tout lu.                                                                                                                     |
| N-02  | `Vérifié`                   | WebSocket + repli REST.                                                                                                                             |
| N-03  | `Vérifié` (optionnel)       | Resend configurable.                                                                                                                                |
| N-04  | `Vérifié`                   | Préférences de canal.                                                                                                                               |

Autres écarts : la génération des séances datées (E-08 / RG-20) n'existe pas ; la publication EMD
n'existe pas ; P-09 est une décision d'équipe documentée ; P-10 et B-02 ne sont pas accordés à A2
dans l'ancien périmètre, à revalider sur ce CDC. RG-08 est émis pour les quatre sous-règles (plus de
4 séances/jour enseignant, plus de 5/jour groupe, créneau déclaré indisponible, chevauchement d'un
étudiant endetté) ; les propositions E-04 et le rapport E-05 restent des écrans N1 non implémentés.

Comptes de démo du dépôt (hors CDC) : `teacher.info@demo.test` / `Yacine` (permanent),
`teacher.math@demo.test` / `Omar` (vacataire), `teacher.cross@demo.test` / `Ines`
(multi-départements).
