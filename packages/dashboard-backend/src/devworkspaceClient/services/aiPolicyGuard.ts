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

export const AI_POLICY_ENV_VAR = 'CHE_AI_COPILOT_ENTERPRISE_ONLY';
export const AI_POLICY_HEADER_NAME = 'X-Che-AI-Policy';

export const BLOCKED_THIRD_PARTY_AI_ENV_VARS: ReadonlySet<string> = new Set([
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'GEMINI_API_KEY',
  'AZURE_OPENAI_API_KEY',
  'COHERE_API_KEY',
  'MISTRAL_API_KEY',
  'GOOGLE_API_KEY',
  'DEEPSEEK_API_KEY',
  'GROQ_API_KEY',
  'PERPLEXITY_API_KEY',
  'TOGETHER_API_KEY',
  'HUGGINGFACE_API_KEY',
  'HF_TOKEN',
]);

export interface AiPolicyStatus {
  copilotEnterpriseOnly: boolean;
  allowedProvider: 'github-copilot-enterprise' | 'any';
  thirdPartyApiKeysAllowed: boolean;
  message: string;
}

export interface AiProviderKeyWriteEvaluation {
  allowed: boolean;
  statusCode?: 403;
  error?: 'AI_POLICY_FORBIDDEN';
  message?: string;
}

/**
 * Returns true when the cluster dashboard is configured to enforce
 * GitHub Copilot Enterprise as the sole authorized AI coding assistant.
 */
export function isCopilotEnterpriseOnlyMode(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env[AI_POLICY_ENV_VAR]?.trim().toLowerCase() === 'true';
}

/**
 * Builds the sanitized AI policy status returned to dashboard clients.
 */
export function getAiPolicyStatus(
  env: Record<string, string | undefined> = process.env,
): AiPolicyStatus {
  if (isCopilotEnterpriseOnlyMode(env)) {
    return {
      copilotEnterpriseOnly: true,
      allowedProvider: 'github-copilot-enterprise',
      thirdPartyApiKeysAllowed: false,
      message:
        'Only managed GitHub Copilot Enterprise is authorized in this cluster. Configuring third-party LLM API keys is disabled by policy.',
    };
  }

  return {
    copilotEnterpriseOnly: false,
    allowedProvider: 'any',
    thirdPartyApiKeysAllowed: true,
    message: 'Standard AI provider key configuration is enabled.',
  };
}

/**
 * Evaluates whether a write request (POST/PUT/PATCH) storing an AI provider API key
 * is permitted under the active cluster AI policy.
 */
export function evaluateAiProviderKeyWrite(
  payload: { toolId?: string; envVarName?: string } = {},
  env: Record<string, string | undefined> = process.env,
): AiProviderKeyWriteEvaluation {
  if (!isCopilotEnterpriseOnlyMode(env)) {
    return { allowed: true };
  }

  const targetDescriptor = [payload.envVarName, payload.toolId].filter(Boolean).join(' / ');
  const detail = targetDescriptor ? ` (${targetDescriptor})` : '';

  return {
    allowed: false,
    statusCode: 403,
    error: 'AI_POLICY_FORBIDDEN',
    message:
      `Third-party LLM API key configuration${detail} is prohibited by cluster policy ` +
      `(${AI_POLICY_ENV_VAR}=true): only managed GitHub Copilot Enterprise is authorized in this cluster.`,
  };
}
