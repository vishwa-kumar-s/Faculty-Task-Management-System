import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { HODSidebar } from "@/components/HODSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Users, Calendar, KeyRound } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Department {
  id: string;
  name: string;
  code: string;
}

export default function HODFacultyFeatures() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  const [profile, setProfile] = useState<any>(null);
  const [department, setDepartment] = useState<Department | null>(null);
  const [departmentId, setDepartmentId] = useState<string | null>(null);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }

      // Check if user is HOD by looking in hod_details table
      const { data: hodDetails } = await sb
        .from("hod_details")
        .select("id, department_id, departments(id, name, code)")
        .eq("profile_id", session.user.id)
        .maybeSingle();

      if (!hodDetails) {
        const { data: adminRole } = await sb
          .from("user_roles")
          .select("role")
          .eq("user_id", session.user.id)
          .eq("role", "admin")
          .maybeSingle();

        if (adminRole) {
          navigate("/admin");
        } else {
          navigate("/faculty");
        }
        return;
      }

      const { data: profileData } = await sb
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .maybeSingle();

      if (!hodDetails.department_id) {
        toast({
          title: "Department Not Assigned",
          description: "Please contact administrator to assign your department.",
          variant: "destructive",
        });
        return;
      }

      setProfile(profileData);
      setDepartmentId(hodDetails.department_id);
      setDepartment(hodDetails.departments);
    };

    checkAuth();
  }, [navigate]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const features = [
    {
      title: "Faculty Details",
      description: "View and manage faculty information and records",
      icon: Users,
      path: `/hod/faculty/details`,
    },
    {
      title: "Faculty Attendance",
      description: "Track and manage faculty attendance records",
      icon: Calendar,
      path: `/hod/faculty/attendance`,
    },
    {
      title: "Faculty Credentials",
      description: "Manage faculty login credentials and access",
      icon: KeyRound,
      path: `/hod/faculty/credentials`,
    },
  ];

  if (!profile || !department) return null;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <HODSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader
            showSidebarTrigger
            showAvatar
            showBackButton
            onSignOut={handleSignOut}
            userName={profile.full_name}
            userRole="Head of Department"
            profilePhotoUrl={profile.profile_photo_url}
            onProfileClick={() => navigate('/hod/profile')}
          />
          <main className="flex-1 p-8">
            <div className="mb-6">
              <h1 className="text-3xl font-bold">Manage Faculty - {department.name}</h1>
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
