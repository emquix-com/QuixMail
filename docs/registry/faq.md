## Does this accept a custom SMTP server?

QuixMail uses HTTPS provider APIs. For SMTP host, port and password settings, use the built-in EmDash SMTP option.

## What does Accepted mean?

The provider accepted a request for processing. Confirm delivery in the provider dashboard or recipient mailbox. Direct tests and automatic backups count as separate attempts.

## Why did the backup stay idle?

Only eligible explicit rejections trigger backup. After an uncertain response, check the provider activity before resending. Direct tests always use the selected connection alone.

## What do Gmail, Microsoft and SES require?

Gmail and Microsoft require your own OAuth app and refresh token. SES uses AWS API credentials and a supported region. QuixMail does not host OAuth consent.

## What is stored?

Encrypted credentials and private attempt metadata. Logs exclude message bodies, subjects and complete recipient addresses. Retention defaults to seven days. Choose zero to disable new logs or up to 30 days to extend history.
