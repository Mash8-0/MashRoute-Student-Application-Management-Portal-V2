import { LoadingState } from "../ui/loading";
import { useEffect, useState } from 'react';
import api from '../../api/axios';
export function isPrivateFile(url) { return typeof url === 'string' && (url.includes('/uploads/') || /^https:\/\/(drive\.google\.com|www\.googleapis\.com)\//.test(url)); }
export function usePrivateFile(src) {
  const [url,setUrl]=useState(''); const [error,setError]=useState('');
  useEffect(()=>{let active=true;let blob;setUrl('');setError('');if(!src)return;
    if(!isPrivateFile(src)){setUrl(src);return;}
    api.get('/files',{params:{url:src},responseType:'blob'}).then(r=>{blob=URL.createObjectURL(r.data);if(active)setUrl(blob);}).catch(()=>{if(active)setError('File is unavailable or you do not have access.');});
    return()=>{active=false;if(blob)URL.revokeObjectURL(blob);};
  },[src]);return {url,error};
}
export default function PrivatePreview({src,srcDoc,title,className}){const {url,error}=usePrivateFile(src);if(srcDoc)return <iframe srcDoc={srcDoc} title={title||'Email preview'} className={className} sandbox=""/>;if(error)return <p role="alert" className="p-4">{error}</p>;if(!url)return <LoadingState label="Loading secure preview…" className="p-4" />;return <iframe src={url} title={title||'Document preview'} className={className} sandbox="allow-same-origin"/>;}
export async function downloadPrivateFile(url,name='document') {const r=await api.get('/files',{params:{url},responseType:'blob'});const blob=URL.createObjectURL(r.data);const a=document.createElement('a');a.href=blob;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(blob),1000);}
