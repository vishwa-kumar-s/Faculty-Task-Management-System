import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { AdminSidebar } from "@/components/AdminSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Search, Plus, Edit, Trash2, Key } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface FacultyCredential {
  id: string;
  full_name: string;
  email: string;
  department_id: string | null;
  departments: {
    name: string;
  } | null;
}

interface Department {
  id: string;
  name: string;
}

export default function AdminFacultyCredentials() {
  const navigate = useNavigate();
  const { departmentId } = useParams<{ departmentId: string }>();
  const { toast } = useToast();
  const [facultyList, setFacultyList] = useState<FacultyCredential[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [currentDepartment, setCurrentDepartment] = useState<Department | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [currentFaculty, setCurrentFaculty] = useState<FacultyCredential | null>(null);
  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    password: "",
    department_id: "",
  });
  const [newPassword, setNewPassword] = useState("");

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
    fetchFaculty();
    fetchDepartments();
    if (departmentId) {
      fetchCurrentDepartment();
      // Pre-set department for new faculty
      setFormData(prev => ({ ...prev, department_id: departmentId }));
    }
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

  const fetchFaculty = async () => {
    let query = supabase
      .from("profiles")
      .select(`
        id,
        full_name,
        email,
        department_id,
        departments(name)
      `)
      .eq("role", "faculty");

    // Filter by department if departmentId is provided
    if (departmentId) {
      query = query.eq("department_id", departmentId);
    }

    const { data, error } = await query;

    if (error) {
      toast({
        title: "Error",
        description: "Failed to fetch faculty list",
        variant: "destructive",
      });
    } else {
      setFacultyList(data || []);
    }
  };

  const fetchDepartments = async () => {
    const { data } = await supabase.from("departments").select("id, name");
    setDepartments(data || []);
  };

  const handleAddFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate form data
    if (!formData.full_name.trim()) {
      toast({
        title: "Error",
        description: "Full name is required",
        variant: "destructive",
      });
      return;
    }

    if (!formData.email.trim()) {
      toast({
        title: "Error",
        description: "Email is required",
        variant: "destructive",
      });
      return;
    }

    if (!formData.password || formData.password.length < 6) {
      toast({
        title: "Error",
        description: "Password must be at least 6 characters",
        variant: "destructive",
      });
      return;
    }
    
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast({
          title: "Error",
          description: "You must be logged in",
          variant: "destructive",
        });
        return;
      }

      console.log('Creating faculty with data:', {
        email: formData.email,
        full_name: formData.full_name,
        department_id: formData.department_id || null
      });

      const { data, error } = await supabase.functions.invoke('manage-faculty', {
        body: {
          action: 'create_faculty',
          email: formData.email.trim(),
          password: formData.password,
          full_name: formData.full_name.trim(),
          department_id: formData.department_id || null
        }
      });

      console.log('Faculty creation response:', { data, error });

      if (error) {
        console.error('Edge function error:', error);
        toast({
          title: "Error",
          description: error.message || "Failed to create faculty",
          variant: "destructive",
        });
        return;
      }

      if (data?.error) {
        console.error('Response error:', data.error);
        toast({
          title: "Error",
          description: data.error,
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Success",
        description: "Faculty member added successfully",
      });
      
      fetchFaculty();
      setIsAddOpen(false);
      setFormData({ 
        full_name: "", 
        email: "", 
        password: "", 
        department_id: departmentId || "" 
      });
    } catch (err) {
      console.error('Error creating faculty:', err);
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "An unexpected error occurred",
        variant: "destructive",
      });
    }
  };

  const handleEditFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentFaculty) return;

    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: formData.full_name,
        email: formData.email,
        department_id: formData.department_id || null,
      })
      .eq("id", currentFaculty.id);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to update faculty",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: "Faculty updated successfully",
      });
      fetchFaculty();
      setIsEditOpen(false);
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentFaculty) return;

    try {
      const { data, error } = await supabase.functions.invoke('manage-faculty', {
        body: {
          action: 'update_password',
          user_id: currentFaculty.id,
          new_password: newPassword
        }
      });

      if (error || data?.error) {
        toast({
          title: "Error",
          description: error?.message || data?.error || "Failed to update password",
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Success",
        description: "Password updated successfully",
      });
      setIsPasswordOpen(false);
      setNewPassword("");
    } catch (err) {
      console.error('Error updating password:', err);
      toast({
        title: "Error",
        description: "An unexpected error occurred",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('manage-faculty', {
        body: {
          action: 'delete_faculty',
          user_id: id
        }
      });

      if (error || data?.error) {
        toast({
          title: "Error",
          description: error?.message || data?.error || "Failed to delete faculty",
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Success",
        description: "Faculty deleted successfully",
      });
      fetchFaculty();
    } catch (err) {
      console.error('Error deleting faculty:', err);
      toast({
        title: "Error",
        description: "An unexpected error occurred",
        variant: "destructive",
      });
    }
  };

  const openEdit = (faculty: FacultyCredential) => {
    setCurrentFaculty(faculty);
    setFormData({
      full_name: faculty.full_name,
      email: faculty.email,
      password: "",
      department_id: faculty.department_id || "",
    });
    setIsEditOpen(true);
  };

  const openPasswordDialog = (faculty: FacultyCredential) => {
    setCurrentFaculty(faculty);
    setIsPasswordOpen(true);
  };

  const filteredFaculty = facultyList.filter(
    (faculty) =>
      faculty.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      faculty.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const pageTitle = currentDepartment 
    ? `Faculty Credentials - ${currentDepartment.name}` 
    : "Faculty Credentials";

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AdminSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader showSidebarTrigger showAvatar={false} showBackButton onSignOut={handleSignOut} />
          <main className="flex-1 p-8">
            <h1 className="text-3xl font-bold mb-6">{pageTitle}</h1>
            
            <div className="flex gap-4 mb-6">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input
                  placeholder="Search by name or email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                    Add New Faculty
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add New Faculty</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleAddFaculty} className="space-y-4">
                    <div>
                      <Label htmlFor="full_name">Full Name</Label>
                      <Input
                        id="full_name"
                        value={formData.full_name}
                        onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="email">Email</Label>
                      <Input
                        id="email"
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="password">Password</Label>
                      <Input
                        id="password"
                        type="password"
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        required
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
                              {dept.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <Button type="submit" className="w-full">Add Faculty</Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Faculty Name</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredFaculty.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                        No faculty members found in this department
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredFaculty.map((faculty) => (
                      <TableRow key={faculty.id}>
                        <TableCell>{faculty.full_name}</TableCell>
                        <TableCell>{faculty.departments?.name || "N/A"}</TableCell>
                        <TableCell>{faculty.email}</TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Button variant="ghost" size="icon" onClick={() => openEdit(faculty)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => openPasswordDialog(faculty)}>
                              <Key className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => handleDelete(faculty.id)}>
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
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Edit Faculty</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleEditFaculty} className="space-y-4">
                  <div>
                    <Label htmlFor="edit_full_name">Full Name</Label>
                    <Input
                      id="edit_full_name"
                      value={formData.full_name}
                      onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="edit_email">Email</Label>
                    <Input
                      id="edit_email"
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="edit_department">Department</Label>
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
                  <Button type="submit" className="w-full">Update Faculty</Button>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={isPasswordOpen} onOpenChange={setIsPasswordOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Set New Password</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSetPassword} className="space-y-4">
                  <div>
                    <Label htmlFor="new_password">New Password</Label>
                    <Input
                      id="new_password"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      minLength={6}
                    />
                  </div>
                  <Button type="submit" className="w-full">Update Password</Button>
                </form>
              </DialogContent>
            </Dialog>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
