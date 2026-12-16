const escapeHtml = (value: string): string =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] as string,
  );

export const baseEmailTemplate = (
  title: string,
  content: string,
): string => {
  const brandName = '<span style="color:#152b59;">Shop Now</span>';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(title)}</title>
  <style>
    @media only screen and (max-width: 600px) {
      .email-outer-pad { padding:18px 10px !important; }
      .email-card { width:100% !important; }
      .email-content { padding:30px 20px !important; }
      .otp-code-cell { font-size:36px !important; line-height:46px !important; letter-spacing:8px !important; padding:14px 18px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#fff2f9;background-image:linear-gradient(135deg,#fff2f9 0%,#fde5f3 52%,#f3edff 100%);font-family:Arial,Helvetica,sans-serif;color:#192b50;-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(title)} — your Shop Now security code is valid for 10 minutes.</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#fff2f9;background-image:linear-gradient(135deg,#fff2f9 0%,#fde5f3 52%,#f3edff 100%);">
    <tr><td class="email-outer-pad" align="center" style="padding:42px 16px;">
      <table role="presentation" class="email-card" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;border:1px solid #f18ac7;border-radius:28px;background-color:#fffafd;background-image:linear-gradient(160deg,#fffafd 0%,#fff8fc 55%,#fff0f8 100%);">
        <tr><td align="center" style="padding:32px 24px 22px;background-color:#fffafd;border-radius:28px 28px 0 0;"><div style="font-family:Arial,Helvetica,sans-serif;font-size:32px;line-height:40px;font-weight:800;letter-spacing:-1px;color:#152b59;">${brandName}</div></td></tr>
        <tr><td style="padding:0 54px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td height="2" style="height:2px;background-color:#f7a1d2;font-size:0;line-height:0;">&nbsp;</td></tr><tr><td align="center" style="height:6px;font-size:0;line-height:0;"><span style="display:inline-block;width:64px;height:6px;border-radius:4px;background-color:#e72c9b;">&nbsp;</span></td></tr></table></td></tr>
        <tr><td class="email-content" style="padding:30px 44px 34px;background-color:#fffafd;">
          <h1 style="margin:0 0 22px;text-align:center;font-family:Arial,Helvetica,sans-serif;font-size:34px;line-height:42px;font-weight:700;color:#152b59;">${escapeHtml(title)}</h1>
          ${content}
        </td></tr>
        <tr><td style="padding:0 54px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td height="2" style="height:2px;background-color:#f7a1d2;font-size:0;line-height:0;">&nbsp;</td></tr></table></td></tr>
        <tr><td align="center" style="padding:20px 24px 28px;background-color:#fffafd;border-radius:0 0 28px 28px;color:#23365c;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;">&copy; ${new Date().getFullYear()} Shop Now. All rights reserved.</td></tr>
      </table>
      <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;"><tr><td align="center" style="padding:14px 12px 0;color:#6d7894;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;">This is an automated security message. Please do not reply to this email.</td></tr></table>
    </td></tr>
  </table>
</body>
</html>`;
};
