/// <reference types="vite/client" />
import type { AkunMuseAPI } from '../../shared/types'

declare global {
  interface Window {
    akunMuse: AkunMuseAPI
  }
}

export {}
