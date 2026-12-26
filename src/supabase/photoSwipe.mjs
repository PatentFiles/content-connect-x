/** A bounded damped edge gesture. Pure functions are shared with regression tests.
 * A swipe only changes the selected photo if it is decisively horizontal.
 */
export function photoSwipeOffset(dx, index, length){
 if(!Number.isFinite(dx)||length<1)return 0;
 const edge=(index<=0&&dx>0)||(index>=length-1&&dx<0);
 return Math.sign(dx)*Math.min(edge?24:64,Math.abs(dx)*(edge ? 0.20 : 0.42));
}
export function photoSwipeIndex(dx,dy,index,length){
 if(length<1)return 0;
 if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx)<48||Math.abs(dx)<Math.abs(dy)*1.4)return index;
 return Math.max(0,Math.min(length-1,index+(dx<0?1:-1)));
}
