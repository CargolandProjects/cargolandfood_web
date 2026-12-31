"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useUIStore } from "@/lib/stores/uiStore";
import RiderNoteModal from "../orders/RiderNoteModal";
import CouponSuccessModal from "../orders/CouponSuccessModal";
import CouponModal from "../orders/CouponModal";
import GiftModal from "../orders/GiftModal";
import PickupConfirmModal from "../orders/PickupConfirmModal";
import { Button } from "../ui/button";
import {
  useClearCart,
  useRemoveCartItem,
  useUpdateCart,
} from "@/lib/hooks/mutations/useMutateCart";
import { useMakePayment } from "@/lib/hooks/mutations/usePlaceOrder";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";
import { Separator } from "../ui/separator";
import {
  RiArrowGoBackLine,
  RiArrowLeftLine,
  RiArrowRightSLine,
  RiBankFill,
  RiCloseFill,
  RiCoupon2Fill,
  RiDeleteBin6Line,
  RiEBike2Line,
  RiGiftFill,
  RiLoader2Line,
  RiMapPinFill,
  RiRestaurant2Fill,
  RiWallet3Fill,
} from "react-icons/ri";
import { useCheckoutPreview } from "@/lib/hooks/queries/useCheckoutFlow";
import { Loader2, Minus, Plus } from "lucide-react";
import ConfirmationModal from "../ConfirmationModal";
import Loader from "../Loader";
import ErrorStateUi from "../ErrorStateUi";
import EmptyStateUi from "../EmptyStateUi";
import { useSession } from "@/lib/hooks/useSession";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { useWalletBalance } from "@/lib/hooks/queries/useWallet";
import { useChargeWallet } from "@/lib/hooks/mutations/useChargeWallet";
import { DeliveryType } from "@/lib/services/cart.service";
import RestaurantNoteModal from "../orders/RestaurantNoteModal";
import { Field, FieldLabel } from "../ui/field";
import { PaymentMethod } from "../orders/PageCheckOut";
import { useMediaQuery } from "@/lib/hooks/useMediaQuery";
import { fmtCurrency } from "@/lib/utils";
import { useDebounce } from "@/lib/hooks/useDebounce";
import { APIError, Cart, CartItem } from "@/lib/types/cart.types";

interface GlobalCheckoutProps {
  isDesktop: boolean;
  closeCheckout: () => void;
}
const GlobalCheckoutContent = ({
  isDesktop,
  closeCheckout,
}: GlobalCheckoutProps) => {
  const openOrderSuccess = useUIStore((s) => s.openOrderSuccess);
  const openAddress = useUIStore((s) => s.openAddresses);
  const vendorId = useUIStore((s) => s.checkout.payload?.vendorId) || "";
  const [deliveryType, setDeliveryType] = useState<DeliveryType>("DELIVERY");
  const [showAlert, setShowAlert] = useState(false);
  const [showRiderNote, setShowRiderNote] = useState(false);
  const [showRestaurantNote, setShowRestaurantNote] = useState(false);
  const [showCoupon, setShowCoupon] = useState(false);
  const [showGift, setShowGift] = useState(false);
  const [showConfirmPickup, setShowConfirmPickup] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(
    "WALLET",
  );
  const [isRemovingItemId, setIsRemovingItemId] = useState<string | null>(null);
  const { isAuthenticated } = useSession();

  const {
    data: checkoutData,
    isFetching,

    isSuccess,
    error,
    refetch,
  } = useCheckoutPreview(vendorId, deliveryType, isAuthenticated);
  // API mutations
  const { mutate: clearCart, isPending: isClearingCart } = useClearCart();
  const { mutate: updateCart, isPending: isUpdatingCart } = useUpdateCart();
  const { mutate: removeItem, isPending: isRemovingItem } =
    useRemoveCartItem(vendorId);
  const { mutate: makePayment, isPending: isMakingPayment } = useMakePayment();
  const { mutate: chargeWallet, isPending: isChargingWallet } =
    useChargeWallet();
  const { data: balance, isLoading: isBalanceLoading } =
    useWalletBalance(isAuthenticated);

  const [pendingQuantities, setPendingQuantities] = useState<
    Record<string, number>
  >({});
  const debouncedQuantities = useDebounce(pendingQuantities, 500);
  const lastFiredQuantities = useRef<Record<string, number>>({});

  const checkoutError = error as APIError<Cart>;
  const hasErrorCart = !!error?.data?.items;
  const isError = checkoutError && !hasErrorCart;

  const isPendingActions =
    isUpdatingCart ||
    isClearingCart ||
    isRemovingItem ||
    isMakingPayment ||
    isChargingWallet ||
    isFetching;

  // Extract data from API response
  const {
    subtotal = "0",
    deliveryFee = "0",
    serviceFee = "0",
    discountTotal = "0",
    couponDiscount = "0",
    total = "0",
  } = checkoutData || {};
  const cartItems =
    checkoutData?.cart.items || checkoutError?.data?.items || [];
  const cartAddress =
    checkoutData?.cart.addressSnapshot || checkoutError?.data?.addressSnapshot;
  const cartId = checkoutData?.cart.id || checkoutError?.data?.id;
  const errorMessage =
    checkoutError?.message.includes("Vendor cannot deliver") &&
    checkoutError.message;

  // This effect listens to the debounced cart item quantity value
  useEffect(() => {
    const keys = Object.keys(debouncedQuantities);
    if (keys.length === 0) return;

    keys.forEach((menuId) => {
      const targetQty = debouncedQuantities[menuId];

      // Find the item to get its current server quantity
      const item = cartItems.find((i) => i.menuId === menuId);
      if (!item) return;

      const delta = targetQty - item.quantity;
      console.log("DELTA QTY: ", delta);

      // 1. If the server catches up to our local target, clear the local override
      if (delta === 0) {
        setPendingQuantities((prev) => {
          if (prev[menuId] !== targetQty) return prev; // Guard against newer clicks
          delete lastFiredQuantities.current[menuId];

          const next = { ...prev };
          delete next[menuId];
          return next;
        });
        return;
      }

      // 2. If we already fired an API request for this exact quantity, skip
      if (lastFiredQuantities.current[menuId] === targetQty) return;

      lastFiredQuantities.current[menuId] = targetQty;

      // 3. Fire single API request
      updateCart(
        {
          item: {
            menuId: item.menuId,
            menuName: item.menuName,
            unitPrice: item.unitPrice,
            description: item.description,
            menuImg: item.menuImg,
            quantity: Math.abs(delta),
            action: delta > 0 ? "INCREMENT" : "DECREMENT",
            currency: "NGN",
          },
          vendorId,
        },
        {
          onSuccess: () => toast.success(" cart updated successfully"),

          // 4. ONLY clear on error (rollback).
          // On success, the background refetch will trigger `delta === 0` above.
          onError: () => {
            setPendingQuantities((prev) => {
              if (prev[menuId] !== targetQty) return prev;
              delete lastFiredQuantities.current[menuId];
              const next = { ...prev };
              delete next[menuId];
              return next;
            });
          },
        },
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQuantities]);

  const handleOrder = useCallback(
    (cartId: string, description: string) => {
      if (!paymentMethod) {
        toast.error("Please select a payment method");
        return;
      }

      if (paymentMethod === "DIGITAL_TRANSFER")
        makePayment(cartId, {
          onSuccess: (res) => {
            const authUrl = res.data.authorization_url;

            if (!authUrl) {
              toast.error("Payment initiation failed");
              return;
            }
            //Navigate to payment gateway url
            window.location.href = authUrl;
          },
        });

      if (paymentMethod === "WALLET")
        chargeWallet(
          { cartId, description },
          {
            onSuccess: () => {
              // order id and est time not yet included n response
              // const orderId = res.orderData.data.id;
              // openOrderSuccess({ preparationTime: "Soon", orderId });
              setShowConfirmPickup(false);
              closeCheckout();
            },
          },
        );
    },
    [paymentMethod, makePayment, chargeWallet, closeCheckout],
  );

  // Handle place order
  const handlePlaceOrder = (cartId: string, description: string) => {
    if (deliveryType === "PICKUP") {
      setShowConfirmPickup(true);
      return;
    }

    handleOrder(cartId, description);
  };

  // Handle clear cart
  const handleClearCart = () => {
    if (!cartId) return;

    clearCart(
      { cartId, vendorId },
      {
        onSuccess: () => {
          setShowAlert(false);
          closeCheckout();
        },
      },
    );
  };

  const handleRemoveCartItem = (cartId: string, cartItemId: string) => {
    if (!cartId || !cartItemId) return;
    setIsRemovingItemId(cartItemId);
    removeItem(
      { cartId: cartId, cartItemId: cartItemId },
      {
        onSettled: () => setIsRemovingItemId(null),
      },
    );
  };

  // Handle quantity change (increase or decrease)
  const handleQuantityChange = (
    item: CartItem,
    action: "increase" | "decrease",
  ) => {
    const baseQuantity = item.quantity;
    const currentQty = pendingQuantities[item.menuId] ?? baseQuantity;
    const newQty = action === "increase" ? currentQty + 1 : currentQty - 1;

    if (newQty < 1) return; // Don't allow quantity less than 1

    // Update local state instantly
    setPendingQuantities((prev) => ({ ...prev, [item.menuId]: newQty }));
  };

  const handleOpenAddress = () =>
    openAddress({
      deliveryType,
      source: "checkout",
      vendorId,
    });

  const orderSummary = cartItems
    .map((item) => {
      const addonNames = item.addons.map((addon) => addon.name).join(", ");
      return addonNames
        ? `${
            item.quantity > 1
              ? `${item.quantity} portions of ${item.menuName}`
              : `1 portion of ${item.menuName}`
          } + ${addonNames}`
        : `${
            item.quantity > 1
              ? `${item.quantity} portions of ${item.menuName}`
              : `1 portion of ${item.menuName}`
          }`;
    })
    .join(" • ");

  // Create memoized modal props object
  const getmodalProps = useCallback(
    (
      orderSummary: string,
      isChargingWallet: boolean,
      isMakingPayment: boolean,
    ) => ({
      riderNote: {
        open: showRiderNote,
        onOpenChange: setShowRiderNote,
        initialMessage: checkoutData?.cart.noteToRider || "",
        vendorId,
        deliveryType,
      },
      restaurantNote: {
        open: showRestaurantNote,
        onOpenChange: setShowRestaurantNote,
        initialMessage: checkoutData?.cart.noteToRestaurant || "",
        vendorId,
        deliveryType,
      },
      coupon: {
        open: showCoupon,
        onOpenChange: setShowCoupon,
        vendorId,
        deliveryType,
        initialCode:
          (checkoutData?.cart as { couponCode?: string } | undefined)
            ?.couponCode ?? "",
      },
      gift: {
        open: showGift,
        onOpenChange: setShowGift,
      },
      pickupConfirm: {
        open: showConfirmPickup,
        onOpenChange: setShowConfirmPickup,
        description: orderSummary,
        isChargingWallet,
        isMakingPayment,
        onConfirm: (cartId: string, description: string) =>
          handleOrder(cartId, description),
      },
      couponSuccess: {
        open: showSuccess,
        onOpenChange: setShowSuccess,
      },
      clearCartModal: {
        open: showAlert,
        onOpenChange: setShowAlert,
      },
    }),
    [
      showRiderNote,
      checkoutData?.cart,
      vendorId,
      deliveryType,
      showRestaurantNote,
      showCoupon,
      showGift,
      showConfirmPickup,
      showSuccess,
      showAlert,
      handleOrder,
    ],
  );

  // console.log("Order SUmmary: ", orderSummary);
  const modalProps = getmodalProps(
    orderSummary,
    isChargingWallet,
    isMakingPayment,
  );

  return (
    <>
      <div className="h-full overflow-y-auto hide-scrollbar bg-white pb-4 sm:pb-6">
        {/* Header */}
        {isDesktop ? (
          <SheetHeader className="p-0 sm:pt-6 pb-1 sticky top-0 z-20 px-6 bg-white flex flex-row items-center justify-between gap-2">
            <div className="flex gap-2">
              {closeCheckout && (
                <button onClick={closeCheckout} className="">
                  <RiArrowGoBackLine className="size-5" />
                </button>
              )}
              <SheetTitle className="text-xl font-medium max-sm:text-center leading-7">
                Checkout
              </SheetTitle>
            </div>
            <SheetClose asChild>
              <button className="size-10 flex justify-center items-center rounded-full bg-neutral-100">
                <RiCloseFill className="size-6" />
              </button>
            </SheetClose>
          </SheetHeader>
        ) : (
          // Mobile Header
          <div className="py-4 sticky top-0 z-20 flex items-center justify-center bg-white">
            <button onClick={closeCheckout} className="absolute left-6.5">
              <RiArrowLeftLine className="size-5" />
            </button>
            <h2 className="text-lg sm:text-xl font-medium leading-6 sm:leading-7">
              Checkout
            </h2>
          </div>
        )}

        {isFetching && !isSuccess && (
          <div className="h-full flex justify-center items-center px-4 sm:px-6">
            <Loader size={12} />
          </div>
        )}

        {isError && !isFetching && (
          <div className="h-full flex justify-center items-center px-4 sm:px-6">
            <ErrorStateUi
              message={error?.message || "Error Getting Orders"}
              actionMessage="retry"
              action={refetch}
            />
          </div>
        )}

        {isSuccess && cartItems.length === 0 && (
          <div className="h-full flex justify-center items-center px-4 sm:px-6">
            <EmptyStateUi
              message="No pending Orders"
              description="Order to proceed to checkout"
            />
          </div>
        )}

        {(isSuccess || checkoutError?.data) && cartItems.length > 0 && (
          <div className="px-4 sm:px-6">
            {isDesktop && <Separator className="mt-2 mb-6" />}

            {/* Pack Items */}
            <div className="space-y-4 sm:space-y-6 max-sm:mt-1.25">
              {cartItems.map((item, index) => {
                const addonsSummary = item.addons
                  .map((addon) => addon.name)
                  .join(", ");

                // Get the visual quantity (local override or server truth)
                const displayQuantity =
                  pendingQuantities[item.menuId] ?? item.quantity;

                return (
                  <div
                    key={item.menuId}
                    className="rounded-2xl border border-gray-200 bg-white p-3"
                  >
                    {/* Pack Header */}
                    <div className="flex items-center justify-between mb-2">
                      <h2 className="text-sm font-normal text-gray-500">
                        Pack {index + 1}
                      </h2>
                      <button
                        onClick={() =>
                          handleRemoveCartItem(item.cartId, item.id)
                        }
                        // disabled
                        className="text-primary transition-colors bg-primary-300 p-1.5 rounded-md "
                        aria-label="Delete pack"
                      >
                        {isRemovingItemId === item.id ? (
                          <Loader2 className="size-5 animate-spin text-cargo-error/60" />
                        ) : (
                          <RiDeleteBin6Line className="size-5 text-primary" />
                        )}
                      </button>
                    </div>

                    {/* Pack Item */}
                    <div className="flex items-end justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <span className="text-xl font-medium">
                          {displayQuantity}x
                        </span>
                        <div>
                          <h3 className="text-base font-normal leading-5">
                            {item.menuName}
                          </h3>
                          {addonsSummary && (
                            <span className="text-neutral-600">
                              + {addonsSummary}
                            </span>
                          )}
                          {/* {item.addons.length > 0 && (
                                 <p className="text-sm font-normal text-gray-500">
                                   {item.addons
                                     .map((addon) => `+ ${addon.name}`)
                                     .join(", ")}
                                 </p>
                               )} */}
                        </div>
                      </div>
                      {/* Increment Decrement Buttons */}
                      <div className="flex items-center gap-2.5">
                        <button
                          onClick={() => handleQuantityChange(item, "decrease")}
                          disabled={displayQuantity <= 1}
                          className="size-5 rounded-full bg-gray-200 hover:bg-gray-300 flex items-center justify-center disabled:opacity-50 transition-colors"
                          aria-label="Decrease packs"
                        >
                          <Minus className="size-4" />
                        </button>
                        <span className="text-sm font-normal text-center">
                          {displayQuantity}
                        </span>
                        <button
                          onClick={() => handleQuantityChange(item, "increase")}
                          className="size-5 rounded-full bg-gray-200 hover:bg-gray-300 flex items-center justify-center disabled:opacity-50 transition-colors"
                          aria-label="Increase packs"
                        >
                          <Plus className="size-4 text-black" />
                        </button>
                      </div>
                    </div>

                    {/* Packs Counter */}
                    <div className="flex items-center justify-between">
                      <span className="text-base font-medium">
                        {fmtCurrency(item.totalPrice)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <Separator className="my-4 sm:my-6" />

            {/* Message rows */}
            <div className="space-y-4 mb-6">
              <button
                onClick={() => setShowRiderNote(true)}
                className="w-full flex items-center justify-between group cursor-pointer text-start"
              >
                <div className="flex items-center gap-2 ">
                  <RiRestaurant2Fill className="size-5 text-neutral-600 shrink-0" />
                  <div>
                    <p className="text-base leading-5 block group-hover:underline ">
                      Have a message for the rider ?
                    </p>
                    <p className="mt-0.5 text-gray-500 text-xs">
                      {checkoutData?.cart.noteToRider}
                    </p>
                  </div>
                </div>
                <RiArrowRightSLine className="size-5 text-neutral-500" />
              </button>

              <button
                onClick={() => setShowRestaurantNote(true)}
                className="w-full flex items-center justify-between group cursor-pointer text-start"
              >
                <div className="flex items-center gap-2 ">
                  <RiEBike2Line className="size-5 text-neutral-600 shrink-0" />
                  <div>
                    <p className="text-base leading-5 block group-hover:underline ">
                      Have a message for the rider ?
                    </p>
                    <p className="mt-0.5 text-gray-500 text-xs">
                      {checkoutData?.cart.noteToRestaurant}
                    </p>
                  </div>
                </div>
                <RiArrowRightSLine className="size-5 text-neutral-500" />
              </button>

              <button
                onClick={() => setShowGift(true)}
                className="w-full p-3 bg-neutral-100 rounded-md flex items-center justify-between hover:underline cursor-pointer"
              >
                <span className="flex items-center gap-2 text-sm">
                  <RiGiftFill className="size-5 icon-r-left text-primary" />
                  Ordering for someone else?
                </span>
                <RiArrowRightSLine className="size-5 text-neutral-500" />
              </button>
            </div>

            {/* Delivery vs Pickup */}
            <RadioGroup
              value={deliveryType}
              onValueChange={(v: DeliveryType) => setDeliveryType(v)}
              className="gap-2"
            >
              <label
                onClick={() => setDeliveryType("DELIVERY")}
                className="flex items-center justify-between cursor-pointer select-none"
              >
                <span className="text-base leading-5">Delivery</span>
                <RadioGroupItem value="DELIVERY" />
              </label>

              <label
                onClick={() => setDeliveryType("PICKUP")}
                className="flex items-center justify-between cursor-pointer select-none"
              >
                <span className="text-base leading-5">Pickup</span>
                <RadioGroupItem value="PICKUP" />
              </label>
            </RadioGroup>

            <Separator className="my-4 sm:my-6" />

            {/* Delivery details */}
            {deliveryType === "DELIVERY" && (
              <div className="mb-6">
                <h3 className="text-base font-medium leading-6">
                  Delivery Details
                </h3>
                <div className="space-y-2 mt-4">
                  <button
                    onClick={handleOpenAddress}
                    className="w-full flex items-center justify-between group"
                  >
                    <p className="flex items-center gap-2 ">
                      <RiMapPinFill className="size-5 text-primary shrink-0" />
                      <p className="text-start">
                        <span className="text-base leading-5 line-clamp-1">
                          {cartAddress?.addressLine1}
                        </span>
                        <span className="text-xs text-red-500 text-start group-hover:underline underline-offset-2">
                          {errorMessage}
                        </span>
                      </p>
                    </p>
                    <RiArrowRightSLine className="size-5 text-neutral-500" />
                  </button>
                </div>
              </div>
            )}

            {/* Payment method */}
            <div>
              <h3 className="text-base font-medium leading-6">
                Payment Method
              </h3>
              <div className="mt-4 space-y-2">
                <RadioGroup
                  orientation="horizontal"
                  value={paymentMethod}
                  onValueChange={(v: PaymentMethod) => setPaymentMethod(v)}
                  className="gap-2"
                >
                  {/*  Wallet */}
                  <FieldLabel
                    htmlFor="wallet"
                    onClick={() => setPaymentMethod("WALLET")}
                    className="bg-transparent! border-none!"
                  >
                    <Field
                      orientation="horizontal"
                      className="p-0! gap-2 justify-between hover:cursor-pointer"
                    >
                      <p className="flex items-center gap-2 text-base ">
                        <RiWallet3Fill className="size-5 text-primary" /> Wallet
                        Balance -
                        {isBalanceLoading ? (
                          <Loader styles="size-4! text-neutral-400!" />
                        ) : (
                          <span className="text-base font-medium ml-1">
                            {fmtCurrency(balance ?? "0")}
                          </span>
                        )}
                      </p>
                      <RadioGroupItem id="wallet" value="WALLET" />
                    </Field>
                  </FieldLabel>
                  {/* Digital transfer */}
                  <FieldLabel
                    htmlFor="digitalTransfer"
                    onClick={() => setPaymentMethod("DIGITAL_TRANSFER")}
                    className="bg-transparent! border-none!"
                  >
                    <Field
                      orientation="horizontal"
                      className="p-0! gap-2 justify-between hover:cursor-pointer"
                    >
                      <p className="flex items-center gap-2 text-base ">
                        <RiBankFill className="size-5 text-primary" /> Digital
                        Transfer
                      </p>
                      <RadioGroupItem
                        id="digitalTransfer"
                        value="DIGITAL_TRANSFER"
                      />
                    </Field>
                  </FieldLabel>
                </RadioGroup>
              </div>
            </div>

            <Separator className="my-4 sm:my-6" />

            {/* Coupon code */}
            <div>
              <button
                onClick={() => setShowCoupon(true)}
                className="w-full flex items-center justify-between hover:underline"
              >
                <span className="flex items-center gap-2 text-base leading-5">
                  <RiCoupon2Fill className="size-5 text-primary" /> Enter Coupon
                  Code
                </span>
                <RiArrowRightSLine className="size-5 text-neutral-500" />
              </button>
            </div>

            <Separator className="my-6" />

            {/* Payment summary */}
            <div className="">
              <h3 className="text-base font-medium leading-6">
                Payment Summary
              </h3>
              <div className="mt-4 space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-sm leading-4.5">Orders</span>
                  <span>{fmtCurrency(subtotal)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-sm leading-4.5">Delivery Fee</span>
                  <span>{fmtCurrency(deliveryFee)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-sm leading-4.5">Service Fee</span>
                  <span>{fmtCurrency(serviceFee)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-sm leading-4.5">Discounts</span>
                  <span>{fmtCurrency(discountTotal)}</span>
                </div>

                {Number(couponDiscount) > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-sm leading-4.5">Coupon</span>
                    <span>{fmtCurrency(couponDiscount)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between text-sm font-medium mt-4">
                  <span className="text-base font-medium ">Total</span>
                  <span className="text-base font-medium ">
                    {fmtCurrency(total || subtotal)}
                  </span>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 mt-6">
              <Button
                onClick={() =>
                  handlePlaceOrder(cartItems[0].cartId, orderSummary)
                }
                disabled={isPendingActions}
                className="submit-btn flex-1"
              >
                {isMakingPayment || isChargingWallet ? (
                  <RiLoader2Line className="size-5 animate-spin" />
                ) : (
                  "PLACE ORDER"
                )}
              </Button>
              <Button
                onClick={() => setShowAlert(true)}
                variant="outline"
                disabled={isPendingActions}
                className="submit-btn flex-1 hover:bg-gray-50 text-neutral-500 border-neutral-300"
              >
                {isClearingCart ? (
                  <RiLoader2Line className="size-5 animate-spin" />
                ) : (
                  "CANCEL ORDERS"
                )}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Activity Modals */}
      {showRiderNote && <RiderNoteModal {...modalProps.riderNote} />}
      {showRestaurantNote && (
        <RestaurantNoteModal {...modalProps.restaurantNote} />
      )}
      {showSuccess && <CouponSuccessModal {...modalProps.couponSuccess} />}
      {showCoupon && <CouponModal {...modalProps.coupon} />}
      {showGift && <GiftModal {...modalProps.gift} />}
      {showConfirmPickup && (
        <PickupConfirmModal
          {...modalProps.pickupConfirm}
          cartId={cartItems[0]?.cartId}
        />
      )}
      <ConfirmationModal
        confirmText="Clear"
        description="Are you sure you want to clear your cart?"
        title="Clear Cart?"
        open={showAlert}
        onOpenChange={setShowAlert}
        onConfirm={handleClearCart}
      />
    </>
  );
};

const GlobalCheckout = () => {
  const open = useUIStore((s) => s.checkout.open);
  const closeCheckout = useUIStore((s) => s.closeCheckout);

  // Detect if we're on desktop (only runs once on mount, then on resize)
  const isDesktop = useMediaQuery("(min-width: 640px)"); // Adjust the breakpoint as needed

  return (
    <>
      {isDesktop && (
        <Sheet open={open} onOpenChange={closeCheckout}>
          <SheetContent className="min-w-116! [&>button]:hidden">
            <GlobalCheckoutContent
              isDesktop={isDesktop}
              closeCheckout={closeCheckout}
            />
          </SheetContent>
        </Sheet>
      )}

      <AnimatePresence mode="wait">
        {!isDesktop && open && (
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "tween", ease: "easeOut", duration: 0.15 }}
            className="fixed z-37 inset-0 bg-white"
          >
            <GlobalCheckoutContent
              isDesktop={isDesktop}
              closeCheckout={closeCheckout}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default GlobalCheckout;
