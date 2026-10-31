import { getBackendBuildInfoRaw, type BackendBuildInfo } from '@/api'

export interface BuildInfoState {
  frontendVersion: string
  frontendBuildRef: string
  backendVersion: string
  backendBuildRef: string
  backendImageName: string | null
  backendImageTag: string | null
  backendImageDigest: string | null
  backendImageReference: string | null
}

let cachedPromise: Promise<BuildInfoState> | null = null

function shortRef(value: string | undefined): string {
  if (!value) return 'unknown'
  if (value.length <= 12) return value
  return value.slice(0, 12)
}

export async function getBuildInfo(): Promise<BuildInfoState> {
  if (!cachedPromise) {
    cachedPromise = (async () => {
      const frontendVersion = String(import.meta.env.VITE_APP_VERSION || 'unknown')
      const frontendBuildRef = shortRef(String(import.meta.env.VITE_BUILD_REF || 'unknown'))

      const backendInfo: BackendBuildInfo | null = await getBackendBuildInfoRaw()
      const backendVersion = backendInfo?.appVersion || 'unknown'
      const backendBuildRef = shortRef(backendInfo?.buildRef || 'unknown')
      const backendImageName = backendInfo?.imageName || null
      const backendImageTag = backendInfo?.imageTag || null
      const backendImageDigest = backendInfo?.imageDigest || null
      const backendImageReference = backendImageTag
        ? `${backendImageName || 'ghcr.io/viktor-c/patientoutcome-backend'}:${backendImageTag}`
        : null

      return {
        frontendVersion,
        frontendBuildRef,
        backendVersion,
        backendBuildRef,
        backendImageName,
        backendImageTag,
        backendImageDigest,
        backendImageReference,
      }
    })()
  }

  return cachedPromise
}
