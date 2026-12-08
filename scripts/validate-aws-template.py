"""Local checks only: never connects to AWS or executes a change set."""
from pathlib import Path
from cfnlint.api import lint
from cfnlint.decode import decode
import json

path = Path('deploy/aws-stack.yml')
findings = lint(path.read_text(encoding='utf-8'), config={'regions': ['ap-southeast-2']})
if findings:
    print(json.dumps([{'rule': m.rule.id, 'line': m.linenumber, 'message': m.message} for m in findings], indent=2))
    raise SystemExit(1)
template, errors = decode(str(path))
assert not errors, 'Template must parse'
checks = 0


def check(condition, message):
    global checks
    assert condition, message
    checks += 1


r = template['Resources']
parameters = template['Parameters']
config = r['Distribution']['Properties']['DistributionConfig']
api = next(origin for origin in config['Origins'] if origin['Id'] == 'api')
check(parameters['EnableWebsite']['Default'] == 'false', 'Website must be disabled for bootstrap')
check(config['Enabled'] == {'Fn::If': ['WebsiteEnabled', True, False]}, 'Website enablement must use its guarded condition')
check(template['Rules']['PrivateIngressBeforeExposure']['Assertions'][0]['Assert'] == {'Fn::Not': [{'Fn::Equals': [{'Ref': 'CloudFrontVpcSecurityGroupId'}, '']}]}, 'Public enablement requires the private ingress binding')
check(template['Rules']['PrivateIngressBeforeExposure']['Assertions'][1]['Assert'] == {'Fn::Not': [{'Fn::Equals': [{'Ref': 'WebsiteOrigin'}, '']}]}, 'Public enablement requires the signed file viewer origin')
check(r['DocsBucket']['Properties']['CorsConfiguration']['Fn::If'][1]['CorsRules'][0]['AllowedOrigins'] == [{'Ref': 'WebsiteOrigin'}], 'Document CORS must use the exact viewer origin')
check(api['DomainName'] == {'Fn::GetAtt': ['Instance', 'PrivateDnsName']}, 'API must use EC2 private DNS')
check('VpcOriginConfig' in api and 'CustomOriginConfig' not in api, 'No public HTTP API origin')
check(api['VpcOriginConfig']['VpcOriginId'] == {'Fn::GetAtt': ['ApiVpcOrigin', 'Id']}, 'Distribution must bind the declared VPC origin')
check(r['ApiVpcOrigin']['Properties']['VpcOriginEndpointConfig']['Arn']['Fn::Sub'].endswith(':instance/${Instance}'), 'VPC origin must target this EC2 instance')
rule = r['AppSG']['Properties']['SecurityGroupIngress'][0]['Fn::If']
check(rule[0] == 'PrivateOriginBound' and rule[1]['SourceSecurityGroupId'] == {'Ref': 'CloudFrontVpcSecurityGroupId'}, 'Final ingress must use the selected VPC service group')
check(rule[1]['FromPort'] == 80 and rule[1]['ToPort'] == 80, 'Origin exposes only nginx')
check(r['Instance']['Properties']['MetadataOptions']['HttpTokens'] == 'required', 'IMDSv2 is mandatory')
check(r['Database']['Properties']['PubliclyAccessible'] is False, 'RDS must be private')
check(r['Database']['Properties']['StorageEncrypted'] is True, 'RDS must be encrypted')
check(r['Database']['Properties']['DeletionProtection'] is True, 'RDS deletion must be protected')
check(r['Database']['Properties']['BackupRetentionPeriod'] == {'Ref': 'RdsBackupRetentionDays'}, 'Database must use the reviewed recovery window parameter')
check(parameters['RdsBackupRetentionDays']['MinValue'] == 1 and parameters['RdsBackupRetentionDays']['MaxValue'] == 35, 'Recovery window must keep automated backups enabled')
check(parameters['RdsBackupRetentionDays']['Default'] == 7, 'Preserve the seven-day baseline unless bootstrap explicitly chooses a plan-specific value')
for name in ['WebBucket', 'DocsBucket']:
    check(all(r[name]['Properties']['PublicAccessBlockConfiguration'].values()), name + ' must block public access')
    check(r[name]['Properties']['VersioningConfiguration']['Status'] == 'Enabled', name + ' must preserve object versions')
    check(r[name]['DeletionPolicy'] == 'Retain' and r[name]['UpdateReplacePolicy'] == 'Retain', name + ' must survive infrastructure replacement')
cache = next(behavior for behavior in config['CacheBehaviors'] if behavior['PathPattern'] == '/api/*')
check(cache['CachePolicyId'] == '4135ea2d-6df8-44a3-9df3-4b5a84be39ad', 'Authenticated APIs must use CachingDisabled')
check(cache['ViewerProtocolPolicy'] == 'https-only', 'API viewers must use HTTPS')
check(parameters['EnableGitHubDeploy']['Default'] == 'false', 'GitHub AWS deployment is opt-in')
check(not any(v['Type'] in ['AWS::EC2::NatGateway', 'AWS::ElasticLoadBalancingV2::LoadBalancer', 'AWS::Lambda::Function'] for v in r.values()), 'Domainless baseline must not silently add NAT, ALB or Lambda')
check(path.stat().st_size < 51200, 'Template must fit inline CloudFormation validation')
print(f'PASS: CloudFormation schema Sydney: 0 errors/warnings; {checks} deployment safety checks')
