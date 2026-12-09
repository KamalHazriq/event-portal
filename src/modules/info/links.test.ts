import { describe, expect, it } from 'vitest';

import { infoActions, infoText, phoneDigits } from './links';

describe('Venue info buttons', () => {
  it('turns a Malaysian mobile number into the international form', () => {
    expect(phoneDigits('012-345 6789')).toBe('60123456789');
    expect(phoneDigits('+60 12 345 6789')).toBe('60123456789');
  });

  it('gives a phone number Call and WhatsApp', () => {
    expect(infoActions('Secretariat', 'Aina, 012-345 6789')).toEqual([
      { kind: 'call', href: 'tel:+60123456789' },
      { kind: 'whatsapp', href: 'https://wa.me/60123456789' },
    ]);
  });

  it('gives a landline Call only, and 999 a Call button', () => {
    expect(infoActions('Hotel front desk', '+603-5115 8555')).toEqual([
      { kind: 'call', href: 'tel:+60351158555' },
    ]);
    expect(infoActions('Emergency', 'Police, ambulance and fire: 999')).toEqual([
      { kind: 'call', href: 'tel:999' },
    ]);
  });

  it('gives a place a Google Maps button, and a time nothing', () => {
    expect(infoActions('Nearest mosque', 'Masjid Example')[0]?.kind).toBe('maps');
    expect(infoActions('Hotel check in', 'From 3:00 pm')).toEqual([]);
  });

  it('names a link button after the word before it, and drops both from the words', () => {
    const text = 'Level 12, 7 am to 10:30 pm. Menu: https://example.org/menu.pdf';
    expect(infoActions('Ambrosia', text)).toEqual([
      { kind: 'link', href: 'https://example.org/menu.pdf', label: 'Menu' },
    ]);
    expect(infoText(text)).toBe('Level 12, 7 am to 10:30 pm');
  });

  it('gives a Teams link its own button and keeps the words short', () => {
    const text = 'Secretariat chat https://teams.microsoft.com/l/chat/abc';
    expect(infoActions('Teams', text)).toEqual([
      { kind: 'teams', href: 'https://teams.microsoft.com/l/chat/abc' },
    ]);
    expect(infoText(text)).toBe('Secretariat chat');
  });
});
