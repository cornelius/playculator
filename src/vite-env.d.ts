/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The repository URL, set by the deploy so a PR preview can link to its pull request. */
  readonly VITE_REPO_URL?: string
}
