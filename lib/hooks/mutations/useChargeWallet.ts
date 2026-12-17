import { wallet } from "@/lib/services/wallet.service";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

export function useChargeWallet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: wallet.chargeWallet,

    onSuccess: (res) => {
      // The cart no longer exists — don't refetch the preview.
      queryClient.invalidateQueries({ queryKey: ["checkoutPreview"] });
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["walletBalance"] });

      toast.success(res.message || "Order placed successfully");
    },

    onError: (error) => {
      const message = error.message || "Failed to place order";
      toast.error(message);
    },
  });
}
