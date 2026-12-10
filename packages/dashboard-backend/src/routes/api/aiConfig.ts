/*
 * Copyright (c) 2018-2025 Red Hat, Inc.
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *
 * Contributors:
 *   Red Hat, Inc. - initial API and implementation
 */

import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { baseApiPath } from '@/constants/config';
import {
  aiProviderKeyBodySchema,
  aiProviderKeyParamsSchema,
  namespacedSchema,
} from '@/constants/schemas';
import {
  AI_POLICY_HEADER_NAME,
  evaluateAiProviderKeyWrite,
  getAiPolicyStatus,
  isCopilotEnterpriseOnlyMode,
} from '@/devworkspaceClient/services/aiPolicyGuard';
import { restParams } from '@/models';
import { getDevWorkspaceClient } from '@/routes/api/helpers/getDevWorkspaceClient';
import { getToken } from '@/routes/api/helpers/getToken';
import { getSchema } from '@/services/helpers';

const tags = ['AI Config'];
const rateLimitConfig = {
  config: {
    rateLimit: {
      max: 100,
      timeWindow: '1 minute',
    },
  },
};

export function registerAiConfigRoutes(instance: FastifyInstance) {
  instance.register(async server => {
    /**
     * GET /dashboard/api/ai-policy
     * Returns the active cluster AI policy status (e.g. whether only managed
     * GitHub Copilot Enterprise is authorized).
     */
    server.get(
      `${baseApiPath}/ai-policy`,
      Object.assign({}, rateLimitConfig, getSchema({ tags })),
      async function (_request: FastifyRequest, reply: FastifyReply) {
        const policy = getAiPolicyStatus();
        reply.header(
          AI_POLICY_HEADER_NAME,
          policy.copilotEnterpriseOnly ? 'copilot-enterprise-only' : 'standard',
        );
        return policy;
      },
    );

    /**
     * GET /dashboard/api/namespace/:namespace/ai-provider-key
     * Returns sanitized provider IDs that have a dashboard-managed key Secret
     * (identified by the che.eclipse.org/ai-provider-id label) in the namespace.
     * Sets X-Che-AI-Policy header indicating whether Copilot-Enterprise-only mode is active.
     * Uses user bearer token.
     */
    server.get(
      `${baseApiPath}/namespace/:namespace/ai-provider-key`,
      Object.assign({}, rateLimitConfig, getSchema({ tags, params: namespacedSchema })),
      async function (request: FastifyRequest, reply: FastifyReply) {
        reply.header(
          AI_POLICY_HEADER_NAME,
          isCopilotEnterpriseOnlyMode() ? 'copilot-enterprise-only' : 'standard',
        );
        const { namespace } = request.params as restParams.INamespacedParams;
        const token = getToken(request);
        const { aiProviderKeyApi } = getDevWorkspaceClient(token);
        return aiProviderKeyApi.listProviderIdsWithKey(namespace);
      },
    );

    /**
     * POST /dashboard/api/namespace/:namespace/ai-provider-key
     * Creates or replaces the API key Secret for a provider.
     * Blocked with 403 Forbidden when CHE_AI_COPILOT_ENTERPRISE_ONLY=true.
     * Uses user bearer token.
     */
    server.post(
      `${baseApiPath}/namespace/:namespace/ai-provider-key`,
      Object.assign(
        {},
        rateLimitConfig,
        getSchema({ tags, params: namespacedSchema, body: aiProviderKeyBodySchema }),
      ),
      async function (request: FastifyRequest, reply: FastifyReply) {
        const { namespace } = request.params as restParams.INamespacedParams;
        const { toolId, envVarName, apiKey } = request.body as restParams.AiProviderKeyBody;

        const policyDecision = evaluateAiProviderKeyWrite({ toolId, envVarName });
        if (!policyDecision.allowed) {
          return reply.code(403).send({
            statusCode: 403,
            error: 'Forbidden',
            code: policyDecision.error,
            message: policyDecision.message,
          });
        }

        const token = getToken(request);
        const { aiProviderKeyApi } = getDevWorkspaceClient(token);
        await aiProviderKeyApi.createOrReplace(namespace, toolId, apiKey, envVarName);
        reply.code(201).send({ toolId });
      },
    );

    /**
     * PUT & PATCH /dashboard/api/namespace/:namespace/ai-provider-key
     * Explicitly guarded when CHE_AI_COPILOT_ENTERPRISE_ONLY=true so third-party
     * LLM API keys cannot be written via alternative HTTP write verbs.
     */
    server.route({
      method: ['PUT', 'PATCH'],
      url: `${baseApiPath}/namespace/:namespace/ai-provider-key`,
      ...Object.assign({}, rateLimitConfig, getSchema({ tags, params: namespacedSchema })),
      async handler(request: FastifyRequest, reply: FastifyReply) {
        const body = (request.body ?? {}) as Partial<restParams.AiProviderKeyBody>;
        const policyDecision = evaluateAiProviderKeyWrite({
          toolId: body.toolId,
          envVarName: body.envVarName,
        });
        if (!policyDecision.allowed) {
          return reply.code(403).send({
            statusCode: 403,
            error: 'Forbidden',
            code: policyDecision.error,
            message: policyDecision.message,
          });
        }
        return reply.code(405).send({
          statusCode: 405,
          error: 'Method Not Allowed',
          message: 'Use POST /namespace/:namespace/ai-provider-key to configure an AI provider key.',
        });
      },
    });

    /**
     * DELETE /dashboard/api/namespace/:namespace/ai-provider-key/:toolId
     * Deletes the API key Secret for the given provider.
     * Uses user bearer token.
     */
    server.delete(
      `${baseApiPath}/namespace/:namespace/ai-provider-key/:toolId`,
      Object.assign({}, rateLimitConfig, getSchema({ tags, params: aiProviderKeyParamsSchema })),
      async function (request: FastifyRequest, reply: FastifyReply) {
        const { namespace, toolId } = request.params as restParams.AiProviderKeyNamespacedParams;
        const token = getToken(request);
        const { aiProviderKeyApi } = getDevWorkspaceClient(token);
        await aiProviderKeyApi.delete(namespace, toolId);
        reply.code(204).send();
      },
    );
  });
}
