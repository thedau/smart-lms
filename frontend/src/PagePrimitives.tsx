import type {ReactNode} from 'react';
import {Empty,LinkButton} from './ui';
export function Metric({icon,value,label,detail,tone='mint'}:{icon:ReactNode;value:number|string;label:string;detail:string;tone?:string}){return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><span className="stat-value">{value}</span><strong>{label}</strong><small>{detail}</small></div>;}
export function AccessDenied(){return <Empty title="Bạn không có quyền truy cập trang này" action={<LinkButton to="/">Về trang tổng quan</LinkButton>}>Chức năng này dành cho vai trò khác. Liên hệ quản trị viên nếu bạn cần được cấp quyền.</Empty>;}
