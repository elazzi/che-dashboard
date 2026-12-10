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

export const ALLOWED_ENTRA_GROUPS_ANNOTATION = 'rbac.che.eclipse.org/allowed-entra-groups';
export const COPILOT_POLICY_ANNOTATION = 'ai.che.eclipse.org/copilot-policy';
export const ENTRA_GROUP_PREFIX = 'entra-group:';
export const DEFAULT_TEMPLATES_NAMESPACE = 'che-templates';

export type CopilotPolicy = 'allowed' | 'denied' | 'group-required';

export type CopilotBadgeLabel =
  | 'GitHub Copilot Enterprise: Enabled'
  | 'GitHub Copilot Enterprise: Restricted';

export interface TemplateCatalogFilterOptions {
  /**
   * When true, templates without `rbac.che.eclipse.org/allowed-entra-groups` are hidden.
   * Defaults to `process.env.CHE_REQUIRE_TEMPLATE_GROUP_RBAC === 'true'`.
   */
  requireGroupRbac?: boolean;
  /**
   * Entra ID group OIDs (raw `<OID>` or `entra-group:<OID>`) authorized for GitHub Copilot Enterprise.
   * Defaults to parsing `process.env.CHE_COPILOT_ENTRA_GROUPS`.
   */
  copilotEntraGroups?: readonly string[];
}

export interface CatalogTemplateItem {
  template: V1alpha2DevWorkspaceTemplate;
  copilotEnabled: boolean;
  copilotPolicy: CopilotPolicy;
  copilotBadge: CopilotBadgeLabel;
  allowedEntraGroups: string[];
}

/**
 * Normalizes an Entra ID group identifier so both `entra-group:<OID>` and raw `<OID>`
 * values match consistently regardless of prefix or UUID casing.
 */
export function normalizeEntraGroup(group: string): string {
  const trimmed = group.trim();
  if (!trimmed) {
    return '';
  }
  const withoutPrefix = trimmed.toLowerCase().startsWith(ENTRA_GROUP_PREFIX)
    ? trimmed.slice(ENTRA_GROUP_PREFIX.length)
    : trimmed;
  return withoutPrefix.trim().toLowerCase();
}

/**
 * Parses a comma- or whitespace-separated list of Entra ID group identifiers
 * from Kubernetes annotations or environment variables.
 */
export function parseGroupList(raw: string | undefined): string[] {
  if (!raw) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw.split(/[,\n;]+/)) {
    const trimmed = entry.trim();
    if (!trimmed) {
      continue;
    }
    const normalized = normalizeEntraGroup(trimmed);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      result.push(trimmed);
    }
  }
  return result;
}

/**
 * Decodes a base64url-encoded JWT payload segment into a UTF-8 JSON string.
 */
function decodeBase64Url(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padding = (4 - (base64.length % 4)) % 4;
  return Buffer.from(base64 + '='.repeat(padding), 'base64').toString('utf8');
}

/**
 * Extracts Entra ID `groups` claims from the caller's OIDC Bearer JWT payload.
 *
 * Note: Signature verification and cluster admission enforcement are handled by
 * Kubernetes OIDC authentication, oauth2-proxy, and `che-policy-webhook`.
 * This helper decodes the JWT payload strictly for UI catalog scoping and fails
 * closed (returning `[]`) for opaque, missing, or malformed tokens.
 */
export function extractEntraGroupsFromJwt(token: string | undefined): string[] {
  if (!token || typeof token !== 'string') {
    return [];
  }

  const rawToken = token.replace(/^Bearer\s+/i, '').trim();
  const segments = rawToken.split('.');
  if (segments.length !== 3 || !segments[1]) {
    return [];
  }

  try {
    const payload = JSON.parse(decodeBase64Url(segments[1])) as Record<string, unknown>;
    const groupsClaim = payload.groups;
    if (Array.isArray(groupsClaim)) {
      const seen = new Set<string>();
      const groups: string[] = [];
      for (const item of groupsClaim) {
        if (typeof item !== 'string') {
          continue;
        }
        const trimmed = item.trim();
        const normalized = normalizeEntraGroup(trimmed);
        if (normalized && !seen.has(normalized)) {
          seen.add(normalized);
          groups.push(trimmed);
        }
      }
      return groups;
    }
    if (typeof groupsClaim === 'string') {
      return parseGroupList(groupsClaim);
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Returns true if any normalized group in `userGroups` matches any normalized
 * group in `requiredGroups`.
 */
export function hasMatchingEntraGroup(
  userGroups: readonly string[],
  requiredGroups: readonly string[],
): boolean {
  if (userGroups.length === 0 || requiredGroups.length === 0) {
    return false;
  }

  const normalizedUserGroups = new Set<string>();
  for (const group of userGroups) {
    const normalized = normalizeEntraGroup(group);
    if (normalized) {
      normalizedUserGroups.add(normalized);
    }
  }

  if (normalizedUserGroups.size === 0) {
    return false;
  }

  for (const required of requiredGroups) {
    const normalizedRequired = normalizeEntraGroup(required);
    if (normalizedRequired && normalizedUserGroups.has(normalizedRequired)) {
      return true;
    }
  }
  return false;
}

/**
 * Resolves the `ai.che.eclipse.org/copilot-policy` annotation into a normalized policy mode.
 */
export function resolveCopilotPolicy(templateAnnotations?: Record<string, string>): CopilotPolicy {
  const raw = templateAnnotations?.[COPILOT_POLICY_ANNOTATION]?.trim().toLowerCase();
  if (raw === 'denied') {
    return 'denied';
  }
  if (raw === 'allowed') {
    return 'allowed';
  }
  return 'group-required';
}

/**
 * Evaluates whether a caller with `userGroups` is allowed to see/use a DevWorkspaceTemplate
 * based on its `rbac.che.eclipse.org/allowed-entra-groups` annotation.
 *
 * Templates without the annotation default to allowed unless `requireGroupRbac` is true.
 */
export function isTemplateAllowedForUser(
  userGroups: readonly string[],
  templateAnnotations?: Record<string, string>,
  requireGroupRbac = process.env.CHE_REQUIRE_TEMPLATE_GROUP_RBAC === 'true',
): boolean {
  const allowedGroups = parseGroupList(templateAnnotations?.[ALLOWED_ENTRA_GROUPS_ANNOTATION]);
  if (allowedGroups.length === 0) {
    return !requireGroupRbac;
  }
  return hasMatchingEntraGroup(userGroups, allowedGroups);
}

/**
 * Evaluates whether GitHub Copilot Enterprise is enabled for a caller launching a workspace
 * from the given template. Mirrors `che-policy-webhook`'s enforcement formula:
 *
 *   copilotAllowed = (user in copilotEntraGroups) && (template.copilotPolicy !== 'denied')
 */
export function isCopilotAllowedForUser(
  userGroups: readonly string[],
  templateAnnotations?: Record<string, string>,
  copilotEntraGroups: readonly string[] = parseGroupList(process.env.CHE_COPILOT_ENTRA_GROUPS),
): boolean {
  if (resolveCopilotPolicy(templateAnnotations) === 'denied') {
    return false;
  }
  return hasMatchingEntraGroup(userGroups, copilotEntraGroups);
}

/**
 * Filters `DevWorkspaceTemplate` catalog entries to those permitted for the caller's Entra ID
 * groups and annotates each entry with its computed GitHub Copilot Enterprise entitlement status.
 */
export function filterTemplatesForUser(
  templates: readonly V1alpha2DevWorkspaceTemplate[],
  userGroups: readonly string[],
  options?: TemplateCatalogFilterOptions,
): CatalogTemplateItem[] {
  const requireGroupRbac =
    options?.requireGroupRbac ?? process.env.CHE_REQUIRE_TEMPLATE_GROUP_RBAC === 'true';
  const copilotEntraGroups =
    options?.copilotEntraGroups ?? parseGroupList(process.env.CHE_COPILOT_ENTRA_GROUPS);

  const filtered: CatalogTemplateItem[] = [];
  for (const template of templates) {
    const annotations = template.metadata?.annotations;
    if (!isTemplateAllowedForUser(userGroups, annotations, requireGroupRbac)) {
      continue;
    }

    const copilotPolicy = resolveCopilotPolicy(annotations);
    const copilotEnabled = isCopilotAllowedForUser(userGroups, annotations, copilotEntraGroups);
    const copilotBadge: CopilotBadgeLabel = copilotEnabled
      ? 'GitHub Copilot Enterprise: Enabled'
      : 'GitHub Copilot Enterprise: Restricted';

    filtered.push({
      template,
      copilotEnabled,
      copilotPolicy,
      copilotBadge,
      allowedEntraGroups: parseGroupList(annotations?.[ALLOWED_ENTRA_GROUPS_ANNOTATION]),
    });
  }

  return filtered;
}
