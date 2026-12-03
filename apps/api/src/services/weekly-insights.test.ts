import { describe, it, expect } from 'vitest';
import { buildWeeklyInsights, mondayOf, topChips, localDate } from './weekly-insights.js';

const base = { timezone: 'Asia/Seoul', planned: [], reasons: [], completedForAccuracy: [], mostRolled: [] };

describe('mondayOf', () => {
  it('returns the Monday of the week, Sunday belonging to the week before', () => {
    expect(mondayOf('2026-12-03')).toBe('2026-11-30'); // Thursday
    expect(mondayOf('2026-11-30')).toBe('2026-11-30'); // Monday
    expect(mondayOf('2026-12-06')).toBe('2026-11-30'); // Sunday
    expect(mondayOf('2027-01-01')).toBe('2026-12-28'); // across a year
  });
});

describe('buildWeeklyInsights', () => {
  it('has seven days and null rates with nothing planned (no divide by zero)', () => {
    const r = buildWeeklyInsights({ ...base, weekStart: '2026-11-30' });
    expect(r.days.map((d) => d.date)).toEqual([
      '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
    ]);
    expect(r.days.every((d) => d.rate === null)).toBe(true);
    expect(r.totals.rate).toBeNull();
    expect(r.accuracy).toHaveLength(8);
    expect(r.accuracy.every((a) => a.meanError === null)).toBe(true);
  });

  it('counts completion per day and keeps won\'t-do out of the denominator', () => {
    const done = new Date('2026-12-01T03:00:00Z');
    const r = buildWeeklyInsights({
      ...base,
      weekStart: '2026-11-30',
      planned: [
        { scheduledDate: '2026-12-01', completedAt: done, wontDoAt: null },
        { scheduledDate: '2026-12-01', completedAt: null, wontDoAt: null },
        { scheduledDate: '2026-12-01', completedAt: null, wontDoAt: done },
        { scheduledDate: '2026-12-07', completedAt: done, wontDoAt: null }, // next week: ignored
        { scheduledDate: '2026-11-29', completedAt: done, wontDoAt: null }, // last week: ignored
      ],
    });
    const tue = r.days[1]!;
    expect(tue).toMatchObject({ planned: 3, completed: 1, wontDo: 1, rate: 0.5 });
    expect(r.totals).toMatchObject({ planned: 3, completed: 1, wontDo: 1, rate: 0.5 });
  });

  it('rate is null when every planned task was won\'t-do', () => {
    const r = buildWeeklyInsights({
      ...base, weekStart: '2026-11-30',
      planned: [{ scheduledDate: '2026-11-30', completedAt: null, wontDoAt: new Date() }],
    });
    expect(r.days[0]!.rate).toBeNull();
  });

  it('buckets accuracy by the user\'s local week', () => {
    // 2026-11-29T16:00Z is Monday 01:00 in Seoul but still Sunday in UTC.
    const r = buildWeeklyInsights({
      ...base, weekStart: '2026-11-30',
      completedForAccuracy: [
        { completedAt: new Date('2026-11-29T16:00:00Z'), estimatedMins: 60, actualMins: 90 },
        { completedAt: new Date('2026-12-02T03:00:00Z'), estimatedMins: 60, actualMins: 30 },
        { completedAt: new Date('2026-12-02T03:00:00Z'), estimatedMins: null, actualMins: 30 },
        { completedAt: new Date('2026-12-02T03:00:00Z'), estimatedMins: 60, actualMins: 0 },
        { completedAt: new Date('2026-11-29T14:00:00Z'), estimatedMins: 10, actualMins: 20 }, // Sun 23:00 Seoul
      ],
    });
    const thisWeek = r.accuracy[7]!;
    expect(thisWeek.weekStart).toBe('2026-11-30');
    expect(thisWeek).toMatchObject({ meanError: 0.5, samples: 2 });
    expect(r.accuracy[6]).toMatchObject({ weekStart: '2026-11-23', meanError: 1, samples: 1 });
    expect(localDate(new Date('2026-11-29T16:00:00Z'), 'Asia/Seoul')).toBe('2026-11-30');
  });

  it('ranks reasons per kind', () => {
    const r = buildWeeklyInsights({
      ...base, weekStart: '2026-11-30',
      reasons: [
        { kind: 'late', chips: ['예상시간초과', '돌발일정'] },
        { kind: 'late', chips: ['예상시간초과'] },
        { kind: 'wont_do', chips: ['우선순위밀림'] },
      ],
    });
    expect(r.topReasons.late).toEqual([
      { chip: '예상시간초과', count: 2 },
      { chip: '돌발일정', count: 1 },
    ]);
    expect(r.topReasons.wont_do).toEqual([{ chip: '우선순위밀림', count: 1 }]);
    expect(r.topReasons.incomplete).toEqual([]);
    expect(r.topReasons.all[0]).toEqual({ chip: '예상시간초과', count: 2 });
  });

  it('topChips keeps only three', () => {
    expect(topChips([{ kind: 'late', chips: ['a', 'b', 'c', 'd'] }])).toHaveLength(3);
  });
});

describe('startRate', () => {
  // Seoul: 10:00 local = 01:00Z
  const blk = (date: string, startTime: string, startedAt: string | null) => ({
    date, startTime, endTime: '23:00', startedAt: startedAt ? new Date(startedAt) : null,
  });

  it('counts blocks started within ten minutes of their start, per day', () => {
    const r = buildWeeklyInsights({
      ...base,
      weekStart: '2026-11-30',
      now: new Date('2026-12-02T12:00:00Z'),
      blocks: [
        blk('2026-11-30', '10:00', '2026-11-30T01:08:00Z'), // on time
        blk('2026-11-30', '14:00', '2026-11-30T05:25:00Z'), // 25 min late
        blk('2026-12-01', '09:00', null), // never started
        blk('2026-12-01', '11:00', '2026-12-01T01:52:00Z'), // 8 min early
      ],
    });
    expect(r.startRate.total).toBe(4);
    expect(r.startRate.onTime).toBe(2);
    expect(r.startRate.rate).toBe(0.5);
    expect(r.startRate.days[0]).toMatchObject({ total: 2, onTime: 1, rate: 0.5 });
    expect(r.startRate.days[1]).toMatchObject({ total: 2, onTime: 1 });
    expect(r.startRate.days[2]!.rate).toBeNull();
  });

  it('does not judge blocks that have not started yet', () => {
    const r = buildWeeklyInsights({
      ...base,
      weekStart: '2026-11-30',
      now: new Date('2026-12-02T01:05:00Z'), // 10:05 Seoul
      blocks: [blk('2026-12-02', '10:00', null), blk('2026-12-02', '15:00', null)],
    });
    expect(r.startRate.total).toBe(0);
    expect(r.startRate.rate).toBeNull();
  });
});
