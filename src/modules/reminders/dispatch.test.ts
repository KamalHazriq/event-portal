import { beforeEach, describe, expect, it, vi } from 'vitest';

// A settings store in memory, standing in for the database every server copy shares.
const rows = new Map<string, string>();
const publish = vi.fn(async () => null);

vi.mock('@/data', () => ({
  getData: () => ({
    settings: {
      get: async (k: string) => rows.get(k) ?? null,
      set: async (k: string, v: string) => {
        rows.set(k, v);
        return { key: k, value: v, updatedAt: '' };
      },
      claim: async (k: string, v: string) => {
        if (rows.has(k)) return false;
        rows.set(k, v);
        return true;
      },
    },
  }),
}));
vi.mock('@/lib/config', () => ({
  getEventConfig: () => ({ event: { timezone: 'Asia/Kuala_Lumpur' } }),
}));
vi.mock('@/modules/announce/publish', () => ({ publishAnnouncement: publish }));

const { dispatchDueReminders } = await import('./dispatch');
const { REMINDERS_KEY, REMINDER_SENT_PREFIX } = await import('./logic');

// 07:00 in Kuala Lumpur is 23:00 UTC the day before.
const NOW = new Date('2026-12-13T23:00:30Z');
const reminder = (id: string) => ({
  id,
  at: '2026-12-14T07:00',
  text: `Bus ${id}`,
  audience: 'everyone' as const,
});

describe('dispatchDueReminders', () => {
  beforeEach(() => {
    rows.clear();
    publish.mockClear();
  });

  it('sends a due reminder once and marks it sent', async () => {
    rows.set(REMINDERS_KEY, JSON.stringify([reminder('r1')]));
    expect(await dispatchDueReminders(NOW)).toBe(1);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(JSON.parse(rows.get(REMINDERS_KEY) ?? '[]')[0].sentAt).toBeTruthy();
    // A second pass (another server copy, a moment later) sends nothing.
    expect(await dispatchDueReminders(NOW)).toBe(0);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('skips a reminder another server copy has already claimed', async () => {
    // That copy claimed it but has not marked the list yet.
    rows.set(REMINDERS_KEY, JSON.stringify([reminder('r1'), reminder('r2')]));
    rows.set(`${REMINDER_SENT_PREFIX}r1`, 'elsewhere');
    expect(await dispatchDueReminders(NOW)).toBe(1);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({ text: 'Bus r2' }));
  });
});
