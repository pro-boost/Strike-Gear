import React, { createContext, useContext, useState, useEffect } from "react";
import { useUser } from "@clerk/clerk-react";
import { Product } from "@/types/product";
import { toast } from "@/components/ui/sonner";
import { useLanguage } from "@/contexts/LanguageContext";
import { useSupabase } from "@/hooks/useSupabase";
import {
  getUserFavorites,
  addToFavorites as addToFavoritesDB,
  removeFromFavorites as removeFromFavoritesDB,
} from "@/services/userDataService";
import { useAuth } from "../hooks/useAuth";
import { convertToCamelCase } from "../utils/caseConverter";

interface FavoritesContextType {
  favorites: Product[];
  isLoading: boolean;
  addToFavorites: (product: Product) => Promise<void>;
  removeFromFavorites: (productId: string) => Promise<void>;
  isFavorite: (productId: string) => boolean;
}

const LOCAL_STORAGE_FAVORITES_KEY = "desert_gear_favorites";

const FavoritesContext = createContext<FavoritesContextType | undefined>(
  undefined
);

export const FavoritesProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, isInitialized } = useAuth();
  const { getClient } = useSupabase();
  const { t } = useLanguage();
  const [favorites, setFavorites] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Load favorites from appropriate source when user changes
  useEffect(() => {
    const loadFavorites = async () => {
      setIsLoading(true);
      try {
        if (user && isInitialized) {
          // Load from database for signed-in users
          const client = await getClient();
          const favorites = await getUserFavorites(client);
          setFavorites(favorites);
        } else {
          // Load from localStorage for non-signed-in users
          const savedFavorites = localStorage.getItem(
            LOCAL_STORAGE_FAVORITES_KEY
          );
          if (savedFavorites) {
            const favoriteIds = JSON.parse(savedFavorites);
            // Fetch product details for each favorite
            const favoritesWithDetails = await Promise.all(
              favoriteIds.map(async (productId: string) => {
                const client = await getClient();
                const { data: product, error } = await client
                  .from("products")
                  .select("*")
                  .eq("id", productId)
                  .single();

                if (error) {
                  console.error(`Error fetching product ${productId}:`, error);
                  return null;
                }

                return convertToCamelCase(product);
              })
            );
            setFavorites(
              favoritesWithDetails.filter(
                (item): item is NonNullable<typeof item> => item !== null
              )
            );
          } else {
            setFavorites([]);
          }
        }
      } catch (error) {
        console.error("Error loading favorites:", error);
        toast.error(t("errorLoadingFavorites"));
        setFavorites([]);
      } finally {
        setIsLoading(false);
      }
    };

    loadFavorites();
  }, [user, isInitialized, getClient, t]);

  // Save favorites to localStorage when they change for non-signed-in users
  useEffect(() => {
    if (!user && !isLoading) {
      const favoritesToSave = favorites.map((product) => product.id);
      localStorage.setItem(
        LOCAL_STORAGE_FAVORITES_KEY,
        JSON.stringify(favoritesToSave)
      );
    }
  }, [favorites, user, isLoading]);

  const addToFavorites = async (product: Product) => {
    try {
      if (user) {
        // For signed-in users, save to database
        const client = await getClient();
        await addToFavoritesDB(client, product.id);
      }

      // Update state for both signed-in and non-signed-in users
      setFavorites((prev) => {
        if (prev.some((fav) => fav.id === product.id)) {
          return prev;
        }
        toast.success(t("addedToFavorites"));
        return [...prev, product];
      });
    } catch (error) {
      console.error("Error adding to favorites:", error);
      toast.error(t("errorAddingToFavorites"));
    }
  };

  const removeFromFavorites = async (productId: string) => {
    try {
      if (user) {
        // For signed-in users, remove from database
        const client = await getClient();
        await removeFromFavoritesDB(client, productId);
      }

      // Update state for both signed-in and non-signed-in users
      setFavorites((prev) => {
        const newFavorites = prev.filter((fav) => fav.id !== productId);
        toast.success(t("removedFromFavorites"));
        return newFavorites;
      });
    } catch (error) {
      console.error("Error removing from favorites:", error);
      toast.error(t("errorRemovingFromFavorites"));
    }
  };

  const isFavorite = (productId: string) => {
    return favorites.some((fav) => fav.id === productId);
  };

  return (
    <FavoritesContext.Provider
      value={{
        favorites,
        isLoading,
        addToFavorites,
        removeFromFavorites,
        isFavorite,
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
};

// Export the context for use in the hook
export { FavoritesContext };
