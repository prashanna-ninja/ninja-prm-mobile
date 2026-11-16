import { Pressable, ScrollView, Text } from "react-native";

import { useRelationshipLabels } from "@/api/relationship-labels.api";
import {
  RELATIONSHIP_LABELS,
  RELATIONSHIP_TYPES,
  type RelationshipFilterValue,
} from "@/types/contact.types";

/**
 * Relationship-type filter chips.
 *
 * Chips rather than the web's Filters dialog: there are only eight values and
 * one filter, so a dialog would be two extra taps for something a horizontal
 * scroll shows outright.
 *
 * Since 2026-11-16 (BACKEND-CHANGES §16): the user's custom types follow the
 * built-ins (`label:<id>`), then "No relationship" (`none`).
 */
export function RelationshipFilter({
  value,
  onChange,
  total,
}: {
  value: RelationshipFilterValue | null;
  onChange: (next: RelationshipFilterValue | null) => void;
  total?: number;
}) {
  const labels = useRelationshipLabels();
  // Tapping the active chip clears it — otherwise there's no way back to
  // "All" without scrolling the row back to the start.
  const toggle = (v: RelationshipFilterValue) => onChange(value === v ? null : v);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="gap-2 pr-4"
      keyboardShouldPersistTaps="handled"
    >
      <Chip
        label="All"
        count={total}
        active={value === null}
        onPress={() => onChange(null)}
      />
      {RELATIONSHIP_TYPES.map((type) => (
        <Chip
          key={type}
          label={RELATIONSHIP_LABELS[type]}
          active={value === type}
          onPress={() => toggle(type)}
        />
      ))}
      {(labels.data ?? []).map((label) => {
        const v = `label:${label.id}` as const;
        return (
          <Chip key={label.id} label={label.name} active={value === v} onPress={() => toggle(v)} />
        );
      })}
      <Chip label="No relationship" active={value === "none"} onPress={() => toggle("none")} />
    </ScrollView>
  );
}

function Chip({
  label,
  count,
  active,
  onPress,
}: {
  label: string;
  count?: number;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      className={`h-9 flex-row items-center gap-1.5 rounded-full border px-3.5 active:opacity-70 ${
        active ? "border-primary bg-primary" : "border-border bg-card"
      }`}
    >
      <Text
        className={`font-sans-medium text-[13px] ${
          active ? "text-primary-foreground" : "text-card-foreground"
        }`}
      >
        {label}
      </Text>
      {count != null ? (
        <Text
          className={`font-sans text-[12px] ${
            active ? "text-primary-foreground" : "text-muted-foreground"
          }`}
        >
          {count}
        </Text>
      ) : null}
    </Pressable>
  );
}
