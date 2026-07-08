import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface HODProfile {
  id: string;
  full_name: string;
  email: string;
  profile_photo_url: string | null;
  department_id: string;
  department_name: string;
}

interface UseHODAuthResult {
  profile: HODProfile | null;
  loading: boolean;
  handleSignOut: () => Promise<void>;
}

export function useHODAuth(): UseHODAuthResult {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  const [profile, setProfile] = useState<HODProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          navigate("/auth");
          return;
        }

        // Check if user is HOD by looking in hod_details table
        const { data: hodDetails, error: hodError } = await sb
          .from("hod_details")
          .select("id, department_id, departments(name)")
          .eq("profile_id", session.user.id)
          .maybeSingle();

        if (hodError) {
          console.error("Error checking HOD status:", hodError);
        }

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
          .select("id, full_name, email, profile_photo_url")
          .eq("id", session.user.id)
          .maybeSingle();

        if (!profileData) {
          navigate("/auth");
          return;
        }

        if (!hodDetails.department_id) {
          toast({
            title: "Department Not Assigned",
            description: "Please contact administrator to assign your department.",
            variant: "destructive",
          });
          setLoading(false);
          return;
        }

        setProfile({
          ...profileData,
          department_id: hodDetails.department_id,
          department_name: hodDetails.departments?.name || "",
        });
      } catch (error) {
        console.error("Auth check error:", error);
        navigate("/auth");
      } finally {
        setLoading(false);
      }
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        navigate("/auth");
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate, toast]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  return { profile, loading, handleSignOut };
}
