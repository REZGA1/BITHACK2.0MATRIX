# API — PUI R2 Pédagogie

Toutes les routes applicatives sont sous `/api`, sauf `/health`. Les réponses de l’application
utilisent la forme :

```json
{ "success": true, "data": {} }
```

```json
{ "success": false, "error": { "code": "CODE", "message": "Message lisible" } }
```

Les routes Better Auth (`/api/auth/*`) conservent leur propre format.

## Authentification

Better Auth gère la connexion, la session et la déconnexion. **L’inscription publique est
désactivée** (`disableSignUp`) : les comptes sont provisionnés par l’administration. Le cookie de
session est vérifié côté serveur à chaque requête protégée. Aucun identifiant de rôle, de
département, de groupe ou d’étudiant fourni par le client n’est utilisé pour l’autorisation : le
serveur relit ces valeurs depuis la session.

Les étudiants se connectent avec leur **matricule** (stocké comme texte, unique) et leur mot de passe
initial. Le client transforme le matricule en alias interne `matricule@students.local` pour Better
Auth ; aucun endpoint d’inscription n’est exposé. Les autres rôles utilisent leur adresse e-mail.

| Méthode | Route         | Accès                        |
| ------- | ------------- | ---------------------------- |
| ALL     | `/api/auth/*` | Public / session Better Auth |
| GET     | `/health`     | Public                       |

## Comptes et rôles

| Méthode | Route                    | Accès                      |
| ------- | ------------------------ | -------------------------- |
| GET     | `/api/me`                | Session                    |
| GET     | `/api/users`             | Doyen, Chef de département |
| POST    | `/api/users`             | Doyen, Chef de département |
| PATCH   | `/api/users/:id`         | Doyen, Chef de département |
| DELETE  | `/api/users/:id`         | Doyen, Chef de département |
| POST    | `/api/users/:id/approve` | Doyen                      |

Le profil étudiant expose la faculté (via le département), le département, la spécialité, le
niveau, la section, le groupe, le sous-groupe TP et le matricule. Le Doyen peut provisionner des
étudiants et des enseignants :

- étudiant : `firstName`, `lastName`, `role: "STUDENT"`, `registrationNumber`, `groupId` ;
  l’alias interne `matricule@students.local` et le mot de passe initial (= prénom) sont dérivés
  côté serveur ;
- enseignant : `firstName`, `lastName`, `email`, `role: "TEACHER"`, `departmentId` ; si le mot de
  passe est omis, la partie locale de l’adresse e-mail est utilisée.

Le matricule est unique en base et conservé sous forme de chaîne (zéros initiaux préservés).
Un seul `DOYEN` peut exister et un seul Chef actif par département.

## Profil et photos de profil

| Méthode | Route                 | Accès   |
| ------- | --------------------- | ------- |
| GET     | `/api/profile/avatar` | Session |
| POST    | `/api/profile/avatar` | Session |

Les photos de profil sont **fixes et en lecture seule pour tous les rôles**. `POST` renvoie toujours
`403 AVATAR_READ_ONLY`, quel que soit le corps envoyé. Le seed attribue un portrait web distinct à
chaque persona (Random User Generator). Better Auth refuse aussi toute tentative de mise à jour du
champ `image` via `/api/auth/update-user`. Aucune route d’administration ne permet de modifier
`user.image`.

## Départements et groupes

| Méthode | Route                         | Accès                      |
| ------- | ----------------------------- | -------------------------- |
| GET     | `/api/departments`            | Doyen, Chef de département |
| POST    | `/api/departments`            | Doyen                      |
| POST    | `/api/departments/:id/groups` | Doyen, Chef de département |

## Calendrier universitaire (N3)

| Méthode | Route                       | Accès             |
| ------- | --------------------------- | ----------------- |
| GET     | `/api/calendar/entries`     | Session (lecture) |
| POST    | `/api/calendar/entries`     | Rectorat          |
| PUT     | `/api/calendar/entries/:id` | Rectorat          |
| DELETE  | `/api/calendar/entries/:id` | Rectorat          |

Le calendrier est universitaire : les entrées créées ont `departmentId = null`. Types acceptés :
`SEMESTER`, `HOLIDAY`, `VACATION`, `RAMADAN`. **Tous les profils authentifiés** lisent le calendrier
(RBAC ◎, C-01) via `GET /api/calendar/entries`, `GET /api/calendar/me` ou dans
`GET /api/timetable` ; seul le rectorat écrit. Chaque écriture est journalisée
(`CALENDAR_ENTRY_CREATED/UPDATED/DELETED`).

## Tableau de bord (N1/N2/N3)

| Méthode | Route                               | Accès                                |
| ------- | ----------------------------------- | ------------------------------------ |
| GET     | `/api/dashboard?courseId=&groupId=` | Chef de département, Doyen, Rectorat |

Le Chef est limité à son département ; le Doyen et le Rectorat voient tous les départements. La
réponse contient les totaux, les départements agrégés, la liste des étudiants au-delà du seuil et les
compteurs par étudiant et matière (absences justifiées, comptées, seuil, taux). Le compteur est le
même que celui de l'étudiant (séances publiées et non annulées uniquement).

Le tableau de bord expose aussi les indicateurs N1/N2 :

- `teacherAbsences` (TB-02) : totaux déclarées/présumées/confirmées, séances **à remplacer ou
  rattraper**, agrégats par enseignant et par matière, et les 100 dernières lignes.
- `charges` (TB-03) : par campagne, nombre de permanents, fiches soumises, taux de soumission,
  besoins attendus/couverts/non couverts, puis les sous-charges et surcharges RG-18.
- `rooms` (TB-04) : semaine courante (samedi → jeudi), taux moyen et taux par salle attribuée. Le
  taux est calculé par la même fonction que l'édition D-04.

## Emploi du temps (étudiant)

| Méthode | Route                                                                                      | Accès                                |
| ------- | ------------------------------------------------------------------------------------------ | ------------------------------------ |
| GET     | `/api/timetable?from=&to=&groupId=&teacherId=&roomId=&courseId=&specialization=&semester=` | Session, filtré par rôle             |
| GET     | `/api/timetable/filters`                                                                   | Personnel, Chef de département       |
| GET     | `/api/timetable/grid?departmentId=&date=`                                                  | Chef de département, Doyen           |
| GET     | `/api/timetable/ical`                                                                      | Étudiant                             |
| GET     | `/api/timetable/conflicts?departmentId=`                                                   | Chef de département, Doyen, Rectorat |
| POST    | `/api/sessions/proposals`                                                                  | Chef de département, Doyen           |
| POST    | `/api/sessions`                                                                            | Chef de département, Doyen           |
| POST    | `/api/sessions/:id/publish`                                                                | Chef de département, Doyen           |
| POST    | `/api/sessions/:id/reschedule`                                                             | Chef de département, Doyen           |
| POST    | `/api/sessions/:id/absence`                                                                | Chef de département, Doyen           |
| POST    | `/api/sessions/:id/replacement`                                                            | Chef de département, Doyen           |
| POST    | `/api/sessions/:id/makeup`                                                                 | Chef de département, Doyen           |
| PATCH   | `/api/sessions/:id`                                                                        | Chef de département, Doyen           |
| DELETE  | `/api/sessions/:id`                                                                        | Chef de département, Doyen           |
| GET     | `/api/rooms`                                                                               | Doyen, Chef, Enseignant, Personnel   |
| POST    | `/api/rooms`                                                                               | Chef de département, Doyen           |
| PATCH   | `/api/rooms/:id/assignment`                                                                | Doyen                                |
| GET     | `/api/rooms/:id/occupancy?weekStart=`                                                      | Doyen, Chef, Personnel, Rectorat     |
| GET     | `/api/rooms/available?courseId=&groupId=&startsAt=&endsAt=&sessionType=&teacherId=`        | Chef de département, Doyen           |
| GET     | `/api/courses`                                                                             | Doyen, Chef, Enseignant, Personnel   |
| POST    | `/api/courses`                                                                             | Chef de département, Doyen           |
| PATCH   | `/api/courses/:id`                                                                         | Chef de département, Doyen           |

Une séance contient : cours, enseignant (et remplaçant éventuel), groupe, salle, début, fin, type
(`LECTURE`, `TUTORIAL`, `PRACTICAL`), semestre (`S1`, `S2`), statut, parité A/B, sous-groupe TP,
séance d’origine (rattrapage), état de publication, spécialité et section du groupe. Les dates sont
en ISO 8601 et stockées en `timestamptz`.

Le **personnel ATS** (`STAFF`) est limité au département de son compte et doit posséder
`timetable.read`. `GET /api/timetable/filters` lui renvoie uniquement les groupes, les noms des
enseignants ayant des séances dans ce département et les salles accessibles ; aucun compte n’est
exposé. Le filtre `specialization` s’applique à l’EDT (D-01/E-07).

`POST /api/sessions` refuse un enseignant non affecté à la matière, au type et au groupe
(`409 TEACHER_NOT_ASSIGNED`, hors rattrapage validé par N1) et renvoie `data.warnings` : les
avertissements RG-08 non bloquants (plus de 4 séances le même jour pour l’enseignant, plus de 5 pour
le groupe, créneau déclaré indisponible dans les vœux, chevauchement d’une séance d’un étudiant
endetté).

`GET /api/timetable/conflicts` (E-05) renvoie `{ sessions, conflicts, blockingCount }` pour les
chevauchements enseignant/salle/groupe (RG-04/05/06) de l’EDT complet. Le Chef est limité à son
département, le Doyen/Rectorat peuvent cibler `departmentId`. Les types/capacités de salle (RG-07)
sont refusés à l’enregistrement et ne peuvent donc pas subsister dans le rapport.

`POST /api/sessions/proposals` (E-04) reçoit la même charge utile qu’une création de séance et
renvoie jusqu’à six propositions `{ startsAt, endsAt, roomId, roomName, reason }` : créneaux libres
pour le même enseignant et le même groupe, avec une salle attribuée libre, de type et de capacité
conformes. Aucune proposition n’est enregistrée automatiquement.

`POST /api/sessions` applique RG-07 avec l’effectif réel de la séance : les étudiants du groupe
**plus** les étudiants endettés inscrits à cette matière et à ce groupe (RG-21). Si la salle est trop
petite, la requête est refusée avec `409 ROOM_CAPACITY`. `GET /api/rooms/available` expose le même
calcul et renvoie `{ headcount, homeCount, debtCount, groupBusy, teacherBusy, rooms }` : uniquement
les salles disponibles, du bon type, assez grandes et libres sur le créneau. Le formulaire de séance
affiche cet effectif (dont la part en dette) et permet de choisir directement une salle proposée.

La semaine d’enseignement va du **samedi au jeudi**. Seul le vendredi est refusé
(`400 NON_TEACHING_DAY`) ; les jours fériés et les vacances le sont aussi (`409
ACADEMIC_CALENDAR_BLOCKED`). La grille normale propose six créneaux : `08:00–09:30`, `09:40–11:10`,
`11:20–12:50`, puis la pause `12:50–13:00`, `13:00–14:30`, `14:40–16:10` et `16:20–17:50` ; un autre
horaire renvoie `400 INVALID_TIME_SLOT` pour le Doyen et les actions automatiques. Le **chef de
département** saisit librement l’heure de début et de fin de chaque séance : ces horaires libres sont
acceptés pour les routes de création, de modification et de replanification. Le Chef peut configurer
`ramadanSlots` via `PATCH /api/teaching/settings` ; la grille Ramadan est appliquée automatiquement
aux dates couvertes par une entrée `RAMADAN` du calendrier.

La réponse étudiant contient `sessions` et `calendar` (Ramadan, jours fériés, vacances). Le serveur
ajoute les séances de dette, les indicateurs `isDebt`, `requiresChoice`, `selected`, le remplaçant,
le rattrapage et l’absence présumée de l’enseignant. Le `groupId` fourni par le client est ignoré
pour ce rôle.

Une séance **publiée est verrouillée** pour `PATCH`/`DELETE` (`409 SESSION_PUBLISHED`). Les
changements autorisés passent par les actions explicites `reschedule`, `absence`, `replacement` et
`makeup`, qui notifient uniquement les étudiants concernés.

Le seuil d’absence est un **nombre d’absences comptées** (défaut 5) :

```json
PATCH /api/courses/:id
{ "absenceThreshold": 5, "countAbsences": true, "countLectures": false }
```

- `countAbsences` désactive le comptage d’un module.
- `countLectures` inclut les CM (exclus par défaut).
- Les conflits enseignant/salle/groupe renvoient `409 TIMETABLE_CONFLICT` et sont aussi protégés par
  des contraintes d’exclusion PostgreSQL.

### Salles, attribution et occupation

Une salle contient `name`, `building`, `capacity`, `type` (`AMPHI`, `TD`, `TP`, `LABO`), `status`
(`AVAILABLE`, `MAINTENANCE`), `equipment`, `departmentId`, `departmentName`, `attributedById`,
`attributedByName` et `attributedAt`. Une salle en maintenance refuse toute nouvelle séance
(`409 ROOM_UNAVAILABLE`).

`PATCH /api/rooms/:id/assignment` est réservé au **Doyen** (faculté, N2) :
`{ "departmentId": string | null, "reason": string }`. Le motif est obligatoire ; l’attribution
précédente et la nouvelle sont journalisées (`ROOM_ATTRIBUTED`, RG-16). Le personnel ATS ne peut
pas attribuer une salle.

`GET /api/rooms/:id/occupancy?weekStart=` renvoie la grille d’une semaine (samedi → jeudi) :
`days[].slots[]`, les cours publiés et les EMD publiés qui occupent chaque créneau, `totalSlots`,
`occupiedSlots`, `freeSlots` et `occupancyRate`. Le taux vaut
`arrondi(créneaux occupés / créneaux de la grille × 100)`. Une entrée `RAMADAN` applique la grille
Ramadan du département. Le personnel ATS doit posséder `room_availability.read` et ne voit que les
salles de son département ou les salles partagées.

### iCal

`GET /api/timetable/ical` renvoie `text/calendar; charset=utf-8` avec les séances publiées de
l’étudiant (groupe + dettes) et ses examens EMD. Le fichier est directement importable dans Google
Calendar ou Outlook.

## Examens (EMD)

| Méthode | Route                                                       | Accès                      |
| ------- | ----------------------------------------------------------- | -------------------------- |
| GET     | `/api/exams/me?from=&to=&semester=`                         | Étudiant                   |
| GET     | `/api/exams/teacher/me?from=&to=&semester=`                 | Enseignant                 |
| GET     | `/api/exams/department?specialization=&section=&semester=`  | Personnel ATS              |
| GET     | `/api/exams/manage?from=&to=&semester=`                     | Chef de département, Doyen |
| GET     | `/api/exams/proposals?courseId=&groupId=&startsAt=&endsAt=` | Chef de département, Doyen |
| POST    | `/api/exams`                                                | Chef de département, Doyen |
| PUT     | `/api/exams/:id`                                            | Chef de département, Doyen |
| DELETE  | `/api/exams/:id`                                            | Chef de département, Doyen |
| POST    | `/api/exams/:id/publish`                                    | Chef de département, Doyen |

Le chef (département de la matière) et le doyen programment un EMD par matière et groupe, avec une
ou plusieurs salles et des surveillants. La création et la modification refusent les conflits de
section (`409 EXAM_SECTION_CONFLICT`), de salle (`409 EXAM_ROOM_CONFLICT`), de surveillant
(`409 EXAM_INVIGILATOR_CONFLICT`) et de capacité (`409 EXAM_ROOM_CAPACITY`). Les conflits couvrent
aussi les séances de cours régulières. `GET /api/exams/proposals` renvoie les salles et enseignants
libres sur le créneau, avec les enseignants de la matière en premier. La publication notifie les
étudiants du groupe, les enseignants de la matière et les surveillants
(`EXAM_SCHEDULE_PUBLISHED`) ; une modification après publication notifie `EXAM_SCHEDULE_CHANGED`.
Un EMD publié ne peut plus être supprimé.

L’étudiant ne voit que les examens publiés de son groupe et de ses dettes. Pour un examen réparti
sur plusieurs salles, la salle est résolue par section puis sous-groupe TP ; à défaut, la salle est
indiquée comme « à confirmer ».

`GET /api/exams/department` sert la lecture logistique A3 (D-02) : uniquement les EMD **publiés** du
département de la session, avec `rooms` et `invigilators`. Les filtres `specialization` et `section`
sont optionnels ; aucun autre département n’est accessible.

## Éditions (M5 — D-01 à D-05)

| Méthode | Route                                                            | Accès                                |
| ------- | ---------------------------------------------------------------- | ------------------------------------ |
| GET     | `/api/editions/timetable.pdf?specialization=&section=&semester=` | Personnel ATS, Chef, Doyen, Rectorat |
| GET     | `/api/editions/emd.pdf?specialization=&section=&semester=`       | Personnel ATS, Chef, Doyen, Rectorat |
| GET     | `/api/editions/teachers`                                         | Chef, Doyen, Rectorat                |
| GET     | `/api/editions/teacher-timetable.pdf?teacherId=`                 | Chef, Doyen, Rectorat                |
| GET     | `/api/editions/teacher-workload.pdf?teacherId=`                  | Chef, Doyen, Rectorat                |
| GET     | `/api/rooms/:id/occupancy?weekStart=`                            | Doyen, Chef, Personnel, Rectorat     |

Les routes PDF renvoient un document (`application/pdf`, `Content-Disposition: attachment`) conforme
aux données **publiées** : D-01 groupe l’EDT par section/groupe, D-02 contient matière, date,
créneau, salle(s), section/groupe et surveillants, D-03 l’EDT d’un enseignant et D-05 sa charge
RG-15 avec l’écart RG-18. Le personnel ATS est limité à son département ; le Chef à son département
(y compris un enseignant transversal qui y a une affectation validée) ; le Doyen et le Rectorat
peuvent cibler un département avec `departmentId`. `specialization` est obligatoire (`400` sinon).
Les rôles Enseignant et Étudiant reçoivent `403`.

`GET /api/rooms/:id/occupancy` (D-04) renvoie la grille d’une semaine (samedi → jeudi) avec
`occupiedSlots`, `freeSlots` et `occupancyRate`; le Chef ne peut lire que les salles de son
département et le taux est identique à celui du tableau de bord TB-04.

## Dettes académiques (RG-21)

| Méthode | Route                     | Accès             |
| ------- | ------------------------- | ----------------- |
| GET     | `/api/debts/me?semester=` | Étudiant          |
| POST    | `/api/debts/:id/choice`   | Étudiant concerné |

`POST` attend `{ "sessionId": "…" }`. L’étudiant reste dans son groupe d’origine ; les séances de la
matière en dette sont ajoutées à son emploi du temps. Si une séance de dette chevauche une autre
séance, `requiresChoice` vaut `true` et l’étudiant doit choisir la séance qu’il suit avant de
pointer. Le choix est validé côté serveur (propriété de la dette, cours et groupe).

## Présences

| Méthode | Route                                                | Accès                                      |
| ------- | ---------------------------------------------------- | ------------------------------------------ |
| GET     | `/api/sessions/:id/attendance`                       | Enseignant assigné/remplaçant, Chef, Doyen |
| PUT     | `/api/sessions/:id/attendance`                       | Enseignant assigné/remplaçant              |
| GET     | `/api/attendance/me`                                 | Étudiant                                   |
| GET     | `/api/attendance/stats?from=&to=&groupId=&courseId=` | Enseignant (ses séances), Chef, Doyen      |

La feuille contient les étudiants du groupe **et** les étudiants en dette pour ce cours/groupe.

### Pointage QR

| Méthode | Route                                | Accès                         |
| ------- | ------------------------------------ | ----------------------------- |
| POST    | `/api/sessions/:id/attendance/qr`    | Enseignant assigné/remplaçant |
| POST    | `/api/sessions/:id/attendance/close` | Enseignant assigné/remplaçant |
| POST    | `/api/attendance/qr/scan`            | Étudiant                      |
| GET     | `/api/attendance/absence-rate`       | Étudiant                      |

Le QR est **renouvelé toutes les 20 secondes** (le client le régénère toutes les 15 secondes). Il
n’est valide que pour sa séance. Le pointage ouvre au début de la séance et se ferme au plus tard
**15 minutes après le début**, ou lorsque l’enseignant ferme explicitement la feuille. Le serveur
utilise son horloge, vérifie l’authentification, le jeton, l’expiration, la séance publiée, le
statut, l’inscription (groupe ou dette), le choix de séance de dette et l’unicité de présence. Un
second scan renvoie `409 ALREADY_RECORDED`. Les codes d’erreur sont : `INVALID_QR_CODE`,
`QR_CODE_EXPIRED`, `ATTENDANCE_NOT_OPEN`, `ATTENDANCE_CLOSED`, `SESSION_CANCELLED`,
`TEACHER_PRESUMED_ABSENT`, `NOT_ENROLLED`, `DEBT_SESSION_REQUIRED`, `ALREADY_RECORDED`.

Si aucune présence n’est ouverte dans les 15 minutes, un balayage périodique marque la séance comme
« enseignant présumé absent » et notifie les étudiants et le Chef.

### Absences et justificatifs

| Méthode | Route                                                         | Accès                       |
| ------- | ------------------------------------------------------------- | --------------------------- |
| GET     | `/api/attendance/me`                                          | Étudiant                    |
| GET     | `/api/attendance/absence-rate`                                | Étudiant                    |
| POST    | `/api/absences/:attendanceId/justification?fileName=&reason=` | Étudiant propriétaire       |
| GET     | `/api/justifications/me`                                      | Étudiant                    |
| GET     | `/api/justifications?status=`                                 | Chef de département         |
| PATCH   | `/api/justifications/:id`                                     | Chef de département         |
| GET     | `/api/justifications/:id/file`                                | Étudiant propriétaire, Chef |

Le corps du dépôt est le fichier brut (`application/pdf`, `image/jpeg`, `image/png` ou
`image/webp`, 10 Mo maximum). `reason` est le motif saisi par l’étudiant. Le dépôt est refusé après
**3 jours ouvrables** (`409 JUSTIFICATION_DEADLINE_PASSED`, week-ends exclus). Le statut passe à
`PENDING`, l’étudiant est notifié. Un justificatif refusé peut être redéposé dans le délai.

Corps de validation N1 :

```json
{ "status": "ACCEPTED", "reason": "Certificat médical vérifié" }
```

`REJECTED` exige un motif. Après acceptation, l’absence est exclue du compteur, les alertes sont
recalculées et l’étudiant est notifié.

Les compteurs par module exposent `countedAbsences`, `justified`, `countedTotal`, `threshold`,
`countAbsences`, `countLectures`. Seules les absences non justifiées des modules comptés et des
types de séance comptés sont retenues. Une pré-alerte est émise au seuil exact ; une alerte
étudiante + Chef est émise au-delà. Les marqueurs sont réarmés si le compteur redescend.

## Supports de cours

| Méthode | Route                                           | Accès                           |
| ------- | ----------------------------------------------- | ------------------------------- |
| GET     | `/api/materials?courseId=&groupId=&category=`   | Session, filtré par rôle/groupe |
| GET     | `/api/materials/teachable`                      | Enseignant                      |
| POST    | `/api/materials`                                | Enseignant                      |
| GET     | `/api/materials/:id/versions`                   | Session autorisée               |
| POST    | `/api/materials/:id/versions?fileName=…`        | Enseignant du cours/groupe      |
| GET     | `/api/materials/:id/versions/:version/download` | Session autorisée               |

Les fichiers sont stockés dans le bucket privé `uploads` sous
`materials/<courseId>/<materialId>/v<n>/…`. Types : PDF, DOCX, PPTX, ZIP, JPEG, PNG, WebP, texte ;
15 Mo maximum. Un étudiant ne voit que les supports de son groupe **et** des modules suivis, y
compris les modules en dette (cours + groupe de la dette).

## Notifications

| Méthode | Route                            | Accès   |
| ------- | -------------------------------- | ------- |
| GET     | `/api/notifications/me`          | Session |
| GET     | `/api/notifications/preferences` | Session |
| PUT     | `/api/notifications/preferences` | Session |
| POST    | `/api/notifications/:id/read`    | Session |
| POST    | `/api/notifications/read-all`    | Session |
| WS      | `/api/notifications/ws`          | Session |

Le WebSocket est authentifié par le cookie de session Better Auth ; le client ne fournit jamais
d’identifiant utilisateur. À la connexion, le serveur envoie `connected` puis `unread`. Les nouvelles
notifications sont diffusées uniquement au destinataire. En cas de reconnexion, le client recharge
l’historique REST (source de vérité). En déploiement serverless sans WebSocket, le client bascule sur
un polling REST.

`GET /api/notifications/preferences` renvoie `{ "emailEnabled", "email", "emailConfigured",
"inAppEnabled": true }`. `email` est l’adresse de réception effective : l’adresse déclarée par
l’utilisateur, ou à défaut l’adresse du compte (jamais l’alias interne `@students.local`).
`PUT /api/notifications/preferences` accepte `{ "emailEnabled": boolean, "email": string | null }`.
Le canal e-mail est **opt-in** (`emailEnabled` vaut `false` par défaut) et n’émet que si
`RESEND_API_KEY` et `EMAIL_FROM` sont configurés. `RESEND_API_URL` peut pointer un serveur de
capture local pour les tests ; par défaut, l’API Resend est utilisée. Activer le canal sans adresse
livrable renvoie `400 EMAIL_REQUIRED`. Seul le propriétaire du compte peut lire ou modifier son
adresse.

Événements : publication/modification/déplacement/annulation de séance, remplacement, rattrapage,
publication EMD, pré-alerte et dépassement de seuil, dépôt/acceptation/refus de justificatif,
conflit de dette et décision officielle.

## Décisions officielles (Bonus W4)

| Méthode | Route                         | Accès                              |
| ------- | ----------------------------- | ---------------------------------- |
| GET     | `/api/decisions/me`           | Étudiant                           |
| GET     | `/api/decisions/:id/document` | Étudiant propriétaire, Chef, Doyen |
| GET     | `/api/decisions/verify/:code` | Public (sans données personnelles) |

L’étudiant reçoit la décision et son PDF lorsqu’elle est confirmée. Le téléchargement vérifie la
propriété côté serveur. La vérification publique ne renvoie que le numéro, le statut et la date.

## Vue agrégée étudiant

| Méthode | Route                   | Accès    |
| ------- | ----------------------- | -------- |
| GET     | `/api/student/overview` | Étudiant |

Réponse unique pour le tableau de bord : compteurs d’absence, prochaines séances, calendrier,
examens, notifications, dettes et dernière décision. Objectif : réduire les allers-retours au
premier écran.

## Notes PROGRES

| Méthode | Route                                                   | Accès                      |
| ------- | ------------------------------------------------------- | -------------------------- |
| GET     | `/api/grades/me`                                        | Étudiant                   |
| GET     | `/api/grades?groupId=&studentId=&courseCode=&semester=` | Chef de département, Doyen |

Ces routes sont strictement en lecture seule. Il n’existe aucune route `POST`, `PATCH` ou `DELETE`
pour les notes. Les données proviennent d’un miroir `progress_grade` alimenté pour la démonstration ;
en production, l’import doit venir de PROGRES.

La synchronisation des absences finalisées vers PROGRES (Bonus) n’est **pas** implémentée : le dépôt
ne contient pas de contrat/mock API d’écriture PROGRES pour les absences, et aucune réussite
d’intégration n’est simulée.

## Enseignant (A2)

| Méthode | Route                                                             | Accès                                      |
| ------- | ----------------------------------------------------------------- | ------------------------------------------ |
| GET     | `/api/teaching/overview/me`                                       | Enseignant                                 |
| GET     | `/api/teaching/assignments/me`                                    | Enseignant                                 |
| GET     | `/api/teaching/eligible-teachers?courseId=&groupId=&sessionType=` | Chef de département, Doyen                 |
| GET     | `/api/teaching/campaigns/:id`                                     | Enseignant (campagne de son département)   |
| PUT     | `/api/teaching/campaigns/:id/preference`                          | Enseignant permanent                       |
| POST    | `/api/teacher-absences`                                           | Enseignant                                 |
| GET     | `/api/teacher-absences/me`                                        | Enseignant                                 |
| GET     | `/api/teacher-absences/:id`                                       | Enseignant propriétaire                    |
| POST    | `/api/teacher-absences/:id/regularize`                            | Enseignant propriétaire (absence présumée) |
| POST    | `/api/teacher-absences/:id/attachment`                            | Enseignant propriétaire                    |
| GET     | `/api/teacher-absences/:id/attachment`                            | Enseignant propriétaire                    |
| GET     | `/api/teacher-documents/timetable.pdf`                            | Enseignant (ses données)                   |
| GET     | `/api/teacher-documents/workload.pdf`                             | Enseignant (ses données)                   |
| GET     | `/api/exams/teacher/me`                                           | Enseignant                                 |
| GET     | `/api/calendar/me`                                                | Enseignant (lecture seule)                 |
| GET     | `/api/timetable/ical`                                             | Étudiant, Enseignant                       |
| POST    | `/api/sessions/:id/attendance/close`                              | Enseignant de la séance                    |
| POST    | `/api/sessions/:id/attendance/sync`                               | Enseignant de la séance                    |
| GET     | `/api/sessions/:id/attendance/pdf`                                | Enseignant de la séance                    |

La fiche de vœux exige au moins trois choix classés et est verrouillée après la clôture. Un vacataire
ne dépose pas de fiche (`403 VACATAIRE_NO_PREFERENCES`). La charge applique RG-15 et affiche
« non configuré » tant que les pondérations et la référence ne sont pas saisies par N1. La
notification d’ouverture de campagne, la relance à J-2 et la détection d’absence enseignante à
+15 min sont exécutées par le planificateur interne : un intervalle local et, sur un déploiement
sans processus long, le premier appel API de chaque minute. `POST /api/internal/sweeps` force le
balayage en développement/test uniquement.

Le sélecteur d’enseignants de `POST /api/sessions` est alimenté par
`GET /api/teaching/eligible-teachers`, qui ne renvoie que les affectations validées pour la matière,
le type et le groupe ; les enseignants ayant déclaré le créneau en préférence sont proposés en
premier.

La clôture d’appel marque absents les étudiants non pointés et déclenche l’évaluation des seuils. La
synchronisation hors ligne n’insère que les enregistrements manquants ; les corrections passent par
la feuille manuelle avec un motif obligatoire et sont auditées.

Le Chef dispose de l’écran **Vœux et charges** (`/app/voeux`) et des routes suivantes :
`GET/POST /api/teaching/campaigns`, `GET /api/teaching/campaigns/:id/admin` (suivi, besoins,
affectations, fiches et charges), `POST /api/teaching/campaigns/:id/close`,
`POST /api/teaching/campaigns/:id/proposal` (proposition automatique V-04),
`POST /api/teaching/campaigns/:id/validate` (validation en lot V-06),
`POST /api/teaching/reminders`, `POST /api/teaching/assignments`,
`PATCH /api/teaching/assignments/:id`, `GET/PATCH /api/teaching/settings`,
`GET /api/teacher-absences`, `POST /api/teacher-absences/:id/decision`. La programmation EMD dispose
en revanche de l’écran Chef/Doyen `/app/examens-admin`.
