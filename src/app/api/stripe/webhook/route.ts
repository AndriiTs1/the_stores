import type Stripe from "stripe";
import { cancelPendingOrder, markOrderPaid } from "@/lib/orders";
import { db } from "@/lib/db";
import { getStripe } from "@/lib/payments";

/**
 * Stripe webhook — the source of truth for payment status.
 * Dashboard → Developers → Webhooks → endpoint https://<your-domain>/api/stripe/webhook
 * Events: checkout.session.completed, checkout.session.async_payment_succeeded,
 *         checkout.session.async_payment_failed, checkout.session.expired
 */
export async function POST(req: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return new Response("Stripe not configured", { status: 501 });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await req.text(), req.headers.get("stripe-signature") ?? "", secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  const supportedEvents = [
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
    "checkout.session.expired",
  ];

  if (!supportedEvents.includes(event.type)) {
    return Response.json({ ignored: true });
  }

  const session = event.data.object as Stripe.Checkout.Session;
  const orderId = session.metadata?.orderId;
  const storeSlug = session.metadata?.store;

  if (!orderId || !storeSlug || session.mode !== "payment") {
    return Response.json({ ignored: true });
  }

  const order = await db.order.findUnique({
    where: { id: orderId },
    select: {
      status: true,
      checkoutKey: true,
      total: true,
      currency: true,
      paymentProvider: true,
      paymentRef: true,
      store: { select: { slug: true } },
    },
  });

  if (
    !order ||
    order.store.slug !== storeSlug ||
    order.total !== session.amount_total ||
    order.currency.toLowerCase() !== session.currency?.toLowerCase()
  ) {
    return new Response("Payment mismatch", { status: 400 });
  }

  if (
    order.status === "PENDING" &&
    order.checkoutKey &&
    order.paymentProvider === null &&
    order.paymentRef === null
  ) {
    return new Response(
      "Payment attachment pending",
      { status: 503 },
    );
  }

  if (
    order.paymentProvider !== "stripe" ||
    order.paymentRef !== session.id
  ) {
    return new Response("Payment mismatch", { status: 400 });
  }

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      if (
        session.status === "complete" &&
        session.payment_status === "paid"
      ) {
        await markOrderPaid(orderId, "stripe", session.id);
      }
      break;

    case "checkout.session.async_payment_failed":
    case "checkout.session.expired": {
      const current = await stripe.checkout.sessions.retrieve(session.id);

      if (
        current.id !== session.id ||
        current.mode !== "payment" ||
        current.metadata?.orderId !== orderId ||
        current.metadata?.store !== storeSlug ||
        current.amount_total !== order.total ||
        current.currency?.toLowerCase() !== order.currency.toLowerCase()
      ) {
        return new Response("Payment mismatch", { status: 400 });
      }

      if (
        current.status === "complete" &&
        current.payment_status === "paid"
      ) {
        await markOrderPaid(orderId, "stripe", current.id);
        break;
      }

      if (
        current.payment_status === "unpaid" &&
        current.status === "expired"
      ) {
        await cancelPendingOrder(orderId, current.id);
      } else if (
        event.type === "checkout.session.async_payment_failed" &&
        current.status === "complete" &&
        current.payment_status === "unpaid"
      ) {
        const intentId =
          typeof current.payment_intent === "string"
            ? current.payment_intent
            : current.payment_intent?.id;

        if (!intentId) {
          return new Response(
            "Payment state unconfirmed",
            { status: 503 },
          );
        }

        const intent = await stripe.paymentIntents.retrieve(
          intentId,
        );

        if (
          intent.id !== intentId ||
          intent.metadata.orderId !== orderId ||
          intent.amount !== order.total ||
          intent.currency.toLowerCase() !==
            order.currency.toLowerCase()
        ) {
          return new Response(
            "Payment mismatch",
            { status: 400 },
          );
        }

        if (
          intent.status === "canceled" &&
          intent.amount_received === 0
        ) {
          await cancelPendingOrder(orderId, current.id);
        } else {
          return new Response(
            "Payment state unconfirmed",
            { status: 503 },
          );
        }
      }
      break;
    }
  }

  return Response.json({ received: true });
}
