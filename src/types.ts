export type Language = 'fil' | 'en';

export type ChoiceMode = 'TF' | 'AC' | 'AD' | 'AE' | 'AF';

export type FormPreset =
  | 'form20'
  | 'form30'
  | 'form40'
  | 'form50'
  | 'form50q'
  | 'form100'
  | 'custom';

export type PaperSize = 'Short' | 'A4' | 'Long';

export type BubbleSize = 'small' | 'medium' | 'large';

export type TermKey = 'T1' | 'T2' | 'T3';

export type GradeComponent = 'WW' | 'PT' | 'ST1' | 'ST2' | 'TE';

export type TransmutationMode = 'do015_adjusted' | 'none' | 'do8_2015';

export interface Student {
  id: string;
  studentNo: string; // "01".."99"
  name: string;
  lrnOrId?: string;
  is_active?: boolean;
  archived_at?: string;
}

export interface ClassGroup {
  id: string;
  name: string; // e.g. "Grade 6 - Narra"
  schoolName: string;
  subjects: string[];
  students: Student[];
  is_active?: boolean;
  archived_at?: string;
}

export interface TestTypeSplit {
  enabled: boolean;
  mc: number;
  tf: number;
  matching: number;
}

export interface SheetConfig {
  preset: FormPreset;
  choices: ChoiceMode;
  paperSize: PaperSize;
  perPage: 1 | 2 | 4;
  bubbleSize: BubbleSize;
  columns: number; // 0 = auto
  showHeaderInfo: boolean;
}

export interface AnswerKeyEntry {
  item: number;
  answers: string[]; // e.g. ["A"], ["B", "C"], ["T"]
  points: number;
  bonus: boolean;
}

export interface Competency {
  id: string;
  code: string;
  description: string;
  items: number[];
}

export interface ScannedItemResult {
  item: number;
  selected: string[]; // detected bubble(s)
  status: 'ok' | 'blank' | 'review'; // "Titingnan" when ambiguous/double-shaded
  manualOverride?: string[]; // teacher override
  fillRatios?: Record<string, number>;
}

export interface ScannedPaper {
  id: string;
  examId: string;
  studentNo: string; // "01".."99" or ""
  set: 'A' | 'B' | 'C' | 'D';
  scannedAt: string;
  imageDataUrl?: string;
  items: ScannedItemResult[];
  // Computed fields (recomputed on regrade):
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  needsReviewCount: number;
  is_active?: boolean;
  archived_at?: string;
}

export interface Exam {
  id: string;
  title: string;
  classId: string;
  subject: string;
  date: string;
  term: TermKey;
  component: GradeComponent;
  itemCount: number;
  testType: TestTypeSplit;
  sheet: SheetConfig;
  passingRate: number; // default 75
  keysBySet: Record<'A' | 'B' | 'C' | 'D', AnswerKeyEntry[]>;
  activeSetCount: number; // 1..4
  competencies: Competency[];
  preparedBy?: string;
  notedBy?: string;
  is_active?: boolean;
  archived_at?: string;
}

export interface ManualActivity {
  id: string;
  classId: string;
  subject: string;
  term: TermKey;
  component: GradeComponent;
  title: string;
  date: string;
  hps: number; // Highest Possible Score
  scores: Record<string, number | null>; // studentId -> score
  is_active?: boolean;
  archived_at?: string;
}

export interface SubjectGradeConfig {
  wwWeight: number; // e.g. 20
  ptWeight: number; // e.g. 50
  exWeight: number; // e.g. 30
  st1Split: number; // e.g. 30
  st2Split: number; // e.g. 30
  teSplit: number; // e.g. 40
  transmutation: TransmutationMode;
}

export interface AppSettings {
  schoolName: string;
  teacherName: string;
  schoolHeadName: string;
  language: Language;
  pinEnabled: boolean;
  pinHash: string;
  recoveryCode: string;
  storageMode?: 'local' | 'drive' | 'school';
  storageSetupComplete?: boolean;
  schoolServerUrl?: string;
  googleClientId?: string;
  lastSyncedAt?: string;
}

export interface AppState {
  classes: ClassGroup[];
  exams: Exam[];
  papers: ScannedPaper[];
  activities: ManualActivity[];
  subjectConfigs: Record<string, SubjectGradeConfig>; // key: `${classId}::${subject}`
  settings: AppSettings;
}
