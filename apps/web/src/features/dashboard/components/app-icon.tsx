import type { SVGProps } from "react";

export type AppIconName =
  | "activity"
  | "award"
  | "book"
  | "calendar"
  | "chart"
  | "check"
  | "chevron"
  | "class"
  | "clock"
  | "dashboard"
  | "family"
  | "fire"
  | "gear"
  | "level"
  | "menu"
  | "quiz"
  | "school"
  | "search"
  | "student"
  | "teacher"
  | "users";

const paths: Record<AppIconName, readonly string[]> = {
  activity: ["M4 12h3l2-6 4 12 2-6h5"],
  award: ["M12 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z", "m9 14-1 7 4-2 4 2-1-7"],
  book: ["M4 5.5A2.5 2.5 0 0 1 6.5 3H11v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z", "M20 5.5A2.5 2.5 0 0 0 17.5 3H13v16h4.5a2.5 2.5 0 0 1 2.5 2.5v-16Z"],
  calendar: ["M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z", "M8 2v4M16 2v4M3 9h18"],
  chart: ["M4 20V10M10 20V4M16 20v-7M22 20H2"],
  check: ["m5 12 4 4L19 6"],
  chevron: ["m9 18 6-6-6-6"],
  class: ["M4 5h16v11H4z", "M8 21h8M12 16v5"],
  clock: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M12 7v5l3 2"],
  dashboard: ["M4 4h6v6H4zM14 4h6v10h-6zM4 14h6v6H4zM14 18h6v2h-6z"],
  family: ["M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM16 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z", "M3 20a5 5 0 0 1 10 0M13 20a4 4 0 0 1 8 0"],
  fire: ["M12 22c4 0 7-3 7-7 0-3-2-5-4-7 0 3-2 4-3 4 1-5-2-8-4-10 0 4-3 6-3 10 0 4 3 7 7 7Z"],
  gear: ["M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z", "M19 13.5v-3l-2-.7-.8-1.8.9-1.9-2.2-2.2-1.9.9-1.8-.8-.7-2h-3l-.7 2-1.8.8-1.9-.9L3 6l.9 1.9-.8 1.8-2 .7v3l2 .7.8 1.8-.9 1.9L5.1 20l1.9-.9 1.8.8.7 2h3l.7-2 1.8-.8 1.9.9 2.2-2.2-.9-1.9.8-1.8 2-.7Z"],
  level: ["m12 3 3 6 6 .9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.9 9 9Z"],
  menu: ["M4 7h16M4 12h16M4 17h16"],
  quiz: ["M5 3h14v18H5z", "M9 8h6M9 12h6M9 16h3"],
  school: ["m3 10 9-6 9 6-9 6Z", "M6 13v6h12v-6"],
  search: ["M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.3-4.3"],
  student: ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0"],
  teacher: ["M5 4h14v11H5z", "M8 20h8M12 15v5M9 9l2 2 4-4"],
  users: ["M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21a7 7 0 0 1 14 0", "M16 5a3 3 0 0 1 0 6M18 14a6 6 0 0 1 4 6"],
};

export interface AppIconProps extends SVGProps<SVGSVGElement> {
  readonly name: AppIconName;
}

export function AppIcon({ name, ...props }: AppIconProps) {
  return (
    <svg
      {...props}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name].map((path) => <path key={path} d={path} />)}
    </svg>
  );
}
