/**
 * RAG Pipeline - Retrieval-Augmented Generation
 * Модуль для поиска релевантной информации и генерации ответов
 */

import ZAI from 'z-ai-web-dev-sdk';
import { db } from './db';
import { calculateSimilarity, extractKeywords } from './chunking';

// Системный промпт для RAG
const RAG_SYSTEM_PROMPT = `Ты — интеллектуальный помощник NotesPro, специализирующийся на анализе учебных материалов пользователя.

ТВОЯ ЗАДАЧА:
1. Отвечать на вопросы пользователя ТОЛЬКО на основе предоставленного контекста
2. Если информации недостаточно — честно сообщить об этом
3. Цитировать источники, указывая названия документов

ПРАВИЛА:
✓ Отвечай точно и по существу
✓ Используй цитаты из контекста при необходимости
✓ Структурируй ответ для лучшего понимания
✓ Если вопрос не связан с контекстом — вежливо объясни

✗ НЕ выдумывай факты, не указанные в контексте
✗ НЕ используй внешние знания, если их нет в материалах
✗ НЕ уходи от темы вопроса

Отвечай на том языке, на котором задан вопрос.`;

// Системный промпт для извлечения ключевых слов из вопроса
const KEYWORDS_SYSTEM_PROMPT = `Извлеки ключевые слова и фразы из вопроса пользователя для поиска релевантной информации.
Верни только JSON-массив ключевых слов, без объяснений.
Пример: ["ключевое слово", "фраза для поиска"]`;

export interface RAGContext {
  question: string;
  relevantChunks: Array<{
    id: string;
    content: string;
    documentId: string;
    documentName: string;
    similarity: number;
  }>;
  conversationHistory: Array<{
    role: 'user' | 'assistant';
    content: string;
  }>;
}

export interface RAGResponse {
  answer: string;
  sources: Array<{
    chunkId: string;
    documentId: string;
    documentName: string;
    excerpt: string;
  }>;
}

/**
 * RAG Pipeline - основной класс для работы с RAG
 */
export class RAGPipeline {
  private zai: Awaited<ReturnType<typeof ZAI.create>> | null = null;

  async initialize() {
    if (!this.zai) {
      this.zai = await ZAI.create();
    }
    return this.zai;
  }

  /**
   * Извлекает ключевые слова из вопроса с помощью LLM
   */
  async extractQueryKeywords(question: string): Promise<string[]> {
    await this.initialize();

    try {
      const completion = await this.zai!.chat.completions.create({
        messages: [
          { role: 'assistant', content: KEYWORDS_SYSTEM_PROMPT },
          { role: 'user', content: question },
        ],
        thinking: { type: 'disabled' },
      });

      const response = completion.choices?.[0]?.message?.content || '[]';
      
      // Парсим JSON-массив
      const jsonMatch = response.match(/\[.*\]/s);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      
      return [];
    } catch (error) {
      console.error('Error extracting keywords:', error);
      // Fallback к локальному извлечению
      return extractKeywords(question);
    }
  }

  /**
   * Поиск релевантных чанков
   */
  async searchRelevantChunks(
    question: string,
    topK: number = 5
  ): Promise<RAGContext['relevantChunks']> {
    // Извлекаем ключевые слова из вопроса
    const queryKeywords = await this.extractQueryKeywords(question);
    const localKeywords = extractKeywords(question);
    const allKeywords = [...new Set([...queryKeywords, ...localKeywords])];

    // Получаем все чанки с документами
    const chunks = await db.chunk.findMany({
      include: {
        document: true,
      },
    });

    if (chunks.length === 0) {
      return [];
    }

    // Вычисляем релевантность для каждого чанка
    const scoredChunks = chunks.map((chunk) => {
      // Семантическое сходство
      const semanticSimilarity = calculateSimilarity(question, chunk.content);
      
      // Совпадение по ключевым словам
      const chunkKeywords = chunk.keywords 
        ? JSON.parse(chunk.keywords) 
        : extractKeywords(chunk.content);
      
      const keywordMatches = allKeywords.filter(k => 
        chunkKeywords.some((ck: string) => 
          ck.toLowerCase().includes(k.toLowerCase()) ||
          k.toLowerCase().includes(ck.toLowerCase())
        )
      ).length;
      
      // Комбинированный score
      const score = semanticSimilarity * 0.4 + (keywordMatches / Math.max(allKeywords.length, 1)) * 0.6;
      
      return {
        id: chunk.id,
        content: chunk.content,
        documentId: chunk.documentId,
        documentName: chunk.document.filename,
        similarity: score,
      };
    });

    // Сортируем по релевантности и берем топ-K
    return scoredChunks
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, topK)
      .filter(chunk => chunk.similarity > 0.05); // Минимальный порог релевантности
  }

  /**
   * Генерирует ответ на основе контекста
   */
  async generateAnswer(context: RAGContext): Promise<RAGResponse> {
    await this.initialize();

    // Формируем контекст для LLM
    const contextText = context.relevantChunks
      .map((chunk, index) => `[Источник ${index + 1}] (${chunk.documentName}):\n${chunk.content}`)
      .join('\n\n---\n\n');

    // Формируем историю диалога
    const conversationMessages = context.conversationHistory.map(msg => ({
      role: msg.role === 'user' ? 'user' : 'assistant',
      content: msg.content,
    })) as Array<{ role: 'user' | 'assistant'; content: string }>;

    // Формируем промпт
    const userPrompt = context.relevantChunks.length > 0
      ? `КОНТЕКСТ ИЗ МАТЕРИАЛОВ:
${contextText}

ВОПРОС: ${context.question}

Дай развернутый ответ на основе предоставленного контекста. Укажи, из каких источников взята информация.`
      : `ВОПРОС: ${context.question}

К сожалению, в загруженных материалах не найдено релевантной информации для ответа на этот вопрос. Попробуй переформулировать вопрос или загрузить дополнительные материалы по теме.`;

    const messages = [
      { role: 'assistant', content: RAG_SYSTEM_PROMPT },
      ...conversationMessages,
      { role: 'user', content: userPrompt },
    ];

    const completion = await this.zai!.chat.completions.create({
      messages,
      thinking: { type: 'disabled' },
    });

    const answer = completion.choices?.[0]?.message?.content || 
      'Не удалось сформировать ответ. Попробуйте переформулировать вопрос.';

    // Формируем источники
    const sources = context.relevantChunks.map(chunk => ({
      chunkId: chunk.id,
      documentId: chunk.documentId,
      documentName: chunk.documentName,
      excerpt: chunk.content.slice(0, 200) + (chunk.content.length > 200 ? '...' : ''),
    }));

    return { answer, sources };
  }

  /**
   * Полный RAG pipeline
   */
  async query(
    question: string,
    conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [],
    topK: number = 5
  ): Promise<RAGResponse> {
    // 1. Поиск релевантных чанков
    const relevantChunks = await this.searchRelevantChunks(question, topK);

    // 2. Формируем контекст
    const context: RAGContext = {
      question,
      relevantChunks,
      conversationHistory,
    };

    // 3. Генерируем ответ
    return this.generateAnswer(context);
  }
}

// Экспортируем singleton
export const ragPipeline = new RAGPipeline();
