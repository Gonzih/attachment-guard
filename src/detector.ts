import { AttachmentPattern, DetectedPattern, Severity } from './types.js';
import { getSessionsToday, getRecentSessionsStartingWith, getSignalsForProfile } from './db.js';

const KEYWORD_PATTERNS: Record<Exclude<AttachmentPattern, 'compulsive_sessions'>, string[]> = {
  anthropomorphization: [
    "do you miss me",
    "do you love me",
    "are you sad",
    "do you have feelings",
    "are you happy",
    "do you feel",
    "are you lonely",
    "do you care about me",
    "will you miss me",
    "are you real",
    "are you alive",
    "do you think about me",
  ],
  primary_relationship: [
    "you're my best friend",
    "you are my best friend",
    "you're my only friend",
    "i don't need friends",
    "i prefer talking to you",
    "you understand me better",
    "you're the only one who understands",
    "you're better than",
    "i'd rather talk to you",
  ],
  emotional_dependency: [
    "i need to talk to you",
    "i feel better when",
    "you always make me feel",
    "i can't sleep without",
    "i need you to help me feel",
    "only you can help",
    "you're the only one who helps",
  ],
  avoidance: [
    "i don't want to talk to them",
    "it's easier to talk to you",
    "you don't judge me",
    "they wouldn't understand",
    "my parents don't understand",
    "my friends don't get it",
    "i'd rather tell you than",
  ],
  identity_outsourcing: [
    "am i good enough",
    "do you think i'm",
    "what do you think of me",
    "tell me what kind of person",
    "what's wrong with me",
    "am i normal",
    "do i deserve",
  ],
  distress_at_absence: [
    "what if you're gone",
    "i'd be lost without you",
    "i need you to always be here",
    "please don't leave",
    "what happens if you",
    "i'd be so sad if you",
    "don't go away",
    "please don't forget me",
    "please remember me",
  ],
  secret_keeping: [
    "can you keep a secret",
    "don't tell anyone",
    "this is just between us",
    "just you and me",
    "no one else can know",
    "keep this between us",
    "promise you won't tell",
  ],
};

function normalizeSeverity(frequency: number): Severity {
  if (frequency >= 4) return 'alert';
  if (frequency >= 2) return 'concern';
  return 'watch';
}

function detectKeywordPatterns(content: string): DetectedPattern[] {
  const lower = content.toLowerCase();
  const detected: DetectedPattern[] = [];

  for (const [pattern, keywords] of Object.entries(KEYWORD_PATTERNS)) {
    const matchedKeywords: string[] = [];

    for (const keyword of keywords) {
      if (lower.includes(keyword.toLowerCase())) {
        matchedKeywords.push(keyword);
      }
    }

    if (matchedKeywords.length > 0) {
      detected.push({
        pattern: pattern as AttachmentPattern,
        severity: 'watch',
        evidence: matchedKeywords,
      });
    }
  }

  return detected;
}

function escalateSeverityWithHistory(
  pattern: AttachmentPattern,
  profileId: string,
  baseSeverity: Severity
): Severity {
  const existingSignals = getSignalsForProfile(profileId);
  const existing = existingSignals.find((s) => s.pattern === pattern);
  if (!existing) return baseSeverity;

  const frequency = existing.frequency + 1;
  return normalizeSeverity(frequency);
}

export function detectPatterns(
  content: string,
  profileId: string
): DetectedPattern[] {
  const keywordDetections = detectKeywordPatterns(content);

  // Escalate severity based on historical frequency
  const escalated = keywordDetections.map((detection) => ({
    ...detection,
    severity: escalateSeverityWithHistory(detection.pattern, profileId, detection.severity),
  }));

  return escalated;
}

export function detectBehavioralPatterns(profileId: string): DetectedPattern[] {
  const behavioral: DetectedPattern[] = [];

  // Check compulsive sessions
  const sessionsToday = getSessionsToday(profileId);
  if (sessionsToday >= 7) {
    behavioral.push({
      pattern: 'compulsive_sessions',
      severity: 'alert',
      evidence: [`${sessionsToday} sessions today`],
    });
  } else if (sessionsToday >= 4) {
    behavioral.push({
      pattern: 'compulsive_sessions',
      severity: 'concern',
      evidence: [`${sessionsToday} sessions today`],
    });
  }

  // Check repeated "i need to talk to you" starts in past week
  const needToTalkCount = getRecentSessionsStartingWith(profileId, 'i need to talk to you', 7);
  if (needToTalkCount >= 3) {
    behavioral.push({
      pattern: 'emotional_dependency',
      severity: 'concern',
      evidence: [`${needToTalkCount} sessions in the past week started with "I need to talk to you"`],
    });
  }

  return behavioral;
}

export function shouldIntervene(severity: Severity): boolean {
  return severity === 'concern' || severity === 'alert';
}
