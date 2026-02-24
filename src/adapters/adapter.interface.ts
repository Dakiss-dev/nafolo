export interface IncomingMessage {
  text: string;
  userId: number;
  userName: string;
  chatId: number;
  filePath?: string;
}

export interface OutgoingMessage {
  text: string;
  chatId: number;
  filePath?: string;
  parseMarkdown?: boolean;
}

export interface MessageAdapter {
  name: string;
  start(): Promise<void>;
  stop(): Promise<void>;
  onMessage(handler: (msg: IncomingMessage) => Promise<void>): void;
  sendText(chatId: number, text: string, markdown?: boolean): Promise<void>;
  sendFile(chatId: number, filePath: string, caption?: string): Promise<void>;
  editMessage(chatId: number, messageId: number, text: string, markdown?: boolean): Promise<void>;
  sendTyping(chatId: number): Promise<void>;
}
