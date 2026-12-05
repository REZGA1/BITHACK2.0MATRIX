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

## Comptes étudiants sans inscription publique

Better Auth conserve la gestion des mots de passe, des sessions et des cookies, mais
`emailAndPassword.disableSignUp` est activé. L’administration provisionne les comptes ; le seed joue
ce rôle pour la démonstration. Chaque étudiant possède un matricule unique stocké en `text` (zéros
initiaux préservés) et un mot de passe initial hashé par Better Auth.

Better Auth identifie un compte par e-mail. Le matricule est donc associé côté provisionnement à un
alias interne `matricule@students.local`. L’écran de connexion accepte un matricule ou une adresse
e-mail et effectue cette correspondance ; aucun endpoint d’inscription n’est créé. L’utilisateur ne
voit jamais cet alias comme un secret.

## Emploi du temps publié

Un étudiant ne lit que les séances `is_published = true` de son groupe et de ses dettes. Le groupe
est toujours relu depuis la session serveur. Les séances créées sont des brouillons ; le Chef ou le
Doyen les publie. Les changements autorisés d’une séance publiée passent par des actions explicites
(`reschedule`, `absence`, `replacement`, `makeup`) qui notifient uniquement les étudiants concernés.
Le sous-groupe TP et la parité A/B filtrent les séances visibles ; les brouillons restent invisibles.

## Taux d’absence et justificatifs (RG-11 à RG-13)

Le seuil officiel est un **nombre d’absences comptées** (`course.absence_threshold`, défaut 5). Les
modules sont comptés par défaut (`count_absences`) et les CM sont exclus par défaut
(`count_lectures = false`). Seules les absences non justifiées des modules et types de séance
comptés alimentent le compteur. Une pré-alerte est émise au seuil exact ; une alerte étudiant + Chef
est émise au-delà. Les marqueurs sont réarmés si un justificatif accepté fait redescendre le
compteur. Le taux en pourcentage reste affiché, mais il n’est plus le seuil officiel.

Un justificatif `ACCEPTED` est exclu du compteur ; `PENDING` et `REJECTED` restent comptés. Le dépôt
est limité à **3 jours ouvrables** après la séance (week-ends exclus). Le motif saisi par l’étudiant
est stocké séparément du motif de décision N1.

## Pointage QR

Le QR est renouvelé toutes les 20 secondes côté serveur ; le client le régénère toutes les 15
secondes. Le pointage ouvre au début de la séance et se ferme au plus tard 15 minutes après le
début, ou lorsque l’enseignant ferme la feuille. Le serveur utilise son horloge et vérifie
l’authentification, l’expiration, la séance publiée, le statut, l’inscription groupe/dette, le choix
de séance de dette et l’unicité de présence. Un second scan est refusé (`ALREADY_RECORDED`). Si
aucune présence n’est ouverte dans les 15 minutes, un balayage marque l’enseignant comme présumé
absent et notifie les étudiants et le Chef. Le navigateur utilise `@zxing/browser` pour la caméra ;
un champ de saisie manuelle reste disponible en secours.

## Dettes académiques

`student_debt` rattache un étudiant à un cours et à un groupe de dette sans changer son groupe
d’origine. Les séances de dette sont ajoutées à son emploi du temps. En cas de chevauchement,
`debt_session_choice` enregistre la séance choisie ; le scan QR refuse une séance de dette non
choisie. Les feuilles de présence de l’enseignant incluent ces étudiants.

## Notifications temps réel

Les notifications sont persistées dans `app_notification` (source de vérité) puis diffusées par
WebSocket authentifié avec la session Better Auth. Le client recharge l’historique REST après une
reconnexion. Les fonctions serverless Vercel ne gardent pas de WebSocket : le client bascule sur un
polling REST. Le canal e-mail est optionnel (`RESEND_API_KEY`, `EMAIL_FROM`), **désactivé par défaut**
et respecte la préférence de l’utilisateur.

Un étudiant ne possède qu’un alias de connexion `matricule@students.local`, jamais utilisable pour
la livraison. Il déclare donc une adresse de réception dans ses préférences de notification ; elle est
stockée dans `notification_preference.contact_email`, n’est lisible que par son propriétaire et n’est
pas vérifiée par un e-mail de confirmation. Activer le canal sans adresse livrable renvoie
`400 EMAIL_REQUIRED`. `RESEND_API_URL` permet de pointer un serveur de capture local pour vérifier le
payload sans clé réelle ; la production utilise l’API Resend par défaut.

`EMAIL_FROM` doit être un domaine vérifié dans Resend. Sans domaine vérifié, la démo utilise
`onboarding@resend.dev`, que Resend n’envoie qu’à l’adresse propriétaire du compte. Une adresse Gmail
personnelle n’est jamais un expéditeur valide (Resend répond `403`). Le serveur journalise au démarrage
si le canal est actif et chaque échec d’envoi avec le destinataire ; une variable vide dans `.env.local`
signifie « canal désactivé » et n’empêche pas le démarrage.

L’interface des préférences enregistre l’adresse et l’option d’envoi même quand Resend n’est pas
configuré : la préférence est conservée et l’envoi démarrera dès que le serveur sera configuré. La
case d’activation n’est donc plus désactivée par l’absence de clé ; elle ne l’est que tant qu’aucune
adresse livrable n’est saisie.

## Décisions officielles (W4)

La décision est modélisée (`exclusion_decision`) avec un PDF généré, un numéro et un code de
vérification. L’étudiant ne voit que sa décision ; le téléchargement vérifie la propriété côté
serveur. L’endpoint de vérification est public mais ne renvoie aucune donnée personnelle. Les écrans
N1/N2 de proposition/confirmation restent hors périmètre Student.

## Performance

Le tableau de bord utilise une vue agrégée (`/api/student/overview`) et n’affiche plus le spinner
avant le titre : le premier rendu utile est mesuré sous 1 s sur le build de production local. Les
listes d’historique sont bornées, les routes sont découpées par `lazy`, et les index de présence et
de notifications couvrent les requêtes étudiantes. La page QR (ZXing) n’est chargée qu’à la demande.

## Rôles et hiérarchie

Le cahier des charges R2 Pédagogie (v6.0 §6, 3 décembre 2026) définit six profils. Leur traduction
dans le code est :

| CDC | Profil              | Enum applicatif       |
| --- | ------------------- | --------------------- |
| A1  | Étudiant            | `STUDENT`             |
| A2  | Enseignant          | `TEACHER`             |
| A3  | Personnel ATS       | `STAFF`               |
| N1  | Chef de département | `CHEF_DE_DEPARTEMENT` |
| N2  | Faculté             | `DOYEN`               |
| N3  | Rectorat            | **absent du code**    |
| N4  | non défini          | **hors périmètre**    |

- `DOYEN` : unique, autorité de création/modification des rôles.
- `CHEF_DE_DEPARTEMENT` : un actif par département, créé par le Doyen.
- `STAFF` : créé par le Doyen ou son supérieur direct ; permissions modifiables par ce supérieur.
- `TEACHER` : compte provisionné par l’administration, activation par le Doyen.
- `STUDENT` : compte provisionné par l’administration avec un matricule unique, affectation au
  groupe et à la spécialité/niveau/section.

La colonne `N4` de la matrice RBAC est `✗` partout et la section 3 du CDC ne décrit aucun profil N4 :
elle n’est pas implémentée. Le rôle N3 (rectorat) est le principal écart structurel : il doit être
ajouté avant de pouvoir saisir le calendrier universitaire et exposer une vue globale.

Le détail par rôle (RBAC, exigences, RG, workflows, état du code, écarts) est maintenu dans
`docs/roles/`.

Les identifiants de département, groupe et rôle sont relus depuis la session serveur ; le client ne
peut pas les utiliser pour élargir son périmètre.

## Frontend

- Client Axios central dans `frontend/src/lib/api.ts`.
- React Router pour les routes `/connexion` et `/app/*`.
- Better Auth reste utilisé pour la connexion, la session et la déconnexion.
- Aucun jeton de session n’est stocké dans `localStorage` ou `sessionStorage`.

## Tests

Playwright couvre les routes API critiques, le flux de justificatif et le WebSocket, ainsi que des
parcours navigateur (étudiant, dettes/examens/iCal, décision, enseignant, Chef). Le global setup
exécute le seed local avant la suite (`E2E_NO_SEED=1` pour le désactiver).

La base de test dédiée exigée par `AGENTS.md` reste à créer. En attendant, les tests utilisent la
base de développement seedée, avec des identifiants de démonstration stables. Ne lancez pas la suite
contre une base contenant de vraies données.

## Photos de profil en lecture seule

La photo de profil est une donnée d’identité gérée par l’administration, pas un réglage
utilisateur. Le seed attribue à chaque persona un portrait web distinct et stable (Random User
Generator). L’interface de profil n’expose aucun champ fichier ni bouton d’envoi. Côté serveur,
`POST /api/profile/avatar` répond `403 AVATAR_READ_ONLY` et Better Auth protège le champ `image`
contre les mises à jour génériques. Aucun autre endpoint n’écrit `user.image`.

## Internationalisation (FR / EN / AR)

Le projet n’utilisait aucune bibliothèque i18n. Une couche React légère a été ajoutée
(`frontend/src/i18n`) : dictionnaires typés FR/EN/AR, contexte `useI18n()`, interpolation
`{paramètre}`, persistance de la seule préférence de langue (`localStorage: pui.lang`) et mise à jour
de `document.documentElement.lang` / `dir`. L’arabe bascule toute l’interface en RTL. Les dates,
nombres et tailles de fichiers utilisent `Intl` avec la locale active. Aucun jeton ni donnée
sensible n’est stocké côté navigateur.

## Identité visuelle

L’interface utilise la palette **Academic Blue** (`#1B365D` principal, `#1E40AF` secondaire) et le
logo officiel de l’Université Badji Mokhtar – Annaba. Le fichier fourni est
`Badji_Mokhtar_-_Annaba_University_Logo.png` (PNG 1280×1280), copié dans
`frontend/public/logo.png` ; il est affiché avec `object-contain` pour ne jamais être déformé.

## Audit Student MVP

- L’inscription publique reste désactivée. Le Doyen peut désormais provisionner un étudiant
  (matricule unique + groupe, alias `matricule@students.local`, mot de passe initial = prénom) ou un
  enseignant (e-mail + département).
- Les modules « inscrits » et les absences d’un étudiant sont dérivés uniquement des séances
  **publiées et non annulées**. Les brouillons et séances annulées ne donnent accès ni aux supports
  ni aux statistiques étudiantes.
- Les étudiants ne peuvent pas lire le catalogue des cours/salles (`403`).
- Une séance **publiée est verrouillée** : toute modification ou suppression renvoie
  `409 SESSION_PUBLISHED`. Le workflow de remplacement/rattrapage (bonus E-08/W4) n’est pas
  implémenté, conformément au périmètre MVP.
- Le seuil d’absence d’un cours est modifiable après création via `PATCH /api/courses/:id`.
- Les alertes de seuil sont ré-armées lorsque le taux repasse sous le seuil, afin qu’un nouveau
  dépassement notifie à nouveau.
- Le taux d’absence reste calculé à la lecture : `(absences - justificatifs acceptés) / séances`.
  Un justificatif accepté est donc exclu du taux ; en attente ou refusé, il reste compté. Le PDF ne
  définit pas complètement ce traitement : la règle ci-dessus est celle du projet et est affichée
  dans l’interface.

## Rectorat (N3) et calendrier universitaire

Le rôle `RECTORAT` est ajouté à `ROLES`. Le calendrier universitaire est géré par des routes dédiées
(`/api/calendar/entries`) réservées au Rectorat ; les entrées sont universitaires
(`department_id = null`) et journalisées. Le Rectorat lit l'emploi du temps global et le tableau de
bord agrégé. Il ne peut ni créer de séance ni modifier un département.

## Tableau de bord N1/N2/N3

`GET /api/dashboard` réutilise le calcul d'absence de l'étudiant (séances publiées, non annulées,
CM pondérés selon le département). Le Chef est limité à son département ; le Doyen et le Rectorat
voient l'université. La liste « au-delà du seuil » et les compteurs par étudiant/matière alimentent
TB-01 et les acceptations P-04/P-06/P-07 côté N1. Le nombre d'étudiants affiché est le roster du
département, pas seulement les étudiants ayant des enregistrements.

## Justificatifs : visibilité limitée

Conformément au CDC (« visibles uniquement par l'étudiant et N1 »), le Doyen (N2) n'accède plus à la
liste, à la décision ni au fichier des justificatifs. Le Chef de département reste le seul
validateur. Le Doyen conserve les indicateurs d'absentéisme agrégés via le tableau de bord.

## Kit de démonstration élargi

Le seed génère 24 groupes (2 spécialités par département, 2 sections de 3 groupes), 8 enseignants
permanents + 2 vacataires, 6 matières dont 1 non comptée, et 30 étudiants par groupe. Les étudiants
supplémentaires sont des lignes de roster sans compte Better Auth : ils alimentent les listes et les
effectifs, mais seuls les comptes de démonstration nommés peuvent se connecter. Les grilles Ramadan
des deux départements et trois séances datées de février 2027 sont seedées pour la démonstration
RG-20.

## Thème clair / sombre / système

Le thème est une préférence strictement locale : `pui.theme` (`light` / `dark` / `system`) dans
`localStorage`, appliqué avant le premier rendu par un script inline (pas de flash). `system` suit
`prefers-color-scheme` en direct. Aucun stockage serveur, aucun cookie. Le mode noir est un noir
neutre véritable (`--background: 0 0% 0%`, surfaces grises sans teinte bleue), pas un bleu nuit ; il
est proposé sous le libellé « Noir ». Les couleurs passent par les jetons CSS (`--background`,
`--card`, …) ; les badges et alertes utilisent des variantes `dark:` pour garder un contraste lisible.
Un test Playwright vérifie les trois états, la persistance et le fond noir (`rgb(0, 0, 0)`).

## Semaine et horaires des séances (M1)

La semaine d'enseignement va du **samedi au jeudi** ; le vendredi est le seul jour hebdomadaire non
instructionnel (les jours fériés et vacances du calendrier universitaire restent bloquants). Le chef
de département saisit librement l'heure de début et de fin de chaque séance ; les autres profils
autorisés (Doyen) restent limités à la grille horaire partagée. Le serveur refuse toujours le vendredi
(`400 NON_TEACHING_DAY`) et les dates bloquées par le calendrier (`409 ACADEMIC_CALENDAR_BLOCKED`).

## Affectation des enseignants (V-07) et avertissements RG-08

À la création d'une séance, le serveur refuse un enseignant sans affectation validée pour la
matière, le type et le groupe (`409 TEACHER_NOT_ASSIGNED`). Les rattrapages validés par N1 (AE-07)
en sont exemptés : ils réutilisent l'enseignant déjà désigné. Le sélecteur de l'interface est
alimenté par `GET /api/teaching/eligible-teachers` : il ne propose que les affectations validées
pour ce module, ce type et ce groupe, et place en premier les enseignants qui ont déclaré le
créneau en préférence. La création renvoie aussi des avertissements RG-08 non bloquants (charge
journalière enseignant/groupe, créneau déclaré indisponible, chevauchement d'un étudiant endetté).

## Tâches temporelles (V-01, V-03, AE-02)

Les règles dépendant du temps (notification d'ouverture de campagne, relance J-2, détection
d'absence enseignante à +15 min) sont regroupées dans `shared/background-tasks.ts`. Un intervalle
local les exécute chaque minute ; sur un déploiement sans processus long (Vercel), le premier appel
API de chaque minute déclenche le même balayage, throttlé et idempotent. `POST /api/internal/sweeps`
force le balayage uniquement hors production, pour les tests.

## Programmation EMD (E-09)

Un EMD est créé en brouillon, puis publié. Le service contrôle les conflits de section
(spécialité + section), de salle (y compris les séances de cours), de surveillant et la capacité
cumulée des salles. La publication et toute modification d'un EMD publié notifient les étudiants,
les enseignants de la matière et les surveillants. L'écran `/app/examens-admin` est réservé au Chef
de département (son département) et au Doyen.

## Charge des remplaçants (AE-06)

Une séance datée avec `replacementTeacherId` compte dans la charge RG-15 du remplaçant, en plus de
ses affectations validées. Le calcul reste dans `getTeacherWorkload`, donc le PDF D-05 et l'écran
« Ma charge » restent cohérents.

## Accessibilité

La navigation clavier du shell étudiant est vérifiée par un test Playwright (focus puis activation au
clavier). Les contrastes des principaux jetons Tailwind dépassent 4,5:1 : texte/fond 16,7:1,
primaire 11,8:1, texte atténué 5,5:1. Ces vérifications ne constituent pas une certification WCAG 2.1
AA complète, qui demanderait un audit externe.

## Personnel ATS (A3)

A3 est un profil de **support logistique en lecture seule** : il consulte le calendrier, l’EDT et
les EMD publiés, le plan d’occupation des salles et les notifications. Aucune route d’écriture
pédagogique ne lui est ouverte. Le département vient toujours de la session ; l’interface ne décide
jamais du périmètre.

L’attribution des salles reste une action de la faculté (Doyen, N2) : `PATCH
/api/rooms/:id/assignment` exige un motif et journalise l’avant/après (`ROOM_ATTRIBUTED`). Les
colonnes `type`, `status`, `equipment`, `attributed_by_id` et `attributed_at` complètent la fiche
salle. La salle `MAINTENANCE` est refusée par les contrôles de séance.

Le plan d’occupation (D-04) est calculé sur la grille du département : six jours (samedi → jeudi)
et les créneaux normaux ou Ramadan. Les cours **publiés** et les EMD **publiés** occupent un
créneau. Le taux est `arrondi(créneaux occupés / total des créneaux × 100)` ; un jour férié reste
dans la grille avec des créneaux libres et un libellé « fermé ». Ce choix rend le taux comparable
d’une semaine à l’autre.

Les éditions D-01/D-02 sont des PDF textuels générés par `createTextPdf`, comme les documents
enseignants existants. Elles ne contiennent que des données publiées et sont filtrées par
département.

N-03/N-04 existaient déjà pour tous les profils : A3 réutilise le centre de notifications et ses
préférences. Le tableau M4 du CDC ne définit **aucun événement destiné à A3**, donc aucun événement
n’a été inventé ; le temps réel et l’e-mail restent disponibles pour les événements futurs.

La branche Neon de démonstration contenait déjà une colonne `room.status` non suivie par les
migrations du dépôt. La migration `0011` ajoute donc les colonnes de façon idempotente au lieu de
supposer un schéma vierge.

## Interface et navigation (2026-12-05)

La refonte visuelle reste dans la stack existante : Tailwind, shadcn/ui, lucide-react et le système
i18n. Aucune dépendance n’a été ajoutée et aucun route, appel API, droit ou workflow n’a changé.

- **Jetons** : navy institutionnel existant (`--primary`), fond neutre très clair, surfaces blanches,
  bordures fines et ombres supprimées. Les cartes ont un rayon de 10 px, une bordure et aucune ombre.
  Les couleurs de statut (vert, ambre, rouge) restent réservées aux états réels.
- **Typographie** : titres de page à 20–22 px, titres de section à 15 px, corps à 14 px, libellés à
  13 px. Le nom de l’université et le panneau public de connexion utilisent une serif système
  (`Georgia`) pour l’identité académique ; le reste reste sans-serif.
- **Navigation desktop** : les liens existants sont regroupés par rôle en 3 à 5 catégories. Un groupe
  à une seule destination est un lien direct ; les autres ouvrent un mega menu à une ou deux
  colonnes avec une courte description. Ouverture au survol et au clic, fermeture par `Escape`, clic
  extérieur ou navigation. Les liens restent des `NavLink` React Router, donc les routes sont
  inchangées.
- **Navigation mobile** : tiroir latéral (`end-0`, donc inversé en RTL) avec accordéons, verrouillage
  du scroll, fermeture par bouton, fond, `Escape` ou lien, piège de focus et retour du focus au
  bouton d’ouverture. Le panneau de langue et de thème y est déplacé pour que l’en-tête reste
  utilisable dès 360 px.
- **Pages** : composants partagés `PageHeader`, `SectionHeader`, `Stat`, `StatGrid` et `EmptyState`.
  Les tableaux principaux utilisent `.table-shell` / `.data-table` (en-têtes discrets, séparateurs
  légers, défilement horizontal). Les formulaires héritent des primitives Input/Select/Label
  améliorées. Les dashboards étudiant et de pilotage ont été réorganisés sans perdre aucune donnée.
- **En-tête et pied de page** : en-tête et footer en navy institutionnel, identité blanche et
  footer compact à trois colonnes pour l’application ; footer public plus large sur la connexion et
  photographie de campus discrète sur le panneau public. Aucune adresse, plateforme externe ou lien
  inventé.
- **Accessibilité** : focus visibles, libellés de formulaire, `aria-expanded`/`aria-controls` sur les
  menus, fermeture `Escape`, `prefers-reduced-motion` respecté, propriétés logiques (`start`/`end`)
  pour le RTL. Les tests Playwright ont été adaptés pour ouvrir les menus avant de cliquer sur un
  sous-lien, sans modifier les parcours fonctionnels.

## Vœux, éditions et pilotage N1 (2026-12-05)

Le MVP N1 complète les écrans qui manquaient sans changer le modèle de données ni ajouter de
dépendance.

- **Vœux et charges** (`/app/voeux`, `TeachingAdminPage`). Le Chef suit les soumissions, relance les
  retardataires, lit les fiches, crée une campagne avec ses besoins, lance une proposition
  automatique, valide en lot et affecte directement un vacataire. La proposition ne privilégie que
  les vœux existants, par rang puis par charge la plus faible ; elle crée des affectations
  `PROPOSED` et n’est jamais validée automatiquement. Aucun besoin non couvert n’est inventé.
- **Paramètres du département** : les pondérations TD/TP, la charge de référence par grade, le délai
  de détection et le délai de relance sont éditables. Une valeur absente reste `null` et s’affiche
  « non configuré », conformément à RG-15/RG-18.
- **Rapport de conflits** (E-05) : il porte sur les chevauchements enseignant/salle/groupe
  (RG-04/05/06), les seuls qu’une contrainte PostgreSQL ne peut pas empêcher après coup. Les
  incompatibilités de type/capacité de salle (RG-07) sont refusées à l’enregistrement et ne peuvent
  donc pas subsister.
- **Propositions de résolution** (E-04) : calculées à la demande après un `409 TIMETABLE_CONFLICT`,
  elles proposent des créneaux libres avec une salle attribuée compatible ; le Chef applique la
  proposition puis enregistre. Rien n’est déplacé implicitement.
- **Capacité et dettes (RG-07/RG-21)** : l’effectif d’une séance est le groupe d’accueil **plus**
  les étudiants endettés inscrits à la même matière et au même groupe. Le dépassement de capacité est
  bloquant (`409 ROOM_CAPACITY`), et les propositions de résolution filtrent les salles avec ce même
  effectif. `GET /api/rooms/available` renvoie l’effectif, la part en dette et les salles libres
  compatibles ; le formulaire de séance les affiche et permet de sélectionner une salle directement.
  L’appel et les absences utilisaient déjà `listStudentsForCourseGroup`, donc l’effectif affiché est
  cohérent avec la feuille de présence.
- **Éditions** (`/app/editions`), D-01 à D-05 : les PDF D-03/D-05 sont générés par les mêmes
  fonctions que côté enseignant et filtrés par département ; D-04 réutilise exactement le calcul de
  `GET /api/rooms/:id/occupancy`, donc le taux du tableau de bord TB-04 et celui de l’édition sont
  identiques.
- **Tableau de bord** : `GET /api/dashboard` ajoute TB-02 (absences enseignants, séances à
  remplacer/rattraper), TB-03 (soumissions, couverture, sous/surcharges) et TB-04 (occupation des
  salles). Le Chef reste limité à son département ; N2/N3 voient l’université.

## Déploiement

- Un seul projet Vercel en mode **Services** : `frontend` (Vite, public sur `/`) et `backend`
  (Express, public sur `/api/*` et `/health`). Frontend et API partagent donc la même origine.
- Aucune liaison de service (_binding_) : le navigateur appelle l’API via le chemin public `/api`.
- Conséquence : pas de CORS, cookie de session first-party, et `BETTER_AUTH_URL` / `WEB_ORIGIN`
  doivent pointer vers le domaine public.
- Les migrations et le seed restent exécutés localement contre Neon ; Vercel ne les lance pas.
- `engines.node` est `24.x` (Vercel ne fournit que des majeures) ; `.nvmrc` garde la version exacte
  `24.23.0` pour l’équipe.
