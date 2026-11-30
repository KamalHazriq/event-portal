import { describe, expect, it } from 'vitest';

import { buttonClass, capsLabelClass, cx, fieldClass } from './classes';

describe('cx', () => {
  it('joins and drops blanks', () => {
    expect(cx('a  b', ' c ')).toBe('a b c');
  });

  it('lets a display class from the caller replace inline-flex', () => {
    expect(cx('inline-flex items-center', 'flex w-full')).toBe('items-center flex w-full');
  });

  it('lets the caller change one property without a clash', () => {
    expect(cx('rounded-lg px-4 text-ink text-sm', 'rounded-full text-primary')).toBe(
      'px-4 text-sm rounded-full text-primary',
    );
  });

  it('replaces the border colour but keeps the border width', () => {
    expect(cx('border border-line', 'border-canvas/30 border-2')).toBe(
      'border border-canvas/30 border-2',
    );
  });

  it('keeps inline-flex when the caller only changes display at a breakpoint', () => {
    expect(cx('inline-flex', 'sm:hidden')).toBe('inline-flex sm:hidden');
  });
});

describe('buttonClass', () => {
  it('is 44 px high in every size', () => {
    for (const size of ['sm', 'md', 'lg'] as const) {
      expect(buttonClass('primary', size)).toMatch(/min-h-1[12]/);
    }
  });

  it('marks the element as a button for the shared hover and press', () => {
    expect(buttonClass('secondary').split(' ')).toContain('btn');
  });

  it('puts the caller extras last', () => {
    expect(buttonClass('primary', 'md', 'mt-3 w-full').endsWith('mt-3 w-full')).toBe(true);
  });
});

describe('fieldClass and capsLabelClass', () => {
  it('draws a field with a border, so the 3:1 edge colour applies', () => {
    expect(fieldClass().split(' ')).toContain('border');
  });

  it('uses the label tracking token', () => {
    expect(capsLabelClass()).toContain('tracking-label');
  });
});
