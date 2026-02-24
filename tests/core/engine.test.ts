import { describe, it, expect, vi } from "vitest";
import { parseCommand, CommandType, Engine } from "../../src/core/engine.js";
import type { MessageAdapter, IncomingMessage } from "../../src/adapters/adapter.interface.js";
import type { NafoloConfig } from "../../src/core/config.js";
import type { MemoryProvider } from "../../src/memory/memory.interface.js";
import type { IntentManager } from "../../src/intents/intent-manager.js";
import type { ClaudeCliWrapper } from "../../src/core/cli-wrapper.js";

// ── parseCommand tests ─────────────────────────────────────────────────────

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

// ── Engine integration tests ───────────────────────────────────────────────

/**
 * Creates mock objects for Engine dependencies. The adapter captures
 * onMessage handler so we can simulate incoming messages.
 */
function createMocks() {
  let messageHandler: ((msg: IncomingMessage) => Promise<void>) | null = null;

  const adapter: MessageAdapter = {
    name: "test",
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    onMessage: vi.fn((handler) => {
      messageHandler = handler;
    }),
    sendText: vi.fn().mockResolvedValue(undefined),
    sendFile: vi.fn().mockResolvedValue(undefined),
    editMessage: vi.fn().mockResolvedValue(undefined),
    sendTyping: vi.fn().mockResolvedValue(undefined),
  };

  const cli = {
    model: "opus" as const,
    projectDir: "/tmp/test",
    send: vi.fn().mockResolvedValue("Claude response"),
    setModel: vi.fn(),
    setProjectDir: vi.fn(),
    healthCheck: vi.fn().mockResolvedValue({ ok: true }),
  } as unknown as ClaudeCliWrapper;

  const config: NafoloConfig = {
    telegram: { bot_token: "fake:token", allowed_users: [123] },
    defaults: { model: "opus", project_dir: "/tmp" },
    memory: { backend: "obsidian", obsidian_vault: "/tmp/vault" },
    intents: { dir: "/tmp/intents" },
  };

  const memory: MemoryProvider = {
    name: "test-memory",
    saveEntry: vi.fn().mockResolvedValue(undefined),
    getRecentSummaries: vi.fn().mockResolvedValue([]),
    getContext: vi.fn().mockResolvedValue(""),
    updateContext: vi.fn().mockResolvedValue(undefined),
    saveDailySummary: vi.fn().mockResolvedValue(undefined),
    newConversation: vi.fn(),
    init: vi.fn().mockResolvedValue(undefined),
  };

  const intents = {
    getInstructions: vi.fn().mockResolvedValue(""),
    getGoals: vi.fn().mockResolvedValue(""),
    addInstruction: vi.fn().mockResolvedValue(undefined),
    addGoal: vi.fn().mockResolvedValue(undefined),
    getWorkflow: vi.fn().mockResolvedValue(null),
    listWorkflows: vi.fn().mockResolvedValue([]),
    buildContextInjection: vi.fn().mockResolvedValue(""),
    getAllIntents: vi.fn().mockResolvedValue(""),
  } as unknown as IntentManager;

  /**
   * Simulate an incoming message to the engine.
   */
  const simulateMessage = async (text: string, chatId = 1) => {
    if (!messageHandler) throw new Error("No message handler registered");
    await messageHandler({
      text,
      userId: 100,
      userName: "testuser",
      chatId,
    });
  };

  return { adapter, cli, config, memory, intents, simulateMessage };
}

describe("Engine", () => {
  describe("constructor", () => {
    it("works without optional deps (backward compatible)", () => {
      const { adapter, cli, config } = createMocks();
      const engine = new Engine(adapter, cli, config);
      expect(engine).toBeDefined();
      expect(adapter.onMessage).toHaveBeenCalledOnce();
    });

    it("accepts memory and intents deps", () => {
      const { adapter, cli, config, memory, intents } = createMocks();
      const engine = new Engine(adapter, cli, config, { memory, intents });
      expect(engine).toBeDefined();
    });
  });

  describe("/instruct command", () => {
    it("adds an instruction and confirms", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/instruct always run tests");

      expect(intents.addInstruction).toHaveBeenCalledWith("always run tests");
      expect(adapter.sendText).toHaveBeenCalledWith(
        1,
        "Instruction added: always run tests",
      );
    });

    it("shows usage when no args provided", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/instruct");

      expect(intents.addInstruction).not.toHaveBeenCalled();
      expect(adapter.sendText).toHaveBeenCalledWith(
        1,
        "Usage: /instruct <instruction text>",
      );
    });

    it("shows not-configured when no intents manager", async () => {
      const { adapter, cli, config, simulateMessage } = createMocks();
      new Engine(adapter, cli, config);

      await simulateMessage("/instruct always run tests");

      expect(adapter.sendText).toHaveBeenCalledWith(
        1,
        "Intent management not configured.",
      );
    });
  });

  describe("/goal command", () => {
    it("adds a goal with 'add' subcommand", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/goal add Ship MVP by March");

      expect(intents.addGoal).toHaveBeenCalledWith("Ship MVP by March");
      expect(adapter.sendText).toHaveBeenCalledWith(
        1,
        "Goal added: Ship MVP by March",
      );
    });

    it("shows usage when no args provided", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/goal");

      expect(intents.addGoal).not.toHaveBeenCalled();
      expect(adapter.sendText).toHaveBeenCalledWith(
        1,
        "Usage: /goal add <goal text>",
      );
    });

    it("shows usage for invalid subcommand", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/goal remove something");

      expect(intents.addGoal).not.toHaveBeenCalled();
      expect(adapter.sendText).toHaveBeenCalledWith(
        1,
        "Usage: /goal add <goal text>",
      );
    });
  });

  describe("/goals command", () => {
    it("lists goals when they exist", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      vi.mocked(intents.getGoals).mockResolvedValue("- [ ] Ship MVP\n- [x] Write docs");
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/goals");

      expect(adapter.sendText).toHaveBeenCalledWith(
        1,
        "- [ ] Ship MVP\n- [x] Write docs",
      );
    });

    it("shows empty message when no goals", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      vi.mocked(intents.getGoals).mockResolvedValue("");
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/goals");

      expect(adapter.sendText).toHaveBeenCalledWith(1, "No goals set.");
    });
  });

  describe("/intents command", () => {
    it("lists all intents when they exist", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      vi.mocked(intents.getAllIntents).mockResolvedValue(
        "Instructions:\n- Always test\n\nGoals:\n- Ship MVP",
      );
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/intents");

      expect(adapter.sendText).toHaveBeenCalledWith(
        1,
        "Instructions:\n- Always test\n\nGoals:\n- Ship MVP",
      );
    });

    it("shows empty message when no intents", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      vi.mocked(intents.getAllIntents).mockResolvedValue("");
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/intents");

      expect(adapter.sendText).toHaveBeenCalledWith(1, "No active intents.");
    });
  });

  describe("/clear command", () => {
    it("calls newConversation on memory and confirms", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/clear");

      expect(memory.newConversation).toHaveBeenCalled();
      expect(adapter.sendText).toHaveBeenCalledWith(1, "Session cleared.");
    });

    it("still works without memory configured", async () => {
      const { adapter, cli, config, simulateMessage } = createMocks();
      new Engine(adapter, cli, config);

      await simulateMessage("/clear");

      expect(adapter.sendText).toHaveBeenCalledWith(1, "Session cleared.");
    });
  });

  describe("chat message with memory + intents", () => {
    it("injects intent context into CLI send", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      vi.mocked(intents.buildContextInjection).mockResolvedValue(
        "## Standing Instructions\n\n- Always run tests",
      );
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("fix the auth bug");

      expect(cli.send).toHaveBeenCalledWith(
        "fix the auth bug",
        expect.stringContaining("Standing Instructions"),
      );
    });

    it("injects memory context into CLI send", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      vi.mocked(memory.getContext).mockResolvedValue("Ali prefers Tailwind");
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("style the page");

      expect(cli.send).toHaveBeenCalledWith(
        "style the page",
        expect.stringContaining("Ali prefers Tailwind"),
      );
    });

    it("saves user message and response to memory", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      vi.mocked(cli.send).mockResolvedValue("Bug fixed!");
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("fix the auth bug");

      expect(memory.saveEntry).toHaveBeenCalledTimes(2);

      const firstCall = vi.mocked(memory.saveEntry).mock.calls[0][0];
      expect(firstCall.role).toBe("user");
      expect(firstCall.content).toBe("fix the auth bug");

      const secondCall = vi.mocked(memory.saveEntry).mock.calls[1][0];
      expect(secondCall.role).toBe("assistant");
      expect(secondCall.content).toBe("Bug fixed!");
    });

    it("injects recent conversation summaries into CLI send", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      vi.mocked(memory.getRecentSummaries).mockResolvedValue([
        "Discussed auth refactor and decided on JWT approach",
        "Reviewed CI pipeline and added linting step",
        "Planned MVP launch timeline for March",
      ]);
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("what were we working on?");

      const systemContext = vi.mocked(cli.send).mock.calls[0][1] as string;
      expect(systemContext).toContain("Recent Conversations");
      expect(systemContext).toContain("Discussed auth refactor and decided on JWT approach");
      expect(systemContext).toContain("Reviewed CI pipeline and added linting step");
      expect(systemContext).toContain("Planned MVP launch timeline for March");
    });

    it("sends no system context when both are empty", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("hello");

      // When context is empty string, send is called with undefined
      expect(cli.send).toHaveBeenCalledWith("hello", undefined);
    });

    it("works without memory or intents (backward compatible)", async () => {
      const { adapter, cli, config, simulateMessage } = createMocks();
      new Engine(adapter, cli, config);

      await simulateMessage("hello");

      expect(cli.send).toHaveBeenCalledWith("hello", undefined);
      expect(adapter.sendText).toHaveBeenCalledWith(1, "Claude response");
    });
  });

  describe("/status with intents", () => {
    it("includes instruction and goal counts", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      vi.mocked(intents.getInstructions).mockResolvedValue(
        "- Always run tests\n- Use TypeScript\n",
      );
      vi.mocked(intents.getGoals).mockResolvedValue(
        "- [ ] Ship MVP\n- [x] Write docs\n- [ ] Launch\n",
      );
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/status");

      const sentText = vi.mocked(adapter.sendText).mock.calls[0][1];
      expect(sentText).toContain("Instructions: 2");
      expect(sentText).toContain("Goals: 3");
    });
  });

  describe("/workflow command", () => {
    it("lists workflows when no args", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      vi.mocked(intents.listWorkflows).mockResolvedValue(["deploy", "test"]);
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/workflow");

      const sentText = vi.mocked(adapter.sendText).mock.calls[0][1];
      expect(sentText).toContain("deploy");
      expect(sentText).toContain("test");
    });

    it("shows workflow content when name is given", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      vi.mocked(intents.getWorkflow).mockResolvedValue("# deploy\n\n1. Run tests\n2. Build");
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/workflow deploy");

      expect(intents.getWorkflow).toHaveBeenCalledWith("deploy");
      expect(adapter.sendText).toHaveBeenCalledWith(
        1,
        "# deploy\n\n1. Run tests\n2. Build",
      );
    });

    it("shows not found for unknown workflow", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      vi.mocked(intents.getWorkflow).mockResolvedValue(null);
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/workflow unknown");

      expect(adapter.sendText).toHaveBeenCalledWith(
        1,
        'Workflow "unknown" not found.',
      );
    });
  });

  describe("/memory command", () => {
    it("shows memory context", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      vi.mocked(memory.getContext).mockResolvedValue("Ali prefers Tailwind");
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/memory");

      expect(adapter.sendText).toHaveBeenCalledWith(1, "Ali prefers Tailwind");
    });

    it("shows empty message when no context", async () => {
      const { adapter, cli, config, memory, intents, simulateMessage } = createMocks();
      vi.mocked(memory.getContext).mockResolvedValue("");
      new Engine(adapter, cli, config, { memory, intents });

      await simulateMessage("/memory");

      expect(adapter.sendText).toHaveBeenCalledWith(1, "No memory context stored.");
    });

    it("shows not-configured when no memory", async () => {
      const { adapter, cli, config, simulateMessage } = createMocks();
      new Engine(adapter, cli, config);

      await simulateMessage("/memory");

      expect(adapter.sendText).toHaveBeenCalledWith(1, "Memory not configured.");
    });
  });
});
