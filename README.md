# LoDAM Setup

Public distribution entry point for the proprietary LoDAM setup MCP. LoDAM application source remains in its private development repository. Customers receive compiled installers; no source clone or production credentials are required.

## Intended installation experience

One installation command downloads the correct Windows, macOS or Linux package, checks its integrity and registers the local setup MCP in a compatible client. The client uses its own model access. The MCP opens the local setup screen for private choices, explicit approval and owner sign-in/MFA. Verified handover removes temporary setup components. Ordinary DAM assistance has independent user/group permissions.

## Distribution status

The public bootstrap command and release assets are not published yet. Do not treat repository creation or existing private testing artifacts as an available one-command installer. Publish the command only after its complete download, verification, registration and native launch flow has passed local tests.

## Repository boundary

This repository is for the small installer/bootstrap, public installation documentation and approved compiled releases. Do not copy the DAM source, private repository history, CI credentials, signing keys, customer data or production configuration here. Public availability does not grant an open-source license. Preserve required dependency notices in distributed binaries.

Windows/macOS execution, live consumer-client compatibility and production publisher signing/notarization require their own recorded evidence. Existing packages are unsigned testing builds.
