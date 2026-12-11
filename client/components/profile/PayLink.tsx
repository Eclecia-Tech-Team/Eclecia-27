import { GoldButton } from "@/components/common/GoldButton";
import { PAYMENT_URL } from "@/constants/payment";

/** "Pay now" beside the registration ID the viewer pays with; opens Heritage's payment page in a new tab. */
export function PayLink() {
  return (
    <span className="pf-pay">
      <GoldButton href={PAYMENT_URL} target="_blank" rel="noopener noreferrer" size="sm">
        Pay now
      </GoldButton>
    </span>
  );
}
