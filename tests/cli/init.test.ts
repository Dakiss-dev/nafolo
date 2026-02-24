import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir, homedir } from "node:os";
import { parse as parseYaml } from "yaml";
import {
  buildConfigFromAnswers,
  INIT_DEFAULTS,
  getConfigDir,
  getConfigPath,
  writeConfig,
  initVault,
} from "../../src/cli/init.js";
import type { InitAnswers } from "../../src/cli/init.js";

describe("Init - buildConfigFromAnswers", () => {
  it("builds a valid config from full answers", () => {
    const answers: InitAnswers = {
      botToken: "123:ABC-DEF",
      userId: "987654321",
      projectDir: "/home/user/code",
      obsidianVault: "/home/user/vault",
    };

    const config = buildConfigFromAnswers(answers);

    expect(config.telegram).toEqual({
      bot_token: "123:ABC-DEF",
      allowed_users: [987654321],
    });
    expect(config.defaults).toEqual({
      model: "opus",
      project_dir: "/home/user/code",
    });
    expect(config.memory).toEqual({
      backend: "obsidian",
      obsidian_vault: "/home/user/vault",
    });
    expect(config.intents).toEqual({
      dir: join("/home/user/vault", "intents"),
    });
  });

  it("uses defaults when projectDir is empty", () => {
    const answers: InitAnswers = {
      botToken: "tok:en",
      userId: "111",
      projectDir: "",
      obsidianVault: "",
    };

    const config = buildConfigFromAnswers(answers);

    expect((config.defaults as { project_dir: string }).project_dir).toBe(
      INIT_DEFAULTS.projectDir,
    );
    expect((config.memory as { obsidian_vault: string }).obsidian_vault).toBe(
      INIT_DEFAULTS.obsidianVault,
    );
  });

  it("uses defaults when obsidianVault is empty", () => {
    const answers: InitAnswers = {
      botToken: "tok:en",
      userId: "111",
      projectDir: "/custom/path",
      obsidianVault: "",
    };

    const config = buildConfigFromAnswers(answers);

    expect((config.memory as { obsidian_vault: string }).obsidian_vault).toBe(
      INIT_DEFAULTS.obsidianVault,
    );
    expect((config.intents as { dir: string }).dir).toBe(
      join(INIT_DEFAULTS.obsidianVault, "intents"),
    );
  });

  it("sets intents dir relative to the vault path", () => {
    const answers: InitAnswers = {
      botToken: "tok:en",
      userId: "111",
      projectDir: "",
      obsidianVault: "/my/vault",
    };

    const config = buildConfigFromAnswers(answers);
    expect((config.intents as { dir: string }).dir).toBe("/my/vault/intents");
  });

  it("throws if userId is not a number", () => {
    const answers: InitAnswers = {
      botToken: "tok:en",
      userId: "not-a-number",
      projectDir: "",
      obsidianVault: "",
    };

    expect(() => buildConfigFromAnswers(answers)).toThrow(
      "User ID must be a number",
    );
  });

  it("throws if userId is empty string", () => {
    const answers: InitAnswers = {
      botToken: "tok:en",
      userId: "",
      projectDir: "",
      obsidianVault: "",
    };

    expect(() => buildConfigFromAnswers(answers)).toThrow(
      "User ID must be a number",
    );
  });

  it("always sets model to opus", () => {
    const answers: InitAnswers = {
      botToken: "tok:en",
      userId: "42",
      projectDir: "",
      obsidianVault: "",
    };

    const config = buildConfigFromAnswers(answers);
    expect((config.defaults as { model: string }).model).toBe("opus");
  });

  it("always sets backend to obsidian", () => {
    const answers: InitAnswers = {
      botToken: "tok:en",
      userId: "42",
      projectDir: "",
      obsidianVault: "",
    };

    const config = buildConfigFromAnswers(answers);
    expect((config.memory as { backend: string }).backend).toBe("obsidian");
  });
});

describe("Init - INIT_DEFAULTS", () => {
  it("has projectDir default under home", () => {
    expect(INIT_DEFAULTS.projectDir).toBe(join(homedir(), "projects"));
  });

  it("has obsidianVault default under home", () => {
    expect(INIT_DEFAULTS.obsidianVault).toBe(
      join(homedir(), "ObsidianVault", "claude-memory"),
    );
  });
});

describe("Init - getConfigDir / getConfigPath", () => {
  it("config dir is under home directory", () => {
    expect(getConfigDir()).toBe(join(homedir(), ".nafolo"));
  });

  it("config path is config.yaml inside config dir", () => {
    expect(getConfigPath()).toBe(join(homedir(), ".nafolo", "config.yaml"));
  });
});

describe("Init - writeConfig", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "nafolo-init-test-"));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it("writes a valid YAML config file", async () => {
    const configDir = join(tempDir, ".nafolo");
    const configPath = join(configDir, "config.yaml");

    // Temporarily override the functions by directly writing to our temp path
    const config = buildConfigFromAnswers({
      botToken: "123:TOKEN",
      userId: "555",
      projectDir: "/tmp/proj",
      obsidianVault: "/tmp/vault",
    });

    // Write manually to temp location (testing the yaml serialization)
    const { mkdir, writeFile: wf } = await import("node:fs/promises");
    const { stringify } = await import("yaml");
    await mkdir(configDir, { recursive: true });
    await wf(configPath, stringify(config), "utf-8");

    // Verify file was written
    expect(existsSync(configPath)).toBe(true);

    // Verify content is valid YAML that round-trips
    const content = await readFile(configPath, "utf-8");
    const parsed = parseYaml(content);
    expect(parsed.telegram.bot_token).toBe("123:TOKEN");
    expect(parsed.telegram.allowed_users).toEqual([555]);
    expect(parsed.defaults.model).toBe("opus");
    expect(parsed.defaults.project_dir).toBe("/tmp/proj");
    expect(parsed.memory.backend).toBe("obsidian");
    expect(parsed.memory.obsidian_vault).toBe("/tmp/vault");
    expect(parsed.intents.dir).toBe("/tmp/vault/intents");
  });
});

describe("Init - initVault", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "nafolo-vault-test-"));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it("creates vault directory structure", async () => {
    const vaultPath = join(tempDir, "test-vault");
    await initVault(vaultPath);

    expect(existsSync(join(vaultPath, "conversations"))).toBe(true);
    expect(existsSync(join(vaultPath, "summaries"))).toBe(true);
    expect(existsSync(join(vaultPath, "intents", "workflows"))).toBe(true);
    expect(existsSync(join(vaultPath, "context.md"))).toBe(true);
    expect(existsSync(join(vaultPath, "instructions.md"))).toBe(true);
    expect(existsSync(join(vaultPath, "goals.md"))).toBe(true);
  });

  it("is idempotent (can be called twice)", async () => {
    const vaultPath = join(tempDir, "test-vault");
    await initVault(vaultPath);
    await initVault(vaultPath);

    expect(existsSync(join(vaultPath, "context.md"))).toBe(true);
  });
});
