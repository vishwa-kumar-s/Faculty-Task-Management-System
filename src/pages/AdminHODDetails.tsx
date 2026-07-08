import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { AdminSidebar } from "@/components/AdminSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Search, Edit, Trash2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface HODDetail {
  id: string;
  profile_id: string;
  designation: string | null;
  teaching_experience: number | null;
  domain_specialization: string | null;
  blood_group: string | null;
  expected_hours_per_week: number | null;
  department_id: string | null;
  mobile_number: string | null;
  date_of_birth: string | null;
  profiles: {
    full_name: string;
    email: string;
    profile_photo_url: string | null;
    department_id: string | null;
  };
  departments: {
    name: string;
  } | null;
}

interface Department {
  id: string;
  name: string;
}

export default function AdminHODDetails() {
  const navigate = useNavigate();
  const { departmentId } = useParams<{ departmentId: string }>();
  const { toast } = useToast();
  const [hodDetails, setHodDetails] = useState<HODDetail[]>([]);
  const [currentDepartment, setCurrentDepartment] = useState<Department | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentHOD, setCurrentHOD] = useState<HODDetail | null>(null);
  const [formData, setFormData] = useState({
    designation: "",
    teaching_experience: "",
    domain_specialization: "",
    blood_group: "",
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
    fetchHODDetails();
    if (departmentId) {
      fetchCurrentDepartment();
    }

    // Real-time subscriptions
    const hodChannel = supabase
      .channel('hod-details-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'hod_details' }, () => {
        fetchHODDetails();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        fetchHODDetails();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(hodChannel);
    };
  }, [navigate, departmentId]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const fetchCurrentDepartment = async () => {
    if (!departmentId) return;
    const { data } = await supabase
      .from("departments")
      .select("id, name")
      .eq("id", departmentId)
      .single();
    setCurrentDepartment(data);
  };

  const fetchHODDetailsFallback = async () => {
    // Client-side fallback (avoids any DB relationship/foreign-table select)
    // NOTE: still relies on the existing auth check above to keep this admin-only.
    const { data: hodRows, error: hodErr } = await (supabase
      .from("hod_details" as any)
      .select(
        "id, profile_id, department_id, designation, teaching_experience, domain_specialization, blood_group, mobile_number, date_of_birth, created_at, updated_at"
      )
      .eq("department_id", departmentId as any) as any);

    if (hodErr) throw hodErr;

    const profileIds = (hodRows ?? []).map((r: any) => r.profile_id).filter(Boolean);

    const [{ data: profiles, error: profilesErr }, { data: departments, error: deptErr }] = await Promise.all([
      profileIds.length
        ? supabase
            .from("profiles" as any)
            .select("id, full_name, email, profile_photo_url, department_id")
            .in("id", profileIds)
        : Promise.resolve({ data: [], error: null } as any),
      departmentId
        ? supabase
            .from("departments" as any)
            .select("id, name")
            .eq("id", departmentId)
        : Promise.resolve({ data: [], error: null } as any),
    ]);

    if (profilesErr) throw profilesErr;
    if (deptErr) throw deptErr;

    const profilesAny = (profiles ?? []) as any[];
    const departmentsAny = (departments ?? []) as any[];

    const deptById = new Map<string, any>(departmentsAny.map((d: any) => [d.id, d]));
    const profileById = new Map<string, any>(profilesAny.map((p: any) => [p.id, p]));

    const merged: HODDetail[] = (hodRows ?? []).map((hd: any) => {
      const profile: any = profileById.get(hd.profile_id);
      const dept: any = deptById.get(hd.department_id);

      return {
        ...hd,
        profiles: {
          full_name: (profile?.full_name as string) || "Unknown",
          email: (profile?.email as string) || "",
          profile_photo_url: (profile?.profile_photo_url as string) ?? null,
          department_id: (profile?.department_id as string) ?? null,
        },
        departments: dept ? { name: (dept.name as string) } : null,
      };
    });

    setHodDetails(merged);
  };

  const fetchHODDetails = async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }

      await fetchHODDetailsFallback();
    } catch (err) {
      console.error("Unexpected error fetching HOD details:", err);
      toast({
        title: "Error",
        description: "Failed to fetch HOD details",
        variant: "destructive",
      });
    }
  };

  const handleEdit = (hod: HODDetail) => {
    setCurrentHOD(hod);
    setFormData({
      designation: hod.designation || "",
      teaching_experience: hod.teaching_experience?.toString() || "",
      domain_specialization: hod.domain_specialization || "",
      blood_group: hod.blood_group || "",
      mobile_number: hod.mobile_number || "",
      date_of_birth: hod.date_of_birth || "",
    });
    setIsEditOpen(true);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentHOD) return;

    try {
      const updateData: Record<string, any> = {
        designation: formData.designation || null,
        teaching_experience: formData.teaching_experience ? parseInt(formData.teaching_experience) : null,
        domain_specialization: formData.domain_specialization || null,
        blood_group: formData.blood_group || null,
        mobile_number: formData.mobile_number || null,
        date_of_birth: formData.date_of_birth || null,
      };

      const { error: updateError } = await (supabase
        .from("hod_details" as any)
        .update(updateData)
        .eq("id", currentHOD.id) as any);

      if (updateError) {
        toast({
          title: "Error",
          description: "Failed to update HOD details: " + updateError.message,
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Success",
        description: "HOD details updated successfully",
      });
      fetchHODDetails();
      setIsEditOpen(false);
    } catch (err) {
      toast({
        title: "Error",
        description: "Failed to update HOD details",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async (id: string) => {
    const { error } = await (supabase
      .from("hod_details" as any)
      .delete()
      .eq("id", id) as any);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to delete HOD details",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: "HOD details deleted successfully",
      });
      fetchHODDetails();
    }
  };

  const filteredHOD = hodDetails.filter(
    (hod) =>
      hod.profiles.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      hod.profiles.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      hod.designation?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const pageTitle = currentDepartment 
    ? `HOD Details - ${currentDepartment.name}` 
    : "HOD Details";

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AdminSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader showSidebarTrigger showAvatar={false} showBackButton onSignOut={handleSignOut} />
          <main className="flex-1 p-8">
            <div className="flex justify-between items-center mb-6">
              <h1 className="text-3xl font-bold">{pageTitle}</h1>
              <Button onClick={() => navigate(`/admin/add-hod-details?departmentId=${departmentId}`)}>
                Add HOD Details
              </Button>
            </div>
            
            <div className="mb-6">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input
                  placeholder="Search by name, email, or designation..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Photo</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Mobile</TableHead>
                    <TableHead>DOB</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Designation</TableHead>
                    <TableHead>Experience</TableHead>
                    <TableHead>Specialization</TableHead>
                    <TableHead>Blood Group</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredHOD.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                        No HOD found in this department
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredHOD.map((hod) => (
                      <TableRow key={hod.id}>
                        <TableCell>
                          <Avatar className="h-10 w-10">
                            <AvatarImage src={hod.profiles.profile_photo_url || undefined} />
                            <AvatarFallback>{hod.profiles.full_name.charAt(0)}</AvatarFallback>
                          </Avatar>
                        </TableCell>
                        <TableCell>{hod.profiles.full_name}</TableCell>
                        <TableCell>{hod.profiles.email}</TableCell>
                        <TableCell>{(hod as any).mobile_number || "N/A"}</TableCell>
                        <TableCell>{(hod as any).date_of_birth || "N/A"}</TableCell>
                        <TableCell>{hod.departments?.name || "N/A"}</TableCell>
                        <TableCell>{hod.designation || "N/A"}</TableCell>
                        <TableCell>{hod.teaching_experience || "N/A"}</TableCell>
                        <TableCell>{hod.domain_specialization || "N/A"}</TableCell>
                        <TableCell>{hod.blood_group || "N/A"}</TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Button variant="ghost" size="icon" onClick={() => handleEdit(hod)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => handleDelete(hod.id)}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Edit HOD Details</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleUpdate} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="designation">Designation</Label>
                      <Input
                        id="designation"
                        value={formData.designation}
                        onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label htmlFor="teaching_experience">Teaching Experience (years)</Label>
                      <Input
                        id="teaching_experience"
                        type="number"
                        value={formData.teaching_experience}
                        onChange={(e) => setFormData({ ...formData, teaching_experience: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label htmlFor="domain_specialization">Domain Specialization</Label>
                      <Input
                        id="domain_specialization"
                        value={formData.domain_specialization}
                        onChange={(e) => setFormData({ ...formData, domain_specialization: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label htmlFor="blood_group">Blood Group</Label>
                      <Input
                        id="blood_group"
                        value={formData.blood_group}
                        onChange={(e) => setFormData({ ...formData, blood_group: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label htmlFor="mobile_number">Mobile Number</Label>
                      <Input
                        id="mobile_number"
                        value={formData.mobile_number}
                        onChange={(e) => setFormData({ ...formData, mobile_number: e.target.value })}
                        placeholder="e.g., 9876543210"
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
                  <Button type="submit" className="w-full">Update HOD Details</Button>
                </form>
              </DialogContent>
            </Dialog>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
