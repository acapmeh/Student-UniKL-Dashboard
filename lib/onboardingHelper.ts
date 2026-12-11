export interface OnboardingStep {
  id: string;
  badge: string;
  title: string;
  description: string;
  highlights: string[];
  accent: 'amber' | 'sky' | 'emerald' | 'rose' | 'indigo' | 'violet';
}

export const ONBOARDING_TOUR_STEPS: OnboardingStep[] = [
  {
    id: 'dashboard-overview',
    badge: 'Step 1 of 6 · Command Center',
    title: 'Welcome to UniKL Hub',
    description:
      'Your all-in-one UniKL student workspace brings live classes, deadlines, UniKL Portal & VLE shortcuts, and MS Teams launches together in one clean dashboard.',
    highlights: [
      'Instant overview of Today’s Classes, Next Exam countdown, and pending tasks',
      'One-tap shortcuts for UniKL Portal, VLE, Outlook, and MS Teams native app launch',
      'Switch anytime between UniKL Dark Navy and Warm Campus Cream themes',
    ],
    accent: 'amber',
  },
  {
    id: 'timetable-classes',
    badge: 'Step 2 of 6 · Weekly Schedule',
    title: 'Smart Timetable & Online Class Launch',
    description:
      'Keep your lectures, tutorials, and labs structured by day and time so you never miss a room number or online Teams session.',
    highlights: [
      'Add custom courses, rooms, lecturer names, and color-coded time slots',
      'Direct "Join Teams" deep link opens the Microsoft Teams app instead of an unsupported mobile web page',
      'Today’s active and upcoming classes appear automatically on your Home dashboard',
    ],
    accent: 'sky',
  },
  {
    id: 'calendar-sync',
    badge: 'Step 3 of 6 · Deadlines & 2-Way Sync',
    title: 'Academic Calendar & Phone Calendar Link',
    description:
      'Track quizzes, assignments, exams, and campus events in one monthly calendar — and subscribe directly from Google Calendar or Apple Calendar.',
    highlights: [
      'Copy your personal authenticated .ics feed link in Calendar to sync assignments to your phone',
      'Rotate your private feed URL anytime if you want to revoke an old link',
      'Receive proactive reminders when upcoming deadlines are right around the corner',
    ],
    accent: 'emerald',
  },
  {
    id: 'pomodoro-timer',
    badge: 'Step 4 of 6 · Deep Focus',
    title: 'Pomodoro Study Timer & Alarm',
    description:
      'Dial in your focus and break durations with the interactive rotary knob slider, complete with background push reminders and alarm controls.',
    highlights: [
      'Drag the rotary knob to customize study and break minutes effortlessly',
      'Session completion plays your custom notification alarm until you tap to start Break Time',
      'Tracks daily study streaks and completed focus blocks in the background',
    ],
    accent: 'rose',
  },
  {
    id: 'qr-attendance',
    badge: 'Step 5 of 6 · Smart Attendance',
    title: 'Self-Attendance QR Scanner & Portal Sync',
    description:
      'Check in quickly during class with zoomable live camera scanning and keep your per-subject attendance percentages safe above UniKL’s 80% threshold.',
    highlights: [
      'Pinch/slider zoom (1x–3x), torch toggle, or upload a class QR screenshot directly',
      'Detects UniKL ECITIE attendance QR tokens and hands off seamlessly to UniKL Link',
      'Import or sync attendance percentages from UniKL Portal for early warning alerts',
    ],
    accent: 'indigo',
  },
  {
    id: 'results-achievements',
    badge: 'Step 6 of 6 · Growth & Security',
    title: 'CGPA Tracker, Achievements & Account Security',
    description:
      'Monitor semester GPA targets, store up to 5 compressed achievement milestone cards, and lock down your account in Settings.',
    highlights: [
      'Track semester grades, credit hours, and projected CGPA goals',
      'Enable Two-Factor Authentication (2FA) and review Settings anytime you need extra protection',
      'Need this guide again later? Tap "App Guide" in the sidebar or Settings anytime',
    ],
    accent: 'violet',
  },
];

/**
 * Determines whether the first-time interactive tour modal should open automatically.
 */
export function shouldAutoShowOnboarding(
  profile: { onboardingCompleted?: boolean } | null | undefined,
  localDismissed: boolean
): boolean {
  if (!profile || localDismissed) return false;
  return profile.onboardingCompleted === false;
}
