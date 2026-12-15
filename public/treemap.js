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

// Integer tracks keep shared edges even when adjacent groups split differently.
// Try cuts near each group's time share, then prefer readable, balanced tiles.
export function modular(weights,width,height){
  const n=weights.length;
  if(!n||width<=0||height<=0)return [];
  const portrait=width<height;
  const cols=portrait?(n<=4?2:4):(n<=4?4:n<=9?6:8);
  const rows=Math.max(Math.ceil(n/cols),n<=4? (portrait?4:2):n<=9?4:6);
  const unitW=width/cols,unitH=height/rows;
  const sums=[0];
  for(const w of weights)sums.push(sums.at(-1)+w);
  if(n>48){
    // Bound the work for unusually large plans.
    const output=[];
    for(let r=0;r<rows;r++){
      const count=Math.floor((r+1)*n/rows)-Math.floor(r*n/rows);
      for(let k=0;k<count;k++)output.push({x:k*width/count,y:r*unitH,w:width/count,h:unitH});
    }
    return output.sort((a,b)=>b.w-a.w);
  }
  const cache=new Map();
  function solve(i,j,w,h){
    if(w*h<j-i)return null;
    const key=[i,j,w,h].join();
    if(cache.has(key))return cache.get(key);
    if(j-i===1){
      const a=w*h/(cols*rows),target=weights[i]/sums[n];
      const ratio=w*unitW/(h*unitH);
      // A column of halves can sit beside thirds on six tracks.
      const half=rows===6&&h===3&&w>=2;
      const cost=(half?-.72:0)+4*Math.log(a/target)**2+.55*Math.log(ratio/1.45)**2+
        3*Math.max(0,1-unitW*w/96)**2+3*Math.max(0,1-unitH*h/80)**2;
      return {cost,w,h};
    }
    let best=null;
    for(const vertical of [true,false]){
      const size=vertical?w:h;
      for(let cut=1;cut<size;cut++){
        if(n>32&&Math.abs(cut-size/2)>.51)continue;
        const share=cut/size;
        const goal=sums[i]+(sums[j]-sums[i])*share;
        let k=i+1;
        while(k<j-1&&sums[k]<goal)k++;
        const low=Math.max(i+1,j-(size-cut)*(vertical?h:w));
        const high=Math.min(j-1,i+cut*(vertical?h:w));
        if(low>high)continue;
        k=Math.min(high,Math.max(low,k));
        for(let mid=Math.max(low,k-1);mid<=Math.min(high,k+1);mid++){
          const a=solve(i,mid,vertical?cut:w,vertical?h:cut);
          const b=solve(mid,j,vertical?w-cut:w,vertical?h:h-cut);
          if(!a||!b)continue;
          const cost=a.cost+b.cost+(size%cut===0||size%(size-cut)===0?0:.16)+Math.abs(.5-share)*.08;
          if(!best||cost<best.cost)best={cost,a,b,vertical,w,h};
        }
      }
    }
    cache.set(key,best);
    return best;
  }
  const boxes=[];
  function place(node,x,y){
    if(!node.a){boxes.push({x:x*unitW,y:y*unitH,w:node.w*unitW,h:node.h*unitH});return}
    place(node.a,x,y);
    place(node.b,x+(node.vertical?node.a.w:0),y+(node.vertical?0:node.a.h));
  }
  place(solve(0,n,cols,rows),0,0);
  // Assign the largest footprint to the longest task, with stable ties.
  return boxes.sort((a,b)=>Math.round((b.w*b.h-a.w*a.h)/(unitW*unitH)));
}

const observers=[],modes=new Map();
export function bindMap(app){
  for(const observer of observers.splice(0))observer.disconnect();
  app.querySelectorAll('.workspace').forEach(bindPanel);
}
function bindPanel(root){
  const key=root.classList.contains('course')?'course':'os';
  let precise=modes.get(key)||false;
  const map=root.querySelector('.treemap');
  if(!map)return;
  const blocks=[...map.children];
  const weights=blocks.map(el=>Number(el.dataset.weight));
  const draw=(width,height)=>{
    (precise?partition:modular)(weights,width,height).forEach(({x,y,w,h},i)=>{
      const el=blocks[i];
      Object.assign(el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
    });
  };
  const controls=root.querySelectorAll('[data-layout]');
  function sync(){
    controls.forEach(el=>el.setAttribute('aria-pressed',String((el.dataset.layout==='exact')===precise)));
    root.querySelector('.scale-note').textContent=precise?'面积按预计分钟分配。':'格子大小近似表示用时，分钟数以标注为准。';
  }
  for(const el of controls)el.onclick=()=>{
    precise=el.dataset.layout==='exact';modes.set(key,precise);
    sync();
    draw(map.clientWidth,map.clientHeight);
  };
  sync();
  const observer=new ResizeObserver(([{contentRect:{width,height}}])=>draw(width,height));
  observers.push(observer);observer.observe(map);
  for(const tile of blocks)tile.onpointermove=e=>{
    if(e.pointerType!=='mouse')return;
    const r=tile.getBoundingClientRect();
    tile.style.setProperty('--mx',100*(e.clientX-r.left)/r.width+'%');
    tile.style.setProperty('--my',100*(e.clientY-r.top)/r.height+'%');
  };
  const list=root.querySelector('.entries');
  let follow;
  function reveal(row){
    if(!row?.isConnected||!list||list.scrollHeight<=list.clientHeight)return;
    const boundary=list.getBoundingClientRect(), item=row.getBoundingClientRect();
    if(item.top>=boundary.top-1&&item.bottom<=boundary.bottom+1)return;
    const offset=item.top-boundary.top-Math.max(0,(list.clientHeight-item.height)/2);
    list.scrollTo({top:list.scrollTop+offset,
      behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  for(const el of root.querySelectorAll('[data-pair]')){
    const pair=root.querySelectorAll('[data-pair="'+el.dataset.pair+'"]');
    const set=on=>pair.forEach(node=>node.classList.toggle('linked',on));
    const row=[...pair].find(node=>node.matches('.entry'));
    if(el===row){
      el.onmouseenter=el.onfocusin=()=>set(true);
      el.onmouseleave=el.onfocusout=()=>set(false);
      continue;
    }
    el.onpointerenter=e=>{
      if(e.pointerType==='touch')return;
      set(true);
      clearTimeout(follow);
      follow=setTimeout(()=>reveal(row),110);
    };
    el.onpointerleave=()=>{
      clearTimeout(follow);
      set(false);
    };
    el.onfocusin=e=>{
      set(true);
      if(e.target.matches(':focus-visible'))reveal(row);
    };
    el.onfocusout=()=>set(false);
  }
}
