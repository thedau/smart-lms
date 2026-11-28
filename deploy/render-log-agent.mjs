import {writeFile} from 'node:fs/promises';
const group=process.env.BACKEND_LOG_GROUP,region=process.env.AWS_REGION,target=process.argv[2];
if(region!=='ap-southeast-2'||!group||!/^\/[\w/.-]{1,400}$/.test(group)||!target)throw Error('Set the selected Region, log group and agent configuration path');
const files=['/var/log/smart-lms/backend.log','/var/log/nginx/access.log','/var/log/nginx/error.log'];
const config={metrics:{namespace:'SmartLMS',append_dimensions:{InstanceId:'${aws:InstanceId}'},aggregation_dimensions:[['InstanceId']],metrics_collected:{mem:{measurement:['mem_used_percent'],metrics_collection_interval:60,drop_original_metrics:['mem_used_percent']},disk:{measurement:['used_percent'],resources:['/'],drop_device:true,metrics_collection_interval:60,drop_original_metrics:['disk_used_percent']}}},agent:{region,run_as_user:'root'},logs:{force_flush_interval:5,logs_collected:{files:{collect_list:files.map((path,index)=>({file_path:path,log_group_name:group,log_stream_name:`{instance_id}/${['backend','nginx-access','nginx-error'][index]}`,timezone:'UTC'}))}}}};
await writeFile(target,JSON.stringify(config,null,2)+'\n',{mode:0o600});
