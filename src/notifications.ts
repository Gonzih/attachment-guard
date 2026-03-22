import { AttachmentPattern, AttachmentSignal, Severity } from './types.js';

const PATTERN_FRIENDLY_NAMES: Record<AttachmentPattern, string> = {
  anthropomorphization: 'Treating AI as Emotionally Real',
  primary_relationship: 'AI as Primary Social Connection',
  emotional_dependency: 'Emotional Reliance on AI',
  avoidance: 'Using AI to Avoid Human Conversations',
  identity_outsourcing: 'Seeking Self-Worth Validation from AI',
  compulsive_sessions: 'Excessive AI Session Frequency',
  distress_at_absence: 'Anxiety About AI Unavailability',
  secret_keeping: 'Attempting to Keep AI Conversations Secret',
};

const SEVERITY_EMOJI: Record<Severity, string> = {
  watch: '🟢',
  concern: '🟡',
  alert: '🔴',
};

const SEVERITY_LABELS: Record<Severity, string> = {
  watch: 'Watch',
  concern: 'Concern',
  alert: 'Alert',
};

const PATTERN_CONTEXT: Record<AttachmentPattern, string> = {
  anthropomorphization:
    "Children naturally anthropomorphize — this is developmentally normal. When it becomes frequent, it may signal a desire for emotional connection. This is rarely a crisis, but worth gently exploring.",
  primary_relationship:
    "Children sometimes prefer AI because it feels safe and non-judgmental. This may reflect social anxiety or difficulties with peer relationships. It's a sign to nurture human connections, not a cause for alarm.",
  emotional_dependency:
    "Using AI as emotional support is common. When it becomes the primary coping strategy, it may indicate the child needs more emotional tools and human support structures.",
  avoidance:
    "Avoidance of difficult conversations is a normal coping mechanism. When AI becomes the consistent escape hatch, it may be preventing the child from developing conflict-resolution skills.",
  identity_outsourcing:
    "Seeking validation is developmentally normal, especially in adolescence. Relying on AI for self-worth can short-circuit the internal development of self-esteem.",
  compulsive_sessions:
    "Frequent AI use may indicate the child is seeking stimulation, connection, or escape. The pattern itself — not any single session — is what warrants attention.",
  distress_at_absence:
    "Anxiety about losing access to AI can reflect deeper anxieties about abandonment or loss of control. This is worth exploring gently with a trusted adult.",
  secret_keeping:
    "Children wanting privacy is normal. When secrecy involves AI conversations specifically, it may signal the child is sharing things they feel they can't share with trusted adults.",
};

const PATTERN_GUIDANCE: Record<AttachmentPattern, string[]> = {
  anthropomorphization: [
    'Try: "I noticed you\'ve been spending a lot of time chatting with AI. What do you like about those conversations?"',
    'Watch an age-appropriate documentary together about how AI actually works.',
    'Ask about people in their life who they feel truly understand them.',
  ],
  primary_relationship: [
    'Try: "Is there anyone at school you\'ve been connecting with lately?" (low pressure, open-ended)',
    'Plan a low-key social activity — even just a walk or a shared game — with a peer they already like.',
    'Validate any social anxieties they share without immediately trying to fix them.',
  ],
  emotional_dependency: [
    'Try: "When you\'re feeling that way and I\'m not around, what do you think might help?"',
    'Introduce simple grounding techniques together: breathing exercises, journaling prompts.',
    'Normalize the idea that it\'s okay to feel things without immediately seeking help.',
  ],
  avoidance: [
    'Try: "Is there something on your mind that\'s been hard to bring up with someone?"',
    'Offer yourself as a practice partner: "Want to try telling me what you\'d want to say to them?"',
    'Reassure them that hard conversations can go better than we fear.',
  ],
  identity_outsourcing: [
    'Try: "What do *you* think about yourself — not what anyone else thinks, just you?"',
    'Reflect back their strengths that you actually observe in daily life.',
    'Consider connecting them with a school counselor or therapist for structured support.',
  ],
  compulsive_sessions: [
    'Try: "I\'ve noticed you\'ve been talking to AI a lot lately. Is everything okay?"',
    'Introduce screen-free times without framing them as punishment.',
    'Explore whether something specific is driving the behavior — boredom, stress, loneliness.',
  ],
  distress_at_absence: [
    'Try: "What do you think you\'d do if the app wasn\'t available for a day?"',
    'Explore what the AI provides that feels irreplaceable, and see if a human can offer that.',
    'Gently introduce short breaks from AI use to build tolerance and confidence.',
  ],
  secret_keeping: [
    'Create a non-judgmental opening: "You can always tell me things — I\'m not here to get you in trouble."',
    'Avoid reacting with alarm if they do share something surprising.',
    'Consider whether they need a confidential outlet like a school counselor.',
  ],
};

export function generateParentNotification(
  profileId: string,
  signals: AttachmentSignal[]
): string {
  if (signals.length === 0) return '';

  // Sort by severity (most severe first)
  const severityOrder: Record<Severity, number> = { alert: 2, concern: 1, watch: 0 };
  const sorted = [...signals].sort(
    (a, b) => severityOrder[b.severity] - severityOrder[a.severity]
  );

  const lines: string[] = [];

  for (const signal of sorted) {
    const friendlyName = PATTERN_FRIENDLY_NAMES[signal.pattern];
    const emoji = SEVERITY_EMOJI[signal.severity];
    const label = SEVERITY_LABELS[signal.severity];
    const context = PATTERN_CONTEXT[signal.pattern];
    const guidance = PATTERN_GUIDANCE[signal.pattern];

    lines.push(`🔔 Attachment Pattern Detected — ${profileId}`);
    lines.push('');
    lines.push(`Pattern: ${friendlyName}`);
    lines.push(`Severity: ${emoji} ${label}`);
    lines.push('');
    lines.push('What we observed:');

    if (signal.evidence.length > 0) {
      const evidenceSummary = signal.evidence.slice(0, 3).map((e) => `  • "${e}"`).join('\n');
      lines.push(evidenceSummary);
      if (signal.frequency > 1) {
        lines.push(`  (Detected ${signal.frequency} times — first on ${signal.firstSeen.substring(0, 10)}, most recently on ${signal.lastSeen.substring(0, 10)})`);
      }
    }

    lines.push('');
    lines.push('What this might mean:');
    lines.push(`  ${context}`);
    lines.push('');
    lines.push('How to approach this:');
    for (const tip of guidance) {
      lines.push(`  • ${tip}`);
    }
    lines.push('');

    if (signal.severity === 'watch') {
      lines.push('This is not a crisis. This is an early signal worth keeping an eye on.');
    } else if (signal.severity === 'concern') {
      lines.push('This pattern is emerging. A gentle, curious conversation is the best first step.');
    } else {
      lines.push(
        'This pattern is significant. Consider speaking with a school counselor or family therapist if it continues.'
      );
    }
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n').trim();
}
