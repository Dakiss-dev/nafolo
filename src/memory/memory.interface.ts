export interface ConversationEntry {
  timestamp: string;
  role: "user" | "assistant";
  content: string;
}

export interface ConversationLog {
  id: string;
  date: string;
  topic: string;
  entries: ConversationEntry[];
}

export interface MemoryProvider {
  name: string;
  saveEntry(entry: ConversationEntry): Promise<void>;
  getRecentSummaries(count: number): Promise<string[]>;
  getContext(): Promise<string>;
  updateContext(context: string): Promise<void>;
  saveDailySummary(summary: string): Promise<void>;
  newConversation(): void;
  init(): Promise<void>;
}
