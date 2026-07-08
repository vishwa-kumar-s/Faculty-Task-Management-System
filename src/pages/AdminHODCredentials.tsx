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

interface HODCredential {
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

export default function AdminHODCredentials() {
  const navigate = useNavigate();
  const { departmentId } = useParams<{ departmentId: string }>();
  const { toast } = useToast();
  const [hodList, setHodList] = useState<HODCredential[]>([]);
  const [currentDepartment, setCurrentDepartment] = useState<Department | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [currentHOD, setCurrentHOD] = useState<HODCredential | null>(null);
  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    password: "",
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
    fetchHOD();
    if (departmentId) {
      fetchCurrentDepartment();
    }

    // Real-time subscriptions for syncing data
    const hodChannel = supabase
      .channel('hod-credentials-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'hod_details' }, () => {
        fetchHOD();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        fetchHOD();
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

  const fetchHOD = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }

      const { data, error } = await supabase.functions.invoke('manage-hod', {
        body: {
          action: 'list_hods',
          department_id: departmentId || null,
        },
      });

      if (error) {
        console.error('Edge function error:', error);
        toast({
          title: "Error",
          description: error.message || "Failed to fetch HOD list",
          variant: "destructive",
        });
        return;
      }

      if (data?.error) {
        console.error('API error:', data.error);
        toast({
          title: "Error",
          description: data.error,
          variant: "destructive",
        });
        return;
      }

      setHodList((data?.hods || []) as any);
    } catch (err) {
      console.error('Unexpected error fetching HOD list:', err);
      toast({
        title: "Error",
        description: "Failed to fetch HOD list",
        variant: "destructive",
      });
    }
  };

  const handleAddHOD = async (e: React.FormEvent) => {
    e.preventDefault();
    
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

      const { data, error } = await supabase.functions.invoke('manage-hod', {
        body: {
          action: 'create_hod',
          email: formData.email.trim(),
          password: formData.password,
          full_name: formData.full_name.trim(),
          department_id: departmentId || null
        }
      });

      if (error) {
        toast({
          title: "Error",
          description: error.message || "Failed to create HOD",
          variant: "destructive",
        });
        return;
      }

      if (data?.error) {
        toast({
          title: "Error",
          description: data.error,
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Success",
        description: "HOD added successfully",
      });
      
      fetchHOD();
      setIsAddOpen(false);
      setFormData({ full_name: "", email: "", password: "" });
    } catch (err) {
      console.error('Error creating HOD:', err);
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "An unexpected error occurred",
        variant: "destructive",
      });
    }
  };

  const handleEditHOD = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentHOD) return;

    const full_name = formData.full_name.trim();
    const email = formData.email.trim().toLowerCase();

    if (!full_name) {
      toast({
        title: "Error",
        description: "Full name is required",
        variant: "destructive",
      });
      return;
    }

    if (!email) {
      toast({
        title: "Error",
        description: "Email is required",
        variant: "destructive",
      });
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke('manage-hod', {
        body: {
          action: 'update_hod',
          user_id: currentHOD.id,
          full_name,
          email,
          department_id: departmentId || null,
        },
      });

      if (error || data?.error) {
        toast({
          title: "Error",
          description: error?.message || data?.error || "Failed to update HOD",
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Success",
        description: "HOD updated successfully",
      });

      fetchHOD();
      setIsEditOpen(false);
    } catch (err) {
      console.error('Error updating HOD:', err);
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "An unexpected error occurred",
        variant: "destructive",
      });
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentHOD) return;

    try {
      const { data, error } = await supabase.functions.invoke('manage-hod', {
        body: {
          action: 'update_password',
          user_id: currentHOD.id,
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
      const { data, error } = await supabase.functions.invoke('manage-hod', {
        body: {
          action: 'delete_hod',
          user_id: id
        }
      });

      if (error || data?.error) {
        toast({
          title: "Error",
          description: error?.message || data?.error || "Failed to delete HOD",
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Success",
        description: "HOD deleted successfully",
      });
      fetchHOD();
    } catch (err) {
      console.error('Error deleting HOD:', err);
      toast({
        title: "Error",
        description: "An unexpected error occurred",
        variant: "destructive",
      });
    }
  };

  const openEdit = (hod: HODCredential) => {
    setCurrentHOD(hod);
    setFormData({
      full_name: hod.full_name,
      email: hod.email,
      password: "",
    });
    setIsEditOpen(true);
  };

  const openPasswordDialog = (hod: HODCredential) => {
    setCurrentHOD(hod);
    setIsPasswordOpen(true);
  };

  const filteredHOD = hodList.filter(
    (hod) =>
      hod.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      hod.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const pageTitle = currentDepartment 
    ? `HOD Credentials - ${currentDepartment.name}` 
    : "HOD Credentials";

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
                    Add HOD
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add New HOD</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleAddHOD} className="space-y-4">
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
                    <p className="text-sm text-muted-foreground">
                      HOD will be assigned to: {currentDepartment?.name || "No department"}
                    </p>
                    <Button type="submit" className="w-full">Add HOD</Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>HOD Name</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredHOD.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                        No HOD found in this department
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredHOD.map((hod) => (
                      <TableRow key={hod.id}>
                        <TableCell>{hod.full_name}</TableCell>
                        <TableCell>{hod.departments?.name || "N/A"}</TableCell>
                        <TableCell>{hod.email}</TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Button variant="ghost" size="icon" onClick={() => openEdit(hod)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => openPasswordDialog(hod)}>
                              <Key className="h-4 w-4" />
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
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Edit HOD</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleEditHOD} className="space-y-4">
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
                  <Button type="submit" className="w-full">Update HOD</Button>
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
