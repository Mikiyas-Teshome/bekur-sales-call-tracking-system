"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { BriefcaseBusiness, CalendarClock, History, MapPin, Megaphone, Phone, PhoneCall, UserRoundPlus } from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { themeOptions } from "@/components/shared/theme-toggle";
import { useRolePreview } from "@/components/shared/role-preview";
import { hasPermission } from "@/lib/permissions";
import { useLauncher } from "./launcher-context";
import { navigationFor, settingsNavigation } from "./navigation";

const itemClass = "h-11 gap-3 px-3 [&_svg:not([class*='size-'])]:size-[18px]";

type SearchItem = { code: string; title: string; subtitle: string; href: string };
type SearchResults = { leads: SearchItem[]; campaigns: SearchItem[]; projects: SearchItem[] };

export function CommandLauncher() {
  const { open, setOpen } = useLauncher();
  const router = useRouter();
  const { setTheme } = useTheme();
  const { effectivePermissions } = useRolePreview();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults>({ leads: [], campaigns: [], projects: [] });

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal });
        if (res.ok) {
          const data = (await res.json()) as SearchResults;
          setResults(data);
        }
      } catch {
        // ignore abort
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const run = (action: () => void) => {
    setOpen(false);
    action();
  };

  const canAudit = hasPermission(effectivePermissions, "audit:view");

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setQuery("");
          setResults({ leads: [], campaigns: [], projects: [] });
        }
      }}
      title="Search"
      description="Jump to a page, a lead, a campaign, or an action."
      className="rounded-3xl! sm:max-w-xl"
    >
      <Command className="rounded-3xl" shouldFilter={query.trim().length < 2}>
        <CommandInput value={query} onValueChange={setQuery} placeholder="Search leads, phone numbers, campaigns, or pages…" />
        <CommandList className="max-h-[60dvh] p-1.5">
          <CommandEmpty>Nothing matches that yet.</CommandEmpty>
          <CommandGroup heading="Quick Actions">
            <CommandItem className={itemClass} onSelect={() => run(() => router.push("/follow-ups"))}>
              <CalendarClock /> Open Follow-up Queue
            </CommandItem>
            <CommandItem className={itemClass} onSelect={() => run(() => router.push("/leads"))}>
              <UserRoundPlus /> Add or browse leads
            </CommandItem>
            <CommandItem className={itemClass} onSelect={() => run(() => router.push("/calls"))}>
              <PhoneCall /> View call log
            </CommandItem>
            {hasPermission(effectivePermissions, "visits:view") ? (
              <CommandItem className={itemClass} onSelect={() => run(() => router.push("/visits"))}>
                <MapPin /> Log or view field visits
              </CommandItem>
            ) : null}
            {canAudit ? (
              <CommandItem className={itemClass} onSelect={() => run(() => router.push("/team/audit"))}>
                <History /> Audit Log & Recycle Bin
              </CommandItem>
            ) : null}
          </CommandGroup>

          {results.leads.length > 0 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Leads">
                {results.leads.map((lead) => (
                  <CommandItem key={lead.code} value={`${lead.title} ${lead.subtitle} ${lead.code}`} className={itemClass} onSelect={() => run(() => router.push(lead.href))}>
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-bold text-primary">
                      {lead.title.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate font-semibold">{lead.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{lead.subtitle}</span>
                    </span>
                    <Phone className="text-muted-foreground" />
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          ) : null}

          {results.campaigns.length > 0 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Campaigns">
                {results.campaigns.map((camp) => (
                  <CommandItem key={camp.code} value={`${camp.title} ${camp.code}`} className={itemClass} onSelect={() => run(() => router.push(camp.href))}>
                    <Megaphone /> {camp.title} <span className="ml-auto text-xs text-muted-foreground">{camp.subtitle}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          ) : null}

          {results.projects.length > 0 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Projects">
                {results.projects.map((proj) => (
                  <CommandItem key={proj.code} value={`${proj.title} ${proj.code}`} className={itemClass} onSelect={() => run(() => router.push(proj.href))}>
                    <BriefcaseBusiness /> {proj.title} <span className="ml-auto text-xs text-muted-foreground">{proj.subtitle}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          ) : null}

          <CommandSeparator />
          <CommandGroup heading="Pages">
            {[...navigationFor(effectivePermissions), settingsNavigation].map(({ href, label, icon: Icon }) => (
              <CommandItem key={href} value={`page ${label}`} className={itemClass} onSelect={() => run(() => router.push(href))}>
                <Icon /> {label}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Theme">
            {themeOptions.map(({ value, label, icon: Icon }) => (
              <CommandItem key={value} value={`theme ${label}`} className={itemClass} onSelect={() => run(() => setTheme(value))}>
                <Icon /> {label} theme
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
