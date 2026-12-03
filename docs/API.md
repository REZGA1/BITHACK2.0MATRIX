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

Better Auth gère l’inscription, la connexion, la session et la déconnexion. Le cookie de session
est vérifié côté serveur à chaque requête protégée. Aucun identifiant de rôle, de département ou de
groupe fourni par le client n’est utilisé pour l’autorisation : le serveur relit ces valeurs depuis
la session.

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

- L’inscription publique n’accepte que `STUDENT` et `TEACHER`.
- Un seul `DOYEN` peut exister (index partiel PostgreSQL).
- Un seul Chef actif par département.
- Le Doyen crée les Chefs de département et peut gérer tous les comptes.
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

| Méthode | Route                                                            | Accès                      |
| ------- | ---------------------------------------------------------------- | -------------------------- |
| GET     | `/api/timetable?from=&to=&groupId=&teacherId=&roomId=&courseId=` | Session, filtré par rôle   |
| POST    | `/api/sessions`                                                  | Chef de département, Doyen |
| PATCH   | `/api/sessions/:id`                                              | Chef de département, Doyen |
| DELETE  | `/api/sessions/:id`                                              | Chef de département, Doyen |
| GET     | `/api/rooms`                                                     | Session                    |
| POST    | `/api/rooms`                                                     | Chef de département, Doyen |
| GET     | `/api/courses`                                                   | Session                    |
| POST    | `/api/courses`                                                   | Chef de département, Doyen |

Une séance contient : cours, enseignant, groupe, salle, début, fin et statut. Les dates sont
envoyées en ISO 8601 et stockées en `timestamptz`.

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

## Supports de cours

| Méthode | Route                                           | Accès                           |
| ------- | ----------------------------------------------- | ------------------------------- |
| GET     | `/api/materials?courseId=&groupId=`             | Session, filtré par rôle/groupe |
| GET     | `/api/materials/teachable`                      | Enseignant                      |
| POST    | `/api/materials`                                | Enseignant                      |
| GET     | `/api/materials/:id/versions`                   | Session autorisée               |
| POST    | `/api/materials/:id/versions?fileName=…`        | Enseignant du cours/groupe      |
| GET     | `/api/materials/:id/versions/:version/download` | Session autorisée               |

Le corps de `POST /api/materials/:id/versions` est le fichier brut. L’en-tête `Content-Type`
décrit le type, et `fileName` est passé en paramètre de requête. Les fichiers sont stockés dans le
bucket privé `uploads` sous `materials/<courseId>/<materialId>/v<n>/…`.

Types acceptés : PDF, DOCX, PPTX, ZIP, JPEG, PNG, WebP, texte. Taille maximale : 15 Mo.

## Notes PROGRES

| Méthode | Route                                                   | Accès                      |
| ------- | ------------------------------------------------------- | -------------------------- |
| GET     | `/api/grades/me`                                        | Étudiant                   |
| GET     | `/api/grades?groupId=&studentId=&courseCode=&semester=` | Chef de département, Doyen |

Ces routes sont strictement en lecture seule. Il n’existe aucune route `POST`, `PATCH` ou `DELETE`
pour les notes dans ce module. Les données proviennent d’un miroir `progress_grade` alimenté pour la
démonstration ; en production, l’import doit venir de PROGRES.
