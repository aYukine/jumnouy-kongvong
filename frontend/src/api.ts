import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

// ---------------------------------------------------------------- types (mirror backend/app/schemas.py)
export type Level = "high" | "mid" | "low";
export type Kind = "clinic" | "social" | "planning" | "nssf" | "identity" | "hospital" | "school" | "business" | "transport" | "commune" | "counter" | "flood";
export type Programme = "IDPOOR" | "HEF" | "NSSF" | "FAMILY_PACKAGE";
export type FieldName = "coverage" | "shock" | "identity" | "payment";
export const PROGRAMMES: Programme[] = ["IDPOOR", "HEF", "NSSF", "FAMILY_PACKAGE"];
export type ItemName = Programme | "shock" | "identity" | "payment";


export interface Person { id: string; name?: string | null; name_kh?: string | null }
export interface Institution { id: string; kind: Kind; name_en: string; name_kh: string; ministry: string; area_en?: string; area_kh?: string }
export interface SessionOut { role?: "citizen" | "institution"; person?: Person; institution?: Institution }
export interface CardOut { name: string; name_kh: string; number: string; verified: string[]; has_pin: boolean; photo: string }
export interface ProgStatus { status: string; owner: string; valid_until?: string; record?: string; scope?: "household" | "person"; program_record_ref?: string; assessed_on?: string; basis?: string }
export type Coverage = Partial<Record<Programme, ProgStatus>>;
export interface Shock { id: string; type: string; date: string; area_id: string; source_ref?: string }
export interface Area { id: string; kh?: string | null; en?: string | null }
export interface Identity { person_status?: string | null; docs: { type: string; status: string; id?: string; document_ref?: string; issued_date?: string; expired_date?: string }[] }
export interface Referral { status: string; priority: string; id?: string; shock_event_id?: string }
export interface Payment { program: string; status: string; id?: string; amount?: string; currency?: string; payment_ref?: string }
export interface IdCard { photo: string; number?: string; dob?: string; gender?: string; issued?: string; expires?: string }
export interface Profile {
  person: Person; card?: IdCard; granted: FieldName[]; households: number; coverage?: Coverage; shocks?: Shock[]; referrals?: Referral[];
  area?: Area; identity?: Identity; payments?: Payment[];
}
/** Sections beyond coverage/shocks/ID/payments. A citizen gets all of them (/api/me/more); an institution only those its type is approved for. */
export interface Sections {
  education?: { id?: string; exam_ref?: string; type: string; year: string; result: string; grade?: string }[];
  clinical?: { summaries: { id?: string; facility_id?: string; date: string; vaccination?: string; allergies?: string; blood_group?: string; follow_up_on?: string }[]; appointments: { id?: string; time: string; status: string }[]; referrals: { id?: string; status: string }[] };
  business?: { id?: string; registration?: string; name: string; status: string; activity_en?: string; activity_kh?: string; tax: { id?: string; tin?: string; status: string }[]; patents: { id?: string; tin?: string; year: number; status: string; valid_until: string }[] }[];
  vehicles?: { id?: string; registration_ref?: string; vin?: string; type: string; status: string; plate?: string; brand?: string; model?: string; inspection?: string; inspection_expires?: string }[];
  residences?: { id?: string; household_id?: string; status: string; since: string; until?: string; area: Area }[];
  civil?: { records: { id?: string; certificate_ref?: string; type: string; status: string; registered_on?: string }[]; births: { id?: string; birth_date: string; status: string }[] };
  lostid?: { id?: string; document_id?: string; status: string; reported_at: string }[];
  applications?: { id?: string; service_id?: string; related_record_id?: string; service: string; type: string; status: string; submitted_at: string; evidence?: { type: string; found: boolean | null } }[];
  flood?: { area?: Area; hit: boolean; alerts: { id?: string; title: string; severity: string; starts_at: string }[]; incidents: { id?: string; status: string; severity: string }[] };
}
/** What this TYPE of institution is approved to receive; `share.expires_at` is the end of the visit window (the lifeline). */
export interface ScanOut extends Sections {
  kind: Kind; institution: Institution; share: { id: string; expires_at: string; items: ItemName[] }; person: Person; card?: IdCard;
  coverage?: Coverage; shocks?: Shock[]; referrals?: Referral[]; area?: Area; households?: number;
  identity?: Identity; payments?: Payment[]; score?: number; level?: Level;
}
export interface ScanRequest { institution: Institution; share: { id: string; status: VisitStatus; expires_at: string } }
export type VisitStatus = "pending" | "approved" | "denied" | "ended";
export interface PendingRequest { id: string; institution: Institution; items: string[]; expires_at: string }
export interface LogEntry { ts: string; institution_id: string; kind?: Kind; name_en: string; name_kh: string; purpose: string; owners: string[]; decision: string; calls: number }
export interface GrantRow { id: string; institution_id: string; kind?: Kind; name_en: string; name_kh: string; created_at: string; expires_at: string; active: boolean }
export interface LogOut { entries: LogEntry[]; grants: GrantRow[] }

// ---------------------------------------------------------------- fetch
export class ApiError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

async function request<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(path, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, j.error ?? (r.status === 401 ? "unauthorized" : r.status === 422 ? "invalid" : "error"));
  return j as T;
}

const noRetry = (n: number, e: unknown) => !(e instanceof ApiError && e.status < 500) && n < 1;

// ---------------------------------------------------------------- session + auth
export const useSession = () => useQuery({ queryKey: ["session"], queryFn: () => request<SessionOut>("/api/auth/session"), staleTime: Infinity, retry: noRetry });

export const useCheckCard = () => useMutation({ mutationFn: (card: string) => request<CardOut>("/api/auth/card", { card }) });

/** Switch who is signed in. Set the session FIRST so everything mounted updates at once, then drop the previous
 *  person's data. (queryClient.clear() would detach mounted components from the session query and leave the UI stale.) */
function resetTo(qc: QueryClient, session: SessionOut) {
  qc.setQueryData(["session"], session);
  qc.removeQueries({ predicate: q => q.queryKey[0] !== "session" });
}

function useAuthMutation<V>(fn: (v: V) => Promise<SessionOut>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: s => resetTo(qc, s) });
}
export const useCitizenLogin = () => useAuthMutation((v: { card: string; pin: string; face?: "simulated" }) => request<SessionOut>("/api/auth/citizen", v));
export const useInstitutionLogin = () => useAuthMutation((v: { institution_id: string; passcode: string }) => request<SessionOut>("/api/auth/institution", v));
/** Optimistic: the screen signs out immediately; the request finishes in the background (and undoes it if it fails). */
export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => request("/api/auth/logout", {}),
    onMutate: async () => { await qc.cancelQueries(); resetTo(qc, {}); },
    onError: () => qc.invalidateQueries({ queryKey: ["session"] }),
  });
}

// ---------------------------------------------------------------- citizen (own data only)
export const useMe = () => useQuery({ queryKey: ["me"], queryFn: () => request<Profile>("/api/me"), retry: noRetry });
export const useMore = () => useQuery({ queryKey: ["more"], queryFn: () => request<Sections>("/api/me/more"), staleTime: 30_000, retry: noRetry });
export const useMyLog = () => useQuery({ queryKey: ["log"], queryFn: () => request<LogOut>("/api/me/log"), staleTime: 0, retry: noRetry });
/** The QR rotates: a fresh code is fetched on a timer; the old one dies server-side after QR_TTL. */
export const QR_REFRESH_MS = 25_000;
export const useQr = () => useQuery({ queryKey: ["qr"], queryFn: () => request<{ code: string; ttl: number }>("/api/me/qr"), refetchInterval: QR_REFRESH_MS, staleTime: 0, gcTime: 0, retry: noRetry });
/** Who is asking to see my data right now (polled while I am signed in). */
export const useRequests = (enabled: boolean) =>
  useQuery({ queryKey: ["requests"], queryFn: () => request<{ requests: PendingRequest[] }>("/api/me/requests"), enabled, refetchInterval: 2000, staleTime: 0, gcTime: 0, retry: false });
export function useAnswer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; approve: boolean; pin?: string }) => request(`/api/me/requests/${v.id}`, { approve: v.approve, pin: v.pin }),
    onSettled: () => { for (const k of ["requests", "log", "qr"]) qc.invalidateQueries({ queryKey: [k] }); },
  });
}
export function useEndAccess() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => request("/api/me/revoke", {}), onSuccess: () => { qc.invalidateQueries({ queryKey: ["log"] }); qc.invalidateQueries({ queryKey: ["qr"] }); } });
}

// ---------------------------------------------------------------- institution
export const useScan = () => useMutation({ mutationFn: (code: string) => request<ScanRequest>("/api/scan", { code }) });
/** The data itself: the server only answers once the citizen has approved. */
export const useScanData = () => useMutation({ mutationFn: (id: string) => request<ScanOut>(`/api/scan/result/${id}`) });
/** Polled while the institution waits for the citizen's answer. */
export const useApproval = (id: string | undefined) =>
  useQuery({ queryKey: ["approval", id], queryFn: () => request<{ status: VisitStatus }>(`/api/scan/status/${id}`), enabled: !!id, refetchInterval: 1500, staleTime: 0, gcTime: 0, retry: false });
/** Polled while a result is on screen: when the QR ends or expires the screen wipes itself. */
export const useScanStatus = (id: string | undefined) =>
  useQuery({ queryKey: ["scan-status", id], queryFn: () => request<{ status: VisitStatus; active: boolean; expires_at: string }>(`/api/scan/status/${id}`), enabled: !!id, refetchInterval: 4000, staleTime: 0, gcTime: 0, retry: false });
