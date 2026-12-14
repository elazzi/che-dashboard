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
  buildWindowsVSCodeRemoteSshUri,
  SSH_ALIAS_ANNOTATION,
  SSH_ENABLED_ANNOTATION,
  SSH_FOLDER_ANNOTATION,
  SSH_HOST_ANNOTATION,
  SSH_JETBRAINS_IDE_ANNOTATION,
  SSH_PORT_ANNOTATION,
  SSH_USER_ANNOTATION,
} from '@/services/helpers/windowsVscodeUri';

describe('windowsVscodeUri', () => {
  it('builds direct VS Code Remote-SSH URI and ssh CLI command from workspace annotations', () => {
    const result = buildWindowsVSCodeRemoteSshUri({
      name: 'java-api',
      ref: {
        metadata: {
          name: 'java-api',
          annotations: {
            [SSH_HOST_ANNOTATION]: '10.120.4.25',
          },
        },
      },
    });

    expect(result).toBeDefined();
    expect(result?.uri).toEqual('vscode://vscode-remote/ssh-remote+dev@10.120.4.25:2222/projects');
    expect(result?.aliasUri).toEqual('vscode://vscode-remote/ssh-remote+che.java-api/projects');
    expect(result?.sshCommand).toEqual('ssh -p 2222 dev@10.120.4.25');
    expect(result?.aliasSshCommand).toEqual('ssh che.java-api');
    expect(result?.hasExplicitSshConfig).toBe(true);
  });

  it('honors custom port, user, and folder annotations', () => {
    const result = buildWindowsVSCodeRemoteSshUri({
      name: 'ml-lab',
      metadata: {
        annotations: {
          [SSH_HOST_ANNOTATION]: 'wksp-ml.dev.corp.local',
          [SSH_PORT_ANNOTATION]: '2200',
          [SSH_USER_ANNOTATION]: 'developer',
          [SSH_FOLDER_ANNOTATION]: 'projects/service-a',
        },
      },
    });

    expect(result?.uri).toEqual(
      'vscode://vscode-remote/ssh-remote+developer@wksp-ml.dev.corp.local:2200/projects/service-a',
    );
    expect(result?.sshCommand).toEqual('ssh -p 2200 developer@wksp-ml.dev.corp.local');
  });

  it('falls back to che.<workspaceName> alias when ssh.che.eclipse.org/host is absent', () => {
    const result = buildWindowsVSCodeRemoteSshUri({
      name: 'my-workspace',
    });

    expect(result).toBeDefined();
    expect(result?.uri).toEqual('vscode://vscode-remote/ssh-remote+che.my-workspace/projects');
    expect(result?.sshCommand).toEqual('ssh che.my-workspace');
    expect(result?.hasExplicitSshConfig).toBe(false);
  });

  it('supports preferAlias option and explicit alias annotation', () => {
    const workspace = {
      name: 'payments-svc',
      metadata: {
        annotations: {
          [SSH_HOST_ANNOTATION]: '10.120.4.99',
        },
      },
    };
    const aliased = buildWindowsVSCodeRemoteSshUri(workspace, { preferAlias: true });
    expect(aliased?.uri).toEqual('vscode://vscode-remote/ssh-remote+che.payments-svc/projects');
    expect(aliased?.directUri).toEqual(
      'vscode://vscode-remote/ssh-remote+dev@10.120.4.99:2222/projects',
    );

    const customAlias = buildWindowsVSCodeRemoteSshUri({
      name: 'payments-svc',
      metadata: {
        annotations: {
          [SSH_ALIAS_ANNOTATION]: 'corp.payments',
        },
      },
    });
    expect(customAlias?.uri).toEqual('vscode://vscode-remote/ssh-remote+corp.payments/projects');
  });

  it('builds multiWindowUri (?windowId=_blank) and JetBrains Gateway IntelliJ URIs', () => {
    const aliased = buildWindowsVSCodeRemoteSshUri(
      {
        name: 'dev-127939-java-app',
        metadata: {
          annotations: {
            [SSH_ENABLED_ANNOTATION]: 'true',
          },
        },
      },
      { openInNewWindow: true },
    );
    expect(aliased?.uri).toEqual(
      'vscode://vscode-remote/ssh-remote+che.dev-127939-java-app/projects?windowId=_blank',
    );
    expect(aliased?.multiWindowUri).toEqual(
      'vscode://vscode-remote/ssh-remote+che.dev-127939-java-app/projects?windowId=_blank',
    );
    expect(aliased?.jetbrainsIdeCode).toEqual('IU');
    expect(aliased?.jetbrainsGatewayUri).toEqual(
      'jetbrains-gateway://connect#type=ssh&host=che.dev-127939-java-app&user=dev&port=22&projectPath=%2Fprojects&ideProductCode=IU',
    );

    const directCustomIde = buildWindowsVSCodeRemoteSshUri({
      name: 'py-ml',
      metadata: {
        annotations: {
          [SSH_HOST_ANNOTATION]: '10.120.4.55',
          [SSH_PORT_ANNOTATION]: '2222',
          [SSH_USER_ANNOTATION]: 'che',
          [SSH_JETBRAINS_IDE_ANNOTATION]: 'py',
        },
      },
    });
    expect(directCustomIde?.multiWindowUri).toEqual(
      'vscode://vscode-remote/ssh-remote+che@10.120.4.55:2222/projects?windowId=_blank',
    );
    expect(directCustomIde?.jetbrainsIdeCode).toEqual('PY');
    expect(directCustomIde?.jetbrainsGatewayUri).toEqual(
      'jetbrains-gateway://connect#type=ssh&host=10.120.4.55&user=che&port=2222&projectPath=%2Fprojects&ideProductCode=PY',
    );
  });

  it('returns undefined when SSH is explicitly disabled or workspace is empty', () => {
    expect(
      buildWindowsVSCodeRemoteSshUri({
        name: 'locked-wksp',
        metadata: { annotations: { [SSH_ENABLED_ANNOTATION]: 'false' } },
      }),
    ).toBeUndefined();
    expect(buildWindowsVSCodeRemoteSshUri({})).toBeUndefined();
  });
});
