/**
 * API для работы с отдельным документом
 * DELETE - удаление документа
 * GET - получение деталей документа
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET - получение деталей документа
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const document = await db.document.findUnique({
      where: { id },
      include: {
        chunks: {
          select: {
            id: true,
            chunkIndex: true,
            content: true,
            keywords: true,
          },
          orderBy: { chunkIndex: 'asc' },
        },
      },
    });

    if (!document) {
      return NextResponse.json(
        { success: false, error: 'Документ не найден' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      document: {
        id: document.id,
        filename: document.filename,
        fileType: document.fileType,
        fileSize: document.fileSize,
        chunkCount: document.chunkCount,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
        chunks: document.chunks.map(chunk => ({
          id: chunk.id,
          chunkIndex: chunk.chunkIndex,
          content: chunk.content,
          keywords: chunk.keywords ? JSON.parse(chunk.keywords) : [],
        })),
      },
    });
  } catch (error) {
    console.error('Error fetching document:', error);
    return NextResponse.json(
      { success: false, error: 'Ошибка при получении документа' },
      { status: 500 }
    );
  }
}

// DELETE - удаление документа
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Проверяем существование документа
    const document = await db.document.findUnique({
      where: { id },
    });

    if (!document) {
      return NextResponse.json(
        { success: false, error: 'Документ не найден' },
        { status: 404 }
      );
    }

    // Удаляем документ (каскадно удалятся чанки)
    await db.document.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: 'Документ успешно удален',
    });
  } catch (error) {
    console.error('Error deleting document:', error);
    return NextResponse.json(
      { success: false, error: 'Ошибка при удалении документа' },
      { status: 500 }
    );
  }
}
