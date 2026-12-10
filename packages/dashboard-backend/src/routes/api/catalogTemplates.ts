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

import { FastifyInstance, FastifyRequest } from 'fastify';

import { baseApiPath } from '@/constants/config';
import { namespacedSchema } from '@/constants/schemas';
import {
  DEFAULT_TEMPLATES_NAMESPACE,
  extractEntraGroupsFromJwt,
  filterTemplatesForUser,
} from '@/devworkspaceClient/services/templateGroupFilter';
import { restParams } from '@/models';
import { getDevWorkspaceClient } from '@/routes/api/helpers/getDevWorkspaceClient';
import { getServiceAccountToken } from '@/routes/api/helpers/getServiceAccountToken';
import { getToken } from '@/routes/api/helpers/getToken';
import { getSchema } from '@/services/helpers';

const tags = ['Catalog Templates'];

function getConfiguredTemplatesNamespace(): string {
  const configured = process.env.CHE_TEMPLATES_NAMESPACE?.trim();
  return configured || DEFAULT_TEMPLATES_NAMESPACE;
}

async function listFilteredCatalogTemplates(request: FastifyRequest, targetNamespace: string) {
  const userToken = getToken(request);
  const userGroups = extractEntraGroupsFromJwt(userToken);

  const catalogNamespace = getConfiguredTemplatesNamespace();
  const apiToken = targetNamespace === catalogNamespace ? getServiceAccountToken() : userToken;
  const { devWorkspaceTemplateApi } = getDevWorkspaceClient(apiToken);
  const templates = await devWorkspaceTemplateApi.listInNamespace(targetNamespace);

  return filterTemplatesForUser(templates || [], userGroups);
}

export function registerCatalogTemplatesRoutes(instance: FastifyInstance) {
  instance.register(async server => {
    /**
     * GET /dashboard/api/catalog-templates
     * Returns Entra ID group-filtered DevWorkspaceTemplate catalog entries from
     * CHE_TEMPLATES_NAMESPACE (default: `che-templates`) annotated with `copilotEnabled`.
     */
    server.get(
      `${baseApiPath}/catalog-templates`,
      getSchema({
        tags,
      }),
      async function (request: FastifyRequest) {
        const targetNamespace = getConfiguredTemplatesNamespace();
        return listFilteredCatalogTemplates(request, targetNamespace);
      },
    );

    /**
     * GET /dashboard/api/namespace/:namespace/catalog-templates
     * Returns Entra ID group-filtered DevWorkspaceTemplate catalog entries from the
     * requested namespace annotated with `copilotEnabled`.
     */
    server.get(
      `${baseApiPath}/namespace/:namespace/catalog-templates`,
      getSchema({
        tags,
        params: namespacedSchema,
      }),
      async function (request: FastifyRequest) {
        const { namespace } = request.params as restParams.INamespacedParams;
        return listFilteredCatalogTemplates(request, namespace);
      },
    );
  });
}
