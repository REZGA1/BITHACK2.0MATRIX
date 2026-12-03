# Décisions techniques — R2 Pédagogie

## Périmètre du MVP

Le prototype couvre trois problèmes du brief :

1. les conflits d’emploi du temps ;
2. les feuilles de présence papier ;
3. les supports de cours dispersés.

Le workflow de validation N1 → N2 → N3 est volontairement hors MVP. Le PUI le portera au niveau
supérieur ; le module R2 se concentre sur les données pédagogiques et l’usage quotidien des trois
profils.

## Séances datées plutôt que récurrence

Chaque séance est une ligne datée avec un début et une fin. Aucun moteur de récurrence n’est stocké.
Ce choix simplifie la détection de conflits et associe directement une feuille de présence à une
séance. Une aide « répéter sur plusieurs semaines » pourra générer plusieurs séances côté client si
le besoin apparaît.

## Fuseau horaire

Les dates sont stockées en `timestamptz` (UTC) et affichées dans le fuseau du navigateur. Le serveur
de démonstration et le campus sont configurés sur `Africa/Algiers`. Cette approche évite les
ambiguïtés entre l’heure de saisie et l’heure d’affichage.

## Conflits garantis par PostgreSQL

Le service vérifie les chevauchements pour produire un message lisible, mais la garantie finale est
une contrainte d’exclusion PostgreSQL :

```sql
EXCLUDE USING gist (teacher_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
```

La même contrainte existe pour `room_id` et `group_id`. Les séances annulées sont exclues de la
contrainte. L’extension `btree_gist` est créée par la migration.

## Versionnement des supports

Un support est rattaché à un cours et à un groupe cible. Chaque upload crée une version immuable
(`v1`, `v2`, …) ; les anciennes versions restent téléchargables. Les binaires restent dans le bucket
privé `uploads`, seules les métadonnées sont en PostgreSQL.

L’upload se fait en deux étapes pour éviter une dépendance multipart :

1. `POST /api/materials` crée les métadonnées ;
2. `POST /api/materials/:id/versions` envoie le fichier brut.

Le téléchargement passe par l’API authentifiée, qui vérifie l’appartenance au groupe, le département
ou l’affectation d’enseignement avant de lire l’objet S3.

## Notes PROGRES en lecture seule

Le module ne contient aucune route d’écriture de notes. Sans API PROGRES disponible pendant le
hackathon, un miroir `progress_grade` est alimenté par le seed avec des données synthétiques. Il est
affiché avec un bandeau explicite. En production, seul un import depuis PROGRES doit alimenter ce
miroir.

## Rôles et hiérarchie

- `DOYEN` : unique, autorité de création/modification des rôles.
- `CHEF_DE_DEPARTEMENT` : un actif par département, créé par le Doyen.
- `STAFF` : créé par le Doyen ou son supérieur direct ; permissions modifiables par ce supérieur.
- `TEACHER` : inscription publique, activation par le Doyen.
- `STUDENT` : inscription publique, affectation au groupe par l’administration.

Les identifiants de département, groupe et rôle sont relus depuis la session serveur ; le client ne
peut pas les utiliser pour élargir son périmètre.

## Frontend

- Client Axios central dans `apps/web/src/lib/api.ts`.
- React Router pour les routes `/connexion` et `/app/*`.
- Better Auth reste utilisé pour la connexion, la session et la déconnexion.
- Aucun jeton de session n’est stocké dans `localStorage` ou `sessionStorage`.

## Tests

Playwright couvre les routes API critiques et un parcours navigateur par profil. Les tests API sont
principalement en lecture ; le test de conflit échoue volontairement sans écrire de séance. Le test
de présence ne modifie pas les statuts existants.

La base de test dédiée exigée par `AGENTS.md` reste à créer. En attendant, les tests doivent être
lancés sur la base de développement seedée, avec des identifiants de démonstration stables.
