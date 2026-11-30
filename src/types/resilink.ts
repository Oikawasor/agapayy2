export const BATANGAS_MUNICIPALITIES = [
  'Agoncillo',
  'Alitagtag',
  'Balayan',
  'Balete',
  'Batangas City',
  'Bauan',
  'Calaca City',
  'Calatagan',
  'Cuenca',
  'Ibaan',
  'Laurel',
  'Lemery',
  'Lian',
  'Lipa City',
  'Lobo',
  'Mabini',
  'Malvar',
  'Mataasnakahoy',
  'Nasugbu',
  'Padre Garcia',
  'Rosario',
  'San Jose',
  'San Juan',
  'San Luis',
  'San Nicolas',
  'San Pascual',
  'Santa Teresita',
  'Sto. Tomas',
  'Taal',
  'Talisay',
  'Tanauan City',
  'Taysan',
  'Tingloy',
  'Tuy',
] as const;

export type Municipality = (typeof BATANGAS_MUNICIPALITIES)[number];

export const MUNICIPALITIES: readonly Municipality[] = BATANGAS_MUNICIPALITIES;

export type AlertLevel = 'Advisory' | 'Watch' | 'Warning' | 'Severe';
export type IncidentStatus = 'Reported' | 'Under Review' | 'Active' | 'Assigned' | 'Resolved' | 'Rejected';
export type IncidentCategory =
  | 'Flood'
  | 'Fire'
  | 'Earthquake'
  | 'Landslide'
  | 'Typhoon'
  | 'Volcanic'
  | 'Infrastructure';

export type CoreDepartmentId = 'DMAD' | 'EORMD' | 'CAID' | 'ISAD' | 'EXEC';
export type DepartmentId = CoreDepartmentId | (string & {});

export interface DepartmentMeta {
  id: DepartmentId;
  code: DepartmentId;
  name: string;
  divisionNumber: number;
  responsibility: string;
}

export const DEPARTMENTS: DepartmentMeta[] = [
  {
    id: 'DMAD',
    code: 'DMAD',
    divisionNumber: 1,
    name: 'Disaster Monitoring and Assessment Department',
    responsibility: 'Monitors disaster incidents, affected areas, flood gauges, and road passability.',
  },
  {
    id: 'EORMD',
    code: 'EORMD',
    divisionNumber: 2,
    name: 'Emergency Operations and Relief Management Department',
    responsibility: 'Handles evacuation centers, evacuee check-ins, household profiles, and relief inventory/distribution.',
  },
  {
    id: 'CAID',
    code: 'CAID',
    divisionNumber: 3,
    name: 'Community Affairs and Information Department',
    responsibility: 'Manages resident registrations, public alerts, hotlines, and staff/HR directories.',
  },
  {
    id: 'ISAD',
    code: 'ISAD',
    divisionNumber: 4,
    name: 'Information Systems and Administration Department',
    responsibility: 'Maintains system security, user accounts, department structure, notifications, logs, and organizational reporting.',
  },
  {
    id: 'EXEC',
    code: 'EXEC',
    divisionNumber: 5,
    name: 'Executive Office',
    responsibility: 'Top-level executive oversight across all 4 operational divisions, KPIs, approvals, and reports.',
  },
];

export type ModuleId =
  | 'overview'
  | 'executive_approvals'
  | 'department_monitoring'
  | 'disaster_incidents'
  | 'situation_map'
  | 'flood_monitoring'
  | 'registration_review'
  | 'residents'
  | 'households'
  | 'evacuees'
  | 'evacuation_centers'
  | 'affected_areas'
  | 'roadblocks_roads'
  | 'public_alerts'
  | 'community_updates'
  | 'relief_inventory'
  | 'incoming_supplies'
  | 'relief_distribution'
  | 'hotlines'
  | 'personnel_records'
  | 'staff_directory'
  | 'reports_exports'
  | 'private_notifications'
  | 'security_access'
  | 'access_control'
  | 'department_management'
  | 'activity_log'
  | 'settings';

export type StaffRole = 'Executive Director' | 'Department Head' | 'Department Staff';

export interface StaffSecurityPrefs {
  twoFactorEnabled: boolean;
  sessionTimeoutMinutes: number;
  loginAlerts: boolean;
  lastPasswordChangedAt?: string;
}

export interface StaffMember {
  id: string;
  fullName: string;
  username: string;
  email: string;
  password: string;
  department: DepartmentId;
  role: StaffRole;
  enabled: boolean;
  positionTitle?: string;
  contactPhone?: string;
  shiftSchedule?: string;
  deploymentStatus?: 'Active Duty' | 'Field Deployed' | 'On Standby' | 'On Leave';
  securityPrefs?: StaffSecurityPrefs;
  createdAt: string;
}

export type DepartmentTaskStatus =
  | 'Pending'
  | 'In Progress'
  | 'Awaiting Head Verification'
  | 'Verified & Completed'
  | 'Completed';

export interface DepartmentTask {
  id: string;
  department: DepartmentId;
  title: string;
  description: string;
  assignedToId: string;
  assignedToName: string;
  assignedByName: string;
  priority: 'Normal' | 'High';
  status: DepartmentTaskStatus;
  relatedModule?: ModuleId;
  verificationNotes?: string;
  linkedRecordId?: string;
  linkedRecordLabel?: string;
  proofAttachmentName?: string;
  proofAttachmentUrl?: string;
  submittedForVerificationAt?: string;
  submittedByName?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  headReturnReason?: string;
  returnedByName?: string;
  returnedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratedReport {
  id: string;
  reportType:
    | 'Incident Report'
    | 'Evacuation Report'
    | 'Relief Distribution Report'
    | 'Community & Intake Report'
    | 'System & Security Report'
    | 'Consolidated Situation Report';
  department: DepartmentId;
  title: string;
  summary: string;
  rowCount: number;
  generatedByName: string;
  generatedByRole: StaffRole;
  approvalStatus: 'Pending Approval' | 'Approved' | 'Rejected';
  approvedByName?: string;
  approvedAt?: string;
  rejectedByName?: string;
  rejectedAt?: string;
  createdAt: string;
}

export type ExecutiveRequestPriority = 'Critical' | 'High' | 'Normal';
export type ExecutiveRequestStatus =
  | 'Pending Executive Review'
  | 'Approved'
  | 'Rejected'
  | 'Returned for Revision';

export type ExecutiveRequestCategory =
  | 'Major Disaster Response'
  | 'Major Resource Allocation'
  | 'Critical Public Advisory'
  | 'Interdepartmental Request'
  | 'Major Operational Plan'
  | 'Consolidated Organizational Report';

export interface SupportingDocumentRef {
  id: string;
  title: string;
  docType: 'Report' | 'Alert' | 'Inventory' | 'Operational Plan' | 'System Audit';
  summary: string;
  referenceMeta?: string;
}

export interface ExecutiveRequest {
  id: string;
  title: string;
  category: ExecutiveRequestCategory;
  department: DepartmentId;
  submittedById?: string;
  submittedByName: string;
  submittedByRole: string;
  priority: ExecutiveRequestPriority;
  status: ExecutiveRequestStatus;
  description: string;
  reasonForApproval: string;
  departmentHeadRecommendation: string;
  supportingDocuments: SupportingDocumentRef[];
  linkedEntityType?: 'public_alert' | 'relief_distribution' | 'generated_report' | 'incident';
  linkedEntityId?: string;
  decisionByName?: string;
  decisionAt?: string;
  decisionNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TrackingTimelineEntry {
  timestamp: string;
  status: IncidentStatus;
  note: string;
  author: string;
}

export interface DisasterIncident {
  id: string;
  trackingCode: string;
  receiptCode?: string;
  title: string;
  areaId: string;
  areaName: string;
  municipality: Municipality;
  category: IncidentCategory;
  alertLevel: AlertLevel;
  status: IncidentStatus;
  verifiedByStaff: boolean;
  intakeStatus?: 'Pending' | 'Approved' | 'Rejected';
  intakeStage?: 'Pending Intake Approval' | 'Approved · DMAD' | 'Rejected Intake' | string;
  intakeReviewedBy?: string;
  intakeReviewedAt?: string;
  rejectionReason?: string;
  executiveSignedOff?: boolean;
  executiveSignedOffBy?: string;
  executiveSignedOffAt?: string;
  source?: 'citizen' | 'staff';
  deviceId?: string;
  assignedTeam: string;
  updateSharedWithReporter: string;
  reporterName: string;
  reporterFirstName?: string;
  reporterMiddleName?: string;
  reporterLastName?: string;
  reporterGender?: string;
  reporterEmail?: string;
  reporterPhone: string;
  description: string;
  details?: string;
  severity?: string;
  lat: number;
  lng: number;
  coords?: { lat: number; lng: number };
  reporter?: {
    firstName?: string;
    middleName?: string;
    lastName?: string;
    fullName?: string;
    gender?: string;
    email?: string;
    phone?: string;
  };
  photoUrl?: string;
  timeline: TrackingTimelineEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface DeletedIncidentRecord {
  id: string;
  originalIncidentId: string;
  trackingCode: string;
  receiptCode?: string;
  title: string;
  areaId: string;
  areaName: string;
  municipality: Municipality;
  category: IncidentCategory;
  alertLevel: AlertLevel;
  status: IncidentStatus;
  intakeStatus?: 'Pending' | 'Approved' | 'Rejected';
  intakeStage?: string;
  verifiedByStaff: boolean;
  executiveSignedOff?: boolean;
  executiveSignedOffBy?: string;
  executiveSignedOffAt?: string;
  assignedTeam: string;
  reporterName?: string;
  source?: 'citizen' | 'staff';
  deletedAt: string;
  deletedBy: string;
  deletedById?: string;
  deletedByName?: string;
  deletedByRole?: string;
  deletedByDepartment?: DepartmentId;
  deletionReason: string;
  sourceView: string;
  snapshot: DisasterIncident;
}

export interface FloodStation {
  id: string;
  stationName: string;
  areaId: string;
  areaName: string;
  municipality: Municipality;
  waterLevelFt: number;
  watchThresholdFt: number;
  warningThresholdFt: number;
  severeThresholdFt: number;
  alertLevel: AlertLevel;
  readingSource: 'Sensor' | 'Manual';
  measurementType: 'Surface depth' | 'River gauge' | 'Creek level' | 'Drainage sensor';
  installationVerified: boolean;
  observationTime: string;
  lat: number;
  lng: number;
  photoUrl?: string;
  updatedAt: string;
}

export interface RegistrationRequest {
  id: string;
  fullName: string;
  age: number;
  municipality: Municipality;
  barangay: string;
  homeAddress: string;
  phone: string;
  householdLabel: string;
  supportNeeds: string;
  medicalCondition: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  reviewStatus: 'Pending' | 'Approved' | 'Declined';
  staffAssignedAreaId: string;
  linkedHouseholdId?: string;
  linkedResidentId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Household {
  id: string;
  householdLabel: string;
  municipality: Municipality;
  barangay: string;
  address: string;
  contactName: string;
  contactPhone: string;
  linkedAffectedAreaId: string;
  linkedAffectedAreaName: string;
  householdAffected: boolean;
  privateNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Resident {
  id: string;
  fullName: string;
  householdId: string;
  householdLabel: string;
  municipality: Municipality;
  age: number;
  phone: string;
  supportNeeds: string;
  medicalCondition: string;
  status: 'Affected' | 'Assisted' | 'Safe';
  createdAt: string;
  updatedAt: string;
}

export interface Evacuee {
  id: string;
  residentId: string;
  residentName: string;
  householdLabel: string;
  evacuationCenterId: string;
  evacuationCenterName: string;
  municipality: Municipality;
  status: 'Checked in' | 'Transferred' | 'Returned home';
  notes: string;
  lastUpdate: string;
  createdAt: string;
}

export type ShelterArchetype =
  | 'covered-court'
  | 'sports-coliseum'
  | 'civic-complex'
  | 'school-campus'
  | 'waterfront-elevated';

export type ShelterTerrain =
  | 'coastal'
  | 'lakeside'
  | 'riverfront'
  | 'urban'
  | 'inland';

export type ShelterPhotoSlot = 'exterior' | 'sleeping' | 'medical' | 'utility';

export type ShelterCustomPhotos = Partial<Record<ShelterPhotoSlot, string>>;

export interface EvacuationCenter {
  id: string;
  centerName: string;
  municipality: Municipality;
  linkedAffectedAreaId: string;
  address: string;
  capacity: number;
  checkedIn: number;
  status: 'Open' | 'Standby' | 'Full' | 'Closed';
  archetype?: ShelterArchetype;
  terrain?: ShelterTerrain;
  roofColor?: string;
  accentColor?: string;
  facilities: string;
  contactPhone: string;
  verifiedByStaff: boolean;
  lat: number;
  lng: number;
  photoUrl?: string;
  customPhotos?: ShelterCustomPhotos;
  updatedAt: string;
}

export interface AffectedArea {
  id: string;
  areaName: string;
  municipality: Municipality;
  alertLevel: AlertLevel;
  reportedSurfaceDepthFt: number;
  status: 'Monitoring' | 'Affected' | 'Cleared';
  publicAdvisory: string;
  locationVerifiedByStaff: boolean;
  lat: number;
  lng: number;
  photoUrl?: string;
  updatedAt: string;
}

export type VehicleAccess = 'Open' | 'Restricted' | 'Closed' | 'Unverified';

export interface RoadCondition {
  id: string;
  roadName: string;
  municipality: Municipality;
  roadStatus: 'Open' | 'Watch' | 'Closed';
  reportedDepthFt: number;
  carAccess: VehicleAccess;
  motorcycleAccess: VehicleAccess;
  travelAdvisory: string;
  published: boolean;
  lat: number;
  lng: number;
  photoUrl?: string;
  updatedAt: string;
}

export interface PublicAlert {
  id: string;
  alertTitle: string;
  areaId: string;
  areaName: string;
  municipality: Municipality;
  alertLevel: AlertLevel;
  alertType: 'Flood' | 'Typhoon' | 'Volcanic' | 'Earthquake' | 'Road' | 'General';
  publicMessage: string;
  guidance: string;
  publishToPublicDashboard: boolean;
  approvalStatus?: 'Pending Head Review' | 'Approved';
  createdAt: string;
  updatedAt: string;
}

export interface CommunityUpdate {
  id: string;
  postTitle: string;
  municipality: Municipality;
  barangay: string;
  landmark: string;
  updateType: 'Flood' | 'Shelter Update' | 'Road Update' | 'Relief Ops' | 'Volcanic' | 'Weather Advisory';
  authorUnit: string;
  summary: string;
  photoCaption: string;
  photoUrl?: string;
  publicPost: boolean;
  publicationStatus: 'Draft' | 'Published' | 'Archived';
  approvalStatus?: 'Pending Head Review' | 'Approved';
  photoPrivacyConfirmed: boolean;
  lat?: number;
  lng?: number;
  linkedCenterId?: string;
  lastUpdate: string;
  createdAt: string;
}

export interface ReliefItem {
  id: string;
  itemName: string;
  category: 'Food' | 'Essentials' | 'Medical' | 'Water';
  unitsInStock: number;
  unit: string;
  lowStockThreshold: number;
  storageLocation: string;
  expiryDate: string;
  stockCondition: 'Good' | 'Near Expiry' | 'Damaged' | 'Quarantined';
  updatedAt: string;
}

export interface IncomingSupply {
  id: string;
  reliefItemId: string;
  reliefItemName: string;
  receivedQuantity: number;
  donorSource: string;
  receivedDate: string;
  receiptNotes: string;
  municipality: Municipality;
  createdAt: string;
}

export interface ReliefDistribution {
  id: string;
  reliefItemId: string;
  reliefItemName: string;
  quantity: number;
  recipientType: 'Evacuation Center' | 'Household';
  evacuationCenterId?: string;
  evacuationCenterName?: string;
  householdId?: string;
  householdLabel?: string;
  municipality: Municipality;
  status: 'Pending' | 'Dispatched' | 'Delivered' | 'Cancelled';
  approvalStatus?: 'Pending Head Approval' | 'Approved';
  stockDeducted: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Hotline {
  id: string;
  serviceName: string;
  serviceCoverage: Municipality | 'All Batangas';
  phoneNumber: string;
  category: 'Emergency' | 'Rescue' | 'Fire' | 'Police' | 'Medical' | 'Utility';
  hours: string;
  is24x7Confirmed: boolean;
  contactActive: boolean;
  officeAddress: string;
  officialSourceUrl: string;
  updatedAt: string;
}

export type NotificationTargetDepartment = CoreDepartmentId | 'ORG-WIDE' | (string & {});

export interface StaffNotification {
  id: string;
  title: string;
  message: string;
  priority: 'Normal' | 'High' | 'Moderate' | 'Severe';
  status: 'Unread' | 'Read';
  isRead?: boolean;
  category: string;
  municipality: Municipality | 'All Batangas';
  targetDepartment: NotificationTargetDepartment;
  targetDept?: NotificationTargetDepartment;
  department?: NotificationTargetDepartment;
  visibleDepartments?: DepartmentId[];
  trackingCode?: string;
  receiptCode?: string;
  incidentId?: string;
  createdAt?: string;
  timestamp?: string;
  lastUpdate: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: StaffRole;
  department?: DepartmentId;
  module: string;
  action:
    | 'Created'
    | 'Updated'
    | 'Deleted'
    | 'Exported CSV'
    | 'Signed In'
    | 'Signed Out'
    | 'Approved'
    | 'Approved Intake'
    | 'Rejected'
    | 'Rejected Intake'
    | 'Returned for Revision'
    | 'Verified'
    | 'Task Assigned'
    | 'Generated Report'
    | 'Dispatched';
  recordTitle: string;
  summary: string;
  previousValues?: Record<string, unknown>;
  currentValues?: Record<string, unknown>;
}

export type OfflineOutboxKind =
  | 'citizen_incident'
  | 'citizen_roadblock'
  | 'citizen_registration'
  | 'staff_incident'
  | 'staff_flood'
  | 'staff_area'
  | 'staff_road'
  | 'staff_evacuee';

export interface OfflineOutboxItem {
  id: string;
  kind: OfflineOutboxKind;
  trackingCode?: string;
  title: string;
  summary: string;
  municipality: Municipality | string;
  department: DepartmentId;
  authorName: string;
  authorRole: string;
  status: 'Queued Locally (Waiting for Signal)';
  createdAt: string;
  payload: Record<string, unknown>;
}

export interface OfflineCacheSnapshot {
  lastSyncedAt: string;
  evacuationCenters: EvacuationCenter[];
  center3DConfigs: {
    id: string;
    centerName: string;
    municipality: Municipality;
    archetype?: ShelterArchetype;
    terrain?: ShelterTerrain;
    roofColor?: string;
    accentColor?: string;
  }[];
  municipalAdvisories: PublicAlert[];
  affectedAreas: AffectedArea[];
  floodStations: FloodStation[];
  roads: RoadCondition[];
}
