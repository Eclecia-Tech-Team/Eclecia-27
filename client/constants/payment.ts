/**
 * Fees are paid on Heritage's own payment page with the payer's registration ID
 * (solo registrants, or the team leader for a team). There is no webhook or
 * callback: payments are checked once a day and marked verified by hand, so the
 * site can only send people to the page and tell them to check back.
 */
export const PAYMENT_URL = "https://www.theheritage.ac.in/Events/Eclecia27Payment.aspx";

/** How long verification takes, in the words the site and the mails use. */
export const PAYMENT_CHECK_NOTE = "Payment confirmation is processed within 24 to 48 hours of paying.";
