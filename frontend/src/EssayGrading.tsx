import {type Answer,type Question,type Submission,patch} from './api';
import {DraftEditor} from './DraftEditor';
import {Field} from './ui';
export function EssayGrading({answer,question,onClose,onSaved,onNext}:{answer:Answer;question:Question;onClose:()=>void;onSaved:(s:Submission)=>void;onNext:()=>void|Promise<void>}){
 const criteria=question.rubric_criteria||[],initial:Record<string,string>={score:String(answer.score??0),feedback:answer.feedback||'',reason:answer.score==null?'Chấm lần đầu':'',revision:String(answer.grade_revision??0)};
 for(const c of criteria)initial['criterion_'+c.id]=String(answer.criteria_scores?.find(s=>s.id===c.id)?.score??'');
 return <DraftEditor title="Chấm điểm tự luận" context={`essay-grade:${answer.id}`} initialValues={initial} submitLabel="Xác nhận điểm" onClose={onClose} onNext={onNext} onSubmit={async values=>{
  const body=criteria.length?{criteria_scores:criteria.map(c=>({id:c.id,score:Number(values['criterion_'+c.id])}))}:{score:Number(values.score)};
  const saved=await patch<Submission>(`/answers/${answer.id}/grade`,{...body,feedback:values.feedback,reason:values.reason,expected_revision:Number(values.revision)});onSaved(saved);
 }}>{(values,change)=>{
  const total=criteria.reduce((n,c)=>n+Number(values['criterion_'+c.id]||0),0),maximum=criteria.reduce((n,c)=>n+c.max_score,0),score=maximum?Math.min(question.points??0,Math.round((question.points??0)*total/maximum*100)/100):Number(values.score);
  return <><p>{question.content}</p><div className="submitted-answer"><strong>Bài làm của sinh viên</strong><p>{answer.answer_text||'Chưa trả lời'}</p></div><p>{question.rubric||'Chấm theo tiêu chí của câu hỏi.'}</p>
   {criteria.length?<><p className="info-notice">Điểm rubric {Number(total.toFixed(2))}/{Number(maximum.toFixed(2))}, quy đổi thành {score.toFixed(2)}/{question.points} điểm câu hỏi.</p>{answer.score!=null&&!answer.criteria_scores?.length&&<p className="info-notice">Điểm hiện tại được nhập trực tiếp. Hãy chấm đủ các tiêu chí để lập điểm thành phần mới.</p>}<div className="form-grid">{criteria.map(c=><Field key={c.id} label={`${c.label} (tối đa ${c.max_score})`}><input type="number" min={0} max={c.max_score} step="any" required value={values['criterion_'+c.id]} onChange={e=>change('criterion_'+c.id,e.target.value)}/></Field>)}</div></>:<Field label={`Điểm (tối đa ${question.points??'theo bài kiểm tra'})`}><input name="score" type="number" min={0} max={question.points} step={0.1} required value={values.score} onChange={e=>change('score',e.target.value)}/></Field>}
   <Field label="Lý do chấm / sửa điểm"><input name="reason" minLength={3} maxLength={1000} required value={values.reason} onChange={e=>change('reason',e.target.value)}/></Field><Field label="Nhận xét cho sinh viên"><textarea name="feedback" rows={5} maxLength={10000} required value={values.feedback} onChange={e=>change('feedback',e.target.value)}/></Field><p className="muted">Lưu và chấm tiếp sẽ mở câu tự luận còn chờ trong bài này, rồi đến bài nộp tiếp theo của cùng đề.</p>
  </>;
 }}</DraftEditor>;
}
