"use client";

import React, {
  createContext,
  useContext,
  useState,
  useMemo,
  useSyncExternalStore,
  useCallback,
} from "react";
import { FoodItem, ComboOffer } from "@/data/restaurantData";

export interface CartItem {
  id: string;
  name: string;
  price: number;
  image: string;
  quantity: number;
  diet?: "veg" | "non-veg" | "egg";
  unit?: string;
  isCombo?: boolean;
}

interface CartContextType {
  items: CartItem[];
  addToCart: (item: FoodItem | ComboOffer | CartItem) => void;
  removeFromCart: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  getItemQuantity: (id: string) => number;
  totalCount: number;
  totalAmount: number;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  openCart: () => void;
  closeCart: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = "jayeetas_kitchen_cart_v1";
const CART_EVENT = "jayeetas_kitchen_cart_change";
const EMPTY_CART: CartItem[] = [];

let cachedRaw: string | null = null;
let cachedCart: CartItem[] = EMPTY_CART;

function sanitizeStoredItem(it: CartItem): CartItem {
  if (it.price === 1520 || it.id === "ref-aam-panna") {
    return {
      ...it,
      id: "ref-aam-panna-regular",
      name: "Aam Panna (Regular)",
      price: 15,
      unit: "Regular Glass",
    };
  }
  return it;
}

function getCartSnapshot(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (raw === cachedRaw) return cachedCart;
    cachedRaw = raw;
    if (!raw) {
      cachedCart = EMPTY_CART;
      return cachedCart;
    }
    const parsed = JSON.parse(raw);
    cachedCart = Array.isArray(parsed) ? parsed.map(sanitizeStoredItem) : EMPTY_CART;
    return cachedCart;
  } catch {
    return EMPTY_CART;
  }
}

function getServerCartSnapshot(): CartItem[] {
  return EMPTY_CART;
}

function subscribeToCart(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(CART_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CART_EVENT, callback);
  };
}

function persistCart(nextItems: CartItem[]): void {
  try {
    const raw = JSON.stringify(nextItems);
    cachedRaw = raw;
    cachedCart = nextItems;
    localStorage.setItem(CART_STORAGE_KEY, raw);
    window.dispatchEvent(new Event(CART_EVENT));
  } catch {
    // Ignore storage errors
  }
}

interface CartProviderProps {
  children: React.ReactNode;
  imageOverrides?: Record<string, string>;
}

export const CartProvider: React.FC<CartProviderProps> = ({ children, imageOverrides }) => {
  const storedItems = useSyncExternalStore(
    subscribeToCart,
    getCartSnapshot,
    getServerCartSnapshot
  );
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);

  const items = useMemo(() => {
    if (!imageOverrides) return storedItems;
    return storedItems.map((it) => {
      const resolvedImage = imageOverrides[it.id];
      return resolvedImage && resolvedImage !== it.image
        ? { ...it, image: resolvedImage }
        : it;
    });
  }, [storedItems, imageOverrides]);

  const addToCart = useCallback(
    (item: FoodItem | ComboOffer | CartItem) => {
      const current = getCartSnapshot();
      const existing = current.find((it) => it.id === item.id);
      if (existing) {
        persistCart(
          current.map((it) =>
            it.id === item.id ? { ...it, quantity: it.quantity + 1 } : it
          )
        );
        return;
      }

      const isComboOffer = "items" in item && "title" in item;
      let parsedPrice = 0;
      if ("priceNum" in item && typeof (item as FoodItem).priceNum === "number") {
        parsedPrice = (item as FoodItem).priceNum;
      } else if (typeof item.price === "number") {
        parsedPrice = item.price;
      } else {
        const matches = String(item.price).match(/\d+/g);
        parsedPrice = matches ? parseInt(matches[0], 10) : 0;
      }

      if (parsedPrice === 1520) parsedPrice = 15;

      const newItem: CartItem = {
        id: item.id,
        name: isComboOffer ? (item as ComboOffer).title : (item as FoodItem).name,
        price: parsedPrice,
        image: imageOverrides?.[item.id] ?? item.image,
        quantity: 1,
        diet: (item as FoodItem).diet || "veg",
        unit: (item as FoodItem).unit,
        isCombo: isComboOffer,
      };

      persistCart([...current, newItem]);
    },
    [imageOverrides]
  );

  const removeFromCart = useCallback((id: string) => {
    persistCart(getCartSnapshot().filter((it) => it.id !== id));
  }, []);

  const updateQuantity = useCallback((id: string, quantity: number) => {
    if (quantity <= 0) {
      persistCart(getCartSnapshot().filter((it) => it.id !== id));
      return;
    }
    persistCart(
      getCartSnapshot().map((it) => (it.id === id ? { ...it, quantity } : it))
    );
  }, []);

  const clearCart = useCallback(() => {
    persistCart([]);
  }, []);

  const getItemQuantity = useCallback(
    (id: string): number => {
      const found = items.find((it) => it.id === id);
      return found ? found.quantity : 0;
    },
    [items]
  );

  const totalCount = items.reduce((sum, it) => sum + it.quantity, 0);
  const totalAmount = items.reduce((sum, it) => sum + it.price * it.quantity, 0);

  const openCart = () => setIsCartOpen(true);
  const closeCart = () => setIsCartOpen(false);

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        getItemQuantity,
        totalCount,
        totalAmount,
        isCartOpen,
        setIsCartOpen,
        openCart,
        closeCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = (): CartContextType => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
};
