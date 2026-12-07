// Build the asset-only bootstrap template from the CLI version in package-lock.json.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('./', import.meta.url);
const cli = fileURLToPath(new URL('node_modules/aws-cdk/bin/cdk', root));
const template = JSON.parse(execFileSync(process.execPath, [cli, 'bootstrap', '--show-template', '--json'], { encoding: 'utf8' }));
const resources = template.Resources;
for (const id of ['DeploymentActionRole', 'CloudFormationExecutionRole', 'LookupRole']) {
  if (resources[id]?.Type !== 'AWS::IAM::Role') throw new Error('Unexpected bootstrap template: ' + id);
  delete resources[id];
}
template.Parameters.BootstrapVariant.Default = 'Portfolio asset publishing';
template.Parameters.Qualifier.Default = 'portprev';
template.Parameters.FileAssetsBucketKmsKeyId.Default = 'AWS_MANAGED_KEY';
template.Parameters.OperatorRoleArn = { Type: 'String', Description: 'Portfolio operator role verified in IAM' };
for (const id of ['FilePublishingRole', 'ImagePublishingRole']) {
  resources[id].Properties.AssumeRolePolicyDocument = {
    Version: '2012-10-17',
    Statement: [{ Effect: 'Allow', Action: ['sts:AssumeRole', 'sts:TagSession'], Principal: { AWS: { Ref: 'OperatorRoleArn' } } }],
  };
}
mkdirSync(new URL('cdk.out/', root), { recursive: true });
writeFileSync(new URL('cdk.out/portfolio-assets.json', root), JSON.stringify(template, null, 2));
