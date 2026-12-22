import Link from 'next/link';

import { AdminSidebarNav, AdminTabs } from './AdminNav';
import { AdminPhoneSearch } from './AdminPhoneSearch';
import { AdminSearch } from './AdminSearch';
import { Icon } from './icons';
import { capsLabelClass } from '@/components/ui/classes';

type Props = {
  shortName: string;
  operator: string | null;
  mark?: string | null;
  /** Pages switched off in the event file. */
  hidden?: string[];
  /** Test mode: the Tour link shows only while it is on. */
  testMode?: boolean;
};

function Brand({ shortName, mark }: { shortName: string; mark: string | null }) {
  return (
    <Link href="/admin" className="flex items-center gap-2.5 no-underline">
      {mark ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mark} alt="" className="h-7 w-auto shrink-0" />
      ) : (
        <span aria-hidden="true" className="h-5 w-1.5 shrink-0 rounded-full bg-primary" />
      )}
      <span className="leading-tight">
        <span className="block text-base font-bold text-ink">{shortName}</span>
        <span className={capsLabelClass('block text-ink-soft')}>Secretariat</span>
      </span>
    </Link>
  );
}

function SignOut({ operator }: { operator: string }) {
  return (
    <form
      method="post"
      action="/api/admin/sign-out"
      className="flex min-w-0 items-center justify-between gap-2"
    >
      <span className="min-w-0 break-words text-xs text-ink-soft">
        <span className="max-sm:sr-only">Signed in as </span>
        <span className="font-mono font-semibold text-ink">{operator}</span>
      </span>
      <button
        type="submit"
        className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap px-1 text-xs font-semibold text-primary"
      >
        <Icon name="logout" className="size-3.5" />
        Sign out
      </button>
    </form>
  );
}

/**
 * Phones and tablets: the name, sign out and search scroll away with the page,
 * and only the tab row stays pinned at the top, so it never takes a third of
 * the screen. Hidden from laptop width.
 */
export function AdminHeader({ shortName, operator, mark = null, hidden = [] }: Props) {
  const brandRow = (
    <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
      <Brand shortName={shortName} mark={mark} />
      {operator ? (
        <SignOut operator={operator} />
      ) : (
        <Link href="/" className="text-xs font-semibold text-primary">
          Back to the portal
        </Link>
      )}
    </div>
  );
  if (!operator) {
    return (
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/95">{brandRow}</header>
    );
  }
  return (
    <>
      <header className="lg:hidden">
        {brandRow}
        <AdminPhoneSearch hidden={hidden} />
      </header>
      <div className="sticky top-0 z-40 border-b border-line bg-canvas/95 lg:hidden">
        <AdminTabs hidden={hidden} />
      </div>
    </>
  );
}

/** Laptops and up: a fixed sidebar with the brand, the pages and the desk. */
export function AdminSidebar({
  shortName,
  operator,
  mark = null,
  hidden = [],
  testMode = true,
}: Props & { operator: string }) {
  return (
    <aside className="admin-sidebar sticky top-0 hidden h-svh flex-col border-r border-line lg:flex print:hidden">
      <div className="px-6 pb-5 pt-6">
        <Brand shortName={shortName} mark={mark} />
        <div className="mt-4">
          <AdminSearch hidden={hidden} />
        </div>
      </div>
      <AdminSidebarNav hidden={hidden} />
      <div className="space-y-3 border-t border-line px-6 py-4">
        {testMode ? (
          <Link
            href="/admin/tour"
            className="flex items-center gap-2 text-sm font-semibold text-ink-soft no-underline hover:text-ink"
          >
            <Icon name="book" className="size-4" />
            Tour (demo the portal)
          </Link>
        ) : null}
        <Link
          href="/"
          className="flex items-center gap-2 text-sm font-semibold text-ink-soft no-underline hover:text-ink"
        >
          <Icon name="external" className="size-4" />
          Attendee view
        </Link>
        <SignOut operator={operator} />
      </div>
    </aside>
  );
}
