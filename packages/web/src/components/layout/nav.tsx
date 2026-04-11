import { Link, useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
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
  Pause,
  Cloud,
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
  SidebarTrigger,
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
import { queryKeys, api } from "@/lib/api"
import { SyncStatus } from "@/components/sync/SyncStatus"
import { useSync } from "@/lib/sync/sync-context"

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

function useUserRoles() {
  return useQuery<{ isCoach: boolean; isClient: boolean; pendingInvites: number }>({
    queryKey: ["user", "roles"],
    queryFn: async () => {
      // Local-first: no coaching/program roles for now
      return { isCoach: false, isClient: false, pendingInvites: 0 };
    },
    staleTime: Infinity,
  });
}

function useNavItems() {
  const { data: roles } = useUserRoles();
  return baseNavItems.filter((item) => {
    if (!item.roleKey) return true;
    if (item.roleKey === "coaching")
      return roles?.isCoach || (roles?.pendingInvites ?? 0) > 0;
    if (item.roleKey === "program")
      return roles?.isClient;
    return true;
  });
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
}

export function AppSidebar({ user }: AppSidebarProps) {
  const { pathname } = useLocation();
  const navItems = useNavItems();
  const { isEnabled, disconnect } = useSync();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link to="/dashboard">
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
                      <Link to={item.href}>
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
          <SyncStatus />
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
                  <Link to="/settings" className="cursor-pointer">
                    <Settings className="mr-2 h-4 w-4" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/account" className="cursor-pointer">
                    <Cloud className="mr-2 h-4 w-4" />
                    Sync Account
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {isEnabled && (
                  <DropdownMenuItem
                    onClick={() => disconnect()}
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

export function BottomNav() {
  const { pathname } = useLocation()
  const navItems = useNavItems()

  // Check for an active (in-progress) workout
  const { data: workouts } = useQuery<{ id: string; status: string }[]>({
    queryKey: queryKeys.workouts.all,
    queryFn: () => api.workouts.list(),
    staleTime: 5_000,
    refetchOnWindowFocus: true,
    enabled: !!localStorage.getItem("skwotty_session"),
  })
  const activeWorkout = workouts?.find((w) => w.status === "in_progress")
  const isOnLivePage = pathname?.includes("/live")

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-card/95 backdrop-blur-md md:hidden">
      <div className="flex items-center justify-around px-2 py-1">
        {navItems.map((item) => {
          const isActive =
            pathname === item.href || pathname?.startsWith(item.href + "/")
          const Icon = item.icon

          if (item.isAction) {
            const showPause = !!activeWorkout && !isOnLivePage
            const actionHref = showPause
              ? `/workout/${activeWorkout!.id}/live`
              : item.href

            return (
              <Link
                key={item.href}
                to={actionHref}
                className={cn(
                  "flex min-h-[48px] min-w-[48px] flex-col items-center justify-center rounded-lg px-2 py-1 transition-colors",
                  showPause ? "text-warning" : "text-primary",
                )}
              >
                {showPause ? (
                  <Pause className="h-5 w-5" />
                ) : (
                  <Icon className="h-5 w-5" />
                )}
                <span className="mt-0.5 text-[10px] font-medium">
                  {showPause ? "Resume" : item.label}
                </span>
              </Link>
            )
          }

          return (
            <Link
              key={item.href}
              to={item.href}
              className={cn(
                "flex min-h-[48px] min-w-[48px] flex-col items-center justify-center rounded-lg px-2 py-1 transition-colors",
                isActive
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-5 w-5" />
              <span className="mt-0.5 text-[10px] font-medium">
                {item.label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

export function TopBar() {
  return (
    <header className="flex h-14 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur-md md:hidden">
      <div className="flex items-center gap-2">
        <SidebarTrigger className="-ml-1" />
        <div className="flex items-center gap-2">
          <Dumbbell className="h-6 w-6 text-primary" />
          <span className="text-lg font-bold tracking-tight">Skwotty</span>
        </div>
      </div>
      <SyncStatus />
    </header>
  );
}
