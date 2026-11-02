import {useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Download,Maximize,Minus,Plus} from 'lucide-react';
import {getDocument,GlobalWorkerOptions,version,type PDFDocumentProxy,type RenderTask} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {apiBlob} from './api';
import {ErrorNotice,errorMessage,Loading,useSession} from './ui';
import {clampPdfPage,learningStorage,readPdfPage,savePdfPage} from './learning-state';
GlobalWorkerOptions.workerSrc=workerUrl;

export default function PdfPreview({documentId,filename}:{documentId:string;filename:string}){
 const {user}=useSession();
 const [pdf,setPdf]=useState<PDFDocumentProxy|null>(null),[url,setUrl]=useState(''),[page,setPage]=useState(1),[zoom,setZoom]=useState(1),[width,setWidth]=useState(0);
 const [resumedPage,setResumedPage]=useState<number|null>(null),[storageError,setStorageError]=useState(false);
 const [loading,setLoading]=useState(true),[rendering,setRendering]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 const canvas=useRef<HTMLCanvasElement>(null),container=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(container.current)container.current.scrollTop=0;},[page,documentId]);
 useEffect(()=>{
  const controller=new AbortController();let active=true,objectUrl='',task:ReturnType<typeof getDocument>|undefined;
  setLoading(true);setError('');setPdf(null);setUrl('');setPage(1);setZoom(1);setResumedPage(null);
  void (async()=>{
   try{
    const blob=await apiBlob(`/documents/${documentId}/preview`,controller.signal);
    if(!active)return;objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);
    const base=`/pdfjs/${version}/`;
    task=getDocument({data:new Uint8Array(await blob.arrayBuffer()),cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/',iccUrl:base+'iccs/'});
    const loaded=await task.promise;
    if(active){
     const remembered=readPdfPage(learningStorage(),user.id,documentId),target=clampPdfPage(remembered,loaded.numPages);
     setPage(target);setResumedPage(remembered&&target>1?target:null);setPdf(loaded);
    }
   }catch(e){if(active)setError(errorMessage(e));}finally{if(active)setLoading(false);}
  })();
  return()=>{active=false;controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);void task?.destroy();};
 },[documentId,retry,user.id]);
 useEffect(()=>{
  if(pdf)setStorageError(!savePdfPage(learningStorage(),user.id,documentId,page));
 },[pdf,page,user.id,documentId]);
 useEffect(()=>{
  if(!container.current)return;
  const observer=new ResizeObserver(entries=>setWidth(Math.floor(entries[0].contentRect.width)));
  observer.observe(container.current);return()=>observer.disconnect();
 },[]);
 useEffect(()=>{
  if(!pdf||!canvas.current||!width)return;
  let active=true,task:RenderTask|undefined;
  setRendering(true);setError('');
  void (async()=>{
   try{
    const source=await pdf.getPage(page);if(!active||!canvas.current)return;
    const natural=source.getViewport({scale:1});
    const viewport=source.getViewport({scale:Math.max(.1,(width-32)/natural.width)*zoom});
    // Cap resolution to keep large lecture pages within mobile canvas limits.
    const ratio=Math.min(window.devicePixelRatio||1,2,4096/Math.max(viewport.width,viewport.height));
    const target=canvas.current;target.width=Math.floor(viewport.width*ratio);target.height=Math.floor(viewport.height*ratio);
    target.style.width=`${Math.floor(viewport.width)}px`;target.style.height=`${Math.floor(viewport.height)}px`;
    task=source.render({canvas:target,viewport,transform:[ratio,0,0,ratio,0,0]});await task.promise;
   }catch(e){if(active)setError(errorMessage(e));}finally{if(active)setRendering(false);}
  })();
  return()=>{active=false;task?.cancel();};
 },[pdf,page,zoom,width]);
 return <section className="pdf-preview" aria-label="Trình xem PDF">
  {resumedPage===page&&<p className="reading-resume" role="status">Đã mở lại trang {resumedPage} từ lần đọc trước trên trình duyệt này.</p>}
  {storageError&&<p className="info-notice">Trình duyệt chưa lưu được số trang. Bạn vẫn có thể đọc tài liệu, nhưng lần sau có thể phải chọn lại trang.</p>}
  <div className="pdf-toolbar" role="group" aria-label="Điều khiển PDF">
   <div><button className="icon-button" aria-label="Trang trước" disabled={!pdf||page===1} onClick={()=>setPage(n=>n-1)}><ChevronLeft size={20}/></button>
    <label className="pdf-page-number">Trang <input aria-label="Số trang PDF" type="number" min={1} max={pdf?.numPages||1} value={page} disabled={!pdf} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=1&&n<=(pdf?.numPages||1))setPage(n);}}/> / {pdf?.numPages||'—'}</label>
    <button className="icon-button" aria-label="Trang sau" disabled={!pdf||page===pdf.numPages} onClick={()=>setPage(n=>n+1)}><ChevronRight size={20}/></button></div>
   <div><button className="icon-button" aria-label="Thu nhỏ PDF" disabled={!pdf||zoom<=.5} onClick={()=>setZoom(n=>Math.max(.5,n-.25))}><Minus size={18}/></button><output aria-label="Mức thu phóng">{Math.round(zoom*100)}%</output><button className="icon-button" aria-label="Phóng to PDF" disabled={!pdf||zoom>=3} onClick={()=>setZoom(n=>Math.min(3,n+.25))}><Plus size={18}/></button><button className="button secondary small" disabled={!pdf} onClick={()=>setZoom(1)}><Maximize size={16}/>Vừa chiều rộng</button></div>
   {url&&<a className="button secondary small" href={url} download={filename}><Download size={16}/>Tải PDF</a>}
  </div>
  <div className="pdf-canvas-container" ref={container} tabIndex={0} aria-label="Trang PDF, cuộn để xem toàn bộ">
   {loading&&<Loading text="Đang mở PDF gốc…"/>}
   {error&&<ErrorNotice message={error.includes('Password')?'PDF có mật khẩu. Tải bản gốc để mở bằng trình đọc PDF.':error} retry={()=>setRetry(n=>n+1)}/>}
   <div className="pdf-page" hidden={!pdf||Boolean(error)} aria-busy={rendering}>
    <canvas ref={canvas} role="img" aria-label={`Trang ${page} của ${filename}. Dùng mục Nội dung chữ để đọc văn bản.`}/>
   </div>
  </div>
  <p className="pdf-caption" role="status">{pdf?`${pdf.numPages} trang · ${rendering?'Đang hiển thị…':'Giữ nguyên hình ảnh, bảng và bố cục của tài liệu.'}`:'PDF chỉ hiển thị cho người có quyền truy cập khóa học.'}</p>
 </section>;
}
