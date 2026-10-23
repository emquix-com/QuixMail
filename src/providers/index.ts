import { resend } from "./resend.js";
import { brevo } from "./brevo.js";
import { sendgrid } from "./sendgrid.js";
import { mailgun } from "./mailgun.js";
import { postmark } from "./postmark.js";
import type { Provider, ProviderId } from "../model.js";
export const providers: Record<ProviderId, Provider> = {
  resend,
  brevo,
  sendgrid,
  mailgun,
  postmark,
};
