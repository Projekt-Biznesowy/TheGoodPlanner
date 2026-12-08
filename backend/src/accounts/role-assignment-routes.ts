import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AssignRefusal, RevokeRefusal, RoleAssignmentsRepo } from './role-assignments-repo.ts';

const MAX_EMAIL_LENGTH = 254;
const MAX_DEAN_GROUP_LENGTH = 64;
const ACCESS = { action: 'assign-starosta' } as const;

const REFUSAL_STATUS: Readonly<Record<AssignRefusal | RevokeRefusal, 404 | 409 | 422>> = {
  'no-account': 404,
  'unknown-group': 404,
  'no-active-starosta': 404,
  'not-verified-student': 422,
  'target-is-admin': 422,
  'not-dean-group': 422,
  'ambiguous-group': 422,
  'group-taken': 409,
  'already-starosta': 409,
};

const deanGroupString = { type: 'string', minLength: 1, maxLength: MAX_DEAN_GROUP_LENGTH } as const;
const groupIdString = {
  type: 'string',
  pattern: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$',
} as const;

const assignSchema = {
  body: {
    type: 'object',
    required: ['email', 'deanGroup'],
    additionalProperties: false,
    properties: {
      email: { type: 'string', minLength: 1, maxLength: MAX_EMAIL_LENGTH },
      deanGroup: deanGroupString,
      groupId: groupIdString,
    },
  },
} as const;

const revokeSchema = {
  params: {
    type: 'object',
    required: ['deanGroup'],
    additionalProperties: false,
    properties: { deanGroup: deanGroupString },
  },
  querystring: {
    type: 'object',
    additionalProperties: false,
    properties: { groupId: groupIdString },
  },
} as const;

function callerId(request: FastifyRequest): string {
  const principal = request.principal;
  if (!principal) throw Object.assign(new Error('unauthorized'), { statusCode: 401 });
  return principal.id;
}

function refuse(
  reply: FastifyReply,
  { error, otherGroup }: { error: AssignRefusal | RevokeRefusal; otherGroup?: string },
) {
  return reply.code(REFUSAL_STATUS[error]).send(otherGroup ? { error, otherGroup } : { error });
}

export function roleAssignmentRoutes(app: FastifyInstance, roleAssignments: RoleAssignmentsRepo): void {
  app.get('/admin/starostas', { config: { access: ACCESS } }, async () => ({
    groups: await roleAssignments.list(),
  }));

  app.post<{ Body: { email: string; deanGroup: string; groupId?: string } }>(
    '/admin/starostas',
    { schema: assignSchema, config: { access: ACCESS } },
    async (request, reply) => {
      const result = await roleAssignments.assign({
        email: request.body.email,
        deanGroup: request.body.deanGroup,
        groupId: request.body.groupId?.toLowerCase(),
        assignedBy: callerId(request),
      });
      if (!result.ok) return refuse(reply, result);
      return reply.code(201).send(result.value);
    },
  );

  app.delete<{ Params: { deanGroup: string }; Querystring: { groupId?: string } }>(
    '/admin/starostas/:deanGroup',
    { schema: revokeSchema, config: { access: ACCESS } },
    async (request, reply) => {
      const result = await roleAssignments.revoke({
        deanGroup: request.params.deanGroup,
        groupId: request.query.groupId?.toLowerCase(),
        revokedBy: callerId(request),
      });
      if (!result.ok) return refuse(reply, result);
      return reply.code(200).send(result.value);
    },
  );
}
