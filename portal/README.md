# SEMy Portal POC

A test portal for the SEMy2030 social enterprise accreditation of INSKEN. It is for testing only.

- An applicant checks if the business is suitable, registers, uploads documents and submits.
- Staff open the staff page, ask the AI to read the documents, and confirm the category.
- Staff can make a report (PPTX and PDF) and see an Amazon Quick dashboard.
- Everything runs in AWS account 141287515082, region ap-southeast-2, tagged Project=semy-portal-poc.
- Nothing that already exists in the account is changed.

## Folder map

- `api/` the Lambda function (Node.js).
- `web/` the web pages.
- `infra/template.yaml` the AWS setup (CloudFormation). `infra/*.ps1` the scripts.
- `infra/.build/` temporary files from deploy. Not saved in git.
- `CONTRACT.md` the agreed names and rules for all parts.
- `DEPLOY.cmd`, `LOGIN.cmd`, `ADD STAFF.cmd`, `REMOVE STAFF.cmd` double-click files.

## Deploy

1. Double-click `LOGIN.cmd`. Sign in in the browser. It shows your account at the end.
2. Double-click `DEPLOY.cmd`. Wait until it prints the portal address.
3. You can run `DEPLOY.cmd` again at any time. It updates the portal.

Needs on this computer: AWS CLI, Node.js. If it says "Double-click LOGIN.cmd first", do step 1.

## Add staff

1. The person registers on the portal first, with their email.
2. Double-click `ADD STAFF.cmd` and type the email.
3. The person signs out and signs in again.

## Remove staff

Double-click `REMOVE STAFF.cmd`, type the email, then type YES. This also deletes their Quick
user, but only if its name starts with `semy-portal-staf/`. Other Quick users are never touched.

## Undo everything

1. Empty the two buckets in the S3 console:
   `semy-portal-poc-site-141287515082-ap-southeast-2` and
   `semy-portal-poc-data-141287515082-ap-southeast-2` (the data bucket keeps old versions, so
   delete all versions too).
2. In CloudFormation, delete the stack `semy-portal-poc-quick` first (if it exists), then `semy-portal-poc`.
3. Optional: delete the bucket `semy-portal-poc-artifacts-141287515082-ap-southeast-2`.
4. Optional: delete the Quick group `semy-portal-staf` and any Quick users named `semy-portal-staf/...`.
