# Nafolo Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a Telegram-to-Claude-Code bridge that uses Max subscription auth, with persistent memory and intent management.

**Architecture:** TypeScript CLI tool using grammY for Telegram, claude-code-js for Claude Code interaction (reads existing OAuth from ~/.claude/.credentials.json), Obsidian vault for memory, and a pluggable adapter pattern for future messaging platforms.

**Tech Stack:** TypeScript, grammY, claude-code-js, zod, yaml, chalk

---

### Task 1: Project Scaffolding

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `src/index.ts`

**Step 1: Initialize npm project**

Run: `cd /Users/alidakissaga/projects/nafolo && npm init -y`

**Step 2: Install dependencies**

Run: `npm install grammy claude-code-js yaml zod chalk@4`
Run: `npm install --save-dev typescript @types/node tsx vitest`

Note: chalk@4 for CommonJS compat. tsx for dev running.

**Step 3: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

**Step 4: Create .gitignore**

```
node_modules/
dist/
.env
*.log
```

**Step 5: Create .env.example**

```
TELEGRAM_BOT_TOKEN=your-bot-token-from-botfather
ALLOWED_USER_IDS=123456789
DEFAULT_PROJECT_DIR=~/projects
DEFAULT_MODEL=opus
MEMORY_BACKEND=obsidian
OBSIDIAN_VAULT_PATH=~/ObsidianVault/claude-memory
```

**Step 6: Create placeholder entry point**

Create `src/index.ts`:
```typescript
#!/usr/bin/env node
console.log("Nafolo - starting...");
```

**Step 7: Add scripts to package.json**

Update package.json scripts:
```json
{
  "scripts": {
    "dev": "tsx src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "bin": {
    "nafolo": "./dist/index.js"
  }
}
```

**Step 8: Verify setup**

Run: `npx tsx src/index.ts`
Expected: "Nafolo - starting..."

**Step 9: Commit**

```bash
git add -A
git commit -m "chore: scaffold Nafolo project with TypeScript, grammY, claude-code-js"
```

---

### Task 2: Config System

**Files:**
- Create: `src/core/config.ts`
- Create: `config/config.example.yaml`
- Test: `tests/core/config.test.ts`

**Step 1: Write the failing test**

Create `tests/core/config.test.ts`:
```typescript
import { describe, it, expect } from "vitest";
import { parseConfig, ConfigSchema } from "../src/core/config.js";

describe("Config", () => {
  it("parses a valid config object", () => {
    const raw = {
      telegram: {
        bot_token: "123:ABC",
        allowed_users: [111222333],
      },
      defaults: {
        model: "opus",
        project_dir: "/tmp/test-project",
      },
      memory: {
        backend: "obsidian",
        obsidian_vault: "/tmp/test-vault",
      },
      intents: {
        dir: "/tmp/test-vault/intents",
      },
    };
    const config = parseConfig(raw);
    expect(config.telegram.bot_token).toBe("123:ABC");
    expect(config.telegram.allowed_users).toEqual([111222333]);
    expect(config.defaults.model).toBe("opus");
  });

  it("rejects config with missing bot_token", () => {
    const raw = {
      telegram: { allowed_users: [111] },
      defaults: { model: "opus", project_dir: "/tmp" },
      memory: { backend: "obsidian", obsidian_vault: "/tmp" },
      intents: { dir: "/tmp" },
    };
    expect(() => parseConfig(raw)).toThrow();
  });

  it("uses defaults for optional fields", () => {
    const raw = {
      telegram: {
        bot_token: "123:ABC",
        allowed_users: [111],
      },
    };
    const config = parseConfig(raw);
    expect(config.defaults.model).toBe("opus");
    expect(config.memory.backend).toBe("obsidian");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd /Users/alidakissaga/projects/nafolo && npx vitest run tests/core/config.test.ts`
Expected: FAIL - cannot find module

**Step 3: Implement config module**

Create `src/core/config.ts`:
```typescript
import { z } from "zod";
import { readFileSync, existsSync } from "node:fs";
import { parse as parseYaml } from "yaml";
import { join } from "node:path";
import { homedir } from "node:os";

export const ConfigSchema = z.object({
  telegram: z.object({
    bot_token: z.string().min(1, "Bot token is required"),
    allowed_users: z.array(z.number()).min(1, "At least one allowed user ID required"),
  }),
  defaults: z
    .object({
      model: z.enum(["opus", "sonnet", "haiku"]).default("opus"),
      project_dir: z.string().default("~"),
    })
    .default({}),
  memory: z
    .object({
      backend: z.enum(["obsidian", "notion", "both"]).default("obsidian"),
      obsidian_vault: z
        .string()
        .default(join(homedir(), "ObsidianVault", "claude-memory")),
      notion_database_id: z.string().optional(),
    })
    .default({}),
  intents: z
    .object({
      dir: z
        .string()
        .default(join(homedir(), "ObsidianVault", "claude-memory", "intents")),
    })
    .default({}),
});

export type NafoloConfig = z.infer<typeof ConfigSchema>;

export function parseConfig(raw: unknown): NafoloConfig {
  return ConfigSchema.parse(raw);
}

export function loadConfigFromFile(
  path?: string
): NafoloConfig {
  const configPath =
    path ?? join(homedir(), ".nafolo", "config.yaml");

  if (!existsSync(configPath)) {
    throw new Error(
      `Config file not found at ${configPath}. Run 'nafolo init' to create one.`
    );
  }

  const content = readFileSync(configPath, "utf-8");
  const raw = parseYaml(content);
  return parseConfig(raw);
}
```

**Step 4: Run test to verify it passes**

Run: `cd /Users/alidakissaga/projects/nafolo && npx vitest run tests/core/config.test.ts`
Expected: 3 tests PASS

**Step 5: Create example config**

Create `config/config.example.yaml`:
```yaml
# Nafolo Configuration
# Copy to ~/.nafolo/config.yaml and fill in your values

telegram:
  # Get this from @BotFather on Telegram
  bot_token: "YOUR_BOT_TOKEN_HERE"
  # Your Telegram user ID (get it from @userinfobot)
  allowed_users: [123456789]

defaults:
  model: opus              # opus | sonnet | haiku
  project_dir: ~/projects  # default working directory

memory:
  backend: obsidian        # obsidian | notion | both
  obsidian_vault: ~/ObsidianVault/claude-memory
  # notion_database_id: "" # optional, for Notion sync

intents:
  dir: ~/ObsidianVault/claude-memory/intents
```

**Step 6: Commit**

```bash
git add -A
git commit -m "feat: add config system with zod validation and YAML loading"
```

---

### Task 3: Message Adapter Interface + Telegram Adapter

**Files:**
- Create: `src/adapters/adapter.interface.ts`
- Create: `src/adapters/telegram.ts`
- Test: `tests/adapters/telegram.test.ts`

**Step 1: Write the adapter interface**

Create `src/adapters/adapter.interface.ts`:
```typescript
export interface IncomingMessage {
  text: string;
  userId: number;
  userName: string;
  chatId: number;
  /** File path if user sent an attachment */
  filePath?: string;
}

export interface OutgoingMessage {
  text: string;
  chatId: number;
  /** Path to file to send as attachment */
  filePath?: string;
  /** Whether to parse text as Markdown */
  parseMarkdown?: boolean;
}

export interface MessageAdapter {
  /** Unique adapter name */
  name: string;
  /** Start listening for messages */
  start(): Promise<void>;
  /** Stop listening */
  stop(): Promise<void>;
  /** Register handler for incoming messages */
  onMessage(handler: (msg: IncomingMessage) => Promise<void>): void;
  /** Send a text message */
  sendText(chatId: number, text: string, markdown?: boolean): Promise<void>;
  /** Send a file */
  sendFile(chatId: number, filePath: string, caption?: string): Promise<void>;
  /** Edit a previously sent message (for streaming) */
  editMessage(chatId: number, messageId: number, text: string, markdown?: boolean): Promise<void>;
  /** Send a "typing" indicator */
  sendTyping(chatId: number): Promise<void>;
}
```

**Step 2: Write the failing test**

Create `tests/adapters/telegram.test.ts`:
```typescript
import { describe, it, expect } from "vitest";
import { TelegramAdapter } from "../src/adapters/telegram.js";

describe("TelegramAdapter", () => {
  it("has the correct adapter name", () => {
    // Use a fake token for testing - bot.start() is not called
    const adapter = new TelegramAdapter("fake:token", [123]);
    expect(adapter.name).toBe("telegram");
  });

  it("stores allowed user IDs", () => {
    const adapter = new TelegramAdapter("fake:token", [111, 222]);
    expect(adapter.isAllowed(111)).toBe(true);
    expect(adapter.isAllowed(999)).toBe(false);
  });
});
```

**Step 3: Run test to verify it fails**

Run: `cd /Users/alidakissaga/projects/nafolo && npx vitest run tests/adapters/telegram.test.ts`
Expected: FAIL

**Step 4: Implement Telegram adapter**

Create `src/adapters/telegram.ts`:
```typescript
import { Bot, Context } from "grammy";
import type {
  MessageAdapter,
  IncomingMessage,
} from "./adapter.interface.js";

export class TelegramAdapter implements MessageAdapter {
  public readonly name = "telegram";
  private bot: Bot;
  private allowedUsers: Set<number>;
  private messageHandler?: (msg: IncomingMessage) => Promise<void>;

  constructor(token: string, allowedUserIds: number[]) {
    this.bot = new Bot(token);
    this.allowedUsers = new Set(allowedUserIds);
    this.setupMiddleware();
  }

  isAllowed(userId: number): boolean {
    return this.allowedUsers.has(userId);
  }

  private setupMiddleware(): void {
    // Security: silently ignore unauthorized users
    this.bot.use(async (ctx, next) => {
      const userId = ctx.from?.id;
      if (!userId || !this.allowedUsers.has(userId)) {
        return; // silent ignore
      }
      await next();
    });

    // Handle text messages
    this.bot.on("message:text", async (ctx) => {
      if (!this.messageHandler) return;
      await this.messageHandler({
        text: ctx.message.text,
        userId: ctx.from.id,
        userName: ctx.from.first_name ?? "Unknown",
        chatId: ctx.chat.id,
      });
    });
  }

  onMessage(handler: (msg: IncomingMessage) => Promise<void>): void {
    this.messageHandler = handler;
  }

  async start(): Promise<void> {
    await this.bot.start();
  }

  async stop(): Promise<void> {
    await this.bot.stop();
  }

  async sendText(
    chatId: number,
    text: string,
    markdown = false
  ): Promise<void> {
    const chunks = chunkText(text, 4000);
    for (const chunk of chunks) {
      await this.bot.api.sendMessage(chatId, chunk, {
        parse_mode: markdown ? "MarkdownV2" : undefined,
      });
    }
  }

  async sendFile(
    chatId: number,
    filePath: string,
    caption?: string
  ): Promise<void> {
    const { InputFile } = await import("grammy");
    await this.bot.api.sendDocument(chatId, new InputFile(filePath), {
      caption,
    });
  }

  async editMessage(
    chatId: number,
    messageId: number,
    text: string,
    markdown = false
  ): Promise<void> {
    try {
      await this.bot.api.editMessageText(chatId, messageId, text, {
        parse_mode: markdown ? "MarkdownV2" : undefined,
      });
    } catch {
      // Message might be too old to edit, send new one
      await this.sendText(chatId, text, markdown);
    }
  }

  async sendTyping(chatId: number): Promise<void> {
    await this.bot.api.sendChatAction(chatId, "typing");
  }
}

/** Split text into chunks respecting Telegram's 4096 char limit */
function chunkText(text: string, maxLen: number): string[] {
  if (text.length <= maxLen) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > 0) {
    if (remaining.length <= maxLen) {
      chunks.push(remaining);
      break;
    }
    // Try to break at paragraph
    let breakIdx = remaining.lastIndexOf("\n\n", maxLen);
    if (breakIdx === -1 || breakIdx < maxLen * 0.5) {
      // Try single newline
      breakIdx = remaining.lastIndexOf("\n", maxLen);
    }
    if (breakIdx === -1 || breakIdx < maxLen * 0.5) {
      // Force break at max
      breakIdx = maxLen;
    }
    chunks.push(remaining.slice(0, breakIdx));
    remaining = remaining.slice(breakIdx).trimStart();
  }

  return chunks;
}
```

**Step 5: Run test to verify it passes**

Run: `cd /Users/alidakissaga/projects/nafolo && npx vitest run tests/adapters/telegram.test.ts`
Expected: 2 tests PASS

**Step 6: Commit**

```bash
git add -A
git commit -m "feat: add MessageAdapter interface and Telegram adapter with grammY"
```

---

### Task 4: CLI Wrapper (Claude Code Interface)

**Files:**
- Create: `src/core/cli-wrapper.ts`
- Test: `tests/core/cli-wrapper.test.ts`

**Step 1: Write the failing test**

Create `tests/core/cli-wrapper.test.ts`:
```typescript
import { describe, it, expect } from "vitest";
import { ClaudeCliWrapper } from "../src/core/cli-wrapper.js";

describe("ClaudeCliWrapper", () => {
  it("initializes with default config", () => {
    const wrapper = new ClaudeCliWrapper({
      model: "opus",
      projectDir: "/tmp",
    });
    expect(wrapper.model).toBe("opus");
    expect(wrapper.projectDir).toBe("/tmp");
  });

  it("allows changing model", () => {
    const wrapper = new ClaudeCliWrapper({
      model: "opus",
      projectDir: "/tmp",
    });
    wrapper.setModel("sonnet");
    expect(wrapper.model).toBe("sonnet");
  });

  it("allows changing project directory", () => {
    const wrapper = new ClaudeCliWrapper({
      model: "opus",
      projectDir: "/tmp",
    });
    wrapper.setProjectDir("/other");
    expect(wrapper.projectDir).toBe("/other");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd /Users/alidakissaga/projects/nafolo && npx vitest run tests/core/cli-wrapper.test.ts`
Expected: FAIL

**Step 3: Implement CLI wrapper**

Create `src/core/cli-wrapper.ts`:
```typescript
import { ClaudeCode } from "claude-code-js";

export type ModelName = "opus" | "sonnet" | "haiku";

export interface CliWrapperConfig {
  model: ModelName;
  projectDir: string;
}

export interface StreamChunk {
  type: "text" | "tool_use" | "error" | "done";
  content: string;
}

export class ClaudeCliWrapper {
  private _model: ModelName;
  private _projectDir: string;
  private claude: ClaudeCode;

  constructor(config: CliWrapperConfig) {
    this._model = config.model;
    this._projectDir = config.projectDir;
    this.claude = new ClaudeCode({
      model: this.resolveModelName(config.model),
      workingDirectory: config.projectDir,
    });
  }

  get model(): ModelName {
    return this._model;
  }

  get projectDir(): string {
    return this._projectDir;
  }

  setModel(model: ModelName): void {
    this._model = model;
    this.claude = new ClaudeCode({
      model: this.resolveModelName(model),
      workingDirectory: this._projectDir,
    });
  }

  setProjectDir(dir: string): void {
    this._projectDir = dir;
    this.claude = new ClaudeCode({
      model: this.resolveModelName(this._model),
      workingDirectory: dir,
    });
  }

  /**
   * Send a prompt to Claude Code and get the full response.
   */
  async send(prompt: string, systemContext?: string): Promise<string> {
    try {
      const fullPrompt = systemContext
        ? `${systemContext}\n\n---\n\nUser message: ${prompt}`
        : prompt;

      const response = await this.claude.chat(fullPrompt);

      if (typeof response === "string") {
        return response;
      }
      // Handle structured response
      return response.text ?? JSON.stringify(response);
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : String(error);
      if (msg.includes("not logged in") || msg.includes("auth")) {
        throw new Error(
          "Claude Code is not logged in. Run `claude login` in your terminal."
        );
      }
      throw new Error(`Claude Code error: ${msg}`);
    }
  }

  /**
   * Check if Claude Code CLI is available and authenticated.
   */
  async healthCheck(): Promise<{ ok: boolean; error?: string }> {
    try {
      const response = await this.claude.chat("Say OK");
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error:
          error instanceof Error ? error.message : String(error),
      };
    }
  }

  private resolveModelName(model: ModelName): string {
    const map: Record<ModelName, string> = {
      opus: "claude-opus-4-5-20251101",
      sonnet: "claude-sonnet-4-20250514",
      haiku: "claude-haiku-3-5-20241022",
    };
    return map[model] ?? model;
  }
}
```

Note: The model name mapping may need updating. claude-code-js handles the actual CLI invocation and auth. We're wrapping it with our session/model management.

**Step 4: Run test to verify it passes**

Run: `cd /Users/alidakissaga/projects/nafolo && npx vitest run tests/core/cli-wrapper.test.ts`
Expected: 3 tests PASS

**Step 5: Commit**

```bash
git add -A
git commit -m "feat: add Claude Code CLI wrapper using claude-code-js"
```

---

### Task 5: Core Engine (Message Routing + Commands)

**Files:**
- Create: `src/core/engine.ts`
- Test: `tests/core/engine.test.ts`

**Step 1: Write the failing test**

Create `tests/core/engine.test.ts`:
```typescript
import { describe, it, expect } from "vitest";
import { parseCommand, CommandType } from "../src/core/engine.js";

describe("Command Parser", () => {
  it("parses /project command", () => {
    const cmd = parseCommand("/project ~/my-app");
    expect(cmd.type).toBe(CommandType.Project);
    expect(cmd.args).toBe("~/my-app");
  });

  it("parses /model command", () => {
    const cmd = parseCommand("/model sonnet");
    expect(cmd.type).toBe(CommandType.Model);
    expect(cmd.args).toBe("sonnet");
  });

  it("parses /clear command", () => {
    const cmd = parseCommand("/clear");
    expect(cmd.type).toBe(CommandType.Clear);
  });

  it("parses /status command", () => {
    const cmd = parseCommand("/status");
    expect(cmd.type).toBe(CommandType.Status);
  });

  it("treats regular text as a message", () => {
    const cmd = parseCommand("fix the auth bug");
    expect(cmd.type).toBe(CommandType.Message);
    expect(cmd.args).toBe("fix the auth bug");
  });

  it("parses /instruct command", () => {
    const cmd = parseCommand("/instruct always run tests");
    expect(cmd.type).toBe(CommandType.Instruct);
    expect(cmd.args).toBe("always run tests");
  });

  it("parses /goal command", () => {
    const cmd = parseCommand("/goal add Ship MVP by March");
    expect(cmd.type).toBe(CommandType.Goal);
    expect(cmd.args).toBe("add Ship MVP by March");
  });

  it("parses /goals command", () => {
    const cmd = parseCommand("/goals");
    expect(cmd.type).toBe(CommandType.Goals);
  });

  it("parses /help command", () => {
    const cmd = parseCommand("/help");
    expect(cmd.type).toBe(CommandType.Help);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd /Users/alidakissaga/projects/nafolo && npx vitest run tests/core/engine.test.ts`
Expected: FAIL

**Step 3: Implement command parser and engine**

Create `src/core/engine.ts`:
```typescript
import type { MessageAdapter, IncomingMessage } from "../adapters/adapter.interface.js";
import type { ClaudeCliWrapper } from "./cli-wrapper.js";
import type { NafoloConfig } from "./config.js";

export enum CommandType {
  Project = "project",
  Model = "model",
  Memory = "memory",
  Status = "status",
  Clear = "clear",
  Help = "help",
  Instruct = "instruct",
  Workflow = "workflow",
  Goal = "goal",
  Goals = "goals",
  Intents = "intents",
  Message = "message",
}

export interface ParsedCommand {
  type: CommandType;
  args: string;
}

export function parseCommand(text: string): ParsedCommand {
  const trimmed = text.trim();

  if (!trimmed.startsWith("/")) {
    return { type: CommandType.Message, args: trimmed };
  }

  const spaceIdx = trimmed.indexOf(" ");
  const command = spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx);
  const args = spaceIdx === -1 ? "" : trimmed.slice(spaceIdx + 1).trim();

  const commandMap: Record<string, CommandType> = {
    "/project": CommandType.Project,
    "/model": CommandType.Model,
    "/memory": CommandType.Memory,
    "/status": CommandType.Status,
    "/clear": CommandType.Clear,
    "/help": CommandType.Help,
    "/instruct": CommandType.Instruct,
    "/workflow": CommandType.Workflow,
    "/goal": CommandType.Goal,
    "/goals": CommandType.Goals,
    "/intents": CommandType.Intents,
  };

  return {
    type: commandMap[command] ?? CommandType.Message,
    args: args || trimmed,
  };
}

export class Engine {
  private adapter: MessageAdapter;
  private cli: ClaudeCliWrapper;
  private config: NafoloConfig;

  constructor(
    adapter: MessageAdapter,
    cli: ClaudeCliWrapper,
    config: NafoloConfig
  ) {
    this.adapter = adapter;
    this.cli = cli;
    this.config = config;

    this.adapter.onMessage((msg) => this.handleMessage(msg));
  }

  async start(): Promise<void> {
    console.log(`[nafolo] Starting with ${this.adapter.name} adapter...`);
    console.log(`[nafolo] Model: ${this.cli.model}`);
    console.log(`[nafolo] Project: ${this.cli.projectDir}`);
    await this.adapter.start();
    console.log("[nafolo] Bot is running. Send a message on Telegram.");
  }

  async stop(): Promise<void> {
    await this.adapter.stop();
  }

  private async handleMessage(msg: IncomingMessage): Promise<void> {
    const { type, args } = parseCommand(msg.text);

    switch (type) {
      case CommandType.Project:
        this.cli.setProjectDir(args);
        await this.adapter.sendText(
          msg.chatId,
          `Project directory set to: ${args}`
        );
        break;

      case CommandType.Model:
        if (!["opus", "sonnet", "haiku"].includes(args)) {
          await this.adapter.sendText(
            msg.chatId,
            "Invalid model. Use: opus, sonnet, or haiku"
          );
          return;
        }
        this.cli.setModel(args as "opus" | "sonnet" | "haiku");
        await this.adapter.sendText(
          msg.chatId,
          `Model switched to: ${args}`
        );
        break;

      case CommandType.Status:
        await this.adapter.sendText(
          msg.chatId,
          [
            `Model: ${this.cli.model}`,
            `Project: ${this.cli.projectDir}`,
            `Memory: ${this.config.memory.backend}`,
            `Adapter: ${this.adapter.name}`,
          ].join("\n")
        );
        break;

      case CommandType.Clear:
        // TODO: reset CLI session
        await this.adapter.sendText(msg.chatId, "Session cleared.");
        break;

      case CommandType.Help:
        await this.adapter.sendText(
          msg.chatId,
          [
            "Nafolo Commands:",
            "/project <path> — switch working directory",
            "/model opus|sonnet|haiku — switch model",
            "/status — show current settings",
            "/clear — reset conversation",
            "/instruct <rule> — add standing instruction",
            "/goal add <goal> — add active goal",
            "/goals — show current goals",
            "/intents — show all intents",
            "/help — this message",
            "",
            "Or just type a message to talk to Claude.",
          ].join("\n")
        );
        break;

      case CommandType.Message:
        await this.handleChatMessage(msg, args);
        break;

      // Stub the intent commands for now
      case CommandType.Instruct:
      case CommandType.Goal:
      case CommandType.Goals:
      case CommandType.Intents:
      case CommandType.Workflow:
        await this.adapter.sendText(
          msg.chatId,
          "Intent management coming soon."
        );
        break;

      default:
        await this.adapter.sendText(
          msg.chatId,
          "Unknown command. Try /help"
        );
    }
  }

  private async handleChatMessage(
    msg: IncomingMessage,
    text: string
  ): Promise<void> {
    // Send typing indicator
    await this.adapter.sendTyping(msg.chatId);

    try {
      // TODO: inject memory context here
      const response = await this.cli.send(text);
      await this.adapter.sendText(msg.chatId, response);
    } catch (error) {
      const errMsg =
        error instanceof Error ? error.message : String(error);
      await this.adapter.sendText(
        msg.chatId,
        `Error: ${errMsg}`
      );
    }
  }
}
```

**Step 4: Run test to verify it passes**

Run: `cd /Users/alidakissaga/projects/nafolo && npx vitest run tests/core/engine.test.ts`
Expected: 9 tests PASS

**Step 5: Commit**

```bash
git add -A
git commit -m "feat: add core engine with command parsing and message routing"
```

---

### Task 6: Wire It All Together (Entry Point)

**Files:**
- Modify: `src/index.ts`

**Step 1: Update entry point**

Replace `src/index.ts`:
```typescript
#!/usr/bin/env node

import { loadConfigFromFile } from "./core/config.js";
import { ClaudeCliWrapper } from "./core/cli-wrapper.js";
import { TelegramAdapter } from "./adapters/telegram.js";
import { Engine } from "./core/engine.js";

async function main() {
  console.log("Nafolo - Telegram to Claude Code Bridge");
  console.log("========================================\n");

  // Load config
  let config;
  try {
    config = loadConfigFromFile();
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : String(error)
    );
    console.error("\nRun 'nafolo init' to create a config file.");
    process.exit(1);
  }

  // Initialize CLI wrapper
  const cli = new ClaudeCliWrapper({
    model: config.defaults.model as "opus" | "sonnet" | "haiku",
    projectDir: config.defaults.project_dir,
  });

  // Health check
  console.log("[nafolo] Checking Claude Code connection...");
  const health = await cli.healthCheck();
  if (!health.ok) {
    console.error(`[nafolo] Claude Code not available: ${health.error}`);
    console.error("[nafolo] Make sure you've run 'claude login' first.");
    process.exit(1);
  }
  console.log("[nafolo] Claude Code connected.\n");

  // Initialize Telegram adapter
  const telegram = new TelegramAdapter(
    config.telegram.bot_token,
    config.telegram.allowed_users
  );

  // Create and start engine
  const engine = new Engine(telegram, cli, config);

  // Graceful shutdown
  const shutdown = async () => {
    console.log("\n[nafolo] Shutting down...");
    await engine.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  await engine.start();
}

main().catch((error) => {
  console.error("[nafolo] Fatal error:", error);
  process.exit(1);
});
```

**Step 2: Create a test config and do a manual smoke test**

Run:
```bash
mkdir -p ~/.nafolo
```

Then create `~/.nafolo/config.yaml` with your real Telegram bot token and user ID. (Get token from @BotFather, get user ID from @userinfobot on Telegram.)

**Step 3: Run it**

Run: `cd /Users/alidakissaga/projects/nafolo && npx tsx src/index.ts`

Expected: Bot starts, connects to Claude Code, listens for Telegram messages. Send a test message from your phone — get a Claude Code response back.

**Step 4: Commit**

```bash
git add -A
git commit -m "feat: wire up entry point — Nafolo MVP is functional"
```

---

### Task 7: Memory System — Obsidian Backend

**Files:**
- Create: `src/memory/memory.interface.ts`
- Create: `src/memory/obsidian.ts`
- Test: `tests/memory/obsidian.test.ts`

**Step 1: Write the memory interface**

Create `src/memory/memory.interface.ts`:
```typescript
export interface ConversationEntry {
  timestamp: string;
  role: "user" | "assistant";
  content: string;
}

export interface ConversationLog {
  id: string;
  date: string;
  topic: string;
  entries: ConversationEntry[];
}

export interface MemoryProvider {
  name: string;
  /** Save a conversation entry */
  saveEntry(entry: ConversationEntry): Promise<void>;
  /** Get recent conversation summaries for context injection */
  getRecentSummaries(count: number): Promise<string[]>;
  /** Get persistent user context */
  getContext(): Promise<string>;
  /** Update persistent user context */
  updateContext(context: string): Promise<void>;
  /** Generate and save a daily summary */
  saveDailySummary(summary: string): Promise<void>;
  /** Initialize storage (create dirs if needed) */
  init(): Promise<void>;
}
```

**Step 2: Write the failing test**

Create `tests/memory/obsidian.test.ts`:
```typescript
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { ObsidianMemory } from "../src/memory/obsidian.js";
import { mkdtempSync, rmSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

describe("ObsidianMemory", () => {
  let vaultDir: string;
  let memory: ObsidianMemory;

  beforeEach(async () => {
    vaultDir = mkdtempSync(join(tmpdir(), "nafolo-test-"));
    memory = new ObsidianMemory(vaultDir);
    await memory.init();
  });

  afterEach(() => {
    rmSync(vaultDir, { recursive: true, force: true });
  });

  it("creates vault directory structure on init", () => {
    expect(existsSync(join(vaultDir, "conversations"))).toBe(true);
    expect(existsSync(join(vaultDir, "summaries"))).toBe(true);
    expect(existsSync(join(vaultDir, "intents"))).toBe(true);
  });

  it("creates context.md on init", () => {
    expect(existsSync(join(vaultDir, "context.md"))).toBe(true);
  });

  it("saves and retrieves context", async () => {
    await memory.updateContext("Ali prefers Tailwind");
    const ctx = await memory.getContext();
    expect(ctx).toContain("Ali prefers Tailwind");
  });

  it("saves conversation entries", async () => {
    await memory.saveEntry({
      timestamp: new Date().toISOString(),
      role: "user",
      content: "fix the auth bug",
    });
    // Check that a conversation file was created
    const files = (await import("node:fs")).readdirSync(
      join(vaultDir, "conversations")
    );
    expect(files.length).toBeGreaterThan(0);
  });
});
```

**Step 3: Run test to verify it fails**

Run: `cd /Users/alidakissaga/projects/nafolo && npx vitest run tests/memory/obsidian.test.ts`
Expected: FAIL

**Step 4: Implement Obsidian memory provider**

Create `src/memory/obsidian.ts`:
```typescript
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  appendFileSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";
import type {
  MemoryProvider,
  ConversationEntry,
} from "./memory.interface.js";

export class ObsidianMemory implements MemoryProvider {
  public readonly name = "obsidian";
  private vaultPath: string;
  private conversationsDir: string;
  private summariesDir: string;
  private intentsDir: string;
  private contextPath: string;
  private currentConversationFile: string | null = null;

  constructor(vaultPath: string) {
    this.vaultPath = vaultPath;
    this.conversationsDir = join(vaultPath, "conversations");
    this.summariesDir = join(vaultPath, "summaries");
    this.intentsDir = join(vaultPath, "intents");
    this.contextPath = join(vaultPath, "context.md");
  }

  async init(): Promise<void> {
    // Create directory structure
    for (const dir of [
      this.vaultPath,
      this.conversationsDir,
      this.summariesDir,
      this.intentsDir,
      join(this.intentsDir, "workflows"),
    ]) {
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
    }

    // Create context.md if it doesn't exist
    if (!existsSync(this.contextPath)) {
      writeFileSync(
        this.contextPath,
        "# Persistent Context\n\nAdd preferences and information here.\n"
      );
    }

    // Create default intent files if they don't exist
    const instructionsPath = join(this.intentsDir, "instructions.md");
    if (!existsSync(instructionsPath)) {
      writeFileSync(
        instructionsPath,
        "# Standing Instructions\n\n- Be concise in Telegram responses\n"
      );
    }

    const goalsPath = join(this.intentsDir, "goals.md");
    if (!existsSync(goalsPath)) {
      writeFileSync(goalsPath, "# Active Goals\n\n");
    }
  }

  async saveEntry(entry: ConversationEntry): Promise<void> {
    if (!this.currentConversationFile) {
      const date = new Date().toISOString().slice(0, 10);
      const time = new Date()
        .toISOString()
        .slice(11, 16)
        .replace(":", "");
      const filename = `${date}-${time}.md`;
      this.currentConversationFile = join(
        this.conversationsDir,
        filename
      );
      writeFileSync(
        this.currentConversationFile,
        `# Conversation ${date}\n\n`
      );
    }

    const prefix = entry.role === "user" ? "**User:**" : "**Claude:**";
    appendFileSync(
      this.currentConversationFile,
      `${prefix} ${entry.content}\n\n`
    );
  }

  async getRecentSummaries(count: number): Promise<string[]> {
    if (!existsSync(this.summariesDir)) return [];

    const files = readdirSync(this.summariesDir)
      .filter((f) => f.endsWith(".md"))
      .sort()
      .reverse()
      .slice(0, count);

    return files.map((f) =>
      readFileSync(join(this.summariesDir, f), "utf-8")
    );
  }

  async getContext(): Promise<string> {
    if (!existsSync(this.contextPath)) return "";
    return readFileSync(this.contextPath, "utf-8");
  }

  async updateContext(context: string): Promise<void> {
    writeFileSync(this.contextPath, context);
  }

  async saveDailySummary(summary: string): Promise<void> {
    const date = new Date().toISOString().slice(0, 10);
    const path = join(this.summariesDir, `${date}.md`);
    writeFileSync(path, `# Summary ${date}\n\n${summary}\n`);
  }

  /** Start a new conversation file */
  newConversation(): void {
    this.currentConversationFile = null;
  }
}
```

**Step 5: Run test to verify it passes**

Run: `cd /Users/alidakissaga/projects/nafolo && npx vitest run tests/memory/obsidian.test.ts`
Expected: 4 tests PASS

**Step 6: Commit**

```bash
git add -A
git commit -m "feat: add Obsidian memory provider with vault management"
```

---

### Task 8: Intent Management

**Files:**
- Create: `src/intents/intent-manager.ts`
- Test: `tests/intents/intent-manager.test.ts`

**Step 1: Write the failing test**

Create `tests/intents/intent-manager.test.ts`:
```typescript
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { IntentManager } from "../src/intents/intent-manager.js";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  mkdirSync,
  readFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

describe("IntentManager", () => {
  let intentsDir: string;
  let manager: IntentManager;

  beforeEach(() => {
    intentsDir = mkdtempSync(join(tmpdir(), "nafolo-intents-"));
    mkdirSync(join(intentsDir, "workflows"), { recursive: true });
    writeFileSync(
      join(intentsDir, "instructions.md"),
      "# Instructions\n\n- Always run tests\n- Use TypeScript\n"
    );
    writeFileSync(
      join(intentsDir, "goals.md"),
      "# Goals\n\n- [ ] Ship MVP\n- [x] Write design doc\n"
    );
    writeFileSync(
      join(intentsDir, "workflows", "deploy.md"),
      "# deploy\n\n1. Run tests\n2. Build\n3. Push\n"
    );
    manager = new IntentManager(intentsDir);
  });

  afterEach(() => {
    rmSync(intentsDir, { recursive: true, force: true });
  });

  it("loads standing instructions", async () => {
    const instructions = await manager.getInstructions();
    expect(instructions).toContain("Always run tests");
    expect(instructions).toContain("Use TypeScript");
  });

  it("loads active goals", async () => {
    const goals = await manager.getGoals();
    expect(goals).toContain("Ship MVP");
  });

  it("adds a new instruction", async () => {
    await manager.addInstruction("Prefer Tailwind");
    const instructions = await manager.getInstructions();
    expect(instructions).toContain("Prefer Tailwind");
  });

  it("adds a new goal", async () => {
    await manager.addGoal("Launch by April");
    const goals = await manager.getGoals();
    expect(goals).toContain("Launch by April");
  });

  it("loads a workflow by name", async () => {
    const workflow = await manager.getWorkflow("deploy");
    expect(workflow).toContain("Run tests");
    expect(workflow).toContain("Build");
  });

  it("returns null for non-existent workflow", async () => {
    const workflow = await manager.getWorkflow("nonexistent");
    expect(workflow).toBeNull();
  });

  it("builds full context injection string", async () => {
    const context = await manager.buildContextInjection();
    expect(context).toContain("Instructions");
    expect(context).toContain("Goals");
    expect(context).toContain("Always run tests");
    expect(context).toContain("Ship MVP");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd /Users/alidakissaga/projects/nafolo && npx vitest run tests/intents/intent-manager.test.ts`
Expected: FAIL

**Step 3: Implement intent manager**

Create `src/intents/intent-manager.ts`:
```typescript
import {
  existsSync,
  readFileSync,
  writeFileSync,
  appendFileSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";

export class IntentManager {
  private intentsDir: string;
  private instructionsPath: string;
  private goalsPath: string;
  private workflowsDir: string;

  constructor(intentsDir: string) {
    this.intentsDir = intentsDir;
    this.instructionsPath = join(intentsDir, "instructions.md");
    this.goalsPath = join(intentsDir, "goals.md");
    this.workflowsDir = join(intentsDir, "workflows");
  }

  async getInstructions(): Promise<string> {
    if (!existsSync(this.instructionsPath)) return "";
    return readFileSync(this.instructionsPath, "utf-8");
  }

  async getGoals(): Promise<string> {
    if (!existsSync(this.goalsPath)) return "";
    return readFileSync(this.goalsPath, "utf-8");
  }

  async addInstruction(instruction: string): Promise<void> {
    appendFileSync(this.instructionsPath, `- ${instruction}\n`);
  }

  async addGoal(goal: string): Promise<void> {
    appendFileSync(this.goalsPath, `- [ ] ${goal}\n`);
  }

  async getWorkflow(name: string): Promise<string | null> {
    const filePath = join(this.workflowsDir, `${name}.md`);
    if (!existsSync(filePath)) return null;
    return readFileSync(filePath, "utf-8");
  }

  async listWorkflows(): Promise<string[]> {
    if (!existsSync(this.workflowsDir)) return [];
    return readdirSync(this.workflowsDir)
      .filter((f) => f.endsWith(".md"))
      .map((f) => f.replace(".md", ""));
  }

  async buildContextInjection(): Promise<string> {
    const sections: string[] = [];

    const instructions = await this.getInstructions();
    if (instructions.trim()) {
      sections.push(`## Standing Instructions\n\n${instructions}`);
    }

    const goals = await this.getGoals();
    if (goals.trim()) {
      sections.push(`## Active Goals\n\n${goals}`);
    }

    return sections.join("\n\n---\n\n");
  }

  async getAllIntents(): Promise<string> {
    const sections: string[] = [];

    sections.push(await this.getInstructions());
    sections.push(await this.getGoals());

    const workflows = await this.listWorkflows();
    if (workflows.length > 0) {
      sections.push(
        `## Workflows\n\n${workflows.map((w) => `- ${w}`).join("\n")}`
      );
    }

    return sections.join("\n\n---\n\n");
  }
}
```

**Step 4: Run test to verify it passes**

Run: `cd /Users/alidakissaga/projects/nafolo && npx vitest run tests/intents/intent-manager.test.ts`
Expected: 7 tests PASS

**Step 5: Commit**

```bash
git add -A
git commit -m "feat: add intent manager with instructions, goals, and workflows"
```

---

### Task 9: Integrate Memory + Intents into Engine

**Files:**
- Modify: `src/core/engine.ts`
- Modify: `src/index.ts`

**Step 1: Update Engine to accept memory and intent manager**

Add memory and intent dependencies to the Engine constructor and wire them into the message handling flow. Key changes:

1. Engine constructor takes `MemoryProvider` and `IntentManager` as optional deps
2. Before sending a message to Claude, inject intent context + memory context
3. After receiving response, save both user message and response to memory
4. Wire up `/instruct`, `/goal`, `/goals`, `/intents`, `/clear` commands

**Step 2: Update index.ts to initialize memory and intents**

Add ObsidianMemory and IntentManager initialization, pass to Engine.

**Step 3: Manual smoke test**

Run the bot, send a message, verify:
- Memory files created in Obsidian vault
- `/instruct` adds to instructions.md
- `/goal add` adds to goals.md
- `/goals` shows current goals
- `/intents` shows all intents
- `/status` shows full state

**Step 4: Commit**

```bash
git add -A
git commit -m "feat: integrate memory and intent management into core engine"
```

---

### Task 10: Init Command (First-Run Setup)

**Files:**
- Create: `src/cli/init.ts`
- Modify: `src/index.ts`

**Step 1: Implement init command**

Create `src/cli/init.ts` that:
1. Checks if `~/.nafolo/config.yaml` exists
2. If not, walks user through setup via terminal prompts:
   - "Enter your Telegram bot token (from @BotFather):"
   - "Enter your Telegram user ID (from @userinfobot):"
   - "Enter default project directory [~/projects]:"
   - "Enter Obsidian vault path [~/ObsidianVault/claude-memory]:"
3. Writes config.yaml
4. Runs ObsidianMemory.init() to create vault structure
5. Prints success message with next steps

**Step 2: Update index.ts to handle `nafolo init` argument**

Check `process.argv[2]` for "init" and route to init command.

**Step 3: Test manually**

Run: `npx tsx src/index.ts init`
Expected: Interactive setup, config file created

**Step 4: Commit**

```bash
git add -A
git commit -m "feat: add 'nafolo init' interactive setup command"
```

---

### Task 11: Build, Package, and Ship

**Files:**
- Modify: `package.json`

**Step 1: Build**

Run: `cd /Users/alidakissaga/projects/nafolo && npm run build`
Expected: `dist/` directory created with compiled JS

**Step 2: Test the built version**

Run: `node dist/index.js`
Expected: Same behavior as dev mode

**Step 3: Test global install**

Run: `npm link`
Run: `nafolo --help` or `nafolo init`
Expected: Works as a global command

**Step 4: Update package.json for publishing**

Add name, description, version, keywords, repository, license fields.

**Step 5: Commit and tag**

```bash
git add -A
git commit -m "chore: prepare v0.1.0 for release"
git tag v0.1.0
```

---

## Summary

| Task | What | Estimated Time |
|------|------|----------------|
| 1 | Project scaffolding | 5 min |
| 2 | Config system | 10 min |
| 3 | Telegram adapter | 15 min |
| 4 | CLI wrapper | 10 min |
| 5 | Core engine + commands | 15 min |
| 6 | Wire up entry point | 5 min |
| 7 | Obsidian memory | 15 min |
| 8 | Intent management | 15 min |
| 9 | Integrate memory + intents | 15 min |
| 10 | Init command | 10 min |
| 11 | Build and package | 10 min |

**Total: ~2 hours to MVP**

After MVP: Notion sync, voice messages, WhatsApp adapter, computer use plugin.
