import { EventSplash } from '@/components/EventSplash';

/**
 * The first steps on a new phone, on their own like the event code page: no
 * header, menu or footer, just one card in the middle of the screen, so
 * nothing else of the portal shows until the person has said who they are.
 */
export default function GateLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="flex min-h-dvh items-center justify-center px-4 py-10">
      {/* Opens with the splash when arriving straight from the event code. */}
      <EventSplash />
      <div className="w-full max-w-md">{children}</div>
    </main>
  );
}
