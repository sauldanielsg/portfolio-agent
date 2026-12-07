import { App, BootstraplessSynthesizer, CfnParameter, Stack } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';

const app = new App();
const stack = new Stack(app, 'PortfolioPreviewAccess', {
  env: { region: 'us-east-2' }, synthesizer: new BootstraplessSynthesizer(),
});
const account = stack.account;
const region = stack.region;
const prefix = 'arn:' + stack.partition + ':';
const regional = (service: string) => prefix + service + ':' + region + ':' + account + ':';
const global = (service: string) => prefix + service + '::' + account + ':';
const bucketArn = (name: string) => prefix + 's3:::' + name;
const site = bucketArn('portfolio-preview-site-' + account + '-' + region);
const assets = bucketArn('cdk-portprev-assets-' + account + '-' + region);
const table = regional('dynamodb') + 'table/PortfolioPreviewQuota';
const log = regional('logs') + 'log-group:';
const edge = global('cloudfront');
const role = global('iam') + 'role/';
const chatRole = role + 'PortfolioPreviewRuntimeChat';
const siteRole = role + 'PortfolioPreviewRuntimeSite';
const caller = new CfnParameter(stack, 'OperatorRoleArn', { type: 'String' });

function allow(actions: string[], resources: string[], conditions?: iam.Conditions) {
  return new iam.PolicyStatement({ actions, resources, conditions });
}
const execution = new iam.Role(stack, 'Execution', {
  roleName: 'PortfolioPreviewExecution', assumedBy: new iam.ServicePrincipal('cloudformation.amazonaws.com'),
  description: 'Provision the PortfolioPreview application in us-east-2',
});
const deploy = new iam.Role(stack, 'Deploy', {
  roleName: 'PortfolioPreviewDeploy', assumedBy: new iam.ArnPrincipal(caller.valueAsString),
  description: 'Submit change sets for the PortfolioPreview stack',
});
deploy.addToPolicy(allow([
  'cloudformation:CreateChangeSet', 'cloudformation:DescribeChangeSet', 'cloudformation:DeleteChangeSet',
  'cloudformation:ExecuteChangeSet', 'cloudformation:DescribeStacks', 'cloudformation:DescribeStackEvents',
  'cloudformation:DescribeStackResources', 'cloudformation:ListStackResources', 'cloudformation:GetTemplate',
  'cloudformation:ContinueUpdateRollback', 'cloudformation:RollbackStack', 'cloudformation:DeleteStack',
], [regional('cloudformation') + 'stack/PortfolioPreview/*']));
deploy.addToPolicy(allow(['iam:PassRole'], [execution.roleArn], { StringEquals: { 'iam:PassedToService': 'cloudformation.amazonaws.com' } }));
deploy.addToPolicy(allow(['ssm:GetParameter', 'ssm:GetParameters'], [regional('ssm') + 'parameter/cdk-bootstrap/portprev/version']));
deploy.addToPolicy(allow(['s3:GetObject', 's3:GetObjectVersion'], [assets + '/*']));
deploy.addToPolicy(allow(['s3:GetBucketLocation', 's3:ListBucket'], [assets]));

const assetRead = allow(['s3:GetObject', 's3:GetObjectVersion'], [assets + '/*']);
const chatBoundary = new iam.ManagedPolicy(stack, 'ChatBoundary', {
  managedPolicyName: 'PortfolioPreviewChatBoundary',
  statements: [
    allow(['logs:CreateLogStream', 'logs:PutLogEvents'], [log + '/aws/lambda/PortfolioPreviewChat:*']),
    allow(['dynamodb:GetItem', 'dynamodb:PutItem'], [table]),
    allow(['ssm:GetParameter'], [regional('ssm') + 'parameter/portfolio/preview/gemini-api-key']),
  ],
});
const siteBoundary = new iam.ManagedPolicy(stack, 'SiteBoundary', {
  managedPolicyName: 'PortfolioPreviewSiteBoundary',
  statements: [
    allow(['logs:CreateLogGroup', 'logs:CreateLogStream', 'logs:PutLogEvents'], [log + '/aws/lambda/PortfolioPreview-*']),
    assetRead, allow(['s3:GetBucketLocation','s3:ListBucket'], [assets, site]),
    allow(['s3:GetObject','s3:PutObject','s3:DeleteObject','s3:AbortMultipartUpload'], [site + '/*']),
    allow(['cloudfront:CreateInvalidation','cloudfront:GetInvalidation'], [edge + 'distribution/*'],
      { StringEquals: { 'aws:ResourceTag/Portfolio': 'Preview' } }),
  ],
});
for (const [arn, boundary] of [[chatRole, chatBoundary.managedPolicyArn], [siteRole, siteBoundary.managedPolicyArn]]) {
  execution.addToPolicy(allow(['iam:CreateRole', 'iam:PutRolePermissionsBoundary'], [arn],
    { StringEquals: { 'iam:PermissionsBoundary': boundary } }));
}
execution.addToPolicy(allow(['iam:GetRole', 'iam:GetRolePolicy', 'iam:ListRolePolicies', 'iam:ListAttachedRolePolicies',
  'iam:PutRolePolicy', 'iam:DeleteRolePolicy', 'iam:DeleteRole', 'iam:TagRole', 'iam:UntagRole'], [chatRole, siteRole]));
execution.addToPolicy(allow(['iam:AttachRolePolicy','iam:DetachRolePolicy'], [chatRole, siteRole],
  { ArnEquals: { 'iam:PolicyARN': prefix + 'iam::aws:policy/service-role/AWSLambdaBasicExecutionRole' } }));
execution.addToPolicy(allow(['iam:PassRole'], [chatRole, siteRole], { StringEquals: { 'iam:PassedToService': 'lambda.amazonaws.com' } }));
execution.addToPolicy(allow(['s3:CreateBucket','s3:DeleteBucket','s3:GetBucket*','s3:ListBucket','s3:PutBucketPolicy',
  's3:DeleteBucketPolicy','s3:PutEncryptionConfiguration','s3:GetEncryptionConfiguration','s3:PutBucketPublicAccessBlock',
  's3:PutBucketTagging','s3:PutBucketOwnershipControls'], [site]));
execution.addToPolicy(assetRead);
execution.addToPolicy(allow(['ssm:GetParameters'], [regional('ssm') + 'parameter/cdk-bootstrap/portprev/version']));
execution.addToPolicy(allow(['ecr:BatchGetImage','ecr:GetDownloadUrlForLayer','ecr:GetRepositoryPolicy'],
  [regional('ecr') + 'repository/cdk-portprev-container-assets-' + account + '-' + region]));
execution.addToPolicy(allow(['dynamodb:CreateTable','dynamodb:DescribeTable','dynamodb:UpdateTable','dynamodb:DeleteTable',
  'dynamodb:DescribeTimeToLive','dynamodb:UpdateTimeToLive','dynamodb:ListTagsOfResource','dynamodb:TagResource','dynamodb:UntagResource'], [table]));
execution.addToPolicy(allow(['logs:CreateLogGroup','logs:DeleteLogGroup','logs:PutRetentionPolicy','logs:DeleteRetentionPolicy',
  'logs:TagResource','logs:UntagResource','logs:ListTagsForResource'], [log + '/aws/lambda/PortfolioPreviewChat', log + '/aws/lambda/PortfolioPreviewChat:*']));
execution.addToPolicy(allow(['logs:DescribeLogGroups'], ['*'], {StringEquals: {'aws:RequestedRegion': region}}));
execution.addToPolicy(allow(['lambda:CreateFunction','lambda:GetFunction','lambda:GetFunctionConfiguration','lambda:UpdateFunctionCode',
  'lambda:UpdateFunctionConfiguration','lambda:DeleteFunction','lambda:TagResource','lambda:UntagResource','lambda:ListTags',
  'lambda:DeleteFunctionUrlConfig','lambda:GetFunctionUrlConfig','lambda:GetPolicy','lambda:RemovePermission'], [regional('lambda') + 'function:PortfolioPreview-*']));
execution.addToPolicy(allow(['lambda:CreateFunctionUrlConfig', 'lambda:UpdateFunctionUrlConfig'],
  [regional('lambda') + 'function:PortfolioPreview-Chat*'], {StringEquals: {'lambda:FunctionUrlAuthType': 'AWS_IAM'}}));
execution.addToPolicy(allow(['lambda:AddPermission'], [regional('lambda') + 'function:PortfolioPreview-Chat*'],
  {StringEquals: {'lambda:Principal': 'cloudfront.amazonaws.com'}}));
execution.addToPolicy(allow(['lambda:InvokeFunction'], [regional('lambda') + 'function:PortfolioPreview-CustomCDKBucketDeployment*']));
execution.addToPolicy(allow(['lambda:PublishLayerVersion','lambda:GetLayerVersion','lambda:DeleteLayerVersion'],
  [regional('lambda') + 'layer:PublishSiteAwsCliLayerD4FFE3DF', regional('lambda') + 'layer:PublishSiteAwsCliLayerD4FFE3DF:*']));
execution.addToPolicy(allow(['cloudfront:ListTagsForResource','cloudfront:DescribeFunction','cloudfront:GetFunction',
  'cloudfront:PublishFunction','cloudfront:UpdateFunction','cloudfront:DeleteFunction'], [edge + 'function/us-east-2PortfolioPreview*']));
execution.addToPolicy(allow(['cloudfront:CreateFunction','cloudfront:CreateOriginAccessControl','cloudfront:CreateOriginRequestPolicy'], ['*']));
execution.addToPolicy(allow(['cloudfront:CreateDistribution'], ['*'], {StringEquals: {'aws:RequestTag/Portfolio': 'Preview'}}));
execution.addToPolicy(allow(['cloudfront:GetDistribution','cloudfront:GetDistributionConfig','cloudfront:UpdateDistribution',
  'cloudfront:DeleteDistribution','cloudfront:ListTagsForResource','cloudfront:TagResource','cloudfront:UntagResource'],
  [edge + 'distribution/*'], {StringEquals: {'aws:ResourceTag/Portfolio': 'Preview'}}));
// CloudFront assigns IDs to these untaggable objects. Until IDs are known,
// allow discovery and creation only. Supply the stack-owned IDs for updates or cleanup.
for (const [resource, name, context] of [
  ['origin-access-control', 'OriginAccessControl', 'previewOacIds'],
  ['origin-request-policy', 'OriginRequestPolicy', 'previewOriginPolicyIds'],
]) {
  execution.addToPolicy(allow(['cloudfront:Get' + name, 'cloudfront:Get' + name + 'Config'], [edge + resource + '/*']));
  const ids: string[] = (app.node.tryGetContext(context) ?? '').split(',').filter(Boolean);
  if (ids.some(id => !/^[A-Za-z0-9-]+$/.test(id))) throw new Error('Invalid CloudFront ID in ' + context);
  if (ids.length) execution.addToPolicy(allow(['cloudfront:Update' + name, 'cloudfront:Delete' + name],
    ids.map(id => edge + resource + '/' + id)));
}
