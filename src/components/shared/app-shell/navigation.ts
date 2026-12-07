import {
  BarChart3,
  BriefcaseBusiness,
  CalendarClock,
  Columns3,
  History,
  LayoutGrid,
  MapPin,
  Megaphone,
  Settings,
  Target,
  UsersRound,
  Contact,
  type LucideIcon,
} from "lucide-react";
import { hasPermission, type PermissionKey, type PermissionSet } from "@/lib/permissions";

export type NavigationItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export const primaryNavigation: NavigationItem[] = [
  { href: "/", label: "Home", icon: LayoutGrid },
  { href: "/follow-ups", label: "Follow-ups", icon: CalendarClock },
  { href: "/leads", label: "Leads", icon: Contact },
  { href: "/pipeline", label: "Pipeline", icon: Columns3 },
  { href: "/calls", label: "Call Log", icon: History },
  { href: "/visits", label: "Visit Log", icon: MapPin },
  { href: "/projects", label: "Projects", icon: BriefcaseBusiness },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/performance", label: "Performance", icon: Target },
  { href: "/team", label: "Team", icon: UsersRound },
];

export const settingsNavigation: NavigationItem = { href: "/settings", label: "Settings", icon: Settings };

const navigationGuards: Record<string, PermissionKey> = {
  "/follow-ups": "followups:view",
  "/team": "team:view",
  "/projects": "projects:view",
  "/calls": "leads:view",
  "/visits": "visits:view",
};

export function navigationFor(permissions: PermissionSet) {
  return primaryNavigation.filter((item) => {
    const guard = navigationGuards[item.href];
    return !guard || hasPermission(permissions, guard);
  });
}

const pageTitles: Record<string, string> = {
  "/": "Dashboard",
  "/follow-ups": "Follow-ups",
  "/leads": "Leads",
  "/pipeline": "Pipeline",
  "/calls": "Call Log",
  "/visits": "Visit Log",
  "/projects": "Projects",
  "/campaigns": "Campaigns",
  "/reports": "Reports",
  "/performance": "Performance",
  "/team": "Team",
  "/settings": "Settings",
};

export function isCurrentPath(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function pageTitleFor(pathname: string) {
  const match = Object.keys(pageTitles)
    .filter((href) => isCurrentPath(pathname, href))
    .sort((a, b) => b.length - a.length)[0];

  return match ? pageTitles[match] : "Bekur";
}
