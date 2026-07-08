import { LogOut, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SidebarTrigger } from "@/components/ui/sidebar";
import collegeLogo from "@/assets/college-logo.png";
import { useNavigate, useLocation } from "react-router-dom";
import { NotificationBell } from "@/components/NotificationBell";
import { supabase } from "@/integrations/supabase/client";
import { useState, useEffect } from "react";

interface AppHeaderProps {
  showSidebarTrigger?: boolean;
  userName?: string;
  userRole?: string;
  profilePhotoUrl?: string;
  onSignOut?: () => void;
  showAvatar?: boolean;
  showBackButton?: boolean;
  onProfileClick?: () => void;
  onBackClick?: () => void;
}

export function AppHeader({
  showSidebarTrigger = false,
  userName,
  userRole,
  profilePhotoUrl,
  onSignOut,
  showAvatar = true,
  showBackButton = false,
  onProfileClick,
  onBackClick,
}: AppHeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [userId, setUserId] = useState<string>("");
  const [userDepartmentId, setUserDepartmentId] = useState<string | null>(null);

  useEffect(() => {
    const getUser = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        setUserId(session.user.id);
        
        // Fetch user's department ID
        const { data: profile } = await supabase
          .from('profiles')
          .select('department_id')
          .eq('id', session.user.id)
          .single();
        
        if (profile?.department_id) {
          setUserDepartmentId(profile.department_id);
        }
      }
    };
    getUser();
  }, []);

  const handleBack = () => {
    // If custom onBackClick is provided, use it
    if (onBackClick) {
      onBackClick();
      return;
    }
    
    const path = location.pathname;
    
    // Define navigation hierarchy for department-based routes
    // Pattern: /admin/faculty/department/:id/feature -> /admin/faculty/department/:id -> /admin/faculty
    // Pattern: /admin/students/department/:id/feature -> /admin/students/department/:id -> /admin/students
    // Pattern: /admin/hod/department/:id/feature -> /admin/hod/department/:id -> /admin/hod
    // Pattern: /admin/timetable/:id -> /admin/timetable

    // Handle faculty department routes
    const facultyDeptFeatureMatch = path.match(/^\/admin\/faculty\/department\/([^/]+)\/(details|attendance|credentials)$/);
    if (facultyDeptFeatureMatch) {
      navigate(`/admin/faculty/department/${facultyDeptFeatureMatch[1]}`);
      return;
    }

    const facultyDeptMatch = path.match(/^\/admin\/faculty\/department\/[^/]+$/);
    if (facultyDeptMatch) {
      navigate('/admin/faculty');
      return;
    }

    // Handle students department routes
    const studentsDeptFeatureMatch = path.match(/^\/admin\/students\/department\/([^/]+)\/(details|records|attendance)$/);
    if (studentsDeptFeatureMatch) {
      navigate(`/admin/students/department/${studentsDeptFeatureMatch[1]}`);
      return;
    }

    const studentsDeptMatch = path.match(/^\/admin\/students\/department\/[^/]+$/);
    if (studentsDeptMatch) {
      navigate('/admin/students');
      return;
    }

    // Handle HOD department routes
    const hodDeptFeatureMatch = path.match(/^\/admin\/hod\/department\/([^/]+)\/(details|credentials)$/);
    if (hodDeptFeatureMatch) {
      navigate(`/admin/hod/department/${hodDeptFeatureMatch[1]}`);
      return;
    }

    const hodDeptMatch = path.match(/^\/admin\/hod\/department\/[^/]+$/);
    if (hodDeptMatch) {
      navigate('/admin/hod');
      return;
    }

    // Handle timetable department routes
    const timetableDeptMatch = path.match(/^\/admin\/timetable\/[^/]+$/);
    if (timetableDeptMatch) {
      navigate('/admin/timetable');
      return;
    }

    // Handle HOD faculty feature sub-pages (e.g., /hod/faculty/details -> /hod/faculty/features)
    const hodFacultyFeatureMatch = path.match(/^\/hod\/faculty\/(details|attendance|credentials)$/);
    if (hodFacultyFeatureMatch) {
      navigate('/hod/faculty/features');
      return;
    }

    // Handle HOD students feature sub-pages (e.g., /hod/students/details -> /hod/students/features)
    const hodStudentsFeatureMatch = path.match(/^\/hod\/students\/(details|records|attendance)$/);
    if (hodStudentsFeatureMatch) {
      navigate('/hod/students/features');
      return;
    }

    // Handle HOD faculty/students features pages -> HOD dashboard
    if (path === '/hod/faculty/features' || path === '/hod/students/features') {
      navigate('/hod');
      return;
    }

    // Define main pages
    const adminMainPages = ['/admin/faculty', '/admin/students', '/admin/hod', '/admin/departments', '/admin/subjects', '/admin/timetable', '/admin/tasks', '/admin/announcements', '/admin/alterations'];
    const facultyMainPages = ['/faculty/students', '/faculty/tasks', '/faculty/profile', '/faculty/alteration', '/faculty/attendance'];
    const hodMainPages = ['/hod/faculty', '/hod/students', '/hod/subjects', '/hod/timetable', '/hod/tasks', '/hod/announcements', '/hod/alterations', '/hod/profile'];
    
    // If on admin dashboard, faculty dashboard, or HOD dashboard, don't go back
    if (path === '/admin' || path === '/faculty' || path === '/hod') {
      return;
    }
    
    // Check if current path is a main feature page
    const isAdminMainPage = adminMainPages.includes(path);
    const isFacultyMainPage = facultyMainPages.includes(path);
    const isHodMainPage = hodMainPages.includes(path);
    
    if (isAdminMainPage) {
      navigate('/admin');
      return;
    }
    
    if (isFacultyMainPage) {
      navigate('/faculty');
      return;
    }

    if (isHodMainPage) {
      navigate('/hod');
      return;
    }
    
    // Handle faculty sub-pages (e.g., /faculty/students/view, /faculty/students/records)
    if (path.startsWith('/faculty/students/')) {
      navigate('/faculty/students');
      return;
    }
    
    // Fallback: go to dashboard based on path prefix
    if (path.startsWith('/admin')) {
      navigate('/admin');
    } else if (path.startsWith('/hod')) {
      navigate('/hod');
    } else if (path.startsWith('/faculty')) {
      navigate('/faculty');
    } else {
      navigate('/');
    }
  };

  return (
    <header className="border-b bg-card sticky top-0 z-50">
      <div className="container mx-auto px-4 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {showBackButton && (
            <Button variant="ghost" size="icon" onClick={handleBack}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
          )}
          {showSidebarTrigger && <SidebarTrigger />}
          <img src={collegeLogo} alt="College Logo" className="h-12 w-12 object-contain" />
          <div>
            <h1 className="text-xl font-bold">St. Peter's College of Engineering and Technology</h1>
            <p className="text-sm text-muted-foreground">Faculty Task Management System</p>
          </div>
        </div>
        {userName && (
          <div className="flex items-center gap-4">
            {userId && <NotificationBell userId={userId} userDepartmentId={userDepartmentId} />}
            <div className="text-right">
              <p className="text-sm font-medium">{userName}</p>
              <p className="text-xs text-muted-foreground">{userRole}</p>
            </div>
            {showAvatar && (
              <Avatar 
                className={`h-10 w-10 ${onProfileClick ? 'cursor-pointer hover:opacity-80 transition-opacity' : ''}`}
                onClick={onProfileClick}
              >
                <AvatarImage src={profilePhotoUrl} alt={userName} />
                <AvatarFallback className="bg-primary text-primary-foreground">
                  {userName?.split(' ').map(n => n[0]).join('').toUpperCase()}
                </AvatarFallback>
              </Avatar>
            )}
            {onSignOut && (
              <Button variant="outline" size="icon" onClick={onSignOut}>
                <LogOut className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
