/** Customer-facing wording for the withdrawal restriction. Shared by server and UI so they can never drift apart. */
export const WITHDRAWAL_RESTRICTED_TITLE = "Withdrawal Restricted";
export const WITHDRAWAL_RESTRICTED_MESSAGE =
  "Some of the funds in your KivexPay wallet were credited by KivexPay administration or received through an internal KivexPay transfer. These funds cannot be withdrawn directly.\n\nPlease contact KivexPay Administration for assistance.";
export const WITHDRAWAL_RESTRICTED_NOTIFICATION =
  "Your withdrawal cannot be completed because part of your wallet balance contains restricted KivexPay funds. Please contact KivexPay Administration.";

export const PERSONAL_FUNDS_HELP = "Funds deposited into your wallet through supported payment methods. Eligible for withdrawal.";
export const KIVEXPAY_FUNDS_HELP = "Funds credited by KivexPay administration or received from other KivexPay users. Transferable within KivexPay but not directly withdrawable.";
