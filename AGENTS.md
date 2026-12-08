# Distribution repository rules

Keep the DAM application source and private repository history out of this public repository. Publish only reviewed bootstrap code, public documentation and approved compiled releases. Do not include production credentials, customer data, signing keys or private diagnostic files.

This is proprietary software. Public visibility is not an open-source license. Preserve third-party notices. Do not add generator or assistant attribution, signatures or co-author trailers.

Run tests, coverage and scans locally. No automatic GitHub tests or scans. Build/release automation must be manual and publish only locally verified source/artifacts.

Do not claim production signing, native platform certification or live model-client acceptance without recorded evidence. Use Node.js 24 or newer. Keep all process arguments structured and avoid shell interpolation of paths or credentials.
