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
département ou de groupe fourni par le client n’est utilisé pour l’autorisation : le serveur relit
ces valeurs depuis la session.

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

Règles principales :

- Aucune inscription publique étudiante ou enseignante.
- Un seul `DOYEN` peut exister (index partiel PostgreSQL).
- Un seul Chef actif par département.
- Le Doyen crée les Chefs de département et peut gérer tous les comptes.
- Le Doyen peut aussi provisionner des **étudiants** et des **enseignants** :
  - étudiant : `firstName`, `lastName`, `role: "STUDENT"`, `registrationNumber`, `groupId` ;
    l’alias interne `matricule@students.local` et le mot de passe initial (= prénom) sont dérivés
    côté serveur ;
  - enseignant : `firstName`, `lastName`, `email`, `role: "TEACHER"`, `departmentId` ; si le mot de
    passe est omis, la partie locale de l’adresse e-mail est utilisée.
- Le matricule est unique en base et conservé sous forme de chaîne (zéros initiaux préservés).
- Le Chef crée et gère le personnel affecté à son département, selon la hiérarchie.
- Les permissions du personnel sont limitées à `timetable.read` et
  `room_availability.read`.

## Départements et groupes

| Méthode | Route                         | Accès                      |
| ------- | ----------------------------- | -------------------------- |
| GET     | `/api/departments`            | Doyen, Chef de département |
| POST    | `/api/departments`            | Doyen                      |
| POST    | `/api/departments/:id/groups` | Doyen, Chef de département |

## Emploi du temps

| Méthode | Route                                                                      | Accès                              |
| ------- | -------------------------------------------------------------------------- | ---------------------------------- |
| GET     | `/api/timetable?from=&to=&groupId=&teacherId=&roomId=&courseId=&semester=` | Session, filtré par rôle           |
| POST    | `/api/sessions`                                                            | Chef de département, Doyen         |
| POST    | `/api/sessions/:id/publish`                                                | Chef de département, Doyen         |
| PATCH   | `/api/sessions/:id`                                                        | Chef de département, Doyen         |
| DELETE  | `/api/sessions/:id`                                                        | Chef de département, Doyen         |
| GET     | `/api/rooms`                                                               | Doyen, Chef, Enseignant, Personnel |
| POST    | `/api/rooms`                                                               | Chef de département, Doyen         |
| GET     | `/api/courses`                                                             | Doyen, Chef, Enseignant, Personnel |
| POST    | `/api/courses`                                                             | Chef de département, Doyen         |

Une séance contient : cours, enseignant, groupe, salle, début, fin, type de séance
(`LECTURE`, `TUTORIAL`, `PRACTICAL`), semestre (`S1`, `S2`), statut et état de publication. Les dates
sont envoyées en ISO 8601 et stockées en `timestamptz`.

Un étudiant ne reçoit que les séances **publiées** de son propre groupe ; le `groupId` fourni par le
client est ignoré pour ce rôle. La publication, la modification et la suppression d’une séance déjà
publiée créent des notifications pour les étudiants du groupe et l’enseignant. Les étudiants ne
peuvent pas lire le catalogue des cours/salles (`403`).

Les conflits sur l’enseignant, la salle ou le groupe renvoient `409 TIMETABLE_CONFLICT`. Un contrôle
applicatif fournit le détail lisible, puis des contraintes d’exclusion PostgreSQL empêchent la
double réservation en cas de concurrence.

## Présences

| Méthode | Route                                                | Accès                                 |
| ------- | ---------------------------------------------------- | ------------------------------------- |
| GET     | `/api/sessions/:id/attendance`                       | Enseignant assigné, Chef, Doyen       |
| PUT     | `/api/sessions/:id/attendance`                       | Enseignant assigné uniquement         |
| GET     | `/api/attendance/me`                                 | Étudiant                              |
| GET     | `/api/attendance/stats?from=&to=&groupId=&courseId=` | Enseignant (ses séances), Chef, Doyen |

Corps de `PUT /api/sessions/:id/attendance` :

```json
{
  "records": [
    { "studentId": "…", "status": "PRESENT" },
    { "studentId": "…", "status": "ABSENT" }
  ]
}
```

Statuts : `PRESENT`, `ABSENT`, `LATE`, `EXCUSED`. Le taux de présence est
`(PRESENT + LATE) / total` ; les absences excusées sont affichées séparément.

### Pointage QR

| Méthode | Route                             | Accès              |
| ------- | --------------------------------- | ------------------ |
| POST    | `/api/sessions/:id/attendance/qr` | Enseignant assigné |
| POST    | `/api/attendance/qr/scan`         | Étudiant           |
| GET     | `/api/attendance/absence-rate`    | Étudiant           |

L’enseignant génère un jeton aléatoire valable deux minutes. L’étudiant envoie uniquement
`{ "token": "…" }` ; le serveur déduit son identité de la session, vérifie l’expiration, la séance,
le groupe et enregistre `PRESENT` avec le mode `QR` et un horodatage. Un étudiant ne peut jamais
transmettre l’identifiant d’un autre étudiant.

### Absences et justificatifs

| Méthode | Route                                                  | Accès                              |
| ------- | ------------------------------------------------------ | ---------------------------------- |
| GET     | `/api/attendance/me`                                   | Étudiant                           |
| POST    | `/api/absences/:attendanceId/justification?fileName=…` | Étudiant propriétaire              |
| GET     | `/api/justifications?status=`                          | Chef de département, Doyen         |
| PATCH   | `/api/justifications/:id`                              | Chef de département, Doyen         |
| GET     | `/api/justifications/:id/file`                         | Étudiant propriétaire, Chef, Doyen |

Le corps du dépôt est le fichier brut (`application/pdf`, `image/jpeg`, `image/png` ou
`image/webp`, 10 Mo maximum). Le dépôt crée le statut `PENDING`, enregistre `submittedAt` et
notifie l’étudiant. Aucun délai de trois jours n’est appliqué.

Corps de validation N1 :

```json
{ "status": "ACCEPTED", "reason": "Certificat médical vérifié" }
```

`REJECTED` exige un motif. Le statut passe à `ACCEPTED` ou `REJECTED`, l’étudiant est notifié et les
taux sont recalculés.

Le **taux d’absence** est calculé par module et globalement :
`absences non justifiées / séances enregistrées`. Un justificatif `PENDING` ou `REJECTED` reste
compté ; un justificatif `ACCEPTED` est exclu. Lorsque le taux dépasse le seuil configuré du module
(`course.absence_threshold`), une alerte unique est créée pour l’étudiant et le Chef de département.

## Supports de cours

| Méthode | Route                                           | Accès                           |
| ------- | ----------------------------------------------- | ------------------------------- |
| GET     | `/api/materials?courseId=&groupId=&category=`   | Session, filtré par rôle/groupe |
| GET     | `/api/materials/teachable`                      | Enseignant                      |
| POST    | `/api/materials`                                | Enseignant                      |
| GET     | `/api/materials/:id/versions`                   | Session autorisée               |
| POST    | `/api/materials/:id/versions?fileName=…`        | Enseignant du cours/groupe      |
| GET     | `/api/materials/:id/versions/:version/download` | Session autorisée               |

Le corps de `POST /api/materials/:id/versions` est le fichier brut. L’en-tête `Content-Type`
décrit le type, et `fileName` est passé en paramètre de requête. Les fichiers sont stockés dans le
bucket privé `uploads` sous `materials/<courseId>/<materialId>/v<n>/…`.

Types acceptés : PDF, DOCX, PPTX, ZIP, JPEG, PNG, WebP, texte. Taille maximale : 15 Mo.

Catégories : `COURSE`, `TUTORIAL`, `PRACTICAL`, `EXAM`, `BIBLIOGRAPHY`. Pour un étudiant, l’accès est limité aux
supports de son groupe **et** aux modules effectivement suivis par ce groupe (séances planifiées).
La vérification est faite côté serveur pour la liste, l’historique des versions et le
téléchargement direct.

## Notifications

| Méthode | Route                         | Accès   |
| ------- | ----------------------------- | ------- |
| GET     | `/api/notifications/me`       | Session |
| POST    | `/api/notifications/:id/read` | Session |
| POST    | `/api/notifications/read-all` | Session |

Chaque utilisateur ne voit que ses propres notifications in-app : publication/modification de
l’emploi du temps, dépôt de justificatif, décision N1 et dépassement de seuil d’absence.

## Notes PROGRES

| Méthode | Route                                                   | Accès                      |
| ------- | ------------------------------------------------------- | -------------------------- |
| GET     | `/api/grades/me`                                        | Étudiant                   |
| GET     | `/api/grades?groupId=&studentId=&courseCode=&semester=` | Chef de département, Doyen |

Ces routes sont strictement en lecture seule. Il n’existe aucune route `POST`, `PATCH` ou `DELETE`
pour les notes dans ce module. Les données proviennent d’un miroir `progress_grade` alimenté pour la
démonstration ; en production, l’import doit venir de PROGRES.

## Campagnes de préférences et charge pédagogique

| Méthode | Route | Accès |
| --- | --- | --- |
| GET | `/api/workload/campaigns` | Chef de département de son département ; enseignant pour les campagnes publiées de son département |
| POST | `/api/workload/campaigns` | Chef de département |
| POST | `/api/workload/campaigns/:id/close` | Chef du département de la campagne |
| GET | `/api/workload/campaigns/:id/needs` | Chef du département ; enseignant du même département |
| POST | `/api/workload/campaigns/:id/needs` | Chef du département |
| GET | `/api/workload/campaigns/:id/my-preferences` | Enseignant propriétaire |
| POST | `/api/workload/campaigns/:id/preferences` | Enseignant du département pendant la période ouverte |
| GET | `/api/workload/campaigns/:id/preferences` | Chef du département de la campagne |
| GET / POST | `/api/workload/campaigns/:id/allocations` | Chef du département de la campagne |
| POST | `/api/workload/campaigns/:id/validate` | Chef du département de la campagne |
| GET / PUT | `/api/workload/settings` | Chef de son département |
| GET | `/api/workload/teachers` | Chef de son département |
| PUT | `/api/workload/teachers/profile` | Chef de son département |
| GET | `/api/workload/campaigns/:id/dashboard` | Chef du département de la campagne |

Les préférences sont classées par `rank` et doivent correspondre à au moins trois besoins distincts
publiés dans la campagne. `preferredSlots` et `unavailableSlots` sont des listes de créneaux libres.
La section du besoin est conservée avec la préférence. Les écritures valident le département depuis
la session serveur ; le client ne fournit pas de département d’affectation.
