import type { FastifyInstance } from 'fastify';
import { addIsoDays, parseIsoDate, type DateRange } from './plan-expander.ts';
import type { PlansRepo } from './plan-repo.ts';

function normalizeEtag(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseRangeQuery(query: {
  weekStart?: unknown;
  from?: unknown;
  to?: unknown;
}): { ok: true; range?: DateRange } | { ok: false } {
  const { weekStart, from, to } = query;

  if (weekStart !== undefined) {
    if (typeof weekStart !== 'string' || !parseIsoDate(weekStart)) {
      return { ok: false };
    }
    return {
      ok: true,
      range: { from: weekStart, to: addIsoDays(weekStart, 6) },
    };
  }

  if (from !== undefined || to !== undefined) {
    if (
      typeof from !== 'string' ||
      typeof to !== 'string' ||
      !parseIsoDate(from) ||
      !parseIsoDate(to) ||
      from > to
    ) {
      return { ok: false };
    }
    return { ok: true, range: { from, to } };
  }

  return { ok: true };
}

export function planRoutes(app: FastifyInstance, { plans }: { plans: PlansRepo }): void {
  const ownPlanAccess = {
    action: 'read-own-plan' as const,
    resource: async (request: { principal?: { id: string } }) => ({
      plan: { ownerUserId: request.principal?.id },
    }),
  };

  app.get('/plans/version', { config: { access: ownPlanAccess } }, async (request, reply) => {
    const userId = request.principal?.id;
    if (!userId) {
      return reply.code(401).send({ error: 'unauthorized' });
    }

    const result = await plans.getPlanVersion(userId);
    if (result.status === 'no-groups') {
      return reply.code(409).send({ error: 'groups-not-chosen' });
    }

    return reply
      .code(200)
      .header('X-Plan-Version', String(result.planVersion))
      .header('X-Plan-Hash', result.planHash)
      .send({
        cohortId: result.cohortId,
        planVersion: result.planVersion,
        planHash: result.planHash,
        updatedAt: result.updatedAt,
      });
  });

  app.get<{
    Querystring: { weekStart?: string; from?: string; to?: string };
  }>('/plans/my', { config: { access: ownPlanAccess } }, async (request, reply) => {
    const userId = request.principal?.id;
    if (!userId) {
      return reply.code(401).send({ error: 'unauthorized' });
    }

    const parsedRange = parseRangeQuery(request.query ?? {});
    if (!parsedRange.ok) {
      return reply.code(400).send({ error: 'invalid-input' });
    }

    const result = await plans.getMyPlan(userId, parsedRange.range);
    if (result.status === 'no-groups') {
      return reply.code(409).send({ error: 'groups-not-chosen' });
    }

    const ifNoneMatch = normalizeEtag(
      typeof request.headers['if-none-match'] === 'string'
        ? request.headers['if-none-match']
        : undefined,
    );
    if (ifNoneMatch && ifNoneMatch === result.planHash) {
      return reply
        .code(304)
        .header('X-Plan-Version', String(result.planVersion))
        .header('X-Plan-Hash', result.planHash)
        .header('ETag', result.planHash)
        .send();
    }

    return reply
      .code(200)
      .header('X-Plan-Version', String(result.planVersion))
      .header('X-Plan-Hash', result.planHash)
      .header('ETag', result.planHash)
      .send({
        planVersion: result.planVersion,
        planHash: result.planHash,
        savedAt: result.savedAt,
        cohort: result.cohort,
        groups: result.groups,
        semester: result.semester,
        occurrences: result.occurrences,
        personalization: result.personalization,
      });
  });
}
