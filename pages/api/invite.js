import { Resend } from "resend";

// Spotify invite requests from the login page, mailed to the app's owner (INVITE_TO). Spotify admits
// only accounts listed in the app's dashboard, so the owner adds the requester there by hand.
// Env: RESEND_API_KEY, INVITE_TO (where requests go), RESEND_FROM (a sender on a domain verified in
// Resend; "Musify <onboarding@resend.dev>" works only while INVITE_TO is your own Resend account email).
export const inviteConfigured = () => !!(process.env.RESEND_API_KEY && process.env.INVITE_TO && process.env.RESEND_FROM);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export default async function handler(req, res) {
  if (req.method !== "POST") return res.setHeader("Allow", "POST").status(405).end();
  if (!inviteConfigured()) return res.status(503).json({ error: "Invite requests aren't set up." });

  const { name, email, note, website } = req.body ?? {};
  // website: a field people never see; bots that fill every input do. Pretend it worked.
  if (website) return res.status(200).json({ ok: true });
  const who = clean(name, 80);
  const address = clean(email, 254);
  const message = clean(note, 500);
  if (!who || !EMAIL.test(address)) return res.status(400).json({ error: "Add your name and the email of your Spotify account." });

  // ponytail: no rate limit beyond the honeypot and one mail per address a day (the idempotency key);
  // add a KV-backed per-IP limit if the form starts getting spammed.
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.RESEND_FROM,
    to: [process.env.INVITE_TO],
    replyTo: address,
    subject: `Musify invite request: ${who}`,
    // Plain text only: nothing the requester typed is ever rendered as HTML.
    text: [
      `${who} asks for a Spotify invite to Musify.`,
      "",
      `Spotify account email: ${address}`,
      ...(message ? [`Message: ${message}`] : []),
      "",
      "Add them at developer.spotify.com/dashboard → Musify → User Management. Reply to this email to answer them.",
    ].join("\n"),
    idempotencyKey: `invite-request/${address.toLowerCase()}`,
  });
  if (error) {
    console.warn("Invite request:", error);
    return res.status(502).json({ error: "Couldn't send the request. Try again later." });
  }
  res.status(200).json({ ok: true });
}
