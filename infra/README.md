# Portfolio preview on AWS

This TypeScript CDK application targets `us-east-2`. Its default preview uses
mock chat. A live deployment requires an explicit CDK context setting and an
existing SSM Standard SecureString. The repository can be public. The résumé,
contact details, and profile are public release assets. Keep AWS credentials,
Gemini keys, environment files, staged assets, and the CDK assembly private.

## Review locally

Use Node 24 or 26, npm, Docker, and uv. From the repository root:

```sh
npm ci --prefix apps/web
npm ci --prefix infra
npm run check --prefix infra
npm run assets --prefix infra
npm run synth --prefix infra
```

Review `infra/app.ts` and `infra/cdk.out/PortfolioPreview.template.json`.
The assets step builds the OAC-enabled frontend and stages an allowlisted API
build context from source, dependency locks, and the public profile.
It also publishes the public profile fields alongside the Vite build.
Re-run it after changing the application, Dockerfile, or profile.

```sh
docker build --platform linux/amd64 --provenance=false -t portfolio-api:review infra/.assets/api
docker run --rm -i --platform linux/amd64 --network none --read-only --tmpfs /tmp \
  --user 10001:10001 -e HOME=/tmp -e AI_MODE=mock \
  --entrypoint /var/lang/bin/python3.12 portfolio-api:review - < infra/smoke_image.py
```

The image packages the published profile and builds a keyword index at startup
when RAG is enabled. The smoke test runs the packaged Lambda handler and checks
keyword retrieval offline. See the web README for the Cypress suite.

To exercise persistence and simultaneous reservations without AWS, start
DynamoDB Local in one terminal:

```sh
docker run --rm -p 127.0.0.1:8800:8000 amazon/dynamodb-local -jar DynamoDBLocal.jar -inMemory -sharedDb
```

Then from `apps/api`:

```sh
AI_MODE=mock RAG_ENABLED=false DYNAMO_TEST_PORT=8800 uv run --locked --extra cloud pytest
```

## Routing and budgets

- Private S3 holds the static build, PDF, and public profile. CloudFront rewrites
  `/cv` and `/cv/` to the SPA entry point and `/api/v1/profile` to the static JSON.
- Only the chat path uses the IAM-protected Lambda Function URL. CloudFront
  signs origin requests; the browser includes the SHA-256 hash of the exact POST
  body. Chat caching is disabled. The visitor cookie reaches the backend.
- The public CloudFront chat path accepts anonymous visitors. Each accepted
  question counts once against its browser's rolling 5/15-minute and 10/hour
  budgets. Clearing browser storage can reset the visitor identity.
- Before each Gemini call the API claims a slot against one shared DynamoDB
  record (15/minute, 500/Pacific day). A conditional revision check prevents
  concurrent writers from claiming the same slot. Shared state survives new
  Lambda instances and deploys. Visitor records expire with DynamoDB TTL.
- The image has 2 GiB memory and an 85-second timeout. Review cold-start
  latency and memory on the deployed preview. Model quotas limit model calls;
  AWS request, compute, storage and logging costs can still accrue. Review
  the project's available regional concurrency before setting a reserved limit.

## First AWS rollout, after review

Confirm the selected Region in AWS Settings → View all projects → Overview →
Additional Info → Region. Check credits and project plan under Billing. CDK
uses a separate IAM-only stack, `PortfolioPreviewAccess`, in the selected Region.
It owns the deploy and CloudFormation execution roles and two managed boundaries
for application roles. Inspect their permissions and trust in IAM. From `infra`,
`npm run cdk -- synth --app "node --import tsx access.ts" --output cdk.out/access --quiet`
synthesizes the access stack and loads the local CDK context. For future policy
updates, deploy its generated template via CloudFormation with
`CAPABILITY_NAMED_IAM` and the verified `OperatorRoleArn` parameter.

The first application rollout needs a separate asset bootstrap. Generate the
template from the pinned CLI. It creates portfolio-specific S3 and ECR asset
storage, publishing roles, and the CDK version parameter. The application
assembly points to the roles in the access stack. From `infra`, after approval:

```sh
operator_role=$(aws iam get-role --role-name AccountFullAccessRole --profile portfolio-dev --query Role.Arn --output text)
node bootstrap-assets.mjs
aws cloudformation deploy --stack-name PortfolioPreviewAssets --region us-east-2 --profile portfolio-dev \
  --template-file cdk.out/portfolio-assets.json --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides "OperatorRoleArn=$operator_role"
export BUILDX_NO_DEFAULT_ATTESTATIONS=1
npm run cdk -- diff PortfolioPreview --profile portfolio-dev
npm run cdk -- deploy PortfolioPreview --profile portfolio-dev
```

CloudFront assigns opaque IDs to its origin access controls and origin request
policy. After the first creation, copy their physical IDs from the
`PortfolioPreview` CloudFormation resources into the access stack synthesis
context (`previewOacIds` and `previewOriginPolicyIds`, comma-separated).
Save those keys in the ignored `infra/cdk.context.json` for this project before
synthesizing the access stack. On a fresh checkout, recover the IDs using
`aws cloudformation list-stack-resources --stack-name PortfolioPreview --profile portfolio-dev --region us-east-2`.
Apply that access stack update before changing or deleting those objects,
including cleanup after a failed rollout. Keep the IDs when resynthesizing
subsequent access updates.

Use the emitted SiteUrl. Check that direct anonymous access to the Lambda URL
is denied, mock chat succeeds through CloudFront, and a fresh mobile visit to
`/cv` opens the profile and PDF. Check AWS Settings billing after preview use.

For live chat, create the SecureString `/portfolio/preview/gemini-api-key` in
Parameter Store in the selected Region using the default SSM encryption key.
Supply the value through a secure channel outside Git. Confirm the configured
model's free-tier limits in AI Studio. Run the diff and deploy steps with
`-c liveChat=true` only after review. The function reads the parameter on a
cold start. Omit that flag for a mock release. To roll back code, build assets
from the previous reviewed revision and redeploy it with the intended mode.

Build the live frontend with the portfolio's public booking link:

```sh
VITE_MEETING_URL=https://cal.com/saul-silva-6muynw/intro-call npm run assets
```

The Cloudflare Worker in `cloudflare/` serves `saulsilva.dev` by forwarding to the CloudFront site. A normal CDK release updates the site behind that Worker.

Keep the first release manual. The same build and CDK commands can later run
behind a protected GitHub environment with a main-branch restriction, approval,
and an OIDC deployment role scoped to this repository. No AWS access keys
belong in GitHub. This draft has no deployment trigger.

## Cleanup

Deleting the application stack releases its distribution and function. The
quota table and private site bucket are retained; inspect and remove retained
data separately if retiring the preview. Review retained log groups, the
SecureString and CDK bootstrap assets (including old container images) for
ongoing storage costs. Bootstrap resources may be shared by other stacks.
