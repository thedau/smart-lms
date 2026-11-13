import {test,expect} from '@playwright/test';
import {waitForApiBudget} from './rate-limit';
test('initial screen defers course code and recovers from a failed screen download',async({page,request})=>{
 test.setTimeout(120000);await waitForApiBudget(request,new URL(process.env.UI_TEST_URL||'http://127.0.0.1:5175').origin,100);
 const loaded:string[]=[];page.on('request',r=>loaded.push(new URL(r.url()).pathname));await page.goto('/#/');await expect(page.getByRole('button',{name:'Đăng nhập',exact:true})).toBeVisible();expect(loaded.some(p=>/\/src\/(Courses|Admin|ExamPlayer|PdfPreview)\.tsx/.test(p))).toBeFalsy();
 await page.getByLabel('Địa chỉ email',{exact:true}).fill('teacher@smartlms.local');await page.getByLabel('Mật khẩu',{exact:true}).fill('Demo@12345');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await expect(page.getByRole('heading',{name:/Chào giảng viên/})).toBeVisible();
 await page.route('**/src/Courses.tsx*',route=>route.abort());await page.locator('a.course-card').first().click();await expect(page.getByRole('alert').filter({hasText:'Chưa mở được màn hình'})).toBeVisible();await page.unroute('**/src/Courses.tsx*');await page.getByRole('button',{name:'Thử lại',exact:true}).click();await expect(page.getByRole('heading',{name:'Nội dung khóa học',exact:true})).toBeVisible();
 await page.setViewportSize({width:390,height:844});await page.getByLabel('Nội dung lớp học',{exact:true}).selectOption('assignments');await page.getByRole('button',{name:'Giao bài tập',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
