/**
 * API для работы с документами
 * POST - загрузка нового документа
 * GET - получение списка документов
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { extractTextFromFile } from '@/lib/file-processor';
import { splitTextIntoChunks, extractKeywords } from '@/lib/chunking';

// GET - получение списка документов
export async function GET() {
  try {
    const documents = await db.document.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { chunks: true },
        },
      },
    });

    return NextResponse.json({
      success: true,
      documents: documents.map(doc => ({
        id: doc.id,
        filename: doc.filename,
        fileType: doc.fileType,
        fileSize: doc.fileSize,
        chunkCount: doc.chunkCount,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
        chunksCount: doc._count.chunks,
      })),
    });
  } catch (error) {
    console.error('Error fetching documents:', error);
    return NextResponse.json(
      { success: false, error: 'Ошибка при получении списка документов' },
      { status: 500 }
    );
  }
}

// POST - загрузка нового документа
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'Файл не предоставлен' },
        { status: 400 }
      );
    }

    // Определяем тип файла
    const fileType = file.name.split('.').pop()?.toLowerCase() || '';
    
    if (!['pdf', 'txt', 'docx', 'doc'].includes(fileType)) {
      return NextResponse.json(
        { success: false, error: `Неподдерживаемый формат файла: ${fileType}` },
        { status: 400 }
      );
    }

    // Читаем содержимое файла
    const buffer = Buffer.from(await file.arrayBuffer());

    // Извлекаем текст из файла
    const extracted = await extractTextFromFile(buffer, fileType);

    if (!extracted.text.trim()) {
      return NextResponse.json(
        { success: false, error: 'Не удалось извлечь текст из файла' },
        { status: 400 }
      );
    }

    // Разбиваем текст на чанки
    const chunks = splitTextIntoChunks(extracted.text, {
      chunkSize: 800,
      overlap: 100,
      minChunkSize: 100,
    });

    // Создаем документ и чанки в транзакции
    const document = await db.$transaction(async (tx) => {
      // Создаем документ
      const doc = await tx.document.create({
        data: {
          filename: file.name,
          fileType,
          fileSize: file.size,
          content: extracted.text,
          chunkCount: chunks.length,
        },
      });

      // Создаем чанки
      await tx.chunk.createMany({
        data: chunks.map((chunk) => ({
          documentId: doc.id,
          content: chunk.content,
          chunkIndex: chunk.chunkIndex,
          startOffset: chunk.startOffset,
          endOffset: chunk.endOffset,
          keywords: JSON.stringify(extractKeywords(chunk.content)),
        })),
      });

      return doc;
    });

    return NextResponse.json({
      success: true,
      document: {
        id: document.id,
        filename: document.filename,
        fileType: document.fileType,
        fileSize: document.fileSize,
        chunkCount: document.chunkCount,
        metadata: extracted.metadata,
      },
    });
  } catch (error) {
    console.error('Error uploading document:', error);
    return NextResponse.json(
      { success: false, error: 'Ошибка при загрузке документа' },
      { status: 500 }
    );
  }
}
