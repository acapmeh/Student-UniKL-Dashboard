export type SpotlightPlacement = 'right' | 'top' | 'bottom' | 'left';

export interface OnboardingStep {
  id: string;
  badge: string;
  buttonLabel: string;
  title: string;
  description: string;
  highlights: string[];
  accent: 'amber' | 'sky' | 'emerald' | 'rose' | 'indigo' | 'violet';
  targetSelector: string;
  preferredPlacement: SpotlightPlacement;
  requiresMobileDrawer?: boolean;
}

export interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface SpotlightLayout {
  top: number;
  left: number;
  placement: SpotlightPlacement;
  arrowOffset: number;
  highlightRect: RectBox;
}

export const DESKTOP_ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'sidebar-dashboard',
    badge: 'Button 1 of 9 · Home Overview',
    buttonLabel: 'Dashboard',
    title: 'Your Daily Academic Home',
    description:
      'Tap Dashboard anytime to see Today’s Live Classes, Quick Launch links (UniKL Portal, VLE, Outlook, MS Teams), upcoming task deadlines, and Final Exam countdowns.',
    highlights: [
      'Join online lectures directly inside Microsoft Teams without browser errors',
      'Add Final Exam papers straight from your Timetable subjects',
    ],
    accent: 'amber',
    targetSelector: '[data-tour="sidebar-dashboard"]',
    preferredPlacement: 'right',
  },
  {
    id: 'sidebar-timetable',
    badge: 'Button 2 of 9 · Class Schedule',
    buttonLabel: 'My Timetable',
    title: 'Weekly Class Timetable',
    description:
      'Manage your lectures, tutorials, and computer labs for Monday through Friday with room locations, lecturer names, and color coding.',
    highlights: [
      'Your subjects here automatically power QR Attendance & Final Exam dropdowns',
      'Upload or edit classes anytime and sync across all your devices',
    ],
    accent: 'sky',
    targetSelector: '[data-tour="sidebar-timetable"]',
    preferredPlacement: 'right',
  },
  {
    id: 'sidebar-attendance',
    badge: 'Button 3 of 9 · Class Check-In',
    buttonLabel: 'Attendance',
    title: 'QR Self-Attendance & Portal Sync',
    description:
      'Open the zoomable QR camera to scan lecturer attendance QRs and monitor your attendance percentage per subject above UniKL’s 80% rule.',
    highlights: [
      'Detects UniKL ECITIE class QRs and hands off cleanly to UniKL Link',
      'Syncs official Portal attendance percentages for early low-attendance warnings',
    ],
    accent: 'indigo',
    targetSelector: '[data-tour="sidebar-attendance"]',
    preferredPlacement: 'right',
  },
  {
    id: 'sidebar-tasks',
    badge: 'Button 4 of 9 · Coursework',
    buttonLabel: 'Tasks & Deadlines',
    title: 'Assignment & Project Tracker',
    description:
      'Track assignments, lab reports, and quizzes with priority tags, due dates, and completion status so nothing catches you off guard.',
    highlights: [
      'Shows live pending counts right on the menu badge',
      'Urgent tasks highlight automatically on your Home dashboard',
    ],
    accent: 'emerald',
    targetSelector: '[data-tour="sidebar-tasks"]',
    preferredPlacement: 'right',
  },
  {
    id: 'sidebar-calendar',
    badge: 'Button 5 of 9 · Phone Sync',
    buttonLabel: 'Calendar',
    title: 'Academic Calendar & Phone Link',
    description:
      'View all exams, assignments, and campus events by month—and subscribe from Google Calendar or Apple Calendar on your phone.',
    highlights: [
      'Get alerts when deadlines and events are right around the corner',
      'Copy or rotate your private authenticated .ics feed link anytime',
    ],
    accent: 'emerald',
    targetSelector: '[data-tour="sidebar-calendar"]',
    preferredPlacement: 'right',
  },
  {
    id: 'sidebar-results',
    badge: 'Button 6 of 9 · Transcript & GPA',
    buttonLabel: 'Results & CGPA',
    title: 'GPA & CGPA Calculator',
    description:
      'Record your semester grades or import your study plan to calculate semester GPA and cumulative CGPA automatically against UniKL grading rules.',
    highlights: [
      'Instant CGPA progress tracking toward your target honors band',
      'Supports credit transfer grades and Dean’s List checks',
    ],
    accent: 'violet',
    targetSelector: '[data-tour="sidebar-results"]',
    preferredPlacement: 'right',
  },
  {
    id: 'sidebar-achievements',
    badge: 'Button 7 of 9 · Portfolio',
    buttonLabel: 'Achievements',
    title: 'Student Achievement Milestones',
    description:
      'Showcase certificates, Dean’s List awards, competitions, and co-curricular wins with up to 5 auto-compressed photos per achievement.',
    highlights: [
      'Smart client compression keeps photo storage fast and lightweight',
      'All achievements back up safely to your UniKL Hub cloud profile',
    ],
    accent: 'amber',
    targetSelector: '[data-tour="sidebar-achievements"]',
    preferredPlacement: 'right',
  },
  {
    id: 'sidebar-pomodoro',
    badge: 'Button 8 of 9 · Focus Mode',
    buttonLabel: 'Pomodoro Time',
    title: 'Pomodoro Study Timer & Alarm',
    description:
      'Drag the rotary knob slider to set your Study and Break minutes with live push notifications and your custom end-of-session alarm.',
    highlights: [
      'Alarm rings when study finishes until you tap to start Break Time',
      'Tracks daily focus minutes and completed study cycles',
    ],
    accent: 'rose',
    targetSelector: '[data-tour="sidebar-pomodoro"]',
    preferredPlacement: 'right',
  },
  {
    id: 'sidebar-settings',
    badge: 'Button 9 of 9 · Account & Look',
    buttonLabel: 'Theme & Settings',
    title: 'Profile, Notifications & 2FA Security',
    description:
      'Edit your academic profile, customize push notification alerts, switch between Dark Navy and Campus Cream, or enable 2FA security.',
    highlights: [
      'Set up Two-Factor Authentication (2FA) and sign out all devices anytime',
      'Replay this arrow guide anytime from the sidebar or Settings',
    ],
    accent: 'sky',
    targetSelector: '[data-tour="sidebar-settings"]',
    preferredPlacement: 'right',
  },
  {
    id: 'ai-study-helper',
    badge: 'Button 10 of 10 · Sidebar AI',
    buttonLabel: 'AI Study Helper',
    title: 'Your Personal AI Study Coach',
    description:
      'Tap AI Study Helper in the sidebar anytime to turn your live Timetable, Exam Papers, Tasks, Attendance %, and CGPA into ready-to-send prompts for your own AI account.',
    highlights: [
      'Choose Gemini, ChatGPT, Claude, Perplexity, or Copilot — synced across your devices',
      'Includes Exam Planner, Task Prioritizer, Attendance Coach, CGPA Strategy, Notes & Ask AI',
    ],
    accent: 'amber',
    targetSelector: '[data-tour="ai-study-helper"]',
    preferredPlacement: 'right',
  },
];

export const MOBILE_ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'mobile-home',
    badge: 'Button 1 of 10 · Bottom Bar',
    buttonLabel: 'Home',
    title: 'Home Dashboard Overview',
    description:
      'Tap Home anytime to jump back to Today’s Classes, Quick Launch links (UniKL Portal, VLE, Outlook, MS Teams), tasks, and Final Exam countdown.',
    highlights: [
      'Join online lectures straight in MS Teams app',
      'Add Final Exam papers directly from your Timetable subjects',
    ],
    accent: 'amber',
    targetSelector: '[data-tour="mobile-home"]',
    preferredPlacement: 'top',
    requiresMobileDrawer: false,
  },
  {
    id: 'mobile-timetable',
    badge: 'Button 2 of 10 · Bottom Bar',
    buttonLabel: 'Timetable',
    title: 'Weekly Class Timetable',
    description:
      'View and manage all Monday–Friday lectures, tutorials, and labs with venues, lecturer details, and quick class additions.',
    highlights: [
      'Subjects added here automatically fill Exam & Attendance dropdowns',
      'Highlights your current live class and upcoming room',
    ],
    accent: 'sky',
    targetSelector: '[data-tour="mobile-timetable"]',
    preferredPlacement: 'top',
    requiresMobileDrawer: false,
  },
  {
    id: 'mobile-scan',
    badge: 'Button 3 of 10 · Quick QR Button',
    buttonLabel: 'Scan',
    title: 'Instant QR Attendance Scanner',
    description:
      'Tap this raised Scan button in class to launch the zoomable QR camera immediately—or check your per-subject attendance percentages.',
    highlights: [
      'Supports 1x–3x pinch/slider zoom, torch toggle & QR image upload',
      'Recognizes UniKL ECITIE class QR codes and hands off to UniKL Link',
    ],
    accent: 'indigo',
    targetSelector: '[data-tour="mobile-scan"]',
    preferredPlacement: 'top',
    requiresMobileDrawer: false,
  },
  {
    id: 'mobile-tasks',
    badge: 'Button 4 of 10 · Bottom Bar',
    buttonLabel: 'Tasks',
    title: 'Assignments & Deadlines',
    description:
      'Manage quizzes, assignments, and group projects with urgency badges so you stay ahead of every submission deadline.',
    highlights: [
      'Dot indicator alerts you whenever pending coursework remains',
      'Mark items Submitted in one tap as you finish them',
    ],
    accent: 'emerald',
    targetSelector: '[data-tour="mobile-tasks"]',
    preferredPlacement: 'top',
    requiresMobileDrawer: false,
  },
  {
    id: 'mobile-more',
    badge: 'Button 5 of 10 · Full Menu',
    buttonLabel: 'More',
    title: 'Open More Campus Tools',
    description:
      'Tap More to slide open Calendar, CGPA Results, Achievements, Pomodoro Study Timer, Theme switcher, Settings, and Feedback.',
    highlights: [
      'Let’s slide open the More menu now to inspect each tool inside',
    ],
    accent: 'amber',
    targetSelector: '[data-tour="mobile-more"]',
    preferredPlacement: 'top',
    requiresMobileDrawer: false,
  },
  {
    id: 'drawer-calendar',
    badge: 'Button 6 of 10 · Inside Menu',
    buttonLabel: 'Calendar',
    title: 'Academic Calendar & Phone Sync',
    description:
      'Schedule exam dates, assignments, and events—and copy your private .ics calendar link to sync directly with your phone calendar.',
    highlights: [
      'Sends proactive notifications before important deadlines',
      'Supports rotating your private feed link for security',
    ],
    accent: 'emerald',
    targetSelector: '[data-tour="sidebar-calendar"]',
    preferredPlacement: 'bottom',
    requiresMobileDrawer: true,
  },
  {
    id: 'drawer-results',
    badge: 'Button 7 of 10 · Inside Menu',
    buttonLabel: 'Results & CGPA',
    title: 'Results & CGPA Calculator',
    description:
      'Log semester grades, import your UniKL study plan, and track your live GPA and cumulative CGPA automatically.',
    highlights: [
      'Shows credit hours and progress toward your target CGPA',
    ],
    accent: 'violet',
    targetSelector: '[data-tour="sidebar-results"]',
    preferredPlacement: 'bottom',
    requiresMobileDrawer: true,
  },
  {
    id: 'drawer-achievements',
    badge: 'Button 8 of 10 · Inside Menu',
    buttonLabel: 'Achievements',
    title: 'Achievements & Portfolio Photos',
    description:
      'Save campus awards, certificates, and competition milestones with up to 5 auto-compressed photos per achievement.',
    highlights: [
      'Automatic photo compression saves phone and cloud storage',
    ],
    accent: 'amber',
    targetSelector: '[data-tour="sidebar-achievements"]',
    preferredPlacement: 'bottom',
    requiresMobileDrawer: true,
  },
  {
    id: 'drawer-pomodoro',
    badge: 'Button 9 of 10 · Inside Menu',
    buttonLabel: 'Pomodoro Time',
    title: 'Pomodoro Study Timer',
    description:
      'Pick custom Study and Break durations using the rotary knob slider, with background reminders and alarm control.',
    highlights: [
      'Tap to stop the alarm before starting your Break Time',
    ],
    accent: 'rose',
    targetSelector: '[data-tour="sidebar-pomodoro"]',
    preferredPlacement: 'top',
    requiresMobileDrawer: true,
  },
  {
    id: 'drawer-settings',
    badge: 'Button 10 of 10 · Inside Menu',
    buttonLabel: 'Theme & Settings',
    title: 'Profile, Notifications & 2FA',
    description:
      'Customize alert timing, update your profile, turn on Two-Factor Authentication (2FA), or replay this App Guide anytime.',
    highlights: [
      'Includes Sign Out All Devices for extra account protection',
    ],
    accent: 'sky',
    targetSelector: '[data-tour="sidebar-settings"]',
    preferredPlacement: 'top',
    requiresMobileDrawer: true,
  },
  {
    id: 'ai-study-helper',
    badge: 'Button 11 of 11 · Inside Menu',
    buttonLabel: 'AI Study Helper',
    title: 'Your Personal AI Study Coach',
    description:
      'Tap AI Study Helper inside the menu anytime to build study plans, prioritize deadlines, check 80% attendance safety, or generate mock quizzes in your own AI account.',
    highlights: [
      'Remembers Gemini, ChatGPT, Claude, Perplexity, or Copilot across phone, tablet & laptop',
    ],
    accent: 'amber',
    targetSelector: '[data-tour="ai-study-helper"]',
    preferredPlacement: 'top',
    requiresMobileDrawer: true,
  },
];

export const ONBOARDING_TOUR_STEPS: OnboardingStep[] = DESKTOP_ONBOARDING_STEPS;

/**
 * Returns the button-targeted onboarding steps tailored for mobile or desktop navigation.
 */
export function getOnboardingStepsForViewport(isMobile: boolean): OnboardingStep[] {
  return isMobile ? MOBILE_ONBOARDING_STEPS : DESKTOP_ONBOARDING_STEPS;
}

/**
 * Determines whether the first-time interactive tour should open automatically.
 */
export function shouldAutoShowOnboarding(
  profile: { onboardingCompleted?: boolean } | null | undefined,
  localDismissed: boolean
): boolean {
  if (!profile || localDismissed) return false;
  return profile.onboardingCompleted === false;
}

function clamp(val: number, min: number, max: number): number {
  if (max <= min) return min;
  return Math.max(min, Math.min(val, max));
}

/**
 * Computes clamped floating tooltip position and directional arrow offset pointing at targetRect.
 */
export function computeSpotlightLayout(
  targetRect: RectBox,
  viewport: { width: number; height: number },
  cardSize: { width: number; height: number },
  preferredPlacement: SpotlightPlacement
): SpotlightLayout {
  const pad = 6;
  const margin = 12;
  const gap = 14;

  const highlightRect: RectBox = {
    top: targetRect.top - pad,
    left: targetRect.left - pad,
    width: targetRect.width + pad * 2,
    height: targetRect.height + pad * 2,
  };

  const targetCx = targetRect.left + targetRect.width / 2;
  const targetCy = targetRect.top + targetRect.height / 2;

  const orderMap: Record<SpotlightPlacement, SpotlightPlacement[]> = {
    right: ['right', 'left', 'bottom', 'top'],
    left: ['left', 'right', 'bottom', 'top'],
    top: ['top', 'bottom', 'right', 'left'],
    bottom: ['bottom', 'top', 'right', 'left'],
  };

  const fits = (p: SpotlightPlacement): boolean => {
    if (p === 'right') {
      return highlightRect.left + highlightRect.width + gap + cardSize.width <= viewport.width - margin;
    }
    if (p === 'left') {
      return highlightRect.left - gap - cardSize.width >= margin;
    }
    if (p === 'bottom') {
      return highlightRect.top + highlightRect.height + gap + cardSize.height <= viewport.height - margin;
    }
    return highlightRect.top - gap - cardSize.height >= margin;
  };

  const placement = orderMap[preferredPlacement].find(fits) ?? preferredPlacement;

  let rawLeft = margin;
  let rawTop = margin;

  if (placement === 'right') {
    rawLeft = highlightRect.left + highlightRect.width + gap;
    rawTop = targetCy - cardSize.height / 2;
  } else if (placement === 'left') {
    rawLeft = highlightRect.left - gap - cardSize.width;
    rawTop = targetCy - cardSize.height / 2;
  } else if (placement === 'bottom') {
    rawLeft = targetCx - cardSize.width / 2;
    rawTop = highlightRect.top + highlightRect.height + gap;
  } else {
    rawLeft = targetCx - cardSize.width / 2;
    rawTop = highlightRect.top - gap - cardSize.height;
  }

  const left = clamp(rawLeft, margin, viewport.width - cardSize.width - margin);
  const top = clamp(rawTop, margin, viewport.height - cardSize.height - margin);

  const arrowOffset =
    placement === 'top' || placement === 'bottom'
      ? clamp(targetCx - left, 22, cardSize.width - 22)
      : clamp(targetCy - top, 22, cardSize.height - 22);

  return {
    top: Math.round(top),
    left: Math.round(left),
    placement,
    arrowOffset: Math.round(arrowOffset),
    highlightRect,
  };
}
