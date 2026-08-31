"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { cn } from "./lib/cn";

export interface TabItem {
  readonly content: ReactNode;
  readonly id: string;
  readonly label: string;
}

export interface TabsProps {
  readonly className?: string;
  readonly defaultTab?: string;
  readonly label: string;
  readonly tabs: readonly TabItem[];
}

export function Tabs({ className, defaultTab, label, tabs }: TabsProps) {
  const firstTab = tabs[0]?.id ?? "";
  const initialTab = tabs.some((tab) => tab.id === defaultTab) ? (defaultTab ?? firstTab) : firstTab;
  const [activeTab, setActiveTab] = useState(initialTab);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const instanceId = useId();

  function activate(index: number) {
    const tab = tabs[index];
    if (!tab) return;
    setActiveTab(tab.id);
    buttonRefs.current[index]?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (tabs.length === 0) return;
    let nextIndex: number | undefined;
    switch (event.key) {
      case "ArrowRight":
        nextIndex = (index + 1) % tabs.length;
        break;
      case "ArrowLeft":
        nextIndex = (index - 1 + tabs.length) % tabs.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = tabs.length - 1;
        break;
    }
    if (nextIndex !== undefined) {
      event.preventDefault();
      activate(nextIndex);
    }
  }

  return (
    <div className={cn("ui-tabs", className)}>
      <div className="ui-tabs__list" role="tablist" aria-label={label}>
        {tabs.map((tab, index) => {
          const selected = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                buttonRefs.current[index] = element;
              }}
              id={`${instanceId}-${tab.id}-tab`}
              type="button"
              role="tab"
              className="ui-tabs__tab"
              aria-selected={selected}
              aria-controls={`${instanceId}-${tab.id}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={`${instanceId}-${tab.id}-panel`}
          role="tabpanel"
          className="ui-tabs__panel"
          aria-labelledby={`${instanceId}-${tab.id}-tab`}
          hidden={tab.id !== activeTab}
          tabIndex={0}
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
