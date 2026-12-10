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

import type { V1alpha2DevWorkspaceTemplate } from '@devfile/api';

import {
  ALLOWED_ENTRA_GROUPS_ANNOTATION,
  COPILOT_POLICY_ANNOTATION,
  extractEntraGroupsFromJwt,
  filterTemplatesForUser,
  isCopilotAllowedForUser,
  isTemplateAllowedForUser,
  normalizeEntraGroup,
} from '@/devworkspaceClient/services/templateGroupFilter';

function makeUnsignedJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.signature`;
}

function makeTemplate(
  name: string,
  annotations?: Record<string, string>,
): V1alpha2DevWorkspaceTemplate {
  return {
    apiVersion: 'workspace.devfile.io/v1alpha2',
    kind: 'DevWorkspaceTemplate',
    metadata: {
      name,
      namespace: 'che-templates',
      annotations,
    },
  };
}

describe('templateGroupFilter', () => {
  const backendGroupOid = '11111111-1111-1111-1111-111111111111';
  const financeGroupOid = '22222222-2222-2222-2222-222222222222';
  const copilotGroupOid = '33333333-3333-3333-3333-333333333333';

  describe('normalizeEntraGroup', () => {
    it('normalizes prefixed and raw OIDs identically', () => {
      expect(normalizeEntraGroup(`entra-group:${backendGroupOid.toUpperCase()}`)).toEqual(
        backendGroupOid,
      );
      expect(normalizeEntraGroup(`  ${backendGroupOid}  `)).toEqual(backendGroupOid);
    });
  });

  describe('extractEntraGroupsFromJwt', () => {
    it('extracts groups array from Bearer JWT payload', () => {
      const jwt = makeUnsignedJwt({
        preferred_username: 'alice@corp.example',
        groups: [backendGroupOid, `entra-group:${copilotGroupOid}`, backendGroupOid],
      });

      expect(extractEntraGroupsFromJwt(`Bearer ${jwt}`)).toEqual([
        backendGroupOid,
        `entra-group:${copilotGroupOid}`,
      ]);
    });

    it('returns empty array for missing, opaque, or malformed tokens', () => {
      expect(extractEntraGroupsFromJwt(undefined)).toEqual([]);
      expect(extractEntraGroupsFromJwt('opaque-token-without-dots')).toEqual([]);
      expect(extractEntraGroupsFromJwt('bad.!!!invalid-json!!!.sig')).toEqual([]);
    });
  });

  describe('isTemplateAllowedForUser', () => {
    it('allows unannotated templates by default and denies them when requireGroupRbac is true', () => {
      expect(isTemplateAllowedForUser([], undefined, false)).toBe(true);
      expect(isTemplateAllowedForUser([], undefined, true)).toBe(false);
    });

    it('matches both entra-group:<OID> and raw <OID> across annotations and JWT claims', () => {
      const annotations = {
        [ALLOWED_ENTRA_GROUPS_ANNOTATION]: `entra-group:${backendGroupOid}`,
      };

      expect(isTemplateAllowedForUser([backendGroupOid], annotations, true)).toBe(true);
      expect(isTemplateAllowedForUser([`entra-group:${backendGroupOid}`], annotations, true)).toBe(
        true,
      );
      expect(isTemplateAllowedForUser([financeGroupOid], annotations, true)).toBe(false);
    });
  });

  describe('isCopilotAllowedForUser', () => {
    it('allows Copilot only when user is in copilotEntraGroups and template policy is not denied', () => {
      expect(
        isCopilotAllowedForUser(
          [backendGroupOid, copilotGroupOid],
          { [COPILOT_POLICY_ANNOTATION]: 'group-required' },
          [`entra-group:${copilotGroupOid}`],
        ),
      ).toBe(true);

      expect(
        isCopilotAllowedForUser(
          [backendGroupOid, copilotGroupOid],
          { [COPILOT_POLICY_ANNOTATION]: 'denied' },
          [copilotGroupOid],
        ),
      ).toBe(false);

      expect(
        isCopilotAllowedForUser(
          [backendGroupOid],
          { [COPILOT_POLICY_ANNOTATION]: 'allowed' },
          [copilotGroupOid],
        ),
      ).toBe(false);
    });
  });

  describe('filterTemplatesForUser', () => {
    it('filters catalog templates by Entra group and computes Copilot badges', () => {
      const templates = [
        makeTemplate('java-backend-copilot', {
          [ALLOWED_ENTRA_GROUPS_ANNOTATION]: `entra-group:${backendGroupOid}`,
          [COPILOT_POLICY_ANNOTATION]: 'group-required',
        }),
        makeTemplate('restricted-no-ai-finance', {
          [ALLOWED_ENTRA_GROUPS_ANNOTATION]: `entra-group:${financeGroupOid}, entra-group:${backendGroupOid}`,
          [COPILOT_POLICY_ANNOTATION]: 'denied',
        }),
        makeTemplate('finance-only', {
          [ALLOWED_ENTRA_GROUPS_ANNOTATION]: financeGroupOid,
        }),
        makeTemplate('shared-base'),
      ];

      const result = filterTemplatesForUser(templates, [backendGroupOid, copilotGroupOid], {
        requireGroupRbac: false,
        copilotEntraGroups: [`entra-group:${copilotGroupOid}`],
      });

      expect(result.map(item => item.template.metadata?.name)).toEqual([
        'java-backend-copilot',
        'restricted-no-ai-finance',
        'shared-base',
      ]);
      expect(result[0].copilotEnabled).toBe(true);
      expect(result[0].copilotBadge).toEqual('GitHub Copilot Enterprise: Enabled');
      expect(result[1].copilotEnabled).toBe(false);
      expect(result[1].copilotBadge).toEqual('GitHub Copilot Enterprise: Restricted');
      expect(result[2].copilotEnabled).toBe(true);
    });
  });
});
