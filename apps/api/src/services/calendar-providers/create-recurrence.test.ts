/**
 * Creating a repeating Google event: the rule goes out as one RRULE line,
 * with the start's time zone Google needs to expand a timed series.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { GoogleCalendarProvider } from './google.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch() {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: { body: string }) => {
      const body = JSON.parse(init.body) as Record<string, unknown>;
      calls.push({ url, body });
      return new Response(
        JSON.stringify({
          id: 'series1',
          summary: body.summary,
          start: body.start,
          end: body.end,
          recurrence: body.recurrence,
        }),
        { status: 200 }
      );
    })
  );
  return calls;
}

describe('GoogleCalendarProvider.createEvent recurrence', () => {
  const base = {
    title: '주간 회의',
    startTime: new Date('2026-12-03T01:00:00Z'),
    endTime: new Date('2026-12-03T02:00:00Z'),
    timezone: 'Asia/Seoul',
  };

  it('sends the rule as RRULE with the time zone', async () => {
    const calls = stubFetch();
    const created = await new GoogleCalendarProvider().createEvent('token', 'primary', {
      ...base,
      recurrenceRule: 'FREQ=WEEKLY',
    });
    expect(calls[0]!.body.recurrence).toEqual(['RRULE:FREQ=WEEKLY']);
    expect(calls[0]!.body.start).toEqual({
      dateTime: '2026-12-03T01:00:00.000Z',
      timeZone: 'Asia/Seoul',
    });
    expect(created.recurrenceRule).toBe('FREQ=WEEKLY');
  });

  it('sends no recurrence for a one-off event', async () => {
    const calls = stubFetch();
    await new GoogleCalendarProvider().createEvent('token', 'primary', base);
    expect(calls[0]!.body).not.toHaveProperty('recurrence');
  });
});
