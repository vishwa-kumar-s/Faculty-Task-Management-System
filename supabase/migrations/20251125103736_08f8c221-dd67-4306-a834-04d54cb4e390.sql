-- Seed dummy data for testing

-- Insert departments if they don't exist
INSERT INTO public.departments (name, code) VALUES 
  ('Computer Science', 'CSE'),
  ('Information Technology', 'IT'),
  ('Electronics', 'ECE'),
  ('Mechanical', 'MECH'),
  ('Civil', 'CIVIL')
ON CONFLICT (code) DO NOTHING;

-- Insert dummy students (80 students across different years)
DO $$
DECLARE
  dept_id UUID;
  i INT;
BEGIN
  SELECT id INTO dept_id FROM public.departments WHERE code = 'CSE' LIMIT 1;
  
  FOR i IN 1..80 LOOP
    INSERT INTO public.students (full_name, roll_number, email, phone, year_of_study, section, department_id)
    VALUES (
      'Student ' || i,
      '2024CSE' || LPAD(i::text, 3, '0'),
      'student' || i || '@college.edu',
      '+91' || (9000000000 + i)::text,
      CASE 
        WHEN i <= 20 THEN 1 
        WHEN i <= 40 THEN 2 
        WHEN i <= 60 THEN 3 
        ELSE 4 
      END,
      CASE 
        WHEN i % 3 = 0 THEN 'A' 
        WHEN i % 3 = 1 THEN 'B' 
        ELSE 'C' 
      END,
      dept_id
    )
    ON CONFLICT (roll_number) DO NOTHING;
  END LOOP;
END $$;

-- Insert subjects for CSE department
DO $$
DECLARE
  dept_id UUID;
BEGIN
  SELECT id INTO dept_id FROM public.departments WHERE code = 'CSE' LIMIT 1;
  
  INSERT INTO public.subjects (name, code, department_id) VALUES
    ('Data Structures', 'CS201', dept_id),
    ('Algorithms', 'CS202', dept_id),
    ('Database Systems', 'CS301', dept_id),
    ('Operating Systems', 'CS302', dept_id),
    ('Computer Networks', 'CS401', dept_id),
    ('Software Engineering', 'CS402', dept_id),
    ('Artificial Intelligence', 'CS501', dept_id),
    ('Machine Learning', 'CS502', dept_id)
  ON CONFLICT (code) DO NOTHING;
END $$;

-- Add sample student attendance records
DO $$
DECLARE
  student_rec RECORD;
  subject_rec RECORD;
  random_status TEXT;
  days_back INT;
BEGIN
  FOR student_rec IN (SELECT id FROM public.students LIMIT 20) LOOP
    FOR subject_rec IN (SELECT id FROM public.subjects LIMIT 3) LOOP
      FOR days_back IN 0..7 LOOP
        random_status := CASE WHEN random() > 0.2 THEN 'present' ELSE 'absent' END;
        
        INSERT INTO public.student_attendance (student_id, subject_id, date, status, marked_by)
        VALUES (
          student_rec.id,
          subject_rec.id,
          CURRENT_DATE - days_back,
          random_status,
          (SELECT id FROM public.profiles WHERE role = 'faculty' LIMIT 1)
        )
        ON CONFLICT DO NOTHING;
      END LOOP;
    END LOOP;
  END LOOP;
END $$;

-- Add sample student progress records
DO $$
DECLARE
  student_rec RECORD;
  subject_rec RECORD;
BEGIN
  FOR student_rec IN (SELECT id FROM public.students LIMIT 30) LOOP
    FOR subject_rec IN (SELECT id FROM public.subjects LIMIT 4) LOOP
      INSERT INTO public.student_progress (
        student_id, 
        subject_id, 
        assignment_1, 
        assignment_2,
        seminar_1,
        internal_1_marks,
        internal_2_marks,
        attendance_percentage,
        lab_marks,
        co_curricular_activities,
        extra_curricular_activities
      )
      VALUES (
        student_rec.id,
        subject_rec.id,
        random() > 0.3,
        random() > 0.4,
        random() > 0.5,
        (random() * 20 + 10)::INT,
        (random() * 20 + 10)::INT,
        (random() * 30 + 70)::NUMERIC(5,2),
        (random() * 20 + 10)::INT,
        (random() * 5)::INT,
        (random() * 5)::INT
      )
      ON CONFLICT DO NOTHING;
    END LOOP;
  END LOOP;
END $$;