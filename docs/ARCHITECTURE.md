# Architecture Technique — Cayo Nexus

## 1. Modèle commercial et périmètre
**Cayo Nexus** fonctionne exclusivement selon un modèle **AGENCY** :
- L'agence centrale crée, configure et administre les clients (`organizations`) et leurs événements (`events`).
- Aucune inscription publique n'est proposée : les comptes du personnel (`SUPER_ADMIN`, `EVENT_MANAGER`, `GATEKEEPER`) sont provisionnés et gérés par un `SUPER_ADMIN`.
- Les invités (`PUBLIC_GUEST`) accèdent uniquement aux routes publiques d'invitation par jeton unique (`/i/:token`) et ne disposent d'aucun accès administrateur.

## 2. Séparation des responsabilités techniques

| Couche | Dossier / Entrée | Responsabilité |
| :--- | :--- | :--- |
| **Serveur HTTP & API** | `server.ts`, `server/` | Serveur Express Node.js, headers de sécurité, rate limiting, vérification des jetons JWT Supabase Auth (`/api/auth/session`), validation Zod des requêtes, injection Open Graph dynamique pour `/i/:token`, exposition des routes `/api/*`, montage Vite en développement et distribution `dist/` en production. |
| **Base de données & RLS Supabase** | `server/services/blueprintService.ts` | Schéma documenté des 15 tables PostgreSQL (`public.*`), politiques Row Level Security (RLS) zéro-confiance, isolation par `event_id` et affectation staff `event_staff`. |
| **Client & Stockage Supabase** | `src/lib/supabase/`, `src/services/mediaService.ts` | Initialisation du client `@supabase/supabase-js` (Auth + PostgreSQL + Storage privé `event-media`), URLs signées, validation des chemins par catégorie et compensation d'upload. |
| **Authentification & RBAC** | `src/services/authService.ts`, `src/hooks/useAuth.tsx`, `src/routes/` | Connexion E-mail/Mot de passe via Supabase Auth, synchronisation de session avec `/api/auth/session`, blocage des comptes désactivés, garde de routes par rôle (`ProtectedRoute`). |
| **Interface & Layouts** | `src/layouts/`, `src/components/`, `src/pages/` | Navigation latérale desktop et tiroir mobile, en-tête contextuel, tableau de bord `SUPER_ADMIN`, gestion des événements, invités, tables, invitations personnalisées WhatsApp et support PWA installable. |

## 3. Architecture des données Supabase PostgreSQL (15 tables)

1. **`staff_profiles`** (`id`) : Profils du personnel (`id`, `email`, `full_name`, `role`, `status`, `created_at`, `updated_at`).
2. **`staff_invitations`** (`id`) : Pré-autorisations d'accès du personnel (`email`, `full_name`, `role`, `status`, `invited_by`).
3. **`organizations`** (`id`) : Clients de l'agence (couples, entreprises, institutions).
4. **`events`** (`id`) : Événements isolés avec `organization_id`, `slug`, `invitation_config`, lieu, date, statut.
5. **`event_staff`** (`id`) : Table de liaison autorisant un `EVENT_MANAGER` ou `GATEKEEPER` sur un événement précis (`event_id`, `user_id`, `role`, `status`).
6. **`invitations`** (`id`) : Jeton public d'invitation (`public_token`), `short_code`, `invitation_type` (`solo`, `couple`, `group`), `max_entries`, `validated_entries`, `qr_version`, `seating_table_id`, `metadata`.
7. **`guests`** (`id`) : Invité principal rattaché à une invitation (`invitation_id`).
8. **`companions`** (`id`) : Accompagnateurs / conjoint rattachés à une invitation (`invitation_id`).
9. **`seating_tables`** (`id`) : Tables de réception et capacité maximale (`event_id`, `name`, `capacity`, `notes`).
10. **`program_items`** (`id`) : Programme chronologique de l'événement (`event_id`, `title`, `starts_at`, `description`, `sort_order`).
11. **`drink_options`** (`id`) : Boissons alcoolisées et non alcoolisées proposées au RSVP (`event_id`, `name`, `category`, `is_available`).
12. **`guestbook_messages`** (`id`) : Messages du livre d'or avec modération (`moderation_status`).
13. **`scanner_devices`** (`id`) : Postes portiers autorisés avec date d'expiration.
14. **`scan_logs`** (`id`) : Journal immuable de chaque validation à l'entrée (`VALID`, `PARTIAL_ENTRY`, `ALREADY_USED`, `INVALID`, `REVOKED`).
15. **`audit_logs`** (`id`) : Journalisation immuable des opérations sensibles d'administration et de sécurité.

## 4. Stockage média & Smart Scan
- **Supabase Storage (`event-media`)** : Bucket privé structuré par `{event_id}/{cover|carousel|background|story}/...` avec URLs signées et compensation automatique en cas d'échec partiel.
- **Smart Scan** : Le contrôle d'entrée vérifie le jeton d'invitation et met à jour `validated_entries` sous contrôle optimiste (`validated_entries < max_entries`) tout en enregistrant l'événement dans `scan_logs`.
