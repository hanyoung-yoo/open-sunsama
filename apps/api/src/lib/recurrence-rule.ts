/**
 * Recurrence for newly created calendar events.
 *
 * Clients send an RFC 5545 RRULE body without the `RRULE:` prefix
 * (`FREQ=WEEKLY`, `FREQ=MONTHLY;INTERVAL=2`). Only the simple rules the
 * apps offer are accepted: a frequency plus optional plain parts. Google
 * gets it as `recurrence: ["RRULE:<rule>"]`.
 */

const RULE_PATTERN =
  /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;(INTERVAL|COUNT|UNTIL|BYDAY|BYMONTHDAY|BYMONTH|WKST)=[A-Z0-9,+-]+)*$/;

/** True for a rule this API will pass on to a provider. */
export function isSupportedRecurrenceRule(rule: string): boolean {
  return rule.length <= 200 && RULE_PATTERN.test(rule);
}

/** The rule as Google Calendar's `recurrence` field. */
export function googleRecurrence(rule: string): string[] {
  return [`RRULE:${rule}`];
}
