import { mkdir, writeFile, readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ConversationEntry, MemoryProvider } from "./memory.interface.js";

/**
 * Obsidian-based memory provider.
 *
 * Stores conversations, summaries, and context as Markdown files
 * inside an Obsidian-compatible vault directory structure.
 */
export class ObsidianMemory implements MemoryProvider {
  readonly name = "obsidian";

  private readonly vaultDir: string;
  private readonly conversationsDir: string;
  private readonly summariesDir: string;
  private readonly intentsDir: string;
  private readonly workflowsDir: string;
  private readonly contextPath: string;
  private readonly instructionsPath: string;
  private readonly goalsPath: string;

  private currentConversationId: string;

  constructor(vaultDir: string) {
    this.vaultDir = vaultDir;
    this.conversationsDir = join(vaultDir, "conversations");
    this.summariesDir = join(vaultDir, "summaries");
    this.intentsDir = join(vaultDir, "intents");
    this.workflowsDir = join(vaultDir, "intents", "workflows");
    this.contextPath = join(vaultDir, "context.md");
    this.instructionsPath = join(vaultDir, "instructions.md");
    this.goalsPath = join(vaultDir, "goals.md");
    this.currentConversationId = this.generateConversationId();
  }

  /**
   * Initialize the vault directory structure and default files.
   */
  async init(): Promise<void> {
    // Create directory structure
    await mkdir(this.conversationsDir, { recursive: true });
    await mkdir(this.summariesDir, { recursive: true });
    await mkdir(this.workflowsDir, { recursive: true });

    // Create default files if they don't exist
    if (!existsSync(this.contextPath)) {
      await writeFile(
        this.contextPath,
        "# Context\n\nPersistent context for Nafolo sessions.\n",
        "utf-8",
      );
    }

    if (!existsSync(this.instructionsPath)) {
      await writeFile(
        this.instructionsPath,
        "# Instructions\n\nDefault instructions for Nafolo.\n",
        "utf-8",
      );
    }

    if (!existsSync(this.goalsPath)) {
      await writeFile(
        this.goalsPath,
        "# Goals\n\nCurrent goals and objectives.\n",
        "utf-8",
      );
    }
  }

  /**
   * Save a conversation entry to the current conversation file.
   */
  async saveEntry(entry: ConversationEntry): Promise<void> {
    const filePath = join(
      this.conversationsDir,
      `${this.currentConversationId}.md`,
    );

    const formattedEntry = this.formatEntry(entry);

    if (existsSync(filePath)) {
      const existing = await readFile(filePath, "utf-8");
      await writeFile(filePath, existing + formattedEntry, "utf-8");
    } else {
      const header = `# Conversation ${this.currentConversationId}\n\n`;
      await writeFile(filePath, header + formattedEntry, "utf-8");
    }
  }

  /**
   * Get recent daily summaries, sorted by date descending.
   */
  async getRecentSummaries(count: number): Promise<string[]> {
    if (!existsSync(this.summariesDir)) {
      return [];
    }

    const files = await readdir(this.summariesDir);
    const mdFiles = files.filter((f) => f.endsWith(".md")).sort().reverse();
    const selected = mdFiles.slice(0, count);

    const summaries: string[] = [];
    for (const file of selected) {
      const content = await readFile(
        join(this.summariesDir, file),
        "utf-8",
      );
      summaries.push(content);
    }

    return summaries;
  }

  /**
   * Read the current context from context.md.
   */
  async getContext(): Promise<string> {
    if (!existsSync(this.contextPath)) {
      return "";
    }
    return readFile(this.contextPath, "utf-8");
  }

  /**
   * Overwrite context.md with new context content.
   */
  async updateContext(context: string): Promise<void> {
    await writeFile(this.contextPath, context, "utf-8");
  }

  /**
   * Save a daily summary to a date-named file in summaries/.
   */
  async saveDailySummary(summary: string): Promise<void> {
    const date = new Date().toISOString().split("T")[0];
    const filePath = join(this.summariesDir, `${date}.md`);

    const content = `# Summary for ${date}\n\n${summary}\n`;
    await writeFile(filePath, content, "utf-8");
  }

  /**
   * Start a new conversation file. Subsequent saveEntry calls will
   * write to a new file.
   */
  newConversation(): void {
    this.currentConversationId = this.generateConversationId();
  }

  // ── Private helpers ──────────────────────────────────────────

  private generateConversationId(): string {
    const now = new Date();
    const date = now.toISOString().split("T")[0];
    const time = now.toISOString().split("T")[1].replace(/[:.]/g, "-").slice(0, 8);
    const rand = Math.random().toString(36).slice(2, 6);
    return `${date}_${time}_${rand}`;
  }

  private formatEntry(entry: ConversationEntry): string {
    const roleLabel = entry.role === "user" ? "User" : "Assistant";
    return `### ${roleLabel} (${entry.timestamp})\n\n${entry.content}\n\n---\n\n`;
  }
}
