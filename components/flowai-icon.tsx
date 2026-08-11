import type { ReactNode } from "react";

export type IconName =
  | "dashboard"
  | "chat"
  | "document"
  | "agent"
  | "automation"
  | "settings"
  | "arrow"
  | "sparkles"
  | "plus"
  | "chevron";

type IconProps = {
  name: IconName;
  className?: string;
};

export function FlowAiIcon({ name, className = "" }: IconProps) {
  const commonProps = {
    fill: "none",
    stroke: "currentColor",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    strokeWidth: 1.8,
  };

  const paths: Record<IconName, ReactNode> = {
    dashboard: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    chat: <><path d="M20 11.5a7.5 7.5 0 0 1-8 7.48 8.4 8.4 0 0 1-3.48-.76L4 20l1.31-3.76A7.42 7.42 0 0 1 4 12a8 8 0 0 1 16-.5Z" /><path d="M8.5 12h.01M12 12h.01M15.5 12h.01" strokeWidth="2.8" /></>,
    document: <><path d="M14 2.75H6.5A2.5 2.5 0 0 0 4 5.25v13.5a2.5 2.5 0 0 0 2.5 2.5h11a2.5 2.5 0 0 0 2.5-2.5V8.75L14 2.75Z" /><path d="M14 2.75v6h6M8 13h8M8 16.5h5" /></>,
    agent: <><circle cx="12" cy="8" r="3.25" /><path d="M5 20.5c.55-3.2 3.18-5.25 7-5.25s6.45 2.05 7 5.25M4 4v3M2.5 5.5h3M20 4v3M18.5 5.5h3" /></>,
    automation: <><path d="m13.5 2-9 11h6l-1 9 9-12h-6l1-8Z" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06-2.33 2.33-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V20.5h-3.3v-.17a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06-2.33-2.33.06-.06A1.65 1.65 0 0 0 6.46 15a1.65 1.65 0 0 0-1.51-1H4.8v-3.3h.15a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06L8.4 5.49l.06.06a1.65 1.65 0 0 0 1.82.33 1.65 1.65 0 0 0 1-1.51V4.2h3.3v.17a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06 2.33 2.33-.06.06a1.65 1.65 0 0 0-.33 1.82 1.65 1.65 0 0 0 1.51 1h.15V14h-.15a1.65 1.65 0 0 0-1.51 1Z" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    sparkles: <><path d="m12 2 1.65 5.35L19 9l-5.35 1.65L12 16l-1.65-5.35L5 9l5.35-1.65L12 2ZM19 15l.75 2.25L22 18l-2.25.75L19 21l-.75-2.25L16 18l2.25-.75L19 15ZM5 16l.55 1.45L7 18l-1.45.55L5 20l-.55-1.45L3 18l1.45-.55L5 16Z" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
  };

  return <svg aria-hidden="true" className={className} viewBox="0 0 24 24" {...commonProps}>{paths[name]}</svg>;
}
