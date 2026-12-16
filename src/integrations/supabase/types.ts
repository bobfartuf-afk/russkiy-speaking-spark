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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      access_requests: {
        Row: {
          created_at: string
          email: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          user_id?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          captcha_ttl_minutes: number
          default_daily_product_limit: number | null
          email_address: string | null
          email_domain: string | null
          email_sender_name: string
          id: boolean
          jwt_ttl_minutes: number
          password_change_delay_days: number
          pow_difficulty_bits: number
          pow_salt_ttl_seconds: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          captcha_ttl_minutes?: number
          default_daily_product_limit?: number | null
          email_address?: string | null
          email_domain?: string | null
          email_sender_name?: string
          id?: boolean
          password_change_delay_days?: number
          pow_difficulty_bits?: number
          pow_salt_ttl_seconds?: number
          updated_at?: string
        }
        Update: {
          captcha_ttl_minutes?: number
          default_daily_product_limit?: number | null
          email_address?: string | null
          email_domain?: string | null
          email_sender_name?: string
          id?: boolean
          password_change_delay_days?: number
          pow_difficulty_bits?: number
          pow_salt_ttl_seconds?: number
          updated_at?: string
        }
        Relationships: []
      }
      captcha_challenges: {
        Row: {
          answer_id: string
          attempts: number
          created_at: string
          expires_at: string
          id: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          answer_id: string
          attempts?: number
          created_at?: string
          expires_at: string
          id?: string
          used_at?: string | null
        }
        Update: {
          answer_id?: string
          attempts?: number
          created_at?: string
          expires_at?: string
          id?: string
          used_at?: string | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          id: string
          name: string
          parent_id: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          parent_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          parent_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      password_change_requests: {
        Row: {
          applied_at: string | null
          apply_after: string | null
          attempts: number
          code_hash: string
          confirmed_at: string | null
          created_at: string
          delay_days: number
          expires_at: string
          id: string
          last_error: string | null
          password_ciphertext: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          apply_after?: string | null
          attempts?: number
          code_hash: string
          confirmed_at?: string | null
          created_at?: string
          delay_days?: number
          expires_at: string
          id?: string
          last_error?: string | null
          password_ciphertext: string
          user_id: string
        }
        Update: {
          applied_at?: string | null
          apply_after?: string | null
          attempts?: number
          code_hash?: string
          confirmed_at?: string | null
          created_at?: string
          delay_days?: number
          expires_at?: string
          id?: string
          last_error?: string | null
          password_ciphertext?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "password_change_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      pow_challenges: {
        Row: {
          created_at: string
          difficulty_bits: number
          expires_at: string
          salt: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          difficulty_bits: number
          expires_at: string
          salt: string
        }
        Update: {
          created_at?: string
          difficulty_bits?: number
          expires_at?: string
          salt?: string
        }
        Relationships: []
      }
      prices: {
        Row: {
          address: string
          created_at: string
          created_by: string
          id: string
          price: number
          product_barcode: string
          receipt_url: string
          sold_on: string
        }
        ComputedFields: never
        Insert: {
          address: string
          created_at?: string
          created_by?: string
          id?: string
          price: number
          product_barcode: string
          receipt_url: string
          sold_on: string
        }
        Update: {
          address?: string
          created_at?: string
          created_by?: string
          id?: string
          price?: number
          product_barcode?: string
          receipt_url?: string
          sold_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "prices_product_barcode_fkey"
            columns: ["product_barcode"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["barcode"]
          },
        ]
      }
      product_submissions: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          product_barcode: string
          review_note: string | null
          reviewed_at: string | null
          reviewer_id: string | null
          status: string
          submitted_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          product_barcode: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewer_id?: string | null
          status?: string
          submitted_by?: string
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          product_barcode?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewer_id?: string | null
          status?: string
          submitted_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_submissions_product_barcode_fkey"
            columns: ["product_barcode"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["barcode"]
          },
          {
            foreignKeyName: "product_submissions_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "product_submissions_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      products: {
        Row: {
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          barcode: string
          category_id: string | null
          created_at: string
          created_by: string
          locked_fields: string[]
          name: string
          photo_url: string | null
          quantity_unit: string | null
          quantity_value: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          barcode: string
          category_id?: string | null
          created_at?: string
          created_by?: string
          locked_fields?: string[]
          name?: string
          photo_url?: string | null
          quantity_unit?: string | null
          quantity_value?: number | null
          updated_at?: string
        }
        Update: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          barcode?: string
          category_id?: string | null
          created_at?: string
          created_by?: string
          locked_fields?: string[]
          name?: string
          photo_url?: string | null
          quantity_unit?: string | null
          quantity_value?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          nickname: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          nickname: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          nickname?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          read_at: string | null
          read_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          read_at?: string | null
          read_by?: string | null
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          read_at?: string | null
          read_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_read_by_fkey"
            columns: ["read_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "support_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_category_privileges: {
        Row: {
          category_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          user_id: string
        }
        Update: {
          category_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_category_privileges_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_category_privileges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_controls: {
        Row: {
          blocked: boolean
          daily_product_limit: number | null
          muted_until: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blocked?: boolean
          daily_product_limit?: number | null
          muted_until?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          blocked?: boolean
          daily_product_limit?: number | null
          muted_until?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_controls_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_privileges: {
        Row: {
          all_categories: boolean
          delete_files: boolean
          delete_prices: boolean
          delete_products: boolean
          edit_products: boolean
          editable_fields: string[]
          lock_product_fields: boolean
          manage_categories: boolean
          manage_support: boolean
          review_submissions: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          all_categories?: boolean
          delete_files?: boolean
          delete_prices?: boolean
          delete_products?: boolean
          edit_products?: boolean
          editable_fields?: string[]
          lock_product_fields?: boolean
          manage_categories?: boolean
          manage_support?: boolean
          review_submissions?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          all_categories?: boolean
          delete_files?: boolean
          delete_prices?: boolean
          delete_products?: boolean
          edit_products?: boolean
          editable_fields?: string[]
          lock_product_fields?: boolean
          manage_categories?: boolean
          manage_support?: boolean
          review_submissions?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_privileges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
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
      add_product_with_price: {
        Args: {
          _address: string
          _barcode: string
          _category_id: string
          _name: string
          _price: number
          _quantity_unit: string
          _quantity_value: number
          _receipt_url: string
          _sold_on: string
        }
        Returns: string
      }
      admin_set_moderator: {
        Args: { _make_moderator: boolean; _user_id: string }
        Returns: undefined
      }
      admin_set_user_controls: {
        Args: {
          _blocked?: boolean
          _daily_product_limit?: number
          _muted_until?: string
          _user_id: string
        }
        Returns: undefined
      }
      admin_set_user_privileges: {
        Args: {
          _all_categories: boolean
          _category_ids: string[]
          _delete_files: boolean
          _delete_prices: boolean
          _delete_products: boolean
          _edit_products: boolean
          _editable_fields: string[]
          _lock_product_fields: boolean
          _manage_categories: boolean
          _manage_support: boolean
          _review_submissions: boolean
          _user_id: string
        }
        Returns: undefined
      }
      approve_member: { Args: { _user_id: string }; Returns: undefined }
      can_add_product: { Args: { _user_id: string }; Returns: boolean }
      can_edit_catalog: { Args: { _user_id: string }; Returns: boolean }
      can_edit_product_category: {
        Args: { _category_id: string; _user_id: string }
        Returns: boolean
      }
      can_moderate: {
        Args: { _permission: string; _user_id: string }
        Returns: boolean
      }
      can_submit_support_message: {
        Args: { _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_member: { Args: { _user_id: string }; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      mark_support_message_read: { Args: { _id: string }; Returns: undefined }
      review_new_product: {
        Args: { _approve: boolean; _barcode: string }
        Returns: undefined
      }
      review_product_submission: {
        Args: { _approve: boolean; _id: string; _note?: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "moderator" | "user" | "admin"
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
      app_role: ["moderator", "user", "admin"],
    },
  },
} as const
