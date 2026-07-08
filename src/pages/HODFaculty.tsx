import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { HODSidebar } from "@/components/HODSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Search, Plus, Edit, Trash2, KeyRound, User } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface Faculty {
  id: string;
  full_name: string;
  email: string;
  profile_photo_url: string | null;
  department_id: string | null;
  faculty_details?: {
    designation: string | null;
    teaching_experience: number | null;
  }[];
}

export default function HODFaculty() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  const [profile, setProfile] = useState<any>(null);
  const [faculty, setFaculty] = useState<Faculty[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isCredentialsDialogOpen, setIsCredentialsDialogOpen] = useState(false);
  const [selectedFaculty, setSelectedFaculty] = useState<Faculty | null>(null);
  const [newFacultyData, setNewFacultyData] = useState({
    full_name: "",
    email: "",
    password: "",
    designation: "",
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
      return;
    }

    setProfile({ ...profileData, department_id: hodDetails.department_id });
    fetchFaculty(hodDetails.department_id);
  };

  const fetchFaculty = async (departmentId: string) => {
    setLoading(true);
    const { data, error } = await sb
      .from("profiles")
      .select(`
        id,
        full_name,
        email,
        profile_photo_url,
        department_id,
        faculty_details (designation, teaching_experience)
      `)
      .eq("role", "faculty")
      .eq("department_id", departmentId)
      .order("full_name");

    if (error) {
      toast({
        title: "Error",
        description: "Failed to fetch faculty",
        variant: "destructive",
      });
    } else {
      setFaculty(data || []);
    }
    setLoading(false);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  const handleAddFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!profile?.department_id) return;

    try {
      // Create user via edge function
      const { data, error } = await sb.functions.invoke("manage-faculty", {
        body: {
          action: "create",
          email: newFacultyData.email,
          password: newFacultyData.password,
          full_name: newFacultyData.full_name,
          department_id: profile.department_id,
          designation: newFacultyData.designation,
        },
      });

      if (error) throw error;

      toast({
        title: "Success",
        description: "Faculty member added successfully",
      });

      setIsAddDialogOpen(false);
      setNewFacultyData({ full_name: "", email: "", password: "", designation: "" });
      fetchFaculty(profile.department_id);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to add faculty",
        variant: "destructive",
      });
    }
  };

  const handleDeleteFaculty = async (facultyId: string) => {
    if (!confirm("Are you sure you want to delete this faculty member?")) return;

    try {
      const { error } = await sb.functions.invoke("manage-faculty", {
        body: { action: "delete", user_id: facultyId },
      });

      if (error) throw error;

      toast({
        title: "Success",
        description: "Faculty member deleted successfully",
      });

      if (profile?.department_id) {
        fetchFaculty(profile.department_id);
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to delete faculty",
        variant: "destructive",
      });
    }
  };

  const filteredFaculty = faculty.filter(
    (f) =>
      f.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      f.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (!profile) return null;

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
            onProfileClick={() => navigate("/hod/profile")}
          />
          <main className="flex-1 p-8 overflow-auto">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h1 className="text-3xl font-bold">Manage Faculty</h1>
                <p className="text-muted-foreground">Department faculty members</p>
              </div>
              <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Faculty
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add New Faculty</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleAddFaculty} className="space-y-4">
                    <div>
                      <Label htmlFor="full_name">Full Name *</Label>
                      <Input
                        id="full_name"
                        value={newFacultyData.full_name}
                        onChange={(e) =>
                          setNewFacultyData({ ...newFacultyData, full_name: e.target.value })
                        }
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="email">Email *</Label>
                      <Input
                        id="email"
                        type="email"
                        value={newFacultyData.email}
                        onChange={(e) =>
                          setNewFacultyData({ ...newFacultyData, email: e.target.value })
                        }
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="password">Password *</Label>
                      <Input
                        id="password"
                        type="password"
                        value={newFacultyData.password}
                        onChange={(e) =>
                          setNewFacultyData({ ...newFacultyData, password: e.target.value })
                        }
                        required
                        minLength={6}
                      />
                    </div>
                    <div>
                      <Label htmlFor="designation">Designation</Label>
                      <Input
                        id="designation"
                        value={newFacultyData.designation}
                        onChange={(e) =>
                          setNewFacultyData({ ...newFacultyData, designation: e.target.value })
                        }
                        placeholder="e.g., Assistant Professor"
                      />
                    </div>
                    <Button type="submit" className="w-full">
                      Add Faculty
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>

            <div className="relative mb-6">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Search faculty..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>

            <Card>
              <CardContent className="p-0">
                {loading ? (
                  <div className="text-center py-8 text-muted-foreground">Loading...</div>
                ) : filteredFaculty.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    No faculty members found
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Faculty</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Designation</TableHead>
                        <TableHead>Experience</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredFaculty.map((f) => (
                        <TableRow key={f.id}>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <Avatar className="h-10 w-10">
                                <AvatarImage src={f.profile_photo_url || undefined} />
                                <AvatarFallback>{f.full_name.charAt(0)}</AvatarFallback>
                              </Avatar>
                              <span className="font-medium">{f.full_name}</span>
                            </div>
                          </TableCell>
                          <TableCell>{f.email}</TableCell>
                          <TableCell>
                            {f.faculty_details?.[0]?.designation || "-"}
                          </TableCell>
                          <TableCell>
                            {f.faculty_details?.[0]?.teaching_experience
                              ? `${f.faculty_details[0].teaching_experience} years`
                              : "-"}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleDeleteFaculty(f.id)}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
