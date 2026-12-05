export interface Medicine {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  timing: string;
  purpose: string;
  hindi_purpose?: string | null;
  instructions: string;
  unclear: boolean;
}

export interface AnalyzedPrescription {
  id: string;
  title: string;
  doctor_name?: string | null;
  prescription_date?: string | null;
  diagnosis?: string | null;
  summary: string;
  hindi_summary?: string | null;
  medicines: Medicine[];
  general_instructions: string[];
  hindi_instructions?: string[] | null;
  warnings: string[];
  created_at: string;
}

export interface SavedPrescription {
  id: string;
  prescription_data: AnalyzedPrescription;
  saved_at: string;
}
