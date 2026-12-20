export interface ProductSearchable {
  barcode?: string | null;
  brand_id?: string | null;
  category_id?: string | null;
  condition?: string;
  country_of_origin?: string | null;
  description?: string | null;
  hs_code?: string | null;
  id: string;
  manufacturer_id?: string | null;
  model_number?: string | null;
  name: string;
  product_type?: string;
  sku: string | null;
  specs_json?: string | null;
  tracking_mode?: string;
  unit_of_measure?: string;
}

const WHITESPACE = /\s+/u;

function productSearchFields(product: ProductSearchable): string[] {
  const values = [
    product.id,
    product.name,
    product.sku,
    product.barcode,
    product.description,
    product.model_number,
    product.country_of_origin,
    product.hs_code,
    product.specs_json,
    product.product_type,
    product.tracking_mode,
    product.unit_of_measure,
    product.condition,
    product.brand_id,
    product.category_id,
    product.manufacturer_id,
  ];

  return values
    .filter((value) => value !== null && value !== undefined && value !== "")
    .map((value) => String(value).toLowerCase());
}

export function productSearchText(product: ProductSearchable): string {
  return productSearchFields(product).join(" ");
}

function queryTokens(query: string): string[] {
  return query.trim().toLowerCase().split(WHITESPACE).filter(Boolean);
}

export function productMatchesQuery(
  product: ProductSearchable,
  query: string
): boolean {
  const tokens = queryTokens(query);
  if (tokens.length === 0) {
    return false;
  }
  const haystack = productSearchText(product);
  return tokens.every((token) => haystack.includes(token));
}

export function findProductsByQuery<T extends ProductSearchable>(
  products: T[],
  query: string
): T[] {
  const tokens = queryTokens(query);
  if (tokens.length === 0) {
    return [];
  }
  return products.filter((product) => productMatchesQuery(product, query));
}

function scoreProductMatch(product: ProductSearchable, query: string): number {
  const normalizedQuery = query.trim().toLowerCase();
  const tokens = queryTokens(query);
  if (tokens.length === 0) {
    return 0;
  }

  const haystack = productSearchText(product);
  if (!tokens.every((token) => haystack.includes(token))) {
    return 0;
  }

  const name = product.name.toLowerCase();
  const sku = product.sku?.toLowerCase() ?? "";
  const barcode = product.barcode?.toLowerCase() ?? "";

  let score = 1;
  if (sku === normalizedQuery) {
    score += 1000;
  }
  if (barcode === normalizedQuery) {
    score += 1000;
  }
  if (product.id.toLowerCase() === normalizedQuery) {
    score += 900;
  }
  if (name === normalizedQuery) {
    score += 500;
  }
  if (name.startsWith(normalizedQuery)) {
    score += 200;
  }
  if (sku.startsWith(normalizedQuery)) {
    score += 150;
  }
  if (barcode.startsWith(normalizedQuery)) {
    score += 150;
  }

  for (const token of tokens) {
    if (name.includes(token)) {
      score += 20;
    }
    if (sku.includes(token)) {
      score += 15;
    }
    if (barcode.includes(token)) {
      score += 15;
    }
  }

  return score;
}

export function rankProductMatches<T extends ProductSearchable>(
  products: T[],
  query: string
): T[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }

  return products
    .map((product) => ({
      product,
      score: scoreProductMatch(product, trimmed),
    }))
    .filter((entry) => entry.score > 0)
    .sort(
      (left, right) =>
        right.score - left.score ||
        left.product.name.localeCompare(right.product.name)
    )
    .map((entry) => entry.product);
}

export function resolveProductFromQuery<T extends ProductSearchable>(
  products: T[],
  query: string
): T | null {
  return rankProductMatches(products, query)[0] ?? null;
}
