export type UserRole = 'student' | 'doctor' | 'admin';
export type PriorityLevel = 'urgent' | 'moderate' | 'low';
export type ComplaintStatus = 'pending' | 'in_progress' | 'resolved';
export type AppointmentStatus = 'pending' | 'approved' | 'completed' | 'rejected';
export type DoctorStatus = 'pending' | 'approved' | 'suspended';
export type StudentStatus = 'active' | 'suspended';
export type AvailabilityStatus = 'online' | 'busy' | 'offline';

export interface DbUser {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  role: UserRole;
  created_at: Date;
}

export interface DbStudent {
  id: string;
  matric_no: string;
  department: string;
  level: number;
  phone: string | null;
  status: StudentStatus;
}

export interface DbDoctor {
  id: string;
  specialization: string;
  phone: string | null;
  availability: AvailabilityStatus;
  rating: number;
  status: DoctorStatus;
}

export interface DbComplaint {
  id: string;
  student_id: string;
  student_name: string;
  description: string;
  symptoms: string[];
  priority: PriorityLevel;
  status: ComplaintStatus;
  ai_analysis: string | null;
  doctor_id: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface DbAppointment {
  id: string;
  student_id: string;
  student_name: string;
  doctor_id: string;
  doctor_name: string;
  date: Date;
  time: string;
  status: AppointmentStatus;
  reason: string;
  notes: string | null;
  created_at: Date;
}

export interface DbPrescription {
  id: string;
  student_id: string;
  student_name: string;
  doctor_id: string;
  doctor_name: string;
  medication: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string | null;
  issued_at: Date;
}

export interface DbMedicalRecord {
  id: string;
  student_id: string;
  title: string;
  category: string;
  description: string;
  date: Date;
  doctor_name: string | null;
  attachments: string[];
  created_at: Date;
}

export interface DbConversation {
  id: string;
  participant_a: string;
  participant_b: string;
  created_at: Date;
}

export interface DbMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  is_read: boolean;
  created_at: Date;
}

/** JWT payload shape */
export interface JwtPayload {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}
