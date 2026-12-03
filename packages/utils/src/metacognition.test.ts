import { describe, it, expect } from 'vitest';
import {
  normalizeChips, estimateDelta, formatEstimateDelta, estimateErrorRatio, isLateCompletion,
} from './metacognition.js';

describe('normalizeChips', () => {
  it('strips #, trims, dedupes and drops blanks', () => {
    expect(normalizeChips(['#돌발일정', ' 돌발일정 ', '', '##에너지부족', '  '])).toEqual(['돌발일정', '에너지부족']);
  });
  it('caps count and length', () => {
    const many = Array.from({ length: 15 }, (_, i) => `c${i}`);
    expect(normalizeChips(many)).toHaveLength(10);
    expect(normalizeChips(['x'.repeat(60)])[0]).toHaveLength(40);
  });
});

describe('estimateDelta', () => {
  it('is null when estimate or actual is missing', () => {
    expect(estimateDelta(null, 30)).toBeNull();
    expect(estimateDelta(undefined, 30)).toBeNull();
    expect(estimateDelta(0, 30)).toBeNull();
    expect(estimateDelta(30, null)).toBeNull();
    expect(estimateDelta(30, 0)).toBeNull();
  });
  it('is actual minus estimate', () => {
    expect(estimateDelta(30, 45)).toBe(15);
    expect(estimateDelta(30, 20)).toBe(-10);
    expect(estimateDelta(30, 30)).toBe(0);
  });
});

describe('formatEstimateDelta', () => {
  it('formats over, under and exact', () => {
    expect(formatEstimateDelta(15)).toBe('+15분 초과');
    expect(formatEstimateDelta(-10)).toBe('-10분 단축');
    expect(formatEstimateDelta(0)).toBe('예상대로');
    expect(formatEstimateDelta(90)).toBe('+1시간 30분 초과');
    expect(formatEstimateDelta(-120)).toBe('-2시간 단축');
  });
});

describe('estimateErrorRatio', () => {
  it('uses absolute error over estimate and never divides by zero', () => {
    expect(estimateErrorRatio(60, 90)).toBe(0.5);
    expect(estimateErrorRatio(60, 30)).toBe(0.5);
    expect(estimateErrorRatio(0, 30)).toBeNull();
  });
});

describe('isLateCompletion', () => {
  const at = (h: number) => new Date(2026, 11, 3, h, 0);
  it('is late when actual exceeds estimate', () => {
    expect(isLateCompletion({ estimatedMins: 30, actualMins: 31, completedAt: at(9) })).toBe(true);
  });
  it('is late when finished after the last block ended', () => {
    expect(isLateCompletion({ lastBlockEnd: at(10), completedAt: at(11) })).toBe(true);
    expect(isLateCompletion({ lastBlockEnd: at(10), completedAt: at(9) })).toBe(false);
  });
  it('is not late without estimate, actual or block', () => {
    expect(isLateCompletion({ completedAt: at(9) })).toBe(false);
    expect(isLateCompletion({ estimatedMins: 30, actualMins: 30, completedAt: at(9) })).toBe(false);
  });
});
