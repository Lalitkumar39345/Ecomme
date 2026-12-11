import { Heart } from "lucide-react";
import { Link } from "react-router-dom";
import { ProductCard } from "../components/ProductCard";
import { useWishlist } from "../context/WishlistContext";
import type { Product } from "../types";

interface WishlistPageProps {
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, selectedVariant?: string | null) => void;
  onToggleWishlist: (product: Product) => void;
}

export function WishlistPage({
  onSelectProduct,
  onAddToCart,
  onToggleWishlist,
}: WishlistPageProps) {
  const { products, savedIds } = useWishlist();

  if (products.length === 0) {
    return (
      <div className="empty-card">
        <Heart size={40} />
        <h3>Your Wishlist is empty</h3>
        <p className="muted">
          Tap the heart icon on any product in the store to save it here.
        </p>
        <Link to="/" className="btn btn-primary nav-cta">
          Browse Store
        </Link>
      </div>
    );
  }

  return (
    <section className="orders-section">
      <div className="section-head">
        <h2>My Wishlist</h2>
        <span className="muted">{products.length} saved items</span>
      </div>

      <div className="product-grid">
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            isWishlisted={savedIds.has(product.id)}
            onToggleWishlist={onToggleWishlist}
            onSelect={onSelectProduct}
            onAddToCart={onAddToCart}
          />
        ))}
      </div>
    </section>
  );
}
