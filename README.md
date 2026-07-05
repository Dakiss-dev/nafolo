# nafolo

> Drive a full Claude Code agent from your phone, over Telegram, on your existing Max subscription.

"Nafolo" means **fortune** in Bambara.

## Why

I run an engineering practice from behind a steering wheel. I needed my agent to keep working (and keep remembering) while I couldn't sit at a keyboard. nafolo bridges Telegram to a real Claude Code session: you text it like a person, it plans and executes like an engineer, and its memory persists across sessions in plain Markdown you can read and edit yourself.

## Architecture

```
Telegram (grammy bot)
   → adapter          src/adapters/telegram.ts
   → engine           src/core/engine.ts        multi-turn session orchestration
   → claude-code-js   real Claude Code sessions (your Max subscription, no API key)
   → memory provider  src/memory/obsidian.ts    persistent MEMORY.md state in an Obsidian vault
   → intent manager   src/intents/               recurring intents, stored as files
```

Design choices that matter:

- **Persistent memory as files.** State lives in an Obsidian vault (plain Markdown), not a database. The agent re-reads it each session; you can audit or edit its memory in any text editor.
- **Adapter interface.** Telegram is one adapter (`src/adapters/adapter.interface.ts`); the engine doesn't know or care what chat surface drives it.
- **Allowlist by user ID.** The bot answers only the Telegram user IDs you configure. Everyone else gets silence.

## Quickstart

```bash
git clone https://github.com/Dakiss-dev/nafolo && cd nafolo
npm install

# configure
cp config/config.example.yaml ~/.nafolo/config.yaml
# fill in: bot token from @BotFather, your user ID from @userinfobot,
# your project dir, and an Obsidian vault path for memory

npm run build && npm start
```

Requires Node 18+, a Claude Code installation with an active subscription, and a Telegram bot token.

## Status

v0.1.0, functional MVP, built in one day (Feb 2026). I use this pattern daily. Tests run with `npm test` (vitest). Issues and PRs welcome.

## License

MIT.
