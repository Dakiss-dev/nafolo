import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { IntentManager } from "../../src/intents/intent-manager.js";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync } from "node:fs";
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

  it("lists available workflows", async () => {
    const workflows = await manager.listWorkflows();
    expect(workflows).toContain("deploy");
  });

  it("gets all intents combined", async () => {
    const all = await manager.getAllIntents();
    expect(all).toContain("Always run tests");
    expect(all).toContain("Ship MVP");
    expect(all).toContain("deploy");
  });
});
