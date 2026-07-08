import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { AdminSidebar } from "@/components/AdminSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2 } from "lucide-react";

interface Department {
  id: string;
  name: string;
  code: string;
}

export default function AdminHODDepartments() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<any>(null);
  const [departments, setDepartments] = useState<Department[]>([]);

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

    const fetchDepartments = async () => {
      const { data } = await supabase
        .from("departments")
        .select("id, name, code")
        .order("name");
      setDepartments(data || []);
    };

    checkAuth();
    fetchDepartments();
  }, [navigate]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const handleDepartmentClick = (departmentId: string) => {
    navigate(`/admin/hod/department/${departmentId}`);
  };

  if (!profile) return null;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AdminSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader showSidebarTrigger showAvatar={false} showBackButton onSignOut={handleSignOut} userName={profile.full_name} userRole="Administrator" />
          <main className="flex-1 p-8">
            <h1 className="text-3xl font-bold mb-6">Manage HOD - Select Department</h1>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {departments.map((dept) => (
                <Card
                  key={dept.id}
                  className="cursor-pointer hover:shadow-lg transition-all hover:scale-105"
                  onClick={() => handleDepartmentClick(dept.id)}
                >
                  <CardHeader>
                    <div className="flex items-center gap-3">
                      <div className="p-3 rounded-lg bg-primary/10">
                        <Building2 className="h-6 w-6 text-primary" />
                      </div>
                      <CardTitle>{dept.name}</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <CardDescription>Department Code: {dept.code}</CardDescription>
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
