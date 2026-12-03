import { describe, it, expect } from 'vitest';
import { computeBusyIntervals, mergeBusy, type BusyEventInput, type BusyBlockInput } from './busy-intervals.js';
import { localDayWindow } from '../lib/calendar-day-window.js';

const seoul = localDayWindow('2026-12-03', '2026-12-03', 'Asia/Seoul');
const ev = (o: Partial<BusyEventInput>): BusyEventInput => ({
  id: 'e', title: 'E', startTime: new Date('2026-12-03T01:00:00Z'), endTime: new Date('2026-12-03T02:00:00Z'),
  isAllDay: false, status: 'confirmed', responseStatus: 'accepted', ...o,
});
const blk = (o: Partial<BusyBlockInput>): BusyBlockInput => ({
  id: 'b', title: 'B', startTime: '13:00', endTime: '14:00', isDraft: false, externalEventId: null, ...o,
});

describe('computeBusyIntervals', () => {
  it('converts events to local minutes and keeps confirmed blocks', () => {
    const out = computeBusyIntervals([ev({})], [blk({})], seoul);
    expect(out.map((i) => [i.source, i.start, i.end])).toEqual([
      ['event', '10:00', '11:00'],
      ['block', '13:00', '14:00'],
    ]);
  });

  it('skips draft blocks, all-day, cancelled and declined events', () => {
    const out = computeBusyIntervals(
      [ev({ isAllDay: true }), ev({ status: 'cancelled' }), ev({ responseStatus: 'declined' })],
      [blk({ isDraft: true })],
      seoul
    );
    expect(out).toEqual([]);
  });

  it('does not count a block twice through its mirrored event', () => {
    const out = computeBusyIntervals([ev({ id: 'mirror' })], [blk({ externalEventId: 'mirror' })], seoul);
    expect(out).toHaveLength(1);
    expect(out[0]!.source).toBe('block');
  });

  it('clips events that cross midnight to the local day', () => {
    const out = computeBusyIntervals(
      [ev({ startTime: new Date('2026-12-02T14:00:00Z'), endTime: new Date('2026-12-02T16:00:00Z') }),
       ev({ startTime: new Date('2026-12-03T14:00:00Z'), endTime: new Date('2026-12-03T16:00:00Z') })],
      [], seoul
    );
    expect(out.map((i) => [i.start, i.end])).toEqual([['00:00', '01:00'], ['23:00', '24:00']]);
  });

  it('merges overlapping intervals', () => {
    const out = computeBusyIntervals([ev({})], [blk({ startTime: '10:30', endTime: '12:00' }), blk({ startTime: '12:00', endTime: '12:30' })], seoul);
    expect(mergeBusy(out)).toEqual([{ start: '10:00', end: '12:30' }]);
  });
});
