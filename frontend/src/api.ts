import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

// ---------------------------------------------------------------- types (mirror backend/app/schemas.py)
export type Level = "high" | "mid" | "low";
export type Kind = "clinic" | "social" | "planning" | "nssf" | "identity";
export type Programme = "IDPOOR" | "HEF" | "NSSF" | "FAMILY_PACKAGE";
export type FieldName = "coverage" | "shock" | "identity" | "payment";
export const PROGRAMMES: Programme[] = ["IDPOOR", "HEF", "NSSF", "FAMILY_PACKAGE"];
export type ItemName = Programme | "shock" | "identity" | "payment";
/** Everything a citizen may choose to show. Nothing is pre-selected. */
export const ITEMS: ItemName[] = ["IDPOOR", "HEF", "NSSF", "FAMILY_PACKAGE", "shock", "identity", "payment"];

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
export interface BoundTo { id: string; name_en: string; name_kh: string; kind?: Kind }
/** A QR the citizen made for exactly `items`. `code` exists only while it is alive. */
export interface Share { id: string; code?: string; items: ItemName[]; created_at: string; expires_at: string; active: boolean; bound_to?: BoundTo }
/** What an institution receives from a scan: only the chosen items; `share.expires_at` is the lifeline. */
export interface ScanOut {
  institution: Institution; share: { id: string; expires_at: string; items: ItemName[] }; person: Person;
  coverage?: Coverage; shocks?: Shock[]; area?: Area; identity?: Identity; payments?: Payment[];
}
export interface LogEntry { ts: string; institution_id: string; kind?: Kind; name_en: string; name_kh: string; purpose: string; owners: string[]; decision: string; calls: number }
export interface LogOut { entries: LogEntry[] }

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
export const useInstitutions = () => useQuery({ queryKey: ["institutions"], queryFn: () => request<Institution[]>("/api/institutions"), staleTime: Infinity });

export const useCheckCard = () => useMutation({ mutationFn: (card: string) => request<CardOut>("/api/auth/card", { card }) });

/** Switch who is signed in. Set the session FIRST so everything mounted updates at once, then drop the previous
 *  person's data. (queryClient.clear() would detach mounted components from the session query and leave the UI stale.) */
function resetTo(qc: QueryClient, session: SessionOut) {
  qc.setQueryData(["session"], session);
  qc.removeQueries({ predicate: q => q.queryKey[0] !== "session" && q.queryKey[0] !== "institutions" });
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
/** My QR codes. Polled so "scanned by ..." appears without a refresh. */
export const useShares = () => useQuery({ queryKey: ["shares"], queryFn: () => request<Share[]>("/api/me/shares"), refetchInterval: 8000, staleTime: 0, retry: noRetry });
export function useCreateShare() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (v: { items: ItemName[]; minutes: 5 | 15 | 60 }) => request<Share>("/api/me/shares", v), onSuccess: () => qc.invalidateQueries({ queryKey: ["shares"] }) });
}
export function useEndShare() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => request(`/api/me/shares/${id}/end`, {}), onSuccess: () => qc.invalidateQueries({ queryKey: ["shares"] }) });
}

// ---------------------------------------------------------------- institution
export const useScan = () => useMutation({ mutationFn: (code: string) => request<ScanOut>("/api/scan", { code }) });
/** Polled while a result is on screen: when the QR ends or expires the screen wipes itself. */
export const useScanStatus = (id: string | undefined) =>
  useQuery({ queryKey: ["scan-status", id], queryFn: () => request<{ active: boolean; expires_at: string }>(`/api/scan/status/${id}`), enabled: !!id, refetchInterval: 4000, staleTime: 0, gcTime: 0, retry: false });
