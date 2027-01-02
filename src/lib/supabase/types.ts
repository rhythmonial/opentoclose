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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      submission_reviews: {
        Row: {
          key: string
          reviewed_at: string
          reviewed_by: string | null
        }
        Insert: {
          key: string
          reviewed_at?: string
          reviewed_by?: string | null
        }
        Update: {
          key?: string
          reviewed_at?: string
          reviewed_by?: string | null
        }
        Relationships: []
      }
      contact_followups: {
        Row: {
          remind_on: string | null
          id: string
          email: string
          lead_id: string | null
          channel: string
          body: string
          occurred_at: string
          created_by: string | null
          created_at: string
        }
        Insert: {
          remind_on?: string | null
          id?: string
          email: string
          lead_id?: string | null
          channel?: string
          body?: string
          occurred_at?: string
          created_by?: string | null
          created_at?: string
        }
        Update: {
          remind_on?: string | null
          id?: string
          email?: string
          lead_id?: string | null
          channel?: string
          body?: string
          occurred_at?: string
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      expense_categories: {
        Row: {
          id: string
          name: string
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          sort_order?: number
          created_at?: string
        }
        Relationships: []
      }
      company_files: {
        Row: {
          url: string | null
          sort_order: number
          id: string
          parent_id: string | null
          kind: string
          name: string
          storage_path: string | null
          size_bytes: number | null
          mime_type: string | null
          note: string
          created_at: string
          updated_at: string
        }
        Insert: {
          url?: string | null
          sort_order?: number
          id?: string
          parent_id?: string | null
          kind: string
          name: string
          storage_path?: string | null
          size_bytes?: number | null
          mime_type?: string | null
          note?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          url?: string | null
          sort_order?: number
          id?: string
          parent_id?: string | null
          kind?: string
          name?: string
          storage_path?: string | null
          size_bytes?: number | null
          mime_type?: string | null
          note?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      canned_emails: {
        Row: {
          description: string
          fields: string[]
          font: string
          sent_to: string | null
          id: string
          key: string | null
          category: string
          label: string
          subject: string
          body: string
          automatic: boolean
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          description?: string
          fields?: string[]
          font?: string
          sent_to?: string | null
          id?: string
          key?: string | null
          category?: string
          label?: string
          subject?: string
          body?: string
          automatic?: boolean
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          description?: string
          fields?: string[]
          font?: string
          sent_to?: string | null
          id?: string
          key?: string | null
          category?: string
          label?: string
          subject?: string
          body?: string
          automatic?: boolean
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      client_offboarding_notes: {
        Row: {
          id: string
          client_account_id: string
          body: string
          created_at: string
        }
        Insert: {
          id?: string
          client_account_id?: string
          body?: string
          created_at?: string
        }
        Update: {
          id?: string
          client_account_id?: string
          body?: string
          created_at?: string
        }
        Relationships: []
      }
      expense_entries: {
        Row: {
          id: string
          expense_id: string
          month: string
          amount_cents: number
          note: string
          created_at: string
        }
        Insert: {
          id?: string
          expense_id?: string
          month?: string
          amount_cents?: number
          note?: string
          created_at?: string
        }
        Update: {
          id?: string
          expense_id?: string
          month?: string
          amount_cents?: number
          note?: string
          created_at?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          category_id: string | null
          frequency: string
          due_month: number | null
          id: string
          owner_id: string
          name: string
          kind: string
          amount_cents: number | null
          due_day: number
          notes: string
          active: boolean
          created_at: string
        }
        Insert: {
          category_id?: string | null
          frequency?: string
          due_month?: number | null
          id?: string
          owner_id?: string
          name?: string
          kind?: string
          amount_cents?: number | null
          due_day?: number
          notes?: string
          active?: boolean
          created_at?: string
        }
        Update: {
          category_id?: string | null
          frequency?: string
          due_month?: number | null
          id?: string
          owner_id?: string
          name?: string
          kind?: string
          amount_cents?: number | null
          due_day?: number
          notes?: string
          active?: boolean
          created_at?: string
        }
        Relationships: []
      }
      task_template_launches: {
        Row: {
          id: string
          owner_id: string
          template_id: string
          start_date: string
          event_id: string | null
          client_account_id: string | null
          repeat_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          template_id?: string
          start_date?: string
          event_id?: string | null
          client_account_id?: string | null
          repeat_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          template_id?: string
          start_date?: string
          event_id?: string | null
          client_account_id?: string | null
          repeat_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      task_template_repeats: {
        Row: {
          id: string
          owner_id: string
          template_id: string
          recurrence: string
          month_day: number | null
          next_date: string
          event_id: string | null
          client_account_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          template_id?: string
          recurrence?: string
          month_day?: number | null
          next_date?: string
          event_id?: string | null
          client_account_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          template_id?: string
          recurrence?: string
          month_day?: number | null
          next_date?: string
          event_id?: string | null
          client_account_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      services: {
        Row: {
          id: string
          name: string
          description: string
          price_cents: number | null
          billing: string
          hours: number | null
          active: boolean
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          name?: string
          description?: string
          price_cents?: number | null
          billing?: string
          hours?: number | null
          active?: boolean
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          description?: string
          price_cents?: number | null
          billing?: string
          hours?: number | null
          active?: boolean
          sort_order?: number
          created_at?: string
        }
        Relationships: []
      }
      event_registrations: {
        Row: {
          id: string
          event_id: string
          first_name: string
          last_name: string
          email: string
          date_ids: string[]
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          event_id: string
          first_name: string
          last_name: string
          email: string
          date_ids?: string[]
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          event_id?: string
          first_name?: string
          last_name?: string
          email?: string
          date_ids?: string[]
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      event_dates: {
        Row: {
          id: string
          event_id: string
          starts_at: string
          created_at: string
        }
        Insert: {
          id?: string
          event_id: string
          starts_at: string
          created_at?: string
        }
        Update: {
          id?: string
          event_id?: string
          starts_at?: string
          created_at?: string
        }
        Relationships: []
      }
      events: {
        Row: {
          slug: string
          campaign_id: string | null
          poll_closes_at: string | null
          join_url: string
          duration_minutes: number
          id: string
          title: string
          description: string
          open: boolean
          chosen_date_id: string | null
          created_at: string
        }
        Insert: {
          slug: string
          campaign_id?: string | null
          poll_closes_at?: string | null
          join_url?: string
          duration_minutes?: number
          id?: string
          title: string
          description?: string
          open?: boolean
          chosen_date_id?: string | null
          created_at?: string
        }
        Update: {
          slug?: string
          campaign_id?: string | null
          poll_closes_at?: string | null
          join_url?: string
          duration_minutes?: number
          id?: string
          title?: string
          description?: string
          open?: boolean
          chosen_date_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      task_template_items: {
        Row: {
          after_item_id: string | null
          anchor: string
          id: string
          template_id: string
          title: string
          notes: string
          day_offset: number
          sort_order: number
        }
        Insert: {
          after_item_id?: string | null
          anchor?: string
          id?: string
          template_id: string
          title: string
          notes?: string
          day_offset?: number
          sort_order?: number
        }
        Update: {
          after_item_id?: string | null
          anchor?: string
          id?: string
          template_id?: string
          title?: string
          notes?: string
          day_offset?: number
          sort_order?: number
        }
        Relationships: []
      }
      task_templates: {
        Row: {
          id: string
          owner_id: string
          name: string
          created_at: string
        }
        Insert: {
          id?: string
          owner_id: string
          name: string
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          name?: string
          created_at?: string
        }
        Relationships: []
      }
      intake_responses: {
        Row: {
          id: string
          form_id: string
          client_account_id: string
          submitted_by: string | null
          answers: Json
          submitted_at: string
        }
        Insert: {
          id?: string
          form_id: string
          client_account_id: string
          submitted_by?: string | null
          answers?: Json
          submitted_at?: string
        }
        Update: {
          id?: string
          form_id?: string
          client_account_id?: string
          submitted_by?: string | null
          answers?: Json
          submitted_at?: string
        }
        Relationships: []
      }
      intake_forms: {
        Row: {
          id: string
          title: string
          description: string
          fields: Json
          active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          title: string
          description?: string
          fields?: Json
          active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          title?: string
          description?: string
          fields?: Json
          active?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      client_offboarding: {
        Row: {
          deliverable_id: string | null
          people: Json
          client_account_id: string
          steps: Json
          notes: string
          started_at: string
          completed_at: string | null
        }
        Insert: {
          deliverable_id?: string | null
          people?: Json
          client_account_id: string
          steps?: Json
          notes?: string
          started_at?: string
          completed_at?: string | null
        }
        Update: {
          deliverable_id?: string | null
          people?: Json
          client_account_id?: string
          steps?: Json
          notes?: string
          started_at?: string
          completed_at?: string | null
        }
        Relationships: []
      }
      client_feedback: {
        Row: {
          reviewed_at: string | null
          note: string
          people: Json
          id: string
          client_account_id: string | null
          submitted_by: string | null
          name: string
          rating: number | null
          comment: string
          source: string
          created_at: string
        }
        Insert: {
          reviewed_at?: string | null
          note?: string
          people?: Json
          id?: string
          client_account_id?: string | null
          submitted_by?: string | null
          name?: string
          rating?: number | null
          comment?: string
          source?: string
          created_at?: string
        }
        Update: {
          reviewed_at?: string | null
          note?: string
          people?: Json
          id?: string
          client_account_id?: string | null
          submitted_by?: string | null
          name?: string
          rating?: number | null
          comment?: string
          source?: string
          created_at?: string
        }
        Relationships: []
      }
      client_deliverables: {
        Row: {
          people: Json
          id: string
          client_account_id: string
          title: string
          notes: string
          due_date: string | null
          status: string
          delivered_at: string | null
          created_at: string
        }
        Insert: {
          people?: Json
          id?: string
          client_account_id: string
          title: string
          notes?: string
          due_date?: string | null
          status?: string
          delivered_at?: string | null
          created_at?: string
        }
        Update: {
          people?: Json
          id?: string
          client_account_id?: string
          title?: string
          notes?: string
          due_date?: string | null
          status?: string
          delivered_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      client_communications: {
        Row: {
          people: Json
          id: string
          client_account_id: string
          channel: string
          direction: string
          subject: string
          body: string
          occurred_at: string
          created_by: string | null
          created_at: string
        }
        Insert: {
          people?: Json
          id?: string
          client_account_id: string
          channel?: string
          direction?: string
          subject?: string
          body?: string
          occurred_at?: string
          created_by?: string | null
          created_at?: string
        }
        Update: {
          people?: Json
          id?: string
          client_account_id?: string
          channel?: string
          direction?: string
          subject?: string
          body?: string
          occurred_at?: string
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      staff_tasks: {
        Row: {
          support_ticket_id: string | null
          archived_at: string | null
          launch_id: string | null
          template_item_id: string | null
          expense_id: string | null
          expense_month: string | null
          after_task_id: string | null
          after_days: number | null
          link: string | null
          id: string
          owner_id: string
          title: string
          notes: string
          due_date: string | null
          recurrence: string
          client_account_id: string | null
          done_at: string | null
          created_at: string
        }
        Insert: {
          support_ticket_id?: string | null
          archived_at?: string | null
          launch_id?: string | null
          template_item_id?: string | null
          expense_id?: string | null
          expense_month?: string | null
          after_task_id?: string | null
          after_days?: number | null
          link?: string | null
          id?: string
          owner_id: string
          title: string
          notes?: string
          due_date?: string | null
          recurrence?: string
          client_account_id?: string | null
          done_at?: string | null
          created_at?: string
        }
        Update: {
          support_ticket_id?: string | null
          archived_at?: string | null
          launch_id?: string | null
          template_item_id?: string | null
          expense_id?: string | null
          expense_month?: string | null
          after_task_id?: string | null
          after_days?: number | null
          link?: string | null
          id?: string
          owner_id?: string
          title?: string
          notes?: string
          due_date?: string | null
          recurrence?: string
          client_account_id?: string | null
          done_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      integrations: {
        Row: {
          provider: string
          account_name: string | null
          refresh_token: string
          connected_at: string
        }
        Insert: {
          provider: string
          account_name?: string | null
          refresh_token: string
          connected_at?: string
        }
        Update: {
          provider?: string
          account_name?: string | null
          refresh_token?: string
          connected_at?: string
        }
        Relationships: []
      }
      idea_source_entries: {
        Row: {
          source_id: string
          entry_key: string
          title: string
          link: string | null
          summary: string | null
          entry_date: string | null
          video_id: string | null
          seen_at: string
          is_new: boolean
          dismissed_at: string | null
        }
        Insert: {
          source_id: string
          entry_key: string
          title: string
          link?: string | null
          summary?: string | null
          entry_date?: string | null
          video_id?: string | null
          seen_at?: string
          is_new?: boolean
          dismissed_at?: string | null
        }
        Update: {
          source_id?: string
          entry_key?: string
          title?: string
          link?: string | null
          summary?: string | null
          entry_date?: string | null
          video_id?: string | null
          seen_at?: string
          is_new?: boolean
          dismissed_at?: string | null
        }
        Relationships: []
      }
      idea_sources: {
        Row: {
          id: string
          name: string
          url: string
          notes: string | null
          watch: boolean
          last_checked_at: string | null
          last_error: string | null
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          url: string
          notes?: string | null
          watch?: boolean
          last_checked_at?: string | null
          last_error?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          url?: string
          notes?: string | null
          watch?: boolean
          last_checked_at?: string | null
          last_error?: string | null
          created_at?: string
        }
        Relationships: []
      }
      founding_applications: {
        Row: {
          id: string
          created_at: string
          company_structure: string
          business_name: string
          first_name: string
          last_name: string
          email: string
          phone: string | null
          states_serviced: string | null
          status: string
          priority_state: string | null
          tms: string | null
          email_provider: string | null
          esign_platform: string | null
          esign_other: string | null
          answers: Json
        }
        Insert: {
          id?: string
          created_at?: string
          company_structure: string
          business_name: string
          first_name: string
          last_name: string
          email: string
          phone?: string | null
          states_serviced?: string | null
          status?: string
          priority_state?: string | null
          tms?: string | null
          email_provider?: string | null
          esign_platform?: string | null
          esign_other?: string | null
          answers?: Json
        }
        Update: {
          id?: string
          created_at?: string
          company_structure?: string
          business_name?: string
          first_name?: string
          last_name?: string
          email?: string
          phone?: string | null
          states_serviced?: string | null
          status?: string
          priority_state?: string | null
          tms?: string | null
          email_provider?: string | null
          esign_platform?: string | null
          esign_other?: string | null
          answers?: Json
        }
        Relationships: []
      }
      access_links: {
        Row: {
          token: string
          kind: string
          audit_id: string | null
          client_account_id: string | null
          user_id: string | null
          expires_at: string
          used_at: string | null
          created_at: string
        }
        Insert: {
          token?: string
          kind: string
          audit_id?: string | null
          client_account_id?: string | null
          user_id?: string | null
          expires_at?: string
          used_at?: string | null
          created_at?: string
        }
        Update: {
          token?: string
          kind?: string
          audit_id?: string | null
          client_account_id?: string | null
          user_id?: string | null
          expires_at?: string
          used_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        Insert: {
          key?: string
          updated_at?: string
          value?: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      client_accounts: {
        Row: {
          onboarded_at: string | null
          unassigned: boolean
          comped: boolean
          created_at: string
          hours_purchased: number
          id: string
          name: string
          outcome: string | null
          price_offer: string | null
          setup_path: Database["public"]["Enums"]["setup_path"] | null
          unlock_all: boolean
          state: string | null
          brokerage: string | null
          status: Database["public"]["Enums"]["client_account_status"]
        }
        Insert: {
          onboarded_at?: string | null
          unassigned?: boolean
          comped?: boolean
          created_at?: string
          hours_purchased?: number
          id?: string
          name: string
          outcome?: string | null
          price_offer?: string | null
          setup_path?: Database["public"]["Enums"]["setup_path"] | null
          unlock_all?: boolean
          state?: string | null
          brokerage?: string | null
          status?: Database["public"]["Enums"]["client_account_status"]
        }
        Update: {
          onboarded_at?: string | null
          unassigned?: boolean
          comped?: boolean
          created_at?: string
          hours_purchased?: number
          id?: string
          name?: string
          outcome?: string | null
          price_offer?: string | null
          setup_path?: Database["public"]["Enums"]["setup_path"] | null
          unlock_all?: boolean
          state?: string | null
          brokerage?: string | null
          status?: Database["public"]["Enums"]["client_account_status"]
        }
        Relationships: []
      }
      client_step_status: {
        Row: {
          client_id: string
          id: string
          status: Database["public"]["Enums"]["step_status"]
          step_id: string
          updated_at: string
        }
        Insert: {
          client_id: string
          id?: string
          status?: Database["public"]["Enums"]["step_status"]
          step_id: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          id?: string
          status?: Database["public"]["Enums"]["step_status"]
          step_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_step_status_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_step_status_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "setup_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      otc_credentials: {
        Row: {
          client_id: string
          password: string
          updated_at: string
        }
        Insert: {
          client_id: string
          password: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          password?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "otc_credentials_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      setup_content_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: number
          old_row: Json
          operation: string
          row_id: string
          table_name: string
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          id?: never
          old_row: Json
          operation: string
          row_id: string
          table_name: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: never
          old_row?: Json
          operation?: string
          row_id?: string
          table_name?: string
        }
        Relationships: []
      }
      setup_content_snapshots: {
        Row: {
          id: number
          note: string | null
          resources: Json
          steps: Json
          taken_at: string
        }
        Insert: {
          id?: never
          note?: string | null
          resources: Json
          steps: Json
          taken_at?: string
        }
        Update: {
          id?: never
          note?: string | null
          resources?: Json
          steps?: Json
          taken_at?: string
        }
        Relationships: []
      }
      date_calculations: {
        Row: {
          client_account_id: string
          otc_field: string
          enabled: boolean
          reviewed: boolean
          days: number | null
          days_on_contract: boolean
          number_field: string | null
          time_frame: string | null
          direction: string | null
          relative_to: string | null
          updated_at: string
          weekend_roll: string | null
          holiday_roll: string | null
          federal_holidays: string | null
          field_name: string | null
        }
        Insert: {
          client_account_id: string
          otc_field: string
          enabled?: boolean
          reviewed?: boolean
          days?: number | null
          days_on_contract?: boolean
          number_field?: string | null
          time_frame?: string | null
          direction?: string | null
          relative_to?: string | null
          updated_at?: string
          weekend_roll?: string | null
          holiday_roll?: string | null
          federal_holidays?: string | null
          field_name?: string | null
        }
        Update: {
          client_account_id?: string
          otc_field?: string
          enabled?: boolean
          reviewed?: boolean
          days?: number | null
          days_on_contract?: boolean
          number_field?: string | null
          time_frame?: string | null
          direction?: string | null
          relative_to?: string | null
          updated_at?: string
          weekend_roll?: string | null
          holiday_roll?: string | null
          federal_holidays?: string | null
          field_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "date_calculations_client_account_id_fkey"
            columns: ["client_account_id"]
            isOneToOne: false
            referencedRelation: "client_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      document_categories: {
        Row: {
          id: string
          client_account_id: string
          name: string
          color: string
          created_at: string
        }
        Insert: {
          id?: string
          client_account_id: string
          name: string
          color?: string
          created_at?: string
        }
        Update: {
          id?: string
          client_account_id?: string
          name?: string
          color?: string
          created_at?: string
        }
        Relationships: []
      }
      prep_file_uploads: {
        Row: {
          id: string
          client_account_id: string
          kind: string
          file_name: string
          storage_path: string
          columns: string[]
          row_count: number
          mapping: Json
          uploaded_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          client_account_id: string
          kind: string
          file_name: string
          storage_path: string
          columns?: string[]
          row_count?: number
          mapping?: Json
          uploaded_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          client_account_id?: string
          kind?: string
          file_name?: string
          storage_path?: string
          columns?: string[]
          row_count?: number
          mapping?: Json
          uploaded_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      prep_documents: {
        Row: {
          id: string
          client_account_id: string
          contract_document_id: string | null
          name: string
          priority: string | null
          categories: string[]
          sides: string[]
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          client_account_id: string
          contract_document_id?: string | null
          name: string
          priority?: string | null
          categories?: string[]
          sides?: string[]
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          client_account_id?: string
          contract_document_id?: string | null
          name?: string
          priority?: string | null
          categories?: string[]
          sides?: string[]
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      contact_imports: {
        Row: {
          id: string
          client_account_id: string
          file_name: string
          storage_path: string
          columns: string[]
          row_count: number
          mapping: Json
          uploaded_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          client_account_id: string
          file_name: string
          storage_path: string
          columns?: string[]
          row_count?: number
          mapping?: Json
          uploaded_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          client_account_id?: string
          file_name?: string
          storage_path?: string
          columns?: string[]
          row_count?: number
          mapping?: Json
          uploaded_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      client_email_templates: {
        Row: {
          id: string
          client_account_id: string
          sample_key: string | null
          include: boolean
          sides: string[]
          title: string
          subject: string
          body: string
          to_roles: string[]
          cc_roles: string[]
          bcc_roles: string[]
          file_roles: string[]
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          client_account_id: string
          sample_key?: string | null
          include?: boolean
          sides?: string[]
          title: string
          subject?: string
          body?: string
          to_roles?: string[]
          cc_roles?: string[]
          bcc_roles?: string[]
          file_roles?: string[]
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          client_account_id?: string
          sample_key?: string | null
          include?: boolean
          sides?: string[]
          title?: string
          subject?: string
          body?: string
          to_roles?: string[]
          cc_roles?: string[]
          bcc_roles?: string[]
          file_roles?: string[]
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      client_task_sides: {
        Row: {
          id: string
          client_account_id: string
          label: string
          prefix: string
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          client_account_id: string
          label: string
          prefix: string
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          client_account_id?: string
          label?: string
          prefix?: string
          sort_order?: number
          created_at?: string
        }
        Relationships: []
      }
      client_field_organization: {
        Row: {
          choice_edits: Json
          client_account_id: string
          built_fields: string[]
          done_at: string | null
          layout: Json
          moves: Json
          updated_at: string
        }
        Insert: {
          choice_edits?: Json
          client_account_id: string
          built_fields?: string[]
          done_at?: string | null
          layout?: Json
          moves?: Json
          updated_at?: string
        }
        Update: {
          choice_edits?: Json
          client_account_id?: string
          built_fields?: string[]
          done_at?: string | null
          layout?: Json
          moves?: Json
          updated_at?: string
        }
        Relationships: []
      }
      payment_links: {
        Row: {
          id: string
          kind: string
          stripe_link_id: string
          url: string
          description: string
          amount_cents: number
          adjustable_quantity: boolean
          email: string | null
          audit_id: string | null
          active: boolean
          created_at: string
        }
        Insert: {
          id?: string
          kind: string
          stripe_link_id: string
          url: string
          description: string
          amount_cents: number
          adjustable_quantity?: boolean
          email?: string | null
          audit_id?: string | null
          active?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          kind?: string
          stripe_link_id?: string
          url?: string
          description?: string
          amount_cents?: number
          adjustable_quantity?: boolean
          email?: string | null
          audit_id?: string | null
          active?: boolean
          created_at?: string
        }
        Relationships: []
      }
      audit_slides: {
        Row: {
          id: string
          audit_id: string
          position: number
          file_name: string
          image_path: string
          title: string
          items: string[]
          hidden_items: string[]
          notes: string
          created_at: string
        }
        Insert: {
          id?: string
          audit_id: string
          position: number
          file_name: string
          image_path: string
          title?: string
          items?: string[]
          hidden_items?: string[]
          notes?: string
          created_at?: string
        }
        Update: {
          id?: string
          audit_id?: string
          position?: number
          file_name?: string
          image_path?: string
          title?: string
          items?: string[]
          hidden_items?: string[]
          notes?: string
          created_at?: string
        }
        Relationships: []
      }
      social_group_members: {
        Row: {
          id: string
          name: string
          profile_url: string | null
          note: string | null
          status: string
          lead_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          profile_url?: string | null
          note?: string | null
          status?: string
          lead_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          profile_url?: string | null
          note?: string | null
          status?: string
          lead_id?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_group_members_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      document_library: {
        Row: {
          id: string
          scope: string
          state: string | null
          brokerage: string | null
          category: string | null
          name: string
          form_code: string | null
          version: string | null
          storage_path: string
          file_name: string
          file_size: number | null
          file_hash: string | null
          page_count: number | null
          blanks: Json
          blank_count: number
          confirmed_pages: number[]
          workflow_field_ids: string[]
          workflow_fields: Json
          source_document_id: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          scope: string
          state?: string | null
          brokerage?: string | null
          category?: string | null
          name: string
          form_code?: string | null
          version?: string | null
          storage_path: string
          file_name: string
          file_size?: number | null
          file_hash?: string | null
          page_count?: number | null
          blanks?: Json
          blank_count?: number
          confirmed_pages?: number[]
          workflow_field_ids?: string[]
          workflow_fields?: Json
          source_document_id?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          scope?: string
          state?: string | null
          brokerage?: string | null
          category?: string | null
          name?: string
          form_code?: string | null
          version?: string | null
          storage_path?: string
          file_name?: string
          file_size?: number | null
          file_hash?: string | null
          page_count?: number | null
          blanks?: Json
          blank_count?: number
          confirmed_pages?: number[]
          workflow_field_ids?: string[]
          workflow_fields?: Json
          source_document_id?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      social_snippets: {
        Row: {
          id: string
          kind: string
          title: string
          body: string
          created_at: string
        }
        Insert: {
          id?: string
          kind: string
          title: string
          body: string
          created_at?: string
        }
        Update: {
          id?: string
          kind?: string
          title?: string
          body?: string
          created_at?: string
        }
        Relationships: []
      }
      social_group_log: {
        Row: {
          members: number | null
          id: string
          log_date: string
          posts_made: number
          replies: number
          new_members: number
          notes: string | null
          created_at: string
        }
        Insert: {
          members?: number | null
          id?: string
          log_date: string
          posts_made?: number
          replies?: number
          new_members?: number
          notes?: string | null
          created_at?: string
        }
        Update: {
          members?: number | null
          id?: string
          log_date?: string
          posts_made?: number
          replies?: number
          new_members?: number
          notes?: string | null
          created_at?: string
        }
        Relationships: []
      }
      social_posts: {
        Row: {
          id: string
          video_id: string
          platform: string
          post_url: string | null
          planned_date: string | null
          posted_date: string | null
          views: number
          likes: number
          comments: number
          shares: number
          clicks: number
          stats_updated_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          video_id: string
          platform: string
          post_url?: string | null
          planned_date?: string | null
          posted_date?: string | null
          views?: number
          likes?: number
          comments?: number
          shares?: number
          clicks?: number
          stats_updated_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          video_id?: string
          platform?: string
          post_url?: string | null
          planned_date?: string | null
          posted_date?: string | null
          views?: number
          likes?: number
          comments?: number
          shares?: number
          clicks?: number
          stats_updated_at?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_posts_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "social_videos"
            referencedColumns: ["id"]
          },
        ]
      }
      social_videos: {
        Row: {
          thumbnail_url: string | null
          id: string
          title: string
          status: string
          topic: string | null
          hook: string | null
          caption: string | null
          captions: string[]
          hashtags: string[]
          cta: string | null
          kind: string
          file_path: string | null
          resource_item_id: string | null
          script: string | null
          posting_date: string | null
          notes: string | null
          source_url: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          thumbnail_url?: string | null
          id?: string
          title: string
          status?: string
          topic?: string | null
          hook?: string | null
          caption?: string | null
          captions?: string[]
          hashtags?: string[]
          cta?: string | null
          kind?: string
          file_path?: string | null
          resource_item_id?: string | null
          script?: string | null
          posting_date?: string | null
          notes?: string | null
          source_url?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          thumbnail_url?: string | null
          id?: string
          title?: string
          status?: string
          topic?: string | null
          hook?: string | null
          caption?: string | null
          captions?: string[]
          hashtags?: string[]
          cta?: string | null
          kind?: string
          file_path?: string | null
          resource_item_id?: string | null
          script?: string | null
          posting_date?: string | null
          notes?: string | null
          source_url?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      audit_emails: {
        Row: {
          id: string
          audit_id: string
          template_key: string
          subject: string
          body: string
          to_email: string | null
          cc_email: string | null
          sent_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          audit_id: string
          template_key: string
          subject: string
          body: string
          to_email?: string | null
          cc_email?: string | null
          sent_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          audit_id?: string
          template_key?: string
          subject?: string
          body?: string
          to_email?: string | null
          cc_email?: string | null
          sent_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_emails_audit_id_fkey"
            columns: ["audit_id"]
            isOneToOne: false
            referencedRelation: "audit_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_requests: {
        Row: {
          id: string
          created_at: string
          name: string
          email: string
          fee: number
          phone: string | null
          team_name: string
          team_size: string | null
          otc_username: string | null
          otc_password_enc: string | null
          frustrations: string
          access_method: string
          anything_else: string | null
          audit_date: string | null
          video_link: string | null
          status: string
          paid_at: string | null
          delivered_at: string | null
          report_link: string | null
          notes: string | null
          upsell_amount: number | null
          upsell_hours: number | null
          report: Json
          report_completed_at: string | null
          upsell_service: string | null
          stripe_session_id: string | null
          owner_contact_id: string | null
          client_account_id: string | null
          updated_at: string
        }
        Insert: {
          id?: string
          created_at?: string
          name: string
          email: string
          fee?: number
          phone?: string | null
          team_name: string
          team_size?: string | null
          otc_username?: string | null
          otc_password_enc?: string | null
          frustrations: string
          access_method: string
          anything_else?: string | null
          audit_date?: string | null
          video_link?: string | null
          status?: string
          paid_at?: string | null
          delivered_at?: string | null
          report_link?: string | null
          notes?: string | null
          upsell_amount?: number | null
          upsell_hours?: number | null
          report?: Json
          report_completed_at?: string | null
          upsell_service?: string | null
          stripe_session_id?: string | null
          owner_contact_id?: string | null
          client_account_id?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          created_at?: string
          name?: string
          email?: string
          fee?: number
          phone?: string | null
          team_name?: string
          team_size?: string | null
          otc_username?: string | null
          otc_password_enc?: string | null
          frustrations?: string
          access_method?: string
          anything_else?: string | null
          audit_date?: string | null
          video_link?: string | null
          status?: string
          paid_at?: string | null
          delivered_at?: string | null
          report_link?: string | null
          notes?: string | null
          upsell_amount?: number | null
          upsell_hours?: number | null
          report?: Json
          report_completed_at?: string | null
          upsell_service?: string | null
          stripe_session_id?: string | null
          owner_contact_id?: string | null
          client_account_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      client_intake_forms: {
        Row: {
          client_account_id: string
          added: string[]
          conditions: Json
          optional: string[]
          required: string[]
          triggers: Json
          updated_at: string
        }
        Insert: {
          client_account_id: string
          added?: string[]
          conditions?: Json
          optional?: string[]
          required?: string[]
          triggers?: Json
          updated_at?: string
        }
        Update: {
          client_account_id?: string
          added?: string[]
          conditions?: Json
          optional?: string[]
          required?: string[]
          triggers?: Json
          updated_at?: string
        }
        Relationships: []
      }
      audit_checklist: {
        Row: {
          id: string
          steps: Json
          updated_at: string
        }
        Insert: {
          id?: string
          steps: Json
          updated_at?: string
        }
        Update: {
          id?: string
          steps?: Json
          updated_at?: string
        }
        Relationships: []
      }
      audit_checklist_overrides: {
        Row: {
          id: string
          updated_at: string
          value: string
        }
        Insert: {
          id: string
          updated_at?: string
          value: string
        }
        Update: {
          id?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      client_setup_checks: {
        Row: {
          client_account_id: string
          step_key: string
          checked: string[]
          notes: Json
          skipped: string[]
          updated_at: string
        }
        Insert: {
          client_account_id: string
          step_key: string
          checked?: string[]
          notes?: Json
          skipped?: string[]
          updated_at?: string
        }
        Update: {
          client_account_id?: string
          step_key?: string
          checked?: string[]
          notes?: Json
          skipped?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      client_otc_field_selections: {
        Row: {
          custom_sections: Json
          placeholders: Json
          numbers_not_dates: Json
          number_ties: Json
          choices_done: Json
          calc_dates: Json
          default_time_frame: string | null
          custom_fields: Json
          client_account_id: string
          fields: string[]
          field_names: Json
          groups_done: string[]
          updated_at: string
        }
        Insert: {
          custom_sections?: Json
          placeholders?: Json
          numbers_not_dates?: Json
          number_ties?: Json
          choices_done?: Json
          calc_dates?: Json
          default_time_frame?: string | null
          custom_fields?: Json
          client_account_id: string
          fields?: string[]
          field_names?: Json
          groups_done?: string[]
          updated_at?: string
        }
        Update: {
          custom_sections?: Json
          placeholders?: Json
          numbers_not_dates?: Json
          number_ties?: Json
          choices_done?: Json
          calc_dates?: Json
          default_time_frame?: string | null
          custom_fields?: Json
          client_account_id?: string
          fields?: string[]
          field_names?: Json
          groups_done?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          id: string
          client_account_id: string | null
          client_id: string | null
          stripe_customer_id: string
          stripe_subscription_id: string
          status: string
          cancel_at_period_end: boolean
          current_period_end: string | null
          amount_cents: number | null
          cancel_reason: string | null
          canceled_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          client_account_id?: string | null
          client_id?: string | null
          stripe_customer_id: string
          stripe_subscription_id: string
          status: string
          cancel_at_period_end?: boolean
          current_period_end?: string | null
          amount_cents?: number | null
          cancel_reason?: string | null
          canceled_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          client_account_id?: string | null
          client_id?: string | null
          stripe_customer_id?: string
          stripe_subscription_id?: string
          status?: string
          cancel_at_period_end?: boolean
          current_period_end?: string | null
          amount_cents?: number | null
          cancel_reason?: string | null
          canceled_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      client_task_plans: {
        Row: {
          id: string
          client_account_id: string
          side: string
          template: string
          task_templates: string[]
          name: string
          notes: string
          critical: boolean
          recurring: boolean
          recur_days: number | null
          due_days: number | null
          time_frame: string | null
          timing: string | null
          date_field: string
          parent_task: string
          sort_order: number
          email_templates: string[]
          documents: string[]
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          client_account_id: string
          side: string
          template: string
          task_templates?: string[]
          name: string
          notes?: string
          critical?: boolean
          recurring?: boolean
          recur_days?: number | null
          due_days?: number | null
          time_frame?: string | null
          timing?: string | null
          date_field?: string
          parent_task?: string
          sort_order?: number
          email_templates?: string[]
          documents?: string[]
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          client_account_id?: string
          side?: string
          template?: string
          task_templates?: string[]
          name?: string
          notes?: string
          critical?: boolean
          recurring?: boolean
          recur_days?: number | null
          due_days?: number | null
          time_frame?: string | null
          timing?: string | null
          date_field?: string
          parent_task?: string
          sort_order?: number
          email_templates?: string[]
          documents?: string[]
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      contract_documents: {
        Row: {
          assign_done_at: string | null
          assign_order: number | null
          upload_order: number | null
          blank_count: number
          blanks: Json
          client_account_id: string
          confirmed_pages: number[]
          created_at: string
          file_name: string
          file_size: number | null
          file_hash: string | null
          id: string
          is_scanned: boolean
          page_count: number | null
          side: string | null
          reviewed_at: string | null
          storage_path: string
          uploaded_by: string | null
          workflow_field_ids: string[]
          workflow_fields: Json
          workflow_fields_updated_at: string | null
        }
        Insert: {
          assign_done_at?: string | null
          assign_order?: number | null
          upload_order?: number | null
          blank_count?: number
          blanks?: Json
          client_account_id: string
          confirmed_pages?: number[]
          created_at?: string
          file_name: string
          file_size?: number | null
          file_hash?: string | null
          id?: string
          is_scanned?: boolean
          page_count?: number | null
          side?: string | null
          reviewed_at?: string | null
          storage_path: string
          uploaded_by?: string | null
          workflow_field_ids?: string[]
          workflow_fields?: Json
          workflow_fields_updated_at?: string | null
        }
        Update: {
          assign_done_at?: string | null
          assign_order?: number | null
          upload_order?: number | null
          blank_count?: number
          blanks?: Json
          client_account_id?: string
          confirmed_pages?: number[]
          created_at?: string
          file_name?: string
          file_size?: number | null
          file_hash?: string | null
          id?: string
          is_scanned?: boolean
          page_count?: number | null
          side?: string | null
          reviewed_at?: string | null
          storage_path?: string
          uploaded_by?: string | null
          workflow_field_ids?: string[]
          workflow_fields?: Json
          workflow_fields_updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_documents_client_account_id_fkey"
            columns: ["client_account_id"]
            isOneToOne: false
            referencedRelation: "client_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_payments: {
        Row: {
          dashboard_hidden_at: string | null
          undated: boolean
          refunded_at: string | null
          stripe_payment_intent: string | null
          refunded_cents: number
          id: string
          contact_id: string | null
          email: string
          amount_cents: number
          description: string
          kind: string
          stripe_session_id: string | null
          stripe_invoice_id: string | null
          client_account_id: string | null
          audit_id: string | null
          paid_at: string
          created_at: string
        }
        Insert: {
          dashboard_hidden_at?: string | null
          undated?: boolean
          refunded_at?: string | null
          stripe_payment_intent?: string | null
          refunded_cents?: number
          id?: string
          contact_id?: string | null
          email: string
          amount_cents: number
          description?: string
          kind?: string
          stripe_session_id?: string | null
          stripe_invoice_id?: string | null
          client_account_id?: string | null
          audit_id?: string | null
          paid_at?: string
          created_at?: string
        }
        Update: {
          dashboard_hidden_at?: string | null
          undated?: boolean
          refunded_at?: string | null
          stripe_payment_intent?: string | null
          refunded_cents?: number
          id?: string
          contact_id?: string | null
          email?: string
          amount_cents?: number
          description?: string
          kind?: string
          stripe_session_id?: string | null
          stripe_invoice_id?: string | null
          client_account_id?: string | null
          audit_id?: string | null
          paid_at?: string
          created_at?: string
        }
        Relationships: []
      }
      dev_sandbox_step_status: {
        Row: {
          id: string
          tier: string
          step_id: string
          status: Database["public"]["Enums"]["step_status"]
          updated_at: string
        }
        Insert: {
          id?: string
          tier: string
          step_id: string
          status?: Database["public"]["Enums"]["step_status"]
          updated_at?: string
        }
        Update: {
          id?: string
          tier?: string
          step_id?: string
          status?: Database["public"]["Enums"]["step_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dev_sandbox_step_status_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "setup_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      configurator_items: {
        Row: {
          action: Database["public"]["Enums"]["field_action"]
          category: string
          client_id: string
          created_at: string
          id: string
          is_default: boolean
          item_name: string
          renamed_to: string | null
          section: string
          sort_order: number
        }
        Insert: {
          action?: Database["public"]["Enums"]["field_action"]
          category: string
          client_id: string
          created_at?: string
          id?: string
          is_default?: boolean
          item_name: string
          renamed_to?: string | null
          section: string
          sort_order?: number
        }
        Update: {
          action?: Database["public"]["Enums"]["field_action"]
          category?: string
          client_id?: string
          created_at?: string
          id?: string
          is_default?: boolean
          item_name?: string
          renamed_to?: string | null
          section?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "configurator_items_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      date_rules: {
        Row: {
          client_id: string
          count_method: string
          created_at: string
          days: number | null
          direction: string | null
          id: string
          is_default: boolean
          name: string
          reference_field: string | null
          sort_order: number
          status: Database["public"]["Enums"]["date_rule_status"]
          weekend_roll: boolean
        }
        Insert: {
          client_id: string
          count_method?: string
          created_at?: string
          days?: number | null
          direction?: string | null
          id?: string
          is_default?: boolean
          name: string
          reference_field?: string | null
          sort_order?: number
          status?: Database["public"]["Enums"]["date_rule_status"]
          weekend_roll?: boolean
        }
        Update: {
          client_id?: string
          count_method?: string
          created_at?: string
          days?: number | null
          direction?: string | null
          id?: string
          is_default?: boolean
          name?: string
          reference_field?: string | null
          sort_order?: number
          status?: Database["public"]["Enums"]["date_rule_status"]
          weekend_roll?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "date_rules_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hour_lots: {
        Row: {
          id: string
          client_account_id: string
          hours: number
          purchased_at: string
          expires_at: string
          source: string
          expired_hours: number
          warned_at: string | null
          expired_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          client_account_id: string
          hours: number
          purchased_at?: string
          expires_at?: string
          source?: string
          expired_hours?: number
          warned_at?: string | null
          expired_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          client_account_id?: string
          hours?: number
          purchased_at?: string
          expires_at?: string
          source?: string
          expired_hours?: number
          warned_at?: string | null
          expired_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      hours_log: {
        Row: {
          client_id: string
          created_at: string
          description: string
          hours: number
          id: string
          logged_by: string | null
          logged_date: string
          step_ids: string[]
        }
        Insert: {
          client_id: string
          created_at?: string
          description: string
          hours: number
          id?: string
          logged_by?: string | null
          logged_date?: string
          step_ids?: string[]
        }
        Update: {
          client_id?: string
          created_at?: string
          description?: string
          hours?: number
          id?: string
          logged_by?: string | null
          logged_date?: string
          step_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "hours_log_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hours_log_logged_by_fkey"
            columns: ["logged_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      program_signups: {
        Row: {
          id: string
          program: string
          name: string
          email: string
          phone: string | null
          company: string | null
          plan: string | null
          setups_per_month: string | null
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          program: string
          name: string
          email: string
          phone?: string | null
          company?: string | null
          plan?: string | null
          setups_per_month?: string | null
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          program?: string
          name?: string
          email?: string
          phone?: string | null
          company?: string | null
          plan?: string | null
          setups_per_month?: string | null
          notes?: string | null
          created_at?: string
        }
        Relationships: []
      }
      email_contact_links: {
        Row: { a: string; b: string; kind: string; created_at: string }
        Insert: { a: string; b: string; kind?: string; created_at?: string }
        Update: { a?: string; b?: string; kind?: string; created_at?: string }
        Relationships: []
      }
      email_contacts: {
        Row: {
          id: string
          email: string
          first_name: string | null
          last_name: string | null
          company: string | null
          phone: string | null
          tags: string[]
          sources: string[]
          states: string[]
          tools: string[]
          imports: string[]
          emails: string[]
          stage: string
          source: string
          notes: string | null
          lead_id: string | null
          unsubscribed_at: string | null
          bounced_at: string | null
          complained_at: string | null
          unsubscribe_token: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          email: string
          first_name?: string | null
          last_name?: string | null
          company?: string | null
          phone?: string | null
          tags?: string[]
          sources?: string[]
          states?: string[]
          tools?: string[]
          imports?: string[]
          emails?: string[]
          stage?: string
          source?: string
          notes?: string | null
          lead_id?: string | null
          unsubscribed_at?: string | null
          bounced_at?: string | null
          complained_at?: string | null
          unsubscribe_token?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          email?: string
          first_name?: string | null
          last_name?: string | null
          company?: string | null
          phone?: string | null
          tags?: string[]
          sources?: string[]
          states?: string[]
          tools?: string[]
          imports?: string[]
          emails?: string[]
          stage?: string
          source?: string
          notes?: string | null
          lead_id?: string | null
          unsubscribed_at?: string | null
          bounced_at?: string | null
          complained_at?: string | null
          unsubscribe_token?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_campaigns: {
        Row: {
          id: string
          name: string
          subject: string
          preview_text: string
          format: string
          body: string
          tags: string[]
          exclude_tags: string[]
          stages: string[]
          status: string
          scheduled_at: string | null
          started_at: string | null
          finished_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          subject?: string
          preview_text?: string
          format?: string
          body?: string
          tags?: string[]
          exclude_tags?: string[]
          stages?: string[]
          status?: string
          scheduled_at?: string | null
          started_at?: string | null
          finished_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          subject?: string
          preview_text?: string
          format?: string
          body?: string
          tags?: string[]
          exclude_tags?: string[]
          stages?: string[]
          status?: string
          scheduled_at?: string | null
          started_at?: string | null
          finished_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_sends: {
        Row: {
          id: string
          campaign_id: string
          contact_id: string | null
          email: string
          status: string
          message_id: string | null
          error: string | null
          sent_at: string | null
          delivered_at: string | null
          opened_at: string | null
          clicked_at: string | null
          bounced_at: string | null
          open_count: number
          click_count: number
          created_at: string
        }
        Insert: {
          id?: string
          campaign_id: string
          contact_id?: string | null
          email: string
          status?: string
          message_id?: string | null
          error?: string | null
          sent_at?: string | null
          delivered_at?: string | null
          opened_at?: string | null
          clicked_at?: string | null
          bounced_at?: string | null
          open_count?: number
          click_count?: number
          created_at?: string
        }
        Update: {
          id?: string
          campaign_id?: string
          contact_id?: string | null
          email?: string
          status?: string
          message_id?: string | null
          error?: string | null
          sent_at?: string | null
          delivered_at?: string | null
          opened_at?: string | null
          clicked_at?: string | null
          bounced_at?: string | null
          open_count?: number
          click_count?: number
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_sends_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "email_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_sends_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "email_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          converted_client_account_id: string | null
          archived_at: string | null
          created_at: string
          details: Json | null
          email: string
          heard_about: string | null
          heard_about_detail: string | null
          id: string
          lost_at: string | null
          social_post_id: string | null
          lost_reason: string | null
          name: string
          notes: string | null
          phone: string | null
          source: string
          status: Database["public"]["Enums"]["lead_status"]
          updated_at: string
        }
        Insert: {
          converted_client_account_id?: string | null
          archived_at?: string | null
          created_at?: string
          details?: Json | null
          email: string
          heard_about?: string | null
          heard_about_detail?: string | null
          id?: string
          lost_at?: string | null
          social_post_id?: string | null
          lost_reason?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          source?: string
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Update: {
          converted_client_account_id?: string | null
          archived_at?: string | null
          created_at?: string
          details?: Json | null
          email?: string
          heard_about?: string | null
          heard_about_detail?: string | null
          id?: string
          lost_at?: string | null
          social_post_id?: string | null
          lost_reason?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          source?: string
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_converted_client_account_id_fkey"
            columns: ["converted_client_account_id"]
            isOneToOne: false
            referencedRelation: "client_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          client_account_id: string | null
          created_at: string
          email: string | null
          first_login_at: string | null
          first_name: string | null
          last_name: string | null
          id: string
          name: string | null
          phone: string | null
          role: Database["public"]["Enums"]["user_role"]
        }
        Insert: {
          client_account_id?: string | null
          created_at?: string
          email?: string | null
          first_login_at?: string | null
          first_name?: string | null
          last_name?: string | null
          id: string
          name?: string | null
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
        }
        Update: {
          client_account_id?: string | null
          created_at?: string
          email?: string | null
          first_login_at?: string | null
          first_name?: string | null
          last_name?: string | null
          id?: string
          name?: string | null
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
        }
        Relationships: [
          {
            foreignKeyName: "profiles_client_account_id_fkey"
            columns: ["client_account_id"]
            isOneToOne: false
            referencedRelation: "client_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      setup_initiation: {
        Row: {
          email_provider: string | null
          esign_other: string | null
          esign_platform: string | null
          guru_cell: string | null
          guru_email: string | null
          guru_first_name: string | null
          guru_last_name: string | null
          guru_same_as_owner: boolean
          otc_password_set: boolean
          otc_username: string | null
          tms: string | null
          business_name: string
          cell_phone: string
          client_id: string
          company_structure: string
          created_at: string
          email: string
          engagement_type: string
          first_name: string
          id: string
          last_name: string
          priority_state: string | null
          states_serviced: string
          tc_count: number | null
          tools_other: string | null
          tools_used: string[]
          transactions_per_month: number | null
          transactions_under_contract: number | null
          updated_at: string
          upgrade_requested_at: string | null
        }
        Insert: {
          email_provider?: string | null
          esign_other?: string | null
          esign_platform?: string | null
          guru_cell?: string | null
          guru_email?: string | null
          guru_first_name?: string | null
          guru_last_name?: string | null
          guru_same_as_owner?: boolean
          otc_password_set?: boolean
          otc_username?: string | null
          tms?: string | null
          business_name: string
          cell_phone: string
          client_id: string
          company_structure: string
          created_at?: string
          email: string
          engagement_type?: string
          first_name: string
          id?: string
          last_name: string
          priority_state?: string | null
          states_serviced: string
          tc_count?: number | null
          tools_other?: string | null
          tools_used?: string[]
          transactions_per_month?: number | null
          transactions_under_contract?: number | null
          updated_at?: string
          upgrade_requested_at?: string | null
        }
        Update: {
          email_provider?: string | null
          esign_other?: string | null
          esign_platform?: string | null
          guru_cell?: string | null
          guru_email?: string | null
          guru_first_name?: string | null
          guru_last_name?: string | null
          guru_same_as_owner?: boolean
          otc_password_set?: boolean
          otc_username?: string | null
          tms?: string | null
          business_name?: string
          cell_phone?: string
          client_id?: string
          company_structure?: string
          created_at?: string
          email?: string
          engagement_type?: string
          first_name?: string
          id?: string
          last_name?: string
          priority_state?: string | null
          states_serviced?: string
          tc_count?: number | null
          tools_other?: string | null
          tools_used?: string[]
          transactions_per_month?: number | null
          transactions_under_contract?: number | null
          updated_at?: string
          upgrade_requested_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "setup_initiation_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      resource_items: {
        Row: {
          thumbnail_url: string | null
          body: string | null
          category: string
          contact_ids: string[]
          viewer_emails: string[]
          created_at: string
          file_key: string | null
          id: string
          sort_order: number
          title: string
          url: string | null
        }
        Insert: {
          thumbnail_url?: string | null
          body?: string | null
          category: string
          contact_ids?: string[]
          viewer_emails?: string[]
          created_at?: string
          file_key?: string | null
          id?: string
          sort_order?: number
          title: string
          url?: string | null
        }
        Update: {
          thumbnail_url?: string | null
          body?: string | null
          category?: string
          contact_ids?: string[]
          viewer_emails?: string[]
          created_at?: string
          file_key?: string | null
          id?: string
          sort_order?: number
          title?: string
          url?: string | null
        }
        Relationships: []
      }
      setup_step_resources: {
        Row: {
          created_at: string
          id: string
          kind: string
          label: string | null
          sort_order: number
          step_id: string
          url: string
        }
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          label?: string | null
          sort_order?: number
          step_id: string
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          label?: string | null
          sort_order?: number
          step_id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "setup_step_resources_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "setup_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      setup_steps: {
        Row: {
          completed_by: string
          created_at: string
          description: string | null
          estimated_hours: number | null
          id: string
          instructions: string | null
          is_future_build: boolean
          is_optional: boolean
          is_published: boolean
          key: string
          link_url: string | null
          path: Database["public"]["Enums"]["setup_path"]
          phase: string | null
          section: string
          sort_order: number
          step_type: Database["public"]["Enums"]["step_type"]
          title: string
          video_url: string | null
          video_thumbnail_url: string | null
        }
        Insert: {
          completed_by?: string
          created_at?: string
          description?: string | null
          estimated_hours?: number | null
          id?: string
          instructions?: string | null
          is_future_build?: boolean
          is_optional?: boolean
          is_published?: boolean
          key: string
          link_url?: string | null
          path: Database["public"]["Enums"]["setup_path"]
          phase?: string | null
          section: string
          sort_order?: number
          step_type: Database["public"]["Enums"]["step_type"]
          title: string
          video_url?: string | null
          video_thumbnail_url?: string | null
        }
        Update: {
          completed_by?: string
          created_at?: string
          description?: string | null
          estimated_hours?: number | null
          id?: string
          instructions?: string | null
          is_future_build?: boolean
          is_optional?: boolean
          is_published?: boolean
          key?: string
          link_url?: string | null
          path?: Database["public"]["Enums"]["setup_path"]
          phase?: string | null
          section?: string
          sort_order?: number
          step_type?: Database["public"]["Enums"]["step_type"]
          title?: string
          video_url?: string | null
          video_thumbnail_url?: string | null
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount_cents: number
          client_id: string
          created_at: string
          hours: number | null
          id: string
          kind: string
          step_id: string | null
          stripe_session_id: string
        }
        Insert: {
          amount_cents?: number
          client_id?: string
          created_at?: string
          hours?: number | null
          id?: string
          kind?: string
          step_id?: string | null
          stripe_session_id?: string
        }
        Update: {
          amount_cents?: number
          client_id?: string
          created_at?: string
          hours?: number | null
          id?: string
          kind?: string
          step_id?: string | null
          stripe_session_id?: string
        }
        Relationships: []
      }
      profile_activity_log: {
        Row: {
          actor_id: string | null
          created_at: string
          detail: string | null
          event_type: string
          id: string
          profile_id: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          detail?: string | null
          event_type: string
          id?: string
          profile_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          detail?: string | null
          event_type?: string
          id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_activity_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_activity_log_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      submissions: {
        Row: {
          client_id: string
          id: string
          reviewed_at: string | null
          reviewed_by: string | null
          specialist_feedback: string | null
          status: string
          step_id: string
          submitted_at: string
        }
        Insert: {
          client_id: string
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          specialist_feedback?: string | null
          status?: string
          step_id: string
          submitted_at?: string
        }
        Update: {
          client_id?: string
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          specialist_feedback?: string | null
          status?: string
          step_id?: string
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "submissions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "setup_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      coupon_redemptions: {
        Row: {
          access_ends_at: string
          client_account_id: string
          coupon_id: string
          ended_at: string | null
          id: string
          redeemed_at: string
          redeemed_by: string | null
        }
        Insert: {
          access_ends_at: string
          client_account_id: string
          coupon_id: string
          ended_at?: string | null
          id?: string
          redeemed_at?: string
          redeemed_by?: string | null
        }
        Update: {
          access_ends_at?: string
          client_account_id?: string
          coupon_id?: string
          ended_at?: string | null
          id?: string
          redeemed_at?: string
          redeemed_by?: string | null
        }
        Relationships: []
      }
      coupons: {
        Row: {
          active: boolean
          code: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          free_days: number
          id: string
          is_invite: boolean
          max_redemptions: number | null
          note: string | null
        }
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          free_days?: number
          id?: string
          is_invite?: boolean
          max_redemptions?: number | null
          note?: string | null
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          free_days?: number
          id?: string
          is_invite?: boolean
          max_redemptions?: number | null
          note?: string | null
        }
        Relationships: []
      }
      setup_requests: {
        Row: {
          client_account_id: string
          created_at: string
          done_at: string | null
          id: string
          requested_by: string | null
          step_id: string
        }
        Insert: {
          client_account_id: string
          created_at?: string
          done_at?: string | null
          id?: string
          requested_by?: string | null
          step_id: string
        }
        Update: {
          client_account_id?: string
          created_at?: string
          done_at?: string | null
          id?: string
          requested_by?: string | null
          step_id?: string
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          attachments: Json
          author_id: string
          body: string
          created_at: string
          id: string
          ticket_id: string
        }
        Insert: {
          attachments?: Json
          author_id: string
          body: string
          created_at?: string
          id?: string
          ticket_id: string
        }
        Update: {
          attachments?: Json
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          client_id: string
          created_at: string
          id: string
          status: string
          step_id: string | null
          subject: string
          updated_at: string
        }
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          status?: string
          step_id?: string | null
          subject: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          status?: string
          step_id?: string | null
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "setup_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      terminology: {
        Row: {
          applies: boolean
          client_id: string
          created_at: string
          id: string
          our_term: string
          sort_order: number
          your_term: string | null
        }
        Insert: {
          applies?: boolean
          client_id: string
          created_at?: string
          id?: string
          our_term: string
          sort_order?: number
          your_term?: string | null
        }
        Update: {
          applies?: boolean
          client_id?: string
          created_at?: string
          id?: string
          our_term?: string
          sort_order?: number
          your_term?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "terminology_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      delete_client_account: {
        Args: { target_account_id: string }
        Returns: number
      }
      is_dev: { Args: never; Returns: boolean }
      email_contacts_import: {
        Args: { rows: Json; add_tags: string[]; add_imports?: string[] }
        Returns: Json
      }
      bump_email_send: {
        Args: { p_id: string; p_click: boolean }
        Returns: undefined
      }
      merge_email_contacts: {
        Args: { keep: string; other: string }
        Returns: undefined
      }
      email_contacts_tag: {
        Args: { ids: string[]; tag: string; add: boolean }
        Returns: undefined
      }
      is_staff: { Args: never; Returns: boolean }
      my_client_account_id: { Args: never; Returns: string }
      run_legacy_cleanup: { Args: never; Returns: string }
      save_otc_password: { Args: { p_password: string }; Returns: undefined }
      restore_setup_step: { Args: { p_step_id: string }; Returns: undefined }
      run_legacy_cleanup_test: { Args: never; Returns: string }
    }
    Enums: {
      client_account_status: "active" | "paused" | "completed" | "churned"
      date_rule_status:
        | "confirmed"
        | "updated"
        | "removed"
        | "needs_input"
        | "custom"
      field_action: "keep" | "remove" | "add" | "rename"
      lead_status:
        | "new"
        | "contacted"
        | "info_sent"
        | "proposal_sent"
        | "won"
        | "lost"
      setup_path: "custom" | "express" | "existing"
      step_status:
        | "locked"
        | "not_started"
        | "in_progress"
        | "submitted"
        | "returned"
        | "approved"
      step_type:
        | "video"
        | "configurator"
        | "download"
        | "external_link"
        | "form"
        | "lesson"
        | "link"
      user_role: "dev" | "dev_admin" | "client_owner" | "client_admin"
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
      client_account_status: ["active", "paused", "completed", "churned"],
      date_rule_status: [
        "confirmed",
        "updated",
        "removed",
        "needs_input",
        "custom",
      ],
      field_action: ["keep", "remove", "add", "rename"],
      lead_status: [
        "new",
        "contacted",
        "info_sent",
        "proposal_sent",
        "won",
        "lost",
      ],
      setup_path: ["custom", "express", "existing"],
      step_status: [
        "locked",
        "not_started",
        "in_progress",
        "submitted",
        "returned",
        "approved",
      ],
      step_type: [
        "video",
        "configurator",
        "download",
        "external_link",
        "form",
        "lesson",
        "link",
      ],
      user_role: ["dev", "dev_admin", "client_owner", "client_admin"],
    },
  },
} as const
