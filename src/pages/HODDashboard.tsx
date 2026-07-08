import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Users, BookOpen, Calendar, TrendingUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SidebarProvider } from "@/components/ui/sidebar";
import { HODSidebar } from "@/components/HODSidebar";
import { AppHeader } from "@/components/AppHeader";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Bar, BarChart, XAxis, YAxis } from "recharts";

const HODDashboard = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  const [profile, setProfile] = useState<any>(null);
  const [departmentName, setDepartmentName] = useState<string>("");
  const [stats, setStats] = useState({
    faculties: 0,
    subjects: 0,
    students: 0,
  });
  const [taskStats, setTaskStats] = useState<any[]>([]);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate('/auth');
        return;
      }

      // Check if user is HOD by looking in hod_details table
      const { data: hodDetails } = await sb
        .from('hod_details')
        .select('id, department_id, departments(name)')
        .eq('profile_id', session.user.id)
        .maybeSingle();
      
      if (!hodDetails) {
        // Not an HOD, check if admin
        const { data: adminRole } = await sb
          .from('user_roles')
          .select('role')
          .eq('user_id', session.user.id)
          .eq('role', 'admin')
          .maybeSingle();
        
        if (adminRole) {
          navigate('/admin');
        } else {
          navigate('/faculty');
        }
        return;
      }

      // Get profile data
      const { data: profileData } = await sb
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();
      
      if (!profileData) {
        navigate('/auth');
        return;
      }

      if (!hodDetails.department_id) {
        toast({
          title: "Department Not Assigned",
          description: "Please contact administrator to assign your department.",
          variant: "destructive",
        });
        return;
      }

      setProfile({ ...profileData, departments: hodDetails.departments });
      setDepartmentName(hodDetails.departments?.name || "");
      loadStats(hodDetails.department_id);
      loadAnalytics(hodDetails.department_id);
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        navigate('/auth');
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const loadStats = async (departmentId: string) => {
    const [faculties, subjects, students] = await Promise.all([
      sb.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'faculty').eq('department_id', departmentId),
      sb.from('subjects').select('id', { count: 'exact', head: true }),
      sb.from('students').select('id', { count: 'exact', head: true }).eq('department_id', departmentId),
    ]);

    setStats({
      faculties: faculties.count || 0,
      subjects: subjects.count || 0,
      students: students.count || 0,
    });
  };

  const loadAnalytics = async (departmentId: string) => {
    // Get faculty IDs in this department
    const { data: facultyList } = await sb
      .from('profiles')
      .select('id')
      .eq('role', 'faculty')
      .eq('department_id', departmentId);

    const facultyIds = (facultyList || []).map((f: any) => f.id);

    if (facultyIds.length === 0) {
      setTaskStats([]);
      return;
    }

    // Task status distribution for department faculty
    const { data: tasks } = await sb
      .from('tasks')
      .select('status')
      .in('faculty_id', facultyIds);
    
    const taskCounts = (tasks || []).reduce((acc: any, task: any) => {
      acc[task.status] = (acc[task.status] || 0) + 1;
      return acc;
    }, {});

    setTaskStats([
      { name: 'Pending', value: taskCounts.pending || 0, fill: 'hsl(var(--chart-1))' },
      { name: 'In Progress', value: taskCounts.in_progress || 0, fill: 'hsl(var(--chart-2))' },
      { name: 'Completed', value: taskCounts.completed || 0, fill: 'hsl(var(--chart-3))' },
    ]);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
    toast({
      title: "Signed out",
      description: "You have been signed out successfully.",
    });
  };

  if (!profile) return null;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <HODSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader
            showSidebarTrigger
            showAvatar
            userName={profile.full_name}
            userRole="Head of Department"
            profilePhotoUrl={profile.profile_photo_url}
            onSignOut={handleSignOut}
            onProfileClick={() => navigate('/hod/profile')}
          />
          
          {/* Main Content */}
          <main className="flex-1 container mx-auto px-4 py-8 overflow-auto">
            <div className="mb-8">
              <h2 className="text-3xl font-bold mb-2">Welcome back, {profile.full_name.split(' ')[0]}!</h2>
              <p className="text-muted-foreground">Managing {departmentName} Department</p>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">Faculty Members</CardTitle>
                  <Users className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{stats.faculties}</div>
                  <p className="text-xs text-muted-foreground mt-1">In your department</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">Subjects</CardTitle>
                  <BookOpen className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{stats.subjects}</div>
                  <p className="text-xs text-muted-foreground mt-1">Total subjects</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">Students</CardTitle>
                  <Users className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{stats.students}</div>
                  <p className="text-xs text-muted-foreground mt-1">In your department</p>
                </CardContent>
              </Card>
            </div>

            {/* Analytics Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="h-5 w-5" />
                    Task Status Distribution
                  </CardTitle>
                  <CardDescription>Department faculty tasks overview</CardDescription>
                </CardHeader>
                <CardContent>
                  {taskStats.length > 0 && taskStats.some(t => t.value > 0) ? (
                    <ChartContainer
                      config={{
                        value: { label: "Tasks", color: "hsl(var(--chart-1))" },
                      }}
                      className="h-[200px]"
                    >
                      <BarChart data={taskStats}>
                        <XAxis dataKey="name" />
                        <YAxis />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Bar dataKey="value" radius={8} />
                      </BarChart>
                    </ChartContainer>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-8">No task data available</p>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <Card className="hover:shadow-md transition-shadow cursor-pointer flex flex-col">
                <CardHeader className="flex-grow">
                  <CardTitle>Manage Faculty</CardTitle>
                  <CardDescription>View and manage department faculty</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button className="w-full" onClick={() => navigate('/hod/faculty')}>Go to Faculty</Button>
                </CardContent>
              </Card>

              <Card className="hover:shadow-md transition-shadow cursor-pointer flex flex-col">
                <CardHeader className="flex-grow">
                  <CardTitle>Manage Timetable</CardTitle>
                  <CardDescription>Schedule and assign classes</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button className="w-full" onClick={() => navigate('/hod/timetable')}>Go to Timetable</Button>
                </CardContent>
              </Card>

              <Card className="hover:shadow-md transition-shadow cursor-pointer flex flex-col">
                <CardHeader className="flex-grow">
                  <CardTitle>Student Details & Records</CardTitle>
                  <CardDescription>View department students</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button className="w-full" onClick={() => navigate('/hod/students')}>Go to Students</Button>
                </CardContent>
              </Card>

              <Card className="hover:shadow-md transition-shadow cursor-pointer flex flex-col">
                <CardHeader className="flex-grow">
                  <CardTitle>List of Subjects</CardTitle>
                  <CardDescription>View all subjects</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button className="w-full" onClick={() => navigate('/hod/subjects')}>Go to Subjects</Button>
                </CardContent>
              </Card>

              <Card className="hover:shadow-md transition-shadow cursor-pointer flex flex-col">
                <CardHeader className="flex-grow">
                  <CardTitle>Manage Tasks</CardTitle>
                  <CardDescription>Assign tasks to faculty</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button className="w-full" onClick={() => navigate('/hod/tasks')}>Go to Tasks</Button>
                </CardContent>
              </Card>

              <Card className="hover:shadow-md transition-shadow cursor-pointer flex flex-col">
                <CardHeader className="flex-grow">
                  <CardTitle>Announcements</CardTitle>
                  <CardDescription>Send department announcements</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button className="w-full" onClick={() => navigate('/hod/announcements')}>Go to Announcements</Button>
                </CardContent>
              </Card>
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default HODDashboard;
