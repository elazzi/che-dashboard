/*
 * Copyright (c) 2025 Eclipse Che Contributors
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *
 * Contributors:
 *   Eclipse Che Contributors - initial API and implementation
 */

import { FastifyInstance } from 'fastify';

import { baseApiPath } from '@/constants/config';
import {
  ALLOWED_ENTRA_GROUPS_ANNOTATION,
  COPILOT_POLICY_ANNOTATION,
} from '@/devworkspaceClient/services/templateGroupFilter';
import { getDevWorkspaceClient } from '@/routes/api/helpers/__mocks__/getDevWorkspaceClient';
import { getToken } from '@/routes/api/helpers/getToken';
import { setup, teardown } from '@/utils/appBuilder';

jest.mock('../helpers/getToken.ts');
jest.mock('../helpers/getDevWorkspaceClient.ts');
jest.mock('../helpers/getServiceAccountToken.ts');

function makeUnsignedJwt(groups: string[]): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ groups })).toString('base64url');
  return `${header}.${body}.sig`;
}

describe('Catalog Templates Routes', () => {
  let app: FastifyInstance;
  const engGroup = '11111111-1111-1111-1111-111111111111';
  const finGroup = '22222222-2222-2222-2222-222222222222';
  const copilotGroup = '33333333-3333-3333-3333-333333333333';

  beforeEach(async () => {
    app = await setup({
      env: {
        CHE_TEMPLATES_NAMESPACE: 'che-templates',
        CHE_COPILOT_ENTRA_GROUPS: `entra-group:${copilotGroup}`,
        CHE_REQUIRE_TEMPLATE_GROUP_RBAC: 'true',
      },
    });
  });

  afterEach(() => {
    teardown(app);
    jest.clearAllMocks();
  });

  it('filters catalog templates by caller Entra groups and annotates copilotEnabled', async () => {
    (getToken as jest.Mock).mockReturnValueOnce(makeUnsignedJwt([engGroup, copilotGroup]));
    const baseClient = getDevWorkspaceClient('token');
    getDevWorkspaceClient.mockReturnValueOnce({
      ...baseClient,
      devWorkspaceTemplateApi: {
        ...baseClient.devWorkspaceTemplateApi,
        listInNamespace: jest.fn().mockResolvedValue([
          {
            apiVersion: 'workspace.devfile.io/v1alpha2',
            kind: 'DevWorkspaceTemplate',
            metadata: {
              name: 'java-backend-copilot',
              namespace: 'che-templates',
              annotations: {
                [ALLOWED_ENTRA_GROUPS_ANNOTATION]: `entra-group:${engGroup}`,
                [COPILOT_POLICY_ANNOTATION]: 'group-required',
              },
            },
          },
          {
            apiVersion: 'workspace.devfile.io/v1alpha2',
            kind: 'DevWorkspaceTemplate',
            metadata: {
              name: 'finance-only',
              namespace: 'che-templates',
              annotations: {
                [ALLOWED_ENTRA_GROUPS_ANNOTATION]: `entra-group:${finGroup}`,
                [COPILOT_POLICY_ANNOTATION]: 'denied',
              },
            },
          },
        ]),
      },
    });

    const res = await app.inject().get(`${baseApiPath}/catalog-templates`);

    expect(res.statusCode).toEqual(200);
    const body = res.json();
    expect(body).toHaveLength(1);
    expect(body[0].template.metadata.name).toEqual('java-backend-copilot');
    expect(body[0].copilotEnabled).toBe(true);
    expect(body[0].copilotBadge).toEqual('GitHub Copilot Enterprise: Enabled');
  });

  it('supports GET /api/namespace/:namespace/catalog-templates', async () => {
    (getToken as jest.Mock).mockReturnValueOnce(makeUnsignedJwt([engGroup]));

    const res = await app.inject().get(`${baseApiPath}/namespace/che-templates/catalog-templates`);

    expect(res.statusCode).toEqual(200);
    expect(Array.isArray(res.json())).toBe(true);
  });
});
