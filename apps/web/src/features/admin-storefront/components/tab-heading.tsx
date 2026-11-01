import type { ReactNode } from 'react';

export interface TabHeadingProps {
  title: string;
  description: string;
  action?: ReactNode;
}

/** The title, line of description and primary action every tab opens with in Figma. */
export function TabHeading({ title, description, action }: TabHeadingProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1">
        <h2 className="text-foreground text-heading font-semibold">{title}</h2>
        <p className="text-muted-foreground text-body">{description}</p>
      </div>
      {action}
    </div>
  );
}
