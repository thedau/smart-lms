import {Component,type ReactNode} from 'react';
import {ErrorNotice} from './ui';
export class PageBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){return this.state.failed?<ErrorNotice message="Chưa mở được màn hình. Hãy tải lại trang để lấy bản mới nhất." retry={()=>window.location.reload()}/>:this.props.children;}
}
