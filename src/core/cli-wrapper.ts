import { ClaudeCode } from "claude-code-js";
import type { ClaudeCodeResponse } from "claude-code-js";

export type ModelName = "opus" | "sonnet" | "haiku";

export interface CliWrapperConfig {
  model: ModelName;
  projectDir: string;
}

/**
 * Wrapper around claude-code-js that manages model and project directory state.
 *
 * Uses the user's existing Claude Code authentication (Max subscription via
 * `claude login`) so no API key is needed. This is the core interface between
 * Nafolo and Claude Code.
 */
export class ClaudeCliWrapper {
  private _model: ModelName;
  private _projectDir: string;
  private claude: ClaudeCode;

  constructor(config: CliWrapperConfig) {
    this._model = config.model;
    this._projectDir = config.projectDir;
    this.claude = this.createClient();
  }

  get model(): ModelName {
    return this._model;
  }

  get projectDir(): string {
    return this._projectDir;
  }

  setModel(model: ModelName): void {
    this._model = model;
    this.claude = this.createClient();
  }

  setProjectDir(dir: string): void {
    this._projectDir = dir;
    this.claude = this.createClient();
  }

  /**
   * Send a prompt to Claude Code and return the text result.
   *
   * @param prompt - The user message to send.
   * @param systemContext - Optional system prompt to prepend.
   * @returns The text response from Claude.
   */
  async send(prompt: string, systemContext?: string): Promise<string> {
    try {
      const response: ClaudeCodeResponse = systemContext
        ? await this.claude.chat({
            prompt,
            systemPrompt: systemContext,
          })
        : await this.claude.chat(prompt);

      if (response.success && response.message) {
        return response.message.result;
      }

      // Error response from Claude Code CLI
      const errorMsg =
        response.error?.result ?? "Unknown error from Claude Code";
      throw new Error(errorMsg);
    } catch (error) {
      if (error instanceof Error) {
        const msg = error.message;
        if (msg.includes("not logged in") || msg.includes("auth")) {
          throw new Error(
            "Claude Code is not logged in. Run `claude login` in your terminal.",
          );
        }
        throw new Error(`Claude Code error: ${msg}`);
      }
      throw new Error(`Claude Code error: ${String(error)}`);
    }
  }

  /**
   * Quick health check: sends a trivial prompt and reports whether it succeeded.
   */
  async healthCheck(): Promise<{ ok: boolean; error?: string }> {
    try {
      await this.send("Say OK");
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  private createClient(): ClaudeCode {
    return new ClaudeCode({
      model: this.resolveModelName(this._model),
      workingDirectory: this._projectDir,
    });
  }

  /**
   * Map our short model names to the full model identifiers expected by the CLI.
   * These match the model names Claude Code recognises.
   */
  private resolveModelName(model: ModelName): string {
    const map: Record<ModelName, string> = {
      opus: "claude-opus-4-5-20251101",
      sonnet: "claude-sonnet-4-20250514",
      haiku: "claude-haiku-3-5-20241022",
    };
    return map[model] ?? model;
  }
}
