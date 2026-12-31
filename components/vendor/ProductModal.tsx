"use client";

import { useState } from "react";
import {
  RiAddFill,
  RiLoader2Line,
  RiSubtractFill,
  RiGiftLine,
} from "react-icons/ri";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog";
import { Separator } from "../ui/separator";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";
import { Button } from "../ui/button";
import { X } from "lucide-react";
import { Menu } from "@/lib/services/vendors.service";
import { useUpdateCart } from "@/lib/hooks/mutations/useMutateCart";
import { fallbackImg, fmtCurrency } from "@/lib/utils";
import { useSession } from "@/lib/hooks/useSession";
import { toast } from "sonner";
import useAuthFlow from "@/lib/stores/authFlowStore";
import Image from "next/image";

interface ProductModalProps {
  menu: Menu;
  isSelected: boolean;
  vendorId: string;
  handleSelect?: (id: string) => void;
}

const ProductModal = ({
  vendorId,
  menu,
  isSelected,
  handleSelect,
}: ProductModalProps) => {
  const { description, id, uploadImageUrl, name, price } = menu;
  const { isAuthenticated } = useSession();
  const openAuth = useAuthFlow((s) => s.openAuth);
  const { mutate, isPending } = useUpdateCart();

  const [quantity, setQuantity] = useState(1);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [selectedAddons, setSelectedAddons] = useState<Record<string, number>>(
    {},
  );

  // Promotion — mirrors the card math exactly
  const percentageValue =
    (menu.PromotionItem || [])[0]?.promotion.percentageValue ?? 0;
  const isPromoted = percentageValue > 0;
  const discountMultiplier = isPromoted ? 1 - percentageValue / 100 : 1;

  const listPrice = parseFloat(price);
  const discountedBasePrice = listPrice * discountMultiplier;

  const selectedSizeData = selectedSize
    ? menu.sizes?.find((s) => s.id === selectedSize)
    : null;
  const selectedSizeListPrice = selectedSizeData
    ? parseFloat(selectedSizeData.price)
    : 0;
  const selectedSizeDiscountedPrice =
    selectedSizeListPrice * discountMultiplier;

  const handleAddonIncrease = (addonId: string) => {
    setSelectedAddons((prev) => ({
      ...prev,
      [addonId]: (prev[addonId] || 0) + 1,
    }));
  };

  const handleAddonDecrease = (addonId: string) => {
    setSelectedAddons((prev) => {
      const currentQty = prev[addonId] || 0;
      if (currentQty <= 1) {
        const newAddons = { ...prev };
        delete newAddons[addonId];
        return newAddons;
      }
      return { ...prev, [addonId]: currentQty - 1 };
    });
  };

  const getAddonQuantity = (addonId: string) => selectedAddons[addonId] || 0;

  const handleQuantityIncrease = () => setQuantity((prev) => prev + 1);
  const handleQuantityDecrease = () =>
    setQuantity((prev) => Math.max(1, prev - 1));

  // Total shown to the user. Size replaces base; addons compound (undiscounted).
  const calculateTotal = () => {
    const effectiveBasePrice = selectedSizeData
      ? selectedSizeDiscountedPrice
      : discountedBasePrice;

    let total = effectiveBasePrice * quantity;

    Object.entries(selectedAddons).forEach(([addonId, qty]) => {
      const addon = menu.addons?.find((a) => a.id === addonId);
      if (addon && qty > 0) {
        total += parseFloat(addon.price) * qty;
      }
    });

    return total;
  };

  const handleAddToCart = () => {
    if (!isAuthenticated) {
      toast.error("Please signin to add item to cart");
      openAuth();
      return;
    }

    // Send ORIGINAL (list) price — backend computes `discountApplied`.
    const basePrice = selectedSizeData
      ? parseFloat(selectedSizeData.price)
      : parseFloat(price);

    const addonsPayload = Object.entries(selectedAddons)
      .filter(([, qty]) => qty > 0)
      .map(([addonId, qty]) => {
        const addon = menu.addons?.find((a) => a.id === addonId);
        if (!addon) return null;
        return {
          menuAddonId: addonId,
          name: addon.name,
          addonImg: addon.addonImage,
          price: parseFloat(addon.price),
          quantity: qty,
          action: "SET" as const,
        };
      })
      .filter((addon) => addon !== null);

    mutate(
      {
        item: {
          menuId: id!,
          menuName: name!,
          description,
          unitPrice: basePrice.toString(),
          quantity,
          menuImg: uploadImageUrl,
          action: "SET",
          currency: "NGN",
          sizeName: selectedSizeData?.name || "",
          sizeValue: selectedSizeData?.size || "",
          sizePrice: selectedSizeData?.price,
          addons: addonsPayload.length > 0 ? addonsPayload : undefined,
        },
        vendorId,
      },
      {
        onSuccess: () => {
          setQuantity(1);
          setSelectedAddons({});
          setSelectedSize(null);
          handleSelect?.(id!);
        },
      },
    );
  };

  return (
    <Dialog open={isSelected} onOpenChange={() => handleSelect?.(id!)}>
      <DialogContent
        showCloseButton={false}
        className="dialog hide-scrollbar max-h-[90vh]! p-0! border-none! outline-none! gap-0 overflow-y-auto!"
      >
        <div className="w-full h-[177px] overflow-hidden rounded-t-lg relative bg-gray-100">
          <Image
            src={uploadImageUrl || "/fallback_vendor.webp"}
            alt={name}
            className="size-full object-cover"
            fill
            onError={(e) => fallbackImg(e, "/fallback_vendor.webp")}
          />
          {isPromoted && (
            <div className="absolute top-4 left-4 rounded-full flex items-center gap-1 py-0.5 px-2 bg-white">
              <RiGiftLine className="size-3 text-primary" />
              <p className="font-medium text-xs text-primary">
                {percentageValue}% Off
              </p>
            </div>
          )}
          <Button
            onClick={() => handleSelect?.(id!)}
            variant="link"
            className="size-10 rounded-full bg-white absolute right-4.5 top-4.5"
          >
            <X className="text-black size-6" />
          </Button>
        </div>

        <div className="px-4 sm:px-7">
          <div className="mt-4">
            <DialogTitle className="font-medium text-lg leading-6">
              {name}
            </DialogTitle>
            <p className="text-neutral-600 text-xs leading-4 mt-1">
              {description}
            </p>

            {/* Price — shows discount like the card does */}
            {isPromoted ? (
              <p className="leading-5 mt-1.5 flex items-center gap-2">
                from{" "}
                <span className="text-base font-medium">
                  {fmtCurrency(Math.round(discountedBasePrice).toString())}
                </span>
                <span className="text-sm text-neutral-500 line-through">
                  ₦{Math.round(listPrice).toLocaleString()}
                </span>
              </p>
            ) : (
              <p className="leading-5 mt-1.5 flex items-center gap-[3px]">
                from{" "}
                <span className="text-base">
                  ₦{Number(price).toLocaleString()}
                </span>
              </p>
            )}
          </div>

          {menu.sizes && menu.sizes.length > 0 && (
            <>
              <Separator className="my-4" />
              <div className="mb-4">
                <h3 className="text-lg leading-6">{name} Size</h3>
                <RadioGroup
                  className="space-y-5 mt-5"
                  value={selectedSize}
                  onValueChange={setSelectedSize}
                >
                  {menu.sizes.map((size) => {
                    const sizeList = parseFloat(size.price);
                    const sizeDisc = sizeList * discountMultiplier;
                    const sizePriceToShow = isPromoted ? sizeDisc : sizeList;

                    return (
                      <div
                        key={size.id}
                        className="grid grid-cols-3 items-center gap-4"
                      >
                        <p className="truncate">{size.name}</p>

                        <div className="flex items-center gap-2 text-xs">
                          <span
                            className={
                              isPromoted
                                ? "font-medium text-neutral-800"
                                : "text-neutral-600"
                            }
                          >
                            ₦{Math.round(sizePriceToShow).toLocaleString()}
                          </span>
                          {isPromoted && (
                            <span className="text-neutral-400 line-through">
                              ₦{Math.round(sizeList).toLocaleString()}
                            </span>
                          )}
                        </div>

                        <div className="flex justify-end">
                          <RadioGroupItem value={size.id} id={size.id} />
                        </div>
                      </div>
                    );
                  })}
                </RadioGroup>
              </div>
            </>
          )}

          {menu.addons && menu.addons.length > 0 && (
            <>
              <Separator className="my-4" />
              <div className="mt-4 mb-4">
                <h3 className="text-lg leading-6">Extras</h3>
                <div className="space-y-5 mt-5">
                  {menu.addons.map((addon) => {
                    const addonQty = getAddonQuantity(addon.id);
                    return (
                      <div key={addon.id} className="flex justify-between">
                        <div className="flex-1 grid grid-cols-[2fr_1fr] 200 max-w-[180px]">
                          <p>{addon.name}</p>
                          {/* Addons compound — keep "+" prefix, not discounted */}
                          <p className="text-xs text-neutral-600">
                            + ₦{Number(addon.price).toLocaleString()}
                          </p>
                        </div>

                        <div className="flex gap-2.5 items-center">
                          <button
                            type="button"
                            onClick={() => handleAddonDecrease(addon.id)}
                            disabled={addonQty === 0}
                            className="size-5 rounded-full bg-gray-200 flex justify-center items-center disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <RiSubtractFill className="size-4" />
                          </button>
                          <span className="text-center">{addonQty}</span>
                          <button
                            type="button"
                            onClick={() => handleAddonIncrease(addon.id)}
                            className="size-5 rounded-full bg-gray-200 flex justify-center items-center"
                          >
                            <RiAddFill className="size-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="mt-10 sm:mt-20 flex pb-4.5 gap-4 sm:gap-6 items-center justify-center">
          <div className="flex items-center gap-2 sm:gap-3.5">
            <Button
              type="button"
              onClick={handleQuantityDecrease}
              disabled={quantity <= 1}
              className="size-10.5 rounded-button bg-primary-300 hover:bg-primary-300 cursor-pointer flex justify-center items-center disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RiSubtractFill className="size-4 text-primary" />
            </Button>
            <span className="text-neutral-600 font-medium text-xl">
              {quantity}
            </span>
            <Button
              type="button"
              onClick={handleQuantityIncrease}
              className="size-10.5 rounded-button bg-primary-300 hover:bg-primary-300 cursor-pointer flex justify-center items-center"
            >
              <RiAddFill className="size-4 text-primary" />
            </Button>
          </div>
          <Button
            onClick={handleAddToCart}
            disabled={isPending}
            className="uppercase flex-1 py-3.5 px-5.5 h-10.5 sm:h-12 text-sm font-bold max-w-[184px] whitespace-normal disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isPending ? (
              <RiLoader2Line className="size-5 animate-spin" />
            ) : (
              `Order Item - ₦${Math.round(calculateTotal()).toLocaleString()}`
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ProductModal;
