# N1 — Chef de département

> **Source** : `CDC_Hackathon_R2_Pedagogie_Ver2.0.pdf` (CDC PUI v6.0 §6, 3 décembre 2026).
> Les sections marquées « CDC » reproduisent le texte original. Les sections marquées
> « Traçabilité projet » sont notre analyse du dépôt, hors CDC.
>
> Règles transverses (RBAC complet, RG-01→RG-22, W0→W4, modèle de données, kit, NFR, barème) :
> `00-index.md`.

## 1. Rôle (CDC §3)

| Profil                 | Rôle dans R2                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1 Chef de département | Paramètre son département (grilles horaires, comptage des absences, seuil, pondérations, charge de référence) ; ouvre la campagne de vœux, affecte les charges et les vacataires ; construit et publie l'EDT et le planning des EMD dans les salles attribuées ; reçoit les alertes ; valide les justificatifs ; confirme ou lève une absence d'enseignant ; édite les documents ; suit son tableau de bord |

Compte de démo exigé (CDC §3) : 2 chefs de département (pour montrer qu'un chef ne voit que son
département).

## 2. Droits (CDC §3)

| Module                                   | N1  |
| ---------------------------------------- | --- |
| Calendrier universitaire                 | ◎   |
| Attribution des salles aux départements  | ◎   |
| Paramétrage du département               | ✓   |
| Fiche de vœux et affectation des charges | ✓   |
| Emploi du temps et EMD                   | ✓   |
| Présences et absences des étudiants      | ✓   |
| Absences des enseignants                 | ✓   |
| Notifications                            | ✓   |
| Éditions                                 | ✓   |
| Tableaux de bord                         | ✓   |

> Le tableau de bord N1 porte sur son département. (CDC §3)
> Le chef de département gère vœux, EDT, EMD et absences des spécialités de son département
> uniquement. (RG-03)

## 3. M0 — Fiches de vœux et affectation des charges (CDC §5)

Les vœux sont recueillis avant la construction de l'EDT : l'affectation qui en sort détermine quel
enseignant peut être placé sur quelle séance.

| ID   | Priorité | Exigence                                                                                                                                                                                                           | Critère d'acceptation                                                                                                                      |
| ---- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| V-01 | MVP      | Ouverture de la campagne de vœux par le chef de département : semestre, dates d'ouverture et de clôture, besoins à couvrir (pour chaque matière : nombre de sections en CM, de groupes en TD et en TP)             | Les enseignants permanents du département sont notifiés à l'ouverture                                                                      |
| V-02 | MVP      | Fiche de vœux de l'enseignant permanent : choix classés (matière, spécialité, niveau, type CM/TD/TP), créneaux préférés et indisponibles, remarques (RG-17)                                                        | Moins de 3 choix est refusé ; la fiche est modifiable jusqu'à la clôture, puis verrouillée                                                 |
| V-03 | MVP      | Tableau de suivi du chef : taux de soumission en temps réel, liste des retardataires, relance automatique (RG-17)                                                                                                  | La relance part 2 jours avant la clôture aux seuls retardataires                                                                           |
| V-04 | MVP      | Affectation des charges : tableau besoins × vœux ; proposition automatique qui privilégie les premiers choix et équilibre les charges ; ajustement manuel par le chef                                              | Chaque besoin est couvert ou signalé « non couvert » ; chaque enseignant affiche son volume (RG-15) et sa sous-charge ou surcharge (RG-18) |
| V-05 | MVP      | Affectation directe des vacataires par le chef sur les besoins non couverts (RG-22)                                                                                                                                | Un besoin non couvert devient couvert après affectation d'un vacataire ; son volume horaire est calculé                                    |
| V-06 | MVP      | Validation de l'affectation et notification individuelle de la charge définitive à chaque enseignant                                                                                                               | Après validation, toute modification est tracée (RG-16) et notifiée à l'enseignant concerné                                                |
| V-07 | MVP      | L'affectation alimente l'EDT : à la saisie d'une séance, seuls les enseignants affectés à cette matière, ce type et ce groupe sont proposés ; les créneaux préférés sont prioritaires dans les propositions (E-04) | Placer un enseignant non affecté est refusé ; un créneau déclaré indisponible déclenche l'avertissement RG-08                              |
| V-08 | Bonus    | Tableau récapitulatif des charges par enseignant et par matière (édition PDF)                                                                                                                                      | Totaux identiques à ceux de V-04                                                                                                           |

## 4. M1 — Calendrier, salles, emploi du temps, EMD et gestion des conflits (CDC §5)

| ID   | Priorité | Exigence                                                                                                                                                                                                                                         | Critère d'acceptation                                                                           |
| ---- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| C-01 | MVP      | Saisie du calendrier universitaire par le rectorat : semestres, jours fériés, vacances, période du Ramadan (RG-19)                                                                                                                               | Le calendrier est visible dans tous les départements sans ressaisie                             |
| C-02 | MVP      | Attribution des salles et amphis aux départements par la faculté (RG-05)                                                                                                                                                                         | Un chef ne voit et ne réserve que les salles attribuées à son département                       |
| E-00 | MVP      | Paramétrage des grilles horaires normale et Ramadan par le chef de département : créneaux (début, fin), pause (heure, durée) (RG-02)                                                                                                             | Un créneau qui chevauche la pause ou un autre créneau est refusé                                |
| E-01 | MVP      | Saisie des séances de la semaine type par N1 : matière, type (CM/TD/TP), section ou groupe, enseignant affecté (V-07), salle attribuée, jour, créneau (RG-01 à RG-03)                                                                            | Une séance créée apparaît dans toutes les vues concernées                                       |
| E-02 | MVP      | Contrôle des conflits bloquants à chaque enregistrement (RG-04 à RG-07)                                                                                                                                                                          | Le conflit est refusé avec un message nommant la règle, la ressource et la séance déjà en place |
| E-03 | MVP      | Avertissements non bloquants (RG-08), dont les chevauchements des étudiants endettés (RG-21)                                                                                                                                                     | L'avertissement liste les étudiants endettés concernés ; l'enregistrement reste possible        |
| E-04 | MVP      | Propositions de résolution : créneaux libres pour le même trio enseignant-groupe-salle, ou salles attribuées libres de capacité et de type convenables sur le même créneau                                                                       | Au moins 3 propositions valides quand elles existent ; un clic applique la proposition          |
| E-05 | MVP      | Rapport de conflits de l'EDT complet, consultable avant publication                                                                                                                                                                              | La publication est impossible tant qu'un conflit bloquant subsiste                              |
| E-06 | MVP      | Vérification de la salle auprès de R13 (API simulée)                                                                                                                                                                                             | Une salle « maintenance » dans le mock est refusée                                              |
| E-07 | MVP      | Vues personnalisées : étudiant (son groupe, sa section et ses dettes), enseignant (ses séances), département (tout, filtrable par spécialité, enseignant, groupe, salle)                                                                         | Chaque profil de démo ne voit que ce qui le concerne                                            |
| E-08 | MVP      | Publication de l'EDT par N1 et verrouillage ; génération des séances datées du semestre (RG-20) ; toute modification ultérieure est tracée (RG-16), recontrôlée et notifiée aux personnes touchées                                               | Aucune séance générée un jour férié ; les séances du Ramadan suivent la grille Ramadan          |
| E-09 | MVP      | Programmation des EMD sur le même principe que l'EDT : période d'examens, séances d'examen par matière et spécialité, mêmes contrôles de conflits (enseignant surveillant, salle, section, capacité), propositions, publication et notifications | Deux EMD d'une même section sur le même créneau sont refusés                                    |
| E-10 | MVP      | Choix de séance par l'étudiant endetté en cas de chevauchement (RG-21)                                                                                                                                                                           | Sa vue EDT et sa liste d'appel reflètent son choix                                              |
| E-11 | Bonus    | Formats avancés : TP de 3 h sur 2 créneaux, séances une semaine sur deux (A/B), sous-groupes de TP                                                                                                                                               | Les contrôles de conflits tiennent compte de ces formats                                        |
| E-12 | Bonus    | Détails des EMD : nombre de surveillants par salle, répartition équitable des surveillances, répartition d'une section dans plusieurs salles avec listes d'émargement, maximum 2 EMD par jour et par section                                     | Listes d'émargement éditées par salle                                                           |
| E-13 | Bonus    | Reconduction : copie de l'EDT et de l'affectation du semestre précédent, puis ajustement                                                                                                                                                         | La copie repasse par tous les contrôles                                                         |
| E-14 | Bonus    | Import CSV d'un EDT existant avec rapport des conflits détectés                                                                                                                                                                                  | Le fichier du kit s'importe et ses conflits sont listés                                         |
| E-15 | Bonus    | Export iCal                                                                                                                                                                                                                                      | Le fichier .ics s'importe dans Google Agenda ou Outlook                                         |

## 5. M2 — Présences des étudiants (CDC §5)

| ID   | Priorité | Exigence                                                                                                                                                                    | Critère d'acceptation                                                                                                                           |
| ---- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| P-00 | MVP      | Écran de paramétrage du chef de département : case « absences comptées » par matière, case « compter les absences en CM » (RG-11) et seuil d'absences (RG-12, 5 par défaut) | Décocher une matière ou la case CM retire les absences concernées des compteurs ; changer le seuil recalcule préavis et alertes                 |
| P-01 | MVP      | Appel depuis l'interface web : liste pré-remplie avec les étudiants du groupe et les endettés inscrits à cette séance, présent ou absent                                    | La liste correspond aux inscrits de la séance datée                                                                                             |
| P-02 | MVP      | Appel par QR Code renouvelé (RG-09, RG-10) : l'enseignant l'affiche, l'étudiant le scanne depuis son téléphone (web responsive)                                             | Un code expiré, un second scan ou un étudiant non inscrit à la séance est refusé                                                                |
| P-03 | MVP      | Clôture de l'appel par l'enseignant, avec correction manuelle possible et tracée                                                                                            | Après clôture, les non-scannés sont enregistrés absents                                                                                         |
| P-04 | MVP      | Compteur d'absences par étudiant et par matière (justifiées / non justifiées / comptées), visible par l'étudiant et par N1                                                  | Le compteur correspond au calcul manuel sur le jeu de données                                                                                   |
| P-05 | MVP      | Préavis à l'étudiant quand il atteint le seuil dans une matière comptée (RG-12)                                                                                             | Notification envoyée une seule fois par matière                                                                                                 |
| P-06 | MVP      | Alerte au chef de département et à l'étudiant dès que le seuil est dépassé dans une matière comptée (RG-12)                                                                 | L'alerte part à la clôture de l'appel qui fait dépasser le seuil ; l'étudiant apparaît dans la liste « au-delà du seuil » du tableau de bord N1 |
| P-07 | MVP      | Dépôt d'un justificatif par l'étudiant et décision de N1 dans le délai (RG-13)                                                                                              | Un justificatif accepté fait baisser le compteur ; si l'étudiant repasse sous le seuil, il sort de la liste                                     |
| P-08 | Bonus    | Appel hors connexion sur le poste ou le téléphone de l'enseignant, synchronisé au retour du réseau                                                                          | Aucun doublon après synchronisation                                                                                                             |
| P-09 | Bonus    | Liste d'appel imprimable par séance, en secours                                                                                                                             | PDF avec les inscrits de la séance                                                                                                              |
| P-10 | Bonus    | Rapport d'assiduité par groupe pour le jury de délibération                                                                                                                 | Export PDF ou CSV                                                                                                                               |
| P-11 | Bonus    | Exclusion de l'examen pour absentéisme : proposition N1, décision N2, notification officielle                                                                               | Voir workflow W4                                                                                                                                |
| P-12 | Bonus    | Transmission des absences finalisées vers PROGRES (API simulée, idempotente)                                                                                                | Un nouvel essai ne crée pas de doublon                                                                                                          |

## 6. M3 — Absences des enseignants (CDC §5)

| ID    | Priorité | Exigence                                                                                                                                                              | Critère d'acceptation                                                                                                          |
| ----- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| AE-01 | MVP      | Déclaration préalable par l'enseignant : séances concernées, motif, pièce jointe facultative                                                                          | Le chef de département et les étudiants des groupes concernés sont notifiés immédiatement                                      |
| AE-02 | MVP      | Détection automatique : appel non ouvert 15 min après le début (RG-14)                                                                                                | La séance passe « enseignant absent présumé » et le chef de département est notifié sans action humaine                        |
| AE-03 | MVP      | Régularisation par l'enseignant (retard, oubli d'appel, motif) puis décision du chef : absence confirmée ou levée                                                     | Le statut final et son auteur sont tracés                                                                                      |
| AE-04 | MVP      | Information des étudiants : la séance annulée apparaît comme telle dans leur EDT                                                                                      | Statut visible dans la vue étudiant                                                                                            |
| AE-05 | MVP      | Tableau de bord du chef de département : absences d'enseignants par enseignant et par matière, séances à remplacer ou rattraper                                       | Les chiffres correspondent au jeu de données de démo                                                                           |
| AE-06 | Bonus    | Remplacement de la séance : le système propose les enseignants de la même matière libres sur ce créneau (contrôles M1) ; le chef de département désigne le remplaçant | Le remplaçant et les étudiants sont notifiés ; la séance s'affiche avec le nouvel enseignant et compte dans son volume horaire |
| AE-07 | Bonus    | À défaut de remplaçant, rattrapage sur un créneau sans conflit, validé par N1                                                                                         | La séance de rattrapage apparaît dans l'EDT sans conflit                                                                       |
| AE-08 | Bonus    | Synthèse mensuelle des absences d'enseignants envoyée au doyen (N2)                                                                                                   | Rapport généré automatiquement                                                                                                 |

## 7. M4 — Notifications (CDC)

Tableau complet des événements : `00-index.md` §6. Le tableau ci-dessous ne reproduit que la ou les colonnes de ce rôle.

Reçoit : fiche de vœux soumise, seuil d'absences dépassé, justificatif déposé, absence d'enseignant
déclarée ou présumée.

| Événement                                 | Chef de département |
| ----------------------------------------- | ------------------- |
| Fiche de vœux soumise                     | ✓                   |
| Seuil d'absences dépassé                  | ✓                   |
| Justificatif déposé                       | ✓                   |
| Absence d'enseignant déclarée ou présumée | ✓                   |

| ID   | Priorité | Exigence                                                                               | Critère d'acceptation                                                       |
| ---- | -------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| N-01 | MVP      | Centre de notifications in-app par profil, compteur de non-lus, marquer lu / tout lire | Chaque compte de démo reçoit exactement les événements du tableau ci-dessus |
| N-02 | MVP      | Notification temps réel (WebSocket, SSE ou sondage court)                              | Une alerte apparaît sans recharger la page                                  |
| N-03 | Bonus    | Envoi par e-mail en plus de l'in-app                                                   | E-mail visible dans un serveur SMTP de test                                 |
| N-04 | Bonus    | Préférences : chaque utilisateur choisit ses canaux                                    | Les choix sont respectés                                                    |

## 8. M5 — Éditions (CDC §5)

Les éditions sont des documents imprimables (PDF) générés à partir des données, à l'en-tête de
l'université et du département.

| ID   | Édition                                                                                                                                                       | Priorité | Critère d'acceptation                                                                   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------- |
| D-01 | Emploi du temps par spécialité : toutes les sections et groupes de la spécialité, une grille par section ou par groupe                                        | MVP      | Un PDF par spécialité, conforme à l'EDT publié                                          |
| D-02 | Planning des EMD par spécialité : matière, date, créneau, salle, section ou groupe, surveillants                                                              | MVP      | Un PDF par spécialité, conforme aux EMD publiés                                         |
| D-03 | Emploi du temps par enseignant : grille de la semaine avec matière, type, groupe, salle                                                                       | MVP      | Un PDF par enseignant, conforme à l'EDT publié                                          |
| D-04 | Plan d'occupation d'une salle : grille de la semaine, créneaux occupés et libres, taux d'occupation                                                           | MVP      | Le taux correspond au nombre de créneaux occupés sur le nombre de créneaux de la grille |
| D-05 | Volume horaire hebdomadaire d'un enseignant (RG-15) : détail CM, TD, TP, pondérations du département, total en heures, écart à la charge de référence (RG-18) | MVP      | Le total correspond au calcul manuel de la formule sur le jeu de données                |

## 9. M6 — Tableaux de bord (CDC §5)

Le chef de département suit son département ; la faculté dispose d'un tableau de bord avec les mêmes
indicateurs pour tous ses départements.

| ID    | Exigence                                                                                                                        | Priorité | Critère d'acceptation                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------- |
| TB-01 | Absentéisme des étudiants : taux par matière et par groupe, liste des étudiants au-delà du seuil                                | MVP      | Chiffres conformes au jeu de données                              |
| TB-02 | Absences des enseignants : par enseignant et par matière, séances à remplacer ou rattraper                                      | MVP      | Chiffres conformes au jeu de données                              |
| TB-03 | Charges et vœux : taux de soumission, couverture des besoins, sous-charges et surcharges                                        | MVP      | Chiffres identiques à ceux de M0                                  |
| TB-04 | Occupation des salles attribuées au département : taux par salle                                                                | MVP      | Taux identiques à l'édition D-04                                  |
| TB-05 | Tableau de bord de la faculté (N2) : les indicateurs TB-01 à TB-04 pour chaque département, avec comparaison entre départements | MVP      | Le doyen voit ses deux départements ; un chef ne voit que le sien |
| TB-06 | Vue rectorat (N3) agrégeant les 8 facultés                                                                                      | Bonus    | Totaux cohérents avec les tableaux de bord des facultés           |

TB-05 et TB-06 sont hors rôle N1 (respectivement N2 et N3).

## 10. Règles métier (CDC §4)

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

## 11. Workflows (CDC §6)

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

## 12. Modèle de données (CDC §7)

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

## 13. Intégrations (CDC §7)

| Système       | Flux dans R2                                                                          | Attendu au hackathon                                                            |
| ------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| PROGRES       | Lecture des inscriptions, sections et groupes ; envoi des absences finalisées (bonus) | Mock REST fourni : GET groupes/étudiants, POST absences idempotent              |
| R13 Salles    | Disponibilité d'une salle sur un créneau                                              | Mock REST fourni : GET disponibilité (contrat commun avec le défi R13)          |
| Notifications | Préavis, alertes au chef de département, modifications d'EDT                          | In-app obligatoire avec compteur non lu ; e-mail ou SMS en bonus                |
| Horloge       | Déclenchement de RG-14 à +15 min                                                      | Une tâche planifiée ; un bouton « avancer l'horloge » est autorisé pour la démo |

## 14. Kit de démo (CDC §7)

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

## 15. Exigences non fonctionnelles (CDC §8)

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

## 16. Autres bonus (CDC §5)

| ID   | Exigence                                                                                                                                        | Réf. |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| B-01 | Délégation : le chef de département délègue tout ou partie de ses droits R2 à son adjoint chargé de la pédagogie, avec traçabilité de qui a agi | 6.1  |
| B-02 | Ressources pédagogiques : dépôt (PDF, PPT, vidéo), organisation par matière, accès réservé aux inscrits, versionnement                          | 6.4  |

## 17. Scénario de démo (CDC §9)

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

## 18. Traçabilité projet (hors CDC)

| Élément         | Emplacement                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pages           | `frontend/src/pages/TimetablePage.tsx`, `TeachingAdminPage.tsx`, `EditionsPage.tsx`, `AttendancePage.tsx`, `JustificationsPage.tsx`, `DashboardPage.tsx`, `AdminPage.tsx`                                                                                                                                                                                                                                                                                             |
| Composants EDT  | `frontend/src/components/timetable/SessionForm.tsx`, `RamadanGridEditor.tsx`                                                                                                                                                                                                                                                                                                                                                                                          |
| Modules backend | `timetable/`, `teaching/`, `editions/`, `dashboard/`, `attendance/`, `justifications/`, `teacher-absences/`, `exams/`, `departments/`, `calendar/`, `audit/`                                                                                                                                                                                                                                                                                                          |
| Routes N1 (API) | `POST/PATCH /api/sessions*`, `POST /api/sessions/proposals`, `GET /api/timetable/conflicts`, `GET/POST /api/teaching/campaigns*`, `POST /api/teaching/campaigns/:id/{proposal,validate,close}`, `GET /api/teaching/campaigns/:id/admin`, `PATCH /api/teaching/assignments/:id`, `GET/PATCH /api/teaching/settings`, `GET /api/editions/*`, `GET /api/dashboard`, `PATCH /api/justifications/:id`, `POST /api/teacher-absences/:id/decision`, `PATCH /api/courses/:id` |

| ID    | État                  | Écart constaté                                                                  |
| ----- | --------------------- | ------------------------------------------------------------------------------- |
| V-01  | `Vérifié`             | Création de campagne et needs dans `/app/voeux`, notifications à l'ouverture.   |
| V-02  | `Existant`            | Côté A2 (fiche verrouillée).                                                    |
| V-03  | `Vérifié`             | Suivi des soumissions, retardataires et relance depuis `/app/voeux`.            |
| V-04  | `Vérifié`             | Tableau besoins × vœux, proposition automatique par rang puis charge.           |
| V-05  | `Vérifié`             | Affectation directe / vacataire dans `/app/voeux`.                              |
| V-06  | `Vérifié`             | Validation par affectation ou en lot, notifications et audit.                   |
| V-07  | `Vérifié`             | `TEACHER_NOT_ASSIGNED` + avertissements RG-08 à la création de séance.          |
| V-08  | `Manquant`            | Pas de PDF récapitulatif des charges.                                           |
| C-01  | `Vérifié`             | CRUD du calendrier par le Rectorat (N3).                                        |
| C-02  | `Existant`            | Attribution N2 avec motif et audit, garde serveur par département.              |
| E-00  | `Partiel`             | Grille normale codée en dur ; grille Ramadan configurable.                      |
| E-01  | `Existant`            | `POST /api/sessions` + formulaire.                                              |
| E-02  | `Vérifié`             | `409 TIMETABLE_CONFLICT` + RG-07 `ROOM_CAPACITY` avec effectif groupe + dettes. |
| E-03  | `Vérifié`             | Avertissements RG-08 renvoyés par la création de séance.                        |
| E-04  | `Vérifié`             | `POST /api/sessions/proposals` + `GET /api/rooms/available` dans le formulaire. |
| E-05  | `Vérifié`             | `GET /api/timetable/conflicts` (enseignant/salle/groupe).                       |
| E-06  | `Partiel`             | Refus serveur d'une salle en maintenance ; pas de mock REST séparé.             |
| E-07  | `Partiel`             | Vue département via `/timetable/grid` ; filtres incomplets.                     |
| E-08  | `Partiel`             | Publication séance par séance ; pas de génération des dates.                    |
| E-09  | `Existant`            | `exams/*` + `/app/examens-admin` (conflits, propositions, publication).         |
| E-10  | `Partiel`             | Choix A1 existe ; avertissement N1 absent.                                      |
| E-11  | `Partiel`             | Parité A/B et sous-groupes TP modélisés ; TP 3 h non vérifié.                   |
| E-12  | `Manquant`            | Détails EMD non programmables.                                                  |
| E-13  | `Manquant`            | Pas de reconduction.                                                            |
| E-14  | `Manquant`            | Pas d'import CSV.                                                               |
| E-15  | `Existant`            | iCal étudiant/enseignant.                                                       |
| P-00  | `Existant`            | Réglages par matière dans Administration → Ressources et seuil par module.      |
| P-01  | `Existant`            | Feuille pré-remplie.                                                            |
| P-02  | `Existant`            | QR 20 s.                                                                        |
| P-03  | `Existant`            | Clôture + correction auditée.                                                   |
| P-04  | `Vérifié`             | Compteurs conformes côté étudiant et tableau de bord N1.                        |
| P-05  | `Vérifié`             | Préavis unique.                                                                 |
| P-06  | `Vérifié`             | Alerte + liste « au-delà du seuil » dans `GET /api/dashboard`.                  |
| P-07  | `Vérifié`             | Décision + recalcul + sortie de la liste d'alerte N1.                           |
| P-08  | `Existant`            | Synchronisation hors ligne.                                                     |
| P-09  | `Existant`            | PDF d'appel A2.                                                                 |
| P-10  | `Manquant`            | Pas de rapport d'assiduité.                                                     |
| P-11  | `Partiel`             | Décisions de démo seedées ; pas de workflow N1→N2.                              |
| P-12  | `Manquant`            | PROGRES non branché.                                                            |
| AE-01 | `Vérifié`             | Déclaration + notifications.                                                    |
| AE-02 | `Vérifié`             | Détection + notification N1.                                                    |
| AE-03 | `Vérifié`             | Décision N1.                                                                    |
| AE-04 | `Vérifié`             | Séance annulée visible.                                                         |
| AE-05 | `Vérifié`             | TB-02 dans `GET /api/dashboard` (par enseignant, par matière, à remplacer).     |
| AE-06 | `Partiel`             | Remplacement possible ; pas de proposition automatique.                         |
| AE-07 | `Existant`            | Rattrapage.                                                                     |
| AE-08 | `Manquant`            | Pas de synthèse mensuelle.                                                      |
| N-01  | `Vérifié`             | Centre + compteur.                                                              |
| N-02  | `Vérifié`             | WebSocket + repli.                                                              |
| N-03  | `Vérifié` (optionnel) | Resend + adresse déclarée ; payload capturé sur serveur de test.                |
| N-04  | `Vérifié`             | Préférences.                                                                    |
| D-01  | `Vérifié`             | `/app/editions` + `GET /api/editions/timetable.pdf`.                            |
| D-02  | `Vérifié`             | `/app/editions` + `GET /api/editions/emd.pdf`.                                  |
| D-03  | `Vérifié`             | `GET /api/editions/teacher-timetable.pdf?teacherId=` et `/app/editions`.        |
| D-04  | `Vérifié`             | `/app/editions` + `GET /api/rooms/:id/occupancy`.                               |
| D-05  | `Vérifié`             | `GET /api/editions/teacher-workload.pdf?teacherId=` et `/app/editions`.         |
| TB-01 | `Vérifié`             | `GET /api/dashboard` : compteurs, seuils et liste d'alerte.                     |
| TB-02 | `Vérifié`             | `teacherAbsences` + section « Absences des enseignants » du dashboard.          |
| TB-03 | `Vérifié`             | `charges` + section « Charges et vœux » du dashboard.                           |
| TB-04 | `Vérifié`             | `rooms` + section « Occupation des salles » du dashboard.                       |
| B-01  | `Manquant`            | Pas de délégation.                                                              |
| B-02  | `Partiel`             | Supports versionnés existants ; accès par module à vérifier.                    |

Comptes de démo du dépôt (hors CDC) : `chef.info@demo.test` / `Amel` (Informatique) et
`chef.math@demo.test` / `Karim` (Mathématiques), pour démontrer l'isolation.
