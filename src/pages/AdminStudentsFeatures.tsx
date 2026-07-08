import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Users, ClipboardList, Calendar } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { AdminSidebar } from "@/components/AdminSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

interface Department {
  id: string;
  name: string;
  code: string;
}

export default function AdminStudentsFeatures() {
  const navigate = useNavigate();
  const { departmentId } = useParams<{ departmentId: string }>();
  const [profile, setProfile] = useState<any>(null);
  const [department, setDepartment] = useState<Department | null>(null);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }

      const { data: profileData } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .single();

      if (profileData?.role !== "admin") {
        navigate("/faculty");
        return;
      }
      
      setProfile(profileData);
    };

    const fetchDepartment = async () => {
      if (!departmentId) return;
      const { data } = await supabase
        .from("departments")
        .select("id, name, code")
        .eq("id", departmentId)
        .single();
      setDepartment(data);
    };

    checkAuth();
    fetchDepartment();
  }, [navigate, departmentId]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const features = [
    {
      title: "Student Details",
      description: "View and manage student information and records",
      icon: Users,
      path: `/admin/students/department/${departmentId}/details`,
    },
    {
      title: "Student Records",
      description: "Manage and edit student attendance and performance records",
      icon: ClipboardList,
      path: `/admin/students/department/${departmentId}/records`,
    },
    {
      title: "Mark Attendance",
      description: "Mark and view student attendance records",
      icon: Calendar,
      path: `/admin/students/department/${departmentId}/attendance`,
    },
  ];

  if (!profile || !department) return null;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AdminSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader showSidebarTrigger showAvatar={false} showBackButton onSignOut={handleSignOut} userName={profile.full_name} userRole="Administrator" />
          <main className="flex-1 p-8">
            <div className="mb-6">
              <h1 className="text-3xl font-bold">Student Details & Records - {department.name}</h1>
              <p className="text-muted-foreground mt-1">Department: {department.code}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {features.map((feature) => (
                <Card
                  key={feature.title}
                  className="cursor-pointer hover:shadow-lg transition-all hover:scale-105"
                  onClick={() => navigate(feature.path)}
                >
                  <CardHeader>
                    <div className="flex items-center gap-3">
                      <div className="p-3 rounded-lg bg-primary/10">
                        <feature.icon className="h-6 w-6 text-primary" />
                      </div>
                      <CardTitle>{feature.title}</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <CardDescription>{feature.description}</CardDescription>
                  </CardContent>
                </Card>
              ))}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
