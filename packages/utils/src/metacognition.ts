/**
 * Shared helpers for the metacognition loop: reason chips and the gap
 * between estimated and actual time.
 */

/** Built-in reason chips, shown before the user's own (stored without "#"). */
export const DEFAULT_REASON_CHIPS = [
  '예상시간초과',
  '돌발일정',
  '우선순위밀림',
  '에너지부족',
  '요구사항변경',
] as const;

export const TASK_REASON_KINDS = ['late', 'incomplete', 'wont_do'] as const;
export type TaskReasonKind = (typeof TASK_REASON_KINDS)[number];

export const MAX_REASON_CHIPS = 10;
export const MAX_REASON_CHIP_LENGTH = 40;

/** Trims, drops leading "#", removes blanks and duplicates, caps count and length. */
export function normalizeChips(chips: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of chips) {
    const chip = raw.trim().replace(/^#+/, '').trim().slice(0, MAX_REASON_CHIP_LENGTH);
    if (chip && !out.includes(chip)) out.push(chip);
    if (out.length >= MAX_REASON_CHIPS) break;
  }
  return out;
}

/**
 * Actual minus estimated minutes, or null when either is missing. An actual
 * of 0 counts as missing: it is the column default, not a measured time.
 */
export function estimateDelta(
  estimatedMins: number | null | undefined,
  actualMins: number | null | undefined
): number | null {
  if (!estimatedMins || estimatedMins <= 0) return null;
  if (!actualMins || actualMins <= 0) return null;
  return actualMins - estimatedMins;
}

/** "+15분 초과", "-10분 단축" or "예상대로". */
export function formatEstimateDelta(delta: number): string {
  if (delta > 0) return `+${formatMins(delta)} 초과`;
  if (delta < 0) return `-${formatMins(-delta)} 단축`;
  return '예상대로';
}

function formatMins(mins: number): string {
  if (mins < 60) return `${mins}분`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

/** |actual - estimated| / estimated, or null when the delta is unknown. */
export function estimateErrorRatio(
  estimatedMins: number | null | undefined,
  actualMins: number | null | undefined
): number | null {
  const delta = estimateDelta(estimatedMins, actualMins);
  if (delta === null) return null;
  return Math.abs(delta) / estimatedMins!;
}

/**
 * Whether completing now counts as "late": more actual time than estimated,
 * or done after the end of the task's last time block.
 */
export function isLateCompletion(input: {
  estimatedMins?: number | null;
  actualMins?: number | null;
  /** End of the task's latest block on its day, if any. */
  lastBlockEnd?: Date | null;
  completedAt: Date;
}): boolean {
  const delta = estimateDelta(input.estimatedMins, input.actualMins);
  if (delta !== null && delta > 0) return true;
  return !!input.lastBlockEnd && input.completedAt.getTime() > input.lastBlockEnd.getTime();
}
