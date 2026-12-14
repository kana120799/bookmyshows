import nodemailer from "nodemailer";
import { Resend } from "resend";

export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export async function sendEmail(payload: EmailPayload): Promise<void> {
  const { EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS, RESEND_API_KEY } =
    process.env;

  if (EMAIL_HOST && EMAIL_USER && EMAIL_PASS) {
    const port = Number(EMAIL_PORT) || 587;
    const transporter = nodemailer.createTransport({
      host: EMAIL_HOST,
      port,
      secure: port === 465,
      auth: {
        user: EMAIL_USER,
        pass: EMAIL_PASS,
      },
    });

    await transporter.sendMail({
      from: EMAIL_USER,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
    return;
  }

  if (RESEND_API_KEY) {
    const resend = new Resend(RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: process.env.EMAIL_FROM || "tickets@bookmyshow.local",
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
    if (error) {
      throw new Error(error.message);
    }
    return;
  }

  console.warn(
    `[mailer] No email transport configured; skipping email to ${payload.to} (${payload.subject})`
  );
}
