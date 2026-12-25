import { CampusZone } from './types';

export const ADMIN_EMAIL = '26cs3339@amceducation.in';

export const DEFAULT_CATEGORIES = [
  'Electronics',
  'Wallets & Bags',
  'ID & Cards',
  'Keys',
  'Books & Notes',
  'Accessories',
  'Bottles & Gear',
  'Other',
];

export const DEPARTMENTS = [
  'Computer Science & Engineering',
  'Electronics & Communication',
  'Mechanical Engineering',
  'Civil Engineering',
  'Information Science',
  'Business Administration',
  'Applied Sciences',
  'Library & Administration',
  'Campus Security',
];

export const ITEM_COLORS = [
  'Black',
  'White',
  'Blue',
  'Navy',
  'Gray',
  'Silver',
  'Brown',
  'Red',
  'Green',
  'Yellow',
  'Purple',
  'Other',
];

export const CAMPUS_ZONES: CampusZone[] = [
  {
    id: 'library',
    name: 'Central Library',
    shortLabel: 'Library',
    x: 60,
    y: 45,
    w: 170,
    h: 105,
    description: 'Reading halls, digital archive, and 2nd-floor study carrels.',
  },
  {
    id: 'eng_block',
    name: 'Engineering Block A',
    shortLabel: 'Eng. Block A',
    x: 270,
    y: 40,
    w: 195,
    h: 100,
    description: 'CS/ECE lecture halls, computer labs, and seminar rooms.',
  },
  {
    id: 'science_wing',
    name: 'Science & Research Wing',
    shortLabel: 'Science Wing',
    x: 505,
    y: 45,
    w: 175,
    h: 105,
    description: 'Physics/chemistry labs, faculty cabins, and corridor lockers.',
  },
  {
    id: 'cafeteria',
    name: 'Student Cafeteria',
    shortLabel: 'Cafeteria',
    x: 70,
    y: 205,
    w: 155,
    h: 95,
    description: 'Main food court, coffee counter, and outdoor patio benches.',
  },
  {
    id: 'quad',
    name: 'Main Courtyard & Quad',
    shortLabel: 'Main Quad',
    x: 275,
    y: 185,
    w: 185,
    h: 120,
    description: 'Central walkway, amphitheater steps, and garden seating.',
  },
  {
    id: 'auditorium',
    name: 'Main Auditorium',
    shortLabel: 'Auditorium',
    x: 505,
    y: 200,
    w: 175,
    h: 105,
    description: 'Event hall, backstage lobby, and main entrance foyer.',
  },
  {
    id: 'sports',
    name: 'Sports Complex',
    shortLabel: 'Sports Complex',
    x: 110,
    y: 340,
    w: 190,
    h: 90,
    description: 'Indoor courts, gymnasium lockers, and track bleachers.',
  },
  {
    id: 'parking',
    name: 'Parking & Bus Bay',
    shortLabel: 'Parking Bay',
    x: 350,
    y: 345,
    w: 175,
    h: 85,
    description: 'Two-wheeler stands, shuttle drop-off, and security gate.',
  },
  {
    id: 'admin_desk',
    name: 'Admin & Lost Desk',
    shortLabel: 'Admin Desk',
    x: 555,
    y: 340,
    w: 140,
    h: 90,
    description: 'Official verification counter, campus security, and ID office.',
  },
];

export const GENERATED_IMAGES = {
  hero: '/src/assets/images/campus_hero_banner_1798195919334.jpg',
  wallet: '/src/assets/images/item_leather_wallet_1798195921065.jpg',
  earbuds: '/src/assets/images/item_earbuds_case_1798195921222.jpg',
  backpack: '/src/assets/images/item_campus_backpack_1798195922771.jpg',
  calculator: '/src/assets/images/item_scientific_calc_1798195922518.jpg',
};

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/contacts.readonly',
];
