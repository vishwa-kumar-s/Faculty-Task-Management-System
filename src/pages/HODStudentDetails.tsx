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
import { Search, Edit, Trash2, Plus } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Student {
  id: string;
  full_name: string;
  roll_number: string;
  email: string | null;
  phone: string | null;
  year_of_study: number | null;
  section: string | null;
  department_id: string | null;
  departments: { name: string; } | null;
}

interface Department {
  id: string;
  name: string;
}

export default function HODStudentDetails() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  const [profile, setProfile] = useState<any>(null);
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [currentDepartment, setCurrentDepartment] = useState<Department | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [yearFilter, setYearFilter] = useState("all");
  const [sectionFilter, setSectionFilter] = useState("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [currentStudent, setCurrentStudent] = useState<Student | null>(null);
  const [formData, setFormData] = useState({
    full_name: "", roll_number: "", email: "", phone: "", year_of_study: "", section: "", department_id: "",
  });

  const uniqueSections = [...new Set(students.map(s => s.section).filter(Boolean))] as string[];

  useEffect(() => {
    checkAuth();
  }, [navigate]);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { navigate("/auth"); return; }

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
    fetchStudents(hodDetails.department_id);
    fetchDepartments();
  };

  const handleSignOut = async () => { await supabase.auth.signOut(); navigate('/'); };

  const fetchStudents = async (deptId: string) => {
    const { data, error } = await sb.from("students").select(`*, departments(name)`).eq("department_id", deptId).order("roll_number");
    if (error) { toast({ title: "Error", description: "Failed to fetch students", variant: "destructive" }); }
    else { setStudents(data || []); }
  };

  const fetchDepartments = async () => {
    const { data } = await sb.from("departments").select("id, name");
    setDepartments(data || []);
  };

  const handleAdd = () => {
    setCurrentStudent(null);
    setFormData({ full_name: "", roll_number: "", email: "", phone: "", year_of_study: "", section: "", department_id: departmentId || "" });
    setIsDialogOpen(true);
  };

  const handleEdit = (student: Student) => {
    setCurrentStudent(student);
    setFormData({ full_name: student.full_name, roll_number: student.roll_number, email: student.email || "", phone: student.phone || "", year_of_study: student.year_of_study?.toString() || "", section: student.section || "", department_id: student.department_id || "" });
    setIsDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const studentData = { full_name: formData.full_name, roll_number: formData.roll_number, email: formData.email || null, phone: formData.phone || null, year_of_study: parseInt(formData.year_of_study) || null, section: formData.section || null, department_id: formData.department_id || null };
    if (currentStudent) {
      const { error } = await sb.from("students").update(studentData).eq("id", currentStudent.id);
      if (error) { toast({ title: "Error", description: "Failed to update student", variant: "destructive" }); }
      else { toast({ title: "Success", description: "Student updated successfully" }); if (departmentId) fetchStudents(departmentId); setIsDialogOpen(false); }
    } else {
      const { error } = await sb.from("students").insert([studentData]);
      if (error) { toast({ title: "Error", description: "Failed to add student", variant: "destructive" }); }
      else { toast({ title: "Success", description: "Student added successfully" }); if (departmentId) fetchStudents(departmentId); setIsDialogOpen(false); }
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this student?")) return;
    const { error } = await sb.from("students").delete().eq("id", id);
    if (error) { toast({ title: "Error", description: "Failed to delete student", variant: "destructive" }); }
    else { toast({ title: "Success", description: "Student deleted successfully" }); if (departmentId) fetchStudents(departmentId); }
  };

  const filteredStudents = students.filter((student) => {
    const matchesSearch = student.full_name.toLowerCase().includes(searchQuery.toLowerCase()) || student.roll_number.toLowerCase().includes(searchQuery.toLowerCase()) || student.email?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesYear = yearFilter === "all" || student.year_of_study?.toString() === yearFilter;
    const matchesSection = sectionFilter === "all" || student.section === sectionFilter;
    return matchesSearch && matchesYear && matchesSection;
  });

  if (!profile) return null;

  const pageTitle = currentDepartment ? `Student Details - ${currentDepartment.name}` : "Student Details";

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
              <Button onClick={handleAdd}><Plus className="h-4 w-4 mr-2" />Add Student</Button>
            </div>
            <div className="mb-6 flex flex-col md:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input placeholder="Search by name, roll number, or email..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10" />
              </div>
              <Select value={yearFilter} onValueChange={setYearFilter}>
                <SelectTrigger className="w-full md:w-40"><SelectValue placeholder="Year" /></SelectTrigger>
                <SelectContent><SelectItem value="all">All Years</SelectItem><SelectItem value="1">1st Year</SelectItem><SelectItem value="2">2nd Year</SelectItem><SelectItem value="3">3rd Year</SelectItem><SelectItem value="4">4th Year</SelectItem></SelectContent>
              </Select>
              <Select value={sectionFilter} onValueChange={setSectionFilter}>
                <SelectTrigger className="w-full md:w-40"><SelectValue placeholder="Section" /></SelectTrigger>
                <SelectContent><SelectItem value="all">All Sections</SelectItem>{uniqueSections.map(section => (<SelectItem key={section} value={section}>{section}</SelectItem>))}</SelectContent>
              </Select>
            </div>
            <div className="rounded-md border">
              <Table>
                <TableHeader><TableRow><TableHead>Roll Number</TableHead><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Phone</TableHead><TableHead>Department</TableHead><TableHead>Year</TableHead><TableHead>Section</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader>
                <TableBody>
                  {filteredStudents.map((student) => (
                    <TableRow key={student.id}>
                      <TableCell>{student.roll_number}</TableCell><TableCell>{student.full_name}</TableCell><TableCell>{student.email || "N/A"}</TableCell><TableCell>{student.phone || "N/A"}</TableCell><TableCell>{student.departments?.name || "N/A"}</TableCell><TableCell>{student.year_of_study || "N/A"}</TableCell><TableCell>{student.section || "N/A"}</TableCell>
                      <TableCell><div className="flex gap-2"><Button variant="ghost" size="icon" onClick={() => handleEdit(student)}><Edit className="h-4 w-4" /></Button><Button variant="ghost" size="icon" onClick={() => handleDelete(student.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button></div></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogContent className="max-w-2xl">
                <DialogHeader><DialogTitle>{currentStudent ? "Edit Student" : "Add Student"}</DialogTitle></DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label htmlFor="full_name">Full Name *</Label><Input id="full_name" value={formData.full_name} onChange={(e) => setFormData({ ...formData, full_name: e.target.value })} required /></div>
                    <div><Label htmlFor="roll_number">Roll Number *</Label><Input id="roll_number" value={formData.roll_number} onChange={(e) => setFormData({ ...formData, roll_number: e.target.value })} required /></div>
                    <div><Label htmlFor="email">Email</Label><Input id="email" type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} /></div>
                    <div><Label htmlFor="phone">Phone</Label><Input id="phone" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} /></div>
                    <div><Label htmlFor="year_of_study">Year of Study</Label><Select value={formData.year_of_study} onValueChange={(value) => setFormData({ ...formData, year_of_study: value })}><SelectTrigger><SelectValue placeholder="Select year" /></SelectTrigger><SelectContent><SelectItem value="1">1st Year</SelectItem><SelectItem value="2">2nd Year</SelectItem><SelectItem value="3">3rd Year</SelectItem><SelectItem value="4">4th Year</SelectItem></SelectContent></Select></div>
                    <div><Label htmlFor="section">Section</Label><Input id="section" value={formData.section} onChange={(e) => setFormData({ ...formData, section: e.target.value })} /></div>
                    <div className="col-span-2"><Label htmlFor="department_id">Department</Label><Select value={formData.department_id} onValueChange={(value) => setFormData({ ...formData, department_id: value })}><SelectTrigger><SelectValue placeholder="Select department" /></SelectTrigger><SelectContent>{departments.map((dept) => (<SelectItem key={dept.id} value={dept.id}>{dept.name}</SelectItem>))}</SelectContent></Select></div>
                  </div>
                  <Button type="submit" className="w-full">{currentStudent ? "Update Student" : "Add Student"}</Button>
                </form>
              </DialogContent>
            </Dialog>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
