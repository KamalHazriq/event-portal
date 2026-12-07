import { describe, expect, it } from 'vitest';

import {
  commentStarter,
  COMMENT_STARTERS,
  isInteractiveSession,
  isReactionKind,
  MAX_COMMENT,
  publicComments,
  reactionEmoji,
  reactionsOpen,
  validateComment,
  screenComments,
} from './logic';

describe('reactions', () => {
  const talk = { date: '2026-12-14', startMinutes: 600, endMinutes: 660 };

  it('are open during the talk and for ten minutes after, on its day only', () => {
    expect(reactionsOpen(talk, { date: '2026-12-14', minutes: 599 })).toBe(false);
    expect(reactionsOpen(talk, { date: '2026-12-14', minutes: 600 })).toBe(true);
    expect(reactionsOpen(talk, { date: '2026-12-14', minutes: 669 })).toBe(true);
    expect(reactionsOpen(talk, { date: '2026-12-14', minutes: 670 })).toBe(false);
    expect(reactionsOpen(talk, { date: '2026-12-15', minutes: 620 })).toBe(false);
  });

  it('knows its four kinds and nothing else', () => {
    expect(isReactionKind('clap')).toBe(true);
    expect(isReactionKind('boo')).toBe(false);
    expect(reactionEmoji('fire')).toBe('🔥');
  });
});

describe('comments', () => {
  it('refuses empty, too long, and too many', () => {
    expect(validateComment({ text: '  ' })).toEqual({
      ok: false,
      problem: 'empty',
    });
    expect(validateComment({ text: 'x'.repeat(MAX_COMMENT + 1) })).toEqual({
      ok: false,
      problem: 'too-long',
    });
    expect(validateComment({ text: 'Great talk' })).toEqual({ ok: true });
  });

  it('knows the quick starts, and a bare one is not a comment yet', () => {
    expect(commentStarter('I like the fact that it was short')?.kind).toBe('like');
    expect(commentStarter('i wish we had more time')?.kind).toBe('wish');
    expect(commentStarter('I wonder how this scales')?.kind).toBe('wonder');
    expect(commentStarter('Great talk')).toBeNull();
    expect(commentStarter('I wished for more')).toBeNull();
    for (const s of COMMENT_STARTERS) {
      expect(validateComment({ text: s.text })).toEqual({ ok: false, problem: 'empty' });
      expect(validateComment({ text: `${s.text}it worked` })).toEqual({ ok: true });
    }
  });

  it('shows approved only, most liked first, then oldest', () => {
    const list = [
      { id: 'a', status: 'approved' as const, likes: 1, createdAt: '2026-12-14T02:00:00Z' },
      { id: 'b', status: 'pending' as const, likes: 9, createdAt: '2026-12-14T01:00:00Z' },
      { id: 'c', status: 'approved' as const, likes: 3, createdAt: '2026-12-14T03:00:00Z' },
      { id: 'd', status: 'approved' as const, likes: 1, createdAt: '2026-12-14T01:30:00Z' },
      { id: 'e', status: 'hidden' as const, likes: 5, createdAt: '2026-12-14T01:00:00Z' },
    ];
    expect(publicComments(list).map((c) => c.id)).toEqual(['c', 'd', 'a']);
  });
});

describe('the projector comments', () => {
  const c = (
    id: string,
    createdAt: string,
    status: 'approved' | 'pending' | 'hidden',
    likes = 0,
  ) => ({
    id,
    createdAt,
    status,
    likes,
  });

  it('shows approved comments, newest first, whatever the likes', () => {
    const list = [
      c('a', '2026-12-14T10:00:00Z', 'approved', 9),
      c('b', '2026-12-14T10:05:00Z', 'approved', 0),
      c('c', '2026-12-14T10:10:00Z', 'pending'),
      c('d', '2026-12-14T10:07:00Z', 'hidden'),
    ];
    expect(screenComments(list).map((x) => x.id)).toEqual(['b', 'a']);
  });
});

describe('isInteractiveSession', () => {
  it('leaves out logistics, meals, breaks and plain sessions', () => {
    expect(isInteractiveSession({ type: 'talk' })).toBe(true);
    expect(isInteractiveSession({ type: 'meal' })).toBe(false);
    expect(isInteractiveSession({ type: 'talk', plain: true })).toBe(false);
    expect(isInteractiveSession({ type: 'activity', plain: false })).toBe(true);
  });
});
