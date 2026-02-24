import type {
  MessageAdapter,
  IncomingMessage,
} from "../adapters/adapter.interface.js";
import type { NafoloConfig } from "./config.js";
import type { MemoryProvider } from "../memory/memory.interface.js";
import type { IntentManager } from "../intents/intent-manager.js";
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

// ── Optional dependencies for Engine ──────────────────────────────────────

export interface EngineDeps {
  memory?: MemoryProvider;
  intents?: IntentManager;
}

// ── Engine ─────────────────────────────────────────────────────────────────

/**
 * Central message router.
 *
 * Receives messages from a MessageAdapter, parses commands, and routes them
 * to the appropriate handler (CLI wrapper, status display, etc.).
 *
 * Optionally integrates with a MemoryProvider (for conversation persistence)
 * and an IntentManager (for standing instructions, goals, and workflows).
 */
export class Engine {
  private adapter: MessageAdapter;
  private cli: ClaudeCliWrapper;
  private config: NafoloConfig;
  private memory?: MemoryProvider;
  private intents?: IntentManager;

  constructor(
    adapter: MessageAdapter,
    cli: ClaudeCliWrapper,
    config: NafoloConfig,
    deps?: EngineDeps,
  ) {
    this.adapter = adapter;
    this.cli = cli;
    this.config = config;
    this.memory = deps?.memory;
    this.intents = deps?.intents;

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
        await this.handleClear(msg.chatId);
        break;

      case CommandType.Help:
        await this.adapter.sendText(msg.chatId, HELP_TEXT);
        break;

      case CommandType.Instruct:
        await this.handleInstruct(msg.chatId, args);
        break;

      case CommandType.Goal:
        await this.handleGoal(msg.chatId, args);
        break;

      case CommandType.Goals:
        await this.handleGoals(msg.chatId);
        break;

      case CommandType.Intents:
        await this.handleIntents(msg.chatId);
        break;

      case CommandType.Workflow:
        await this.handleWorkflow(msg.chatId, args);
        break;

      case CommandType.Memory:
        await this.handleMemoryCommand(msg.chatId);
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
    const lines = [
      `Model: ${this.cli.model}`,
      `Project: ${this.cli.projectDir}`,
      `Memory: ${this.config.memory.backend}`,
      `Adapter: ${this.adapter.name}`,
    ];

    if (this.intents) {
      const instructions = await this.intents.getInstructions();
      const goals = await this.intents.getGoals();
      const instructionCount = instructions
        .split("\n")
        .filter((l) => l.startsWith("- ")).length;
      const goalCount = goals
        .split("\n")
        .filter((l) => l.startsWith("- ")).length;
      lines.push(`Instructions: ${instructionCount}`);
      lines.push(`Goals: ${goalCount}`);
    }

    await this.adapter.sendText(chatId, lines.join("\n"));
  }

  private async handleClear(chatId: number): Promise<void> {
    if (this.memory) {
      this.memory.newConversation();
    }
    await this.adapter.sendText(chatId, "Session cleared.");
  }

  private async handleInstruct(
    chatId: number,
    args?: string,
  ): Promise<void> {
    if (!this.intents) {
      await this.adapter.sendText(chatId, "Intent management not configured.");
      return;
    }

    if (!args) {
      await this.adapter.sendText(chatId, "Usage: /instruct <instruction text>");
      return;
    }

    await this.intents.addInstruction(args);
    await this.adapter.sendText(chatId, `Instruction added: ${args}`);
  }

  private async handleGoal(
    chatId: number,
    args?: string,
  ): Promise<void> {
    if (!this.intents) {
      await this.adapter.sendText(chatId, "Intent management not configured.");
      return;
    }

    if (!args) {
      await this.adapter.sendText(chatId, "Usage: /goal add <goal text>");
      return;
    }

    // Parse subcommand: /goal add <text>
    const spaceIdx = args.indexOf(" ");
    if (spaceIdx === -1) {
      await this.adapter.sendText(chatId, "Usage: /goal add <goal text>");
      return;
    }

    const subcommand = args.slice(0, spaceIdx).toLowerCase();
    const goalText = args.slice(spaceIdx + 1).trim();

    if (subcommand !== "add" || !goalText) {
      await this.adapter.sendText(chatId, "Usage: /goal add <goal text>");
      return;
    }

    await this.intents.addGoal(goalText);
    await this.adapter.sendText(chatId, `Goal added: ${goalText}`);
  }

  private async handleGoals(chatId: number): Promise<void> {
    if (!this.intents) {
      await this.adapter.sendText(chatId, "Intent management not configured.");
      return;
    }

    const goals = await this.intents.getGoals();
    if (!goals.trim()) {
      await this.adapter.sendText(chatId, "No goals set.");
      return;
    }

    await this.adapter.sendText(chatId, goals);
  }

  private async handleIntents(chatId: number): Promise<void> {
    if (!this.intents) {
      await this.adapter.sendText(chatId, "Intent management not configured.");
      return;
    }

    const allIntents = await this.intents.getAllIntents();
    if (!allIntents.trim()) {
      await this.adapter.sendText(chatId, "No active intents.");
      return;
    }

    await this.adapter.sendText(chatId, allIntents);
  }

  private async handleWorkflow(
    chatId: number,
    args?: string,
  ): Promise<void> {
    if (!this.intents) {
      await this.adapter.sendText(chatId, "Intent management not configured.");
      return;
    }

    if (!args) {
      const workflows = await this.intents.listWorkflows();
      if (workflows.length === 0) {
        await this.adapter.sendText(chatId, "No workflows available.");
        return;
      }
      await this.adapter.sendText(
        chatId,
        `Available workflows:\n${workflows.map((w) => `- ${w}`).join("\n")}`,
      );
      return;
    }

    const workflow = await this.intents.getWorkflow(args.trim());
    if (!workflow) {
      await this.adapter.sendText(chatId, `Workflow "${args}" not found.`);
      return;
    }

    await this.adapter.sendText(chatId, workflow);
  }

  private async handleMemoryCommand(chatId: number): Promise<void> {
    if (!this.memory) {
      await this.adapter.sendText(chatId, "Memory not configured.");
      return;
    }

    const context = await this.memory.getContext();
    if (!context.trim()) {
      await this.adapter.sendText(chatId, "No memory context stored.");
      return;
    }

    await this.adapter.sendText(chatId, context);
  }

  private async handleChatMessage(
    chatId: number,
    text: string,
  ): Promise<void> {
    await this.adapter.sendTyping(chatId);

    try {
      // Build system context from intents + memory
      const systemContext = await this.buildSystemContext();

      const response = await this.cli.send(text, systemContext || undefined);

      // Send response to the user before persisting to memory
      await this.adapter.sendText(chatId, response);

      // Save conversation to memory (fire-and-forget; errors are logged, not propagated)
      await this.saveToMemory(text, response);
    } catch (err) {
      const errorMsg =
        err instanceof Error ? err.message : "Unknown error";
      await this.adapter.sendText(
        chatId,
        `Error from Claude: ${errorMsg}`,
      );
    }
  }

  // ── Private helpers ──────────────────────────────────────────────────────

  /**
   * Build a combined system context string from intent injection and memory context.
   * Returns empty string if neither is available.
   */
  private async buildSystemContext(): Promise<string> {
    const sections: string[] = [];

    if (this.intents) {
      const intentContext = await this.intents.buildContextInjection();
      if (intentContext.trim()) {
        sections.push(intentContext);
      }
    }

    if (this.memory) {
      const memoryContext = await this.memory.getContext();
      if (memoryContext.trim()) {
        sections.push(`## Memory Context\n\n${memoryContext}`);
      }

      // Inject last 3 conversation summaries for recent context
      const summaries = await this.memory.getRecentSummaries(3);
      if (summaries.length > 0) {
        sections.push(
          `## Recent Conversations\n\n${summaries.map((s) => `- ${s}`).join("\n")}`,
        );
      }
    }

    return sections.join("\n\n---\n\n");
  }

  /**
   * Save user message and assistant response to memory, if configured.
   */
  private async saveToMemory(
    userMessage: string,
    assistantResponse: string,
  ): Promise<void> {
    if (!this.memory) return;

    try {
      const timestamp = new Date().toISOString();

      await this.memory.saveEntry({
        timestamp,
        role: "user",
        content: userMessage,
      });

      await this.memory.saveEntry({
        timestamp,
        role: "assistant",
        content: assistantResponse,
      });
    } catch (err) {
      console.error("Failed to save to memory:", err);
    }
  }
}
