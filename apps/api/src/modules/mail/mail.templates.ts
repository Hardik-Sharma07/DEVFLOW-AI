interface TemplateOptions {
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
}

/** Minimal, dark, Linear-inspired transactional email template. */
export function renderMailTemplate({ heading, body, ctaLabel, ctaUrl }: TemplateOptions): string {
  const cta =
    ctaLabel && ctaUrl
      ? `<tr><td style="padding: 8px 0 24px;">
          <a href="${ctaUrl}" style="display:inline-block;background:#6366f1;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 28px;border-radius:8px;">${ctaLabel}</a>
        </td></tr>`
      : '';
  return `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#0a0a0b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0b;padding:40px 16px;">
      <tr><td align="center">
        <table width="480" cellpadding="0" cellspacing="0" style="background:#141416;border:1px solid #26262a;border-radius:16px;padding:40px;text-align:left;">
          <tr><td style="padding-bottom:24px;">
            <span style="font-size:18px;font-weight:700;color:#fafafa;">⚡ DevFlow <span style="color:#818cf8;">AI</span></span>
          </td></tr>
          <tr><td style="font-size:20px;font-weight:600;color:#fafafa;padding-bottom:12px;">${heading}</td></tr>
          <tr><td style="font-size:14px;line-height:22px;color:#a1a1aa;padding-bottom:24px;">${body}</td></tr>
          ${cta}
          <tr><td style="border-top:1px solid #26262a;padding-top:20px;font-size:12px;color:#52525b;">
            DevFlow AI — AI-powered project management for developers.<br/>
            If you did not expect this email, you can safely ignore it.
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}
