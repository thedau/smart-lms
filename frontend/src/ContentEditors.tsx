import { optionsOf, patch, post, type Lesson, type Question } from './api';
import { DraftEditor } from './DraftEditor';
import { Field } from './ui';

export function LessonEditor({courseId,lesson,order,onClose,onSaved}:{courseId:string;lesson?:Lesson;order:number;onClose:()=>void;onSaved:()=>void}) {
  return <DraftEditor
    title={lesson?'Chỉnh sửa bài giảng':'Thêm bài giảng'}
    isNew={!lesson}
    context={`course:${courseId}:lesson:${lesson?.id||'new'}`}
    initialValues={{title:lesson?.title||'',topic:lesson?.topic||'',content:lesson?.content||'',order_no:String(lesson?.order_no??order)}}
    onClose={onClose}
    onSubmit={async values=>{
      const body={...values,order_no:Number(values.order_no)};
      if(lesson)await patch(`/lessons/${lesson.id}`,body);
      else await post(`/courses/${courseId}/lessons`,body);
      onSaved();
    }}>
    {(values,change)=><>
      <Field label="Tiêu đề bài giảng"><input name="title" value={values.title} onChange={e=>change('title',e.target.value)} required minLength={3} maxLength={200}/></Field>
      <div className="form-grid">
        <Field label="Chủ đề"><input name="topic" value={values.topic} onChange={e=>change('topic',e.target.value)} required maxLength={100}/></Field>
        <Field label="Thứ tự"><input type="number" name="order_no" value={values.order_no} onChange={e=>change('order_no',e.target.value)} min={0} max={10000} required/></Field>
      </div>
      <Field label="Nội dung bài giảng"><textarea name="content" value={values.content} onChange={e=>change('content',e.target.value)} rows={10} maxLength={100000} required/></Field>
    </>}
  </DraftEditor>;
}

export function QuestionEditor({courseId,question,onClose,onSaved}:{courseId:string;question?:Question;onClose:()=>void;onSaved:()=>void}) {
  const options=question?Object.fromEntries(optionsOf(question)):{};
  return <DraftEditor
    title={question?'Chỉnh sửa câu hỏi':'Thêm câu hỏi'}
    isNew={!question}
    context={`course:${courseId}:question:${question?.id||'new'}`}
    initialValues={{type:question?.type||'mcq',topic:question?.topic||'',content:question?.content||'',status:question?.status||'draft',
      option_A:options.A||'',option_B:options.B||'',option_C:options.C||'',option_D:options.D||'',
      correct_answer:question?.correct_answer||'A',explanation:question?.explanation||'',rubric:question?.rubric||''}}
    onClose={onClose}
    onSubmit={async values=>{
      const body={type:values.type,topic:values.topic,content:values.content,status:values.status,
        ...(values.type==='mcq'?{options:{A:values.option_A,B:values.option_B,C:values.option_C,D:values.option_D},correct_answer:values.correct_answer,explanation:values.explanation}:{rubric:values.rubric})};
      if(question)await patch(`/questions/${question.id}`,body);
      else await post(`/courses/${courseId}/questions`,body);
      onSaved();
    }}>
    {(values,change)=><>
      <div className="form-grid">
        <Field label="Loại câu hỏi"><select name="type" value={values.type} onChange={e=>change('type',e.target.value)}><option value="mcq">Trắc nghiệm</option><option value="essay">Tự luận</option></select></Field>
        <Field label="Chủ đề"><input name="topic" value={values.topic} onChange={e=>change('topic',e.target.value)} required maxLength={100}/></Field>
      </div>
      <Field label="Nội dung câu hỏi"><textarea name="content" value={values.content} onChange={e=>change('content',e.target.value)} required rows={3} maxLength={10000}/></Field>
      {values.type==='mcq'?<>
        <div className="form-grid">{(['A','B','C','D'] as const).map(key=><Field key={key} label={`Phương án ${key}`}><input name={`option_${key}`} value={values[`option_${key}`]} onChange={e=>change(`option_${key}`,e.target.value)} maxLength={2000} required/></Field>)}</div>
        <Field label="Đáp án đúng"><select name="correct_answer" value={values.correct_answer} onChange={e=>change('correct_answer',e.target.value)}>{['A','B','C','D'].map(key=><option key={key}>{key}</option>)}</select></Field>
        <Field label="Giải thích đáp án"><textarea name="explanation" value={values.explanation} onChange={e=>change('explanation',e.target.value)} rows={3} maxLength={10000}/></Field>
      </>:<Field label="Rubric / tiêu chí chấm điểm"><textarea name="rubric" value={values.rubric} onChange={e=>change('rubric',e.target.value)} required rows={4} maxLength={10000} placeholder="Các ý chính và tiêu chí cần đáp ứng…"/></Field>}
      <Field label="Trạng thái"><select name="status" value={values.status} onChange={e=>change('status',e.target.value)}><option value="draft">Nháp · chờ duyệt</option><option value="approved">Đã duyệt</option></select></Field>
    </>}
  </DraftEditor>;
}
