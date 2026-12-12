import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

// ---------------------------------------------------------------- types (mirror backend/app/schemas.py)
export type Level = "high" | "mid" | "low";
export type Programme = "IDPOOR" | "HEF" | "NSSF" | "FAMILY_PACKAGE";
export type FieldName = "coverage" | "shock" | "identity" | "payment";
export const PROGRAMMES: Programme[] = ["IDPOOR", "HEF", "NSSF", "FAMILY_PACKAGE"];
export const FIELDS: FieldName[] = ["coverage", "shock", "identity", "payment"];

export interface Person { id: string; name?: string | null; name_kh?: string | null }
export interface DirectoryPerson extends Person { event: string }
export interface ProgStatus { status: string; owner: string; valid_until?: string; record?: string; scope?: "household" | "person" }
export interface Shock { id: string; type: string; date: string; area_id: string }
export interface Hint { code: string; level: Level; shock?: string }
export interface Area { id: string; kh?: string | null; en?: string | null }
export interface Identity { person_status?: string | null; docs: { type: string; status: string }[] }
export interface Profile {
  person: Person; granted: FieldName[]; consent: { id?: string; expires_at?: string; mode?: string };
  households: string[]; coverage?: Record<Programme, ProgStatus>; shocks?: Shock[];
  referrals?: { status: string; priority: string }[]; area?: Area; identity?: Identity;
  payments?: { program: string; status: string }[]; hints: Hint[]; score: number; level: Level;
}
export interface ClinicView { person: Person; granted: string[]; consent: Profile["consent"]; coverage: Record<Programme, ProgStatus>; hints: Hint[] }
export interface AuditEntry { ts: string; actor: string; purpose: string; consent_id?: string; owners: string[]; decision: string; calls: number }
export interface ConsentRow { id: string; person_id: string; mode: string; fields: FieldName[]; created_at: string; expires_at: string; revoked_at?: string; active: boolean }
export interface AuditOut { entries: AuditEntry[]; consents: ConsentRow[] }

// ---------------------------------------------------------------- fetch
export class ApiError extends Error {
  constructor(public status: number, public code: string, public detail?: string) { super(code); }
  get noConsent() { return this.status === 403 && this.code === "no_consent"; }
}

async function request<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(path, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, j.error ?? (r.status === 422 ? "invalid" : String(r.status)), j.detail && typeof j.detail === "string" ? j.detail : undefined);
  return j as T;
}

// ---------------------------------------------------------------- queries
// Each profile read is written to the audit trail, so don't refetch on focus/mount.
const noRetry = (n: number, e: unknown) => !(e instanceof ApiError && e.status < 500) && n < 1;

export const useDirectory = () => useQuery({ queryKey: ["directory"], queryFn: () => request<DirectoryPerson[]>("/api/directory"), staleTime: Infinity });
export const useProfile = (pid: string) => useQuery({ queryKey: ["me", pid], queryFn: () => request<Profile>(`/api/me/${pid}`), enabled: !!pid, retry: noRetry });
export const useClinic = (pid: string) => useQuery({ queryKey: ["clinic", pid], queryFn: () => request<ClinicView>(`/api/clinic/${pid}`), enabled: !!pid, retry: noRetry });
export const useCases = () => useQuery({ queryKey: ["cases"], queryFn: () => request<Profile[]>("/api/cases"), retry: noRetry });
export const useAudit = (pid: string) => useQuery({ queryKey: ["audit", pid], queryFn: () => request<AuditOut>(`/api/audit/${pid}`), enabled: !!pid, staleTime: 0 });

// ---------------------------------------------------------------- mutations
function useConsentMutation<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries() });
}
export const useGrant = () => useConsentMutation((v: { person_id: string; mode: "self" | "clinic" | "assisted"; fields: FieldName[] }) => request("/api/consent", v));
export const useRevoke = () => useConsentMutation((v: { person_id: string }) => request("/api/consent/revoke", v));
export const useSeed = () => useConsentMutation<void, { enrolled: number }>(() => request<{ enrolled: number }>("/api/demo/seed", {}));
