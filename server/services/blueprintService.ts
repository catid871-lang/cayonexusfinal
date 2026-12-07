export interface BlueprintSummary {
  collectionsCount: number;
  collections: Array<{
    path: string;
    entityName: string;
    description: string;
    requiredFields: string[];
  }>;
}

const SUPABASE_SCHEMA_TABLES: BlueprintSummary['collections'] = [
  {
    path: 'public.staff_users',
    entityName: 'StaffUser',
    description: 'Profils du personnel (SUPER_ADMIN, EVENT_MANAGER, GATEKEEPER) liés à Supabase Auth.',
    requiredFields: ['id', 'email', 'display_name', 'role', 'status'],
  },
  {
    path: 'public.staff_invitations',
    entityName: 'StaffInvitation',
    description: 'Pré-autorisations et invitations de nouveaux comptes collaborateurs.',
    requiredFields: ['id', 'email', 'role', 'status', 'invited_by'],
  },
  {
    path: 'public.organizations',
    entityName: 'Organization',
    description: 'Clients de l’agence (couples, entreprises, institutions, particuliers).',
    requiredFields: ['id', 'name', 'client_type', 'contact_name', 'owner_uid', 'status'],
  },
  {
    path: 'public.events',
    entityName: 'Event',
    description: 'Événements isolés avec configuration design_config, invitation_config, cover_image_url et médias privés.',
    requiredFields: ['id', 'organization_id', 'owner_uid', 'name', 'public_slug', 'starts_at', 'status'],
  },
  {
    path: 'public.event_staff',
    entityName: 'EventStaff',
    description: 'Affectations nominatives des gestionnaires et portiers par événement.',
    requiredFields: ['id', 'event_id', 'user_uid', 'assigned_role', 'status'],
  },
  {
    path: 'public.invitations',
    entityName: 'Invitation',
    description: 'Cartons d’invitation numériques (jeton public, short_code, quota d’entrées, RSVP, boissons).',
    requiredFields: ['id', 'event_id', 'public_token', 'short_code', 'max_entries', 'validated_entries', 'qr_version', 'status'],
  },
  {
    path: 'public.guests',
    entityName: 'Guest',
    description: 'Invités principaux rattachés à chaque invitation.',
    requiredFields: ['id', 'invitation_id', 'full_name', 'is_primary'],
  },
  {
    path: 'public.companions',
    entityName: 'Companion',
    description: 'Accompagnateurs et conjoints associés à une invitation.',
    requiredFields: ['id', 'invitation_id', 'full_name'],
  },
  {
    path: 'public.seating_tables',
    entityName: 'SeatingTable',
    description: 'Plan de salle, tables de réception, zones et capacités.',
    requiredFields: ['id', 'event_id', 'name', 'capacity'],
  },
  {
    path: 'public.program_items',
    entityName: 'ProgramItem',
    description: 'Déroulé chronologique et horaires de la réception.',
    requiredFields: ['id', 'event_id', 'title', 'sort_order'],
  },
  {
    path: 'public.drink_options',
    entityName: 'DrinkOption',
    description: 'Catalogue des boissons alcoolisées et sans alcool proposées au RSVP.',
    requiredFields: ['id', 'event_id', 'name', 'category', 'is_available'],
  },
  {
    path: 'public.guestbook_messages',
    entityName: 'GuestbookMessage',
    description: 'Messages du livre d’or avec statut de modération.',
    requiredFields: ['id', 'event_id', 'invitation_id', 'author_name', 'message', 'moderation_status'],
  },
  {
    path: 'public.scanner_devices',
    entityName: 'ScannerDevice',
    description: 'Terminaux de contrôle d’accès portiers autorisés.',
    requiredFields: ['id', 'event_id', 'user_uid', 'device_label', 'status'],
  },
  {
    path: 'public.scan_logs',
    entityName: 'ScanLog',
    description: 'Journal immuable des contrôles QR et codes courts à l’entrée.',
    requiredFields: ['id', 'event_id', 'invitation_id', 'scanned_by', 'outcome'],
  },
  {
    path: 'public.audit_logs',
    entityName: 'AuditLog',
    description: 'Journalisation serveur automatique des actions critiques dans PostgreSQL.',
    requiredFields: ['id', 'actor_uid', 'action', 'entity_type', 'entity_id'],
  },
];

export function getBlueprintSummary(): BlueprintSummary {
  return {
    collectionsCount: SUPABASE_SCHEMA_TABLES.length,
    collections: SUPABASE_SCHEMA_TABLES,
  };
}
