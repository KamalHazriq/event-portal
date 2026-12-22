import type { IconName } from './icons';

/**
 * Every secretariat page, grouped by when it is used. The sidebar, the phone
 * tab row and the secretariat home all read this, so a page is added in one
 * place.
 */
export type AdminPage = {
  href: string;
  label: string;
  title: string;
  description: string;
  icon: IconName;
};

/**
 * A group of pages. A folded group sits at the foot of the menu: "More" for
 * pages used now and then (reports, polls), "Archive" for pages done with
 * once the event is running (setup, printing, testing, the Slido backup).
 * Archived pages still open from their address and the search.
 */
export type AdminGroup = {
  name: string;
  /** The address of the group's own page, which lists all its pages: /admin/<slug>. */
  slug: string;
  folded?: boolean;
  pages: AdminPage[];
};

export const groupHref = (group: AdminGroup): string => `/admin/${group.slug}`;

export const ADMIN_GROUPS: AdminGroup[] = [
  {
    name: 'On the Day',
    slug: 'on-the-day',
    pages: [
      {
        href: '/admin/desk',
        label: 'Desk',
        title: 'Registration desk',
        description: 'Scan or search to check people in.',
        icon: 'scan',
      },
      {
        href: '/admin/headcount',
        label: 'Headcount',
        title: 'Headcount',
        description: 'Who has arrived, and who is still missing.',
        icon: 'users',
      },
      {
        href: '/admin/live',
        label: 'Live',
        title: 'Live control',
        description: 'What is on now. Hold it, or start the next one.',
        icon: 'live',
      },
      {
        href: '/admin/big-screen',
        label: 'Stage Control',
        title: 'Stage control',
        description: 'What the projector shows: cues, countdown, draws and polls.',
        icon: 'monitor',
      },
    ],
  },
  {
    name: 'Engage the Room',
    slug: 'engage-the-room',
    pages: [
      {
        href: '/admin/comments',
        label: 'Comments',
        title: 'Comments and reactions',
        description: 'Approve comments on each talk. See live reactions.',
        icon: 'message',
      },
      {
        href: '/admin/photos',
        label: 'Photos',
        title: 'Photo wall',
        description: 'Approve photos for the wall and the big screen.',
        icon: 'image',
      },
      {
        href: '/admin/announce',
        label: 'Announce',
        title: 'Announcements',
        description: 'Send a message to every phone.',
        icon: 'megaphone',
      },
      {
        href: '/admin/lucky-draw',
        label: 'Lucky Draw',
        title: 'Lucky draw',
        description: 'Draw winners from people checked in. Nobody wins twice.',
        icon: 'ticket',
      },
      {
        href: '/admin/name-picker',
        label: 'Name Picker',
        title: 'Name picker',
        description: 'Pick someone at random to speak or answer.',
        icon: 'dice',
      },
      {
        href: '/admin/facts',
        label: 'Did You Know',
        title: 'Did you know',
        description: 'The facts on the attendee Home page.',
        icon: 'bulb',
      },
      {
        href: '/admin/insights',
        label: 'Insights',
        title: 'Insights',
        description: 'What needs attention, and the busiest moments.',
        icon: 'chart',
      },
    ],
  },
  {
    name: 'Set Up',
    slug: 'set-up',
    pages: [
      {
        href: '/admin/agenda',
        label: 'Agenda',
        title: 'Agenda',
        description: 'Change sessions, times, rooms, speakers, speaker photos and posters.',
        icon: 'calendar',
      },
      {
        href: '/admin/event-info',
        label: 'Event Info',
        title: 'Event info',
        description:
          'Event details, opening splash, portal style, venue info, resources and uploads.',
        icon: 'book',
      },
      {
        href: '/admin/attendees',
        label: 'Attendees',
        title: 'Attendees',
        description: 'Upload the list. Add, edit or remove people.',
        icon: 'users',
      },
    ],
  },
  {
    name: 'More',
    slug: 'more',
    folded: true,
    pages: [
      {
        href: '/admin/points',
        label: 'Points',
        title: 'Points',
        description: 'Where each person’s points come from.',
        icon: 'star',
      },
      {
        href: '/admin/feedback',
        label: 'Feedback',
        title: 'Feedback',
        description: 'Session ratings and comments.',
        icon: 'star',
      },
      {
        href: '/admin/polls',
        label: 'Polls',
        title: 'Polls',
        description: 'Slido backup: open, close and reveal polls.',
        icon: 'poll',
      },
      {
        href: '/admin/reports',
        label: 'Reports',
        title: 'Reports',
        description: 'Download the event as Excel or a PDF summary.',
        icon: 'chart',
      },
      {
        href: '/admin/faces',
        label: 'Face search',
        title: 'Face search',
        description: 'How many wall photos are ready for “Find photos of me”.',
        icon: 'scan',
      },
      {
        href: '/admin/setup',
        label: 'Set up an event',
        title: 'Set up an event',
        description: 'The next event from one Excel file: agenda, speakers, people.',
        icon: 'folder',
      },
      {
        href: '/admin/admins',
        label: 'Admins',
        title: 'Admins',
        description: 'Desks signed in, and what each one did.',
        icon: 'shield',
      },
    ],
  },
  {
    name: 'Archive',
    slug: 'archive',
    folded: true,
    pages: [
      {
        href: '/admin/runbook',
        label: 'Runbook',
        title: 'Event-day runbook',
        description: 'The plan for each day, and who does what. Printable.',
        icon: 'book',
      },
      {
        href: '/admin/screensaver',
        label: 'Screensaver',
        title: 'Screensaver',
        description: 'What plays on the big screen during breaks.',
        icon: 'film',
      },
      {
        href: '/admin/door-gifts',
        label: 'Door Gifts',
        title: 'Door gifts',
        description: 'Gift stock, and who got what.',
        icon: 'gift',
      },
      {
        href: '/admin/tour',
        label: 'Tour',
        title: 'Tour',
        description: 'Demo the portal, step by step.',
        icon: 'book',
      },
      {
        href: '/admin/test-plan',
        label: 'Test Plan',
        title: 'Test plan',
        description: 'Check everything before the event. Tick as you go.',
        icon: 'shield',
      },
      {
        href: '/admin/device-check',
        label: 'Device Check',
        title: 'Device check',
        description: 'Test camera, alerts, speed and clock on each device.',
        icon: 'monitor',
      },
      {
        href: '/admin/name-tags',
        label: 'Name Tags',
        title: 'Name tags',
        description: 'Print name tags with the portal QR.',
        icon: 'tag',
      },
      {
        href: '/admin/qr-assets',
        label: 'QR Assets',
        title: 'QR assets',
        description: 'Print table tents. Get the portal QR for slides.',
        icon: 'qr',
      },
      {
        href: '/admin/qa',
        label: 'Q&A',
        title: 'Q&A queue',
        description: 'Slido backup: approve, pin and answer questions.',
        icon: 'message',
      },
      {
        href: '/admin/committees',
        label: 'Committees',
        title: 'Committee summary',
        description: 'Upload a committee Excel. Choose who sees it.',
        icon: 'folder',
      },
      {
        href: '/admin/notifications',
        label: 'Test Notifications',
        title: 'Test notifications',
        description: 'Send a test alert to this device.',
        icon: 'bell',
      },
    ],
  },
];

export const ADMIN_PAGES: AdminPage[] = ADMIN_GROUPS.flatMap((g) => g.pages);

/** The pages in the everyday menu, without the folded "More" and "Archive" groups. */
export const EVERYDAY_PAGES: AdminPage[] = ADMIN_GROUPS.filter((g) => !g.folded).flatMap(
  (g) => g.pages,
);

export function findGroup(slug: string): AdminGroup | undefined {
  return ADMIN_GROUPS.find((g) => g.slug === slug);
}

/**
 * Pages only of use before or during the event. Once it is over they leave
 * the menu and are listed in one place, on Overview, for the next event.
 */
const EVENT_ONLY = new Set([
  '/admin/desk',
  '/admin/live',
  '/admin/big-screen',
  '/admin/lucky-draw',
  '/admin/name-picker',
  '/admin/screensaver',
  '/admin/door-gifts',
  '/admin/runbook',
  '/admin/tour',
  '/admin/test-plan',
  '/admin/device-check',
  '/admin/name-tags',
  '/admin/qr-assets',
  '/admin/qa',
  '/admin/notifications',
]);

/** The event-only pages that are switched on. */
export function eventOnlyPages(hidden: string[]): AdminPage[] {
  return ADMIN_PAGES.filter((p) => EVENT_ONLY.has(p.href) && !hidden.includes(p.href));
}

/** The menu's groups with only the pages on show; an empty group is left out. */
export function visibleGroups(hidden: string[]): AdminGroup[] {
  return ADMIN_GROUPS.map((g) => ({
    ...g,
    pages: g.pages.filter((p) => !hidden.includes(p.href)),
  })).filter((g) => g.pages.length > 0);
}

/** Pages of modules switched off in the event file: kept out of every menu. */
export function hiddenAdminPages(
  features: { committees: boolean; doorGift: boolean; nameTags: boolean },
  testMode = true,
  /** The event has ended, so its event-only pages go too. */
  over = false,
): string[] {
  return [
    ...(over ? EVENT_ONLY : []),
    // The testing pages go when test mode is switched off.
    ...(testMode ? [] : ['/admin/test-plan', '/admin/tour']),
    ...(features.committees ? [] : ['/admin/committees']),
    ...(features.doorGift ? [] : ['/admin/door-gifts']),
    // Still opens from its address, just not listed.
    ...(features.nameTags ? [] : ['/admin/name-tags']),
  ];
}
