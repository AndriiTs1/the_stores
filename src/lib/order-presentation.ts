type OrderStatus =
  | "PENDING"
  | "PAID"
  | "FULFILLED"
  | "CANCELLED"
  | "REFUNDED";

const messages = {
  de: {
    PENDING: [
      "Bestellung erhalten",
      "Deine Zahlung ist noch nicht bestätigt.",
    ],
    PAID: [
      "Vielen Dank für deine Bestellung!",
      "Deine Zahlung wurde bestätigt.",
    ],
    FULFILLED: [
      "Bestellung abgeschlossen",
      "Deine Bestellung wurde ausgeführt.",
    ],
    CANCELLED: [
      "Bestellung storniert",
      "Diese Bestellung wurde storniert.",
    ],
    REFUNDED: [
      "Bestellung erstattet",
      "Die Rückerstattung wurde erfasst.",
    ],
  },
  fr: {
    PENDING: [
      "Commande reçue",
      "Votre paiement n’est pas encore confirmé.",
    ],
    PAID: [
      "Merci pour votre commande !",
      "Votre paiement est confirmé.",
    ],
    FULFILLED: [
      "Commande terminée",
      "Votre commande a été traitée.",
    ],
    CANCELLED: [
      "Commande annulée",
      "Cette commande a été annulée.",
    ],
    REFUNDED: [
      "Commande remboursée",
      "Le remboursement a été enregistré.",
    ],
  },
  it: {
    PENDING: [
      "Ordine ricevuto",
      "Il pagamento non è ancora confermato.",
    ],
    PAID: [
      "Grazie per il tuo ordine!",
      "Il pagamento è stato confermato.",
    ],
    FULFILLED: [
      "Ordine completato",
      "Il tuo ordine è stato evaso.",
    ],
    CANCELLED: [
      "Ordine annullato",
      "Questo ordine è stato annullato.",
    ],
    REFUNDED: [
      "Ordine rimborsato",
      "Il rimborso è stato registrato.",
    ],
  },
  en: {
    PENDING: [
      "Order received",
      "Your payment has not yet been confirmed.",
    ],
    PAID: [
      "Thank you for your order!",
      "Your payment has been confirmed.",
    ],
    FULFILLED: [
      "Order completed",
      "Your order has been fulfilled.",
    ],
    CANCELLED: [
      "Order cancelled",
      "This order has been cancelled.",
    ],
    REFUNDED: [
      "Order refunded",
      "The refund has been recorded.",
    ],
  },
} as const;

export function getOrderPresentation(
  status: OrderStatus,
  locale: keyof typeof messages,
) {
  const [title, message] = messages[locale][status];

  return {
    title,
    message,
    paid: status === "PAID" || status === "FULFILLED",
  };
}
