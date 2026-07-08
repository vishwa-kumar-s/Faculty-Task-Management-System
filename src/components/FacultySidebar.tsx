import { User, Users, ClipboardList, RefreshCw, Calendar, UserCheck, MapPinCheck, CalendarDays } from "lucide-react";
import { NavLink } from "react-router-dom";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const menuItems = [
  { title: "Dashboard", url: "/faculty", icon: Calendar },
  { title: "Personal Data", url: "/faculty/profile", icon: User },
  { title: "Student Details & Records", url: "/faculty/students", icon: Users },
  { title: "Mark Class Attendance", url: "/faculty/class-attendance", icon: MapPinCheck },
  { title: "Mark Student Attendance", url: "/faculty/attendance", icon: UserCheck },
  { title: "Tasks", url: "/faculty/tasks", icon: ClipboardList },
  { title: "View Timetable", url: "/faculty/timetable", icon: CalendarDays },
  { title: "Alterations", url: "/faculty/alteration", icon: RefreshCw },
];

export function FacultySidebar() {
  const { state } = useSidebar();
  const isCollapsed = state === "collapsed";

  return (
    <Sidebar collapsible="icon">
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Faculty Menu</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild tooltip={item.title}>
                    <NavLink
                      to={item.url}
                      end
                      className={({ isActive }) =>
                        isActive
                          ? "bg-accent text-accent-foreground"
                          : "hover:bg-accent/50"
                      }
                    >
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
