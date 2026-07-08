import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { AdminSidebar } from "@/components/AdminSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Card, CardContent } from "@/components/ui/card";
import { Building2 } from "lucide-react";

interface Department {
  id: string;
  name: string;
  code: string;
}

export default function AdminStudentsDepartments() {
  const navigate = useNavigate();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<any>(null);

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

    checkAuth();
    fetchDepartments();
  }, [navigate]);

  const fetchDepartments = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("departments")
      .select("id, name, code")
      .order("name");
    setDepartments(data || []);
    setLoading(false);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const handleDepartmentClick = (departmentId: string) => {
    navigate(`/admin/students/department/${departmentId}`);
  };

  if (!profile) return null;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AdminSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader showSidebarTrigger showAvatar={false} showBackButton onSignOut={handleSignOut} userName={profile.full_name} userRole="Administrator" />
          <main className="flex-1 p-8 overflow-auto">
            <div className="container mx-auto max-w-7xl">
              <div className="mb-8">
                <h1 className="text-3xl font-bold mb-2">Student Details & Records</h1>
                <p className="text-muted-foreground">Select a department to manage its students</p>
              </div>

              {loading ? (
                <div className="flex items-center justify-center h-64">
                  <p className="text-muted-foreground">Loading departments...</p>
                </div>
              ) : departments.length === 0 ? (
                <Card className="p-12 text-center">
                  <p className="text-lg font-medium mb-2">No departments found</p>
                  <p className="text-sm text-muted-foreground">Add departments first to manage students</p>
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {departments.map((dept) => (
                    <Card
                      key={dept.id}
                      className="cursor-pointer hover:shadow-lg transition-all hover:border-primary/50 group"
                      onClick={() => handleDepartmentClick(dept.id)}
                    >
                      <CardContent className="p-6 flex flex-col items-center text-center">
                        <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                          <Building2 className="h-8 w-8 text-primary" />
                        </div>
                        <h3 className="text-lg font-semibold mb-1">{dept.code}</h3>
                        <p className="text-sm text-muted-foreground">{dept.name}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
