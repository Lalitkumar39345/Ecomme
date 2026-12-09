import { Plus } from "lucide-react";
import type { Product } from "../types";
import { formatPrice } from "../utils/format";

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
  onAddToCart: (product: Product) => void;
}

export function ProductCard({
  product,
  onSelect,
  onAddToCart,
}: ProductCardProps) {
  const outOfStock = product.stock <= 0;

  return (
    <article className="product-card">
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
