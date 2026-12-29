# LearnHarness in a sandbox

Runs [LearnHarness](https://github.com/amosblomqvist/learnharness) inside Docker
so its npm packages never run on your own machine, and backs your learning data
up to a **private** GitHub repo every 10 minutes.

```
your computer ── browser ──> http://localhost:3000
     │
     └─ Docker ─┬─ app  container: LearnHarness (no GitHub token, no access to your files)
                └─ sync container: git → github.com/<you>/learnharness-data (private)
```

## Why two repos

| Repo | Visibility | Holds |
| --- | --- | --- |
| `<you>/learnharness` (fork; any name, `./lh setup` asks) | Public (GitHub forces forks of public repos to be public) | The app code + this `sandbox/` folder |
| `<you>/learnharness-data` | **Private** | Your chats, knowledge graph and settings |

Your learning records are personal, so they go in the private repo. API keys go
in neither: they stay in a Docker volume.

## One-time setup

1. **Install Docker**: Docker Desktop on Mac/Windows, Docker Engine on Linux.
   In Docker Desktop → Settings → Resources, give it at least 6 GB of memory.

2. **Fork the app**: open <https://github.com/amosblomqvist/learnharness> → **Fork**.

3. **Create the data repo**: GitHub → **New repository** → name `learnharness-data`
   → **Private** → if GitHub offers a hash algorithm, choose **SHA-1** → Create.

4. **Create a narrowly scoped token**: GitHub → Settings → Developer settings →
   Personal access tokens → **Fine-grained tokens** → Generate new token.
   - Repository access: **Only select repositories** → `learnharness-data`
   - Permissions → Repository permissions → **Contents: Read and write**
   - Nothing else. Pick an expiry date you'll remember to renew.
   - **Resource owner** must be the account that owns `learnharness-data`
     (your own account, unless you put the repo in an organization).

5. **Put this folder on your computer.** Recommended: clone your fork with plain
   `git` (cloning runs no code; just don't run `npm` on your computer), copy this
   `sandbox/` folder into it, and push, so the kit is saved in your fork:
   ```sh
   git clone https://github.com/<you>/learnharness.git
   # copy the sandbox/ folder in, then:
   cd learnharness
   git add sandbox && git commit -m "Add Docker sandbox" && git push
   ```

6. **Fill in your settings** (the token is typed hidden, never shown on screen):
   ```sh
   cd sandbox
   ./lh setup
   ```

7. **Start:**
   ```sh
   ./lh start     # checks, builds, restores your data, starts, verifies
   ./lh logs      # first start installs packages: a few minutes. Ctrl+C to leave.
   ```

8. **Open <http://localhost:3000>** → Settings → Providers. Add a model connection
   and choose your Strong / Cheap / Vision models.

## Day to day

Everything goes through `./lh` (run `./lh` alone for the list). It's a bash
script, so it works the same in zsh, and needs no aliases or `source ~/.zshrc`.

| To… | Run (in the `sandbox` folder) |
| --- | --- |
| Stop (pushes one last time) | `./lh stop` |
| Start again | `./lh start` |
| Is the new version really running? | `./lh status` |
| Push right now | `./lh sync` |
| See backup activity | `./lh logs sync` |
| Update the app | On GitHub press **Sync fork** on your fork, then `./lh update`. It stops the app while packages are replaced |
| After editing the Dockerfile | `./lh rebuild` |
| New or renewed token | `./lh token` |
| Look around inside | `./lh shell` (as the normal user, not root) |

Your history is at `github.com/<you>/learnharness-data`, one commit per sync.

**New computer, or lost everything?** Repeat steps 1, 5–8. `./lh start` pulls
your learning data back. Re-enter your API key (keys are deliberately not backed up).

Use one computer at a time. Two sandboxes writing the same data repo will
conflict on push.

## Model connections inside the sandbox

- **Provider API key** (simplest): paste it in Settings → Providers. Set a monthly
  spending limit on the provider's site.
- **Claude Code CLI** (optional): `./lh claude` installs it with Claude Code's own
  installer into the saved home folder (so it survives rebuilds) and opens it so
  you can sign in. Then turn it on in Settings → Providers → External CLI.
  Note: LearnHarness drives the CLI with its own prompts and tools, and its docs
  say it does not certify that this fits your provider's usage policy. Given the
  subscription rejection you hit with Hermes, check Anthropic's current terms
  before using a Pro/Max login here; an API key avoids the question.
- GitHub Copilot / Grok sign-in use device codes and should work. ChatGPT sign-in
  expects a callback on the server's own `127.0.0.1`, which won't reach the
  container, so use an API key for OpenAI models.

## Using your own notes and PDFs

The app can't see your computer's files (that's the point). To bring material in,
use the graph's **Extract files…** picker in the browser, which uploads the file.
Attaching a file *by path* to a session only works for files inside the container:
`docker compose cp ./notes.pdf app:/home/node/notes.pdf` and attach `/home/node/notes.pdf`.

## What this protects against, and what it doesn't

**Protected:**
- npm install scripts and the app run as an unprivileged user in a container with
  all Linux capabilities dropped. None of your folders are mounted in.
- The app's agent file tools default to reading the "home folder": here that is an
  empty container home, not yours.
- The GitHub token is only in the `sync` container, which never runs npm code.
  Git's internal files are in a volume the app can't see, so the app can't plant
  hooks or config that would run where the token is.
- The app has no login screen, so it is only published on `127.0.0.1`. Other
  devices on your network can't open it.

**Not protected:**
- The app container has internet access (it needs it for model APIs). Malicious
  code there could send out your model API key or your learning data. Use a key
  with a spending limit and revoke it if anything looks wrong.
- Containers share the host's kernel. Docker Desktop on Mac/Windows already runs
  containers inside a VM, which adds a layer. On Linux, for stronger isolation, run
  all of this inside a VM (e.g. Multipass, UTM, VirtualBox) or a cloud VM.
- Backups run every `SYNC_MINUTES` (default 10), so a crash can lose up to that
  much. `debug/` captures are excluded from backup on purpose, and so are the speech
  model and each core plugin's `cache/`, `local/` and `protected/` folders. Those exist
  only on this machine and are lost if the data volume is deleted.

## Pitfalls this kit is built to avoid

| Last time | Here |
| --- | --- |
| Guessing UID/GID for bind-mounted folders | Nothing from your computer is mounted; all storage is Docker volumes owned by the container's own user. |
| A malformed env file kept the old container running | `./lh check` rejects bad lines before Compose sees them; `./lh status` flags a container still on an old image. |
| Token printed in a Compose error | `./lh check` reports line numbers only; `./lh setup`/`token` read it hidden. |
| bash vs zsh `read` syntax | `./lh` always runs under bash. |
| `exec` ran as root, installs vanished, root-owned files | The image's default user is `node`, and its home is a saved volume. |
| Claude Code via npm not on PATH | Native installer into `~/.local/bin`, which is on PATH and saved. |
| Chromium installed by hand / crashing | Installed in the Dockerfile, `shm_size: 1gb`, `pids_limit: 2048`; the app already passes `--no-sandbox`. |
| Fine-grained token couldn't see a repo | The only repo it needs is your own private data repo. |

Anything installed by hand outside `/home/node` and `/work` disappears on
`./lh rebuild`. Put permanent tools in the Dockerfile.

## Troubleshooting

**`the receiving end does not support this repository's hash algorithm`.** Your
`learnharness-data` repo was created as SHA-256 (GitHub's preview option), but this
backup uses SHA-1. The algorithm can't be changed after creation, so: check the repo
is empty, delete it, recreate it with the same name as **SHA-1**, make sure your
token still has access to it, and run `./lh sync`. Your local history is kept and
gets pushed.

## Removing everything

`docker compose down -v` deletes the containers **and all volumes** (code, keys,
local data). Your learning data survives in the GitHub repo if the last sync
succeeded: run `./lh sync` first.
