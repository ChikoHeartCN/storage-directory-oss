# Security Policy

## Reporting a vulnerability

Please do not open a public issue for security problems.

Use GitHub's private reporting form:

**https://github.com/ChikoHeartCN/storage-directory-oss/security/advisories/new**

Include what you did, what you observed, and what an attacker could do with it. A rough proof of concept is more useful than a long write-up.

You can expect an acknowledgement within a few days. If the report is valid, a fix and a release follow, and you are credited in the advisory unless you prefer otherwise.

## Scope

In scope:

- The HTTP service in `server/app.py` (request handling, path handling, state reads and writes)
- The frontend scripts in `app.js` and `shared/`
- Anything that lets one user read or modify another user's data
- Anything that lets a request escape the static root or the data directory

Out of scope:

- Misconfiguration of your own deployment (open ports, missing TLS, no authentication in front of the service)
- Vulnerabilities in third-party model providers used for photo recognition
- Missing hardening headers that have no concrete impact

## Deployment responsibilities

The service is designed to sit behind your own reverse proxy, and it trusts a single identity header (`AUTH_HEADER`, default `X-Forwarded-User`) to decide whose data a request touches.

That means:

- Bind the service to loopback (`BIND=127.0.0.1`), never to a public interface
- Make sure only your proxy can set the identity header, and that the proxy strips it from client requests before adding its own
- Serve over HTTPS

If any of those is skipped, an attacker can claim any identity. That is a deployment problem, not a bug in this project, and it will be closed as such.
