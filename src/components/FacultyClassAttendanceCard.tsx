import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Clock, MapPin, CheckCircle2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface TimetableClass {
  id: string;
  start_time: string;
  end_time: string;
  classroom: string;
  subjects: { name: string; code: string };
  departments: { name: string; code: string };
  year_of_study?: number;
  section?: string;
}

interface AttendanceRecord {
  timetable_id: string;
  status: string;
}

interface Props {
  classItem: TimetableClass;
  attendanceRecord?: AttendanceRecord;
  onMarkReached: (timetableId: string) => Promise<void>;
  isMarking: boolean;
}

export const FacultyClassAttendanceCard = ({
  classItem,
  attendanceRecord,
  onMarkReached,
  isMarking,
}: Props) => {
  const [currentTime, setCurrentTime] = useState(new Date());

  // Update current time every second for accurate button state
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const { isClickable, hasExpired, isMarked, timeStatus } = useMemo(() => {
    const now = currentTime;
    const todayStr = now.toISOString().split("T")[0];

    // Parse start time
    const [startHour, startMin] = classItem.start_time.split(":").map(Number);
    const classStartTime = new Date(`${todayStr}T${classItem.start_time}`);
    const tenMinutesAfterStart = new Date(classStartTime.getTime() + 10 * 60 * 1000);

    const isMarked = !!attendanceRecord;
    const isWithinWindow = now >= classStartTime && now <= tenMinutesAfterStart;
    const hasExpired = now > tenMinutesAfterStart && !isMarked;
    const isClickable = isWithinWindow && !isMarked;

    // Calculate time until clickable or remaining time
    let timeStatus = "";
    if (now < classStartTime) {
      const diff = classStartTime.getTime() - now.getTime();
      const mins = Math.ceil(diff / 60000);
      timeStatus = `Starts in ${mins} min${mins > 1 ? "s" : ""}`;
    } else if (isWithinWindow && !isMarked) {
      const remaining = tenMinutesAfterStart.getTime() - now.getTime();
      const secs = Math.ceil(remaining / 1000);
      const mins = Math.floor(secs / 60);
      const secsRemaining = secs % 60;
      timeStatus = `${mins}:${secsRemaining.toString().padStart(2, "0")} remaining`;
    }

    return { isClickable, hasExpired, isMarked, timeStatus };
  }, [currentTime, classItem.start_time, attendanceRecord]);

  const getCardClassName = () => {
    if (isMarked) {
      return "bg-green-500/20 border-green-500/50";
    }
    if (hasExpired) {
      return "bg-red-500/20 border-red-500/50";
    }
    return "bg-card";
  };

  return (
    <Card className={cn("transition-all duration-300", getCardClassName())}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="space-y-1 flex-1">
            <div className="flex items-center gap-2">
              <p className="font-semibold text-lg">{classItem.subjects.name}</p>
              {isMarked && (
                <CheckCircle2 className="h-5 w-5 text-green-600" />
              )}
              {hasExpired && (
                <XCircle className="h-5 w-5 text-red-600" />
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {classItem.subjects.code} • {classItem.departments.name}
            </p>
            {(classItem.year_of_study || classItem.section) && (
              <p className="text-xs text-muted-foreground">
                Year {classItem.year_of_study}
                {classItem.section && ` • Section ${classItem.section}`}
              </p>
            )}
          </div>

          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-4 text-sm">
              <div className="flex items-center gap-1">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span>
                  {classItem.start_time.slice(0, 5)} - {classItem.end_time.slice(0, 5)}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <MapPin className="h-4 w-4 text-muted-foreground" />
                <span>{classItem.classroom}</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {timeStatus && !isMarked && !hasExpired && (
                <span className="text-xs text-muted-foreground">{timeStatus}</span>
              )}
              
              <Button
                size="sm"
                variant={isMarked ? "outline" : hasExpired ? "destructive" : "default"}
                disabled={!isClickable || isMarking}
                onClick={() => onMarkReached(classItem.id)}
                className={cn(
                  "min-w-[120px]",
                  isMarked && "bg-green-600 hover:bg-green-700 text-white border-green-600"
                )}
              >
                {isMarking ? (
                  "Marking..."
                ) : isMarked ? (
                  "Reached ✓"
                ) : hasExpired ? (
                  "Missed"
                ) : (
                  "Reached Class"
                )}
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
