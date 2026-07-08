import { Building2, Users, BookOpen, Calendar, ClipboardList, GraduationCap, Megaphone, ArrowLeftRight } from "lucide-react";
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
  { title: "Dashboard", url: "/admin", icon: GraduationCap },
  { title: "Manage Departments", url: "/admin/departments", icon: Building2 },
  { title: "Manage Faculty", url: "/admin/faculty", icon: Users },
  { title: "Manage HOD", url: "/admin/hod", icon: Users },
  { title: "Student Details & Records", url: "/admin/students", icon: Users },
  { title: "List of Subjects", url: "/admin/subjects", icon: BookOpen },
  { title: "Manage Timetable", url: "/admin/timetable", icon: Calendar },
  { title: "Manage Tasks", url: "/admin/tasks", icon: ClipboardList },
  { title: "Manage Alterations", url: "/admin/alterations", icon: ArrowLeftRight },
  { title: "Announcements", url: "/admin/announcements", icon: Megaphone },
];

export function AdminSidebar() {
  const { state } = useSidebar();
  const isCollapsed = state === "collapsed";

  return (
    <Sidebar collapsible="icon">
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Admin Menu</SidebarGroupLabel>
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
