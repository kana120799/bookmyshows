import { searchKnowledgeDocuments } from "@/lib/ai/vectorStore";

export const searchKnowledgeBase = async (query: string) => {
  return searchKnowledgeDocuments(query, 3);
};
