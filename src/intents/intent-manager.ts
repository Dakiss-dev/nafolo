import { existsSync, readFileSync, appendFileSync, readdirSync } from "node:fs";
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
      sections.push(`## Workflows\n\n${workflows.map((w) => `- ${w}`).join("\n")}`);
    }

    return sections.join("\n\n---\n\n");
  }
}
