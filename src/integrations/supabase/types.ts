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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      adhoc_invoice_counter: {
        Row: {
          next_number: number
          tenant_id: string
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          next_number?: number
          tenant_id: string
          updated_at?: string
          year: number
        }
        Update: {
          next_number?: number
          tenant_id?: string
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "adhoc_invoice_counter_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      adhoc_payment_rules: {
        Row: {
          created_at: string
          currency: string
          enabled: boolean
          id: string
          max_kwh: number | null
          max_minutes: number | null
          min_amount_cents: number
          name: string
          preauth_amount_cents: number
          preauth_expiry_minutes: number
          priority: number
          rounding_step_cents: number
          scope: Database["public"]["Enums"]["adhoc_rule_scope"]
          scope_id: string | null
          tariff_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          enabled?: boolean
          id?: string
          max_kwh?: number | null
          max_minutes?: number | null
          min_amount_cents?: number
          name: string
          preauth_amount_cents?: number
          preauth_expiry_minutes?: number
          priority?: number
          rounding_step_cents?: number
          scope: Database["public"]["Enums"]["adhoc_rule_scope"]
          scope_id?: string | null
          tariff_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          enabled?: boolean
          id?: string
          max_kwh?: number | null
          max_minutes?: number | null
          min_amount_cents?: number
          name?: string
          preauth_amount_cents?: number
          preauth_expiry_minutes?: number
          priority?: number
          rounding_step_cents?: number
          scope?: Database["public"]["Enums"]["adhoc_rule_scope"]
          scope_id?: string | null
          tariff_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "adhoc_payment_rules_tariff_id_fkey"
            columns: ["tariff_id"]
            isOneToOne: false
            referencedRelation: "charging_tariffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adhoc_payment_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      adhoc_payment_sessions: {
        Row: {
          captured_amount_cents: number
          card_brand: string | null
          card_last4: string | null
          charge_point_id: string | null
          charging_session_id: string | null
          connector_id: number | null
          created_at: string
          currency: string
          customer_address: string | null
          customer_email: string | null
          customer_name: string | null
          duration_minutes: number | null
          ended_at: string | null
          energy_kwh: number | null
          error: Json | null
          id: string
          invoice_number: string | null
          invoice_pdf_path: string | null
          ocpp_transaction_id: string | null
          preauth_amount_cents: number
          provider_id: string | null
          psp_reference: string | null
          refunded_amount_cents: number
          rule_id: string | null
          started_at: string
          state: Database["public"]["Enums"]["adhoc_payment_state"]
          tariff_snapshot: NonNullable<Json>
          tenant_id: string
          terminal_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          captured_amount_cents?: number
          card_brand?: string | null
          card_last4?: string | null
          charge_point_id?: string | null
          charging_session_id?: string | null
          connector_id?: number | null
          created_at?: string
          currency?: string
          customer_address?: string | null
          customer_email?: string | null
          customer_name?: string | null
          duration_minutes?: number | null
          ended_at?: string | null
          energy_kwh?: number | null
          error?: Json | null
          id?: string
          invoice_number?: string | null
          invoice_pdf_path?: string | null
          ocpp_transaction_id?: string | null
          preauth_amount_cents?: number
          provider_id?: string | null
          psp_reference?: string | null
          refunded_amount_cents?: number
          rule_id?: string | null
          started_at?: string
          state?: Database["public"]["Enums"]["adhoc_payment_state"]
          tariff_snapshot?: NonNullable<Json>
          tenant_id: string
          terminal_id?: string | null
          updated_at?: string
        }
        Update: {
          captured_amount_cents?: number
          card_brand?: string | null
          card_last4?: string | null
          charge_point_id?: string | null
          charging_session_id?: string | null
          connector_id?: number | null
          created_at?: string
          currency?: string
          customer_address?: string | null
          customer_email?: string | null
          customer_name?: string | null
          duration_minutes?: number | null
          ended_at?: string | null
          energy_kwh?: number | null
          error?: Json | null
          id?: string
          invoice_number?: string | null
          invoice_pdf_path?: string | null
          ocpp_transaction_id?: string | null
          preauth_amount_cents?: number
          provider_id?: string | null
          psp_reference?: string | null
          refunded_amount_cents?: number
          rule_id?: string | null
          started_at?: string
          state?: Database["public"]["Enums"]["adhoc_payment_state"]
          tariff_snapshot?: NonNullable<Json>
          tenant_id?: string
          terminal_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "adhoc_payment_sessions_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adhoc_payment_sessions_charging_session_id_fkey"
            columns: ["charging_session_id"]
            isOneToOne: false
            referencedRelation: "charging_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adhoc_payment_sessions_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "payment_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adhoc_payment_sessions_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "adhoc_payment_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adhoc_payment_sessions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adhoc_payment_sessions_terminal_id_fkey"
            columns: ["terminal_id"]
            isOneToOne: false
            referencedRelation: "payment_terminals"
            referencedColumns: ["id"]
          },
        ]
      }
      aicono_billing_settings: {
        Row: {
          bank_name: string | null
          bic: string | null
          city: string | null
          company_name: string
          country: string | null
          email: string | null
          footer_note: string | null
          iban: string | null
          id: boolean
          managing_director: string | null
          number_prefix: string
          payment_terms_days: number
          phone: string | null
          postal_code: string | null
          register_court: string | null
          register_number: string | null
          street: string | null
          tax_number: string | null
          updated_at: string
          vat_id: string | null
          vat_rate: number
          website: string | null
        }
        ComputedFields: never
        Insert: {
          bank_name?: string | null
          bic?: string | null
          city?: string | null
          company_name?: string
          country?: string | null
          email?: string | null
          footer_note?: string | null
          iban?: string | null
          id?: boolean
          managing_director?: string | null
          number_prefix?: string
          payment_terms_days?: number
          phone?: string | null
          postal_code?: string | null
          register_court?: string | null
          register_number?: string | null
          street?: string | null
          tax_number?: string | null
          updated_at?: string
          vat_id?: string | null
          vat_rate?: number
          website?: string | null
        }
        Update: {
          bank_name?: string | null
          bic?: string | null
          city?: string | null
          company_name?: string
          country?: string | null
          email?: string | null
          footer_note?: string | null
          iban?: string | null
          id?: boolean
          managing_director?: string | null
          number_prefix?: string
          payment_terms_days?: number
          phone?: string | null
          postal_code?: string | null
          register_court?: string | null
          register_number?: string | null
          street?: string | null
          tax_number?: string | null
          updated_at?: string
          vat_id?: string | null
          vat_rate?: number
          website?: string | null
        }
        Relationships: []
      }
      aicono_invoice_counter: {
        Row: {
          last_number: number
          year: number
        }
        ComputedFields: never
        Insert: {
          last_number?: number
          year: number
        }
        Update: {
          last_number?: number
          year?: number
        }
        Relationships: []
      }
      alert_rules: {
        Row: {
          created_at: string
          energy_type: string
          id: string
          is_active: boolean
          location_id: string | null
          meter_id: string | null
          name: string
          notification_email: string | null
          tenant_id: string
          threshold_type: string
          threshold_unit: string
          threshold_value: number
          time_unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          energy_type?: string
          id?: string
          is_active?: boolean
          location_id?: string | null
          meter_id?: string | null
          name: string
          notification_email?: string | null
          tenant_id: string
          threshold_type?: string
          threshold_unit?: string
          threshold_value: number
          time_unit?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          energy_type?: string
          id?: string
          is_active?: boolean
          location_id?: string | null
          meter_id?: string | null
          name?: string
          notification_email?: string | null
          tenant_id?: string
          threshold_type?: string
          threshold_unit?: string
          threshold_value?: number
          time_unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "alert_rules_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_rules_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      analysis_workspace_shares: {
        Row: {
          can_edit: boolean
          created_at: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          can_edit?: boolean
          created_at?: string
          user_id: string
          workspace_id: string
        }
        Update: {
          can_edit?: boolean
          created_at?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "analysis_workspace_shares_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "analysis_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      analysis_workspace_templates: {
        Row: {
          blocks: NonNullable<Json>
          category: string
          created_at: string
          created_by: string | null
          description: string | null
          icon: string | null
          id: string
          is_system: boolean
          layout: NonNullable<Json>
          name: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          blocks?: NonNullable<Json>
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_system?: boolean
          layout?: NonNullable<Json>
          name: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          blocks?: NonNullable<Json>
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_system?: boolean
          layout?: NonNullable<Json>
          name?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      analysis_workspaces: {
        Row: {
          blocks: NonNullable<Json>
          created_at: string
          created_by: string
          description: string | null
          id: string
          is_shared: boolean
          layout: NonNullable<Json>
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          blocks?: NonNullable<Json>
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          is_shared?: boolean
          layout?: NonNullable<Json>
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          blocks?: NonNullable<Json>
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          is_shared?: boolean
          layout?: NonNullable<Json>
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "analysis_workspaces_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      arbitrage_strategies: {
        Row: {
          buy_below_eur_mwh: number
          created_at: string
          id: string
          is_active: boolean
          is_archived: boolean
          name: string
          sell_above_eur_mwh: number
          source: string
          storage_id: string
          tenant_id: string
          updated_at: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          buy_below_eur_mwh?: number
          created_at?: string
          id?: string
          is_active?: boolean
          is_archived?: boolean
          name: string
          sell_above_eur_mwh?: number
          source?: string
          storage_id: string
          tenant_id: string
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          buy_below_eur_mwh?: number
          created_at?: string
          id?: string
          is_active?: boolean
          is_archived?: boolean
          name?: string
          sell_above_eur_mwh?: number
          source?: string
          storage_id?: string
          tenant_id?: string
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "arbitrage_strategies_storage_id_fkey"
            columns: ["storage_id"]
            isOneToOne: false
            referencedRelation: "energy_storages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arbitrage_strategies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      arbitrage_trades: {
        Row: {
          created_at: string
          energy_kwh: number
          id: string
          price_eur_mwh: number
          revenue_eur: number
          storage_id: string
          strategy_id: string | null
          tenant_id: string
          timestamp: string
          trade_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          energy_kwh?: number
          id?: string
          price_eur_mwh?: number
          revenue_eur?: number
          storage_id: string
          strategy_id?: string | null
          tenant_id: string
          timestamp?: string
          trade_type?: string
        }
        Update: {
          created_at?: string
          energy_kwh?: number
          id?: string
          price_eur_mwh?: number
          revenue_eur?: number
          storage_id?: string
          strategy_id?: string | null
          tenant_id?: string
          timestamp?: string
          trade_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "arbitrage_trades_storage_id_fkey"
            columns: ["storage_id"]
            isOneToOne: false
            referencedRelation: "energy_storages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arbitrage_trades_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "arbitrage_strategies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arbitrage_trades_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_email: string | null
          actor_role: string | null
          actor_user_id: string | null
          after: Json | null
          before: Json | null
          created_at: string
          entity_id: string | null
          entity_label: string | null
          entity_type: string
          id: string
          ip_address: unknown
          metadata: Json | null
          partner_id: string | null
          support_session_id: string | null
          tenant_id: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_role?: string | null
          actor_user_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_label?: string | null
          entity_type: string
          id?: string
          ip_address?: unknown
          metadata?: Json | null
          partner_id?: string | null
          support_session_id?: string | null
          tenant_id?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_role?: string | null
          actor_user_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_label?: string | null
          entity_type?: string
          id?: string
          ip_address?: unknown
          metadata?: Json | null
          partner_id?: string | null
          support_session_id?: string | null
          tenant_id?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_support_session_id_fkey"
            columns: ["support_session_id"]
            isOneToOne: false
            referencedRelation: "support_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_execution_log: {
        Row: {
          actions_executed: Json | null
          automation_id: string
          created_at: string
          duration_ms: number | null
          error_message: string | null
          executed_at: string
          execution_source: string
          id: string
          status: string
          tenant_id: string
          trigger_type: string
        }
        ComputedFields: never
        Insert: {
          actions_executed?: Json | null
          automation_id: string
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          executed_at?: string
          execution_source?: string
          id?: string
          status?: string
          tenant_id: string
          trigger_type?: string
        }
        Update: {
          actions_executed?: Json | null
          automation_id?: string
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          executed_at?: string
          execution_source?: string
          id?: string
          status?: string
          tenant_id?: string
          trigger_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_execution_log_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "location_automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_execution_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_scenes: {
        Row: {
          color: string | null
          created_at: string
          description: string | null
          icon: string | null
          id: string
          is_template: boolean
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_template?: boolean
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_template?: boolean
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_scenes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      backup_snapshots: {
        Row: {
          backup_type: string
          created_at: string
          created_by: string | null
          data: Json | null
          error_message: string | null
          expires_at: string
          id: string
          rows_count: number
          size_bytes: number
          status: string
          tables_count: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          backup_type?: string
          created_at?: string
          created_by?: string | null
          data?: Json | null
          error_message?: string | null
          expires_at?: string
          id?: string
          rows_count?: number
          size_bytes?: number
          status?: string
          tables_count?: number
          tenant_id: string
        }
        Update: {
          backup_type?: string
          created_at?: string
          created_by?: string | null
          data?: Json | null
          error_message?: string | null
          expires_at?: string
          id?: string
          rows_count?: number
          size_bytes?: number
          status?: string
          tables_count?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "backup_snapshots_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      board_templates: {
        Row: {
          code: string
          created_at: string
          default_layout: NonNullable<Json>
          description: string | null
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          default_layout: NonNullable<Json>
          description?: string | null
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          default_layout?: NonNullable<Json>
          description?: string | null
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      board_themes: {
        Row: {
          colors_dark: NonNullable<Json>
          colors_light: NonNullable<Json>
          created_at: string
          id: string
          is_system: boolean
          name: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          colors_dark: NonNullable<Json>
          colors_light: NonNullable<Json>
          created_at?: string
          id?: string
          is_system?: boolean
          name: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          colors_dark?: NonNullable<Json>
          colors_light?: NonNullable<Json>
          created_at?: string
          id?: string
          is_system?: boolean
          name?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_themes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      board_user_layouts: {
        Row: {
          created_at: string
          id: string
          template_code: string
          tenant_id: string
          theme_id: string | null
          theme_mode: string
          tiles: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          template_code?: string
          tenant_id: string
          theme_id?: string | null
          theme_mode?: string
          tiles?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          template_code?: string
          tenant_id?: string
          theme_id?: string | null
          theme_mode?: string
          tiles?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_user_layouts_template_code_fkey"
            columns: ["template_code"]
            isOneToOne: false
            referencedRelation: "board_templates"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "board_user_layouts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_user_layouts_theme_id_fkey"
            columns: ["theme_id"]
            isOneToOne: false
            referencedRelation: "board_themes"
            referencedColumns: ["id"]
          },
        ]
      }
      bridge_event_log: {
        Row: {
          details: Json | null
          event_type: string
          id: number
          link_id: string | null
          message: string | null
          occurred_at: string
          severity: Database["public"]["Enums"]["bridge_event_severity"]
          tenant_id: string | null
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          details?: Json | null
          event_type: string
          id?: number
          link_id?: string | null
          message?: string | null
          occurred_at?: string
          severity?: Database["public"]["Enums"]["bridge_event_severity"]
          tenant_id?: string | null
          worker_id?: string | null
        }
        Update: {
          details?: Json | null
          event_type?: string
          id?: number
          link_id?: string | null
          message?: string | null
          occurred_at?: string
          severity?: Database["public"]["Enums"]["bridge_event_severity"]
          tenant_id?: string | null
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bridge_event_log_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "bridge_miniserver_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bridge_event_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bridge_event_log_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "bridge_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      bridge_miniserver_links: {
        Row: {
          connection_kind: Database["public"]["Enums"]["bridge_connection_kind"]
          created_at: string
          credentials_encrypted: string | null
          enabled: boolean
          endpoint: string | null
          firmware: string | null
          id: string
          last_connected_at: string | null
          last_event_at: string | null
          location_id: string | null
          miniserver_generation: number
          miniserver_serial: string
          notes: string | null
          subscribed_uuids: NonNullable<Json>
          tenant_id: string | null
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          connection_kind?: Database["public"]["Enums"]["bridge_connection_kind"]
          created_at?: string
          credentials_encrypted?: string | null
          enabled?: boolean
          endpoint?: string | null
          firmware?: string | null
          id?: string
          last_connected_at?: string | null
          last_event_at?: string | null
          location_id?: string | null
          miniserver_generation?: number
          miniserver_serial: string
          notes?: string | null
          subscribed_uuids?: NonNullable<Json>
          tenant_id?: string | null
          updated_at?: string
          worker_id: string
        }
        Update: {
          connection_kind?: Database["public"]["Enums"]["bridge_connection_kind"]
          created_at?: string
          credentials_encrypted?: string | null
          enabled?: boolean
          endpoint?: string | null
          firmware?: string | null
          id?: string
          last_connected_at?: string | null
          last_event_at?: string | null
          location_id?: string | null
          miniserver_generation?: number
          miniserver_serial?: string
          notes?: string | null
          subscribed_uuids?: NonNullable<Json>
          tenant_id?: string | null
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bridge_miniserver_links_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bridge_miniserver_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bridge_miniserver_links_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "bridge_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      bridge_raw_samples: {
        Row: {
          id: number
          link_id: string | null
          miniserver_serial: string
          processed_at: string | null
          received_at: string
          tenant_id: string | null
          uuid: string
          value: number
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          id?: number
          link_id?: string | null
          miniserver_serial: string
          processed_at?: string | null
          received_at?: string
          tenant_id?: string | null
          uuid: string
          value: number
          worker_id?: string | null
        }
        Update: {
          id?: number
          link_id?: string | null
          miniserver_serial?: string
          processed_at?: string | null
          received_at?: string
          tenant_id?: string | null
          uuid?: string
          value?: number
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bridge_raw_samples_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "bridge_miniserver_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bridge_raw_samples_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bridge_raw_samples_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "bridge_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      bridge_workers: {
        Row: {
          created_at: string
          description: string | null
          enabled: boolean
          host: string | null
          id: string
          last_error: string | null
          last_heartbeat_at: string | null
          name: string
          status: Database["public"]["Enums"]["bridge_worker_status"]
          updated_at: string
          version: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          host?: string | null
          id?: string
          last_error?: string | null
          last_heartbeat_at?: string | null
          name: string
          status?: Database["public"]["Enums"]["bridge_worker_status"]
          updated_at?: string
          version?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          host?: string | null
          id?: string
          last_error?: string | null
          last_heartbeat_at?: string | null
          name?: string
          status?: Database["public"]["Enums"]["bridge_worker_status"]
          updated_at?: string
          version?: string | null
        }
        Relationships: []
      }
      brighthub_settings: {
        Row: {
          api_key: string
          auto_sync_readings: boolean
          created_at: string
          id: string
          is_enabled: boolean
          last_intraday_sync_at: string | null
          last_meter_sync_at: string | null
          last_reading_sync_at: string | null
          location_id: string | null
          tenant_id: string
          updated_at: string
          webhook_secret: string
          webhook_url: string
        }
        ComputedFields: never
        Insert: {
          api_key?: string
          auto_sync_readings?: boolean
          created_at?: string
          id?: string
          is_enabled?: boolean
          last_intraday_sync_at?: string | null
          last_meter_sync_at?: string | null
          last_reading_sync_at?: string | null
          location_id?: string | null
          tenant_id: string
          updated_at?: string
          webhook_secret?: string
          webhook_url?: string
        }
        Update: {
          api_key?: string
          auto_sync_readings?: boolean
          created_at?: string
          id?: string
          is_enabled?: boolean
          last_intraday_sync_at?: string | null
          last_meter_sync_at?: string | null
          last_reading_sync_at?: string | null
          location_id?: string | null
          tenant_id?: string
          updated_at?: string
          webhook_secret?: string
          webhook_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "brighthub_settings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brighthub_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      charge_point_active_profile: {
        Row: {
          applied_at: string
          charge_point_id: string
          connector_id: number
          current_limit_a: number | null
          current_limit_w: number | null
          expires_at: string | null
          id: string
          metadata: Json | null
          profile_purpose: string
          source: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string
          charge_point_id: string
          connector_id?: number
          current_limit_a?: number | null
          current_limit_w?: number | null
          expires_at?: string | null
          id?: string
          metadata?: Json | null
          profile_purpose?: string
          source: string
        }
        Update: {
          applied_at?: string
          charge_point_id?: string
          connector_id?: number
          current_limit_a?: number | null
          current_limit_w?: number | null
          expires_at?: string | null
          id?: string
          metadata?: Json | null
          profile_purpose?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "charge_point_active_profile_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
        ]
      }
      charge_point_allowed_user_groups: {
        Row: {
          charge_point_id: string
          created_at: string
          id: string
          user_group_id: string
        }
        ComputedFields: never
        Insert: {
          charge_point_id: string
          created_at?: string
          id?: string
          user_group_id: string
        }
        Update: {
          charge_point_id?: string
          created_at?: string
          id?: string
          user_group_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "charge_point_allowed_user_groups_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_point_allowed_user_groups_user_group_id_fkey"
            columns: ["user_group_id"]
            isOneToOne: false
            referencedRelation: "charging_user_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      charge_point_capabilities: {
        Row: {
          charge_point_id: string
          created_at: string
          last_probed_at: string
          max_sample_length: number | null
          min_sample_interval: number | null
          raw_config: NonNullable<Json>
          supported_measurands: string[]
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          charge_point_id: string
          created_at?: string
          last_probed_at?: string
          max_sample_length?: number | null
          min_sample_interval?: number | null
          raw_config?: NonNullable<Json>
          supported_measurands?: string[]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          charge_point_id?: string
          created_at?: string
          last_probed_at?: string
          max_sample_length?: number | null
          min_sample_interval?: number | null
          raw_config?: NonNullable<Json>
          supported_measurands?: string[]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "charge_point_capabilities_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: true
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
        ]
      }
      charge_point_connectors: {
        Row: {
          charge_point_id: string
          charging_mode: string
          connector_id: number
          connector_type: string
          created_at: string
          display_order: number
          id: string
          last_status_at: string | null
          max_power_kw: number
          name: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          charge_point_id: string
          charging_mode?: string
          connector_id: number
          connector_type?: string
          created_at?: string
          display_order?: number
          id?: string
          last_status_at?: string | null
          max_power_kw?: number
          name?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          charge_point_id?: string
          charging_mode?: string
          connector_id?: number
          connector_type?: string
          created_at?: string
          display_order?: number
          id?: string
          last_status_at?: string | null
          max_power_kw?: number
          name?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "charge_point_connectors_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
        ]
      }
      charge_point_economics: {
        Row: {
          capex_cents: number
          charge_point_id: string
          commissioned_on: string | null
          created_at: string
          electricity_cost_eur_per_kwh: number
          notes: string | null
          opex_monthly_cents: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capex_cents?: number
          charge_point_id: string
          commissioned_on?: string | null
          created_at?: string
          electricity_cost_eur_per_kwh?: number
          notes?: string | null
          opex_monthly_cents?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          capex_cents?: number
          charge_point_id?: string
          commissioned_on?: string | null
          created_at?: string
          electricity_cost_eur_per_kwh?: number
          notes?: string | null
          opex_monthly_cents?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "charge_point_economics_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: true
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_point_economics_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      charge_point_group_allowed_user_groups: {
        Row: {
          created_at: string
          group_id: string
          id: string
          user_group_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          user_group_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          user_group_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "charge_point_group_allowed_user_groups_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "charge_point_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_point_group_allowed_user_groups_user_group_id_fkey"
            columns: ["user_group_id"]
            isOneToOne: false
            referencedRelation: "charging_user_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      charge_point_groups: {
        Row: {
          access_settings: NonNullable<Json>
          created_at: string
          description: string | null
          energy_settings: NonNullable<Json>
          id: string
          location_id: string | null
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_settings?: NonNullable<Json>
          created_at?: string
          description?: string | null
          energy_settings?: NonNullable<Json>
          id?: string
          location_id?: string | null
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          access_settings?: NonNullable<Json>
          created_at?: string
          description?: string | null
          energy_settings?: NonNullable<Json>
          id?: string
          location_id?: string | null
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "charge_point_groups_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      charge_point_ocpp_credentials: {
        Row: {
          charge_point_id: string
          password_hash: string
          rotated_at: string
          rotated_by: string | null
        }
        ComputedFields: never
        Insert: {
          charge_point_id: string
          password_hash: string
          rotated_at?: string
          rotated_by?: string | null
        }
        Update: {
          charge_point_id?: string
          password_hash?: string
          rotated_at?: string
          rotated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "charge_point_ocpp_credentials_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: true
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
        ]
      }
      charge_point_sample_move_steps: {
        Row: {
          created_at: string
          direction: string
          duration_ms: number
          fingerprint: string | null
          first_sampled_at: string | null
          id: number
          last_sampled_at: string | null
          move_id: string
          moved_total_after: number
          note: string | null
          ok: boolean
          rows_moved: number
          source_remaining_checked: number | null
          step_no: number
          value_sum: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          direction: string
          duration_ms?: number
          fingerprint?: string | null
          first_sampled_at?: string | null
          id?: number
          last_sampled_at?: string | null
          move_id: string
          moved_total_after: number
          note?: string | null
          ok: boolean
          rows_moved?: number
          source_remaining_checked?: number | null
          step_no: number
          value_sum?: number | null
        }
        Update: {
          created_at?: string
          direction?: string
          duration_ms?: number
          fingerprint?: string | null
          first_sampled_at?: string | null
          id?: number
          last_sampled_at?: string | null
          move_id?: string
          moved_total_after?: number
          note?: string | null
          ok?: boolean
          rows_moved?: number
          source_remaining_checked?: number | null
          step_no?: number
          value_sum?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "charge_point_sample_move_steps_move_id_fkey"
            columns: ["move_id"]
            isOneToOne: false
            referencedRelation: "charge_point_sample_moves"
            referencedColumns: ["id"]
          },
        ]
      }
      charge_point_sample_moves: {
        Row: {
          batch_size: number
          created_at: string
          db_size_start: number
          direction: string
          expected_total: number
          finished_at: string | null
          id: string
          moved_total: number
          pause_reason: string | null
          sample_first_at: string | null
          sample_last_at: string | null
          source_charge_point_id: string
          status: string
          step_count: number
          target_before: number
          target_charge_point_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_size?: number
          created_at?: string
          db_size_start?: number
          direction?: string
          expected_total: number
          finished_at?: string | null
          id?: string
          moved_total?: number
          pause_reason?: string | null
          sample_first_at?: string | null
          sample_last_at?: string | null
          source_charge_point_id: string
          status?: string
          step_count?: number
          target_before?: number
          target_charge_point_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          batch_size?: number
          created_at?: string
          db_size_start?: number
          direction?: string
          expected_total?: number
          finished_at?: string | null
          id?: string
          moved_total?: number
          pause_reason?: string | null
          sample_first_at?: string | null
          sample_last_at?: string | null
          source_charge_point_id?: string
          status?: string
          step_count?: number
          target_before?: number
          target_charge_point_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "charge_point_sample_moves_source_charge_point_id_fkey"
            columns: ["source_charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_point_sample_moves_target_charge_point_id_fkey"
            columns: ["target_charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
        ]
      }
      charge_point_terminals: {
        Row: {
          charge_point_id: string
          connector_id: number | null
          created_at: string
          id: string
          is_primary: boolean
          tenant_id: string
          terminal_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          charge_point_id: string
          connector_id?: number | null
          created_at?: string
          id?: string
          is_primary?: boolean
          tenant_id: string
          terminal_id: string
          updated_at?: string
        }
        Update: {
          charge_point_id?: string
          connector_id?: number | null
          created_at?: string
          id?: string
          is_primary?: boolean
          tenant_id?: string
          terminal_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "charge_point_terminals_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_point_terminals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_point_terminals_terminal_id_fkey"
            columns: ["terminal_id"]
            isOneToOne: false
            referencedRelation: "payment_terminals"
            referencedColumns: ["id"]
          },
        ]
      }
      charge_point_uptime_snapshots: {
        Row: {
          charge_point_id: string
          id: number
          is_online: boolean
          recorded_at: string
        }
        ComputedFields: never
        Insert: {
          charge_point_id: string
          id?: number
          is_online: boolean
          recorded_at?: string
        }
        Update: {
          charge_point_id?: string
          id?: number
          is_online?: boolean
          recorded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "charge_point_uptime_snapshots_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
        ]
      }
      charge_points: {
        Row: {
          access_settings: NonNullable<Json>
          address: string | null
          auth_required: boolean
          auto_reboot_enabled: boolean
          auto_reboot_last_run_at: string | null
          auto_reboot_skip_if_charging: boolean
          auto_reboot_time: string
          auto_reboot_type: string
          cable_attached: boolean | null
          certificate_required: boolean
          certificate_type: string | null
          charger_model_id: string | null
          charger_variant: string | null
          charging_type: string | null
          cheap_charging_schedule: Json | null
          connection_protocol: string
          connector_count: number
          connector_type: string
          controlled_by_charge_point_id: string | null
          created_at: string
          data_source: string
          eichrecht_enabled: boolean
          energy_settings: NonNullable<Json>
          firmware_version: string | null
          group_id: string | null
          id: string
          last_heartbeat: string | null
          last_ws_pong_at: string | null
          latitude: number | null
          linked_meter_id: string | null
          location_id: string | null
          longitude: number | null
          loxone_bindings: NonNullable<Json>
          loxone_integration_id: string | null
          loxone_online: boolean | null
          loxone_online_checked_at: string | null
          max_power_kw: number
          meter_format: string
          meter_public_key: string | null
          model: string | null
          name: string
          ocpp_id: string | null
          ocpp_link: string | null
          ocpp_password: string | null
          ocpp_password_set: boolean
          ocpp_static_limit: Json | null
          photo_url: string | null
          power_limit_schedule: Json | null
          rfid_read_mode: string
          station_template: string | null
          status: string
          supports_change_configuration: boolean | null
          supports_charging_profile: boolean | null
          supports_connector_lock: boolean | null
          tenant_id: string
          updated_at: string
          usage_type: string
          vendor: string | null
          ws_connected: boolean
          ws_connected_since: string | null
        }
        ComputedFields: never
        Insert: {
          access_settings?: NonNullable<Json>
          address?: string | null
          auth_required?: boolean
          auto_reboot_enabled?: boolean
          auto_reboot_last_run_at?: string | null
          auto_reboot_skip_if_charging?: boolean
          auto_reboot_time?: string
          auto_reboot_type?: string
          cable_attached?: boolean | null
          certificate_required?: boolean
          certificate_type?: string | null
          charger_model_id?: string | null
          charger_variant?: string | null
          charging_type?: string | null
          cheap_charging_schedule?: Json | null
          connection_protocol?: string
          connector_count?: number
          connector_type?: string
          controlled_by_charge_point_id?: string | null
          created_at?: string
          data_source?: string
          eichrecht_enabled?: boolean
          energy_settings?: NonNullable<Json>
          firmware_version?: string | null
          group_id?: string | null
          id?: string
          last_heartbeat?: string | null
          last_ws_pong_at?: string | null
          latitude?: number | null
          linked_meter_id?: string | null
          location_id?: string | null
          longitude?: number | null
          loxone_bindings?: NonNullable<Json>
          loxone_integration_id?: string | null
          loxone_online?: boolean | null
          loxone_online_checked_at?: string | null
          max_power_kw?: number
          meter_format?: string
          meter_public_key?: string | null
          model?: string | null
          name: string
          ocpp_id?: string | null
          ocpp_link?: string | null
          ocpp_password?: string | null
          ocpp_password_set?: boolean
          ocpp_static_limit?: Json | null
          photo_url?: string | null
          power_limit_schedule?: Json | null
          rfid_read_mode?: string
          station_template?: string | null
          status?: string
          supports_change_configuration?: boolean | null
          supports_charging_profile?: boolean | null
          supports_connector_lock?: boolean | null
          tenant_id: string
          updated_at?: string
          usage_type?: string
          vendor?: string | null
          ws_connected?: boolean
          ws_connected_since?: string | null
        }
        Update: {
          access_settings?: NonNullable<Json>
          address?: string | null
          auth_required?: boolean
          auto_reboot_enabled?: boolean
          auto_reboot_last_run_at?: string | null
          auto_reboot_skip_if_charging?: boolean
          auto_reboot_time?: string
          auto_reboot_type?: string
          cable_attached?: boolean | null
          certificate_required?: boolean
          certificate_type?: string | null
          charger_model_id?: string | null
          charger_variant?: string | null
          charging_type?: string | null
          cheap_charging_schedule?: Json | null
          connection_protocol?: string
          connector_count?: number
          connector_type?: string
          controlled_by_charge_point_id?: string | null
          created_at?: string
          data_source?: string
          eichrecht_enabled?: boolean
          energy_settings?: NonNullable<Json>
          firmware_version?: string | null
          group_id?: string | null
          id?: string
          last_heartbeat?: string | null
          last_ws_pong_at?: string | null
          latitude?: number | null
          linked_meter_id?: string | null
          location_id?: string | null
          longitude?: number | null
          loxone_bindings?: NonNullable<Json>
          loxone_integration_id?: string | null
          loxone_online?: boolean | null
          loxone_online_checked_at?: string | null
          max_power_kw?: number
          meter_format?: string
          meter_public_key?: string | null
          model?: string | null
          name?: string
          ocpp_id?: string | null
          ocpp_link?: string | null
          ocpp_password?: string | null
          ocpp_password_set?: boolean
          ocpp_static_limit?: Json | null
          photo_url?: string | null
          power_limit_schedule?: Json | null
          rfid_read_mode?: string
          station_template?: string | null
          status?: string
          supports_change_configuration?: boolean | null
          supports_charging_profile?: boolean | null
          supports_connector_lock?: boolean | null
          tenant_id?: string
          updated_at?: string
          usage_type?: string
          vendor?: string | null
          ws_connected?: boolean
          ws_connected_since?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "charge_points_charger_model_id_fkey"
            columns: ["charger_model_id"]
            isOneToOne: false
            referencedRelation: "charger_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_points_controlled_by_charge_point_id_fkey"
            columns: ["controlled_by_charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_points_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "charge_point_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_points_linked_meter_id_fkey"
            columns: ["linked_meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_points_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_points_loxone_integration_id_fkey"
            columns: ["loxone_integration_id"]
            isOneToOne: false
            referencedRelation: "location_integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_points_station_template_fkey"
            columns: ["station_template"]
            isOneToOne: false
            referencedRelation: "station_templates"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "charge_points_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      charger_models: {
        Row: {
          charging_type: string
          created_at: string
          dlm_notes: string | null
          id: string
          is_active: boolean
          modbus_template_id: string | null
          model: string
          notes: string | null
          power_kw: number | null
          protocol: string
          updated_at: string
          variants: Json | null
          vendor: string
        }
        ComputedFields: never
        Insert: {
          charging_type?: string
          created_at?: string
          dlm_notes?: string | null
          id?: string
          is_active?: boolean
          modbus_template_id?: string | null
          model: string
          notes?: string | null
          power_kw?: number | null
          protocol?: string
          updated_at?: string
          variants?: Json | null
          vendor: string
        }
        Update: {
          charging_type?: string
          created_at?: string
          dlm_notes?: string | null
          id?: string
          is_active?: boolean
          modbus_template_id?: string | null
          model?: string
          notes?: string | null
          power_kw?: number | null
          protocol?: string
          updated_at?: string
          variants?: Json | null
          vendor?: string
        }
        Relationships: [
          {
            foreignKeyName: "charger_models_modbus_template_id_fkey"
            columns: ["modbus_template_id"]
            isOneToOne: false
            referencedRelation: "wallbox_modbus_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      charging_access_log: {
        Row: {
          charge_point_id: string | null
          charge_point_ocpp_id: string | null
          created_at: string
          id: string
          id_tag: string | null
          metadata: Json | null
          reason: string | null
          result: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          charge_point_id?: string | null
          charge_point_ocpp_id?: string | null
          created_at?: string
          id?: string
          id_tag?: string | null
          metadata?: Json | null
          reason?: string | null
          result: string
          tenant_id: string
        }
        Update: {
          charge_point_id?: string | null
          charge_point_ocpp_id?: string | null
          created_at?: string
          id?: string
          id_tag?: string | null
          metadata?: Json | null
          reason?: string | null
          result?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "charging_access_log_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
        ]
      }
      charging_billing_group_members: {
        Row: {
          created_at: string
          group_id: string
          id: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "charging_billing_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "charging_billing_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_billing_group_members_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_billing_group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "charging_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_billing_group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "charging_users_public"
            referencedColumns: ["id"]
          },
        ]
      }
      charging_billing_groups: {
        Row: {
          billing_address: string | null
          billing_email: string | null
          company_name: string | null
          created_at: string
          id: string
          name: string
          notes: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_address?: string | null
          billing_email?: string | null
          company_name?: string | null
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          billing_address?: string | null
          billing_email?: string | null
          company_name?: string | null
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "charging_billing_groups_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      charging_invoice_counter: {
        Row: {
          last_number: number
          tenant_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          last_number?: number
          tenant_id: string
          year: number
        }
        Update: {
          last_number?: number
          tenant_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "charging_invoice_counter_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      charging_invoice_sessions: {
        Row: {
          created_at: string
          id: string
          invoice_id: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invoice_id: string
          session_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invoice_id?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "charging_invoice_sessions_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "charging_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_invoice_sessions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "charging_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      charging_invoice_settings: {
        Row: {
          bank_name: string | null
          bic: string | null
          company_address: string
          company_email: string | null
          company_name: string
          company_phone: string | null
          created_at: string
          footer_text: string | null
          iban: string | null
          id: string
          logo_url: string | null
          tax_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bank_name?: string | null
          bic?: string | null
          company_address?: string
          company_email?: string | null
          company_name?: string
          company_phone?: string | null
          created_at?: string
          footer_text?: string | null
          iban?: string | null
          id?: string
          logo_url?: string | null
          tax_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          bank_name?: string | null
          bic?: string | null
          company_address?: string
          company_email?: string | null
          company_name?: string
          company_phone?: string | null
          created_at?: string
          footer_text?: string | null
          iban?: string | null
          id?: string
          logo_url?: string | null
          tax_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "charging_invoice_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      charging_invoices: {
        Row: {
          billing_group_id: string | null
          created_at: string
          currency: string
          email_send_count: number
          email_sent_at: string | null
          id: string
          idle_fee_amount: number
          invoice_date: string
          invoice_number: string | null
          issued_at: string | null
          net_amount: number
          pdf_storage_path: string | null
          period_end: string | null
          period_start: string | null
          session_id: string | null
          status: string
          tariff_id: string | null
          tax_amount: number
          tax_rate_percent: number
          tenant_id: string
          total_amount: number
          total_energy_kwh: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          billing_group_id?: string | null
          created_at?: string
          currency?: string
          email_send_count?: number
          email_sent_at?: string | null
          id?: string
          idle_fee_amount?: number
          invoice_date?: string
          invoice_number?: string | null
          issued_at?: string | null
          net_amount?: number
          pdf_storage_path?: string | null
          period_end?: string | null
          period_start?: string | null
          session_id?: string | null
          status?: string
          tariff_id?: string | null
          tax_amount?: number
          tax_rate_percent?: number
          tenant_id: string
          total_amount?: number
          total_energy_kwh?: number
          user_id?: string | null
        }
        Update: {
          billing_group_id?: string | null
          created_at?: string
          currency?: string
          email_send_count?: number
          email_sent_at?: string | null
          id?: string
          idle_fee_amount?: number
          invoice_date?: string
          invoice_number?: string | null
          issued_at?: string | null
          net_amount?: number
          pdf_storage_path?: string | null
          period_end?: string | null
          period_start?: string | null
          session_id?: string | null
          status?: string
          tariff_id?: string | null
          tax_amount?: number
          tax_rate_percent?: number
          tenant_id?: string
          total_amount?: number
          total_energy_kwh?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "charging_invoices_billing_group_id_fkey"
            columns: ["billing_group_id"]
            isOneToOne: false
            referencedRelation: "charging_billing_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_invoices_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "charging_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_invoices_tariff_id_fkey"
            columns: ["tariff_id"]
            isOneToOne: false
            referencedRelation: "charging_tariffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_invoices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "charging_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_invoices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "charging_users_public"
            referencedColumns: ["id"]
          },
        ]
      }
      charging_report_schedules: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          created_by: string
          format: string
          frequency: string
          id: string
          is_active: boolean
          last_error: string | null
          last_sent_at: string | null
          name: string
          next_run_at: string | null
          recipients: string[]
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          created_by: string
          format?: string
          frequency: string
          id?: string
          is_active?: boolean
          last_error?: string | null
          last_sent_at?: string | null
          name: string
          next_run_at?: string | null
          recipients?: string[]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string
          format?: string
          frequency?: string
          id?: string
          is_active?: boolean
          last_error?: string | null
          last_sent_at?: string | null
          name?: string
          next_run_at?: string | null
          recipients?: string[]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "charging_report_schedules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      charging_session_meter_records: {
        Row: {
          charge_point_id: string | null
          context: string
          created_at: string
          id: string
          meter_format: string
          public_key_fingerprint: string | null
          raw_payload: string
          reading_wh: number | null
          sampled_at: string
          session_id: string
          signed_value: string | null
          tenant_id: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          charge_point_id?: string | null
          context?: string
          created_at?: string
          id?: string
          meter_format?: string
          public_key_fingerprint?: string | null
          raw_payload: string
          reading_wh?: number | null
          sampled_at: string
          session_id: string
          signed_value?: string | null
          tenant_id: string
          verification_status?: string
        }
        Update: {
          charge_point_id?: string | null
          context?: string
          created_at?: string
          id?: string
          meter_format?: string
          public_key_fingerprint?: string | null
          raw_payload?: string
          reading_wh?: number | null
          sampled_at?: string
          session_id?: string
          signed_value?: string | null
          tenant_id?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "charging_session_meter_records_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_session_meter_records_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "charging_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_session_meter_records_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      charging_sessions: {
        Row: {
          charge_point_id: string | null
          connector_id: number
          created_at: string
          energy_kwh: number
          energy_source: string | null
          ev_soc_end_pct: number | null
          ev_soc_start_pct: number | null
          id: string
          id_tag: string | null
          invalid_reason: string | null
          invalidated_at: string | null
          meter_start: number | null
          meter_stop: number | null
          modbus_state: Json | null
          ocmf_finalized_at: string | null
          ocmf_payload: string | null
          ocmf_public_key_fingerprint: string | null
          ocmf_status: string | null
          peak_power_kw: number | null
          source: string
          start_time: string
          status: string
          stop_reason: string | null
          stop_time: string | null
          tenant_id: string
          transaction_id: number | null
        }
        ComputedFields: never
        Insert: {
          charge_point_id?: string | null
          connector_id?: number
          created_at?: string
          energy_kwh?: number
          energy_source?: string | null
          ev_soc_end_pct?: number | null
          ev_soc_start_pct?: number | null
          id?: string
          id_tag?: string | null
          invalid_reason?: string | null
          invalidated_at?: string | null
          meter_start?: number | null
          meter_stop?: number | null
          modbus_state?: Json | null
          ocmf_finalized_at?: string | null
          ocmf_payload?: string | null
          ocmf_public_key_fingerprint?: string | null
          ocmf_status?: string | null
          peak_power_kw?: number | null
          source?: string
          start_time?: string
          status?: string
          stop_reason?: string | null
          stop_time?: string | null
          tenant_id: string
          transaction_id?: number | null
        }
        Update: {
          charge_point_id?: string | null
          connector_id?: number
          created_at?: string
          energy_kwh?: number
          energy_source?: string | null
          ev_soc_end_pct?: number | null
          ev_soc_start_pct?: number | null
          id?: string
          id_tag?: string | null
          invalid_reason?: string | null
          invalidated_at?: string | null
          meter_start?: number | null
          meter_stop?: number | null
          modbus_state?: Json | null
          ocmf_finalized_at?: string | null
          ocmf_payload?: string | null
          ocmf_public_key_fingerprint?: string | null
          ocmf_status?: string | null
          peak_power_kw?: number | null
          source?: string
          start_time?: string
          status?: string
          stop_reason?: string | null
          stop_time?: string | null
          tenant_id?: string
          transaction_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "charging_sessions_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_sessions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      charging_tariffs: {
        Row: {
          base_fee: number
          created_at: string
          currency: string
          id: string
          idle_fee_grace_minutes: number
          idle_fee_per_minute: number
          is_active: boolean
          is_default: boolean
          name: string
          price_includes_vat: boolean | null
          price_per_kwh: number
          tax_rate_percent: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_fee?: number
          created_at?: string
          currency?: string
          id?: string
          idle_fee_grace_minutes?: number
          idle_fee_per_minute?: number
          is_active?: boolean
          is_default?: boolean
          name: string
          price_includes_vat?: boolean | null
          price_per_kwh?: number
          tax_rate_percent?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          base_fee?: number
          created_at?: string
          currency?: string
          id?: string
          idle_fee_grace_minutes?: number
          idle_fee_per_minute?: number
          is_active?: boolean
          is_default?: boolean
          name?: string
          price_includes_vat?: boolean | null
          price_per_kwh?: number
          tax_rate_percent?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "charging_tariffs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      charging_user_groups: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_app_user: boolean
          name: string
          status: string
          tariff_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_app_user?: boolean
          name: string
          status?: string
          tariff_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_app_user?: boolean
          name?: string
          status?: string
          tariff_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "charging_user_groups_tariff_id_fkey"
            columns: ["tariff_id"]
            isOneToOne: false
            referencedRelation: "charging_tariffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_user_groups_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      charging_user_rfid_tags: {
        Row: {
          created_at: string
          id: string
          label: string | null
          tag: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label?: string | null
          tag: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string | null
          tag?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "charging_user_rfid_tags_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_user_rfid_tags_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "charging_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_user_rfid_tags_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "charging_users_public"
            referencedColumns: ["id"]
          },
        ]
      }
      charging_users: {
        Row: {
          app_tag: string | null
          auth_user_id: string | null
          created_at: string
          email: string | null
          group_id: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          rfid_label: string | null
          rfid_tag: string | null
          status: string
          tariff_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          app_tag?: string | null
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          group_id?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          rfid_label?: string | null
          rfid_tag?: string | null
          status?: string
          tariff_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          app_tag?: string | null
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          group_id?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          rfid_label?: string | null
          rfid_tag?: string | null
          status?: string
          tariff_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "charging_users_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "charging_user_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_users_tariff_id_fkey"
            columns: ["tariff_id"]
            isOneToOne: false
            referencedRelation: "charging_tariffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      co2_emission_factors: {
        Row: {
          created_at: string
          energy_type: string
          factor_kg_per_kwh: number
          factor_kg_per_m3: number | null
          id: string
          is_default: boolean
          primary_energy_factor: number | null
          source: string | null
          tenant_id: string
          updated_at: string
          valid_from: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          energy_type: string
          factor_kg_per_kwh?: number
          factor_kg_per_m3?: number | null
          id?: string
          is_default?: boolean
          primary_energy_factor?: number | null
          source?: string | null
          tenant_id: string
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
        }
        Update: {
          created_at?: string
          energy_type?: string
          factor_kg_per_kwh?: number
          factor_kg_per_m3?: number | null
          id?: string
          is_default?: boolean
          primary_energy_factor?: number | null
          source?: string | null
          tenant_id?: string
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "co2_emission_factors_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      community_allocation_runs: {
        Row: {
          community_id: string
          completed_at: string | null
          created_at: string
          error_message: string | null
          id: string
          period_end: string
          period_start: string
          started_at: string
          status: string
          strategy: string
          tenant_id: string
          total_allocated_kwh: number | null
          total_generated_kwh: number | null
          total_surplus_kwh: number | null
        }
        ComputedFields: never
        Insert: {
          community_id: string
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          period_end: string
          period_start: string
          started_at?: string
          status?: string
          strategy?: string
          tenant_id: string
          total_allocated_kwh?: number | null
          total_generated_kwh?: number | null
          total_surplus_kwh?: number | null
        }
        Update: {
          community_id?: string
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          period_end?: string
          period_start?: string
          started_at?: string
          status?: string
          strategy?: string
          tenant_id?: string
          total_allocated_kwh?: number | null
          total_generated_kwh?: number | null
          total_surplus_kwh?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "community_allocation_runs_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "energy_communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_allocations_15min: {
        Row: {
          allocated_kwh: number
          community_id: string
          created_at: string
          id: string
          member_id: string
          run_id: string | null
          strategy: string
          surplus_to_grid_kwh: number
          tenant_id: string
          ts_start: string
        }
        ComputedFields: never
        Insert: {
          allocated_kwh?: number
          community_id: string
          created_at?: string
          id?: string
          member_id: string
          run_id?: string | null
          strategy?: string
          surplus_to_grid_kwh?: number
          tenant_id: string
          ts_start: string
        }
        Update: {
          allocated_kwh?: number
          community_id?: string
          created_at?: string
          id?: string
          member_id?: string
          run_id?: string | null
          strategy?: string
          surplus_to_grid_kwh?: number
          tenant_id?: string
          ts_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_allocations_15min_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "energy_communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_allocations_15min_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "community_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_allocations_15min_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "community_allocation_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      community_assets: {
        Row: {
          asset_type: string
          building_type: string | null
          capacity_kw: number
          community_id: string
          created_at: string
          id: string
          imsys_requested_at: string | null
          imsys_status: string | null
          location_id: string | null
          meter_id: string | null
          not_commercial: boolean | null
          operator_legal_form: string | null
          renewable_confirmed: boolean | null
          renewable_proof_url: string | null
          share_model: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_type?: string
          building_type?: string | null
          capacity_kw?: number
          community_id: string
          created_at?: string
          id?: string
          imsys_requested_at?: string | null
          imsys_status?: string | null
          location_id?: string | null
          meter_id?: string | null
          not_commercial?: boolean | null
          operator_legal_form?: string | null
          renewable_confirmed?: boolean | null
          renewable_proof_url?: string | null
          share_model?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          asset_type?: string
          building_type?: string | null
          capacity_kw?: number
          community_id?: string
          created_at?: string
          id?: string
          imsys_requested_at?: string | null
          imsys_status?: string | null
          location_id?: string | null
          meter_id?: string | null
          not_commercial?: boolean | null
          operator_legal_form?: string | null
          renewable_confirmed?: boolean | null
          renewable_proof_url?: string | null
          share_model?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_assets_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "energy_communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_contract_templates: {
        Row: {
          body_markdown: string
          community_id: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          placeholders: NonNullable<Json>
          template_kind: string
          tenant_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          body_markdown: string
          community_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          placeholders?: NonNullable<Json>
          template_kind?: string
          tenant_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          body_markdown?: string
          community_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          placeholders?: NonNullable<Json>
          template_kind?: string
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "community_contract_templates_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "energy_communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_join_requests: {
        Row: {
          address: string | null
          city: string | null
          community_id: string
          created_at: string
          created_member_id: string | null
          email: string
          id: string
          listing_id: string | null
          message: string | null
          name: string
          phone: string | null
          plz: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source_ip: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          community_id: string
          created_at?: string
          created_member_id?: string | null
          email: string
          id?: string
          listing_id?: string | null
          message?: string | null
          name: string
          phone?: string | null
          plz?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_ip?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          community_id?: string
          created_at?: string
          created_member_id?: string | null
          email?: string
          id?: string
          listing_id?: string | null
          message?: string | null
          name?: string
          phone?: string | null
          plz?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_ip?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_join_requests_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "energy_communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_join_requests_created_member_id_fkey"
            columns: ["created_member_id"]
            isOneToOne: false
            referencedRelation: "community_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_join_requests_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "community_marketplace_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      community_marketplace_listings: {
        Row: {
          community_id: string
          contact_email: string | null
          created_at: string
          feed_in_ct_kwh: number | null
          hero_image_url: string | null
          id: string
          is_public: boolean
          long_description: string | null
          max_members: number | null
          price_ct_kwh: number | null
          region_city: string | null
          region_plz: string | null
          short_description: string | null
          slug: string
          tenant_id: string
          title: string
          updated_at: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          community_id: string
          contact_email?: string | null
          created_at?: string
          feed_in_ct_kwh?: number | null
          hero_image_url?: string | null
          id?: string
          is_public?: boolean
          long_description?: string | null
          max_members?: number | null
          price_ct_kwh?: number | null
          region_city?: string | null
          region_plz?: string | null
          short_description?: string | null
          slug: string
          tenant_id: string
          title: string
          updated_at?: string
          view_count?: number
        }
        Update: {
          community_id?: string
          contact_email?: string | null
          created_at?: string
          feed_in_ct_kwh?: number | null
          hero_image_url?: string | null
          id?: string
          is_public?: boolean
          long_description?: string | null
          max_members?: number | null
          price_ct_kwh?: number | null
          region_city?: string | null
          region_plz?: string | null
          short_description?: string | null
          slug?: string
          tenant_id?: string
          title?: string
          updated_at?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "community_marketplace_listings_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "energy_communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_member_invoices: {
        Row: {
          allocated_kwh: number
          community_id: string
          created_at: string
          currency: string
          feed_in_credit_ct: number
          feed_in_kwh: number
          id: string
          internal_amount_ct: number
          invoice_number: string | null
          issued_at: string | null
          line_items: NonNullable<Json>
          member_id: string
          paid_at: string | null
          pdf_path: string | null
          period_end: string
          period_start: string
          status: string
          tenant_id: string
          total_ct: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allocated_kwh?: number
          community_id: string
          created_at?: string
          currency?: string
          feed_in_credit_ct?: number
          feed_in_kwh?: number
          id?: string
          internal_amount_ct?: number
          invoice_number?: string | null
          issued_at?: string | null
          line_items?: NonNullable<Json>
          member_id: string
          paid_at?: string | null
          pdf_path?: string | null
          period_end: string
          period_start: string
          status?: string
          tenant_id: string
          total_ct?: number
          updated_at?: string
        }
        Update: {
          allocated_kwh?: number
          community_id?: string
          created_at?: string
          currency?: string
          feed_in_credit_ct?: number
          feed_in_kwh?: number
          id?: string
          internal_amount_ct?: number
          invoice_number?: string | null
          issued_at?: string | null
          line_items?: NonNullable<Json>
          member_id?: string
          paid_at?: string | null
          pdf_path?: string | null
          period_end?: string
          period_start?: string
          status?: string
          tenant_id?: string
          total_ct?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_member_invoices_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "energy_communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_member_invoices_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "community_members"
            referencedColumns: ["id"]
          },
        ]
      }
      community_member_readings_15min: {
        Row: {
          community_id: string
          created_at: string
          direction: string
          id: string
          import_id: string | null
          kwh: number
          member_id: string
          source: string
          tenant_id: string
          ts_start: string
        }
        ComputedFields: never
        Insert: {
          community_id: string
          created_at?: string
          direction: string
          id?: string
          import_id?: string | null
          kwh: number
          member_id: string
          source?: string
          tenant_id: string
          ts_start: string
        }
        Update: {
          community_id?: string
          created_at?: string
          direction?: string
          id?: string
          import_id?: string | null
          kwh?: number
          member_id?: string
          source?: string
          tenant_id?: string
          ts_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_member_readings_15min_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "energy_communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_member_readings_15min_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "smart_meter_mscons_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_member_readings_15min_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "community_members"
            referencedColumns: ["id"]
          },
        ]
      }
      community_member_signatures: {
        Row: {
          body_hash: string
          community_id: string
          created_at: string
          id: string
          member_id: string
          signed_at: string
          signed_body: string
          signer_ip: string | null
          signer_name: string
          template_id: string
          template_version: number
          tenant_id: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          body_hash: string
          community_id: string
          created_at?: string
          id?: string
          member_id: string
          signed_at?: string
          signed_body: string
          signer_ip?: string | null
          signer_name: string
          template_id: string
          template_version: number
          tenant_id: string
          user_agent?: string | null
        }
        Update: {
          body_hash?: string
          community_id?: string
          created_at?: string
          id?: string
          member_id?: string
          signed_at?: string
          signed_body?: string
          signer_ip?: string | null
          signer_name?: string
          template_id?: string
          template_version?: number
          tenant_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "community_member_signatures_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "energy_communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_member_signatures_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "community_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_member_signatures_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "community_contract_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      community_members: {
        Row: {
          activated_at: string | null
          annual_balance_eur: number | null
          annual_revenue_eur: number | null
          community_id: string
          created_at: string
          customer_class: string | null
          display_name: string | null
          email: string | null
          employees: number | null
          id: string
          imsys_installed_at: string | null
          imsys_requested_at: string | null
          imsys_status: string | null
          invited_at: string | null
          joined_at: string | null
          last_invite_sent_at: string | null
          left_at: string | null
          malo_id: string | null
          melo_id: string | null
          member_no: string | null
          metering_type: string | null
          pre_contract_info_sent_at: string | null
          rest_supplier_confirmed_at: string | null
          rest_supplier_contract_no: string | null
          rest_supplier_name: string | null
          role: string
          share_kw: number
          status: string
          suspended_at: string | null
          tenant_id: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          annual_balance_eur?: number | null
          annual_revenue_eur?: number | null
          community_id: string
          created_at?: string
          customer_class?: string | null
          display_name?: string | null
          email?: string | null
          employees?: number | null
          id?: string
          imsys_installed_at?: string | null
          imsys_requested_at?: string | null
          imsys_status?: string | null
          invited_at?: string | null
          joined_at?: string | null
          last_invite_sent_at?: string | null
          left_at?: string | null
          malo_id?: string | null
          melo_id?: string | null
          member_no?: string | null
          metering_type?: string | null
          pre_contract_info_sent_at?: string | null
          rest_supplier_confirmed_at?: string | null
          rest_supplier_contract_no?: string | null
          rest_supplier_name?: string | null
          role?: string
          share_kw?: number
          status?: string
          suspended_at?: string | null
          tenant_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          activated_at?: string | null
          annual_balance_eur?: number | null
          annual_revenue_eur?: number | null
          community_id?: string
          created_at?: string
          customer_class?: string | null
          display_name?: string | null
          email?: string | null
          employees?: number | null
          id?: string
          imsys_installed_at?: string | null
          imsys_requested_at?: string | null
          imsys_status?: string | null
          invited_at?: string | null
          joined_at?: string | null
          last_invite_sent_at?: string | null
          left_at?: string | null
          malo_id?: string | null
          melo_id?: string | null
          member_no?: string | null
          metering_type?: string | null
          pre_contract_info_sent_at?: string | null
          rest_supplier_confirmed_at?: string | null
          rest_supplier_contract_no?: string | null
          rest_supplier_name?: string | null
          role?: string
          share_kw?: number
          status?: string
          suspended_at?: string | null
          tenant_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "community_members_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "energy_communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_tariffs: {
        Row: {
          community_id: string
          created_at: string
          feed_in_ct_kwh: number
          id: string
          price_ct_kwh: number
          price_includes_vat: boolean | null
          tenant_id: string
          updated_at: string
          valid_from: string
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          community_id: string
          created_at?: string
          feed_in_ct_kwh?: number
          id?: string
          price_ct_kwh?: number
          price_includes_vat?: boolean | null
          tenant_id: string
          updated_at?: string
          valid_from: string
          valid_to?: string | null
        }
        Update: {
          community_id?: string
          created_at?: string
          feed_in_ct_kwh?: number
          id?: string
          price_ct_kwh?: number
          price_includes_vat?: boolean | null
          tenant_id?: string
          updated_at?: string
          valid_from?: string
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "community_tariffs_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "energy_communities"
            referencedColumns: ["id"]
          },
        ]
      }
      copilot_analyses: {
        Row: {
          analysis_type: string
          best_roi_years: number | null
          created_at: string
          created_by: string | null
          funding_matches: Json | null
          id: string
          input_params: Json | null
          location_id: string | null
          recommendations: Json | null
          roi_scenarios: Json | null
          status: string
          tenant_id: string
          total_funding: number | null
          total_investment: number | null
        }
        ComputedFields: never
        Insert: {
          analysis_type?: string
          best_roi_years?: number | null
          created_at?: string
          created_by?: string | null
          funding_matches?: Json | null
          id?: string
          input_params?: Json | null
          location_id?: string | null
          recommendations?: Json | null
          roi_scenarios?: Json | null
          status?: string
          tenant_id: string
          total_funding?: number | null
          total_investment?: number | null
        }
        Update: {
          analysis_type?: string
          best_roi_years?: number | null
          created_at?: string
          created_by?: string | null
          funding_matches?: Json | null
          id?: string
          input_params?: Json | null
          location_id?: string | null
          recommendations?: Json | null
          roi_scenarios?: Json | null
          status?: string
          tenant_id?: string
          total_funding?: number | null
          total_investment?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "copilot_analyses_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "copilot_analyses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      copilot_analytics_queries: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          is_pinned: boolean
          location_id: string | null
          model_used: string | null
          period_end: string | null
          period_start: string | null
          prompt: string
          result_json: Json | null
          status: string
          tenant_id: string
          title: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          is_pinned?: boolean
          location_id?: string | null
          model_used?: string | null
          period_end?: string | null
          period_start?: string | null
          prompt: string
          result_json?: Json | null
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          is_pinned?: boolean
          location_id?: string | null
          model_used?: string | null
          period_end?: string | null
          period_start?: string | null
          prompt?: string
          result_json?: Json | null
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      copilot_projects: {
        Row: {
          analysis_id: string | null
          created_at: string
          estimated_funding: number | null
          estimated_investment: number | null
          estimated_roi_years: number | null
          estimated_savings_year: number | null
          id: string
          location_id: string | null
          notes: string | null
          priority: number | null
          status: string
          target_year: number | null
          technology: string | null
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analysis_id?: string | null
          created_at?: string
          estimated_funding?: number | null
          estimated_investment?: number | null
          estimated_roi_years?: number | null
          estimated_savings_year?: number | null
          id?: string
          location_id?: string | null
          notes?: string | null
          priority?: number | null
          status?: string
          target_year?: number | null
          technology?: string | null
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          analysis_id?: string | null
          created_at?: string
          estimated_funding?: number | null
          estimated_investment?: number | null
          estimated_roi_years?: number | null
          estimated_savings_year?: number | null
          id?: string
          location_id?: string | null
          notes?: string | null
          priority?: number | null
          status?: string
          target_year?: number | null
          technology?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "copilot_projects_analysis_id_fkey"
            columns: ["analysis_id"]
            isOneToOne: false
            referencedRelation: "copilot_analyses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "copilot_projects_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "copilot_projects_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      copilot_prompt_presets: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_default: boolean
          label: string
          prompt: string
          sort_order: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          label: string
          prompt: string
          sort_order?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          label?: string
          prompt?: string
          sort_order?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "copilot_prompt_presets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      cp_firmware_artifacts: {
        Row: {
          created_at: string
          eichrecht_approval_ref: string | null
          file_format: string
          file_size: number | null
          id: string
          is_eichrecht_certified: boolean
          model: string
          release_notes: string | null
          sha256: string | null
          storage_path: string
          updated_at: string
          uploaded_by: string | null
          vendor: string
          version: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          eichrecht_approval_ref?: string | null
          file_format?: string
          file_size?: number | null
          id?: string
          is_eichrecht_certified?: boolean
          model: string
          release_notes?: string | null
          sha256?: string | null
          storage_path: string
          updated_at?: string
          uploaded_by?: string | null
          vendor: string
          version: string
        }
        Update: {
          created_at?: string
          eichrecht_approval_ref?: string | null
          file_format?: string
          file_size?: number | null
          id?: string
          is_eichrecht_certified?: boolean
          model?: string
          release_notes?: string | null
          sha256?: string | null
          storage_path?: string
          updated_at?: string
          uploaded_by?: string | null
          vendor?: string
          version?: string
        }
        Relationships: []
      }
      cp_firmware_jobs: {
        Row: {
          artifact_id: string | null
          charge_point_id: string
          created_at: string
          download_url: string | null
          error_code: string | null
          error_message: string | null
          finished_at: string | null
          id: string
          last_status_at: string | null
          retries: number | null
          retrieve_date: string
          retry_interval: number | null
          status: string
          tenant_id: string
          triggered_by: string | null
          updated_at: string
          url_expires_at: string | null
        }
        ComputedFields: never
        Insert: {
          artifact_id?: string | null
          charge_point_id: string
          created_at?: string
          download_url?: string | null
          error_code?: string | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          last_status_at?: string | null
          retries?: number | null
          retrieve_date: string
          retry_interval?: number | null
          status?: string
          tenant_id: string
          triggered_by?: string | null
          updated_at?: string
          url_expires_at?: string | null
        }
        Update: {
          artifact_id?: string | null
          charge_point_id?: string
          created_at?: string
          download_url?: string | null
          error_code?: string | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          last_status_at?: string | null
          retries?: number | null
          retrieve_date?: string
          retry_interval?: number | null
          status?: string
          tenant_id?: string
          triggered_by?: string | null
          updated_at?: string
          url_expires_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cp_firmware_jobs_artifact_id_fkey"
            columns: ["artifact_id"]
            isOneToOne: false
            referencedRelation: "cp_firmware_artifacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cp_firmware_jobs_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cp_firmware_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      cp_firmware_status_events: {
        Row: {
          charge_point_id: string
          id: string
          job_id: string | null
          raw_payload: Json | null
          received_at: string
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          charge_point_id: string
          id?: string
          job_id?: string | null
          raw_payload?: Json | null
          received_at?: string
          status: string
          tenant_id: string
        }
        Update: {
          charge_point_id?: string
          id?: string
          job_id?: string | null
          raw_payload?: Json | null
          received_at?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cp_firmware_status_events_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cp_firmware_status_events_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "cp_firmware_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cp_firmware_status_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_role_permissions: {
        Row: {
          created_at: string
          custom_role_id: string
          id: string
          permission_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_role_id: string
          id?: string
          permission_id: string
        }
        Update: {
          created_at?: string
          custom_role_id?: string
          id?: string
          permission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_role_permissions_custom_role_id_fkey"
            columns: ["custom_role_id"]
            isOneToOne: false
            referencedRelation: "custom_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_roles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_system_role: boolean
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_system_role?: boolean
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_system_role?: boolean
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_roles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_widget_definitions: {
        Row: {
          chart_type: string
          color: string | null
          config: NonNullable<Json>
          created_at: string | null
          created_by: string
          icon: string | null
          id: string
          is_shared: boolean | null
          name: string
          tenant_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          chart_type: string
          color?: string | null
          config?: NonNullable<Json>
          created_at?: string | null
          created_by: string
          icon?: string | null
          id?: string
          is_shared?: boolean | null
          name: string
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          chart_type?: string
          color?: string | null
          config?: NonNullable<Json>
          created_at?: string | null
          created_by?: string
          icon?: string | null
          id?: string
          is_shared?: boolean | null
          name?: string
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "custom_widget_definitions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_widgets: {
        Row: {
          config: Json | null
          created_at: string
          id: string
          is_visible: boolean
          position: number
          updated_at: string
          user_id: string
          widget_size: string
          widget_type: string
        }
        ComputedFields: never
        Insert: {
          config?: Json | null
          created_at?: string
          id?: string
          is_visible?: boolean
          position?: number
          updated_at?: string
          user_id: string
          widget_size?: string
          widget_type: string
        }
        Update: {
          config?: Json | null
          created_at?: string
          id?: string
          is_visible?: boolean
          position?: number
          updated_at?: string
          user_id?: string
          widget_size?: string
          widget_type?: string
        }
        Relationships: []
      }
      device_catalog: {
        Row: {
          artikelnummer: string | null
          benoetigt_klassen: string[]
          beschreibung: string | null
          bild_url: string | null
          created_at: string
          datasheet_url: string | null
          ean: string | null
          einheit: string
          ek_preis: number
          geraete_klasse: Database["public"]["Enums"]["device_class"] | null
          hersteller: string
          id: string
          installations_pauschale: number
          is_active: boolean
          kompatibilitaet: NonNullable<Json>
          kompatible_klassen: string[]
          modell: string
          owner_scope: string
          partner_id: string | null
          tech_specs: NonNullable<Json>
          updated_at: string
          vk_preis: number
        }
        ComputedFields: never
        Insert: {
          artikelnummer?: string | null
          benoetigt_klassen?: string[]
          beschreibung?: string | null
          bild_url?: string | null
          created_at?: string
          datasheet_url?: string | null
          ean?: string | null
          einheit?: string
          ek_preis?: number
          geraete_klasse?: Database["public"]["Enums"]["device_class"] | null
          hersteller: string
          id?: string
          installations_pauschale?: number
          is_active?: boolean
          kompatibilitaet?: NonNullable<Json>
          kompatible_klassen?: string[]
          modell: string
          owner_scope?: string
          partner_id?: string | null
          tech_specs?: NonNullable<Json>
          updated_at?: string
          vk_preis?: number
        }
        Update: {
          artikelnummer?: string | null
          benoetigt_klassen?: string[]
          beschreibung?: string | null
          bild_url?: string | null
          created_at?: string
          datasheet_url?: string | null
          ean?: string | null
          einheit?: string
          ek_preis?: number
          geraete_klasse?: Database["public"]["Enums"]["device_class"] | null
          hersteller?: string
          id?: string
          installations_pauschale?: number
          is_active?: boolean
          kompatibilitaet?: NonNullable<Json>
          kompatible_klassen?: string[]
          modell?: string
          owner_scope?: string
          partner_id?: string | null
          tech_specs?: NonNullable<Json>
          updated_at?: string
          vk_preis?: number
        }
        Relationships: [
          {
            foreignKeyName: "device_catalog_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      device_catalog_partner_pricing: {
        Row: {
          created_at: string
          device_catalog_id: string
          ek_preis: number | null
          id: string
          installations_pauschale: number | null
          partner_id: string
          updated_at: string
          vk_preis: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_catalog_id: string
          ek_preis?: number | null
          id?: string
          installations_pauschale?: number | null
          partner_id: string
          updated_at?: string
          vk_preis?: number | null
        }
        Update: {
          created_at?: string
          device_catalog_id?: string
          ek_preis?: number | null
          id?: string
          installations_pauschale?: number | null
          partner_id?: string
          updated_at?: string
          vk_preis?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "device_catalog_partner_pricing_device_catalog_id_fkey"
            columns: ["device_catalog_id"]
            isOneToOne: false
            referencedRelation: "device_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_catalog_partner_pricing_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      device_compatibility: {
        Row: {
          auto_quantity_formula: string
          created_at: string
          id: string
          notiz: string | null
          owner_scope: string
          partner_id: string | null
          prio: number
          relation_type: string
          source_device_id: string
          target_device_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_quantity_formula?: string
          created_at?: string
          id?: string
          notiz?: string | null
          owner_scope?: string
          partner_id?: string | null
          prio?: number
          relation_type: string
          source_device_id: string
          target_device_id: string
          updated_at?: string
        }
        Update: {
          auto_quantity_formula?: string
          created_at?: string
          id?: string
          notiz?: string | null
          owner_scope?: string
          partner_id?: string | null
          prio?: number
          relation_type?: string
          source_device_id?: string
          target_device_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_compatibility_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_compatibility_source_device_id_fkey"
            columns: ["source_device_id"]
            isOneToOne: false
            referencedRelation: "device_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_compatibility_target_device_id_fkey"
            columns: ["target_device_id"]
            isOneToOne: false
            referencedRelation: "device_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      device_selection_rules: {
        Row: {
          bedingung: NonNullable<Json>
          beschreibung: string | null
          created_at: string
          device_catalog_id: string
          id: string
          is_active: boolean
          name: string
          owner_scope: string
          partner_id: string | null
          prio: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bedingung?: NonNullable<Json>
          beschreibung?: string | null
          created_at?: string
          device_catalog_id: string
          id?: string
          is_active?: boolean
          name: string
          owner_scope?: string
          partner_id?: string | null
          prio?: number
          updated_at?: string
        }
        Update: {
          bedingung?: NonNullable<Json>
          beschreibung?: string | null
          created_at?: string
          device_catalog_id?: string
          id?: string
          is_active?: boolean
          name?: string
          owner_scope?: string
          partner_id?: string | null
          prio?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_selection_rules_device_catalog_id_fkey"
            columns: ["device_catalog_id"]
            isOneToOne: false
            referencedRelation: "device_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_selection_rules_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      dlm_control_log: {
        Row: {
          applied_profiles: NonNullable<Json>
          available_kw: number | null
          executed_at: string
          id: number
          location_id: string
          measured_kw: number | null
          reason: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          applied_profiles?: NonNullable<Json>
          available_kw?: number | null
          executed_at?: string
          id?: number
          location_id: string
          measured_kw?: number | null
          reason?: string | null
          tenant_id: string
        }
        Update: {
          applied_profiles?: NonNullable<Json>
          available_kw?: number | null
          executed_at?: string
          id?: number
          location_id?: string
          measured_kw?: number | null
          reason?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      document_access_rules: {
        Row: {
          can_delete: boolean
          can_download: boolean
          can_edit: boolean
          can_view: boolean
          category_id: string | null
          created_at: string
          custom_role_id: string | null
          document_id: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"] | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          can_delete?: boolean
          can_download?: boolean
          can_edit?: boolean
          can_view?: boolean
          category_id?: string | null
          created_at?: string
          custom_role_id?: string | null
          document_id?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"] | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          can_delete?: boolean
          can_download?: boolean
          can_edit?: boolean
          can_view?: boolean
          category_id?: string | null
          created_at?: string
          custom_role_id?: string | null
          document_id?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"] | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_access_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "document_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_access_rules_custom_role_id_fkey"
            columns: ["custom_role_id"]
            isOneToOne: false
            referencedRelation: "custom_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_access_rules_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_access_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      document_categories: {
        Row: {
          color: string | null
          created_at: string
          icon: string | null
          id: string
          is_system: boolean
          name: string
          slug: string
          sort_order: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          icon?: string | null
          id?: string
          is_system?: boolean
          name: string
          slug: string
          sort_order?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          icon?: string | null
          id?: string
          is_system?: boolean
          name?: string
          slug?: string
          sort_order?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      document_links: {
        Row: {
          created_at: string
          document_id: string
          id: string
          location_id: string | null
          scope: Database["public"]["Enums"]["document_scope"]
          scope_id: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_id: string
          id?: string
          location_id?: string | null
          scope: Database["public"]["Enums"]["document_scope"]
          scope_id?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          document_id?: string
          id?: string
          location_id?: string | null
          scope?: Database["public"]["Enums"]["document_scope"]
          scope_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_links_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_links_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      document_versions: {
        Row: {
          created_at: string
          document_id: string
          file_hash: string | null
          file_size_bytes: number | null
          filename: string
          id: string
          mime_type: string | null
          notes: string | null
          storage_path: string
          uploaded_by: string | null
          version_no: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_id: string
          file_hash?: string | null
          file_size_bytes?: number | null
          filename: string
          id?: string
          mime_type?: string | null
          notes?: string | null
          storage_path: string
          uploaded_by?: string | null
          version_no: number
        }
        Update: {
          created_at?: string
          document_id?: string
          file_hash?: string | null
          file_size_bytes?: number | null
          filename?: string
          id?: string
          mime_type?: string | null
          notes?: string | null
          storage_path?: string
          uploaded_by?: string | null
          version_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_versions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          category_id: string | null
          created_at: string
          created_by: string | null
          current_version_id: string | null
          description: string | null
          id: string
          latest_version_no: number
          tags: string[]
          tenant_id: string
          title: string
          updated_at: string
          updated_by: string | null
          valid_from: string | null
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          description?: string | null
          id?: string
          latest_version_no?: number
          tags?: string[]
          tenant_id: string
          title: string
          updated_at?: string
          updated_by?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          description?: string | null
          id?: string
          latest_version_no?: number
          tags?: string[]
          tenant_id?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "document_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_current_version_fk"
            columns: ["current_version_id"]
            isOneToOne: false
            referencedRelation: "document_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_audit: {
        Row: {
          created_at: string
          error: string | null
          id: string
          metadata: NonNullable<Json>
          recipient: string
          resend_message_id: string | null
          status: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          id?: string
          metadata?: NonNullable<Json>
          recipient: string
          resend_message_id?: string | null
          status: string
          type: string
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: string
          metadata?: NonNullable<Json>
          recipient?: string
          resend_message_id?: string | null
          status?: string
          type?: string
        }
        Relationships: []
      }
      email_templates: {
        Row: {
          body_html: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          subject: string
          template_key: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body_html: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          subject: string
          template_key: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          body_html?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          subject?: string
          template_key?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      energy_benchmarks: {
        Row: {
          average_value: number
          energy_type: string
          high_value: number
          id: string
          source: string | null
          target_value: number
          unit: string
          usage_type: string
          valid_year: number
        }
        ComputedFields: never
        Insert: {
          average_value: number
          energy_type: string
          high_value: number
          id?: string
          source?: string | null
          target_value: number
          unit?: string
          usage_type: string
          valid_year?: number
        }
        Update: {
          average_value?: number
          energy_type?: string
          high_value?: number
          id?: string
          source?: string | null
          target_value?: number
          unit?: string
          usage_type?: string
          valid_year?: number
        }
        Relationships: []
      }
      energy_communities: {
        Row: {
          balancing_zone: string | null
          contract_template_id: string | null
          created_at: string
          data_quality_threshold_pct: number
          grid_operator: string | null
          id: string
          name: string
          pilot_acknowledged_at: string | null
          region_plz: string[]
          settings: NonNullable<Json>
          slug: string
          status: string
          tenant_id: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balancing_zone?: string | null
          contract_template_id?: string | null
          created_at?: string
          data_quality_threshold_pct?: number
          grid_operator?: string | null
          id?: string
          name: string
          pilot_acknowledged_at?: string | null
          region_plz?: string[]
          settings?: NonNullable<Json>
          slug: string
          status?: string
          tenant_id: string
          type?: string
          updated_at?: string
        }
        Update: {
          balancing_zone?: string | null
          contract_template_id?: string | null
          created_at?: string
          data_quality_threshold_pct?: number
          grid_operator?: string | null
          id?: string
          name?: string
          pilot_acknowledged_at?: string | null
          region_plz?: string[]
          settings?: NonNullable<Json>
          slug?: string
          status?: string
          tenant_id?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      energy_measures: {
        Row: {
          category: string
          created_at: string
          description: string | null
          energy_type: string | null
          estimated_annual_savings_eur: number | null
          estimated_annual_savings_kwh: number | null
          id: string
          implementation_date: string | null
          investment_cost: number | null
          location_id: string
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          energy_type?: string | null
          estimated_annual_savings_eur?: number | null
          estimated_annual_savings_kwh?: number | null
          id?: string
          implementation_date?: string | null
          investment_cost?: number | null
          location_id: string
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          energy_type?: string | null
          estimated_annual_savings_eur?: number | null
          estimated_annual_savings_kwh?: number | null
          id?: string
          implementation_date?: string | null
          investment_cost?: number | null
          location_id?: string
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "energy_measures_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "energy_measures_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      energy_prices: {
        Row: {
          created_at: string
          currency: string
          direction: string
          energy_type: string
          id: string
          is_dynamic: boolean
          location_id: string
          meter_id: string | null
          price_includes_vat: boolean | null
          price_per_unit: number
          spot_markup_per_unit: number
          tenant_id: string
          unit: string
          updated_at: string
          valid_from: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          direction?: string
          energy_type?: string
          id?: string
          is_dynamic?: boolean
          location_id: string
          meter_id?: string | null
          price_includes_vat?: boolean | null
          price_per_unit?: number
          spot_markup_per_unit?: number
          tenant_id: string
          unit?: string
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
        }
        Update: {
          created_at?: string
          currency?: string
          direction?: string
          energy_type?: string
          id?: string
          is_dynamic?: boolean
          location_id?: string
          meter_id?: string | null
          price_includes_vat?: boolean | null
          price_per_unit?: number
          spot_markup_per_unit?: number
          tenant_id?: string
          unit?: string
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "energy_prices_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "energy_prices_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "energy_prices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      energy_readings: {
        Row: {
          created_at: string
          energy_type: Database["public"]["Enums"]["energy_type"]
          id: string
          location_id: string
          recorded_at: string
          unit: string
          value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          energy_type: Database["public"]["Enums"]["energy_type"]
          id?: string
          location_id: string
          recorded_at: string
          unit?: string
          value: number
        }
        Update: {
          created_at?: string
          energy_type?: Database["public"]["Enums"]["energy_type"]
          id?: string
          location_id?: string
          recorded_at?: string
          unit?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "energy_readings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      energy_report_archive: {
        Row: {
          created_at: string
          generated_at: string
          generated_by: string | null
          id: string
          location_ids: string[]
          pdf_storage_path: string | null
          report_config: Json | null
          report_year: number
          tenant_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          generated_at?: string
          generated_by?: string | null
          id?: string
          location_ids?: string[]
          pdf_storage_path?: string | null
          report_config?: Json | null
          report_year: number
          tenant_id: string
          title: string
        }
        Update: {
          created_at?: string
          generated_at?: string
          generated_by?: string | null
          id?: string
          location_ids?: string[]
          pdf_storage_path?: string | null
          report_config?: Json | null
          report_year?: number
          tenant_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "energy_report_archive_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      energy_report_drafts: {
        Row: {
          created_at: string
          id: string
          profile_code: string | null
          report_year: number
          tenant_id: string
          texts: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          profile_code?: string | null
          report_year: number
          tenant_id: string
          texts?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          profile_code?: string | null
          report_year?: number
          tenant_id?: string
          texts?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "energy_report_drafts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      energy_storages: {
        Row: {
          allow_grid_discharge: boolean
          allow_self_discharge: boolean
          capacity_kwh: number
          charge_point_id: string | null
          control_mode: string
          cp_power_unit: string | null
          created_at: string
          current_soc_pct: number | null
          device_template: string | null
          efficiency_pct: number
          ems_charge_plan: NonNullable<Json>
          ems_last_mode: string | null
          ems_lock_until: string | null
          ems_margin_kw: number
          ems_priority: string
          ems_pv_buffer_kw: number
          ems_pv_low_since: string | null
          ems_pv_min_kw: number
          ems_pv_surplus: boolean
          ems_schedule: Json | null
          ems_vehicle_charging: boolean | null
          gateway_device_id: string | null
          has_battery: boolean
          heartbeat_ack_seen_at: string | null
          heartbeat_control_uuid: string | null
          heartbeat_enabled: boolean
          heartbeat_last_error: string | null
          heartbeat_last_sent_at: string | null
          heartbeat_mode: string
          house_measure_mode: string
          house_phase_bindings: NonNullable<Json>
          id: string
          last_setpoint_at: string | null
          last_setpoint_error: string | null
          last_setpoint_kw: number | null
          load_management_mode: string
          location_id: string | null
          max_charge_kw: number
          max_discharge_kw: number
          min_setpoint_confirmed_at: string | null
          min_setpoint_confirmed_by: string | null
          min_setpoint_guard_since: string | null
          min_setpoint_kw: number
          min_soc_pct: number
          name: string
          power_meter_id: string | null
          pv_credit_deduct_vehicle: boolean
          pv_credit_enabled: boolean
          pv_credit_last_booked_at: string | null
          pv_credit_validity_hours: number | null
          register_bindings: NonNullable<Json>
          setpoint_control_uuid: string | null
          setpoint_integration_id: string | null
          setpoint_send_factor: number
          soc_sensor_uuid: string | null
          soc_updated_at: string | null
          station_limit_a: number | null
          status: string
          tenant_id: string
          updated_at: string
          zero_buffer_kw: number
          zero_grid_enabled: boolean
          zero_last_state: string | null
          zero_ref_meter_id: string | null
          zero_schedule_mode: string
          zero_window_end: string
          zero_window_start: string
        }
        ComputedFields: never
        Insert: {
          allow_grid_discharge?: boolean
          allow_self_discharge?: boolean
          capacity_kwh?: number
          charge_point_id?: string | null
          control_mode?: string
          cp_power_unit?: string | null
          created_at?: string
          current_soc_pct?: number | null
          device_template?: string | null
          efficiency_pct?: number
          ems_charge_plan?: NonNullable<Json>
          ems_last_mode?: string | null
          ems_lock_until?: string | null
          ems_margin_kw?: number
          ems_priority?: string
          ems_pv_buffer_kw?: number
          ems_pv_low_since?: string | null
          ems_pv_min_kw?: number
          ems_pv_surplus?: boolean
          ems_schedule?: Json | null
          ems_vehicle_charging?: boolean | null
          gateway_device_id?: string | null
          has_battery?: boolean
          heartbeat_ack_seen_at?: string | null
          heartbeat_control_uuid?: string | null
          heartbeat_enabled?: boolean
          heartbeat_last_error?: string | null
          heartbeat_last_sent_at?: string | null
          heartbeat_mode?: string
          house_measure_mode?: string
          house_phase_bindings?: NonNullable<Json>
          id?: string
          last_setpoint_at?: string | null
          last_setpoint_error?: string | null
          last_setpoint_kw?: number | null
          load_management_mode?: string
          location_id?: string | null
          max_charge_kw?: number
          max_discharge_kw?: number
          min_setpoint_confirmed_at?: string | null
          min_setpoint_confirmed_by?: string | null
          min_setpoint_guard_since?: string | null
          min_setpoint_kw?: number
          min_soc_pct?: number
          name: string
          power_meter_id?: string | null
          pv_credit_deduct_vehicle?: boolean
          pv_credit_enabled?: boolean
          pv_credit_last_booked_at?: string | null
          pv_credit_validity_hours?: number | null
          register_bindings?: NonNullable<Json>
          setpoint_control_uuid?: string | null
          setpoint_integration_id?: string | null
          setpoint_send_factor?: number
          soc_sensor_uuid?: string | null
          soc_updated_at?: string | null
          station_limit_a?: number | null
          status?: string
          tenant_id: string
          updated_at?: string
          zero_buffer_kw?: number
          zero_grid_enabled?: boolean
          zero_last_state?: string | null
          zero_ref_meter_id?: string | null
          zero_schedule_mode?: string
          zero_window_end?: string
          zero_window_start?: string
        }
        Update: {
          allow_grid_discharge?: boolean
          allow_self_discharge?: boolean
          capacity_kwh?: number
          charge_point_id?: string | null
          control_mode?: string
          cp_power_unit?: string | null
          created_at?: string
          current_soc_pct?: number | null
          device_template?: string | null
          efficiency_pct?: number
          ems_charge_plan?: NonNullable<Json>
          ems_last_mode?: string | null
          ems_lock_until?: string | null
          ems_margin_kw?: number
          ems_priority?: string
          ems_pv_buffer_kw?: number
          ems_pv_low_since?: string | null
          ems_pv_min_kw?: number
          ems_pv_surplus?: boolean
          ems_schedule?: Json | null
          ems_vehicle_charging?: boolean | null
          gateway_device_id?: string | null
          has_battery?: boolean
          heartbeat_ack_seen_at?: string | null
          heartbeat_control_uuid?: string | null
          heartbeat_enabled?: boolean
          heartbeat_last_error?: string | null
          heartbeat_last_sent_at?: string | null
          heartbeat_mode?: string
          house_measure_mode?: string
          house_phase_bindings?: NonNullable<Json>
          id?: string
          last_setpoint_at?: string | null
          last_setpoint_error?: string | null
          last_setpoint_kw?: number | null
          load_management_mode?: string
          location_id?: string | null
          max_charge_kw?: number
          max_discharge_kw?: number
          min_setpoint_confirmed_at?: string | null
          min_setpoint_confirmed_by?: string | null
          min_setpoint_guard_since?: string | null
          min_setpoint_kw?: number
          min_soc_pct?: number
          name?: string
          power_meter_id?: string | null
          pv_credit_deduct_vehicle?: boolean
          pv_credit_enabled?: boolean
          pv_credit_last_booked_at?: string | null
          pv_credit_validity_hours?: number | null
          register_bindings?: NonNullable<Json>
          setpoint_control_uuid?: string | null
          setpoint_integration_id?: string | null
          setpoint_send_factor?: number
          soc_sensor_uuid?: string | null
          soc_updated_at?: string | null
          station_limit_a?: number | null
          status?: string
          tenant_id?: string
          updated_at?: string
          zero_buffer_kw?: number
          zero_grid_enabled?: boolean
          zero_last_state?: string | null
          zero_ref_meter_id?: string | null
          zero_schedule_mode?: string
          zero_window_end?: string
          zero_window_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "energy_storages_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "energy_storages_gateway_device_id_fkey"
            columns: ["gateway_device_id"]
            isOneToOne: false
            referencedRelation: "gateway_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "energy_storages_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "energy_storages_power_meter_id_fkey"
            columns: ["power_meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "energy_storages_setpoint_integration_id_fkey"
            columns: ["setpoint_integration_id"]
            isOneToOne: false
            referencedRelation: "location_integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "energy_storages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "energy_storages_zero_ref_meter_id_fkey"
            columns: ["zero_ref_meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
        ]
      }
      energy_supplier_invoices: {
        Row: {
          ai_confidence: string | null
          ai_raw_response: Json | null
          consumption_kwh: number | null
          consumption_unit: string | null
          correction_of_id: string | null
          created_at: string
          currency: string | null
          energy_type: string | null
          file_path: string | null
          id: string
          invoice_number: string | null
          location_id: string | null
          notes: string | null
          period_end: string | null
          period_start: string | null
          status: string | null
          supplier_name: string | null
          tax_amount: number | null
          tenant_id: string
          total_gross: number | null
          total_net: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_confidence?: string | null
          ai_raw_response?: Json | null
          consumption_kwh?: number | null
          consumption_unit?: string | null
          correction_of_id?: string | null
          created_at?: string
          currency?: string | null
          energy_type?: string | null
          file_path?: string | null
          id?: string
          invoice_number?: string | null
          location_id?: string | null
          notes?: string | null
          period_end?: string | null
          period_start?: string | null
          status?: string | null
          supplier_name?: string | null
          tax_amount?: number | null
          tenant_id: string
          total_gross?: number | null
          total_net?: number | null
          updated_at?: string
        }
        Update: {
          ai_confidence?: string | null
          ai_raw_response?: Json | null
          consumption_kwh?: number | null
          consumption_unit?: string | null
          correction_of_id?: string | null
          created_at?: string
          currency?: string | null
          energy_type?: string | null
          file_path?: string | null
          id?: string
          invoice_number?: string | null
          location_id?: string | null
          notes?: string | null
          period_end?: string | null
          period_start?: string | null
          status?: string | null
          supplier_name?: string | null
          tax_amount?: number | null
          tenant_id?: string
          total_gross?: number | null
          total_net?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "energy_supplier_invoices_correction_of_id_fkey"
            columns: ["correction_of_id"]
            isOneToOne: false
            referencedRelation: "energy_supplier_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "energy_supplier_invoices_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "energy_supplier_invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      external_contacts: {
        Row: {
          company: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          company?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_contacts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      floor_rooms: {
        Row: {
          area_m2: number | null
          color: string | null
          cost_center: string | null
          created_at: string | null
          depth: number
          floor_id: string
          id: string
          name: string
          polygon_points: Json | null
          position_x: number
          position_y: number
          updated_at: string | null
          wall_height: number
          width: number
        }
        ComputedFields: never
        Insert: {
          area_m2?: number | null
          color?: string | null
          cost_center?: string | null
          created_at?: string | null
          depth?: number
          floor_id: string
          id?: string
          name: string
          polygon_points?: Json | null
          position_x?: number
          position_y?: number
          updated_at?: string | null
          wall_height?: number
          width?: number
        }
        Update: {
          area_m2?: number | null
          color?: string | null
          cost_center?: string | null
          created_at?: string | null
          depth?: number
          floor_id?: string
          id?: string
          name?: string
          polygon_points?: Json | null
          position_x?: number
          position_y?: number
          updated_at?: string | null
          wall_height?: number
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "floor_rooms_floor_id_fkey"
            columns: ["floor_id"]
            isOneToOne: false
            referencedRelation: "floors"
            referencedColumns: ["id"]
          },
        ]
      }
      floor_sensor_positions: {
        Row: {
          created_at: string
          floor_id: string
          id: string
          label_scale: number
          label_size: string
          location_integration_id: string
          position_x: number
          position_y: number
          position_z: number | null
          room_id: string | null
          sensor_name: string
          sensor_uuid: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          floor_id: string
          id?: string
          label_scale?: number
          label_size?: string
          location_integration_id: string
          position_x: number
          position_y: number
          position_z?: number | null
          room_id?: string | null
          sensor_name: string
          sensor_uuid: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          floor_id?: string
          id?: string
          label_scale?: number
          label_size?: string
          location_integration_id?: string
          position_x?: number
          position_y?: number
          position_z?: number | null
          room_id?: string | null
          sensor_name?: string
          sensor_uuid?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "floor_sensor_positions_floor_id_fkey"
            columns: ["floor_id"]
            isOneToOne: false
            referencedRelation: "floors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "floor_sensor_positions_location_integration_id_fkey"
            columns: ["location_integration_id"]
            isOneToOne: false
            referencedRelation: "location_integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "floor_sensor_positions_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "floor_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      floors: {
        Row: {
          area_sqm: number | null
          created_at: string
          description: string | null
          floor_number: number
          floor_plan_url: string | null
          id: string
          location_id: string
          model_3d_mtl_url: string | null
          model_3d_rotation: number | null
          model_3d_url: string | null
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_sqm?: number | null
          created_at?: string
          description?: string | null
          floor_number?: number
          floor_plan_url?: string | null
          id?: string
          location_id: string
          model_3d_mtl_url?: string | null
          model_3d_rotation?: number | null
          model_3d_url?: string | null
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          area_sqm?: number | null
          created_at?: string
          description?: string | null
          floor_number?: number
          floor_plan_url?: string | null
          id?: string
          location_id?: string
          model_3d_mtl_url?: string | null
          model_3d_rotation?: number | null
          model_3d_url?: string | null
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "floors_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      funding_programs: {
        Row: {
          amount_description: string | null
          created_at: string
          funding_type: string
          id: string
          is_active: boolean
          level: string
          max_amount: number | null
          min_capacity: number | null
          municipality: string | null
          name: string
          notes: string | null
          state: string | null
          technology: string[] | null
          updated_at: string
          url: string | null
          valid_from: string | null
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          amount_description?: string | null
          created_at?: string
          funding_type?: string
          id?: string
          is_active?: boolean
          level?: string
          max_amount?: number | null
          min_capacity?: number | null
          municipality?: string | null
          name: string
          notes?: string | null
          state?: string | null
          technology?: string[] | null
          updated_at?: string
          url?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          amount_description?: string | null
          created_at?: string
          funding_type?: string
          id?: string
          is_active?: boolean
          level?: string
          max_amount?: number | null
          min_capacity?: number | null
          municipality?: string | null
          name?: string
          notes?: string | null
          state?: string | null
          technology?: string[] | null
          updated_at?: string
          url?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: []
      }
      gateway_commands: {
        Row: {
          acked_at: string | null
          command_type: string
          created_at: string
          created_by: string | null
          error_message: string | null
          expires_at: string
          gateway_device_id: string
          id: string
          payload: NonNullable<Json>
          response: Json | null
          sent_at: string | null
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          acked_at?: string | null
          command_type: string
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          expires_at?: string
          gateway_device_id: string
          id?: string
          payload?: NonNullable<Json>
          response?: Json | null
          sent_at?: string | null
          status?: string
          tenant_id: string
        }
        Update: {
          acked_at?: string | null
          command_type?: string
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          expires_at?: string
          gateway_device_id?: string
          id?: string
          payload?: NonNullable<Json>
          response?: Json | null
          sent_at?: string | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gateway_commands_gateway_device_id_fkey"
            columns: ["gateway_device_id"]
            isOneToOne: false
            referencedRelation: "gateway_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gateway_commands_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      gateway_device_config: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          gateway_device_id: string
          tenant_id: string | null
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          gateway_device_id: string
          tenant_id?: string | null
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          gateway_device_id?: string
          tenant_id?: string | null
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "gateway_device_config_gateway_device_id_fkey"
            columns: ["gateway_device_id"]
            isOneToOne: true
            referencedRelation: "gateway_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gateway_device_config_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      gateway_device_discoveries: {
        Row: {
          created_at: string
          discovered_payload: NonNullable<Json>
          discovery_method: string
          expires_at: string
          gateway_device_id: string
          id: string
          is_provisioned: boolean
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discovered_payload?: NonNullable<Json>
          discovery_method: string
          expires_at?: string
          gateway_device_id: string
          id?: string
          is_provisioned?: boolean
          tenant_id: string
        }
        Update: {
          created_at?: string
          discovered_payload?: NonNullable<Json>
          discovery_method?: string
          expires_at?: string
          gateway_device_id?: string
          id?: string
          is_provisioned?: boolean
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gateway_device_discoveries_gateway_device_id_fkey"
            columns: ["gateway_device_id"]
            isOneToOne: false
            referencedRelation: "gateway_devices"
            referencedColumns: ["id"]
          },
        ]
      }
      gateway_device_entities: {
        Row: {
          actuator_uuid: string | null
          config_json: NonNullable<Json>
          created_at: string
          created_by: string | null
          discovery_method: string | null
          entity_kind: string
          entity_label: string
          gateway_device_id: string
          ha_entity_id: string | null
          id: string
          integration_type: string
          last_error: string | null
          last_synced_at: string | null
          meter_id: string | null
          provision_status: string
          sensor_uuid: string | null
          tenant_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          actuator_uuid?: string | null
          config_json?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          discovery_method?: string | null
          entity_kind?: string
          entity_label: string
          gateway_device_id: string
          ha_entity_id?: string | null
          id?: string
          integration_type: string
          last_error?: string | null
          last_synced_at?: string | null
          meter_id?: string | null
          provision_status?: string
          sensor_uuid?: string | null
          tenant_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          actuator_uuid?: string | null
          config_json?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          discovery_method?: string | null
          entity_kind?: string
          entity_label?: string
          gateway_device_id?: string
          ha_entity_id?: string | null
          id?: string
          integration_type?: string
          last_error?: string | null
          last_synced_at?: string | null
          meter_id?: string | null
          provision_status?: string
          sensor_uuid?: string | null
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "gateway_device_entities_gateway_device_id_fkey"
            columns: ["gateway_device_id"]
            isOneToOne: false
            referencedRelation: "gateway_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gateway_device_entities_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
        ]
      }
      gateway_device_inventory: {
        Row: {
          category: string
          created_at: string
          device_class: string | null
          domain: string
          entity_id: string
          friendly_name: string | null
          gateway_device_id: string
          id: string
          last_seen_at: string
          last_state_at: string | null
          location_integration_id: string | null
          state: string | null
          tenant_id: string
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          device_class?: string | null
          domain: string
          entity_id: string
          friendly_name?: string | null
          gateway_device_id: string
          id?: string
          last_seen_at?: string
          last_state_at?: string | null
          location_integration_id?: string | null
          state?: string | null
          tenant_id: string
          unit?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          device_class?: string | null
          domain?: string
          entity_id?: string
          friendly_name?: string | null
          gateway_device_id?: string
          id?: string
          last_seen_at?: string
          last_state_at?: string | null
          location_integration_id?: string | null
          state?: string | null
          tenant_id?: string
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gateway_device_inventory_gateway_device_id_fkey"
            columns: ["gateway_device_id"]
            isOneToOne: false
            referencedRelation: "gateway_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gateway_device_inventory_location_integration_id_fkey"
            columns: ["location_integration_id"]
            isOneToOne: false
            referencedRelation: "location_integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gateway_device_inventory_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      gateway_devices: {
        Row: {
          addon_version: string | null
          auto_update_enabled: boolean
          config: NonNullable<Json>
          created_at: string
          device_name: string
          device_type: string
          gateway_password_hash: string | null
          gateway_username: string | null
          ha_version: string | null
          id: string
          last_heartbeat_at: string | null
          last_update_attempt_at: string | null
          last_update_check_at: string | null
          last_update_error: string | null
          last_ws_ping_at: string | null
          latest_available_version: string | null
          local_ip: string | null
          local_time: string | null
          location_id: string | null
          location_integration_id: string | null
          mac_address: string | null
          offline_buffer_count: number
          status: string
          tenant_id: string | null
          update_channel: string
          updated_at: string
          ws_connected_since: string | null
        }
        ComputedFields: never
        Insert: {
          addon_version?: string | null
          auto_update_enabled?: boolean
          config?: NonNullable<Json>
          created_at?: string
          device_name: string
          device_type?: string
          gateway_password_hash?: string | null
          gateway_username?: string | null
          ha_version?: string | null
          id?: string
          last_heartbeat_at?: string | null
          last_update_attempt_at?: string | null
          last_update_check_at?: string | null
          last_update_error?: string | null
          last_ws_ping_at?: string | null
          latest_available_version?: string | null
          local_ip?: string | null
          local_time?: string | null
          location_id?: string | null
          location_integration_id?: string | null
          mac_address?: string | null
          offline_buffer_count?: number
          status?: string
          tenant_id?: string | null
          update_channel?: string
          updated_at?: string
          ws_connected_since?: string | null
        }
        Update: {
          addon_version?: string | null
          auto_update_enabled?: boolean
          config?: NonNullable<Json>
          created_at?: string
          device_name?: string
          device_type?: string
          gateway_password_hash?: string | null
          gateway_username?: string | null
          ha_version?: string | null
          id?: string
          last_heartbeat_at?: string | null
          last_update_attempt_at?: string | null
          last_update_check_at?: string | null
          last_update_error?: string | null
          last_ws_ping_at?: string | null
          latest_available_version?: string | null
          local_ip?: string | null
          local_time?: string | null
          location_id?: string | null
          location_integration_id?: string | null
          mac_address?: string | null
          offline_buffer_count?: number
          status?: string
          tenant_id?: string | null
          update_channel?: string
          updated_at?: string
          ws_connected_since?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gateway_devices_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gateway_devices_location_integration_id_fkey"
            columns: ["location_integration_id"]
            isOneToOne: false
            referencedRelation: "location_integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gateway_devices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      gateway_pairing_tokens: {
        Row: {
          bound_device_id: string | null
          bound_to_mac: string | null
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          label: string | null
          location_id: string | null
          tenant_id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          bound_device_id?: string | null
          bound_to_mac?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          label?: string | null
          location_id?: string | null
          tenant_id: string
          token: string
          used_at?: string | null
        }
        Update: {
          bound_device_id?: string | null
          bound_to_mac?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          label?: string | null
          location_id?: string | null
          tenant_id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gateway_pairing_tokens_bound_device_id_fkey"
            columns: ["bound_device_id"]
            isOneToOne: false
            referencedRelation: "gateway_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gateway_pairing_tokens_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      gateway_refresh_locks: {
        Row: {
          location_integration_id: string
          locked_at: string
          locked_by: string | null
        }
        ComputedFields: never
        Insert: {
          location_integration_id: string
          locked_at?: string
          locked_by?: string | null
        }
        Update: {
          location_integration_id?: string
          locked_at?: string
          locked_by?: string | null
        }
        Relationships: []
      }
      gateway_release_channels: {
        Row: {
          channel: string
          created_at: string
          created_by: string | null
          id: string
          image_ref: string
          is_latest: boolean
          release_notes: string | null
          released_at: string
          updated_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          created_by?: string | null
          id?: string
          image_ref: string
          is_latest?: boolean
          release_notes?: string | null
          released_at?: string
          updated_at?: string
          version: string
        }
        Update: {
          channel?: string
          created_at?: string
          created_by?: string | null
          id?: string
          image_ref?: string
          is_latest?: boolean
          release_notes?: string | null
          released_at?: string
          updated_at?: string
          version?: string
        }
        Relationships: []
      }
      gateway_sensor_snapshots: {
        Row: {
          created_at: string
          error_message: string | null
          expires_at: string | null
          fetched_at: string
          location_id: string | null
          location_integration_id: string
          sensors: NonNullable<Json>
          source: string | null
          status: string
          system_messages: NonNullable<Json>
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          expires_at?: string | null
          fetched_at?: string
          location_id?: string | null
          location_integration_id: string
          sensors?: NonNullable<Json>
          source?: string | null
          status?: string
          system_messages?: NonNullable<Json>
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          expires_at?: string | null
          fetched_at?: string
          location_id?: string | null
          location_integration_id?: string
          sensors?: NonNullable<Json>
          source?: string | null
          status?: string
          system_messages?: NonNullable<Json>
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      gateway_update_jobs: {
        Row: {
          channel: string
          created_at: string
          created_by: string | null
          dispatched_at: string | null
          error_message: string | null
          finished_at: string | null
          gateway_device_id: string
          id: string
          image_ref: string
          log_excerpt: string | null
          started_at: string | null
          status: string
          target_version: string
          tenant_id: string | null
          triggered_by: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          created_by?: string | null
          dispatched_at?: string | null
          error_message?: string | null
          finished_at?: string | null
          gateway_device_id: string
          id?: string
          image_ref: string
          log_excerpt?: string | null
          started_at?: string | null
          status?: string
          target_version: string
          tenant_id?: string | null
          triggered_by?: string
          updated_at?: string
        }
        Update: {
          channel?: string
          created_at?: string
          created_by?: string | null
          dispatched_at?: string | null
          error_message?: string | null
          finished_at?: string | null
          gateway_device_id?: string
          id?: string
          image_ref?: string
          log_excerpt?: string | null
          started_at?: string | null
          status?: string
          target_version?: string
          tenant_id?: string | null
          triggered_by?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gateway_update_jobs_gateway_device_id_fkey"
            columns: ["gateway_device_id"]
            isOneToOne: false
            referencedRelation: "gateway_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gateway_update_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      gateway_ws_session_log: {
        Row: {
          disconnect_code: number | null
          disconnect_reason: string | null
          ended_at: string | null
          events_received: number
          gateway_device_id: string
          id: string
          reconnect_count: number
          seamless_recycle_count: number
          started_at: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          disconnect_code?: number | null
          disconnect_reason?: string | null
          ended_at?: string | null
          events_received?: number
          gateway_device_id: string
          id?: string
          reconnect_count?: number
          seamless_recycle_count?: number
          started_at?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          disconnect_code?: number | null
          disconnect_reason?: string | null
          ended_at?: string | null
          events_received?: number
          gateway_device_id?: string
          id?: string
          reconnect_count?: number
          seamless_recycle_count?: number
          started_at?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gateway_ws_session_log_gateway_device_id_fkey"
            columns: ["gateway_device_id"]
            isOneToOne: false
            referencedRelation: "gateway_devices"
            referencedColumns: ["id"]
          },
        ]
      }
      grid_curtailment_events: {
        Row: {
          applied_at: string | null
          applied_result: Json | null
          connection_id: string
          created_at: string
          curtailment_percent: number
          id: string
          payload: NonNullable<Json>
          received_at: string
          source: string
          tenant_id: string
          valid_from: string
          valid_until: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          applied_result?: Json | null
          connection_id: string
          created_at?: string
          curtailment_percent: number
          id?: string
          payload?: NonNullable<Json>
          received_at?: string
          source?: string
          tenant_id: string
          valid_from: string
          valid_until: string
        }
        Update: {
          applied_at?: string | null
          applied_result?: Json | null
          connection_id?: string
          created_at?: string
          curtailment_percent?: number
          id?: string
          payload?: NonNullable<Json>
          received_at?: string
          source?: string
          tenant_id?: string
          valid_from?: string
          valid_until?: string
        }
        Relationships: [
          {
            foreignKeyName: "grid_curtailment_events_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "grid_operator_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grid_curtailment_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      grid_operator_connections: {
        Row: {
          active: boolean
          connection_id: string | null
          created_at: string
          dso_name: string
          id: string
          location_id: string
          module: string
          notes: string | null
          tenant_id: string
          updated_at: string
          webhook_secret: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          connection_id?: string | null
          created_at?: string
          dso_name: string
          id?: string
          location_id: string
          module?: string
          notes?: string | null
          tenant_id: string
          updated_at?: string
          webhook_secret?: string
        }
        Update: {
          active?: boolean
          connection_id?: string | null
          created_at?: string
          dso_name?: string
          id?: string
          location_id?: string
          module?: string
          notes?: string | null
          tenant_id?: string
          updated_at?: string
          webhook_secret?: string
        }
        Relationships: [
          {
            foreignKeyName: "grid_operator_connections_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: true
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grid_operator_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      infrastructure_metrics: {
        Row: {
          id: string
          metadata: Json | null
          metric_name: string
          metric_type: string
          metric_value: number | null
          recorded_at: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          metadata?: Json | null
          metric_name: string
          metric_type: string
          metric_value?: number | null
          recorded_at?: string | null
        }
        Update: {
          id?: string
          metadata?: Json | null
          metric_name?: string
          metric_type?: string
          metric_value?: number | null
          recorded_at?: string | null
        }
        Relationships: []
      }
      integration_categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          slug: string
          sort_order: number | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          slug: string
          sort_order?: number | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          slug?: string
          sort_order?: number | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_errors: {
        Row: {
          created_at: string
          error_message: string
          error_type: string
          id: string
          integration_type: string
          is_ignored: boolean
          is_resolved: boolean
          location_id: string | null
          location_integration_id: string | null
          resolved_at: string | null
          sensor_name: string | null
          sensor_type: string | null
          severity: string
          task_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message: string
          error_type?: string
          id?: string
          integration_type: string
          is_ignored?: boolean
          is_resolved?: boolean
          location_id?: string | null
          location_integration_id?: string | null
          resolved_at?: string | null
          sensor_name?: string | null
          sensor_type?: string | null
          severity?: string
          task_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          error_message?: string
          error_type?: string
          id?: string
          integration_type?: string
          is_ignored?: boolean
          is_resolved?: boolean
          location_id?: string | null
          location_integration_id?: string | null
          resolved_at?: string | null
          sensor_name?: string | null
          sensor_type?: string | null
          severity?: string
          task_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_errors_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_errors_location_integration_id_fkey"
            columns: ["location_integration_id"]
            isOneToOne: false
            referencedRelation: "location_integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_errors_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_errors_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      integrations: {
        Row: {
          category: string
          config: Json | null
          created_at: string
          description: string | null
          icon: string | null
          id: string
          is_active: boolean | null
          name: string
          tenant_id: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          config?: Json | null
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          tenant_id: string
          type: string
          updated_at?: string
        }
        Update: {
          category?: string
          config?: Json | null
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          tenant_id?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "integrations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      invite_tokens: {
        Row: {
          action_link: string
          created_at: string
          email: string
          expires_at: string
          id: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          action_link: string
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          used_at?: string | null
        }
        Update: {
          action_link?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          used_at?: string | null
        }
        Relationships: []
      }
      legal_pages: {
        Row: {
          content_html: string
          id: string
          page_key: string
          tenant_id: string | null
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          content_html?: string
          id?: string
          page_key: string
          tenant_id?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          content_html?: string
          id?: string
          page_key?: string
          tenant_id?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "legal_pages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      license_billing_events: {
        Row: {
          created_at: string
          period_end: string
          period_start: string
          sale_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          period_end: string
          period_start: string
          sale_id: string
        }
        Update: {
          created_at?: string
          period_end?: string
          period_start?: string
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "license_billing_events_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "license_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      license_sale_corrections: {
        Row: {
          actor_id: string | null
          after_data: NonNullable<Json>
          before_data: NonNullable<Json>
          created_at: string
          id: string
          sale_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          after_data: NonNullable<Json>
          before_data: NonNullable<Json>
          created_at?: string
          id?: string
          sale_id: string
          tenant_id: string
        }
        Update: {
          actor_id?: string | null
          after_data?: NonNullable<Json>
          before_data?: NonNullable<Json>
          created_at?: string
          id?: string
          sale_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "license_sale_corrections_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "license_sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "license_sale_corrections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      license_sales: {
        Row: {
          auto_renew: boolean
          cadence: string
          created_at: string
          created_by: string | null
          custom_lines: Json | null
          customer_discount_pct: number
          discount_after: string
          discount_ends_on: string | null
          discount_starts_on: string | null
          ended_on: string | null
          id: string
          label: string
          list_sale_price: number | null
          negotiated_once_total: number | null
          next_period: string | null
          partner_id: string | null
          payment_method: string
          price_individual: boolean
          price_reason: string | null
          product_code: string
          product_kind: string
          purchase_price: number
          quantity: number
          request_id: string
          sale_price: number
          starts_on: string
          tenant_id: string
          term_months: number | null
        }
        ComputedFields: never
        Insert: {
          auto_renew?: boolean
          cadence?: string
          created_at?: string
          created_by?: string | null
          custom_lines?: Json | null
          customer_discount_pct?: number
          discount_after?: string
          discount_ends_on?: string | null
          discount_starts_on?: string | null
          ended_on?: string | null
          id?: string
          label: string
          list_sale_price?: number | null
          negotiated_once_total?: number | null
          next_period?: string | null
          partner_id?: string | null
          payment_method?: string
          price_individual?: boolean
          price_reason?: string | null
          product_code: string
          product_kind: string
          purchase_price?: number
          quantity?: number
          request_id: string
          sale_price?: number
          starts_on?: string
          tenant_id: string
          term_months?: number | null
        }
        Update: {
          auto_renew?: boolean
          cadence?: string
          created_at?: string
          created_by?: string | null
          custom_lines?: Json | null
          customer_discount_pct?: number
          discount_after?: string
          discount_ends_on?: string | null
          discount_starts_on?: string | null
          ended_on?: string | null
          id?: string
          label?: string
          list_sale_price?: number | null
          negotiated_once_total?: number | null
          next_period?: string | null
          partner_id?: string | null
          payment_method?: string
          price_individual?: boolean
          price_reason?: string | null
          product_code?: string
          product_kind?: string
          purchase_price?: number
          quantity?: number
          request_id?: string
          sale_price?: number
          starts_on?: string
          tenant_id?: string
          term_months?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "license_sales_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "license_sales_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      location_automations: {
        Row: {
          action_type: string
          action_value: string | null
          actions: NonNullable<Json>
          actuator_control_type: string
          actuator_name: string
          actuator_uuid: string
          category: string | null
          color: string | null
          conditions: NonNullable<Json>
          created_at: string
          description: string | null
          estimated_savings_kwh: number | null
          execution_mode: string
          id: string
          is_active: boolean
          last_executed_at: string | null
          location_id: string
          location_integration_id: string
          logic_operator: string
          loxone_template_bindings: Json | null
          loxone_template_instance_id: string | null
          loxone_template_key: string | null
          name: string
          notify_email: string | null
          notify_on_error: boolean
          owner_gateway_device_id: string | null
          owner_lease_until: string | null
          scene_id: string | null
          schedule: Json | null
          scope_floor_id: string | null
          scope_room_id: string | null
          scope_type: string
          tags: string[] | null
          target_location_ids: string[] | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_type?: string
          action_value?: string | null
          actions?: NonNullable<Json>
          actuator_control_type: string
          actuator_name: string
          actuator_uuid: string
          category?: string | null
          color?: string | null
          conditions?: NonNullable<Json>
          created_at?: string
          description?: string | null
          estimated_savings_kwh?: number | null
          execution_mode?: string
          id?: string
          is_active?: boolean
          last_executed_at?: string | null
          location_id: string
          location_integration_id: string
          logic_operator?: string
          loxone_template_bindings?: Json | null
          loxone_template_instance_id?: string | null
          loxone_template_key?: string | null
          name: string
          notify_email?: string | null
          notify_on_error?: boolean
          owner_gateway_device_id?: string | null
          owner_lease_until?: string | null
          scene_id?: string | null
          schedule?: Json | null
          scope_floor_id?: string | null
          scope_room_id?: string | null
          scope_type?: string
          tags?: string[] | null
          target_location_ids?: string[] | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          action_type?: string
          action_value?: string | null
          actions?: NonNullable<Json>
          actuator_control_type?: string
          actuator_name?: string
          actuator_uuid?: string
          category?: string | null
          color?: string | null
          conditions?: NonNullable<Json>
          created_at?: string
          description?: string | null
          estimated_savings_kwh?: number | null
          execution_mode?: string
          id?: string
          is_active?: boolean
          last_executed_at?: string | null
          location_id?: string
          location_integration_id?: string
          logic_operator?: string
          loxone_template_bindings?: Json | null
          loxone_template_instance_id?: string | null
          loxone_template_key?: string | null
          name?: string
          notify_email?: string | null
          notify_on_error?: boolean
          owner_gateway_device_id?: string | null
          owner_lease_until?: string | null
          scene_id?: string | null
          schedule?: Json | null
          scope_floor_id?: string | null
          scope_room_id?: string | null
          scope_type?: string
          tags?: string[] | null
          target_location_ids?: string[] | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_automations_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_automations_location_integration_id_fkey"
            columns: ["location_integration_id"]
            isOneToOne: false
            referencedRelation: "location_integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_automations_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: false
            referencedRelation: "automation_scenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_automations_scope_floor_id_fkey"
            columns: ["scope_floor_id"]
            isOneToOne: false
            referencedRelation: "floors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_automations_scope_room_id_fkey"
            columns: ["scope_room_id"]
            isOneToOne: false
            referencedRelation: "floor_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      location_dlm_config: {
        Row: {
          control_interval_s: number
          created_at: string
          fallback_kw_per_cp: number
          grid_limit_kw: number
          id: string
          is_active: boolean
          location_id: string
          min_charge_kw: number
          priority_order: NonNullable<Json>
          reference_meter_id: string | null
          safety_buffer_kw: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          control_interval_s?: number
          created_at?: string
          fallback_kw_per_cp?: number
          grid_limit_kw: number
          id?: string
          is_active?: boolean
          location_id: string
          min_charge_kw?: number
          priority_order?: NonNullable<Json>
          reference_meter_id?: string | null
          safety_buffer_kw?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          control_interval_s?: number
          created_at?: string
          fallback_kw_per_cp?: number
          grid_limit_kw?: number
          id?: string
          is_active?: boolean
          location_id?: string
          min_charge_kw?: number
          priority_order?: NonNullable<Json>
          reference_meter_id?: string | null
          safety_buffer_kw?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_dlm_config_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: true
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_dlm_config_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      location_dlm_devices: {
        Row: {
          created_at: string
          device_kind: Database["public"]["Enums"]["dlm_device_kind"]
          device_ref_id: string
          display_name: string | null
          id: string
          location_id: string
          max_power_kw: number
          min_power_kw: number
          notes: string | null
          priority: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_kind: Database["public"]["Enums"]["dlm_device_kind"]
          device_ref_id: string
          display_name?: string | null
          id?: string
          location_id: string
          max_power_kw?: number
          min_power_kw?: number
          notes?: string | null
          priority?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          device_kind?: Database["public"]["Enums"]["dlm_device_kind"]
          device_ref_id?: string
          display_name?: string | null
          id?: string
          location_id?: string
          max_power_kw?: number
          min_power_kw?: number
          notes?: string | null
          priority?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_dlm_devices_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_dlm_devices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      location_energy_sources: {
        Row: {
          created_at: string
          custom_name: string
          energy_type: string
          id: string
          location_id: string
          sort_order: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_name: string
          energy_type?: string
          id?: string
          location_id: string
          sort_order?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          custom_name?: string
          energy_type?: string
          id?: string
          location_id?: string
          sort_order?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_energy_sources_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_energy_sources_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      location_integrations: {
        Row: {
          config: Json | null
          created_at: string
          custom_name: string | null
          id: string
          integration_id: string
          is_enabled: boolean | null
          last_sync_at: string | null
          location_id: string
          loxone_remote_connect_ws_enabled: boolean
          sync_status: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: Json | null
          created_at?: string
          custom_name?: string | null
          id?: string
          integration_id: string
          is_enabled?: boolean | null
          last_sync_at?: string | null
          location_id: string
          loxone_remote_connect_ws_enabled?: boolean
          sync_status?: string | null
          updated_at?: string
        }
        Update: {
          config?: Json | null
          created_at?: string
          custom_name?: string | null
          id?: string
          integration_id?: string
          is_enabled?: boolean | null
          last_sync_at?: string | null
          location_id?: string
          loxone_remote_connect_ws_enabled?: boolean
          sync_status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_integrations_integration_id_fkey"
            columns: ["integration_id"]
            isOneToOne: false
            referencedRelation: "integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_integrations_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      location_loxone_templates: {
        Row: {
          created_at: string
          discovered_at: string
          id: string
          installed_version: string
          instance_id: string
          last_seen_at: string
          location_id: string
          template_key: string
          tenant_id: string
          updated_at: string
          vi_bindings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discovered_at?: string
          id?: string
          installed_version: string
          instance_id: string
          last_seen_at?: string
          location_id: string
          template_key: string
          tenant_id: string
          updated_at?: string
          vi_bindings?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          discovered_at?: string
          id?: string
          installed_version?: string
          instance_id?: string
          last_seen_at?: string
          location_id?: string
          template_key?: string
          tenant_id?: string
          updated_at?: string
          vi_bindings?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "location_loxone_templates_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_loxone_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          address: string | null
          allocation_key: string
          city: string | null
          construction_year: number | null
          contact_email: string | null
          contact_person: string | null
          contact_phone: string | null
          country: string | null
          created_at: string
          description: string | null
          energy_sources: string[] | null
          federal_state: string | null
          grid_fuse_a: number | null
          grid_limit_kw: number | null
          gross_floor_area: number | null
          heating_type: string | null
          hot_water_energy_type: string | null
          hot_water_gas_kwh_year: number | null
          hot_water_gas_share_pct: number | null
          hot_water_kwh_year: number | null
          hot_water_share_pct: number | null
          hot_water_via_gas: boolean
          id: string
          is_archived: boolean
          is_main_location: boolean
          latitude: number | null
          longitude: number | null
          name: string
          net_floor_area: number | null
          parent_id: string | null
          photo_url: string | null
          postal_code: string | null
          renovation_year: number | null
          show_on_map: boolean
          tenant_id: string
          timezone: string
          type: Database["public"]["Enums"]["location_type"]
          updated_at: string
          usage_type: Database["public"]["Enums"]["location_usage_type"] | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          allocation_key?: string
          city?: string | null
          construction_year?: number | null
          contact_email?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          country?: string | null
          created_at?: string
          description?: string | null
          energy_sources?: string[] | null
          federal_state?: string | null
          grid_fuse_a?: number | null
          grid_limit_kw?: number | null
          gross_floor_area?: number | null
          heating_type?: string | null
          hot_water_energy_type?: string | null
          hot_water_gas_kwh_year?: number | null
          hot_water_gas_share_pct?: number | null
          hot_water_kwh_year?: number | null
          hot_water_share_pct?: number | null
          hot_water_via_gas?: boolean
          id?: string
          is_archived?: boolean
          is_main_location?: boolean
          latitude?: number | null
          longitude?: number | null
          name: string
          net_floor_area?: number | null
          parent_id?: string | null
          photo_url?: string | null
          postal_code?: string | null
          renovation_year?: number | null
          show_on_map?: boolean
          tenant_id: string
          timezone?: string
          type?: Database["public"]["Enums"]["location_type"]
          updated_at?: string
          usage_type?: Database["public"]["Enums"]["location_usage_type"] | null
        }
        Update: {
          address?: string | null
          allocation_key?: string
          city?: string | null
          construction_year?: number | null
          contact_email?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          country?: string | null
          created_at?: string
          description?: string | null
          energy_sources?: string[] | null
          federal_state?: string | null
          grid_fuse_a?: number | null
          grid_limit_kw?: number | null
          gross_floor_area?: number | null
          heating_type?: string | null
          hot_water_energy_type?: string | null
          hot_water_gas_kwh_year?: number | null
          hot_water_gas_share_pct?: number | null
          hot_water_kwh_year?: number | null
          hot_water_share_pct?: number | null
          hot_water_via_gas?: boolean
          id?: string
          is_archived?: boolean
          is_main_location?: boolean
          latitude?: number | null
          longitude?: number | null
          name?: string
          net_floor_area?: number | null
          parent_id?: string | null
          photo_url?: string | null
          postal_code?: string | null
          renovation_year?: number | null
          show_on_map?: boolean
          tenant_id?: string
          timezone?: string
          type?: Database["public"]["Enums"]["location_type"]
          updated_at?: string
          usage_type?: Database["public"]["Enums"]["location_usage_type"] | null
        }
        Relationships: [
          {
            foreignKeyName: "locations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      loxone_pending_writes: {
        Row: {
          acked_at: string | null
          attempts: number
          created_at: string
          error_message: string | null
          expires_at: string
          id: string
          instance: number
          location_integration_id: string
          max_attempts: number
          parameter: string
          priority: number
          requested_at: string
          sent_at: string | null
          source: string
          status: string
          target_uuid: string | null
          template_key: string
          tenant_id: string
          updated_at: string
          value_bool: boolean | null
          value_num: number | null
        }
        ComputedFields: never
        Insert: {
          acked_at?: string | null
          attempts?: number
          created_at?: string
          error_message?: string | null
          expires_at?: string
          id?: string
          instance?: number
          location_integration_id: string
          max_attempts?: number
          parameter: string
          priority?: number
          requested_at?: string
          sent_at?: string | null
          source?: string
          status?: string
          target_uuid?: string | null
          template_key: string
          tenant_id: string
          updated_at?: string
          value_bool?: boolean | null
          value_num?: number | null
        }
        Update: {
          acked_at?: string | null
          attempts?: number
          created_at?: string
          error_message?: string | null
          expires_at?: string
          id?: string
          instance?: number
          location_integration_id?: string
          max_attempts?: number
          parameter?: string
          priority?: number
          requested_at?: string
          sent_at?: string | null
          source?: string
          status?: string
          target_uuid?: string | null
          template_key?: string
          tenant_id?: string
          updated_at?: string
          value_bool?: boolean | null
          value_num?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "loxone_pending_writes_location_integration_id_fkey"
            columns: ["location_integration_id"]
            isOneToOne: false
            referencedRelation: "location_integrations"
            referencedColumns: ["id"]
          },
        ]
      }
      loxone_snippet_manual_images: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          section: string
          sort_order: number
          storage_path: string
          template_key: string
          updated_at: string
          updated_by: string | null
          width: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          section: string
          sort_order?: number
          storage_path: string
          template_key: string
          updated_at?: string
          updated_by?: string | null
          width?: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          section?: string
          sort_order?: number
          storage_path?: string
          template_key?: string
          updated_at?: string
          updated_by?: string | null
          width?: string
        }
        Relationships: [
          {
            foreignKeyName: "loxone_snippet_manual_images_template_key_fkey"
            columns: ["template_key"]
            isOneToOne: false
            referencedRelation: "loxone_snippet_manuals"
            referencedColumns: ["template_key"]
          },
        ]
      }
      loxone_snippet_manuals: {
        Row: {
          purpose_md: string
          template_key: string
          test_md: string
          title: string
          updated_at: string
          updated_by: string | null
          version: number
          wiring_md: string
        }
        ComputedFields: never
        Insert: {
          purpose_md?: string
          template_key: string
          test_md?: string
          title: string
          updated_at?: string
          updated_by?: string | null
          version?: number
          wiring_md?: string
        }
        Update: {
          purpose_md?: string
          template_key?: string
          test_md?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
          wiring_md?: string
        }
        Relationships: []
      }
      loxone_template_registry: {
        Row: {
          category: string
          changelog: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          min_miniserver_fw: string | null
          parameters: NonNullable<Json>
          requires_cloud: boolean
          snippet_url: string | null
          template_key: string
          title: string
          updated_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          category: string
          changelog?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          min_miniserver_fw?: string | null
          parameters?: NonNullable<Json>
          requires_cloud?: boolean
          snippet_url?: string | null
          template_key: string
          title: string
          updated_at?: string
          version: string
        }
        Update: {
          category?: string
          changelog?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          min_miniserver_fw?: string | null
          parameters?: NonNullable<Json>
          requires_cloud?: boolean
          snippet_url?: string | null
          template_key?: string
          title?: string
          updated_at?: string
          version?: string
        }
        Relationships: []
      }
      loxone_ws_session_log: {
        Row: {
          created_at: string
          disconnect_reason: string | null
          ended_at: string | null
          events_received: number
          id: string
          location_integration_id: string
          reconnect_count: number
          started_at: string
          tenant_id: string
          updated_at: string
          worker_host: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          disconnect_reason?: string | null
          ended_at?: string | null
          events_received?: number
          id?: string
          location_integration_id: string
          reconnect_count?: number
          started_at?: string
          tenant_id: string
          updated_at?: string
          worker_host?: string | null
        }
        Update: {
          created_at?: string
          disconnect_reason?: string | null
          ended_at?: string | null
          events_received?: number
          id?: string
          location_integration_id?: string
          reconnect_count?: number
          started_at?: string
          tenant_id?: string
          updated_at?: string
          worker_host?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "loxone_ws_session_log_location_integration_id_fkey"
            columns: ["location_integration_id"]
            isOneToOne: false
            referencedRelation: "location_integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loxone_ws_session_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      master_recovery_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          ip_address: string | null
          success: boolean
          target_email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          ip_address?: string | null
          success: boolean
          target_email: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          ip_address?: string | null
          success?: boolean
          target_email?: string
        }
        Relationships: []
      }
      meter_cumulative_readings: {
        Row: {
          created_at: string
          id: string
          kwh_total: number
          meter_id: string
          reading_at: string
          source: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kwh_total: number
          meter_id: string
          reading_at: string
          source?: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kwh_total?: number
          meter_id?: string
          reading_at?: string
          source?: string
          tenant_id?: string
        }
        Relationships: []
      }
      meter_cumulative_readings_bridge: {
        Row: {
          created_at: string
          id: string
          kwh_total: number
          meter_id: string
          reading_at: string
          source: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kwh_total: number
          meter_id: string
          reading_at: string
          source?: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kwh_total?: number
          meter_id?: string
          reading_at?: string
          source?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meter_cumulative_readings_bridge_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meter_cumulative_readings_bridge_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meter_daily_totals_mv: {
        Row: {
          bucket_start: string
          consumption_kwh: number
          coverage_ratio: number
          created_at: string
          energy_type: string
          export_kwh: number
          id: string
          meter_id: string
          samples_count: number
          source: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bucket_start: string
          consumption_kwh?: number
          coverage_ratio?: number
          created_at?: string
          energy_type: string
          export_kwh?: number
          id?: string
          meter_id: string
          samples_count?: number
          source?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          bucket_start?: string
          consumption_kwh?: number
          coverage_ratio?: number
          created_at?: string
          energy_type?: string
          export_kwh?: number
          id?: string
          meter_id?: string
          samples_count?: number
          source?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meter_daily_totals_mv_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meter_daily_totals_mv_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meter_daily_totals_mv_repair_backup_20260617: {
        Row: {
          backed_up_at: string | null
          bucket_start: string | null
          consumption_kwh: number | null
          coverage_ratio: number | null
          created_at: string | null
          energy_type: string | null
          export_kwh: number | null
          id: string | null
          meter_id: string | null
          samples_count: number | null
          source: string | null
          tenant_id: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          backed_up_at?: string | null
          bucket_start?: string | null
          consumption_kwh?: number | null
          coverage_ratio?: number | null
          created_at?: string | null
          energy_type?: string | null
          export_kwh?: number | null
          id?: string | null
          meter_id?: string | null
          samples_count?: number | null
          source?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          backed_up_at?: string | null
          bucket_start?: string | null
          consumption_kwh?: number | null
          coverage_ratio?: number | null
          created_at?: string | null
          energy_type?: string | null
          export_kwh?: number | null
          id?: string | null
          meter_id?: string | null
          samples_count?: number | null
          source?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      meter_loxone_daily_snapshots: {
        Row: {
          created_at: string
          energy_today_kwh: number | null
          energy_total_kwh: number | null
          id: string
          meter_id: string
          snapshot_date: string
          source: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          energy_today_kwh?: number | null
          energy_total_kwh?: number | null
          id?: string
          meter_id: string
          snapshot_date: string
          source?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          energy_today_kwh?: number | null
          energy_total_kwh?: number | null
          id?: string
          meter_id?: string
          snapshot_date?: string
          source?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meter_loxone_daily_snapshots_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
        ]
      }
      meter_monthly_totals: {
        Row: {
          bucket_start: string
          consumption_kwh: number
          coverage_ratio: number
          created_at: string
          days_count: number
          energy_type: string
          export_kwh: number
          id: string
          meter_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bucket_start: string
          consumption_kwh?: number
          coverage_ratio?: number
          created_at?: string
          days_count?: number
          energy_type: string
          export_kwh?: number
          id?: string
          meter_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          bucket_start?: string
          consumption_kwh?: number
          coverage_ratio?: number
          created_at?: string
          days_count?: number
          energy_type?: string
          export_kwh?: number
          id?: string
          meter_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meter_monthly_totals_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meter_monthly_totals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meter_period_totals: {
        Row: {
          created_at: string | null
          energy_type: string
          id: string
          meter_id: string | null
          period_start: string
          period_type: string
          source: string
          tenant_id: string
          total_value: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          energy_type: string
          id?: string
          meter_id?: string | null
          period_start: string
          period_type: string
          source?: string
          tenant_id: string
          total_value: number
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          energy_type?: string
          id?: string
          meter_id?: string | null
          period_start?: string
          period_type?: string
          source?: string
          tenant_id?: string
          total_value?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meter_period_totals_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meter_period_totals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meter_period_totals_loxone_repair_backup_20260617: {
        Row: {
          backup_action: string
          backup_at: string
          backup_id: string
          created_at: string | null
          energy_type: string | null
          id: string | null
          meter_id: string | null
          period_start: string | null
          period_type: string | null
          source: string | null
          tenant_id: string | null
          total_value: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          backup_action: string
          backup_at?: string
          backup_id?: string
          created_at?: string | null
          energy_type?: string | null
          id?: string | null
          meter_id?: string | null
          period_start?: string | null
          period_type?: string | null
          source?: string | null
          tenant_id?: string | null
          total_value?: number | null
          updated_at?: string | null
        }
        Update: {
          backup_action?: string
          backup_at?: string
          backup_id?: string
          created_at?: string | null
          energy_type?: string | null
          id?: string | null
          meter_id?: string | null
          period_start?: string | null
          period_type?: string | null
          source?: string | null
          tenant_id?: string | null
          total_value?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      meter_power_readings: {
        Row: {
          created_at: string | null
          energy_type: string
          id: string
          meter_id: string | null
          power_value: number
          recorded_at: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          energy_type: string
          id?: string
          meter_id?: string | null
          power_value: number
          recorded_at?: string
          tenant_id: string
        }
        Update: {
          created_at?: string | null
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_value?: number
          recorded_at?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meter_power_readings_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meter_power_readings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meter_power_readings_5min: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meter_power_readings_5min_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
        ]
      }
      meter_power_readings_5min_bridge: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meter_power_readings_5min_bridge_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meter_power_readings_5min_bridge_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meter_power_readings_5min_legacy: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meter_power_readings_5min_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meter_power_readings_5min_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meter_power_readings_5min_p_202602: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_5min_p_202603: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_5min_p_202604: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_5min_p_202605: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_5min_p_202606: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_5min_p_202607: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_5min_p_202608: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_5min_p_202609: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_5min_p_202610: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_5min_p_202611: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_5min_p_202612: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_5min_p_202701: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_5min_p_202702: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_5min_p_202703: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_5min_p_default: {
        Row: {
          bucket: string
          created_at: string
          energy_type: string
          id: string
          meter_id: string | null
          power_avg: number
          power_max: number
          resolution_minutes: number
          sample_count: number
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          energy_type: string
          id?: string
          meter_id?: string | null
          power_avg: number
          power_max: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          energy_type?: string
          id?: string
          meter_id?: string | null
          power_avg?: number
          power_max?: number
          resolution_minutes?: number
          sample_count?: number
          source?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      meter_power_readings_hourly: {
        Row: {
          bucket: string
          energy_type: string | null
          meter_id: string
          power_avg: number | null
          power_max: number | null
          sample_count: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          energy_type?: string | null
          meter_id: string
          power_avg?: number | null
          power_max?: number | null
          sample_count?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          bucket?: string
          energy_type?: string | null
          meter_id?: string
          power_avg?: number | null
          power_max?: number | null
          sample_count?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      meter_readings: {
        Row: {
          capture_method: string
          created_at: string
          created_by: string | null
          id: string
          meter_id: string | null
          notes: string | null
          reading_date: string
          tenant_id: string
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          capture_method?: string
          created_at?: string
          created_by?: string | null
          id?: string
          meter_id?: string | null
          notes?: string | null
          reading_date?: string
          tenant_id: string
          updated_at?: string
          value: number
        }
        Update: {
          capture_method?: string
          created_at?: string
          created_by?: string | null
          id?: string
          meter_id?: string | null
          notes?: string | null
          reading_date?: string
          tenant_id?: string
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "meter_readings_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meter_readings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meter_scanners: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meter_scanners_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meter_visibility_guard_exemptions: {
        Row: {
          kind: string
          name: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          kind: string
          name: string
          reason: string
        }
        Update: {
          kind?: string
          name?: string
          reason?: string
        }
        Relationships: []
      }
      meter_weekly_totals: {
        Row: {
          bucket_start: string
          consumption_kwh: number
          coverage_ratio: number
          created_at: string
          days_count: number
          energy_type: string
          export_kwh: number
          id: string
          iso_week: number
          iso_year: number
          meter_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bucket_start: string
          consumption_kwh?: number
          coverage_ratio?: number
          created_at?: string
          days_count?: number
          energy_type: string
          export_kwh?: number
          id?: string
          iso_week: number
          iso_year: number
          meter_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          bucket_start?: string
          consumption_kwh?: number
          coverage_ratio?: number
          created_at?: string
          days_count?: number
          energy_type?: string
          export_kwh?: number
          id?: string
          iso_week?: number
          iso_year?: number
          meter_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meter_weekly_totals_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meter_weekly_totals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meters: {
        Row: {
          brennwert: number | null
          capture_type: string
          created_at: string
          device_type: string
          discovery_confirmed: boolean
          discovery_payload: Json | null
          discovery_source: string | null
          energy_type: string
          floor_id: string | null
          flow_direction_convention: string
          gas_type: string | null
          id: string
          installation_date: string | null
          is_archived: boolean
          is_bidirectional: boolean
          is_main_meter: boolean
          is_pulse_meter: boolean
          location_id: string
          location_integration_id: string | null
          malo_id: string | null
          medium: string | null
          melo_id: string | null
          meter_function: string
          meter_number: string | null
          meter_offset_kwh: number
          meter_offset_note: string | null
          meter_offset_reason: string | null
          meter_offset_set_at: string | null
          meter_operator: string | null
          name: string
          notes: string | null
          obis_code: string | null
          parent_meter_id: string | null
          photo_url: string | null
          position_3d_x: number | null
          position_3d_y: number | null
          position_3d_z: number | null
          power_state_key: string | null
          power_state_set_at: string | null
          power_state_set_by: string | null
          power_state_uuid: string | null
          replaces_meter_id: string | null
          room_id: string | null
          sensor_uuid: string | null
          setup_validated_at: string | null
          setup_validated_by: string | null
          setup_validated_by_email: string | null
          sim_bidirectional: boolean | null
          sim_default_value: number | null
          sim_max: number | null
          sim_min: number | null
          sim_step: number | null
          sim_unit: string | null
          smgw_id: string | null
          source_charge_point_id: string | null
          source_unit_energy: string | null
          source_unit_power: string | null
          tenant_id: string
          unit: string
          updated_at: string
          visibility_mode: string
          volume_per_pulse: number | null
          zustandszahl: number | null
        }
        ComputedFields: never
        Insert: {
          brennwert?: number | null
          capture_type?: string
          created_at?: string
          device_type?: string
          discovery_confirmed?: boolean
          discovery_payload?: Json | null
          discovery_source?: string | null
          energy_type?: string
          floor_id?: string | null
          flow_direction_convention?: string
          gas_type?: string | null
          id?: string
          installation_date?: string | null
          is_archived?: boolean
          is_bidirectional?: boolean
          is_main_meter?: boolean
          is_pulse_meter?: boolean
          location_id: string
          location_integration_id?: string | null
          malo_id?: string | null
          medium?: string | null
          melo_id?: string | null
          meter_function?: string
          meter_number?: string | null
          meter_offset_kwh?: number
          meter_offset_note?: string | null
          meter_offset_reason?: string | null
          meter_offset_set_at?: string | null
          meter_operator?: string | null
          name: string
          notes?: string | null
          obis_code?: string | null
          parent_meter_id?: string | null
          photo_url?: string | null
          position_3d_x?: number | null
          position_3d_y?: number | null
          position_3d_z?: number | null
          power_state_key?: string | null
          power_state_set_at?: string | null
          power_state_set_by?: string | null
          power_state_uuid?: string | null
          replaces_meter_id?: string | null
          room_id?: string | null
          sensor_uuid?: string | null
          setup_validated_at?: string | null
          setup_validated_by?: string | null
          setup_validated_by_email?: string | null
          sim_bidirectional?: boolean | null
          sim_default_value?: number | null
          sim_max?: number | null
          sim_min?: number | null
          sim_step?: number | null
          sim_unit?: string | null
          smgw_id?: string | null
          source_charge_point_id?: string | null
          source_unit_energy?: string | null
          source_unit_power?: string | null
          tenant_id: string
          unit?: string
          updated_at?: string
          visibility_mode?: string
          volume_per_pulse?: number | null
          zustandszahl?: number | null
        }
        Update: {
          brennwert?: number | null
          capture_type?: string
          created_at?: string
          device_type?: string
          discovery_confirmed?: boolean
          discovery_payload?: Json | null
          discovery_source?: string | null
          energy_type?: string
          floor_id?: string | null
          flow_direction_convention?: string
          gas_type?: string | null
          id?: string
          installation_date?: string | null
          is_archived?: boolean
          is_bidirectional?: boolean
          is_main_meter?: boolean
          is_pulse_meter?: boolean
          location_id?: string
          location_integration_id?: string | null
          malo_id?: string | null
          medium?: string | null
          melo_id?: string | null
          meter_function?: string
          meter_number?: string | null
          meter_offset_kwh?: number
          meter_offset_note?: string | null
          meter_offset_reason?: string | null
          meter_offset_set_at?: string | null
          meter_operator?: string | null
          name?: string
          notes?: string | null
          obis_code?: string | null
          parent_meter_id?: string | null
          photo_url?: string | null
          position_3d_x?: number | null
          position_3d_y?: number | null
          position_3d_z?: number | null
          power_state_key?: string | null
          power_state_set_at?: string | null
          power_state_set_by?: string | null
          power_state_uuid?: string | null
          replaces_meter_id?: string | null
          room_id?: string | null
          sensor_uuid?: string | null
          setup_validated_at?: string | null
          setup_validated_by?: string | null
          setup_validated_by_email?: string | null
          sim_bidirectional?: boolean | null
          sim_default_value?: number | null
          sim_max?: number | null
          sim_min?: number | null
          sim_step?: number | null
          sim_unit?: string | null
          smgw_id?: string | null
          source_charge_point_id?: string | null
          source_unit_energy?: string | null
          source_unit_power?: string | null
          tenant_id?: string
          unit?: string
          updated_at?: string
          visibility_mode?: string
          volume_per_pulse?: number | null
          zustandszahl?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "meters_floor_id_fkey"
            columns: ["floor_id"]
            isOneToOne: false
            referencedRelation: "floors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meters_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meters_location_integration_id_fkey"
            columns: ["location_integration_id"]
            isOneToOne: false
            referencedRelation: "location_integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meters_parent_meter_id_fkey"
            columns: ["parent_meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meters_replaces_meter_id_fkey"
            columns: ["replaces_meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meters_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "floor_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meters_source_charge_point_id_fkey"
            columns: ["source_charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meters_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      module_bundle_items: {
        Row: {
          bundle_id: string
          created_at: string
          id: string
          module_code: string
        }
        ComputedFields: never
        Insert: {
          bundle_id: string
          created_at?: string
          id?: string
          module_code: string
        }
        Update: {
          bundle_id?: string
          created_at?: string
          id?: string
          module_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "module_bundle_items_bundle_id_fkey"
            columns: ["bundle_id"]
            isOneToOne: false
            referencedRelation: "module_bundles"
            referencedColumns: ["id"]
          },
        ]
      }
      module_bundles: {
        Row: {
          bookable: boolean
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          price_monthly: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bookable?: boolean
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          price_monthly?: number
          updated_at?: string
        }
        Update: {
          bookable?: boolean
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          price_monthly?: number
          updated_at?: string
        }
        Relationships: []
      }
      module_catalog_flags: {
        Row: {
          module_code: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          module_code: string
          visibility?: string
        }
        Update: {
          module_code?: string
          visibility?: string
        }
        Relationships: []
      }
      module_prices: {
        Row: {
          charge_point_price_monthly: number
          created_at: string
          id: string
          industry_charge_point_price_monthly: number
          industry_price_monthly: number
          industry_standard_charge_point_price_monthly: number
          industry_standard_price: number
          module_code: string
          partner_charge_point_price_monthly: number
          partner_industry_charge_point_price_monthly: number
          partner_industry_price_monthly: number
          partner_price_monthly: number
          price_monthly: number
          standard_charge_point_price_monthly: number
          standard_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          charge_point_price_monthly?: number
          created_at?: string
          id?: string
          industry_charge_point_price_monthly?: number
          industry_price_monthly?: number
          industry_standard_charge_point_price_monthly?: number
          industry_standard_price?: number
          module_code: string
          partner_charge_point_price_monthly?: number
          partner_industry_charge_point_price_monthly?: number
          partner_industry_price_monthly?: number
          partner_price_monthly?: number
          price_monthly?: number
          standard_charge_point_price_monthly?: number
          standard_price?: number
          updated_at?: string
        }
        Update: {
          charge_point_price_monthly?: number
          created_at?: string
          id?: string
          industry_charge_point_price_monthly?: number
          industry_price_monthly?: number
          industry_standard_charge_point_price_monthly?: number
          industry_standard_price?: number
          module_code?: string
          partner_charge_point_price_monthly?: number
          partner_industry_charge_point_price_monthly?: number
          partner_industry_price_monthly?: number
          partner_price_monthly?: number
          price_monthly?: number
          standard_charge_point_price_monthly?: number
          standard_price?: number
          updated_at?: string
        }
        Relationships: []
      }
      monitoring_alert_events: {
        Row: {
          archived_at: string | null
          comparator: string
          created_at: string
          id: string
          message: string | null
          metric_category: string
          metric_name: string
          metric_value: number
          resolved_at: string | null
          resolved_value: number | null
          rule_id: string | null
          severity: string
          threshold: number
          triggered_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          comparator: string
          created_at?: string
          id?: string
          message?: string | null
          metric_category: string
          metric_name: string
          metric_value: number
          resolved_at?: string | null
          resolved_value?: number | null
          rule_id?: string | null
          severity: string
          threshold: number
          triggered_at?: string
        }
        Update: {
          archived_at?: string | null
          comparator?: string
          created_at?: string
          id?: string
          message?: string | null
          metric_category?: string
          metric_name?: string
          metric_value?: number
          resolved_at?: string | null
          resolved_value?: number | null
          rule_id?: string | null
          severity?: string
          threshold?: number
          triggered_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "monitoring_alert_events_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "monitoring_alert_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      monitoring_alert_rules: {
        Row: {
          comparator: string
          created_at: string
          created_by: string | null
          enabled: boolean
          id: string
          metric_category: string
          metric_name: string
          notify_email: string | null
          severity: string
          threshold: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          comparator: string
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          id?: string
          metric_category: string
          metric_name: string
          notify_email?: string | null
          severity?: string
          threshold: number
          updated_at?: string
        }
        Update: {
          comparator?: string
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          id?: string
          metric_category?: string
          metric_name?: string
          notify_email?: string | null
          severity?: string
          threshold?: number
          updated_at?: string
        }
        Relationships: []
      }
      mqtt_actuators: {
        Row: {
          actuator_uuid: string
          command_topic: string
          created_at: string
          discovery_confirmed: boolean
          discovery_payload: Json | null
          discovery_source: string | null
          id: string
          location_integration_id: string
          name: string
          payload_off: string
          payload_on: string
          payload_template: string | null
          qos: number
          retain: boolean
          state_topic: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actuator_uuid: string
          command_topic: string
          created_at?: string
          discovery_confirmed?: boolean
          discovery_payload?: Json | null
          discovery_source?: string | null
          id?: string
          location_integration_id: string
          name: string
          payload_off?: string
          payload_on?: string
          payload_template?: string | null
          qos?: number
          retain?: boolean
          state_topic?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          actuator_uuid?: string
          command_topic?: string
          created_at?: string
          discovery_confirmed?: boolean
          discovery_payload?: Json | null
          discovery_source?: string | null
          id?: string
          location_integration_id?: string
          name?: string
          payload_off?: string
          payload_on?: string
          payload_template?: string | null
          qos?: number
          retain?: boolean
          state_topic?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mqtt_actuators_location_integration_id_fkey"
            columns: ["location_integration_id"]
            isOneToOne: false
            referencedRelation: "location_integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mqtt_actuators_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      mqtt_credentials: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          last_rotated_at: string
          password_hash: string
          tenant_id: string
          topic_prefix: string
          updated_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          last_rotated_at?: string
          password_hash: string
          tenant_id: string
          topic_prefix: string
          updated_at?: string
          username: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          last_rotated_at?: string
          password_hash?: string
          tenant_id?: string
          topic_prefix?: string
          updated_at?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "mqtt_credentials_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      node_metrics: {
        Row: {
          cpu_percent: number | null
          disk_percent: number | null
          id: string
          load_avg_1m: number | null
          mem_percent: number | null
          metadata: NonNullable<Json>
          node_name: string
          recorded_at: string
          uptime_seconds: number | null
        }
        ComputedFields: never
        Insert: {
          cpu_percent?: number | null
          disk_percent?: number | null
          id?: string
          load_avg_1m?: number | null
          mem_percent?: number | null
          metadata?: NonNullable<Json>
          node_name: string
          recorded_at?: string
          uptime_seconds?: number | null
        }
        Update: {
          cpu_percent?: number | null
          disk_percent?: number | null
          id?: string
          load_avg_1m?: number | null
          mem_percent?: number | null
          metadata?: NonNullable<Json>
          node_name?: string
          recorded_at?: string
          uptime_seconds?: number | null
        }
        Relationships: []
      }
      ocpi_endpoints: {
        Row: {
          base_url: string
          country_code: string
          created_at: string
          id: string
          last_registered_at: string | null
          notes: string | null
          party_id: string
          role: Database["public"]["Enums"]["ocpi_role"]
          status: string
          tenant_id: string
          token_a: string | null
          token_b: string | null
          token_c: string | null
          updated_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          base_url: string
          country_code: string
          created_at?: string
          id?: string
          last_registered_at?: string | null
          notes?: string | null
          party_id: string
          role: Database["public"]["Enums"]["ocpi_role"]
          status?: string
          tenant_id: string
          token_a?: string | null
          token_b?: string | null
          token_c?: string | null
          updated_at?: string
          version?: string
        }
        Update: {
          base_url?: string
          country_code?: string
          created_at?: string
          id?: string
          last_registered_at?: string | null
          notes?: string | null
          party_id?: string
          role?: Database["public"]["Enums"]["ocpi_role"]
          status?: string
          tenant_id?: string
          token_a?: string | null
          token_b?: string | null
          token_c?: string | null
          updated_at?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "ocpi_endpoints_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ocpi_tokens: {
        Row: {
          contract_id: string | null
          created_at: string
          endpoint_id: string | null
          id: string
          issuer: string | null
          last_updated: string
          tenant_id: string
          token_type: string
          uid: string
          valid: boolean
          whitelist: string
        }
        ComputedFields: never
        Insert: {
          contract_id?: string | null
          created_at?: string
          endpoint_id?: string | null
          id?: string
          issuer?: string | null
          last_updated?: string
          tenant_id: string
          token_type?: string
          uid: string
          valid?: boolean
          whitelist?: string
        }
        Update: {
          contract_id?: string | null
          created_at?: string
          endpoint_id?: string | null
          id?: string
          issuer?: string | null
          last_updated?: string
          tenant_id?: string
          token_type?: string
          uid?: string
          valid?: boolean
          whitelist?: string
        }
        Relationships: [
          {
            foreignKeyName: "ocpi_tokens_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "ocpi_endpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocpi_tokens_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ocpp_integration_guides: {
        Row: {
          charger_model_id: string | null
          content_md: string
          created_at: string
          difficulty: string
          id: string
          model: string
          ocpp_version: string
          updated_at: string
          vendor: string
        }
        ComputedFields: never
        Insert: {
          charger_model_id?: string | null
          content_md?: string
          created_at?: string
          difficulty?: string
          id?: string
          model: string
          ocpp_version?: string
          updated_at?: string
          vendor: string
        }
        Update: {
          charger_model_id?: string | null
          content_md?: string
          created_at?: string
          difficulty?: string
          id?: string
          model?: string
          ocpp_version?: string
          updated_at?: string
          vendor?: string
        }
        Relationships: [
          {
            foreignKeyName: "ocpp_integration_guides_charger_model_id_fkey"
            columns: ["charger_model_id"]
            isOneToOne: false
            referencedRelation: "charger_models"
            referencedColumns: ["id"]
          },
        ]
      }
      ocpp_message_log: {
        Row: {
          charge_point_id: string
          created_at: string
          direction: string
          id: string
          message_type: string | null
          raw_message: NonNullable<Json>
          response_at: string | null
          response_message: Json | null
        }
        ComputedFields: never
        Insert: {
          charge_point_id: string
          created_at?: string
          direction: string
          id?: string
          message_type?: string | null
          raw_message: NonNullable<Json>
          response_at?: string | null
          response_message?: Json | null
        }
        Update: {
          charge_point_id?: string
          created_at?: string
          direction?: string
          id?: string
          message_type?: string | null
          raw_message?: NonNullable<Json>
          response_at?: string | null
          response_message?: Json | null
        }
        Relationships: []
      }
      ocpp_meter_samples: {
        Row: {
          charge_point_id: string
          connector_id: number
          context: string | null
          created_at: string
          id: string
          measurand: string
          phase: string | null
          sampled_at: string
          tenant_id: string
          transaction_id: number | null
          unit: string | null
          value: number
        }
        ComputedFields: never
        Insert: {
          charge_point_id: string
          connector_id?: number
          context?: string | null
          created_at?: string
          id?: string
          measurand: string
          phase?: string | null
          sampled_at: string
          tenant_id: string
          transaction_id?: number | null
          unit?: string | null
          value: number
        }
        Update: {
          charge_point_id?: string
          connector_id?: number
          context?: string | null
          created_at?: string
          id?: string
          measurand?: string
          phase?: string | null
          sampled_at?: string
          tenant_id?: string
          transaction_id?: number | null
          unit?: string | null
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "ocpp_meter_samples_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_billing_settings: {
        Row: {
          partner_id: string
          settings: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          partner_id: string
          settings?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          partner_id?: string
          settings?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_billing_settings_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: true
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_customer_invoices: {
        Row: {
          amount: number
          cancels_invoice_id: string | null
          created_at: string
          document_type: string
          due_date: string | null
          emailed_at: string | null
          emailed_to: string | null
          id: string
          invoice_number: string
          issued_at: string | null
          issued_by: string | null
          line_items: NonNullable<Json>
          partner_id: string
          payment_method: string
          period_end: string
          period_start: string
          recipient_snapshot: Json | null
          sender_snapshot: Json | null
          source_ref: string
          status: string
          tenant_id: string
          vat_rate: number | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          cancels_invoice_id?: string | null
          created_at?: string
          document_type?: string
          due_date?: string | null
          emailed_at?: string | null
          emailed_to?: string | null
          id?: string
          invoice_number?: string
          issued_at?: string | null
          issued_by?: string | null
          line_items?: NonNullable<Json>
          partner_id: string
          payment_method?: string
          period_end: string
          period_start: string
          recipient_snapshot?: Json | null
          sender_snapshot?: Json | null
          source_ref: string
          status?: string
          tenant_id: string
          vat_rate?: number | null
        }
        Update: {
          amount?: number
          cancels_invoice_id?: string | null
          created_at?: string
          document_type?: string
          due_date?: string | null
          emailed_at?: string | null
          emailed_to?: string | null
          id?: string
          invoice_number?: string
          issued_at?: string | null
          issued_by?: string | null
          line_items?: NonNullable<Json>
          partner_id?: string
          payment_method?: string
          period_end?: string
          period_start?: string
          recipient_snapshot?: Json | null
          sender_snapshot?: Json | null
          source_ref?: string
          status?: string
          tenant_id?: string
          vat_rate?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "partner_customer_invoices_cancels_invoice_id_fkey"
            columns: ["cancels_invoice_id"]
            isOneToOne: false
            referencedRelation: "partner_customer_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_customer_invoices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_customer_invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_discount_requests: {
        Row: {
          approved_module_codes: string[] | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          discount_type: string
          duration_months: number | null
          id: string
          module_codes: string[]
          partner_id: string
          reason: string | null
          requested_by: string
          status: string
          tenant_id: string | null
          valid_from: string
          value: number
        }
        ComputedFields: never
        Insert: {
          approved_module_codes?: string[] | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          discount_type: string
          duration_months?: number | null
          id?: string
          module_codes: string[]
          partner_id: string
          reason?: string | null
          requested_by: string
          status?: string
          tenant_id?: string | null
          valid_from: string
          value: number
        }
        Update: {
          approved_module_codes?: string[] | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          discount_type?: string
          duration_months?: number | null
          id?: string
          module_codes?: string[]
          partner_id?: string
          reason?: string | null
          requested_by?: string
          status?: string
          tenant_id?: string | null
          valid_from?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "partner_discount_requests_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_discount_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_invoice_counters: {
        Row: {
          last_number: number
          partner_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          last_number?: number
          partner_id: string
          year: number
        }
        Update: {
          last_number?: number
          partner_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "partner_invoice_counters_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_members: {
        Row: {
          can_create_tenant: boolean
          can_manage_branding: boolean
          can_manage_members: boolean
          can_manage_sales_catalog: boolean
          can_manage_tenants: boolean
          can_use_sales_scout: boolean
          can_view_billing: boolean
          can_view_reporting: boolean
          created_at: string
          id: string
          partner_id: string
          partner_role: Database["public"]["Enums"]["partner_member_role"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_create_tenant?: boolean
          can_manage_branding?: boolean
          can_manage_members?: boolean
          can_manage_sales_catalog?: boolean
          can_manage_tenants?: boolean
          can_use_sales_scout?: boolean
          can_view_billing?: boolean
          can_view_reporting?: boolean
          created_at?: string
          id?: string
          partner_id: string
          partner_role?: Database["public"]["Enums"]["partner_member_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          can_create_tenant?: boolean
          can_manage_branding?: boolean
          can_manage_members?: boolean
          can_manage_sales_catalog?: boolean
          can_manage_tenants?: boolean
          can_use_sales_scout?: boolean
          can_view_billing?: boolean
          can_view_reporting?: boolean
          created_at?: string
          id?: string
          partner_id?: string
          partner_role?: Database["public"]["Enums"]["partner_member_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_members_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_module_prices: {
        Row: {
          created_at: string
          id: string
          module_code: string
          partner_id: string
          sale_price_industry_monthly: number | null
          sale_price_monthly: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          module_code: string
          partner_id: string
          sale_price_industry_monthly?: number | null
          sale_price_monthly?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          module_code?: string
          partner_id?: string
          sale_price_industry_monthly?: number | null
          sale_price_monthly?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_module_prices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_modules: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          module_code: string
          partner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          module_code: string
          partner_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          module_code?: string
          partner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_modules_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_usage_notices: {
        Row: {
          created_at: string
          day: string
          id: string
          message: string
          partner_id: string
          read_at: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          id?: string
          message: string
          partner_id: string
          read_at?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          day?: string
          id?: string
          message?: string
          partner_id?: string
          read_at?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_usage_notices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_usage_notices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      partners: {
        Row: {
          accent_color: string | null
          ai_analysis_mode: string
          bank_name: string | null
          bic: string | null
          billing_address: NonNullable<Json>
          billing_mode: string
          brand_display_name: string | null
          commission_pct: number
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          custom_domain: string | null
          iban: string | null
          id: string
          is_active: boolean
          legal_name: string | null
          lexware_contact_id: string | null
          logo_url: string | null
          managing_director: string | null
          name: string
          notes: string | null
          primary_color: string | null
          secondary_color: string | null
          slug: string
          subdomain: string | null
          support_email: string | null
          tax_number: string | null
          trade_register: string | null
          updated_at: string
          vat_id: string | null
          website: string | null
          white_label_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          ai_analysis_mode?: string
          bank_name?: string | null
          bic?: string | null
          billing_address?: NonNullable<Json>
          billing_mode?: string
          brand_display_name?: string | null
          commission_pct?: number
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          custom_domain?: string | null
          iban?: string | null
          id?: string
          is_active?: boolean
          legal_name?: string | null
          lexware_contact_id?: string | null
          logo_url?: string | null
          managing_director?: string | null
          name: string
          notes?: string | null
          primary_color?: string | null
          secondary_color?: string | null
          slug: string
          subdomain?: string | null
          support_email?: string | null
          tax_number?: string | null
          trade_register?: string | null
          updated_at?: string
          vat_id?: string | null
          website?: string | null
          white_label_enabled?: boolean
        }
        Update: {
          accent_color?: string | null
          ai_analysis_mode?: string
          bank_name?: string | null
          bic?: string | null
          billing_address?: NonNullable<Json>
          billing_mode?: string
          brand_display_name?: string | null
          commission_pct?: number
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          custom_domain?: string | null
          iban?: string | null
          id?: string
          is_active?: boolean
          legal_name?: string | null
          lexware_contact_id?: string | null
          logo_url?: string | null
          managing_director?: string | null
          name?: string
          notes?: string | null
          primary_color?: string | null
          secondary_color?: string | null
          slug?: string
          subdomain?: string | null
          support_email?: string | null
          tax_number?: string | null
          trade_register?: string | null
          updated_at?: string
          vat_id?: string | null
          website?: string | null
          white_label_enabled?: boolean
        }
        Relationships: []
      }
      payment_events: {
        Row: {
          direction: Database["public"]["Enums"]["payment_event_direction"]
          event_type: string
          id: string
          payload: NonNullable<Json>
          provider_event_id: string | null
          provider_id: string | null
          received_at: string
          session_id: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          direction: Database["public"]["Enums"]["payment_event_direction"]
          event_type: string
          id?: string
          payload?: NonNullable<Json>
          provider_event_id?: string | null
          provider_id?: string | null
          received_at?: string
          session_id?: string | null
          tenant_id: string
        }
        Update: {
          direction?: Database["public"]["Enums"]["payment_event_direction"]
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          provider_event_id?: string | null
          provider_id?: string | null
          received_at?: string
          session_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "payment_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "adhoc_payment_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_providers: {
        Row: {
          base_url: string | null
          config: NonNullable<Json>
          country_code: string | null
          created_at: string
          credentials_secret_ref: string | null
          display_name: string
          environment: Database["public"]["Enums"]["payment_provider_env"]
          id: string
          is_active: boolean
          last_error: string | null
          last_verified_at: string | null
          party_id: string | null
          provider_type: Database["public"]["Enums"]["payment_provider_type"]
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_url?: string | null
          config?: NonNullable<Json>
          country_code?: string | null
          created_at?: string
          credentials_secret_ref?: string | null
          display_name: string
          environment?: Database["public"]["Enums"]["payment_provider_env"]
          id?: string
          is_active?: boolean
          last_error?: string | null
          last_verified_at?: string | null
          party_id?: string | null
          provider_type: Database["public"]["Enums"]["payment_provider_type"]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          base_url?: string | null
          config?: NonNullable<Json>
          country_code?: string | null
          created_at?: string
          credentials_secret_ref?: string | null
          display_name?: string
          environment?: Database["public"]["Enums"]["payment_provider_env"]
          id?: string
          is_active?: boolean
          last_error?: string | null
          last_verified_at?: string | null
          party_id?: string | null
          provider_type?: Database["public"]["Enums"]["payment_provider_type"]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_providers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_terminals: {
        Row: {
          brand_profile: NonNullable<Json>
          charge_point_id: string | null
          connector_id: number | null
          created_at: string
          firmware: string | null
          id: string
          last_seen_at: string | null
          location_id: string | null
          notes: string | null
          provider_id: string
          status: Database["public"]["Enums"]["payment_terminal_status"]
          tenant_id: string
          terminal_model: string | null
          terminal_serial: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_profile?: NonNullable<Json>
          charge_point_id?: string | null
          connector_id?: number | null
          created_at?: string
          firmware?: string | null
          id?: string
          last_seen_at?: string | null
          location_id?: string | null
          notes?: string | null
          provider_id: string
          status?: Database["public"]["Enums"]["payment_terminal_status"]
          tenant_id: string
          terminal_model?: string | null
          terminal_serial: string
          updated_at?: string
        }
        Update: {
          brand_profile?: NonNullable<Json>
          charge_point_id?: string | null
          connector_id?: number | null
          created_at?: string
          firmware?: string | null
          id?: string
          last_seen_at?: string | null
          location_id?: string | null
          notes?: string | null
          provider_id?: string
          status?: Database["public"]["Enums"]["payment_terminal_status"]
          tenant_id?: string
          terminal_model?: string | null
          terminal_serial?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_terminals_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_terminals_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_terminals_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "payment_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_terminals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      peak_shaving_configs: {
        Row: {
          active: boolean
          billing_cycle: string
          created_at: string
          hysteresis_pct: number
          id: string
          location_id: string
          mode: string
          network_tariff_eur_per_kw_year: number
          notes: string | null
          peak_limit_kw: number
          report_enabled: boolean
          report_recipients: string[]
          reserve_soc_pct: number
          storage_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          billing_cycle?: string
          created_at?: string
          hysteresis_pct?: number
          id?: string
          location_id: string
          mode?: string
          network_tariff_eur_per_kw_year?: number
          notes?: string | null
          peak_limit_kw: number
          report_enabled?: boolean
          report_recipients?: string[]
          reserve_soc_pct?: number
          storage_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          billing_cycle?: string
          created_at?: string
          hysteresis_pct?: number
          id?: string
          location_id?: string
          mode?: string
          network_tariff_eur_per_kw_year?: number
          notes?: string | null
          peak_limit_kw?: number
          report_enabled?: boolean
          report_recipients?: string[]
          reserve_soc_pct?: number
          storage_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "peak_shaving_configs_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peak_shaving_configs_storage_id_fkey"
            columns: ["storage_id"]
            isOneToOne: false
            referencedRelation: "energy_storages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peak_shaving_configs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      peak_shaving_dispatch_log: {
        Row: {
          action: string
          calendar_id: string | null
          config_id: string
          created_at: string
          error_message: string | null
          event_id: string | null
          gateway_command_id: string | null
          id: string
          metadata: NonNullable<Json>
          reason: string | null
          storage_id: string
          success: boolean | null
          target_power_kw: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          calendar_id?: string | null
          config_id: string
          created_at?: string
          error_message?: string | null
          event_id?: string | null
          gateway_command_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          reason?: string | null
          storage_id: string
          success?: boolean | null
          target_power_kw: number
          tenant_id: string
        }
        Update: {
          action?: string
          calendar_id?: string | null
          config_id?: string
          created_at?: string
          error_message?: string | null
          event_id?: string | null
          gateway_command_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          reason?: string | null
          storage_id?: string
          success?: boolean | null
          target_power_kw?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "peak_shaving_dispatch_log_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "peak_shaving_event_calendar"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peak_shaving_dispatch_log_config_id_fkey"
            columns: ["config_id"]
            isOneToOne: false
            referencedRelation: "peak_shaving_configs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peak_shaving_dispatch_log_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "peak_shaving_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peak_shaving_dispatch_log_gateway_command_id_fkey"
            columns: ["gateway_command_id"]
            isOneToOne: false
            referencedRelation: "gateway_commands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peak_shaving_dispatch_log_storage_id_fkey"
            columns: ["storage_id"]
            isOneToOne: false
            referencedRelation: "energy_storages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peak_shaving_dispatch_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      peak_shaving_event_calendar: {
        Row: {
          config_id: string
          created_at: string
          end_at: string
          event_name: string
          expected_peak_kw: number | null
          id: string
          notes: string | null
          pre_charge_completed_at: string | null
          pre_charge_lead_hours: number
          pre_charge_started_at: string | null
          pre_charge_target_soc_pct: number
          start_at: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config_id: string
          created_at?: string
          end_at: string
          event_name: string
          expected_peak_kw?: number | null
          id?: string
          notes?: string | null
          pre_charge_completed_at?: string | null
          pre_charge_lead_hours?: number
          pre_charge_started_at?: string | null
          pre_charge_target_soc_pct?: number
          start_at: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          config_id?: string
          created_at?: string
          end_at?: string
          event_name?: string
          expected_peak_kw?: number | null
          id?: string
          notes?: string | null
          pre_charge_completed_at?: string | null
          pre_charge_lead_hours?: number
          pre_charge_started_at?: string | null
          pre_charge_target_soc_pct?: number
          start_at?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "peak_shaving_event_calendar_config_id_fkey"
            columns: ["config_id"]
            isOneToOne: false
            referencedRelation: "peak_shaving_configs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peak_shaving_event_calendar_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      peak_shaving_events: {
        Row: {
          config_id: string
          created_at: string
          ended_at: string | null
          eur_saved: number
          id: string
          kwh_discharged: number
          metadata: NonNullable<Json>
          peak_kw_actual: number | null
          peak_kw_without_shaving: number | null
          started_at: string
          tenant_id: string
          trigger_reason: string | null
        }
        ComputedFields: never
        Insert: {
          config_id: string
          created_at?: string
          ended_at?: string | null
          eur_saved?: number
          id?: string
          kwh_discharged?: number
          metadata?: NonNullable<Json>
          peak_kw_actual?: number | null
          peak_kw_without_shaving?: number | null
          started_at?: string
          tenant_id: string
          trigger_reason?: string | null
        }
        Update: {
          config_id?: string
          created_at?: string
          ended_at?: string | null
          eur_saved?: number
          id?: string
          kwh_discharged?: number
          metadata?: NonNullable<Json>
          peak_kw_actual?: number | null
          peak_kw_without_shaving?: number | null
          started_at?: string
          tenant_id?: string
          trigger_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "peak_shaving_events_config_id_fkey"
            columns: ["config_id"]
            isOneToOne: false
            referencedRelation: "peak_shaving_configs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peak_shaving_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      peak_shaving_monthly_summary: {
        Row: {
          baseline_peak_kw: number
          config_id: string
          created_at: string
          event_count: number
          id: string
          max_peak_kw: number
          month: number
          tenant_id: string
          total_eur_saved: number
          total_kwh_discharged: number
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          baseline_peak_kw?: number
          config_id: string
          created_at?: string
          event_count?: number
          id?: string
          max_peak_kw?: number
          month: number
          tenant_id: string
          total_eur_saved?: number
          total_kwh_discharged?: number
          updated_at?: string
          year: number
        }
        Update: {
          baseline_peak_kw?: number
          config_id?: string
          created_at?: string
          event_count?: number
          id?: string
          max_peak_kw?: number
          month?: number
          tenant_id?: string
          total_eur_saved?: number
          total_kwh_discharged?: number
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "peak_shaving_monthly_summary_config_id_fkey"
            columns: ["config_id"]
            isOneToOne: false
            referencedRelation: "peak_shaving_configs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peak_shaving_monthly_summary_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_ocpp_commands: {
        Row: {
          charge_point_ocpp_id: string
          command: string
          created_at: string
          id: string
          payload: NonNullable<Json>
          processed_at: string | null
          result: Json | null
          scheduled_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          charge_point_ocpp_id: string
          command: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          result?: Json | null
          scheduled_at?: string | null
          status?: string
        }
        Update: {
          charge_point_ocpp_id?: string
          command?: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          result?: Json | null
          scheduled_at?: string | null
          status?: string
        }
        Relationships: []
      }
      permissions: {
        Row: {
          category: string
          code: string
          created_at: string
          description: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          code: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          category?: string
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      platform_metrics: {
        Row: {
          created_at: string
          dimension: string | null
          id: string
          metric_key: string
          metric_value: number
          recorded_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dimension?: string | null
          id?: string
          metric_key: string
          metric_value: number
          recorded_at?: string
        }
        Update: {
          created_at?: string
          dimension?: string | null
          id?: string
          metric_key?: string
          metric_value?: number
          recorded_at?: string
        }
        Relationships: []
      }
      platform_settings: {
        Row: {
          created_at: string
          id: string
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      platform_statistics: {
        Row: {
          created_at: string
          id: string
          metric_type: string
          recorded_at: string
          tenant_id: string | null
          value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          metric_type: string
          recorded_at?: string
          tenant_id?: string | null
          value?: number
        }
        Update: {
          created_at?: string
          id?: string
          metric_type?: string
          recorded_at?: string
          tenant_id?: string | null
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "platform_statistics_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ppa_consumption_meters: {
        Row: {
          contract_id: string
          created_at: string
          meter_id: string
          role: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          meter_id: string
          role?: string
          tenant_id: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          meter_id?: string
          role?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ppa_consumption_meters_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "ppa_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ppa_consumption_meters_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
        ]
      }
      ppa_contracts: {
        Row: {
          auto_renewal: boolean
          contract_end: string
          contract_start: string
          contracted_volume_kwh_pa: number | null
          created_at: string
          created_by: string | null
          energy_source: string
          goo_registry: string | null
          goo_required: boolean
          id: string
          mieterstrom_settings_id: string | null
          notes: string | null
          notice_period_days: number
          offtaker_market_id: string | null
          offtaker_name: string
          plant_capacity_kw: number | null
          plant_description: string | null
          plant_id: string | null
          ppa_type: string
          price_eur_per_kwh: number | null
          price_formula: Json | null
          price_model: string
          producer_market_id: string | null
          producer_name: string
          reference_number: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_renewal?: boolean
          contract_end: string
          contract_start: string
          contracted_volume_kwh_pa?: number | null
          created_at?: string
          created_by?: string | null
          energy_source?: string
          goo_registry?: string | null
          goo_required?: boolean
          id?: string
          mieterstrom_settings_id?: string | null
          notes?: string | null
          notice_period_days?: number
          offtaker_market_id?: string | null
          offtaker_name: string
          plant_capacity_kw?: number | null
          plant_description?: string | null
          plant_id?: string | null
          ppa_type: string
          price_eur_per_kwh?: number | null
          price_formula?: Json | null
          price_model: string
          producer_market_id?: string | null
          producer_name: string
          reference_number?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          auto_renewal?: boolean
          contract_end?: string
          contract_start?: string
          contracted_volume_kwh_pa?: number | null
          created_at?: string
          created_by?: string | null
          energy_source?: string
          goo_registry?: string | null
          goo_required?: boolean
          id?: string
          mieterstrom_settings_id?: string | null
          notes?: string | null
          notice_period_days?: number
          offtaker_market_id?: string | null
          offtaker_name?: string
          plant_capacity_kw?: number | null
          plant_description?: string | null
          plant_id?: string | null
          ppa_type?: string
          price_eur_per_kwh?: number | null
          price_formula?: Json | null
          price_model?: string
          producer_market_id?: string | null
          producer_name?: string
          reference_number?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ppa_contracts_mieterstrom_settings_id_fkey"
            columns: ["mieterstrom_settings_id"]
            isOneToOne: false
            referencedRelation: "tenant_electricity_settings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ppa_contracts_plant_id_fkey"
            columns: ["plant_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ppa_contracts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ppa_documents: {
        Row: {
          contract_id: string
          created_at: string
          doc_type: string
          file_hash: string | null
          file_size_bytes: number | null
          filename: string
          id: string
          mime_type: string | null
          storage_path: string
          tenant_id: string
          uploaded_by: string | null
          valid_from: string | null
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          doc_type: string
          file_hash?: string | null
          file_size_bytes?: number | null
          filename: string
          id?: string
          mime_type?: string | null
          storage_path: string
          tenant_id: string
          uploaded_by?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          contract_id?: string
          created_at?: string
          doc_type?: string
          file_hash?: string | null
          file_size_bytes?: number | null
          filename?: string
          id?: string
          mime_type?: string | null
          storage_path?: string
          tenant_id?: string
          uploaded_by?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ppa_documents_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "ppa_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      ppa_goo_certificates: {
        Row: {
          certificate_number: string
          contract_id: string
          counterparty: string | null
          created_at: string
          energy_source: string
          generation_period_end: string
          generation_period_start: string
          id: string
          issued_at: string | null
          notes: string | null
          redeemed_at: string | null
          registry: string
          status: string
          tenant_id: string
          transferred_at: string | null
          updated_at: string
          volume_kwh: number
        }
        ComputedFields: never
        Insert: {
          certificate_number: string
          contract_id: string
          counterparty?: string | null
          created_at?: string
          energy_source?: string
          generation_period_end: string
          generation_period_start: string
          id?: string
          issued_at?: string | null
          notes?: string | null
          redeemed_at?: string | null
          registry?: string
          status?: string
          tenant_id: string
          transferred_at?: string | null
          updated_at?: string
          volume_kwh: number
        }
        Update: {
          certificate_number?: string
          contract_id?: string
          counterparty?: string | null
          created_at?: string
          energy_source?: string
          generation_period_end?: string
          generation_period_start?: string
          id?: string
          issued_at?: string | null
          notes?: string | null
          redeemed_at?: string | null
          registry?: string
          status?: string
          tenant_id?: string
          transferred_at?: string | null
          updated_at?: string
          volume_kwh?: number
        }
        Relationships: [
          {
            foreignKeyName: "ppa_goo_certificates_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "ppa_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      ppa_offsite_config: {
        Row: {
          balancing_group_id: string | null
          balancing_responsible_party: string | null
          contract_id: string
          created_at: string
          delivery_type: string
          id: string
          imbalance_responsibility: string
          intermediary_market_id: string | null
          intermediary_name: string | null
          mscons_receiver_id: string | null
          mscons_sender_id: string | null
          plant_grid_level: string | null
          plant_location: string | null
          plant_tso_area: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balancing_group_id?: string | null
          balancing_responsible_party?: string | null
          contract_id: string
          created_at?: string
          delivery_type: string
          id?: string
          imbalance_responsibility?: string
          intermediary_market_id?: string | null
          intermediary_name?: string | null
          mscons_receiver_id?: string | null
          mscons_sender_id?: string | null
          plant_grid_level?: string | null
          plant_location?: string | null
          plant_tso_area?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          balancing_group_id?: string | null
          balancing_responsible_party?: string | null
          contract_id?: string
          created_at?: string
          delivery_type?: string
          id?: string
          imbalance_responsibility?: string
          intermediary_market_id?: string | null
          intermediary_name?: string | null
          mscons_receiver_id?: string | null
          mscons_sender_id?: string | null
          plant_grid_level?: string | null
          plant_location?: string | null
          plant_tso_area?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ppa_offsite_config_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: true
            referencedRelation: "ppa_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      ppa_onsite_config: {
        Row: {
          building_id: string | null
          contract_id: string
          created_at: string
          generation_meter_id: string | null
          id: string
          self_consumption_target_pct: number | null
          supply_model: string
          surplus_community_id: string | null
          surplus_handling: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          building_id?: string | null
          contract_id: string
          created_at?: string
          generation_meter_id?: string | null
          id?: string
          self_consumption_target_pct?: number | null
          supply_model: string
          surplus_community_id?: string | null
          surplus_handling?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          building_id?: string | null
          contract_id?: string
          created_at?: string
          generation_meter_id?: string | null
          id?: string
          self_consumption_target_pct?: number | null
          supply_model?: string
          surplus_community_id?: string | null
          surplus_handling?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ppa_onsite_config_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ppa_onsite_config_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: true
            referencedRelation: "ppa_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ppa_onsite_config_generation_meter_id_fkey"
            columns: ["generation_meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ppa_onsite_config_surplus_community_id_fkey"
            columns: ["surplus_community_id"]
            isOneToOne: false
            referencedRelation: "energy_communities"
            referencedColumns: ["id"]
          },
        ]
      }
      ppa_settlement_periods: {
        Row: {
          actual_consumed_kwh: number | null
          actual_produced_kwh: number | null
          applicable_price_eur_per_kwh: number | null
          contract_id: string
          contracted_kwh: number | null
          created_at: string
          data_source: string
          deviation_kwh: number | null
          id: string
          notes: string | null
          period_end: string
          period_start: string
          settlement_amount_eur: number | null
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actual_consumed_kwh?: number | null
          actual_produced_kwh?: number | null
          applicable_price_eur_per_kwh?: number | null
          contract_id: string
          contracted_kwh?: number | null
          created_at?: string
          data_source?: string
          deviation_kwh?: never
          id?: string
          notes?: string | null
          period_end: string
          period_start: string
          settlement_amount_eur?: number | null
          status?: string
          tenant_id: string
        }
        Update: {
          actual_consumed_kwh?: number | null
          actual_produced_kwh?: number | null
          applicable_price_eur_per_kwh?: number | null
          contract_id?: string
          contracted_kwh?: number | null
          created_at?: string
          data_source?: string
          deviation_kwh?: never
          id?: string
          notes?: string | null
          period_end?: string
          period_start?: string
          settlement_amount_eur?: number | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ppa_settlement_periods_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "ppa_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      ppa_settlements: {
        Row: {
          applied_avg_price_eur_kwh: number | null
          avg_spot_price_eur_kwh: number | null
          breakdown: Json | null
          computed_at: string
          consumed_kwh: number
          contract_id: string
          created_at: string
          currency: string
          delivered_kwh: number
          error: string | null
          id: string
          period_end: string
          period_start: string
          status: string
          tenant_id: string
          total_amount_eur: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applied_avg_price_eur_kwh?: number | null
          avg_spot_price_eur_kwh?: number | null
          breakdown?: Json | null
          computed_at?: string
          consumed_kwh?: number
          contract_id: string
          created_at?: string
          currency?: string
          delivered_kwh?: number
          error?: string | null
          id?: string
          period_end: string
          period_start: string
          status?: string
          tenant_id: string
          total_amount_eur?: number
          updated_at?: string
        }
        Update: {
          applied_avg_price_eur_kwh?: number | null
          avg_spot_price_eur_kwh?: number | null
          breakdown?: Json | null
          computed_at?: string
          consumed_kwh?: number
          contract_id?: string
          created_at?: string
          currency?: string
          delivered_kwh?: number
          error?: string | null
          id?: string
          period_end?: string
          period_start?: string
          status?: string
          tenant_id?: string
          total_amount_eur?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ppa_settlements_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "ppa_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      ppa_status_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          contract_id: string
          id: string
          new_status: string
          old_status: string | null
          reason: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          contract_id: string
          id?: string
          new_status: string
          old_status?: string | null
          reason?: string | null
          tenant_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          contract_id?: string
          id?: string
          new_status?: string
          old_status?: string | null
          reason?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ppa_status_history_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "ppa_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_package_modules: {
        Row: {
          module_code: string
          package_code: string
        }
        ComputedFields: never
        Insert: {
          module_code: string
          package_code: string
        }
        Update: {
          module_code?: string
          package_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "pricing_package_modules_package_code_fkey"
            columns: ["package_code"]
            isOneToOne: false
            referencedRelation: "pricing_packages"
            referencedColumns: ["code"]
          },
        ]
      }
      pricing_packages: {
        Row: {
          active: boolean
          always_active: boolean
          code: string
          description: string | null
          ek: number
          name: string
          partner_unlock_fee: number
          requires_any_other: boolean
          requires_package: string | null
          sort: number
          updated_at: string
          uvp: number
          valid_from: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          always_active?: boolean
          code: string
          description?: string | null
          ek?: number
          name: string
          partner_unlock_fee?: number
          requires_any_other?: boolean
          requires_package?: string | null
          sort?: number
          updated_at?: string
          uvp?: number
          valid_from?: string
        }
        Update: {
          active?: boolean
          always_active?: boolean
          code?: string
          description?: string | null
          ek?: number
          name?: string
          partner_unlock_fee?: number
          requires_any_other?: boolean
          requires_package?: string | null
          sort?: number
          updated_at?: string
          uvp?: number
          valid_from?: string
        }
        Relationships: []
      }
      pricing_price_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          code: string
          field: string
          id: string
          new_value: number | null
          old_value: number | null
          table_name: string
          valid_from: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          code: string
          field: string
          id?: string
          new_value?: number | null
          old_value?: number | null
          table_name: string
          valid_from: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          code?: string
          field?: string
          id?: string
          new_value?: number | null
          old_value?: number | null
          table_name?: string
          valid_from?: string
        }
        Relationships: []
      }
      pricing_unit_prices: {
        Row: {
          code: string
          ek: number
          name: string
          new_sale_uvp: number | null
          partner_available: boolean
          unit: string
          updated_at: string
          uvp: number
          valid_from: string
        }
        ComputedFields: never
        Insert: {
          code: string
          ek?: number
          name: string
          new_sale_uvp?: number | null
          partner_available?: boolean
          unit: string
          updated_at?: string
          uvp?: number
          valid_from?: string
        }
        Update: {
          code?: string
          ek?: number
          name?: string
          new_sale_uvp?: number | null
          partner_available?: boolean
          unit?: string
          updated_at?: string
          uvp?: number
          valid_from?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          company_name: string | null
          contact_person: string | null
          created_at: string
          custom_role_id: string | null
          email: string | null
          id: string
          is_blocked: boolean
          tenant_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_name?: string | null
          contact_person?: string | null
          created_at?: string
          custom_role_id?: string | null
          email?: string | null
          id?: string
          is_blocked?: boolean
          tenant_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          company_name?: string | null
          contact_person?: string | null
          created_at?: string
          custom_role_id?: string | null
          email?: string | null
          id?: string
          is_blocked?: boolean
          tenant_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_custom_role_id_fkey"
            columns: ["custom_role_id"]
            isOneToOne: false
            referencedRelation: "custom_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      public_charge_status_links: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          tenant_id: string
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          tenant_id: string
          token: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          tenant_id?: string
          token?: string
          updated_at?: string
        }
        Relationships: []
      }
      pv_actual_hourly: {
        Row: {
          actual_kwh: number
          coverage_minutes: number
          created_at: string
          hour_start: string
          id: string
          location_id: string
          meter_id: string | null
          sample_count: number
          source: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_kwh?: number
          coverage_minutes?: number
          created_at?: string
          hour_start: string
          id?: string
          location_id: string
          meter_id?: string | null
          sample_count?: number
          source?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          actual_kwh?: number
          coverage_minutes?: number
          created_at?: string
          hour_start?: string
          id?: string
          location_id?: string
          meter_id?: string | null
          sample_count?: number
          source?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pv_actual_hourly_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pv_actual_hourly_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pv_actual_hourly_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pv_forecast_hourly: {
        Row: {
          ai_adjusted_kwh: number | null
          cell_temp_c: number | null
          cloud_cover_pct: number
          corrected_ai_adjusted_kwh: number | null
          corrected_estimated_kwh: number | null
          created_at: string
          dhi_w_m2: number | null
          dni_w_m2: number | null
          estimated_kwh: number
          forecast_date: string
          hour_timestamp: string
          id: string
          legacy_ai_adjusted_kwh: number | null
          legacy_estimated_kwh: number | null
          legacy_poa_w_m2: number | null
          location_id: string
          peak_power_kwp: number
          poa_w_m2: number | null
          radiation_w_m2: number
          temperature_2m: number | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          ai_adjusted_kwh?: number | null
          cell_temp_c?: number | null
          cloud_cover_pct?: number
          corrected_ai_adjusted_kwh?: number | null
          corrected_estimated_kwh?: number | null
          created_at?: string
          dhi_w_m2?: number | null
          dni_w_m2?: number | null
          estimated_kwh?: number
          forecast_date: string
          hour_timestamp: string
          id?: string
          legacy_ai_adjusted_kwh?: number | null
          legacy_estimated_kwh?: number | null
          legacy_poa_w_m2?: number | null
          location_id: string
          peak_power_kwp?: number
          poa_w_m2?: number | null
          radiation_w_m2?: number
          temperature_2m?: number | null
          tenant_id: string
        }
        Update: {
          ai_adjusted_kwh?: number | null
          cell_temp_c?: number | null
          cloud_cover_pct?: number
          corrected_ai_adjusted_kwh?: number | null
          corrected_estimated_kwh?: number | null
          created_at?: string
          dhi_w_m2?: number | null
          dni_w_m2?: number | null
          estimated_kwh?: number
          forecast_date?: string
          hour_timestamp?: string
          id?: string
          legacy_ai_adjusted_kwh?: number | null
          legacy_estimated_kwh?: number | null
          legacy_poa_w_m2?: number | null
          location_id?: string
          peak_power_kwp?: number
          poa_w_m2?: number | null
          radiation_w_m2?: number
          temperature_2m?: number | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pv_forecast_hourly_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pv_forecast_hourly_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pv_forecast_settings: {
        Row: {
          azimuth_deg: number | null
          created_at: string
          id: string
          is_active: boolean | null
          location_id: string
          name: string
          peak_power_kwp: number
          performance_ratio: number
          pv_meter_id: string | null
          recalibration_baseline_started_at: string | null
          recalibration_locked: boolean
          recalibration_locked_until: string | null
          tenant_id: string
          tilt_deg: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          azimuth_deg?: number | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          location_id: string
          name?: string
          peak_power_kwp?: number
          performance_ratio?: number
          pv_meter_id?: string | null
          recalibration_baseline_started_at?: string | null
          recalibration_locked?: boolean
          recalibration_locked_until?: string | null
          tenant_id: string
          tilt_deg?: number | null
          updated_at?: string
        }
        Update: {
          azimuth_deg?: number | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          location_id?: string
          name?: string
          peak_power_kwp?: number
          performance_ratio?: number
          pv_meter_id?: string | null
          recalibration_baseline_started_at?: string | null
          recalibration_locked?: boolean
          recalibration_locked_until?: string | null
          tenant_id?: string
          tilt_deg?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pv_forecast_settings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pv_forecast_settings_pv_meter_id_fkey"
            columns: ["pv_meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pv_forecast_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      report_schedules: {
        Row: {
          created_at: string
          created_by: string
          energy_types: string[]
          format: string
          frequency: string
          id: string
          is_active: boolean
          last_sent_at: string | null
          location_ids: string[]
          name: string
          next_run_at: string | null
          recipients: string[]
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          energy_types?: string[]
          format?: string
          frequency?: string
          id?: string
          is_active?: boolean
          last_sent_at?: string | null
          location_ids?: string[]
          name: string
          next_run_at?: string | null
          recipients?: string[]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          energy_types?: string[]
          format?: string
          frequency?: string
          id?: string
          is_active?: boolean
          last_sent_at?: string | null
          location_ids?: string[]
          name?: string
          next_run_at?: string | null
          recipients?: string[]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_schedules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      roadmap_item_history: {
        Row: {
          changed_by: string | null
          created_at: string
          field: string
          id: string
          item_id: string
          new_value: string | null
          old_value: string | null
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          field: string
          id?: string
          item_id: string
          new_value?: string | null
          old_value?: string | null
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          field?: string
          id?: string
          item_id?: string
          new_value?: string | null
          old_value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "roadmap_item_history_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "roadmap_items"
            referencedColumns: ["id"]
          },
        ]
      }
      roadmap_items: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          effort: number
          id: string
          impact: number
          owner: string | null
          plan_ref: string | null
          rank: number
          risk: number
          status: string
          tenant_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          effort?: number
          id?: string
          impact?: number
          owner?: string | null
          plan_ref?: string | null
          rank?: number
          risk?: number
          status?: string
          tenant_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          effort?: number
          id?: string
          impact?: number
          owner?: string | null
          plan_ref?: string | null
          rank?: number
          risk?: number
          status?: string
          tenant_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roadmap_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      roaming_partners: {
        Row: {
          country_code: string | null
          created_at: string
          endpoint_url: string | null
          id: string
          last_sync_at: string | null
          name: string
          notes: string | null
          party_id: string | null
          protocol: string
          role: string
          status: string
          tenant_id: string
          token: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country_code?: string | null
          created_at?: string
          endpoint_url?: string | null
          id?: string
          last_sync_at?: string | null
          name: string
          notes?: string | null
          party_id?: string | null
          protocol?: string
          role?: string
          status?: string
          tenant_id: string
          token?: string | null
          updated_at?: string
        }
        Update: {
          country_code?: string | null
          created_at?: string
          endpoint_url?: string | null
          id?: string
          last_sync_at?: string | null
          name?: string
          notes?: string | null
          party_id?: string | null
          protocol?: string
          role?: string
          status?: string
          tenant_id?: string
          token?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roaming_partners_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      roaming_sessions: {
        Row: {
          charge_point_id: string | null
          cost_amount: number | null
          created_at: string
          currency: string | null
          direction: string
          ended_at: string | null
          energy_kwh: number | null
          external_session_id: string | null
          external_user_ref: string | null
          id: string
          partner_id: string | null
          started_at: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          charge_point_id?: string | null
          cost_amount?: number | null
          created_at?: string
          currency?: string | null
          direction: string
          ended_at?: string | null
          energy_kwh?: number | null
          external_session_id?: string | null
          external_user_ref?: string | null
          id?: string
          partner_id?: string | null
          started_at?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          charge_point_id?: string | null
          cost_amount?: number | null
          created_at?: string
          currency?: string | null
          direction?: string
          ended_at?: string | null
          energy_kwh?: number | null
          external_session_id?: string | null
          external_user_ref?: string | null
          id?: string
          partner_id?: string | null
          started_at?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roaming_sessions_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roaming_sessions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "roaming_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roaming_sessions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      roaming_settings: {
        Row: {
          country_code: string | null
          created_at: string
          default_guest_tariff_id: string | null
          enabled: boolean
          id: string
          notes: string | null
          our_token: string | null
          party_id: string | null
          protocol: string
          role: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country_code?: string | null
          created_at?: string
          default_guest_tariff_id?: string | null
          enabled?: boolean
          id?: string
          notes?: string | null
          our_token?: string | null
          party_id?: string | null
          protocol?: string
          role?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          country_code?: string | null
          created_at?: string
          default_guest_tariff_id?: string | null
          enabled?: boolean
          id?: string
          notes?: string | null
          our_token?: string | null
          party_id?: string | null
          protocol?: string
          role?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roaming_settings_default_guest_tariff_id_fkey"
            columns: ["default_guest_tariff_id"]
            isOneToOne: false
            referencedRelation: "charging_tariffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roaming_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          id: string
          permission_id: string
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          permission_id: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          created_at?: string
          id?: string
          permission_id?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_distributions: {
        Row: {
          created_at: string
          foto_url: string | null
          id: string
          ki_analyse: Json | null
          name: string
          notizen: string | null
          parent_id: string | null
          project_id: string
          standort: string | null
          typ: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          foto_url?: string | null
          id?: string
          ki_analyse?: Json | null
          name: string
          notizen?: string | null
          parent_id?: string | null
          project_id: string
          standort?: string | null
          typ?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          foto_url?: string | null
          id?: string
          ki_analyse?: Json | null
          name?: string
          notizen?: string | null
          parent_id?: string | null
          project_id?: string
          standort?: string | null
          typ?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_distributions_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "sales_distributions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_distributions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "sales_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_floors: {
        Row: {
          area_sqm: number | null
          created_at: string
          description: string | null
          floor_number: number
          id: string
          name: string
          sales_location_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_sqm?: number | null
          created_at?: string
          description?: string | null
          floor_number?: number
          id?: string
          name: string
          sales_location_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          area_sqm?: number | null
          created_at?: string
          description?: string | null
          floor_number?: number
          id?: string
          name?: string
          sales_location_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_floors_sales_location_id_fkey"
            columns: ["sales_location_id"]
            isOneToOne: false
            referencedRelation: "sales_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_location_energy_sources: {
        Row: {
          created_at: string
          custom_name: string | null
          energy_type: string
          id: string
          sales_location_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_name?: string | null
          energy_type: string
          id?: string
          sales_location_id: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          custom_name?: string | null
          energy_type?: string
          id?: string
          sales_location_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_location_energy_sources_sales_location_id_fkey"
            columns: ["sales_location_id"]
            isOneToOne: false
            referencedRelation: "sales_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_locations: {
        Row: {
          adresse: string | null
          construction_year: number | null
          created_at: string
          federal_state: string | null
          grid_limit_kw: number | null
          heating_type: string | null
          hot_water_energy_type: string | null
          id: string
          is_main: boolean
          name: string
          net_floor_area: number | null
          notizen: string | null
          project_id: string
          renovation_year: number | null
          sort_order: number
          updated_at: string
          usage_type: string | null
        }
        ComputedFields: never
        Insert: {
          adresse?: string | null
          construction_year?: number | null
          created_at?: string
          federal_state?: string | null
          grid_limit_kw?: number | null
          heating_type?: string | null
          hot_water_energy_type?: string | null
          id?: string
          is_main?: boolean
          name: string
          net_floor_area?: number | null
          notizen?: string | null
          project_id: string
          renovation_year?: number | null
          sort_order?: number
          updated_at?: string
          usage_type?: string | null
        }
        Update: {
          adresse?: string | null
          construction_year?: number | null
          created_at?: string
          federal_state?: string | null
          grid_limit_kw?: number | null
          heating_type?: string | null
          hot_water_energy_type?: string | null
          id?: string
          is_main?: boolean
          name?: string
          net_floor_area?: number | null
          notizen?: string | null
          project_id?: string
          renovation_year?: number | null
          sort_order?: number
          updated_at?: string
          usage_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_locations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "sales_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_measurement_points: {
        Row: {
          anwendungsfall: string | null
          bestand: boolean
          bestand_geraet: string | null
          bezeichnung: string
          created_at: string
          distribution_id: string
          energieart: string
          foto_url: string | null
          hinweise: string | null
          id: string
          montage: string | null
          phasen: number
          spannung_v: number | null
          strombereich_a: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anwendungsfall?: string | null
          bestand?: boolean
          bestand_geraet?: string | null
          bezeichnung: string
          created_at?: string
          distribution_id: string
          energieart?: string
          foto_url?: string | null
          hinweise?: string | null
          id?: string
          montage?: string | null
          phasen?: number
          spannung_v?: number | null
          strombereich_a?: number | null
          updated_at?: string
        }
        Update: {
          anwendungsfall?: string | null
          bestand?: boolean
          bestand_geraet?: string | null
          bezeichnung?: string
          created_at?: string
          distribution_id?: string
          energieart?: string
          foto_url?: string | null
          hinweise?: string | null
          id?: string
          montage?: string | null
          phasen?: number
          spannung_v?: number | null
          strombereich_a?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_measurement_points_distribution_id_fkey"
            columns: ["distribution_id"]
            isOneToOne: false
            referencedRelation: "sales_distributions"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_project_attachments: {
        Row: {
          content_type: string | null
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          kategorie: string
          notiz: string | null
          partner_id: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          content_type?: string | null
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          kategorie?: string
          notiz?: string | null
          partner_id: string
          project_id: string
        }
        Update: {
          content_type?: string | null
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          kategorie?: string
          notiz?: string | null
          partner_id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_project_attachments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "sales_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_projects: {
        Row: {
          accepted_at: string | null
          adresse: string | null
          converted_tenant_id: string | null
          created_at: string
          id: string
          kontakt_email: string | null
          kontakt_name: string | null
          kontakt_telefon: string | null
          kunde_name: string
          kunde_typ: string
          notizen: string | null
          partner_id: string
          partner_org_id: string | null
          public_token: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          adresse?: string | null
          converted_tenant_id?: string | null
          created_at?: string
          id?: string
          kontakt_email?: string | null
          kontakt_name?: string | null
          kontakt_telefon?: string | null
          kunde_name: string
          kunde_typ?: string
          notizen?: string | null
          partner_id: string
          partner_org_id?: string | null
          public_token?: string
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          adresse?: string | null
          converted_tenant_id?: string | null
          created_at?: string
          id?: string
          kontakt_email?: string | null
          kontakt_name?: string | null
          kontakt_telefon?: string | null
          kunde_name?: string
          kunde_typ?: string
          notizen?: string | null
          partner_id?: string
          partner_org_id?: string | null
          public_token?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_projects_converted_tenant_id_fkey"
            columns: ["converted_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_projects_partner_org_id_fkey"
            columns: ["partner_org_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_quote_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          ip_address: string | null
          metadata: Json | null
          quote_id: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          quote_id: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          quote_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_quote_events_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "sales_quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_quote_modules: {
        Row: {
          created_at: string
          id: string
          module_code: string
          preis_monatlich: number
          quote_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          module_code: string
          preis_monatlich?: number
          quote_id: string
        }
        Update: {
          created_at?: string
          id?: string
          module_code?: string
          preis_monatlich?: number
          quote_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_quote_modules_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "sales_quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_quotes: {
        Row: {
          created_at: string
          geraete_summe: number
          id: string
          installation_summe: number
          modul_summe_monatlich: number
          pdf_storage_path: string | null
          project_id: string
          public_token: string | null
          rejected_at: string | null
          rejection_reason: string | null
          signature_data: Json | null
          signed_at: string | null
          signer_email: string | null
          signer_ip: string | null
          signer_name: string | null
          signer_user_agent: string | null
          status: string
          total_einmalig: number
          updated_at: string
          version: number
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          geraete_summe?: number
          id?: string
          installation_summe?: number
          modul_summe_monatlich?: number
          pdf_storage_path?: string | null
          project_id: string
          public_token?: string | null
          rejected_at?: string | null
          rejection_reason?: string | null
          signature_data?: Json | null
          signed_at?: string | null
          signer_email?: string | null
          signer_ip?: string | null
          signer_name?: string | null
          signer_user_agent?: string | null
          status?: string
          total_einmalig?: number
          updated_at?: string
          version?: number
          viewed_at?: string | null
        }
        Update: {
          created_at?: string
          geraete_summe?: number
          id?: string
          installation_summe?: number
          modul_summe_monatlich?: number
          pdf_storage_path?: string | null
          project_id?: string
          public_token?: string | null
          rejected_at?: string | null
          rejection_reason?: string | null
          signature_data?: Json | null
          signed_at?: string | null
          signer_email?: string | null
          signer_ip?: string | null
          signer_name?: string | null
          signer_user_agent?: string | null
          status?: string
          total_einmalig?: number
          updated_at?: string
          version?: number
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_quotes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "sales_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_recommended_devices: {
        Row: {
          begruendung: string | null
          created_at: string
          device_catalog_id: string
          distribution_id: string | null
          geraete_klasse: string | null
          id: string
          ist_alternativ: boolean
          measurement_point_id: string | null
          menge: number
          parent_recommendation_id: string | null
          partner_override: boolean
          scope: string
          source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          begruendung?: string | null
          created_at?: string
          device_catalog_id: string
          distribution_id?: string | null
          geraete_klasse?: string | null
          id?: string
          ist_alternativ?: boolean
          measurement_point_id?: string | null
          menge?: number
          parent_recommendation_id?: string | null
          partner_override?: boolean
          scope?: string
          source?: string
          updated_at?: string
        }
        Update: {
          begruendung?: string | null
          created_at?: string
          device_catalog_id?: string
          distribution_id?: string | null
          geraete_klasse?: string | null
          id?: string
          ist_alternativ?: boolean
          measurement_point_id?: string | null
          menge?: number
          parent_recommendation_id?: string | null
          partner_override?: boolean
          scope?: string
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_recommended_devices_device_catalog_id_fkey"
            columns: ["device_catalog_id"]
            isOneToOne: false
            referencedRelation: "device_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_recommended_devices_distribution_id_fkey"
            columns: ["distribution_id"]
            isOneToOne: false
            referencedRelation: "sales_distributions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_recommended_devices_measurement_point_id_fkey"
            columns: ["measurement_point_id"]
            isOneToOne: false
            referencedRelation: "sales_measurement_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_recommended_devices_parent_recommendation_id_fkey"
            columns: ["parent_recommendation_id"]
            isOneToOne: false
            referencedRelation: "sales_recommended_devices"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_rooms: {
        Row: {
          created_at: string
          depth: number | null
          id: string
          name: string
          sales_floor_id: string
          sort_order: number
          updated_at: string
          wall_height: number | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          depth?: number | null
          id?: string
          name: string
          sales_floor_id: string
          sort_order?: number
          updated_at?: string
          wall_height?: number | null
          width?: number | null
        }
        Update: {
          created_at?: string
          depth?: number | null
          id?: string
          name?: string
          sales_floor_id?: string
          sort_order?: number
          updated_at?: string
          wall_height?: number | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_rooms_sales_floor_id_fkey"
            columns: ["sales_floor_id"]
            isOneToOne: false
            referencedRelation: "sales_floors"
            referencedColumns: ["id"]
          },
        ]
      }
      sensor_readings_5min: {
        Row: {
          bucket: string
          created_at: string
          id: string
          meter_id: string
          sample_count: number
          tenant_id: string
          unit: string | null
          updated_at: string
          value_avg: number
          value_last: number
          value_max: number
          value_min: number
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          id?: string
          meter_id: string
          sample_count?: number
          tenant_id: string
          unit?: string | null
          updated_at?: string
          value_avg: number
          value_last: number
          value_max: number
          value_min: number
        }
        Update: {
          bucket?: string
          created_at?: string
          id?: string
          meter_id?: string
          sample_count?: number
          tenant_id?: string
          unit?: string | null
          updated_at?: string
          value_avg?: number
          value_last?: number
          value_max?: number
          value_min?: number
        }
        Relationships: [
          {
            foreignKeyName: "sensor_readings_5min_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
        ]
      }
      sensor_readings_daily: {
        Row: {
          bucket: string
          id: string
          meter_id: string
          sample_count: number
          tenant_id: string
          unit: string | null
          updated_at: string
          value_last: number
          value_max: number
          value_min: number
          value_twavg: number
        }
        ComputedFields: never
        Insert: {
          bucket: string
          id?: string
          meter_id: string
          sample_count?: number
          tenant_id: string
          unit?: string | null
          updated_at?: string
          value_last: number
          value_max: number
          value_min: number
          value_twavg: number
        }
        Update: {
          bucket?: string
          id?: string
          meter_id?: string
          sample_count?: number
          tenant_id?: string
          unit?: string | null
          updated_at?: string
          value_last?: number
          value_max?: number
          value_min?: number
          value_twavg?: number
        }
        Relationships: []
      }
      sensor_readings_hourly: {
        Row: {
          bucket: string
          id: string
          meter_id: string
          sample_count: number
          tenant_id: string
          unit: string | null
          updated_at: string
          value_last: number
          value_max: number
          value_min: number
          value_twavg: number
        }
        ComputedFields: never
        Insert: {
          bucket: string
          id?: string
          meter_id: string
          sample_count?: number
          tenant_id: string
          unit?: string | null
          updated_at?: string
          value_last: number
          value_max: number
          value_min: number
          value_twavg: number
        }
        Update: {
          bucket?: string
          id?: string
          meter_id?: string
          sample_count?: number
          tenant_id?: string
          unit?: string | null
          updated_at?: string
          value_last?: number
          value_max?: number
          value_min?: number
          value_twavg?: number
        }
        Relationships: []
      }
      sensor_readings_monthly: {
        Row: {
          bucket: string
          id: string
          meter_id: string
          sample_count: number
          tenant_id: string
          unit: string | null
          updated_at: string
          value_last: number
          value_max: number
          value_min: number
          value_twavg: number
        }
        ComputedFields: never
        Insert: {
          bucket: string
          id?: string
          meter_id: string
          sample_count?: number
          tenant_id: string
          unit?: string | null
          updated_at?: string
          value_last: number
          value_max: number
          value_min: number
          value_twavg: number
        }
        Update: {
          bucket?: string
          id?: string
          meter_id?: string
          sample_count?: number
          tenant_id?: string
          unit?: string | null
          updated_at?: string
          value_last?: number
          value_max?: number
          value_min?: number
          value_twavg?: number
        }
        Relationships: []
      }
      sensor_readings_raw: {
        Row: {
          created_at: string
          id: string
          meter_id: string
          recorded_at: string
          sensor_uuid: string | null
          tenant_id: string
          unit: string | null
          value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          meter_id: string
          recorded_at?: string
          sensor_uuid?: string | null
          tenant_id: string
          unit?: string | null
          value: number
        }
        Update: {
          created_at?: string
          id?: string
          meter_id?: string
          recorded_at?: string
          sensor_uuid?: string | null
          tenant_id?: string
          unit?: string | null
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "sensor_readings_raw_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
        ]
      }
      simulation_meter_state: {
        Row: {
          current_value: number
          meter_id: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          current_value?: number
          meter_id: string
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          current_value?: number
          meter_id?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "simulation_meter_state_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: true
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "simulation_meter_state_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      simulator_instances: {
        Row: {
          charge_point_id: string | null
          created_at: string
          created_by: string | null
          external_id: string | null
          id: string
          id_tag: string | null
          last_error: string | null
          model: string
          ocpp_id: string
          power_kw: number
          protocol: string
          server_host: string
          started_at: string
          status: string
          stopped_at: string | null
          tenant_id: string
          updated_at: string
          vendor: string
        }
        ComputedFields: never
        Insert: {
          charge_point_id?: string | null
          created_at?: string
          created_by?: string | null
          external_id?: string | null
          id?: string
          id_tag?: string | null
          last_error?: string | null
          model?: string
          ocpp_id: string
          power_kw?: number
          protocol?: string
          server_host?: string
          started_at?: string
          status?: string
          stopped_at?: string | null
          tenant_id: string
          updated_at?: string
          vendor?: string
        }
        Update: {
          charge_point_id?: string | null
          created_at?: string
          created_by?: string | null
          external_id?: string | null
          id?: string
          id_tag?: string | null
          last_error?: string | null
          model?: string
          ocpp_id?: string
          power_kw?: number
          protocol?: string
          server_host?: string
          started_at?: string
          status?: string
          stopped_at?: string | null
          tenant_id?: string
          updated_at?: string
          vendor?: string
        }
        Relationships: [
          {
            foreignKeyName: "simulator_instances_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "simulator_instances_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      smart_meter_consents: {
        Row: {
          consent_scope: string
          consent_text_version: string | null
          created_at: string
          granted_at: string
          granted_by: string | null
          granted_by_email: string | null
          id: string
          location_id: string | null
          meta: NonNullable<Json>
          meter_id: string | null
          revoke_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          consent_scope: string
          consent_text_version?: string | null
          created_at?: string
          granted_at?: string
          granted_by?: string | null
          granted_by_email?: string | null
          id?: string
          location_id?: string | null
          meta?: NonNullable<Json>
          meter_id?: string | null
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          consent_scope?: string
          consent_text_version?: string | null
          created_at?: string
          granted_at?: string
          granted_by?: string | null
          granted_by_email?: string | null
          id?: string
          location_id?: string | null
          meta?: NonNullable<Json>
          meter_id?: string | null
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "smart_meter_consents_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "smart_meter_consents_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "smart_meter_consents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      smart_meter_mscons_imports: {
        Row: {
          community_id: string | null
          created_at: string
          error_message: string | null
          error_segments: NonNullable<Json>
          file_hash: string
          file_name: string
          file_size_bytes: number | null
          id: string
          imported_at: string | null
          location_id: string | null
          meta: NonNullable<Json>
          parsed_intervals: number
          parser_version: string | null
          rows_imported: number
          rows_skipped: number
          status: string
          tenant_id: string
          updated_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          community_id?: string | null
          created_at?: string
          error_message?: string | null
          error_segments?: NonNullable<Json>
          file_hash: string
          file_name: string
          file_size_bytes?: number | null
          id?: string
          imported_at?: string | null
          location_id?: string | null
          meta?: NonNullable<Json>
          parsed_intervals?: number
          parser_version?: string | null
          rows_imported?: number
          rows_skipped?: number
          status?: string
          tenant_id: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          community_id?: string | null
          created_at?: string
          error_message?: string | null
          error_segments?: NonNullable<Json>
          file_hash?: string
          file_name?: string
          file_size_bytes?: number | null
          id?: string
          imported_at?: string | null
          location_id?: string | null
          meta?: NonNullable<Json>
          parsed_intervals?: number
          parser_version?: string | null
          rows_imported?: number
          rows_skipped?: number
          status?: string
          tenant_id?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "smart_meter_mscons_imports_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "energy_communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "smart_meter_mscons_imports_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "smart_meter_mscons_imports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      solar_charging_config: {
        Row: {
          charge_point_id: string | null
          created_at: string
          group_id: string | null
          id: string
          is_active: boolean
          min_charge_power_w: number
          priority_mode: string
          reference_meter_id: string | null
          safety_buffer_w: number
          storage_coupled: boolean | null
          storage_id: string | null
          storage_priority: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          charge_point_id?: string | null
          created_at?: string
          group_id?: string | null
          id?: string
          is_active?: boolean
          min_charge_power_w?: number
          priority_mode?: string
          reference_meter_id?: string | null
          safety_buffer_w?: number
          storage_coupled?: boolean | null
          storage_id?: string | null
          storage_priority?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          charge_point_id?: string | null
          created_at?: string
          group_id?: string | null
          id?: string
          is_active?: boolean
          min_charge_power_w?: number
          priority_mode?: string
          reference_meter_id?: string | null
          safety_buffer_w?: number
          storage_coupled?: boolean | null
          storage_id?: string | null
          storage_priority?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "solar_charging_config_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solar_charging_config_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "charge_point_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solar_charging_config_reference_meter_id_fkey"
            columns: ["reference_meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solar_charging_config_storage_id_fkey"
            columns: ["storage_id"]
            isOneToOne: false
            referencedRelation: "energy_storages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solar_charging_config_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      solar_charging_log: {
        Row: {
          actions_taken: Json | null
          active_connectors: number | null
          allocated_w: number | null
          charge_point_id: string | null
          config_id: string | null
          decision: Json | null
          error_message: string | null
          executed_at: string
          group_id: string | null
          id: string
          status: string
          surplus_w: number | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actions_taken?: Json | null
          active_connectors?: number | null
          allocated_w?: number | null
          charge_point_id?: string | null
          config_id?: string | null
          decision?: Json | null
          error_message?: string | null
          executed_at?: string
          group_id?: string | null
          id?: string
          status?: string
          surplus_w?: number | null
          tenant_id: string
        }
        Update: {
          actions_taken?: Json | null
          active_connectors?: number | null
          allocated_w?: number | null
          charge_point_id?: string | null
          config_id?: string | null
          decision?: Json | null
          error_message?: string | null
          executed_at?: string
          group_id?: string | null
          id?: string
          status?: string
          surplus_w?: number | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "solar_charging_log_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "charge_point_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solar_charging_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      spot_prices: {
        Row: {
          created_at: string
          id: string
          market_area: string
          price_eur_mwh: number
          price_type: string
          timestamp: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          market_area?: string
          price_eur_mwh: number
          price_type?: string
          timestamp: string
        }
        Update: {
          created_at?: string
          id?: string
          market_area?: string
          price_eur_mwh?: number
          price_type?: string
          timestamp?: string
        }
        Relationships: []
      }
      station_templates: {
        Row: {
          allowed_connections: string[]
          created_at: string
          is_active: boolean
          key: string
          modbus_control: boolean
          name: string
          ocpp_profile_stack_level: number | null
          ocpp_profile_unit: string | null
          single_ocpp_profile: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowed_connections: string[]
          created_at?: string
          is_active?: boolean
          key: string
          modbus_control?: boolean
          name: string
          ocpp_profile_stack_level?: number | null
          ocpp_profile_unit?: string | null
          single_ocpp_profile?: boolean
          updated_at?: string
        }
        Update: {
          allowed_connections?: string[]
          created_at?: string
          is_active?: boolean
          key?: string
          modbus_control?: boolean
          name?: string
          ocpp_profile_stack_level?: number | null
          ocpp_profile_unit?: string | null
          single_ocpp_profile?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      steuve_devices: {
        Row: {
          active: boolean
          connection_id: string
          created_at: string
          device_ref_id: string
          device_type: string
          id: string
          min_power_kw: number
          priority: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          connection_id: string
          created_at?: string
          device_ref_id: string
          device_type?: string
          id?: string
          min_power_kw?: number
          priority?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          connection_id?: string
          created_at?: string
          device_ref_id?: string
          device_type?: string
          id?: string
          min_power_kw?: number
          priority?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "steuve_devices_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "grid_operator_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "steuve_devices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_control_log: {
        Row: {
          ack_at: string | null
          ack_raw: number | null
          ack_state: string | null
          cap_kw: number | null
          created_at: string
          diagnostics_at: string | null
          event: string
          heartbeat_ack: number | null
          heartbeat_enabled: boolean | null
          id: string
          inverter_at: string | null
          inverter_kw: number | null
          inverter_source: string | null
          limiting: string | null
          load_mode: string | null
          max_charge_kw: number | null
          max_discharge_kw: number | null
          min_guard: boolean | null
          mode: string | null
          phase_status: string | null
          phase_values: Json | null
          prev_setpoint_kw: number | null
          pv_credit_delta_kwh: number | null
          pv_credit_kwh: number | null
          pv_credit_note: string | null
          pv_min_kw: number | null
          pv_surplus_kw: number | null
          ref_age_s: number | null
          ref_kw: number | null
          ref_measured_at: string | null
          ref_source: string | null
          response_at: string | null
          response_kw: number | null
          response_state: string | null
          send_error: string | null
          sent_raw: number | null
          setpoint_kw: number | null
          soc_pct: number | null
          soc_stored_pct: number | null
          soc_updated_at: string | null
          state: string
          static_status: string | null
          station_current_dev_a: number | null
          station_grid_kw: number | null
          station_source: string | null
          storage_id: string
          tenant_id: string
          vehicle_charging: boolean | null
        }
        ComputedFields: never
        Insert: {
          ack_at?: string | null
          ack_raw?: number | null
          ack_state?: string | null
          cap_kw?: number | null
          created_at?: string
          diagnostics_at?: string | null
          event?: string
          heartbeat_ack?: number | null
          heartbeat_enabled?: boolean | null
          id?: string
          inverter_at?: string | null
          inverter_kw?: number | null
          inverter_source?: string | null
          limiting?: string | null
          load_mode?: string | null
          max_charge_kw?: number | null
          max_discharge_kw?: number | null
          min_guard?: boolean | null
          mode?: string | null
          phase_status?: string | null
          phase_values?: Json | null
          prev_setpoint_kw?: number | null
          pv_credit_delta_kwh?: number | null
          pv_credit_kwh?: number | null
          pv_credit_note?: string | null
          pv_min_kw?: number | null
          pv_surplus_kw?: number | null
          ref_age_s?: number | null
          ref_kw?: number | null
          ref_measured_at?: string | null
          ref_source?: string | null
          response_at?: string | null
          response_kw?: number | null
          response_state?: string | null
          send_error?: string | null
          sent_raw?: number | null
          setpoint_kw?: number | null
          soc_pct?: number | null
          soc_stored_pct?: number | null
          soc_updated_at?: string | null
          state: string
          static_status?: string | null
          station_current_dev_a?: number | null
          station_grid_kw?: number | null
          station_source?: string | null
          storage_id: string
          tenant_id: string
          vehicle_charging?: boolean | null
        }
        Update: {
          ack_at?: string | null
          ack_raw?: number | null
          ack_state?: string | null
          cap_kw?: number | null
          created_at?: string
          diagnostics_at?: string | null
          event?: string
          heartbeat_ack?: number | null
          heartbeat_enabled?: boolean | null
          id?: string
          inverter_at?: string | null
          inverter_kw?: number | null
          inverter_source?: string | null
          limiting?: string | null
          load_mode?: string | null
          max_charge_kw?: number | null
          max_discharge_kw?: number | null
          min_guard?: boolean | null
          mode?: string | null
          phase_status?: string | null
          phase_values?: Json | null
          prev_setpoint_kw?: number | null
          pv_credit_delta_kwh?: number | null
          pv_credit_kwh?: number | null
          pv_credit_note?: string | null
          pv_min_kw?: number | null
          pv_surplus_kw?: number | null
          ref_age_s?: number | null
          ref_kw?: number | null
          ref_measured_at?: string | null
          ref_source?: string | null
          response_at?: string | null
          response_kw?: number | null
          response_state?: string | null
          send_error?: string | null
          sent_raw?: number | null
          setpoint_kw?: number | null
          soc_pct?: number | null
          soc_stored_pct?: number | null
          soc_updated_at?: string | null
          state?: string
          static_status?: string | null
          station_current_dev_a?: number | null
          station_grid_kw?: number | null
          station_source?: string | null
          storage_id?: string
          tenant_id?: string
          vehicle_charging?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "storage_control_log_storage_id_fkey"
            columns: ["storage_id"]
            isOneToOne: false
            referencedRelation: "energy_storages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "storage_control_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_pv_credit_hourly: {
        Row: {
          balance_kwh: number
          capped_kwh: number
          credited_kwh: number
          expired_kwh: number
          hour_start: string
          id: string
          reset_kwh: number
          storage_id: string
          tenant_id: string
          updated_at: string
          withdrawn_kwh: number
        }
        ComputedFields: never
        Insert: {
          balance_kwh?: number
          capped_kwh?: number
          credited_kwh?: number
          expired_kwh?: number
          hour_start: string
          id?: string
          reset_kwh?: number
          storage_id: string
          tenant_id: string
          updated_at?: string
          withdrawn_kwh?: number
        }
        Update: {
          balance_kwh?: number
          capped_kwh?: number
          credited_kwh?: number
          expired_kwh?: number
          hour_start?: string
          id?: string
          reset_kwh?: number
          storage_id?: string
          tenant_id?: string
          updated_at?: string
          withdrawn_kwh?: number
        }
        Relationships: [
          {
            foreignKeyName: "storage_pv_credit_hourly_storage_id_fkey"
            columns: ["storage_id"]
            isOneToOne: false
            referencedRelation: "energy_storages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "storage_pv_credit_hourly_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_pv_credit_lots: {
        Row: {
          created_at: string
          credited_kwh: number
          hour_start: string
          id: string
          storage_id: string
          tenant_id: string
          used_kwh: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credited_kwh?: number
          hour_start: string
          id?: string
          storage_id: string
          tenant_id: string
          used_kwh?: number
        }
        Update: {
          created_at?: string
          credited_kwh?: number
          hour_start?: string
          id?: string
          storage_id?: string
          tenant_id?: string
          used_kwh?: number
        }
        Relationships: [
          {
            foreignKeyName: "storage_pv_credit_lots_storage_id_fkey"
            columns: ["storage_id"]
            isOneToOne: false
            referencedRelation: "energy_storages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "storage_pv_credit_lots_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_soc_readings: {
        Row: {
          created_at: string
          id: string
          recorded_at: string
          sensor_uuid: string
          soc_pct: number
          source: string
          storage_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          recorded_at?: string
          sensor_uuid: string
          soc_pct: number
          source?: string
          storage_id: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          recorded_at?: string
          sensor_uuid?: string
          soc_pct?: number
          source?: string
          storage_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "storage_soc_readings_storage_id_fkey"
            columns: ["storage_id"]
            isOneToOne: false
            referencedRelation: "energy_storages"
            referencedColumns: ["id"]
          },
        ]
      }
      support_sessions: {
        Row: {
          created_at: string
          duration_minutes: number | null
          ended_at: string | null
          expires_at: string
          id: string
          impersonated_user_id: string | null
          is_manual: boolean
          notes: string | null
          reason: string | null
          session_kind: string
          started_at: string
          super_admin_user_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_minutes?: number | null
          ended_at?: string | null
          expires_at?: string
          id?: string
          impersonated_user_id?: string | null
          is_manual?: boolean
          notes?: string | null
          reason?: string | null
          session_kind?: string
          started_at?: string
          super_admin_user_id: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          duration_minutes?: number | null
          ended_at?: string | null
          expires_at?: string
          id?: string
          impersonated_user_id?: string | null
          is_manual?: boolean
          notes?: string | null
          reason?: string | null
          session_kind?: string
          started_at?: string
          super_admin_user_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_sessions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      system_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          updated_by: string | null
          value: string | null
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: string | null
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: string | null
        }
        Relationships: []
      }
      task_attachments: {
        Row: {
          content_type: string | null
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          task_id: string
          tenant_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          content_type?: string | null
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          task_id: string
          tenant_id: string
          uploaded_by?: string | null
        }
        Update: {
          content_type?: string | null
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          task_id?: string
          tenant_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "task_attachments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_attachments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      task_history: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          comment: string | null
          created_at: string
          id: string
          new_value: string | null
          old_value: string | null
          task_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          task_id: string
          tenant_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          task_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_history_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_templates: {
        Row: {
          checklist: NonNullable<Json>
          created_at: string
          created_by: string | null
          default_due_offset_days: number | null
          description: string | null
          id: string
          name: string
          priority: string
          recurrence_rule: string | null
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checklist?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          default_due_offset_days?: number | null
          description?: string | null
          id?: string
          name: string
          priority?: string
          recurrence_rule?: string | null
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          checklist?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          default_due_offset_days?: number | null
          description?: string | null
          id?: string
          name?: string
          priority?: string
          recurrence_rule?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          archived_at: string | null
          assigned_to: string | null
          assigned_to_name: string | null
          checklist: NonNullable<Json>
          completed_at: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          description: string | null
          due_date: string | null
          external_contact_email: string | null
          external_contact_name: string | null
          external_contact_phone: string | null
          id: string
          ignored_at: string | null
          priority: string
          recurrence_parent_id: string | null
          recurrence_rule: string | null
          source_id: string | null
          source_label: string | null
          source_type: string
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          assigned_to?: string | null
          assigned_to_name?: string | null
          checklist?: NonNullable<Json>
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string | null
          due_date?: string | null
          external_contact_email?: string | null
          external_contact_name?: string | null
          external_contact_phone?: string | null
          id?: string
          ignored_at?: string | null
          priority?: string
          recurrence_parent_id?: string | null
          recurrence_rule?: string | null
          source_id?: string | null
          source_label?: string | null
          source_type?: string
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          assigned_to?: string | null
          assigned_to_name?: string | null
          checklist?: NonNullable<Json>
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string | null
          due_date?: string | null
          external_contact_email?: string | null
          external_contact_name?: string | null
          external_contact_phone?: string | null
          id?: string
          ignored_at?: string | null
          priority?: string
          recurrence_parent_id?: string | null
          recurrence_rule?: string | null
          source_id?: string | null
          source_label?: string | null
          source_type?: string
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      tenant_api_keys: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          key_hash: string
          key_prefix: string
          label: string
          last_used_at: string | null
          revoked_at: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          key_hash: string
          key_prefix: string
          label?: string
          last_used_at?: string | null
          revoked_at?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          key_hash?: string
          key_prefix?: string
          label?: string
          last_used_at?: string | null
          revoked_at?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_api_keys_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_bundles: {
        Row: {
          assigned_at: string
          bundle_id: string
          id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          bundle_id: string
          id?: string
          tenant_id: string
        }
        Update: {
          assigned_at?: string
          bundle_id?: string
          id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_bundles_bundle_id_fkey"
            columns: ["bundle_id"]
            isOneToOne: false
            referencedRelation: "module_bundles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_bundles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_electricity_invoices: {
        Row: {
          base_fee: number
          created_at: string
          grid_amount: number
          grid_kwh: number
          id: string
          invoice_number: string | null
          issued_at: string | null
          local_amount: number
          local_kwh: number
          period_end: string
          period_start: string
          status: string
          tariff_id: string | null
          tenant_electricity_tenant_id: string
          tenant_id: string
          total_amount: number
          total_kwh: number
        }
        ComputedFields: never
        Insert: {
          base_fee?: number
          created_at?: string
          grid_amount?: number
          grid_kwh?: number
          id?: string
          invoice_number?: string | null
          issued_at?: string | null
          local_amount?: number
          local_kwh?: number
          period_end: string
          period_start: string
          status?: string
          tariff_id?: string | null
          tenant_electricity_tenant_id: string
          tenant_id: string
          total_amount?: number
          total_kwh?: number
        }
        Update: {
          base_fee?: number
          created_at?: string
          grid_amount?: number
          grid_kwh?: number
          id?: string
          invoice_number?: string | null
          issued_at?: string | null
          local_amount?: number
          local_kwh?: number
          period_end?: string
          period_start?: string
          status?: string
          tariff_id?: string | null
          tenant_electricity_tenant_id?: string
          tenant_id?: string
          total_amount?: number
          total_kwh?: number
        }
        Relationships: [
          {
            foreignKeyName: "tenant_electricity_invoices_tariff_id_fkey"
            columns: ["tariff_id"]
            isOneToOne: false
            referencedRelation: "tenant_electricity_tariffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_electricity_invoices_tenant_electricity_tenant_id_fkey"
            columns: ["tenant_electricity_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenant_electricity_tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_electricity_invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_electricity_readings: {
        Row: {
          created_at: string
          id: string
          meter_id: string | null
          reading_date: string
          reading_type: string
          reading_value: number
          tenant_electricity_tenant_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          meter_id?: string | null
          reading_date?: string
          reading_type?: string
          reading_value: number
          tenant_electricity_tenant_id: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          meter_id?: string | null
          reading_date?: string
          reading_type?: string
          reading_value?: number
          tenant_electricity_tenant_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_electricity_readings_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_electricity_readings_tenant_electricity_tenant_id_fkey"
            columns: ["tenant_electricity_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenant_electricity_tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_electricity_readings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_electricity_settings: {
        Row: {
          allocation_method: string
          billing_period: string
          created_at: string
          grid_meter_id: string | null
          id: string
          location_id: string | null
          pv_meter_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allocation_method?: string
          billing_period?: string
          created_at?: string
          grid_meter_id?: string | null
          id?: string
          location_id?: string | null
          pv_meter_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          allocation_method?: string
          billing_period?: string
          created_at?: string
          grid_meter_id?: string | null
          id?: string
          location_id?: string | null
          pv_meter_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_electricity_settings_grid_meter_id_fkey"
            columns: ["grid_meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_electricity_settings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_electricity_settings_pv_meter_id_fkey"
            columns: ["pv_meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_electricity_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_electricity_tariffs: {
        Row: {
          base_fee_monthly: number
          created_at: string
          id: string
          location_id: string
          name: string
          price_per_kwh_grid: number
          price_per_kwh_local: number
          tenant_id: string
          valid_from: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          base_fee_monthly?: number
          created_at?: string
          id?: string
          location_id: string
          name: string
          price_per_kwh_grid?: number
          price_per_kwh_local?: number
          tenant_id: string
          valid_from?: string
          valid_until?: string | null
        }
        Update: {
          base_fee_monthly?: number
          created_at?: string
          id?: string
          location_id?: string
          name?: string
          price_per_kwh_grid?: number
          price_per_kwh_local?: number
          tenant_id?: string
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_electricity_tariffs_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_electricity_tariffs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_electricity_tenant_meters: {
        Row: {
          created_at: string
          id: string
          meter_id: string
          tenant_electricity_tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          meter_id: string
          tenant_electricity_tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          meter_id?: string
          tenant_electricity_tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_electricity_tenant_met_tenant_electricity_tenant_id_fkey"
            columns: ["tenant_electricity_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenant_electricity_tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_electricity_tenant_meters_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_electricity_tenants: {
        Row: {
          auth_user_id: string | null
          created_at: string
          email: string | null
          id: string
          is_mieterstrom: boolean
          location_id: string
          meter_id: string | null
          move_in_date: string | null
          move_out_date: string | null
          name: string
          status: string
          tenant_id: string
          unit_label: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_mieterstrom?: boolean
          location_id: string
          meter_id?: string | null
          move_in_date?: string | null
          move_out_date?: string | null
          name: string
          status?: string
          tenant_id: string
          unit_label?: string | null
          updated_at?: string
        }
        Update: {
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_mieterstrom?: boolean
          location_id?: string
          meter_id?: string | null
          move_in_date?: string | null
          move_out_date?: string | null
          name?: string
          status?: string
          tenant_id?: string
          unit_label?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_electricity_tenants_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_electricity_tenants_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_electricity_tenants_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_invoices: {
        Row: {
          amount: number
          cancels_invoice_id: string | null
          created_at: string
          document_type: string
          due_date: string | null
          emailed_at: string | null
          emailed_to: string | null
          id: string
          invoice_kind: string
          invoice_number: string
          issued_at: string | null
          issued_by: string | null
          lexware_invoice_id: string | null
          license_payment_method: string | null
          line_items: Json | null
          module_total: number
          partner_id: string | null
          pdf_url: string | null
          period_end: string
          period_start: string
          source_ref: string | null
          status: string
          support_total: number
          tenant_id: string
          updated_at: string
          usage_delta: string | null
          usage_review: boolean
          vat_rate: number | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          cancels_invoice_id?: string | null
          created_at?: string
          document_type?: string
          due_date?: string | null
          emailed_at?: string | null
          emailed_to?: string | null
          id?: string
          invoice_kind?: string
          invoice_number: string
          issued_at?: string | null
          issued_by?: string | null
          lexware_invoice_id?: string | null
          license_payment_method?: string | null
          line_items?: Json | null
          module_total?: number
          partner_id?: string | null
          pdf_url?: string | null
          period_end: string
          period_start: string
          source_ref?: string | null
          status?: string
          support_total?: number
          tenant_id: string
          updated_at?: string
          usage_delta?: string | null
          usage_review?: boolean
          vat_rate?: number | null
        }
        Update: {
          amount?: number
          cancels_invoice_id?: string | null
          created_at?: string
          document_type?: string
          due_date?: string | null
          emailed_at?: string | null
          emailed_to?: string | null
          id?: string
          invoice_kind?: string
          invoice_number?: string
          issued_at?: string | null
          issued_by?: string | null
          lexware_invoice_id?: string | null
          license_payment_method?: string | null
          line_items?: Json | null
          module_total?: number
          partner_id?: string | null
          pdf_url?: string | null
          period_end?: string
          period_start?: string
          source_ref?: string | null
          status?: string
          support_total?: number
          tenant_id?: string
          updated_at?: string
          usage_delta?: string | null
          usage_review?: boolean
          vat_rate?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_invoices_cancels_invoice_id_fkey"
            columns: ["cancels_invoice_id"]
            isOneToOne: false
            referencedRelation: "tenant_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_invoices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_licenses: {
        Row: {
          billing_cycle: string
          created_at: string
          id: string
          max_locations: number
          max_users: number
          plan_name: string
          price_monthly: number
          price_yearly: number
          status: string
          tenant_id: string
          updated_at: string
          valid_from: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          billing_cycle?: string
          created_at?: string
          id?: string
          max_locations?: number
          max_users?: number
          plan_name?: string
          price_monthly?: number
          price_yearly?: number
          status?: string
          tenant_id: string
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
        }
        Update: {
          billing_cycle?: string
          created_at?: string
          id?: string
          max_locations?: number
          max_users?: number
          plan_name?: string
          price_monthly?: number
          price_yearly?: number
          status?: string
          tenant_id?: string
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_licenses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_module_discounts: {
        Row: {
          bundle_id: string | null
          created_at: string
          created_by: string | null
          discount_type: string
          duration_unit: string | null
          duration_value: number | null
          id: string
          invoiced_at: string | null
          module_code: string | null
          note: string | null
          one_time_amount: number | null
          payment_mode: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
          valid_from: string
          valid_until: string | null
          value: number
        }
        ComputedFields: never
        Insert: {
          bundle_id?: string | null
          created_at?: string
          created_by?: string | null
          discount_type: string
          duration_unit?: string | null
          duration_value?: number | null
          id?: string
          invoiced_at?: string | null
          module_code?: string | null
          note?: string | null
          one_time_amount?: number | null
          payment_mode?: string
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
          valid_from?: string
          valid_until?: string | null
          value: number
        }
        Update: {
          bundle_id?: string | null
          created_at?: string
          created_by?: string | null
          discount_type?: string
          duration_unit?: string | null
          duration_value?: number | null
          id?: string
          invoiced_at?: string | null
          module_code?: string | null
          note?: string | null
          one_time_amount?: number | null
          payment_mode?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          valid_from?: string
          valid_until?: string | null
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "tenant_module_discounts_bundle_id_fkey"
            columns: ["bundle_id"]
            isOneToOne: false
            referencedRelation: "module_bundles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_module_discounts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_modules: {
        Row: {
          charge_point_price_override: number | null
          created_at: string
          disabled_at: string | null
          enabled_at: string | null
          id: string
          individual_grant: boolean
          is_enabled: boolean
          module_code: string
          price_override: number | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          charge_point_price_override?: number | null
          created_at?: string
          disabled_at?: string | null
          enabled_at?: string | null
          id?: string
          individual_grant?: boolean
          is_enabled?: boolean
          module_code: string
          price_override?: number | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          charge_point_price_override?: number | null
          created_at?: string
          disabled_at?: string | null
          enabled_at?: string | null
          id?: string
          individual_grant?: boolean
          is_enabled?: boolean
          module_code?: string
          price_override?: number | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_modules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_package_bookings: {
        Row: {
          booked_at: string
          booked_by: string | null
          cancelled_at: string | null
          id: string
          package_code: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          booked_at?: string
          booked_by?: string | null
          cancelled_at?: string | null
          id?: string
          package_code: string
          tenant_id: string
        }
        Update: {
          booked_at?: string
          booked_by?: string | null
          cancelled_at?: string | null
          id?: string
          package_code?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_package_bookings_package_code_fkey"
            columns: ["package_code"]
            isOneToOne: false
            referencedRelation: "pricing_packages"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "tenant_package_bookings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_partner_transfers: {
        Row: {
          created_at: string
          from_partner_id: string | null
          from_support_owner: string | null
          id: string
          performed_by: string | null
          reason: string
          tenant_id: string
          to_partner_id: string | null
          to_support_owner: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          from_partner_id?: string | null
          from_support_owner?: string | null
          id?: string
          performed_by?: string | null
          reason: string
          tenant_id: string
          to_partner_id?: string | null
          to_support_owner?: string | null
        }
        Update: {
          created_at?: string
          from_partner_id?: string | null
          from_support_owner?: string | null
          id?: string
          performed_by?: string | null
          reason?: string
          tenant_id?: string
          to_partner_id?: string | null
          to_support_owner?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_partner_transfers_from_partner_id_fkey"
            columns: ["from_partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_partner_transfers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_partner_transfers_to_partner_id_fkey"
            columns: ["to_partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_savings_baselines: {
        Row: {
          baseline_hdd: number | null
          baseline_kwh_normalized: number
          baseline_kwh_raw: number
          baseline_source: Database["public"]["Enums"]["savings_baseline_source"]
          calculation_details: NonNullable<Json>
          contract_id: string
          coverage_months: number
          created_at: string
          data_quality: string
          energy_type: string
          id: string
          override_reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          baseline_hdd?: number | null
          baseline_kwh_normalized?: number
          baseline_kwh_raw?: number
          baseline_source?: Database["public"]["Enums"]["savings_baseline_source"]
          calculation_details?: NonNullable<Json>
          contract_id: string
          coverage_months?: number
          created_at?: string
          data_quality?: string
          energy_type: string
          id?: string
          override_reason?: string | null
          updated_at?: string
        }
        Update: {
          baseline_hdd?: number | null
          baseline_kwh_normalized?: number
          baseline_kwh_raw?: number
          baseline_source?: Database["public"]["Enums"]["savings_baseline_source"]
          calculation_details?: NonNullable<Json>
          contract_id?: string
          coverage_months?: number
          created_at?: string
          data_quality?: string
          energy_type?: string
          id?: string
          override_reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_savings_baselines_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "tenant_savings_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_savings_contracts: {
        Row: {
          aicono_share_pct: number
          baseline_year: number
          created_at: string
          created_by: string | null
          fixed_price_eur_per_kwh: NonNullable<Json>
          id: string
          notes: string | null
          partner_share_pct_of_aicono: number
          price_basis: Database["public"]["Enums"]["savings_price_basis"]
          start_year: number
          status: Database["public"]["Enums"]["savings_contract_status"]
          tenant_id: string
          updated_at: string
          weather_normalize: boolean
        }
        ComputedFields: never
        Insert: {
          aicono_share_pct?: number
          baseline_year: number
          created_at?: string
          created_by?: string | null
          fixed_price_eur_per_kwh?: NonNullable<Json>
          id?: string
          notes?: string | null
          partner_share_pct_of_aicono?: number
          price_basis?: Database["public"]["Enums"]["savings_price_basis"]
          start_year: number
          status?: Database["public"]["Enums"]["savings_contract_status"]
          tenant_id: string
          updated_at?: string
          weather_normalize?: boolean
        }
        Update: {
          aicono_share_pct?: number
          baseline_year?: number
          created_at?: string
          created_by?: string | null
          fixed_price_eur_per_kwh?: NonNullable<Json>
          id?: string
          notes?: string | null
          partner_share_pct_of_aicono?: number
          price_basis?: Database["public"]["Enums"]["savings_price_basis"]
          start_year?: number
          status?: Database["public"]["Enums"]["savings_contract_status"]
          tenant_id?: string
          updated_at?: string
          weather_normalize?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "tenant_savings_contracts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_savings_settlements: {
        Row: {
          aicono_amount_eur: number
          approved_at: string | null
          approved_by: string | null
          contract_id: string
          created_at: string
          id: string
          invoice_ref: string | null
          notes: string | null
          partner_amount_eur: number
          per_energy_type: NonNullable<Json>
          period_year: number
          status: Database["public"]["Enums"]["savings_settlement_status"]
          tenant_retained_eur: number
          total_savings_eur: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aicono_amount_eur?: number
          approved_at?: string | null
          approved_by?: string | null
          contract_id: string
          created_at?: string
          id?: string
          invoice_ref?: string | null
          notes?: string | null
          partner_amount_eur?: number
          per_energy_type?: NonNullable<Json>
          period_year: number
          status?: Database["public"]["Enums"]["savings_settlement_status"]
          tenant_retained_eur?: number
          total_savings_eur?: number
          updated_at?: string
        }
        Update: {
          aicono_amount_eur?: number
          approved_at?: string | null
          approved_by?: string | null
          contract_id?: string
          created_at?: string
          id?: string
          invoice_ref?: string | null
          notes?: string | null
          partner_amount_eur?: number
          per_energy_type?: NonNullable<Json>
          period_year?: number
          status?: Database["public"]["Enums"]["savings_settlement_status"]
          tenant_retained_eur?: number
          total_savings_eur?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_savings_settlements_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "tenant_savings_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_self_tariffs: {
        Row: {
          base_fee_monthly: number
          created_at: string
          energy_type: string
          id: string
          price_per_kwh: number
          provider_name: string | null
          tenant_electricity_tenant_id: string
          updated_at: string
          valid_from: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          base_fee_monthly?: number
          created_at?: string
          energy_type?: string
          id?: string
          price_per_kwh?: number
          provider_name?: string | null
          tenant_electricity_tenant_id: string
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
        }
        Update: {
          base_fee_monthly?: number
          created_at?: string
          energy_type?: string
          id?: string
          price_per_kwh?: number
          provider_name?: string | null
          tenant_electricity_tenant_id?: string
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_self_tariffs_tenant_electricity_tenant_id_fkey"
            columns: ["tenant_electricity_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenant_electricity_tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_support_users: {
        Row: {
          auth_user_id: string
          created_at: string
          support_email: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          created_at?: string
          support_email: string
          tenant_id: string
        }
        Update: {
          auth_user_id?: string
          created_at?: string
          support_email?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_support_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_usage_daily: {
        Row: {
          active_charge_point_ids: string[]
          charge_points: number
          created_at: string
          day: string
          locations: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          active_charge_point_ids?: string[]
          charge_points?: number
          created_at?: string
          day: string
          locations?: number
          tenant_id: string
        }
        Update: {
          active_charge_point_ids?: string[]
          charge_points?: number
          created_at?: string
          day?: string
          locations?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_usage_daily_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          address: string | null
          auto_logout_enabled: boolean
          auto_logout_minutes: number
          branding: NonNullable<Json>
          charge_point_capacity_managed: boolean
          city: string | null
          contact_email: string | null
          contact_person: string | null
          contact_phone: string | null
          created_at: string
          deleted_at: string | null
          handover_admin_email: string | null
          handover_admin_name: string | null
          house_number: string | null
          id: string
          is_aicono_member: boolean
          is_kommune: boolean
          leitweg_id: string | null
          lexware_contact_id: string | null
          location_capacity_managed: boolean
          logo_url: string | null
          name: string
          onboarding_completed: boolean
          package_billing: boolean
          package_billing_from: string | null
          package_billing_set_at: string | null
          package_billing_set_by: string | null
          partner_id: string | null
          partner_self_customer: boolean
          payment_method: string
          postal_code: string | null
          remote_support_enabled: boolean
          remote_support_enabled_at: string | null
          report_settings: Json | null
          sepa_account_holder: string | null
          sepa_bic: string | null
          sepa_iban: string | null
          sepa_mandate_date: string | null
          sepa_mandate_ref: string | null
          setup_completed_at: string | null
          setup_completed_by: string | null
          setup_status: string
          show_empty_widgets: boolean
          show_manual_meters: boolean
          slug: string
          status: string
          street: string | null
          support_owner: string
          support_price_per_15min: number
          suspended_at: string | null
          suspended_reason: string | null
          task_auto_archive_days: number
          task_auto_delete_days: number
          task_protect_external: boolean
          tenant_type: string
          updated_at: string
          week_start_day: number
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          auto_logout_enabled?: boolean
          auto_logout_minutes?: number
          branding?: NonNullable<Json>
          charge_point_capacity_managed?: boolean
          city?: string | null
          contact_email?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          created_at?: string
          deleted_at?: string | null
          handover_admin_email?: string | null
          handover_admin_name?: string | null
          house_number?: string | null
          id?: string
          is_aicono_member?: boolean
          is_kommune?: boolean
          leitweg_id?: string | null
          lexware_contact_id?: string | null
          location_capacity_managed?: boolean
          logo_url?: string | null
          name: string
          onboarding_completed?: boolean
          package_billing?: boolean
          package_billing_from?: string | null
          package_billing_set_at?: string | null
          package_billing_set_by?: string | null
          partner_id?: string | null
          partner_self_customer?: boolean
          payment_method?: string
          postal_code?: string | null
          remote_support_enabled?: boolean
          remote_support_enabled_at?: string | null
          report_settings?: Json | null
          sepa_account_holder?: string | null
          sepa_bic?: string | null
          sepa_iban?: string | null
          sepa_mandate_date?: string | null
          sepa_mandate_ref?: string | null
          setup_completed_at?: string | null
          setup_completed_by?: string | null
          setup_status?: string
          show_empty_widgets?: boolean
          show_manual_meters?: boolean
          slug: string
          status?: string
          street?: string | null
          support_owner?: string
          support_price_per_15min?: number
          suspended_at?: string | null
          suspended_reason?: string | null
          task_auto_archive_days?: number
          task_auto_delete_days?: number
          task_protect_external?: boolean
          tenant_type?: string
          updated_at?: string
          week_start_day?: number
        }
        Update: {
          address?: string | null
          auto_logout_enabled?: boolean
          auto_logout_minutes?: number
          branding?: NonNullable<Json>
          charge_point_capacity_managed?: boolean
          city?: string | null
          contact_email?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          created_at?: string
          deleted_at?: string | null
          handover_admin_email?: string | null
          handover_admin_name?: string | null
          house_number?: string | null
          id?: string
          is_aicono_member?: boolean
          is_kommune?: boolean
          leitweg_id?: string | null
          lexware_contact_id?: string | null
          location_capacity_managed?: boolean
          logo_url?: string | null
          name?: string
          onboarding_completed?: boolean
          package_billing?: boolean
          package_billing_from?: string | null
          package_billing_set_at?: string | null
          package_billing_set_by?: string | null
          partner_id?: string | null
          partner_self_customer?: boolean
          payment_method?: string
          postal_code?: string | null
          remote_support_enabled?: boolean
          remote_support_enabled_at?: string | null
          report_settings?: Json | null
          sepa_account_holder?: string | null
          sepa_bic?: string | null
          sepa_iban?: string | null
          sepa_mandate_date?: string | null
          sepa_mandate_ref?: string | null
          setup_completed_at?: string | null
          setup_completed_by?: string | null
          setup_status?: string
          show_empty_widgets?: boolean
          show_manual_meters?: boolean
          slug?: string
          status?: string
          street?: string | null
          support_owner?: string
          support_price_per_15min?: number
          suspended_at?: string | null
          suspended_reason?: string | null
          task_auto_archive_days?: number
          task_auto_delete_days?: number
          task_protect_external?: boolean
          tenant_type?: string
          updated_at?: string
          week_start_day?: number
        }
        Relationships: [
          {
            foreignKeyName: "tenants_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      user_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          tenant_id: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          tenant_id?: string | null
          token?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          tenant_id?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_invitations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_location_access: {
        Row: {
          created_at: string
          id: string
          location_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          location_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          location_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_location_access_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_meter_access: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          meter_id: string
          tenant_id: string
          updated_at: string
          user_id: string
          valid_from: string | null
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          meter_id: string
          tenant_id: string
          updated_at?: string
          user_id: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          meter_id?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_meter_access_meter_id_fkey"
            columns: ["meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_meter_access_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_meter_access_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          color_scheme: string
          created_at: string
          id: string
          language: string
          onboarding_completed: boolean
          theme_mode: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color_scheme?: string
          created_at?: string
          id?: string
          language?: string
          onboarding_completed?: boolean
          theme_mode?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color_scheme?: string
          created_at?: string
          id?: string
          language?: string
          onboarding_completed?: boolean
          theme_mode?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_role_audit_log: {
        Row: {
          id: string
          new_role: Database["public"]["Enums"]["app_role"] | null
          old_role: Database["public"]["Enums"]["app_role"] | null
          operation: string
          performed_at: string
          performed_by: string | null
          performed_by_email: string | null
          target_user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          new_role?: Database["public"]["Enums"]["app_role"] | null
          old_role?: Database["public"]["Enums"]["app_role"] | null
          operation: string
          performed_at?: string
          performed_by?: string | null
          performed_by_email?: string | null
          target_user_id: string
        }
        Update: {
          id?: string
          new_role?: Database["public"]["Enums"]["app_role"] | null
          old_role?: Database["public"]["Enums"]["app_role"] | null
          operation?: string
          performed_at?: string
          performed_by?: string | null
          performed_by_email?: string | null
          target_user_id?: string
        }
        Relationships: []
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
          role?: Database["public"]["Enums"]["app_role"]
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
      virtual_meter_sources: {
        Row: {
          created_at: string
          id: string
          operator: string
          sort_order: number
          source_all_charge_points: boolean
          source_charge_point_group_id: string | null
          source_charge_point_id: string | null
          source_meter_id: string | null
          virtual_meter_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          operator?: string
          sort_order?: number
          source_all_charge_points?: boolean
          source_charge_point_group_id?: string | null
          source_charge_point_id?: string | null
          source_meter_id?: string | null
          virtual_meter_id: string
        }
        Update: {
          created_at?: string
          id?: string
          operator?: string
          sort_order?: number
          source_all_charge_points?: boolean
          source_charge_point_group_id?: string | null
          source_charge_point_id?: string | null
          source_meter_id?: string | null
          virtual_meter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "virtual_meter_sources_source_charge_point_group_id_fkey"
            columns: ["source_charge_point_group_id"]
            isOneToOne: false
            referencedRelation: "charge_point_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "virtual_meter_sources_source_charge_point_id_fkey"
            columns: ["source_charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "virtual_meter_sources_source_meter_id_fkey"
            columns: ["source_meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "virtual_meter_sources_virtual_meter_id_fkey"
            columns: ["virtual_meter_id"]
            isOneToOne: false
            referencedRelation: "meters"
            referencedColumns: ["id"]
          },
        ]
      }
      wallbox_modbus_instances: {
        Row: {
          charge_point_id: string | null
          created_at: string
          created_by: string | null
          gateway_id: string | null
          id: string
          label: string | null
          last_error: string | null
          last_seen_at: string | null
          location_id: string | null
          modbus_host: string
          modbus_port: number
          provision_status: string
          template_id: string
          tenant_id: string
          unit_id: number
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          charge_point_id?: string | null
          created_at?: string
          created_by?: string | null
          gateway_id?: string | null
          id?: string
          label?: string | null
          last_error?: string | null
          last_seen_at?: string | null
          location_id?: string | null
          modbus_host: string
          modbus_port?: number
          provision_status?: string
          template_id: string
          tenant_id: string
          unit_id?: number
          updated_at?: string
          version?: number
        }
        Update: {
          charge_point_id?: string | null
          created_at?: string
          created_by?: string | null
          gateway_id?: string | null
          id?: string
          label?: string | null
          last_error?: string | null
          last_seen_at?: string | null
          location_id?: string | null
          modbus_host?: string
          modbus_port?: number
          provision_status?: string
          template_id?: string
          tenant_id?: string
          unit_id?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "wallbox_modbus_instances_charge_point_id_fkey"
            columns: ["charge_point_id"]
            isOneToOne: false
            referencedRelation: "charge_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallbox_modbus_instances_gateway_id_fkey"
            columns: ["gateway_id"]
            isOneToOne: false
            referencedRelation: "gateway_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallbox_modbus_instances_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallbox_modbus_instances_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "wallbox_modbus_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      wallbox_modbus_templates: {
        Row: {
          bridge_mode: string
          created_at: string
          created_by: string | null
          default_port: number
          default_unit_id: number
          firmware_max: string | null
          firmware_min: string | null
          id: string
          is_active: boolean
          model: string
          notes: string | null
          poll_intervals: NonNullable<Json>
          read_map: NonNullable<Json>
          station_template: string | null
          status_map: NonNullable<Json>
          updated_at: string
          vendor: string
          version: number
          write_map: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          bridge_mode?: string
          created_at?: string
          created_by?: string | null
          default_port?: number
          default_unit_id?: number
          firmware_max?: string | null
          firmware_min?: string | null
          id?: string
          is_active?: boolean
          model: string
          notes?: string | null
          poll_intervals?: NonNullable<Json>
          read_map?: NonNullable<Json>
          station_template?: string | null
          status_map?: NonNullable<Json>
          updated_at?: string
          vendor: string
          version?: number
          write_map?: NonNullable<Json>
        }
        Update: {
          bridge_mode?: string
          created_at?: string
          created_by?: string | null
          default_port?: number
          default_unit_id?: number
          firmware_max?: string | null
          firmware_min?: string | null
          id?: string
          is_active?: boolean
          model?: string
          notes?: string | null
          poll_intervals?: NonNullable<Json>
          read_map?: NonNullable<Json>
          station_template?: string | null
          status_map?: NonNullable<Json>
          updated_at?: string
          vendor?: string
          version?: number
          write_map?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "wallbox_modbus_templates_station_template_fkey"
            columns: ["station_template"]
            isOneToOne: false
            referencedRelation: "station_templates"
            referencedColumns: ["key"]
          },
        ]
      }
      weather_degree_days: {
        Row: {
          avg_temperature: number
          cooling_degree_days: number
          created_at: string
          heating_degree_days: number
          id: string
          location_id: string
          month: string
          reference_temperature: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avg_temperature?: number
          cooling_degree_days?: number
          created_at?: string
          heating_degree_days?: number
          id?: string
          location_id: string
          month: string
          reference_temperature?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          avg_temperature?: number
          cooling_degree_days?: number
          created_at?: string
          heating_degree_days?: number
          id?: string
          location_id?: string
          month?: string
          reference_temperature?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "weather_degree_days_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weather_degree_days_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      worker_controls: {
        Row: {
          description: string | null
          display_name: string
          enabled: boolean
          note: string | null
          paused_at: string | null
          paused_by: string | null
          updated_at: string
          worker_key: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          display_name: string
          enabled?: boolean
          note?: string | null
          paused_at?: string | null
          paused_by?: string | null
          updated_at?: string
          worker_key: string
        }
        Update: {
          description?: string | null
          display_name?: string
          enabled?: boolean
          note?: string | null
          paused_at?: string | null
          paused_by?: string | null
          updated_at?: string
          worker_key?: string
        }
        Relationships: []
      }
    }
    Views: {
      charging_users_public: {
        Row: {
          created_at: string | null
          group_id: string | null
          id: string | null
          name: string | null
          status: string | null
          tenant_id: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          group_id?: string | null
          id?: string | null
          name?: string | null
          status?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          group_id?: string | null
          id?: string | null
          name?: string | null
          status?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "charging_users_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "charging_user_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charging_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meter_data_quality_v: {
        Row: {
          day: string | null
          delta_kwh: number | null
          delta_pct: number | null
          five_min_bezug_kwh: number | null
          five_min_coverage_ratio: number | null
          five_min_einspeisung_kwh: number | null
          five_min_kwh: number | null
          five_min_last_bucket: string | null
          five_min_sample_count: number | null
          loxone_kwh: number | null
          loxone_source: string | null
          loxone_updated_at: string | null
          meter_id: string | null
          status: string | null
          tenant_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      _can_restructure_location: { Args: { p_loc: string }; Returns: string }
      _complex_of: { Args: { p_loc: string }; Returns: string }
      _finish_tenant_setup: {
        Args: { _by: string; _reason: string; _tenant_id: string }
        Returns: boolean
      }
      _meter_windows: {
        Args: { _ids: string[] }
        Returns: {
          from_date: string
          meter_id: string
          to_date: string
        }[]
      }
      _move_floor_to: {
        Args: { p_floor: string; p_target: string }
        Returns: undefined
      }
      _tenant_module_sources: {
        Args: { p_tenant: string }
        Returns: {
          ended_on: string
          kind: string
          module_code: string
          ref: string
          valid: boolean
        }[]
      }
      accept_own_invitations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      admin_top_disk_readers: {
        Args: { limit_n?: number }
        Returns: {
          calls: number
          mean_ms: number
          query: string
          read_ratio: number
          rolname: string
          shared_blks_hit: number
          shared_blks_read: number
          total_ms: number
        }[]
      }
      aggregate_pv_actual_hourly: {
        Args: { p_from?: string; p_to?: string }
        Returns: number
      }
      aggregate_raw_power_to_5min: {
        Args: { p_lookback_minutes?: number; p_meter_ids?: string[] }
        Returns: number
      }
      aggregate_sensor_readings_5min: {
        Args: { _max_rows?: number; _since?: string; _until?: string }
        Returns: Json
      }
      aicono_fleet_stats_24h: {
        Args: Record<PropertyKey, never>
        Returns: {
          events_24h: number
          gateway_device_id: string
          last_disconnect_at: string
          last_disconnect_code: number
          last_disconnect_reason: string
          reconnects_24h: number
          seamless_recycles_24h: number
          sessions_24h: number
        }[]
      }
      backfill_meter_power_hourly: {
        Args: { p_days?: number }
        Returns: number
      }
      bill_catalog_license_sale: {
        Args: { p_sale: string; p_start: string; p_supplement?: boolean }
        Returns: undefined
      }
      bill_license_sale: {
        Args: { p_sale: string; p_start: string; p_supplement?: boolean }
        Returns: undefined
      }
      book_storage_pv_credit: {
        Args: {
          p_cap_kwh: number
          p_credit_kwh: number
          p_debit_kwh: number
          p_expected_last: string
          p_now: string
          p_storage_id: string
        }
        Returns: Json
      }
      booked_tenant_capacity: {
        Args: { p_code: string; p_tenant: string }
        Returns: number
      }
      bootstrap_cron_settings: {
        Args: { p_key: string; p_url: string }
        Returns: undefined
      }
      bootstrap_user_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"]
      }
      bridge_event_log_cleanup: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      can_access_document: {
        Args: { _action?: string; _doc_id: string; _user_id: string }
        Returns: boolean
      }
      can_access_sales_project: {
        Args: { _project_id: string }
        Returns: boolean
      }
      can_admin_charge_point: {
        Args: { p_tenant_id: string }
        Returns: boolean
      }
      can_manage_meter_access: {
        Args: { _tenant_id: string }
        Returns: boolean
      }
      can_manage_partner_billing: {
        Args: { p_partner: string }
        Returns: boolean
      }
      can_portal_read: {
        Args: { _area: string; _uid: string }
        Returns: boolean
      }
      can_portal_write: {
        Args: { _area: string; _uid: string }
        Returns: boolean
      }
      can_read_meter: {
        Args: { _at?: string; _meter_id: string }
        Returns: boolean
      }
      can_read_price_catalog: { Args: { _uid: string }; Returns: boolean }
      cancel_aicono_invoice: {
        Args: { p_invoice_id: string }
        Returns: {
          amount: number
          cancels_invoice_id: string | null
          created_at: string
          document_type: string
          due_date: string | null
          emailed_at: string | null
          emailed_to: string | null
          id: string
          invoice_kind: string
          invoice_number: string
          issued_at: string | null
          issued_by: string | null
          lexware_invoice_id: string | null
          license_payment_method: string | null
          line_items: Json | null
          module_total: number
          partner_id: string | null
          pdf_url: string | null
          period_end: string
          period_start: string
          source_ref: string | null
          status: string
          support_total: number
          tenant_id: string
          updated_at: string
          usage_delta: string | null
          usage_review: boolean
          vat_rate: number | null
        }
        SetofOptions: {
          from: "*"
          to: "tenant_invoices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cancel_mistaken_license_sale: {
        Args: { p_reason: string; p_sale: string }
        Returns: undefined
      }
      cancel_partner_customer_invoice: {
        Args: { p_invoice: string }
        Returns: {
          amount: number
          cancels_invoice_id: string | null
          created_at: string
          document_type: string
          due_date: string | null
          emailed_at: string | null
          emailed_to: string | null
          id: string
          invoice_number: string
          issued_at: string | null
          issued_by: string | null
          line_items: NonNullable<Json>
          partner_id: string
          payment_method: string
          period_end: string
          period_start: string
          recipient_snapshot: Json | null
          sender_snapshot: Json | null
          source_ref: string
          status: string
          tenant_id: string
          vat_rate: number | null
        }
        SetofOptions: {
          from: "*"
          to: "partner_customer_invoices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      charge_point_merge_check: {
        Args: { p_actual: Json; p_expected: Json; p_key: string }
        Returns: Json
      }
      charge_point_merge_invoice_fingerprint: {
        Args: { p_session_ids: string[] }
        Returns: Json
      }
      charge_point_merge_meter_stats: {
        Args: { p_source_id: string; p_target_id: string }
        Returns: Json
      }
      charge_point_merge_preview: {
        Args: { p_source_id: string; p_target_id: string }
        Returns: Json
      }
      charge_point_merge_reports: {
        Args: { p_charge_point_id: string }
        Returns: Json
      }
      charge_point_merge_sample_count: {
        Args: { p_source_id: string; p_target_id: string }
        Returns: number
      }
      charge_point_modbus_controlled: {
        Args: { p_controlled_by: string; p_data_source: string }
        Returns: boolean
      }
      charge_point_sample_move_aborts: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      charge_point_sample_move_control: {
        Args: { p_action: string; p_move_id: string }
        Returns: Json
      }
      charge_point_sample_move_cron: {
        Args: { p_enable: boolean }
        Returns: undefined
      }
      charge_point_sample_move_start: {
        Args: { p_source_id: string; p_target_id: string }
        Returns: Json
      }
      charge_point_sample_move_status: {
        Args: { p_charge_point_id: string }
        Returns: Json
      }
      charge_point_sample_move_step: {
        Args: { p_move_id: string }
        Returns: Json
      }
      charge_point_sample_move_stop: {
        Args: { p_move_id: string }
        Returns: Json
      }
      charge_point_sample_move_tick: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      cleanup_bridge_raw_samples: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_charge_point_uptime_snapshots: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_cron_job_history: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_expired_backups: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_loxone_pending_writes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_meter_power_readings_5min: {
        Args: {
          p_batch_size?: number
          p_max_batches?: number
          p_retention_days?: number
        }
        Returns: number
      }
      cleanup_old_audit_logs: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_old_infra_metrics: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_old_node_metrics: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_old_ocpp_logs: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_pg_net_responses: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_sensor_readings_5min: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_sensor_readings_daily: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_sensor_readings_hourly: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_sensor_readings_raw: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_solar_charging_log: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_stale_integration_errors: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_storage_control_log: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      close_orphan_gateway_ws_sessions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      close_orphan_loxone_ws_sessions: {
        Args: { _location_integration_id: string; _tenant_id: string }
        Returns: number
      }
      close_stale_support_sessions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      collect_db_metrics: { Args: Record<PropertyKey, never>; Returns: Json }
      community_data_quality: {
        Args: { p_community_id: string }
        Returns: {
          active_run_at: string
          assets_total: number
          coverage_pct: number
          last_reading_at: string
          members_total: number
          members_with_recent_data: number
        }[]
      }
      community_marketplace_increment_view: {
        Args: { p_slug: string }
        Returns: undefined
      }
      community_marketplace_public_detail: {
        Args: { p_slug: string }
        Returns: {
          community_id: string
          contact_email: string
          created_at: string
          current_members: number
          feed_in_ct_kwh: number
          hero_image_url: string
          long_description: string
          max_members: number
          price_ct_kwh: number
          region_city: string
          region_plz: string
          short_description: string
          slug: string
          title: string
          total_capacity_kw: number
        }[]
      }
      community_marketplace_public_listings: {
        Args: { p_plz?: string }
        Returns: {
          created_at: string
          current_members: number
          feed_in_ct_kwh: number
          hero_image_url: string
          max_members: number
          price_ct_kwh: number
          region_city: string
          region_plz: string
          short_description: string
          slug: string
          title: string
          total_capacity_kw: number
        }[]
      }
      compact_meter_power_readings_15min: {
        Args: {
          p_max_batches?: number
          p_max_groups?: number
          p_retention_days?: number
        }
        Returns: {
          groups_written: number
          rows_removed: number
        }[]
      }
      compact_power_readings_day: {
        Args: { p_day?: string }
        Returns: {
          compacted_buckets: number
          deleted_raw: number
        }[]
      }
      complete_tenant_setup: { Args: { _tenant_id: string }; Returns: boolean }
      compute_daily_totals_from_5min: {
        Args: { p_day?: string }
        Returns: number
      }
      convert_building_to_floor: {
        Args: { p_location_id: string; p_target_location_id: string }
        Returns: undefined
      }
      convert_floor_to_building: {
        Args: { p_floor_id: string }
        Returns: string
      }
      correct_license_sale: {
        Args: {
          p_after: string
          p_cadence: string
          p_discount: number
          p_from: string
          p_price: number
          p_quantity: number
          p_reason: string
          p_sale: string
          p_to: string
        }
        Returns: string
      }
      correct_station_template: {
        Args: {
          p_charge_point_id: string
          p_reason: string
          p_template: string
        }
        Returns: Json
      }
      create_custom_invoice_sale: {
        Args: {
          p_cadence: string
          p_lines: Json
          p_payment: string
          p_request: string
          p_start: string
          p_tenant: string
        }
        Returns: string
      }
      create_license_sale: {
        Args: {
          p_cadence: string
          p_code: string
          p_kind: string
          p_payment: string
          p_price: number
          p_quantity: number
          p_request: string
          p_start: string
          p_tenant: string
        }
        Returns: string
      }
      create_manual_aicono_invoice: {
        Args: {
          p_lines: Json
          p_partner_id: string
          p_period_end: string
          p_period_start: string
          p_tenant_id: string
        }
        Returns: string
      }
      create_quoted_manual_invoice: {
        Args: {
          p_lines: Json
          p_options: Json
          p_partner_id: string
          p_tenant_id: string
        }
        Returns: string
      }
      cron_schedule_collisions: {
        Args: Record<PropertyKey, never>
        Returns: {
          job_count: number
          jobs: string
          schedule: string
        }[]
      }
      diagnose_meter_daily_values: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          archived_kwh: number
          archived_source: string
          day: string
          five_min_kwh: number
          live_kwh: number
          meter_id: string
          status: string
        }[]
      }
      diagnose_meter_daily_values__unscoped: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          archived_kwh: number
          archived_source: string
          day: string
          five_min_kwh: number
          live_kwh: number
          meter_id: string
          status: string
        }[]
      }
      effective_tenant_modules: {
        Args: { p_tenant: string }
        Returns: {
          is_enabled: boolean
          module_code: string
          valid_until: string
        }[]
      }
      email_exists_anywhere: {
        Args: { _email: string }
        Returns: {
          context: string
          exists_flag: boolean
        }[]
      }
      ems_schedule_fill_default: {
        Args: { p_max_windows?: number; p_schedule: Json }
        Returns: Json
      }
      ems_schedule_from_legacy: {
        Args: {
          p_has_battery: boolean
          p_plan: Json
          p_pv: boolean
          p_zero_enabled: boolean
          p_zero_end: string
          p_zero_mode: string
          p_zero_start: string
        }
        Returns: Json
      }
      end_license_sale: { Args: { p_sale: string }; Returns: undefined }
      ensure_at_least_one_admin: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"]
      }
      ensure_bridge_miniserver_link: {
        Args: {
          p_connection_kind?: Database["public"]["Enums"]["bridge_connection_kind"]
          p_location_id: string
          p_serial: string
          p_tenant_id: string
        }
        Returns: string
      }
      ensure_meter_power_5min_partitions: {
        Args: { p_months_ahead?: number }
        Returns: number
      }
      evaluate_monitoring_rules: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      finalize_license_sale: {
        Args: {
          p_cadence: string
          p_code: string
          p_kind: string
          p_payment: string
          p_price: number
          p_quantity: number
          p_request: string
          p_start: string
          p_tenant: string
        }
        Returns: string
      }
      finalize_license_sale_discount: {
        Args: {
          p_cadence: string
          p_code: string
          p_discount?: number
          p_discount_from?: string
          p_discount_to?: string
          p_kind: string
          p_payment: string
          p_price: number
          p_quantity: number
          p_reason?: string
          p_request: string
          p_start: string
          p_tenant: string
        }
        Returns: string
      }
      finalize_license_sale_options: {
        Args: {
          p_after?: string
          p_cadence: string
          p_code: string
          p_discount?: number
          p_discount_from?: string
          p_discount_to?: string
          p_kind: string
          p_payment: string
          p_price: number
          p_quantity: number
          p_reason?: string
          p_request: string
          p_start: string
          p_tenant: string
        }
        Returns: string
      }
      finalize_license_sale_total: {
        Args: {
          p_code: string
          p_discount: number
          p_kind: string
          p_months: number
          p_payment: string
          p_price: number
          p_quantity: number
          p_reason: string
          p_request: string
          p_start: string
          p_tenant: string
          p_total: number
        }
        Returns: string
      }
      find_duplicate_meters: {
        Args: Record<PropertyKey, never>
        Returns: {
          duplicate_count: number
          location_integration_id: string
          meter_ids: string[]
          sensor_uuid_key: string
          tenant_id: string
        }[]
      }
      generate_due_license_invoices: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_active_charge_point_counts: {
        Args: { p_since?: string }
        Returns: {
          active_count: number
          tenant_id: string
        }[]
      }
      get_auth_user_by_email: {
        Args: { _email: string }
        Returns: {
          email: string
          id: string
        }[]
      }
      get_auth_user_email: { Args: Record<PropertyKey, never>; Returns: string }
      get_charge_point_daily_uptime: {
        Args: { p_charge_point_id: string; p_days?: number }
        Returns: {
          day: string
          online: number
          total: number
        }[]
      }
      get_charge_point_uptime_pct: {
        Args: { p_charge_point_id: string; p_days?: number }
        Returns: number
      }
      get_location_main_meter: {
        Args: { p_location_id: string }
        Returns: string
      }
      get_location_main_meter__unscoped: {
        Args: { p_location_id: string }
        Returns: string
      }
      get_meter_daily_status: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          day: string
          delta_kwh: number
          delta_pct: number
          five_min_coverage_ratio: number
          five_min_kwh: number
          five_min_last_bucket: string
          loxone_kwh: number
          loxone_source: string
          meter_id: string
          status: string
        }[]
      }
      get_meter_daily_status__unscoped: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          day: string
          delta_kwh: number
          delta_pct: number
          five_min_coverage_ratio: number
          five_min_kwh: number
          five_min_last_bucket: string
          loxone_kwh: number
          loxone_source: string
          meter_id: string
          status: string
        }[]
      }
      get_meter_daily_totals: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          day: string
          meter_id: string
          total_value: number
        }[]
      }
      get_meter_daily_totals__unscoped: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          day: string
          meter_id: string
          total_value: number
        }[]
      }
      get_meter_daily_totals_split: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          bezug: number
          day: string
          einspeisung: number
          meter_id: string
        }[]
      }
      get_meter_daily_totals_split_with_fallback: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          bezug: number
          day: string
          einspeisung: number
          meter_id: string
          source: string
        }[]
      }
      get_meter_daily_totals_split_with_fallback__unscoped: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          bezug: number
          day: string
          einspeisung: number
          meter_id: string
          source: string
        }[]
      }
      get_meter_daily_totals_with_fallback: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          day: string
          meter_id: string
          total_value: number
        }[]
      }
      get_meter_daily_totals_with_fallback__unscoped: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          day: string
          meter_id: string
          total_value: number
        }[]
      }
      get_meter_period_sums: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          meter_id: string
          total_value: number
        }[]
      }
      get_meter_period_sums__unscoped: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          meter_id: string
          total_value: number
        }[]
      }
      get_meter_period_sums_with_fallback: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          meter_id: string
          total_value: number
        }[]
      }
      get_meter_period_sums_with_fallback__unscoped: {
        Args: { p_from_date: string; p_meter_ids: string[]; p_to_date: string }
        Returns: {
          meter_id: string
          total_value: number
        }[]
      }
      get_meter_power_gauge_seed: {
        Args: {
          _day_end: string
          _day_start: string
          _fresh_cutoff: string
          _meter_ids: string[]
        }
        Returns: {
          latest_at: string
          latest_value: number
          meter_id: string
          peak_abs: number
        }[]
      }
      get_meter_totals_auto: {
        Args: { p_from: string; p_meter_ids: string[]; p_to: string }
        Returns: {
          bucket_start: string
          consumption_kwh: number
          coverage_ratio: number
          export_kwh: number
          granularity: string
          meter_id: string
        }[]
      }
      get_meter_totals_auto__unscoped: {
        Args: { p_from: string; p_meter_ids: string[]; p_to: string }
        Returns: {
          bucket_start: string
          consumption_kwh: number
          coverage_ratio: number
          export_kwh: number
          granularity: string
          meter_id: string
        }[]
      }
      get_my_permission_codes: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      get_partner_branding_for_tenant: {
        Args: { _tenant_id: string }
        Returns: Json
      }
      get_power_readings_5min: {
        Args: { p_end: string; p_meter_ids: string[]; p_start: string }
        Returns: {
          bucket: string
          meter_id: string
          power_avg: number
        }[]
      }
      get_power_readings_5min__unscoped: {
        Args: { p_end: string; p_meter_ids: string[]; p_start: string }
        Returns: {
          bucket: string
          meter_id: string
          power_avg: number
        }[]
      }
      get_power_series_auto: {
        Args: {
          p_end: string
          p_max_points?: number
          p_meter_ids: string[]
          p_start: string
        }
        Returns: {
          bucket: string
          meter_id: string
          power_avg: number
          power_max: number
          resolution_minutes: number
        }[]
      }
      get_power_series_auto__unscoped: {
        Args: {
          p_end: string
          p_max_points?: number
          p_meter_ids: string[]
          p_start: string
        }
        Returns: {
          bucket: string
          meter_id: string
          power_avg: number
          power_max: number
          resolution_minutes: number
        }[]
      }
      get_power_series_step: {
        Args: {
          p_end: string
          p_meter_ids: string[]
          p_start: string
          p_step_minutes: number
        }
        Returns: {
          bucket: string
          meter_id: string
          power_avg: number
          power_max: number
          resolution_minutes: number
        }[]
      }
      get_power_series_step__unscoped: {
        Args: {
          p_end: string
          p_meter_ids: string[]
          p_start: string
          p_step_minutes: number
        }
        Returns: {
          bucket: string
          meter_id: string
          power_avg: number
          power_max: number
          resolution_minutes: number
        }[]
      }
      get_pv_actual_daily_sums: {
        Args: { p_from_date: string; p_location_id: string; p_to_date: string }
        Returns: {
          actual_kwh: number
          day: string
        }[]
      }
      get_pv_actual_daily_sums_all: {
        Args: { p_from_date: string; p_tenant_id: string; p_to_date: string }
        Returns: {
          actual_kwh: number
          day: string
        }[]
      }
      get_pv_actual_hourly: {
        Args: { p_from: string; p_location_id: string; p_to: string }
        Returns: {
          actual_kwh: number
          coverage_minutes: number
          hour_start: string
          source: string
        }[]
      }
      get_pv_actual_hourly_all: {
        Args: { p_from: string; p_tenant_id: string; p_to: string }
        Returns: {
          actual_kwh: number
          coverage_minutes: number
          hour_start: string
          source: string
        }[]
      }
      get_pv_forecast_daily_compare: {
        Args: { p_from_date: string; p_location_id: string; p_to_date: string }
        Returns: {
          ai_adjusted_kwh: number
          corrected_ai_adjusted_kwh: number
          corrected_estimated_kwh: number
          day: string
          estimated_kwh: number
          legacy_ai_adjusted_kwh: number
          legacy_estimated_kwh: number
        }[]
      }
      get_pv_forecast_daily_compare_all: {
        Args: { p_from_date: string; p_tenant_id: string; p_to_date: string }
        Returns: {
          ai_adjusted_kwh: number
          corrected_ai_adjusted_kwh: number
          corrected_estimated_kwh: number
          day: string
          estimated_kwh: number
          legacy_ai_adjusted_kwh: number
          legacy_estimated_kwh: number
        }[]
      }
      get_pv_forecast_daily_sums: {
        Args: { p_from_date: string; p_location_id: string; p_to_date: string }
        Returns: {
          ai_adjusted_kwh: number
          day: string
          estimated_kwh: number
        }[]
      }
      get_pv_forecast_daily_sums_all: {
        Args: { p_from_date: string; p_tenant_id: string; p_to_date: string }
        Returns: {
          ai_adjusted_kwh: number
          day: string
          estimated_kwh: number
        }[]
      }
      get_sensor_readings_5min_multi: {
        Args: {
          _from: string
          _limit_per_meter?: number
          _meter_ids: string[]
          _to: string
        }
        Returns: {
          bucket: string
          meter_id: string
          value_avg: number
          value_max: number
          value_min: number
        }[]
      }
      get_tenant_status: { Args: { _tenant_id: string }; Returns: string }
      get_user_email: { Args: Record<PropertyKey, never>; Returns: string }
      get_user_partner_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_user_tenant_id: { Args: Record<PropertyKey, never>; Returns: string }
      guarded_cleanup_bridge_raw_samples: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      guarded_cleanup_sensor_readings_raw: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      guarded_rollup_meter_power_hourly: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      guarded_rollup_sensor_hourly: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      has_custom_permission: {
        Args: { _code: string; _user_id: string }
        Returns: boolean
      }
      has_location_access: {
        Args: { _location_id: string; _user_id: string }
        Returns: boolean
      }
      has_permission: {
        Args: { _permission_code: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      install_license_billing_schedule: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      is_app_tenant_user: { Args: { _user_id: string }; Returns: boolean }
      is_document_category_in_tenant: {
        Args: { _category_id: string; _tenant_id: string }
        Returns: boolean
      }
      is_own_profile: { Args: { profile_user_id: string }; Returns: boolean }
      is_partner_admin: { Args: { _user_id: string }; Returns: boolean }
      is_partner_member:
        | { Args: { _user_id: string }; Returns: boolean }
        | { Args: { _partner_id: string; _user_id: string }; Returns: boolean }
      is_portal_member: { Args: { _uid: string }; Returns: boolean }
      is_support_user: { Args: { _user_id: string }; Returns: boolean }
      is_tenant_member: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      issue_aicono_invoice: {
        Args: { p_invoice_id: string }
        Returns: {
          amount: number
          cancels_invoice_id: string | null
          created_at: string
          document_type: string
          due_date: string | null
          emailed_at: string | null
          emailed_to: string | null
          id: string
          invoice_kind: string
          invoice_number: string
          issued_at: string | null
          issued_by: string | null
          lexware_invoice_id: string | null
          license_payment_method: string | null
          line_items: Json | null
          module_total: number
          partner_id: string | null
          pdf_url: string | null
          period_end: string
          period_start: string
          source_ref: string | null
          status: string
          support_total: number
          tenant_id: string
          updated_at: string
          usage_delta: string | null
          usage_review: boolean
          vat_rate: number | null
        }
        SetofOptions: {
          from: "*"
          to: "tenant_invoices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      issue_partner_customer_invoice: {
        Args: { p_invoice: string }
        Returns: {
          amount: number
          cancels_invoice_id: string | null
          created_at: string
          document_type: string
          due_date: string | null
          emailed_at: string | null
          emailed_to: string | null
          id: string
          invoice_number: string
          issued_at: string | null
          issued_by: string | null
          line_items: NonNullable<Json>
          partner_id: string
          payment_method: string
          period_end: string
          period_start: string
          recipient_snapshot: Json | null
          sender_snapshot: Json | null
          source_ref: string
          status: string
          tenant_id: string
          vat_rate: number | null
        }
        SetofOptions: {
          from: "*"
          to: "partner_customer_invoices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      latest_meter_cumulative: {
        Args: { _meter_ids: string[] }
        Returns: {
          kwh_total: number
          meter_id: string
          reading_at: string
        }[]
      }
      latest_meter_cumulative__unscoped: {
        Args: { _meter_ids: string[] }
        Returns: {
          kwh_total: number
          meter_id: string
          reading_at: string
        }[]
      }
      license_discount_period_amount: {
        Args: {
          p_cadence: string
          p_end: string
          p_from: string
          p_list: number
          p_quantity: number
          p_sale: number
          p_start: string
          p_to: string
        }
        Returns: number
      }
      license_period_amount: {
        Args: {
          p_cadence: string
          p_end: string
          p_price: number
          p_quantity: number
          p_start: string
        }
        Returns: number
      }
      license_period_end: {
        Args: { p_cadence: string; p_day: string }
        Returns: string
      }
      license_sale_covers_booking: {
        Args: { p_sale: string }
        Returns: boolean
      }
      license_term_end: {
        Args: { p_months: number; p_start: string }
        Returns: string
      }
      merge_charge_point_into_station: {
        Args: { p_preview: Json; p_source_id: string; p_target_id: string }
        Returns: Json
      }
      merge_duplicate_meter: {
        Args: {
          _actor_user_id?: string
          _duplicate_id: string
          _master_id: string
        }
        Returns: Json
      }
      meter_access_bulk_selftest: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      meter_access_level: { Args: Record<PropertyKey, never>; Returns: string }
      meter_is_virtual: { Args: { _meter_id: string }; Returns: boolean }
      meter_read_scope_dates: {
        Args: { _from: string; _ids: string[]; _to: string }
        Returns: {
          scope_bounded: boolean
          scope_from: string
          scope_ids: string[]
          scope_to: string
        }[]
      }
      meter_read_scope_ts: {
        Args: { _from: string; _ids: string[]; _to: string }
        Returns: {
          scope_bounded: boolean
          scope_from: string
          scope_ids: string[]
          scope_to: string
        }[]
      }
      meter_scope_internal: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      meter_visibility_guard: {
        Args: Record<PropertyKey, never>
        Returns: {
          kind: string
          name: string
          problem: string
        }[]
      }
      meter_visibility_selftest: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      move_floor_to_building: {
        Args: { p_floor_id: string; p_target_location_id: string }
        Returns: undefined
      }
      next_adhoc_invoice_number: {
        Args: { _tenant_id: string }
        Returns: string
      }
      next_charging_invoice_number: {
        Args: { p_tenant_id: string; p_year: number }
        Returns: string
      }
      normalize_rfid_tag: {
        Args: { _mode: string; _raw: string }
        Returns: string
      }
      ocpp_static_limit_valid: { Args: { p: Json }; Returns: boolean }
      partner_has_tenant_access: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      partner_member_can: {
        Args: { _permission: string; _user_id: string }
        Returns: boolean
      }
      partner_reporting_growth: {
        Args: { _partner_id: string }
        Returns: {
          month_start: string
          mrr_eur: number
          tenants_total: number
        }[]
      }
      partner_reporting_modules: {
        Args: { _partner_id: string }
        Returns: {
          module_code: string
          tenants_count: number
        }[]
      }
      partner_reporting_overview: {
        Args: { _partner_id: string }
        Returns: Json
      }
      partner_set_custom_lines: {
        Args: { p_invoice: string; p_lines: Json }
        Returns: {
          amount: number
          cancels_invoice_id: string | null
          created_at: string
          document_type: string
          due_date: string | null
          emailed_at: string | null
          emailed_to: string | null
          id: string
          invoice_number: string
          issued_at: string | null
          issued_by: string | null
          line_items: NonNullable<Json>
          partner_id: string
          payment_method: string
          period_end: string
          period_start: string
          recipient_snapshot: Json | null
          sender_snapshot: Json | null
          source_ref: string
          status: string
          tenant_id: string
          vat_rate: number | null
        }
        SetofOptions: {
          from: "*"
          to: "partner_customer_invoices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      portal_roles: { Args: { _uid: string }; Returns: string[] }
      portal_set_user_roles: {
        Args: { _roles: string[]; _target: string }
        Returns: undefined
      }
      portal_staff_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          invited: boolean
          is_blocked: boolean
          last_sign_in_at: string
          name: string
          roles: string[]
          user_id: string
        }[]
      }
      portal_tenants_with_module: {
        Args: { p_module: string }
        Returns: {
          tenant_id: string
        }[]
      }
      preflight_license_sale: {
        Args: {
          p_cadence: string
          p_code: string
          p_kind: string
          p_payment: string
          p_price: number
          p_quantity: number
          p_request: string
          p_start: string
          p_tenant: string
        }
        Returns: string
      }
      purge_meter_power_readings_retention: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      readable_meter_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      readable_meter_windows: {
        Args: Record<PropertyKey, never>
        Returns: {
          bounded: boolean
          from_date: string
          meter_id: string
          to_date: string
          valid_from: string
          valid_to: string
        }[]
      }
      readable_meter_windows_bounded: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      readable_meter_windows_limited: {
        Args: Record<PropertyKey, never>
        Returns: {
          from_date: string
          meter_id: string
          to_date: string
          valid_from: string
          valid_to: string
        }[]
      }
      readable_meter_windows_unlimited: {
        Args: Record<PropertyKey, never>
        Returns: {
          meter_id: string
        }[]
      }
      readable_sensor_snapshots: {
        Args: { _ids: string[]; _since?: string }
        Returns: {
          fetched_at: string
          location_integration_id: string
          sensors: Json
        }[]
      }
      refresh_meter_daily_totals: {
        Args: {
          p_from: string
          p_meter_ids?: string[]
          p_tenant_id?: string
          p_to: string
        }
        Returns: number
      }
      refresh_meter_monthly_totals: {
        Args: {
          p_from: string
          p_meter_ids?: string[]
          p_tenant_id?: string
          p_to: string
        }
        Returns: number
      }
      refresh_meter_period_totals_5min: {
        Args: { p_from?: string; p_to?: string }
        Returns: number
      }
      refresh_meter_weekly_totals: {
        Args: {
          p_from: string
          p_meter_ids?: string[]
          p_tenant_id?: string
          p_to: string
        }
        Returns: number
      }
      release_gateway_refresh_lock: {
        Args: { p_integration_id: string; p_owner: string }
        Returns: undefined
      }
      reset_storage_pv_credit: {
        Args: { p_actor: Json; p_storage_id: string; p_tenant_id: string }
        Returns: Json
      }
      resolve_partner_branding_by_host: {
        Args: { _host: string }
        Returns: Json
      }
      revoke_user_meter_access: {
        Args: { p_meter_id: string; p_user_id: string }
        Returns: Json
      }
      rights_from_packages_selftest: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      rollup_meter_power_hourly: {
        Args: { p_lookback_hours?: number }
        Returns: number
      }
      rollup_sensor_daily: { Args: { lookback_days?: number }; Returns: number }
      rollup_sensor_hourly: {
        Args: { lookback_hours?: number }
        Returns: number
      }
      rollup_sensor_monthly: {
        Args: { lookback_months?: number }
        Returns: number
      }
      run_ems_cron_bundle: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      run_meter_power_hourly_backfill_guarded: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      save_station_energy_setup: {
        Args: {
          p_actor: Json
          p_charge_point: Json
          p_charge_point_id: string
          p_house_fuse_a: number
          p_storage: Json
          p_tenant_id: string
        }
        Returns: Json
      }
      set_charge_point_usage_type: {
        Args: { p_charge_point_id: string; p_usage_type: string }
        Returns: Json
      }
      set_connector_charging_mode: {
        Args: { p_connector_id: string; p_mode: string }
        Returns: Json
      }
      set_license_sale_term: {
        Args: { p_auto_renew: boolean; p_sale: string; p_term_months: number }
        Returns: undefined
      }
      set_meter_visibility: {
        Args: { p_meter_id: string; p_mode: string }
        Returns: Json
      }
      set_partner_invoice_status: {
        Args: { p_invoice: string; p_status: string }
        Returns: undefined
      }
      set_tenant_invoice_options: {
        Args: { p_leitweg: string; p_self: boolean; p_tenant: string }
        Returns: undefined
      }
      set_tenant_module_grant: {
        Args: {
          p_grant: boolean
          p_module: string
          p_reason: string
          p_tenant: string
        }
        Returns: Json
      }
      set_tenant_package_billing: {
        Args: { p_enabled: boolean; p_individual: string[]; p_tenant: string }
        Returns: string
      }
      set_user_meter_access: {
        Args: {
          p_meter_id: string
          p_user_id: string
          p_valid_from?: string
          p_valid_to?: string
        }
        Returns: Json
      }
      set_user_meter_access_bulk: {
        Args: { p_changes: Json; p_user_id: string }
        Returns: Json
      }
      snapshot_charge_point_uptime: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      snapshot_tenant_usage: { Args: { p_day?: string }; Returns: number }
      station_connection: {
        Args: { p_data_source: string; p_ocpp_link: string }
        Returns: string
      }
      tenant_module_sources: {
        Args: { p_tenant: string }
        Returns: {
          ended_on: string
          kind: string
          module_code: string
          ref: string
          valid: boolean
        }[]
      }
      tenant_package_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      tenants_with_module: {
        Args: { p_module: string }
        Returns: {
          tenant_id: string
        }[]
      }
      touch_location_integration_sync: {
        Args: { _id: string; _min_interval_seconds?: number; _status: string }
        Returns: undefined
      }
      try_acquire_gateway_refresh_lock: {
        Args: {
          p_integration_id: string
          p_owner: string
          p_ttl_seconds?: number
        }
        Returns: boolean
      }
      validate_package_sale_input: {
        Args: {
          p_code: string
          p_kind: string
          p_quantity: number
          p_tenant: string
        }
        Returns: undefined
      }
    }
    Enums: {
      adhoc_payment_state:
        | "created"
        | "preauth_pending"
        | "preauth_ok"
        | "preauth_failed"
        | "charging"
        | "capture_pending"
        | "captured"
        | "partially_refunded"
        | "refunded"
        | "cancelled"
        | "failed"
      adhoc_rule_scope: "tenant" | "group" | "charge_point"
      app_role:
        | "admin"
        | "user"
        | "super_admin"
        | "sales_partner"
        | "community_member"
        | "partner_admin"
        | "partner_user"
        | "portal_commercial"
        | "portal_technical"
      bridge_connection_kind: "lan" | "cloud_dns" | "remote_connect"
      bridge_event_severity: "debug" | "info" | "warn" | "error"
      bridge_worker_status: "online" | "degraded" | "offline" | "disabled"
      device_class:
        | "meter"
        | "gateway"
        | "power_supply"
        | "network_switch"
        | "router"
        | "addon_module"
        | "cable"
        | "accessory"
        | "misc"
      dlm_device_kind:
        | "charge_point"
        | "heat_pump"
        | "battery"
        | "generic_actuator"
      document_scope:
        | "tenant"
        | "location"
        | "meter"
        | "charge_point"
        | "gateway_device"
        | "energy_storage"
        | "energy_supplier_invoice"
      energy_type: "strom" | "gas" | "waerme" | "wasser"
      location_type: "einzelgebaeude" | "gebaeudekomplex" | "sonstiges"
      location_usage_type:
        | "verwaltungsgebaeude"
        | "universitaet"
        | "schule"
        | "kindertageseinrichtung"
        | "sportstaette"
        | "jugendzentrum"
        | "sonstiges"
        | "gewerbe"
        | "privat"
      ocpi_role: "CPO" | "EMSP" | "HUB"
      partner_member_role: "partner_admin" | "partner_user"
      payment_event_direction: "inbound" | "outbound"
      payment_provider_env: "sandbox" | "production"
      payment_provider_type: "ccv" | "nayax" | "payter" | "adyen" | "other"
      payment_terminal_status:
        | "unknown"
        | "online"
        | "offline"
        | "disabled"
        | "error"
      savings_baseline_source:
        | "auto_from_meters"
        | "manual_override"
        | "invoice_based"
      savings_contract_status: "draft" | "active" | "paused" | "terminated"
      savings_price_basis: "current_year_avg" | "contract_fixed"
      savings_settlement_status:
        | "draft"
        | "approved"
        | "invoiced"
        | "paid"
        | "void"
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
      adhoc_payment_state: [
        "created",
        "preauth_pending",
        "preauth_ok",
        "preauth_failed",
        "charging",
        "capture_pending",
        "captured",
        "partially_refunded",
        "refunded",
        "cancelled",
        "failed",
      ],
      adhoc_rule_scope: ["tenant", "group", "charge_point"],
      app_role: [
        "admin",
        "user",
        "super_admin",
        "sales_partner",
        "community_member",
        "partner_admin",
        "partner_user",
        "portal_commercial",
        "portal_technical",
      ],
      bridge_connection_kind: ["lan", "cloud_dns", "remote_connect"],
      bridge_event_severity: ["debug", "info", "warn", "error"],
      bridge_worker_status: ["online", "degraded", "offline", "disabled"],
      device_class: [
        "meter",
        "gateway",
        "power_supply",
        "network_switch",
        "router",
        "addon_module",
        "cable",
        "accessory",
        "misc",
      ],
      dlm_device_kind: [
        "charge_point",
        "heat_pump",
        "battery",
        "generic_actuator",
      ],
      document_scope: [
        "tenant",
        "location",
        "meter",
        "charge_point",
        "gateway_device",
        "energy_storage",
        "energy_supplier_invoice",
      ],
      energy_type: ["strom", "gas", "waerme", "wasser"],
      location_type: ["einzelgebaeude", "gebaeudekomplex", "sonstiges"],
      location_usage_type: [
        "verwaltungsgebaeude",
        "universitaet",
        "schule",
        "kindertageseinrichtung",
        "sportstaette",
        "jugendzentrum",
        "sonstiges",
        "gewerbe",
        "privat",
      ],
      ocpi_role: ["CPO", "EMSP", "HUB"],
      partner_member_role: ["partner_admin", "partner_user"],
      payment_event_direction: ["inbound", "outbound"],
      payment_provider_env: ["sandbox", "production"],
      payment_provider_type: ["ccv", "nayax", "payter", "adyen", "other"],
      payment_terminal_status: [
        "unknown",
        "online",
        "offline",
        "disabled",
        "error",
      ],
      savings_baseline_source: [
        "auto_from_meters",
        "manual_override",
        "invoice_based",
      ],
      savings_contract_status: ["draft", "active", "paused", "terminated"],
      savings_price_basis: ["current_year_avg", "contract_fixed"],
      savings_settlement_status: [
        "draft",
        "approved",
        "invoiced",
        "paid",
        "void",
      ],
    },
  },
} as const
