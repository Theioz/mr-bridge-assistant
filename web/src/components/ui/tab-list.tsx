"use client";

import type { CSSProperties, KeyboardEvent, ReactNode } from "react";

interface TabListProps<T extends string> {
  /** What the tabs switch, for screen readers: "Inventory view". */
  label: string;
  tabs: readonly { key: T; label: ReactNode }[];
  value: T;
  onChange: (key: T) => void;
  className?: string;
  style?: CSSProperties;
  tabClassName?: string;
  tabStyle?: (active: boolean) => CSSProperties;
}

/**
 * The one tab bar: roles, a single tab stop, and arrow keys, Home and End to move along it. It has
 * no look of its own; each page passes its styles. For links between pages use a <nav> with
 * aria-current, as Settings does.
 */
export function TabList<T extends string>({
  label,
  tabs,
  value,
  onChange,
  className,
  style,
  tabClassName,
  tabStyle,
}: TabListProps<T>) {
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const at = tabs.findIndex((t) => t.key === value);
    const last = tabs.length - 1;
    const to = {
      ArrowRight: at === last ? 0 : at + 1,
      ArrowLeft: at <= 0 ? last : at - 1,
      Home: 0,
      End: last,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[to].focus();
    onChange(tabs[to].key);
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      className={className}
      style={style}
      onKeyDown={onKeyDown}
    >
      {tabs.map((t) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.key)}
            className={tabClassName}
            style={tabStyle?.(active)}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
