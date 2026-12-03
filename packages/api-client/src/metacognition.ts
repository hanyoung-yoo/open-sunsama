/**
 * Metacognition API: won't-do, carry-over, reasons, weekly insights and
 * draft time blocks (for planning agents).
 * @module @open-sunsama/api-client/metacognition
 */
import type {
  Task,
  TaskReason,
  TaskReasonKind,
  ReasonInput,
  WeeklyInsights,
  RawTimeBlockRow,
  BusyDay,
} from "@open-sunsama/types";
import type { OpenSunsamaClient, RequestOptions } from "./client.js";

interface Wrapper<T> {
  success: boolean;
  data: T;
}

export interface MetacognitionApi {
  /** Close a task as won't-do; a reason is saved when chips or a note are given. */
  wontDo(taskId: string, reason?: ReasonInput, options?: RequestOptions): Promise<{ task: Task; reason: TaskReason | null }>;
  /** Reopen a won't-do task. */
  undoWontDo(taskId: string, options?: RequestOptions): Promise<Task>;
  /** Move an open task to another day (null = backlog), counting it as a rollover. */
  carryOver(
    taskId: string,
    scheduledDate: string | null,
    reason?: ReasonInput,
    options?: RequestOptions
  ): Promise<{ task: Task; reason: TaskReason | null }>;
  listReasons(taskId: string, options?: RequestOptions): Promise<TaskReason[]>;
  addReason(taskId: string, kind: TaskReasonKind, reason: ReasonInput, options?: RequestOptions): Promise<TaskReason>;
  reasonsBetween(from: string, to: string, kind?: TaskReasonKind, options?: RequestOptions): Promise<TaskReason[]>;
  weekly(weekStart?: string, options?: RequestOptions): Promise<WeeklyInsights>;
  /** Confirm every draft block on a day; returns the confirmed rows. */
  confirmDrafts(date: string, options?: RequestOptions): Promise<RawTimeBlockRow[]>;
  confirmDraft(blockId: string, options?: RequestOptions): Promise<RawTimeBlockRow>;
  deleteDrafts(date: string, options?: RequestOptions): Promise<number>;
  busy(date: string, options?: RequestOptions): Promise<BusyDay>;
}

export function createMetacognitionApi(client: OpenSunsamaClient): MetacognitionApi {
  return {
    async wontDo(taskId, reason, options) {
      return (await client.post<Wrapper<{ task: Task; reason: TaskReason | null }>>(`tasks/${taskId}/wont-do`, reason ?? {}, options)).data;
    },
    async undoWontDo(taskId, options) {
      return (await client.delete<Wrapper<Task>>(`tasks/${taskId}/wont-do`, options)).data;
    },
    async carryOver(taskId, scheduledDate, reason, options) {
      return (
        await client.post<Wrapper<{ task: Task; reason: TaskReason | null }>>(
          `tasks/${taskId}/carry-over`,
          { scheduledDate, ...(reason ?? {}) },
          options
        )
      ).data;
    },
    async listReasons(taskId, options) {
      return (await client.get<Wrapper<TaskReason[]>>(`tasks/${taskId}/reasons`, options)).data;
    },
    async addReason(taskId, kind, reason, options) {
      return (await client.post<Wrapper<TaskReason>>(`tasks/${taskId}/reasons`, { kind, ...reason }, options)).data;
    },
    async reasonsBetween(from, to, kind, options) {
      return (
        await client.get<Wrapper<TaskReason[]>>("insights/reasons", {
          ...options,
          searchParams: { ...options?.searchParams, from, to, ...(kind ? { kind } : {}) },
        })
      ).data;
    },
    async weekly(weekStart, options) {
      return (
        await client.get<Wrapper<WeeklyInsights>>("insights/weekly", {
          ...options,
          searchParams: { ...options?.searchParams, ...(weekStart ? { weekStart } : {}) },
        })
      ).data;
    },
    async confirmDrafts(date, options) {
      return (await client.post<Wrapper<RawTimeBlockRow[]>>("time-blocks/drafts/confirm", { date }, options)).data;
    },
    async confirmDraft(blockId, options) {
      return (await client.post<Wrapper<RawTimeBlockRow>>(`time-blocks/${blockId}/confirm`, undefined, options)).data;
    },
    async deleteDrafts(date, options) {
      return (
        await client.delete<Wrapper<{ deleted: number }>>("time-blocks/drafts", {
          ...options,
          searchParams: { ...options?.searchParams, date },
        })
      ).data.deleted;
    },
    async busy(date, options) {
      return (
        await client.get<Wrapper<BusyDay>>("time-blocks/busy", {
          ...options,
          searchParams: { ...options?.searchParams, date },
        })
      ).data;
    },
  };
}
