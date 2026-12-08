import type { FastifyInstance } from 'fastify';
import { GROUP_KINDS } from './group-rules.ts';
import type { GroupsRepo } from './groups-repo.ts';

const ALL_ROLES = ['student', 'starosta', 'lecturer', 'admin'] as const;
const STUDENT_ROLES = ['student', 'starosta'] as const;
const UUID_PATTERN = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';

const listGroupsSchema = {
  querystring: {
    type: 'object',
    additionalProperties: false,
    properties: {
      cohortId: { type: 'string', pattern: UUID_PATTERN },
      kind: { type: 'string', enum: GROUP_KINDS },
      parentGroupId: { type: 'string', pattern: UUID_PATTERN },
    },
  },
} as const;

const saveMyGroupsSchema = {
  body: {
    type: 'object',
    required: ['cohortId', 'deanGroupId'],
    additionalProperties: false,
    properties: {
      cohortId: { type: 'string', pattern: UUID_PATTERN },
      deanGroupId: { type: 'string', pattern: UUID_PATTERN },
      labGroupId: { type: ['string', 'null'], pattern: UUID_PATTERN },
      exerciseGroupId: { type: ['string', 'null'], pattern: UUID_PATTERN },
      languageGroupId: { type: ['string', 'null'], pattern: UUID_PATTERN },
    },
  },
} as const;

interface ListGroupsQueryParams {
  cohortId?: string;
  kind?: string;
  parentGroupId?: string;
}

interface SaveMyGroupsBody {
  cohortId: string;
  deanGroupId: string;
  labGroupId?: string | null;
  exerciseGroupId?: string | null;
  languageGroupId?: string | null;
}

export function groupRoutes(app: FastifyInstance, { groups }: { groups: GroupsRepo }): void {
  app.get<{ Querystring: ListGroupsQueryParams }>(
    '/groups',
    { schema: listGroupsSchema, config: { access: ALL_ROLES } },
    async (request, reply) => {
      const principal = request.principal;
      if (!principal) {
        return reply.code(401).send({ error: 'unauthorized' });
      }

      const result = await groups.listGroups({
        callerUserId: principal.id,
        cohortId: request.query.cohortId,
        kind: request.query.kind,
        parentGroupId: request.query.parentGroupId,
      });

      if (!result.ok) {
        return reply.code(result.error === 'not-found' ? 404 : 400).send({ error: result.error });
      }

      return reply.code(200).send({
        cohortId: result.cohortId,
        groups: result.groups,
      });
    },
  );

  app.put<{ Body: SaveMyGroupsBody }>(
    '/users/me/groups',
    { schema: saveMyGroupsSchema, config: { access: STUDENT_ROLES } },
    async (request, reply) => {
      const principal = request.principal;
      if (!principal) {
        return reply.code(401).send({ error: 'unauthorized' });
      }

      const result = await groups.saveMyGroups({
        userId: principal.id,
        role: principal.role,
        cohortId: request.body.cohortId,
        deanGroupId: request.body.deanGroupId,
        labGroupId: request.body.labGroupId ?? null,
        exerciseGroupId: request.body.exerciseGroupId ?? null,
        languageGroupId: request.body.languageGroupId ?? null,
      });

      if (!result.ok) {
        switch (result.error) {
          case 'not-found':
            return reply.code(404).send({ error: 'not-found' });
          case 'forbidden':
            return reply.code(403).send({ error: 'forbidden' });
          case 'already-chosen':
            return reply.code(409).send({ error: 'already-chosen' });
          case 'invalid-input':
            return reply.code(400).send({ error: 'invalid-input' });
        }
      }

      return reply.code(200).send({
        choice: result.choice,
        planVersion: result.planVersion,
        planHash: result.planHash,
      });
    },
  );
}
