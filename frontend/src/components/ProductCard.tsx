import { Heart, Plus, Star } from "lucide-react";
import type { Product } from "../types";
import { formatPrice } from "../utils/format";

interface ProductCardProps {
  product: Product;
  isWishlisted?: boolean;
  onToggleWishlist?: (product: Product) => void;
  onSelect: (product: Product) => void;
  onAddToCart: (product: Product) => void;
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

  return (
    <article className="product-card">
      <div className="product-thumb-wrap">
        <button
          type="button"
          className="product-thumb"
          onClick={() => onSelect(product)}
        >
          <img src={product.image_url} alt={product.name} loading="lazy" />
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

        <div className="product-footer">
          <span className="product-price">{formatPrice(product.price)}</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={outOfStock}
            onClick={() => onAddToCart(product)}
          >
            <Plus size={15} />
            <span>Add</span>
          </button>
        </div>
      </div>
    </article>
  );
}
