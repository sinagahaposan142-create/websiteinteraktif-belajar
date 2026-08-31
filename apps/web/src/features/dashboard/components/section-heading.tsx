import type { ReactNode } from "react";

interface SectionHeadingProps {
  readonly action?: ReactNode;
  readonly description?: string;
  readonly eyebrow?: string;
  readonly title: string;
}

export function SectionHeading({ action, description, eyebrow, title }: SectionHeadingProps) {
  return (
    <header className="section-heading">
      <div>
        {eyebrow ? <span className="section-heading__eyebrow">{eyebrow}</span> : null}
        <h2>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>
      {action ? <div>{action}</div> : null}
    </header>
  );
}
