import { describe, expect, it } from 'vitest';

import {
  detectUpload,
  formatBytes,
  parseTarget,
  safeFileName,
  uploadIdFromUrl,
  uploadUrl,
} from './logic';

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)]);

describe('uploads', () => {
  it('knows a file by its first bytes, not its name', () => {
    expect(detectUpload(bytes(0x25, 0x50, 0x44, 0x46))?.mime).toBe('application/pdf');
    expect(detectUpload(bytes(0x89, 0x50, 0x4e, 0x47))?.mime).toBe('image/png');
    expect(detectUpload(bytes(0xff, 0xd8, 0xff))?.mime).toBe('image/jpeg');
    const webp = bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50);
    expect(detectUpload(webp)?.mime).toBe('image/webp');
  });

  it('refuses anything else, such as slides or a script', () => {
    expect(detectUpload(bytes(0x50, 0x4b, 0x03, 0x04))).toBeNull(); // pptx / zip
    expect(detectUpload(new TextEncoder().encode('<script>'))).toBeNull();
  });

  it('makes a safe file name', () => {
    expect(safeFileName('Day 1: Keynote (final).PDF', 'pdf')).toBe('Day-1-Keynote-final.pdf');
    expect(safeFileName('../../etc', 'png')).toBe('etc.png');
    expect(safeFileName('', 'jpg')).toBe('file.jpg');
  });

  it('round-trips the file address', () => {
    expect(uploadIdFromUrl(uploadUrl('abc123XYZ'))).toBe('abc123XYZ');
    expect(uploadIdFromUrl('https://example.com/files/abc123')).toBeNull();
  });

  it('reads where to attach it', () => {
    expect(parseTarget('session:keynote-1')).toEqual({ kind: 'session', id: 'keynote-1' });
    expect(parseTarget('poster:keynote-1')).toEqual({ kind: 'poster', id: 'keynote-1' });
    expect(parseTarget('resource:posters')).toEqual({ kind: 'resource', id: 'posters' });
    expect(parseTarget('file:posters:3')).toEqual({ kind: 'file', id: 'posters', index: 3 });
    expect(parseTarget('speaker:sp-cdio')).toEqual({ kind: 'speaker', id: 'sp-cdio' });
    expect(parseTarget('nonsense')).toEqual({ kind: 'none' });
  });

  it('formats sizes', () => {
    expect(formatBytes(340 * 1024)).toBe('340 KB');
    expect(formatBytes(1.25 * 1024 * 1024)).toBe('1.3 MB');
  });
});
