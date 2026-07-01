import { Link, useLocation } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Dumbbell,
  ClipboardList,
  BarChart3,
  Library,
  Plus,
  Settings,
  LogOut,
  ChevronsUpDown,
  Users,
  CalendarDays,
  Cloud,
  Menu,
} from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { useCoachingRoles } from "@/lib/api"

type NavItem = {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  isAction?: boolean;
  roleKey?: "coaching" | "program";
};

const baseNavItems: NavItem[] = [
  { href: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { href: "/exercises", icon: Library, label: "Exercises" },
  { href: "/templates", icon: ClipboardList, label: "Templates" },
  { href: "/workout/new", icon: Plus, label: "Workout", isAction: true },
  { href: "/coaching", icon: Users, label: "Coaching", roleKey: "coaching" },
  { href: "/program", icon: CalendarDays, label: "Program", roleKey: "program" },
  { href: "/analytics", icon: BarChart3, label: "Analytics" },
];

function useNavItems() {
  const roles = useCoachingRoles()
  return baseNavItems.filter((item) => {
    if (!item.roleKey) return true
    if (item.roleKey === "coaching") return roles.isCoach || roles.isClient
    if (item.roleKey === "program") return roles.isClient
    return true
  })
}

function getInitials(name: string | null | undefined): string {
  if (!name) return "U";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

interface AppSidebarProps {
  user: {
    name?: string | null;
    email?: string | null;
  };
  onLogout?: () => void;
}

export function AppSidebar({ user, onLogout }: AppSidebarProps) {
  const { pathname } = useLocation();
  const navItems = useNavItems();
  const { isMobile, setOpenMobile } = useSidebar();

  // On mobile the sidebar is a full-screen drawer — close it after navigating.
  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link to="/dashboard" onClick={closeOnMobile}>
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Dumbbell className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-bold text-base">Skwotty</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => {
                const isActive =
                  pathname === item.href ||
                  pathname?.startsWith(item.href + "/");
                const Icon = item.icon;

                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={item.label}
                      className={cn(
                        item.isAction &&
                          "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                      )}
                    >
                      <Link to={item.href} onClick={closeOnMobile}>
                        <Icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <div className="hidden md:flex justify-center px-2 py-1">
        </div>
        <div className="px-3 py-1 group-data-[collapsible=icon]:hidden">
          <span className="text-[10px] font-mono text-muted-foreground/60">
            v{__APP_VERSION__}
          </span>
        </div>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                >
                  <Avatar className="h-8 w-8 rounded-lg">
                    <AvatarFallback className="rounded-lg bg-primary/20 text-primary text-xs">
                      {getInitials(user.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">
                      {user.name || "User"}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {user.email}
                    </span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-lg"
                side="top"
                align="end"
                sideOffset={4}
              >
                <div className="flex items-center gap-2 px-2 py-1.5 text-left text-sm">
                  <Avatar className="h-8 w-8 rounded-lg">
                    <AvatarFallback className="rounded-lg bg-primary/20 text-primary text-xs">
                      {getInitials(user.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">
                      {user.name || "User"}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {user.email}
                    </span>
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/settings" className="cursor-pointer" onClick={closeOnMobile}>
                    <Settings className="mr-2 h-4 w-4" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/account" className="cursor-pointer" onClick={closeOnMobile}>
                    <Cloud className="mr-2 h-4 w-4" />
                    Account
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {onLogout && (
                  <DropdownMenuItem
                    onClick={() => {
                      closeOnMobile();
                      onLogout();
                    }}
                    className="cursor-pointer text-destructive focus:text-destructive"
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Log out
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

export function TopBar() {
  return (
    <header className="flex h-14 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur-md md:hidden">
      <div className="flex items-center gap-2">
        <Dumbbell className="h-6 w-6 text-primary" />
        <span className="text-lg font-bold tracking-tight">Skwotty</span>
      </div>
    </header>
  );
}

// Thumb-friendly menu trigger for mobile. Uses `position: sticky` (not fixed)
// so the button reserves its own space at the end of the scroll flow — the last
// content on the page is never hidden behind it — while still floating at the
// viewport bottom during scroll. Must render as a sibling of the scrolling
// content (outside any `overflow` ancestor) for the sticky to bind to the
// viewport. The transparent band is click-through; only the button is tappable.
export function MobileMenuFab() {
  const { setOpenMobile } = useSidebar();

  return (
    <div className="pointer-events-none sticky bottom-0 z-40 flex justify-end px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] md:hidden">
      <button
        type="button"
        onClick={() => setOpenMobile(true)}
        aria-label="Open menu"
        className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-1 ring-black/5 transition-transform active:scale-95"
      >
        <Menu className="h-6 w-6" />
      </button>
    </div>
  );
}
