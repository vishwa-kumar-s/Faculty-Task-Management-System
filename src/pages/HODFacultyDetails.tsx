import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { HODSidebar } from "@/components/HODSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Search, Edit, Trash2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface FacultyDetail {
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

export default function HODFacultyDetails() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  const [profile, setProfile] = useState<any>(null);
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [currentDepartment, setCurrentDepartment] = useState<Department | null>(null);
  const [facultyDetails, setFacultyDetails] = useState<FacultyDetail[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentFaculty, setCurrentFaculty] = useState<FacultyDetail | null>(null);
  const [formData, setFormData] = useState({
    designation: "",
    teaching_experience: "",
    domain_specialization: "",
    blood_group: "",
    expected_hours_per_week: "20",
    department_id: "",
    mobile_number: "",
    date_of_birth: "",
  });

  useEffect(() => {
    checkAuth();
  }, [navigate]);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      navigate("/auth");
      return;
    }

    const { data: hodDetails } = await sb
      .from("hod_details")
      .select("id, department_id, departments(id, name)")
      .eq("profile_id", session.user.id)
      .maybeSingle();

    if (!hodDetails) {
      const { data: adminRole } = await sb
        .from("user_roles")
        .select("role")
        .eq("user_id", session.user.id)
        .eq("role", "admin")
        .maybeSingle();

      if (adminRole) navigate("/admin");
      else navigate("/faculty");
      return;
    }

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
    setDepartmentId(hodDetails.department_id);
    setCurrentDepartment(hodDetails.departments);
    fetchFacultyDetails(hodDetails.department_id);
    fetchDepartments();
  };

  const fetchFacultyDetails = async (deptId: string) => {
    const { data, error } = await sb
      .from("faculty_details")
      .select(`
        *,
        profiles!inner(full_name, email, profile_photo_url, department_id),
        departments(name)
      `)
      .eq("department_id", deptId);

    if (error) {
      toast({ title: "Error", description: "Failed to fetch faculty details", variant: "destructive" });
    } else {
      setFacultyDetails(data || []);
    }
  };

  const fetchDepartments = async () => {
    const { data } = await sb.from("departments").select("id, name");
    setDepartments(data || []);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const handleEdit = (faculty: FacultyDetail) => {
    setCurrentFaculty(faculty);
    setFormData({
      designation: faculty.designation || "",
      teaching_experience: faculty.teaching_experience?.toString() || "",
      domain_specialization: faculty.domain_specialization || "",
      blood_group: faculty.blood_group || "",
      expected_hours_per_week: faculty.expected_hours_per_week?.toString() || "20",
      department_id: faculty.department_id || "",
      mobile_number: faculty.mobile_number || "",
      date_of_birth: faculty.date_of_birth || "",
    });
    setIsEditOpen(true);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentFaculty) return;

    const updateData: any = {
      designation: formData.designation || null,
      teaching_experience: formData.teaching_experience ? parseInt(formData.teaching_experience) : null,
      domain_specialization: formData.domain_specialization || null,
      blood_group: formData.blood_group || null,
      expected_hours_per_week: formData.expected_hours_per_week ? parseInt(formData.expected_hours_per_week) : 20,
      department_id: formData.department_id || null,
      mobile_number: formData.mobile_number || null,
      date_of_birth: formData.date_of_birth || null,
    };

    const { error: detailsError } = await sb
      .from("faculty_details")
      .update(updateData)
      .eq("id", currentFaculty.id);

    if (detailsError) {
      toast({ title: "Error", description: "Failed to update faculty details: " + detailsError.message, variant: "destructive" });
      return;
    }

    await sb
      .from("profiles")
      .update({ department_id: formData.department_id || null })
      .eq("id", currentFaculty.profile_id);

    toast({ title: "Success", description: "Faculty details updated successfully" });
    if (departmentId) fetchFacultyDetails(departmentId);
    setIsEditOpen(false);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this faculty details?")) return;
    const { error } = await sb.from("faculty_details").delete().eq("id", id);

    if (error) {
      toast({ title: "Error", description: "Failed to delete faculty details", variant: "destructive" });
    } else {
      toast({ title: "Success", description: "Faculty details deleted successfully" });
      if (departmentId) fetchFacultyDetails(departmentId);
    }
  };

  const filteredFaculty = facultyDetails.filter(
    (faculty) =>
      faculty.profiles.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      faculty.profiles.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      faculty.designation?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (!profile) return null;

  const pageTitle = currentDepartment ? `Faculty Details - ${currentDepartment.name}` : "Faculty Details";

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
            <div className="flex justify-between items-center mb-6">
              <h1 className="text-3xl font-bold">{pageTitle}</h1>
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
                  {filteredFaculty.map((faculty) => (
                    <TableRow key={faculty.id}>
                      <TableCell>
                        <Avatar className="h-10 w-10">
                          <AvatarImage src={faculty.profiles.profile_photo_url || undefined} />
                          <AvatarFallback>{faculty.profiles.full_name.charAt(0)}</AvatarFallback>
                        </Avatar>
                      </TableCell>
                      <TableCell>{faculty.profiles.full_name}</TableCell>
                      <TableCell>{faculty.profiles.email}</TableCell>
                      <TableCell>{(faculty as any).mobile_number || "N/A"}</TableCell>
                      <TableCell>{(faculty as any).date_of_birth || "N/A"}</TableCell>
                      <TableCell>{faculty.departments?.name || "N/A"}</TableCell>
                      <TableCell>{faculty.designation || "N/A"}</TableCell>
                      <TableCell>{faculty.teaching_experience || "N/A"}</TableCell>
                      <TableCell>{faculty.domain_specialization || "N/A"}</TableCell>
                      <TableCell>{faculty.blood_group || "N/A"}</TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button variant="ghost" size="icon" onClick={() => handleEdit(faculty)}>
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => handleDelete(faculty.id)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Edit Faculty Details</DialogTitle>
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
                      <Label htmlFor="expected_hours_per_week">Expected Hours/Week</Label>
                      <Input
                        id="expected_hours_per_week"
                        type="number"
                        value={formData.expected_hours_per_week}
                        onChange={(e) => setFormData({ ...formData, expected_hours_per_week: e.target.value })}
                      />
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
                  <Button type="submit" className="w-full">Update Faculty Details</Button>
                </form>
              </DialogContent>
            </Dialog>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
