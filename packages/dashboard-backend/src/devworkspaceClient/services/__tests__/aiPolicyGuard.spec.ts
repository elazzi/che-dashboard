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

import {
  AI_POLICY_ENV_VAR,
  evaluateAiProviderKeyWrite,
  getAiPolicyStatus,
  isCopilotEnterpriseOnlyMode,
} from '@/devworkspaceClient/services/aiPolicyGuard';

describe('aiPolicyGuard', () => {
  it('defaults to standard mode when CHE_AI_COPILOT_ENTERPRISE_ONLY is unset', () => {
    expect(isCopilotEnterpriseOnlyMode({})).toBe(false);
    expect(getAiPolicyStatus({})).toEqual({
      copilotEnterpriseOnly: false,
      allowedProvider: 'any',
      thirdPartyApiKeysAllowed: true,
      message: expect.any(String),
    });
    expect(
      evaluateAiProviderKeyWrite({ toolId: 'google/gemini', envVarName: 'GEMINI_API_KEY' }, {}),
    ).toEqual({ allowed: true });
  });

  it('blocks third-party LLM API key writes when CHE_AI_COPILOT_ENTERPRISE_ONLY=true', () => {
    const env = { [AI_POLICY_ENV_VAR]: 'true' };
    expect(isCopilotEnterpriseOnlyMode(env)).toBe(true);
    expect(getAiPolicyStatus(env)).toEqual({
      copilotEnterpriseOnly: true,
      allowedProvider: 'github-copilot-enterprise',
      thirdPartyApiKeysAllowed: false,
      message: expect.stringContaining('GitHub Copilot Enterprise'),
    });

    for (const [toolId, envVarName] of [
      ['openai/codex', 'OPENAI_API_KEY'],
      ['anthropic/claude', 'ANTHROPIC_API_KEY'],
      ['google/gemini', 'GEMINI_API_KEY'],
    ]) {
      const decision = evaluateAiProviderKeyWrite({ toolId, envVarName }, env);
      expect(decision.allowed).toBe(false);
      expect(decision.statusCode).toBe(403);
      expect(decision.error).toBe('AI_POLICY_FORBIDDEN');
      expect(decision.message).toContain(envVarName);
      expect(decision.message).toContain('GitHub Copilot Enterprise');
    }
  });
});
