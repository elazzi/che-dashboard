/*
 * Copyright (c) 2026 Eclipse Che MicroK8s Extensions Contributors
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

export interface GroupQuota {
  entra_group: string;
  max_workspaces: number;
  max_cpu: number;
  max_memory_gib: number;
  max_storage_gib: number;
}

export interface InsightsSummary {
  total_samples: number;
  unique_active_users: number;
  total_active_minutes: number;
  windows_vscode_sessions: number;
  browser_che_code_sessions: number;
  copilot_enterprise_sessions: number;
  powerstore_prebuild_hits: number;
}

export interface ShareGrant {
  id: string;
  workspace: string;
  namespace?: string;
  owner_upn: string;
  target_ip: string;
  target_port: number;
  visibility: 'owner' | 'group' | 'authenticated';
  allowed_entra_groups?: string[];
}

export interface BuildLogEntry {
  seq: number;
  workspace: string;
  stage: string;
  level: string;
  message: string;
  timestamp: string;
}

export interface WorkspacePodHealth {
  workspace: string;
  healthy: boolean;
  phase?: string;
  ready?: boolean;
  restart_count: number;
  oom_killed: boolean;
  reason?: string;
  message?: string;
}

export interface EnterpriseWorkspaceSummary {
  name: string;
  owner?: string;
  namespace?: string;
  status?: string;
  template_name?: string;
  template_version?: string;
  latest_template_version?: string;
  storage_gib?: number;
  storage_class?: string;
  pvc_name?: string;
  uid?: number;
  work_dir?: string;
}

/**
 * Clean-room HTTP client for che-lifecycle-controller v0.4.0-v2.0.2 enterprise APIs
 * (Quotas, FinOps Insights, Entra Port Sharing, Build Logs, Pod Health, Online Storage Resize,
 * Template Drift Upgrade, Workspace Clone, and AES-256-GCM Encrypted Env Secrets).
 */
export class EnterpriseParityClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(baseUrl: string, fetchImpl: typeof fetch = fetch) {
    this.baseUrl = baseUrl.trim().replace(/\/+$/, '');
    this.fetchImpl = fetchImpl;
  }

  async listQuotas(): Promise<GroupQuota[]> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/quotas`);
    if (!res.ok) {
      throw new Error(`Failed to fetch quotas (HTTP ${res.status})`);
    }
    return (await res.json()) as GroupQuota[];
  }

  async getInsightsSummary(): Promise<InsightsSummary> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/insights/summary`);
    if (!res.ok) {
      throw new Error(`Failed to fetch insights (HTTP ${res.status})`);
    }
    return (await res.json()) as InsightsSummary;
  }

  async listShares(): Promise<ShareGrant[]> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/shares`);
    if (!res.ok) {
      throw new Error(`Failed to fetch shares (HTTP ${res.status})`);
    }
    return (await res.json()) as ShareGrant[];
  }

  async createShare(grant: ShareGrant): Promise<ShareGrant> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/shares`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(grant),
    });
    if (!res.ok) {
      throw new Error(`Failed to create share (HTTP ${res.status})`);
    }
    return (await res.json()) as ShareGrant;
  }

  async deleteShare(id: string): Promise<void> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/shares?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      throw new Error(`Failed to delete share (HTTP ${res.status})`);
    }
  }

  async getBuildLogs(workspace: string): Promise<BuildLogEntry[]> {
    const res = await this.fetchImpl(
      `${this.baseUrl}/v1/builds/logs?workspace=${encodeURIComponent(workspace)}`,
    );
    if (!res.ok) {
      throw new Error(`Failed to fetch build logs (HTTP ${res.status})`);
    }
    return (await res.json()) as BuildLogEntry[];
  }

  buildLogStreamUrl(workspace: string): string {
    return `${this.baseUrl}/v1/builds/stream?workspace=${encodeURIComponent(workspace)}`;
  }

  async getWorkspaceHealth(workspace: string): Promise<WorkspacePodHealth> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/ws/${encodeURIComponent(workspace)}/health`);
    if (!res.ok) {
      throw new Error(`Failed to fetch workspace health (HTTP ${res.status})`);
    }
    return (await res.json()) as WorkspacePodHealth;
  }

  async resizeWorkspaceStorage(workspace: string, storageGiB: number): Promise<EnterpriseWorkspaceSummary> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/ws/${encodeURIComponent(workspace)}/storage`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storage_gib: storageGiB }),
    });
    if (!res.ok) {
      throw new Error(`Failed to resize workspace storage (HTTP ${res.status})`);
    }
    return (await res.json()) as EnterpriseWorkspaceSummary;
  }

  async upgradeWorkspaceTemplate(workspace: string): Promise<EnterpriseWorkspaceSummary> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/ws/${encodeURIComponent(workspace)}/upgrade`, {
      method: 'POST',
    });
    if (!res.ok) {
      throw new Error(`Failed to upgrade workspace template (HTTP ${res.status})`);
    }
    return (await res.json()) as EnterpriseWorkspaceSummary;
  }

  async cloneWorkspace(workspace: string, cloneName: string): Promise<EnterpriseWorkspaceSummary> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/ws/${encodeURIComponent(workspace)}/clone`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: cloneName }),
    });
    if (!res.ok) {
      throw new Error(`Failed to clone workspace (HTTP ${res.status})`);
    }
    return (await res.json()) as EnterpriseWorkspaceSummary;
  }

  async listWorkspaceSecretKeys(workspace: string): Promise<string[]> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/ws/${encodeURIComponent(workspace)}/secrets`);
    if (!res.ok) {
      throw new Error(`Failed to list workspace secrets (HTTP ${res.status})`);
    }
    const payload = (await res.json()) as { keys?: string[] };
    return payload.keys || [];
  }

  async setWorkspaceSecrets(workspace: string, env: Record<string, string>): Promise<string[]> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/ws/${encodeURIComponent(workspace)}/secrets`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ env }),
    });
    if (!res.ok) {
      throw new Error(`Failed to update workspace secrets (HTTP ${res.status})`);
    }
    const payload = (await res.json()) as { keys?: string[] };
    return payload.keys || [];
  }

  async deleteWorkspaceSecret(workspace: string, key: string): Promise<string[]> {
    const res = await this.fetchImpl(
      `${this.baseUrl}/v1/ws/${encodeURIComponent(workspace)}/secrets?key=${encodeURIComponent(key)}`,
      { method: 'DELETE' },
    );
    if (!res.ok) {
      throw new Error(`Failed to delete workspace secret (HTTP ${res.status})`);
    }
    const payload = (await res.json()) as { keys?: string[] };
    return payload.keys || [];
  }
}
