import type { FastifyInstance } from 'fastify';
import type { AccountsRepo } from '../accounts/accounts-repo.ts';
import { effectiveRole, type EffectiveRole } from '../accounts/effective-role.ts';
import type { SessionStore } from '../session/session-store.ts';

export type Access = 'public' | readonly [EffectiveRole, ...EffectiveRole[]];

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

const ROLES: readonly string[] = ['student', 'starosta', 'lecturer', 'admin'];

function isValidAccess(access: unknown): access is Access {
  if (access === 'public') return true;
  return Array.isArray(access) && access.length > 0 && access.every((r) => ROLES.includes(r));
}

export function registerGuard(
  app: FastifyInstance,
  { sessionStore, accounts }: { sessionStore: SessionStore; accounts: AccountsRepo },
): void {
  app.decorateRequest('principal', undefined);
  app.decorateRequest('sessionToken', undefined);

  app.addHook('onRoute', (route) => {
    if (!isValidAccess(route.config?.access)) {
      throw new Error(`Route ${route.method} ${route.url} declares no access`);
    }
  });

  app.addHook('onRequest', async (request, reply) => {
    const access = request.routeOptions.config?.access;
    if (access === 'public') return;
    if (access === undefined && request.is404) return;
    if (!isValidAccess(access)) {
      request.log.error({ url: request.url }, 'route reached the guard without a valid access declaration');
      return reply.code(500).send({ error: 'internal' });
    }

    const token = BEARER.exec(request.headers.authorization ?? '')?.[1];
    const userId = token ? await sessionStore.resolve(token) : undefined;
    const account = userId ? await accounts.findPrincipalById(userId) : undefined;
    if (!account || !account.verifiedAt) {
      return reply.code(401).send({ error: 'unauthorized' });
    }
    const role = effectiveRole(account.baseRole, account.assignmentRoles);
    if (!access.includes(role)) {
      return reply.code(403).send({ error: 'forbidden' });
    }
    request.principal = { id: account.id, email: account.email, role };
    request.sessionToken = token;
  });
}
