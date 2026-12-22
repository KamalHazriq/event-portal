'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import {
  ADMIN_PAGES,
  groupHref,
  visibleGroups,
  ADMIN_GROUPS,
  type AdminGroup,
  type AdminPage,
} from './admin-pages';
import { Icon } from './icons';

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The group the current page belongs to, if any (its own page counts). */
function activeGroup(pathname: string) {
  return ADMIN_GROUPS.find(
    (g) => isActive(pathname, groupHref(g)) || g.pages.some((p) => isActive(pathname, p.href)),
  );
}

/** Where a section goes: its own list, or straight to the page when it has only one. */
function sectionLink(g: AdminGroup): AdminPage {
  const only = g.pages.length === 1 ? g.pages[0] : undefined;
  if (only) return only;
  return {
    href: groupHref(g),
    label: g.name,
    title: g.name,
    description: '',
    icon: g.slug === 'more' || g.slug === 'archive' ? 'folder' : g.pages[0]!.icon,
  };
}

/**
 * The phone tab row: Overview, one tab per section (each opens a page that
 * lists its pages), and the page you are on when it is inside a section.
 */
function tabPages(pathname: string, hidden: string[]): AdminPage[] {
  const overview: AdminPage = {
    href: '/admin',
    label: 'Overview',
    title: 'Overview',
    description: '',
    icon: 'home',
  };
  const sections = visibleGroups(hidden).map(sectionLink);
  // Also named when it is not in the menu, so you always see where you are.
  const current = ADMIN_PAGES.find((page) => isActive(pathname, page.href));
  return [overview, ...sections, ...(current ? [current] : [])];
}

/** Short names for the phone tabs, so all six fit side by side at 320 px. */
const SHORT: Record<string, string> = {
  Overview: 'Home',
  'On the Day': 'Day',
  'Engage the Room': 'Engage',
  Headcount: 'Count',
  Committees: 'Papers',
};

/**
 * Phones and tablets: Overview and the five sections side by side, all on screen, and
 * the page you are on underneath, so nothing hides off the edge.
 */
export function AdminTabs({ hidden = [] }: { hidden?: string[] }) {
  const pathname = usePathname();
  const pages = tabPages(pathname, hidden);
  const count = visibleGroups(hidden).length + 1;
  const sections = pages.slice(0, count);
  const current = pages[count];
  const group = activeGroup(pathname);

  return (
    <nav aria-label="Secretariat" className="px-2 lg:hidden">
      <ul className="grid auto-cols-fr grid-flow-col">
        {sections.map((page) => {
          const active =
            page.href === '/admin'
              ? pathname === '/admin'
              : isActive(pathname, page.href) ||
                (group !== undefined && groupHref(group) === page.href);
          return (
            <li key={page.href} className="min-w-0">
              <Link
                href={page.href}
                // Screen readers hear the full name; it has to contain the words shown.
                aria-label={
                  page.label.includes(SHORT[page.label] ?? page.label) ? page.label : undefined
                }
                aria-current={
                  page.href === '/admin'
                    ? pathname === '/admin'
                      ? 'page'
                      : undefined
                    : isActive(pathname, page.href)
                      ? 'page'
                      : undefined
                }
                className={[
                  'flex min-h-12 flex-col items-center justify-center gap-0.5 border-b-2 px-0.5 py-1.5 text-label font-semibold no-underline transition-colors',
                  active
                    ? 'border-primary text-primary'
                    : 'border-transparent text-ink-soft hover:text-ink',
                ].join(' ')}
              >
                <Icon name={page.icon} className="size-4" />
                <span className="max-w-full truncate">{SHORT[page.label] ?? page.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {current ? (
        <p className="flex items-center gap-1.5 px-2 pt-2 text-sm font-semibold text-ink">
          <Icon name={current.icon} className="size-4 text-primary" />
          <span className="text-ink-soft">{group?.name ?? ''}</span>
          <span aria-hidden="true" className="text-ink-soft">
            ›
          </span>
          <Link href={current.href} aria-current="page" className="text-primary no-underline">
            {current.label}
          </Link>
        </p>
      ) : null}
    </nav>
  );
}

/** Laptops and up: a sidebar with the pages grouped by when they are used. */
export function AdminSidebarNav({ hidden = [] }: { hidden?: string[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Secretariat" className="flex-1 overflow-y-auto px-3 pb-4">
      <Link
        href="/admin"
        aria-current={pathname === '/admin' ? 'page' : undefined}
        className={[
          'side-link mb-2 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold no-underline',
          pathname === '/admin' ? 'is-active' : '',
        ].join(' ')}
      >
        <Icon name="home" />
        Overview
      </Link>
      {visibleGroups(hidden).map((group) => {
        const only = group.pages.length === 1 ? group.pages[0] : undefined;
        if (only) {
          const active = isActive(pathname, only.href);
          return (
            <Link
              key={group.slug}
              href={only.href}
              aria-current={active ? 'page' : undefined}
              className={[
                'side-link mt-2 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold no-underline',
                active ? 'is-active' : '',
              ].join(' ')}
            >
              <Icon name={only.icon} />
              {only.label}
            </Link>
          );
        }
        const here = activeGroup(pathname)?.slug === group.slug;
        const onHub = pathname === groupHref(group);
        return (
          <div key={group.slug} className="mt-2">
            <Link
              href={groupHref(group)}
              aria-current={onHub ? 'page' : undefined}
              aria-expanded={here}
              className={[
                'side-link flex items-center justify-between rounded-lg px-3 py-2 text-sm font-bold no-underline',
                onHub ? 'is-active' : '',
              ].join(' ')}
            >
              {group.name}
              <span aria-hidden="true" className="text-xs text-ink-soft">
                {here ? '▾' : '▸'}
              </span>
            </Link>
            {here ? (
              <ul className="mt-0.5 space-y-0.5 border-l border-line pl-2 ml-3">
                {group.pages.map((page) => {
                  const active = isActive(pathname, page.href);
                  return (
                    <li key={page.href}>
                      <Link
                        href={page.href}
                        aria-current={active ? 'page' : undefined}
                        className={[
                          'side-link flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold no-underline',
                          active ? 'is-active' : '',
                        ].join(' ')}
                      >
                        <Icon name={page.icon} />
                        {page.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
