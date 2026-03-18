/**
 * Модуль извлечения текста из различных форматов файлов
 * Поддержка: PDF, TXT, DOCX
 */

import { execSync } from 'child_process';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

export interface ExtractedContent {
  text: string;
  metadata: {
    pageCount?: number;
    wordCount: number;
    charCount: number;
  };
}

/**
 * Извлекает текст из PDF файла с помощью pdftotext
 */
export async function extractFromPDF(buffer: Buffer): Promise<ExtractedContent> {
  const tempPath = join(tmpdir(), `pdf-${Date.now()}.pdf`);
  const outputPath = join(tmpdir(), `pdf-${Date.now()}.txt`);

  try {
    // Сохраняем буфер во временный файл
    writeFileSync(tempPath, buffer);

    // Извлекаем текст с помощью pdftotext
    execSync(`pdftotext -layout "${tempPath}" "${outputPath}"`, {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    // Читаем извлеченный текст
    const text = readFileSync(outputPath, 'utf-8');
    
    // Подсчитываем примерное количество страниц
    const pageCount = await getPDFPageCount(tempPath);

    return {
      text: cleanText(text),
      metadata: {
        pageCount,
        wordCount: countWords(text),
        charCount: text.length,
      },
    };
  } finally {
    // Удаляем временные файлы
    if (existsSync(tempPath)) unlinkSync(tempPath);
    if (existsSync(outputPath)) unlinkSync(outputPath);
  }
}

/**
 * Извлекает текст из TXT файла
 */
export async function extractFromTXT(buffer: Buffer): Promise<ExtractedContent> {
  const text = buffer.toString('utf-8');

  return {
    text: cleanText(text),
    metadata: {
      wordCount: countWords(text),
      charCount: text.length,
    },
  };
}

/**
 * Извлекает текст из DOCX файла с помощью pandoc
 */
export async function extractFromDOCX(buffer: Buffer): Promise<ExtractedContent> {
  const tempPath = join(tmpdir(), `docx-${Date.now()}.docx`);
  const outputPath = join(tmpdir(), `docx-${Date.now()}.txt`);

  try {
    // Сохраняем буфер во временный файл
    writeFileSync(tempPath, buffer);

    // Извлекаем текст с помощью pandoc
    execSync(`pandoc "${tempPath}" -t plain -o "${outputPath}"`, {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    // Читаем извлеченный текст
    const text = readFileSync(outputPath, 'utf-8');

    return {
      text: cleanText(text),
      metadata: {
        wordCount: countWords(text),
        charCount: text.length,
      },
    };
  } finally {
    // Удаляем временные файлы
    if (existsSync(tempPath)) unlinkSync(tempPath);
    if (existsSync(outputPath)) unlinkSync(outputPath);
  }
}

/**
 * Определяет тип файла и извлекает текст
 */
export async function extractTextFromFile(
  buffer: Buffer,
  fileType: string
): Promise<ExtractedContent> {
  const type = fileType.toLowerCase();

  switch (type) {
    case 'pdf':
      return extractFromPDF(buffer);
    case 'txt':
      return extractFromTXT(buffer);
    case 'docx':
    case 'doc':
      return extractFromDOCX(buffer);
    default:
      throw new Error(`Неподдерживаемый формат файла: ${fileType}`);
  }
}

/**
 * Очищает текст от лишних пробелов и переносов
 */
function cleanText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')           // Нормализуем переносы
    .replace(/\n{3,}/g, '\n\n')       // Убираем лишние пустые строки
    .replace(/[ \t]{2,}/g, ' ')       // Убираем лишние пробелы
    .replace(/^\s+|\s+$/gm, '')       // Убираем пробелы в начале/конце строк
    .trim();
}

/**
 * Подсчитывает количество слов (русских и английских)
 */
function countWords(text: string): number {
  const words = text.match(/[\p{L}\p{N}]+/gu) || [];
  return words.length;
}

/**
 * Получает количество страниц PDF
 */
async function getPDFPageCount(pdfPath: string): Promise<number> {
  try {
    const output = execSync(`pdfinfo "${pdfPath}"`, {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    
    const match = output.match(/Pages:\s+(\d+)/);
    return match ? parseInt(match[1], 10) : 1;
  } catch {
    return 1;
  }
}
