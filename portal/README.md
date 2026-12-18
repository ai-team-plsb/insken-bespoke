# SEMy Portal POC

A portal for the SEMy2030 social enterprise accreditation of INSKEN. It is for testing only.

- An applicant checks if the business is suitable, registers, uploads documents and submits.
- Staff open the staff page, ask the AI to read the documents, and confirm the category.
- Staff can make a report (PPTX and PDF) and see an Amazon Quick dashboard.
- Everything runs in AWS account 141287515082, region ap-southeast-2.
- Nothing that already exists in the account is changed.

## Two environments

The same templates make two separate copies. They share nothing except the upload bucket for code.

| | poc (live) | test |
|---|---|---|
| Stacks | `semy-portal-poc`, `semy-portal-poc-quick` | `semy-portal-test`, `semy-portal-test-quick` |
| Names | `semy-portal-poc-...` | `semy-portal-test-...` |
| Staff group in Quick | `semy-portal-staf` | `semy-portal-test-staf` |
| Data | real | made-up only (seed data) |
| Security policy header (CSP) | off | on |
| Old data versions | kept | removed after 7 days |
| Deploy | `DEPLOY.cmd` | `DEPLOY TEST.cmd` |

The test environment has two shared logins, sample documents (page `/contoh.html`) and 40 seeded
applications. The logins and their passwords are written to `infra\.build\test-logins.txt` (not saved
in git, never shown on screen). Do not upload real documents to test.

## Folder map

- `api/` the Lambda function (Node.js). `web/` the web pages. `samples/` made-up documents.
- `infra/template.yaml` and `infra/quick.yaml` the AWS setup (CloudFormation), one parameter `EnvName`.
- `infra/deploy.ps1` and the other `infra/*.ps1` scripts. `infra/deploy-lib.ps1` holds the deploy guard.
- `infra/check-names.py` offline check: poc names must equal the deployed templates (see below).
- `infra/.build/` temporary files, logs and the test logins. Not saved in git.
- `CONTRACT.md` the agreed names and rules for all parts.

## Double-click files

- `LOGIN.cmd` sign in to AWS. Do this first.
- `DEPLOY.cmd` deploy poc. `DEPLOY TEST.cmd` deploy test.
- `RESET TEST DATA.cmd` erase the test data and seed it again (type YES). It cannot touch poc.
- `CLEAN POC SAMPLES.cmd` delete the two sample applications made during testing from poc (type YES).
- `ADD STAFF.cmd`, `REMOVE STAFF.cmd` ask for poc or test first.

## Deploy

1. Double-click `LOGIN.cmd`. Sign in in the browser.
2. Double-click `DEPLOY.cmd` (or `DEPLOY TEST.cmd`). Wait until it prints the portal address.
3. You can run it again at any time. The log is `infra\.build\deploy-log-poc.txt` or `-test.txt`.

Needs on this computer: AWS CLI, Node.js. If it says "Double-click LOGIN.cmd first", do step 1.

Safety stop: before changing a stack, the script prepares a change set and reads it. It stops, and
changes nothing, if a bucket, the Cognito user pool or its client, or the CloudFront distribution would
be replaced, or if any resource would be removed. The message names the resource.

## Add staff

1. The person registers on the portal first, with their email.
2. Double-click `ADD STAFF.cmd`, type `poc` or `test`, then the email.
3. The person signs out and signs in again.

## Remove staff

Double-click `REMOVE STAFF.cmd`, type `poc` or `test`, type the email, then type YES. This also deletes
their Quick user, but only if its name starts with that environment's own prefix
(`semy-portal-staf/` for poc, `semy-portal-test-staf/` for test). Other Quick users are never touched.

## Check the poc names without deploying

From the `infra` folder: `python check-names.py`. It builds the poc names from the templates and compares
them with the templates saved in git (HEAD). It prints `poc render identical to HEAD` when nothing differs.
It needs PyYAML (it comes with cfn-lint).

## Undo test

1. Empty the two test buckets in the S3 console, all versions too:
   `semy-portal-test-site-141287515082-ap-southeast-2` and `semy-portal-test-data-141287515082-ap-southeast-2`.
2. In CloudFormation delete the stack `semy-portal-test-quick` first, then `semy-portal-test`.
3. Optional: delete the Quick group `semy-portal-test-staf` and Quick users named `semy-portal-test-staf/...`.

## Undo poc

1. Empty the two buckets in the S3 console, all versions too:
   `semy-portal-poc-site-141287515082-ap-southeast-2` and `semy-portal-poc-data-141287515082-ap-southeast-2`.
2. In CloudFormation delete the stack `semy-portal-poc-quick` first, then `semy-portal-poc`.
3. Optional: delete the bucket `semy-portal-poc-artifacts-141287515082-ap-southeast-2`
   (it is shared by both environments, so keep it while test exists).
4. Optional: delete the Quick group `semy-portal-staf` and any Quick users named `semy-portal-staf/...`.
