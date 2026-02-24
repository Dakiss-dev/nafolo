# Nafolo — Design Document

**Date:** 2026-02-24
**Author:** Ali Dakissaga + Claude
**Status:** Approved

---

## Problem

Developers with Claude Max subscriptions want to interact with Claude Code from their phones via Telegram/WhatsApp. Existing solutions either:

- Require separate API keys (expensive on top of Max subscription) — e.g., OpenClaw
- Have broken auth flows that assume Google-linked accounts — e.g., yottoCode
- Are Telegram-only with no memory or intent management — e.g., Claudegram

There is no solution that wraps the actual Claude Code CLI (using your existing Max subscription), provides persistent memory, manages intents/workflows, and ships as a clean npm package.

## Solution

**Nafolo** is a TypeScript CLI tool that bridges Telegram (and eventually other messaging platforms) to the Claude Code CLI running on your machine. It uses your existing Max subscription — zero separate auth needed.

## Core Principles

1. **Zero auth flow** — if `claude` works in your terminal, Nafolo works
2. **Extensible adapters** — Telegram first, WhatsApp/Discord/Signal later
3. **Persistent memory** — Obsidian (local) + Notion (optional sync)
4. **Intent management** — standing instructions, workflows, active goals
5. **Lean dependencies** — no bloat, no framework lock-in

## Architecture

```
+---------------+     +--------------------+     +-------------------+
|  Telegram     |---->|                    |---->|  Claude Code      |
|  (grammy)     |<----|   Core Engine      |<----|  CLI subprocess   |
+---------------+     |                    |     |  (Max sub auth)   |
                      |  - routing         |     +-------------------+
+---------------+     |  - sessions        |
|  WhatsApp     |---->|  - streaming       |     +-------------------+
|  (future)     |<----|  - commands        |---->|  Memory Layer     |
+---------------+     |                    |<----|  Obsidian/Notion  |
                      +--------------------+     +-------------------+
+---------------+
|  Discord      |---> (future adapter)
|  (future)     |
+---------------+
```

### Four Layers

1. **Messaging Adapters** — pluggable. Each implements `MessageAdapter` interface: `onMessage()`, `sendText()`, `sendFile()`. Adding a new platform = writing one adapter.

2. **Core Engine** — receives messages from any adapter, manages sessions (project directory, model), parses commands, routes to CLI wrapper, streams responses back.

3. **CLI Wrapper** — spawns `claude` as `child_process`, pipes stdin/stdout, handles streaming, chunks long responses for Telegram's 4096-char limit.

4. **Memory & Intent Layer** — pluggable backends. Stores conversation history, user context, standing instructions, workflows, and goals.

### Security

- Telegram user ID whitelist — only allowed users can interact
- No error response to unauthorized users (bot appears non-existent)
- Bot token stored with `600` file permissions, never logged
- No secrets ever included in Telegram responses

## Commands & UX

### Slash Commands

| Command | Description |
|---------|-------------|
| `/project <path>` | Switch Claude Code working directory |
| `/model opus\|sonnet\|haiku` | Switch Claude model |
| `/memory on\|off` | Toggle persistent memory |
| `/status` | Show current project, model, memory backend, session |
| `/clear` | Clear conversation context |
| `/instruct <rule>` | Add a standing instruction |
| `/workflow create <name>` | Define a new multi-step workflow |
| `/goal add <goal>` | Add an active goal |
| `/goals` | Show current goals and progress |
| `/intents` | Show all active instructions, workflows, goals |
| `/help` | List all commands |

### Regular Messages

Any non-command message is forwarded directly to Claude Code. No prefix needed.

### Streaming UX

- Initial "thinking..." indicator sent immediately
- Chunks streamed by editing the same message until 4096-char limit
- New message sent when limit reached
- Code blocks formatted with Telegram markdown syntax highlighting

### File/Image Handling

- Claude generates a file -> sent as Telegram attachment
- User sends photo/file to bot -> saved to temp dir, Claude can reference it

## Memory System

### Storage Structure (Obsidian)

```
~/ObsidianVault/claude-memory/
+-- conversations/
|   +-- 2026-02-24-fix-auth-bug.md
|   +-- 2026-02-24-brainstorm-feature.md
+-- summaries/
|   +-- 2026-02-24.md              (daily summary)
|   +-- 2026-02-W09.md             (weekly rollup)
+-- intents/
|   +-- instructions.md            (standing rules)
|   +-- goals.md                   (active goals)
|   +-- workflows/
|       +-- deploy.md
|       +-- code-review.md
+-- context.md                     (persistent user context)
```

### Notion Backend (Optional)

- "Claude Memory" database with properties: Date, Topic, Summary, Full Log, Project, Tags
- Same data as Obsidian, queryable from phone via Notion app
- Syncs on configurable interval or on-demand via `/sync` command

### Context Injection Order

When starting a new conversation, the bot prepends:

1. Standing instructions (how to behave)
2. Active goals (what matters now)
3. `context.md` (user preferences and persistent context)
4. Last 3 conversation summaries (recent context)
5. Project-specific `CLAUDE.md` (project rules)
6. Relevant workflow (if a trigger is matched)

## Intent Management

### Three Types of Intents

**1. Standing Instructions** — always-on behavioral rules

Example: "Always run tests before committing", "Prefer TypeScript over JavaScript"

Stored in `intents/instructions.md`, injected into every session.

**2. Workflows** — named multi-step playbooks

Example: A "deploy" workflow that runs tests, builds, lints, commits, pushes, and notifies.

Stored as individual files in `intents/workflows/`. Triggered by name or natural language match.

**3. Active Goals** — current priorities with progress tracking

Example: "Ship MVP by March 7", "Fix auth middleware", "Write payment module tests"

Stored in `intents/goals.md`. Injected so the agent understands current priorities.

## Tech Stack

| Package | Purpose |
|---------|---------|
| `grammy` | Telegram bot framework |
| `@notionhq/client` | Notion API (optional) |
| `yaml` | Config parsing |
| `chalk` | Terminal output |
| `zod` | Config and input validation |

No additional dependencies. Claude Code CLI is already installed.

## Project Structure

```
nafolo/
+-- package.json
+-- tsconfig.json
+-- .env.example
+-- src/
|   +-- index.ts
|   +-- core/
|   |   +-- engine.ts
|   |   +-- cli-wrapper.ts
|   |   +-- config.ts
|   +-- adapters/
|   |   +-- adapter.interface.ts
|   |   +-- telegram.ts
|   +-- memory/
|   |   +-- memory.interface.ts
|   |   +-- obsidian.ts
|   |   +-- notion.ts
|   +-- intents/
|   |   +-- intent-manager.ts
|   |   +-- workflow-runner.ts
|   |   +-- goal-tracker.ts
|   +-- utils/
|       +-- chunker.ts
|       +-- markdown.ts
|       +-- logger.ts
+-- config/
|   +-- config.example.yaml
+-- tests/
|   +-- core/
|   +-- adapters/
|   +-- memory/
|   +-- intents/
+-- docs/
    +-- plans/
```

## Configuration

File: `~/.nafolo/config.yaml`

```yaml
telegram:
  bot_token: "your-token-from-botfather"
  allowed_users: [123456789]

defaults:
  model: opus
  project_dir: ~/projects/my-app

memory:
  backend: obsidian
  obsidian_vault: ~/ObsidianVault/claude-memory
  notion_database_id: ""

intents:
  dir: ~/ObsidianVault/claude-memory/intents
```

## Installation

```bash
npm install -g nafolo
nafolo init       # creates config, walks through setup
nafolo start      # starts the bot
```

## Error Handling

### CLI Issues
- Process timeout (120s) -> kill, notify user, offer /clear
- Process crash -> auto-restart, notify on Telegram
- CLI not installed/logged in -> clear error message on startup

### Telegram Issues
- Message too long -> chunk at paragraph/code block boundaries
- Rate limiting -> queue with backpressure
- API unreachable -> exponential backoff, 3 retries

### Session Management
- One active Claude Code session per project directory
- Background sessions auto-close after 10 minutes of inactivity
- `/clear` kills current session immediately

### Memory Failures
- Obsidian vault missing -> auto-create on first run
- Notion API down -> warn, continue without sync, retry later
- Memory operations are async — never block the main conversation

### Startup Checks
`nafolo start` validates all prerequisites at once:
- Claude CLI installed?
- Claude CLI logged in?
- Telegram token valid?
- Vault path accessible?
- Config file valid?

Reports all issues together, not one at a time.

## Future Roadmap

- **v1.0** — Telegram + CLI wrapper + Obsidian memory + intent management
- **v1.1** — Notion sync, voice message support (Whisper)
- **v2.0** — WhatsApp adapter, computer use plugin
- **v2.1** — Discord/Slack adapters
- **v3.0** — Multi-machine support, cloud relay for remote access
