import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { useAuth } from "../hooks/useAuth";
import { convertToCamelCase } from "../utils/caseConverter";
import { Product } from "@/types/product";
import { toast } from "@/components/ui/sonner";
import { useLanguage } from "@/contexts/LanguageContext";
import { useSupabase } from "@/hooks/useSupabase";
import {
  getUserCartItems,
  addToCart as addToCartDB,
  updateCartItemQuantity as updateCartItemQuantityDB,
  removeFromCart as removeFromCartDB,
  clearCart as clearCartDB,
} from "@/services/userDataService";

// Export the CartItem type so it can be imported in other files
export interface CartItem {
  product: Product;
  quantity: number;
  selectedSize?: string;
}

interface CartContextType {
  items: CartItem[];
  addToCart: (
    product: Product,
    quantity: number,
    size?: string
  ) => Promise<void>;
  updateQuantity: (
    productId: string,
    quantity: number,
    size: string
  ) => Promise<void>;
  removeItem: (productId: string, size: string) => Promise<void>;
  clearCart: () => Promise<void>;
  totalPrice: number;
  isLoading: boolean;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const LOCAL_STORAGE_CART_KEY = "desert_gear_cart";

export const CartProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const { user, isInitialized } = useAuth();
  const { getClient } = useSupabase();
  const { t } = useLanguage();
  const [items, setItems] = useState<CartItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Load cart from appropriate source when user changes
  useEffect(() => {
    const loadCart = async () => {
      setIsLoading(true);
      try {
        if (user && isInitialized) {
          // Load from database for signed-in users
          const client = await getClient();
          const cartItems = await getUserCartItems(client);
          setItems(cartItems);
        } else {
          // Load from localStorage for non-signed-in users
          const savedCart = localStorage.getItem(LOCAL_STORAGE_CART_KEY);
          if (savedCart) {
            const cartData = JSON.parse(savedCart);
            // Fetch product details for each cart item
            const cartItemsWithDetails = await Promise.all(
              cartData.map(
                async (item: { productId: string; quantity: number }) => {
                  const client = await getClient();
                  const { data: product, error } = await client
                    .from("products")
                    .select("*")
                    .eq("id", item.productId)
                    .single();

                  if (error) {
                    console.error(
                      `Error fetching product ${item.productId}:`,
                      error
                    );
                    return null;
                  }

                  return {
                    product: convertToCamelCase(product),
                    quantity: item.quantity,
                  };
                }
              )
            );
            setItems(
              cartItemsWithDetails.filter(
                (item): item is NonNullable<typeof item> => item !== null
              )
            );
          } else {
            setItems([]);
          }
        }
      } catch (error) {
        console.error("Error loading cart:", error);
        toast.error(t("errorLoadingCart"));
        setItems([]);
      } finally {
        setIsLoading(false);
      }
    };

    loadCart();
  }, [user, isInitialized, getClient, t]);

  // Save cart to localStorage when it changes for non-signed-in users
  useEffect(() => {
    if (!user && !isLoading) {
      const cartToSave = items.map((item) => ({
        productId: item.product.id,
        quantity: item.quantity,
      }));
      localStorage.setItem(LOCAL_STORAGE_CART_KEY, JSON.stringify(cartToSave));
    }
  }, [items, user, isLoading]);

  const addToCart = async (
    product: Product,
    quantity: number = 1,
    size?: string
  ) => {
    try {
      if (user) {
        // For signed-in users, save to database
        const client = await getClient();
        await addToCartDB(client, product.id, quantity, size || "");
      }

      // Update state for both signed-in and non-signed-in users
      setItems((prev) => {
        const existingItem = prev.find(
          (item) => item.product.id === product.id && item.selectedSize === size
        );
        if (existingItem) {
          const newItems = prev.map((item) =>
            item.product.id === product.id && item.selectedSize === size
              ? { ...item, quantity: item.quantity + quantity }
              : item
          );
          toast.success(t("cartUpdated"));
          return newItems;
        }
        toast.success(t("addedToCart"));
        return [...prev, { product, quantity, selectedSize: size }];
      });
    } catch (error) {
      console.error("Error adding to cart:", error);
      toast.error(t("errorAddingToCart"));
    }
  };

  const updateQuantity = async (
    productId: string,
    quantity: number,
    size: string
  ) => {
    try {
      if (user) {
        // For signed-in users, update database
        const client = await getClient();
        if (quantity <= 0) {
          await removeItem(productId, size);
          return;
        }
        await updateCartItemQuantityDB(client, productId, quantity, size);
      }

      // Update state for both signed-in and non-signed-in users
      if (quantity <= 0) {
        await removeItem(productId, size);
        return;
      }
      setItems((prev) =>
        prev.map((item) =>
          item.product.id === productId && item.selectedSize === size
            ? { ...item, quantity }
            : item
        )
      );
    } catch (error) {
      console.error("Error updating cart quantity:", error);
      toast.error(t("errorUpdatingCart"));
    }
  };

  const removeItem = async (productId: string, size: string) => {
    try {
      if (user) {
        // For signed-in users, remove from database
        const client = await getClient();
        await removeFromCartDB(client, productId, size);
      }

      // Update state for both signed-in and non-signed-in users
      setItems((prev) =>
        prev.filter(
          (item) =>
            !(item.product.id === productId && item.selectedSize === size)
        )
      );
      toast.success(t("removedFromCart"));
    } catch (error) {
      console.error("Error removing from cart:", error);
      toast.error(t("errorRemovingFromCart"));
    }
  };

  const clearCart = async () => {
    try {
      if (user) {
        // For signed-in users, clear database
        const client = await getClient();
        await clearCartDB(client);
      }

      // Clear state and localStorage for both signed-in and non-signed-in users
      setItems([]);
      localStorage.removeItem(LOCAL_STORAGE_CART_KEY);
      toast.success(t("cartCleared"));
    } catch (error) {
      console.error("Error clearing cart:", error);
      toast.error(t("errorClearingCart"));
    }
  };

  const totalPrice = items.reduce(
    (sum, item) =>
      sum + (item.product.discountPrice || item.product.price) * item.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        updateQuantity,
        removeItem,
        clearCart,
        totalPrice,
        isLoading,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
};
