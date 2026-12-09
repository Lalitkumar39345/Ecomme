import { ShoppingBag, X } from "lucide-react";
import { useState } from "react";
import type { Product } from "../types";
import { formatPrice } from "../utils/format";

interface ProductModalProps {
  product: Product;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => void;
}

export function ProductModal({
  product,
  onClose,
  onAddToCart,
}: ProductModalProps) {
  const [quantity, setQuantity] = useState(1);
  const outOfStock = product.stock <= 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Close product details"
        >
          <X size={20} />
        </button>

        <div className="product-detail-grid">
          <div className="product-detail-image">
            <img src={product.image_url} alt={product.name} />
          </div>

          <div className="product-detail-info">
            <span className="category-label">
              {product.category_name ?? "General"}
            </span>
            <h2>{product.name}</h2>
            <p className="detail-price">{formatPrice(product.price)}</p>
            <p className="detail-desc">{product.description}</p>

            <div className="detail-stock">
              {outOfStock ? (
                <span className="text-danger">Currently out of stock</span>
              ) : (
                <span className="text-success">
                  In stock ({product.stock} available)
                </span>
              )}
            </div>

            {!outOfStock && (
              <div className="detail-actions">
                <div className="qty-control">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  >
                    −
                  </button>
                  <span>{quantity}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((q) => Math.min(product.stock, q + 1))
                    }
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    onAddToCart(product, quantity);
                    onClose();
                  }}
                >
                  <ShoppingBag size={18} />
                  <span>Add to Cart</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
