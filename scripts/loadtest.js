import http from 'k6/http';
import {check,sleep} from 'k6';
export const options={stages:[{duration:'30s',target:10},{duration:'1m',target:10},{duration:'30s',target:0}],thresholds:{http_req_failed:['rate<0.01'],http_req_duration:['p(95)<800']}};
export default function(){const response=http.get(`${__ENV.BASE_URL||'http://localhost:8080'}/api/v1/courses`);check(response,{'HTTP 200':r=>r.status===200});sleep(5);}
