import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_PROVIDERS,
  AI_STUDY_PRESETS,
  normalizePreferredAi,
  buildAiStudyPrompt,
  buildAiLaunchPlan,
} from '../.tmp-test/lib/aiStudyHelper.js';

const sampleProfile = {
  name: 'Muhammad Asyraf Bin Zulkifli',
  studentId: '62218125011',
  campus: 'UniKL Business School',
  program: 'Bachelor in Financial Technology',
  currentSemester: 'Semester 4',
  targetCgpa: 3.75,
};

const sampleClasses = [
  {
    id: 'c1',
    code: 'IKB 10304',
    subject: 'IT Security',
    classType: 'Lecture',
    lecturer: 'Madam Delina',
    room: '3.12',
    day: 0,
    startTime: '09:00',
    endTime: '11:00',
    color: '#93c5fd',
  },
];

const sampleExams = [
  {
    id: 'ex1',
    courseCode: 'IKB 10304',
    courseName: 'IT Security',
    examDate: '2026-12-20',
    startTime: '09:00',
    endTime: '12:00',
    venue: 'Exam Hall 1',
  },
];

const sampleTasks = [
  {
    id: 't1',
    title: 'Lab Report 3',
    courseCode: 'IKB 10304',
    type: 'Lab Report',
    dueDate: '2026-12-15',
    weightage: 15,
    status: 'Pending',
  },
];

const sampleSemesters = [
  {
    id: 'sp-sem-y1-s1',
    name: 'Year 1 • Sem 1',
    subjects: [
      { id: 's1', code: 'IKB10304', name: 'IT Security', creditHours: 3, grade: 'A-' },
    ],
  },
];

test('normalizePreferredAi supports all 5 providers and falls back safely to gemini', () => {
  assert.equal(AI_PROVIDERS.length, 5);
  assert.equal(AI_STUDY_PRESETS.length, 6);
  assert.equal(normalizePreferredAi('ChatGPT '), 'chatgpt');
  assert.equal(normalizePreferredAi('claude'), 'claude');
  assert.equal(normalizePreferredAi('perplexity'), 'perplexity');
  assert.equal(normalizePreferredAi('copilot'), 'copilot');
  assert.equal(normalizePreferredAi('unknown-ai'), 'gemini');
  assert.equal(normalizePreferredAi(null), 'gemini');
});

test('buildAiStudyPrompt generates tailored prompts across all 6 functions and never leaks PII', () => {
  const presets = [
    'exam-planner',
    'task-prioritizer',
    'attendance-advisor',
    'cgpa-strategy',
    'subject-notes',
    'custom-ask',
  ];

  for (const presetId of presets) {
    const prompt = buildAiStudyPrompt({
      presetId,
      profile: sampleProfile,
      classes: sampleClasses,
      exams: sampleExams,
      tasks: sampleTasks,
      calendarEvents: [],
      semesters: sampleSemesters,
      attendanceRecords: [],
      selectedSubjectCode: 'IKB10304',
      topic: 'Symmetric Encryption',
      customQuestion: 'How should I prepare this week?',
    });

    assert.ok(prompt.length > 40);
    assert.equal(prompt.includes('62218125011'), false);
    assert.equal(prompt.includes('Muhammad Asyraf'), false);
  }

  const subjectPrompt = buildAiStudyPrompt({
    presetId: 'subject-notes',
    profile: sampleProfile,
    classes: sampleClasses,
    exams: [],
    tasks: [],
    calendarEvents: [],
    semesters: [],
    attendanceRecords: [],
    selectedSubjectCode: 'ikb10304',
    topic: 'SQL Normalization',
  });
  assert.ok(subjectPrompt.includes('IKB 10304 — IT Security'));
  assert.ok(subjectPrompt.includes('SQL Normalization'));
});

test('buildAiStudyPrompt handles empty student arrays gracefully', () => {
  const prompt = buildAiStudyPrompt({
    presetId: 'exam-planner',
    profile: sampleProfile,
    classes: [],
    exams: [],
    tasks: [],
    calendarEvents: [],
    semesters: [],
    attendanceRecords: [],
  });
  assert.ok(prompt.includes('No exam papers scheduled yet'));
  assert.ok(prompt.includes('No classes added yet'));
});

test('buildAiLaunchPlan uses query prefill on ChatGPT/Claude/Perplexity/Copilot and clipboard-only for Gemini or long prompts', () => {
  const shortPrompt = 'Help me plan my IT Security exam revision.';
  const geminiPlan = buildAiLaunchPlan('gemini', shortPrompt);
  assert.equal(geminiPlan.url, 'https://gemini.google.com/app');
  assert.equal(geminiPlan.prefilled, false);

  const chatgptPlan = buildAiLaunchPlan('chatgpt', shortPrompt);
  assert.equal(chatgptPlan.prefilled, true);
  assert.ok(chatgptPlan.url.startsWith('https://chatgpt.com/?q='));

  const copilotPlan = buildAiLaunchPlan('copilot', shortPrompt);
  assert.equal(copilotPlan.prefilled, true);
  assert.ok(copilotPlan.url.startsWith('https://copilot.microsoft.com/?q='));

  const longPrompt = 'a'.repeat(1900);
  const longChatgptPlan = buildAiLaunchPlan('chatgpt', longPrompt);
  assert.equal(longChatgptPlan.prefilled, false);
  assert.equal(longChatgptPlan.url, 'https://chatgpt.com/');
});
