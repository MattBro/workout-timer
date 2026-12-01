/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** PostHog project API key (public, safe to ship in the client bundle). */
  readonly VITE_POSTHOG_KEY?: string;
  /** Ingestion host. Defaults to https://us.i.posthog.com; use https://eu.i.posthog.com for EU projects. */
  readonly VITE_POSTHOG_HOST?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
