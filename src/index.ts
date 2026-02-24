#!/usr/bin/env node

import { loadConfigFromFile } from "./core/config.js";
import { ClaudeCliWrapper } from "./core/cli-wrapper.js";
import { TelegramAdapter } from "./adapters/telegram.js";
import { Engine } from "./core/engine.js";
import { ObsidianMemory } from "./memory/obsidian.js";
import { IntentManager } from "./intents/intent-manager.js";

const VERSION = "1.0.0";

function printHelp(): void {
  console.log(`
  Nafolo v${VERSION} - Telegram to Claude Code Bridge

  Usage:
    nafolo              Start the Nafolo bot
    nafolo init         Run first-time setup wizard
    nafolo help         Show this help message
    nafolo --help       Show this help message
    nafolo --version    Show version number

  Getting started:
    1. Run 'nafolo init' to create your config file
    2. Make sure Claude Code is installed and authenticated
    3. Run 'nafolo' to start the bot
`);
}

function printVersion(): void {
  console.log(`nafolo v${VERSION}`);
}

async function startBot(): Promise<void> {
  console.log("Nafolo - Telegram to Claude Code Bridge");
  console.log("========================================\n");

  // Load config
  let config;
  try {
    config = loadConfigFromFile();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error("\nRun 'nafolo init' to create a config file.");
    process.exit(1);
  }

  // Initialize CLI wrapper
  const cli = new ClaudeCliWrapper({
    model: config.defaults.model as "opus" | "sonnet" | "haiku",
    projectDir: config.defaults.project_dir,
  });

  // Health check
  console.log("[nafolo] Checking Claude Code connection...");
  const health = await cli.healthCheck();
  if (!health.ok) {
    console.error(`[nafolo] Claude Code not available: ${health.error}`);
    console.error("[nafolo] Make sure you've run 'claude login' first.");
    process.exit(1);
  }
  console.log("[nafolo] Claude Code connected.\n");

  // Initialize memory provider
  const memory = new ObsidianMemory(config.memory.obsidian_vault);
  await memory.init();
  console.log(`[nafolo] Memory initialized (${memory.name}).`);

  // Initialize intent manager
  const intents = new IntentManager(config.intents.dir);
  console.log("[nafolo] Intent manager initialized.");

  // Initialize Telegram adapter
  const telegram = new TelegramAdapter(
    config.telegram.bot_token,
    config.telegram.allowed_users,
  );

  // Create and start engine
  const engine = new Engine(telegram, cli, config, { memory, intents });

  // Graceful shutdown
  const shutdown = async () => {
    console.log("\n[nafolo] Shutting down...");
    await engine.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  await engine.start();
}

async function main(): Promise<void> {
  const command = process.argv[2];

  switch (command) {
    case "init": {
      const { runInit } = await import("./cli/init.js");
      await runInit();
      break;
    }
    case "help":
    case "--help":
    case "-h":
      printHelp();
      break;
    case "--version":
    case "-v":
      printVersion();
      break;
    default:
      await startBot();
      break;
  }
}

main().catch((error) => {
  console.error("[nafolo] Fatal error:", error);
  process.exit(1);
});
