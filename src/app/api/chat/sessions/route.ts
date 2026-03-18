/**
 * API для работы с сессиями чата
 * GET - получение списка сессий
 * POST - создание новой сессии
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET - получение списка сессий
export async function GET() {
  try {
    const sessions = await db.chatSession.findMany({
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: {
          select: { messages: true },
        },
      },
    });

    return NextResponse.json({
      success: true,
      sessions: sessions.map(session => ({
        id: session.id,
        title: session.title,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        messagesCount: session._count.messages,
      })),
    });
  } catch (error) {
    console.error('Error fetching sessions:', error);
    return NextResponse.json(
      { success: false, error: 'Ошибка при получении списка сессий' },
      { status: 500 }
    );
  }
}

// POST - создание новой сессии
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { title } = body;

    const session = await db.chatSession.create({
      data: {
        title: title || null,
      },
    });

    return NextResponse.json({
      success: true,
      session: {
        id: session.id,
        title: session.title,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
      },
    });
  } catch (error) {
    console.error('Error creating session:', error);
    return NextResponse.json(
      { success: false, error: 'Ошибка при создании сессии' },
      { status: 500 }
    );
  }
}
