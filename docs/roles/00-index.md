# R2 Pédagogie — index des rôles

> **Source** : `CDC_Hackathon_R2_Pedagogie_Ver2.0.pdf`, cahier des charges Hackathon — R2 Pédagogie,
> Dec 3, 2026 · Cellule de numérisation (PUI), 19 pages (extrait du CDC PUI v6.0, section 6).
>
> **Règle de fidélité** : les sections marquées « CDC » reproduisent le texte original **mot pour
> mot**. Ne rien y reformuler. Les sections marquées « Traçabilité projet » sont une analyse du
> dépôt, **hors CDC**, et ne doivent jamais être lues comme des exigences.
>
> **Répartition** : ce fichier contient les sections transverses du CDC (contexte, périmètre, RBAC,
> RG, notifications, workflows, modèle de données, intégrations, kit, NFR, livrables, évaluation).
> Chaque rôle a son fichier : `A1-etudiant.md`, `A2-enseignant.md`, `A3-personnel-ats.md`,
> `N1-chef-departement.md`, `N2-faculte.md`, `N3-rectorat.md`. Pour travailler un rôle, ouvrir son
> fichier ; les règles transverses sont ici.

## 1. Le défi et le contexte (CDC §1)

Cahier des charges Hackathon — R2 Pédagogie
Dec 3, 2026 · Cellule de numérisation (PUI)

Le défi : livrer en 48 h un module Pédagogie qui permet au chef de département de recueillir les vœux
des enseignants et d'affecter les charges, de construire sur sa propre grille horaire un emploi du temps
et un planning d'EMD sans conflit, de suivre les absences des étudiants par matière avec un seuil qu'il
fixe (5 par défaut), d'être alerté des absences d'enseignants, et d'éditer plannings et volumes horaires.
Un système de notification relie étudiants, enseignants et chef de département. Extrait du CDC PUI v6.0,
section 6.

### 1.1 Contexte et objectif du défi

Le PUI est le guichet numérique unique de l'université : il dématérialise les processus et les fait valider
sur plusieurs niveaux (Département N1 → Faculté N2 → Rectorat N3). L'université compte 8 facultés ;
chaque faculté regroupe plusieurs départements, et chaque spécialité est rattachée à un département.
La rubrique R2 Pédagogie se pilote donc au niveau du département, par son chef.

Objectif du hackathon : produire un prototype démontrable de bout en bout, utilisable par trois profils
(étudiant, enseignant, chef de département), qui remplace les emplois du temps affichés, les feuilles de
présence papier et le suivi informel des absences.

**Principe non négociable.** Les notes et résultats sont saisis exclusivement sur le système national
PROGRES. Le module ne doit offrir aucune saisie ni modification de notes ; il peut seulement les afficher
en lecture seule.

Problèmes à résoudre :

- Conflits d'emploi du temps (enseignant, salle ou groupe pris deux fois sur le même créneau)
  découverts trop tard
- Feuilles de présence papier, longues à remplir et impossibles à exploiter pour le suivi d'assiduité
- Étudiants qui cumulent les absences sans que le département le sache avant la délibération
- Absences d'enseignants connues du chef de département seulement par les plaintes des
  étudiants

## 2. Périmètre (CDC §2)

Le MVP couvre sept modules jugés prioritaires par les organisateurs, dans l'ordre du semestre : vœux et
charges, puis trois modules métier, le système de notification qui les relie, les éditions attendues par
le département et les tableaux de bord. Tout le reste est en bonus ou hors périmètre.

| Module                                                                                                                                                     | Statut          | Réf. CDC v6  |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------ |
| M0 — Fiches de vœux des enseignants, affectation des charges, vacataires                                                                                   | MVP obligatoire | 6.2          |
| M1 — Calendrier et séances datées, grille horaire (normale et Ramadan), salles attribuées, EDT et EMD, gestion des conflits (y compris étudiants endettés) | MVP obligatoire | 6.1          |
| M2 — Présences des étudiants par matière et alerte au-delà du seuil                                                                                        | MVP obligatoire | 6.3          |
| M3 — Absences des enseignants et alerte au chef de département                                                                                             | MVP obligatoire | 6.1          |
| M4 — Système de notification (étudiant, enseignant, chef de département)                                                                                   | MVP obligatoire | 6.1, 6.3, 22 |
| M5 — Éditions : EDT par spécialité, planning des EMD par spécialité, EDT par enseignant, plan d'occupation des salles, volume horaire hebdomadaire         | MVP obligatoire | 6.1, 6.2     |
| M6 — Tableaux de bord du département et de la faculté                                                                                                      | MVP obligatoire | 22.6         |
| Remplacement ou rattrapage d'une séance en cas d'absence de l'enseignant                                                                                   | Bonus           | 6.1          |
| Formats de séance avancés (TP de 3 h sur 2 créneaux, semaines A/B, sous-groupes de TP), détails des EMD, reconduction d'un semestre                        | Bonus           | 6.1          |
| Appel hors connexion, liste d'appel imprimable, délégation au chef de département adjoint                                                                  | Bonus           | 6.3          |
| Exports iCal, rapport d'assiduité, exclusion, synchronisation PROGRES                                                                                      | Bonus           | 6.1, 6.3     |
| Ressources pédagogiques (dépôt, accès par module, versions)                                                                                                | Bonus           | 6.4          |

**Hors périmètre** : encadrement des mémoires (6.5), CV académique et publications (6.6, 6.7), saisie des
notes (PROGRES uniquement), application mobile native, signature électronique qualifiée (PKI), paie des
heures complémentaires. Seule la vérification de disponibilité des salles (R13) est simulée.

## 3. Acteurs, comptes de démo et matrice RBAC (CDC §3)

Le prototype doit proposer au moins ces comptes de démo et n'afficher que les actions autorisées pour
chacun : 2 étudiants (dont 1 endetté), 1 enseignant permanent qui intervient dans les deux
départements, 2 chefs de département (pour montrer qu'un chef ne voit que son département), 1
doyen ou vice-doyen (N2) et 1 compte rectorat (N3). Les vacataires n'ont pas besoin de compte pour la
démo.

| Profil                 | Rôle dans R2                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1 Étudiant            | Consulte son emploi du temps et ses EMD, scanne le QR Code de présence, voit son compteur d'absences par matière, dépose ses justificatifs ; l'étudiant endetté choisit la séance qu'il suit en cas de chevauchement                                                                                                                                                                                        |
| A2 Enseignant          | Permanent : remplit sa fiche de vœux. Tous : consultent leur charge et leurs séances, ouvrent et clôturent l'appel, déclarent à l'avance une absence, régularisent une absence détectée automatiquement                                                                                                                                                                                                     |
| A3 Personnel ATS       | Consulte l'emploi du temps (support logistique)                                                                                                                                                                                                                                                                                                                                                             |
| N1 Chef de département | Paramètre son département (grilles horaires, comptage des absences, seuil, pondérations, charge de référence) ; ouvre la campagne de vœux, affecte les charges et les vacataires ; construit et publie l'EDT et le planning des EMD dans les salles attribuées ; reçoit les alertes ; valide les justificatifs ; confirme ou lève une absence d'enseignant ; édite les documents ; suit son tableau de bord |
| N2 Faculté             | Attribue les salles et amphis aux départements ; suit le tableau de bord de la faculté (tous ses départements)                                                                                                                                                                                                                                                                                              |
| N3 Rectorat            | Saisit le calendrier universitaire ; consultation globale et indicateurs des 8 facultés                                                                                                                                                                                                                                                                                                                     |

Matrice à respecter (extrait RBAC du CDC v6 — ✓complet, ◎partiel ou lecture seule, ✗aucun accès) :

| Module                                   | A1  | A2  | A3  | N1  | N2  | N3  | N4  |
| ---------------------------------------- | --- | --- | --- | --- | --- | --- | --- |
| Calendrier universitaire                 | ◎   | ◎   | ◎   | ◎   | ◎   | ✓   | ✗   |
| Attribution des salles aux départements  | ✗   | ✗   | ◎   | ◎   | ✓   | ◎   | ✗   |
| Paramétrage du département               | ✗   | ✗   | ✗   | ✓   | ◎   | ◎   | ✗   |
| Fiche de vœux et affectation des charges | ✗   | ✓   | ✗   | ✓   | ◎   | ◎   | ✗   |
| Emploi du temps et EMD                   | ◎   | ✓   | ◎   | ✓   | ✓   | ✓   | ✗   |
| Présences et absences des étudiants      | ◎   | ✓   | ✗   | ✓   | ◎   | ◎   | ✗   |
| Absences des enseignants                 | ◎   | ✓   | ✗   | ✓   | ◎   | ◎   | ✗   |
| Notifications                            | ✓   | ✓   | ✓   | ✓   | ✓   | ✓   | ✗   |
| Éditions                                 | ◎   | ◎   | ◎   | ✓   | ✓   | ✓   | ✗   |
| Tableaux de bord                         | ✗   | ✗   | ✗   | ✓   | ✓   | ✓   | ✗   |

Pour A1 et A2, ◎ signifie « ses propres données » : l'étudiant voit son EDT, ses absences et ses
justificatifs ; l'enseignant voit ses séances, sa charge et ses absences. Le tableau de bord N1 porte sur
son département, celui de N2 sur toute sa faculté. Les rubriques hors périmètre (CV, encadrement) ne
figurent plus dans cette matrice.

## 4. Règles métier communes (CDC §4)

Ces règles sont fixées pour toutes les équipes afin que le jury compare des comportements identiques.
Toutes les valeurs chiffrées sont des paramètres modifiables par N1, avec ces valeurs par défaut.

| Code  | Règle                                                                                                                                                                  | Valeur par défaut                                                                                                                                                                                                                                                                                                                    |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| RG-01 | Semaine de cours                                                                                                                                                       | Dimanche à jeudi                                                                                                                                                                                                                                                                                                                     |
| RG-02 | Grille horaire, définie par le chef de département : heure de début et de fin de chaque créneau, heure et durée de la pause ; une grille normale et une grille Ramadan | Grille normale : 6 créneaux de 1 h 30 : 08:00–09:30, 09:40–11:10, 11:20–12:50, pause 12:50–13:00, 13:00–14:30, 14:40–16:10, 16:20–17:50. Grille Ramadan : à saisir par le chef                                                                                                                                                       |
| RG-03 | Organisation                                                                                                                                                           | L'université compte 8 facultés, chacune composée de départements ; chaque spécialité est rattachée à un département et compte une ou plusieurs sections, elles-mêmes divisées en groupes ; CM par section, TD et TP par groupe. Le chef de département gère vœux, EDT, EMD et absences des spécialités de son département uniquement |
| RG-04 | Conflit enseignant (bloquant)                                                                                                                                          | Un enseignant ne peut pas avoir deux séances qui se chevauchent, y compris dans deux départements différents                                                                                                                                                                                                                         |
| RG-05 | Salles attribuées et conflit salle (bloquant)                                                                                                                          | La faculté (N2) attribue les salles et amphis à ses départements. Un chef ne place une séance que dans une salle attribuée à son département. Une salle ne peut pas accueillir deux séances qui se chevauchent (contrôle sur toute la faculté), ni une séance pendant une indisponibilité signalée par R13                           |
| RG-06 | Conflit groupe (bloquant)                                                                                                                                              | Un groupe ne peut pas avoir deux séances qui se chevauchent ; un CM ou un EMD de section bloque tous les groupes de cette section                                                                                                                                                                                                    |
| RG-07 | Capacité et type de salle (bloquant)                                                                                                                                   | L'effectif ne dépasse pas la capacité de la salle ; le type de salle correspond au type de séance (CM : amphi ou grande salle ; TD : salle de TD ; TP : salle de TP ou laboratoire)                                                                                                                                                  |
| RG-08 | Avertissements (non bloquants)                                                                                                                                         | Plus de 4 séances le même jour pour un enseignant, ou plus de 5 pour un groupe ; séance placée sur un créneau que l'enseignant a déclaré indisponible dans ses vœux ; chevauchement pour un étudiant endetté (RG-21)                                                                                                                 |
| RG-09 | Fenêtre d'appel                                                                                                                                                        | L'appel s'ouvre au début de la séance et se scanne jusqu'à +15 min ; l'enseignant le clôture avant la fin de la séance                                                                                                                                                                                                               |
| RG-10 | Validité du QR Code                                                                                                                                                    | Code renouvelé toutes les 20 s ; un scan n'est accepté que pour un étudiant inscrit à la séance (groupe ou inscription individuelle), une seule fois                                                                                                                                                                                 |
| RG-11 | Comptage des absences                                                                                                                                                  | Le chef de département coche, matière par matière, si les absences y sont comptées (toutes cochées par défaut), et coche une case « compter les absences en CM » (non cochée par défaut). Seules les absences non justifiées d'une matière et d'un type comptés entrent dans le seuil                                                |
| RG-12 | Seuil d'absences                                                                                                                                                       | Nombre saisi par le chef de département, 5 par défaut. À la dernière absence autorisée (5e), préavis à l'étudiant ; au-delà (6e), alerte au chef de département et à l'étudiant                                                                                                                                                      |
| RG-13 | Délai de justification                                                                                                                                                 | 3 jours ouvrés après la séance ; un justificatif accepté retire l'absence du compteur et recalcule l'alerte                                                                                                                                                                                                                          |
| RG-14 | Détection d'absence enseignant                                                                                                                                         | Si l'appel n'est pas ouvert 15 min après le début de la séance, la séance passe « enseignant absent présumé » et le chef de département est notifié immédiatement                                                                                                                                                                    |
| RG-15 | Volume horaire hebdomadaire d'un enseignant                                                                                                                            | (Nb CM + Nb TD × pondération TD + Nb TP × pondération TP) × 1,5 h. Les pondérations sont fixées par le chef de département ; aucune valeur n'est imposée                                                                                                                                                                             |
| RG-16 | Traçabilité                                                                                                                                                            | Toute modification d'un EDT publié, d'un appel clôturé, d'une affectation, d'une attribution de salle ou d'un paramètre est horodatée avec son auteur et son motif                                                                                                                                                                   |
| RG-17 | Fiche de vœux                                                                                                                                                          | Au moins 3 choix classés par enseignant permanent, modifiables jusqu'à la clôture de la campagne ; relance automatique 2 jours avant la clôture                                                                                                                                                                                      |
| RG-18 | Charge de référence                                                                                                                                                    | Volume hebdomadaire de référence par grade, saisi par le chef de département ; l'affectation signale sous-charge et surcharge par rapport à cette valeur                                                                                                                                                                             |
| RG-19 | Calendrier universitaire                                                                                                                                               | Saisi par le rectorat (N3) pour toute l'université : dates des semestres, jours fériés, vacances, période du Ramadan. Facultés et départements en héritent                                                                                                                                                                           |
| RG-20 | Séances datées                                                                                                                                                         | À la publication, la semaine type de l'EDT génère les séances datées du semestre, hors jours fériés et vacances ; pendant le Ramadan, les séances suivent la grille Ramadan du département                                                                                                                                           |
| RG-21 | Étudiants endettés                                                                                                                                                     | L'étudiant reste rattaché à son groupe et est inscrit individuellement aux matières en dette d'un autre groupe. Un chevauchement déclenche un avertissement au chef ; l'étudiant choisit la séance qu'il suit. L'appel et les absences de la dette sont suivis dans le groupe de la dette                                            |
| RG-22 | Enseignants vacataires                                                                                                                                                 | Pas de fiche de vœux : le chef les affecte directement sur les besoins non couverts. Leur volume horaire suit RG-15                                                                                                                                                                                                                  |

> **Décision projet (hors CDC)** : le prototype applique une semaine du **samedi au jeudi** — seul le
> vendredi est non instructionnel — et le chef de département saisit librement l'heure de début et de
> fin de chaque séance. Le texte CDC ci-dessus (dimanche à jeudi, grille fixe) reste la référence
> d'origine.

## 5. Exigences fonctionnelles (CDC §5)

Chaque exigence MVP doit être démontrable devant le jury ; le critère d'acceptation sert de test. Les
codes RG renvoient aux règles métier ci-dessus.

Les exigences sont reproduites intégralement dans le fichier du rôle concerné :

| Module                                                              | Fichier(s)                                                                                                          |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| M0 — Fiches de vœux et affectation des charges (V-01→V-08)          | `N1-chef-departement.md` ; `A2-enseignant.md` pour les exigences où A2 agit ou est notifié                          |
| M1 — Calendrier, salles, EDT, EMD, conflits (C-01, C-02, E-00→E-15) | `N1-chef-departement.md` ; `N3-rectorat.md` (C-01) ; `N2-faculte.md` (C-02) ; `A1`, `A2`, `A3` pour les vues et EMD |
| M2 — Présences des étudiants (P-00→P-12)                            | `N1-chef-departement.md` ; `A2-enseignant.md` (P-01→P-03, P-08, P-09) ; `A1-etudiant.md` (P-02, P-04→P-07)          |
| M3 — Absences des enseignants (AE-01→AE-08)                         | `N1-chef-departement.md` ; `A2-enseignant.md` ; `A1-etudiant.md` (AE-04) ; `N2-faculte.md` (AE-08)                  |
| M5 — Éditions (D-01→D-05)                                           | `N1-chef-departement.md` ; `N2-faculte.md`, `N3-rectorat.md`, `A3-personnel-ats.md` pour la lecture                 |
| M6 — Tableaux de bord (TB-01→TB-06)                                 | `N1-chef-departement.md` (TB-01→TB-04) ; `N2-faculte.md` (TB-05) ; `N3-rectorat.md` (TB-06)                         |

## 6. Notifications obligatoires (CDC M4)

Un centre de notifications in-app commun aux trois profils, avec compteur de non-lus, historique et lien
direct vers l'objet concerné (séance, absence, justificatif). Les événements suivants sont obligatoires.

| Événement                                 | Étudiant          | Enseignant       | Chef de département |
| ----------------------------------------- | ----------------- | ---------------- | ------------------- |
| Campagne de vœux ouverte                  |                   | ✓                |                     |
| Relance : fiche de vœux non soumise       |                   | ✓(retardataires) |                     |
| Fiche de vœux soumise                     |                   |                  | ✓                   |
| Charge définitive affectée ou modifiée    |                   | ✓                |                     |
| EDT ou planning des EMD publié            | ✓                 | ✓                |                     |
| Séance déplacée ou annulée                | ✓(si concerné)    | ✓(si concerné)   |                     |
| Préavis : seuil d'absences atteint        | ✓                 |                  |                     |
| Seuil d'absences dépassé                  | ✓                 |                  | ✓                   |
| Justificatif déposé                       |                   |                  | ✓                   |
| Justificatif accepté ou refusé            | ✓                 |                  |                     |
| Absence d'enseignant déclarée ou présumée | ✓(séance annulée) |                  | ✓                   |
| Absence d'enseignant à régulariser        |                   | ✓                |                     |
| Remplaçant désigné (bonus)                | ✓                 | ✓(remplaçant)    |                     |

| ID   | Exigence                                                                               | Priorité | Critère d'acceptation                                                       |
| ---- | -------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------- |
| N-01 | Centre de notifications in-app par profil, compteur de non-lus, marquer lu / tout lire | MVP      | Chaque compte de démo reçoit exactement les événements du tableau ci-dessus |
| N-02 | Notification temps réel (WebSocket, SSE ou sondage court)                              | MVP      | Une alerte apparaît sans recharger la page                                  |
| N-03 | Envoi par e-mail en plus de l'in-app                                                   | Bonus    | E-mail visible dans un serveur SMTP de test                                 |
| N-04 | Préférences : chaque utilisateur choisit ses canaux                                    | Bonus    | Les choix sont respectés                                                    |

## 7. Workflows (CDC §6)

Chaque workflow affiche une timeline (étapes franchies, en cours, à venir) et horodate chaque action.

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

### W1 — Construction et publication de l'EDT (MVP)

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

### W4 — Exclusion pour absentéisme (bonus)

1. N1 instruit le cas d'un étudiant de la liste d'alerte et propose l'exclusion avec avis motivé.
2. N2 confirme ou rejette.
3. La décision officielle (PDF avec QR Code de vérification) est notifiée ; les absences finalisées
   partent au mock PROGRES.

## 8. Modèle de données et intégrations (CDC §7)

Le modèle ci-dessous est indicatif ; les équipes peuvent l'adapter en le justifiant.

| Entité                      | Attributs principaux                                                                                                                                                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Faculté, département        | id, intitulé, faculté parente (pour un département), chef de département                                                                                                                             |
| Calendrier universitaire    | année, semestres (début, fin), jours fériés, vacances, période du Ramadan                                                                                                                            |
| Utilisateur                 | id, nom, profil (A1/A2/A3/N1/N2/N3), statut enseignant (permanent / vacataire), grade, département, faculté                                                                                          |
| Spécialité, section, groupe | id, intitulé, niveau, département de rattachement, parent (spécialité → section → groupe), liste d'étudiants                                                                                         |
| Inscription en dette        | étudiant, matière, groupe de la dette, séance choisie en cas de chevauchement                                                                                                                        |
| Matière                     | id, intitulé, spécialité, niveau, volumes CM/TD/TP, absences comptées (oui / non)                                                                                                                    |
| Grille horaire              | département, type (normale / Ramadan), créneaux (numéro, début, fin), pause (début, durée)                                                                                                           |
| Salle                       | code, bâtiment, type (amphi / TD / TP / labo), capacité, équipements, statut (fourni par le mock R13)                                                                                                |
| Attribution de salle        | salle, département, semestre, attribuée par (N2)                                                                                                                                                     |
| Campagne de vœux            | département, semestre, ouverture, clôture, statut, besoins (matière, type, nombre de sections ou groupes)                                                                                            |
| Vœu                         | campagne, enseignant, rang, matière, type, créneaux préférés, créneaux indisponibles, remarque, date de soumission                                                                                   |
| Affectation                 | campagne, enseignant, matière, type, section ou groupe, origine (vœu / directe vacataire), statut (proposée / validée)                                                                               |
| Séance type                 | matière, type (CM / TD / TP / EMD), section ou groupe, enseignant (ou surveillants pour un EMD), salle, jour, créneau, semestre, statut (brouillon / publiée)                                        |
| Séance datée                | séance type, date, horaires réels (grille normale ou Ramadan), enseignant remplaçant, statut (prévue / annulée / enseignant absent présumé / remplacée / rattrapage)                                 |
| Appel                       | séance datée, ouverture, clôture, code QR courant, enseignant                                                                                                                                        |
| Présence                    | appel, étudiant, statut (présent / absent), mode (web / QR / correction), horodatage                                                                                                                 |
| Justificatif                | absence, fichier, statut (en attente / accepté / refusé), motif, validateur, date                                                                                                                    |
| Absence enseignant          | séance datée, origine (déclarée / détectée), motif, statut (présumée / confirmée / levée), décideur                                                                                                  |
| Notification                | destinataire, profil, type (voir M4), objet lié, lu / non lu, date                                                                                                                                   |
| Paramètre du département    | seuil d'absences (5), absences en CM comptées (non), pondération TD, pondération TP, charge de référence par grade, délai de justification, fenêtre d'appel, délai de détection d'absence enseignant |
| Journal                     | action, auteur, objet, avant / après, motif, horodatage                                                                                                                                              |

Intégrations : les systèmes externes sont simulés par des API mock fournies ou écrites par l'équipe.

| Système       | Flux dans R2                                                                          | Attendu au hackathon                                                            |
| ------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| PROGRES       | Lecture des inscriptions, sections et groupes ; envoi des absences finalisées (bonus) | Mock REST fourni : GET groupes/étudiants, POST absences idempotent              |
| R13 Salles    | Disponibilité d'une salle sur un créneau                                              | Mock REST fourni : GET disponibilité (contrat commun avec le défi R13)          |
| Notifications | Préavis, alertes au chef de département, modifications d'EDT                          | In-app obligatoire avec compteur non lu ; e-mail ou SMS en bonus                |
| Horloge       | Déclenchement de RG-14 à +15 min                                                      | Une tâche planifiée ; un bouton « avancer l'horloge » est autorisé pour la démo |

### 8.1 Kit fourni aux équipes au démarrage

Kit fourni aux équipes au démarrage, identique pour toutes :

- Référentiel complet : 8 facultés et leurs départements
- Calendrier universitaire de l'année : semestres, 2 jours fériés dans les 6 premières semaines, une
  période de vacances, la période du Ramadan
- Données détaillées pour 2 départements d'une même faculté : 2 spécialités par département, 2
  sections de 3 groupes (environ 30 étudiants par groupe), 8 enseignants permanents (dont 1 qui
  enseigne dans les deux départements) et 2 vacataires, 6 matières dont 1 non comptée pour les
  absences
- 12 salles de types variés (amphis, TD, TP) dont 1 en maintenance, avec une attribution aux
  départements à faire par la faculté pendant la démo
- 3 étudiants endettés, dont 1 dont la dette chevauche une séance de son groupe
- Les besoins du semestre et les fiches de vœux de 7 enseignants sur 8 (un retardataire), avec au
  moins un besoin qu'aucun vœu ne couvre
- La grille horaire normale par défaut (RG-02) ; aucune grille Ramadan, pondération ni charge de
  référence : le chef les saisit pendant la démo
- Un EDT de départ contenant volontairement 5 conflits (enseignant, salle, groupe, capacité, type
  de salle)
- Une période d'EMD de 2 semaines à programmer
- Un historique d'appels sur 6 semaines : 1 étudiant à 4 absences, 1 à 5 et 1 à 6 en TD dans une
  même matière comptée, 1 à 7 absences dans la matière non comptée, et 1 dont 3 des 6
  absences sont en CM
- Les deux mocks PROGRES et R13 avec leur contrat OpenAPI
- Le prototype HTML PUI v5 comme référence de style ; il ne contient pas d'écran Pédagogie,
  l'interface de ce module est donc libre

## 9. Exigences non fonctionnelles et stack (CDC §8)

Les exigences ci-dessous reprennent les cibles du CDC v6, ramenées à ce qui est vérifiable en démo.

| Thème                | Exigence hackathon                                                                                                                                                                                              |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sécurité             | Authentification obligatoire ; contrôle des droits côté serveur (pas seulement masquage dans l'interface) ; journal horodaté (RG-16)                                                                            |
| Données personnelles | Justificatifs (parfois médicaux) visibles uniquement par l'étudiant et N1 ; compteurs d'absences non visibles des autres étudiants ; conformité visée à la loi 18-07 sur la protection des données personnelles |
| Anti-fraude          | QR Code renouvelé et lié à la séance (RG-10) ; pas de scan après clôture                                                                                                                                        |
| Cohérence            | Aucun conflit bloquant enregistrable, même en cas de saisies simultanées par deux utilisateurs                                                                                                                  |
| Responsive           | Utilisable dès 360 px de large, indispensable pour le scan QR côté étudiant                                                                                                                                     |
| Performance          | Premier affichage < 1,5 s ; contrôle de conflits < 300 ms par séance sur le jeu de démo                                                                                                                         |
| Multilingue          | Français obligatoire ; arabe (RTL) et anglais en bonus                                                                                                                                                          |
| Accessibilité        | Navigation clavier et contrastes suffisants (objectif WCAG 2.1 AA)                                                                                                                                              |
| Résilience           | Si un mock externe ne répond pas, le module reste utilisable en mode dégradé avec un message clair                                                                                                              |

Stack de référence du PUI (conseillée, non imposée) : React / Next.js + TypeScript, Tailwind CSS, back-
end Spring Boot ou Node.js, PostgreSQL, Keycloak pour le SSO. Une stack plus légère est acceptée si l'API
reste documentée (OpenAPI). Le prototype HTML PUI v5 fourni peut servir de référence visuelle.

## 10. Livrables, scénario de démo et évaluation (CDC §9)

Le jury note sur 100 points ; un MVP incomplet plafonne la note fonctionnelle à la part réellement
démontrée.

Livrables attendus à la fin du hackathon :

- ☐ Dépôt Git avec README (installation en une commande, comptes de démo)
- ☐ Application déployée ou lançable localement (Docker Compose recommandé)
- ☐ Documentation d'API (OpenAPI / Swagger)
- ☐ Schéma de la base de données
- ☐ Démo live de 12 minutes suivant le scénario ci-dessous, puis 5 minutes de questions

### 10.1 Scénario de démo imposé, sur le kit fourni

1. Le doyen attribue les salles aux deux départements ; le calendrier du rectorat est déjà chargé.
2. Le chef de département paramètre son département : grille normale (il décale la pause) et grille
   Ramadan, pondérations TD et TP, charge de référence, matière décochée, case CM non cochée,
   seuil à 5.
3. Il clôture la campagne de vœux (un retardataire a été relancé), lance la proposition
   d'affectation, affecte un vacataire sur le besoin non couvert, traite une surcharge, puis valide.
4. Il ouvre l'EDT de départ ; le rapport montre les 5 conflits ; il les résout avec les propositions du
   système et voit l'avertissement de l'étudiant endetté ; il publie. Le second chef ne voit pas cet
   EDT.
5. On montre qu'aucune séance datée n'existe les jours fériés et que les séances du Ramadan
   suivent la grille Ramadan ; l'étudiant endetté choisit sa séance.
6. Le chef déplace une séance publiée ; seuls les étudiants et l'enseignant concernés sont notifiés.
7. Un enseignant ouvre l'appel par QR Code ; un étudiant scanne, un second scan et un scan d'un
   étudiant non inscrit sont refusés. À la clôture, l'étudiant à 4 absences reçoit le préavis, celui à 5
   déclenche l'alerte au chef ; ceux de la matière décochée et des absences en CM ne déclenchent
   rien.
8. L'étudiant alerté dépose un justificatif ; le chef l'accepte et l'étudiant sort de la liste d'alerte.
9. Sur une autre séance, personne n'ouvre l'appel ; à +15 min le chef reçoit l'alerte « enseignant
   absent présumé » et confirme l'absence (bonus : il désigne un remplaçant).
10. Le chef programme deux EMD, dont un refusé pour conflit, publie, puis édite l'EDT et le planning
    des EMD d'une spécialité, l'EDT d'un enseignant, le plan d'occupation d'une salle et le volume
    horaire d'un enseignant.
11. Le chef montre son tableau de bord ; le doyen montre celui de la faculté, qui compare les deux
    départements.

### 10.2 Barème

| Critère                                                                                                            | Points |
| ------------------------------------------------------------------------------------------------------------------ | ------ |
| M0 — Campagne de vœux, affectation des charges et des vacataires, lien avec l'EDT                                  | 10     |
| M1 — Calendrier et séances datées, salles attribuées, grilles, EDT et EMD, conflits (y compris étudiants endettés) | 15     |
| M2 — Présences par matière, paramétrage du comptage (matières, CM) et du seuil, alertes                            | 15     |
| M3 — Absences des enseignants et alertes au chef de département                                                    | 10     |
| M4 — Système de notification pour les trois profils                                                                | 5      |
| M5 — Éditions (EDT et EMD par spécialité, EDT enseignant, occupation des salles, volume horaire exact)             | 5      |
| M6 — Tableaux de bord du département et de la faculté                                                              | 5      |
| Respect exact des règles RG-01 à RG-22 et des droits par profil                                                    | 10     |
| Expérience utilisateur, responsive et qualité technique (API, tests automatisés des conflits et du seuil)          | 10     |
| Fonctionnalités bonus, dont le remplacement de séance                                                              | 5      |
| Qualité de la démo et du pitch                                                                                     | 10     |
| Total                                                                                                              | 100    |

Une fonctionnalité n'est comptée que si elle tourne sur les données du kit ; un comportement codé en
dur pour la démo vaut zéro. En cas d'égalité, l'équipe la mieux notée sur M1 l'emporte.

## 11. Répartition des fichiers et couverture

| Fichier                  | CDC couvert                                                                                                                                                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `00-index.md`            | §1 contexte, §2 périmètre, §3 acteurs + RBAC, §4 RG-01→RG-22, M4, §6 W0→W4, §7 modèle de données + intégrations + kit, §8 NFR + stack, §9 livrables + démo + barème                                                        |
| `A1-etudiant.md`         | §3 rôle A1, ligne RBAC A1, V-04 (reçoit), E-07/E-10/E-15, P-02/P-04/P-05/P-06/P-07, AE-04, M4 A1, W2, RG-09/10/11/12/13/20/21, kit A1                                                                                      |
| `A2-enseignant.md`       | §3 rôle A2, ligne RBAC A2, V-01/V-02/V-03/V-06/V-07, E-07/E-09/E-15, P-01/P-02/P-03/P-08/P-09, AE-01/AE-02/AE-03/AE-06/AE-07, M4 A2, W0/W1/W2/W3, RG-04/08/14/15/17/18/22, §3.1 (V-04/V-05/E-08/E-10/D-03/D-05 vus par A2) |
| `A3-personnel-ats.md`    | §3 rôle A3, ligne RBAC A3, C-01 (lecture), C-02 (lecture), E-07 (EDT), D-01/D-02/D-04 (lecture), M4                                                                                                                        |
| `N1-chef-departement.md` | §3 rôle N1, ligne RBAC N1, M0 complet, M1 complet, M2 complet, M3 complet, M4 N1, D-01→D-05, TB-01→TB-04, W0→W4, RG applicables, kit                                                                                       |
| `N2-faculte.md`          | §3 rôle N2, ligne RBAC N2, C-02, TB-05, D-01→D-05 (lecture), P-11/W4, AE-08                                                                                                                                                |
| `N3-rectorat.md`         | §3 rôle N3, ligne RBAC N3, C-01, RG-19, TB-06, §9 démo étape 1                                                                                                                                                             |

**Colonne N4** : la matrice RBAC comporte une colonne `N4` avec `✗` sur chaque ligne ; la section 3
ne décrit aucun profil N4 et ne lui donne aucun droit. **Décision projet (hors CDC)** : N4 n'est pas
implémenté, aucun fichier ne lui est consacré.

## 12. Traçabilité projet (hors CDC)

Cette section est notre analyse du dépôt, pas une exigence du CDC.

### 12.1 Vocabulaire de statut

| Statut       | Sens                                                                     |
| ------------ | ------------------------------------------------------------------------ |
| `Existant`   | Code présent et branché, à revalider sur ce CDC                          |
| `Vérifié`    | Existant + couvert par une suite Playwright / vérification documentée    |
| `Partiel`    | Une partie du comportement seulement (ex. API sans UI, règle incomplète) |
| `Manquant`   | Rien dans le dépôt                                                       |
| `Bonus`      | Exigence bonus du CDC                                                    |
| `Hors rôle`  | Explicitement interdit à ce rôle par la matrice RBAC                     |
| `À trancher` | Ambiguïté qui change le comportement et doit être validée                |

### 12.2 Correspondance des rôles avec le code

| CDC | Profil              | Enum applicatif       |
| --- | ------------------- | --------------------- |
| A1  | Étudiant            | `STUDENT`             |
| A2  | Enseignant          | `TEACHER`             |
| A3  | Personnel ATS       | `STAFF`               |
| N1  | Chef de département | `CHEF_DE_DEPARTEMENT` |
| N2  | Faculté             | `DOYEN`               |
| N3  | Rectorat            | **absent du code**    |
| N4  | non défini          | **hors périmètre**    |

### 12.3 Écarts transverses identifiés

1. **N3 n'existe pas** dans `ROLES` (`backend/src/modules/auth/auth.constants.ts`) : aucune route,
   aucun écran, donc aucune saisie du calendrier universitaire.
2. **Attribution des salles** : aucune route ni écran d'attribution par N2 (C-02) ; seule la colonne
   `room.departmentId` existe.
3. **Avertissements RG-08**, **propositions E-04** et **rapport E-05** absents du module `timetable`.
4. **R13** non simulé.
5. **EMD** : tables présentes, aucune route d'écriture (E-09).
6. **Éditions N1** : seules les éditions A2 existent.
7. **Tableaux de bord** : aucun endpoint ni écran.
8. **UI N1** : campagnes, affectations et paramétrage existent côté API mais pas dans l'interface.
9. **Jeu de données** : le seed actuel (2 départements, 1 faculté, 4 salles, 3 groupes) ne correspond
   pas au kit du CDC (8 facultés, 12 salles, 5 conflits, historique d'absences).
