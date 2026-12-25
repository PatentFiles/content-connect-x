import React, { useCallback, useEffect, useState } from 'react';
import { Heart, MessageCircle, ShieldCheck, Send, RefreshCw } from 'lucide-react';
import { platformAction } from './platformApi';
import { productionAction } from './productionApi';

const panel='ccx-surface p-5';
const control='w-full rounded-lg bg-[var(--cc-surface-subtle)] border border-[var(--cc-border)] text-[var(--cc-text-primary)] p-2';
const button='rounded-lg ccx-action-primary text-[var(--cc-text-primary)] font-semibold px-4 py-2 text-sm disabled:opacity-50';

function Comments({post,paid}){
  const [comments,setComments]=useState([]);
  const [expanded,setExpanded]=useState(false);
  const [body,setBody]=useState('');
  const [mode,setMode]=useState('latest');
  const [savedIds,setSavedIds]=useState([]);
  const [savedOnly,setSavedOnly]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const fetchComments=async()=>{
    setBusy(true);setError('');
    try{const result=await platformAction('community_comments',{post_id:post.id});setComments(result.items||[]);setExpanded(true);}
    catch(e){setError(e.message);}finally{setBusy(false);}
  };
  const send=async(event)=>{
    event.preventDefault();setBusy(true);setError('');
    try{
      const result=await platformAction('community_comment',{post_id:post.id,body});
      setBody('');setError('');
      await fetchComments();
      setError(result.note||'Your comment is waiting for moderation.');
    }catch(e){setError(e.message);}finally{setBusy(false);}
  };
  return <div className="mt-4 border-t border-[var(--cc-border)] pt-3">
    <button className="flex gap-2 items-center text-sm text-[var(--cc-text-secondary)]" onClick={()=>expanded?setExpanded(false):fetchComments()} disabled={busy}><MessageCircle size={16}/>{expanded?'Hide':'Show'} comments</button>
    {error&&<p className="text-sm text-amber-800 mt-2" role="status">{error}</p>}
    {expanded&&<div className="space-y-3 mt-3">
      {comments.map(comment=><p key={comment.id} className="bg-[var(--cc-surface-subtle)] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap">{comment.body}</p>)}
      {!comments.length&&<p className="text-sm text-[var(--cc-text-secondary)]">No approved comments yet.</p>}
      {paid&&<form className="ccx-action-row flex gap-2" onSubmit={send}>
        <input className={control} value={body} minLength={2} maxLength={2000} onChange={e=>setBody(e.target.value)} placeholder="Reply (subject to review)" required/>
        <button className={button} disabled={busy} aria-label="Submit comment"><Send size={16}/></button>
      </form>}
    </div>}
  </div>;
}

export default function CommunityHub({paid=false,userId}){
  const [posts,setPosts]=useState([]);
  const [body,setBody]=useState('');
  const [mode,setMode]=useState('latest');
  const [savedIds,setSavedIds]=useState([]);
  const [savedOnly,setSavedOnly]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const load=useCallback(async()=>{
    setBusy(true);setError('');
    try{const [response,saved]=await Promise.all([platformAction('community_feed',{feed_mode:mode}),productionAction('saved_posts')]);setPosts(response.items||[]);setSavedIds((saved.items||[]).map(v=>v.post_id));}
    catch(e){setError(e.message);}finally{setBusy(false);}
  },[mode]);
  useEffect(()=>{load();},[load]);
  const createPost=async(event)=>{
    event.preventDefault();setBusy(true);setError('');setNotice('');
    try{
      const result=await platformAction('community_create_post',{body});
      setBody('');setNotice(result.note||'Submitted for moderation');
      await load();
    }catch(e){setError(e.message);}finally{setBusy(false);}
  };
  const save=async(id)=>{
    setError('');
    try{
      const result=await productionAction('toggle_saved_post',{post_id:id});
      setSavedIds(previous=>result.saved?[...new Set([...previous,id])]:previous.filter(v=>v!==id));
    }catch(e){setError(e.message);}
  };
  const follow=async(target)=>{
    setError('');
    try{
      const result=await platformAction('follow_toggle',{user_id:target});
      setPosts(previous=>previous.map(p=>p.author_id===target?{...p,followed:result.following}:p));
    }catch(e){setError(e.message);}
  };
  const like=async(id)=>{
    if(!paid&&!posts.find(p=>p.id===id)?.liked)return;
    setError('');
    try{
      const result=await platformAction('community_toggle_reaction',{post_id:id});
      setPosts(previous=>previous.map(p=>p.id===id?{
        ...p,liked:result.liked,reactions:Math.max(0,p.reactions+(result.liked?1:-1))
      }:p));
    }catch(e){setError(e.message);}
  };
  return <div className="space-y-5">
    <div className="flex items-center justify-between"><div><h2 className="text-2xl font-semibold">Creator community</h2><p className="text-[var(--cc-text-secondary)] text-sm mt-1">An age-verified professional feed. New posts are reviewed before publication.</p></div><button className={button} onClick={load} disabled={busy} aria-label="Refresh community"><RefreshCw size={17}/></button></div>
    {error&&<p className="p-3 rounded-lg bg-red-50 text-red-800 text-sm" role="alert">{error}</p>}
    {notice&&<p className="p-3 rounded-lg bg-emerald-50 text-emerald-800 text-sm" role="status">{notice}</p>}
    {paid&&<form className={panel+' space-y-3'} onSubmit={createPost}>
      <h3 className="font-semibold">Post a professional update</h3>
      <textarea className={control} rows={4} minLength={5} maxLength={3000} value={body} onChange={e=>setBody(e.target.value)} required placeholder="Share a project update, a travel notice or a collaboration opportunity. Do not post private ID or medical records."/>
      <div className="flex justify-between items-center gap-3"><p className="text-xs text-[var(--cc-text-secondary)]"><ShieldCheck size={14} className="inline mr-1"/>Moderated before publishing</p><button className={button} disabled={busy}>Submit post</button></div>
    </form>}
    <div className="flex flex-wrap gap-2"><button className={mode==='latest'?button:'rounded-lg bg-[var(--cc-surface)] px-3 py-2 text-sm'} onClick={()=>setMode('latest')}>Latest</button><button className={mode==='following'?button:'rounded-lg bg-[var(--cc-surface)] px-3 py-2 text-sm'} onClick={()=>setMode('following')}>Following</button><button className={savedOnly?button:'rounded-lg bg-[var(--cc-surface)] px-3 py-2 text-sm'} onClick={()=>setSavedOnly(!savedOnly)}>Saved posts</button></div>
    <div className="space-y-4 max-w-3xl">{posts.filter(post=>!savedOnly||savedIds.includes(post.id)).map(post=><article className={panel} key={post.id}>
      <div className="flex justify-between gap-2 mb-3"><div><p className="font-semibold">{post.author?.display_name||'Verified creator'}</p><p className="text-xs text-[var(--cc-text-secondary)]">{post.author?.role_type||'Creator'} · {post.author?.city||'Professional network'}</p>{post.author_id!==userId&&<button className="text-xs text-[var(--cc-text-secondary)] mt-1" onClick={()=>follow(post.author_id)}>{post.followed?'Following · Unfollow':'+ Follow creator'}</button>}</div><p className="text-xs text-[var(--cc-text-secondary)]">{new Date(post.published_at||post.created_at).toLocaleDateString()}</p></div>
      <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{post.body}</p>
      <button className={'mt-4 inline-flex items-center gap-2 text-sm '+(post.liked?'text-[var(--cc-text-secondary)]':'text-[var(--cc-text-secondary)]')} disabled={!paid&&!post.liked} onClick={()=>like(post.id)}><Heart size={16} fill={post.liked?'currentColor':'none'}/>{post.reactions||0}</button>
      <button className="text-xs text-[var(--cc-text-secondary)] mt-2" onClick={()=>save(post.id)}>{savedIds.includes(post.id)?'Saved · Remove bookmark':'Save post'}</button><Comments paid={paid} post={post}/>
    </article>)}
    {!posts.length&&<div className={panel}><p className="text-[var(--cc-text-secondary)]">No approved community posts are published yet.</p></div>}
    </div>
    {!paid&&<p className="text-sm text-[var(--cc-text-secondary)]">Verified Free accounts can browse and save moderated posts. Premium unlocks reactions, publishing and comments.</p>}
  </div>;
}
