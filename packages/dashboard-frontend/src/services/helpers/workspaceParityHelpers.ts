/*
 * Copyright (c) 2026 Eclipse Che MicroK8s Extensions Contributors
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

export interface TemplatePreset {
  name: string;
  description?: string;
  default?: boolean;
  parameters: Record<string, string>;
  prebuild_instances?: number;
}

export interface TemplateUpdateStatus {
  isOutdated: boolean;
  pinnedVersion: string;
  activeVersion: string;
  badgeLabel: string;
  actionLabel: string;
  updateHint: string;
}

/**
 * Evaluates whether a running DevWorkspace lags behind the template's promoted active version,
 * driving the dashboard's Outdated Template Banner.
 */
export function evaluateTemplateVersionStatus(
  pinnedVersion: string | undefined,
  activeVersion: string | undefined,
): TemplateUpdateStatus {
  const pinned = (pinnedVersion || '').trim();
  const active = (activeVersion || '').trim();
  if (!active || !pinned || pinned === active) {
    return {
      isOutdated: false,
      pinnedVersion: pinned,
      activeVersion: active,
      badgeLabel: active ? `Up to date (${active})` : 'Current',
      actionLabel: '',
      updateHint: '',
    };
  }
  return {
    isOutdated: true,
    pinnedVersion: pinned,
    activeVersion: active,
    badgeLabel: `Update available: ${pinned} -> ${active}`,
    actionLabel: `Upgrade (${pinned} -> ${active})`,
    updateHint: `Workspace is pinned to template ${pinned}; active version is ${active}. Restart or rebuild to adopt the latest template.`,
  };
}

/**
 * Resolves curated template Preset parameters merged with caller overrides before workspace creation.
 */
export function resolvePresetSelection(
  presets: readonly TemplatePreset[],
  selectedName?: string,
  overrides?: Record<string, string>,
): Record<string, string> {
  const wanted = (selectedName || '').trim();
  let chosen: TemplatePreset | undefined;
  if (wanted) {
    chosen = presets.find(p => p.name === wanted);
    if (!chosen) {
      throw new Error(`Preset "${wanted}" not found`);
    }
  } else {
    chosen = presets.find(p => p.default) || presets[0];
  }
  return {
    ...(chosen ? chosen.parameters : {}),
    ...(overrides || {}),
  };
}

/**
 * Builds a ready-to-paste `.vscode/mcp.json` configuration for Native Windows VS Code
 * GitHub Copilot Enterprise Agent Mode targeting the cluster's clean-room MCP server.
 */
export function buildWindowsVSCodeMCPConfig(mcpEndpointUrl: string, serverName = 'che-microk8s'): string {
  const cleanUrl = mcpEndpointUrl.trim().replace(/\/+$/, '');
  if (!cleanUrl) {
    throw new Error('MCP endpoint URL is required');
  }
  const doc = {
    servers: {
      [serverName]: {
        type: 'http',
        url: cleanUrl.endsWith('/mcp') ? cleanUrl : `${cleanUrl}/mcp`,
      },
    },
  };
  return JSON.stringify(doc, null, 2);
}

/**
 * Constructs the Entra-ID-ACL-protected reverse-proxy URL for a shared workspace web port.
 */
export function buildWorkspaceShareUrl(baseUrl: string, shareId: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  const id = shareId.trim();
  if (!base || !id) {
    throw new Error('Both baseUrl and shareId are required');
  }
  return `${base}/share/${encodeURIComponent(id)}/`;
}

/**
 * Renders the client-side preview of the server-enforced `<username>-<uid>-<customtext>`
 * workspace name, stripping any duplicate own `<username>-<6digits>-` prefix.
 */
export function formatCanonicalWorkspacePreview(
  actorUpn: string,
  customName: string,
  uid = 100000,
): string {
  const rawActor = actorUpn.trim().toLowerCase() || 'user';
  const atIdx = rawActor.indexOf('@');
  const localPart = atIdx > 0 ? rawActor.slice(0, atIdx) : rawActor;
  const userSlug = localPart
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 16)
    .replace(/-+$/g, '') || 'user';

  let custom = customName.trim().toLowerCase();
  const ownPrefix = `${userSlug}-`;
  if (custom.startsWith(ownPrefix)) {
    const rest = custom.slice(ownPrefix.length);
    const dash = rest.indexOf('-');
    if (dash === 6 && /^\d{6}$/.test(rest.slice(0, 6)) && rest.length > 7) {
      custom = rest.slice(7);
    }
  }
  custom = custom.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!custom) {
    throw new Error('Workspace custom name is required');
  }
  const normalizedUid = Number.isInteger(uid) && uid >= 100000 && uid <= 599999 ? uid : 100000;
  const prefix = `${userSlug}-${normalizedUid}-`;
  const maxCustom = Math.max(3, 48 - prefix.length);
  const clippedCustom = custom.slice(0, maxCustom).replace(/-+$/g, '');
  return `${prefix}${clippedCustom}`;
}

/**
 * Returns the self-service workstation SSH onboarding one-liner served by che-console.
 */
export function buildSelfServiceCliOneLiner(consoleBaseUrl: string): string {
  const cleanUrl = consoleBaseUrl.trim().replace(/\/+$/, '');
  if (!cleanUrl) {
    throw new Error('Console base URL is required');
  }
  return `curl -fsSL ${cleanUrl}/cli/install.sh | sh`;
}
