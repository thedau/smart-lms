import {test,expect} from '@playwright/test';
import {waitForApiBudget} from './rate-limit';
test('core LMS has no AI actions and keeps manual authoring and course links usable',async({page,request})=>{
 test.setTimeout(120000);const origin=new URL(process.env.UI_TEST_URL||'http://127.0.0.1:5175').origin,base=origin+'/api/v1';await waitForApiBudget(request,origin,100);
 for(const role of ['teacher','student','admin']){
  await page.goto('/#/');await page.getByLabel('Địa chỉ email',{exact:true}).fill(`${role}@smartlms.local`);await page.getByLabel('Mật khẩu',{exact:true}).fill('Demo@12345');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await expect(page.getByRole('button',{name:'Đăng xuất',exact:true})).toBeVisible();
  await expect(page.locator('nav a[href="#/assistant"]')).toHaveCount(0);await expect(page.locator('a[href="#/admin/ai"]')).toHaveCount(0);await expect(page.getByText('TRỢ LÝ AI',{exact:true})).toHaveCount(0);
  if(role==='teacher'){
   const login=await request.post(base+'/auth/login',{data:{email:'teacher@smartlms.local',password:'Demo@12345'}});expect(login.ok()).toBeTruthy();const {access_token}=await login.json(),response=await request.get(base+'/courses',{headers:{Authorization:`Bearer ${access_token}`}});expect(response.ok()).toBeTruthy();const courses=await response.json();await page.goto(`/#/courses/${courses[0].id}`);
   await page.getByRole('tab',{name:'Ngân hàng câu hỏi',exact:true}).click();await expect(page.getByRole('button',{name:'Thêm câu hỏi',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Tạo bằng AI',exact:true})).toHaveCount(0);
  }
  if(role==='student'){
   await page.setViewportSize({width:390,height:844});await expect(page.getByRole('button',{name:'Mở menu',exact:true})).toBeVisible();await expect(page.getByText('HỎI ĐÁP TRONG LỚP',{exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();await page.screenshot({path:'.data/core-lms-student-mobile.png',fullPage:true,animations:'disabled'});await page.setViewportSize({width:1440,height:1000});
  }
  if(role==='admin'){await expect(page.getByText('Bài tập chờ chấm',{exact:true})).toBeVisible();await expect(page.getByText('Tác vụ AI trong 24 giờ',{exact:true})).toHaveCount(0);}
  await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await expect(page.getByRole('button',{name:'Đăng nhập',exact:true})).toBeVisible();
 }
});
