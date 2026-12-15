// The shop's transactional email, sent through Resend and NEVER MailerLite.
// A newsletter unsubscribe must never suppress a paid delivery, so the two
// systems are kept apart on purpose.
//
// Look and voice come from src/lib/email-theme.ts, shared with the blog's
// comment notifications so every email the site sends matches. Every message
// is rendered by a pure render*() so it can be previewed and tested without
// sending.

import { Resend } from "resend";
import { escapeHtml } from "@/lib/sanitize";
import { SITE_URL } from "@/lib/seo";
import { T, SMALL_STYLE, emailButton, emailEyebrow, emailLink, emailMedia, emailP, emailPanel, emailShell } from "@/lib/email-theme";
import { PRODUCTS } from "./catalog";
import { formatMoney } from "./prices";
import { AMAZON_REVIEW_URL } from "./amazon";
import type { Order } from "./orders";

const FROM = "Keegan at Half Pint Mama <orders@halfpintmama.com>";
const REPLY_TO = "keegan@halfpintmama.com";

let client: Resend | null = null;
function resend(): Resend {
  if (!client) {
    const key = process.env.RESEND_API_KEY;
    if (!key) throw new Error("RESEND_API_KEY is not configured");
    client = new Resend(key);
  }
  return client;
}

function ownerAddress(): string {
  return process.env.SHOP_ORDER_NOTIFY || process.env.NOTIFICATION_EMAIL || "keegan@halfpintmama.com";
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

// ---- building blocks (shared with the rest of the site in email-theme.ts) ----

const SMALL = SMALL_STYLE;
const p = emailP;
const a = emailLink;
const button = emailButton;
const panel = emailPanel;
const eyebrow = emailEyebrow;
const media = emailMedia;
function shell(heading: string, body: string, lede?: string, signOff = true): string {
  return emailShell(heading, body, { lede, signOff });
}

const COVER = `<img src="${SITE_URL}/images/rest-and-rise-cover.jpg" width="96" height="137" alt="Rest & Rise cover" style="display: block; width: 96px; height: auto; border: 0; border-radius: 6px; box-shadow: 0 6px 16px rgba(58,58,56,0.18);" />`;
const LABEL_THUMB = `<img src="${SITE_URL}/images/labels-preview-label.png" width="150" height="125" alt="One filled-in freezer label" style="display: block; width: 150px; max-width: 100%; height: auto; border: 0; border-radius: 8px; border: 1px solid ${T.beige};" />`;

const SIGN_OFF_TEXT = "\nWith love,\nKeegan\nhalfpintmama.com | @halfpint.mama\n";

function orderLines(order: Order): { items: string; bought: string; total: string; shipTo: string[] } {
  const qty = order.quantity > 1 ? ` × ${order.quantity}` : "";
  const bought = order.productIds.map((id) => (id === "book" ? `${PRODUCTS[id].name}, signed hardcover` : PRODUCTS[id].name)).join(" + ") || "your order";
  // The preorder bonus is not a purchased line, but the buyer should see it
  // named on their order all the same.
  const bonus = order.phase === "preorder" && order.productIds.includes("book") && !order.productIds.includes("labels")
    ? " + Printable Freezer Labels (free with preorder)"
    : "";
  const items = bought + qty + bonus;
  const parcel = bought + qty;
  const total = order.amountTotal != null && order.currency ? formatMoney(order.amountTotal, order.currency) : "";
  const ship = order.shipping;
  const shipTo = ship
    ? [ship.name, ship.line1, ship.line2, [ship.city, ship.state, ship.postalCode].filter(Boolean).join(", "), ship.country].filter(
        (l): l is string => !!l
      )
    : [];
  return { items, bought: parcel, total, shipTo };
}

const LABELS_HOWTO_HTML =
  p("<strong>One thing to know: open the labels on a computer to fill them in.</strong> A phone will show you the sheet, but the boxes only type on a computer. In Acrobat Reader, Chrome, Edge or Firefox, picking a recipe fills in its freezer directions for you.") +
  p("The link is yours to keep. Print as many sheets as you like, whenever you like. The PDF is made just for you, with your email in the footer.");
const LABELS_HOWTO_TEXT =
  "One thing to know: open the labels on a computer to fill them in. A phone will show you the sheet, but the boxes only type on a computer. In Acrobat Reader, Chrome, Edge or Firefox, picking a recipe fills in its freezer directions for you.\n\n" +
  "The link is yours to keep. Print as many sheets as you like, whenever you like. The PDF is made just for you, with your email in the footer.\n\n";
const LOST_LINK_HTML = `<p style="${SMALL}">Lose this email one day? Get a fresh labels link any time at ${a(`${SITE_URL}/shop/labels`, "halfpintmama.com/shop/labels")}.</p>`;
const LOST_LINK_TEXT = `Lose this email one day? Get a fresh labels link any time at ${SITE_URL}/shop/labels\n`;

// The order summary: cover thumbnail beside what was bought, the total, where
// it ships, and the reference. Digital-only orders skip the cover.
function summaryPanel(order: Order, items: string, total: string, shipTo: string[], showCover: boolean): string {
  const text =
    eyebrow("Your order") +
    `<p style="margin: 0 0 6px; font-family: ${T.serif}; font-size: 20px; line-height: 130%; color: ${T.heading};"><strong>${escapeHtml(items)}</strong></p>` +
    (total ? `<p style="margin: 0 0 8px; font-family: ${T.sans}; font-size: 15px; color: ${T.text};">${escapeHtml(total)} total${shipTo.length ? ", shipping included" : ""}</p>` : "") +
    (shipTo.length ? `<p style="margin: 0 0 8px; font-family: ${T.sans}; font-size: 14px; line-height: 150%; color: ${T.text};">Shipping to ${shipTo.map(escapeHtml).join(", ")}</p>` : "") +
    `<p style="margin: 0; font-family: ${T.sans}; font-size: 12px; color: ${T.muted};">Order reference ${escapeHtml(order.sessionId)}</p>`;
  return panel(showCover ? media(COVER, text, 96) : text);
}

// The labels block: a bonus callout with the label thumbnail and the button.
function labelsBlock(labelsUrl: string, preorder: boolean): string {
  const text =
    eyebrow(preorder ? "Your preorder bonus, ready now" : "Your labels") +
    `<p style="margin: 0 0 6px; font-family: ${T.serif}; font-size: 20px; line-height: 130%; color: ${T.heading};"><strong>Printable freezer labels for every recipe in the book</strong></p>` +
    `<p style="margin: 0 0 12px; font-family: ${T.sans}; font-size: 14px; line-height: 150%; color: ${T.text};">Pick a recipe and the label fills in its best-by line and freezer directions. Print onto Avery 5524 sheets, or any 4&quot; &times; 3&#8531;&quot; label.</p>` +
    button(escapeHtml(labelsUrl), "Open my labels");
  return panel(media(LABEL_THUMB, text, 150), T.creamTint) + LABELS_HOWTO_HTML;
}

// ---- the messages ------------------------------------------------------------

// The buyer's confirmation, sent once for every paid order: what they bought,
// what it cost, where it ships, when, and the labels link if the order carries
// one. This is the email "reply to your confirmation" refers to.
export function renderOrderConfirmation(order: Order, labelsUrl: string | null): RenderedEmail {
  const { items, total, shipTo } = orderLines(order);
  const hasBook = order.productIds.includes("book");
  const preorder = hasBook && order.phase === "preorder";
  const ships = order.shipEstimate ? ` It ships ${escapeHtml(order.shipEstimate)}, and I will email you the moment it is on its way.` : "";

  const subject = preorder
    ? `Your Rest & Rise preorder is in${labelsUrl ? " (and your labels are ready)" : ""}`
    : hasBook
      ? "Your Rest & Rise order is in"
      : "Your Rest & Rise freezer labels are ready";

  const opening = preorder
    ? p(`Thank you for preordering <em>Rest &amp; Rise</em>. Your copy is spoken for, and I will sign it and pack it myself.${ships}`)
    : hasBook
      ? p(`Thank you for your order. Your copy of <em>Rest &amp; Rise</em> is spoken for, and I will sign it and pack it myself.${ships}`)
      : p("Thank you for your order. Your printable freezer labels are ready right now.");

  const summary = summaryPanel(order, items, total, shipTo, hasBook);
  const labels = labelsUrl ? labelsBlock(labelsUrl, preorder) : "";
  const cancel = preorder
    ? p("Changed your mind? Reply to this email any time before your book ships and I will refund it in full.")
    : "";
  const closing = p(
    hasBook
      ? `In the meantime, every fill-in page from the book is a free printable on the site: ${a(`${SITE_URL}/shop`, "halfpintmama.com/shop")}.`
      : "Label everything: what it is, the date, and how to reheat it. Future you will thank you."
  ) + (labelsUrl ? LOST_LINK_HTML : `<p style="${SMALL}">Questions about your order? Just reply to this email.</p>`);

  const html = shell(
    preorder ? "You are in!" : "Thank you!",
    opening + summary + labels + cancel + closing,
    preorder ? "Hi friend, your freezer is about to get a lot more interesting." : "Hi friend,"
  );

  const text =
    "Hi friend,\n\n" +
    (preorder
      ? `Thank you for preordering Rest & Rise. Your copy is spoken for, and I will sign it and pack it myself.${order.shipEstimate ? ` It ships ${order.shipEstimate}, and I will email you the moment it is on its way.` : ""}`
      : hasBook
        ? `Thank you for your order. Your copy of Rest & Rise is spoken for, and I will sign it and pack it myself.${order.shipEstimate ? ` It ships ${order.shipEstimate}.` : ""}`
        : "Thank you for your order. Your printable freezer labels are ready right now.") +
    `\n\n${items}${total ? ` - ${total}` : ""}\n` +
    (shipTo.length ? `Shipping to ${shipTo.join(", ")}\n` : "") +
    (preorder ? "Changed your mind? Reply to this email any time before your book ships and I will refund it in full.\n\n" : "") +
    `Order reference ${order.sessionId}\n\n` +
    (labelsUrl ? `${preorder ? "Your preorder bonus is ready now. The printable freezer labels for every recipe in the book" : "Here are your labels"}: ${labelsUrl}\n\n${LABELS_HOWTO_TEXT}` : "") +
    (hasBook ? `In the meantime, every fill-in page from the book is a free printable on the site: ${SITE_URL}/shop\n\n` : "Label everything: what it is, the date, and how to reheat it. Future you will thank you.\n\n") +
    (labelsUrl ? LOST_LINK_TEXT : "Questions about your order? Just reply to this email.\n") +
    SIGN_OFF_TEXT;

  return { subject, html, text };
}

// "It's on its way": sent by Keegan (scripts/shop/notify-shipped.mjs) once a
// book order is in the mail. Keeps the promise the confirmation makes.
const LABELS_FIXED_AT = new Date("2026-11-27T00:00:00Z");

export function renderShippedNotice(order: Order, tracking?: string): RenderedEmail {
  const trackUrl = tracking ? `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(tracking)}` : "";
  const trackNote = "It ships USPS Media Mail, which usually takes about a week. Tracking can take a day to show its first scan.";
  // Only the physical goods are in the mail; the labels went by email already.
  const { bought: items, shipTo } = orderLines(order);
  const copies = order.quantity > 1 ? `your ${order.quantity} copies of <em>Rest &amp; Rise</em> are` : `your copy of <em>Rest &amp; Rise</em> is`;
  const copiesText = order.quantity > 1 ? `your ${order.quantity} copies of Rest & Rise are` : `your copy of Rest & Rise is`;
  const where = shipTo.length
    ? panel(media(COVER, eyebrow("In the mail") + `<p style="margin: 0 0 6px; font-family: ${T.serif}; font-size: 20px; line-height: 130%; color: ${T.heading};"><strong>${escapeHtml(items)}</strong></p><p style="margin: 0; font-family: ${T.sans}; font-size: 14px; line-height: 150%; color: ${T.text};">Heading to ${shipTo.map(escapeHtml).join(", ")}</p>`, 96))
    : "";
  // Labels files downloaded before this date only filled in after a click outside
  // the recipe box (fixed Nov 26 2026). The link itself serves the fixed file.
  const oldLabels = order.phase === "preorder" && order.created !== null && order.created < LABELS_FIXED_AT;
  const labelsLine = "Your freezer labels link now has an easier version: the label fills in the moment you pick a recipe. Download it again before you print.";
  const html = shell(
    "It is on its way!",
    p(`Good news: ${copies} in the mail, signed and packed by me this morning.`) +
      where +
      (tracking ? p(`<strong>Tracking number:</strong> ${a(trackUrl, tracking)}. ${trackNote}`) : "") +
      p(`While you wait, the prep day planner and both stock-up lists are free to print: ${a(`${SITE_URL}/shop`, "halfpintmama.com/shop")}. Week 30 is setup week, so there is no rush.`) +
      (oldLabels ? p(`${labelsLine} The link is in your order confirmation email, or get a fresh one at ${a(`${SITE_URL}/shop/labels`, "halfpintmama.com/shop/labels")}.`) : "") +
      p("Thank you for being one of the first. I hope it earns a spot on your counter.") +
      `<p style="${SMALL}">Questions about delivery? Just reply to this email.</p>`,
    "Hi friend,"
  );
  const text =
    `Hi friend,\n\nGood news: ${copiesText} in the mail, signed and packed by me this morning.\n\n` +
    `${items}\n` + (shipTo.length ? `Heading to ${shipTo.join(", ")}\n` : "") +
    (tracking ? `\nTracking number: ${tracking}\n${trackUrl}\n${trackNote}\n` : "") +
    `\nWhile you wait, the prep day planner and both stock-up lists are free to print: ${SITE_URL}/shop\n\n` +
    (oldLabels ? `${labelsLine} The link is in your order confirmation email, or get a fresh one at ${SITE_URL}/shop/labels\n\n` : "") +
    `Thank you for being one of the first. I hope it earns a spot on your counter.\n\nQuestions about delivery? Just reply to this email.\n` +
    SIGN_OFF_TEXT;
  return { subject: "Your Rest & Rise is on its way", html, text };
}

// The ship date slipped. The FTC Mail Order Rule requires this: the revised
// date, the right to cancel for a full refund, and that silence keeps the order.
// Sent by Keegan (scripts/shop/notify-delay.mjs), once per revised date.
export function renderDelayNotice(order: Order, revised: string): RenderedEmail {
  // Copy is Keegan's, written for the Nov 2026 notice: preorder copies are being
  // bought ahead of the main print run, so these buyers get an earlier date than
  // the storefront quotes. `revised` reads mid-sentence, e.g. "the week of December 8".
  const { bought: items } = orderLines(order);
  const where = [[order.shipping?.city, order.shipping?.state].filter(Boolean).join(", ")].filter(Boolean);
  const detail =
    eyebrow("New ship date") +
    `<p style="margin: 0 0 6px; font-family: ${T.serif}; font-size: 22px; line-height: 130%; color: ${T.heading};"><strong>${escapeHtml(capitalize(revised))}</strong></p>` +
    `<p style="margin: 0 0 8px; font-family: ${T.sans}; font-size: 14px; line-height: 150%; color: ${T.text};">${escapeHtml(items)}${where.length ? `, heading to ${escapeHtml(where[0])}` : ""}</p>` +
    `<p style="margin: 0; font-family: ${T.sans}; font-size: 12px; color: ${T.muted};">Order reference ${escapeHtml(order.sessionId)}</p>`;

  const html = shell(
    "An update on your book",
    p("I owe you an update, and an apology.") +
      p("Printing has taken much longer than I expected. Rather than make you wait into the new year, I found a faster option so your copy gets to you before Christmas.") +
      p(`<strong>Your signed, personally packed copy will ship ${escapeHtml(revised)}.</strong>`) +
      panel(media(COVER, detail, 96)) +
      p("I will email you the moment it is in the mail.") +
      p("You were one of the very first people to believe in this book, and that means more to me than I can say.") +
      p("If you would rather have a refund instead, just reply to this email and I will take care of it, no questions asked.") +
      p("Your freezer labels are already in your inbox from checkout. If you can't find them, reply and I will resend them.") +
      p("Thank you for your patience and for supporting <em>Rest &amp; Rise</em>."),
    "Hi friend,"
  );
  const text =
    `Hi friend,\n\nI owe you an update, and an apology.\n\n` +
    `Printing has taken much longer than I expected. Rather than make you wait into the new year, I found a faster option so your copy gets to you before Christmas.\n\n` +
    `Your signed, personally packed copy will ship ${revised}.\n\n` +
    `NEW SHIP DATE: ${capitalize(revised)}\n${items}${where.length ? `, heading to ${where[0]}` : ""}\nOrder reference ${order.sessionId}\n\n` +
    `I will email you the moment it is in the mail.\n\n` +
    `You were one of the very first people to believe in this book, and that means more to me than I can say.\n\n` +
    `If you would rather have a refund instead, just reply to this email and I will take care of it, no questions asked.\n\n` +
    `Your freezer labels are already in your inbox from checkout. If you can't find them, reply and I will resend them.\n\n` +
    `Thank you for your patience and for supporting Rest & Rise.\n` +
    SIGN_OFF_TEXT;
  return { subject: `Your Rest & Rise preorder: shipping ${revised}`, html, text };
}

// Two weeks after the book is in the mail: one honest ask, sent once per order
// (scripts via /api/shop/admin/notify, kind "review"). Amazon first, because
// that is where the next buyer reads reviews; a reply is the fallback and the
// source of quotes for the shop page (only with the buyer's permission).
// Never incentivised and never "only if you loved it": Amazon's rules and ours
// both forbid it.
export function renderReviewRequest(order: Order): RenderedEmail {
  const copies = order.quantity > 1 ? "your copies" : "your copy";
  const html = shell(
    "Has it earned a spot on your counter?",
    p(`It has been a couple of weeks since ${copies} of <em>Rest &amp; Rise</em> went in the mail, and I would love to know how it is landing in your kitchen.`) +
      p("If you have a minute, an honest review on Amazon helps more than anything I could write. It is where most mamas look before they buy, and even a sentence or two counts.") +
      button(escapeHtml(AMAZON_REVIEW_URL), "Review it on Amazon") +
      `<p style="${SMALL}">Amazon may ask you to sign in, and it only lets accounts with some recent Amazon spending post a review. If it won't let you, no problem, just reply instead.</p>` +
      p("<strong>Or reply to this email with a line or two.</strong> Which recipe did you make first? Is there something you wish I had included? I read every reply myself, and with your permission a few will go on the shop page so the next mama hears from someone who actually cooked from it.") +
      p("Thank you for being one of the first. Truly.") +
      `<p style="${SMALL}">If the book has not arrived yet, reply and I will chase it down.</p>`,
    "Hi friend,"
  );
  const text =
    `Hi friend,\n\nIt has been a couple of weeks since ${copies} of Rest & Rise went in the mail, and I would love to know how it is landing in your kitchen.\n\n` +
    `If you have a minute, an honest review on Amazon helps more than anything I could write. It is where most mamas look before they buy, and even a sentence or two counts:\n${AMAZON_REVIEW_URL}\n\n` +
    `Amazon may ask you to sign in, and it only lets accounts with some recent Amazon spending post a review. If it won't let you, no problem, just reply instead.\n\n` +
    `Or reply to this email with a line or two. Which recipe did you make first? Is there something you wish I had included? I read every reply myself, and with your permission a few will go on the shop page so the next mama hears from someone who actually cooked from it.\n\n` +
    `Thank you for being one of the first. Truly.\n\nIf the book has not arrived yet, reply and I will chase it down.\n` +
    SIGN_OFF_TEXT;
  return { subject: "How is Rest & Rise treating you?", html, text };
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// "Lost your link": the same link again, nothing else.
export function renderLabelsRecovery(deliveryUrl: string): RenderedEmail {
  const html = shell(
    "Here are your labels",
    p("Here is your labels link again. It is the same one as before, and it never expires.") +
      labelsBlock(deliveryUrl, false) +
      LOST_LINK_HTML,
    "Hi friend,"
  );
  const text =
    "Hi friend,\n\nHere is your labels link again. It is the same one as before, and it never expires.\n\n" +
    `Open my labels: ${deliveryUrl}\n\n` +
    LABELS_HOWTO_TEXT +
    LOST_LINK_TEXT +
    SIGN_OFF_TEXT;
  return { subject: "Your Rest & Rise freezer labels link", html, text };
}

// Keegan's copy of every paid order. For a book this is the packing slip, so
// it is plain and scannable rather than pretty.
export function renderOrderNotification(
  order: Order,
  labelsSentTo: string | null,
  opts: { buyerEmailFailed?: boolean } = {}
): RenderedEmail {
  const { items, total, shipTo } = orderLines(order);
  const failed = !!opts.buyerEmailFailed;
  const subject = failed
    ? `⚠️ ORDER NEEDS ATTENTION: ${items}${total ? ` (${total})` : ""} — buyer email did not send`
    : `🛒 New order: ${items}${total ? ` (${total})` : ""}${order.phase === "preorder" && order.productIds.includes("book") ? " preorder" : ""}`;
  const html = shell(
    failed ? "Order paid, but the email failed" : "New order",
    (failed
      ? p(`<strong>This order is paid, but the confirmation email to ${escapeHtml(order.email ?? "the buyer")} did not go out.</strong> Reply to them directly, and if the order includes labels send a fresh link from halfpintmama.com/shop/labels.`)
      : "") +
    panel(
      `<p style="margin: 0 0 6px; font-family: ${T.serif}; font-size: 20px; color: ${T.heading};"><strong>${escapeHtml(items)}</strong>${total ? ` &middot; ${escapeHtml(total)}` : ""} &middot; ${order.phase}</p>` +
        `<p style="margin: 0 0 6px; font-family: ${T.sans}; font-size: 14px; color: ${T.text};">Buyer: ${escapeHtml(order.email ?? "unknown")}</p>` +
        (shipTo.length
          ? `<p style="margin: 0; font-family: ${T.sans}; font-size: 15px; line-height: 155%; color: ${T.text};"><strong>Ship to</strong><br />${shipTo.map(escapeHtml).join("<br />")}</p>`
          : `<p style="margin: 0; font-family: ${T.sans}; font-size: 14px; color: ${T.text};">Digital only, nothing to ship.</p>`)
    ) +
      p(`Labels: ${labelsSentTo ? `sent to ${escapeHtml(labelsSentTo)}` : failed ? "included, but NOT sent — resend the link" : "not included in this order"}.`) +
      `<p style="${SMALL}">Stripe session ${escapeHtml(order.sessionId)}</p>`,
    undefined,
    false
  );
  const text =
    (failed ? `THIS ORDER IS PAID BUT THE BUYER'S CONFIRMATION EMAIL FAILED. Contact them directly.\n\n` : "") +
    `${items}${total ? ` - ${total}` : ""} (${order.phase})\nBuyer: ${order.email ?? "unknown"}\n` +
    (shipTo.length ? `Ship to: ${shipTo.join(", ")}\n` : "Digital only, nothing to ship.\n") +
    `Labels: ${labelsSentTo ? `sent to ${labelsSentTo}` : "not included"}\nStripe session ${order.sessionId}\n`;
  return { subject, html, text };
}

// ---- sending -----------------------------------------------------------------

async function send(to: string, mail: RenderedEmail, replyTo = REPLY_TO): Promise<void> {
  const { error } = await resend().emails.send({ from: FROM, to, replyTo, subject: mail.subject, html: mail.html, text: mail.text });
  if (error) throw new Error(`Resend: ${error.message}`);
}

export async function sendOrderConfirmation(order: Order, to: string, labelsUrl: string | null): Promise<void> {
  await send(to, renderOrderConfirmation(order, labelsUrl));
}

export async function sendLabelsDelivery({ to, deliveryUrl }: { to: string; deliveryUrl: string }): Promise<void> {
  await send(to, renderLabelsRecovery(deliveryUrl));
}

export async function sendShippedNotice(order: Order, to: string, tracking?: string): Promise<void> {
  await send(to, renderShippedNotice(order, tracking));
}

export async function sendReviewRequest(order: Order, to: string): Promise<void> {
  await send(to, renderReviewRequest(order));
}

export async function sendDelayNotice(order: Order, to: string, revised: string): Promise<void> {
  await send(to, renderDelayNotice(order, revised));
}

export async function sendOrderNotification(
  order: Order,
  labelsSentTo: string | null,
  opts: { buyerEmailFailed?: boolean } = {}
): Promise<void> {
  await send(ownerAddress(), renderOrderNotification(order, labelsSentTo, opts), order.email ?? REPLY_TO);
}

// A refund or a chargeback on one of our own orders. Access is revoked
// automatically at read time; this exists so Keegan does not mail a book for an
// order whose money has already gone back.
export interface MoneyReversed {
  kind: "refund" | "dispute";
  email: string | null;
  amount: number;
  currency: string;
  sessionId: string;
  products: string;
}

export async function sendMoneyReversedNotice(r: MoneyReversed): Promise<void> {
  const isDispute = r.kind === "dispute";
  const money = formatMoney(r.amount, r.currency);
  const subject = isDispute
    ? `\u26A0\uFE0F Chargeback opened: ${money} — do not ship`
    : `Refunded: ${money}`;
  const html = shell(
    isDispute ? "A buyer has disputed a charge" : "An order was refunded",
    p(
      isDispute
        ? `<strong>${escapeHtml(money)} has been disputed by ${escapeHtml(r.email ?? "the buyer")}.</strong> Do not ship this order. Respond in the Stripe dashboard before the deadline or the money is lost by default.`
        : `${escapeHtml(money)} was refunded to ${escapeHtml(r.email ?? "the buyer")}. If the book has not gone out yet, pull it from the pile.`
    ) +
      panel(
        `<p style="margin: 0; font-family: ${T.sans}; font-size: 14px; color: ${T.text};">${escapeHtml(r.products)}<br />Order ${escapeHtml(r.sessionId)}</p>`
      ) +
      p("Any labels that came with this order stopped working the moment the money went back.")
  );
  const text =
    `${isDispute ? "CHARGEBACK" : "Refund"}: ${money} — ${r.email ?? "unknown buyer"}\n` +
    `${r.products}\nOrder ${r.sessionId}\n` +
    (isDispute ? "Do not ship. Respond in Stripe before the deadline.\n" : "If the book has not shipped, pull it.\n");
  await send(ownerAddress(), { subject, html, text });
}
