export type Citation = {
  chunkId: string;
  sourceId: string;
  documentVersion: string;
  title: string;
  text: string;
};

type PageSuggestion = "suggest_about" | "suggest_meeting";
export type FollowUp = "ask_about" | "ask_meeting" | "ask_example";

export type Message = {
  role: "assistant" | "user";
  content: string;
  citations?: Citation[];
  suggestion?: PageSuggestion;
  followUp?: FollowUp;
};

export type ChatResponse = {
  message: string;
  action: "show_resume" | PageSuggestion | FollowUp | null;
  citations: Citation[];
};
