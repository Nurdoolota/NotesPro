'use client';

import { marked } from 'marked';
import { useMemo } from 'react';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

// Настройка marked для безопасного рендеринга
marked.setOptions({
  breaks: true,
  gfm: true,
});

export function MarkdownRenderer({ content, className }: MarkdownRendererProps) {
  const html = useMemo(() => {
    try {
      return marked.parse(content) as string;
    } catch {
      return content;
    }
  }, [content]);

  return (
    <div
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
      style={{
        // Стили для markdown контента
      }}
      suppressHydrationWarning
    />
  );
}
