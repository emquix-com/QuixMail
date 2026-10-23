import { sendlayer } from "./sendlayer.js";
import { smtpcom } from "./smtpcom.js";
import { elastic } from "./elastic.js";
import { mailjet } from "./mailjet.js";
import { mailersend } from "./mailersend.js";
import { mandrill } from "./mandrill.js";
import { smtp2go } from "./smtp2go.js";
import { sparkpost } from "./sparkpost.js";
import { gmail } from "./gmail.js";
import { microsoft } from "./microsoft.js";
import { ses } from "./ses.js";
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
  sendlayer,
  smtpcom,
  elastic,
  mailjet,
  mailersend,
  mandrill,
  smtp2go,
  sparkpost,
  gmail,
  microsoft,
  ses,
};
