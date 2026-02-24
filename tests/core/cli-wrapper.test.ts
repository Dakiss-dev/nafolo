import { describe, it, expect } from "vitest";
import { ClaudeCliWrapper } from "../../src/core/cli-wrapper.js";

describe("ClaudeCliWrapper", () => {
  it("initializes with default config", () => {
    const wrapper = new ClaudeCliWrapper({
      model: "opus",
      projectDir: "/tmp",
    });
    expect(wrapper.model).toBe("opus");
    expect(wrapper.projectDir).toBe("/tmp");
  });

  it("allows changing model", () => {
    const wrapper = new ClaudeCliWrapper({
      model: "opus",
      projectDir: "/tmp",
    });
    wrapper.setModel("sonnet");
    expect(wrapper.model).toBe("sonnet");
  });

  it("allows changing project directory", () => {
    const wrapper = new ClaudeCliWrapper({
      model: "opus",
      projectDir: "/tmp",
    });
    wrapper.setProjectDir("/other");
    expect(wrapper.projectDir).toBe("/other");
  });
});
