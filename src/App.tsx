import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import AdminDashboard from "./pages/AdminDashboard";
import AdminDepartments from "./pages/AdminDepartments";
import AdminFacultyDepartments from "./pages/AdminFacultyDepartments";
import AdminFacultyFeatures from "./pages/AdminFacultyFeatures";
import AdminFacultyDetails from "./pages/AdminFacultyDetails";
import AdminFacultyAttendance from "./pages/AdminFacultyAttendance";
import AdminFacultyCredentials from "./pages/AdminFacultyCredentials";
import AdminStudentsDepartments from "./pages/AdminStudentsDepartments";
import AdminStudentsFeatures from "./pages/AdminStudentsFeatures";
import AdminStudentDetails from "./pages/AdminStudentDetails";
import AdminStudentProgress from "./pages/AdminStudentProgress";
import AdminStudentRecords from "./pages/AdminStudentRecords";
import AdminStudentAttendance from "./pages/AdminStudentAttendance";
import AdminSubjects from "./pages/AdminSubjects";
import AdminTimetable from "./pages/AdminTimetable";
import AdminTimetableManagement from "./pages/AdminTimetableManagement";
import AdminTasks from "./pages/AdminTasks";
import AdminAnnouncements from "./pages/AdminAnnouncements";
import AdminAlterations from "./pages/AdminAlterations";
import FacultyDashboard from "./pages/FacultyDashboard";
import FacultyProfile from "./pages/FacultyProfile";
import FacultyStudents from "./pages/FacultyStudents";
import FacultyViewStudents from "./pages/FacultyViewStudents";
import FacultyStudentRecords from "./pages/FacultyStudentRecords";
import FacultyStudentProgress from "./pages/FacultyStudentProgress";
import FacultyTasks from "./pages/FacultyTasks";
import FacultyStudentAttendance from "./pages/FacultyStudentAttendance";
import FacultyAlteration from "./pages/FacultyAlteration";
import FacultyMarkClassAttendance from "./pages/FacultyMarkClassAttendance";
import FacultyViewTimetable from "./pages/FacultyViewTimetable";
import AdminAddFacultyDetails from "./pages/AdminAddFacultyDetails";
import AdminHODDepartments from "./pages/AdminHODDepartments";
import AdminHODFeatures from "./pages/AdminHODFeatures";
import AdminHODDetails from "./pages/AdminHODDetails";
import AdminHODCredentials from "./pages/AdminHODCredentials";
import AdminAddHODDetails from "./pages/AdminAddHODDetails";
import AdminHODAttendance from "./pages/AdminHODAttendance";
import NotFound from "./pages/NotFound";
import HODDashboard from "./pages/HODDashboard";
import HODProfile from "./pages/HODProfile";
import HODFaculty from "./pages/HODFaculty";
import HODFacultyFeatures from "./pages/HODFacultyFeatures";
import HODFacultyDetails from "./pages/HODFacultyDetails";
import HODFacultyAttendance from "./pages/HODFacultyAttendance";
import HODFacultyCredentials from "./pages/HODFacultyCredentials";
import HODStudents from "./pages/HODStudents";
import HODStudentsFeatures from "./pages/HODStudentsFeatures";
import HODStudentDetails from "./pages/HODStudentDetails";
import HODStudentRecords from "./pages/HODStudentRecords";
import HODStudentAttendance from "./pages/HODStudentAttendance";
import HODSubjects from "./pages/HODSubjects";
import HODTimetable from "./pages/HODTimetable";
import HODTimetableManagement from "./pages/HODTimetableManagement";
import HODTasks from "./pages/HODTasks";
import HODAlterations from "./pages/HODAlterations";
import HODAnnouncements from "./pages/HODAnnouncements";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/departments" element={<AdminDepartments />} />
          {/* Faculty routes with department selection */}
          <Route path="/admin/faculty" element={<AdminFacultyDepartments />} />
          <Route path="/admin/faculty/department/:departmentId" element={<AdminFacultyFeatures />} />
          <Route path="/admin/faculty/department/:departmentId/details" element={<AdminFacultyDetails />} />
          <Route path="/admin/faculty/department/:departmentId/attendance" element={<AdminFacultyAttendance />} />
          <Route path="/admin/faculty/department/:departmentId/credentials" element={<AdminFacultyCredentials />} />
          <Route path="/admin/add-faculty-details" element={<AdminAddFacultyDetails />} />
          {/* HOD routes with department selection */}
          <Route path="/admin/hod" element={<AdminHODDepartments />} />
          <Route path="/admin/hod/department/:departmentId" element={<AdminHODFeatures />} />
          <Route path="/admin/hod/department/:departmentId/details" element={<AdminHODDetails />} />
          <Route path="/admin/hod/department/:departmentId/credentials" element={<AdminHODCredentials />} />
          <Route path="/admin/hod/department/:departmentId/attendance" element={<AdminHODAttendance />} />
          <Route path="/admin/add-hod-details" element={<AdminAddHODDetails />} />
          {/* Students routes with department selection */}
          <Route path="/admin/students" element={<AdminStudentsDepartments />} />
          <Route path="/admin/students/department/:departmentId" element={<AdminStudentsFeatures />} />
          <Route path="/admin/students/department/:departmentId/details" element={<AdminStudentDetails />} />
          <Route path="/admin/students/department/:departmentId/records" element={<AdminStudentRecords />} />
          <Route path="/admin/students/department/:departmentId/attendance" element={<AdminStudentAttendance />} />
          <Route path="/admin/students/progress" element={<AdminStudentProgress />} />
          <Route path="/admin/subjects" element={<AdminSubjects />} />
          <Route path="/admin/timetable" element={<AdminTimetable />} />
          <Route path="/admin/timetable/:departmentId" element={<AdminTimetableManagement />} />
          <Route path="/admin/tasks" element={<AdminTasks />} />
          <Route path="/admin/announcements" element={<AdminAnnouncements />} />
          <Route path="/admin/alterations" element={<AdminAlterations />} />
          <Route path="/faculty" element={<FacultyDashboard />} />
          <Route path="/faculty/profile" element={<FacultyProfile />} />
          <Route path="/faculty/students" element={<FacultyStudents />} />
          <Route path="/faculty/students/view" element={<FacultyViewStudents />} />
          <Route path="/faculty/students/records" element={<FacultyStudentRecords />} />
          <Route path="/faculty/students/progress" element={<FacultyStudentProgress />} />
          <Route path="/faculty/tasks" element={<FacultyTasks />} />
          <Route path="/faculty/attendance" element={<FacultyStudentAttendance />} />
          <Route path="/faculty/class-attendance" element={<FacultyMarkClassAttendance />} />
          <Route path="/faculty/timetable" element={<FacultyViewTimetable />} />
          <Route path="/faculty/alteration" element={<FacultyAlteration />} />
          {/* HOD Routes */}
          <Route path="/hod" element={<HODDashboard />} />
          <Route path="/hod/profile" element={<HODProfile />} />
          {/* HOD Faculty Management - mirrors Admin structure */}
          <Route path="/hod/faculty" element={<HODFaculty />} />
          <Route path="/hod/faculty/features" element={<HODFacultyFeatures />} />
          <Route path="/hod/faculty/details" element={<HODFacultyDetails />} />
          <Route path="/hod/faculty/attendance" element={<HODFacultyAttendance />} />
          <Route path="/hod/faculty/credentials" element={<HODFacultyCredentials />} />
          {/* HOD Student Management - mirrors Admin structure */}
          <Route path="/hod/students" element={<HODStudents />} />
          <Route path="/hod/students/features" element={<HODStudentsFeatures />} />
          <Route path="/hod/students/details" element={<HODStudentDetails />} />
          <Route path="/hod/students/records" element={<HODStudentRecords />} />
          <Route path="/hod/students/attendance" element={<HODStudentAttendance />} />
          <Route path="/hod/subjects" element={<HODSubjects />} />
          <Route path="/hod/timetable" element={<HODTimetable />} />
          <Route path="/hod/timetable/:departmentId" element={<HODTimetableManagement />} />
          <Route path="/hod/tasks" element={<HODTasks />} />
          <Route path="/hod/alterations" element={<HODAlterations />} />
          <Route path="/hod/announcements" element={<HODAnnouncements />} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
