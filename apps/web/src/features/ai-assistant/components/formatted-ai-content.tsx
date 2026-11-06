import React from 'react';

interface FormattedAiContentProps {
  content: string;
  className?: string;
}

function renderInline(text: string): React.ReactNode[] {
  // Matches **bold**, *italic*, `code`, and [link](url)
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  const tokens: React.ReactNode[] = [];

  let lastIndex = 0;
  let match: RegExpExecArray | null = regex.exec(text);
  let keyCounter = 0;

  while (match !== null) {
    const matchIndex = match.index;
    if (matchIndex > lastIndex) {
      tokens.push(text.slice(lastIndex, matchIndex));
    }

    const token = match[0];
    const key = 'tok-' + keyCounter.toString();
    keyCounter += 1;

    if (token.startsWith('**') && token.endsWith('**')) {
      const inner = token.slice(2, -2);
      tokens.push(
        <strong key={key} className="text-foreground font-semibold">
          {inner}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      const inner = token.slice(1, -1);
      tokens.push(
        <em key={key} className="text-muted-foreground italic">
          {inner}
        </em>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      const inner = token.slice(1, -1);
      tokens.push(
        <code
          key={key}
          className="bg-muted text-foreground rounded px-1.5 py-0.5 font-mono text-[11px]"
        >
          {inner}
        </code>,
      );
    } else if (token.startsWith('[') && token.includes('](') && token.endsWith(')')) {
      const closeBracket = token.indexOf('](');
      const label = token.slice(1, closeBracket);
      const url = token.slice(closeBracket + 2, -1);
      tokens.push(
        <a
          key={key}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary hover:text-primary/80 inline-flex items-center gap-0.5 font-medium underline"
        >
          {label}
        </a>,
      );
    } else {
      tokens.push(token);
    }

    lastIndex = regex.lastIndex;
    match = regex.exec(text);
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

interface BlockItem {
  id: string;
  type: 'empty' | 'h1' | 'h2' | 'h3' | 'h4' | 'li' | 'ol' | 'hr' | 'p';
  text: string;
  orderNumber?: string;
}

export function FormattedAiContent({ content, className }: FormattedAiContentProps) {
  const lines = content.split('\n');
  const blocks: BlockItem[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i] ?? '';
    const trimmed = rawLine.trim();
    const id = 'b-' + i.toString() + '-' + trimmed.slice(0, 10);

    if (!trimmed) {
      blocks.push({ id, type: 'empty', text: '' });
      continue;
    }

    if (trimmed.startsWith('#### ')) {
      blocks.push({ id, type: 'h4', text: trimmed.slice(5).trim() });
    } else if (trimmed.startsWith('### ')) {
      blocks.push({ id, type: 'h3', text: trimmed.slice(4).trim() });
    } else if (trimmed.startsWith('## ')) {
      blocks.push({ id, type: 'h2', text: trimmed.slice(3).trim() });
    } else if (trimmed.startsWith('# ')) {
      blocks.push({ id, type: 'h1', text: trimmed.slice(2).trim() });
    } else if (trimmed === '---' || trimmed === '***') {
      blocks.push({ id, type: 'hr', text: '' });
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('+ ')) {
      blocks.push({ id, type: 'li', text: trimmed.slice(2).trim() });
    } else {
      // Check for numbered list like 1. item
      const numMatch = /^(\d+)\.\s+(.*)$/.exec(trimmed);
      if (numMatch?.[1] && numMatch[2]) {
        blocks.push({
          id,
          type: 'ol',
          orderNumber: numMatch[1],
          text: numMatch[2].trim(),
        });
      } else {
        blocks.push({ id, type: 'p', text: trimmed });
      }
    }
  }

  return (
    <div className={className ?? 'text-foreground/90 space-y-1 text-xs leading-relaxed'}>
      {blocks.map((block) => {
        if (block.type === 'empty') {
          return <div key={block.id} className="h-1.5" />;
        }

        if (block.type === 'h1' || block.type === 'h2') {
          return (
            <h3 key={block.id} className="text-foreground mb-1 mt-2.5 text-xs font-bold">
              {renderInline(block.text)}
            </h3>
          );
        }

        if (block.type === 'h3') {
          return (
            <h4
              key={block.id}
              className="text-foreground mb-0.5 mt-2 text-xs font-bold tracking-wide"
            >
              {renderInline(block.text)}
            </h4>
          );
        }

        if (block.type === 'h4') {
          return (
            <h5 key={block.id} className="text-foreground mb-0.5 mt-1.5 text-xs font-semibold">
              {renderInline(block.text)}
            </h5>
          );
        }

        if (block.type === 'li') {
          return (
            <div key={block.id} className="my-0.5 ml-2 flex items-start gap-1.5">
              <span className="text-primary select-none font-bold">•</span>
              <div className="min-w-0 flex-1">{renderInline(block.text)}</div>
            </div>
          );
        }

        if (block.type === 'ol') {
          return (
            <div key={block.id} className="my-0.5 ml-2 flex items-start gap-1.5">
              <span className="text-primary select-none text-[11px] font-semibold">
                {block.orderNumber}.
              </span>
              <div className="min-w-0 flex-1">{renderInline(block.text)}</div>
            </div>
          );
        }

        if (block.type === 'hr') {
          return <hr key={block.id} className="border-border/50 my-2" />;
        }

        return (
          <p key={block.id} className="my-0.5">
            {renderInline(block.text)}
          </p>
        );
      })}
    </div>
  );
}
