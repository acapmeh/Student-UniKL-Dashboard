export type SpotlightPlacement = 'right' | 'top' | 'bottom' | 'left';

export const APP_GUIDE_VERSION = 3;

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
  featureVersion?: number;
  isNew?: boolean;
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
    badge: 'Button 1 of 13 · Home Overview',
    buttonLabel: 'Dashboard',
    title: 'Your Daily Academic Home',
    description:
      'Tap Dashboard anytime to see Today’s Live Classes, your live Study Week badge (e.g. Week 10 / Study Week / Final Exam), Malaysian Public Holiday banners, Quick Launch links, and Final Exam countdowns.',
    highlights: [
      'Shows a compact Self-Funded Due Finance alert whenever unpaid fees exist',
      'Join online lectures straight inside Microsoft Teams without browser errors',
    ],
    accent: 'amber',
    targetSelector: '[data-tour="sidebar-dashboard"]',
    preferredPlacement: 'right',
    featureVersion: 2,
  },
  {
    id: 'sidebar-timetable',
    badge: 'Button 2 of 13 · Class Schedule',
    buttonLabel: 'My Timetable',
    title: 'Weekly Class Timetable',
    description:
      'Manage your lectures, tutorials, and computer labs for Monday through Friday with your live Study Week badge, room locations, lecturer names, and responsive phone & tablet layouts.',
    highlights: [
      'Your subjects here automatically power QR Attendance, Tasks & Exam dropdowns',
      'Upload or edit classes anytime and sync across all your devices',
    ],
    accent: 'sky',
    targetSelector: '[data-tour="sidebar-timetable"]',
    preferredPlacement: 'right',
  },
  {
    id: 'sidebar-attendance',
    badge: 'Button 3 of 13 · Class Check-In',
    buttonLabel: 'Attendance',
    title: 'QR Self-Attendance, GPS & Portal Sync',
    description:
      'Scan lecturer attendance QRs with campus GPS verification (500 m geofence around UniKL UBIS QCM & Jalan Gurney) and track your attendance percentage above UniKL’s 80% rule.',
    highlights: [
      'Verifies On Campus ✓ (<= 500 m), flags Off-Campus scans, and auto-detects Online Classes',
      'Detects UniKL ECITIE QRs and syncs official Portal attendance for early warnings',
    ],
    accent: 'indigo',
    targetSelector: '[data-tour="sidebar-attendance"]',
    preferredPlacement: 'right',
    featureVersion: 3,
  },
  {
    id: 'sidebar-tasks',
    badge: 'Button 4 of 13 · Coursework',
    buttonLabel: 'Tasks & Deadlines',
    title: 'Assignment & Project Tracker',
    description:
      'Track assignments, lab reports, and quizzes with a built-in Timetable Subject Dropdown, priority tags, due dates, and completion status.',
    highlights: [
      'Pick subjects straight from your Timetable — or use Custom / Other subject',
      'Shows live pending counts right on the menu badge and Home dashboard',
    ],
    accent: 'emerald',
    targetSelector: '[data-tour="sidebar-tasks"]',
    preferredPlacement: 'right',
  },
  {
    id: 'sidebar-calendar',
    badge: 'Button 5 of 13 · Academic & Holidays',
    buttonLabel: 'Calendar',
    title: 'Academic Calendar & MY Holidays',
    description:
      'View the shared Global UniKL Academic Calendar (Oct 2026 – 2027/28), Malaysian Public Holidays (2026–2028), exams, tasks, and campus events in one view.',
    highlights: [
      'Toggle KL, Selangor, or National Only public holidays (Christmas, Raya, CNY & more)',
      'Global Academic Calendar updates automatically across all student accounts',
    ],
    accent: 'emerald',
    targetSelector: '[data-tour="sidebar-calendar"]',
    preferredPlacement: 'right',
    featureVersion: 2,
  },
  {
    id: 'sidebar-news',
    badge: 'Button 6 of 13 · Campus Updates',
    buttonLabel: 'UniKL News',
    title: 'UniKL News & Announcements',
    description:
      'Read upcoming programmes, campus updates, and leadership notices with slideable pop-up highlights, unread badges, and full uncropped posters.',
    highlights: [
      'Tap any poster or Full View to expand it full screen for scanning QR codes',
      'Filter by category and add upcoming programmes to your Calendar in one tap',
    ],
    accent: 'sky',
    targetSelector: '[data-tour="sidebar-news"]',
    preferredPlacement: 'right',
    featureVersion: 2,
    isNew: true,
  },
  {
    id: 'sidebar-finance',
    badge: 'Button 7 of 13 · Tuition & Living',
    buttonLabel: 'Finance',
    title: 'Student Finance & MARA Tracker',
    description:
      'Track Semester Fees, Hostel / Rented House costs, and Registration Fees using 9 verified UniKL Business School (UBIS) Local & International fee presets.',
    highlights: [
      'MARA Loan toggle separates Covered by MARA from your Self-Funded Due',
      'Switch UniKL Hostel, Rented House, or Family & sync fee due dates to Calendar',
    ],
    accent: 'emerald',
    targetSelector: '[data-tour="sidebar-finance"]',
    preferredPlacement: 'right',
    featureVersion: 2,
    isNew: true,
  },
  {
    id: 'sidebar-results',
    badge: 'Button 8 of 13 · Transcript & GPA',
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
    badge: 'Button 9 of 13 · Portfolio',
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
    badge: 'Button 10 of 13 · Focus Mode',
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
    badge: 'Button 11 of 13 · Account & Look',
    buttonLabel: 'Theme & Settings',
    title: 'Profile, Push Alerts, 2FA & Retention',
    description:
      'Edit your profile, configure lock-screen push alerts, enable 2FA security, review the 6-month (180-day) inactive account retention policy, or switch themes.',
    highlights: [
      'Accounts inactive for 180 days are auto-cleaned with 30-day & 7-day email warnings',
      'Includes Android/Samsung push tips and replayable App Guide controls',
    ],
    accent: 'sky',
    targetSelector: '[data-tour="sidebar-settings"]',
    preferredPlacement: 'right',
    featureVersion: 3,
  },
  {
    id: 'ai-study-helper',
    badge: 'Button 12 of 13 · Sidebar AI',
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
  {
    id: 'sidebar-feedback',
    badge: 'Button 13 of 13 · Share Ideas',
    buttonLabel: 'Send Feedback',
    title: 'Share Suggestions & Feedback',
    description:
      'Rate your UniKL Hub experience (1–5 stars) and send suggestions, bug reports, or compliments straight to the developer team.',
    highlights: [
      'Every submission is reviewed directly in the owner Admin Console',
      'Help shape new campus features and improvements for all students',
    ],
    accent: 'indigo',
    targetSelector: '[data-tour="sidebar-feedback"]',
    preferredPlacement: 'right',
  },
];

export const MOBILE_ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'mobile-home',
    badge: 'Button 1 of 14 · Bottom Bar',
    buttonLabel: 'Home',
    title: 'Home Dashboard Overview',
    description:
      'Tap Home anytime to see Today’s Classes, live Study Week badge, Malaysian Public Holiday banners, Quick Launch links, and any Self-Funded Due Finance alert.',
    highlights: [
      'Join online lectures straight in MS Teams app',
      'Shows Week 10 / Study Week / Final Exam live on your schedule',
    ],
    accent: 'amber',
    targetSelector: '[data-tour="mobile-home"]',
    preferredPlacement: 'top',
    requiresMobileDrawer: false,
    featureVersion: 2,
  },
  {
    id: 'mobile-timetable',
    badge: 'Button 2 of 14 · Bottom Bar',
    buttonLabel: 'Timetable',
    title: 'Weekly Class Timetable',
    description:
      'View and manage all Monday–Friday lectures, tutorials, and labs with your live Study Week badge, venues, lecturer details, and quick additions.',
    highlights: [
      'Subjects added here automatically fill Exam, Tasks & Attendance dropdowns',
      'Clean mobile and tablet layout with zero overlapping badges',
    ],
    accent: 'sky',
    targetSelector: '[data-tour="mobile-timetable"]',
    preferredPlacement: 'top',
    requiresMobileDrawer: false,
  },
  {
    id: 'mobile-scan',
    badge: 'Button 3 of 14 · Quick QR Button',
    buttonLabel: 'Scan',
    title: 'QR Attendance Scanner & Campus GPS',
    description:
      'Tap this raised Scan button in class to launch the zoomable QR camera with automatic 500 m campus GPS verification (QCM & Jalan Gurney) or Online Class tagging.',
    highlights: [
      'Stamps On Campus ✓ or Off-Campus Flagged on F2F scans & skips GPS block for Online Classes',
      'Supports 1x–3x pinch/slider zoom, torch toggle, QR upload & UniKL ECITIE handoff',
    ],
    accent: 'indigo',
    targetSelector: '[data-tour="mobile-scan"]',
    preferredPlacement: 'top',
    requiresMobileDrawer: false,
    featureVersion: 3,
  },
  {
    id: 'mobile-tasks',
    badge: 'Button 4 of 14 · Bottom Bar',
    buttonLabel: 'Tasks',
    title: 'Assignments & Deadlines',
    description:
      'Manage quizzes, assignments, and projects with a Timetable Subject Dropdown and urgency badges so you never miss a deadline.',
    highlights: [
      'Dot indicator alerts you whenever pending coursework remains',
      'Supports Custom / Other subject names and 1-tap Submitted toggles',
    ],
    accent: 'emerald',
    targetSelector: '[data-tour="mobile-tasks"]',
    preferredPlacement: 'top',
    requiresMobileDrawer: false,
  },
  {
    id: 'mobile-more',
    badge: 'Button 5 of 14 · Full Menu',
    buttonLabel: 'More',
    title: 'Open More Campus Tools',
    description:
      'Tap More to slide open Calendar, UniKL News, Finance, CGPA Results, Achievements, Pomodoro Time, Settings, AI Study Helper, and Send Feedback.',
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
    badge: 'Button 6 of 14 · Inside Menu',
    buttonLabel: 'Calendar',
    title: 'Academic Calendar & MY Holidays',
    description:
      'Track exams, assignments, the shared Global Academic Calendar (Oct 2026 – 2027/28), and Malaysian Public Holidays (2026–2028) in one place.',
    highlights: [
      'Switch between Kuala Lumpur, Selangor, and National Only holidays',
      'Global Academic Calendar updates automatically for all student accounts',
    ],
    accent: 'emerald',
    targetSelector: '[data-tour="sidebar-calendar"]',
    preferredPlacement: 'bottom',
    requiresMobileDrawer: true,
    featureVersion: 2,
  },
  {
    id: 'drawer-news',
    badge: 'Button 7 of 14 · Inside Menu',
    buttonLabel: 'UniKL News',
    title: 'UniKL News & Announcements',
    description:
      'Check upcoming programmes, campus updates, and leadership notices with slideable pop-up highlights and full uncropped posters.',
    highlights: [
      'Tap Full View on any poster to zoom full screen and scan QR codes',
    ],
    accent: 'sky',
    targetSelector: '[data-tour="sidebar-news"]',
    preferredPlacement: 'bottom',
    requiresMobileDrawer: true,
    featureVersion: 2,
    isNew: true,
  },
  {
    id: 'drawer-finance',
    badge: 'Button 8 of 14 · Inside Menu',
    buttonLabel: 'Finance',
    title: 'Student Finance & MARA Tracker',
    description:
      'Track Semester Fees (9 UBIS presets), Hostel / Rented House costs, and Registration Fees — with a MARA Loan toggle separating Covered by MARA from Self-Funded Due.',
    highlights: [
      'Pick UniKL Hostel, Rented House, or Staying with Family & sync due dates',
    ],
    accent: 'emerald',
    targetSelector: '[data-tour="sidebar-finance"]',
    preferredPlacement: 'bottom',
    requiresMobileDrawer: true,
    featureVersion: 2,
    isNew: true,
  },
  {
    id: 'drawer-results',
    badge: 'Button 9 of 14 · Inside Menu',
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
    badge: 'Button 10 of 14 · Inside Menu',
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
    badge: 'Button 11 of 14 · Inside Menu',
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
    badge: 'Button 12 of 14 · Inside Menu',
    buttonLabel: 'Theme & Settings',
    title: 'Profile, Push Alerts, 2FA & Retention',
    description:
      'Configure lock-screen notifications, update your profile, enable 2FA security, or review the 6-month (180-day) inactive account retention policy.',
    highlights: [
      '180-day auto-cleanup sends 30-day & 7-day email warnings before account removal',
    ],
    accent: 'sky',
    targetSelector: '[data-tour="sidebar-settings"]',
    preferredPlacement: 'top',
    requiresMobileDrawer: true,
    featureVersion: 3,
  },
  {
    id: 'ai-study-helper',
    badge: 'Button 13 of 14 · Inside Menu',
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
  {
    id: 'drawer-feedback',
    badge: 'Button 14 of 14 · Inside Menu',
    buttonLabel: 'Send Feedback',
    title: 'Share Suggestions & Feedback',
    description:
      'Rate UniKL Hub (1–5 stars) and share suggestions, bug reports, or compliments directly with the developer team.',
    highlights: [
      'Help shape new campus features and improvements for all students',
    ],
    accent: 'indigo',
    targetSelector: '[data-tour="sidebar-feedback"]',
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

/**
 * Determines whether existing users should see the one-time "What's New" spotlight
 * covering features added after their last seen App Guide version.
 */
export function shouldAutoShowWhatsNew(
  profile: { onboardingCompleted?: boolean } | null | undefined,
  seenVersion: number | null | undefined,
  currentVersion: number = APP_GUIDE_VERSION
): boolean {
  if (!profile || profile.onboardingCompleted !== true) return false;
  const normalizedSeen =
    typeof seenVersion === 'number' && Number.isFinite(seenVersion) ? seenVersion : 0;
  return normalizedSeen < currentVersion;
}

/**
 * Returns only the steps added or upgraded since `seenVersion`, with clean sequential badges.
 */
export function getWhatsNewStepsForViewport(
  isMobile: boolean,
  seenVersion = 0
): OnboardingStep[] {
  const normalizedSeen =
    typeof seenVersion === 'number' && Number.isFinite(seenVersion) ? seenVersion : 0;
  const all = getOnboardingStepsForViewport(isMobile);
  const filtered = all.filter((step) => (step.featureVersion ?? 1) > normalizedSeen);
  const total = filtered.length;
  return filtered.map((step, idx) => ({
    ...step,
    badge: `What's New · ${idx + 1} of ${total}`,
  }));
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
