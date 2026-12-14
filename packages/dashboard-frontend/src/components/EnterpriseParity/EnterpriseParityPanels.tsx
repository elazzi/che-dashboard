/*
 * Copyright (c) 2026 Eclipse Che MicroK8s Extensions Contributors
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

import React, { CSSProperties, useEffect, useState } from 'react';
import {
  BuildLogEntry,
  EnterpriseParityClient,
  EnterpriseWorkspaceSummary,
  GroupQuota,
  InsightsSummary,
  ShareGrant,
  WorkspacePodHealth,
} from '../../services/enterpriseApiClient';
import {
  buildWindowsVSCodeMCPConfig,
  buildWorkspaceShareUrl,
  evaluateTemplateVersionStatus,
} from '../../services/helpers/workspaceParityHelpers';

/**
 * Enterprise Cloud Console v1.3.0 design tokens (clean-room, EPL-2.0).
 * Inline styles keep these panels self-contained and consistent with the console UI:
 * crisp subtle borders, card elevation, single-line no-wrap controls, status badges and
 * muted centered empty states.
 */
const BORDER = '1px solid rgba(148, 163, 184, 0.14)';
const MUTED = '#94a3b8';

const styles: Record<string, CSSProperties> = {
  card: {
    background: '#0f172a',
    color: '#e2e8f0',
    border: BORDER,
    borderRadius: 8,
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.35), 0 4px 12px rgba(0, 0, 0, 0.2)',
    padding: 16,
    marginBottom: 16,
  },
  title: {
    margin: '0 0 12px',
    fontSize: 16,
    fontWeight: 600,
    letterSpacing: '0.01em',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingBottom: 12,
    marginBottom: 12,
    borderBottom: BORDER,
  },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  th: {
    textAlign: 'left',
    padding: '8px 12px',
    color: MUTED,
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    borderBottom: BORDER,
    whiteSpace: 'nowrap',
  },
  td: { padding: '8px 12px', borderBottom: BORDER, whiteSpace: 'nowrap' },
  empty: { textAlign: 'center', color: MUTED, padding: '20px 12px', fontStyle: 'italic' },
  error: {
    margin: '0 0 12px',
    padding: '8px 12px',
    color: '#fecaca',
    background: 'rgba(239, 68, 68, 0.12)',
    border: '1px solid rgba(239, 68, 68, 0.35)',
    borderRadius: 6,
  },
  kpiGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: 12,
    listStyle: 'none',
    margin: '0 0 12px',
    padding: 0,
  },
  kpi: {
    background: '#111c33',
    border: BORDER,
    borderTop: '2px solid #38bdf8',
    borderRadius: 6,
    padding: '10px 12px',
  },
  kpiLabel: { display: 'block', color: MUTED, fontSize: 11, textTransform: 'uppercase' },
  kpiValue: { display: 'block', fontSize: 20, fontWeight: 600, marginTop: 2 },
  form: { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12, marginBottom: 12 },
  label: { display: 'flex', flexDirection: 'column', gap: 4, color: MUTED, fontSize: 12 },
  input: {
    height: 32,
    boxSizing: 'border-box',
    padding: '0 8px',
    color: '#e2e8f0',
    background: '#0b1220',
    border: BORDER,
    borderRadius: 6,
  },
  btn: {
    height: 32,
    flexShrink: 0,
    whiteSpace: 'nowrap',
    padding: '0 14px',
    color: '#e2e8f0',
    background: 'transparent',
    border: '1px solid rgba(148, 163, 184, 0.35)',
    borderRadius: 6,
    cursor: 'pointer',
  },
  btnPrimary: {
    height: 32,
    flexShrink: 0,
    whiteSpace: 'nowrap',
    padding: '0 14px',
    color: '#0b1220',
    background: '#38bdf8',
    border: '1px solid #38bdf8',
    borderRadius: 6,
    fontWeight: 600,
    cursor: 'pointer',
  },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  listItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '8px 0',
    borderBottom: BORDER,
    whiteSpace: 'nowrap',
  },
  pre: {
    margin: 0,
    padding: 12,
    maxHeight: 360,
    overflow: 'auto',
    color: '#cbd5e1',
    background: '#0b1220',
    border: BORDER,
    borderRadius: 6,
    fontSize: 12,
    lineHeight: 1.5,
  },
  drawer: {
    background: '#0f172a',
    color: '#e2e8f0',
    border: BORDER,
    borderRadius: 8,
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
    padding: 16,
  },
};

const BADGE_COLORS: Record<string, { fg: string; bg: string }> = {
  owner: { fg: '#fbbf24', bg: 'rgba(251, 191, 36, 0.14)' },
  group: { fg: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)' },
  authenticated: { fg: '#4ade80', bg: 'rgba(74, 222, 128, 0.14)' },
};

/**
 * StatusBadge renders a compact, single-line pill with a status dot.
 */
const StatusBadge: React.FC<{ kind: string; label?: string }> = ({ kind, label }) => {
  const c = BADGE_COLORS[kind] || { fg: MUTED, bg: 'rgba(148, 163, 184, 0.14)' };
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '2px 8px',
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 600,
        whiteSpace: 'nowrap',
        color: c.fg,
        background: c.bg,
      }}
    >
      <span
        aria-hidden="true"
        style={{ width: 6, height: 6, borderRadius: '50%', background: c.fg }}
      />
      {label || kind}
    </span>
  );
};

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
    <section aria-label="Entra ID Group Quotas" style={styles.card}>
      <h3 style={styles.title}>Entra ID Group Quotas</h3>
      {error && (
        <p role="alert" style={styles.error}>
          {error}
        </p>
      )}
      <table style={styles.table}>
        <thead>
          <tr>
            <th style={styles.th}>Entra Group</th>
            <th style={styles.th}>Max Workspaces</th>
            <th style={styles.th}>Max vCPU</th>
            <th style={styles.th}>Max RAM</th>
            <th style={styles.th}>Max PowerStore PVC</th>
          </tr>
        </thead>
        <tbody>
          {quotas.length === 0 && (
            <tr>
              <td colSpan={5} style={styles.empty}>
                No group quotas configured
              </td>
            </tr>
          )}
          {quotas.map(q => (
            <tr key={q.entra_group}>
              <td style={styles.td}>{q.entra_group}</td>
              <td style={styles.td}>{q.max_workspaces}</td>
              <td style={styles.td}>{q.max_cpu}</td>
              <td style={styles.td}>{q.max_memory_gib} GiB</td>
              <td style={styles.td}>{q.max_storage_gib} GiB</td>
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
    <section aria-label="Deployment Usage and FinOps Insights" style={styles.card}>
      <h3 style={styles.title}>Deployment Insights &amp; Copilot Enterprise MCP</h3>
      {summary ? (
        <ul style={styles.kpiGrid}>
          <li style={styles.kpi}>
            <span style={styles.kpiLabel}>Unique Active Users</span>
            <span style={styles.kpiValue}>{summary.unique_active_users}</span>
          </li>
          <li style={styles.kpi}>
            <span style={styles.kpiLabel}>Active Minutes</span>
            <span style={styles.kpiValue}>{summary.total_active_minutes.toFixed(1)}</span>
          </li>
          <li style={styles.kpi}>
            <span style={styles.kpiLabel}>IDE Mix</span>
            <span style={styles.kpiValue}>
              Windows VS Code SSH ({summary.windows_vscode_sessions}) / Browser che-code (
              {summary.browser_che_code_sessions})
            </span>
          </li>
          <li style={styles.kpi}>
            <span style={styles.kpiLabel}>GitHub Copilot Enterprise Sessions</span>
            <span style={styles.kpiValue}>{summary.copilot_enterprise_sessions}</span>
          </li>
          <li style={styles.kpi}>
            <span style={styles.kpiLabel}>PowerStore Prebuild Thin-Clone Hits</span>
            <span style={styles.kpiValue}>{summary.powerstore_prebuild_hits}</span>
          </li>
        </ul>
      ) : (
        <p style={styles.empty}>Loading deployment insights…</p>
      )}
      <details>
        <summary style={{ cursor: 'pointer', color: MUTED, marginBottom: 8 }}>
          Windows VS Code Copilot Agent Mode (.vscode/mcp.json)
        </summary>
        <pre style={styles.pre}>{mcpSnippet}</pre>
      </details>
    </section>
  );
};

/**
 * PortShareModal manages Entra-ID-ACL-protected workspace port shares (owner / group / authenticated).
 */
export const PortShareModal: React.FC<
  EnterpriseParityProps & { isOpen: boolean; onClose: () => void }
> = ({ lifecycleBaseUrl, workspaceName, ownerUpn, podIp, isOpen, onClose }) => {
  const [shares, setShares] = useState<ShareGrant[]>([]);
  const [shareId, setShareId] = useState(`${workspaceName}-app`);
  const [targetPort, setTargetPort] = useState(8080);
  const [visibility, setVisibility] = useState<'owner' | 'group' | 'authenticated'>('group');
  const [groups, setGroups] = useState('grp-backend');
  const [error, setError] = useState('');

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
    setError('');
    try {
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
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <div role="dialog" aria-label="Workspace Port Sharing" style={styles.drawer}>
      <div style={styles.header}>
        <h3 style={{ ...styles.title, margin: 0 }}>Share Workspace Port ({workspaceName})</h3>
        <button type="button" style={styles.btn} onClick={onClose}>
          Close
        </button>
      </div>
      {error && (
        <p role="alert" style={styles.error}>
          {error}
        </p>
      )}
      <form onSubmit={handleCreate} style={styles.form}>
        <label style={styles.label}>
          Share ID
          <input style={styles.input} value={shareId} onChange={e => setShareId(e.target.value)} />
        </label>
        <label style={styles.label}>
          Port
          <input
            style={{ ...styles.input, width: 96 }}
            type="number"
            value={targetPort}
            onChange={e => setTargetPort(Number(e.target.value))}
          />
        </label>
        <label style={styles.label}>
          Entra ACL
          <select
            style={styles.input}
            value={visibility}
            onChange={e => setVisibility(e.target.value as ShareGrant['visibility'])}
          >
            <option value="owner">Owner Only</option>
            <option value="group">Entra ID Group</option>
            <option value="authenticated">Any Authenticated Entra User</option>
          </select>
        </label>
        {visibility === 'group' && (
          <label style={styles.label}>
            Allowed Entra Groups
            <input style={styles.input} value={groups} onChange={e => setGroups(e.target.value)} />
          </label>
        )}
        <button type="submit" style={styles.btnPrimary}>
          Create Share
        </button>
      </form>
      <ul style={styles.list}>
        {shares.length === 0 && <li style={styles.empty}>No port shares yet</li>}
        {shares.map(s => (
          <li key={s.id} style={styles.listItem}>
            <a
              href={buildWorkspaceShareUrl(lifecycleBaseUrl, s.id)}
              target="_blank"
              rel="noreferrer"
            >
              {s.id}
            </a>
            <StatusBadge kind={s.visibility} />
          </li>
        ))}
      </ul>
    </div>
  );
};

/**
 * BuildLogDrawer displays live workspace build, PowerStore prebuild, and DAG startup-script logs
 * using GET /v1/builds/logs and Server-Sent Events (/v1/builds/stream), alongside a live
 * [pod-health] badge backed by GET /v1/ws/<name>/health.
 */
export const BuildLogDrawer: React.FC<{
  lifecycleBaseUrl: string;
  workspaceName: string;
  isOpen: boolean;
  onClose: () => void;
}> = ({ lifecycleBaseUrl, workspaceName, isOpen, onClose }) => {
  const [entries, setEntries] = useState<BuildLogEntry[]>([]);
  const [health, setHealth] = useState<WorkspacePodHealth | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const client = new EnterpriseParityClient(lifecycleBaseUrl);
    client
      .getBuildLogs(workspaceName)
      .then(setEntries)
      .catch(() => setEntries([]));
    client
      .getWorkspaceHealth(workspaceName)
      .then(setHealth)
      .catch(() => setHealth(null));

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

  const healthKind = !health
    ? 'owner'
    : health.oom_killed || !health.healthy
      ? 'owner'
      : 'authenticated';
  const healthLabel = !health
    ? 'Checking…'
    : health.oom_killed
      ? `[pod-health] OOMKilled (restarts=${health.restart_count})`
      : health.healthy
        ? `[pod-health] Healthy (restarts=${health.restart_count})`
        : `[pod-health] ${health.reason || 'Unhealthy'} (restarts=${health.restart_count})`;

  return (
    <aside aria-label="Workspace Build Logs" style={styles.drawer}>
      <div style={styles.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h3 style={{ ...styles.title, margin: 0 }}>Build &amp; Startup Logs — {workspaceName}</h3>
          <StatusBadge kind={healthKind} label={healthLabel} />
        </div>
        <button type="button" style={styles.btn} onClick={onClose}>
          Close
        </button>
      </div>
      <pre style={styles.pre}>
        {entries.map(e => `${e.timestamp} [${e.stage}/${e.level}] ${e.message}`).join('\n') ||
          'Waiting for build logs…'}
      </pre>
    </aside>
  );
};

/**
 * WorkspaceLifecycleOpsBar exposes v2.0.2 self-service operations for a workspace:
 * grow-only +Disk online PVC expansion, template drift Upgrade, thin-clone Clone, and
 * encrypted Env Secrets key management (never rendering plaintext secret values).
 */
export const WorkspaceLifecycleOpsBar: React.FC<{
  client: EnterpriseParityClient;
  workspace: EnterpriseWorkspaceSummary;
  onUpdated?: (updated: EnterpriseWorkspaceSummary) => void;
}> = ({ client, workspace, onUpdated }) => {
  const [targetGiB, setTargetGiB] = useState((workspace.storage_gib || 10) + 5);
  const [cloneName, setCloneName] = useState(`${workspace.name}-clone`);
  const [secretKey, setSecretKey] = useState('');
  const [secretValue, setSecretValue] = useState('');
  const [secretKeys, setSecretKeys] = useState<string[]>([]);
  const [secretsOpen, setSecretsOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const drift = evaluateTemplateVersionStatus(
    workspace.template_version,
    workspace.latest_template_version,
  );

  const runAction = async (fn: () => Promise<EnterpriseWorkspaceSummary>, label: string) => {
    setError('');
    setStatusMsg('');
    try {
      const updated = await fn();
      setStatusMsg(label);
      onUpdated?.(updated);
    } catch (e) {
      setError(String(e));
    }
  };

  const toggleSecrets = async () => {
    const next = !secretsOpen;
    setSecretsOpen(next);
    if (next) {
      setError('');
      try {
        setSecretKeys(await client.listWorkspaceSecretKeys(workspace.name));
      } catch (e) {
        setError(String(e));
      }
    }
  };

  const handleSaveSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secretKey.trim()) return;
    setError('');
    try {
      const keys = await client.setWorkspaceSecrets(workspace.name, {
        [secretKey.trim()]: secretValue,
      });
      setSecretKeys(keys);
      setSecretKey('');
      setSecretValue('');
      setStatusMsg('Saved encrypted secret (restart workspace to inject).');
    } catch (err) {
      setError(String(err));
    }
  };

  const handleDeleteSecret = async (key: string) => {
    setError('');
    try {
      setSecretKeys(await client.deleteWorkspaceSecret(workspace.name, key));
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <section aria-label={`Lifecycle operations for ${workspace.name}`} style={styles.card}>
      <div style={styles.form}>
        <label style={styles.label}>
          +Disk (GiB)
          <input
            style={{ ...styles.input, width: 88 }}
            type="number"
            min={(workspace.storage_gib || 1) + 1}
            value={targetGiB}
            onChange={e => setTargetGiB(Number(e.target.value))}
          />
        </label>
        <button
          type="button"
          style={styles.btn}
          onClick={() =>
            runAction(
              () => client.resizeWorkspaceStorage(workspace.name, targetGiB),
              `Expanded PVC to ${targetGiB} GiB`,
            )
          }
        >
          +Disk
        </button>

        <label style={styles.label}>
          Clone suffix
          <input
            style={styles.input}
            value={cloneName}
            onChange={e => setCloneName(e.target.value)}
          />
        </label>
        <button
          type="button"
          style={styles.btn}
          onClick={() =>
            runAction(
              () => client.cloneWorkspace(workspace.name, cloneName),
              `Cloned workspace ${workspace.name}`,
            )
          }
        >
          Clone
        </button>

        {drift.isOutdated && (
          <button
            type="button"
            style={styles.btnPrimary}
            onClick={() =>
              runAction(
                () => client.upgradeWorkspaceTemplate(workspace.name),
                `Upgraded template ${drift.pinnedVersion} -> ${drift.activeVersion}`,
              )
            }
          >
            {drift.actionLabel}
          </button>
        )}

        <button type="button" style={styles.btn} onClick={toggleSecrets}>
          Env Secrets
        </button>
      </div>

      {statusMsg && <p style={{ color: '#4ade80', margin: '4px 0 8px' }}>{statusMsg}</p>}
      {error && (
        <p role="alert" style={styles.error}>
          {error}
        </p>
      )}

      {secretsOpen && (
        <div>
          <form onSubmit={handleSaveSecret} style={styles.form}>
            <label style={styles.label}>
              Key
              <input
                style={styles.input}
                placeholder="APP_SECRET_TOKEN"
                value={secretKey}
                onChange={e => setSecretKey(e.target.value)}
              />
            </label>
            <label style={styles.label}>
              Value (AES-256-GCM at rest)
              <input
                style={styles.input}
                type="password"
                value={secretValue}
                onChange={e => setSecretValue(e.target.value)}
              />
            </label>
            <button type="submit" style={styles.btnPrimary}>
              Save Secret
            </button>
          </form>
          <ul style={styles.list}>
            {secretKeys.length === 0 && <li style={styles.empty}>No secret keys configured</li>}
            {secretKeys.map(k => (
              <li key={k} style={styles.listItem}>
                <code>{k}</code>
                <button type="button" style={styles.btn} onClick={() => handleDeleteSecret(k)}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};
