
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_INACTIVITY_TIMEOUT_MIN?: string
  readonly VITE_APP_TIMEZONE?: string
  readonly VITE_DATA_MODE?: string
  readonly VITE_MOCK_ADMIN_EMAIL?: string
  readonly VITE_MOCK_ADMIN_PASSWORD?: string
  readonly VITE_MOCK_ADMIN_NAME?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
