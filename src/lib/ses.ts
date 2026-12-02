import "server-only";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { CAMPAIGN_FROM_EMAIL, CAMPAIGN_FROM_NAME } from "@/lib/campaignRender";

// Campaign email through Amazon SES (keys in AWS_SES_* environment
// variables). Optional AWS_SES_CONFIGURATION_SET sends delivery, open,
// click, bounce and complaint events back to the site.

let client: SESv2Client | null = null;

export function sesConfigured() {
  return Boolean(process.env.AWS_SES_ACCESS_KEY_ID && process.env.AWS_SES_SECRET_ACCESS_KEY);
}

function ses() {
  if (!client) {
    client = new SESv2Client({
      region: process.env.AWS_SES_REGION || "us-east-1",
      credentials: {
        accessKeyId: process.env.AWS_SES_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.AWS_SES_SECRET_ACCESS_KEY ?? "",
      },
    });
  }
  return client;
}

export async function sendSesEmail({
  to,
  subject,
  html,
  text,
  headers = {},
  tags = {},
  fromName = CAMPAIGN_FROM_NAME,
}: {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  tags?: Record<string, string>;
  fromName?: string;
}): Promise<{ ok: true; messageId: string } | { ok: false; error: string }> {
  if (!sesConfigured()) return { ok: false, error: "Amazon SES isn't set up yet (add the AWS_SES keys in Vercel)." };
  try {
    const res = await ses().send(
      new SendEmailCommand({
        FromEmailAddress: `${fromName.replace(/[<>"]/g, "")} <${CAMPAIGN_FROM_EMAIL}>`,
        ReplyToAddresses: [CAMPAIGN_FROM_EMAIL],
        Destination: { ToAddresses: [to] },
        ConfigurationSetName: process.env.AWS_SES_CONFIGURATION_SET || undefined,
        EmailTags: Object.entries(tags).map(([Name, Value]) => ({ Name, Value })),
        Content: {
          Simple: {
            Subject: { Data: subject, Charset: "UTF-8" },
            Body: { Html: { Data: html, Charset: "UTF-8" }, Text: { Data: text, Charset: "UTF-8" } },
            Headers: Object.keys(headers).length ? Object.entries(headers).map(([Name, Value]) => ({ Name, Value })) : undefined,
          },
        },
      }),
    );
    return { ok: true, messageId: res.MessageId ?? "" };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message.slice(0, 300) : "Couldn't send." };
  }
}
