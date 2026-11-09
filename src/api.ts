import { Configuration, UserApi, FormApi, PatientApi, PatientCaseApi, ConsultationApi, CodeApi, FormtemplateApi, KioskApi, SurgeryApi, BlueprintApi, StatisticsApi, FeedbackApi, UserDepartmentApi, BackupApi, SettingsApi, SetupApi, CaseContactApi } from '@/api/';
import { authMiddleware } from '@/middleware/authMiddleware';
import { notFoundMiddleware } from '@/middleware/notFoundMiddleware';
import { resolveApiBaseUrl } from '@/utils/apiBaseUrl';

// Create a new configuration with the explicit API basePath and auth middleware.
// The basePath is resolved from runtime config (window.__APP_CONFIG__.VITE_API_URL)
// or build-time env (VITE_API_URL) without automatic host fallback.
const defaultBase = resolveApiBaseUrl(import.meta.env.VITE_API_URL);

/** The configured API base path – used by composables that need raw fetch calls. */
export const apiBasePath = defaultBase;

const fileName = "src/api.ts";

const apiConfig = new Configuration({
  basePath: defaultBase,
  credentials: "include",
  middleware: [authMiddleware, notFoundMiddleware]
});
console.debug(fileName + " API Base Path:", apiConfig.basePath);
console.debug(fileName + " API Config:", apiConfig);
console.debug(fileName + " Default Base:", defaultBase);
console.debug(fileName + " Environment, base URL:", import.meta.env.BASE_URL);

// Create API instances with the custom configuration
export const userApi = new UserApi(apiConfig)
export const patientApi = new PatientApi(apiConfig) // Assuming you have a PatientApi similar to UserApi
export const formApi = new FormApi(apiConfig)
export const consultationApi = new ConsultationApi(apiConfig)
export const codeApi = new CodeApi(apiConfig)
export const patientCaseApi = new PatientCaseApi(apiConfig) // Assuming you have a PatientCaseApi similar to UserApi
export const caseApi = new PatientCaseApi(apiConfig) // Alias for patientCaseApi
export const caseContactApi = new CaseContactApi(apiConfig)
export const formtemplateApi = new FormtemplateApi(apiConfig)
export const kioskApi = new KioskApi(apiConfig)
export const surgeryApi = new SurgeryApi(apiConfig)
export const blueprintApi = new BlueprintApi(apiConfig)
export const statisticsApi = new StatisticsApi(apiConfig)
export const feedbackApi = new FeedbackApi(apiConfig)
export const userDepartmentApi = new UserDepartmentApi(apiConfig)
export const backupApi = new BackupApi(apiConfig)
export const settingsApi = new SettingsApi(apiConfig)
export const setupApi = new SetupApi(apiConfig)

export * from '@/api/index'; // Export all APIs and models from the index file

/**
 * Check if a username is available.
 * Temporary wrapper until the OpenAPI client is regenerated.
 */
export async function checkUsernameAvailability(username: string) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/user/check-username/${encodeURIComponent(username)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to check username: ${res.status} ${res.statusText}: ${text}`);
  }
  const data = await res.json();
  return {
    success: true,
    responseObject: data,
  };
}

/**
 * Admin helper to update a user by username by calling the API path that includes the username.
 * Fallback for cases where the standard update endpoint updates the current session user.
 */
export async function updateUserByUsername(username: string, payload: object) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/user/username/${encodeURIComponent(username)}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to update user by username: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}

/**
 * Update the externalAccessCodeLife setting for a department.
 * Only callable by users with doctor+ role who belong to the department.
 */
export async function updateDepartmentCodeLife(departmentId: string, externalAccessCodeLife: string) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/userDepartment/${encodeURIComponent(departmentId)}/code-life`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ externalAccessCodeLife }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to update department code life: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}

export async function updateDepartmentConsultationAccessWindow(
  departmentId: string,
  consultationAccessDaysBefore: number,
  consultationAccessDaysAfter: number,
) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/userDepartment/${encodeURIComponent(departmentId)}/consultation-access-window`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ consultationAccessDaysBefore, consultationAccessDaysAfter }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to update department consultation access window: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}

/**
 * Re-deploy form templates and department mappings on an already deployed backend.
 * Requires an authenticated admin session and forceSeeding enabled by backend policy.
 */
export async function redeployFormTemplates() {
  const base = apiConfig.basePath ?? '';
  const normalizedBase = base.replace(/\/$/, '');
  const forceSeedingQuery = '?forceSeeding=true';

  const endpoints = [
    `${normalizedBase}/seed/formTemplate${forceSeedingQuery}`,
    `${normalizedBase}/seed/department-formtemplate-mappings${forceSeedingQuery}`,
  ];

  for (const url of endpoints) {
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'include',
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Failed to redeploy form templates: ${res.status} ${res.statusText}: ${text}`);
    }
  }

  return { success: true };
}

export async function activateCodeForCase(code: string, caseId: string) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/form-access-code/activate/${encodeURIComponent(code)}/case/${encodeURIComponent(caseId)}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to activate code for patient case: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}

export async function getActiveCodeForCase(caseId: string) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/form-access-code/active/case/${encodeURIComponent(caseId)}`;
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to get active code for case: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}

export async function renewCode(code: string) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/form-access-code/renew/${encodeURIComponent(code)}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to renew code: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}

export async function setCodeActivationStart(code: string, activatedOn: string) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/form-access-code/activation-start/${encodeURIComponent(code)}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ activatedOn }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to set code activation start: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}

export async function updateCodeValidity(code: string, activatedOn: string, expiresOn: string) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/form-access-code/validity/${encodeURIComponent(code)}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ activatedOn, expiresOn }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to update code validity: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}

export async function resetConsultationFormsByCode(code: string) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/form-access-code/reset-consultation/${encodeURIComponent(code)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to reset consultation forms: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}

export async function archiveCode(code: string) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/form-access-code/${encodeURIComponent(code)}/archive`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to archive code: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}

export async function restoreCode(code: string) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/form-access-code/${encodeURIComponent(code)}/restore`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to restore code: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}

export async function getExpiringCaseCodes(months = 6) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/form-access-code/expiring?months=${months}`;
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to get expiring codes: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}

export async function extendCaseCodeExpiration(code: string) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/form-access-code/${encodeURIComponent(code)}/extend`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to extend code expiration: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}
export interface CodeAvailabilityStatus {
  hasActiveConsultation: boolean
  hasAnyConsultations: boolean
  nextConsultationDate: string | null
  nextAccessWindowStart: string | null
  notificationsAvailable: boolean
}

export async function getCodeAvailabilityStatus(code: string): Promise<CodeAvailabilityStatus> {
  const base = apiConfig.basePath ?? ''
  const url = `${base.replace(/\/$/, '')}/form-access-code/availability/${encodeURIComponent(code)}`
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Failed to get code availability status: ${res.status} ${res.statusText}: ${text}`)
  }

  return await res.json() as CodeAvailabilityStatus
}

export async function getCodeAccessLogs(code: string) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/form-access-code/${encodeURIComponent(code)}/access-logs`;
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to get code access logs: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}

export async function getCodeAccessStatistics(code: string) {
  const base = apiConfig.basePath ?? '';
  const url = `${base.replace(/\/$/, '')}/form-access-code/${encodeURIComponent(code)}/statistics`;
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to get code access statistics: ${res.status} ${res.statusText}: ${text}`);
  }
  return await res.json();
}

/**
 * Lightweight session health probe.  Calls `GET /user/session` and returns:
 * - `{ authenticated: true, username, expiresAt }` when the session is active
 * - `{ authenticated: false }` when the server returns 401
 * - `null` when a network error occurs (treat as "unknown – do not force logout")
 *
 * Because `rolling: true` is active on the backend, this call also refreshes the
 * session cookie lifetime on the server.
 */
export async function checkSessionRaw(): Promise<
  { authenticated: true; username: string | null; expiresAt: string } |
  { authenticated: false } |
  null
> {
  try {
    const base = (apiConfig.basePath ?? '').replace(/\/$/, '');
    const res = await fetch(`${base}/user/session`, { credentials: 'include' });
    if (res.status === 401) return { authenticated: false };
    if (!res.ok) return null; // network/server error – don't force logout
    const json = await res.json();
    const obj = json?.responseObject;
    if (obj?.authenticated) {
      return { authenticated: true, username: obj.username ?? null, expiresAt: obj.expiresAt };
    }
    return { authenticated: false };
  } catch {
    return null; // network unavailable – don't force logout
  }
}

export interface BackendBuildInfo {
  appVersion: string;
  buildRef: string;
  builtAt: string | null;
  startedAt: string;
  imageName: string | null;
  imageTag: string | null;
  imageDigest: string | null;
}

export async function getBackendBuildInfoRaw(): Promise<BackendBuildInfo | null> {
  try {
    const base = (apiConfig.basePath ?? '').replace(/\/$/, '');
    const res = await fetch(`${base}/health-check/build-info`, { credentials: 'include' });
    if (!res.ok) return null;
    const json = await res.json() as { responseObject?: BackendBuildInfo };
    return json?.responseObject ?? null;
  } catch {
    return null;
  }
}
