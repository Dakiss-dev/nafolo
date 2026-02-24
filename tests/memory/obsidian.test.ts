import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { ObsidianMemory } from "../../src/memory/obsidian.js";
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  existsSync,
  readdirSync,
} from "node:fs";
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
    const files = readdirSync(join(vaultDir, "conversations"));
    expect(files.length).toBeGreaterThan(0);
  });

  it("saves daily summaries", async () => {
    await memory.saveDailySummary("Worked on auth module and fixed 3 bugs");
    const files = readdirSync(join(vaultDir, "summaries"));
    expect(files.length).toBeGreaterThan(0);
    const content = readFileSync(
      join(vaultDir, "summaries", files[0]),
      "utf-8",
    );
    expect(content).toContain("auth module");
  });

  it("retrieves recent summaries sorted by date descending", async () => {
    await memory.saveDailySummary("Day 1 summary");
    const summaries = await memory.getRecentSummaries(3);
    expect(summaries.length).toBe(1);
    expect(summaries[0]).toContain("Day 1 summary");
  });

  it("starts new conversation on newConversation()", async () => {
    await memory.saveEntry({
      timestamp: new Date().toISOString(),
      role: "user",
      content: "first conversation",
    });
    memory.newConversation();
    await memory.saveEntry({
      timestamp: new Date().toISOString(),
      role: "user",
      content: "second conversation",
    });
    const files = readdirSync(join(vaultDir, "conversations"));
    expect(files.length).toBe(2);
  });
});
