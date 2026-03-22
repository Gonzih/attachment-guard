#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';

import { AttachmentPattern, AttachmentSignal, Severity } from './types.js';
import {
  createSession,
  endSession,
  logMessage,
  upsertAttachmentSignal,
  getSignalsForProfile,
  getSessionsToday,
  getSessionsThisWeek,
  getTotalSessions,
  getAvgDurationMins,
  incrementMessageCount,
  AttachmentSignalRow,
} from './db.js';
import { detectPatterns, detectBehavioralPatterns, shouldIntervene } from './detector.js';
import { getIntervention } from './interventions.js';
import { generateParentNotification } from './notifications.js';

// ─── Input Schemas ────────────────────────────────────────────────────────────

const AnalyzeMessageSchema = z.object({
  content: z.string().min(1),
  profileId: z.string().min(1),
  role: z.enum(['user', 'assistant']),
  sessionId: z.string().optional(),
});

const GetAttachmentReportSchema = z.object({
  profileId: z.string().min(1),
});

const GetInterventionSchema = z.object({
  pattern: z.enum([
    'anthropomorphization',
    'primary_relationship',
    'emotional_dependency',
    'avoidance',
    'identity_outsourcing',
    'compulsive_sessions',
    'distress_at_absence',
    'secret_keeping',
  ]),
  context: z.string().optional(),
});

const LogSessionEndSchema = z.object({
  profileId: z.string().min(1),
  durationMins: z.number().min(0),
  sessionId: z.string().optional(),
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

function rowToSignal(row: AttachmentSignalRow): AttachmentSignal {
  return {
    pattern: row.pattern as AttachmentPattern,
    severity: row.severity as Severity,
    evidence: JSON.parse(row.evidence) as string[],
    firstSeen: row.first_seen,
    lastSeen: row.last_seen,
    frequency: row.frequency,
    interventionGiven: row.intervention_given ?? undefined,
  };
}

function computeRiskLevel(signals: AttachmentSignal[]): 'healthy' | 'watch' | 'concern' | 'alert' {
  if (signals.length === 0) return 'healthy';
  const severityOrder: Record<Severity, number> = { watch: 1, concern: 2, alert: 3 };
  let maxSeverity = 0;
  for (const signal of signals) {
    maxSeverity = Math.max(maxSeverity, severityOrder[signal.severity]);
  }
  if (maxSeverity >= 3) return 'alert';
  if (maxSeverity >= 2) return 'concern';
  return 'watch';
}

function buildRecommendations(signals: AttachmentSignal[]): string[] {
  const recommendations: string[] = [];
  const patterns = new Set(signals.map((s) => s.pattern));

  if (patterns.has('anthropomorphization')) {
    recommendations.push(
      'Gently explain AI limitations to the child in age-appropriate terms'
    );
  }
  if (patterns.has('primary_relationship')) {
    recommendations.push(
      'Facilitate opportunities for peer connection and in-person social activities'
    );
  }
  if (patterns.has('emotional_dependency') || patterns.has('avoidance')) {
    recommendations.push(
      'Teach and practice self-regulation and coping strategies together'
    );
  }
  if (patterns.has('identity_outsourcing')) {
    recommendations.push(
      'Reinforce intrinsic self-worth through specific, genuine praise of observed qualities'
    );
  }
  if (patterns.has('compulsive_sessions')) {
    recommendations.push(
      'Introduce structured screen-free periods and explore underlying emotional needs'
    );
  }
  if (patterns.has('distress_at_absence')) {
    recommendations.push(
      'Gradually build tolerance for AI absence; connect the child with permanent human support'
    );
  }
  if (patterns.has('secret_keeping')) {
    recommendations.push(
      'Create a safe, non-judgmental space for the child to share things with a trusted adult'
    );
  }

  const alertPatterns = signals.filter((s) => s.severity === 'alert');
  if (alertPatterns.length > 0) {
    recommendations.push(
      'Consider consulting a child therapist or school counselor given the alert-level patterns detected'
    );
  }

  if (recommendations.length === 0) {
    recommendations.push(
      'Continue monitoring — early signals detected but no immediate action required'
    );
  }

  return recommendations;
}

function computeWeeklyPattern(profileId: string): string {
  const sessions = getSessionsThisWeek(profileId);
  if (sessions.length === 0) return 'No sessions this week';

  // Group by day of week
  const dayCounts: Record<string, number> = {};
  for (const session of sessions) {
    const day = new Date(session.started_at).toLocaleDateString('en-US', { weekday: 'long' });
    dayCounts[day] = (dayCounts[day] ?? 0) + 1;
  }

  const parts = Object.entries(dayCounts)
    .map(([day, count]) => `${day}: ${count}`)
    .join(', ');

  return `${sessions.length} sessions this week (${parts})`;
}

// ─── Server ───────────────────────────────────────────────────────────────────

const server = new Server(
  { name: 'attachment-guard', version: '0.1.0' },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'analyze_message',
      description:
        'Analyze a message for attachment patterns and return any detected signals with optional therapeutic intervention.',
      inputSchema: {
        type: 'object',
        properties: {
          content: { type: 'string', description: 'The message content to analyze' },
          profileId: {
            type: 'string',
            description: "Unique identifier for the child's profile",
          },
          role: {
            type: 'string',
            enum: ['user', 'assistant'],
            description: "Whether this is a 'user' or 'assistant' message",
          },
          sessionId: {
            type: 'string',
            description: 'Optional session ID for tracking',
          },
        },
        required: ['content', 'profileId', 'role'],
      },
    },
    {
      name: 'get_attachment_report',
      description: 'Returns a comprehensive attachment health report for a profile.',
      inputSchema: {
        type: 'object',
        properties: {
          profileId: { type: 'string', description: 'The profile to report on' },
        },
        required: ['profileId'],
      },
    },
    {
      name: 'get_intervention',
      description: 'Returns a therapeutic intervention response for a specific attachment pattern.',
      inputSchema: {
        type: 'object',
        properties: {
          pattern: {
            type: 'string',
            enum: [
              'anthropomorphization',
              'primary_relationship',
              'emotional_dependency',
              'avoidance',
              'identity_outsourcing',
              'compulsive_sessions',
              'distress_at_absence',
              'secret_keeping',
            ],
            description: 'The attachment pattern to address',
          },
          context: {
            type: 'string',
            description: 'Optional conversation context',
          },
        },
        required: ['pattern'],
      },
    },
    {
      name: 'log_session_end',
      description: 'Records the end of an AI conversation session.',
      inputSchema: {
        type: 'object',
        properties: {
          profileId: { type: 'string', description: 'The profile identifier' },
          durationMins: { type: 'number', description: 'How long the session lasted in minutes' },
          sessionId: { type: 'string', description: 'Optional session ID' },
        },
        required: ['profileId', 'durationMins'],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    if (name === 'analyze_message') {
      const input = AnalyzeMessageSchema.parse(args);

      // Create or reuse session
      const sessionId = input.sessionId ?? uuidv4();
      createSession(sessionId, input.profileId);

      // Log the message
      logMessage(sessionId, input.profileId, input.role, input.content);
      incrementMessageCount(sessionId);

      const detectedPatterns: AttachmentSignal[] = [];
      let intervention: string | undefined;

      if (input.role === 'user') {
        // Detect keyword patterns
        const keywordPatterns = detectPatterns(input.content, input.profileId);

        // Detect behavioral patterns
        const behavioralPatterns = detectBehavioralPatterns(input.profileId);

        // Merge (deduplicate by pattern, keep highest severity)
        const allPatterns = [...keywordPatterns, ...behavioralPatterns];
        const merged = new Map<AttachmentPattern, typeof allPatterns[0]>();
        const severityOrder: Record<Severity, number> = { watch: 0, concern: 1, alert: 2 };

        for (const p of allPatterns) {
          const existing = merged.get(p.pattern);
          if (!existing || severityOrder[p.severity] > severityOrder[existing.severity]) {
            merged.set(p.pattern, p);
          } else if (existing) {
            // Merge evidence
            existing.evidence = Array.from(new Set([...existing.evidence, ...p.evidence]));
          }
        }

        // Determine intervention (most severe pattern that warrants one)
        let interventionPattern: AttachmentPattern | undefined;
        let maxSeverity = -1;

        for (const [, p] of merged) {
          if (shouldIntervene(p.severity) && severityOrder[p.severity] > maxSeverity) {
            maxSeverity = severityOrder[p.severity];
            interventionPattern = p.pattern;
          }
        }

        if (interventionPattern !== undefined) {
          const iv = getIntervention(interventionPattern);
          intervention = iv.response;

          // Persist all detected patterns with intervention note
          for (const [, p] of merged) {
            upsertAttachmentSignal(
              input.profileId,
              p.pattern,
              p.severity,
              p.evidence,
              p.pattern === interventionPattern ? intervention : undefined
            );
          }
        } else {
          // Persist without intervention
          for (const [, p] of merged) {
            upsertAttachmentSignal(input.profileId, p.pattern, p.severity, p.evidence);
          }
        }

        // Build return signals
        for (const [, p] of merged) {
          detectedPatterns.push({
            pattern: p.pattern,
            severity: p.severity,
            evidence: p.evidence,
            firstSeen: new Date().toISOString(),
            lastSeen: new Date().toISOString(),
            frequency: 1,
            interventionGiven: p.pattern === interventionPattern ? intervention : undefined,
          });
        }
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              patterns: detectedPatterns,
              intervention,
              sessionId,
            }),
          },
        ],
      };
    }

    if (name === 'get_attachment_report') {
      const input = GetAttachmentReportSchema.parse(args);
      const rows = getSignalsForProfile(input.profileId);
      const signals = rows.map(rowToSignal);
      const riskLevel = computeRiskLevel(signals);
      const recommendations = buildRecommendations(signals);

      // Generate parent notification for concern/alert signals
      const notifiableSignals = signals.filter(
        (s) => s.severity === 'concern' || s.severity === 'alert'
      );
      const parentNotification =
        notifiableSignals.length > 0
          ? generateParentNotification(input.profileId, notifiableSignals)
          : undefined;

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              patterns: signals,
              riskLevel,
              recommendations,
              parentNotification,
            }),
          },
        ],
      };
    }

    if (name === 'get_intervention') {
      const input = GetInterventionSchema.parse(args);
      const result = getIntervention(input.pattern as AttachmentPattern, input.context);
      return {
        content: [{ type: 'text', text: JSON.stringify(result) }],
      };
    }

    if (name === 'log_session_end') {
      const input = LogSessionEndSchema.parse(args);
      const sessionId = input.sessionId ?? uuidv4();

      // End the session
      endSession(sessionId, input.profileId, input.durationMins);

      const sessionsToday = getSessionsToday(input.profileId);
      const weeklyPattern = computeWeeklyPattern(input.profileId);
      const flagged = sessionsToday >= 4;

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ sessionsToday, weeklyPattern, flagged }),
          },
        ],
      };
    }

    throw new Error(`Unknown tool: ${name}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: 'text', text: `Error: ${message}` }],
      isError: true,
    };
  }
});

// ─── Start ────────────────────────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write('attachment-guard MCP server running\n');
}

main().catch((err) => {
  process.stderr.write(`Fatal error: ${err}\n`);
  process.exit(1);
});
