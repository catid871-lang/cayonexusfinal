export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  EVENT_MANAGER = 'EVENT_MANAGER',
  GATEKEEPER = 'GATEKEEPER',
  PUBLIC_GUEST = 'PUBLIC_GUEST',
}

export type StaffRole =
  | UserRole.SUPER_ADMIN
  | UserRole.EVENT_MANAGER
  | UserRole.GATEKEEPER;

export type UserStatus = 'active' | 'disabled';

export interface StaffUserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: StaffRole;
  status: UserStatus;
  createdBy: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export type StaffInvitationStatus = 'pending' | 'accepted' | 'revoked';

export interface StaffInvitationRecord {
  id: string;
  email: string;
  displayName: string;
  role: StaffRole;
  status: StaffInvitationStatus;
  invitedBy: string;
  acceptedUid?: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export type ClientType = 'COUPLE' | 'CORPORATE' | 'INSTITUTION' | 'PRIVATE';
export type OrganizationStatus = 'active' | 'archived';

export interface OrganizationRecord {
  id: string;
  name: string;
  clientType: ClientType;
  contactName: string;
  contactPhone?: string;
  contactEmail?: string;
  notes?: string;
  address?: string;
  ownerUid: string;
  status: OrganizationStatus;
  createdAt: string | null;
  updatedAt: string | null;
}

export type EventType = 'WEDDING' | 'GALA' | 'CORPORATE' | 'BIRTHDAY' | 'OTHER';
export type EventStatus = 'draft' | 'published' | 'completed' | 'archived';
export type InvitationThemeVariant = 'champagne_espresso' | 'ivoire_or' | 'violet_maison';
export type InvitationTemplateKey = 'classic_cayo' | 'prestige_wedding';
export type InvitationPhotoLayout = 'arch_carousel' | 'editorial_grid' | 'full_bleed';
export type EventMediaCategory = 'cover' | 'carousel' | 'background' | 'story';
export type InvitationOrnamentStyle =
  | 'heart_dots'
  | 'floral_line'
  | 'minimal_gold'
  | 'geometric_crest';

export interface InvitationCustomColors {
  cardBg?: string;
  accentColor?: string;
  textColor?: string;
  buttonColor?: string;
}

export interface CayoEventRecord {
  id: string;
  organizationId: string;
  ownerUid: string;
  assignedStaffUids: string[];
  title: string;
  publicSlug: string;
  eventType: EventType;
  eventDate: string;
  venueName: string;
  venueAddress?: string;
  venueCity?: string;
  status: EventStatus;
  templateKey?: InvitationTemplateKey;
  themeVariant?: InvitationThemeVariant;
  customColors?: InvitationCustomColors;
  cardOpacity?: number;
  ornamentStyle?: InvitationOrnamentStyle;
  photoLayout?: InvitationPhotoLayout;
  coverPhoto?: string;
  coverImageUrl?: string;
  coverVersion?: string;
  logoImagePath?: string;
  storyPhoto?: string;
  backgroundImagePath?: string;
  backgroundMusicPath?: string;
  backgroundMusicUrl?: string;
  backgroundMusicTitle?: string;
  coupleNames?: string;
  introText?: string;
  storyTitle?: string;
  storyText?: string;
  eventDateLabel?: string;
  eventTimeLabel?: string;
  closingThanksText?: string;
  ceremonyTitle?: string;
  ceremonyTime?: string;
  ceremonyVenue?: string;
  ceremonyAddress?: string;
  ceremonyMapsUrl?: string;
  receptionTitle?: string;
  receptionTime?: string;
  receptionVenue?: string;
  receptionAddress?: string;
  receptionMapsUrl?: string;
  rsvpNote?: string;
  dressCodeTitle?: string;
  dressCodePalette?: string;
  guestbookPrompt?: string;
  giftTitle?: string;
  giftNote?: string;
  whatsappNumber?: string;
  galleryPhotos?: string[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface EventStaffRecord {
  id: string;
  eventId: string;
  userUid: string;
  assignedRole: UserRole.EVENT_MANAGER | UserRole.GATEKEEPER;
  status: 'active' | 'disabled';
  assignedBy: string;
  createdAt: string | null;
}

export type InvitationType = 'solo' | 'couple' | 'group';
export type RsvpStatus = 'pending' | 'confirmed' | 'declined';
export type InvitationStatus = 'active' | 'revoked' | 'used';

export interface InvitationRecord {
  id: string;
  eventId: string;
  ownerUid: string;
  assignedStaffUids: string[];
  publicToken: string;
  shortCode: string;
  guestName?: string;
  tableName?: string;
  invitationType: InvitationType;
  maxEntries: number;
  validatedEntries: number;
  rsvpStatus: RsvpStatus;
  qrVersion: number;
  status: InvitationStatus;
  lastScanLogId?: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PublicEventSnapshot {
  title: string;
  eventType: EventType;
  venueName: string;
  venueCity?: string;
  templateKey?: InvitationTemplateKey;
  themeVariant: InvitationThemeVariant;
  customColors?: InvitationCustomColors;
  cardOpacity?: number;
  ornamentStyle?: InvitationOrnamentStyle;
  photoLayout?: InvitationPhotoLayout;
  coverPhoto?: string;
  coverImageUrl?: string;
  coverOgSignedUrl?: string;
  coverVersion?: string;
  storyPhoto?: string;
  backgroundImagePath?: string;
  backgroundMusicPath?: string;
  backgroundMusicUrl?: string;
  backgroundMusicTitle?: string;
  coupleNames: string;
  introText: string;
  storyTitle: string;
  storyText: string;
  eventDate?: string;
  eventDateLabel: string;
  eventTimeLabel: string;
  closingThanksText: string;
  ceremonyTitle: string;
  ceremonyTime: string;
  ceremonyVenue: string;
  ceremonyAddress: string;
  ceremonyMapsUrl?: string;
  receptionTitle: string;
  receptionTime: string;
  receptionVenue: string;
  receptionAddress: string;
  receptionMapsUrl?: string;
  rsvpNote?: string;
  dressCodeTitle?: string;
  dressCodePalette?: string;
  guestbookPrompt?: string;
  giftTitle: string;
  giftNote: string;
  whatsappNumber?: string;
  galleryPhotos: string[];
}

export interface PublicProgramSnapshot {
  id: string;
  title: string;
  timeLabel: string;
  description?: string;
  sortOrder: number;
}

export interface PublicDrinkSnapshot {
  id: string;
  label: string;
  category: 'soft' | 'alcohol';
}

export interface PublicInvitationRecord {
  publicToken: string;
  invitationId: string;
  eventId: string;
  ownerUid: string;
  assignedStaffUids: string[];
  shortCode: string;
  guestDisplayName: string;
  companionNames?: string[];
  tableName?: string;
  invitationType: InvitationType;
  maxEntries: number;
  validatedEntries: number;
  qrVersion: number;
  status: InvitationStatus;
  rsvpStatus: RsvpStatus;
  attendingCount?: number;
  selectedDrinks: string[];
  guestRespondedAt?: string | null;
  eventSnapshot: PublicEventSnapshot;
  programSnapshot?: PublicProgramSnapshot[];
  drinksSnapshot?: PublicDrinkSnapshot[];
  updatedAt: string | null;
}

export interface GuestRecord {
  id: string;
  eventId: string;
  invitationId: string;
  ownerUid: string;
  assignedStaffUids: string[];
  fullName: string;
  phone?: string;
  tableId?: string;
  rsvpStatus: RsvpStatus;
  selectedDrinks?: string[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CompanionRecord {
  id: string;
  eventId: string;
  invitationId: string;
  ownerUid: string;
  assignedStaffUids: string[];
  fullName: string;
  checkedIn: boolean;
  createdAt: string | null;
}

export interface SeatingTableRecord {
  id: string;
  eventId: string;
  ownerUid: string;
  assignedStaffUids: string[];
  name: string;
  capacity: number;
  zone?: string;
  createdAt: string | null;
}

export interface ProgramItemRecord {
  id: string;
  eventId: string;
  ownerUid: string;
  assignedStaffUids: string[];
  title: string;
  timeLabel: string;
  description?: string;
  sortOrder: number;
}

export type DrinkCategory = 'soft' | 'alcohol';

export interface DrinkOptionRecord {
  id: string;
  eventId: string;
  ownerUid: string;
  assignedStaffUids: string[];
  label: string;
  category: DrinkCategory;
  isActive: boolean;
}

export interface GuestbookMessageRecord {
  id: string;
  eventId: string;
  invitationId: string;
  publicToken?: string;
  ownerUid?: string;
  assignedStaffUids?: string[];
  authorName: string;
  message: string;
  isVisible: boolean;
  createdAt: string | null;
}

export type ScanOutcome = 'VALID' | 'PARTIAL_ENTRY' | 'ALREADY_USED' | 'INVALID' | 'REVOKED';

export type ScannerDeviceStatus = 'active' | 'revoked' | 'disabled' | 'expired';

export interface ScannerDeviceRecord {
  id: string;
  eventId: string;
  userUid: string;
  deviceLabel: string;
  status: ScannerDeviceStatus;
  expiresAt: string | null;
  createdAt: string | null;
}

export interface ScanLogRecord {
  id: string;
  eventId: string;
  invitationId: string;
  guestName?: string;
  shortCode?: string;
  scannerDeviceId: string;
  scannedByUid: string;
  assignedStaffUids?: string[];
  outcome: ScanOutcome;
  scannedAt: string | null;
}

export interface ServerSessionUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isBootstrappedSuperAdmin: boolean;
  authTime: number;
}

export interface DashboardRecentEvent {
  id: string;
  title: string;
  eventDate: string;
  status: EventStatus;
  venueName: string;
}

export interface DashboardMetrics {
  eventsCount: number;
  publishedEventsCount: number;
  draftEventsCount: number;
  archivedEventsCount: number;
  invitationsMetricsAvailable: boolean;
  invitationsCount: number | null;
  guestsCount: number | null;
  validatedEntriesCount: number | null;
  confirmedCount: number | null;
  declinedCount: number | null;
  pendingCount: number | null;
  totalAuthorizedPlaces: number | null;
  confirmedPlacesCount: number | null;
  confirmationRate: number | null;
  participationRate: number | null;
  recentEvents: DashboardRecentEvent[];
  hasAnyData: boolean;
}

export interface AuditLogItem {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetCollection: string;
  targetId: string;
  details?: string;
  createdAt: string | null;
}

export interface BlueprintCollectionSpec {
  path: string;
  entityName: string;
  description: string;
  requiredFields: string[];
}

export interface SystemHealthResponse {
  service: string;
  status: string;
  timestamp: string;
  supabaseConfigured: boolean;
  supabaseProjectRef: string | null;
  projectId: string | null;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.SUPER_ADMIN]: 'Super Administrateur',
  [UserRole.EVENT_MANAGER]: 'Gestionnaire d’événements',
  [UserRole.GATEKEEPER]: 'Portier / Contrôle d’accès',
  [UserRole.PUBLIC_GUEST]: 'Invité public',
};

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  WEDDING: 'Mariage',
  GALA: 'Gala',
  CORPORATE: 'Entreprise',
  BIRTHDAY: 'Anniversaire',
  OTHER: 'Réception privée',
};

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  draft: 'Brouillon',
  published: 'Publié',
  completed: 'Terminé',
  archived: 'Archivé',
};

export const CLIENT_TYPE_LABELS: Record<ClientType, string> = {
  COUPLE: 'Couple / Mariés',
  CORPORATE: 'Entreprise',
  INSTITUTION: 'Institution',
  PRIVATE: 'Particulier',
};

export const RSVP_STATUS_LABELS: Record<RsvpStatus, string> = {
  pending: 'En attente',
  confirmed: 'Confirmé',
  declined: 'Décliné',
};
