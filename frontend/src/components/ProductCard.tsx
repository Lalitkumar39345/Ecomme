import { Heart, Plus, Star } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Product } from "../types";
import { formatPrice } from "../utils/format";
import {
  computeVariantUnitPrice,
  formatVariantLabel,
  getColorHex,
  parseJsonStringArray,
  useColorizedProductImage,
} from "../utils/variants";

interface ProductCardProps {
  product: Product;
  isWishlisted?: boolean;
  onToggleWishlist?: (product: Product) => void;
  onSelect: (product: Product) => void;
  onAddToCart: (product: Product, selectedVariant?: string | null) => void;
}

export function ProductCard({
  product,
  isWishlisted = false,
  onToggleWishlist,
  onSelect,
  onAddToCart,
}: ProductCardProps) {
  const outOfStock = product.stock <= 0;
  const avgRating = Number(product.avgRating ?? 0);
  const reviewCount = Number(product.reviewCount ?? 0);

  const colors = useMemo(
    () => parseJsonStringArray(product.colors),
    [product.colors]
  );
  const sizes = useMemo(
    () => parseJsonStringArray(product.sizes),
    [product.sizes]
  );

  const [selectedColor, setSelectedColor] = useState<string | null>(
    colors[0] ?? null
  );
  const [selectedSize, setSelectedSize] = useState<string | null>(
    sizes[0] ?? null
  );

  useEffect(() => {
    setSelectedColor(colors[0] ?? null);
    setSelectedSize(sizes[0] ?? null);
  }, [colors, sizes]);

  const activeVariantLabel = formatVariantLabel({
    color: selectedColor,
    size: selectedSize,
  });

  const activePrice = computeVariantUnitPrice(
    Number(product.price),
    sizes,
    selectedSize
  );
  const displayImageUrl = useColorizedProductImage(
    product.image_url,
    selectedColor
  );

  return (
    <article className="product-card">
      <div className="product-thumb-wrap">
        <button
          type="button"
          className="product-thumb"
          onClick={() => onSelect(product)}
        >
          <img src={displayImageUrl} alt={product.name} loading="lazy" />
          {selectedColor && !displayImageUrl.startsWith("data:image/svg+xml") && (
            <span
              className="photo-color-wash"
              style={{ backgroundColor: getColorHex(selectedColor) }}
              aria-hidden="true"
            />
          )}
          {product.featured === 1 && (
            <span className="badge badge-featured">Featured</span>
          )}
          {outOfStock && <span className="badge badge-out">Out of stock</span>}
        </button>

        {onToggleWishlist && (
          <button
            type="button"
            className={`wishlist-heart-btn ${isWishlisted ? "saved" : ""}`}
            onClick={() => onToggleWishlist(product)}
            title={isWishlisted ? "Remove from Wishlist" : "Save to Wishlist"}
            aria-label={
              isWishlisted ? "Remove from Wishlist" : "Save to Wishlist"
            }
          >
            <Heart
              size={16}
              fill={isWishlisted ? "currentColor" : "none"}
            />
          </button>
        )}
      </div>

      <div className="product-body">
        <div className="product-meta">
          <span className="category-label">
            {product.category_name ?? "General"}
          </span>
          <span className="stock-label">
            {outOfStock ? "Sold out" : `${product.stock} in stock`}
          </span>
        </div>

        <button
          type="button"
          className="product-title"
          onClick={() => onSelect(product)}
        >
          {product.name}
        </button>

        {reviewCount > 0 && (
          <div className="rating-inline">
            <Star size={13} fill="#f59e0b" color="#f59e0b" />
            <strong>{avgRating.toFixed(1)}</strong>
            <span className="muted small">({reviewCount})</span>
          </div>
        )}

        <p className="product-desc">{product.description}</p>

        {(colors.length > 0 || sizes.length > 0) && (
          <div className="card-options-preview">
            {colors.length > 0 && (
              <div className="card-swatches" title={selectedColor ?? undefined}>
                {colors.slice(0, 5).map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`swatch-dot-btn ${
                      selectedColor === color ? "active" : ""
                    }`}
                    onClick={() => setSelectedColor(color)}
                    title={color}
                    aria-label={`Select color ${color}`}
                  >
                    <span
                      className="swatch-dot"
                      style={{ backgroundColor: getColorHex(color) }}
                    />
                  </button>
                ))}
                {colors.length > 5 && (
                  <span className="card-option-more">+{colors.length - 5}</span>
                )}
              </div>
            )}

            {sizes.length > 0 && (
              <div className="card-size-pills">
                {sizes.slice(0, 4).map((size) => (
                  <button
                    key={size}
                    type="button"
                    className={`size-pill-mini ${
                      selectedSize === size ? "active" : ""
                    }`}
                    onClick={() => setSelectedSize(size)}
                  >
                    {size}
                  </button>
                ))}
                {sizes.length > 4 && (
                  <button
                    type="button"
                    className="size-pill-mini"
                    onClick={() => onSelect(product)}
                    title="View all sizes"
                  >
                    +{sizes.length - 4}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="product-footer">
          <span className="product-price">{formatPrice(activePrice)}</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={outOfStock}
            onClick={() => onAddToCart(product, activeVariantLabel)}
          >
            <Plus size={15} />
            <span>Add</span>
          </button>
        </div>
      </div>
    </article>
  );
}
