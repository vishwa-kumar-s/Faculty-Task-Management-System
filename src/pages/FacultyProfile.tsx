import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Upload, Trash2, Save } from "lucide-react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { FacultySidebar } from "@/components/FacultySidebar";
import { AppHeader } from "@/components/AppHeader";

const FacultyProfile = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [profile, setProfile] = useState<any>(null);
  const [departments, setDepartments] = useState<any[]>([]);
  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    department_id: "",
    profile_photo_url: "",
    designation: "",
    blood_group: "",
    domain_specialization: "",
    teaching_experience: "",
  });

  useEffect(() => {
    loadProfile();
    loadDepartments();

    // Real-time subscriptions for profile and faculty_details changes
    const setupRealtimeSubscriptions = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const channel = supabase
        .channel('faculty-profile-changes')
        .on('postgres_changes', { 
          event: '*', 
          schema: 'public', 
          table: 'profiles',
          filter: `id=eq.${session.user.id}`
        }, () => {
          loadProfile();
        })
        .on('postgres_changes', { 
          event: '*', 
          schema: 'public', 
          table: 'faculty_details',
          filter: `profile_id=eq.${session.user.id}`
        }, () => {
          loadProfile();
        })
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    };

    setupRealtimeSubscriptions();
  }, []);

  const loadProfile = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      navigate('/auth');
      return;
    }

    const [{ data: profileData, error: profileError }, { data: facultyDetails, error: detailsError }] =
      await Promise.all([
        sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle(),
        sb
          .from("faculty_details")
          .select("designation, blood_group, domain_specialization, teaching_experience")
          .eq("profile_id", session.user.id)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

    if (profileError) {
      console.error("Failed to load profile:", profileError);
      return;
    }

    // If there is no row yet in faculty_details, keep faculty-specific fields empty.
    if (detailsError) {
      console.warn("Failed to load faculty_details:", detailsError);
    }

    if (profileData) {
      setProfile(profileData);
      setFormData({
        full_name: profileData.full_name || "",
        email: profileData.email || "",
        department_id: profileData.department_id || "",
        profile_photo_url: profileData.profile_photo_url || "",
        designation: facultyDetails?.designation || "",
        blood_group: facultyDetails?.blood_group || "",
        domain_specialization: facultyDetails?.domain_specialization || "",
        teaching_experience: facultyDetails?.teaching_experience?.toString() || "",
      });
    }
  };

  const loadDepartments = async () => {
    const { data } = await sb.from('departments').select('*').order('name');
    setDepartments(data || []);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!['image/jpeg', 'image/jpg'].includes(file.type)) {
      toast({
        title: "Invalid file type",
        description: "Only JPG and JPEG files are allowed",
        variant: "destructive",
      });
      return;
    }

    // Validate file size (10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: "File too large",
        description: "Maximum file size is 10MB",
        variant: "destructive",
      });
      return;
    }

    try {
      setUploading(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const fileExt = file.name.split('.').pop();
      const filePath = `${session.user.id}/profile.${fileExt}`;

      // Delete old photo if exists
      if (formData.profile_photo_url) {
        const oldPath = formData.profile_photo_url.split('/').pop();
        await sb.storage.from('profile-photos').remove([`${session.user.id}/${oldPath}`]);
      }

      const { error: uploadError } = await sb.storage
        .from('profile-photos')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = sb.storage
        .from('profile-photos')
        .getPublicUrl(filePath);

      setFormData({ ...formData, profile_photo_url: publicUrl });

      toast({
        title: "Photo uploaded",
        description: "Profile photo uploaded successfully. Click Save to update.",
      });
    } catch (error) {
      toast({
        title: "Upload failed",
        description: "Failed to upload photo",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDeletePhoto = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session || !formData.profile_photo_url) return;

      const path = formData.profile_photo_url.split('/').slice(-2).join('/');
      await sb.storage.from('profile-photos').remove([path]);

      setFormData({ ...formData, profile_photo_url: "" });

      toast({
        title: "Photo deleted",
        description: "Profile photo deleted. Click Save to update.",
      });
    } catch (error) {
      toast({
        title: "Delete failed",
        description: "Failed to delete photo",
        variant: "destructive",
      });
    }
  };

  const handleSave = async () => {
    try {
      setLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      // Update profiles table
      const { error: profileError } = await sb
        .from('profiles')
        .update({
          full_name: formData.full_name,
          department_id: formData.department_id || null,
          profile_photo_url: formData.profile_photo_url || null,
        })
        .eq('id', session.user.id);

      if (profileError) throw profileError;

      // Update or insert faculty_details
      const { data: existingDetails } = await sb
        .from('faculty_details')
        .select('id')
        .eq('profile_id', session.user.id)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingDetails) {
        const { error: detailsError } = await sb
          .from('faculty_details')
          .update({
            designation: formData.designation || null,
            blood_group: formData.blood_group || null,
            domain_specialization: formData.domain_specialization || null,
            teaching_experience: formData.teaching_experience ? parseInt(formData.teaching_experience) : null,
          })
          .eq('profile_id', session.user.id);

        if (detailsError) throw detailsError;
      } else {
        const { error: insertError } = await sb
          .from('faculty_details')
          .insert({
            profile_id: session.user.id,
            designation: formData.designation || null,
            blood_group: formData.blood_group || null,
            domain_specialization: formData.domain_specialization || null,
            teaching_experience: formData.teaching_experience ? parseInt(formData.teaching_experience) : null,
          });

        if (insertError) throw insertError;
      }

      toast({
        title: "Profile updated",
        description: "Your profile has been updated successfully",
      });

      loadProfile();
     } catch (error: any) {
       console.error("Profile update failed:", error);
       toast({
         title: "Update failed",
         description: error?.message || "Failed to update profile",
         variant: "destructive",
       });
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
    toast({
      title: "Signed out",
      description: "You have been signed out successfully.",
    });
  };

  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Loading profile...</p>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <FacultySidebar />
        
        <div className="flex-1 flex flex-col">
          <AppHeader
            showSidebarTrigger
            userName={profile.full_name}
            userRole="Faculty Member"
            profilePhotoUrl={profile.profile_photo_url}
            onSignOut={handleSignOut}
            showBackButton
            onProfileClick={() => navigate('/faculty/profile')}
          />

          {/* Main Content */}
          <main className="flex-1 overflow-auto">
            <div className="container mx-auto px-4 py-8">
              <Card className="max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Personal Data</CardTitle>
          <CardDescription>View and update your profile information</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Photo Upload */}
          <div className="flex flex-col items-center space-y-4">
            <Avatar className="h-32 w-32">
              <AvatarImage src={formData.profile_photo_url} />
              <AvatarFallback>{formData.full_name.charAt(0)}</AvatarFallback>
            </Avatar>
            <div className="flex gap-2">
              <Label htmlFor="photo-upload" className="cursor-pointer">
                <Button type="button" variant="outline" size="sm" disabled={uploading} asChild>
                  <span>
                    <Upload className="h-4 w-4 mr-2" />
                    {uploading ? "Uploading..." : "Upload Photo"}
                  </span>
                </Button>
                <Input
                  id="photo-upload"
                  type="file"
                  accept=".jpg,.jpeg"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </Label>
              {formData.profile_photo_url && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDeletePhoto}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">JPG or JPEG only, max 10MB</p>
          </div>

          {/* Form Fields */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="full_name">Full Name</Label>
              <Input
                id="full_name"
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
              />
            </div>

            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                disabled
                className="bg-muted"
              />
            </div>

            <div>
              <Label htmlFor="department">Department</Label>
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
                      {dept.name} ({dept.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="designation">Designation</Label>
              <Input
                id="designation"
                type="text"
                value={formData.designation}
                onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                placeholder="e.g., Assistant Professor"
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
                  <SelectItem value="A+">A+</SelectItem>
                  <SelectItem value="A-">A-</SelectItem>
                  <SelectItem value="B+">B+</SelectItem>
                  <SelectItem value="B-">B-</SelectItem>
                  <SelectItem value="AB+">AB+</SelectItem>
                  <SelectItem value="AB-">AB-</SelectItem>
                  <SelectItem value="O+">O+</SelectItem>
                  <SelectItem value="O-">O-</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="domain_specialization">Domain Specialization</Label>
              <Input
                id="domain_specialization"
                type="text"
                value={formData.domain_specialization}
                onChange={(e) => setFormData({ ...formData, domain_specialization: e.target.value })}
                placeholder="e.g., Machine Learning, Web Development"
              />
            </div>

            <div>
              <Label htmlFor="teaching_experience">Teaching Experience (Years)</Label>
              <Input
                id="teaching_experience"
                type="number"
                min="0"
                value={formData.teaching_experience}
                onChange={(e) => setFormData({ ...formData, teaching_experience: e.target.value })}
                placeholder="e.g., 5"
              />
            </div>

          </div>

          <Button onClick={handleSave} disabled={loading} className="w-full">
            <Save className="h-4 w-4 mr-2" />
            {loading ? "Saving..." : "Save Changes"}
          </Button>
        </CardContent>
              </Card>
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default FacultyProfile;
