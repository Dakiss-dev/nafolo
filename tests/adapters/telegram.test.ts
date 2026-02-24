import { describe, it, expect } from "vitest";
import { TelegramAdapter } from "../../src/adapters/telegram.js";

describe("TelegramAdapter", () => {
  it("has the correct adapter name", () => {
    const adapter = new TelegramAdapter("fake:token", [123]);
    expect(adapter.name).toBe("telegram");
  });

  it("stores allowed user IDs", () => {
    const adapter = new TelegramAdapter("fake:token", [111, 222]);
    expect(adapter.isAllowed(111)).toBe(true);
    expect(adapter.isAllowed(999)).toBe(false);
  });
});
