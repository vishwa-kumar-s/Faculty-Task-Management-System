import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { AdminSidebar } from "@/components/AdminSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";

interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: string;
}

interface Department {
  id: string;
  name: string;
}

export default function AdminAddFacultyDetails() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [isNewFaculty, setIsNewFaculty] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [formData, setFormData] = useState({
    profile_id: "",
    full_name: "",
    email: "",
    designation: "",
    teaching_experience: "",
    domain_specialization: "",
    blood_group: "",
    department_id: "",
    mobile_number: "",
    date_of_birth: "",
  });

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", session.user.id)
        .single();

      if (profile?.role !== "admin") {
        navigate("/faculty");
      }
    };

    checkAuth();
    fetchProfiles();
    fetchDepartments();
  }, [navigate]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const fetchProfiles = async () => {
    // Fetch faculty profiles that don't already have faculty_details
    const { data: existingDetails } = await supabase
      .from("faculty_details")
      .select("profile_id");
    
    const existingProfileIds = existingDetails?.map(d => d.profile_id) || [];
    
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, email, role")
      .eq("role", "faculty")
      .order("full_name");
    
    // Filter out profiles that already have faculty_details
    const filteredProfiles = data?.filter(p => !existingProfileIds.includes(p.id)) || [];
    setProfiles(filteredProfiles);
  };

  const fetchDepartments = async () => {
    const { data } = await supabase.from("departments").select("id, name");
    setDepartments(data || []);
  };

  const checkEmailExists = async (email: string) => {
    if (!email) {
      setEmailError("");
      return false;
    }
    
    // Check in profiles table
    const { data } = await supabase
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    
    if (data) {
      setEmailError("This email is already registered. Please use a different email.");
      return true;
    }
    
    setEmailError("");
    return false;
  };

  const handleEmailChange = async (email: string) => {
    setFormData({ ...formData, email });
    if (email && email.includes("@")) {
      await checkEmailExists(email);
    } else {
      setEmailError("");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isNewFaculty) {
      // Create new faculty with credentials using edge function
      if (!formData.full_name || !formData.email) {
        toast({
          title: "Error",
          description: "Please enter faculty name and email",
          variant: "destructive",
        });
        return;
      }

      // Check if email exists before submitting
      const emailExists = await checkEmailExists(formData.email);
      if (emailExists) {
        toast({
          title: "Error",
          description: "This email is already registered. Please use a different email.",
          variant: "destructive",
        });
        return;
      }

      setIsLoading(true);
      try {
        const { data, error } = await supabase.functions.invoke('manage-faculty', {
          body: {
            action: 'create_faculty_with_details',
            email: formData.email.trim().toLowerCase(),
            full_name: formData.full_name.trim(),
            department_id: formData.department_id || null,
            designation: formData.designation || null,
            teaching_experience: formData.teaching_experience || null,
            domain_specialization: formData.domain_specialization || null,
            blood_group: formData.blood_group || null
          }
        });

        if (error || data?.error) {
          const errorMessage = error?.message || data?.error || "Failed to create faculty";
          let friendlyMessage = errorMessage;
          if (errorMessage.includes("already been registered") || errorMessage.includes("already exists")) {
            friendlyMessage = "A faculty member with this email already exists. Please use a different email.";
            setEmailError(friendlyMessage);
          }
          
          toast({
            title: "Error",
            description: friendlyMessage,
            variant: "destructive",
          });
          return;
        }

        toast({
          title: "Success",
          description: "Faculty created with default password '12345678'. Please update it in Faculty Credentials.",
        });
        // Navigate back to the department-specific faculty details page
        if (formData.department_id) {
          navigate(`/admin/faculty/department/${formData.department_id}/details`);
        } else {
          navigate("/admin/faculty");
        }
      } catch (err) {
        console.error('Error creating faculty:', err);
        toast({
          title: "Error",
          description: err instanceof Error ? err.message : "An unexpected error occurred",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    } else {
      // Existing flow for adding details to existing profile
      if (!formData.profile_id) {
        toast({
          title: "Error",
          description: "Please select a faculty member",
          variant: "destructive",
        });
        return;
      }

      const insertData: any = {
        profile_id: formData.profile_id,
        designation: formData.designation || null,
        teaching_experience: parseInt(formData.teaching_experience) || null,
        domain_specialization: formData.domain_specialization || null,
        blood_group: formData.blood_group || null,
        department_id: formData.department_id || null,
        mobile_number: formData.mobile_number || null,
        date_of_birth: formData.date_of_birth || null,
      };

      let { error } = await supabase
        .from("faculty_details")
        .insert(insertData as any);

      // Retry without mobile_number/date_of_birth if columns don't exist
      if (error) {
        const { mobile_number, date_of_birth, ...safeData } = insertData;
        const retryResult = await supabase.from("faculty_details").insert(safeData as any);
        error = retryResult.error;
      }

      if (error) {
        toast({
          title: "Error",
          description: error.message || "Failed to add faculty details",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Success",
          description: "Faculty details added successfully",
        });
        // Navigate back to the department-specific faculty details page
        if (formData.department_id) {
          navigate(`/admin/faculty/department/${formData.department_id}/details`);
        } else {
          navigate("/admin/faculty");
        }
      }
    }
  };

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AdminSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader showSidebarTrigger showAvatar={false} showBackButton onSignOut={handleSignOut} />
          <main className="flex-1 p-8">
            <div className="max-w-2xl mx-auto">
              <h1 className="text-3xl font-bold mb-6">Add Faculty Details</h1>
              
              <Card>
                <CardHeader>
                  <CardTitle>Faculty Information</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="flex items-center space-x-2 mb-4">
                      <Checkbox
                        id="isNewFaculty"
                        checked={isNewFaculty}
                        onCheckedChange={(checked) => {
                          setIsNewFaculty(checked === true);
                          if (checked) {
                            setFormData({ ...formData, profile_id: "" });
                          }
                        }}
                      />
                      <Label htmlFor="isNewFaculty" className="text-sm font-medium">
                        Create new faculty (with login credentials)
                      </Label>
                    </div>

                    {isNewFaculty ? (
                      <>
                        <div>
                          <Label htmlFor="full_name">Full Name*</Label>
                          <Input
                            id="full_name"
                            placeholder="Enter faculty full name"
                            value={formData.full_name}
                            onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                            required
                          />
                        </div>
                        <div>
                          <Label htmlFor="email">Email*</Label>
                          <Input
                            id="email"
                            type="email"
                            placeholder="Enter faculty email"
                            value={formData.email}
                            onChange={(e) => handleEmailChange(e.target.value)}
                            className={emailError ? "border-destructive" : ""}
                            required
                          />
                          {emailError && (
                            <p className="text-sm text-destructive mt-1">{emailError}</p>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Default password will be set to "12345678". Change it in Faculty Credentials.
                        </p>
                      </>
                    ) : (
                      <div>
                        <Label htmlFor="profile_id">Select Faculty Member*</Label>
                        <Select
                          value={formData.profile_id}
                          onValueChange={(value) => setFormData({ ...formData, profile_id: value })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select faculty" />
                          </SelectTrigger>
                          <SelectContent>
                            {profiles.length === 0 ? (
                              <div className="p-2 text-sm text-muted-foreground">
                                No faculty members available. Create new faculty or add from credentials page.
                              </div>
                            ) : (
                              profiles.map((profile) => (
                                <SelectItem key={profile.id} value={profile.id}>
                                  {profile.full_name} ({profile.email})
                                </SelectItem>
                              ))
                            )}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="designation">Designation</Label>
                        <Input
                          id="designation"
                          placeholder="e.g., Assistant Professor"
                          value={formData.designation}
                          onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                        />
                      </div>
                      <div>
                        <Label htmlFor="teaching_experience">Teaching Experience (years)</Label>
                        <Input
                          id="teaching_experience"
                          type="number"
                          placeholder="e.g., 5"
                          value={formData.teaching_experience}
                          onChange={(e) => setFormData({ ...formData, teaching_experience: e.target.value })}
                        />
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="domain_specialization">Domain Specialization</Label>
                      <Input
                        id="domain_specialization"
                        placeholder="e.g., Machine Learning, Data Science"
                        value={formData.domain_specialization}
                        onChange={(e) => setFormData({ ...formData, domain_specialization: e.target.value })}
                      />
                    </div>

                    <div>
                      <Label htmlFor="blood_group">Blood Group</Label>
                      <Select
                        value={formData.blood_group}
                        onValueChange={(value) => setFormData({ ...formData, blood_group: value })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select blood group" />
                        </SelectTrigger>
                        <SelectContent>
                          {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((bg) => (
                            <SelectItem key={bg} value={bg}>{bg}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="mobile_number">Mobile Number</Label>
                        <Input
                          id="mobile_number"
                          placeholder="e.g., 9876543210"
                          value={formData.mobile_number}
                          onChange={(e) => setFormData({ ...formData, mobile_number: e.target.value })}
                        />
                      </div>
                      <div>
                        <Label htmlFor="date_of_birth">Date of Birth</Label>
                        <Input
                          id="date_of_birth"
                          type="date"
                          value={formData.date_of_birth}
                          onChange={(e) => setFormData({ ...formData, date_of_birth: e.target.value })}
                        />
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="department_id">Department</Label>
                      <Select
                        value={formData.department_id}
                        onValueChange={(value) => setFormData({ ...formData, department_id: value })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select department" />
                        </SelectTrigger>
                        <SelectContent>
                          {departments.map((dept) => (
                            <SelectItem key={dept.id} value={dept.id}>
                              {dept.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <Button type="submit" className="w-full" disabled={isLoading || !!emailError}>
                      {isLoading ? "Creating..." : "Add Faculty Details"}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
