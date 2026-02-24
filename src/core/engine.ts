import type {
  MessageAdapter,
  IncomingMessage,
} from "../adapters/adapter.interface.js";
import type { NafoloConfig } from "./config.js";
import { ClaudeCliWrapper, type ModelName } from "./cli-wrapper.js";

// ── Command Types ──────────────────────────────────────────────────────────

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
  args?: string;
}

// ── Map of slash-command names to their CommandType ─────────────────────────

const COMMAND_MAP: Record<string, CommandType> = {
  project: CommandType.Project,
  model: CommandType.Model,
  memory: CommandType.Memory,
  status: CommandType.Status,
  clear: CommandType.Clear,
  help: CommandType.Help,
  instruct: CommandType.Instruct,
  workflow: CommandType.Workflow,
  goal: CommandType.Goal,
  goals: CommandType.Goals,
  intents: CommandType.Intents,
};

// ── Command Parser ─────────────────────────────────────────────────────────

/**
 * Parses raw user input into a structured command.
 *
 * - Text starting with `/` is treated as a slash-command.
 * - Everything else is treated as a plain message to forward to Claude.
 */
export function parseCommand(text: string): ParsedCommand {
  const trimmed = text.trim();

  if (!trimmed.startsWith("/")) {
    return { type: CommandType.Message, args: trimmed };
  }

  // Split into command name and the rest (args)
  const spaceIdx = trimmed.indexOf(" ");
  const commandName =
    spaceIdx === -1
      ? trimmed.slice(1).toLowerCase()
      : trimmed.slice(1, spaceIdx).toLowerCase();
  const args =
    spaceIdx === -1 ? undefined : trimmed.slice(spaceIdx + 1);

  const type = COMMAND_MAP[commandName];
  if (type === undefined) {
    // Unknown slash-command — treat as a regular message
    return { type: CommandType.Message, args: trimmed };
  }

  return { type, args };
}

// ── Help Text ──────────────────────────────────────────────────────────────

const HELP_TEXT = `Available commands:

/project <path>  — Set the active project directory
/model <name>    — Switch Claude model (opus, sonnet, haiku)
/status          — Show current session info
/clear           — Clear conversation context
/help            — Show this help message

Intent management:
/instruct <text> — Add a standing instruction
/goal add <text> — Add a goal
/goals           — List current goals
/intents         — List active intents
/workflow <name> — Run a saved workflow

Send any other text to chat with Claude.`;

// ── Valid model names ──────────────────────────────────────────────────────

const VALID_MODELS = new Set(["opus", "sonnet", "haiku"]);

// ── Engine ─────────────────────────────────────────────────────────────────

/**
 * Central message router.
 *
 * Receives messages from a MessageAdapter, parses commands, and routes them
 * to the appropriate handler (CLI wrapper, status display, etc.).
 */
export class Engine {
  private adapter: MessageAdapter;
  private cli: ClaudeCliWrapper;
  private config: NafoloConfig;

  constructor(
    adapter: MessageAdapter,
    cli: ClaudeCliWrapper,
    config: NafoloConfig,
  ) {
    this.adapter = adapter;
    this.cli = cli;
    this.config = config;

    this.adapter.onMessage((msg) => this.handleMessage(msg));
  }

  // ── Lifecycle ────────────────────────────────────────────────────────────

  async start(): Promise<void> {
    await this.adapter.start();
  }

  async stop(): Promise<void> {
    await this.adapter.stop();
  }

  // ── Message Handler ──────────────────────────────────────────────────────

  private async handleMessage(msg: IncomingMessage): Promise<void> {
    const { type, args } = parseCommand(msg.text);

    switch (type) {
      case CommandType.Project:
        await this.handleProject(msg.chatId, args);
        break;

      case CommandType.Model:
        await this.handleModel(msg.chatId, args);
        break;

      case CommandType.Status:
        await this.handleStatus(msg.chatId);
        break;

      case CommandType.Clear:
        await this.adapter.sendText(msg.chatId, "Session cleared.");
        break;

      case CommandType.Help:
        await this.adapter.sendText(msg.chatId, HELP_TEXT);
        break;

      case CommandType.Instruct:
      case CommandType.Goal:
      case CommandType.Goals:
      case CommandType.Intents:
      case CommandType.Workflow:
      case CommandType.Memory:
        await this.adapter.sendText(
          msg.chatId,
          "Intent management coming soon.",
        );
        break;

      case CommandType.Message:
        await this.handleChatMessage(msg.chatId, args ?? "");
        break;
    }
  }

  // ── Command Handlers ─────────────────────────────────────────────────────

  private async handleProject(
    chatId: number,
    args?: string,
  ): Promise<void> {
    if (!args) {
      await this.adapter.sendText(
        chatId,
        `Current project: ${this.cli.projectDir}`,
      );
      return;
    }
    this.cli.setProjectDir(args);
    await this.adapter.sendText(chatId, `Project set to: ${args}`);
  }

  private async handleModel(
    chatId: number,
    args?: string,
  ): Promise<void> {
    if (!args) {
      await this.adapter.sendText(
        chatId,
        `Current model: ${this.cli.model}`,
      );
      return;
    }

    const model = args.trim().toLowerCase();
    if (!VALID_MODELS.has(model)) {
      await this.adapter.sendText(
        chatId,
        `Unknown model "${args}". Choose from: opus, sonnet, haiku`,
      );
      return;
    }

    this.cli.setModel(model as ModelName);
    await this.adapter.sendText(chatId, `Model set to: ${model}`);
  }

  private async handleStatus(chatId: number): Promise<void> {
    const status = [
      `Model: ${this.cli.model}`,
      `Project: ${this.cli.projectDir}`,
      `Memory: ${this.config.memory.backend}`,
      `Adapter: ${this.adapter.name}`,
    ].join("\n");

    await this.adapter.sendText(chatId, status);
  }

  private async handleChatMessage(
    chatId: number,
    text: string,
  ): Promise<void> {
    await this.adapter.sendTyping(chatId);

    try {
      const response = await this.cli.send(text);
      await this.adapter.sendText(chatId, response);
    } catch (err) {
      const errorMsg =
        err instanceof Error ? err.message : "Unknown error";
      await this.adapter.sendText(
        chatId,
        `Error from Claude: ${errorMsg}`,
      );
    }
  }
}
