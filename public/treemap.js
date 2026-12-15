// Split the longer side at the nearest half of the total weight.
// No minimum block size: every rectangle keeps the correct area.
export function partition(weights, width, height) {
  if (!weights.every(w=>Number.isFinite(w)&&w>0)) throw Error('需要正数时长');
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
