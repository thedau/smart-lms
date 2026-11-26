import {ForgotPassword} from './Readiness';
import { useState, type ReactNode } from 'react';
import { ArrowDownRight, ArrowRight, BookOpen, Check, Eye, EyeOff, ShieldCheck, Sparkles, Trophy } from 'lucide-react';
import { post, setTokens, type User } from './api';
import { Badge, Field, Form, go, SubmitButton } from './ui';
import './editor.css';

export function AuthPage({onLogin,brand}:{onLogin:(user:User)=>void;brand:ReactNode}) {
  const [register,setRegister]=useState(false),[showPassword,setShowPassword]=useState(false),[submitting,setSubmitting]=useState(false),[forgot,setForgot]=useState(false);
  return <div className="auth-layout">
    <section className="auth-story">{brand}<div className="auth-copy">
      <span className="auth-kicker"><span className="status-dot"/> MỘT KHÔNG GIAN. VÔ VÀN KHẢ NĂNG.</span>
      <h1>Học điều mới.<br/>Mở lối <em>tương lai.</em></h1>
      <p>Kết nối kiến thức, theo dõi từng bước tiến và tìm cách học phù hợp với bạn.</p>
      <div className="auth-visual"><div className="orbit orbit-one"/><div className="orbit orbit-two"/>
        <span className="orbit-icon icon-book"><BookOpen size={34}/></span><span className="orbit-icon icon-study"><Sparkles size={30}/></span><span className="orbit-icon icon-trophy"><Trophy size={28}/></span>
        <div className="learning-card"><span className="mini-kicker">HÀNH TRÌNH CỦA BẠN</span><div className="learning-line"><span className="number">01</span><div><strong>Khám phá kiến thức</strong><small>Được dẫn dắt, theo cách riêng.</small></div><Check size={19}/></div><div className="visual-progress"><span/></div><div className="learning-caption"><span>Học. Thực hành. Tiến bộ.</span><ArrowDownRight size={22}/></div></div>
      </div>
    </div><div className="auth-story-footer"><span><ShieldCheck size={17}/> Không gian học tập an toàn</span><span>Được xây dựng cho sự tiến bộ</span></div></section>
    <section className="auth-form-side"><div className="auth-form-content">
      <Badge tone="teal">CHÀO MỪNG ĐẾN SMART LMS</Badge>
      <h2>{register?'Bắt đầu hành trình mới':'Rất vui khi gặp lại bạn.'}</h2>
      <p>{register?'Tạo tài khoản sinh viên và khám phá các khóa học.':'Đăng nhập để tiếp tục hành trình học tập của bạn.'}</p>
      {forgot?<ForgotPassword/>:<Form key={register?'register':'login'} busyText={register?'Đang tạo tài khoản…':'Đang đăng nhập…'} slowText="Máy chủ phản hồi chậm, có thể đang khởi động. Bạn không cần nhấn gửi thêm lần nữa." retryLabel={register?undefined:'Thử đăng nhập lại'} onSubmit={async data=>{
        setSubmitting(true);
        try {
          const body={email:String(data.get('email')||'').trim(),password:String(data.get('password')||''),...(register?{full_name:data.get('full_name')}:{})};
          const result=await post<{user:User;access_token:string;refresh_token:string}>(register?'/auth/register':'/auth/login',body);
          if(!result.user?.id||!result.access_token||!result.refresh_token)throw new Error('Phản hồi đăng nhập không hợp lệ. Vui lòng thử lại.');
          setTokens(result.access_token,result.refresh_token);onLogin(result.user);go(result.user.role==='admin'?'/admin':'/');
        } finally {setSubmitting(false);}
      }}>{busy=><fieldset className="editor-fields" disabled={busy}>
        {register&&<Field label="Họ và tên"><input name="full_name" autoComplete="name" placeholder="Nguyễn Minh Anh" minLength={2} maxLength={120} required/></Field>}
        <Field label="Địa chỉ email"><input name="email" type="email" autoComplete="username" placeholder="ban@example.com" required/></Field>
        <Field label="Mật khẩu" hint={register?'Ít nhất 10 ký tự, tối đa 72 byte.':undefined}>
          <span className="password-input"><input name="password" aria-label="Mật khẩu" type={showPassword?'text':'password'} autoComplete={register?'new-password':'current-password'} minLength={10} maxLength={72} required placeholder="Nhập mật khẩu của bạn"/>
            <button type="button" className="icon-button" aria-label={showPassword?'Ẩn mật khẩu':'Hiện mật khẩu'} aria-pressed={showPassword} onClick={()=>setShowPassword(value=>!value)}>{showPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button>
          </span>
        </Field>
        <SubmitButton busy={busy}>{busy?(register?'Đang tạo tài khoản…':'Đang đăng nhập…'):register?'Tạo tài khoản':'Đăng nhập'}<ArrowRight size={17}/></SubmitButton>
      </fieldset>}</Form>}
      <button className="text-button" disabled={submitting} onClick={()=>setForgot(!forgot)}>{forgot?'Trở lại đăng nhập':'Quên mật khẩu?'}</button><p className="auth-switch">{register?'Bạn đã có tài khoản?':'Bạn chưa có tài khoản?'} <button className="text-button" disabled={submitting} onClick={()=>{setRegister(value=>!value);setForgot(false);setShowPassword(false);}}>{register?'Đăng nhập':'Đăng ký ngay'}</button></p>
    </div><div className="auth-fineprint">Một chút tò mò hôm nay. Một bước tiến ngày mai.</div></section>
  </div>;
}
