import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Calendar } from "lucide-react";
import { cn } from "@/lib/utils";

const PERIODS = [
  { num: 1, time: "8.30-9.30" },
  { num: 2, time: "9.30-10.25" },
  { num: 3, time: "10.35-11.30" },
  { num: 4, time: "11.30-12.25" },
  { num: 5, time: "1.15-2.10" },
  { num: 6, time: "2.10-3.05" },
  { num: 7, time: "3.05-4.00" },
];

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

interface TimetableEntry {
  id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  year_of_study: number | null;
  section: string | null;
  classroom: string;
  subjects: {
    name: string;
    code: string;
  };
  departments: {
    name: string;
    code: string;
  } | null;
}

interface FacultyWeeklyScheduleTableProps {
  timetable: TimetableEntry[];
  facultyDepartmentId?: string;
}

export function FacultyWeeklyScheduleTable({ timetable, facultyDepartmentId }: FacultyWeeklyScheduleTableProps) {
  // Helper function to check if a time falls within a period
  const getMatchingPeriod = (startTime: string): number | null => {
    // Convert time string to comparable format
    const parseTime = (time: string) => {
      const [hours, minutes] = time.replace('.', ':').split(/[:\.]/).map(Number);
      return hours * 60 + (minutes || 0);
    };
    
    const entryStart = parseTime(startTime);
    
    for (const period of PERIODS) {
      const [periodStart] = period.time.split('-');
      const periodStartMins = parseTime(periodStart);
      // Allow 15 minute tolerance for matching
      if (Math.abs(entryStart - periodStartMins) <= 15) {
        return period.num;
      }
    }
    return null;
  };

  // Group timetable data by day and period
  const getEntriesForCell = (dayIndex: number, periodNum: number): TimetableEntry[] => {
    // dayIndex is 0-5 for Mon-Sat, but day_of_week in DB is 1-6 for Mon-Sat (0 is Sunday)
    const dbDayOfWeek = dayIndex + 1; // Convert to 1-based (Mon=1, Tue=2, etc.)
    return timetable.filter((entry) => {
      if (entry.day_of_week !== dbDayOfWeek) return false;
      const matchedPeriod = getMatchingPeriod(entry.start_time);
      return matchedPeriod === periodNum;
    });
  };

  const renderCellContent = (entries: TimetableEntry[]) => {
    if (entries.length === 0) return null;

    return (
      <div className="space-y-1">
        {entries.map((entry, idx) => {
          const isOtherDept = facultyDepartmentId && entry.departments && 
            entry.departments.code !== facultyDepartmentId;
          
          return (
            <div key={idx} className="text-xs leading-tight">
              <div className="font-semibold text-foreground">{entry.subjects.code}</div>
              {entry.year_of_study && (
                <div className="text-muted-foreground">
                  Year {entry.year_of_study}
                </div>
              )}
              {entry.section && (
                <div className="text-muted-foreground">
                  {entry.section}
                </div>
              )}
              {entry.classroom && (
                <div className="text-muted-foreground">{entry.classroom}</div>
              )}
              {isOtherDept && entry.departments && (
                <div className="text-primary font-medium">({entry.departments.code})</div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  if (timetable.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Calendar className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
          <p className="text-lg font-medium mb-2">No classes scheduled</p>
          <p className="text-sm text-muted-foreground">Your timetable is empty. Contact admin for schedule.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-primary" />
          Weekly Schedule
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table className="border-collapse border border-border text-sm">
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="border border-border p-2 font-semibold text-center min-w-[80px]">
                  DAY/HR
                </TableHead>
                {PERIODS.map((period) => (
                  <TableHead 
                    key={period.num} 
                    className="border border-border p-2 text-center min-w-[100px]"
                  >
                    <div className="font-semibold">{period.num}</div>
                    <div className="text-xs text-muted-foreground font-normal">{period.time}</div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {DAYS.map((day, dayIdx) => (
                <TableRow key={day}>
                  <TableCell className="border border-border p-2 font-semibold bg-muted/30 text-center">
                    {day}
                  </TableCell>
                  {PERIODS.map((period) => {
                    const entries = getEntriesForCell(dayIdx, period.num);
                    const hasClass = entries.length > 0;
                    
                    return (
                      <TableCell
                        key={period.num}
                        className={cn(
                          "border border-border p-2 text-center min-w-[100px] h-[70px] align-top",
                          hasClass && "bg-muted/20"
                        )}
                      >
                        {renderCellContent(entries)}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="mt-4 text-xs text-muted-foreground">
          <p><strong>Legend:</strong> Subject Code | Year | Section | Room | (Dept if other)</p>
        </div>
      </CardContent>
    </Card>
  );
}
