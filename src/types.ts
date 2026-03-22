export type AttachmentPattern =
  | 'anthropomorphization'
  | 'primary_relationship'
  | 'emotional_dependency'
  | 'avoidance'
  | 'identity_outsourcing'
  | 'compulsive_sessions'
  | 'distress_at_absence'
  | 'secret_keeping';

export type Severity = 'watch' | 'concern' | 'alert';

export interface AttachmentSignal {
  pattern: AttachmentPattern;
  severity: Severity;
  evidence: string[];
  firstSeen: string;
  lastSeen: string;
  frequency: number;
  interventionGiven?: string;
}

export interface SessionStats {
  sessionsToday: number;
  totalSessions: number;
  avgDurationMins: number;
  weeklyPattern: string;
}

export interface DetectedPattern {
  pattern: AttachmentPattern;
  severity: Severity;
  evidence: string[];
}

export interface InterventionResponse {
  response: string;
  reframingStrategy: string;
}
