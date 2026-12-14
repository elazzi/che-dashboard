/*
 * Copyright (c) 2026 Eclipse Che MicroK8s Extensions Contributors
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

import { EnterpriseParityClient } from '../enterpriseApiClient';

describe('EnterpriseParityClient', () => {
  it('calls v2.0.2 health, storage resize, template upgrade, clone, and encrypted secret endpoints', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const fetchMock = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || 'GET';
      const body = typeof init?.body === 'string' ? init.body : undefined;
      calls.push({ url, method, body });

      if (url.endsWith('/health')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            workspace: 'dev-100001-demo',
            healthy: true,
            restart_count: 0,
            oom_killed: false,
          }),
        } as Response;
      }
      if (url.includes('/secrets')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            workspace: 'dev-100001-demo',
            keys: method === 'DELETE' ? [] : ['APP_SECRET_TOKEN'],
          }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          name: method === 'POST' && url.endsWith('/clone') ? 'dev-100002-branch2' : 'dev-100001-demo',
          storage_gib: 15,
          template_version: 'v1.1.0',
        }),
      } as Response;
    }) as typeof fetch;

    const client = new EnterpriseParityClient('https://che.corp.example/api/lifecycle/', fetchMock);

    const health = await client.getWorkspaceHealth('dev-100001-demo');
    expect(health.healthy).toBe(true);

    const resized = await client.resizeWorkspaceStorage('dev-100001-demo', 15);
    expect(resized.storage_gib).toBe(15);

    const upgraded = await client.upgradeWorkspaceTemplate('dev-100001-demo');
    expect(upgraded.template_version).toBe('v1.1.0');

    const cloned = await client.cloneWorkspace('dev-100001-demo', 'branch2');
    expect(cloned.name).toBe('dev-100002-branch2');

    expect(await client.setWorkspaceSecrets('dev-100001-demo', { APP_SECRET_TOKEN: 's3cr3t' })).toEqual([
      'APP_SECRET_TOKEN',
    ]);
    expect(await client.listWorkspaceSecretKeys('dev-100001-demo')).toEqual(['APP_SECRET_TOKEN']);
    expect(await client.deleteWorkspaceSecret('dev-100001-demo', 'APP_SECRET_TOKEN')).toEqual([]);

    expect(calls.map(c => `${c.method} ${c.url}`)).toEqual([
      'GET https://che.corp.example/api/lifecycle/v1/ws/dev-100001-demo/health',
      'PATCH https://che.corp.example/api/lifecycle/v1/ws/dev-100001-demo/storage',
      'POST https://che.corp.example/api/lifecycle/v1/ws/dev-100001-demo/upgrade',
      'POST https://che.corp.example/api/lifecycle/v1/ws/dev-100001-demo/clone',
      'PUT https://che.corp.example/api/lifecycle/v1/ws/dev-100001-demo/secrets',
      'GET https://che.corp.example/api/lifecycle/v1/ws/dev-100001-demo/secrets',
      'DELETE https://che.corp.example/api/lifecycle/v1/ws/dev-100001-demo/secrets?key=APP_SECRET_TOKEN',
    ]);
  });
});
