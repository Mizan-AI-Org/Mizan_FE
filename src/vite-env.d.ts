/// <reference types="vite/client" />

// Augment Vite's env typing so TS recognizes our variables
interface ImportMetaEnv {
  readonly VITE_REACT_APP_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}