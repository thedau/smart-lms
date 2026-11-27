import {randomInt} from 'node:crypto';
type RandomIndex=(upper:number)=>number;
export function shuffled<T>(values:readonly T[],pick:RandomIndex=randomInt):T[]{
 const out=[...values];for(let i=out.length-1;i>0;i--){const j=pick(i+1);if(!Number.isInteger(j)||j<0||j>i)throw Error('Invalid random index');[out[i],out[j]]=[out[j],out[i]];}return out;
}
// The canonical answer map stays in the private attempt snapshot. Public question
// projections must never expose it before review is available.
export function attemptSnapshot(canonical:any[],settings:{shuffle_questions?:boolean;shuffle_options?:boolean},pick:RandomIndex=randomInt){
 const copy=JSON.parse(JSON.stringify(canonical));
 for(const question of copy){if(!settings.shuffle_options||question.type!=='mcq')continue;
  const keys=['A','B','C','D'];if(keys.some(key=>typeof question.options?.[key]!=='string')||!keys.includes(question.correct_answer))throw Error('Invalid frozen multiple-choice question');
  const order=shuffled(keys,pick),map=Object.fromEntries(keys.map((key,index)=>[key,order[index]]));
  question.options=Object.fromEntries(keys.map(key=>[key,question.options[map[key]]]));
  question.correct_answer=keys.find(key=>map[key]===question.correct_answer);
  question.option_map=map;
 }
 return settings.shuffle_questions?shuffled(copy,pick):copy;
}
