import { createHttpClient, type HttpClient, type HttpFailure, type HttpResult } from '@/services/http-client';
import {
  parseLecturerPlanResponse,
  parseMyPlanResponse,
  parsePlanVersionResponse,
} from '@/services/plan-parse';
import type {
  GetLecturerPlanOptions,
  GetLecturerPlanResult,
  GetMyPlanOptions,
  GetMyPlanResult,
  PlanError,
  PlanService,
  PlanVersionOptions,
  PlanVersionResult,
} from '@/services/plan-types';

/**
 * HTTP implementation of `PlanService` (`SCRUM-83`, `SCRUM-87.3`) backed by the shared `HttpClient`.
 * Never calls `fetch` directly; maps HTTP status codes and payloads to typed `PlanResult` values.
 */

function buildPlanPath(basePath: string, weekStart: string | undefined): string {
  const trimmed = weekStart?.trim();
  if (!trimmed) {
    return basePath;
  }
  return `${basePath}?weekStart=${encodeURIComponent(trimmed)}`;
}

function mapPlanFailure(failure: HttpFailure): PlanError {
  if (failure.kind === 'network-error' || failure.kind === 'timeout') {
    return 'network-error';
  }
  if (failure.kind === 'invalid-response') {
    return 'server-error';
  }
  if (failure.kind === 'server-error') {
    return failure.status === 503 || failure.error === 'unavailable' ? 'unavailable' : 'server-error';
  }
  if (failure.status === 401 || failure.error === 'unauthorized') {
    return 'unauthorized';
  }
  if (failure.status === 403 || failure.error === 'forbidden') {
    return 'forbidden';
  }
  switch (failure.error) {
    case 'groups-not-chosen':
    case 'lecturer-not-linked':
    case 'invalid-input':
    case 'unavailable':
      return failure.error;
    default:
      return 'server-error';
  }
}

async function safeRequest<T>(run: () => Promise<HttpResult<T>>): Promise<HttpResult<T>> {
  try {
    return await run();
  } catch {
    return { ok: false, kind: 'network-error', message: 'Unexpected client failure' };
  }
}

/**
 * Creates an HTTP-backed `PlanService` using the shared `HttpClient`.
 */
export function createPlanHttp(client: HttpClient = createHttpClient()): PlanService {
  return {
    async getPlanVersion(token: string, options?: PlanVersionOptions): Promise<PlanVersionResult> {
      if (!token.trim()) {
        return { ok: false, error: 'unauthorized' };
      }
      const result = await safeRequest(() =>
        client.get('/plans/version', {
          token,
          signal: options?.signal,
        }),
      );
      if (!result.ok) {
        return { ok: false, error: mapPlanFailure(result) };
      }
      if (result.status !== 200) {
        return { ok: false, error: 'server-error' };
      }
      const data = parsePlanVersionResponse(result.data);
      if (!data) {
        return { ok: false, error: 'server-error' };
      }
      return {
        ok: true,
        data,
        planVersion: result.planVersion ?? data.planVersion,
        planHash: result.planHash ?? data.planHash,
      };
    },

    async getMyPlan(token: string, options?: GetMyPlanOptions): Promise<GetMyPlanResult> {
      if (!token.trim()) {
        return { ok: false, error: 'unauthorized' };
      }
      const ifNoneMatch = options?.ifNoneMatch?.trim();
      const headers = ifNoneMatch ? { 'If-None-Match': ifNoneMatch } : undefined;
      const result = await safeRequest(() =>
        client.get(buildPlanPath('/plans/my', options?.weekStart), {
          token,
          headers,
          signal: options?.signal,
        }),
      );
      if (!result.ok) {
        return { ok: false, error: mapPlanFailure(result) };
      }
      if (result.status === 304) {
        return {
          ok: true,
          status: 'not-modified',
          ...(result.etag ? { etag: result.etag } : {}),
          ...(result.planVersion !== undefined ? { planVersion: result.planVersion } : {}),
          ...(result.planHash ? { planHash: result.planHash } : {}),
        };
      }
      if (result.status !== 200) {
        return { ok: false, error: 'server-error' };
      }
      const data = parseMyPlanResponse(result.data);
      if (!data) {
        return { ok: false, error: 'server-error' };
      }
      return {
        ok: true,
        status: 'ok',
        data,
        ...(result.etag ? { etag: result.etag } : {}),
        planVersion: result.planVersion ?? data.planVersion,
        planHash: result.planHash ?? data.planHash,
      };
    },

    async getLecturerPlan(token: string, options?: GetLecturerPlanOptions): Promise<GetLecturerPlanResult> {
      if (!token.trim()) {
        return { ok: false, error: 'unauthorized' };
      }
      const result = await safeRequest(() =>
        client.get(buildPlanPath('/plans/lecturer', options?.weekStart), {
          token,
          signal: options?.signal,
        }),
      );
      if (!result.ok) {
        return { ok: false, error: mapPlanFailure(result) };
      }
      if (result.status !== 200) {
        return { ok: false, error: 'server-error' };
      }
      const data = parseLecturerPlanResponse(result.data);
      if (!data) {
        return { ok: false, error: 'server-error' };
      }
      return {
        ok: true,
        data,
        planVersion: result.planVersion ?? data.planVersion,
        planHash: result.planHash ?? data.planHash,
      };
    },
  };
}

export const planService: PlanService = createPlanHttp();
