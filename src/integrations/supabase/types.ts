export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      import_student_logins: {
        Row: {
          failed_attempts: number | null
          locked_until: string | null
          password: string | null
          student_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          failed_attempts?: number | null
          locked_until?: string | null
          password?: string | null
          student_id: string
          updated_at?: string | null
        }
        Update: {
          failed_attempts?: number | null
          locked_until?: string | null
          password?: string | null
          student_id?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      marks: {
        Row: {
          academic_year: string
          grade: number
          id: string
          score: number
          semester: number
          student_id: string
          subject_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year?: string
          grade: number
          id?: string
          score: number
          semester: number
          student_id: string
          subject_id: string
          updated_at?: string
        }
        Update: {
          academic_year?: string
          grade?: number
          id?: string
          score?: number
          semester?: number
          student_id?: string
          subject_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marks_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marks_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
        }
        Relationships: []
      }
      result_submissions: {
        Row: {
          academic_year: string
          admin_note: string
          grade: number
          id: string
          note: string
          reviewed_at: string | null
          section: string
          semester: number
          status: string
          submitted_at: string
          submitted_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          admin_note?: string
          grade: number
          id?: string
          note?: string
          reviewed_at?: string | null
          section: string
          semester: number
          status?: string
          submitted_at?: string
          submitted_by?: string | null
          updated_at?: string
        }
        Update: {
          academic_year?: string
          admin_note?: string
          grade?: number
          id?: string
          note?: string
          reviewed_at?: string | null
          section?: string
          semester?: number
          status?: string
          submitted_at?: string
          submitted_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      school_settings: {
        Row: {
          automatic_academic_year: boolean
          current_academic_year: string
          document_logo: string
          id: number
          pass_mark: number
          principal_name: string
          registrar_name: string
          registration_open: boolean
          school_name: string
          school_name_local: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          automatic_academic_year?: boolean
          current_academic_year?: string
          document_logo?: string
          id?: number
          pass_mark?: number
          principal_name?: string
          registrar_name?: string
          registration_open?: boolean
          school_name?: string
          school_name_local?: string
          updated_at?: string
        }
        Update: {
          automatic_academic_year?: boolean
          current_academic_year?: string
          document_logo?: string
          id?: number
          pass_mark?: number
          principal_name?: string
          registrar_name?: string
          registration_open?: boolean
          school_name?: string
          school_name_local?: string
          updated_at?: string
        }
        Relationships: []
      }
      student_enrollments: {
        Row: {
          academic_year: string
          created_at: string
          grade: number
          id: string
          section: string
          status: string
          stream: string | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          created_at?: string
          grade: number
          id?: string
          section: string
          status?: string
          stream?: string | null
          student_id: string
        }
        Update: {
          academic_year?: string
          created_at?: string
          grade?: number
          id?: string
          section?: string
          status?: string
          stream?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_logins: {
        Row: {
          failed_attempts: number
          locked_until: string | null
          password: string
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          failed_attempts?: number
          locked_until?: string | null
          password?: string
          student_id: string
          updated_at?: string
        }
        Update: {
          failed_attempts?: number
          locked_until?: string | null
          password?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_logins_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_registrations: {
        Row: {
          academic_year: string
          created_at: string
          date_of_birth: string | null
          full_name: string
          gender: string
          grade: number
          guardian_name: string | null
          id: string
          phone: string | null
          previous_school: string | null
          reviewed_at: string | null
          status: string
          stream: string | null
          student_id: string | null
        }
        ComputedFields: never
        Insert: {
          academic_year?: string
          created_at?: string
          date_of_birth?: string | null
          full_name: string
          gender: string
          grade: number
          guardian_name?: string | null
          id?: string
          phone?: string | null
          previous_school?: string | null
          reviewed_at?: string | null
          status?: string
          stream?: string | null
          student_id?: string | null
        }
        Update: {
          academic_year?: string
          created_at?: string
          date_of_birth?: string | null
          full_name?: string
          gender?: string
          grade?: number
          guardian_name?: string | null
          id?: string
          phone?: string | null
          previous_school?: string | null
          reviewed_at?: string | null
          status?: string
          stream?: string | null
          student_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_registrations_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          academic_year: string
          admission_date: string | null
          admission_number: string | null
          created_at: string
          date_of_birth: string | null
          full_name: string
          gender: string
          grade: number
          id: string
          photo_path: string | null
          section: string
          status: string
          stream: string | null
          student_code: string
          updated_at: string
          verification_token: string
        }
        ComputedFields: never
        Insert: {
          academic_year?: string
          admission_date?: string | null
          admission_number?: string | null
          created_at?: string
          date_of_birth?: string | null
          full_name: string
          gender: string
          grade: number
          id?: string
          photo_path?: string | null
          section?: string
          status?: string
          stream?: string | null
          student_code: string
          updated_at?: string
          verification_token?: string
        }
        Update: {
          academic_year?: string
          admission_date?: string | null
          admission_number?: string | null
          created_at?: string
          date_of_birth?: string | null
          full_name?: string
          gender?: string
          grade?: number
          id?: string
          photo_path?: string | null
          section?: string
          status?: string
          stream?: string | null
          student_code?: string
          updated_at?: string
          verification_token?: string
        }
        Relationships: []
      }
      subject_submissions: {
        Row: {
          academic_year: string
          grade: number
          id: string
          note: string
          review_note: string
          section: string
          semester: number
          status: string
          subject_id: string
          submitted_at: string
          submitted_by: string | null
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          grade: number
          id?: string
          note?: string
          review_note?: string
          section: string
          semester: number
          status?: string
          subject_id: string
          submitted_at?: string
          submitted_by?: string | null
        }
        Update: {
          academic_year?: string
          grade?: number
          id?: string
          note?: string
          review_note?: string
          section?: string
          semester?: number
          status?: string
          subject_id?: string
          submitted_at?: string
          submitted_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subject_submissions_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          code: string
          created_at: string
          grades: number[]
          id: string
          name: string
          sort_order: number
          streams: string[]
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          grades?: number[]
          id?: string
          name: string
          sort_order?: number
          streams?: string[]
        }
        Update: {
          code?: string
          created_at?: string
          grades?: number[]
          id?: string
          name?: string
          sort_order?: number
          streams?: string[]
        }
        Relationships: []
      }
      teacher_classes: {
        Row: {
          created_at: string
          grade: number
          id: string
          is_homeroom: boolean
          section: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          grade: number
          id?: string
          is_homeroom?: boolean
          section: string
          teacher_id: string
        }
        Update: {
          created_at?: string
          grade?: number
          id?: string
          is_homeroom?: boolean
          section?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_classes_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_subjects: {
        Row: {
          class_id: string
          id: string
          subject_id: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          id?: string
          subject_id: string
        }
        Update: {
          class_id?: string
          id?: string
          subject_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_subjects_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "teacher_classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_subjects_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      teachers: {
        Row: {
          contact_email: string | null
          created_at: string
          full_name: string
          id: string
          legacy_user_id: string | null
          phone: string | null
          qualification: string | null
          user_id: string | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          contact_email?: string | null
          created_at?: string
          full_name: string
          id?: string
          legacy_user_id?: string | null
          phone?: string | null
          qualification?: string | null
          user_id?: string | null
          username?: string | null
        }
        Update: {
          contact_email?: string | null
          created_at?: string
          full_name?: string
          id?: string
          legacy_user_id?: string | null
          phone?: string | null
          qualification?: string | null
          user_id?: string | null
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "teachers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_registration: {
        Args: { _code: string; _registration: string; _section: string }
        Returns: string
      }
      check_student_login: {
        Args: { _code: string; _password: string }
        Returns: {
          authorized: boolean
          locked_until: string
          student_id: string
        }[]
      }
      cumulative_averages: {
        Args: Record<PropertyKey, never>
        Returns: {
          cumulative_average: number
          student_id: string
          years_count: number
        }[]
      }
      current_school_year: { Args: Record<PropertyKey, never>; Returns: string }
      ethiopian_academic_year: { Args: { _date: string }; Returns: string }
      forward_class_results: {
        Args: {
          _grade: number
          _note?: string
          _section: string
          _semester: number
        }
        Returns: undefined
      }
      gen_student_password: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_homeroom: {
        Args: { _grade: number; _section: string; _uid: string }
        Returns: boolean
      }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      is_teacher_of: {
        Args: { _grade: number; _section: string; _user_id: string }
        Returns: boolean
      }
      next_academic_year: { Args: { _year: string }; Returns: string }
      promote_students: {
        Args: { _ids: string[] }
        Returns: {
          graduated: number
          promoted: number
          skipped: number
        }[]
      }
      registration_is_open: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      subject_workflow: {
        Args: {
          _action: string
          _grade: number
          _note?: string
          _section: string
          _semester: number
          _subject: string
        }
        Returns: undefined
      }
      submit_registration: {
        Args: {
          _date_of_birth?: string
          _full_name: string
          _gender: string
          _grade?: number
          _guardian_name?: string
          _phone?: string
          _previous_school?: string
          _stream?: string
        }
        Returns: string
      }
      teacher_can_mark: {
        Args: {
          _grade: number
          _semester: number
          _student_id: string
          _user_id: string
        }
        Returns: boolean
      }
      teacher_reads_marks: {
        Args: { _grade: number; _student_id: string; _user_id: string }
        Returns: boolean
      }
      teacher_subject_can_mark: {
        Args: {
          _grade: number
          _semester: number
          _student: string
          _subject: string
          _uid: string
        }
        Returns: boolean
      }
      teaches_subject: {
        Args: {
          _grade: number
          _section: string
          _subject: string
          _uid: string
        }
        Returns: boolean
      }
      verify_transcript: {
        Args: { _token: string }
        Returns: {
          cumulative_average: number
          full_name: string
          gender: string
          grades_covered: number[]
          school_name: string
          status: string
          stream: string
          student_code: string
        }[]
      }
      workflow_lock: {
        Args: { _g: number; _s: string; _sem: number; _y: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "registrar" | "teacher"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "registrar", "teacher"],
    },
  },
} as const
