"use client";

import { useCatalog } from "../../_providers/CatalogProvider";
import { useItemDetails } from "./ItemDetails";
import { Sheet } from "./Sheet";

/** An item's details over the business page; the same as its own page (ItemDetails.tsx) */
export function ItemSheet() {
  const { activeSheet, closeSheet, selectedItem: item } = useCatalog();
  const open = activeSheet === "item" && !!item;
  const { name, body, footer } = useItemDetails(item, open && item ? item.id : null, { onAdded: closeSheet, heading: "p" });

  if (!item) return null;

  return (
    <Sheet open={open} onClose={closeSheet} title={name} hideTitle footer={footer}>
      {body}
    </Sheet>
  );
}
