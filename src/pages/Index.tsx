import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Users, Calendar, CheckCircle } from "lucide-react";
import collegeLogo from "@/assets/college-logo.png";

const Index = () => {
  const navigate = useNavigate();
  const sb = supabase as any;

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        const { data: profile } = await sb
          .from('profiles')
          .select('role')
          .eq('id', session.user.id)
          .maybeSingle();
        
        navigate(profile?.role === 'admin' ? '/admin' : '/faculty');
      }
    };
    checkAuth();
  }, [navigate]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/10 via-secondary/5 to-background">
      {/* Hero Section */}
      <div className="container mx-auto px-4 py-16">
        <nav className="flex items-center justify-between mb-16">
          <div className="flex items-center gap-3">
            <img src={collegeLogo} alt="College Logo" className="h-16 w-16 object-contain" />
            <div>
              <h1 className="text-xl font-bold">St. Peter's College of Engineering and Technology</h1>
              <p className="text-sm text-muted-foreground">Faculty Task Management System</p>
            </div>
          </div>
        </nav>

        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-5xl font-bold mb-6 bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            Faculty Task Management System
          </h2>
          <p className="text-xl text-muted-foreground mb-8">
            Streamline faculty schedules, automate substitutions, and track academic progress with our comprehensive management platform
          </p>
          <Button onClick={() => navigate('/auth')} size="lg" className="text-lg px-8">
            Sign In to Dashboard
          </Button>
        </div>

        {/* Features */}
        <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
          <div className="bg-card p-6 rounded-xl border shadow-sm hover:shadow-md transition-shadow">
            <div className="bg-primary/10 w-12 h-12 rounded-lg flex items-center justify-center mb-4">
              <Calendar className="h-6 w-6 text-primary" />
            </div>
            <h3 className="text-xl font-semibold mb-2">Smart Scheduling</h3>
            <p className="text-muted-foreground">
              Automated timetable management with intelligent class allocation and conflict detection
            </p>
          </div>

          <div className="bg-card p-6 rounded-xl border shadow-sm hover:shadow-md transition-shadow">
            <div className="bg-secondary/10 w-12 h-12 rounded-lg flex items-center justify-center mb-4">
              <Users className="h-6 w-6 text-secondary" />
            </div>
            <h3 className="text-xl font-semibold mb-2">Auto Substitution</h3>
            <p className="text-muted-foreground">
              Automatically assign substitute faculty based on availability and workload balance
            </p>
          </div>

          <div className="bg-card p-6 rounded-xl border shadow-sm hover:shadow-md transition-shadow">
            <div className="bg-accent/10 w-12 h-12 rounded-lg flex items-center justify-center mb-4">
              <CheckCircle className="h-6 w-6 text-accent" />
            </div>
            <h3 className="text-xl font-semibold mb-2">Progress Tracking</h3>
            <p className="text-muted-foreground">
              Monitor student assignments, projects, and workload analytics in real-time
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Index;
