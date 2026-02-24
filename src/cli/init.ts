import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";
import { stringify as yamlStringify } from "yaml";
import chalk from "chalk";
import { ObsidianMemory } from "../memory/obsidian.js";

/** Shape of answers collected from the interactive prompts. */
export interface InitAnswers {
  botToken: string;
  userId: string;
  projectDir: string;
  obsidianVault: string;
}

/** Default values used when the user presses Enter without typing. */
export const INIT_DEFAULTS = {
  projectDir: join(homedir(), "projects"),
  obsidianVault: join(homedir(), "ObsidianVault", "claude-memory"),
} as const;

/** Path to the nafolo config directory. */
export function getConfigDir(): string {
  return join(homedir(), ".nafolo");
}

/** Path to the nafolo config file. */
export function getConfigPath(): string {
  return join(getConfigDir(), "config.yaml");
}

/**
 * Build the YAML config object from the user's answers.
 * This is a pure function -- easy to test without interactive prompts.
 */
export function buildConfigFromAnswers(answers: InitAnswers): Record<string, unknown> {
  const userId = parseInt(answers.userId, 10);
  if (isNaN(userId)) {
    throw new Error("User ID must be a number.");
  }

  return {
    telegram: {
      bot_token: answers.botToken,
      allowed_users: [userId],
    },
    defaults: {
      model: "opus",
      project_dir: answers.projectDir || INIT_DEFAULTS.projectDir,
    },
    memory: {
      backend: "obsidian",
      obsidian_vault: answers.obsidianVault || INIT_DEFAULTS.obsidianVault,
    },
    intents: {
      dir: join(
        answers.obsidianVault || INIT_DEFAULTS.obsidianVault,
        "intents",
      ),
    },
  };
}

/**
 * Write the config object to ~/.nafolo/config.yaml.
 */
export async function writeConfig(config: Record<string, unknown>): Promise<string> {
  const configDir = getConfigDir();
  const configPath = getConfigPath();

  await mkdir(configDir, { recursive: true });
  const yamlContent = yamlStringify(config);
  await writeFile(configPath, yamlContent, "utf-8");

  return configPath;
}

/**
 * Initialize the Obsidian vault structure.
 */
export async function initVault(vaultPath: string): Promise<void> {
  const memory = new ObsidianMemory(vaultPath);
  await memory.init();
}

/**
 * Run the full interactive init flow.
 * Prompts user for config values, writes config file, and sets up vault.
 */
export async function runInit(): Promise<void> {
  const configPath = getConfigPath();

  console.log(chalk.bold.cyan("\n  Nafolo - First-Run Setup\n"));

  if (existsSync(configPath)) {
    console.log(
      chalk.yellow(`  Config already exists at ${configPath}`),
    );
    console.log(
      chalk.yellow("  Delete it manually if you want to re-initialize.\n"),
    );
    return;
  }

  const rl = createInterface({ input: stdin, output: stdout });

  try {
    console.log(
      chalk.dim(
        "  Answer the questions below to configure Nafolo.\n" +
          "  Press Enter to accept [defaults].\n",
      ),
    );

    const botToken = await rl.question(
      chalk.white("  Enter your Telegram bot token (from @BotFather): "),
    );
    if (!botToken.trim()) {
      console.error(chalk.red("\n  Bot token is required. Aborting.\n"));
      process.exit(1);
    }

    const userId = await rl.question(
      chalk.white("  Enter your Telegram user ID (from @userinfobot): "),
    );
    if (!userId.trim()) {
      console.error(chalk.red("\n  User ID is required. Aborting.\n"));
      process.exit(1);
    }

    const projectDir = await rl.question(
      chalk.white(
        `  Enter default project directory [${INIT_DEFAULTS.projectDir}]: `,
      ),
    );

    const obsidianVault = await rl.question(
      chalk.white(
        `  Enter Obsidian vault path [${INIT_DEFAULTS.obsidianVault}]: `,
      ),
    );

    const answers: InitAnswers = {
      botToken: botToken.trim(),
      userId: userId.trim(),
      projectDir: projectDir.trim(),
      obsidianVault: obsidianVault.trim(),
    };

    // Build and write config
    const config = buildConfigFromAnswers(answers);
    const writtenPath = await writeConfig(config);

    // Initialize vault structure
    const vaultPath = (config.memory as { obsidian_vault: string }).obsidian_vault;
    await initVault(vaultPath);

    // Success message
    console.log(chalk.green("\n  Setup complete!\n"));
    console.log(chalk.white(`  Config written to: ${chalk.bold(writtenPath)}`));
    console.log(chalk.white(`  Vault initialized at: ${chalk.bold(vaultPath)}\n`));
    console.log(chalk.cyan("  Next steps:"));
    console.log(chalk.white("    1. Make sure Claude Code is installed (npm i -g @anthropic/claude-code)"));
    console.log(chalk.white("    2. Run 'claude login' to authenticate"));
    console.log(chalk.white("    3. Start Nafolo with 'nafolo' or 'npm start'\n"));
  } finally {
    rl.close();
  }
}
