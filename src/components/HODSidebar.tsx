import { Users, BookOpen, Calendar, ClipboardList, Megaphone, ArrowLeftRight, User, GraduationCap } from "lucide-react";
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
  { title: "Dashboard", url: "/hod", icon: GraduationCap },
  { title: "Personal Data", url: "/hod/profile", icon: User },
  { title: "Manage Faculty", url: "/hod/faculty/features", icon: Users },
  { title: "Student Details & Records", url: "/hod/students/features", icon: Users },
  { title: "List of Subjects", url: "/hod/subjects", icon: BookOpen },
  { title: "Manage Timetable", url: "/hod/timetable", icon: Calendar },
  { title: "Manage Tasks", url: "/hod/tasks", icon: ClipboardList },
  { title: "Manage Alterations", url: "/hod/alterations", icon: ArrowLeftRight },
  { title: "Announcements", url: "/hod/announcements", icon: Megaphone },
];

export function HODSidebar() {
  const { state } = useSidebar();
  const isCollapsed = state === "collapsed";

  return (
    <Sidebar collapsible="icon">
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>HOD Menu</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild tooltip={item.title}>
                    <NavLink
                      to={item.url}
                      end={item.url === "/hod"}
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
