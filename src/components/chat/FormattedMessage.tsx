import React from 'react';

interface FormattedMessageProps {
  text: string;
  isUser?: boolean;
}

export function renderInlineMarkdown(text: string): React.ReactNode {
  // Split bold (**...**)
  const parts = text.split(/(\*\*[^*]+?\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      const inner = part.slice(2, -2);
      return (
        <strong key={index} className="font-semibold text-zinc-900 dark:text-zinc-100">
          {inner}
        </strong>
      );
    }
    // Single asterisk italic (*...*)
    const italicParts = part.split(/(\*[^*]+?\*)/g);
    if (italicParts.length > 1) {
      return italicParts.map((sub, sIdx) => {
        if (sub.startsWith('*') && sub.endsWith('*')) {
          return (
            <em key={`${index}-${sIdx}`} className="italic">
              {sub.slice(1, -1)}
            </em>
          );
        }
        return sub;
      });
    }
    return part;
  });
}

export interface MarkdownBlock {
  type: 'heading' | 'list' | 'paragraph';
  content: string | string[];
}

export function parseMarkdownBlocks(rawText: string): MarkdownBlock[] {
  const lines = rawText.split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];
  let currentList: string[] = [];

  const flushList = () => {
    if (currentList.length > 0) {
      blocks.push({ type: 'list', content: [...currentList] });
      currentList = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      flushList();
      continue;
    }

    // List item (* or - or numbered like 1. or bullet •)
    const listMatch = line.match(/^[\s\t]*(\*|-|•|\d+[.)])\s+(.+)$/);
    if (listMatch) {
      currentList.push(listMatch[2]);
      continue;
    }

    flushList();

    if (line.startsWith('### ')) {
      blocks.push({ type: 'heading', content: line.slice(4).trim() });
    } else if (line.startsWith('## ')) {
      blocks.push({ type: 'heading', content: line.slice(3).trim() });
    } else if (line.startsWith('# ')) {
      blocks.push({ type: 'heading', content: line.slice(2).trim() });
    } else {
      blocks.push({ type: 'paragraph', content: line });
    }
  }

  flushList();
  return blocks;
}

export function FormattedMessage({ text, isUser = false }: FormattedMessageProps) {
  if (isUser) {
    return <span className="whitespace-pre-wrap">{text}</span>;
  }

  const blocks = parseMarkdownBlocks(text);

  return (
    <div className="space-y-3 text-zinc-800 dark:text-zinc-200">
      {blocks.map((block, bIdx) => {
        if (block.type === 'heading') {
          return (
            <h4
              key={bIdx}
              className="font-display font-semibold text-sm text-zinc-950 dark:text-white pt-1 tracking-tight"
            >
              {renderInlineMarkdown(block.content as string)}
            </h4>
          );
        }

        if (block.type === 'list' && Array.isArray(block.content)) {
          return (
            <ul key={bIdx} className="space-y-2.5 my-1.5 pl-0.5">
              {block.content.map((item, iIdx) => (
                <li
                  key={iIdx}
                  className="flex items-start gap-2.5 text-xs sm:text-[13px] leading-relaxed"
                >
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[#B5E48C] mt-2 shrink-0 shadow-[0_0_6px_rgba(181,228,140,0.8)]"
                  />
                  <div className="flex-1 min-w-0">
                    {renderInlineMarkdown(item)}
                  </div>
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={bIdx} className="text-xs sm:text-[13px] leading-relaxed">
            {renderInlineMarkdown(block.content as string)}
          </p>
        );
      })}
    </div>
  );
}
