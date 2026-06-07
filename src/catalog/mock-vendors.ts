import type { PurchaseCategory, VendorQuote } from "../types.js";

interface CatalogItem {
  vendorId: string;
  vendorName: string;
  itemName: string;
  category: PurchaseCategory;
  unitPriceUsd: number;
  deliveryDays: number;
  inStock: boolean;
}

const CATALOG: CatalogItem[] = [
  {
    vendorId: "v-office-depot",
    vendorName: "Office Depot",
    itemName: "Ergonomic task chairs (pack of 4)",
    category: "office-supplies",
    unitPriceUsd: 189.99,
    deliveryDays: 3,
    inStock: true,
  },
  {
    vendorId: "v-staples",
    vendorName: "Staples Business",
    itemName: "Ergonomic task chairs (pack of 4)",
    category: "office-supplies",
    unitPriceUsd: 174.5,
    deliveryDays: 5,
    inStock: true,
  },
  {
    vendorId: "v-aws",
    vendorName: "AWS Marketplace",
    itemName: "Team collaboration SaaS (annual)",
    category: "software",
    unitPriceUsd: 2400,
    deliveryDays: 1,
    inStock: true,
  },
  {
    vendorId: "v-dell",
    vendorName: "Dell for Business",
    itemName: "Developer laptop bundle",
    category: "hardware",
    unitPriceUsd: 1899,
    deliveryDays: 7,
    inStock: true,
  },
  {
    vendorId: "v-legacy",
    vendorName: "Legacy Parts Co",
    itemName: "Refurbished docking stations",
    category: "hardware",
    unitPriceUsd: 89,
    deliveryDays: 14,
    inStock: false,
  },
  {
    vendorId: "v-travel",
    vendorName: "Corporate Travel Desk",
    itemName: "Conference travel package",
    category: "travel",
    unitPriceUsd: 3200,
    deliveryDays: 10,
    inStock: true,
  },
];

function matchesQuery(item: CatalogItem, query: string): boolean {
  const haystack = [
    item.itemName,
    item.vendorName,
    item.category,
  ]
    .join(" ")
    .toLowerCase();

  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) {
    return true;
  }

  return tokens.every((token) => haystack.includes(token));
}

export function searchCatalog(query: string): CatalogItem[] {
  if (!query.trim()) {
    return CATALOG;
  }

  return CATALOG.filter((item) => matchesQuery(item, query));
}

export function toQuote(item: CatalogItem, quantity = 1): VendorQuote {
  return {
    vendorId: item.vendorId,
    vendorName: item.vendorName,
    itemName: item.itemName,
    category: item.category,
    unitPriceUsd: item.unitPriceUsd,
    quantity,
    totalUsd: Number((item.unitPriceUsd * quantity).toFixed(2)),
    deliveryDays: item.deliveryDays,
    inStock: item.inStock,
  };
}

export function compareQuotes(quotes: VendorQuote[]): VendorQuote[] {
  return [...quotes].sort((a, b) => {
    if (a.totalUsd !== b.totalUsd) {
      return a.totalUsd - b.totalUsd;
    }
    return a.deliveryDays - b.deliveryDays;
  });
}
