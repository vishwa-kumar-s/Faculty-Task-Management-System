import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { HODSidebar } from "@/components/HODSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { useToast } from "@/hooks/use-toast";

// Re-export the admin timetable management but with HOD sidebar
import AdminTimetableManagement from "./AdminTimetableManagement";

export default function HODTimetable() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  const [profile, setProfile] = useState<any>(null);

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
        .select("id, department_id, departments(name)")
        .eq("profile_id", session.user.id)
        .maybeSingle();

      if (!hodDetails) {
        // Not an HOD, check if admin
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

      // Get profile data
      const { data: profileData } = await sb
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .maybeSingle();

      if (!hodDetails.department_id) {
        toast({ title: "Department Not Assigned", variant: "destructive" });
        return;
      }

      setProfile(profileData);
      // Navigate to the department-specific timetable
      navigate(`/hod/timetable/${hodDetails.department_id}`);
    };
    checkAuth();
  }, [navigate]);

  return null;
}
