/**
 * Модуль чанкинга - разбивает текст на смысловые блоки
 * для эффективного семантического поиска
 */

export interface Chunk {
  content: string;
  chunkIndex: number;
  startOffset: number;
  endOffset: number;
}

export interface ChunkingOptions {
  chunkSize?: number;      // Размер чанка в символах (по умолчанию 800)
  overlap?: number;        // Перекрытие между чанками (по умолчанию 100)
  minChunkSize?: number;   // Минимальный размер чанка (по умолчанию 100)
}

/**
 * Разбивает текст на чанки с перекрытием
 * Учитывает границы предложений для лучшего семантического контекста
 */
export function splitTextIntoChunks(
  text: string,
  options: ChunkingOptions = {}
): Chunk[] {
  const {
    chunkSize = 800,
    overlap = 100,
    minChunkSize = 100,
  } = options;

  const chunks: Chunk[] = [];
  let currentPosition = 0;
  let chunkIndex = 0;

  // Нормализуем текст - убираем лишние пробелы и переносы
  const normalizedText = text
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const textLength = normalizedText.length;

  while (currentPosition < textLength) {
    let endPosition = Math.min(currentPosition + chunkSize, textLength);
    
    // Если не конец текста, пытаемся найти границу предложения
    if (endPosition < textLength) {
      // Ищем конец предложения в пределах последних 150 символов чанка
      const searchStart = Math.max(currentPosition + chunkSize - 150, currentPosition);
      const searchArea = normalizedText.slice(searchStart, endPosition + 50);
      
      // Паттерны конца предложения (русско-английские)
      const sentenceEndMatch = searchArea.match(/[.!?。！？]\s*/g);
      
      if (sentenceEndMatch) {
        // Находим позицию последнего конца предложения
        let lastMatchEnd = 0;
        let searchPos = 0;
        
        for (const match of sentenceEndMatch) {
          const matchIndex = searchArea.indexOf(match, searchPos);
          if (matchIndex !== -1) {
            lastMatchEnd = matchIndex + match.length;
            searchPos = matchIndex + 1;
          }
        }
        
        if (lastMatchEnd > 0) {
          endPosition = searchStart + lastMatchEnd;
        }
      }
    }

    // Извлекаем чанк
    let chunkContent = normalizedText.slice(currentPosition, endPosition).trim();
    
    // Пропускаем слишком маленькие чанки (кроме последнего)
    if (chunkContent.length >= minChunkSize || endPosition >= textLength) {
      chunks.push({
        content: chunkContent,
        chunkIndex,
        startOffset: currentPosition,
        endOffset: currentPosition + chunkContent.length,
      });
      chunkIndex++;
    }

    // Смещаем позицию с учетом перекрытия
    currentPosition = endPosition - overlap;
    
    // Убеждаемся, что двигаемся вперед
    if (currentPosition <= chunks[chunks.length - 1]?.startOffset) {
      currentPosition = endPosition;
    }
  }

  return chunks;
}

/**
 * Извлекает ключевые слова из текста
 * (простая реализация без ML - для семантического поиска)
 */
export function extractKeywords(text: string): string[] {
  // Останавливаем слова (русские и английские)
  const stopWords = new Set([
    // Русские
    'и', 'в', 'на', 'с', 'по', 'к', 'из', 'за', 'от', 'до', 'о', 'об', 'при',
    'что', 'как', 'это', 'то', 'не', 'но', 'а', 'или', 'для', 'так', 'же',
    'все', 'был', 'была', 'было', 'быть', 'есть', 'был', 'будет', 'может',
    'который', 'которая', 'которое', 'которые', 'тот', 'та', 'те', 'этот',
    'эта', 'эти', 'такой', 'такая', 'такое', 'такие', 'сам', 'сама', 'само',
    // Английские
    'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
    'should', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those',
    'i', 'you', 'he', 'she', 'it', 'we', 'they', 'what', 'which', 'who',
    'and', 'but', 'or', 'if', 'then', 'else', 'when', 'where', 'why', 'how',
    'of', 'to', 'in', 'for', 'on', 'with', 'at', 'by', 'from', 'as', 'into',
    'through', 'during', 'before', 'after', 'above', 'below', 'between',
  ]);

  // Токенизация: разбиваем на слова
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')  // Оставляем только буквы и цифры
    .split(/\s+/)
    .filter(word => word.length > 2 && !stopWords.has(word));

  // Подсчитываем частоту
  const frequency = new Map<string, number>();
  for (const word of words) {
    frequency.set(word, (frequency.get(word) || 0) + 1);
  }

  // Сортируем по частоте и берем топ ключевых слов
  const sortedWords = Array.from(frequency.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([word]) => word);

  return sortedWords;
}

/**
 * Вычисляет простое сходство между текстами на основе общих слов
 */
export function calculateSimilarity(text1: string, text2: string): number {
  const words1 = new Set(
    text1.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/)
  );
  const words2 = new Set(
    text2.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/)
  );

  let intersection = 0;
  for (const word of words1) {
    if (words2.has(word)) intersection++;
  }

  const union = words1.size + words2.size - intersection;
  return union > 0 ? intersection / union : 0;
}
