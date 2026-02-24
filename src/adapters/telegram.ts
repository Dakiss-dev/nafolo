import { Bot, InputFile } from "grammy";
import type { MessageAdapter, IncomingMessage } from "./adapter.interface.js";

export class TelegramAdapter implements MessageAdapter {
  public readonly name = "telegram";
  private bot: Bot;
  private allowedUsers: Set<number>;
  private messageHandler?: (msg: IncomingMessage) => Promise<void>;

  constructor(token: string, allowedUserIds: number[]) {
    this.bot = new Bot(token);
    this.allowedUsers = new Set(allowedUserIds);
    this.setupMiddleware();
  }

  isAllowed(userId: number): boolean {
    return this.allowedUsers.has(userId);
  }

  private setupMiddleware(): void {
    // Security: silently ignore unauthorized users
    this.bot.use(async (ctx, next) => {
      const userId = ctx.from?.id;
      if (!userId || !this.allowedUsers.has(userId)) {
        return;
      }
      await next();
    });

    // Handle text messages
    this.bot.on("message:text", async (ctx) => {
      if (!this.messageHandler) return;
      await this.messageHandler({
        text: ctx.message.text,
        userId: ctx.from.id,
        userName: ctx.from.first_name ?? "Unknown",
        chatId: ctx.chat.id,
      });
    });
  }

  onMessage(handler: (msg: IncomingMessage) => Promise<void>): void {
    this.messageHandler = handler;
  }

  async start(): Promise<void> {
    await this.bot.start();
  }

  async stop(): Promise<void> {
    await this.bot.stop();
  }

  async sendText(chatId: number, text: string, markdown = false): Promise<void> {
    const chunks = chunkText(text, 4000);
    for (const chunk of chunks) {
      await this.bot.api.sendMessage(chatId, chunk, {
        parse_mode: markdown ? "MarkdownV2" : undefined,
      });
    }
  }

  async sendFile(chatId: number, filePath: string, caption?: string): Promise<void> {
    await this.bot.api.sendDocument(chatId, new InputFile(filePath), { caption });
  }

  async editMessage(
    chatId: number,
    messageId: number,
    text: string,
    markdown = false,
  ): Promise<void> {
    try {
      await this.bot.api.editMessageText(chatId, messageId, text, {
        parse_mode: markdown ? "MarkdownV2" : undefined,
      });
    } catch {
      // Fall back to sending a new message if edit fails
      await this.sendText(chatId, text, markdown);
    }
  }

  async sendTyping(chatId: number): Promise<void> {
    await this.bot.api.sendChatAction(chatId, "typing");
  }
}

/** Split long text into chunks, preferring paragraph and line breaks. */
function chunkText(text: string, maxLen: number): string[] {
  if (text.length <= maxLen) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > 0) {
    if (remaining.length <= maxLen) {
      chunks.push(remaining);
      break;
    }

    // Prefer breaking at double newline (paragraph boundary)
    let breakIdx = remaining.lastIndexOf("\n\n", maxLen);
    if (breakIdx === -1 || breakIdx < maxLen * 0.5) {
      // Fall back to single newline
      breakIdx = remaining.lastIndexOf("\n", maxLen);
    }
    if (breakIdx === -1 || breakIdx < maxLen * 0.5) {
      // Hard break at maxLen if no good break point found
      breakIdx = maxLen;
    }

    chunks.push(remaining.slice(0, breakIdx));
    remaining = remaining.slice(breakIdx).trimStart();
  }

  return chunks;
}
