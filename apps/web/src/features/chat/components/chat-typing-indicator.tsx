import React from 'react';

export interface ChatTypingIndicatorProps {
  senderName?: string | undefined;
  className?: string | undefined;
}

export const ChatTypingIndicator: React.FC<ChatTypingIndicatorProps> = ({
  senderName = 'Đối phương',
  className = '',
}) => {
  return (
    <div
      data-testid="chat-typing-indicator"
      className={`animate-in fade-in mb-2 flex items-center gap-2 px-1 duration-200 ${className}`}
    >
      <div className="bg-muted/80 dark:bg-muted/50 border-border/50 rounded-bl-xs shadow-2xs flex items-center gap-1.5 rounded-2xl border px-3 py-2">
        <span className="bg-foreground/60 h-1.5 w-1.5 animate-bounce rounded-full [animation-delay:-0.32s]" />
        <span className="bg-foreground/60 h-1.5 w-1.5 animate-bounce rounded-full [animation-delay:-0.16s]" />
        <span className="bg-foreground/60 h-1.5 w-1.5 animate-bounce rounded-full" />
      </div>
      <span className="text-muted-foreground select-none text-[11px] italic">
        {senderName} đang soạn tin nhắn...
      </span>
    </div>
  );
};
