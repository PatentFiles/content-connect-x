import React from 'react';

/** A stable, decorative icon slot. The parent control supplies its accessible name.
 * @param {{active:boolean,off:React.ReactNode,on:React.ReactNode}} props */
export default function InteractionIcon({active,off,on}){
 return <span className="cx-icon-swap" data-active={String(active)} aria-hidden="true"><span>{off}</span><span>{on}</span></span>;
}
