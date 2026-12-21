"use client";

import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useState } from "react";
import { useAdminContent } from "@/components/admin/kit";
import { isPageLink, tripBookingLink } from "@/lib/page-link";

const PAGES = [
  { value: "/trips", label: "All trips" },
  { value: "/#upcoming-dates", label: "Upcoming trips on the home page" },
  { value: "/trips?mode=private", label: "Private car" },
  { value: "/trips?type=weekend", label: "Weekend trips" },
  { value: "/trips?type=trek", label: "Treks" },
  { value: "/contact", label: "Contact page" },
  { value: "/blog", label: "Blog" },
];

/** Where a banner opens: a trip's dates and seats, a page of the site, or any https:// link. */
export function LinkField({
  editor,
  label = "Banner opens",
  description = "Choose a trip: a tap on the banner opens its dates and seats.",
  value,
  emptyLabel = "Nothing (not clickable)",
  isDisabled = false,
  onChange,
}: {
  editor: ReturnType<typeof useAdminContent>;
  label?: string;
  description?: string;
  value: string;
  emptyLabel?: string;
  isDisabled?: boolean;
  onChange: (link: string) => void;
}) {
  const trips = (editor.content?.trips ?? []).map(({ trip }) => ({
    value: tripBookingLink(trip.slug),
    label: `Trip: ${trip.title}${trip.isPublished ? "" : " (hidden now)"}`,
  }));
  const options = [{ value: "none", label: emptyLabel }, ...trips, ...PAGES, { value: "custom", label: "Another link…" }];
  const known = value === "" || options.some((o) => o.value === value);
  const [custom, setCustom] = useState(!known);
  const showCustom = custom || !known;
  return (
    <div className="space-y-2">
      <Selector
        label={label}
        description={description}
        value={showCustom ? "custom" : value || "none"}
        isDisabled={isDisabled}
        options={options}
        onChange={(v) => {
          setCustom(v === "custom");
          if (v !== "custom") onChange(v === "none" ? "" : v);
        }}
      />
      {showCustom && (
        <TextInput
          label="Link"
          description={value && !isPageLink(value) ? "Must start with / (a page here) or https://" : "A page like /trips, or an https:// link."}
          value={value}
          isDisabled={isDisabled}
          onChange={(v) => onChange(v.trim())}
        />
      )}
    </div>
  );
}
