import type { FastifyInstance } from 'fastify';
import { addIsoDays, isoWeekday, parseIsoDate, type DateRange } from './plan-expander.ts';
import type { PlansRepo } from './plan-repo.ts';

function parseRangeQuery(query: {
  weekStart?: unknown;
  from?: unknown;
  to?: unknown;
}): { ok: true; range?: DateRange } | { ok: false } {
  const { weekStart, from, to } = query;

  if (weekStart !== undefined && (from !== undefined || to !== undefined)) {
    return { ok: false };
  }

  if (weekStart !== undefined) {
    if (
      typeof weekStart !== 'string' ||
      !parseIsoDate(weekStart) ||
      isoWeekday(weekStart) !== 1
    ) {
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

    const rawIfNoneMatch = request.headers['if-none-match'];
    const ifNoneMatch = Array.isArray(rawIfNoneMatch)
      ? rawIfNoneMatch.join(', ')
      : rawIfNoneMatch;

    const result = await plans.getMyPlan(userId, parsedRange.range, { ifNoneMatch });
    if (result.status === 'no-groups') {
      return reply.code(409).send({ error: 'groups-not-chosen' });
    }

    if (result.status === 'not-modified') {
      return reply
        .code(304)
        .header('X-Plan-Version', String(result.planVersion))
        .header('X-Plan-Hash', result.planHash)
        .header('ETag', result.etag)
        .send();
    }

    return reply
      .code(200)
      .header('X-Plan-Version', String(result.planVersion))
      .header('X-Plan-Hash', result.planHash)
      .header('ETag', result.etag)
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
