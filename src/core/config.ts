import { z } from "zod";
import { readFileSync, existsSync } from "node:fs";
import { parse as parseYaml } from "yaml";
import { join } from "node:path";
import { homedir } from "node:os";

// Define sub-schemas separately so we can pre-parse defaults for zod v4 compatibility.
// In zod v4, `.default({})` on a parent object bypasses inner field defaults,
// so we compute the fully-resolved default by parsing `{}` through each sub-schema.

const DefaultsSchema = z.object({
  model: z.enum(["opus", "sonnet", "haiku"]).default("opus"),
  project_dir: z.string().default("~"),
});

const MemorySchema = z.object({
  backend: z.enum(["obsidian", "notion", "both"]).default("obsidian"),
  obsidian_vault: z
    .string()
    .default(join(homedir(), "ObsidianVault", "claude-memory")),
  notion_database_id: z.string().optional(),
});

const IntentsSchema = z.object({
  dir: z
    .string()
    .default(join(homedir(), "ObsidianVault", "claude-memory", "intents")),
});

export const ConfigSchema = z.object({
  telegram: z.object({
    bot_token: z.string().min(1, "Bot token is required"),
    allowed_users: z
      .array(z.number())
      .min(1, "At least one allowed user ID required"),
  }),
  defaults: DefaultsSchema.default(DefaultsSchema.parse({})),
  memory: MemorySchema.default(MemorySchema.parse({})),
  intents: IntentsSchema.default(IntentsSchema.parse({})),
});

export type NafoloConfig = z.infer<typeof ConfigSchema>;

export function parseConfig(raw: unknown): NafoloConfig {
  return ConfigSchema.parse(raw);
}

export function loadConfigFromFile(path?: string): NafoloConfig {
  const configPath = path ?? join(homedir(), ".nafolo", "config.yaml");

  if (!existsSync(configPath)) {
    throw new Error(
      `Config file not found at ${configPath}. Run 'nafolo init' to create one.`,
    );
  }

  const content = readFileSync(configPath, "utf-8");
  const raw = parseYaml(content);
  return parseConfig(raw);
}
