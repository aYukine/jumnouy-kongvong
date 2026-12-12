import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

// ---------------------------------------------------------------- types (mirror backend/app/schemas.py)
export type Level = "high" | "mid" | "low";
export type Kind = "clinic" | "social" | "planning" | "nssf" | "identity";
export type Programme = "IDPOOR" | "HEF" | "NSSF" | "FAMILY_PACKAGE";
export type FieldName = "coverage" | "shock" | "identity" | "payment";
export const PROGRAMMES: Programme[] = ["IDPOOR", "HEF", "NSSF", "FAMILY_PACKAGE"];
export type ItemName = Programme | "shock" | "identity" | "payment";


export interface Person { id: string; name?: string | null; name_kh?: string | null }
export interface Institution { id: string; kind: Kind; name_en: string; name_kh: string; ministry: string; area_en?: string; area_kh?: string }
export interface SessionOut { role?: "citizen" | "institution"; person?: Person; institution?: Institution }
export interface CardOut { name: string; name_kh: string; number: string; verified: string[] }
export interface ProgStatus { status: string; owner: string; valid_until?: string; record?: string; scope?: "household" | "person" }
export type Coverage = Partial<Record<Programme, ProgStatus>>;
export interface Shock { id: string; type: string; date: string; area_id: string }
export interface Hint { code: string; level: Level; shock?: string }
export interface Area { id: string; kh?: string | null; en?: string | null }
export interface Identity { person_status?: string | null; docs: { type: string; status: string }[] }
export interface Referral { status: string; priority: string }
export interface Payment { program: string; status: string }
export interface Profile {
  person: Person; granted: FieldName[]; households: number; coverage?: Coverage; shocks?: Shock[]; referrals?: Referral[];
  area?: Area; identity?: Identity; payments?: Payment[]; hints: Hint[]; score: number; level: Level;
}
/** What this TYPE of institution is approved to receive; `share.expires_at` is the end of the visit window (the lifeline). */
export interface ScanOut {
  kind: Kind; institution: Institution; share: { id: string; expires_at: string; items: ItemName[] }; person: Person;
  coverage?: Coverage; shocks?: Shock[]; referrals?: Referral[]; area?: Area; households?: number;
  identity?: Identity; payments?: Payment[]; hints: Hint[]; score?: number; level?: Level;
}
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
export const useCitizenLogin = () => useAuthMutation((v: { card: string }) => request<SessionOut>("/api/auth/citizen", v));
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
export const useMyLog = () => useQuery({ queryKey: ["log"], queryFn: () => request<LogOut>("/api/me/log"), staleTime: 0, retry: noRetry });
/** The QR rotates: a fresh code is fetched on a timer; the old one dies server-side after QR_TTL. */
export const QR_REFRESH_MS = 25_000;
export const useQr = () => useQuery({ queryKey: ["qr"], queryFn: () => request<{ code: string; ttl: number }>("/api/me/qr"), refetchInterval: QR_REFRESH_MS, staleTime: 0, gcTime: 0, retry: noRetry });
export function useEndAccess() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => request("/api/me/revoke", {}), onSuccess: () => { qc.invalidateQueries({ queryKey: ["log"] }); qc.invalidateQueries({ queryKey: ["qr"] }); } });
}

// ---------------------------------------------------------------- institution
export const useScan = () => useMutation({ mutationFn: (code: string) => request<ScanOut>("/api/scan", { code }) });
/** Polled while a result is on screen: when the QR ends or expires the screen wipes itself. */
export const useScanStatus = (id: string | undefined) =>
  useQuery({ queryKey: ["scan-status", id], queryFn: () => request<{ active: boolean; expires_at: string }>(`/api/scan/status/${id}`), enabled: !!id, refetchInterval: 4000, staleTime: 0, gcTime: 0, retry: false });
