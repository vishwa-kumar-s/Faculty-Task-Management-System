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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Search, Edit, Trash2, Plus } from "lucide-react";


interface Subject {
  id: string;
  name: string;
  code: string;
  credits: number | null;
}

const CREDIT_OPTIONS = ["0", "0.5", "1", "1.5", "2", "2.5", "3", "3.5", "4", "4.5", "5"];

export default function HODSubjects() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const sb = supabase as any;
  const [profile, setProfile] = useState<any>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [currentSubject, setCurrentSubject] = useState<Subject | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    credits: "3",
  });

  useEffect(() => {
    checkAuth();
    fetchSubjects();
  }, [navigate]);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      navigate("/auth");
      return;
    }

    const { data: hodDetails } = await sb
      .from("hod_details")
      .select("id, department_id")
      .eq("profile_id", session.user.id)
      .maybeSingle();

    if (!hodDetails) {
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

    const { data: profileData } = await sb
      .from("profiles")
      .select("*")
      .eq("id", session.user.id)
      .maybeSingle();

    if (profileData) {
      setProfile(profileData);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const fetchSubjects = async () => {
    const { data, error } = await sb
      .from("subjects")
      .select("id, name, code, credits")
      .order("code");

    if (error) {
      toast({
        title: "Error",
        description: "Failed to fetch subjects",
        variant: "destructive",
      });
    } else {
      setSubjects(data || []);
    }
  };

  const handleAdd = () => {
    setCurrentSubject(null);
    setFormData({ name: "", code: "", credits: "3" });
    setIsDialogOpen(true);
  };

  const handleEdit = (subject: Subject) => {
    setCurrentSubject(subject);
    const normalizedCredits = subject.credits !== null ? String(subject.credits) : "3";
    const safeCredits = CREDIT_OPTIONS.includes(normalizedCredits) ? normalizedCredits : "3";
    setFormData({
      name: subject.name,
      code: subject.code,
      credits: safeCredits,
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const creditsNum = Number.parseFloat(formData.credits);
    const isValidCredit =
      CREDIT_OPTIONS.includes(formData.credits) &&
      !Number.isNaN(creditsNum) &&
      creditsNum >= 0 &&
      creditsNum <= 5;

    if (!isValidCredit) {
      toast({
        title: "Error",
        description: "Please select a valid credit value",
        variant: "destructive",
      });
      return;
    }

    const subjectData = {
      name: formData.name,
      code: formData.code,
      credits: creditsNum,
    };

    if (currentSubject) {
      const { error } = await sb
        .from("subjects")
        .update(subjectData)
        .eq("id", currentSubject.id);

      if (error) {
        console.error("Update subject error:", error);
        toast({
          title: "Error",
          description: error.message || "Failed to update subject",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Success",
          description: "Subject updated successfully",
        });
        fetchSubjects();
        setIsDialogOpen(false);
      }
    } else {
      const { error } = await sb
        .from("subjects")
        .insert([subjectData]);

      if (error) {
        console.error("Insert subject error:", error);
        toast({
          title: "Error",
          description: error.message || "Failed to add subject",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Success",
          description: "Subject added successfully",
        });
        fetchSubjects();
        setIsDialogOpen(false);
      }
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this subject?")) return;

    const { error } = await sb
      .from("subjects")
      .delete()
      .eq("id", id);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to delete subject. Check if there are related records.",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: "Subject deleted successfully",
      });
      fetchSubjects();
    }
  };

  const filteredSubjects = subjects.filter(
    (subject) =>
      subject.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      subject.code.toLowerCase().includes(searchQuery.toLowerCase())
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
          <main className="flex-1 p-8">
            <div className="flex justify-between items-center mb-6">
              <h1 className="text-3xl font-bold">List of Subjects</h1>
              <Button onClick={handleAdd}>
                <Plus className="h-4 w-4 mr-2" />
                Add Subject
              </Button>
            </div>
            
            <div className="mb-6">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input
                  placeholder="Search subjects..."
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
                    <TableHead>Code</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Credits</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSubjects.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground">
                        No subjects found
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredSubjects.map((subject) => (
                      <TableRow key={subject.id}>
                        <TableCell className="font-medium">{subject.code}</TableCell>
                        <TableCell>{subject.name}</TableCell>
                        <TableCell>{subject.credits ?? 3}</TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Button variant="ghost" size="icon" onClick={() => handleEdit(subject)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => handleDelete(subject.id)}>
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

            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{currentSubject ? "Edit Subject" : "Add Subject"}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <Label htmlFor="code">Subject Code *</Label>
                    <Input
                      id="code"
                      value={formData.code}
                      onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                      placeholder="e.g., CS101, EE201"
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="name">Subject Name *</Label>
                    <Input
                      id="name"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g., Data Structures"
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="credits">Credits *</Label>
                    <Select
                      value={formData.credits}
                      onValueChange={(value) => setFormData({ ...formData, credits: value })}
                    >
                      <SelectTrigger id="credits">
                        <SelectValue placeholder="Select credits" />
                      </SelectTrigger>
                      <SelectContent>
                        {CREDIT_OPTIONS.map((option) => (
                          <SelectItem key={option} value={option}>{option}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="submit" className="w-full">
                    {currentSubject ? "Update Subject" : "Add Subject"}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
