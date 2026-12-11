/*
 * Copyright (c) 2026 Eclipse Che MicroK8s Extensions Contributors
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  BuildLogEntry,
  EnterpriseParityClient,
  GroupQuota,
  InsightsSummary,
  ShareGrant,
} from '../../services/enterpriseApiClient';
import {
  buildWindowsVSCodeMCPConfig,
  buildWorkspaceShareUrl,
} from '../../services/helpers/workspaceParityHelpers';

export interface EnterpriseParityProps {
  lifecycleBaseUrl: string;
  workspaceName: string;
  ownerUpn: string;
  podIp: string;
}

/**
 * QuotasPanel displays per-Entra-group workspace, vCPU, RAM, and Dell PowerStore PVC limits.
 */
export const QuotasPanel: React.FC<{ client: EnterpriseParityClient }> = ({ client }) => {
  const [quotas, setQuotas] = useState<GroupQuota[]>([]);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    client
      .listQuotas()
      .then(setQuotas)
      .catch(e => setError(String(e)));
  }, [client]);

  return (
    <section aria-label="Entra ID Group Quotas">
      <h3>Entra ID Group Quotas</h3>
      {error && <p role="alert">{error}</p>}
      <table>
        <thead>
          <tr>
            <th>Entra Group</th>
            <th>Max Workspaces</th>
            <th>Max vCPU</th>
            <th>Max RAM</th>
            <th>Max PowerStore PVC</th>
          </tr>
        </thead>
        <tbody>
          {quotas.map(q => (
            <tr key={q.entra_group}>
              <td>{q.entra_group}</td>
              <td>{q.max_workspaces}</td>
              <td>{q.max_cpu}</td>
              <td>{q.max_memory_gib} GiB</td>
              <td>{q.max_storage_gib} GiB</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
};

/**
 * InsightsPanel renders org-wide usage & FinOps analytics (Windows VS Code vs Browser mix,
 * GitHub Copilot Enterprise sessions, and PowerStore prebuild hits) + MCP config snippet.
 */
export const InsightsPanel: React.FC<{
  client: EnterpriseParityClient;
  lifecycleBaseUrl: string;
}> = ({ client, lifecycleBaseUrl }) => {
  const [summary, setSummary] = useState<InsightsSummary | null>(null);

  useEffect(() => {
    client
      .getInsightsSummary()
      .then(setSummary)
      .catch(() => setSummary(null));
  }, [client]);

  const mcpSnippet = buildWindowsVSCodeMCPConfig(lifecycleBaseUrl);

  return (
    <section aria-label="Deployment Usage and FinOps Insights">
      <h3>Deployment Insights &amp; Copilot Enterprise MCP</h3>
      {summary ? (
        <ul>
          <li>Unique Active Users: {summary.unique_active_users}</li>
          <li>Active Minutes: {summary.total_active_minutes.toFixed(1)}</li>
          <li>
            IDE Mix: Windows VS Code SSH ({summary.windows_vscode_sessions}) / Browser che-code (
            {summary.browser_che_code_sessions})
          </li>
          <li>GitHub Copilot Enterprise Sessions: {summary.copilot_enterprise_sessions}</li>
          <li>PowerStore Prebuild Thin-Clone Hits: {summary.powerstore_prebuild_hits}</li>
        </ul>
      ) : (
        <p>Loading deployment insights…</p>
      )}
      <details>
        <summary>Windows VS Code Copilot Agent Mode (.vscode/mcp.json)</summary>
        <pre>{mcpSnippet}</pre>
      </details>
    </section>
  );
};

/**
 * PortShareModal manages Entra-ID-ACL-protected workspace port shares (owner / group / authenticated).
 */
export const PortShareModal: React.FC<EnterpriseParityProps & { isOpen: boolean; onClose: () => void }> = ({
  lifecycleBaseUrl,
  workspaceName,
  ownerUpn,
  podIp,
  isOpen,
  onClose,
}) => {
  const [shares, setShares] = useState<ShareGrant[]>([]);
  const [shareId, setShareId] = useState(`${workspaceName}-app`);
  const [targetPort, setTargetPort] = useState(8080);
  const [visibility, setVisibility] = useState<'owner' | 'group' | 'authenticated'>('group');
  const [groups, setGroups] = useState('grp-backend');

  const client = new EnterpriseParityClient(lifecycleBaseUrl);

  useEffect(() => {
    if (!isOpen) return;
    client
      .listShares()
      .then(setShares)
      .catch(() => setShares([]));
  }, [isOpen, lifecycleBaseUrl]);

  if (!isOpen) {
    return null;
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await client.createShare({
      id: shareId,
      workspace: workspaceName,
      owner_upn: ownerUpn,
      target_ip: podIp,
      target_port: targetPort,
      visibility,
      allowed_entra_groups:
        visibility === 'group'
          ? groups
              .split(',')
              .map(g => g.trim())
              .filter(Boolean)
          : [],
    });
    setShares(prev => [...prev.filter(s => s.id !== created.id), created]);
  };

  return (
    <div role="dialog" aria-label="Workspace Port Sharing">
      <h3>Share Workspace Port ({workspaceName})</h3>
      <form onSubmit={handleCreate}>
        <label>
          Share ID <input value={shareId} onChange={e => setShareId(e.target.value)} />
        </label>
        <label>
          Port{' '}
          <input
            type="number"
            value={targetPort}
            onChange={e => setTargetPort(Number(e.target.value))}
          />
        </label>
        <label>
          Entra ACL
          <select
            value={visibility}
            onChange={e => setVisibility(e.target.value as ShareGrant['visibility'])}
          >
            <option value="owner">Owner Only</option>
            <option value="group">Entra ID Group</option>
            <option value="authenticated">Any Authenticated Entra User</option>
          </select>
        </label>
        {visibility === 'group' && (
          <label>
            Allowed Entra Groups <input value={groups} onChange={e => setGroups(e.target.value)} />
          </label>
        )}
        <button type="submit">Create Share</button>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </form>
      <ul>
        {shares.map(s => (
          <li key={s.id}>
            <a href={buildWorkspaceShareUrl(lifecycleBaseUrl, s.id)} target="_blank" rel="noreferrer">
              {s.id}
            </a>{' '}
            ({s.visibility})
          </li>
        ))}
      </ul>
    </div>
  );
};

/**
 * BuildLogDrawer displays live workspace build, PowerStore prebuild, and DAG startup-script logs
 * using GET /v1/builds/logs and Server-Sent Events (/v1/builds/stream).
 */
export const BuildLogDrawer: React.FC<{
  lifecycleBaseUrl: string;
  workspaceName: string;
  isOpen: boolean;
  onClose: () => void;
}> = ({ lifecycleBaseUrl, workspaceName, isOpen, onClose }) => {
  const [entries, setEntries] = useState<BuildLogEntry[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const client = new EnterpriseParityClient(lifecycleBaseUrl);
    client
      .getBuildLogs(workspaceName)
      .then(setEntries)
      .catch(() => setEntries([]));

    if (typeof EventSource !== 'undefined') {
      const es = new EventSource(client.buildLogStreamUrl(workspaceName));
      es.onmessage = ev => {
        try {
          const item = JSON.parse(ev.data) as BuildLogEntry;
          setEntries(prev => (prev.some(p => p.seq === item.seq) ? prev : [...prev, item]));
        } catch {
          // ignore malformed SSE frame
        }
      };
      return () => es.close();
    }
    return undefined;
  }, [isOpen, lifecycleBaseUrl, workspaceName]);

  if (!isOpen) {
    return null;
  }

  return (
    <aside aria-label="Workspace Build Logs">
      <h3>Build &amp; Startup Logs — {workspaceName}</h3>
      <button type="button" onClick={onClose}>
        Close
      </button>
      <pre>
        {entries
          .map(e => `${e.timestamp} [${e.stage}/${e.level}] ${e.message}`)
          .join('\n') || 'Waiting for build logs…'}
      </pre>
    </aside>
  );
};
