/*
 * Copyright (c) 2026 Eclipse Che MicroK8s Extensions Contributors
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

import {
  buildWindowsVSCodeMCPConfig,
  buildWorkspaceShareUrl,
  evaluateTemplateVersionStatus,
  resolvePresetSelection,
} from '../workspaceParityHelpers';

describe('workspaceParityHelpers', () => {
  it('flags outdated template versions and reports up-to-date versions cleanly', () => {
    const outdated = evaluateTemplateVersionStatus('v1.0.0', 'v1.2.0');
    expect(outdated.isOutdated).toBe(true);
    expect(outdated.badgeLabel).toContain('v1.0.0 -> v1.2.0');

    const current = evaluateTemplateVersionStatus('v1.2.0', 'v1.2.0');
    expect(current.isOutdated).toBe(false);
  });

  it('resolves default and named presets with parameter overrides', () => {
    const presets = [
      { name: 'standard', default: true, parameters: { CPU: '4', RAM: '8Gi' } },
      { name: 'large', parameters: { CPU: '16', RAM: '32Gi' } },
    ];
    expect(resolvePresetSelection(presets)).toEqual({ CPU: '4', RAM: '8Gi' });
    expect(resolvePresetSelection(presets, 'large', { RAM: '48Gi' })).toEqual({ CPU: '16', RAM: '48Gi' });
    expect(() => resolvePresetSelection(presets, 'missing')).toThrow('Preset "missing" not found');
  });

  it('renders valid Native Windows VS Code Copilot Agent Mode mcp.json and Entra share URLs', () => {
    const raw = buildWindowsVSCodeMCPConfig('https://che.corp.example/lifecycle');
    const parsed = JSON.parse(raw);
    expect(parsed.servers['che-microk8s']).toEqual({
      type: 'http',
      url: 'https://che.corp.example/lifecycle/mcp',
    });
    expect(buildWorkspaceShareUrl('https://che.corp.example/lifecycle/', 'app-8080')).toBe(
      'https://che.corp.example/lifecycle/share/app-8080/',
    );
  });
});
