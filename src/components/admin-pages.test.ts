import { describe, expect, it } from 'vitest';

import { ADMIN_PAGES, eventOnlyPages, hiddenAdminPages, visibleGroups } from './admin-pages';

const features = { committees: false, doorGift: true, nameTags: false };
const names = (hidden: string[]) =>
  visibleGroups(hidden).flatMap((g) => g.pages.map((p) => p.href));

describe('the secretariat menu', () => {
  it('shows the event-day pages until the event is over', () => {
    const before = names(hiddenAdminPages(features, false));
    expect(before).toContain('/admin/desk');
    expect(before).toContain('/admin/big-screen');
  });

  it('keeps only the results and content pages afterwards, with no empty section', () => {
    const hidden = hiddenAdminPages(features, false, true);
    const after = names(hidden);
    expect(after).not.toContain('/admin/desk');
    expect(after).toEqual(
      expect.arrayContaining(['/admin/reports', '/admin/feedback', '/admin/photos']),
    );
    expect(visibleGroups(hidden).map((g) => g.slug)).not.toContain('archive');
  });

  it('loses no page: each is in the menu, on Overview, or switched off', () => {
    const off = hiddenAdminPages(features, false);
    const listed = [
      ...names(hiddenAdminPages(features, false, true)),
      ...eventOnlyPages(off).map((p) => p.href),
      ...off,
    ];
    expect([...listed].sort()).toEqual(ADMIN_PAGES.map((p) => p.href).sort());
  });
});
