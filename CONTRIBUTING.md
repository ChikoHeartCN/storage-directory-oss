# Contributing

Thanks for taking a look. This is a small project; the goal is to keep it small.

## Before you start

- For anything larger than a typo, open an issue first. It is cheaper to agree on the approach than to review a rewrite.
- Security issues go through [SECURITY.md](SECURITY.md), not the public issue tracker.

## Ground rules

1. **No build step, no dependencies.** The frontend stays plain HTML/CSS/JS loaded directly by the browser. The backend stays on the Python standard library. A pull request that adds `package.json`, a bundler, or a `pip install` requirement will be declined.
2. **Keep the data format backward compatible.** Existing installs must keep working after an update. If a change really cannot avoid a migration, say so in the issue first.
3. **Match the surrounding code.** Same naming, same comment density, same level of abstraction.
4. **One concern per pull request.** Unrelated cleanups make review harder, not easier.

## Local setup

```bash
git clone https://github.com/ChikoHeartCN/storage-directory-oss.git
cd storage-directory-oss
./serve.sh            # http://localhost:8899
```

Data is written to `./.local-data`, which is git-ignored. To start from a clean slate, remove that directory.

If you need photo recognition while developing, set one of the provider key groups described in the README. Without them the feature hides itself and the rest of the app is unaffected.

## What CI runs

Every push and pull request runs:

- `python -m py_compile` on the server files
- `node --check` on the frontend scripts
- a smoke test that starts the server, checks `/api/health` and `/api/version`, fetches the static assets, and does one `/api/state` write

Run the same things locally before pushing:

```bash
python -m py_compile server/app.py server/batch_recognize.py
node --check app.js && node --check sw.js && node --check shared/core.js
```

## Commit messages

Short imperative subject line, then a body only if the change needs explanation. Keep unrelated changes out of the same commit.

## Review

Pull requests get a review comment before merge, or a reason for closing. Small fixes usually land quickly; anything touching the data format or the API gets a longer look.

## Licence

Contributions are accepted under the MIT licence, same as the project.
