// Full-width rows share a baseline. Choose breaks that keep labels legible.
// Row height is proportional to its total minutes; width divides that total.
function rows(weights,width,height) {
  const n=weights.length,total=weights.reduce((a,b)=>a+b,0);
  const cost=Array(n+1).fill(Infinity), next=[];
  cost[n]=0;
  for(let i=n-1;i>=0;i--){
    let sum=0,min=Infinity,max=0;
    for(let j=i;j<n;j++){
      const value=weights[j];
      sum+=value;
      min=Math.min(min,value);
      max=Math.max(max,value);
      const h=height*sum/total, narrow=width*min/sum, wide=width*max/sum;
      const score=cost[j+1]+(j-i+1)*(
        Math.log(narrow/h/1.55)**2+Math.log(wide/h/1.55)**2+
        8*Math.max(0,1-h/92)**2+8*Math.max(0,1-narrow/92)**2);
      if(score<cost[i]){cost[i]=score;next[i]=j+1}
      if(j-i>=48)break;
    }
  }
  const boxes=[];
  let y=0;
  for(let i=0;i<n;i=next[i]){
    const sum=weights.slice(i,next[i]).reduce((a,b)=>a+b,0);
    const h=height*sum/total;
    let x=0;
    for(let j=i;j<next[i];j++){
      const w=width*weights[j]/sum;
      boxes.push({x,y,w,h});
      x+=w;
    }
    y+=h;
  }
  return boxes;
}
// Split the longer side at the nearest half of the total weight.
// No minimum block size: every rectangle keeps the correct area.
export function partition(weights, width, height) {
  if (!weights.every(w=>Number.isFinite(w)&&w>0)) throw Error('需要正数时长');
  if(width<=0||height<=0)return [];
  if(weights.length>=4)return rows(weights,width,height);
  const boxes=[];
  function split(values,x,y,w,h) {
    if (values.length===1) {boxes.push({x,y,w,h});return}
    const total=values.reduce((a,b)=>a+b,0);
    let i=1,sum=values[0];
    while(i<values.length-1 && Math.abs(sum+values[i]-total/2)<Math.abs(sum-total/2)){
      sum+=values[i++];
    }
    const f=sum/total;
    if(w>=h){
      split(values.slice(0,i),x,y,w*f,h);
      split(values.slice(i),x+w*f,y,w*(1-f),h);
    } else {
      split(values.slice(0,i),x,y,w,h*f);
      split(values.slice(i),x,y+h*f,w,h*(1-f));
    }
  }
  if(weights.length)split(weights,0,0,width,height);
  return boxes;
}

let observer;
export function bindMap(root) {
  observer?.disconnect();
  const map=root.querySelector('.treemap');
  if(!map)return;
  const blocks=[...map.children];
  const weights=blocks.map(el=>Number(el.dataset.weight));
  observer=new ResizeObserver(([{contentRect:{width,height}}])=>{
    partition(weights,width,height).forEach(({x,y,w,h},i)=>{
      const el=blocks[i];
      Object.assign(el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
    });
  });
  observer.observe(map);
  for(const el of root.querySelectorAll('[data-pair]')){
    const pair=root.querySelectorAll('[data-pair="'+el.dataset.pair+'"]');
    const set=on=>pair.forEach(node=>node.classList.toggle('linked',on));
    el.onmouseenter=el.onfocusin=()=>set(true);
    el.onmouseleave=el.onfocusout=()=>set(false);
  }
}
