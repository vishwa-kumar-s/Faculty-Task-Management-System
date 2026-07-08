import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Users, BookOpen, Calendar, Building2, TrendingUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AdminSidebar } from "@/components/AdminSidebar";
import { AppHeader } from "@/components/AppHeader";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Bar, BarChart, XAxis, YAxis } from "recharts";

const AdminDashboard = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  const [profile, setProfile] = useState<any>(null);
  const [stats, setStats] = useState({
    departments: 0,
    faculties: 0,
    subjects: 0,
    students: 0,
  });
  const [taskStats, setTaskStats] = useState<any[]>([]);
  const [attendanceStats, setAttendanceStats] = useState<any[]>([]);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate('/auth');
        return;
      }

      const { data: profileData } = await sb
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();
      if (!profileData) {
        navigate('/auth');
        return;
      }

      if (profileData.role !== 'admin') {
        navigate('/faculty');
        return;
      }

      setProfile(profileData);
      loadStats();
      loadAnalytics();
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        navigate('/auth');
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const loadStats = async () => {
    const [depts, faculties, subjects, students] = await Promise.all([
      sb.from('departments').select('id', { count: 'exact', head: true }),
      sb.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'faculty'),
      sb.from('subjects').select('id', { count: 'exact', head: true }),
      sb.from('students').select('id', { count: 'exact', head: true }),
    ]);

    setStats({
      departments: depts.count || 0,
      faculties: faculties.count || 0,
      subjects: subjects.count || 0,
      students: students.count || 0,
    });
  };

  const loadAnalytics = async () => {
    // Task status distribution
    const { data: tasks } = await sb
      .from('tasks')
      .select('status');
    
    const taskCounts = (tasks || []).reduce((acc: any, task: any) => {
      acc[task.status] = (acc[task.status] || 0) + 1;
      return acc;
    }, {});

    setTaskStats([
      { name: 'Pending', value: taskCounts.pending || 0, fill: 'hsl(var(--chart-1))' },
      { name: 'In Progress', value: taskCounts.in_progress || 0, fill: 'hsl(var(--chart-2))' },
      { name: 'Completed', value: taskCounts.completed || 0, fill: 'hsl(var(--chart-3))' },
    ]);

    // Student progress by department
    const { data: depts } = await sb.from('departments').select('name');
    const { data: studentsByDept } = await sb
      .from('students')
      .select('department_id, departments(name)');

    const deptCounts = (studentsByDept || []).reduce((acc: any, student: any) => {
      const deptName = student.departments?.name || 'Unassigned';
      acc[deptName] = (acc[deptName] || 0) + 1;
      return acc;
    }, {});

    setAttendanceStats(
      Object.entries(deptCounts).map(([name, value]) => ({
        name,
        value,
        fill: `hsl(var(--chart-${Math.floor(Math.random() * 5) + 1}))`,
      }))
    );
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
        <AdminSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader
            showSidebarTrigger
            userName={profile.full_name}
            userRole="Administrator"
            onSignOut={handleSignOut}
            showAvatar={false}
          />
          
          {/* Main Content */}
          <main className="flex-1 container mx-auto px-4 py-8 overflow-auto">
        <div className="mb-8">
          <h2 className="text-3xl font-bold mb-2">Welcome back, {profile.full_name.split(' ')[0]}!</h2>
          <p className="text-muted-foreground">Manage your institution's faculty and schedules</p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Departments</CardTitle>
              <Building2 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.departments}</div>
              <p className="text-xs text-muted-foreground mt-1">Active departments</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Faculty Members</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.faculties}</div>
              <p className="text-xs text-muted-foreground mt-1">Registered faculty</p>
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
              <p className="text-xs text-muted-foreground mt-1">Enrolled students</p>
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
              <CardDescription>Overview of all tasks by status</CardDescription>
            </CardHeader>
            <CardContent>
              {taskStats.length > 0 ? (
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

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Students by Department
              </CardTitle>
              <CardDescription>Distribution across departments</CardDescription>
            </CardHeader>
            <CardContent>
              {attendanceStats.length > 0 ? (
                <ChartContainer
                  config={{
                    value: { label: "Students", color: "hsl(var(--chart-2))" },
                  }}
                  className="h-[200px]"
                >
                  <BarChart data={attendanceStats}>
                    <XAxis dataKey="name" />
                    <YAxis />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="value" radius={8} />
                  </BarChart>
                </ChartContainer>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-8">No student data available</p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Card className="hover:shadow-md transition-shadow cursor-pointer flex flex-col">
            <CardHeader className="flex-grow">
              <CardTitle>Manage Departments</CardTitle>
              <CardDescription>Add, edit, or remove departments</CardDescription>
            </CardHeader>
            <CardContent>
              <Button className="w-full" onClick={() => navigate('/admin/departments')}>Go to Departments</Button>
            </CardContent>
          </Card>

          <Card className="hover:shadow-md transition-shadow cursor-pointer flex flex-col">
            <CardHeader className="flex-grow">
              <CardTitle>Manage Faculty</CardTitle>
              <CardDescription>View and manage faculty members</CardDescription>
            </CardHeader>
            <CardContent>
              <Button className="w-full" onClick={() => navigate('/admin/faculty')}>Go to Faculty</Button>
            </CardContent>
          </Card>

          <Card className="hover:shadow-md transition-shadow cursor-pointer flex flex-col">
            <CardHeader className="flex-grow">
              <CardTitle>Manage Timetable</CardTitle>
              <CardDescription>Schedule and assign classes</CardDescription>
            </CardHeader>
            <CardContent>
              <Button className="w-full" onClick={() => navigate('/admin/timetable')}>Go to Timetable</Button>
            </CardContent>
          </Card>

          <Card className="hover:shadow-md transition-shadow cursor-pointer flex flex-col">
            <CardHeader className="flex-grow">
              <CardTitle>Student Details & Records</CardTitle>
              <CardDescription>Add, edit, remove students and view progress</CardDescription>
            </CardHeader>
            <CardContent>
              <Button className="w-full" onClick={() => navigate('/admin/students')}>Go to Students</Button>
            </CardContent>
          </Card>

          <Card className="hover:shadow-md transition-shadow cursor-pointer flex flex-col">
            <CardHeader className="flex-grow">
              <CardTitle>List of Subjects</CardTitle>
              <CardDescription>Add, edit, or remove subjects</CardDescription>
            </CardHeader>
            <CardContent>
              <Button className="w-full" onClick={() => navigate('/admin/subjects')}>Go to Subjects</Button>
            </CardContent>
          </Card>

          <Card className="hover:shadow-md transition-shadow cursor-pointer flex flex-col">
            <CardHeader className="flex-grow">
              <CardTitle>Manage Tasks</CardTitle>
              <CardDescription>Assign and manage faculty tasks</CardDescription>
            </CardHeader>
            <CardContent>
              <Button className="w-full" onClick={() => navigate('/admin/tasks')}>Go to Tasks</Button>
            </CardContent>
          </Card>
        </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default AdminDashboard;