import { describe, it, expect } from "vitest";
import { parseConfig, ConfigSchema } from "../../src/core/config.js";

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
