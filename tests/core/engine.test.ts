import { describe, it, expect } from "vitest";
import { parseCommand, CommandType } from "../../src/core/engine.js";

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
