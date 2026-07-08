import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Trash2, Megaphone, Calendar, Clock, Building2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { AdminSidebar } from "@/components/AdminSidebar";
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
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";

interface Department {
  id: string;
  name: string;
}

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

export default function AdminAnnouncements() {
  const navigate = useNavigate();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<any>(null);
  
  // Form state
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [targetAllDepartments, setTargetAllDepartments] = useState(true);
  const [selectedDepartment, setSelectedDepartment] = useState<string>("");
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

      setUserId(session.user.id);

      const { data: profileData } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .single();

      if (profileData?.role !== "admin") {
        navigate("/faculty");
        return;
      }
      
      setProfile(profileData);
    };

    checkAuth();
    loadAnnouncements();
    loadDepartments();
  }, [navigate]);

  const loadAnnouncements = async () => {
    const { data, error } = await supabase
      .from("announcements")
      .select("*, departments(name)")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error loading announcements:", error);
      toast.error("Failed to load announcements");
      return;
    }

    setAnnouncements(data || []);
  };

  const loadDepartments = async () => {
    const { data, error } = await supabase
      .from("departments")
      .select("id, name")
      .order("name");

    if (error) {
      console.error("Error loading departments:", error);
      return;
    }

    setDepartments(data || []);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const resetForm = () => {
    setTitle("");
    setContent("");
    setTargetAllDepartments(true);
    setSelectedDepartment("");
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

    if (!targetAllDepartments && !selectedDepartment) {
      toast.error("Please select a department or choose all departments");
      return;
    }

    setIsLoading(true);

    try {
      const expiresAt = new Date(`${expiryDate}T${expiryTime}`).toISOString();
      
      // Validate expiry is in the future
      if (new Date(expiresAt) <= new Date()) {
        toast.error("Expiry time must be in the future");
        setIsLoading(false);
        return;
      }

      const { error } = await supabase
        .from("announcements")
        .insert({
          title: title.trim(),
          content: content.trim(),
          target_all_departments: targetAllDepartments,
          department_id: targetAllDepartments ? null : selectedDepartment,
          expires_at: expiresAt,
          published: true,
          published_at: new Date().toISOString(),
          priority,
          author_id: userId,
        });

      if (error) {
        console.error("Error creating announcement:", error);
        toast.error("Failed to create announcement");
        return;
      }

      toast.success("Announcement published successfully!");
      resetForm();
      setIsDialogOpen(false);
      loadAnnouncements();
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

    const { error } = await supabase
      .from("announcements")
      .delete()
      .eq("id", id);

    if (error) {
      console.error("Error deleting announcement:", error);
      toast.error("Failed to delete announcement");
      return;
    }

    toast.success("Announcement deleted");
    loadAnnouncements();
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
        <AdminSidebar />
        <div className="flex-1 flex flex-col">
          <AppHeader showSidebarTrigger showAvatar={false} showBackButton onSignOut={handleSignOut} userName={profile.full_name} userRole="Administrator" />
          <main className="flex-1 p-8">
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center gap-3">
                <Megaphone className="h-8 w-8 text-primary" />
                <h1 className="text-3xl font-bold">Announcements</h1>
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
                    <DialogTitle>Create New Announcement</DialogTitle>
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

                    <div className="space-y-2">
                      <Label>Target Audience</Label>
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="allDepartments"
                          checked={targetAllDepartments}
                          onCheckedChange={(checked) => {
                            setTargetAllDepartments(checked === true);
                            if (checked) setSelectedDepartment("");
                          }}
                        />
                        <label htmlFor="allDepartments" className="text-sm">
                          All Departments
                        </label>
                      </div>
                      
                      {!targetAllDepartments && (
                        <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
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
                      )}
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
                    <TableHead>Target</TableHead>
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
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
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
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Building2 className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm">
                              {announcement.target_all_departments 
                                ? "All Departments" 
                                : announcement.departments?.name || "Unknown"}
                            </span>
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
