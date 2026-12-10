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

import { FastifyInstance } from 'fastify';

import { baseApiPath } from '@/constants/config';
import { stubAiProviderKeyIds } from '@/routes/api/helpers/__mocks__/getDevWorkspaceClient';
import { setup, teardown } from '@/utils/appBuilder';

jest.mock('../helpers/getToken.ts');
jest.mock('../helpers/getDevWorkspaceClient.ts');
jest.mock('../helpers/getServiceAccountToken.ts');

describe('AI Config Routes', () => {
  let app: FastifyInstance;
  const namespace = 'user-che';

  beforeEach(async () => {
    app = await setup();
  });

  afterEach(() => {
    teardown(app);
    jest.clearAllMocks();
  });

  describe('GET /api/namespace/:namespace/ai-provider-key', () => {
    it('should return 200 with provider IDs', async () => {
      const res = await app.inject().get(`${baseApiPath}/namespace/${namespace}/ai-provider-key`);

      expect(res.statusCode).toEqual(200);
      expect(res.json()).toEqual(stubAiProviderKeyIds);
    });
  });

  describe('POST /api/namespace/:namespace/ai-provider-key', () => {
    it('should return 201 with the toolId', async () => {
      const body = { toolId: 'google/gemini', envVarName: 'GEMINI_API_KEY', apiKey: 'AIzaSy12345' };
      const res = await app
        .inject()
        .post(`${baseApiPath}/namespace/${namespace}/ai-provider-key`)
        .payload(body);

      expect(res.statusCode).toEqual(201);
      expect(res.json()).toEqual({ toolId: 'google/gemini' });
    });

    it('should return 400 when envVarName is missing', async () => {
      const res = await app
        .inject()
        .post(`${baseApiPath}/namespace/${namespace}/ai-provider-key`)
        .payload({ toolId: 'google/gemini', apiKey: 'AIzaSy12345' }); // missing envVarName

      expect(res.statusCode).toEqual(400);
    });

    it('should return 400 when apiKey is missing', async () => {
      const res = await app
        .inject()
        .post(`${baseApiPath}/namespace/${namespace}/ai-provider-key`)
        .payload({ toolId: 'google/gemini', envVarName: 'GEMINI_API_KEY' }); // missing apiKey

      expect(res.statusCode).toEqual(400);
    });
  });

  describe('DELETE /api/namespace/:namespace/ai-provider-key/:toolId', () => {
    it('should return 204 on success', async () => {
      const toolId = 'google/gemini';
      const res = await app
        .inject()
        .delete(
          `${baseApiPath}/namespace/${namespace}/ai-provider-key/${encodeURIComponent(toolId)}`,
        );

      expect(res.statusCode).toEqual(204);
    });
  });

  describe('GET /api/ai-policy', () => {
    it('should return standard policy status by default', async () => {
      const res = await app.inject().get(`${baseApiPath}/ai-policy`);

      expect(res.statusCode).toEqual(200);
      expect(res.json()).toEqual(
        expect.objectContaining({
          copilotEnterpriseOnly: false,
          allowedProvider: 'any',
          thirdPartyApiKeysAllowed: true,
        }),
      );
    });
  });

  describe('CHE_AI_COPILOT_ENTERPRISE_ONLY=true policy guard', () => {
    let guardedApp: FastifyInstance;

    beforeEach(async () => {
      guardedApp = await setup({
        env: {
          CHE_AI_COPILOT_ENTERPRISE_ONLY: 'true',
        },
      });
    });

    afterEach(() => {
      teardown(guardedApp);
    });

    it('should return Copilot-Enterprise-only status on GET /ai-policy', async () => {
      const res = await guardedApp.inject().get(`${baseApiPath}/ai-policy`);

      expect(res.statusCode).toEqual(200);
      expect(res.headers['x-che-ai-policy']).toEqual('copilot-enterprise-only');
      expect(res.json()).toEqual(
        expect.objectContaining({
          copilotEnterpriseOnly: true,
          allowedProvider: 'github-copilot-enterprise',
          thirdPartyApiKeysAllowed: false,
        }),
      );
    });

    it('should return 403 Forbidden on POST for third-party LLM API keys', async () => {
      for (const body of [
        { toolId: 'openai/codex', envVarName: 'OPENAI_API_KEY', apiKey: 'sk-test-123' },
        { toolId: 'anthropic/claude', envVarName: 'ANTHROPIC_API_KEY', apiKey: 'sk-ant-123' },
        { toolId: 'google/gemini', envVarName: 'GEMINI_API_KEY', apiKey: 'AIzaSy12345' },
      ]) {
        const res = await guardedApp
          .inject()
          .post(`${baseApiPath}/namespace/${namespace}/ai-provider-key`)
          .payload(body);

        expect(res.statusCode).toEqual(403);
        expect(res.json()).toEqual(
          expect.objectContaining({
            statusCode: 403,
            code: 'AI_POLICY_FORBIDDEN',
            message: expect.stringContaining('GitHub Copilot Enterprise'),
          }),
        );
      }
    });

    it('should return 403 Forbidden on PUT and PATCH when Copilot-Enterprise-only mode is enabled', async () => {
      const putRes = await guardedApp
        .inject()
        .put(`${baseApiPath}/namespace/${namespace}/ai-provider-key`)
        .payload({ toolId: 'openai/codex', envVarName: 'OPENAI_API_KEY', apiKey: 'sk-test-123' });
      expect(putRes.statusCode).toEqual(403);

      const patchRes = await guardedApp
        .inject()
        .patch(`${baseApiPath}/namespace/${namespace}/ai-provider-key`)
        .payload({ toolId: 'anthropic/claude', envVarName: 'ANTHROPIC_API_KEY', apiKey: 'sk-ant' });
      expect(patchRes.statusCode).toEqual(403);
    });

    it('should still allow GET and DELETE to inspect or purge pre-existing keys', async () => {
      const getRes = await guardedApp
        .inject()
        .get(`${baseApiPath}/namespace/${namespace}/ai-provider-key`);
      expect(getRes.statusCode).toEqual(200);
      expect(getRes.headers['x-che-ai-policy']).toEqual('copilot-enterprise-only');

      const delRes = await guardedApp
        .inject()
        .delete(`${baseApiPath}/namespace/${namespace}/ai-provider-key/${encodeURIComponent('google/gemini')}`);
      expect(delRes.statusCode).toEqual(204);
    });
  });
});
