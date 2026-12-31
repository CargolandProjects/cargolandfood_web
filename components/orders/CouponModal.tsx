"use client";

import { memo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "../ui/input";
import { useUpdateCheckout } from "@/lib/hooks/mutations/useUpdateCheckout";
import { DeliveryType } from "@/lib/services/cart.service";
import { toast } from "sonner";
import { RiLoader2Line } from "react-icons/ri";

interface CouponModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vendorId: string;
  deliveryType: DeliveryType;
  initialCode?: string;
}

function CouponModal({
  open,
  onOpenChange,
  vendorId,
  deliveryType,
  initialCode = "",
}: CouponModalProps) {
  const { mutate, isPending } = useUpdateCheckout();
  const [code, setCode] = useState(initialCode);

  const handleApply = () => {
    const trimmed = code.trim();
    if (!trimmed) {
      toast.error("Please enter a coupon code");
      return;
    }
    if (!vendorId) return;

    mutate(
      { vendorId, payload: { deliveryType, couponCode: trimmed } },
      {
        onSuccess: () => {
          toast.success("Coupon applied successfully");
          onOpenChange(false);
        },
        onError: (error: Error & { message?: string }) => {
          toast.error(error?.message || "Invalid or expired coupon code");
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="dialog min-h-auto! hide-scrollbar">
        <DialogHeader className="sm:dialog-t mt-4">
          <DialogTitle className="dialog-title max-sm:text-lg! max-sm:leading-6! text-center">
            Coupon
          </DialogTitle>
        </DialogHeader>

        <div className="mt-6 sm:mt-8 pb-4.5">
          <div className="w-full">
            <label htmlFor="coupon" className="text-sm font-medium">
              Enter Coupon Code
            </label>
            <Input
              id="coupon"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter coupon code"
              className="w-full mt-1 px-3 py-2.5 h-10 text-sm font-medium rounded-button bg-neutral-100 placeholder:text-[#8A8F98] focus-visible:ring-0"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleApply();
                }
              }}
            />
          </div>

          <Button
            className="submit-btn mt-8"
            onClick={handleApply}
            disabled={isPending}
          >
            {isPending ? (
              <RiLoader2Line className="size-5 animate-spin" />
            ) : (
              "ADD COUPON"
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default memo(CouponModal);
