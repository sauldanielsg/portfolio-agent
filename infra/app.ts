import { resolve } from 'node:path';
import { App, CfnOutput, DefaultStackSynthesizer, Duration, RemovalPolicy, Stack, Tags } from 'aws-cdk-lib';
import * as cf from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as db from 'aws-cdk-lib/aws-dynamodb';
import { Platform } from 'aws-cdk-lib/aws-ecr-assets';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as deploy from 'aws-cdk-lib/aws-s3-deployment';

const app = new App();
const stack = new Stack(app, 'PortfolioPreview', {
  env: { region: 'us-east-2' },
  synthesizer: new DefaultStackSynthesizer({
    qualifier: 'portprev',
    deployRoleArn: 'arn:${AWS::Partition}:iam::${AWS::AccountId}:role/PortfolioPreviewDeploy',
    cloudFormationExecutionRole: 'arn:${AWS::Partition}:iam::${AWS::AccountId}:role/PortfolioPreviewExecution',
    useLookupRoleForStackOperations: false,
  }),
});
const live = app.node.tryGetContext('liveChat') === 'true';
const secretPath = '/portfolio/preview/gemini-api-key';

const site = new s3.Bucket(stack, 'Site', {
  bucketName: 'portfolio-preview-site-' + stack.account + '-' + stack.region,
  blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
  enforceSSL: true, encryption: s3.BucketEncryption.S3_MANAGED,
  removalPolicy: RemovalPolicy.RETAIN,
});
const quota = new db.Table(stack, 'Quota', {
  tableName: 'PortfolioPreviewQuota',
  partitionKey: { name: 'pk', type: db.AttributeType.STRING },
  billingMode: db.BillingMode.PAY_PER_REQUEST, timeToLiveAttribute: 'expires',
  removalPolicy: RemovalPolicy.RETAIN,
});
function runtimeRole(id: string, name: string, boundary: string) {
  return new iam.Role(stack, id, {
    roleName: name, assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
    permissionsBoundary: iam.ManagedPolicy.fromManagedPolicyName(stack, id + 'Boundary', boundary),
    managedPolicies: [iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole')],
  });
}
const chat = new lambda.DockerImageFunction(stack, 'Chat', {
  role: runtimeRole('ChatRuntime', 'PortfolioPreviewRuntimeChat', 'PortfolioPreviewChatBoundary'),
  code: lambda.DockerImageCode.fromImageAsset(resolve(__dirname, '.assets/api'), {
    platform: Platform.LINUX_AMD64,
  }),
  architecture: lambda.Architecture.X86_64, memorySize: 2048, timeout: Duration.seconds(85),
  logGroup: new logs.LogGroup(stack, 'ChatLogs', { logGroupName: '/aws/lambda/PortfolioPreviewChat', retention: logs.RetentionDays.ONE_WEEK }),
  environment: {
    QUOTA_TABLE: quota.tableName, DAILY_MODEL_CALL_LIMIT: '500', MINUTE_MODEL_CALL_LIMIT: '15',
    AI_MODE: live ? 'gemini' : 'mock', RAG_ENABLED: String(live), AGENT_BACKEND: 'langchain',
    ...(live ? { GEMINI_MODEL: 'gemini-3.5-flash-lite', GEMINI_KEY_PARAMETER: secretPath } : {}),
  },
});
quota.grant(chat, 'dynamodb:GetItem', 'dynamodb:PutItem');
if (live) chat.addToRolePolicy(new iam.PolicyStatement({
  actions: ['ssm:GetParameter'],
  resources: [stack.formatArn({ service: 'ssm', resource: 'parameter', resourceName: secretPath.slice(1) })],
}));
const url = chat.addFunctionUrl({ authType: lambda.FunctionUrlAuthType.AWS_IAM });
const rewrite = new cf.Function(stack, 'StaticRoutes', {
  code: cf.FunctionCode.fromInline(`function handler(event) {
    var r = event.request;
    if (['/cv', '/about', '/meet'].indexOf(r.uri.replace(/\\/$/, '')) !== -1) r.uri = '/index.html';
    if (r.uri === '/api/v1/profile') r.uri = '/profile.json';
    return r;
  }`),
});
const common = {
  viewerProtocolPolicy: cf.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
  responseHeadersPolicy: cf.ResponseHeadersPolicy.SECURITY_HEADERS,
};
const distribution = new cf.Distribution(stack, 'Portfolio', {
  comment: 'Saul Silva portfolio preview',
  defaultRootObject: 'index.html',
  defaultBehavior: {
    ...common, origin: origins.S3BucketOrigin.withOriginAccessControl(site),
    functionAssociations: [{ function: rewrite, eventType: cf.FunctionEventType.VIEWER_REQUEST }],
  },
  additionalBehaviors: {
    '/api/v1/chat': {
      ...common, origin: origins.FunctionUrlOrigin.withOriginAccessControl(url, {
        readTimeout: Duration.seconds(90), connectionAttempts: 1,
      }),
      allowedMethods: cf.AllowedMethods.ALLOW_ALL, cachePolicy: cf.CachePolicy.CACHING_DISABLED,
      originRequestPolicy: new cf.OriginRequestPolicy(stack, 'ChatForwarding', {
        headerBehavior: cf.OriginRequestHeaderBehavior.denyList('Host'),
        cookieBehavior: cf.OriginRequestCookieBehavior.allowList('portfolio_visitor'),
      }),
    },
  },
});
Tags.of(distribution).add('Portfolio', 'Preview');
new deploy.BucketDeployment(stack, 'PublishSite', {
  role: runtimeRole('SiteRuntime', 'PortfolioPreviewRuntimeSite', 'PortfolioPreviewSiteBoundary'),
  sources: [deploy.Source.asset(resolve(__dirname, '.assets/site'))], destinationBucket: site,
  distribution, distributionPaths: ['/*'],
});
new CfnOutput(stack, 'SiteUrl', { value: 'https://' + distribution.distributionDomainName });
