# Cayo Nexus

Plateforme professionnelle d'invitations digitales et de gestion d'événements (mariages, galas, événements d'entreprise).

## Fonctionnalités principales

- **Invitations dynamiques et interactives** : Thèmes haut de gamme (Prestige Wedding & Classic Cayo) avec animations fluides, compte à rebours en temps réel, choix de boissons et livre d'or.
- **Accès public instantané** : Liens uniques sécurisés (`/i/[token]` ou `/invite/[code]`) fonctionnant sur mobile sans nécessiter de compte invité.
- **Tableau de bord Administrateur** : Gestion complète des événements, listes d'invités, attributions de tables et suivi en temps réel.
- **Smart Scan (Contrôle d'accès)** : Validation par QR code avec journal immuable et prévention des doubles entrées.
- **Partage WhatsApp** : Génération de messages personnalisés avec aperçus Open Graph riches (OpenGraph/WhatsApp).

## Prérequis

- Node.js 18+ et npm
- Un projet Supabase configuré

## Installation et Démarrage en local

1. Cloner le dépôt et installer les dépendances :
```bash
npm install
```

2. Configurer les variables d'environnement en dupliquant `.env.example` vers `.env` :
```bash
cp .env.example .env
```
Renseignez vos clés Supabase (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).

3. Lancer le serveur de développement :
```bash
npm run dev
```

4. Compiler pour la production :
```bash
npm run build
npm start
```

## Licence

Propriété exclusive de Cayo Nexus. Tous droits réservés.
