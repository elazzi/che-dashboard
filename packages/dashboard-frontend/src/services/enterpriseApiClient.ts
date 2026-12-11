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

/**
 * Clean-room HTTP client for che-lifecycle-controller v0.4.0-v0.8.0 parity APIs
 * (Quotas, FinOps Insights, Entra Port Sharing, and Workspace Build Logs).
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
}
