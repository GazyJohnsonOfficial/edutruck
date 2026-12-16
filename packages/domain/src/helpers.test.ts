import { describe, expect, it } from 'vitest';
import { formatPesewas, parsePesewas, scoreText } from './index';

describe('formatPesewas', () => {
  it('formats pesewas as GHS', () => {
    expect(formatPesewas(125050)).toBe('GH₵1,250.50');
  });
});

describe('parsePesewas', () => {
  it('parses cedi strings to pesewas', () => {
    expect(parsePesewas('1,250.50')).toBe(125050);
    expect(parsePesewas('20')).toBe(2000);
    expect(parsePesewas('0.05')).toBe(5);
    expect(parsePesewas('abc')).toBeNull();
    expect(parsePesewas('1.999')).toBeNull();
  });
});

describe('scoreText', () => {
  it('passes display strings through and pads integers', () => {
    expect(scoreText('65.67')).toBe('65.67');
    expect(scoreText('70')).toBe('70.00');
  });
});
