import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api-client";
import { qk } from "@/lib/query-keys";
import type { RelationshipLabel } from "@/types/contact.types";

/**
 * The user's custom relationship types (BACKEND-CHANGES §16,
 * `ref/prm/src/app/api/v1/relationship-labels/route.ts`). They're the
 * user's, not a contact's; a contact points at one with `relationshipLabelId`.
 */
export function useRelationshipLabels() {
  return useQuery({
    queryKey: qk.relationshipLabels.all(),
    queryFn: () => apiFetch<{ labels: RelationshipLabel[] }>("/api/v1/relationship-labels"),
    select: (d) => d.labels,
    staleTime: 5 * 60_000,
  });
}

/**
 * Create a custom type. The server reuses a same-named one (case-insensitive)
 * and answers with it, so there's no duplicate error to handle; a blank or
 * 40+ character name is a 400.
 */
export function useCreateRelationshipLabel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      apiFetch<RelationshipLabel>("/api/v1/relationship-labels", {
        method: "POST",
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.relationshipLabels.all() });
    },
  });
}
