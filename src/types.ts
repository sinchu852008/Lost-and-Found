export type UserRole = 'student' | 'faculty' | 'admin';

export type ItemType = 'Lost' | 'Found';
export type ItemStatus = 'Open' | 'Matched' | 'Claim Pending' | 'Recovered' | 'Flagged';
export type ClaimStatus = 'Pending' | 'Approved' | 'Rejected';

export interface UserProfile {
  uid: string;
  displayName: string;
  collegeId?: string;
  department?: string;
  role: UserRole;
  photoUrl?: string;
  createdAt: any;
  updatedAt: any;
}

export interface UserPrivateContact {
  email: string;
  phone?: string;
  preferredContact: 'email' | 'in-app';
  updatedAt: any;
}

export interface ItemReport {
  id: string;
  ownerId: string;
  ownerName: string;
  itemName: string;
  category: string;
  description: string;
  itemType: ItemType;
  location: string;
  incidentDate: string;
  incidentTime?: string;
  condition?: string;
  color?: string;
  distinguishingFeatures?: string;
  imageUrl?: string;
  status: ItemStatus;
  qrCodeValue?: string;
  createdAt: any;
  updatedAt: any;
}

export interface ClaimRequest {
  id: string;
  itemId: string;
  itemName: string;
  itemOwnerId: string;
  claimantId: string;
  claimantName: string;
  claimantEmail?: string;
  proofDescription: string;
  identificationDetails?: string;
  status: ClaimStatus;
  adminRemarks?: string;
  decisionScore?: number;
  decisionSummary?: string;
  createdAt: any;
  updatedAt: any;
}

export interface ItemMatch {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostOwnerId: string;
  foundOwnerId: string;
  lostItemName?: string;
  foundItemName?: string;
  foundLocation?: string;
  foundDate?: string;
  foundImageUrl?: string;
  matchScore: number;
  matchReason?: string;
  status: 'Suggested' | 'Reviewed' | 'Dismissed';
  createdAt: any;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'match' | 'claim' | 'status' | 'system';
  relatedItemId?: string;
  isRead: boolean;
  createdAt: any;
}

export interface CategoryDoc {
  id: string;
  name: string;
  description?: string;
  createdAt: any;
}

export interface ItemFlag {
  id: string;
  itemId: string;
  itemName: string;
  reporterId: string;
  reason: string;
  status: 'Open' | 'Resolved';
  createdAt: any;
}

export type AppPage =
  | 'home'
  | 'browse'
  | 'dashboard'
  | 'report-lost'
  | 'report-found'
  | 'item-detail'
  | 'claims'
  | 'admin'
  | 'poster'
  | 'workspace'
  | 'profile'
  | 'help';

export interface CampusZone {
  id: string;
  name: string;
  shortLabel: string;
  x: number;
  y: number;
  w: number;
  h: number;
  description: string;
}
