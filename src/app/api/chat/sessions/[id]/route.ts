/**
 * API для работы с отдельной сессией чата
 * GET - получение истории сообщений
 * DELETE - удаление сессии
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET - получение истории сообщений сессии
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const session = await db.chatSession.findUnique({
      where: { id },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!session) {
      return NextResponse.json(
        { success: false, error: 'Сессия не найдена' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      session: {
        id: session.id,
        title: session.title,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        messages: session.messages.map(msg => ({
          id: msg.id,
          role: msg.role,
          content: msg.content,
          sources: msg.sources ? JSON.parse(msg.sources) : null,
          createdAt: msg.createdAt,
        })),
      },
    });
  } catch (error) {
    console.error('Error fetching session:', error);
    return NextResponse.json(
      { success: false, error: 'Ошибка при получении сессии' },
      { status: 500 }
    );
  }
}

// DELETE - удаление сессии
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const session = await db.chatSession.findUnique({
      where: { id },
    });

    if (!session) {
      return NextResponse.json(
        { success: false, error: 'Сессия не найдена' },
        { status: 404 }
      );
    }

    await db.chatSession.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: 'Сессия успешно удалена',
    });
  } catch (error) {
    console.error('Error deleting session:', error);
    return NextResponse.json(
      { success: false, error: 'Ошибка при удалении сессии' },
      { status: 500 }
    );
  }
}
