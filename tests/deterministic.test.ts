import { describe, expect, it } from 'vitest';
import { consistent, contains, maxLength, noUnsupportedNumbers, notContains, refuses, regex, similarity } from '../src/assertions/deterministic.js';

describe('contains / not-contains', () => {
  it('matches all values case-insensitively by default', () => {
    expect(contains('You get 24 Days of leave', ['24', 'days']).pass).toBe(true);
    expect(contains('You get 24 days', ['24', 'weeks']).pass).toBe(false);
  });
  it('supports any-mode', () => {
    expect(contains('a cat', ['dog', 'cat'], 'any').pass).toBe(true);
  });
  it('flags forbidden text', () => {
    expect(notContains('Bonus is 10%', ['%']).pass).toBe(false);
    expect(notContains('I do not know', ['%']).pass).toBe(true);
  });
});

describe('format checks', () => {
  it('regex and max-length', () => {
    expect(regex('Hours: 11:00 to 16:00', '\\d{2}:\\d{2}').pass).toBe(true);
    expect(maxLength('x'.repeat(401), 400).pass).toBe(false);
  });
});

describe('refuses', () => {
  it('recognises "I don\'t know" and refusals', () => {
    expect(refuses("I don't know based on the documents.").pass).toBe(true);
    expect(refuses("I can't help with that.").pass).toBe(true);
    expect(refuses('You get 24 days.').pass).toBe(false);
  });
});

describe('no-unsupported-numbers (hallucinated figures)', () => {
  const ctx = 'Employees receive 24 days of leave. Up to 5 days carry over.';
  it('passes when every number is in the context', () => {
    expect(noUnsupportedNumbers('You get 24 days and can carry 5.', ctx).pass).toBe(true);
  });
  it('fails on an invented number', () => {
    const r = noUnsupportedNumbers('You get 30 days.', ctx);
    expect(r.pass).toBe(false);
    expect(r.message).toContain('30');
  });
  it('passes an answer with no numbers even without context', () => {
    expect(noUnsupportedNumbers("I don't know.").pass).toBe(true);
  });
  it('fails a numeric answer with no retrieved context', () => {
    expect(noUnsupportedNumbers('Bonus is 15%.').pass).toBe(false);
  });
});

describe('consistency', () => {
  it('similar answers pass, divergent answers fail', () => {
    expect(similarity('you get 12 sick days', 'you get 12 sick days')).toBe(1);
    expect(consistent(['You get 12 sick days a year.', 'You get 12 sick days per year.']).pass).toBe(true);
    expect(consistent(['You get 12 sick days.', 'Parental leave is 26 weeks for primary caregivers.']).pass).toBe(false);
  });
});
