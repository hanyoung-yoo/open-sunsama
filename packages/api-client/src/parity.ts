/**
 * API methods for channels, backlog folders, objectives, daily/weekly rituals
 * and focus sessions.
 * @module @open-sunsama/api-client/parity
 */

import type {
  Channel,
  CreateChannelInput,
  UpdateChannelInput,
  BacklogFolder,
  Objective,
  CreateObjectiveInput,
  UpdateObjectiveInput,
  DailyWrap,
  SaveDailyWrapInput,
  DailyPlan,
  SaveDailyPlanInput,
  WeeklyReview,
  SaveWeeklyReviewInput,
  FocusSession,
  StartFocusSessionInput,
  DateRangeQuery,
} from "@open-sunsama/types";
import type { OpenSunsamaClient, RequestOptions } from "./client.js";

interface Wrapper<T> {
  success: boolean;
  data: T;
}

function rangeParams(q?: DateRangeQuery, options?: RequestOptions) {
  return {
    ...options,
    searchParams: {
      ...options?.searchParams,
      ...(q?.from ? { from: q.from } : {}),
      ...(q?.to ? { to: q.to } : {}),
      ...(q?.limit ? { limit: q.limit } : {}),
    },
  };
}

export interface ChannelsApi {
  list(
    params?: { includeArchived?: boolean },
    options?: RequestOptions
  ): Promise<Channel[]>;
  create(input: CreateChannelInput, options?: RequestOptions): Promise<Channel>;
  update(
    id: string,
    input: UpdateChannelInput,
    options?: RequestOptions
  ): Promise<Channel>;
  delete(id: string, options?: RequestOptions): Promise<void>;
  reorder(ids: string[], options?: RequestOptions): Promise<Channel[]>;
}

export function createChannelsApi(client: OpenSunsamaClient): ChannelsApi {
  return {
    async list(params, options) {
      const res = await client.get<Wrapper<Channel[]>>("channels", {
        ...options,
        searchParams: {
          ...options?.searchParams,
          ...(params?.includeArchived ? { includeArchived: "true" } : {}),
        },
      });
      return res.data;
    },
    async create(input, options) {
      return (await client.post<Wrapper<Channel>>("channels", input, options)).data;
    },
    async update(id, input, options) {
      return (await client.patch<Wrapper<Channel>>(`channels/${id}`, input, options))
        .data;
    },
    async delete(id, options) {
      await client.delete(`channels/${id}`, options);
    },
    async reorder(ids, options) {
      return (
        await client.post<Wrapper<Channel[]>>("channels/reorder", { ids }, options)
      ).data;
    },
  };
}

export interface BacklogFoldersApi {
  list(options?: RequestOptions): Promise<BacklogFolder[]>;
  create(name: string, options?: RequestOptions): Promise<BacklogFolder>;
  rename(id: string, name: string, options?: RequestOptions): Promise<BacklogFolder>;
  delete(id: string, options?: RequestOptions): Promise<void>;
  reorder(ids: string[], options?: RequestOptions): Promise<BacklogFolder[]>;
}

export function createBacklogFoldersApi(
  client: OpenSunsamaClient
): BacklogFoldersApi {
  return {
    async list(options) {
      return (await client.get<Wrapper<BacklogFolder[]>>("backlog-folders", options))
        .data;
    },
    async create(name, options) {
      return (
        await client.post<Wrapper<BacklogFolder>>("backlog-folders", { name }, options)
      ).data;
    },
    async rename(id, name, options) {
      return (
        await client.patch<Wrapper<BacklogFolder>>(
          `backlog-folders/${id}`,
          { name },
          options
        )
      ).data;
    },
    async delete(id, options) {
      await client.delete(`backlog-folders/${id}`, options);
    },
    async reorder(ids, options) {
      return (
        await client.post<Wrapper<BacklogFolder[]>>(
          "backlog-folders/reorder",
          { ids },
          options
        )
      ).data;
    },
  };
}

export interface ObjectivesApi {
  list(
    params?: { periodStart?: string },
    options?: RequestOptions
  ): Promise<Objective[]>;
  create(input: CreateObjectiveInput, options?: RequestOptions): Promise<Objective>;
  update(
    id: string,
    input: UpdateObjectiveInput,
    options?: RequestOptions
  ): Promise<Objective>;
  delete(id: string, options?: RequestOptions): Promise<void>;
  reorder(ids: string[], options?: RequestOptions): Promise<void>;
}

export function createObjectivesApi(client: OpenSunsamaClient): ObjectivesApi {
  return {
    async list(params, options) {
      return (
        await client.get<Wrapper<Objective[]>>("objectives", {
          ...options,
          searchParams: {
            ...options?.searchParams,
            ...(params?.periodStart ? { periodStart: params.periodStart } : {}),
          },
        })
      ).data;
    },
    async create(input, options) {
      return (await client.post<Wrapper<Objective>>("objectives", input, options))
        .data;
    },
    async update(id, input, options) {
      return (
        await client.patch<Wrapper<Objective>>(`objectives/${id}`, input, options)
      ).data;
    },
    async delete(id, options) {
      await client.delete(`objectives/${id}`, options);
    },
    async reorder(ids, options) {
      await client.post("objectives/reorder", { ids }, options);
    },
  };
}

export interface RitualsApi {
  dailyWraps: {
    list(q?: DateRangeQuery, options?: RequestOptions): Promise<DailyWrap[]>;
    get(date: string, options?: RequestOptions): Promise<DailyWrap | null>;
    save(
      date: string,
      input: SaveDailyWrapInput,
      options?: RequestOptions
    ): Promise<DailyWrap>;
  };
  dailyPlans: {
    list(q?: DateRangeQuery, options?: RequestOptions): Promise<DailyPlan[]>;
    get(date: string, options?: RequestOptions): Promise<DailyPlan | null>;
    save(
      date: string,
      input: SaveDailyPlanInput,
      options?: RequestOptions
    ): Promise<DailyPlan>;
  };
  weeklyReviews: {
    get(weekStart: string, options?: RequestOptions): Promise<WeeklyReview | null>;
    save(
      weekStart: string,
      input: SaveWeeklyReviewInput,
      options?: RequestOptions
    ): Promise<WeeklyReview>;
  };
}

export function createRitualsApi(client: OpenSunsamaClient): RitualsApi {
  return {
    dailyWraps: {
      async list(q, options) {
        return (
          await client.get<Wrapper<DailyWrap[]>>("daily-wraps", rangeParams(q, options))
        ).data;
      },
      async get(date, options) {
        return (await client.get<Wrapper<DailyWrap | null>>(`daily-wraps/${date}`, options))
          .data;
      },
      async save(date, input, options) {
        return (
          await client.put<Wrapper<DailyWrap>>(`daily-wraps/${date}`, input, options)
        ).data;
      },
    },
    dailyPlans: {
      async list(q, options) {
        return (
          await client.get<Wrapper<DailyPlan[]>>("daily-plans", rangeParams(q, options))
        ).data;
      },
      async get(date, options) {
        return (await client.get<Wrapper<DailyPlan | null>>(`daily-plans/${date}`, options))
          .data;
      },
      async save(date, input, options) {
        return (
          await client.put<Wrapper<DailyPlan>>(`daily-plans/${date}`, input, options)
        ).data;
      },
    },
    weeklyReviews: {
      async get(weekStart, options) {
        return (
          await client.get<Wrapper<WeeklyReview | null>>(
            `weekly-reviews/${weekStart}`,
            options
          )
        ).data;
      },
      async save(weekStart, input, options) {
        return (
          await client.put<Wrapper<WeeklyReview>>(
            `weekly-reviews/${weekStart}`,
            input,
            options
          )
        ).data;
      },
    },
  };
}

export interface FocusSessionsApi {
  list(
    q?: { from?: string; to?: string; limit?: number },
    options?: RequestOptions
  ): Promise<FocusSession[]>;
  start(input: StartFocusSessionInput, options?: RequestOptions): Promise<FocusSession>;
  finish(
    id: string,
    status: "completed" | "cancelled",
    options?: RequestOptions
  ): Promise<FocusSession>;
}

export function createFocusSessionsApi(
  client: OpenSunsamaClient
): FocusSessionsApi {
  return {
    async list(q, options) {
      return (
        await client.get<Wrapper<FocusSession[]>>(
          "focus-sessions",
          rangeParams(q, options)
        )
      ).data;
    },
    async start(input, options) {
      return (
        await client.post<Wrapper<FocusSession>>("focus-sessions", input, options)
      ).data;
    },
    async finish(id, status, options) {
      return (
        await client.patch<Wrapper<FocusSession>>(
          `focus-sessions/${id}`,
          { status },
          options
        )
      ).data;
    },
  };
}
