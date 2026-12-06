import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { AccountsRepo } from '../accounts/accounts-repo.ts';
import { effectiveRole, type EffectiveRole } from '../accounts/effective-role.ts';
import type { SessionStore } from '../session/session-store.ts';

import {
  can,
  cellFor,
  isActionId,
  isRole,
  requiresOwnership,
  roleListAllows,
  type ActionId,
  type Caller,
  type Resource,
} from './permissions.ts';

export type RoleList = readonly [EffectiveRole, ...EffectiveRole[]];
export type ResourceLoader = (request: FastifyRequest) => Promise<Resource | undefined>;
export type ActionAccess = { action: ActionId; resource?: ResourceLoader };
export type Access = 'public' | RoleList | ActionAccess;

export type CallerFacts = Partial<Omit<Caller, 'userId' | 'role'>>;
export type CallerFactsLoader = (principal: Principal) => Promise<CallerFacts>;

export interface Principal {
  id: string;
  email: string;
  role: EffectiveRole;
}

declare module 'fastify' {
  interface FastifyContextConfig {
    access?: Access;
  }
  interface FastifyRequest {
    principal: Principal | undefined;
    sessionToken: string | undefined;
  }
}

const BEARER = /^Bearer +([A-Za-z0-9_~+/.-]{1,512}=*)$/i;

function isActionAccess(access: unknown): access is { action: string; resource?: unknown } {
  if (typeof access !== 'object' || access === null || Array.isArray(access)) return false;
  if (!Object.hasOwn(access, 'action')) return false;
  const { action } = access as { action?: unknown };
  return typeof action === 'string' && action.length > 0;
}

function isValidAccess(access: unknown): access is Access {
  if (access === 'public') return true;
  if (isActionAccess(access)) {
    const resource = ownResource(access);
    return resource === undefined || typeof resource === 'function';
  }
  return Array.isArray(access) && access.length > 0 && access.every(isRole);
}

function ownResource(access: object): unknown {
  return Object.hasOwn(access, 'resource') ? (access as { resource?: unknown }).resource : undefined;
}

function frozenCopy(access: Access): Access {
  if (access === 'public') return access;
  if (Array.isArray(access)) return Object.freeze([...access]) as unknown as RoleList;
  const action = (access as ActionAccess).action;
  const resource = ownResource(access) as ResourceLoader | undefined;
  return Object.freeze(resource ? { action, resource } : { action });
}

function clientErrorStatus(error: unknown): number | undefined {
  const status = (error as { statusCode?: unknown } | null)?.statusCode;
  return typeof status === 'number' && status >= 400 && status <= 499 ? status : undefined;
}

export function registerGuard(
  app: FastifyInstance,
  {
    sessionStore,
    accounts,
    callerFacts = async () => ({}),
  }: { sessionStore: SessionStore; accounts: AccountsRepo; callerFacts?: CallerFactsLoader },
): void {
  app.decorateRequest('principal', undefined);
  app.decorateRequest('sessionToken', undefined);

  app.addHook('onRoute', (route) => {
    const access = route.config?.access;
    if (!isValidAccess(access)) {
      throw new Error(`Route ${route.method} ${route.url} declares no access`);
    }
    if (isActionAccess(access)) {
      if (requiresOwnership(access.action) && typeof ownResource(access) !== 'function') {
        throw new Error(
          `Route ${route.method} ${route.url} action '${access.action}' needs a resource loader`,
        );
      }
      if (!isActionId(access.action)) {
        app.log.warn(`Route ${route.method} ${route.url} uses unknown action '${access.action}'`);
      }
    }
    route.config = { ...route.config, access: frozenCopy(access) };
  });

  app.addHook('onRequest', async (request, reply) => {
    const access = request.routeOptions.config?.access;
    if (access === 'public') return;
    if (access === undefined && request.is404) return;
    if (!isValidAccess(access)) {
      request.log.error({ route: request.routeOptions.url }, 'route reached the guard without a valid access declaration');
      return reply.code(500).send({ error: 'internal' });
    }

    const token = BEARER.exec(request.headers.authorization ?? '')?.[1];
    const userId = token ? await sessionStore.resolve(token) : undefined;
    const account = userId ? await accounts.findPrincipalById(userId) : undefined;
    if (!account || !account.verifiedAt) {
      return reply.code(401).send({ error: 'unauthorized' });
    }
    const role = effectiveRole(account.baseRole, account.assignmentRoles);
    request.principal = { id: account.id, email: account.email, role };
    request.sessionToken = token;

    const allowed = isActionAccess(access)
      ? cellFor(access.action, role) !== 'deny'
      : roleListAllows(access, role);
    if (!allowed) {
      return reply.code(403).send({ error: 'forbidden' });
    }
  });

  app.addHook('preHandler', async (request, reply) => {
    const access = request.routeOptions.config?.access;
    if (!isActionAccess(access)) return;
    const forbidden = () => reply.code(403).send({ error: 'forbidden' });

    const principal = request.principal;
    if (!principal) return forbidden();
    const cell = cellFor(access.action, principal.role);
    if (cell === 'allow') return;
    if (cell !== 'allow-if-owner') return forbidden();

    const loader = ownResource(access);
    if (typeof loader !== 'function') return forbidden();

    let resource: Resource | undefined;
    try {
      resource = await (loader as ResourceLoader)(request);
    } catch (error) {
      const status = clientErrorStatus(error);
      if (status === undefined) throw error;
      request.log.debug(
        { status, code: (error as { code?: unknown }).code },
        'loader client error answered as forbidden',
      );
      return forbidden();
    }
    if (!resource) return forbidden();

    const facts = await callerFacts(principal);
    const caller: Caller = { ...facts, userId: principal.id, role: principal.role };
    if (!can(caller, access.action, resource)) return forbidden();
  });
}
