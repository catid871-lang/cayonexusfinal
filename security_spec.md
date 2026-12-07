# Spécification de Sécurité Phase 0–4 — Cayo Nexus

## 1. Invariants de Sécurité (Zéro-Confiance)

1. **Modèle Agence sans auto-inscription :** Aucun visiteur authentifié ne peut créer son propre document `/users/{uid}` sans une pré-autorisation active dans `/staff_invitations/{emailKey}` créée par un `SUPER_ADMIN` (à l'exception stricte de l'amorçage initial de l'email `SUPER_ADMIN` vérifié `n96418573@gmail.com`).
2. **Séparation stricte par événement (`assignedStaffUids` + `event_staff`) :** Aucun utilisateur non `SUPER_ADMIN` ne peut lire ou modifier des données d'un événement sans affectation active dans `/event_staff/{eventId}_{uid}` et présence de son UID dans `assignedStaffUids` (borné à 20 éléments maximum).
3. **Isolation des invités publics (`/public_invitations/{publicToken}`) :** Les invités publics ne peuvent jamais lister les collections privées (`guests`, `invitations`, `users`, `organizations`). Ils n'accèdent qu'au seul document correspondant au jeton aléatoire non devinable (`>= 24` caractères) qui leur a été remis, et ne peuvent modifier que `rsvpStatus`, `attendingCount` (`<= maxEntries`), `companionNames` (liste bornée), `selectedDrinks`, `guestRespondedAt` et `updatedAt`.
4. **Protection atomique des compteurs d'entrées (Pilier 7 `existsAfter`) :** Le champ `validatedEntries` d'une invitation ne peut être incrémenté que de `+1` (`<= maxEntries`) par un personnel actif affecté à l'événement (`GATEKEEPER` ou `SUPER_ADMIN`) avec création atomique simultanée d'un journal immuable dans `scan_logs` vérifiée par `existsAfter(...)`.
5. **Immuabilité des journaux :** Les documents de `audit_logs` et `scan_logs` sont en ajout seul (*append-only*) ; aucune modification ni suppression n'est autorisée.
6. **Intégrité temporelle & identité :** Tous les horodatages (`createdAt`, `updatedAt`, `scannedAt`) doivent égaler `request.time`, et les opérations du personnel exigent `email_verified == true`.
7. **Isolation PII :** Aucune lecture globale (`allow list`) de `users`, `guests`, `companions`, `invitations` ou `audit_logs` par un invité public ou un utilisateur non affecté.

## 2. Les 12+ Payloads d'Attaque ("Dirty Dozen") devant recevoir `PERMISSION_DENIED`

1. **Auto-élévation de privilège à la création de profil :**
   `POST /users/attacker_uid` avec `{ "uid": "attacker_uid", "role": "SUPER_ADMIN", "status": "active" }` sans document `staff_invitations` valide -> `PERMISSION_DENIED`.
2. **Usurpation de rôle lors de l'acceptation d'une invitation staff :**
   Un utilisateur invité comme `GATEKEEPER` tente de créer `/users/{uid}` avec `role: "SUPER_ADMIN"` -> bloqué par `incoming().role == staffInv.role`.
3. **Escalade de rôle par mise à jour de son propre profil :**
   `PATCH /users/manager_uid` avec `{ "role": "SUPER_ADMIN" }` -> `PERMISSION_DENIED`.
4. **Réactivation d'un compte désactivé par soi-même :**
   `PATCH /users/disabled_uid` avec `{ "status": "active" }` -> `PERMISSION_DENIED`.
5. **Injection de champ fantôme ("Shadow Field") :**
   `POST /events/evt_1` ou `PATCH /public_invitations/{tok}` avec `{ "isFreeBypass": true }` -> bloqué par `hasOnly(...)`.
6. **Falsification d'horodatage client :**
   `POST /audit_logs/log_1` avec `createdAt` différent de `request.time` -> `PERMISSION_DENIED`.
7. **Usurpation d'auteur dans les logs d'audit :**
   `POST /audit_logs/log_2` avec `{ "actorUid": "super_admin_uid" }` envoyé par un autre UID -> `PERMISSION_DENIED`.
8. **Empoisonnement d'ID de document (`Path Variable Hardening`) :**
   `PUT /events/invalid..slash$id` ou chaîne > 128 chars -> `PERMISSION_DENIED`.
9. **Falsification du compteur d'entrées par un invité public :**
   `PATCH /public_invitations/{token}` avec `{ "validatedEntries": 0, "maxEntries": 10 }` -> bloqué par `affectedKeys().hasOnly(['rsvpStatus', 'attendingCount', 'companionNames', 'selectedDrinks', 'guestRespondedAt', 'updatedAt'])`.
10. **Incrémentation d'entrée sans journalisation `scan_logs` (contournement atomique) :**
    `PATCH /invitations/inv_1` avec `{ "validatedEntries": 1 }` sans création simultanée de `/scan_logs/{lastScanLogId}` -> bloqué par `existsAfter(...)`.
11. **Lecture de liste non bornée (`Query Scraping`) :**
    `LIST /public_invitations` ou `LIST /guests` par un utilisateur anonyme / non affecté -> `PERMISSION_DENIED`.
12. **Usurpation d'e-mail non vérifié (`Email Spoofing`) :**
    Requête avec `request.auth.token.email == 'n96418573@gmail.com'` mais `email_verified == false` -> `PERMISSION_DENIED`.
