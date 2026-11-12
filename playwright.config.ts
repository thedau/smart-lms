import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests/ui',fullyParallel:false,workers:1,timeout:60000,use:{baseURL:process.env.UI_TEST_URL||'http://127.0.0.1:5175',timezoneId:'Asia/Bangkok',trace:'retain-on-failure',screenshot:'only-on-failure'},reporter:[['list'],['html',{open:'never'}]],
 webServer:process.env.UI_TEST_URL?undefined:{command:'node scripts/ui-test-runtime.mjs',url:'http://127.0.0.1:5175',reuseExistingServer:false,timeout:90000},
 projects:[{name:'chromium',use:{browserName:'chromium',channel:process.env.UI_TEST_BROWSER_CHANNEL||'chromium'}}]});
