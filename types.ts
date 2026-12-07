export enum RiskLevel {
  LOW = "Low",
  MODERATE = "Moderate",
  HIGH = "High",
  CRITICAL = "Critical",
}

export interface UserProfile {
  id: string;
  name: string;
  role: "Self" | "Parent" | "Child" | "Partner" | "Other";
  color: string;
  birthYear?: number;
  weight?: number; // kg
  height?: number; // cm
  gender?: "Male" | "Female";
}

export interface Medication {
  name: string;
  purpose: string;
  sideEffects: string;
  warnings: string;
  rationale?: string; // Why was this likely prescribed?
  alternatives?: string; // Common alternatives
}

export interface RiskScore {
  category: string; // e.g., "Infection Risk", "Cardiovascular Health", "Kidney Function"
  score: number; // 0-100
  status: "Normal" | "Elevated" | "High" | "Critical";
}

export interface TermDefinition {
  term: string;
  definition: string;
}

export interface AnalysisResponse {
  riskLevel: RiskLevel;
  urgency: string;
  summary: string;
  possibleConditions: string[];
  recommendations: string[];
  doctorSummary: string;
  disclaimer: string;
  // New Fields for Advanced Features
  medications: Medication[];
  interactions: string[]; // Drug-drug or Drug-condition interactions
  riskScores: RiskScore[];
  glossary: TermDefinition[];
  // Emergency Mode
  emergencyInstructions?: string[];
  // New Cards Layout Fields
  labAnalysis?: string; // Specific interpretation of lab values
  labPredictions?: string[]; // Prediction of trends or future risks
  suggestedFollowUpTests?: string[]; // Specific labs to check next
  followUpQuestions?: string[]; // Suggested follow-up questions
  historicalComparison?: string; // How current symptoms relate to past history
}

export interface MediaFile {
  mimeType: string;
  data: string; // Base64 encoded data
  previewUrl?: string; // For UI display
  name: string;
}

export interface ConditionDetails {
  name: string;
  overview: string;
  symptoms: string[];
  causes: string[];
  diagnosis: string;
  treatment: string[];
  prevention: string[];
}

export interface AttachmentMeta {
  name: string;
  mimeType: string;
  size?: number;
}

export interface ChatMessage {
  id: string;
  profileId: string;
  analysisId?: string;
  role: "user" | "assistant";
  content: string;
  attachments?: AttachmentMeta[];
  createdAt: string;
}

export interface KnowledgeSearchItem {
  id: string;
  profileId?: string;
  query: string;
  language: string;
  details: ConditionDetails;
  createdAt: string;
}

export type ActiveTab = "triage" | "knowledge" | "history";

export interface AppSettings {
  activeProfileId: string;
  languageCode: string;
  isElderMode: boolean;
  hasVisited: boolean;
  activeTab: ActiveTab;
  lastAnalysisId: string | null;
  lastKnowledgeSearchId: string | null;
  draftInputText: string;
}

export interface BootstrapData {
  profiles: UserProfile[];
  settings: AppSettings;
  lastAnalysis: HistoryItem | null;
  lastKnowledgeSearch: KnowledgeSearchItem | null;
}

export interface HistoryItem {
  id: string;
  profileId: string; // Link to family member
  date: string;
  preview: string;
  riskLevel: RiskLevel;
  userPrompt?: string;
  language?: string;
  hadAudio?: boolean;
  attachments?: AttachmentMeta[];
  data: AnalysisResponse;
}
