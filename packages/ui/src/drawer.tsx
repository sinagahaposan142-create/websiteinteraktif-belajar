"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

import { Button } from "./button";
import { cn } from "./lib/cn";

export interface DrawerProps {
  readonly children: ReactNode;
  readonly onOpenChange: (open: boolean) => void;
  readonly open: boolean;
  readonly side?: "left" | "right";
  readonly title: string;
}

export function Drawer({ children, onOpenChange, open, side = "left", title }: DrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={cn("ui-drawer", `ui-drawer--${side}`)}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onOpenChange(false);
      }}
      onClose={() => onOpenChange(false)}
      onClick={(event) => {
        if (event.target === event.currentTarget) onOpenChange(false);
      }}
    >
      <div className="ui-drawer__surface">
        <div className="ui-drawer__header">
          <h2 id={titleId}>{title}</h2>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Tutup panel"
            onClick={() => onOpenChange(false)}
          >
            ×
          </Button>
        </div>
        <div className="ui-drawer__body">{children}</div>
      </div>
    </dialog>
  );
}
