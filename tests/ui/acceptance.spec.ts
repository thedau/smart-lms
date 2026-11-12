import {waitForApiBudget} from './rate-limit';
import {test,expect,type Page} from '@playwright/test';

test('acceptance: teacher creates private class and material; students join, learn and keep private notes; all sessions revoke',async({page,request,browser})=>{
 test.setTimeout(120000);
 const origin=new URL(process.env.UI_TEST_URL||'http://127.0.0.1:5175').origin,base=origin+'/api/v1',suffix=Date.now(),password='Acceptance@12345';
 await waitForApiBudget(request,origin,130);
 const learners=[];
 for(const index of [1,2]){
  const email=`acceptance-${suffix}-${index}@example.test`,response=await request.post(base+'/auth/register',{data:{email,password,full_name:`Sinh viên nghiệm thu ${index}`}});
  expect(response.status()).toBe(201);learners.push({email,...await response.json()});
 }
 async function login(p:Page,email:string,pass:string){
  await p.goto('/#/');await p.getByLabel('Địa chỉ email',{exact:true}).fill(email);await p.getByLabel('Mật khẩu',{exact:true}).fill(pass);await p.getByRole('button',{name:'Đăng nhập',exact:true}).click();await expect(p.getByRole('button',{name:'Đăng xuất',exact:true})).toBeVisible();
 }
 await login(page,'teacher@smartlms.local','Demo@12345');
 await page.goto('/#/my-courses');await page.getByRole('button',{name:/Tạo khóa học/}).click();
 let modal=page.getByRole('dialog');const title=`Lớp nghiệm thu riêng ${suffix}`;
 await modal.getByLabel('Tên khóa học').fill(title);await modal.getByLabel('Giới thiệu khóa học').fill('Tình huống học tập dùng riêng cho kiểm thử, không chứa dữ liệu người thật.');await modal.getByLabel('Chế độ lớp').selectOption('private');
 const created=page.waitForResponse(r=>r.url().endsWith('/api/v1/courses')&&r.request().method()==='POST');
 await modal.getByRole('button',{name:'Tạo khóa học',exact:true}).click();const course=await (await created).json();
 await expect(modal).toHaveCount(0);await page.goto(`/#/courses/${course.id}`);await page.getByRole('button',{name:'Thêm bài giảng',exact:true}).click();
 modal=page.getByRole('dialog');await modal.getByLabel('Tiêu đề bài giảng').fill('Bài học nghiệm thu');await modal.getByLabel('Chủ đề',{exact:true}).fill('Học chủ động');await modal.getByLabel('Nội dung bài giảng').fill('Đọc tài liệu, ghi lại ví dụ và đánh dấu hoàn thành sau khi học.');await modal.getByRole('button',{name:'Lưu thay đổi'}).click();await expect(modal).toHaveCount(0);
 await page.getByRole('tab',{name:'Tài liệu',exact:true}).click();await page.locator('input[type=file]').setInputFiles({name:'hoc-lieu-nghiem-thu.txt',mimeType:'text/plain',buffer:Buffer.from('Tài liệu nghiệm thu\nĐọc tài liệu, ghi chú riêng và kiểm tra kiến thức.')});
 await expect(page.locator('.document-item').filter({hasText:'hoc-lieu-nghiem-thu.txt'}).getByText('Sẵn sàng',{exact:true})).toBeVisible({timeout:30000});
 await page.getByRole('tab',{name:'Thành viên & quyền vào lớp',exact:true}).click();await page.getByRole('button',{name:'Tạo mã mời',exact:true}).click();
 const invite=await page.locator('.invite-code').textContent();expect(invite).toHaveLength(22);await page.getByRole('dialog').getByRole('button',{name:'Đóng',exact:true}).click();
 const firstContext=await browser.newContext({baseURL:origin,timezoneId:'Asia/Bangkok'}),first=await firstContext.newPage();
 const secondContext=await browser.newContext({baseURL:origin,timezoneId:'Asia/Bangkok'}),second=await secondContext.newPage();
 try{
  await login(first,learners[0].email,password);await first.goto('/#/courses');await first.getByLabel('Tìm khóa học',{exact:true}).fill(title);await expect(first.getByRole('heading',{name:title,exact:true})).toHaveCount(0);
  await first.goto(`/#/courses/${course.id}`);await expect(first.getByRole('alert')).toContainText('Không tìm thấy khóa học');
  async function join(p:Page){await p.goto('/#/my-courses');await p.getByRole('button',{name:'Tham gia bằng mã mời'}).click();await p.getByLabel('Mã mời',{exact:true}).fill(invite!);await p.getByRole('button',{name:'Tham gia lớp',exact:true}).click();await expect(p.getByRole('heading',{name:title,exact:true})).toBeVisible();}
  await join(first);await expect(first.getByText('Đọc tài liệu, ghi lại ví dụ và đánh dấu hoàn thành sau khi học.',{exact:true})).toBeVisible();await first.getByRole('button',{name:'Đánh dấu hoàn thành',exact:true}).click();await expect(first.getByRole('button',{name:'Đã hoàn thành',exact:true})).toBeDisabled();
  await first.getByRole('tab',{name:'Ghi chú của tôi',exact:true}).click();await first.getByRole('button',{name:'Viết ghi chú',exact:true}).click();modal=first.getByRole('dialog');await modal.getByLabel('Tiêu đề ghi chú').fill('Ghi chú riêng của sinh viên một');await modal.getByLabel('Nội dung ghi chú').fill('Nội dung cá nhân không được chia sẻ với sinh viên khác.');await modal.getByRole('button',{name:'Lưu thay đổi'}).click();await expect(modal).toHaveCount(0);await expect(first.getByRole('heading',{name:'Ghi chú riêng của sinh viên một'})).toBeVisible();
  await login(second,learners[1].email,password);await join(second);await second.getByRole('tab',{name:'Ghi chú của tôi',exact:true}).click();await expect(second.getByText('Chưa có ghi chú phù hợp',{exact:true})).toBeVisible();await expect(second.getByText('Nội dung cá nhân không được chia sẻ với sinh viên khác.',{exact:true})).toHaveCount(0);
  // A fresh session for the same learner verifies revocation in another browser context.
  await second.getByRole('button',{name:'Đăng xuất',exact:true}).click();await login(second,learners[0].email,password);
  await first.goto('/#/profile');await first.getByRole('button',{name:'Đăng xuất mọi thiết bị',exact:true}).click();await first.getByRole('dialog').getByRole('button',{name:'Xác nhận đăng xuất tất cả'}).click();await expect(first.getByLabel('Địa chỉ email',{exact:true})).toBeVisible();
  await second.reload();await expect(second.getByLabel('Địa chỉ email',{exact:true})).toBeVisible();
 }finally{await firstContext.close();await secondContext.close();}
});
