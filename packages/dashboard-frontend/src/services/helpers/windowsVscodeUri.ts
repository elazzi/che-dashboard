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

export const SSH_HOST_ANNOTATION = 'ssh.che.eclipse.org/host';
export const SSH_PORT_ANNOTATION = 'ssh.che.eclipse.org/port';
export const SSH_USER_ANNOTATION = 'ssh.che.eclipse.org/user';
export const SSH_FOLDER_ANNOTATION = 'ssh.che.eclipse.org/folder';
export const SSH_ALIAS_ANNOTATION = 'ssh.che.eclipse.org/alias';
export const SSH_ENABLED_ANNOTATION = 'ssh.che.eclipse.org/enabled';
export const SSH_JETBRAINS_IDE_ANNOTATION = 'ssh.che.eclipse.org/jetbrains-ide';

export const DEFAULT_SSH_PORT = 2222;
export const DEFAULT_SSH_USER = 'dev';
export const DEFAULT_SSH_FOLDER = '/projects';
export const DEFAULT_JETBRAINS_IDE = 'IU';

/**
 * Minimal structural workspace shape compatible with both `Workspace`
 * (from `@/services/workspace-adapter`) and raw `DevWorkspace` CRs.
 */
export interface SshWorkspaceLike {
  name?: string;
  resourceName?: string;
  ref?: {
    metadata?: {
      name?: string;
      annotations?: Record<string, string>;
    };
  };
  metadata?: {
    name?: string;
    annotations?: Record<string, string>;
  };
}

export interface BuildWindowsVSCodeUriOptions {
  /**
   * When true, prefer the `~/.ssh/config` alias (`che.<workspaceName>`) in `uri`
   * even when an explicit `ssh.che.eclipse.org/host` annotation is present.
   */
  preferAlias?: boolean;
  /**
   * When true, append `?windowId=_blank` to `uri`, `aliasUri`, and `directUri`
   * so each launch opens a separate Native VS Code window.
   */
  openInNewWindow?: boolean;
}

export interface WindowsVSCodeRemoteSshTarget {
  /** Ready-to-launch VS Code URI: `vscode://vscode-remote/ssh-remote+<target><folder>` */
  uri: string;
  /** Dedicated multi-window VS Code URI ending with `?windowId=_blank` */
  multiWindowUri: string;
  /** JetBrains Gateway URI (`jetbrains-gateway://connect#type=ssh&...`) for IntelliJ IDEA */
  jetbrainsGatewayUri: string;
  /** JetBrains product code (e.g. `IU` for IntelliJ IDEA Ultimate, `PY` for PyCharm) */
  jetbrainsIdeCode: string;
  /** Alias-based VS Code URI (`vscode://vscode-remote/ssh-remote+che.<workspaceName><folder>`) */
  aliasUri: string;
  /** Direct host VS Code URI when `ssh.che.eclipse.org/host` is annotated */
  directUri?: string;
  /** Target authority segment used in `uri` */
  target: string;
  /** Explicit host/IP from `ssh.che.eclipse.org/host`, if annotated */
  host?: string;
  /** Managed OpenSSH config host alias (`che.<workspaceName>` or explicit override) */
  alias: string;
  /** SSH TCP port (default: 2222) */
  port: number;
  /** SSH username (default: `dev`) */
  user: string;
  /** Remote workspace folder path starting with `/` (default: `/projects`) */
  folder: string;
  /** Ready-to-run OpenSSH CLI command (e.g. `ssh -p 2222 dev@10.244.1.42` or `ssh che.<name>`) */
  sshCommand: string;
  /** Alias-based OpenSSH CLI command (`ssh che.<workspaceName>`) */
  aliasSshCommand: string;
  /** True when the workspace carries explicit SSH annotations (`host`, `alias`, or `enabled=true`) */
  hasExplicitSshConfig: boolean;
}

const SAFE_TOKEN_PATTERN = /^[a-zA-Z0-9._:@[\]-]+$/;

function sanitizeToken(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed || !SAFE_TOKEN_PATTERN.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

function parsePort(rawPort: string | undefined): number {
  if (!rawPort) {
    return DEFAULT_SSH_PORT;
  }
  const parsed = Number.parseInt(rawPort.trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    return DEFAULT_SSH_PORT;
  }
  return parsed;
}

function normalizeFolder(rawFolder: string | undefined): string {
  const trimmed = rawFolder?.trim();
  if (!trimmed) {
    return DEFAULT_SSH_FOLDER;
  }
  const cleaned = trimmed.replace(/[\r\n]/g, '');
  if (!cleaned) {
    return DEFAULT_SSH_FOLDER;
  }
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}

function formatHostForAuthority(host: string): string {
  if (host.includes(':') && !host.startsWith('[')) {
    return `[${host}]`;
  }
  return host;
}

function encodeFolderPath(folder: string): string {
  return folder
    .split('/')
    .map(segment => encodeURIComponent(segment))
    .join('/');
}

function getWorkspaceAnnotations(workspace: SshWorkspaceLike): Record<string, string> {
  return workspace.ref?.metadata?.annotations ?? workspace.metadata?.annotations ?? {};
}

function getWorkspaceName(workspace: SshWorkspaceLike): string | undefined {
  return sanitizeToken(
    workspace.name || workspace.resourceName || workspace.ref?.metadata?.name || workspace.metadata?.name,
  );
}

/**
 * Builds a Native Windows VS Code Remote-SSH launch URI (`vscode://vscode-remote/ssh-remote+...`)
 * and matching OpenSSH CLI command from workspace annotations (`ssh.che.eclipse.org/*`) or the
 * workspace's `che.<workspaceName>` SSH config alias.
 *
 * Returns `undefined` when Remote-SSH is explicitly disabled (`ssh.che.eclipse.org/enabled: "false"`)
 * or when neither a host annotation nor a valid workspace name is available.
 */
export function buildWindowsVSCodeRemoteSshUri(
  workspace: SshWorkspaceLike | undefined,
  options?: BuildWindowsVSCodeUriOptions,
): WindowsVSCodeRemoteSshTarget | undefined {
  if (!workspace) {
    return undefined;
  }

  const annotations = getWorkspaceAnnotations(workspace);
  if (annotations[SSH_ENABLED_ANNOTATION]?.trim().toLowerCase() === 'false') {
    return undefined;
  }

  const host = sanitizeToken(annotations[SSH_HOST_ANNOTATION]);
  const explicitAlias = sanitizeToken(annotations[SSH_ALIAS_ANNOTATION]);
  const workspaceName = getWorkspaceName(workspace);

  if (!host && !explicitAlias && !workspaceName) {
    return undefined;
  }

  const port = parsePort(annotations[SSH_PORT_ANNOTATION]);
  const user = sanitizeToken(annotations[SSH_USER_ANNOTATION]) ?? DEFAULT_SSH_USER;
  const folder = normalizeFolder(annotations[SSH_FOLDER_ANNOTATION]);
  const encodedFolder = encodeFolderPath(folder);
  const rawIdeCode = annotations[SSH_JETBRAINS_IDE_ANNOTATION]?.trim().toUpperCase();
  const jetbrainsIdeCode =
    rawIdeCode && /^[A-Z]{2,4}$/.test(rawIdeCode) ? rawIdeCode : DEFAULT_JETBRAINS_IDE;
  const windowSuffix = options?.openInNewWindow ? '?windowId=_blank' : '';

  const alias = explicitAlias ?? (workspaceName ? `che.${workspaceName}` : host!);
  const aliasUri = `vscode://vscode-remote/ssh-remote+${alias}${encodedFolder}${windowSuffix}`;
  const aliasSshCommand = `ssh ${alias}`;

  const directTarget = host
    ? port === 22
      ? `${user}@${formatHostForAuthority(host)}`
      : `${user}@${formatHostForAuthority(host)}:${port}`
    : undefined;
  const directUri = directTarget
    ? `vscode://vscode-remote/ssh-remote+${directTarget}${encodedFolder}${windowSuffix}`
    : undefined;

  const useAlias = Boolean(options?.preferAlias || explicitAlias || !directTarget);
  const target = useAlias ? alias : directTarget!;
  const uri = useAlias ? aliasUri : directUri!;
  const multiWindowUri = uri.includes('?') ? uri : `${uri}?windowId=_blank`;
  const gatewayHost = useAlias ? alias : host!;
  const gatewayPort = useAlias ? 22 : port;
  const jetbrainsGatewayUri =
    `jetbrains-gateway://connect#type=ssh&host=${encodeURIComponent(gatewayHost)}` +
    `&user=${encodeURIComponent(user)}&port=${gatewayPort}` +
    `&projectPath=${encodeURIComponent(folder)}&ideProductCode=${encodeURIComponent(jetbrainsIdeCode)}`;

  const sshCommand = host ? `ssh -p ${port} ${user}@${host}` : aliasSshCommand;
  const hasExplicitSshConfig = Boolean(
    host ||
      explicitAlias ||
      annotations[SSH_ENABLED_ANNOTATION]?.trim().toLowerCase() === 'true',
  );

  return {
    uri,
    multiWindowUri,
    jetbrainsGatewayUri,
    jetbrainsIdeCode,
    aliasUri,
    directUri,
    target,
    host,
    alias,
    port,
    user,
    folder,
    sshCommand,
    aliasSshCommand,
    hasExplicitSshConfig,
  };
}
