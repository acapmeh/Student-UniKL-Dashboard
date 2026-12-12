import type {
  AttendanceRecord,
  CalendarEvent,
  ClassEntry,
  ExamPaper,
  PreferredAiProvider,
  Profile,
  Semester,
  TaskItem,
} from './types';
import { calcCGPA } from './grading.js';
import {
  computeSubjectAttendanceSummaries,
  normalizeCourseCode,
} from './attendanceHelper.js';
import { buildTimetableExamOptions } from './examSubjectHelper.js';

export type AiPresetId =
  | 'exam-planner'
  | 'task-prioritizer'
  | 'attendance-advisor'
  | 'cgpa-strategy'
  | 'subject-notes'
  | 'custom-ask';

export type AiContextToggle = 'timetable' | 'exams' | 'tasks' | 'attendance' | 'cgpa';

export interface AiProviderMeta {
  id: PreferredAiProvider;
  name: string;
  shortName: string;
  tagline: string;
  baseUrl: string;
  supportsQueryPrefill: boolean;
  queryParam: string;
}

export interface AiStudyPresetMeta {
  id: AiPresetId;
  title: string;
  shortLabel: string;
  description: string;
  defaultContexts: AiContextToggle[];
}

export interface AiPromptBuildInput {
  presetId: AiPresetId;
  profile: Profile;
  classes: ClassEntry[];
  exams: ExamPaper[];
  tasks: TaskItem[];
  calendarEvents: CalendarEvent[];
  semesters: Semester[];
  attendanceRecords: AttendanceRecord[];
  selectedSubjectCode?: string;
  topic?: string;
  customQuestion?: string;
  enabledContexts?: AiContextToggle[];
}

export interface AiLaunchPlan {
  provider: AiProviderMeta;
  url: string;
  prefilled: boolean;
  clipboardRecommended: boolean;
}

export const AI_PROVIDERS: AiProviderMeta[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    tagline: 'Google AI Studio / Gemini App',
    baseUrl: 'https://gemini.google.com/app',
    supportsQueryPrefill: false,
    queryParam: 'q',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    shortName: 'ChatGPT',
    tagline: 'OpenAI ChatGPT Account',
    baseUrl: 'https://chatgpt.com/',
    supportsQueryPrefill: true,
    queryParam: 'q',
  },
  {
    id: 'claude',
    name: 'Claude',
    shortName: 'Claude',
    tagline: 'Anthropic Claude Account',
    baseUrl: 'https://claude.ai/new',
    supportsQueryPrefill: true,
    queryParam: 'q',
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    shortName: 'Perplexity',
    tagline: 'Research & Citations AI',
    baseUrl: 'https://www.perplexity.ai/',
    supportsQueryPrefill: true,
    queryParam: 'q',
  },
  {
    id: 'copilot',
    name: 'Microsoft Copilot',
    shortName: 'Copilot',
    tagline: 'UniKL Microsoft 365 Compatible',
    baseUrl: 'https://copilot.microsoft.com/',
    supportsQueryPrefill: true,
    queryParam: 'q',
  },
];

const VALID_PROVIDER_SET = new Set<PreferredAiProvider>(
  AI_PROVIDERS.map((p) => p.id)
);

const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const MAX_URL_PREFILL_LENGTH = 1800;

export const AI_STUDY_PRESETS: AiStudyPresetMeta[] = [
  {
    id: 'exam-planner',
    title: 'Exam Revision Planner',
    shortLabel: 'Exam Plan',
    description: 'Build a day-by-day study schedule around your exams & class gaps.',
    defaultContexts: ['exams', 'timetable'],
  },
  {
    id: 'task-prioritizer',
    title: 'Deadline & Task Prioritizer',
    shortLabel: 'Tasks',
    description: 'Rank pending assignments, quizzes & calendar deadlines by urgency.',
    defaultContexts: ['tasks', 'timetable'],
  },
  {
    id: 'attendance-advisor',
    title: 'Attendance Safety Advisor',
    shortLabel: 'Attendance',
    description: 'Analyze your 80% attendance threshold and recovery plan per course.',
    defaultContexts: ['attendance', 'timetable'],
  },
  {
    id: 'cgpa-strategy',
    title: 'Target CGPA Strategy',
    shortLabel: 'CGPA Plan',
    description: 'Calculate realistic grade targets to reach your desired CGPA.',
    defaultContexts: ['cgpa', 'timetable'],
  },
  {
    id: 'subject-notes',
    title: 'Subject Notes & Mock Quiz',
    shortLabel: 'Notes & Quiz',
    description: 'Summarize tough concepts, flashcards & practice exam questions.',
    defaultContexts: ['timetable'],
  },
  {
    id: 'custom-ask',
    title: 'Ask Anything + Context',
    shortLabel: 'Ask AI',
    description: 'Ask any study question with your chosen UniKL Hub context attached.',
    defaultContexts: ['timetable', 'tasks'],
  },
];

/**
 * Normalizes stored or unknown preferred AI identifiers safely to a supported provider.
 */
export function normalizePreferredAi(value?: string | null): PreferredAiProvider {
  if (typeof value === 'string') {
    const cleaned = value.trim().toLowerCase() as PreferredAiProvider;
    if (VALID_PROVIDER_SET.has(cleaned)) {
      return cleaned;
    }
  }
  return 'gemini';
}

export function getAiProviderMeta(providerId?: string | null): AiProviderMeta {
  const normalized = normalizePreferredAi(providerId);
  return AI_PROVIDERS.find((p) => p.id === normalized) ?? AI_PROVIDERS[0];
}

function formatTimetableContext(classes: ClassEntry[]): string {
  if (!classes || classes.length === 0) {
    return 'Timetable: No classes added yet.';
  }
  const sorted = [...classes].sort(
    (a, b) => a.day - b.day || a.startTime.localeCompare(b.startTime)
  );
  const lines = sorted.map((c) => {
    const dayName = WEEKDAY_NAMES[c.day] || `Day ${c.day}`;
    return `- ${dayName} ${c.startTime}-${c.endTime}: ${c.code} ${c.subject} (${c.classType || 'Class'})`;
  });
  return `Weekly Timetable:\n${lines.join('\n')}`;
}

function formatExamsContext(exams: ExamPaper[]): string {
  if (!exams || exams.length === 0) {
    return 'Final Exams: No exam papers scheduled yet.';
  }
  const sorted = [...exams].sort((a, b) => a.examDate.localeCompare(b.examDate));
  const lines = sorted.map(
    (e) =>
      `- ${e.examDate} (${e.startTime}-${e.endTime}): ${e.courseCode} ${e.courseName}${e.venue ? ` @ ${e.venue}` : ''}`
  );
  return `Upcoming Final Exams:\n${lines.join('\n')}`;
}

function formatTasksContext(tasks: TaskItem[], events: CalendarEvent[]): string {
  const pendingTasks = (tasks || []).filter((t) => t.status !== 'Submitted');
  const taskLines =
    pendingTasks.length > 0
      ? pendingTasks
          .slice()
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
          .slice(0, 12)
          .map(
            (t) =>
              `- [${t.type}] ${t.title} (${t.courseCode}) — Due ${t.dueDate}${t.weightage ? ` (${t.weightage}% weight)` : ''}`
          )
      : ['- No pending coursework tasks right now.'];

  const eventLines =
    events && events.length > 0
      ? events
          .slice()
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(0, 8)
          .map((ev) => `- [Calendar ${ev.type}] ${ev.title} on ${ev.date}`)
      : [];

  return `Pending Tasks & Calendar:\n${[...taskLines, ...eventLines].join('\n')}`;
}

function formatAttendanceContext(
  classes: ClassEntry[],
  records: AttendanceRecord[],
  profile: Profile
): string {
  const todayDate = new Date().toISOString().slice(0, 10);
  const startDate = profile.semesterStartDate || todayDate;
  const summary = computeSubjectAttendanceSummaries(
    classes || [],
    records || [],
    startDate,
    todayDate,
    profile.portalAttendanceMeta
  );
  if (summary.summaries.length === 0) {
    return 'Attendance Status: No timetable/attendance data recorded yet.';
  }
  const lines = summary.summaries.map(
    (s) =>
      `- ${s.courseCode} ${s.subject}: ${s.percentage}% (${s.riskLevel === 'xb_risk' ? 'Below 80% risk' : s.riskLevel === 'warning' ? 'Near 80% warning' : 'Safe >=80%'}, can miss: ${s.canMissCount}, need consecutive: ${s.needAttendCount})`
  );
  return `Subject Attendance (UniKL min 80% required):\n${lines.join('\n')}`;
}

function formatCgpaContext(profile: Profile, semesters: Semester[]): string {
  const stats = calcCGPA(semesters || []);
  const semSummaries = (semesters || []).map((sem) => {
    const subs = sem.subjects
      .map((s) => `${s.code || s.name} (${s.creditHours}cr: ${s.grade})`)
      .join(', ');
    return `- ${sem.name}: ${subs || 'No subjects'}`;
  });
  return [
    `Academic Standing & Target:`,
    `- Current CGPA: ${stats.cgpa !== null ? stats.cgpa.toFixed(2) : 'N/A'} | Target CGPA: ${Number(profile.targetCgpa || 3.85).toFixed(2)} | Total Graded Credits: ${stats.totalGradedCreditsAll}`,
    semSummaries.length > 0 ? semSummaries.join('\n') : '- No semester grades recorded yet.',
  ].join('\n');
}

/**
 * Builds an anonymized, structured study prompt tailored to UniKL student workflow.
 * Intentionally excludes PII (name, student ID, email).
 */
export function buildAiStudyPrompt(input: AiPromptBuildInput): string {
  const preset =
    AI_STUDY_PRESETS.find((p) => p.id === input.presetId) ?? AI_STUDY_PRESETS[0];
  const contexts = new Set<AiContextToggle>(
    input.enabledContexts && input.enabledContexts.length > 0
      ? input.enabledContexts
      : preset.defaultContexts
  );

  const headerLines = [
    `You are my UniKL University Study Coach.`,
    `Program: ${input.profile.program || 'Undergraduate Program'} | Level: ${input.profile.currentSemester || 'Current Semester'}`,
  ];

  let instruction = '';
  if (preset.id === 'exam-planner') {
    instruction =
      'Task: Create a clear, realistic day-by-day Final Exam revision schedule that fits around my weekly classes, prioritizes the earliest/hardest papers, and recommends Pomodoro focus blocks + active recall milestones.';
  } else if (preset.id === 'task-prioritizer') {
    instruction =
      'Task: Prioritize my pending assignments, quizzes, and upcoming calendar events into "Must Do Today", "This Week", and a quick execution checklist with estimated time blocks.';
  } else if (preset.id === 'attendance-advisor') {
    instruction =
      'Task: Analyze my subject attendance percentages against UniKL’s 80% attendance requirement. Identify which classes I must attend consecutively, explain risk levels, and recommend practical habits so I avoid barring (XB).';
  } else if (preset.id === 'cgpa-strategy') {
    instruction =
      'Task: Analyze my current CGPA and completed credits, then calculate the semester GPA and letter grades needed this semester to stay on track for my target CGPA (and Dean’s List >= 3.67).';
  } else if (preset.id === 'subject-notes') {
    const options = buildTimetableExamOptions(input.classes || [], []);
    const normalized = normalizeCourseCode(input.selectedSubjectCode || '');
    const matchedSubject =
      options.find((o) => o.key === normalized) ?? options[0] ?? null;
    const subjectLabel = matchedSubject
      ? `${matchedSubject.code} — ${matchedSubject.name}`
      : 'my current university course';
    const topicSuffix = input.topic?.trim() ? ` focusing on "${input.topic.trim()}"` : '';
    instruction = `Task: Act as a university tutor for ${subjectLabel}${topicSuffix}. Provide (1) crisp key-concept bullet notes, (2) 5 active-recall flashcards, and (3) 5 exam-style practice questions with brief model answers.`;
  } else {
    const userQ = input.customQuestion?.trim();
    instruction = userQ
      ? `Question: ${userQ}`
      : 'Task: Review my UniKL study context below and suggest the single highest-impact study plan for this week.';
  }

  const contextBlocks: string[] = [];
  if (contexts.has('exams')) {
    contextBlocks.push(formatExamsContext(input.exams));
  }
  if (contexts.has('tasks')) {
    contextBlocks.push(formatTasksContext(input.tasks, input.calendarEvents));
  }
  if (contexts.has('attendance')) {
    contextBlocks.push(
      formatAttendanceContext(
        input.classes,
        input.attendanceRecords,
        input.profile
      )
    );
  }
  if (contexts.has('cgpa')) {
    contextBlocks.push(formatCgpaContext(input.profile, input.semesters));
  }
  if (contexts.has('timetable')) {
    contextBlocks.push(formatTimetableContext(input.classes));
  }

  return [...headerLines, '', instruction, '', ...contextBlocks]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Computes the external AI URL and whether query-parameter prefill can be used safely.
 */
export function buildAiLaunchPlan(
  providerId: PreferredAiProvider | string | null | undefined,
  prompt: string
): AiLaunchPlan {
  const provider = getAiProviderMeta(providerId);
  const trimmed = (prompt || '').trim();

  if (
    provider.supportsQueryPrefill &&
    trimmed.length > 0 &&
    trimmed.length <= MAX_URL_PREFILL_LENGTH
  ) {
    const joiner = provider.baseUrl.includes('?') ? '&' : '?';
    const url = `${provider.baseUrl}${joiner}${provider.queryParam}=${encodeURIComponent(trimmed)}`;
    return {
      provider,
      url,
      prefilled: true,
      clipboardRecommended: true,
    };
  }

  return {
    provider,
    url: provider.baseUrl,
    prefilled: false,
    clipboardRecommended: true,
  };
}
