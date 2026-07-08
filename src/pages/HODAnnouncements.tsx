import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Trash2, Megaphone, Calendar, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { HODSidebar } from "@/components/HODSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

interface Announcement {
  id: string;
  title: string;
  content: string;
  department_id: string | null;
  target_all_departments: boolean;
  expires_at: string | null;
  published: boolean;
  published_at: string | null;
  priority: string;
  created_at: string;
  departments?: { name: string } | null;
}

export default function HODAnnouncements() {
  const navigate = useNavigate();
  const sb = supabase as any;
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [profile, setProfile] = useState<any>(null);
  
  // Form state
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [expiryTime, setExpiryTime] = useState("");
  const [priority, setPriority] = useState("normal");

  useEffect(() => {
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
        toast.error("Department not assigned. Please contact administrator.");
        return;
      }
      
      setProfile({ ...profileData, department_id: hodDetails.department_id, departments: hodDetails.departments });
      loadAnnouncements(hodDetails.department_id);
    };

    checkAuth();
  }, [navigate]);

  const loadAnnouncements = async (departmentId: string) => {
    // Load announcements for this department only (created by HOD)
    const { data, error } = await sb
      .from("announcements")
      .select("*, departments(name)")
      .eq("department_id", departmentId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error loading announcements:", error);
      toast.error("Failed to load announcements");
      return;
    }

    setAnnouncements(data || []);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const resetForm = () => {
    setTitle("");
    setContent("");
    setExpiryDate("");
    setExpiryTime("");
    setPriority("normal");
  };

  const handleCreateAnnouncement = async () => {
    if (!title.trim() || !content.trim()) {
      toast.error("Please fill in title and content");
      return;
    }

    if (!expiryDate || !expiryTime) {
      toast.error("Please set an expiry date and time");
      return;
    }

    setIsLoading(true);

    try {
      const expiresAt = new Date(`${expiryDate}T${expiryTime}`).toISOString();
      
      if (new Date(expiresAt) <= new Date()) {
        toast.error("Expiry time must be in the future");
        setIsLoading(false);
        return;
      }

      // HOD announcements are always for their department only
      const { error } = await sb
        .from("announcements")
        .insert({
          title: title.trim(),
          content: content.trim(),
          target_all_departments: false,
          department_id: profile.department_id,
          expires_at: expiresAt,
          published: true,
          published_at: new Date().toISOString(),
          priority,
          author_id: profile.id,
        });

      if (error) {
        console.error("Error creating announcement:", error);
        toast.error("Failed to create announcement");
        return;
      }

      toast.success("Announcement published successfully!");
      resetForm();
      setIsDialogOpen(false);
      loadAnnouncements(profile.department_id);
    } catch (error) {
      console.error("Error creating announcement:", error);
      toast.error("Failed to create announcement");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!confirm("Are you sure you want to delete this announcement?")) {
      return;
    }

    const { error } = await sb
      .from("announcements")
      .delete()
      .eq("id", id);

    if (error) {
      console.error("Error deleting announcement:", error);
      toast.error("Failed to delete announcement");
      return;
    }

    toast.success("Announcement deleted");
    if (profile?.department_id) loadAnnouncements(profile.department_id);
  };

  const isExpired = (expiresAt: string | null) => {
    if (!expiresAt) return false;
    return new Date(expiresAt) < new Date();
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case "high":
        return <Badge variant="destructive">High</Badge>;
      case "low":
        return <Badge variant="secondary">Low</Badge>;
      default:
        return <Badge variant="outline">Normal</Badge>;
    }
  };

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
            onProfileClick={() => navigate('/hod/profile')}
          />
          <main className="flex-1 p-8">
            <div className="flex justify-between items-center mb-6">
              <div>
                <div className="flex items-center gap-3">
                  <Megaphone className="h-8 w-8 text-primary" />
                  <h1 className="text-3xl font-bold">Announcements</h1>
                </div>
                <p className="text-muted-foreground mt-1">{profile.departments?.name} Department</p>
              </div>
              <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogTrigger asChild>
                  <Button onClick={resetForm}>
                    <Plus className="h-4 w-4 mr-2" />
                    New Announcement
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-lg">
                  <DialogHeader>
                    <DialogTitle>Create Department Announcement</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="title">Title</Label>
                      <Input
                        id="title"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Announcement title"
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="content">Message</Label>
                      <Textarea
                        id="content"
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        placeholder="Announcement message..."
                        rows={4}
                      />
                    </div>

                    <div className="p-3 bg-muted rounded-lg">
                      <p className="text-sm text-muted-foreground">
                        This announcement will be sent to all faculty members in <strong>{profile.departments?.name}</strong> department.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="expiryDate">Expiry Date</Label>
                        <div className="relative">
                          <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="expiryDate"
                            type="date"
                            value={expiryDate}
                            onChange={(e) => setExpiryDate(e.target.value)}
                            className="pl-10"
                            min={new Date().toISOString().split('T')[0]}
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="expiryTime">Expiry Time</Label>
                        <div className="relative">
                          <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="expiryTime"
                            type="time"
                            value={expiryTime}
                            onChange={(e) => setExpiryTime(e.target.value)}
                            className="pl-10"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>Priority</Label>
                      <Select value={priority} onValueChange={setPriority}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="low">Low</SelectItem>
                          <SelectItem value="normal">Normal</SelectItem>
                          <SelectItem value="high">High</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <Button 
                      onClick={handleCreateAnnouncement} 
                      className="w-full"
                      disabled={isLoading}
                    >
                      {isLoading ? "Publishing..." : "Publish Announcement"}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Published</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {announcements.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                        No announcements yet. Create your first announcement!
                      </TableCell>
                    </TableRow>
                  ) : (
                    announcements.map((announcement) => (
                      <TableRow key={announcement.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{announcement.title}</p>
                            <p className="text-sm text-muted-foreground line-clamp-1">
                              {announcement.content}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>{getPriorityBadge(announcement.priority)}</TableCell>
                        <TableCell className="text-sm">
                          {announcement.published_at 
                            ? new Date(announcement.published_at).toLocaleDateString()
                            : "-"}
                        </TableCell>
                        <TableCell className="text-sm">
                          {announcement.expires_at 
                            ? new Date(announcement.expires_at).toLocaleString()
                            : "Never"}
                        </TableCell>
                        <TableCell>
                          {isExpired(announcement.expires_at) ? (
                            <Badge variant="secondary">Expired</Badge>
                          ) : announcement.published ? (
                            <Badge variant="default">Active</Badge>
                          ) : (
                            <Badge variant="outline">Draft</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteAnnouncement(announcement.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
