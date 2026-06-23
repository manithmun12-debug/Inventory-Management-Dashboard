import { useState } from "react";
import { useAuthContext } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { trpc } from "@/lib/trpc";
import { useLocation } from "wouter";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarHeader,
  SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem,
  SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import {
  LayoutDashboard, Package, ArrowDownToLine, ArrowUpFromLine,
  SlidersHorizontal, ClipboardList, DollarSign, LogOut, ChevronDown, ChevronRight,
  ShieldCheck, Eye, Store, CalendarDays, BarChart3, Users, Factory, CalendarClock, Moon, Sun
} from "lucide-react";
import { toast } from "sonner";

const LOGO_URL = "/manus-storage/LOCSTOCFINAL-LOGOHEX_52710669.png";

type NavItem = { icon: React.ElementType; label: string; path: string; adminOnly: boolean };
type NavGroupDef = { label: string; adminOnly: boolean; items: NavItem[] };

const navGroups: NavGroupDef[] = [
  {
    label: "Overview",
    adminOnly: false,
    items: [
      { icon: LayoutDashboard, label: "Dashboard", path: "/", adminOnly: false },
    ],
  },
  {
    label: "Inventory",
    adminOnly: false,
    items: [
      { icon: Package, label: "Products", path: "/products", adminOnly: false },
      { icon: ArrowDownToLine, label: "IN Transactions", path: "/in-transactions", adminOnly: false },
      { icon: ArrowUpFromLine, label: "OUT Transactions", path: "/out-transactions", adminOnly: false },
      { icon: SlidersHorizontal, label: "Stock Adjustments", path: "/stock-adjustments", adminOnly: false },
    ],
  },
  {
    label: "Retailers",
    adminOnly: false,
    items: [
      { icon: Store, label: "Retailers", path: "/retailers", adminOnly: false },
      { icon: CalendarDays, label: "Retailer Scheduling", path: "/retailer-scheduling", adminOnly: false },
      { icon: CalendarClock, label: "Schedule Requests", path: "/schedule-requests", adminOnly: false },
    ],
  },
  {
    label: "Operations",
    adminOnly: false,
    items: [
      { icon: Factory, label: "Manufacturing Orders", path: "/manufacturing-orders", adminOnly: false },
    ],
  },
  {
    label: "Finance",
    adminOnly: true,
    items: [
      { icon: DollarSign, label: "Budget Planning", path: "/budget-planning", adminOnly: true },
      { icon: BarChart3, label: "Budget Reports", path: "/budget-reports", adminOnly: true },
    ],
  },
  {
    label: "Admin",
    adminOnly: true,
    items: [
      { icon: ClipboardList, label: "Record Tracker", path: "/record-tracker", adminOnly: true },
      { icon: Users, label: "User Management", path: "/users", adminOnly: true },
    ],
  },
];


function NavGroup({ group, location, setLocation, isCollapsed }: {
  group: NavGroupDef; location: string; setLocation: (p: string) => void; isCollapsed: boolean;
}) {
  const hasActive = group.items.some(i => location === i.path || (i.path !== "/" && location.startsWith(i.path)));
  const [open, setOpen] = useState(hasActive || group.label === "Overview" || group.label === "Inventory" || group.label === "Retailers");
  return (
    <div>
      {!isCollapsed && (
        <button
          className="flex items-center justify-between w-full px-2 py-1.5 text-[10px] font-semibold uppercase tracking-widest rounded-lg transition-colors"
          style={{ color: "rgba(255,255,255,0.35)" }}
          onClick={() => setOpen(o => !o)}
        >
          <span>{group.label}</span>
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}

        </button>
      )}
      {(open || isCollapsed) && (
        <SidebarMenu className="space-y-0.5">
          {group.items.map((item) => {
            const isActive = location === item.path || (item.path !== "/" && location.startsWith(item.path));
            return (
              <SidebarMenuItem key={item.path}>
                <SidebarMenuButton
                  isActive={isActive}
                  onClick={() => setLocation(item.path)}
                  tooltip={item.label}
                  className="h-9 gap-3 rounded-xl transition-all duration-150"
                  style={isActive
                    ? { background: "#18B7B5", color: "#fff" }
                    : { color: "rgba(255,255,255,0.65)" }
                  }
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span className="text-sm font-medium">{item.label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      )}
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <AppLayoutContent>{children}</AppLayoutContent>
    </SidebarProvider>
  );
}

function AppLayoutContent({ children }: { children: React.ReactNode }) {
  const { user, isAdmin } = useAuthContext();
  const [location, setLocation] = useLocation();
  const { state } = useSidebar();
  const isCollapsed = state === "collapsed";

  const { theme, toggleTheme, switchable } = useTheme();
  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: () => { window.location.href = "/login"; },
    onError: () => toast.error("Logout failed"),
  });

  const visibleGroups: NavGroupDef[] = navGroups.map(g => ({ ...g, items: g.items.filter(i => !i.adminOnly || isAdmin) })).filter(g => (!g.adminOnly || isAdmin) && g.items.length > 0);
  const displayName = user?.name ?? user?.username ?? "User";
  const initials = displayName.charAt(0).toUpperCase();

  return (
    <>
      {/* ── Sidebar ── */}
      <Sidebar
        collapsible="icon"
        className="border-r-0"
        style={{ background: "#081C43" }}
      >
        {/* Header: Logo */}
        <SidebarHeader
          className="h-16 flex items-center justify-between px-4 border-b"
          style={{ borderColor: "rgba(255,255,255,0.08)" }}
        >
          <div className="flex items-center gap-2 min-w-0 overflow-hidden">
            {!isCollapsed ? (
              <img
                src={LOGO_URL}
                alt="LOCSTOC"
                style={{ height: 32, width: "auto", objectFit: "contain", filter: "brightness(0) invert(1)" }}
              />
            ) : (
              <div
                className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 text-white font-bold text-sm"
                style={{ background: "#18B7B5" }}
              >
                L
              </div>
            )}
          </div>
          {!isCollapsed && (
            <SidebarTrigger className="h-7 w-7 shrink-0 text-white/50 hover:text-white hover:bg-white/10 rounded" />
          )}
        </SidebarHeader>

        {/* Nav items */}
        <SidebarContent className="py-3">

          <div className="px-2 space-y-1">
            {visibleGroups.map((group) => (
              <NavGroup key={group.label} group={group} location={location} setLocation={setLocation} isCollapsed={isCollapsed} />
            ))}
          </div>
        </SidebarContent>

        {/* Footer: User profile */}
        <SidebarFooter
          className="p-3 border-t"
          style={{ borderColor: "rgba(255,255,255,0.08)" }}
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="flex items-center gap-2.5 w-full rounded-xl px-2 py-2 transition-colors text-left focus:outline-none"
                style={{ color: "rgba(255,255,255,0.8)" }}
                onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,0.07)")}
                onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
              >
                <Avatar className="h-8 w-8 shrink-0">
                  <AvatarFallback
                    className="text-xs font-bold"
                    style={{ background: "#18B7B5", color: "#fff" }}
                  >
                    {initials}
                  </AvatarFallback>
                </Avatar>
                {!isCollapsed && (
                  <>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold truncate leading-none text-white">{displayName}</p>
                      <div className="flex items-center gap-1 mt-1">
                        {isAdmin
                          ? <ShieldCheck className="h-3 w-3" style={{ color: "#18B7B5" }} />
                          : <Eye className="h-3 w-3" style={{ color: "#94A3B8" }} />
                        }
                        <p className="text-[10px]" style={{ color: isAdmin ? "#18B7B5" : "#94A3B8" }}>
                          {isAdmin ? "Administrator" : "Viewer"}
                        </p>
                      </div>
                    </div>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" style={{ color: "rgba(255,255,255,0.4)" }} />
                  </>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="w-52 mb-1">
              <div className="px-2 py-2">
                <p className="text-sm font-semibold">{displayName}</p>
                <p className="text-xs text-muted-foreground">@{user?.username}</p>
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full mt-1"
                  style={{ background: isAdmin ? "#DFF6F5" : "#F1F5F9", color: isAdmin ? "#0F8F8D" : "#64748B" }}
                >
                  {isAdmin ? <ShieldCheck className="h-2.5 w-2.5" /> : <Eye className="h-2.5 w-2.5" />}
                  {isAdmin ? "Administrator" : "Viewer"}
                </span>
              </div>
              {switchable && toggleTheme && (
                <>
                  <DropdownMenuItem onClick={toggleTheme} className="cursor-pointer">
                    {theme === "dark" ? <Sun className="mr-2 h-4 w-4" /> : <Moon className="mr-2 h-4 w-4" />}
                    {theme === "dark" ? "Light Mode" : "Dark Mode"}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => logoutMutation.mutate()}
                className="cursor-pointer text-destructive focus:text-destructive"
              >
                <LogOut className="mr-2 h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarFooter>
      </Sidebar>

      {/* ── Main content ── */}
      <SidebarInset className="bg-[#F8FAFC]">
        {/* Mobile header */}
        <div
          className="flex items-center gap-3 h-14 px-4 border-b md:hidden sticky top-0 z-40"
          style={{ background: "#081C43", borderColor: "rgba(255,255,255,0.08)" }}
        >
          <SidebarTrigger className="text-white/70 hover:text-white" />
          <img
            src={LOGO_URL}
            alt="LOCSTOC"
            style={{ height: 24, width: "auto", filter: "brightness(0) invert(1)" }}
          />
        </div>

        <main className="flex-1 p-4 md:p-6 lg:p-8">
          {children}
        </main>
      </SidebarInset>
    </>
  );
}
